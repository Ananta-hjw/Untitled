import assert from 'node:assert/strict';
import test from 'node:test';
import { BEAST_WAVES, LIT_NIGHT_INSPECTIONS, MORNING_AFTER, NIGHT_START, TORCHES, litNight, litNightDialogue, litNightRestart, litNightSpawns, teonFightsAlong, torchLit, torchesStand } from '../src/story/litNight.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { chapterThreeKillCounts, guestCompanion } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { canRest } from '../src/story/restPoints.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { completionScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { COMPANIONS } from '../src/entities/companion.ts';
import { NPC_COMBAT } from '../src/config.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { NPCS } from '../src/world/npcs.ts';

const DEF = QUESTS.find(q => q.id === 'lit-night');
const before = Object.fromEntries(QUESTS.slice(0, QUESTS.indexOf(DEF)).filter(q => q.main)
  .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const at = (step, count = 0) => ({ ...before, 'lit-night': { status: 'active', count, step } });
const NORTH = MAPS['village-north'];
const people = (state, map) => chapterNpcs(MAPS[map].npcs, state, map);
const STEPS = DEF.steps.map((_, i) => i);

test('「불 켜진 밤」을 처음부터 끝까지 진행하면 6장이 끝난다', () => {
  let state = continueMainQuest(before), end;
  assert.equal(DEF.steps.length, 13);
  assert.equal(DEF.sections.reduce((n, s) => n + s.steps, 0), DEF.steps.length);
  assert.equal(QUEST_JOURNAL['lit-night'].log.length, DEF.steps.length + 1);
  assert.equal(QUEST_JOURNAL['lit-night'].sections.length, DEF.sections.length);
  for (const [i, step] of DEF.steps.entries()) {
    assert.equal(state['lit-night'].step ?? 0, i);
    if (step.event === 'talk') {
      end = talkTo(step.npc, state);
      assert.notEqual(end.state, state, `${i} ${step.npc}`);
      if (i === 7) assert.equal(talkStepScenes(end, end.state, 'village-north').some(s => s.kind === 'morning'), true, '테온과 밤을 맞는다');
      state = end.state;
    } else if (step.event === 'inspect') {
      assert.deepEqual(chapterTwoSpots(state, 'village-north').map(s => s.id), [`story-${step.spot}`]);
      state = recordEvent(state, { type: 'inspect', spot: step.spot, map: 'village-north' }).state;
    } else {
      for (let n = 0; n < step.need; n++) state = recordEvent(state, step.event === 'kill' ? { type: 'kill', map: 'village-north', monster: litNightSpawns(state, 'village-north')[0].key } : { type: step.event }).state;
    }
  }
  assert.equal(end.completed?.id, 'lit-night');
  assert.equal(end.next?.id, 'ruins-stele', '이튿날 7장이 이어진다');
  assert.match(completionScenes(end.completed)[0].text, /6장 끝/);
  for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardGear', 'rewardItems']) assert.equal(DEF[key], undefined, key);
});

test('짐승 무리의 수는 단계의 처치 수와 같고, 다시 들어오면 남은 수만 나오며, 이 짐승만 센다', () => {
  for (const [step, wave] of Object.entries(BEAST_WAVES)) {
    assert.equal(DEF.steps[step].need, wave.length);
    assert.equal(litNightSpawns(at(+step, 2), 'village-north').length, wave.length - 2);
    assert.equal(litNightSpawns(at(+step), 'village').length, 0);
    for (const beast of wave) {
      assert.ok(walkable(NORTH, beast.x, beast.y) && !findExit(NORTH, beast.x, beast.y), `${beast.x},${beast.y}`);
      assert.ok(Math.hypot(beast.x - NIGHT_START.x, beast.y - NIGHT_START.y) > 380, '밤이 되자마자 덮치지 않는다');
    }
  }
  for (const step of STEPS.filter(i => !BEAST_WAVES[i])) assert.equal(litNightSpawns(at(step), 'village-north').length, 0);
  assert.equal(chapterThreeKillCounts(at(8), { map: 'village-north', monster: 'iron-scale-lizard', story: true }), true);
});

test('횃불은 차례로 켜지고, 밤바람에 참나무 곁 하나만 꺼졌다 다시 켜진다', () => {
  const lit = step => TORCHES.map((_, i) => torchLit(at(step), i));
  assert.deepEqual([4, 5, 6, 7].map(s => lit(s).filter(Boolean).length), [0, 1, 2, 3]);
  assert.deepEqual(lit(9), [true, false, true]);
  assert.deepEqual(lit(10), [true, true, true]);
  assert.equal(torchesStand(at(2)), false);
  for (const p of TORCHES) assert.ok(walkable(NORTH, p.x, p.y + 60), '횃불 앞에 설 수 있다');
});

test('밤에는 테온이 곁에서 싸우고 릭은 횃불을 지키며, 마을은 어둡고 쉬거나 병사와 마주치지 않는다', () => {
  for (const step of STEPS) {
    const state = at(step), night = step >= 8 && step <= 11;
    assert.equal(litNight(state), night);
    assert.equal(canRest(state), !night);
    assert.equal(shadeFor(state, 'village-north', false), night ? 'lit-night' : undefined, `단계 ${step}`);
    assert.equal(!!litNightRestart(state), night);
    const north = people(state, 'village-north'), square = people(state, 'village');
    const all = [...north, ...square];
    // 손님 동료로 싸우는 동안에는 서 있는 테온이 없다.
    const along = teonFightsAlong(state, 'village-north');
    assert.equal(guestCompanion(state, 'village-north'), along ? 'teon' : undefined);
    assert.equal(all.filter(n => n.id === 'teon').length, along ? 0 : 1, `단계 ${step} 테온`);
    assert.equal(all.filter(n => n.id === 'rick').length, 1, `단계 ${step} 릭`);
    assert.equal(all.filter(n => n.id === 'ruan').length, 1, `단계 ${step} 루안`);
    if (night) assert.ok(!north.some(n => n.id.startsWith('guard-')));
    for (const n of north) assert.ok(walkable(NORTH, n.x, n.y + (n.talkOffset ?? 0)), `${n.id} 단계 ${step}`);
    for (const n of square) assert.ok(walkable(MAPS.village, n.x, n.y + (n.talkOffset ?? 0)), `${n.id} 단계 ${step}`);
    // 말을 걸 사람 곁에는 다른 사람이 붙어 서지 않는다.
    const target = all.find(n => n.id === DEF.steps[step].npc);
    if (target) for (const n of target.area === 'village-north' ? north : square) if (n !== target) assert.ok(Math.hypot(n.x - target.x, n.y - target.y) > 100, `${step}: ${target.id}/${n.id}`);
  }
  for (const p of [NIGHT_START, MORNING_AFTER, litNightRestart(at(8))]) assert.ok(walkable(NORTH, p.x, p.y));
});

test('동료 테온은 마을의 테온과 같은 사람이고, 막아서기를 쓴다', () => {
  const teon = NPCS.find(n => n.id === 'teon');
  assert.equal(COMPANIONS.teon.role, teon.role);
  assert.equal(COMPANIONS.teon.height, teon.height);
  assert.ok(NPC_COMBAT.profiles.teon.intercept.range > 0);
});

test('「불 켜진 밤」의 말은 이야기에서 아직 모르는 것을 말하지 않는다', () => {
  const ids = ['rick', 'teon', 'ruan', 'eila', 'serena', 'herman', 'rosetta', 'vernel', 'doran', 'merina', 'linea'];
  const states = [...STEPS.map(i => at(i)), { ...before, 'lit-night': { status: 'done', count: 1, step: 12 } }];
  const texts = [
    ...DEF.steps.flatMap(s => s.lines ?? []), ...DEF.done, ...DEF.offer, ...Object.values(DEF.remindersByStep ?? {}).flat().flatMap(r => r.lines),
    ...Object.values(LIT_NIGHT_INSPECTIONS).flat(), ...states.flatMap(s => ids.flatMap(id => litNightDialogue(id, s) ?? [])),
  ].map(l => l.text).concat(Object.values(QUEST_JOURNAL['lit-night']).flat()).join('\n');
  for (const word of ['이오르하', '균열', '공허', '태초', '계승자', '아우레아', '허무', '눈물', '나 때문에']) assert.ok(!texts.includes(word), word);
});
