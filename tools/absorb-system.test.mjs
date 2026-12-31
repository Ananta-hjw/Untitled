import assert from 'node:assert/strict';
import test from 'node:test';
import { AbsorbSystem } from '../src/scenes/game/systems/AbsorbSystem.ts';
import { ABSORB, NO_ABSORB } from '../src/combat/absorb.ts';
import { BOSS } from '../src/combat/bossPattern.ts';

/** 그린 것을 세기만 하는 판 */
function painter() {
  const p = { calls: 0, depth: undefined };
  for (const name of ['clear', 'lineBetween', 'fillCircle', 'fillEllipse', 'strokeEllipse', 'fillPoints']) p[name] = () => { p.calls += 1; return p; };
  p.lineStyle = () => p;
  p.fillStyle = () => p;
  p.setDepth = (d) => { p.depth = d; return p; };
  return p;
}

function enemy(kind, x, y, hp = 100) {
  return {
    kind, untouchable: false, stagger: undefined, boss: false, phase: 1, stats: { defense: 1, damage: 10 },
    character: {
      alive: true, x, y, hp, maxHp: hp,
      hurt(amount) { this.hp -= amount; if (this.hp <= 0) { this.hp = 0; this.alive = false; } return !this.alive; },
    },
    chilledUntil: undefined,
    chill(until) { this.chilledUntil = until; },
    chilled(time) { return this.chilledUntil !== undefined && time < this.chilledUntil; },
  };
}

function setup({ enemies = [], wallAt = Infinity } = {}) {
  const log = { hud: [], callouts: [], popups: [], damage: [], resolved: [], dust: 0, roars: [] };
  const noop = () => {};
  const host = {
    graphics: (depth) => { const p = painter(); if (depth !== undefined) p.setDepth(depth); return p; },
    hero: { x: 0, y: 0, alive: true },
    blade: () => ({ base: { x: 0, y: -40 }, tip: { x: 60, y: -40 } }),
    swing: () => undefined,
    enemies,
    shotImmune: () => false,
    clearPath: (x1, y1, x2) => x2 < wallAt,
    heroDamageMax: () => 20,
    resonanceDamage: () => 1,
    impacts: { dust: () => { log.dust += 1; }, thrustCone: noop, impact: noop, slashCut: noop, screenFlash: noop, parryBurst: noop },
    hud: (info) => log.hud.push(info),
    callout: (text) => log.callouts.push(text),
    popup: (x, y, text) => log.popups.push(text),
    showDamage: (x, y, amount) => log.damage.push(amount),
    resolveHit: (e, died) => log.resolved.push({ e, died }),
    bossRoar: (e) => log.roars.push(e),
  };
  const system = new AbsorbSystem(host);
  system.build();
  return { system, host, log };
}

test('되돌린 공격을 다시 쳐 내는 적에게는 피해가 들어가지 않고 공격만 사라진다', () => {
  const foe = enemy('frost-beetle', 200, 0);
  foe.volleys = () => true;
  const { system, log } = setup({ enemies: [foe] });
  system.reflect(foe, 0, 0, 1, 0, false, 1, 0);
  for (let i = 0; i < 60; i++) system.updateShots(i * 16, 0.016);
  assert.deepEqual([system.shots.length, log.damage, foe.character.hp], [0, [], 100]);
});

test('정밀 패링마다 한 단씩 담기고(상한까지), 맞거나 불완전하게 막으면 흩어진다', () => {
  const { system, log } = setup();
  assert.equal(system.active, undefined);
  system.gain('frost-beetle', 1);
  assert.deepEqual(system.state, { tier: 1, element: 'frost', charged: true });
  assert.equal(log.hud.at(-1).tier, 1);
  system.gain('slime', 9);
  assert.equal(system.state.tier, ABSORB.maxTier, '최대 단수를 넘지 않는다');
  assert.equal(system.banner().elementReady, true);
  assert.equal(system.lose(), true);
  assert.equal(system.state, NO_ABSORB);
  assert.equal(log.hud.at(-1), undefined, 'HUD 뱃지가 사라진다');
  assert.equal(system.lose(), false, '담긴 힘이 없으면 흩어질 것도 없다');
  // 잔광을 되찾기 전의 상한
  system.gain('slime', 3, 1);
  assert.equal(system.state.tier, 1);
});

