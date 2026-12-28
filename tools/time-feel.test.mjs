import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK, JUST_DODGE } from '../src/config.ts';
import { gameTimeScale } from '../src/combat/hitFeel.ts';
import { parryZoom } from '../src/combat/parry.ts';
import { TimeFeel } from '../src/scenes/game/hero/TimeFeel.ts';

test('히트스톱은 더 긴 것이 이기고, 그동안 게임 시간이 멈춘다', () => {
  const t = new TimeFeel();
  t.hitStop(60, true);
  t.hitStop(40, false);
  assert.equal(t.hitStopLeft, 60, '짧은 히트스톱은 덮어쓰지 않는다');
  assert.equal(t.hitStopIsParry, true);
  assert.equal(t.advance(16), 0);
  assert.equal(t.hitStopLeft, 44);
  t.advance(50);
  assert.equal(t.hitStopLeft, 0);
  assert.equal(t.hitStopIsParry, false, '풀리면 패링 표시도 지운다');
  assert.equal(t.advance(16), 1, '아무것도 없으면 보통 속도');
});

test('패링 히트스톱만 연속 막기 입력으로 바로 풀린다', () => {
  const t = new TimeFeel();
  t.hitStop(80, false);
  assert.equal(t.releaseParryStop(), false, '타격 히트스톱은 그대로');
  assert.equal(t.hitStopLeft, 80);
  t.hitStop(90, true);
  assert.equal(t.releaseParryStop(), true);
  assert.equal(t.hitStopLeft, 0);
  assert.equal(t.hitStopIsParry, false);
  // 공격 히트스톱과 잔여 슬로우아웃도 새 막기 입력(releaseForParry)에서는 즉시 풀린다
  t.hitStop(60, false);
  t.slowOut(BLOCK.slowOutScale, BLOCK.chainSlowOutMs);
  assert.equal(t.releaseForParry(), true);
  assert.equal(t.hitStopLeft, 0);
  assert.equal(t.slowOutLeft, 0);
  assert.equal(t.releaseForParry(), false);
});

test('저스트 회피 슬로모션은 hitFeel의 배율을 따르고 실제 시간으로 준다', () => {
  const t = new TimeFeel();
  t.slowMotion();
  assert.equal(t.slowMotionLeft, JUST_DODGE.slowMs);
  const expected = gameTimeScale(0, JUST_DODGE.slowMs);
  assert.equal(t.advance(16), expected);
  assert.ok(expected < 1);
  assert.equal(t.slowMotionLeft, JUST_DODGE.slowMs - 16);
  assert.ok(t.slowMotionScale() < 1);
});

test('여운 슬로우아웃은 히트스톱이 풀린 다음 프레임부터 준다', () => {
  const t = new TimeFeel();
  t.hitStop(20, true);
  t.slowOut(BLOCK.unboundSlowOutScale, BLOCK.unboundSlowOutMs);
  assert.equal(t.advance(16), 0);
  assert.equal(t.slowOutLeft, BLOCK.unboundSlowOutMs, '히트스톱 동안에는 줄지 않는다');
  t.advance(16);
  assert.equal(t.slowOutLeft, BLOCK.unboundSlowOutMs, '히트스톱이 막 풀린 프레임도 줄지 않는다');
  const scale = t.advance(16);
  assert.equal(scale, gameTimeScale(0, 0, BLOCK.unboundSlowOutMs, BLOCK.unboundSlowOutScale, BLOCK.unboundSlowOutMs));
  assert.equal(t.slowOutLeft, BLOCK.unboundSlowOutMs - 16);
});

test('카메라 줌 펀치: 약한 줌은 강한 줌을 덮지 않고, 끝나면 1을 한 번 돌려준다', () => {
  const t = new TimeFeel();
  assert.equal(t.stepZoom(16), undefined, '줌이 없으면 카메라를 건드리지 않는다');
  t.zoom(1);
  assert.equal(t.stepZoom(16), undefined, '배율 1 이하는 무시');
  t.zoom(1.1, 40, 100);
  t.zoom(1.05, 10, 10);
  assert.equal(t.stepZoom(20), parryZoom(20, 1.1, 40, 100), '강한 줌이 이어진다');
  t.zoom(1.2, 30, 60);
  assert.equal(t.stepZoom(10), parryZoom(10, 1.2, 30, 60), '더 강한 줌은 처음부터 다시');
  assert.equal(t.stepZoom(200), 1);
  assert.equal(t.stepZoom(16), undefined);
  t.zoom(1.1);
  t.clearZoom();
  assert.equal(t.stepZoom(16), undefined);
});

test('시온 피격 역줌 펀치: 1 미만으로 밀렸다가 1로 복구된다', () => {
  const t = new TimeFeel();
  t.hurtZoom(1);
  assert.equal(t.stepZoom(16), undefined, '1 이상은 무시');
  t.hurtZoom(0.96, 30, 120);
  const mid = t.stepZoom(30);
  assert.ok(mid !== undefined && mid < 1 && Math.abs(mid - 0.96) < 1e-6);
  assert.equal(t.stepZoom(200), 1);
  assert.equal(t.stepZoom(16), undefined);
});
