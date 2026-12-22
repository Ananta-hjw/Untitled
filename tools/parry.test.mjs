import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK, HIT_FEEL, RESONANCE } from '../src/config.ts';
import { BOSS } from '../src/combat/bossPattern.ts';
import { STAGGER } from '../src/combat/stagger.ts';
import { maxCharge } from '../src/combat/resonance.ts';
import {
  addResonanceParts,
  bossParryOutcome,
  chargeParryProgress,
  effectivePerfectWindowMs,
  gradeParry,
  imperfectGuardDamage,
  isAttackInGuardDirection,
  isChargeParryReady,
  isParryRiposteActive,
  isUnboundActive,
  nextParryChain,
  parryImpactShadeAlpha,
  parryPitchRatio,
  parrySlowOutFor,
  parrySlowOutScale,
  parryZoom,
  recordParryWhiff,
  recoverInternal,
  reflectDirection,
  stepInternalHeal,
} from '../src/combat/parry.ts';
import { gameTimeScale, hitStopMs } from '../src/combat/hitFeel.ts';
import { guardMotion } from '../src/entities/guardMotion.ts';

test('2단 패링: 앞쪽 공격은 정밀 구간(0~whiffPerfectWindowsMs[0])에서 완벽 패링, 나머지는 불완전 막기, 뒤쪽·만료는 실패다', () => {
  const perfect = BLOCK.whiffPerfectWindowsMs[0];
  assert.ok(perfect > 0 && perfect < BLOCK.windowMs);
  assert.equal(gradeParry(true, 0, true), 'perfect');
  assert.equal(gradeParry(true, perfect, true), 'perfect');
  assert.equal(gradeParry(true, perfect + 1, true), 'imperfect');
  assert.equal(gradeParry(true, BLOCK.windowMs, true), 'imperfect');
  assert.equal(gradeParry(true, BLOCK.windowMs + 1, true), 'none');
  assert.equal(gradeParry(true, -1, true), 'none');
  assert.equal(gradeParry(true, 20, false), 'none', '뒤쪽 공격은 막지 못한다');
  assert.equal(gradeParry(false, 20, true), 'none', '막기 중이 아니면 막지 못한다');
});

test('연속 정밀 패링은 제한 시간 안에 이어질수록 체인과 금속음 음정이 올라간다', () => {
  let chain = { count: 0, lastAt: -Infinity };
  const pitches = [];
  for (let i = 0; i < 6; i++) {
    chain = nextParryChain(chain, 1000 + i * 400);
    assert.equal(chain.count, i + 1);
    pitches.push(parryPitchRatio(chain.count));
  }
  for (let i = 1; i < pitches.length; i++) assert.ok(pitches[i] > pitches[i - 1], '연속 패링마다 피치 상승');
  // 최대 6단계에서 고정되고, 시간이 지나면 1로 돌아온다.
  const capped = nextParryChain(chain, 1000 + 6 * 400);
  assert.equal(capped.count, 6);
  const reset = nextParryChain(capped, capped.lastAt + BLOCK.chainWindowMs + 1);
  assert.equal(reset.count, 1);
});

test('불완전 막기 내상은 치명적이지 않고(최소 HP 1 유지), 타격이나 대기 후 자연 회복된다', () => {
  const normal = imperfectGuardDamage(20, 100);
  assert.equal(normal.applied, Math.round(20 * BLOCK.imperfectDamageRatio));
  assert.equal(normal.nextHp, 100 - normal.applied);

  // 체력이 아주 낮아도 불완전 막기 자체로는 쓰러지지 않는다.
  const clutch = imperfectGuardDamage(50, 3);
  assert.equal(clutch.applied, 2);
  assert.equal(clutch.nextHp, 1);
  assert.deepEqual(imperfectGuardDamage(50, 1), { applied: 0, nextHp: 1 });

  // 적을 맞히거나 정밀 패링에 성공하면 내상이 즉시 회복된다.
  const onHit = recoverInternal(90, 100, 8, BLOCK.internalHealOnHit);
  assert.deepEqual(onHit, { hp: 94, internal: 4, recovered: 4 });
  const capped = recoverInternal(98, 100, 10, 8);
  assert.deepEqual(capped, { hp: 100, internal: 8, recovered: 2 });

  // 대기 시간 전에는 자연 회복되지 않고, 대기 시간 이후 초당 internalHealPerSec만큼 회복된다.
  const wait = stepInternalHeal(90, 100, 8, 0, 2000, 3000, 0.5);
  assert.equal(wait.hp, 90);
  assert.equal(wait.internal, 8);
  const heal = stepInternalHeal(90, 100, 8, 0, 3500, 3000, 0.5);
  assert.equal(heal.hp, 96);
  assert.equal(heal.internal, 2);
  const done = stepInternalHeal(heal.hp, 100, heal.internal, heal.carry, 4000, 3000, 0.5);
  assert.equal(done.hp, 98);
  assert.equal(done.internal, 0);
  assert.equal(done.carry, 0);
});

