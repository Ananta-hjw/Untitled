// 13장 「받침돌 하나」 (docs/story-part3.md 제13장): 메인 셋(돌 속의 두드림 · 받침돌 하나 · 돌을 껴입는 자), 서브 「돌탑 내기」,
// 두 새 맵(stone-gorge · old-mine)의 사람과 자리, 하루의 흐름, 파쇄 일격 배우기, 장 카드, 금지어. 퍼즐은 stone-puzzles.test.mjs, 보스는 stone-clad.test.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { insideArena } from '../src/combat/bossArena.ts';
import { ITEMS } from '../src/items/inventory.ts';
import { GEAR } from '../src/items/equipment.ts';
import { CHAPTER_CARD_IDS, chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import * as story from '../src/story/chapterThirteen.ts';
import * as steps from '../src/story/chapterThirteenSteps.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { storyRestart } from '../src/story/restPoints.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { KNOCK_GAPS, KNOCK_SPOTS } from '../src/story/stoneKnock.ts';
import { GRAIN_STONES, standsOf } from '../src/story/stoneGrain.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { talkPlan } from '../src/story/talkPlan.ts';
import { completionScenes, inspectScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { FIGHT_GUIDES } from '../src/story/tutorial.ts';
import { GRABEN } from '../src/world/graben.ts';
import { GRABEN_CAMP } from '../src/world/grabenCamp.ts';
import { GRABEN_STREET } from '../src/world/grabenStreet.ts';
import { MAPS, mapObstacles, walkable } from '../src/world/maps.ts';
import { GRAIN_STONE_SPOTS, HILL, OLD_MINE, STONE_CLAD_ARENA, STONE_GORGE, WHOLE_STONE } from '../src/world/stoneGorge.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const KNOCK = quest(steps.KNOCK_QUEST), KEYSTONE = quest(steps.KEYSTONE_QUEST), WEARER = quest(steps.WEARER_QUEST), TOWER = quest(steps.TOWER_QUEST);
const MAINS = [KNOCK, KEYSTONE, WEARER], ALL = [...MAINS, TOWER];
const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step) => ({ ...before(q), [q.id]: { status: 'active', count: 0, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(WEARER) + 1).map(q => [q.id, doneOf(q)]));
const tower = step => ({ ...DONE, [TOWER.id]: { status: 'active', count: 0, step } });
const EVERY = [...MAINS.flatMap(q => q.steps.map((_, i) => at(q, i))), DONE, tower(0), tower(1)];
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const around = (map, p, r = 80, obstacles) => [0, 45, 90, 135, 180, 225, 270, 315].some(a =>
  walkable(MAPS[map], p.x + r * Math.cos(a * Math.PI / 180), p.y + r * 0.75 * Math.sin(a * Math.PI / 180), obstacles));
const stones = [...GRAIN_STONE_SPOTS, WHOLE_STONE].map(p => ({ ...p, rx: 70, ry: 40 }));

test('13장 메인 셋과 서브의 연결, 단락, 일지, 보상이 맞고, 기술은 브람에게 하나만 배운다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['ten-bells', 'knock-in-stone', 'keystone']);
  assert.deepEqual(MAINS.map(q => q.steps.length), [6, 7, 7]);
  assert.deepEqual([TOWER.requires, TOWER.main, TOWER.closesAt], ['stone-wearer', undefined, undefined], '서브는 놓칠 수 없다');
  for (const q of MAINS) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
    assert.equal(q.steps.at(-1).event, 'talk', q.id);
  }
  for (const q of ALL) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
  assert.deepEqual(ALL.flatMap(q => q.steps.filter(s => s.rewardSkill).map(s => s.rewardSkill)), ['shatter']);
  assert.ok(ITEMS['knocking-stone'] && GEAR['mason-plumb'] && GEAR['ice-bead-necklace']);
});

