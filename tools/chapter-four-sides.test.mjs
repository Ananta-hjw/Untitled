import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASH_MOLES, CHAPTER_FOUR_SIDE_INSPECTIONS, CHAPTER_FOUR_SIDE_SPOT_LABELS, CREVICE_WOLVES, DRY_ASH, GOAT_SLOPE, HOLLOW_PINE, PINE_WOLVES,
  RAVINE_CREVICE, SHOE_PRICE, scatteredNamesStep, woodenSwordStep,
} from '../src/story/chapterFourSides.ts';
import {
  CHAPTER_FOUR_INSPECTIONS, CHAPTER_FOUR_SPOT_LABELS, chapterFourDialogue, chapterFourKillCounts, chapterFourNpcs, chapterFourSpawns,
  chapterFourSpawnsAnyStep, chapterFourSpots,
} from '../src/story/chapterFour.ts';
import { QUESTS, continueMainQuest, markerFor, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { talkPlan } from '../src/story/talkPlan.ts';
import { ITEMS } from '../src/items/inventory.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const mainOneDone = continueMainQuest(doneUpTo('refugee-column'));
const atStation = step => ({ ...mainOneDone, 'station-informant': { status: 'active', count: 0, step } });
/** 메인 2를 마치고 메인 3 「서리 수레」 단계 0 (행렬이 아직 역참에 있다) */
const frostCartStart = () => continueMainQuest({ ...mainOneDone, 'station-informant': { status: 'done', count: 1, step: 14 } });
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);
const SWORD = QUESTS.find(q => q.id === 'wooden-sword');
const NAMES = QUESTS.find(q => q.id === 'scattered-names');

/** state를 들고 다니며 대화·살펴보기·처치를 한다 */
function walker(start) {
  const w = {
    state: start,
    talk(npc) { const r = talkTo(npc, w.state); assert.ok(r, npc); w.state = r.state; return r; },
    inspect(spot, map) { w.state = recordEvent(w.state, { type: 'inspect', spot, map }).state; },
    /** 단계 몬스터(storyFoe)로 n번 처치. 세지 않는 처치면 기록하지 않는다(장면과 같다). */
    kill(map, monster, n, storyFoe = true) {
      for (let i = 0; i < n; i++) {
        if (!chapterFourKillCounts(w.state, map, monster, storyFoe)) continue;
        w.state = recordEvent(w.state, { type: 'kill', map, monster }).state;
      }
    },
  };
  return w;
}

test('두 서브는 행렬이 역참에 자리를 잡은 뒤(메인 2 단계 5)에 받고, 작은 단락과 일지가 맞다', () => {
  assert.equal(SWORD.giver, 'bram');
  assert.equal(SWORD.turnIn, 'pio');
  assert.equal(NAMES.giver, 'orsa');
  assert.equal(SWORD.main, undefined);
  assert.deepEqual(SWORD.sections.map(s => s.steps), [1, 3, 2]);
  assert.deepEqual(NAMES.sections.map(s => s.steps), [1, 4, 2, 1]);
  for (const q of [SWORD, NAMES]) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length);
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length);
    // 보상은 경험치·골드·물건(기념품)뿐: 물약 병·최대 체력·승급은 주지 않는다.
    assert.equal(q.rewardFlask, undefined);
    assert.equal(q.rewardPromote, undefined);
  }
  assert.equal(ITEMS['pio-carving'].kind, 'keepsake');
  assert.equal(ITEMS['orsa-ledger-page'].kind, 'keepsake');
  assert.ok(NAMES.rewardItems.some(i => i.id === 'antidote-herb'));

  // 단계 4(오르사의 수레를 대기 전)까지는 받지 않는다.
  assert.notEqual(talkTo('bram', atStation(4))?.accepted?.id, 'wooden-sword');
  assert.equal(markerFor('orsa', atStation(3)), undefined);
  // 단계 5부터 브람과 오르사가 맡긴다(서브 표시).
  assert.equal(talkTo('bram', atStation(5)).accepted.id, 'wooden-sword');
  assert.equal(talkTo('orsa', atStation(5)).accepted.id, 'scattered-names');
  assert.equal(markerFor('orsa', atStation(8)), 'sub-new');
  assert.equal(markerFor('bram', atStation(10)), 'sub-new');
});

test('행렬이 역참을 떠나면(서리 수레 단계 1) 받지 않은 서브는 더는 받을 수 없다', () => {
  const left = { ...frostCartStart(), 'frost-cart': { status: 'active', count: 0, step: 1 } };
  assert.notEqual(talkTo('orsa', left)?.accepted?.id, 'scattered-names');
  assert.notEqual(markerFor('orsa', left), 'sub-new');
  assert.notEqual(markerFor('bram', left), 'sub-new');
  const done = { ...left, 'frost-cart': { status: 'done', count: 1, step: 13 } };
  assert.notEqual(talkTo('orsa', done)?.accepted?.id, 'scattered-names');
});