test('패링 줌 펀치·임팩트 프레임·히트스톱·슬로우아웃은 정밀 패링이 불완전 막기보다 강하고 깔끔하게 원복된다', () => {
  assert.ok(hitStopMs('parry') > hitStopMs('imperfectGuard'));
  assert.ok(hitStopMs('parry') <= 150);
  assert.ok(HIT_FEEL.shake.parry[1] > HIT_FEEL.shake.imperfectGuard[1]);

  // 줌 펀치: 순간 확대 후 정확히 1로 복귀
  assert.equal(parryZoom(0), 1);
  assert.ok(Math.abs(parryZoom(BLOCK.zoomInMs) - BLOCK.zoomPeak) < 1e-6);
  assert.ok(parryZoom(BLOCK.zoomInMs + BLOCK.zoomOutMs * 0.5) > 1);
  assert.equal(parryZoom(BLOCK.zoomInMs + BLOCK.zoomOutMs), 1);

  // 임팩트 프레임 어두운 오버레이: 짧게 진했다가 0으로 사라짐
  assert.ok(parryImpactShadeAlpha(10) > 0.4);
  assert.ok(parryImpactShadeAlpha(45) > 0 && parryImpactShadeAlpha(45) < parryImpactShadeAlpha(10));
  assert.equal(parryImpactShadeAlpha(100), 0);

  // 히트스톱이 풀린 뒤 패링 슬로우아웃이 0.5 → 1로 자연스럽게 가속한다.
  assert.equal(gameTimeScale(20, 0, BLOCK.slowOutMs), 0);
  assert.equal(gameTimeScale(0, 0, BLOCK.slowOutMs), BLOCK.slowOutScale);
  assert.ok(parrySlowOutScale(BLOCK.slowOutMs * 0.5) > BLOCK.slowOutScale);
  assert.equal(gameTimeScale(0, 0, 0), 1);

  // 가드 리코일: 충돌 직후 검과 몸이 탄성 반동하고 220ms 뒤 원래 자세로 돌아온다(좌우 대칭 유지).
  const baseR = guardMotion(160, 'right');
  const kickR = guardMotion(160, 'right', 0);
  const kickL = guardMotion(160, 'left', 0);
  assert.notEqual(kickR.swordAngle, baseR.swordAngle);
  assert.equal(kickL.swordAngle, kickR.swordAngle);
  assert.equal(kickL.bodyAngle, -kickR.bodyAngle);
  assert.deepEqual(guardMotion(160, 'right', 240), baseR);
});