test('말할 사람은 단계마다 그 맵에 서 있고, 곁에 설 수 있고, 서로 겹치지 않으며, 한 사람이 두 곳에 있지 않다', () => {
  for (const state of EVERY) {
    const places = [GRABEN, GRABEN_STREET, GRABEN_CAMP, STONE_GORGE, OLD_MINE].flatMap(map => people(state, map).map(n => ({ ...n, map })));
    for (const id of ['kairen', 'iris', 'graben-mason', 'old-mason', 'bram', 'toma']) assert.ok(places.filter(n => n.id === id).length <= 1, `${id}: ${JSON.stringify(state).slice(-90)}`);
    for (const map of [STONE_GORGE, OLD_MINE]) {
      const here = places.filter(n => n.map === map);
      const obstacles = [...mapObstacles(MAPS[map]), ...(map === STONE_GORGE ? stones : [])];
      here.forEach((a, i) => {
        assert.ok(walkable(MAPS[map], a.x, a.y, obstacles), `${a.id} (${a.x}, ${a.y}) @ ${map} ${JSON.stringify(state).slice(-70)}`);
        for (const b of here.slice(i + 1)) assert.ok(apart(a, b) > 80, `${a.id} - ${b.id} ${JSON.stringify(state).slice(-70)}`);
      });
    }
  }
  const check = (q, state, step, i) => {
    const person = people(state, step.map).find(n => n.id === step.npc);
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    assert.ok(around(step.map, { x: person.x + (person.talkOffsetX ?? 0), y: person.y + (person.talkOffset ?? 0) }), `${q.id} ${i}`);
  };
  for (const q of MAINS) q.steps.forEach((step, i) => { if (step.event === 'talk') check(q, at(q, i), step, i); });
  check(TOWER, tower(1), TOWER.steps[1], 1);
});

test('살펴보는 자리는 제 단계에만 있고 이름이 있으며, 금 간 벽은 파쇄 일격으로만 열린다', () => {
  // 두드림과 결 읽기는 무대가 자리를 내놓는다 (world/stages/stoneKnockView.ts, stoneGrainView.ts).
  const live = ['knock-field', 'grain-stones'];
  const check = (q, state, step) => {
    if (live.includes(step.spot)) return;
    const spot = chapterTwoSpots(state, step.map).find(s => s.id === `story-${step.spot}`);
    assert.ok(spot, `${q.id} ${step.spot}`);
    const label = storySpotLabel(spot.id);
    assert.notEqual(label.text, '◆ 살펴보기', spot.id);
    assert.equal(label.color, q.main ? '#ffd23f' : '#8cf29e', spot.id);
    assert.ok(around(step.map, spot, 70), spot.id);
    assert.equal(spot.needs, step.spot === 'mine-wall' ? 'shatter' : undefined);
  };
  for (const q of MAINS) q.steps.forEach((step, i) => { if (step.event === 'inspect') check(q, at(q, i), step); });
  check(TOWER, tower(0), TOWER.steps[0]);
});

test('두드리는 자리, 틈, 결 읽는 돌의 줄 끝에는 모두 설 수 있다', () => {
  const map = MAPS[STONE_GORGE], obstacles = [...mapObstacles(map), ...stones];
  for (const p of KNOCK_SPOTS) assert.ok(walkable(map, p.x, p.y, obstacles), `두드리는 자리 ${p.x}`);
  for (const gap of KNOCK_GAPS) assert.ok(walkable(map, gap.x, gap.y + 40, obstacles), gap.id);
  GRAIN_STONES.forEach((stone, i) => stone.lines.forEach((angle, line) => {
    for (const end of [0, 1]) {
      const at = standsOf(GRAIN_STONE_SPOTS[i], angle, end);
      assert.ok(around(STONE_GORGE, at, 24, obstacles), `돌 ${i} 줄 ${line} 끝 ${end}`);
    }
  }));
  assert.ok(insideArena(STONE_CLAD_ARENA, HILL.x, HILL.y), '언덕은 결계 안에서 일어선다');
});

test('바닥 그림은 맵의 크기와 같아 맵이 열린다', () => {
  for (const map of [STONE_GORGE, OLD_MINE]) {
    const ground = JSON.parse(readFileSync(new URL(`../src/assets/maps/${map}/ground.json`, import.meta.url), 'utf8'));
    const { left, top, right, bottom } = MAPS[map].artBounds;
    assert.deepEqual([right - left, bottom - top], [ground.sourceWidth, ground.sourceHeight], map);
  }
});

test('출발하기 전에는 협곡 길이 닫혀 있고, 하루가 한낮에서 해 질 녘, 이튿날로 흐른다', () => {
  assert.equal(steps.gorgeOpen(at(KNOCK, 0)), false);
  assert.equal(steps.gorgeOpen(at(KNOCK, 1)), true);
  const scenes = (npc, state) => { const r = talkTo(npc, state); return talkStepScenes(r, r.state); };
  assert.equal(scenes('kairen', at(KNOCK, 0))[0].map, STONE_GORGE);
  assert.equal(scenes('kairen', at(KEYSTONE, 2))[0].map, GRABEN_CAMP);
  assert.equal(scenes('bram', at(KEYSTONE, 4))[0].map, STONE_GORGE);
  assert.equal(scenes('kairen', at(WEARER, 5))[0].map, GRABEN);
  assert.ok(completionScenes(KEYSTONE)[0].map === OLD_MINE && completionScenes(WEARER).length > 0);
  const broken = recordEvent(at(KEYSTONE, 5), { type: 'inspect', spot: 'mine-wall', map: STONE_GORGE }).state;
  assert.equal(steps.mineOpen(broken), true);
  assert.deepEqual(inspectScenes('mine-wall', undefined, broken).map(s => s.kind), ['reenter']);
  assert.equal(shadeFor(at(WEARER, 5), STONE_GORGE, false), 'dusk');
  assert.equal(shadeFor(at(WEARER, 3), STONE_GORGE, false), undefined);
});

