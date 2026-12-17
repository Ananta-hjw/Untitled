import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeroHurt, mitigatedTaken } from '../src/scenes/game/hero/HeroHurt.ts';
import { BLOCK, RESONANCE } from '../src/config.ts';
import { ASH_SLOW, CORROSION_MARK } from '../src/combat/monsterTypes.ts';
import { herbBonus } from '../src/story/restPoints.ts';
import { blessedTaken } from '../src/entities/npcCombat.ts';
import { resonanceTaken } from '../src/combat/resonance.ts';
import { deriveStats, mitigate } from '../src/entities/attributes.ts';

const derived = deriveStats(5, { str: 10, vit: 10, def: 14, dex: 10 });
const scales = (o = {}) => ({ derived, resonating: false, power: RESONANCE, blessed: false, ...o });

test('받는 피해: 방어력 → 공명 → 축복 순서로 줄이고 잿빛 반점이면 늘린다', () => {
  const hurt = new HeroHurt();
  for (const [resonating, blessed] of [[false, false], [true, false], [false, true], [true, true]]) {
    const expected = blessedTaken(resonanceTaken(mitigate(Math.round(40.4), derived), resonating, RESONANCE), blessed);
    assert.equal(mitigatedTaken(40.4, scales({ resonating, blessed })), expected);
    assert.equal(hurt.taken(0, 40.4, scales({ resonating, blessed })), expected);
  }
  assert.equal(hurt.corrode(1000), true);
  const base = mitigatedTaken(40, scales());
  assert.equal(hurt.taken(1000, 40, scales()), Math.round(base * CORROSION_MARK.takenScale));
  assert.equal(hurt.taken(1000 + CORROSION_MARK.durationMs, 40, scales()), base);
});

test('불완전 막기의 내상: 쌓이고, 회복 대기를 다시 재고, 체력은 1을 남긴다', () => {
  const hurt = new HeroHurt();
  hurt.internalHealCarry = 0.7;
  const first = hurt.guardInternal(500, 20, 100, 100);
  assert.ok(first.applied > 0);
  assert.equal(first.nextHp, 100 - first.applied);
  assert.equal(hurt.internalDamage, first.applied);
  assert.equal(hurt.internalHealAt, 500 + BLOCK.internalHealDelayMs);
  assert.equal(hurt.internalHealCarry, 0);
  const second = hurt.guardInternal(800, 20, first.nextHp, 100);
  assert.equal(hurt.internalDamage, first.applied + second.applied);
  assert.equal(hurt.internalHealAt, 800 + BLOCK.internalHealDelayMs);
  const last = hurt.guardInternal(900, 500, 3, 100);
  assert.equal(last.nextHp, 1);
  const none = new HeroHurt();
  assert.deepEqual(none.guardInternal(0, 20, 1, 100), { applied: 0, nextHp: 1 });
  assert.equal(none.internalHealAt, 0);
});

test('내상 즉시 회복: 있을 때만, 잃은 체력까지만 되돌린다', () => {
  const hurt = new HeroHurt();
  assert.deepEqual(hurt.recover(50, 100, 10), { hp: 50, recovered: 0 });
  hurt.internalDamage = 12;
  assert.deepEqual(hurt.recover(80, 100, 5), { hp: 85, recovered: 5 });
  assert.equal(hurt.internalDamage, 7);
  assert.deepEqual(hurt.recover(85, 100, hurt.internalDamage), { hp: 92, recovered: 7 });
  assert.equal(hurt.internalDamage, 0);
});

test('내상은 대기 시간이 지난 뒤 서서히 체력이 된다', () => {
  const hurt = new HeroHurt();
  hurt.guardInternal(0, 40, 100, 100);
  let hp = 100 - hurt.internalDamage;
  const before = hp;
  const early = hurt.stepHeal(hp, 100, BLOCK.internalHealDelayMs - 1, 0.5);
  assert.equal(early.hp, before);
  let t = BLOCK.internalHealDelayMs;
  for (let i = 0; i < 2000 && hurt.internalDamage > 0; i++, t += 16) hp = hurt.stepHeal(hp, 100, t, 0.016).hp;
  assert.equal(hp, 100);
  assert.equal(hurt.internalDamage, 0);
  assert.deepEqual(hurt.stepHeal(hp, 100, t, 0.016), { hp, changed: false });
});

