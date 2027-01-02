import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCESSORY_SLOT_IDS, ARMOR_SLOT_IDS, ENHANCE_SLOT_IDS, GEAR, GEAR_IDS, MAX_RANK, PROMOTION_STAGES, SLOT_IDS,
  APPEARANCE_RANKS, addGear, appearanceStage, armorAppearanceLabel, armorAppearanceStage, armorPromotionStatus, armorSetRank, nextAppearanceRank, buyGear, canAffordPromotion, canSmithyWork,
  enhanceCost, enhanceSlot, equip, gearBonus, gearForSale, grantEnhance, grantSlotRank, isArmorSlot, isEnhanceSlot,
  promoteSlotWithCost, promotionRecipe, SLOT_MATERIAL, RESONANCE_ORE_FROM_RANK, rankLabel, sellGear, slotDisplayName, slotFor, slotIconId, slotStats, gearScales, armorTakenScale, weaponDamageScale,
  startingGear, unequip, weaponAppearanceLabel, zeroSlotLevels,
} from '../src/items/equipment.ts';
import { CHARACTER_SAVE_VERSION, newCharacter, parseCharacter, serializeCharacter } from '../src/entities/characterData.ts';
import { allocate, zeroStats } from '../src/entities/attributes.ts';
import { emptyInventory, addGold, addItem, countOf, enemyDrop } from '../src/items/inventory.ts';
import { weaponVisualForRank } from '../src/entities/weaponPose.ts';
import { QUESTS } from '../src/story/quests.ts';

test('장비 칸은 기본 5칸(강화·승급 분리) + 장신구 2칸이며, 시작 보너스는 STR +1, DEF +1이다', () => {
  assert.deepEqual(SLOT_IDS, ['weapon', 'head', 'body', 'hands', 'feet', 'accessory1', 'accessory2']);
  assert.deepEqual(ENHANCE_SLOT_IDS, ['weapon', 'head', 'body', 'hands', 'feet']);
  assert.deepEqual(ARMOR_SLOT_IDS, ['head', 'body', 'hands', 'feet']);
  assert.deepEqual(ACCESSORY_SLOT_IDS, ['accessory1', 'accessory2']);
  for (const s of ENHANCE_SLOT_IDS) assert.equal(isEnhanceSlot(s), true);
  for (const s of ARMOR_SLOT_IDS) assert.equal(isArmorSlot(s), true);
  assert.equal(isArmorSlot('weapon'), false);
  for (const s of ACCESSORY_SLOT_IDS) assert.equal(isEnhanceSlot(s), false);
  assert.deepEqual(startingGear().enhance, zeroSlotLevels());
  assert.deepEqual(startingGear().rank, zeroSlotLevels());
  assert.deepEqual(startingGear().equipped, {});
  assert.deepEqual(gearBonus(startingGear()), { str: 1, def: 1 });
  for (const id of GEAR_IDS) {
    assert.equal(GEAR[id].kind, 'accessory', id);
    assert.ok(GEAR[id].name && Object.keys(GEAR[id].stats).length > 0, id);
  }
});

test('강화는 골드만 필요하고 상한이 없으며 높을수록 비용이 커지고, 능력치만 오르며 외형은 바뀌지 않는다', () => {
  assert.equal(canSmithyWork('doran'), true);
  assert.equal(canSmithyWork('marta'), true);
  assert.equal(canSmithyWork('fern'), false);

  // 모든 강화 단계에서 비용이 엄격하게 증가하며 상한이 없다
  for (const slot of ENHANCE_SLOT_IDS) {
    let prev = 0;
    for (let lv = 0; lv < 35; lv++) {
      const cost = enhanceCost(slot, lv);
      assert.ok(cost > prev, `${slot} +${lv} 비용(${cost}) > 이전(${prev})`);
      prev = cost;
    }
  }

  let inv = addGold(emptyInventory(), 500_000);
  let gear = startingGear();
  // 페른에서는 강화 불가, 골드 부족 시 불가
  assert.equal(enhanceSlot(inv, gear, 'weapon', 'fern'), null);
  assert.equal(enhanceSlot({ gold: 10, items: {} }, gear, 'weapon', 'doran'), null);

  // 도란의 대장간에서 상한 없이 +30까지 강화 가능(재료 0개, 골드만 소모)
  for (let lv = 0; lv < 30; lv++) {
    const res = enhanceSlot(inv, gear, 'weapon', 'doran');
    assert.ok(res, `weapon +${lv + 1}`);
    assert.equal(res.level, lv + 1);
    inv = res.inventory;
    gear = res.gear;
  }
  assert.equal(gear.enhance.weapon, 30);
  assert.equal(gear.rank.weapon, 0, '강화만으로는 승급 단계가 오르지 않는다');
  assert.equal(weaponVisualForRank(gear.rank.weapon), 'wooden-sword', '강화만으로는 칼 외형이 바뀌지 않는다');
  assert.equal(slotIconId('weapon', gear.rank.weapon), 'wooden-sword');
  assert.equal(gearBonus(gear).str, 31, '강화는 능력치만 올린다');
});

