import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACK_FEEL, BLOCK } from '../src/config.ts';
import {
  attackTrailStyle,
  attackZoomPeak,
  counterLungeDistance,
  damageNumberMotion,
  hitRecoilOffset,
  isHitComboActive,
  nextHitCombo,
  resonanceSlashPalette,
  weaponSlashPalette,
} from '../src/combat/attackFeel.ts';
import { canMoveCancelAttack } from '../src/entities/attackTiming.ts';
import { PLAYER } from '../src/config.ts';
import { hitStopMs } from '../src/combat/hitFeel.ts';

test('검기 스타일은 반격 > 발도 반격 > 공명 > 3타 마무리 > 2타 > 1타 우선순위로 구분된다', () => {
  assert.equal(attackTrailStyle(0, false, false), 'stage1');
  assert.equal(attackTrailStyle(1, false, false), 'stage2');
  assert.equal(attackTrailStyle(2, false, false), 'finisher');
  assert.equal(attackTrailStyle(0, false, true), 'resonance');
  assert.equal(attackTrailStyle(2, false, true), 'resonance');
  assert.equal(attackTrailStyle(0, false, false, true), 'riposte');
  assert.equal(attackTrailStyle(0, false, true, true), 'riposte');
  assert.equal(attackTrailStyle(0, true, false), 'counter');
  assert.equal(attackTrailStyle(2, true, true, true), 'counter', '반격 일섬은 공명·발도 중에도 청백 일섬으로 구분된다');
});

test('1·2타 명중 미세 반동과 잔심 직후 이동 캔슬 조건이 정확히 동작한다', () => {
  const r1 = hitRecoilOffset(1, 0, 0, false, 4.5);
  assert.equal(r1.x, -4.5);
  assert.equal(r1.y, 0);
  assert.deepEqual(hitRecoilOffset(1, 0, 2, false), { x: 0, y: 0 }, '3타 찌르기는 관통감을 위해 반동 없음');
  assert.deepEqual(hitRecoilOffset(1, 0, 0, true), { x: 0, y: 0 }, '저스트 회피 반격도 반동 없음');

  const c0 = PLAYER.combo[0];
  assert.equal(canMoveCancelAttack(0, c0.followPauseAtMs + c0.followPauseMs - 1), false);
  assert.equal(canMoveCancelAttack(0, c0.followPauseAtMs + c0.followPauseMs), true);
});

test('반격 돌진 일섬은 목표 적 앞까지 거리를 자동 보정해 꽂히고, 일반 공격은 기본 전진 거리를 유지한다', () => {
  assert.equal(counterLungeDistance(13, 180, false), 13);
  assert.equal(counterLungeDistance(46, undefined, true), ATTACK_FEEL.counterRushDefaultLunge);
  assert.equal(
    counterLungeDistance(46, 180, true),
    180 - ATTACK_FEEL.counterRushStopGap,
    '적 바로 앞(stopGap)에서 멈추도록 거리를 맞춘다',
  );
  assert.equal(counterLungeDistance(46, 40, true), ATTACK_FEEL.counterRushMinLunge, '가까워도 최소 돌진 거리 보장');
  assert.equal(counterLungeDistance(46, 400, true), ATTACK_FEEL.counterRushMaxLunge, '너무 멀어도 최대 돌진 거리 상한');
});

test('연속 히트 카운터는 유지 시간 안에 누적되고 시간이 지나면 만료된다', () => {
  let combo = { count: 0, lastAt: -Infinity };
  combo = nextHitCombo(combo, 1000, 1);
  assert.equal(combo.count, 1);
  assert.equal(isHitComboActive(combo, 1000 + ATTACK_FEEL.comboTimeoutMs), true);
  combo = nextHitCombo(combo, 2500, 3);
  assert.equal(combo.count, 4);
  assert.equal(isHitComboActive(combo, 2500 + ATTACK_FEEL.comboTimeoutMs + 1), false);
  combo = nextHitCombo(combo, 2500 + ATTACK_FEEL.comboTimeoutMs + 10, 1);
  assert.equal(combo.count, 1, '만료 뒤 새 타격은 1부터 다시 시작');
});

