// 4장 메인 1 단계 6: 서리갈기 곰의 기술 규칙(combat/frostMane.ts)과 손님 동료 브람의 기술(entities/npcCombat.ts, entities/companion.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FROST_MANE, cartFar, cartRunMs, cartStop, feastHeal, insideSlam, insideSlamOuterRing, nextBearSkill, slamCenter,
} from '../src/combat/frostMane.ts';
import { NpcFighter, fighterSkills } from '../src/entities/npcCombat.ts';
import { COMPANIONS, canEngage, interceptSpot, parseCompanion } from '../src/entities/companion.ts';
import { bramFightsAlong, frostManeActive } from '../src/story/chapterFour.ts';
import { guestCompanion } from '../src/story/chapterThree.ts';

const choice = (over = {}) => ({ now: 10000, readyAt: 0, hpRatio: 1, roared: false, distance: 600, cartReadyAt: 0, cartOpen: false, ...over });

test('곰은 쉴 차례면 기술을 쓰지 않고, 절반 아래에서 한 번 포효하고, 수레가 트였으면 수레로 달리고, 가까우면 내려찍는다', () => {
  assert.equal(nextBearSkill(choice({ readyAt: 20000, distance: 100 })), undefined, '쉴 차례');
  assert.equal(nextBearSkill(choice({ hpRatio: 0.49 })), 'roar');
  assert.equal(nextBearSkill(choice({ hpRatio: 0.49, roared: true, distance: 100 })), 'slam', '포효는 한 번');
  assert.equal(nextBearSkill(choice({ cartOpen: true, distance: 100 })), 'cart', '수레가 먼저');
  assert.equal(nextBearSkill(choice({ cartOpen: true, cartReadyAt: 20000, distance: 100 })), 'slam', '수레 돌진은 쉴 차례가 따로');
  assert.equal(nextBearSkill(choice({ distance: FROST_MANE.slam.range })), 'slam');
  assert.equal(nextBearSkill(choice({ distance: FROST_MANE.slam.range + 1 })), undefined, '멀면 다가가 할퀸다');
});

test('내려찍기는 몸 앞의 갈라진 땅 안만 맞힌다', () => {
  const body = { x: 1000, y: 1000 };
  const center = slamCenter(body, { x: 1, y: 0 });
  assert.equal(center.x, 1000 + FROST_MANE.slam.forward);
  assert.equal(center.y, 1000);
  assert.ok(insideSlam(center, center.x, center.y));
  assert.ok(insideSlam(center, center.x + FROST_MANE.slam.rx - 1, center.y));
  assert.ok(!insideSlam(center, center.x + FROST_MANE.slam.rx + 1, center.y));
  assert.ok(!insideSlam(center, center.x, center.y + FROST_MANE.slam.ry + 1));
  const down = slamCenter(body, { x: 0, y: 1 });
  assert.ok(down.y - body.y < FROST_MANE.slam.forward, '아래쪽은 바닥 원근으로 짧다');

  // 2차 바깥 서리 도넛 파동: 안쪽은 안전 지대, 도넛 고리만 피격, 고리 밖은 안전
  assert.equal(insideSlamOuterRing(center, center.x, center.y), false, '안쪽 중심은 안전 지대');
  assert.equal(insideSlamOuterRing(center, center.x + FROST_MANE.slam.outerInnerRx - 5, center.y), false, '안쪽 경계 내부는 안전');
  const midRing = (FROST_MANE.slam.outerInnerRx + FROST_MANE.slam.outerRx) / 2;
  assert.equal(insideSlamOuterRing(center, center.x + midRing, center.y), true, '도넛 고리 안쪽은 피격');
  assert.equal(insideSlamOuterRing(center, center.x + FROST_MANE.slam.outerRx + 5, center.y), false, '바깥 경계 너머는 안전');
});

test('수레 돌진은 수레 바로 앞에서 멈추고, 빠르기만큼 걸리며, 너무 가까우면 달리지 않는다', () => {
  const cart = { x: 3000, y: 1270 };
  const from = { x: 2400, y: 1270 };
  const stop = cartStop(from, cart);
  assert.equal(Math.round(Math.hypot(cart.x - stop.x, cart.y - stop.y)), FROST_MANE.cart.stopShort);
  assert.equal(Math.round(cartRunMs(from, stop)), Math.round((600 - FROST_MANE.cart.stopShort) / FROST_MANE.cart.speed * 1000));
  assert.ok(cartFar(from, cart));
  assert.ok(!cartFar({ x: cart.x - 100, y: cart.y }, cart));
  assert.deepEqual(cartStop({ x: cart.x - 50, y: cart.y }, cart), { x: cart.x - 50, y: cart.y }, '이미 붙어 있으면 그 자리');
  assert.equal(feastHeal(2000), Math.round(2000 * FROST_MANE.cart.healRatio));
  assert.equal(feastHeal(1), 1);
});