test('외형은 승급 1·3·5단계에서만 바뀐다', () => {
  assert.deepEqual([...APPEARANCE_RANKS], [1, 3, 5]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(appearanceStage), [0, 1, 1, 3, 3, 5]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(nextAppearanceRank), [1, 3, 3, 5, 5, null]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(r => slotIconId('weapon', r)),
    ['wooden-sword', 'iron-sword', 'iron-sword', 'tempered-sword', 'tempered-sword', 'radiant-sword']);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(set => slotIconId('body', 5, set)),
    ['worn-tunic', 'leather-armor', 'leather-armor', 'scale-armor', 'scale-armor', 'radiant-armor']);
  assert.match(weaponAppearanceLabel(2), /도란의 검/, '2단계는 도란의 검 외형 그대로');
  assert.match(weaponAppearanceLabel(3), /3단계 진화 \(벼린 강철검\)/);
  assert.match(weaponAppearanceLabel(5), /5단계 진화 \(성광의 검\)/);
  assert.match(armorAppearanceLabel(4), /4단계 진화 \(비늘 철갑\)/);
  for (let r = 0; r <= MAX_RANK; r++) {
    assert.doesNotMatch(weaponAppearanceLabel(r), /추후 확정/);
    assert.doesNotMatch(armorAppearanceLabel(r), /추후 확정/);
  }
});

