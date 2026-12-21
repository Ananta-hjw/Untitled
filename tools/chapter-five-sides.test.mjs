import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAPTER_FIVE_SIDE_INSPECTIONS, CHAPTER_FIVE_SIDE_SPOT_LABELS, GARDEN_PEST_KINDS, TESSA, chapterFiveSideDialogue, flowerLettersStep,
  herbGardenOpen, herbGardenStep,
} from '../src/story/chapterFiveSides.ts';
import { CHAPTER_FIVE_INSPECTIONS, CHAPTER_FIVE_SPOT_LABELS, chapterFiveDialogue, chapterFiveKillCounts } from '../src/story/chapterFive.ts';
import { chapterFourNpcs, chapterFourSpawns, chapterFourSpawnsAnyStep, chapterFourSpots } from '../src/story/chapterFour.ts';
import { QUESTS, continueMainQuest, markerFor, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { ITEMS } from '../src/items/inventory.ts';
import { npcSkin } from '../src/world/npcs.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { GARDEN_PESTS, OLD_LILY_LAMP, WITHERED_SPOT } from '../src/world/lilyHerbGarden.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
/** 「흐려진 샘」을 마치고 메인 3 「하얀 샘의 약속」 단계 0 */
const cloudedDone = continueMainQuest(doneUpTo('clouded-spring'));
/** 메인 3 진행 중 단계 */
const promiseAt = step => ({ ...cloudedDone, 'white-spring-promise': { status: 'active', count: 0, step } });
/** 5장 메인을 모두 마친 상태 */
const allDone = continueMainQuest(doneUpTo('white-spring-promise'));
const LETTERS = QUESTS.find(q => q.id === 'white-flower-letters');
const GARDEN = QUESTS.find(q => q.id === 'abbess-herb-garden');
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

function walker(start) {
  const w = {
    state: start,
    talk(npc) { const r = talkTo(npc, w.state); assert.ok(r, npc); w.state = r.state; return r; },
    inspect(spot, map) { w.state = recordEvent(w.state, { type: 'inspect', spot, map }).state; },
    kill(map, monster, n, storyFoe = true) {
      for (let i = 0; i < n; i++) {
        if (!chapterFiveKillCounts(w.state, map, storyFoe)) continue;
        w.state = recordEvent(w.state, { type: 'kill', map, monster }).state;
      }
    },
  };
  return w;
}

test('두 서브는 「흐려진 샘」을 마친 뒤에 받고, 작은 단락·일지·보상이 맞다', () => {
  assert.equal(LETTERS.giver, 'tessa');
  assert.equal(LETTERS.turnIn, 'tessa');
  assert.equal(GARDEN.giver, 'lily-abbess');
  assert.equal(GARDEN.turnIn, 'lily-abbess');
  for (const q of [LETTERS, GARDEN]) {
    assert.equal(q.main, undefined);
    assert.equal(q.requires, 'clouded-spring');
    assert.equal(q.closesAt, undefined, '5장 서브는 닫히지 않는다');
    assert.deepEqual(q.sections.map(s => s.steps), [2, 2]);
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length);
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length);
    // 보상은 경험치·골드·물건뿐: 물약 병·최대 체력·승급과 승급 재료는 주지 않는다.
    assert.equal(q.rewardFlask, undefined);
    assert.equal(q.rewardPromote, undefined);
    assert.equal(q.rewardEnhance, undefined);
    for (const item of q.rewardItems ?? []) assert.ok(!['iron-shard', 'bronze-ingot', 'tanned-leather', 'resonance-ore'].includes(item.id), item.id);
  }
  assert.equal(ITEMS['flower-mark-letter'].kind, 'keepsake');
  assert.ok(GARDEN.rewardItems.some(i => i.id === 'antidote-herb'));
});

test('「흐려진 샘」 전에는 받을 수 없고, 마친 뒤에는 테사와 원장이 맡긴다', () => {
  const before = { ...doneUpTo('lily-gate'), 'clouded-spring': { status: 'active', count: 0, step: 8 } };
  assert.notEqual(talkTo('lily-abbess', before)?.accepted?.id, 'abbess-herb-garden');
  assert.deepEqual(chapterFourNpcs(before, 'white-spring-town').filter(n => n.id === 'tessa'), [], '테사는 아직 성읍에 없다');

  // 메인 3 단계 0(수사에게 가는 중)에도 테사와 원장은 서브를 맡긴다.
  assert.equal(chapterFourNpcs(cloudedDone, 'white-spring-town').filter(n => n.id === 'tessa').length, 1);
  assert.equal(markerFor('tessa', cloudedDone), 'sub-new');
  assert.equal(markerFor('lily-abbess', cloudedDone), 'sub-new');
  assert.equal(talkTo('tessa', cloudedDone).accepted.id, 'white-flower-letters');
  assert.equal(talkTo('lily-abbess', cloudedDone).accepted.id, 'abbess-herb-garden');
  // 5장을 다 마친 뒤에도 받을 수 있다.
  assert.equal(talkTo('tessa', allDone).accepted.id, 'white-flower-letters');
  assert.equal(talkTo('lily-abbess', allDone).accepted.id, 'abbess-herb-garden');
});

