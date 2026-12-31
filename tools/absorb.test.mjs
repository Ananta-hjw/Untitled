import assert from 'node:assert/strict';
import test from 'node:test';
import { ABSORB, NO_ABSORB, breakFinisherDamageScale, canReleaseFlash, counterDamageScale, delayedSeverRatio, elementReady, flashMode, freeFlashDamageScale, freeIaidoDamageScale, iaidoFlashDamageScale, isIaidoReady, spendElement, absorbDamageScale, absorbElementOf, absorbParry, absorbReach, activeAbsorb, insidePool, waterMobilityActive } from '../src/combat/absorb.ts';
import { JUST_DODGE } from '../src/config.ts';

test('막은 적의 속성: 딱정벌레는 서리, 부식 권속과 나방은 부식, 안개 계열은 안개, 나머지는 기운', () => {
  assert.equal(absorbElementOf('frost-beetle'), 'frost');
  assert.equal(absorbElementOf('corrosion-tracker'), 'corrosion');
  assert.equal(absorbElementOf('corrosion-executioner'), 'corrosion');
  assert.equal(absorbElementOf('ashen-moth'), 'corrosion');
  assert.equal(absorbElementOf('mist-phantom'), 'mist');
  assert.equal(absorbElementOf('fog-crow'), 'mist');
  assert.equal(absorbElementOf('slime'), 'force');
  assert.equal(absorbElementOf(undefined), 'force');
});

test('정밀 패링마다 한 단씩 최대 7단까지 쌓이고, 속성은 마지막에 막은 적을 따른다', () => {
  let s = absorbParry(NO_ABSORB, 'force');
  assert.deepEqual(s, { tier: 1, element: 'force', charged: true });
  s = absorbParry(s, 'frost');
  assert.equal(s.tier, 2);
  assert.equal(s.element, 'frost');
  for (let i = 0; i < 6; i++) s = absorbParry(s, 'mist');
  assert.equal(s.tier, 7);
  assert.equal(s.tier, ABSORB.maxTier);
  assert.equal(s.element, 'mist');
  assert.equal(absorbParry(NO_ABSORB, 'force', 2).tier, 2, '연속 패링 파훼는 두 단');
  assert.equal(absorbParry(NO_ABSORB, 'force', ABSORB.chargeParryTiers).tier, 3, '차지 패링은 +3단');
});

test('담은 힘은 시간 제한이 없고, 피격·불완전 막기 등으로 NO_ABSORB로 초기화되기 전까지 계속 유지된다', () => {
  const s = absorbParry(absorbParry(NO_ABSORB, 'force'), 'force');
  assert.equal(activeAbsorb(s), s);
  assert.equal(s.tier, 2);
  assert.equal('keepMs' in ABSORB, false);
  assert.equal(activeAbsorb(NO_ABSORB), undefined);
  assert.equal(absorbParry(NO_ABSORB, 'force').tier, 1, '초기화 뒤 다시 막으면 1단부터 쌓인다');
});

test('0~7단 공격력 배수는 0.4~2.5이고, 기절 시 0~6단 브레이크 일섬(단수×7.2)·7단 뇌광 발도(2.5×8.4×치명타)·반격 일섬(단수×3.6, 최소 5.4)이 동작한다', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(absorbDamageScale), [0.4, 0.55, 0.7, 0.9, 1.2, 1.5, 1.9, 2.5]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(breakFinisherDamageScale), [2.88, 3.96, 5.04, 6.48, 8.64, 10.8, 13.68]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(t => counterDamageScale(t, JUST_DODGE.counterDamage, JUST_DODGE.counterTierScale)), [5.4, 5.4, 5.4, 5.4, 5.4, 5.4, 6.84, 9]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(delayedSeverRatio), [0.2, 0.2, 0.2, 0.2, 0.25, 0.25, 0.3, 0.4]);
  assert.ok(absorbDamageScale(7) < JUST_DODGE.counterDamage);
  assert.equal(isIaidoReady(absorbParry(NO_ABSORB, 'force', 6)), false);
  assert.equal(isIaidoReady(absorbParry(NO_ABSORB, 'force', 7)), true);
  assert.ok(Math.abs(iaidoFlashDamageScale(1.2) - 2.5 * 8.4 * 1.2) < 1e-9);
  // 전용 일섬/발도 버튼 자유 해방 규칙: 비기절 2단 이상(75% 위력), 기절 시 0단부터 100% 위력
  assert.equal(canReleaseFlash(NO_ABSORB, false), false);
  assert.equal(canReleaseFlash(absorbParry(NO_ABSORB, 'force', 1), false), false);
  assert.equal(canReleaseFlash(absorbParry(NO_ABSORB, 'force', 2), false), true);
  assert.equal(canReleaseFlash(NO_ABSORB, true), true);
  assert.equal(flashMode(absorbParry(NO_ABSORB, 'force', 1), false), 'none');
  assert.equal(flashMode(absorbParry(NO_ABSORB, 'force', 2), false), 'flash');
  assert.equal(flashMode(absorbParry(NO_ABSORB, 'force', 7), false), 'iaido');
  assert.equal(flashMode(NO_ABSORB, true), 'flash');
  assert.equal(freeFlashDamageScale(2), 3.78);
  assert.equal(freeFlashDamageScale(6), 10.26);
  assert.ok(Math.abs(freeIaidoDamageScale(1.2) - iaidoFlashDamageScale(1.2) * ABSORB.freeReleaseScale) < 1e-9);
});

