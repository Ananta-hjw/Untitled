import assert from 'node:assert/strict';
import test from 'node:test';
import { QuestDirector } from '../src/scenes/game/systems/QuestDirector.ts';
import { QUESTS, QUEST_SAVE_KEY, parseQuests } from '../src/story/quests.ts';
import { STORY_SPOT_LABELS, SUB_STORY_SPOTS, storySpotLabel } from '../src/story/spotLabels.ts';
import { CHAPTER_THREE_SPOT_LABELS } from '../src/story/chapterThree.ts';

function memory(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

const quest = (id) => QUESTS.find(q => q.id === id);

test('만들 때 저장된 퀘스트를 읽어 고친 결과를 다시 저장하고, 저장소가 없거나 깨져도 빈 상태로 시작한다', () => {
  const storage = memory({ [QUEST_SAVE_KEY]: JSON.stringify({ version: 1, quests: { 'ruan-training': { status: 'active', count: 1 } } }) });
  const director = new QuestDirector(storage);
  assert.deepEqual(director.state, parseQuests(storage.data.get(QUEST_SAVE_KEY)));
  assert.equal(new QuestDirector(undefined).state['ruan-training'], undefined);
  const broken = memory({ [QUEST_SAVE_KEY]: '{not json' });
  assert.deepEqual(new QuestDirector(broken).state, {});
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem() {} };
  assert.deepEqual(new QuestDirector(blocked).state, {});
});

test('일을 세면 저장하고 바뀌기 전 상태와 한 줄 알림을 돌려주며, 바뀐 퀘스트가 없으면 저장하지 않는다', () => {
  const storage = memory();
  const director = new QuestDirector(storage);
  director.state = { 'ruan-training': { status: 'active', count: 0 } };
  const title = quest('ruan-training').title;

  const first = director.record({ type: 'finisher' });
  assert.deepEqual(first.before, { 'ruan-training': { status: 'active', count: 0 } });
  assert.equal(first.callout, `${title} 1/3`);
  assert.equal(new QuestDirector(storage).state['ruan-training'].count, 1);

  director.record({ type: 'finisher' });
  assert.equal(director.record({ type: 'finisher' }).callout, `${title} 목표 달성!`);
  assert.equal(director.state['ruan-training'].status, 'ready');

  const saved = storage.data.get(QUEST_SAVE_KEY);
  assert.equal(director.record({ type: 'dodge' }), undefined);
  assert.equal(storage.data.get(QUEST_SAVE_KEY), saved);
});

test('여러 단계 퀘스트의 한 단계를 마치면 다음 목표를 알린다', () => {
  const director = new QuestDirector(memory());
  director.state = { 'white-flower-mark': { status: 'active', count: 0, step: 0 } };
  const def = quest('white-flower-mark');
  const record = director.record({ type: 'inspect', spot: 'ford-footprints', map: 'river-road' });
  assert.equal(director.state['white-flower-mark'].step, 1);
  assert.equal(record.callout, `${def.title}: ${def.steps[1].label}`);
});

test('commit은 저장하고 바뀌기 전 상태를 돌려주며, stepRewards는 새로 마친 단계의 중간 보상만 센다', () => {
  const storage = memory();
  const director = new QuestDirector(storage);
  director.state = { 'white-flower-mark': { status: 'active', count: 0, step: 4 } };
  const before = director.commit({ 'white-flower-mark': { status: 'active', count: 0, step: 5 } });
  assert.equal(before['white-flower-mark'].step, 4);
  assert.equal(new QuestDirector(storage).state['white-flower-mark'].step, 5);
  const rewards = director.stepRewards(before);
  assert.equal(rewards.length, 1);
  assert.deepEqual(rewards[0].reward, { xp: 300, gold: 150 });
  assert.deepEqual(director.stepRewards(director.state), []);
});

test('accept는 받은 서브 퀘스트만 들이고, 그 사이 바뀐 다른 퀘스트는 지우지 않는다', () => {
  const director = new QuestDirector(memory());
  director.state = { 'ruan-training': { status: 'active', count: 2 } };
  const offered = { 'teon-lunch': { status: 'active', count: 0 } };
  director.accept(quest('teon-lunch'), offered);
  assert.deepEqual(director.state, { 'ruan-training': { status: 'active', count: 2 }, 'teon-lunch': { status: 'active', count: 0 } });
});