test('보스 연속 패링: 남은 연타가 있으면 이어지고, 마지막 타를 정밀 패링하면 연속 파훼가 터진다', () => {
  assert.equal(BOSS.chain, 2);
  assert.equal(BOSS.phaseTwoChain, 3);
  assert.ok(BOSS.parryChainGapMs < BOSS.chainGapMs, '패링 뒤 다음 연타는 더 쫀득한 박자로 이어진다');
  assert.equal(BOSS.parryChainStunMs, 0, '보스 연속 파훼는 별도 대경직 대신 노란색 게이지 추가 감소(-2)로 연결된다');
  assert.equal(STAGGER.chainBreakDamage, 2);

  // 일반 적은 단타 패링으로 바로 경직
  assert.equal(bossParryOutcome(false, 0, 1, true), 'normalBreak');
  assert.equal(bossParryOutcome(false, 2, 1, true), 'normalBreak');

  // 보스 1페이즈 2연타: 1타 패링(chainLeft=1) → 연타 유지, 2타 모두 정밀 패링(chainTotal=2, comboParries=2) → 연속 파훼
  assert.equal(bossParryOutcome(true, 1, 1, true, 2), 'continueChain');
  assert.equal(bossParryOutcome(true, 0, 2, true, 2), 'chainBreak');

  // 보스 2페이즈 3연타: 3타 전부 정밀 패링했을 때만 연속 파훼 (1타라도 놓쳐 2회만 막으면 일반 마무리)
  assert.equal(bossParryOutcome(true, 2, 1, true, 3), 'continueChain');
  assert.equal(bossParryOutcome(true, 1, 2, true, 3), 'continueChain');
  assert.equal(bossParryOutcome(true, 0, 2, true, 3), 'normalBreak', '3연타 중 2타만 정밀 패링하면 연타 파훼 미발동');
  assert.equal(bossParryOutcome(true, 0, 3, true, 3), 'chainBreak', '3연타 전부 정밀 패링해야 연타 파훼 발동');

  // 보스 마지막 타를 불완전 막기하거나 단타만 막았을 때는 일반 경직
  assert.equal(bossParryOutcome(true, 0, 2, false, 2), 'normalBreak');
  assert.equal(bossParryOutcome(true, 0, 1, true, 2), 'normalBreak');
});

test('차지 패링: 길게 눌러 충전하고 떼는 창에서 최고 등급 히트스톱·줌·공명 보상을 준다', () => {
  assert.equal(chargeParryProgress(0), 0);
  assert.equal(isChargeParryReady(BLOCK.chargeHoldMs - 1), false);
  assert.equal(chargeParryProgress(BLOCK.chargeHoldMs), 1);
  assert.equal(isChargeParryReady(BLOCK.chargeHoldMs), true);
  assert.equal(isUnboundActive(1000, 1000 + BLOCK.unboundWindowMs), true);
  assert.equal(isUnboundActive(1000 + BLOCK.unboundWindowMs, 1000 + BLOCK.unboundWindowMs), false);

  // 히트스톱·흔들림·줌·경직 위계: 불완전 막기 < 정밀 패링(1·2회) < 3연속 패링 < 연속 파훼 < 차지 패링
  assert.ok(hitStopMs('imperfectGuard') < hitStopMs('parry'));
  assert.ok(hitStopMs('parry') < hitStopMs('parryHeavy'));
  assert.ok(hitStopMs('parryHeavy') < hitStopMs('chainBreak'));
  assert.ok(hitStopMs('chainBreak') < hitStopMs('unbound'));
  assert.ok(hitStopMs('unbound') <= 150);
  assert.ok(HIT_FEEL.shake.parry[1] < HIT_FEEL.shake.chainBreak[1]);
  assert.ok(HIT_FEEL.shake.chainBreak[1] < HIT_FEEL.shake.unbound[1]);
  assert.ok(BLOCK.zoomPeak < BLOCK.zoomChainBreakPeak && BLOCK.zoomChainBreakPeak < BLOCK.zoomUnboundPeak);
  assert.equal(BOSS.unboundStunMs, 0, '차지 패링은 대경직·기절을 주지 않는다');

  // 1·2회 정밀 패링은 슬로우아웃 없이 경쾌하게, 3연속·파훼에서만 슬로우아웃 발동
  assert.equal(parrySlowOutFor(1, false).durationMs, 0);
  assert.equal(parrySlowOutFor(2, false).durationMs, 0);
  assert.equal(parrySlowOutFor(3, false).durationMs, BLOCK.chainSlowOutMs);
  assert.ok(parrySlowOutFor(2, true).durationMs > BLOCK.chainSlowOutMs);
  assert.equal(isParryRiposteActive(1000, 1000 + BLOCK.riposteWindowMs), true);
  assert.equal(isParryRiposteActive(1000 + BLOCK.riposteWindowMs, 1000 + BLOCK.riposteWindowMs), false);

  // 차지 패링 슬로우아웃은 정밀 패링보다 더 깊고 길다.
  assert.equal(gameTimeScale(0, 0, BLOCK.unboundSlowOutMs, BLOCK.unboundSlowOutScale, BLOCK.unboundSlowOutMs), BLOCK.unboundSlowOutScale);
  assert.ok(BLOCK.unboundSlowOutScale < BLOCK.slowOutScale);

  // 차지 패링 공명 보상(구슬 1칸 = 3조각)과 최대치 상한 확인
  assert.equal(addResonanceParts(0, BLOCK.unboundResonanceParts, maxCharge(RESONANCE)), 3);
  assert.equal(addResonanceParts(14, BLOCK.unboundResonanceParts, maxCharge(RESONANCE)), maxCharge(RESONANCE));
});