test('공격·처치 카메라 줌과 히트스톱은 일반 < 치명타 < 3타 < 처치 < 반격 < 마지막 적 막타 위계를 따른다', () => {
  assert.equal(attackZoomPeak('normal', false, false), 1);
  assert.ok(attackZoomPeak('crit', false, false) > 1);
  assert.ok(attackZoomPeak('finisher', false, false) > attackZoomPeak('crit', false, false));
  assert.ok(attackZoomPeak('normal', true, false) > attackZoomPeak('finisher', false, false));
  assert.ok(attackZoomPeak('counter', false, false) > attackZoomPeak('normal', true, false));
  assert.ok(attackZoomPeak('normal', true, true) > attackZoomPeak('counter', false, false));
  // 일반 공격 줌은 정밀 패링보다 과하지 않고, 막타 킬 줌만 정밀 패링 수준으로 크게 터진다.
  assert.ok(attackZoomPeak('counter', false, false) < BLOCK.zoomPeak);
  assert.ok(hitStopMs('kill') > hitStopMs('normal') && hitStopMs('kill') < hitStopMs('counter'));
});

test('탄성 데미지 숫자는 초반 크게 팝인되었다가 안착하고 끝에서 부드럽게 사라진다', () => {
  const startNormal = damageNumberMotion(0, false);
  const startHeavy = damageNumberMotion(0, true);
  const mid = damageNumberMotion(0.4, true);
  const end = damageNumberMotion(1, true);
  assert.ok(startHeavy.scaleMult > startNormal.scaleMult && startNormal.scaleMult > 1.3);
  assert.equal(mid.scaleMult, 1);
  assert.equal(mid.alpha, 1);
  assert.equal(end.alpha, 0);
  assert.ok(end.riseRatio > mid.riseRatio && mid.riseRatio > startHeavy.riseRatio);
});

test('공명 검광은 무기 승급 단계(0·1·3·5)에 따라 0단계 순백 궤적만 → 1단계 비취 → 3단계 황금 → 5단계 이중 성광으로 격상된다', () => {
  const s0 = resonanceSlashPalette(0);
  const s1 = resonanceSlashPalette(1);
  const s2 = resonanceSlashPalette(2);
  const s3 = resonanceSlashPalette(3);
  const s4 = resonanceSlashPalette(4);
  const s5 = resonanceSlashPalette(5);
  const s6 = resonanceSlashPalette(6);

  assert.equal(s0.stage, 0);
  assert.equal(s0.glowWrap, false, '0단계는 흰색 궤적만 유지하고 발광 덮어씌우기 없음');
  assert.equal(s0.core, 0xffffff);

  assert.equal(s1.stage, 1);
  assert.equal(s1.glowWrap, true);
  assert.deepEqual(s2, s1, '2단계는 1단계 외형 색 유지');

  assert.equal(s3.stage, 3);
  assert.equal(s3.glowWrap, true);
  assert.deepEqual(s4, s3, '4단계는 3단계 외형 색 유지');

  assert.equal(s5.stage, 5);
  assert.equal(s5.glowWrap, true);
  assert.ok(s5.dualAccent !== undefined, '5단계는 창청+황금 이중 성광');
  assert.deepEqual(s6, s5);

  assert.notEqual(s1.outer, s3.outer);
  assert.notEqual(s3.outer, s5.outer);
  assert.ok(s0.widthScale < s1.widthScale && s1.widthScale < s3.widthScale && s3.widthScale < s5.widthScale);

  // 평소(공명 OFF)는 단색 3색(초록/파랑/백금시안), 공명 ON은 완전히 다른 2색 각성(황금주황/루비황금/보라황금)으로 6색 분리된다.
  const n0 = weaponSlashPalette(0, false);
  const n1 = weaponSlashPalette(1, false);
  const n3 = weaponSlashPalette(3, false);
  const n5 = weaponSlashPalette(5, false);
  assert.equal(n0.glowWrap, false, '0단계 평소도 순백 궤적만');
  assert.equal(n1.glowWrap, true);
  assert.equal(n3.glowWrap, true);
  assert.equal(n5.glowWrap, true);
  assert.equal(n1.dualAccent, undefined, '평소 1단은 단색 시그니처');
  assert.equal(n3.dualAccent, undefined, '평소 3단은 단색 시그니처');
  assert.equal(n5.dualAccent, undefined, '평소 5단은 단색 시그니처');
  assert.ok(s1.dualAccent !== undefined && s3.dualAccent !== undefined && s5.dualAccent !== undefined, '공명 ON은 모두 2색 이중 성광');
  const allSix = new Set([n1.outer, n3.outer, n5.outer, s1.outer, s3.outer, s5.outer]);
  assert.equal(allSix.size, 6, '평소 3색과 공명 3색은 6칸 모두 서로 다른 색');
  assert.ok(n1.widthScale < s1.widthScale && n3.widthScale < s3.widthScale && n5.widthScale < s5.widthScale);
});