test('7단의 속성은 그 칼질의 첫 적에게 한 번만 실리고, consume은 0단으로 소모한다', () => {
  const { system } = setup();
  const a = enemy('slime', 0, 0), b = enemy('slime', 10, 0);
  system.gain('slime', 6);
  assert.equal(system.claimElement({ absorb: system.state }, a), false, '7단이 아니면 싣지 않는다');
  system.gain('slime', 1);
  const trace = { absorb: system.state };
  assert.equal(system.claimElement(trace, a), true);
  assert.equal(system.claimElement(trace, a), true, '같은 적에게는 그 칼질 동안 계속 실린 것으로 본다');
  assert.equal(system.claimElement(trace, b), false);
  assert.equal(system.state.charged, false, '쓰고 나면 속성은 비고');
  assert.equal(system.state.tier, 7, '단수는 그대로');
  assert.equal(system.claimElement({ absorb: { tier: 7, element: 'force', charged: true } }, b), false, '칼에 속성이 남아 있지 않으면 싣지 않는다');
  system.consume();
  assert.equal(system.state, NO_ABSORB);
});

test('서리 일격은 적을 얼리고, 부식 일격은 웅덩이를 남겨 위에 선 적을 갉는다', () => {
  const target = enemy('slime', 300, 300);
  const { system, log } = setup({ enemies: [target] });
  system.release({ tier: 7, element: 'frost', charged: true }, target, 300, 260, { x: 1, y: 0 }, false, 1000);
  assert.equal(target.chilledUntil, 1000 + ABSORB.frost.chillMs[7]);
  assert.deepEqual(log.popups, ['얼어붙음']);
  assert.match(log.callouts[0], /일격 \(7단\)$/);
  system.release({ tier: 2, element: 'corrosion', charged: true }, target, 300, 260, { x: 1, y: 0 }, false, 1000);
  assert.equal(system.pools.length, 1);
  system.update(1000 + ABSORB.corrosion.tickMs);
  const expected = Math.round(20 * ABSORB.corrosion.tickRatio[2]);
  assert.deepEqual(log.damage, [expected]);
  assert.equal(target.character.hp, 100 - expected);
  system.update(1000 + ABSORB.corrosion.poolMs);
  assert.equal(system.pools.length, 0, '시간이 다 되면 웅덩이가 마른다');
});

test('되돌린 원거리 공격은 그 방향으로 날아가 경로의 첫 적에게 맞고, 벽에서는 흩어진다', () => {
  const shooter = enemy('shoal-toad', 200, 0);
  const { system, log } = setup({ enemies: [shooter] });
  system.reflect(shooter, 0, 0, 1, 0, false, 1, 0);
  assert.equal(system.shots.length, 1);
  assert.equal(system.shots[0].damage, Math.round(Math.max(20, 10) * 3.2), '주인공의 최대 피해와 쏜 공격 중 큰 쪽의 3.2배');
  for (let i = 0; i < 30 && system.shots.length; i++) system.updateShots(i * 16, 0.016);
  assert.equal(system.shots.length, 0);
  assert.deepEqual(log.damage, [64]);
  assert.equal(log.resolved[0].e, shooter);

  const walled = setup({ enemies: [enemy('shoal-toad', 400, 0)], wallAt: 100 });
  walled.system.reflect(shooter, 0, 0, 1, 0, true, 1, 0);
  assert.equal(walled.system.shots[0].damage, Math.round(20 * BOSS.unboundCounterScale), '차지 패링으로 되돌리면 더 세다');
  for (let i = 0; i < 30 && walled.system.shots.length; i++) walled.system.updateShots(i * 16, 0.016);
  assert.equal(walled.system.shots.length, 0);
  assert.deepEqual(walled.log.damage, [], '벽 너머의 적은 맞지 않는다');
  assert.equal(walled.log.dust, 1);
});