test('「목검 하나」를 처음부터 끝까지 진행할 수 있다', () => {
  const w = walker(atStation(6));
  assert.ok(w.talk('bram').lines.some(l => l.illustration === 'pio-branch-practice'));
  assert.equal(woodenSwordStep(w.state), 0);
  w.talk('pio');
  w.talk('toma');
  assert.equal(woodenSwordStep(w.state), 2);
  // 두더지 둘이 물푸레 둘레에 나온다. 고갯길에 원래 있는 것을 잡아도 세지 않는다.
  const moles = chapterFourSpawns(w.state, 'frost-ridge-road').filter(s => s.id.startsWith('ash-mole'));
  assert.equal(moles.length, ASH_MOLES.length);
  assert.equal(chapterFourKillCounts(w.state, 'frost-ridge-road', 'snow-mole', false), false);
  w.kill('frost-ridge-road', 'snow-mole', 5, false);
  assert.equal(woodenSwordStep(w.state), 2);
  w.kill('frost-ridge-road', 'snow-mole', 2);
  assert.equal(woodenSwordStep(w.state), 3);
  assert.deepEqual(chapterFourSpawns(w.state, 'frost-ridge-road').filter(s => s.id.startsWith('ash-mole')), [], '다 잡은 뒤로는 나오지 않는다');
  assert.deepEqual(chapterFourSpots(w.state, 'frost-ridge-road').map(s => s.id), ['story-dry-ash']);
  w.inspect('dry-ash', 'frost-ridge-road');
  assert.equal(woodenSwordStep(w.state), 4);
  assert.ok(w.talk('bram').lines.some(l => l.illustration === 'bram-woodcarving'));
  const last = w.talk('pio');
  assert.ok(last.lines.some(l => l.illustration === 'pio-wooden-sword-guard'));
  assert.equal(last.completed?.id, 'wooden-sword');
  assert.ok(last.lines.some(l => l.text.includes('칼은 사람을 지키라고 있는 거다')));
  assert.equal(woodenSwordStep(w.state), Infinity);
  // 마친 뒤 역참에서 피오는 목검 이야기를 한다.
  assert.ok(chapterFourDialogue('pio', w.state).some(l => l.text.includes('막을 때는')));
});

test('「흩어진 이름」을 처음부터 끝까지 진행할 수 있고, 신발값은 골드가 모자라면 단계가 넘어가지 않는다', () => {
  const w = walker(atStation(8));
  w.talk('orsa');
  assert.equal(scatteredNamesStep(w.state), 0);
  w.talk('gord');
  // 바위 틈 둘레의 늑대 둘: 고갯길에 원래 사는 늑대는 세지 않는다.
  assert.equal(chapterFourSpawns(w.state, 'frost-ridge-road').filter(s => s.id.startsWith('crevice-wolf')).length, CREVICE_WOLVES.length);
  w.kill('frost-ridge-road', 'frost-wolf', 4, false);
  assert.equal(scatteredNamesStep(w.state), 1);
  w.kill('frost-ridge-road', 'frost-wolf', 2);
  assert.deepEqual(chapterFourSpots(w.state, 'frost-ridge-road').map(s => s.id), ['story-ravine-elder']);
  w.inspect('ravine-elder', 'frost-ridge-road');
  assert.equal(chapterFourSpawns(w.state, 'frost-ridge-road').filter(s => s.id.startsWith('pine-wolf')).length, PINE_WOLVES.length);
  w.kill('frost-ridge-road', 'frost-wolf', 3);
  w.inspect('hollow-pine', 'frost-ridge-road');
  assert.equal(scatteredNamesStep(w.state), 5);

  // 주막 주인: 값을 묻고, 모자라면 평소 대사로 돌아간다.
  const keeper = { id: 'npc-tavern-keeper', x: 0, y: 0, radius: 100, markerHeight: 100, dialogue: 'npc-tavern-keeper' };
  const ctx = (gold, confirmed) => ({ gold, confirmed, map: 'in-jaeneomi-tavern', weaverAwake: false, apparition: false });
  assert.equal(talkPlan(keeper, w.state, ctx(500, false)).kind, 'purchase');
  assert.equal(talkPlan(keeper, w.state, ctx(500, false)).cost, SHOE_PRICE);
  const short = talkPlan(keeper, w.state, ctx(SHOE_PRICE - 1, false));
  assert.equal(short.kind, 'talk');
  assert.ok(short.short?.includes('신발값'));
  assert.equal(short.result, undefined, '모자라면 단계가 넘어가지 않는다');
  const paid = talkPlan(keeper, w.state, ctx(500, true));
  assert.equal(paid.after.find(s => s.kind === 'commit').cost, SHOE_PRICE);
  assert.ok(w.talk('tavern-keeper').lines.some(l => l.illustration === 'shoeless-teamster'));
  assert.equal(scatteredNamesStep(w.state), 6);
  assert.deepEqual(chapterFourSpots(w.state, 'jaeneomi-station').map(s => s.id), ['story-goat-girl']);
  w.inspect('goat-girl', 'jaeneomi-station');
  const last = w.talk('orsa');
  assert.equal(last.completed?.id, 'scattered-names');
  assert.ok(last.lines.some(l => l.text.includes('명부는 살아 있는 사람만 적는 거라오')));
  assert.ok(chapterFourDialogue('orsa', w.state).some(l => l.text.includes('점')));
});

