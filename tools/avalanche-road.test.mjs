import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AVALANCHE, AvalancheRun, insideFall, insideShelter } from '../src/story/avalancheRoad.ts';
import { AVALANCHE_CART_START, AVALANCHE_ZONES } from '../src/world/blizzardPass.ts';

const anywhere = () => true;
const DT = 1 / 60;
const FRAME = 1000 / 60;

/** 시온을 한 자리에 세워 두고 ms만큼 걸음을 돌린다. 생긴 일을 모두 돌려준다. */
function run(r, clock, hero, ms, { dodging = false, walkable = anywhere } = {}) {
  const events = [];
  for (let t = 0; t < ms; t += FRAME) {
    clock.now += FRAME;
    events.push(...r.step(clock.now, DT, hero, dodging, walkable));
  }
  return events;
}

/** 그 일이 생길 때까지 걸음을 돌린다(20초 안). 그때까지 생긴 일을 모두 돌려준다. */
function until(r, clock, hero, kind, opts = {}) {
  const events = [];
  for (let t = 0; t < 20000; t += FRAME) {
    const got = run(r, clock, hero, FRAME, opts);
    events.push(...got);
    if (got.some(e => e.kind === kind)) return events;
  }
  assert.fail(`${kind}가 일어나지 않았다`);
}

/** 시온을 그 자리의 바위 그늘 안에 세운다(수레는 followGap 거리에서 멈춘다). */
const shelterHero = zone => ({ x: zone.shelter.x + 60, y: zone.shelter.y });

test('수레는 시온을 따라오고 followGap 안에서는 서 있는다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  const hero = { x: AVALANCHE_CART_START.x + 50, y: AVALANCHE_CART_START.y };
  run(r, clock, hero, 500);
  assert.deepEqual(r.cart, AVALANCHE_CART_START, '가까우면 움직이지 않는다');
  // 트리거를 넘지 않도록 아래로 멀리 선다.
  const far = { x: AVALANCHE_CART_START.x, y: AVALANCHE_CART_START.y + 600 };
  run(r, clock, far, 500);
  const moved = r.cart.y - AVALANCHE_CART_START.y;
  assert.ok(moved > 0 && moved <= AVALANCHE.cartSpeed * .5 + 1, `cartSpeed를 넘지 않는다 (${moved})`);
  run(r, clock, far, 5000);
  assert.equal(r.phase, 'lead');
  assert.ok(Math.abs(Math.hypot(far.x - r.cart.x, far.y - r.cart.y) - AVALANCHE.followGap) < 1, 'followGap에서 멈춘다');
});

test('막힌 땅으로는 수레가 가지 않는다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  run(r, clock, { x: AVALANCHE_CART_START.x + 600, y: AVALANCHE_CART_START.y }, 2000, { walkable: () => false });
  assert.deepEqual(r.cart, AVALANCHE_CART_START);
});

test('트리거를 넘으면 예고, warningMs 뒤에 쏟아지고 fallMs 뒤에 땅에 닿는다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  const zone = AVALANCHE_ZONES[0];
  const trigger = zone.fall.x - AVALANCHE.triggerAhead;
  assert.ok(AVALANCHE_CART_START.x < trigger, '수레가 처음 서 있는 자리는 트리거 앞이다');
  const before = run(r, clock, { x: trigger - 1, y: AVALANCHE_CART_START.y + 100 }, 300);
  assert.equal(before.some(e => e.kind === 'warn'), false);
  const warn = run(r, clock, shelterHero(zone), FRAME);
  assert.deepEqual(warn.filter(e => e.kind === 'warn'), [{ kind: 'warn', zone: 0 }]);
  assert.equal(r.phase, 'warning');
  assert.ok(r.warning(clock.now) < .1);
  const fall = run(r, clock, shelterHero(zone), AVALANCHE.warningMs);
  assert.deepEqual(fall.filter(e => e.kind === 'fall'), [{ kind: 'fall', zone: 0 }]);
  assert.equal(r.phase, 'falling');
  const land = run(r, clock, shelterHero(zone), AVALANCHE.fallMs + FRAME);
  assert.equal(land.filter(e => e.kind === 'land').length, 1);
});

