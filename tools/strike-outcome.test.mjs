import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK } from '../src/config.ts';
import { strikeGuard, strikeOutcome } from '../src/combat/strikeOutcome.ts';

const NOW = 10_000;

/** 오른쪽을 보는 주인공, 막지도 피하지도 않는 상태. */
function hero(over = {}) {
  return {
    x: 0, y: 0, dir: 'right',
    invulnerableUntil: 0,
    attacking: false,
    dodgeProgress: 1,
    dodgeOrigin: { x: 0, y: 0 },
    dodgeStartedAt: undefined,
    justDodged: false,
    justDodgeWindow: 200,
    unboundUntil: 0,
    blocking: false,
    parryStartedAt: -Infinity,
    perfectWindowMs: BLOCK.whiffPerfectWindowsMs[0],
    parryMultiUntil: 0,
    guardDeflectUntil: 0,
    guardPoseUntil: 0,
    parryGraceUntil: 0,
    parriedBefore: false,
    ...over,
  };
}

/** 오른쪽 앞(정면) 300 px에서 친 근접 공격. */
function enemy(over = {}) {
  return { x: 300, y: 0, elite: false, charging: false, lastStrikeAt: NOW, ...over };
}

function outcome({ h = {}, e = {}, hit, reaches = () => true, now = NOW } = {}) {
  return strikeOutcome({ now, hit, enemy: enemy(e), hero: hero(h), reaches });
}

/** (fromX, fromY)에서 주인공 쪽으로 날아온 투사체. */
function shot(fromX, fromY) {
  const len = Math.hypot(fromX, fromY);
  return { fromX, fromY, toX: 0, toY: 0, radiusX: 20, radiusY: 20, dx: -fromX / len, dy: -fromY / len };
}

test('막지도 피하지도 않으면 맞는다', () => {
  assert.deepEqual(outcome(), { kind: 'hit' });
});

test('공격이 닿기 직전에 피했고 원래 자리에 닿는 공격이었으면 저스트 회피다', () => {
  const dodged = { dodgeStartedAt: NOW - 50, dodgeProgress: 0.3, invulnerableUntil: NOW + 200, dodgeOrigin: { x: 5, y: 5 } };
  assert.equal(outcome({ h: dodged }).kind, 'just-dodge');
  // 원래 자리에 닿지 않는 공격이었으면 그냥 회피 무적으로 피한 것이다.
  const fromOrigin = (x, y) => !(x === 5 && y === 5);
  assert.deepEqual(outcome({ h: dodged, reaches: fromOrigin }), { kind: 'miss', reason: 'invulnerable' });
  // 이번 회피에서 이미 저스트 회피가 났으면 다시 나지 않는다.
  assert.deepEqual(outcome({ h: { ...dodged, justDodged: true } }), { kind: 'miss', reason: 'invulnerable' });
  // 너무 일찍 피했으면 저스트 회피가 아니다.
  assert.equal(outcome({ h: { ...dodged, dodgeStartedAt: NOW - 1000 } }).kind, 'miss');
});

test('닿지 않는 공격은 빗나가고, 패링 직후 보호 안에서는 피해만 막는다', () => {
  assert.deepEqual(outcome({ reaches: () => false }), { kind: 'miss', reason: 'out-of-reach' });
  assert.deepEqual(outcome({ h: { parryGraceUntil: NOW + 1 } }), { kind: 'miss', reason: 'parry-grace' });
});

test('막기 버튼을 누른 직후에는 정밀 패링, 조금 늦으면 불완전 막기, 창이 지나면 맞는다', () => {
  const perfect = outcome({ h: { blocking: true, parryStartedAt: NOW - BLOCK.whiffPerfectWindowsMs[0] } });
  assert.equal(perfect.kind, 'perfect-parry');
  assert.equal(perfect.response, 'melee');
  assert.equal(perfect.multi, false);
  // 패링 판정 창의 경계는 1 ms 차이로 갈린다.
  const late = outcome({ h: { blocking: true, parryStartedAt: NOW - BLOCK.whiffPerfectWindowsMs[0] - 1 } });
  assert.equal(late.kind, 'guard');
  assert.equal(outcome({ h: { blocking: true, parryStartedAt: NOW - BLOCK.windowMs - 1 } }).kind, 'hit');
  // 헛막기 연타로 짧아진 정밀 창을 따른다.
  assert.equal(outcome({ h: { blocking: true, parryStartedAt: NOW - 100, perfectWindowMs: 80 } }).kind, 'guard');
});

test('등 뒤에서 온 공격은 막지 못한다', () => {
  assert.equal(outcome({ h: { blocking: true, parryStartedAt: NOW }, e: { x: -300 } }).kind, 'hit');
});

test('몸이 겹칠 만큼 붙은 근접 공격은 정면에서 온 것으로 치지만 투사체는 그렇지 않다', () => {
  const behind = { x: -10, y: 0 };
  const melee = outcome({ h: { blocking: true, parryStartedAt: NOW }, e: behind });
  assert.equal(melee.kind, 'perfect-parry');
  assert.equal(melee.guard.overlapping, true);
  const projectile = outcome({ h: { blocking: true, parryStartedAt: NOW }, e: behind, hit: shot(-300, 0) });
  assert.equal(projectile.kind, 'hit');
});

