import { WHITE_SPRING_HALL_ID, WHITE_SPRING_INN_ID } from '../src/world/whiteSpringTown.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { HOSPICE_HERB_ROOM, HOSPICE_WARD, HOSPICE_PRAYER_ROOM, HOSPICE_ROOMS } from '../src/world/hospiceRooms.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CART_CHASERS, CHAPTER_FIVE_CAST, CHAPTER_FIVE_INSPECTIONS, CHAPTER_FIVE_SPOT_LABELS, chapterFiveDialogue, chapterFiveKillCounts,
  chapterFiveNpcs, chapterFiveSpawns, chapterFiveSpots, hospiceOpen, lilyGateDone, lilyGateStep, lilyRoadOpen, mirelTreating,
  pilgrimCartStands, whiteSpringRestOpen,
} from '../src/story/chapterFive.ts';
import { chapterFourNpcs, chapterFourSpawns, chapterFourSpots, CHAPTER_FOUR_INSPECTIONS, CHAPTER_FOUR_SPOT_LABELS } from '../src/story/chapterFour.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { PILGRIM_CART, pilgrimCartFootprint } from '../src/world/lilyPilgrimRoad.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const chapterFourDone = continueMainQuest(doneUpTo('frost-cart'));
const MAIN = QUESTS.find(q => q.id === 'lily-gate');
const atStep = step => ({ ...chapterFourDone, 'lily-gate': { status: 'active', count: 0, step } });
const DONE = { ...chapterFourDone, 'lily-gate': { status: 'done', count: 1, step: MAIN.steps.length - 1 } };
const MAPS5 = ['lily-pilgrim-road', 'white-spring-town', 'white-spring-hospice'];
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);

test('「서리 수레」를 마치면 5장 메인 1 「백합의 문」을 저절로 받고, 작은 단락 셋과 일지가 맞다', () => {
  assert.equal(lilyGateStep(chapterFourDone), 0);
  assert.equal(MAIN.main, true);
  assert.equal(MAIN.requires, 'frost-cart');
  assert.equal(MAIN.turnIn, 'mirel');
  assert.deepEqual(MAIN.sections.map(s => s.steps), [1, 2, 3]);
  assert.equal(MAIN.sections.reduce((n, s) => n + s.steps, 0), MAIN.steps.length);
  assert.equal(QUEST_JOURNAL['lily-gate'].log.length, MAIN.steps.length + 1);
  assert.equal(QUEST_JOURNAL['lily-gate'].sections.length, MAIN.sections.length);
});

