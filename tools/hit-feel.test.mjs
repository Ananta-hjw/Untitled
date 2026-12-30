import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_HURT_FEEL, HIT_FEEL, JUST_DODGE } from '../src/config.ts';
import { gameTimeScale, hitJolt, hitSquash, hitStopMs, heroHurtRecoil } from '../src/combat/hitFeel.ts';

test('히트스톱 중에는 게임 시간이 멈추고, 끝나면 느린 화면 또는 원래 속도로 흐른다', () => {
  assert.equal(gameTimeScale(10, 0), 0);
  assert.equal(gameTimeScale(10, JUST_DODGE.slowMs), 0);
  assert.equal(gameTimeScale(0, 0), 1);
  assert.equal(gameTimeScale(0, JUST_DODGE.slowMs), JUST_DODGE.slowScale);
});

/** 60fps에서 화면이 멈춰 있는 프레임 수 */
const frozenFrames = ms => Math.ceil(ms / (1000 / 60));

test('이어지는 공격과 막기는 멈추지 않고, 나머지는 한두 프레임, 크고 드문 순간만 길게 멈춘다', () => {
  // 싸우는 내내 이어지는 공격과 막기는 잠깐만 멈춰도 화면이 끊겨 보인다.
  for (const kind of ['normal', 'crit', 'finisher', 'imperfectGuard', 'parry', 'parryHeavy', 'unbound']) assert.equal(hitStopMs(kind), 0, kind);
  for (const kind of ['shatter', 'kill', 'hurt']) {
    assert.ok(hitStopMs(kind) > 0 && frozenFrames(hitStopMs(kind)) <= 2, `${kind}: ${frozenFrames(hitStopMs(kind))}프레임`);
  }
  for (const kind of ['counter', 'hurtHeavy']) assert.ok(frozenFrames(hitStopMs(kind)) <= 3, kind);
  assert.ok(hitStopMs('chainBreak') >= 100 && hitStopMs('chainBreak') <= 150);
  assert.ok(hitStopMs('shatter') < hitStopMs('counter') && hitStopMs('hurt') < hitStopMs('hurtHeavy'));
});

test('맞는 순간 납작해졌다가 출렁이며 원래 모양으로 돌아온다', () => {
  const start = hitSquash(0);
  assert.ok(start.scaleX > 1 && start.scaleY < 1);
  assert.deepEqual(hitSquash(HIT_FEEL.squashMs), { scaleX: 1, scaleY: 1 });
  assert.deepEqual(hitSquash(-5), { scaleX: 1, scaleY: 1 });
  // 중간에 한 번은 반대로(길쭉하게) 튄다
  let stretched = false;
  for (let t = 0; t < HIT_FEEL.squashMs; t += 5) if (hitSquash(t).scaleX < 1) stretched = true;
  assert.ok(stretched);
  // 시간이 갈수록 흔들림이 줄어든다
  assert.ok(Math.abs(hitSquash(HIT_FEEL.squashMs * 0.9).scaleX - 1) < Math.abs(start.scaleX - 1));
});

test('치명타는 일반과 마무리 일격 사이의 무게이고, 반격에는 붙지 않는다', async () => {
  const { strikeKind, critMultiplier, heavierKind } = await import('../src/combat/hitFeel.ts');
  assert.deepEqual(strikeKind(false, false, 0), { kind: 'crit', crit: true });
  assert.deepEqual(strikeKind(false, false, 0.99), { kind: 'normal', crit: false });
  assert.deepEqual(strikeKind(false, true, 0), { kind: 'finisher', crit: true });
  assert.deepEqual(strikeKind(true, false, 0), { kind: 'counter', crit: false });
  assert.deepEqual(strikeKind(true, true, 0), { kind: 'counter', crit: false });
  assert.equal(strikeKind(false, false, HIT_FEEL.critChance).crit, false);
  assert.equal(critMultiplier(true), HIT_FEEL.critDamage);
  assert.equal(critMultiplier(true, 1.9), 1.9);
  assert.equal(critMultiplier(false, 1.9), 1);
  assert.equal(critMultiplier(false), 1);
  assert.equal(heavierKind(undefined, 'normal'), 'normal');
  assert.equal(heavierKind('crit', 'normal'), 'crit');
  assert.equal(heavierKind('normal', 'finisher'), 'finisher');
  assert.equal(heavierKind('counter', 'finisher'), 'counter');
  assert.equal(HIT_FEEL.shake.normal[1], 0, '평타마다 화면을 밀지 않는다');
  for (const [ms, intensity] of Object.values(HIT_FEEL.shake)) assert.ok(ms <= 250 && intensity <= 0.015);
});

test('시온 피격 반동은 방향과 강도를 반영하고 끝나면 원위치로 돌아온다', () => {
  const light = heroHurtRecoil(0, HERO_HURT_FEEL.recoilMs, 1, false);
  const heavy = heroHurtRecoil(0, HERO_HURT_FEEL.heavyRecoilMs, -1, true);
  assert.ok(light.bodyAngle > 0 && light.scaleX > 1 && light.scaleY < 1);
  assert.ok(heavy.bodyAngle < 0 && Math.abs(heavy.bodyAngle) > Math.abs(light.bodyAngle));
  assert.deepEqual(heroHurtRecoil(HERO_HURT_FEEL.recoilMs, HERO_HURT_FEEL.recoilMs, 1, false), {
    bodyAngle: 0, scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0,
  });
});

test('슬라임 외 적의 피격 진동(hitJolt)은 타격 즉시 최대폭으로 흔들리고 감쇠해 0으로 돌아온다', () => {
  assert.equal(hitJolt(0, 115, 7), 7);
  assert.equal(hitJolt(-1, 115, 7), 0);
  assert.equal(hitJolt(115, 115, 7), 0);
  let flipped = false;
  for (let t = 5; t < 115; t += 5) if (hitJolt(t, 115, 7) < 0) flipped = true;
  assert.ok(flipped, '반대 방향으로도 짧게 진동한다');
  assert.ok(Math.abs(hitJolt(95, 115, 7)) < 1.5);
});