test('브람은 단계 6~7의 고갯길에서만 함께 싸우는 손님이고, 곰과 싸우는 차례는 단계 6이다', () => {
  const at = step => ({ 'refugee-column': { status: 'active', step, count: 0 } });
  for (const step of [5, 8]) assert.equal(bramFightsAlong(at(step), 'frost-ridge-road'), false, `단계 ${step}`);
  for (const step of [6, 7]) assert.equal(bramFightsAlong(at(step), 'frost-ridge-road'), true, `단계 ${step}`);
  assert.equal(bramFightsAlong(at(7), 'refugee-camp'), false, '야영지에서는 서 있는 사람');
  assert.equal(guestCompanion(at(6), 'frost-ridge-road'), 'bram');
  assert.equal(guestCompanion(at(6), 'refugee-camp'), undefined);
  assert.equal(frostManeActive(at(6), 'frost-ridge-road'), true);
  assert.equal(frostManeActive(at(7), 'frost-ridge-road'), false);
  assert.equal(COMPANIONS.bram.guest, true);
  assert.equal(parseCompanion('bram'), undefined, '손님은 저장하지 않는다');
});

test('브람은 보스도 노리고, 카야와 조안은 보스를 노리지 않는다', () => {
  const boss = { x: 0, y: 0, alive: true, boss: true };
  assert.equal(canEngage(boss, { x: 0, y: 0 }), false);
  assert.equal(canEngage(boss, { x: 0, y: 0 }, COMPANIONS.bram.fightsBosses), true);
  assert.equal(!!COMPANIONS.kaya.fightsBosses, false);
  assert.equal(!!COMPANIONS.joan.fightsBosses, false);
});

const position = { x: 0, y: 0 };
const clear = () => true;

test('브람의 어깨 밀치기는 바짝 붙은 적에게만, 쉴 차례를 지키며 나간다', () => {
  const { shove } = fighterSkills('bram');
  assert.ok(shove);
  const bram = new NpcFighter('bram');
  const foe = { id: 3, x: 90, y: 0, alive: true, attacking: false };
  const shoves = [], strikes = [];
  for (let now = 0; now <= 30000; now += 50) {
    const plan = bram.step(now, position, [foe], clear);
    if (plan.shove !== undefined) shoves.push(now);
    if (plan.strike !== undefined) strikes.push(now);
  }
  assert.ok(shoves.length >= 3, `밀치기 ${shoves.length}`);
  assert.ok(strikes.length > 0, '보통 칼질도 한다');
  for (let i = 1; i < shoves.length; i++) assert.ok(shoves[i] - shoves[i - 1] >= shove.cooldownMs, '쉴 차례');
  // 밀치기 거리 밖이면 밀치지 않는다.
  const far = new NpcFighter('bram');
  const distant = { ...foe, x: shove.range + 10 };
  let farShoves = 0;
  for (let now = 0; now <= 20000; now += 50) if (far.step(now, position, [distant], clear).shove !== undefined) farShoves++;
  assert.equal(farShoves, 0);
});

test('브람의 호통은 쉴 차례마다 range 안의 적에게 나가고, 막아서기는 주인공이 가까울 때 쉴 차례마다 한 번이다', () => {
  const { taunt, intercept } = fighterSkills('bram');
  assert.ok(taunt && intercept);
  const bram = new NpcFighter('bram');
  const foe = { id: 5, x: 250, y: 0, alive: true, attacking: false };
  const taunts = [];
  for (let now = 0; now <= 40000; now += 50) {
    const plan = bram.step(now, position, [foe], clear);
    if (plan.taunt !== undefined) taunts.push({ now, id: plan.taunt });
  }
  assert.ok(taunts.length >= 3, `호통 ${taunts.length}`);
  for (const t of taunts) assert.equal(t.id, 5);
  for (let i = 1; i < taunts.length; i++) assert.ok(taunts[i].now - taunts[i - 1].now >= taunt.cooldownMs);

  const guard = new NpcFighter('bram');
  assert.equal(guard.intercept(0, position, { x: intercept.range + 1, y: 0 }), false, '멀면 못 막는다');
  assert.equal(guard.intercept(0, position, { x: 100, y: 0 }), true);
  assert.equal(guard.intercept(1000, position, { x: 100, y: 0 }), false, '쉴 차례');
  assert.equal(guard.intercept(intercept.cooldownMs, position, { x: 100, y: 0 }), true);
  assert.equal(new NpcFighter('kaya').intercept(0, position, { x: 10, y: 0 }), false, '카야는 막아서기가 없다');
});

test('막아서기 자리는 주인공에게서 일격이 오는 쪽이다', () => {
  const spot = interceptSpot({ x: 100, y: 100 }, { x: 300, y: 100 });
  assert.deepEqual(spot, { x: 160, y: 100 });
  const up = interceptSpot({ x: 100, y: 100 }, { x: 100, y: 0 });
  assert.equal(up.x, 100);
  assert.ok(up.y < 100 && up.y > 40, '세로는 짧게');
});