test('승급은 골드+재료가 모두 필요하며, 무기는 1·3·5단계에서 외형이 바뀐다(1단계=도란의 검)', () => {
  assert.deepEqual(
    PROMOTION_STAGES.map(s => [s.rank, s.label]),
    [[0, '기본'], [1, '1단계 진화'], [2, '2단계 진화'], [3, '3단계 진화'], [4, '4단계 진화'], [5, '5단계 진화']],
  );
  assert.match(weaponAppearanceLabel(1), /도란의 검/);
  assert.match(weaponAppearanceLabel(2), /2단계 진화 \(도란의 검\)/);
  assert.equal(rankLabel(MAX_RANK), '5단계 진화');

  const gear0 = startingGear();
  const recipe1 = promotionRecipe('weapon', 0);
  assert.ok(recipe1 && recipe1.gold > 0 && recipe1.materials.length > 0);
  // 골드만 있고 재료가 없으면 승급 불가
  const goldOnly = addGold(emptyInventory(), 10_000);
  assert.equal(canAffordPromotion(goldOnly, 'weapon', 0), false);
  assert.equal(promoteSlotWithCost(goldOnly, gear0, 'weapon', 'doran'), null);

  // 재료만 있고 골드가 부족하면 승급 불가
  let matsOnly = emptyInventory();
  for (const m of recipe1.materials) matsOnly = addItem(matsOnly, m.id, m.count);
  assert.equal(canAffordPromotion(matsOnly, 'weapon', 0), false);
  assert.equal(promoteSlotWithCost(matsOnly, gear0, 'weapon', 'doran'), null);

  // 골드 + 재료가 모두 충분하면 승급 성공, 재료·골드 차감 및 외형 변경
  let inv = addGold(matsOnly, recipe1.gold + 500);
  const res1 = promoteSlotWithCost(inv, gear0, 'weapon', 'doran');
  assert.ok(res1);
  assert.equal(res1.rank, 1);
  assert.equal(res1.appearanceChanged, true);
  assert.equal(res1.inventory.gold, 500);
  for (const m of recipe1.materials) assert.equal(countOf(res1.inventory, m.id), 0);
  assert.equal(weaponVisualForRank(res1.gear.rank.weapon), 'iron-sword');
  assert.equal(gearBonus(res1.gear).str, 1, '무기 승급은 STR 대신 공격력 배율을 준다');
  assert.equal(gearScales(res1.gear).damage, 1.25);
  assert.match(slotDisplayName('weapon', 0, 1), /무기 \+0 · 1단계 진화/);

  // 2단계 승급
  const recipe2 = promotionRecipe('weapon', 1);
  let inv2 = addGold(emptyInventory(), recipe2.gold);
  for (const m of recipe2.materials) inv2 = addItem(inv2, m.id, m.count);
  const res2 = promoteSlotWithCost(inv2, res1.gear, 'weapon', 'marta');
  assert.ok(res2);
  assert.equal(res2.rank, 2);
  assert.equal(res2.appearanceChanged, false, '2단계는 외형이 바뀌지 않는다');
  assert.equal(weaponVisualForRank(res2.gear.rank.weapon), 'iron-sword');

  // 3단계 승급: 외형이 바뀐다
  const recipe3 = promotionRecipe('weapon', 2);
  let inv3 = addGold(emptyInventory(), recipe3.gold);
  for (const m of recipe3.materials) inv3 = addItem(inv3, m.id, m.count);
  const res3 = promoteSlotWithCost(inv3, res2.gear, 'weapon', 'marta');
  assert.ok(res3);
  assert.equal(res3.appearanceChanged, true);
  assert.equal(weaponVisualForRank(res3.gear.rank.weapon), 'tempered-sword');

  // 장에 따른 상한은 없다: 재료와 골드만 있으면 어느 칸이든 5단계까지 오른다
  for (const slot of ENHANCE_SLOT_IDS) {
    let bag = addGold(emptyInventory(), 1_000_000), gear = startingGear();
    for (const id of new Set([SLOT_MATERIAL[slot], 'resonance-ore'])) bag = addItem(bag, id, MAX_RANK);
    for (let rank = 1; rank <= MAX_RANK; rank++) {
      const step = promoteSlotWithCost(bag, gear, slot, 'doran');
      assert.equal(step?.rank, rank, `${slot} ${rank}단계`);
      ({ inventory: bag, gear } = step);
    }
    assert.equal(promoteSlotWithCost(bag, gear, slot, 'doran'), null, `${slot}은 5단계가 끝이다`);
  }

  // 5단계(최대 승급) 이후에는 추가 승급 불가
  assert.equal(promotionRecipe('weapon', MAX_RANK), null);
});