test('「손등의 흰 꽃」을 처음부터 끝까지 진행할 수 있다', () => {
  const w = walker(allDone);
  const offer = w.talk('tessa');
  assert.ok(offer.lines.some(line => line.portrait === 'tessa'));
  assert.ok(offer.lines.some(line => line.illustration === 'flower-thank-you-letters'));
  assert.equal(flowerLettersStep(w.state), 0);
  assert.ok(w.talk('mirel').lines.some(line => line.illustration === 'flower-thank-you-letters'));
  assert.equal(flowerLettersStep(w.state), 1);
  assert.ok(w.talk('lily-abbess').lines.some(line => line.illustration === 'flower-writing-paper'));
  assert.equal(flowerLettersStep(w.state), 2);
  assert.ok(w.talk('mirel').lines.some(line => line.illustration === 'flower-replies'));
  assert.equal(flowerLettersStep(w.state), 3);
  assert.equal(markerFor('tessa', w.state), 'target');
  const end = w.talk('tessa');
  assert.ok(end.completed);
  assert.ok(end.lines.some(line => line.illustration === 'flower-mark-letter'));
  assert.equal(flowerLettersStep(w.state), Infinity);
  // 마친 뒤의 평소 대사
  assert.ok(chapterFiveDialogue('tessa', w.state)?.length);
  assert.ok(chapterFiveDialogue('mirel', w.state)?.length);
});

test('「손등의 흰 꽃」은 메인 3과 같은 사람에게 말이 겹쳐도 메인이 먼저고, 서브는 다음 말에서 이어진다', () => {
  // 메인 3 단계 2: 미렐이 메인의 대상이다.
  const w = walker(promiseAt(2));
  w.talk('tessa');
  w.talk('mirel');
  assert.equal(w.state['white-spring-promise'].step, 3, '메인이 먼저 나아간다');
  assert.equal(flowerLettersStep(w.state), 0);
  w.talk('mirel');
  assert.equal(flowerLettersStep(w.state), 1, '다음 말에서 서브가 나아간다');
});

test('「백합 수도회의 약초밭」을 처음부터 끝까지 진행할 수 있고, 약초밭의 권속만 센다', () => {
  const w = walker(allDone);
  assert.equal(herbGardenOpen(w.state), false);
  w.talk('lily-abbess');
  assert.equal(herbGardenOpen(w.state), true);
  assert.equal(herbGardenStep(w.state), 0);

  const spawns = chapterFourSpawns(w.state, 'lily-herb-garden');
  assert.deepEqual(spawns.map(s => s.key), [...GARDEN_PEST_KINDS]);
  assert.equal(new Set(spawns.map(s => s.id)).size, spawns.length);
  const anyStep = new Set(chapterFourSpawnsAnyStep('lily-herb-garden').map(s => s.key));
  for (const kind of GARDEN_PEST_KINDS) assert.ok(anyStep.has(kind), `${kind}를 미리 불러 둔다`);

  w.kill('lily-herb-garden', 'spring-snail', 5, false);
  assert.equal(herbGardenStep(w.state), 0, '단계 몬스터가 아닌 처치는 세지 않는다');
  w.kill('lily-herb-garden', 'spring-snail', 3);
  assert.equal(herbGardenStep(w.state), 1);
  assert.deepEqual(chapterFourSpawns(w.state, 'lily-herb-garden'), [], '단계가 지나면 권속은 다시 나오지 않는다');

  assert.deepEqual(chapterFourSpots(w.state, 'lily-herb-garden').map(s => s.id), ['story-withered-rows']);
  w.inspect('withered-rows', 'lily-herb-garden');
  assert.deepEqual(chapterFourSpots(w.state, 'lily-herb-garden').map(s => s.id), ['story-old-lily-lamp']);
  w.inspect('old-lily-lamp', 'lily-herb-garden');
  assert.equal(herbGardenStep(w.state), 3);
  assert.deepEqual(chapterFourSpots(w.state, 'lily-herb-garden'), []);
  assert.equal(markerFor('lily-abbess', w.state), 'target');
  assert.ok(w.talk('lily-abbess').completed);
  assert.equal(herbGardenStep(w.state), Infinity);
  assert.equal(herbGardenOpen(w.state), true, '마친 뒤에도 약초밭에 갈 수 있다');
  assert.ok(chapterFiveDialogue('lily-abbess', w.state)?.length);
});