test('몸이 닿을 만큼 붙어도 등 뒤에 선 적의 공격은 막지 못하고, 옆과 스쳐 지나가는 돌진은 막는다', () => {
  const block = { blocking: true, parryStartedAt: NOW };
  const spots = { right: [-60, 0], left: [60, 0], up: [0, 40], down: [0, -40] };
  for (const [dir, [x, y]] of Object.entries(spots)) {
    assert.equal(outcome({ h: { ...block, dir }, e: { x, y } }).kind, 'hit', `${dir}: 정밀 막기`);
    assert.equal(outcome({ h: { unboundUntil: NOW + 1, dir }, e: { x, y } }).kind, 'hit', `${dir}: 차지 패링`);
    assert.equal(outcome({ h: { ...block, dir }, e: { x, y, charging: true } }).kind, 'perfect-parry', `${dir}: 돌진`);
  }
  // 바로 옆에 붙어 조준이 위아래로 흔들린 적은 그대로 정면으로 친다.
  assert.equal(outcome({ h: block, e: { x: 0, y: -40 } }).kind, 'perfect-parry');
  assert.equal(outcome({ h: block, e: { x: -10, y: -45 } }).kind, 'perfect-parry');
});

test('정밀 패링한 투사체는 되돌려 보내고, 부채꼴 가루는 받아치기만 한다', () => {
  const reflect = outcome({ h: { blocking: true, parryStartedAt: NOW }, e: { x: 600 }, hit: shot(600, 0) });
  assert.equal(reflect.kind, 'perfect-parry');
  assert.equal(reflect.response, 'reflect');
  assert.equal(reflect.guard.ranged, true);
  const cone = { ...shot(200, 0), cone: { range: 260, halfAngle: 0.6 } };
  const powder = outcome({ h: { blocking: true, parryStartedAt: NOW }, e: { x: 200 }, hit: cone });
  assert.equal(powder.kind, 'perfect-parry');
  assert.equal(powder.response, 'none');
});

test('정예·보스의 돌진을 받아 내면 꺾지 않고 직진 통과시킨다', () => {
  const block = { blocking: true, parryStartedAt: NOW };
  assert.equal(outcome({ h: block, e: { elite: true, charging: true } }).guard.pass, 'straight');
  assert.equal(outcome({ h: block, e: { elite: true, charging: false } }).guard.pass, undefined);
  assert.equal(outcome({ h: block, e: { elite: false, charging: true } }).guard.pass, undefined);
});

test('차지 패링 창 안에서는 정면 공격을 차지 패링으로 받고, 뒤에서 온 공격은 그렇지 않다', () => {
  assert.equal(outcome({ h: { unboundUntil: NOW + 1 } }).kind, 'charge-parry');
  assert.equal(outcome({ h: { unboundUntil: NOW + 1 }, e: { x: -300 } }).kind, 'hit');
  assert.equal(outcome({ h: { unboundUntil: NOW } }).kind, 'hit');
});

test('동시 다중 타격은 막기 자세를 지킬 때만, 같은 적은 한 번만 연쇄로 받아친다', () => {
  const stance = { parryMultiUntil: NOW, guardPoseUntil: NOW + 50 };
  const chained = outcome({ h: stance });
  assert.equal(chained.kind, 'perfect-parry');
  assert.equal(chained.multi, true);
  assert.equal(outcome({ h: { ...stance, parriedBefore: true } }).kind, 'hit');
  // 투사체는 같은 적이 쏜 것도 다시 받아친다.
  assert.equal(outcome({ h: { ...stance, parriedBefore: true }, e: { x: 600 }, hit: shot(600, 0) }).kind, 'perfect-parry');
  assert.equal(outcome({ h: { ...stance, attacking: true } }).kind, 'hit');
  assert.equal(outcome({ h: { ...stance, dodgeProgress: 0.5 } }).kind, 'hit');
  assert.equal(outcome({ h: { ...stance, parryMultiUntil: NOW - 1 } }).kind, 'hit');
  assert.equal(outcome({ h: stance, e: { x: -300 } }).kind, 'hit');
});

test('회피 무적 중에는 저스트 회피가 아닌 공격이 모두 빗나간다', () => {
  assert.deepEqual(outcome({ h: { invulnerableUntil: NOW + 1, blocking: true, parryStartedAt: NOW } }),
    { kind: 'miss', reason: 'invulnerable' });
});