test('헛막기 쿨타임(450ms)과 정밀 패링 회피 쿨 감소(0.5초), 연타 시 정밀 창 축소(170 → 110 → 80ms) 및 휴식 후 복구', () => {
  assert.equal(BLOCK.dodgeRefundMs, 500);
  assert.equal(BLOCK.cooldownMs, 450);
  assert.equal(BLOCK.imperfectCooldownMs, 60);
  assert.ok(BLOCK.imperfectCooldownMs < BLOCK.cooldownMs, '불완전 막기 쿨은 헛막기보다 짧아 빠른 후속타를 정밀 패링으로 복구할 수 있다');
  assert.ok(BLOCK.multiParryGraceMs >= BLOCK.parryGraceMs, '동시 다중 타격은 무음 유예로 빠지지 않고 연쇄 정밀 패링으로 받아친다');
  assert.ok(BLOCK.parryBufferMs > 0 && BLOCK.multiParryGraceMs > 0 && BLOCK.parryGraceMs > 0, '다수전 연속 패링 버퍼·유예 존재');
  assert.ok(BLOCK.chainSlowOutMs < BLOCK.slowOutMs, '연속 패링 슬로우아웃은 더 짧고 경쾌하다');
  assert.ok(BLOCK.cooldownMs > BLOCK.windowMs, '막기 창 뒤에 빈틈이 남아 단순 연타는 위험하다');
  assert.equal(BLOCK.whiffPerfectWindowsMs[0], 170, '예비 동작이 짧아진 만큼 정밀 창은 넉넉하다');
  assert.equal(BLOCK.windowMs, 300);

  let whiff = { count: 0, lastWhiffAt: -Infinity };
  assert.equal(effectivePerfectWindowMs(whiff, 1000), 170);

  // 1회 헛막기 후 800ms 안에 다시 누르면 정밀 창이 110ms로 축소된다.
  whiff = recordParryWhiff(whiff, 1300);
  assert.equal(whiff.count, 1);
  assert.equal(effectivePerfectWindowMs(whiff, 1450), 110);
  assert.equal(gradeParry(true, 140, true, effectivePerfectWindowMs(whiff, 1450)), 'imperfect', '연타 시 140ms는 불완전 막기');
  assert.equal(gradeParry(true, 100, true, effectivePerfectWindowMs(whiff, 1450)), 'perfect', '110ms 안이면 여전히 정밀 패링');

  // 연속으로 한 번 더 헛막으면 80ms까지 축소된다.
  whiff = recordParryWhiff(whiff, 1750);
  assert.equal(whiff.count, 2);
  assert.equal(effectivePerfectWindowMs(whiff, 1900), 80);

  // 800ms 이상 쉬면 즉시 기본 170ms로 복구된다.
  assert.equal(effectivePerfectWindowMs(whiff, 1750 + BLOCK.whiffMemoryMs + 1), 170);
});

