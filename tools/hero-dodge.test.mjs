import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroDodge, DODGE_GHOST_MS, dodgeCooldownMs } from '../src/scenes/game/hero/HeroDodge.ts';
import { DODGE, VERTICAL_SPEED_RATIO } from '../src/config.ts';

test('회피를 시작하면 진행·끝나는 시각·시작 자리·재사용 대기가 정해진다', () => {
  const dodge = new HeroDodge();
  assert.equal(dodge.active, false);
  assert.equal(dodge.ready(0), true);
  const invulnerableUntil = dodge.start(1000, { x: 10, y: 20 }, { x: 1, y: 0 }, 900);
  assert.equal(dodge.active, true);
  assert.equal(dodge.until, 1000 + DODGE.durationMs);
  assert.equal(invulnerableUntil, dodge.until + DODGE.graceMs);
  assert.deepEqual(dodge.origin, { x: 10, y: 20 });
  assert.equal(dodge.startedAt, 1000);
  assert.equal(dodge.readyAt, 1900);
  assert.equal(dodge.ready(1899), false);
  assert.equal(dodge.ready(1900), true);
});

test('프레임 길이가 달라도 회피 거리는 같다', () => {
  for (const fps of [20, 30, 60, 120]) {
    const dodge = new HeroDodge();
    dodge.start(0, { x: 0, y: 0 }, { x: 0.6, y: 0.8 }, 0);
    let x = 0, y = 0, t = 0;
    while (dodge.active) {
      t += 1000 / fps;
      const { dx, dy } = dodge.step(t);
      x += dx; y += dy;
    }
    assert.ok(Math.abs(x - 0.6 * DODGE.distance) < 1e-6, `${fps}fps x ${x}`);
    assert.ok(Math.abs(y - 0.8 * DODGE.distance * VERTICAL_SPEED_RATIO) < 1e-6, `${fps}fps y ${y}`);
  }
});

test('끝난 뒤 유예 안에서는 아직 회피 중으로 본다', () => {
  const dodge = new HeroDodge();
  dodge.start(0, { x: 0, y: 0 }, { x: 1, y: 0 }, 0);
  dodge.step(DODGE.durationMs);
  assert.equal(dodge.active, false);
  assert.equal(dodge.dodging(DODGE.durationMs + DODGE.graceMs), true);
  assert.equal(dodge.dodging(DODGE.durationMs + DODGE.graceMs + 1), false);
});

test('잔상은 시작하자마자 한 번, 그 뒤로는 간격마다 남긴다', () => {
  const dodge = new HeroDodge();
  dodge.start(100, { x: 0, y: 0 }, { x: 1, y: 0 }, 0);
  assert.equal(dodge.ghostDue(100), true);
  assert.equal(dodge.ghostDue(100 + DODGE_GHOST_MS - 1), false);
  assert.equal(dodge.ghostDue(100 + DODGE_GHOST_MS), true);
});

test('저스트 회피는 한 번만 표시되고 재사용 대기를 줄이되 지금보다 앞당기지 않는다', () => {
  const dodge = new HeroDodge();
  dodge.start(0, { x: 0, y: 0 }, { x: 1, y: 0 }, 1000);
  dodge.markJust(100, 1000, 0.3);
  assert.equal(dodge.justDodged, true);
  assert.equal(dodge.readyAt, 700);
  dodge.refund(650, 200);
  assert.equal(dodge.readyAt, 650);
  dodge.start(800, { x: 0, y: 0 }, { x: 1, y: 0 }, 1000);
  assert.equal(dodge.justDodged, false, '새 회피는 저스트 회피 표시를 지운다');
});

test('멈추면 진행이 끝나고, 남은 대기는 짧은 대기로 줄일 수 있다', () => {
  const dodge = new HeroDodge();
  dodge.start(0, { x: 0, y: 0 }, { x: 1, y: 0 }, 5000);
  dodge.stop();
  assert.equal(dodge.active, false);
  assert.equal(dodge.until, 0);
  dodge.capCooldown(100, 1000);
  assert.equal(dodge.readyAt, 1100);
  dodge.capCooldown(100, 3000);
  assert.equal(dodge.readyAt, 1100, '짧은 대기를 다시 늘리지는 않는다');
});

test('마을에서 싸우지 않을 때만 짧은 대기, 그 밖에는 민첩이 줄인 기본 대기(3초)와 패링 1초 단축', () => {
  assert.equal(DODGE.cooldownMs, 3000);
  assert.equal(dodgeCooldownMs(true, false, 0.5), DODGE.townCooldownMs);
  assert.equal(dodgeCooldownMs(true, true, 0.5), DODGE.cooldownMs * 0.5);
  assert.equal(dodgeCooldownMs(false, false, 0.8), DODGE.cooldownMs * 0.8);
  const dodge = new HeroDodge();
  dodge.start(1000, { x: 0, y: 0 }, { x: 1, y: 0 }, DODGE.cooldownMs);
  assert.equal(dodge.readyAt, 4000);
  dodge.refund(1500, 1000);
  assert.equal(dodge.readyAt, 3000, '정밀 패링 1회 시 회피 대기가 1초 줄어든다');
  dodge.resetCooldown(1600);
  assert.equal(dodge.ready(1600), true, '차지 패링 성공 시 회피 대기가 즉시 초기화된다');
  assert.equal(dodge.readyAt, 1600);
});