test('방어구 세트 단계는 4부위가 모두 같아질 때마다 오르고, 외형은 세트 1·3·5단계에서만 바뀐다', () => {
  let gear = startingGear();
  let inv = addGold(emptyInventory(), 50_000);
  inv = addItem(inv, 'iron-shard', 50);
  inv = addItem(inv, 'slime-gel', 50);
  inv = addItem(inv, 'bronze-ingot', 50);
  inv = addItem(inv, 'tanned-leather', 50);

  // 3부위만 1단계로 승급하면 방어구 외형은 아직 0(기본)
  for (const slot of ['head', 'body', 'hands']) {
    const res = promoteSlotWithCost(inv, gear, slot, 'doran');
    assert.ok(res);
    assert.equal(res.appearanceChanged, false, `${slot}만 올려서는 아직 방어구 외형 변화 없음`);
    assert.equal(armorSetRank(res.gear), 0);
    inv = res.inventory;
    gear = res.gear;
  }
  const midStatus = armorPromotionStatus(gear);
  assert.equal(midStatus.stage, 0);
  assert.equal(midStatus.nextStage, 1);
  assert.equal(midStatus.readyCount, 3);
  assert.deepEqual(midStatus.missing, ['feet']);

  // 마지막 신발까지 1단계 승급 -> 4부위 전부 1단계! 방어구 외형 1단계 진화 해금!
  const fourth = promoteSlotWithCost(inv, gear, 'feet', 'doran');
  assert.ok(fourth);
  assert.equal(fourth.appearanceChanged, true);
  assert.equal(fourth.armorStage, 1);
  assert.equal(armorSetRank(fourth.gear), 1);
  assert.equal(armorAppearanceStage(fourth.gear), 1);
  assert.match(armorAppearanceLabel(1), /1단계 진화/);
  inv = fourth.inventory;
  gear = fourth.gear;

  // 몸통만 2단계로 먼저 올려도 아직 1단계 외형 유지
  const body2 = promoteSlotWithCost(inv, gear, 'body', 'marta');
  assert.ok(body2);
  assert.equal(body2.appearanceChanged, false);
  assert.equal(armorSetRank(body2.gear), 1);
  inv = body2.inventory;
  gear = body2.gear;

  // 나머지 3부위(머리·장갑·신발)까지 전부 2단계: 세트 2단계(받는 피해 감소는 오르지만) 외형은 1단계 그대로
  for (const [idx, slot] of ['head', 'hands', 'feet'].entries()) {
    const res = promoteSlotWithCost(inv, gear, slot, 'marta');
    assert.ok(res);
    assert.equal(res.appearanceChanged, false);
    assert.equal(armorSetRank(res.gear), idx === 2 ? 2 : 1);
    assert.equal(armorAppearanceStage(res.gear), 1);
    inv = res.inventory;
    gear = res.gear;
  }
  assert.ok(gearScales(gear).taken < 0.9, '세트 2단계 보너스는 외형과 따로 오른다');

  // 네 부위 모두 3단계가 되는 순간 외형 3단계 해금
  for (const [idx, slot] of ['head', 'body', 'hands', 'feet'].entries()) {
    inv = addItem(inv, 'resonance-ore', 1);
    const res = promoteSlotWithCost(inv, gear, slot, 'marta');
    assert.ok(res);
    assert.equal(res.appearanceChanged, idx === 3);
    assert.equal(armorAppearanceStage(res.gear), idx === 3 ? 3 : 1);
    inv = res.inventory;
    gear = res.gear;
  }
});

test('무료 승급은 1장 끝 도란의 검(무기 1단계)과 8장 두 번째 벼림(무기 2단계)뿐이다', () => {
  const promoteQuests = QUESTS.filter(q => q.rewardPromote && q.rewardPromote.length > 0);
  assert.deepEqual(promoteQuests.map(q => q.id), ['first-sword', 'second-forging']);
  assert.deepEqual(promoteQuests.map(q => q.rewardPromote), [[{ slot: 'weapon', targetRank: 1 }], [{ slot: 'weapon', targetRank: 2 }]]);

  const granted = grantSlotRank(startingGear(), 'weapon', 1);
  assert.equal(granted.rank, 1);
  assert.equal(granted.appearanceChanged, true);
  assert.equal(weaponVisualForRank(granted.gear.rank.weapon), 'iron-sword');
  assert.equal(gearBonus(granted.gear).str, 1);
  assert.equal(gearScales(granted.gear).damage, 1.25);
  // 2단계는 겉모습을 바꾸지 않고 피해만 올린다.
  const again = grantSlotRank(granted.gear, 'weapon', 2);
  assert.equal(again.rank, 2);
  assert.equal(again.appearanceChanged, false);
  assert.equal(gearScales(again.gear).damage, 1.5);
});