test('전방 130°(±65°) 막기 방향 판정: 정면·양쪽 대각선(±45°)과 초근접 경사(±65°)는 막히고, 옆구리·등 뒤는 뚫린다', () => {
  assert.equal(BLOCK.guardAngleDeg, 130);
  const rad = (deg) => (deg * Math.PI) / 180;

  // 1) 오른쪽을 볼 때: 0°, ±45°(대각선), ±60°, ±65° 경계까지는 모두 막히고 ±70°, ±90°(옆구리), 180°(등 뒤)는 뚫린다.
  for (const deg of [0, 25, -25, 45, -45, 60, -60, 65, -65]) {
    assert.equal(
      isAttackInGuardDirection('right', Math.cos(rad(deg)), Math.sin(rad(deg))),
      true,
      `right 막기에서 ${deg}° 허용`,
    );
  }
  for (const deg of [70, -70, 90, -90, 135, -135, 180]) {
    assert.equal(
      isAttackInGuardDirection('right', Math.cos(rad(deg)), Math.sin(rad(deg))),
      false,
      `right 막기에서 ${deg}° 차단 불가`,
    );
  }

  // 2) 4기본 방향 각각 자기 정면·인접 대각선은 막고, 직각 옆구리와 정반대 뒤쪽은 막지 못한다.
  assert.equal(isAttackInGuardDirection('up', 0, -1), true);
  assert.equal(isAttackInGuardDirection('up', 1, -1), true);
  assert.equal(isAttackInGuardDirection('up', -1, -1), true);
  assert.equal(isAttackInGuardDirection('up', 1, 0), false);
  assert.equal(isAttackInGuardDirection('up', 0, 1), false);

  assert.equal(isAttackInGuardDirection('down', 0, 1), true);
  assert.equal(isAttackInGuardDirection('down', 1, 1), true);
  assert.equal(isAttackInGuardDirection('down', -1, 0), false);
  assert.equal(isAttackInGuardDirection('down', 0, -1), false);

  // 3) gradeParry 및 차지 패링(isUnboundActive) 연동
  assert.equal(gradeParry(true, 0, isAttackInGuardDirection('right', 1, -1)), 'perfect', '오른쪽 막기로 우상 대각선(45°) 방어');
  assert.equal(gradeParry(true, 0, isAttackInGuardDirection('right', 0, -1)), 'none', '오른쪽 막기로 정위(90°) 방어 불가');
  assert.equal(gradeParry(true, 0, isAttackInGuardDirection('right', -1, 0)), 'none', '등 뒤 공격 방어 불가');
  assert.equal(isUnboundActive(1000, 1240, isAttackInGuardDirection('right', 1, -1)), true);
  assert.equal(isUnboundActive(1000, 1240, isAttackInGuardDirection('left', 1, 0)), false);
  assert.equal(isUnboundActive(1000, 1240, isAttackInGuardDirection('up-right', 1, -1)), true);
});

test('원거리 공격 패링 반사 방향: 날아온 방향(-dx, -dy)으로 정확히 정규화되어 되돌아간다', () => {
  const cardinals = [
    [[1, 0], [-1, 0]],
    [[-1, 0], [1, 0]],
    [[0, 1], [0, -1]],
    [[0, -1], [0, 1]],
  ];
  for (const [[dx, dy], [ex, ey]] of cardinals) {
    const r = reflectDirection(dx, dy);
    assert.ok(Math.abs(r.x - ex) < 1e-6 && Math.abs(r.y - ey) < 1e-6);
  }
  const diag = reflectDirection(3, -4);
  assert.ok(Math.abs(diag.x - (-0.6)) < 1e-6 && Math.abs(diag.y - 0.8) < 1e-6);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-6);
  // 0 벡터 방어
  const zero = reflectDirection(0, 0);
  assert.equal(Math.hypot(zero.x, zero.y), 1);
});

test('부채꼴 부식 가루는 근접 넉백도 투사체 반사도 아닌 cone으로 분류된다', async () => {
  const { HOUND_BREATH, hitParryKind } = await import('../src/combat/monsterTypes.ts');
  const base = { fromX: 0, fromY: 0, toX: 0, toY: 0, radiusX: 0, radiusY: 0, dx: 1, dy: 0 };
  assert.equal(hitParryKind(undefined), 'melee');
  assert.equal(hitParryKind({ ...base, melee: true }), 'melee');
  assert.equal(hitParryKind({ ...base, cone: HOUND_BREATH }), 'cone');
  assert.equal(hitParryKind({ ...base, radiusX: 24, radiusY: 30 }), 'projectile');
});