test('약초밭 맵: 권속·살펴보는 자리·돌등은 걸어갈 수 있는 곳에 있고, 성읍과 오간다', () => {
  const ok = open('lily-herb-garden');
  for (const p of GARDEN_PESTS) assert.ok(ok(p.x, p.y), `권속 ${p.x},${p.y}`);
  assert.ok(ok(WITHERED_SPOT.x, WITHERED_SPOT.y));
  assert.ok(ok(OLD_LILY_LAMP.x, OLD_LILY_LAMP.y + 70), '돌등 앞');
  assert.ok(MAPS['lily-herb-garden'].exits.some(e => e.to === 'white-spring-town'));
  assert.ok(MAPS['white-spring-town'].exits.some(e => e.to === 'lily-herb-garden'));
  assert.deepEqual(MAPS['lily-herb-garden'].enemies ?? [], [], '약초밭에는 원래 사는 짐승이 없다');
  // 살펴보기 대사와 이름표가 5장 병합에 들어 있다.
  for (const id of ['story-withered-rows', 'story-old-lily-lamp']) {
    assert.ok(CHAPTER_FIVE_SIDE_INSPECTIONS[id]?.length, id);
    assert.equal(CHAPTER_FIVE_INSPECTIONS[id], CHAPTER_FIVE_SIDE_INSPECTIONS[id]);
    assert.equal(CHAPTER_FIVE_SPOT_LABELS[id], CHAPTER_FIVE_SIDE_SPOT_LABELS[id]);
  }
});

test('서브 2를 받기 전에는 성읍 동문 밖 약초밭이 닫혀 있다 (스테이지의 exitBlock이 쓰는 규칙)', () => {
  assert.ok(MAPS['white-spring-town'].exits.find(e => e.to === 'lily-herb-garden'));
  assert.equal(herbGardenOpen(allDone), false);
  assert.equal(herbGardenOpen(walker(allDone).talk('lily-abbess').state), true);
});

test('테사는 성읍에서 다른 사람과 대화 자리가 겹치지 않고, 어느 때나 할 말이 있다', () => {
  const states = [cloudedDone, promiseAt(4), promiseAt(7), allDone, walker(allDone).talk('tessa').state];
  for (const state of states) {
    const people = chapterFourNpcs(state, 'white-spring-town');
    const tessa = people.find(n => n.id === 'tessa');
    assert.ok(tessa);
    const ts = talkSpot(tessa);
    assert.ok(open('white-spring-town')(ts.x, ts.y));
    for (const other of people.filter(n => n.id !== 'tessa')) {
      const os = talkSpot(other);
      assert.ok(Math.hypot(ts.x - os.x, ts.y - os.y) > 200, `테사와 ${other.id}`);
    }
    assert.ok(chapterFiveDialogue('tessa', state)?.length || talkTo('tessa', state), '테사에게 할 말이 있다');
  }
  assert.ok(chapterFiveSideDialogue('tessa', cloudedDone)?.length);
  assert.equal(npcSkin(TESSA), 'tessa');
});

test('두 서브의 말에는 숨겨 둔 이름이 나오지 않는다', () => {
  const banned = /이오르하|균열|공허|태초|계승자|아우레아|콘클라베/;
  const lines = [
    ...LETTERS.steps.flatMap(s => s.lines ?? []), ...GARDEN.steps.flatMap(s => s.lines ?? []),
    ...(LETTERS.offer ?? []), ...(GARDEN.offer ?? []), ...(LETTERS.done ?? []), ...(GARDEN.done ?? []),
    ...Object.values(CHAPTER_FIVE_SIDE_INSPECTIONS).flat(),
  ];
  for (const l of lines) assert.doesNotMatch(l.text, banned, l.text);
  const journal = JSON.stringify([QUEST_JOURNAL['white-flower-letters'], QUEST_JOURNAL['abbess-herb-garden']]);
  assert.doesNotMatch(journal, banned);
});