test('「백합의 문」을 처음부터 끝까지 진행할 수 있다', () => {
  let state = chapterFourDone;
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const kill = (map, n, monster) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, monster }).state; };
  const talk = npc => {
    const r = talkTo(npc, state);
    assert.ok(r, npc);
    state = r.state;
    return r;
  };

  // 단계 0: 갈림길의 이정표. 살펴보기 전에는 순례길이 열리지 않는다.
  assert.equal(lilyRoadOpen(state), false);
  assert.deepEqual(chapterFourSpots(state, 'white-spring-fork').map(s => s.id), ['story-fork-signpost']);
  inspect('fork-signpost', 'white-spring-fork');
  assert.equal(lilyRoadOpen(state), true);

  // 단계 1: 수레를 쫓는 물미끄럼이 셋 (이야기 적만 센다)
  assert.equal(pilgrimCartStands(state), true);
  assert.equal(chapterFourSpawns(state, 'lily-pilgrim-road').length, CART_CHASERS.length, '4장 병합 지점이 5장 이야기 적을 낸다');
  assert.equal(chapterFiveKillCounts(state, 'lily-pilgrim-road', false), false, '길에 원래 사는 짐승은 세지 않는다');
  assert.equal(chapterFiveKillCounts(state, 'lily-pilgrim-road', true), true);
  kill('lily-pilgrim-road', 3, 'shoal-glider');
  assert.equal(lilyGateStep(state), 2);
  assert.deepEqual(chapterFiveSpawns(state, 'lily-pilgrim-road'), [], '다 쫓으면 다시 나오지 않는다');

  // 단계 2: 사제가 증표를 써 준다
  assert.deepEqual(chapterFourNpcs(state, 'lily-pilgrim-road').map(n => n.id), ['lily-priest']);
  talk('lily-priest');
  assert.equal(pilgrimCartStands(state), false);
  assert.ok(chapterFiveNpcs(state, 'white-spring-town').some(n => n.id === 'lily-priest'), '사제가 먼저 성읍에 와 있다');

  // 단계 3: 문지기. 증표를 보이기 전에는 치유원이 닫혀 있다.
  assert.equal(hospiceOpen(state), false);
  talk('hospice-gatekeeper');
  assert.equal(hospiceOpen(state), true);

  // 단계 4: 줄의 맨 앞. 미렐은 앉은 환자에게 손을 얹고 있다.
  assert.equal(mirelTreating(state), true);
  const treating = chapterFiveNpcs(state, 'white-spring-hospice').find(n => n.id === 'mirel');
  assert.equal(treating.storyAction, 'treat-patient');
  assert.deepEqual(chapterFiveSpots(state, 'white-spring-hospice').map(s => s.id), ['story-hospice-healing']);
  inspect('hospice-healing', 'white-spring-hospice');
  assert.equal(mirelTreating(state), false, '휘청인 뒤에는 서서 이야기한다');
  assert.equal(chapterFiveNpcs(state, 'white-spring-hospice').find(n => n.id === 'mirel').storyAction, undefined);

  // 단계 5: 미렐
  assert.equal(whiteSpringRestOpen(state), false);
  const end = talk('mirel');
  assert.equal(end.completed?.id, 'lily-gate');
  assert.equal(lilyGateDone(state), true);
  assert.equal(whiteSpringRestOpen(state), true);
  assert.equal(end.next?.id, 'clouded-spring', '「흐려진 샘」이 이어서 받아진다');
  const doneText = MAIN.done.map(l => l.text).join('\n');
  assert.match(doneText, /약초만 우려 넣는 거예요/, '물약 회복량이 오르는 까닭(흰 꽃 약초)을 미렐이 말한다');
  assert.ok(doneText.indexOf('물약 병') < doneText.indexOf('오늘 밤은 성읍 여관에서'), '물약 이야기는 원장이 돌려보내기 전에 나온다');
});

test('사람·살펴보는 자리·이야기 적은 걸을 수 있는 곳이고 출구 안이 아니다', () => {
  for (let step = 0; step <= MAIN.steps.length; step++) {
    const state = step === MAIN.steps.length ? DONE : atStep(step);
    for (const map of MAPS5) {
      const people = chapterTwoNpcs(state, map) ?? [];
      assert.deepEqual(people.map(n => n.id), (chapterFiveNpcs(state, map) ?? []).map(n => n.id), `${map}: 2~4장 체인이 5장 사람을 낸다`);
      for (const npc of people) {
        const spot = talkSpot(npc);
        assert.ok(open(map)(spot.x, spot.y), `${map} 단계 ${step}: ${npc.id}`);
      }
      for (const spot of chapterTwoSpots(state, map) ?? []) assert.ok(open(map)(spot.x, spot.y), `${map} 단계 ${step}: ${spot.id}`);
    }
  }
  for (const spot of chapterFiveSpots(atStep(0), 'white-spring-fork')) assert.ok(open('white-spring-fork')(spot.x, spot.y), spot.id);
  for (const p of CART_CHASERS) assert.ok(open('lily-pilgrim-road')(p.x, p.y), `${p.x},${p.y}`);
  const cart = pilgrimCartFootprint(PILGRIM_CART);
  for (const p of CART_CHASERS) assert.ok(((p.x - cart.x) / cart.rx) ** 2 + ((p.y - cart.y) / cart.ry) ** 2 > 1, '적은 수레 밖에 선다');
  for (const id of Object.keys(CHAPTER_FIVE_SPOT_LABELS)) {
    assert.ok(CHAPTER_FOUR_SPOT_LABELS[id], `4장 병합 지점에 이름: ${id}`);
    assert.ok(CHAPTER_FIVE_INSPECTIONS[id]?.length && CHAPTER_FOUR_INSPECTIONS[id], id);
  }
});