test('밀려날 방향은 공격이 온 반대쪽이고, 적은 주인공 반대쪽으로 민다', () => {
  const g = strikeGuard(undefined, enemy({ x: 300, y: 40 }), { x: 0, y: 0, dir: 'right' });
  assert.equal(g.awayX, -1);
  assert.equal(g.awayY, -0.25);
  assert.equal(g.enemyPushX, 1);
  assert.equal(g.enemyPushY, 0.25);
  // 투사체는 날아온 방향 반대쪽에서 온 것으로 친다.
  const s = strikeGuard(shot(-500, 0), enemy({ x: -500 }), { x: 0, y: 0, dir: 'left' });
  assert.equal(s.inFront, true);
  assert.equal(s.awayX, 1);
});

test('여러 적·다중 투사체·빠른 연타 공격도 타이밍만 맞으면 빈틈없이 모두 정밀 패링할 수 있다', async () => {
  const { HeroGuard } = await import('../src/scenes/game/hero/HeroGuard.ts');
  const g = new HeroGuard();

  // 1) 적 A와 적 B가 95ms 간격으로 거의 동시에 덮치는 다수전: 1타 정밀 패링 후 2타도 multiParryGraceMs(110ms) 안에서 연쇄 정밀 패링
  g.startParry(1000);
  g.settle(1080, false, false);
  const foeA = { id: 'A' };
  const hitA = strikeOutcome({
    now: 1080,
    enemy: enemy({ x: 180, y: 0 }),
    hero: hero({
      blocking: g.blocking,
      parryStartedAt: g.parryStartedAt,
      perfectWindowMs: g.activePerfectWindowMs,
      parryMultiUntil: g.parryMultiUntil,
      guardDeflectUntil: g.guardDeflectUntil,
      guardPoseUntil: g.guardPoseUntil,
      parryGraceUntil: g.parryGraceUntil,
      parriedBefore: g.parryMultiHitEnemies.has(foeA),
    }),
    reaches: () => true,
  });
  assert.equal(hitA.kind, 'perfect-parry');
  g.land(1080);
  g.perfect(1080, foeA);
  g.deflect(1080, 165);

  const foeB = { id: 'B' };
  const hitB = strikeOutcome({
    now: 1175,
    enemy: enemy({ x: 160, y: 30 }),
    hero: hero({
      blocking: g.blocking,
      parryStartedAt: g.parryStartedAt,
      perfectWindowMs: g.activePerfectWindowMs,
      parryMultiUntil: g.parryMultiUntil,
      guardDeflectUntil: g.guardDeflectUntil,
      guardPoseUntil: g.guardPoseUntil,
      parryGraceUntil: g.parryGraceUntil,
      parriedBefore: g.parryMultiHitEnemies.has(foeB),
    }),
    reaches: () => true,
  });
  assert.equal(hitB.kind, 'perfect-parry');
  assert.equal(hitB.multi, true, '95ms 뒤 두 번째 적 공격도 무음 누락 없이 연쇄 정밀 패링');

  // 2) 빠른 연타(130ms 간격 4연속): 정밀 패링마다 쿨타임이 즉시 0ms로 초기화되어 매 타 정밀 패링 가능
  let t = 2000;
  for (let i = 0; i < 4; i++) {
    assert.equal(g.ready(t), true, `${i + 1}타 직전 즉시 막기 가능`);
    g.startParry(t);
    g.settle(t + 60, false, false);
    const res = strikeOutcome({
      now: t + 60,
      enemy: enemy({ x: 180, y: 0 }),
      hero: hero({ blocking: g.blocking, parryStartedAt: g.parryStartedAt, perfectWindowMs: g.activePerfectWindowMs }),
      reaches: () => true,
    });
    assert.equal(res.kind, 'perfect-parry', `${i + 1}타 정밀 패링 성공`);
    g.land(t + 60);
    g.perfect(t + 60, { id: `rapid-${i}` });
    t += 130;
  }

  // 3) 초근접 돌진 보스가 몸 옆 55px까지 스쳐 지나가도 정면 타이밍 패링이 뚫리지 않는다
  const closeRush = outcome({ h: { blocking: true, parryStartedAt: NOW - 40 }, e: { x: -55, y: 10, elite: true, charging: true } });
  assert.equal(closeRush.kind, 'perfect-parry');
  assert.equal(closeRush.guard.overlapping, true);
});

test('진홍 안광 근접 공격(chargeOnly)은 일반 패링·불완전 막기를 뚫고 차지 패링으로만 막는다', () => {
  const crimsonHit = { fromX: 160, fromY: 0, toX: 0, toY: 0, radiusX: 80, radiusY: 50, dx: -1, dy: 0, chargeOnly: true };
  // 일반 정밀 패링 창 안이어도 피격된다
  assert.equal(outcome({ hit: crimsonHit, h: { blocking: true, parryStartedAt: NOW - 40 } }).kind, 'hit');
  // 불완전 막기 상태여도 피격된다
  assert.equal(outcome({ hit: crimsonHit, h: { blocking: true, parryStartedAt: NOW - BLOCK.perfectWindowMs - 50 } }).kind, 'hit');
  // 차지 패링(unbound) 창 안이면 막아 낸다
  assert.equal(outcome({ hit: crimsonHit, h: { unboundUntil: NOW + 80 } }).kind, 'charge-parry');
});