test('쓰러지면 그 단계의 자리에서 다시 일어나고, 보스는 결계 바로 바깥이다', () => {
  const retry = storyRestart(at(WEARER, 3));
  assert.equal(retry.map, STONE_GORGE);
  assert.ok(!insideArena(STONE_CLAD_ARENA, retry.at.x, retry.at.y) && walkable(MAPS[STONE_GORGE], retry.at.x, retry.at.y));
  assert.equal(storyRestart(at(KEYSTONE, 3)), undefined, '야영지에서는 쉬는 자리를 쓴다');
  assert.equal(storyRestart(DONE), undefined);
  assert.ok(FIGHT_GUIDES['ceiling-hold'] && FIGHT_GUIDES['stone-clad']);
});

test('끝에 찾아온 손님의 말은 렌에게 남긴 지도값에 따라 다르고, 장 카드가 앞뒤로 나온다', () => {
  const lines = renDebt => talkPlan({ id: 'npc-graben-gatekeeper', x: 0, y: 0, radius: 100, markerHeight: 100, dialogue: 'npc-graben-gatekeeper' },
    at(WEARER, 6), { map: GRABEN, person: 'graben-gatekeeper', npc: 'graben-gatekeeper', gold: 0, renDebt, flags: {} }).lines?.map(l => l.text).join(' ') ?? '';
  assert.match(story.gateVisitorLines('paid')[0].text, /마저 치른/);
  assert.match(story.gateVisitorLines('owed')[0].text, /외상값/);
  assert.match(lines('owed'), /외상값/);
  assert.ok(CHAPTER_CARD_IDS.includes('start-13') && CHAPTER_CARD_IDS.includes('end-13'));
  assert.ok(reachedChapterCards(at(KNOCK, 0)).includes('start-13') && reachedChapterCards(DONE).includes('end-13'));
  assert.equal(chapterCardView('start-13', { quests: DONE }).title, '받침돌 하나');
});

test('13장의 말에는 아직 밝히지 않은 것과 장 번호가 없고, 세르딘과 계승자는 카이렌이 밝힌 뒤에만 나온다', () => {
  const forbidden = /이오르하|균열|공허|태초|눈물|허무|칸토르|볼가르|드라칸|바르덴|자이레스|[0-9]장/;
  const told = /세르딘|계승자/;
  const early = [
    ...[KNOCK, KEYSTONE].flatMap(q => [...q.offer, ...q.reminder, ...q.done, ...q.steps.flatMap(s => s.lines ?? [])]),
    ...WEARER.steps.slice(0, 5).flatMap(s => s.lines ?? []), ...Object.values(story.CHAPTER_THIRTEEN_INSPECTIONS).flat(),
    ...[story.KNOCK_LINES, story.GRAIN_LINES, story.TOWER_LINES].flatMap(group => Object.values(group).flat()), ...story.HILL_LINES, ...story.ceilingOutLines('아흔아홉'),
  ].map(l => l.text);
  for (const text of early) assert.doesNotMatch(text, told, text);
  const everything = [
    ...early, ...WEARER.steps.flatMap(s => s.lines ?? []).map(l => l.text), ...WEARER.done.map(l => l.text), ...TOWER.offer.map(l => l.text), ...TOWER.done.map(l => l.text),
    ...ALL.flatMap(q => [QUEST_JOURNAL[q.id].summary, QUEST_JOURNAL[q.id].outcome, ...QUEST_JOURNAL[q.id].log]),
    ...EVERY.flatMap(state => ['kairen', 'iris', 'graben-mason', 'graben-gatekeeper', 'toma', 'bram', 'pio', 'old-mason', 'quarry-mason-1'].flatMap(n => chapterTwoDialogue(n, state) ?? [])).map(l => l.text),
    ...['start-13', 'end-13'].flatMap(id => chapterCardView(id, { quests: DONE }).lines),
  ];
  for (const text of everything) assert.doesNotMatch(text, forbidden, text);
});