test('한 단계에 말을 거는 사람은 다른 사람과 말 걸기 자리가 겹치지 않는다', () => {
  for (let step = 0; step < MAIN.steps.length; step++) {
    const target = MAIN.steps[step].npc;
    if (!target) continue;
    for (const map of MAPS5) {
      const people = chapterFiveNpcs(atStep(step), map) ?? [];
      const who = people.find(n => n.id === target);
      if (!who) continue;
      for (const other of people) {
        if (other.id === who.id) continue;
        const a = talkSpot(who), b = talkSpot(other);
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 200, `${map} 단계 ${step}: ${who.id} ↔ ${other.id}`);
      }
    }
  }
});

test('5장 사람은 평소 대사가 있고, 아직 드러나지 않은 말을 쓰지 않는다', () => {
  const words = ['이오르하', '균열', '공허', '태초', '계승자', '아우레아', '콘클라베'];
  for (const state of [atStep(1), atStep(4), atStep(5), DONE]) {
    for (const def of CHAPTER_FIVE_CAST) {
      const lines = chapterTwoDialogue(def.id, state) ?? chapterFiveDialogue(def.id, state);
      assert.ok(lines?.length, `${def.id}`);
    }
  }
  const texts = [
    ...MAIN.steps.flatMap(s => s.lines ?? []), ...MAIN.done, ...MAIN.offer,
    ...Object.values(CHAPTER_FIVE_INSPECTIONS).flat(),
    ...[atStep(1), atStep(4), DONE].flatMap(state => CHAPTER_FIVE_CAST.flatMap(d => chapterFiveDialogue(d.id, state) ?? [])),
  ].map(l => l.text).join('\n');
  for (const word of words) assert.ok(!texts.includes(word), word);
});

test('보상: 미렐을 만나면 물약 회복량만 +25 오르고(사용자가 정한 보상), 최대 체력·승급 재료는 없다', () => {
  assert.ok(MAIN.rewardXp > 0 && MAIN.rewardGold > 0);
  assert.equal(MAIN.rewardItems, undefined);
  assert.equal(MAIN.rewardFlask.heal, 25);
  assert.equal(MAIN.rewardFlask.illustration, 'white-spring-healing-herb');
  assert.equal(MAIN.rewardFlask.charges, undefined, '횟수는 늘리지 않는다');
  assert.equal(MAIN.rewardFlask.refill, undefined);
  assert.equal(MAIN.rewardPromote, undefined);
  assert.equal(MAIN.rewardEnhance, undefined);
  assert.equal(MAIN.steps.some(s => s.rewardSkill), false, '이 퀘스트는 기술을 가르치지 않는다');
});

test('출구와 쉬는 곳: 순례길은 이정표 뒤, 치유원은 문지기 뒤에 열리고, 마친 뒤 여관 안주인에게 쉬어 간다', () => {
  const fork = MAPS['white-spring-fork'].exits.find(e => e.to === 'lily-pilgrim-road');
  assert.ok(fork, '갈림길 남동쪽 출구');
  assert.equal(lilyRoadOpen(atStep(0)), false);
  assert.equal(lilyRoadOpen(atStep(1)), true);
  assert.equal(hospiceOpen(atStep(3)), false);
  assert.equal(hospiceOpen(atStep(4)), true);
  const point = REST_POINTS['white-spring-inn'];
  assert.equal(point.map, 'in-white-spring-inn', '쉬어 가기는 순례자 여관 안에서 한다');
  const plain = { lines: [], state: DONE };
  assert.deepEqual(talkOffer('npc-white-spring-innkeeper', 'in-white-spring-inn', DONE, plain, {}), { kind: 'rest', point: 'white-spring-inn' });
  assert.equal(talkOffer('npc-white-spring-innkeeper', 'in-white-spring-inn', atStep(4), { lines: [], state: atStep(4) }, {}), undefined);
});

// ── 5장 메인 2 「흐려진 샘」 ─────────────────────────────────────────

