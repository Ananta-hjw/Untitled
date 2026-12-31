import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTRIBUTES, HIT_FEEL, PLAYER } from '../src/config.ts';
import { STAT_IDS, allocate, canRespec, deriveStats, mitigate, pointsEarned, pointsLeft, respecCost, statCardDetail, statGain, totalStats, zeroStats } from '../src/entities/attributes.ts';

test('능력치는 네 가지(힘·체력·방어력·민첩)이고, 레벨마다 포인트를 받아 하나씩 올린다', () => {
  assert.deepEqual(STAT_IDS, ['str', 'vit', 'def', 'dex']);
  assert.equal(ATTRIBUTES.damagePerStr, 0.6);
  assert.equal(ATTRIBUTES.hpPerVit, 3);
  assert.equal(ATTRIBUTES.pointsPerLevel, 2);
  assert.equal(HIT_FEEL.critChance, 0.1);
  assert.equal(pointsEarned(1), 0);
  assert.equal(pointsEarned(3), 2 * ATTRIBUTES.pointsPerLevel);
  assert.equal(allocate(zeroStats(), 'str', 1), null, '레벨 1에는 포인트가 없다');
  let alloc = zeroStats();
  for (let i = 0; i < ATTRIBUTES.pointsPerLevel; i++) alloc = allocate(alloc, 'vit', 2);
  assert.equal(alloc.vit, ATTRIBUTES.pointsPerLevel);
  assert.equal(pointsLeft(2, alloc), 0);
  assert.equal(allocate(alloc, 'vit', 2), null);
});

test('기본 능력치에서는 원래 수치(치명타 10%·배율 1.2배)와 같고, 올리면 해당 수치만 좋아진다', () => {
  const base = deriveStats(1, totalStats(zeroStats()));
  assert.equal(base.maxHp, PLAYER.maxHp);
  assert.equal(base.damageMin, PLAYER.damageMin);
  assert.equal(base.damageTaken, 1);
  assert.equal(base.dodgeCooldown, 1);
  assert.equal(base.critChance, 0.1);
  assert.equal(base.critDamage, HIT_FEEL.critDamage);
  const up = (stat, n = 5) => deriveStats(1, totalStats(zeroStats(), { [stat]: n }));
  assert.equal(up('str', 20).damageMin, base.damageMin + Math.round(20 * 0.6));
  assert.equal(up('str').maxHp, base.maxHp);
  assert.equal(up('vit').maxHp, base.maxHp + 5 * 3);
  assert.ok(up('def').damageTaken < 1);
  const dexUp = up('dex', 5);
  assert.ok(dexUp.dodgeCooldown < 1);
  assert.ok(Math.abs(dexUp.critChance - (0.1 + 5 * ATTRIBUTES.critPerDex)) < 1e-9);
  assert.ok(Math.abs(dexUp.critDamage - (HIT_FEEL.critDamage + 5 * ATTRIBUTES.critDamagePerDex)) < 1e-9);
});

test('방어력이 높아도 피해는 최소 1이고, 민첩은 회피 대기 30% 감소·치명타 100%가 최대며 치명타 배율은 계속 오른다', () => {
  const tank = deriveStats(1, totalStats(zeroStats(), { def: 500, dex: 500 }));
  assert.equal(mitigate(3, tank), 1);
  assert.equal(tank.dodgeCooldown, 0.7);
  assert.equal(tank.critChance, 1);
  assert.ok(tank.critDamage > HIT_FEEL.critDamage);
  assert.equal(mitigate(10, deriveStats(1, totalStats(zeroStats()))), 10);
});

test('방어력은 1포인트당 받는 피해를 1%씩 줄이고 최대 80%(받는 피해 20%)까지 감소한다', () => {
  const base = deriveStats(1, totalStats(zeroStats()));
  const plus1 = deriveStats(1, totalStats(zeroStats(), { def: 1 }));
  const sturdy = deriveStats(1, totalStats(zeroStats(), { def: 20 }));
  const capped = deriveStats(1, totalStats(zeroStats(), { def: 100 }));
  assert.equal(ATTRIBUTES.defensePerDef, 0.01);
  assert.equal(ATTRIBUTES.minDamageTaken, 0.2);
  assert.equal(plus1.damageTaken, 0.99);
  assert.equal(sturdy.damageTaken, 0.8);
  assert.equal(capped.damageTaken, 0.2);
  assert.equal(mitigate(100, sturdy), 80);
  assert.equal(mitigate(100, capped), 20);
  assert.ok(mitigate(20, sturdy) < mitigate(20, base));
});

test('상태창은 포인트 하나로 무엇이 얼마나 바뀌는지 보여 준다', () => {
  const stats = totalStats(zeroStats());
  assert.equal(ATTRIBUTES.critPerDex, 0.005);
  assert.equal(ATTRIBUTES.critDamagePerDex, 0.01);
  assert.equal(statGain(1, stats, 'str'), `공격력 ${PLAYER.damageMin}~${PLAYER.damageMax} → ${PLAYER.damageMin + 1}~${PLAYER.damageMax + 1} (포인트당 +0.6)`);
  assert.equal(statGain(1, stats, 'vit'), `최대 체력 ${PLAYER.maxHp} → ${PLAYER.maxHp + 3} (+3)`);
  assert.equal(statGain(1, stats, 'def'), '받는 피해 100% → 99% (−1%)');
  assert.equal(statGain(1, totalStats(zeroStats(), { def: 80 }), 'def'), '받는 피해 이미 최대 감소(20%)');
  assert.equal(statGain(1, stats, 'dex'), '치명타 10% → 10.5%, 배율 120% → 121%\n회피 대기 100% → 99.5%');
  assert.match(statGain(1, totalStats(zeroStats(), { dex: 180 }), 'dex'), /치명타 이미 최대\(100%\), 배율 300% → 301%\n회피 대기 최대\(−30%\)/);
  assert.match(statGain(1, totalStats(zeroStats(), { dex: 100 }), 'dex'), /치명타 60% → 60\.5%, 배율 220% → 221%\n회피 대기 최대\(−30%\)/);
  assert.equal(statCardDetail(1, stats, 'dex').rows.length, 3);
  assert.equal(statCardDetail(1, stats, 'def').rows[0].value, '100% → 99%');
});

test('무기 승급은 최종 공격력에, 방어구 세트 승급은 받는 피해에 배율로 붙는다', () => {
  const stats = totalStats(zeroStats(), { str: 20 });
  const plain = deriveStats(10, stats);
  const promoted = deriveStats(10, stats, { damage: 1.25, taken: 0.92 });
  assert.equal(promoted.damageMin, Math.round(plain.damageMin * 1.25));
  assert.equal(promoted.damageMax, Math.round(plain.damageMax * 1.25));
  assert.equal(promoted.damageTaken, 0.92);
  assert.equal(promoted.maxHp, plain.maxHp);
  const strNow = deriveStats(10, stats, { damage: 1.25, taken: 1 });
  assert.match(statCardDetail(10, stats, 'str', { damage: 1.25, taken: 1 }).rows[0].value, new RegExp(`^${strNow.damageMin}~`));
});

test('능력치 초기화 비용은 레벨에 따라 오르며, 분배한 포인트가 있을 때만 초기화할 수 있다', () => {
  assert.equal(canRespec(zeroStats()), false);
  assert.equal(canRespec({ str: 2, vit: 0, def: 0, dex: 0 }), true);
  assert.equal(respecCost(1), 100);
  assert.equal(respecCost(10), 500);
  assert.ok(respecCost(20) > respecCost(10));
});