test('살펴보기 자리 이름: 서브는 초록, 메인은 노랑, 없으면 살펴보기이고 3장 이름도 들어 있다', () => {
  assert.deepEqual(storySpotLabel('story-pass-herb-3'), { text: '◆ 고개 약초', color: '#8cf29e' });
  assert.deepEqual(storySpotLabel('story-north-alley'), { text: '◆ 골목의 단서', color: '#ffd23f' });
  assert.deepEqual(storySpotLabel('story-nothing-here'), { text: '◆ 살펴보기', color: '#ffd23f' });
  for (const [id, text] of Object.entries(CHAPTER_THREE_SPOT_LABELS)) assert.equal(STORY_SPOT_LABELS[id], text);
  for (const id of SUB_STORY_SPOTS) assert.ok(id.startsWith('story-'), id);
});

test('머리 위·문 위 표시와 살펴볼 자리는 퀘스트 규칙에서 그대로 고른다', async () => {
  const { MARKER_PRIORITY, markerFor } = await import('../src/story/quests.ts');
  const { chapterCanTalk, chapterSpots } = await import('../src/story/chapterOne.ts');
  const { chapterTwoSpots } = await import('../src/story/chapterTwo.ts');
  const { NPCS } = await import('../src/world/npcs.ts');
  const director = new QuestDirector(memory());
  // 처음: 루안이 첫 수련을 맡긴다.
  assert.equal(director.npcMarker('ruan'), 'new');
  for (const state of [{}, { 'ruan-training': { status: 'ready', count: 3 } }, { 'village-raid': { status: 'active', count: 0, step: 4 } }]) {
    director.state = state;
    for (const npc of NPCS) {
      assert.equal(director.npcMarker(npc.id), chapterCanTalk(npc.id, state) ? markerFor(npc.id, state) : undefined, npc.id);
    }
    const ids = NPCS.map(n => n.id);
    const markers = ids.map(id => director.npcMarker(id)).filter(Boolean);
    assert.equal(director.doorMarker(ids), MARKER_PRIORITY.find(m => markers.includes(m)));
    for (const map of ['village', 'village-north', 'south-field', 'ferry-village']) {
      assert.deepEqual(director.spots(map), [...chapterSpots(state, map), ...chapterTwoSpots(state, map)]);
    }
  }
  director.state = { 'ruan-training': { status: 'ready', count: 3 } };
  assert.equal(director.doorMarker(['ruan', 'herman']), 'ready', '보고할 사람이 먼저다');
  assert.equal(director.doorMarker([]), undefined);
  director.state = {};
  assert.ok(director.peopleInside('in-smithy').includes('doran'), '대장간 안에는 도란이 있다');
  assert.deepEqual(director.peopleInside('in-ferry-marta-smithy'), [], '나루가 열리기 전 마르타의 대장간은 비어 있다');
  // 중첩 실내(재너미 주막 안의 뒷방): 뒷방이 열리면 주막 문 위에서도 라젠의 표시가 잡힌다.
  director.state = { 'refugee-column': { status: 'done', count: 1, step: 14 }, 'station-informant': { status: 'active', count: 0, step: 6 } };
  assert.ok(!director.peopleInside('in-jaeneomi-tavern').includes('razen'), '뒷방 열리기 전에는 라젠이 없다');
  director.state = { 'refugee-column': { status: 'done', count: 1, step: 14 }, 'station-informant': { status: 'active', count: 0, step: 7 } };
  assert.ok(director.peopleInside('in-jaeneomi-tavern').includes('razen'), '주막 안 뒷방의 라젠까지 함께 찾는다');
  assert.ok(director.peopleInside('in-jaeneomi-tavern', 'jaeneomi-station').includes('razen'), '역참 바깥의 주막 문도 뒷방까지 본다');
  assert.ok(!director.peopleInside('in-jaeneomi-tavern', 'in-jaeneomi-backroom').includes('razen'),
    '뒷방에서 주막으로 나가는 문은 지금 서 있는 뒷방의 라젠을 가리키지 않는다');
});