test('「백합의 문」을 마치면 「흐려진 샘」을 저절로 받고, 작은 단락 넷과 일지가 맞고, 보상에 물약·최대 체력·승급 재료가 없다', async () => {
  const { cloudedSpringStep } = await import('../src/story/chapterFive.ts');
  const SPRING = QUESTS.find(q => q.id === 'clouded-spring');
  const after = continueMainQuest(DONE);
  assert.equal(cloudedSpringStep(after), 0);
  assert.equal(SPRING.main, true);
  assert.equal(SPRING.requires, 'lily-gate');
  assert.equal(SPRING.turnIn, 'mirel');
  assert.deepEqual(SPRING.sections.map(s => s.steps), [3, 4, 1, 1]);
  assert.equal(SPRING.sections.reduce((n, s) => n + s.steps, 0), SPRING.steps.length);
  assert.equal(QUEST_JOURNAL['clouded-spring'].log.length, SPRING.steps.length + 1);
  assert.equal(QUEST_JOURNAL['clouded-spring'].sections.length, SPRING.sections.length);
  assert.equal(SPRING.rewardFlask, undefined);
  assert.equal(SPRING.rewardPromote, undefined);
  for (const item of SPRING.rewardItems ?? []) assert.ok(!['iron-shard', 'bronze-ingot', 'tanned-leather', 'resonance-ore'].includes(item.id), item.id);
  for (const step of SPRING.steps) assert.equal(step.reward?.items, undefined, '중간 보상은 경험치와 골드');
});

test('「흐려진 샘」을 처음부터 끝까지 진행할 수 있다', async () => {
  const {
    cloudedSpringStep, springOpen, mirelFightsAlong, lotusActive, springRestart, cloudedSpringDone,
  } = await import('../src/story/chapterFive.ts');
  const { guestCompanion } = await import('../src/story/chapterThree.ts');
  const { SPRING_FROM_HOSPICE } = await import('../src/world/springSource.ts');
  let state = continueMainQuest(DONE);
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const kill = (map, n, monster, encounter) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, monster, ...(encounter ? { encounter } : {}) }).state; };
  const talk = npc => { const r = talkTo(npc, state); assert.ok(r, npc); state = r.state; return r; };

  // 단계 0~2: 치유원에서 미렐, 흐린 물, 다시 미렐. 그 전에는 샘의 근원이 닫혀 있다.
  talk('mirel');
  assert.equal(cloudedSpringStep(state), 1);
  assert.deepEqual(chapterFiveSpots(state, 'white-spring-hospice'), []);
  assert.deepEqual(chapterFiveSpots(state, HOSPICE_HERB_ROOM).map(s => s.id), ['story-clouded-basin']);
  inspect('clouded-basin', 'white-spring-hospice');
  assert.equal(cloudedSpringStep(state), 1);
  inspect('clouded-basin', HOSPICE_HERB_ROOM);
  assert.equal(springOpen(state), false);
  talk('mirel');
  assert.equal(springOpen(state), true);
  assert.equal(springRestart(state)?.x, SPRING_FROM_HOSPICE.x, '근원에서 쓰러지면 근원 어귀에서 다시');

  // 단계 3: 흐린 물의 권속 셋 (이야기 적만 센다). 미렐이 손님 동료로 함께 간다.
  assert.equal(mirelFightsAlong(state, 'spring-source'), true);
  assert.equal(mirelFightsAlong(state, 'white-spring-hospice'), false);
  assert.equal(guestCompanion(state, 'spring-source'), 'mirel');
  assert.equal(chapterFourSpawns(state, 'spring-source').length, 3);
  assert.equal(chapterFiveKillCounts(state, 'spring-source', false), false);
  assert.equal(chapterFiveKillCounts(state, 'spring-source', true), true);
  kill('spring-source', 3, 'pondweed-creeper');
  assert.equal(cloudedSpringStep(state), 4);
  assert.deepEqual(chapterFiveSpawns(state, 'spring-source'), []);

  // 단계 4~6: 세 물길의 뿌리를 차례대로
  for (let i = 1; i <= 3; i++) {
    assert.deepEqual(chapterFiveSpots(state, 'spring-source').map(s => s.id), [`story-spring-root-${i}`]);
    inspect(`spring-root-${i}`, 'spring-source');
  }

  // 단계 7: 수련 어미
  assert.equal(cloudedSpringStep(state), 7);
  assert.equal(lotusActive(state, 'spring-source'), true);
  assert.equal(lotusActive(state, 'white-spring-hospice'), false);
  kill('spring-source', 1, 'lotus-mother', 'lotus-mother');
  assert.equal(cloudedSpringStep(state), 8);
  assert.equal(lotusActive(state, 'spring-source'), false);
  assert.equal(mirelFightsAlong(state, 'spring-source'), false, '싸움이 끝나면 손님 동료가 아니다');
  assert.equal(springRestart(state), undefined);

  // 단계 8: 샘가에 주저앉은 미렐
  const kneeling = chapterFiveNpcs(state, 'spring-source').find(n => n.id === 'mirel');
  assert.equal(kneeling?.storyAction, 'spring-rest');
  assert.equal(chapterFiveNpcs(state, 'white-spring-hospice').some(n => n.id === 'mirel'), false, '치유원에는 아직 없다');
  const end = talk('mirel');
  assert.equal(end.completed?.id, 'clouded-spring');
  assert.equal(cloudedSpringDone(state), true);
  assert.ok(chapterFiveNpcs(state, 'white-spring-hospice').some(n => n.id === 'mirel'), '마친 뒤 치유원으로 돌아온다');
  assert.equal(end.next?.id, 'white-spring-promise', '「하얀 샘의 약속」이 이어서 받아진다');
});