test('장신구는 구매·판매·착용·해제가 되고 빈 장신구 칸부터 들어간다. 기본 5칸에는 끼거나 벗을 수 없다', () => {
  const rich = addGold(emptyInventory(), 1000);
  const bought1 = buyGear(rich, startingGear(), 'clover-charm', 'doran');
  assert.equal(bought1.inventory.gold, 1000 - GEAR['clover-charm'].price);
  const bought2 = buyGear(bought1.inventory, bought1.gear, 'blue-bead', 'doran');
  assert.equal(slotFor(bought2.gear, 'clover-charm'), 'accessory1');
  assert.equal(equip(bought2.gear, 'clover-charm', 'weapon'), null);
  assert.equal(unequip(bought2.gear, 'weapon'), null);

  let worn = equip(bought2.gear, 'clover-charm');
  assert.equal(worn.equipped.accessory1, 'clover-charm');
  assert.equal(slotFor(worn, 'blue-bead'), 'accessory2');
  worn = equip(worn, 'blue-bead');
  assert.equal(worn.equipped.accessory2, 'blue-bead');
  assert.deepEqual(gearBonus(worn), { str: 1, def: 3, vit: 2, dex: 3 });

  const removed = unequip(worn, 'accessory1');
  assert.equal(removed.equipped.accessory1, undefined);
  assert.equal(removed.bag['clover-charm'], 1);
  const sold = sellGear({ gold: 0, items: {} }, removed, 'clover-charm');
  assert.equal(sold.inventory.gold, GEAR['clover-charm'].sellPrice);
  assert.equal(sellGear(sold.inventory, sold.gear, 'clover-charm'), null);
});

test('리네아의 들꽃 팔찌는 장신구 칸에 끼워 VIT +2를 얻고 상점에서 사거나 팔 수 없다', () => {
  assert.equal(GEAR['wildflower-bracelet'].kind, 'accessory');
  assert.deepEqual(GEAR['wildflower-bracelet'].stats, { vit: 2 });
  assert.equal(GEAR['wildflower-bracelet'].price, undefined);
  const bag = addGear(startingGear(), 'wildflower-bracelet');
  assert.equal(buyGear({ gold: 9999, items: {} }, bag, 'wildflower-bracelet'), null);
  assert.equal(sellGear({ gold: 0, items: {} }, bag, 'wildflower-bracelet'), null, '기념품 장신구는 팔 수 없다');
  const worn = equip(bag, 'wildflower-bracelet');
  assert.equal(worn.equipped.accessory1, 'wildflower-bracelet');
  assert.equal(gearBonus(worn).vit, 2);
});

test('상점별 장신구: 도란(1장 부적), 마르타(청동 방울 귀걸이), 페른(갈대 매듭 팔찌)이 분리된다', () => {
  assert.deepEqual(gearForSale('doran'), ['clover-charm', 'blue-bead']);
  assert.deepEqual(gearForSale('marta'), ['bronze-bell-earring']);
  assert.deepEqual(gearForSale('fern'), ['reed-knot-bracelet']);
  const rich = addGold(emptyInventory(), 2000), gear = startingGear();
  assert.equal(buyGear(rich, gear, 'bronze-bell-earring', 'doran'), null);
  assert.equal(buyGear(rich, gear, 'bronze-bell-earring', 'fern'), null);
  assert.equal(buyGear(rich, gear, 'bronze-bell-earring', 'marta').gear.bag['bronze-bell-earring'], 1);
  assert.equal(buyGear(rich, gear, 'reed-knot-bracelet', 'doran'), null);
  assert.equal(buyGear(rich, gear, 'reed-knot-bracelet', 'fern').gear.bag['reed-knot-bracelet'], 1);
});