test('속성은 최대 단수(7단)일 때만 실린다', () => {
  let s = absorbParry(NO_ABSORB, 'frost', 6);
  assert.equal(elementReady(s), false, '6단');
  s = absorbParry(s, 'frost');
  assert.equal(elementReady(s), true, '7단');
  assert.equal(elementReady(undefined), false);
  assert.equal(absorbReach({ tier: 6, element: 'mist', charged: true }), 1, '6단 안개는 길어지지 않는다');
});

test('속성은 정밀 패링 뒤 첫 명중 한 번에만 실리고, 단수는 그대로 남는다', () => {
  const s = absorbParry(NO_ABSORB, 'frost', ABSORB.maxTier);
  const spent = spendElement(s);
  assert.equal(spent.charged, false);
  assert.equal(spent.tier, s.tier);
  assert.equal(spendElement(spent), spent);
  assert.equal(elementReady(spent), false);
  assert.equal(elementReady(absorbParry(spent, 'frost')), true, '최대 단수에서 다시 정밀 패링하면 또 실린다');
});

test('단수가 높을수록 세고, 7단에서 속성을 아직 싣지 않은 안개는 칼끝이 길어진다', () => {
  for (let t = 1; t <= ABSORB.maxTier; t++) assert.ok(absorbDamageScale(t) > absorbDamageScale(t - 1));
  assert.equal(absorbDamageScale(9), absorbDamageScale(ABSORB.maxTier));
  assert.equal(absorbReach(undefined), 1);
  assert.equal(absorbReach({ tier: 7, element: 'frost', charged: true }), 1);
  assert.ok(absorbReach({ tier: 7, element: 'mist', charged: true }) > 1);
  assert.equal(absorbReach({ tier: 7, element: 'mist', charged: false }), 1, '속성을 쓴 뒤에는 길어지지 않는다');
});

test('부식 웅덩이는 바닥 타원 안의 적만 갉는다', () => {
  assert.equal(insidePool(0, 0), true);
  assert.equal(insidePool(ABSORB.corrosion.rx - 1, 0), true);
  assert.equal(insidePool(ABSORB.corrosion.rx + 1, 0), false);
  assert.equal(insidePool(0, ABSORB.corrosion.ry + 1), false);
});

test('3·4장 몬스터·보스 속성 매핑(서리·부식·물결)과 물결 이동 보너스가 정확하다', () => {
  assert.equal(absorbElementOf('frost-mane'), 'frost');
  assert.equal(absorbElementOf('frost-wolf'), 'frost');
  assert.equal(absorbElementOf('snow-mole'), 'frost');
  assert.equal(absorbElementOf('ashen-hound'), 'corrosion');
  assert.equal(absorbElementOf('undying-gardener'), 'water');
  assert.equal(absorbElementOf('shoal-toad'), 'water');
  assert.equal(absorbElementOf('channel-keeper'), 'water');

  assert.equal(waterMobilityActive(NO_ABSORB), false);
  assert.equal(waterMobilityActive(absorbParry(NO_ABSORB, 'frost')), false);
  assert.equal(waterMobilityActive(absorbParry(NO_ABSORB, 'water')), true);
});

test('2~6단 관통 일섬은 담은 속성의 약화 효과를 돌려주고, 0~1단과 7단은 돌려주지 않는다', async () => {
  const { minorFlashElement } = await import('../src/combat/absorb.ts');
  assert.equal(minorFlashElement(NO_ABSORB), undefined);
  assert.equal(minorFlashElement({ tier: 1, element: 'frost', charged: true }), undefined);
  assert.equal(minorFlashElement({ tier: 7, element: 'frost', charged: true }), undefined);
  const frost = minorFlashElement({ tier: 3, element: 'frost', charged: true });
  assert.ok(frost?.chillMs && frost.chillMs >= 900);
  const corrosion = minorFlashElement({ tier: 4, element: 'corrosion', charged: true });
  assert.ok(corrosion?.poolMs && corrosion.poolMs > 0);
  const mist = minorFlashElement({ tier: 2, element: 'mist', charged: true });
  assert.ok(mist?.laneScale && mist.laneScale > 1);
  const water = minorFlashElement({ tier: 5, element: 'water', charged: true });
  assert.ok(water?.waterBurstRatio && water.waterBurstRatio > 0);
  const force = minorFlashElement({ tier: 6, element: 'force', charged: true });
  assert.ok(force?.knockbackScale && force.knockbackScale > 1 && force.staggerBonus === 1);
});