test('「흐려진 샘」: 사람·살펴보는 자리·이야기 적·근원의 자리는 걸을 수 있고 출구 안이 아니다', async () => {
  const { chapterFiveSpawns: spawns } = await import('../src/story/chapterFive.ts');
  const W = await import('../src/world/springSource.ts');
  const H = await import('../src/world/whiteSpringHospice.ts');
  const SPRING = QUESTS.find(q => q.id === 'clouded-spring');
  const base = continueMainQuest(DONE);
  const at = step => ({ ...base, 'clouded-spring': { status: 'active', count: 0, step } });
  const done = { ...base, 'clouded-spring': { status: 'done', count: 1, step: SPRING.steps.length - 1 } };
  for (let step = 0; step <= SPRING.steps.length; step++) {
    const state = step === SPRING.steps.length ? done : at(step);
    for (const map of ['white-spring-hospice', HOSPICE_HERB_ROOM, 'spring-source']) {
      for (const npc of chapterTwoNpcs(state, map) ?? []) assert.ok(open(map)(talkSpot(npc).x, talkSpot(npc).y), `${map} 단계 ${step}: ${npc.id}`);
      for (const spot of chapterTwoSpots(state, map) ?? []) assert.ok(open(map)(spot.x, spot.y), `${map} 단계 ${step}: ${spot.id}`);
      for (const foe of spawns(state, map)) assert.ok(open(map)(foe.x, foe.y), `${map} 단계 ${step}: ${foe.id}`);
    }
  }
  for (const p of [W.SPRING_FROM_HOSPICE, W.LOTUS_RISE, W.MIREL_AT_SPRING, ...W.BUD_POINTS, ...W.SPRING_ROOTS, ...W.CLOUDED_FOES]) {
    assert.ok(open('spring-source')(p.x, p.y), `근원 ${p.x},${p.y}`);
  }
  for (const p of W.BUD_POINTS) {
    const nx = (p.x - W.LOTUS_ARENA.x) / W.LOTUS_ARENA.rx, ny = (p.y - W.LOTUS_ARENA.y) / W.LOTUS_ARENA.ry;
    assert.ok(nx * nx + ny * ny < 1, `봉오리 자리는 결계 안: ${p.x},${p.y}`);
  }
  for (const p of [H.HOSPICE_MORNING_AT, H.HOSPICE_FROM_SPRING, H.MIREL_AT_SPRING_PATH]) {
    assert.ok(open('white-spring-hospice')(p.x, p.y), `치유원 ${p.x},${p.y}`);
  }
  // 두 맵 사이 오가는 길
  assert.ok(MAPS['white-spring-hospice'].exits.some(e => e.to === 'spring-source'));
  assert.ok(MAPS['spring-source'].exits.some(e => e.to === 'white-spring-hospice'));
});