test('상태·장비 저장은 무제한 강화와 승급 단계·장신구를 유지하고 예전 저장도 호환 변환한다', () => {
  let g = grantSlotRank(startingGear(), 'weapon', 1).gear;
  g = { ...g, enhance: { ...g.enhance, weapon: 35, feet: 12 } };
  g = equip(addGear(g, 'wildflower-bracelet'), 'wildflower-bracelet');
  const data = { alloc: allocate(zeroStats(), 'str', 2), gear: g };
  assert.deepEqual(parseCharacter(serializeCharacter(data), 2), data);
  assert.deepEqual(parseCharacter(serializeCharacter(data), 1).alloc, zeroStats(), '레벨 1에는 포인트가 없다');
  assert.deepEqual(parseCharacter(null, 5), newCharacter());
  assert.deepEqual(parseCharacter('{oops', 5), newCharacter());

  // 깨진 값 및 삭제된 능력치(int·luk)는 안전하게 걸러 낸다 (기존 포인트 자동 환급, rank는 0~5 클램프, enhance는 무제한 비음수)
  const odd = JSON.stringify({
    version: CHARACTER_SAVE_VERSION,
    alloc: { str: -3, int: 4, luk: 'x' },
    gear: {
      enhance: { weapon: 42, head: -2, body: 4 },
      rank: { weapon: 99, head: -1, body: 2 },
      bag: { 'clover-charm': 2, moon: 1, 'blue-bead': -1 },
      equipped: { weapon: 'clover-charm', accessory1: 'clover-charm', toString: 'x' },
    },
  });
  assert.deepEqual(parseCharacter(odd, 5), {
    alloc: zeroStats(),
    gear: {
      enhance: { weapon: 42, head: 0, body: 4, hands: 0, feet: 0 },
      rank: { weapon: MAX_RANK, head: 0, body: 2, hands: 0, feet: 0 },
      bag: { 'clover-charm': 2 },
      equipped: { accessory1: 'clover-charm' },
    },
  });

  // 예전(아이템 교체형) 저장 파일 자동 변환 확인
  const legacy = JSON.stringify({
    version: CHARACTER_SAVE_VERSION,
    alloc: {},
    gear: {
      bag: { 'practice-sword': 1, 'light-boots': 1, 'blue-bead': 1 },
      equipped: { weapon: 'iron-sword', body: 'leather-armor', accessory1: 'wildflower-bracelet' },
    },
  });
  const migrated = parseCharacter(legacy, 5).gear;
  assert.deepEqual(migrated.rank, { weapon: 1, head: 0, body: 1, hands: 0, feet: 1 });
  assert.deepEqual(migrated.enhance, { weapon: 0, head: 0, body: 0, hands: 0, feet: 0 });
  assert.deepEqual(migrated.bag, { 'blue-bead': 1 });
  assert.deepEqual(migrated.equipped, { accessory1: 'wildflower-bracelet' });

  // 예전(통합 강화 enhance만 있고 rank 없음) 저장에서 enhance >= 30도 rank=5, 잔여 강화 보존
  const legacyHigh = JSON.stringify({
    version: CHARACTER_SAVE_VERSION,
    alloc: {},
    gear: {
      enhance: { weapon: 33, body: 12 },
      bag: {},
      equipped: {},
    },
  });
  const migratedHigh = parseCharacter(legacyHigh, 5).gear;
  assert.equal(migratedHigh.rank.weapon, MAX_RANK);
  assert.equal(migratedHigh.enhance.weapon, 33 - MAX_RANK * 5);
  assert.equal(migratedHigh.rank.body, 2);
  assert.equal(migratedHigh.enhance.body, 2);
});

test('퀘스트 보상 강화는 비용 없이 지정 칸을 올리고 다른 칸과 승급은 그대로 둔다', () => {
  const gear = startingGear();
  const { gear: next, level } = grantEnhance(gear, 'weapon', 1);
  assert.equal(level, (gear.enhance.weapon ?? 0) + 1);
  assert.equal(next.enhance.weapon, level);
  assert.equal(next.enhance.body, gear.enhance.body);
  assert.deepEqual(next.rank, gear.rank);
  assert.equal(grantEnhance(next, 'weapon', 2).level, level + 2);
  assert.equal(grantEnhance(next, 'weapon', -3).level, level, '음수는 올리지도 내리지도 않는다');
});

test('승급 배율: 무기는 단계마다 공격력 +25%, 방어구는 4부위가 모두 같은 단계일 때만 받는 피해 −8%', () => {
  assert.equal(weaponDamageScale(0), 1);
  assert.equal(weaponDamageScale(2), 1.5);
  assert.deepEqual(gearScales(startingGear()), { damage: 1, taken: 1 });
  let gear = startingGear();
  for (const slot of ['head', 'body', 'hands']) gear = grantSlotRank(gear, slot, 1).gear;
  assert.equal(gearScales(gear).taken, 1, '세 부위만으로는 세트 보너스가 없다');
  gear = grantSlotRank(gear, 'feet', 1).gear;
  assert.equal(gearScales(gear).taken, armorTakenScale(1));
  assert.equal(armorTakenScale(1), 0.92);
});