test('capInternal: 내상은 잃은 체력보다 클 수 없다', () => {
  const hurt = new HeroHurt();
  hurt.internalDamage = 30;
  hurt.capInternal(90, 100);
  assert.equal(hurt.internalDamage, 10);
  hurt.capInternal(120, 100);
  assert.equal(hurt.internalDamage, 0);
});

test('나방 가루는 시간을 새로 재고, 웅덩이·물기둥은 더 긴 쪽을 남긴다', () => {
  const hurt = new HeroHurt();
  assert.equal(hurt.speedScale(0), 1);
  assert.equal(hurt.slow(0, 0.4, 3000), true);
  assert.equal(hurt.speedScale(100), 0.4);
  assert.equal(hurt.slow(100, 0.6, 1000), false);
  assert.equal(hurt.slowedUntil, 3000);
  assert.equal(hurt.slowSpeedScale, 0.6);
  assert.equal(hurt.ashDust(200), false);
  assert.equal(hurt.slowedUntil, 200 + ASH_SLOW.durationMs);
  assert.equal(hurt.slowSpeedScale, ASH_SLOW.speedScale);
  assert.equal(hurt.ashDust(200 + ASH_SLOW.durationMs), true);
  hurt.cure();
  assert.equal(hurt.slowed(500), false);
  assert.equal(hurt.slowSpeedScale, ASH_SLOW.speedScale);
});

test('잿빛 반점은 더 강한 둔화가 걸려 있으면 그쪽을 남긴다', () => {
  const strong = new HeroHurt();
  strong.ashDust(0);
  assert.equal(strong.corrode(100), true);
  assert.equal(strong.slowSpeedScale, ASH_SLOW.speedScale);
  assert.equal(strong.slowedUntil, ASH_SLOW.durationMs);
  assert.equal(strong.corrosionMarkUntil, 100 + CORROSION_MARK.durationMs);
  assert.equal(strong.corrode(200), false);
  assert.equal(strong.corrosionMarkUntil, 200 + CORROSION_MARK.durationMs);

  const weak = new HeroHurt();
  weak.slow(0, 0.9, 500);
  weak.corrode(100);
  assert.equal(weak.slowSpeedScale, CORROSION_MARK.speedScale);
  assert.equal(weak.slowedUntil, 100 + CORROSION_MARK.durationMs);
});

test('약초 기운: 붙이고, 레벨이 오르면 다시 재고, 정통으로 맞으면 사라진다', () => {
  const hurt = new HeroHurt();
  assert.equal(hurt.rescaleHerb(200), 0);
  assert.equal(hurt.loseHerb(), false);
  assert.equal(hurt.grantHerb(150), herbBonus(150));
  assert.equal(hurt.rescaleHerb(200), herbBonus(200));
  assert.equal(hurt.loseHerb(), true);
  assert.equal(hurt.herb, 0);
});

test('치유소는 약초 기운을 붙이고 내상과 둔화를 푼다, 쉬기·맞음은 내상만 지운다', () => {
  const hurt = new HeroHurt();
  hurt.guardInternal(0, 40, 100, 100);
  hurt.internalHealCarry = 0.5;
  hurt.ashDust(0);
  assert.equal(hurt.clinic(150), herbBonus(150));
  assert.equal(hurt.internalDamage, 0);
  assert.equal(hurt.internalHealCarry, 0);
  assert.equal(hurt.slowed(10), false);

  hurt.guardInternal(0, 40, 100, 100);
  hurt.ashDust(0);
  hurt.hit();
  assert.equal(hurt.internalDamage, 0);
  assert.equal(hurt.slowed(10), true);
  assert.equal(hurt.herb, herbBonus(150));
});

test('내상 랠리: 정통 피격 피해의 일부가 내상으로 남고 패링·반격 시 큰 폭으로 회수된다', () => {
  const hurt = new HeroHurt();
  const rally = hurt.rallyFromHit(1000, 40, 60, 100, 0.35);
  assert.equal(rally, 14);
  assert.equal(hurt.internalDamage, 14);
  assert.ok(hurt.rallyRecoverAmount('parry') >= 7);
  assert.ok(hurt.rallyRecoverAmount('breakFinisher') >= 10);
  const healed = hurt.recover(60, 100, hurt.rallyRecoverAmount('counter'));
  assert.ok(healed.recovered >= 10 && healed.hp === 60 + healed.recovered);
  assert.equal(hurt.rallyFromHit(2000, 100, 0, 100, 0.35), 0, '쓰러진 피격은 랠리를 남기지 않는다');
});