test('7단 속성 방출 폭발(물결 쇄도)과 부식의 집행자 반사탄 갑각 파열 보너스가 동작한다', () => {
  const a = enemy('undying-gardener', 300, 300, 200);
  const b = enemy('pondweed-creeper', 380, 300, 100);
  const { system, log } = setup({ enemies: [a, b] });
  system.release({ tier: 7, element: 'water', charged: true }, a, 300, 260, { x: 1, y: 0 }, false, 1000, true);
  assert.match(log.callouts[0], /물결 폭발 \(7단\)$/);
  assert.equal(log.damage.length, 2, '전방 물살 충격파로 주변 적까지 함께 맞는다');
  assert.ok(a.character.hp < 200 && b.character.hp < 100);

  let staggerLost = 0;
  const exec = {
    ...enemy('corrosion-executioner', 200, 0, 500),
    boss: true,
    applyStaggerAmount(_t, amt) { staggerLost += amt; return { lost: amt, broke: false }; },
  };
  const s2 = setup({ enemies: [exec] });
  s2.system.reflect(exec, 0, 0, 1, 0, false, 1, 0);
  for (let i = 0; i < 30 && s2.system.shots.length; i++) s2.system.updateShots(i * 16, 0.016);
  assert.equal(staggerLost, 3, '부식의 집행자에게 산탄을 되돌려 맞히면 추가 태세 피해 -3');
  assert.ok(s2.log.popups.includes('갑각 파열!'));
});

test('속성 방출 시 elementBurst가 호출되고, 정화 결계진·빙결 적은 syncElementGrounds로 동기화된다', async () => {
  const { readFileSync } = await import('node:fs');
  const combatFrames = JSON.parse(readFileSync(new URL('../src/assets/effects/combat/combat-bursts-frames.json', import.meta.url), 'utf8'));
  const elementFrames = JSON.parse(readFileSync(new URL('../src/assets/effects/combat/element-bursts-frames.json', import.meta.url), 'utf8'));
  for (const name of ['parry-ink-ring', 'parry-burst-gold', 'parry-burst-crimson', 'thunder-charge-seal', 'thunder-slash-burst', 'thunder-ground-ring']) {
    assert.ok(combatFrames[name], `combat-bursts 프레임 누락: ${name}`);
  }
  for (const name of ['frost-burst', 'frost-ground-ring', 'corrosion-burst', 'corrosion-puddle', 'mist-burst', 'mist-wisp', 'water-surge', 'water-ripple']) {
    assert.ok(elementFrames[name], `element-bursts 프레임 누락: ${name}`);
  }

  const target = enemy('frost-beetle', 140, 220, 300);
  const { system, host } = setup({ enemies: [target] });
  const bursts = [];
  const groundSyncs = [];
  host.impacts.elementBurst = (el, x, y, dx, dy, tier, burst, now, groundY) => {
    bursts.push({ el, x, y, dx, dy, tier, burst, now, groundY });
  };
  host.impacts.syncElementGrounds = (pools, chilled, now) => {
    groundSyncs.push({ pools: pools.length, chilled: chilled.length, now });
  };

  system.release({ tier: 7, element: 'frost', charged: true }, target, 140, 170, { x: 1, y: 0 }, false, 1000, true);
  system.release({ tier: 7, element: 'corrosion', charged: true }, target, 140, 170, { x: 1, y: 0 }, false, 1000, true);
  system.release({ tier: 7, element: 'mist', charged: true }, target, 140, 170, { x: 1, y: 0 }, false, 1000, true);
  system.release({ tier: 7, element: 'water', charged: true }, target, 140, 170, { x: 1, y: 0 }, false, 1000, true);

  assert.deepEqual(bursts.map((b) => [b.el, b.tier, b.burst]), [
    ['frost', 7, true],
    ['corrosion', 7, true],
    ['mist', 7, true],
    ['water', 7, true],
  ]);

  system.update(1100);
  assert.equal(groundSyncs.length, 1);
  assert.deepEqual(groundSyncs[0], { pools: 1, chilled: 1, now: 1100 });
});

test('벽을 내려온 자에게 되돌린 돌은 지상 장애물과 벽 위 무적(untouchable)을 넘어 끝까지 적중한다', () => {
  let reflectedCount = 0;
  const boss = {
    ...enemy('wall-descender', 900, -400, 1000),
    boss: true,
    untouchable: true,
    reflected() { reflectedCount++; return true; },
  };
  const { system, log } = setup({ enemies: [boss], wallAt: 100 });
  system.reflect(boss, 0, 0, 0, -1, false, 1, 0);
  for (let i = 0; i < 120 && system.shots.length; i++) {
    // 보스가 벽 위에서 옆으로 기어가더라도 반사탄이 끝까지 따라가 맞힌다.
    boss.character.x -= 2;
    system.updateShots(i * 16, 0.016);
  }
  assert.equal(system.shots.length, 0);
  assert.equal(reflectedCount, 1, '벽 위 보스에게 반사탄이 적중한다');
  assert.equal(log.damage.length, 1);
});