test('승급 재료는 부위마다 하나: 무기 철광석, 투구·갑옷 청동 주괴, 장갑·신발 가죽. 1개씩이고 3단계부터 공명 광석 1개가 더 든다', () => {
  assert.deepEqual(SLOT_MATERIAL, { weapon: 'iron-shard', head: 'bronze-ingot', body: 'bronze-ingot', hands: 'tanned-leather', feet: 'tanned-leather' });
  assert.equal(RESONANCE_ORE_FROM_RANK, 3);
  for (const slot of Object.keys(SLOT_MATERIAL)) {
    for (let rank = 0; rank < MAX_RANK; rank++) {
      const recipe = promotionRecipe(slot, rank);
      const expected = [{ id: SLOT_MATERIAL[slot], count: 1 }];
      if (rank + 1 >= 3) expected.push({ id: 'resonance-ore', count: 1 });
      assert.deepEqual(recipe.materials, expected, `${slot} ${rank}→${rank + 1}`);
      assert.ok(recipe.gold > 0, '골드는 어느 부위든 든다');
    }
  }
});

test('승급 재료는 몬스터가 떨어뜨리지 않고, 정해진 퀘스트 말고는 보상으로도 주지 않는다', async () => {
  const { QUESTS } = await import('../src/story/quests.ts');
  const { MONSTERS } = await import('../src/combat/monsterTypes.ts');
  const materials = new Set([...Object.values(SLOT_MATERIAL), 'resonance-ore']);
  for (const kind of [...Object.keys(MONSTERS), undefined]) {
    for (const r of [0, 0.1, 0.3, 0.5, 0.9, 0.999]) {
      for (const item of enemyDrop(kind, () => r, 10).items) assert.ok(!materials.has(item.id), `${kind} 전리품 ${item.id}`);
    }
  }
  // 승급 재료를 주는 퀘스트는 사용자가 정한 것만 여기에 적는다.
  // 3장 메인 3(시들지 않는 정원)의 청동 주괴 둘은 docs/story-chapter3.md에 사용자가 적어 둔 보상이다.
  // 4장 메인 3(서리 수레)의 무두질한 가죽 하나는 사용자가 정한 완료 보상이다.
  const allowed = new Set(['marta-bellows', 'undying-garden', 'frost-cart']);
  for (const q of QUESTS) {
    if (allowed.has(q.id)) continue;
    const given = [...(q.rewardItems ?? []), ...(q.steps ?? [q.objective]).flatMap(o => o.reward?.items ?? [])];
    for (const item of given) assert.ok(!materials.has(item.id), `${q.id} 보상 ${item.id}`);
  }
});

test('모든 장신구에 고유 패시브가 있고, gearPassives가 착용 2칸의 효과를 합산·상한 보정한다', async () => {
  const { GEAR_IDS, gearPassives } = await import('../src/items/equipment.ts');
  for (const id of GEAR_IDS) {
    assert.ok(GEAR[id].passive?.label, `${id}에 고유 패시브 설명이 있어야 한다`);
  }
  const base = gearPassives(startingGear());
  assert.equal(base.riposteDamageBonus, 0);
  assert.equal(base.parryWindowBonusMs, 0);

  let g = addGear(addGear(startingGear(), 'mentor-wrist-cord'), 'graben-bounty-badge');
  g = equip(g, 'mentor-wrist-cord', 'accessory1');
  g = equip(g, 'graben-bounty-badge', 'accessory2');
  const combo = gearPassives(g);
  assert.equal(combo.riposteDamageBonus, 0.15);
  assert.equal(combo.staggerDamageBonus, 0.2);

  let twoParry = addGear(addGear(startingGear(), 'untied-knot'), 'pio-wood-charm');
  twoParry = equip(twoParry, 'untied-knot', 'accessory1');
  twoParry = equip(twoParry, 'pio-wood-charm', 'accessory2');
  assert.equal(gearPassives(twoParry).parryWindowBonusMs, 38);
});
