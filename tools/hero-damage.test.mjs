import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroDamage, woundFrom } from '../src/scenes/game/hero/HeroDamage.ts';
import { GroundHazards } from '../src/scenes/game/hero/GroundHazards.ts';
import { EnemyStrikes } from '../src/scenes/game/hero/EnemyStrikes.ts';
import { ENEMY, PLAYER, VERTICAL_SPEED_RATIO } from '../src/config.ts';
import { BOSS } from '../src/combat/bossPattern.ts';
import { GARDENER } from '../src/combat/undyingGardener.ts';
import { fakeCharacter, fakeCombat, fakeEnemy, names } from './hero-combat-fixture.mjs';

const blow = (o = {}) => ({ level: 3, damage: 10, source: '시험', dir: { x: 1, y: 0.5 }, push: 2, color: '#ffffff', heavy: false, ...o });

function setup(o = {}) {
  const host = fakeCombat(o);
  const damage = new HeroDamage(host);
  return { host, damage, player: host.player, log: host.log };
}

test('정통으로 맞으면 피해·무적·밀려남·경직이 생기고 하던 것이 모두 끊긴다', () => {
  const { host, damage, player, log } = setup();
  damage.land(blow());
  assert.equal(player.hp, 90);
  assert.equal(player.invulnerableUntil, host.now + PLAYER.invulnerableMs);
  assert.equal(damage.open, false, '맞은 직후에는 다시 맞지 않는다');
  assert.equal(player.knockback.x, ENEMY.knockback * 2);
  assert.equal(player.knockback.y, 0.5 * ENEMY.knockback * 2 * VERTICAL_SPEED_RATIO);
  assert.ok(damage.hitstunUntil > host.now);
  for (const name of ['interruptSkills', 'stopMoving', 'aim.forget', 'style.hurt', 'refreshHud']) assert.ok(names(log).includes(name), name);
  assert.deepEqual(log.find(([name]) => name === 'record'), ['record', '시험', 3, 10]);
  assert.ok(!names(log).includes('died'));
});

test('쓰러지면 경직 없이 장면에 알린다', () => {
  const { damage, log } = setup({ player: fakeCharacter({ hp: 5 }) });
  damage.land(blow());
  assert.equal(damage.hitstunUntil, 0);
  assert.equal(names(log).at(-1), 'died');
});

test('조금씩 닳는 피해는 콤보·기술·약초 기운을 끊지 않는다', () => {
  const { damage, log, player } = setup();
  damage.take({ level: 3, damage: 4, source: '웅덩이', dot: true });
  assert.equal(player.hp, 96);
  assert.deepEqual(names(log), ['record']);
});

test('대화 중이거나 무적이거나 쓰러졌으면 맞지 않는다', () => {
  assert.equal(setup().damage.open, true);
  assert.equal(setup({ talking: true }).damage.open, false);
  assert.equal(setup({ player: fakeCharacter({ invulnerableUntil: 1001 }) }).damage.open, false);
  assert.equal(setup({ player: fakeCharacter({ alive: false }) }).damage.open, false);
});

test('적이 남기는 피해의 이름표: 기술 이름을 괄호에 붙이고, 안개를 잣는 자는 레벨을 쓰지 않는다', () => {
  assert.deepEqual(woundFrom(fakeEnemy(), 1.5, '회오리'), { level: 3, damage: 30, source: '슬라임(회오리)' });
  assert.equal(woundFrom(fakeEnemy({ kind: 'mist-weaver' }), 1).level, -1);
});

function hazards(o = {}) {
  const base = setup(o);
  const host = Object.assign(base.host, { damage: base.damage, companions: () => [], warded: () => false, ...o });
  return { ...base, hazards: new GroundHazards(host) };
}