test('수레가 그늘 안이면 자리를 넘기고, 세 자리를 넘기면 끝난다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  const lands = [];
  for (const [i, zone] of AVALANCHE_ZONES.entries()) {
    // 그늘로 가서 수레가 따라와 그늘 안에 설 때까지 기다린 뒤 눈사태를 넘긴다.
    const events = run(r, clock, shelterHero(zone), 3000 + AVALANCHE.warningMs + AVALANCHE.fallMs);
    assert.ok(insideShelter(zone, r.cart.x, r.cart.y) || r.zone > i, `자리 ${i}: 수레가 그늘에 있다`);
    lands.push(...events.filter(e => e.kind === 'land'));
  }
  assert.equal(lands.length, 3);
  assert.ok(lands.every(e => e.cartSafe && !e.heroHit), '그늘의 시온은 맞지 않는다');
  assert.equal(r.phase, 'done');
  assert.equal(r.zone, 3);
  assert.deepEqual(run(r, clock, shelterHero(AVALANCHE_ZONES[2]), 1000).filter(e => e.kind !== 'done'), [], '끝난 뒤에는 아무 일도 없다');
});

test('수레가 그늘 밖이면 묻혀서 파낸 뒤 자리 앞에 다시 선다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  const zone = AVALANCHE_ZONES[0];
  // 쏟아지는 자리 한가운데에 서면 수레도 그 곁(그늘 밖)에 선다. 시온은 구르는 중이라 맞지 않는다.
  const middle = { x: zone.fall.x, y: zone.fall.y };
  const events = until(r, clock, middle, 'land', { dodging: true });
  const land = events.find(e => e.kind === 'land');
  assert.deepEqual(land, { kind: 'land', zone: 0, cartSafe: false, heroHit: false });
  assert.equal(r.buried, true);
  assert.equal(r.zone, 0);
  const cart = { ...r.cart };
  assert.deepEqual(run(r, clock, middle, AVALANCHE.digMs - 2 * FRAME, { dodging: true }).filter(e => e.kind === 'dug'), []);
  assert.deepEqual(r.cart, cart, '파내는 동안 수레는 움직이지 않는다');
  const dug = until(r, clock, middle, 'dug', { dodging: true });
  assert.deepEqual(dug.filter(e => e.kind === 'dug'), [{ kind: 'dug', zone: 0 }]);
  assert.equal(r.cart.x, zone.fall.x - AVALANCHE.restartBack);
  assert.equal(r.cart.y, AVALANCHE_CART_START.y);
  assert.equal(r.phase === 'lead' || r.phase === 'warning', true, '다시 예고를 기다린다');
});

test('쏟아지는 자리의 시온은 구르는 중이 아니면 맞는다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  const zone = AVALANCHE_ZONES[0];
  const middle = { x: zone.fall.x, y: zone.fall.y };
  assert.equal(insideFall(zone, middle.x, middle.y), true);
  const land = until(r, clock, middle, 'land').find(e => e.kind === 'land');
  assert.equal(land.heroHit, true);
});

test('쌓인 눈더미는 pileMs 뒤에 사라진다', () => {
  const r = new AvalancheRun();
  const clock = { now: 0 };
  const zone = AVALANCHE_ZONES[0];
  until(r, clock, shelterHero(zone), 'land');
  assert.equal(r.piles.length, 1);
  run(r, clock, shelterHero(zone), AVALANCHE.pileMs + 100);
  assert.equal(r.piles.length, 0);
});

test('바위 그늘은 쏟아지는 자리 밖, 아래쪽에 있다', () => {
  for (const zone of AVALANCHE_ZONES) {
    assert.equal(insideFall(zone, zone.shelter.x, zone.shelter.y), false);
    assert.ok(zone.shelter.y > zone.fall.y);
  }
  for (let i = 1; i < AVALANCHE_ZONES.length; i++) {
    const prev = AVALANCHE_ZONES[i - 1], zone = AVALANCHE_ZONES[i];
    assert.ok(zone.fall.x - AVALANCHE.triggerAhead > prev.shelter.x + prev.shelter.rx, `자리 ${i}: 앞 그늘에 서 있으면 다음 예고가 뜨지 않는다`);
  }
});
