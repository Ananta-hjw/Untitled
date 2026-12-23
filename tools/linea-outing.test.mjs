import assert from 'node:assert/strict';
import test from 'node:test';
import { CART, CartRun, poseOnRoad, roadLength } from '../src/story/cartRide.ts';
import { CART_AT_WELL, CART_ROAD, GREETINGS, HERO_AT_DUSK, HERO_BY_CART, OUTING_INSPECTIONS, cartParkedAt, greeterDef, lineaIsOut, outingDialogue, rideEndLines } from '../src/story/lineaOuting.ts';
import { chapterCanTalk, chapterNpcs, lineaPose } from '../src/story/chapterOne.ts';
import { chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { completionScenes, inspectScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';

const DEF = QUESTS.find(q => q.id === 'linea-outing');
const before = Object.fromEntries(QUESTS.slice(0, QUESTS.indexOf(DEF)).filter(q => q.main)
  .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const at = step => ({ ...before, 'linea-outing': { status: 'active', count: 0, step } });
const NORTH = MAPS['village-north'];
/** hand(run)이 정한 대로 밀며 끝까지 간다 */
function ride(stepMs, hand) {
  const run = new CartRun(CART_ROAD), events = [];
  let ms = 0;
  while (!run.arrived && ms < 240000) { events.push(...run.step(stepMs, hand(run))); ms += stepMs; }
  return { run, events, ms };
}
const careful = run => !run.onRough || run.speed < CART.safeSpeed - 8;

test('「바람 쐬는 날」을 처음부터 끝까지 진행할 수 있고, 싸움이 없다', () => {
  let state = continueMainQuest(before);
  assert.deepEqual(state['linea-outing'], { status: 'active', count: 0 });
  assert.equal(DEF.sections.reduce((n, s) => n + s.steps, 0), DEF.steps.length);
  assert.equal(QUEST_JOURNAL['linea-outing'].log.length, DEF.steps.length + 1);
  assert.equal(QUEST_JOURNAL['linea-outing'].sections.length, DEF.sections.length);
  assert.ok(DEF.steps.every(s => s.event === 'talk' || s.event === 'inspect'));
  let end;
  for (const [i, step] of DEF.steps.entries()) {
    assert.equal(state['linea-outing'].step ?? 0, i);
    if (step.event === 'talk') {
      end = talkTo(step.npc, state);
      assert.notEqual(end.state, state, step.npc);
      if (i === 2) assert.equal(talkStepScenes(end, end.state, 'in-smithy').some(s => s.kind === 'morning' && s.map === 'village-north'), true, '도란과 말하면 집 앞으로');
      state = end.state;
    } else {
      state = recordEvent(state, { type: 'inspect', spot: step.spot, map: 'village-north' }).state;
    }
  }
  assert.equal(end.completed?.id, 'linea-outing');
  assert.equal(end.next?.id, 'lit-night', '「불 켜진 밤」이 이어진다');
  assert.equal(completionScenes(end.completed, end.next)[0].map, 'in-home');
  assert.equal(inspectScenes('outing-well', undefined, at(5))[0].map, 'in-linea');
  for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardGear', 'rewardItems']) assert.equal(DEF[key], undefined, key);
});

test('손수레 길은 수레와 미는 사람이 지나갈 만큼 비어 있고, 자갈 구간과 인사하는 자리가 겹치지 않는다', () => {
  const length = roadLength(CART_ROAD.path);
  const open = (x, y) => walkable(NORTH, x, y) && !findExit(NORTH, x, y);
  for (let d = 0; d <= length; d += 15) {
    const p = poseOnRoad(CART_ROAD.path, d);
    for (const [ox, oy] of [[0, 0], [70, 0], [-70, 0], [0, 26], [0, -26], [-p.dx * 128, -p.dy * 74]]) {
      assert.ok(open(p.x + ox, p.y + oy), `${Math.round(d)}: ${Math.round(p.x + ox)},${Math.round(p.y + oy)}`);
    }
  }
  assert.equal(GREETINGS.length, CART_ROAD.stops.length);
  for (const stop of CART_ROAD.stops) assert.ok(stop > 0 && stop < length && !CART_ROAD.rough.some(([a, b]) => stop >= a - 40 && stop <= b), `${stop}`);
  GREETINGS.forEach((greeting, i) => {
    const def = greeterDef(greeting, i), cart = poseOnRoad(CART_ROAD.path, CART_ROAD.stops[i]);
    assert.ok(open(def.x, def.y), def.id);
    assert.ok(def.skin, def.id);
    assert.ok(Math.hypot(def.x - cart.x, def.y - cart.y) > 80, '수레가 치지 않는다');
  });
});

test('자갈길에서 천천히 밀면 한 번도 덜컹하지 않고, 내내 밀면 덜컹한다', () => {
  const gentle = ride(16, careful), hasty = ride(16, () => true);
  assert.equal(gentle.run.jolts, 0);
  assert.ok(hasty.run.jolts >= CART_ROAD.rough.length, `${hasty.run.jolts}`);
  for (const { events, ms } of [gentle, hasty]) {
    assert.deepEqual(events.filter(e => e.kind === 'greet').map(e => e.stop), [0, 1, 2, 3], '사람마다 한 번씩');
    assert.equal(events.at(-1).kind, 'arrive');
    assert.ok(ms > 25000 && ms < 70000, `${ms}ms`);
  }
  // 손을 놓아도 뒤로 가거나 실패하지 않는다.
  const idle = new CartRun(CART_ROAD);
  for (let i = 0; i < 100; i++) idle.step(16, false);
  assert.equal(idle.at, 0);
});

test('손수레는 화면이 끊겨도 같은 손이면 같은 결과가 난다', () => {
  const results = [8, 16, 33, 50].map(ms => {
    const run = new CartRun(CART_ROAD);
    for (let t = 0; t < 20000; t += ms) run.step(Math.min(ms, 20000 - t), true);
    return [run.at, run.jolts];
  });
  for (const [distance, jolts] of results) {
    assert.ok(Math.abs(distance - results[0][0]) < 1);
    assert.equal(jolts, results[0][1]);
  }
});

test('외출하는 동안 리네아는 손수레에 있고 침상은 비며, 자리는 모두 걸을 수 있다', () => {
  const people = (state, map) => chapterNpcs(MAPS[map].npcs, state, map);
  for (let step = 0; step < DEF.steps.length; step++) {
    const state = at(step), out = step === 3 || step === 4;
    assert.equal(lineaIsOut(state), out);
    assert.equal(lineaPose(state), out ? undefined : 'journal', '손수레에서는 침상 자세로 바뀌지 않는다');
    assert.equal(!!cartParkedAt(state), out);
    assert.equal(people(state, 'village-north').filter(n => n.id === 'linea').length, out ? 1 : 0);
    assert.equal(people(state, 'in-linea').filter(n => n.id === 'linea').length, out ? 0 : 1);
    if (out) assert.equal(people(state, 'village-north').find(n => n.id === 'linea').storyAction, 'cart-seat');
  }
  assert.equal(chapterCanTalk('linea', at(3)), true);
  assert.deepEqual(talkOffer('npc-linea', 'village-north', at(3), undefined), { kind: 'cart-ride' });
  assert.equal(talkOffer('npc-linea', 'in-linea', at(5), undefined), undefined);
  assert.deepEqual(chapterTwoSpots(at(4), 'village-north').map(s => s.id), ['story-outing-well']);
  for (const [map, p] of [['village-north', HERO_BY_CART], ['in-linea', HERO_AT_DUSK], ['village-north', CART_AT_WELL]]) assert.ok(walkable(MAPS[map], p.x, p.y), map);
});

test('「바람 쐬는 날」의 말은 덜컹한 횟수를 알고, 아직 드러나지 않은 것을 말하지 않는다', () => {
  assert.match(rideEndLines(0)[0].text, /한 번도/);
  assert.match(rideEndLines(2)[0].text, /두 번/);
  assert.match(rideEndLines(5)[0].text, /5번/);
  const people = ['linea', 'serena', 'eila', 'doran', 'rosetta', 'herman', 'vernel'];
  const states = [...DEF.steps.map((_, i) => at(i)), { ...before, 'linea-outing': { status: 'done', count: 1, step: DEF.steps.length - 1 } }];
  const texts = [
    ...DEF.steps.flatMap(s => s.lines ?? []), ...DEF.done, ...DEF.offer, ...Object.values(DEF.remindersByStep ?? {}).flat().flatMap(r => r.lines),
    ...Object.values(OUTING_INSPECTIONS).flat(), ...[0, 1, 2, 3].flatMap(rideEndLines), ...GREETINGS.flatMap(g => [{ text: g.says }, { text: g.linea }]),
    ...states.flatMap(s => people.flatMap(id => outingDialogue(id, s) ?? [])),
  ].map(l => l.text).concat(Object.values(QUEST_JOURNAL['linea-outing']).flat()).join('\n');
  for (const word of ['이오르하', '균열', '공허', '태초', '계승자', '아우레아', '허무', '눈물', '나 때문에', '목소리', '매듭을']) assert.ok(!texts.includes(word), word);
});