test('「흐려진 샘」을 마치면 치유원의 아침으로 넘어가고, 「백합의 문」 뒤에도 이튿날 아침이 온다', async () => {
  const { completionScenes } = await import('../src/story/talkScenes.ts');
  const lily = completionScenes(MAIN);
  assert.ok(lily.some(s => s.kind === 'morning' && s.map === 'white-spring-hospice'), JSON.stringify(lily));
  const spring = completionScenes(QUESTS.find(q => q.id === 'clouded-spring'));
  assert.ok(spring.some(s => s.kind === 'morning' && s.map === 'white-spring-hospice'), JSON.stringify(spring));
});

// ── 5장 메인 3 「하얀 샘의 약속」 ─────────────────────────────────────────

const SPRING_DEF = QUESTS.find(q => q.id === 'clouded-spring');
const PROMISE = QUESTS.find(q => q.id === 'white-spring-promise');
const springDone = { ...continueMainQuest(DONE), 'clouded-spring': { status: 'done', count: 1, step: SPRING_DEF.steps.length - 1 } };
const promiseStart = continueMainQuest(springDone);
const promiseAt = step => ({ ...springDone, 'white-spring-promise': { status: 'active', count: 0, step } });
const PROMISE_DONE = { ...springDone, 'white-spring-promise': { status: 'done', count: 1, step: PROMISE.steps.length - 1 } };

test('「흐려진 샘」을 마치면 「하얀 샘의 약속」을 저절로 받고, 작은 단락 넷과 일지가 맞고, 보상에 물약·최대 체력·승급 재료가 없다', async () => {
  const { springPromiseStep } = await import('../src/story/chapterFive.ts');
  const { ITEMS } = await import('../src/items/inventory.ts');
  assert.equal(springPromiseStep(promiseStart), 0);
  assert.equal(PROMISE.main, true);
  assert.equal(PROMISE.requires, 'clouded-spring');
  assert.equal(PROMISE.turnIn, 'mirel');
  assert.deepEqual(PROMISE.sections.map(s => s.steps), [2, 2, 2, 2]);
  assert.equal(PROMISE.sections.reduce((n, s) => n + s.steps, 0), PROMISE.steps.length);
  assert.equal(QUEST_JOURNAL['white-spring-promise'].log.length, PROMISE.steps.length + 1);
  assert.equal(QUEST_JOURNAL['white-spring-promise'].sections.length, PROMISE.sections.length);
  assert.ok(PROMISE.rewardXp > 0 && PROMISE.rewardGold > 0);
  assert.equal(PROMISE.rewardFlask, undefined);
  assert.equal(PROMISE.rewardPromote, undefined);
  assert.equal(PROMISE.rewardEnhance, undefined);
  assert.equal(PROMISE.steps.some(s => s.rewardSkill), false, '이 퀘스트는 기술을 가르치지 않는다');
  // 중간 보상은 미렐이 써 준 통행 증표(기념품)와 경험치·골드. 마지막 단계에는 없다.
  const mid = PROMISE.steps.findIndex(s => s.reward);
  assert.equal(mid, 5);
  assert.deepEqual(PROMISE.steps[mid].reward.items, [{ id: 'pilgrim-cart-pass', count: 1 }]);
  assert.equal(ITEMS['pilgrim-cart-pass'].kind, 'keepsake');
  assert.equal(ITEMS['pilgrim-cart-pass'].sellPrice, 0);
  assert.equal(PROMISE.steps.at(-1).reward, undefined);
});