test('받은 서브를 마치기 전에는 브람이 떠나지 않고, 그동안 브람에게 걸린 서브 대화는 먼저 한다', () => {
  // 메인 2 단계 6에 두 서브를 받고, 목검은 브람에게 가지를 건넬 차례(단계 4)까지 간다.
  const w = walker(atStation(6));
  w.talk('bram');
  w.talk('orsa');
  w.state = { ...w.state, 'wooden-sword': { status: 'active', count: 0, step: 4 } };
  // 메인 2를 마치고 서리 수레 단계 0이 된다.
  w.state = continueMainQuest({ ...w.state, 'station-informant': { status: 'done', count: 1, step: 14 } });
  assert.equal(w.state['frost-cart']?.step ?? 0, 0);
  // 브람에게 말을 걸면 서리 수레가 아니라 목검 단계가 넘어간다.
  const carve = w.talk('bram');
  assert.equal(carve.progressed?.id, 'wooden-sword');
  assert.equal(w.state['frost-cart'].step ?? 0, 0);
  w.talk('pio');
  // 「흩어진 이름」이 남아 있으니 브람은 기다린다.
  const wait = w.talk('bram');
  assert.equal(wait.progressed, undefined);
  assert.ok(wait.lines.some(l => l.text.includes('명부')));
  assert.equal(w.state['frost-cart'].step ?? 0, 0);
  // 서브를 마치면 떠난다. 그동안 행렬은 역참에 있고 사람들도 그대로다.
  assert.deepEqual(chapterFourNpcs(w.state, 'jaeneomi-station').map(n => n.id).sort(), ['bram', 'gord', 'hanna', 'orsa', 'pio', 'toma']);
  w.state = { ...w.state, 'scattered-names': { status: 'done', count: 1, step: 7 } };
  const go = w.talk('bram');
  assert.equal(go.progressed?.id, 'frost-cart');
  assert.equal(w.state['frost-cart'].step, 1);
});

test('서브의 자리와 몬스터는 걸을 수 있는 땅 위에 있고, 출구 밖이다', () => {
  const ridge = open('frost-ridge-road');
  for (const id of ['dry-ash', 'blocked-ravine', 'hollow-pine']) {
    const prop = MAPS['frost-ridge-road'].props.find(p => p.id === id);
    assert.equal(prop?.texture, `side-${id}`);
    assert.ok(!ridge(prop.x, prop.y - prop.footprint.ry / 2), id);
  }
  for (const p of [DRY_ASH, RAVINE_CREVICE, HOLLOW_PINE, ...ASH_MOLES, ...CREVICE_WOLVES, ...PINE_WOLVES]) assert.ok(ridge(p.x, p.y), JSON.stringify(p));
  assert.ok(open('jaeneomi-station')(GOAT_SLOPE.x, GOAT_SLOPE.y));
  // 미리 불러 두는 몬스터에 두더지가 든다(고갯길에는 원래 없다).
  assert.ok(chapterFourSpawnsAnyStep('frost-ridge-road').some(s => s.key === 'snow-mole'));
  for (const id of ['story-dry-ash', 'story-ravine-elder', 'story-hollow-pine', 'story-goat-girl']) {
    assert.ok(CHAPTER_FOUR_SPOT_LABELS[id], id);
    assert.ok(CHAPTER_FOUR_INSPECTIONS[id]?.length, id);
    assert.equal(CHAPTER_FOUR_INSPECTIONS[id], CHAPTER_FOUR_SIDE_INSPECTIONS[id]);
    assert.ok(CHAPTER_FOUR_SIDE_SPOT_LABELS[id]);
  }
});

test('서브 단계 몬스터는 다른 단계에서 나오지 않고, 원래 늑대는 그 단계가 아니면 센다', () => {
  const base = { ...atStation(8), 'scattered-names': { status: 'active', count: 0, step: 2 } };
  assert.deepEqual(chapterFourSpawns(base, 'frost-ridge-road').filter(s => /wolf|mole/.test(s.id)), []);
  assert.equal(chapterFourKillCounts(base, 'frost-ridge-road', 'frost-wolf', false), true);
  const ids = new Set();
  for (const step of [1, 3]) {
    for (const s of chapterFourSpawns({ ...atStation(8), 'scattered-names': { status: 'active', count: 0, step } }, 'frost-ridge-road')) {
      assert.ok(!ids.has(s.id), s.id);
      ids.add(s.id);
    }
  }
});