test('바닥 공격은 범위 밖이면 연출만 나고, 안이면 표의 배율대로 맞는다', () => {
  const miss = hazards();
  miss.hazards.strike(fakeEnemy(), 'veil', false, { x: 1, y: 0 });
  assert.equal(miss.player.hp, 100);
  assert.ok(names(miss.log).includes('impacts.screenFlash'), '터지는 연출은 피해도 보인다');

  const hit = hazards({ player: fakeCharacter({ hp: 1000, maxHp: 1000 }) });
  hit.hazards.strike(fakeEnemy(), 'pillar', true, { x: 1, y: 0 });
  assert.equal(hit.player.hp, 1000 - 20 * GARDENER.pillar.damageScale);
  assert.equal(hit.host.hurt.slowed(hit.host.now), true, '물기둥은 느려지게 한다');
});

test('웅덩이는 무적도 밀려남도 없이 닳고, 싸움이 맡는 종류는 건드리지 않는다', () => {
  const { hazards: ground, player, host } = hazards();
  ground.strike(fakeEnemy(), 'pool', true, { x: 1, y: 0 });
  assert.equal(player.hp, 100 - 20 * BOSS.pool.damageScale);
  assert.equal(player.invulnerableUntil, 0);
  assert.equal(player.knockback.x, 0);
  const before = host.log.length;
  ground.strike(fakeEnemy(), 'buds', true, { x: 1, y: 0 });
  assert.equal(host.log.length, before);
});

test('장막은 막을 수 있는 바닥 공격만 대신 받는다', () => {
  const whirl = hazards({ warded: () => true });
  whirl.hazards.strike(fakeEnemy(), 'whirl', true, { x: 1, y: 0 });
  assert.equal(whirl.player.hp, 100);
  const veil = hazards({ warded: () => true });
  veil.hazards.strike(fakeEnemy(), 'veil', true, { x: 1, y: 0 });
  assert.ok(veil.player.hp < 100);
});

function strikes(o = {}) {
  const base = setup(o);
  const host = Object.assign(base.host, {
    damage: base.damage, justDodgeWindow: 100, parry: {}, allies: () => [], allyInjured: () => base.log.push(['allyInjured']),
    consumeWard: () => false, intercept: () => undefined, justDodge: () => base.log.push(['justDodge']), waterWhip: () => {}, ...o,
  });
  return { ...base, strikes: new EnemyStrikes(host) };
}
const near = () => fakeEnemy({ character: fakeCharacter({ x: 50, facing: -1 }) });

test('막지 못한 일격은 장막, 막아선 동료, 시온 차례로 받는다', () => {
  const ward = strikes({ consumeWard: () => true });
  assert.equal(ward.strikes.receive(near()), true);
  assert.equal(ward.player.hp, 100);

  const enemy = near();
  const guarded = strikes({ intercept: () => ({ x: 10, y: 0 }) });
  assert.equal(guarded.strikes.receive(enemy), true);
  assert.equal(guarded.player.hp, 100);
  assert.equal(enemy.interrupted, 1, '막아선 근접 공격은 끊긴다');

  const bare = strikes();
  assert.equal(bare.strikes.receive(near()), true);
  assert.equal(bare.player.hp, 80);
});

test('시온이 닿지 않는 곳에 있으면 닿는 사람 가운데 가장 가까운 한 명이 받는다', () => {
  const got = [];
  const ally = (id, x) => ({ id, x, y: 0, canFight: true, receiveCombatHit: () => { got.push(id); return 'injured'; } });
  const { strikes: s, player, log } = strikes({ player: fakeCharacter({ x: 2000 }), allies: () => [ally('먼 쪽', 0), ally('가까운 쪽', 30)] });
  assert.equal(s.receive(near()), true);
  assert.deepEqual(got, ['가까운 쪽']);
  assert.equal(player.hp, 100);
  assert.ok(names(log).includes('allyInjured'));
});

test('나방의 가루는 맞은 뒤 몸을 무겁게 한다', () => {
  const { strikes: s, host, log } = strikes();
  s.receive({ ...near(), kind: 'ashen-moth' });
  assert.equal(host.hurt.slowed(host.now), true);
  assert.ok(names(log).includes('hud.showCallout'));
});