test('「하얀 샘의 약속」을 처음부터 끝까지 진행할 수 있다', async () => {
  const { springPromiseStep, mirelAtTownGate, springPromiseDone } = await import('../src/story/chapterFive.ts');
  let state = promiseStart;
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const talk = npc => { const r = talkTo(npc, state); assert.ok(r, npc); state = r.state; return r; };

  // 단계 0: 검사를 권하는 수사 (고르기 없이 정해진 거절). 메인 3부터 마당에 선다.
  assert.equal(chapterFiveNpcs(springDone, 'white-spring-hospice').some(n => n.id === 'hospice-examiner'), false, '메인 3 전에는 없다');
  assert.ok(chapterFiveNpcs(state, 'white-spring-hospice').some(n => n.id === 'hospice-examiner'));
  talk('hospice-examiner');
  // 단계 1: 구석 병상
  assert.deepEqual(chapterFiveSpots(state, 'white-spring-hospice'), []);
  assert.deepEqual(chapterFiveSpots(state, HOSPICE_WARD).map(s => s.id), ['story-corner-bed']);
  inspect('corner-bed', HOSPICE_WARD);
  // 단계 2~3: 미렐, 원장
  talk('mirel');
  talk('lily-abbess');
  // 단계 4: 광장의 사제
  assert.equal(springPromiseStep(state), 4);
  assert.ok(chapterFiveNpcs(state, 'white-spring-town').some(n => n.id === 'lily-priest'));
  talk('lily-priest');
  // 단계 5: 미렐의 통행 증표 (중간 보상)
  const pass = talk('mirel');
  assert.equal(pass.stepDone?.reward?.items?.[0]?.id, 'pilgrim-cart-pass');
  assert.ok(pass.lines.some(line => line.illustration === 'pilgrim-cart-pass'));
  // 단계 6: 원장과 작별. 미렐은 먼저 서문에 내려가 있다.
  assert.equal(mirelAtTownGate(state), true);
  assert.equal(chapterFiveNpcs(state, 'white-spring-hospice').some(n => n.id === 'mirel'), false);
  assert.ok(chapterFiveNpcs(state, 'white-spring-town').some(n => n.id === 'mirel'));
  talk('lily-abbess');
  // 단계 7: 서문의 미렐
  const end = talk('mirel');
  assert.equal(end.completed?.id, 'white-spring-promise');
  assert.equal(springPromiseDone(state), true);
  assert.equal(end.next?.id, 'return-square', '6장 메인 1 「다시 밟는 광장」이 이어서 받아진다');
  assert.equal(mirelAtTownGate(state), false);
  assert.ok(chapterFiveNpcs(state, 'white-spring-hospice').some(n => n.id === 'mirel'), '마친 뒤 치유원으로 돌아온다');
  assert.equal(chapterFiveNpcs(state, 'white-spring-town').some(n => n.id === 'mirel'), false);
});

test('「하얀 샘의 약속」: 사람과 살펴보는 자리는 걸을 수 있고, 말을 거는 사람은 다른 사람과 겹치지 않는다', async () => {
  const T = await import('../src/world/whiteSpringTown.ts');
  for (let step = 0; step <= PROMISE.steps.length; step++) {
    const state = step === PROMISE.steps.length ? PROMISE_DONE : promiseAt(step);
    for (const map of ['white-spring-hospice', HOSPICE_WARD, 'white-spring-town']) {
      const people = chapterTwoNpcs(state, map) ?? [];
      for (const npc of people) assert.ok(open(map)(talkSpot(npc).x, talkSpot(npc).y), `${map} 단계 ${step}: ${npc.id}`);
      for (const spot of chapterTwoSpots(state, map) ?? []) assert.ok(open(map)(spot.x, spot.y), `${map} 단계 ${step}: ${spot.id}`);
      const target = PROMISE.steps[step]?.npc;
      const who = people.find(n => n.id === target);
      if (!who) continue;
      for (const other of people) {
        if (other.id === who.id) continue;
        const a = talkSpot(who), b = talkSpot(other);
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 200, `${map} 단계 ${step}: ${who.id} ↔ ${other.id}`);
      }
    }
  }
  assert.ok(open('white-spring-town')(T.TOWN_GATE_DUSK.x, T.TOWN_GATE_DUSK.y));
});

test('「하얀 샘의 약속」 사람은 평소 대사가 있고, 아직 드러나지 않은 말을 쓰지 않는다', () => {
  const words = ['이오르하', '균열', '공허', '태초', '계승자', '아우레아', '콘클라베'];
  const states = [promiseAt(0), promiseAt(2), promiseAt(6), promiseAt(7), PROMISE_DONE];
  for (const state of states) {
    for (const def of CHAPTER_FIVE_CAST) assert.ok((chapterTwoDialogue(def.id, state) ?? chapterFiveDialogue(def.id, state))?.length, def.id);
  }
  const texts = [
    ...PROMISE.steps.flatMap(s => s.lines ?? []), ...PROMISE.done, ...PROMISE.offer, ...CHAPTER_FIVE_INSPECTIONS['story-corner-bed'],
    ...states.flatMap(state => CHAPTER_FIVE_CAST.flatMap(d => chapterFiveDialogue(d.id, state) ?? [])),
  ].map(l => l.text).join('\n');
  for (const word of words) assert.ok(!texts.includes(word), word);
});

test('「하얀 샘의 약속」을 마치면 해 질 녘 서문으로 넘어가고, 5장 끝 카드가 뜬다', async () => {
  const { completionScenes } = await import('../src/story/talkScenes.ts');
  const { reachedChapterCards } = await import('../src/story/chapterCards.ts');
  const scenes = completionScenes(PROMISE);
  assert.ok(scenes.some(s => s.kind === 'morning' && s.map === 'white-spring-town'), JSON.stringify(scenes));
  assert.ok(scenes.some(s => s.kind === 'callout' && s.text.includes('5장 끝')));
  assert.equal(reachedChapterCards(PROMISE_DONE, () => true).at(-1), 'end-5');
  assert.equal(reachedChapterCards(springDone, () => true).includes('end-5'), false);
});

test('치유원은 마당에서 병실로, 병실에서 약초실과 기도실로 오간다', () => {
  const courtyard = MAPS['white-spring-hospice'];
  const ward = HOSPICE_ROOMS[HOSPICE_WARD];
  assert.equal(courtyard.interactables.find(spot => spot.id === 'door-hospice-ward').enter.to, HOSPICE_WARD);
  assert.equal(ward.props.filter(prop => prop.texture === 'white-spring-bed').length, 4);
  for (const room of Object.values(HOSPICE_ROOMS)) {
    assert.ok(open(room.id)(room.spawn.x, room.spawn.y));
    for (const spot of room.interactables) {
      assert.ok(open(room.id)(spot.x, spot.y), spot.id);
      if (spot.enter) assert.ok(open(spot.enter.to)(spot.enter.at.x, spot.enter.at.y), spot.id);
    }
  }
  assert.ok(ward.interactables.some(spot => spot.enter?.to === HOSPICE_HERB_ROOM));
  assert.ok(ward.interactables.some(spot => spot.enter?.to === HOSPICE_PRAYER_ROOM));
  const prayerRoom = HOSPICE_ROOMS[HOSPICE_PRAYER_ROOM];
  const angel = prayerRoom.props.find(prop => prop.texture === 'hospice-petal-angel');
  assert.ok(angel?.footprint);
  assert.ok(!open(prayerRoom.id)(angel.x, angel.y), '석상을 통과할 수 없다');
  assert.match(prayerRoom.interactables.find(spot => spot.id === 'hospice-prayer-altar').inspect.text, /꽃잎/);
});

test('하얀 샘 성읍: 여관의 숙박 자리와 관청의 출입구·접수 시설에 닿을 수 있다', () => {
  const town = MAPS['white-spring-town'];
  const door = town.interactables.find(spot => spot.enter?.to === WHITE_SPRING_HALL_ID);
  assert.ok(open(town.id)(door.x, door.y));
  assert.ok(doorLock(atStep(4), town.id, WHITE_SPRING_HALL_ID)?.callout);
  assert.equal(doorLock(DONE, town.id, WHITE_SPRING_HALL_ID), undefined);
  for (const id of [WHITE_SPRING_INN_ID, WHITE_SPRING_HALL_ID]) {
    const room = MAPS[id];
    assert.ok(open(id)(room.spawn.x, room.spawn.y));
    for (const spot of room.interactables) assert.ok(open(id)(spot.x, spot.y), spot.id);
  }
  const { at } = REST_POINTS['white-spring-inn'];
  assert.ok(open(WHITE_SPRING_INN_ID)(at.x, at.y));
  assert.deepEqual(MAPS[WHITE_SPRING_HALL_ID].interactables.filter(spot => spot.inspect).map(spot => spot.id),
    ['hall-reception', 'hall-notice-board', 'hall-arrival-register']);
});
