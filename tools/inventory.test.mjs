import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ITEMS, MAX_STACK, addGold, addItem, applyDrop, buy, countOf, emptyInventory, parseInventory,
  removeItem, sell, serializeInventory, slimeDrop,
} from '../src/items/inventory.ts';
import { QUESTS } from '../src/story/quests.ts';

test('아이템을 넣고 빼고, 한 칸은 최대 개수를 넘지 않는다', () => {
  let inv = addItem(emptyInventory(), 'antidote-herb', 3);
  assert.equal(countOf(inv, 'antidote-herb'), 3);
  inv = removeItem(inv, 'antidote-herb', 2);
  assert.equal(countOf(inv, 'antidote-herb'), 1);
  assert.equal(removeItem(inv, 'antidote-herb', 2), null);
  assert.deepEqual(removeItem(inv, 'antidote-herb').items, {}, '다 쓰면 칸이 사라진다');
  assert.equal(countOf(addItem(inv, 'antidote-herb', 500), 'antidote-herb'), MAX_STACK);
  assert.equal(addGold(emptyInventory(), -10).gold, 0);
});

test('체력을 채우는 가방 아이템은 없다: 체력은 물약 병·치유소·휴식으로만 채운다', () => {
  for (const def of Object.values(ITEMS)) assert.ok(!('heal' in def), def.id);
  for (const id of ['lunch', 'travel-biscuit', 'dried-fig', 'dried-fish', 'potion']) assert.ok(!(id in ITEMS), id);
});

test('잡화점: 골드가 있으면 사고, 모자라면 못 사고, 재료는 판다', () => {
  let inv = addGold(emptyInventory(), 50);
  inv = buy(inv, 'antidote-herb', 2);
  assert.deepEqual([inv.gold, countOf(inv, 'antidote-herb')], [50 - ITEMS['antidote-herb'].price * 2, 2]);
  assert.equal(buy(inv, 'antidote-herb', 3), null, '골드가 모자라다');
  assert.equal(buy(inv, 'slime-gel'), null, '팔지 않는 물건');
  inv = sell(addItem(inv, 'slime-gel', 3), 'slime-gel', 3);
  assert.equal(inv.gold, 20 + ITEMS['slime-gel'].sellPrice * 3);
  assert.equal(sell(inv, 'slime-gel'), null);
});

test('슬라임은 골드 3~6과 가끔 점액을 떨어뜨리고, 모든 몬스터 골드는 레벨(+20%/레벨)과 정예/보스 가중치에 비례한다', async () => {
  const { enemyDrop, scaleGoldForLevel, GOLD_LEVEL_SCALE } = await import('../src/items/inventory.ts');
  assert.equal(GOLD_LEVEL_SCALE, 0.2);
  assert.deepEqual(slimeDrop(() => 0), { gold: 3, items: [{ id: 'slime-gel', count: 1 }] }, '물약은 떨어뜨리지 않는다 (물약 병은 치유소에서 채운다)');
  assert.deepEqual(slimeDrop(() => 0.99), { gold: 6, items: [] });
  assert.equal(slimeDrop(() => 0, 6).gold, 6, 'Lv.6 슬라임은 Lv.1의 2배 골드');
  assert.equal(enemyDrop('reed-stalker', () => 0, 1).gold, 5);
  assert.equal(enemyDrop('reed-stalker', () => 0, 11).gold, 15, 'Lv.11 일반 몹은 3배 골드');
  assert.equal(enemyDrop('swamp-lurker', () => 0, 11).gold, 30, 'Lv.11 정예는 2배 가중치');
  assert.equal(enemyDrop('ashen-hound', () => 0, 11).gold, 30, '3장 정예도 2배 가중치');
  assert.equal(enemyDrop('channel-keeper', () => 0, 11).gold, 30, '수로지기도 2배 가중치');
  assert.equal(enemyDrop('corrosion-executioner', () => 0, 7).gold, scaleGoldForLevel(5 * 3, 7), '보스는 3배 가중치');
  assert.equal(enemyDrop('undying-gardener', () => 0, 18).gold, scaleGoldForLevel(5 * 3, 18), '3장 중간보스도 3배 가중치');
  assert.equal(enemyDrop('frost-mane', () => 0, 20).gold, scaleGoldForLevel(5 * 3, 20), '4장 중간보스도 3배 가중치');
  assert.equal(enemyDrop('lotus-mother', () => 0, 23).gold, scaleGoldForLevel(5 * 3, 23), '5장 중간보스도 3배 가중치');
  const inv = applyDrop(emptyInventory(), slimeDrop(() => 0));
  assert.deepEqual(inv, { gold: 3, items: { 'slime-gel': 1 } });
});

test('퀘스트 보상의 아이템은 모두 있는 아이템이다', () => {
  for (const q of QUESTS) for (const item of q.rewardItems ?? []) assert.ok(ITEMS[item.id] && item.count > 0, q.id);
  assert.ok(!('potion' in ITEMS), '회복 물약은 가방 아이템이 아니다');
  assert.ok(QUESTS.some((q) => q.rewardGold > 0));
});

test('가방은 저장했다가 그대로 불러오고, 깨진 값은 버린다', () => {
  const inv = { gold: 123, items: { 'antidote-herb': 4, 'slime-gel': 2 } };
  assert.deepEqual(parseInventory(serializeInventory(inv)), inv);
  assert.deepEqual(parseInventory(null), emptyInventory());
  assert.deepEqual(parseInventory('nope'), emptyInventory());
  assert.deepEqual(parseInventory(JSON.stringify({ version: 2, gold: 5, items: {} })), emptyInventory());
  assert.deepEqual(parseInventory(JSON.stringify({ version: 1, gold: -5, items: { 'antidote-herb': 1000, sword: 1, 'blue-dew': 0, 'slime-gel': 1.5 } })),
    { gold: 0, items: { 'antidote-herb': MAX_STACK } });
  assert.deepEqual(parseInventory(JSON.stringify({ version: 1, gold: 9, items: { potion: 3, lunch: 2, 'travel-biscuit': 1, 'blue-dew': 1, 'antidote-herb': 1 } })), { gold: 9, items: { 'antidote-herb': 1 } },
    '예전 저장의 물약·회복 음식·푸른 이슬(마나 삭제)은 버린다');
});

test('해독 약초는 느려짐을 풀고, 마나를 채우는 물건은 없다', async () => {
  const { useConsumable, canUse, itemEffectText } = await import('../src/items/inventory.ts');
  assert.ok(!('blue-dew' in ITEMS), '마나를 게임에서 없애 푸른 이슬도 없앴다');
  for (const def of Object.values(ITEMS)) assert.ok(!('mana' in def), def.id);
  const bag = addItem(emptyInventory(), 'antidote-herb');
  const status = { hp: 50, maxHp: 100, slowed: true };
  assert.deepEqual(useConsumable(bag, 'antidote-herb', status), { inventory: removeItem(bag, 'antidote-herb'), cured: true });
  // 효과가 없으면 쓰지 않는다.
  assert.equal(canUse('antidote-herb', { ...status, slowed: false }), false, '느려지지 않았으면');
  assert.equal(useConsumable(bag, 'antidote-herb', { ...status, slowed: false }), null);
  assert.equal(canUse('antidote-herb', { ...status, hp: 0 }), false, '쓰러진 뒤에는');
  assert.equal(canUse('slime-gel', status), false, '재료는 못 쓴다');
  assert.equal(itemEffectText('antidote-herb'), '느려짐 해소');
});

test('상점마다 파는 물건이 다르다: 메리나·페른·버들목·하얀 샘·그라벤에 전투 보조 소모품이 입고된다. 상점에 없는 물건은 못 산다', async () => {
  const { SHOP_STOCK, CONSUMABLE_BUFFS, canUse, useConsumable, itemEffectText } = await import('../src/items/inventory.ts');
  assert.deepEqual(SHOP_STOCK.merina, ['antidote-herb', 'whetstone']);
  assert.deepEqual(SHOP_STOCK.fern, ['antidote-herb', 'whetstone', 'steady-salve']);
  assert.ok(SHOP_STOCK.willow.includes('rally-incense'));
  assert.ok(SHOP_STOCK['white-spring'].includes('steady-salve') && SHOP_STOCK['white-spring'].includes('rally-incense'));
  assert.ok(SHOP_STOCK.graben.includes('whetstone') && SHOP_STOCK.graben.includes('rally-incense'));
  for (const ids of Object.values(SHOP_STOCK)) for (const id of ids) assert.ok(ITEMS[id].price > 0, id);
  const rich = addGold(emptyInventory(), 500);
  assert.equal(buy(rich, 'slime-gel', 1, 'fern'), null);
  assert.equal(buy(rich, 'rally-incense', 1, 'merina'), null, '메리나 상점에 없는 물건은 못 산다');
  assert.equal(countOf(buy(rich, 'antidote-herb', 2, 'fern'), 'antidote-herb'), 2);
  assert.equal(buy(rich, 'antidote-herb', 2, 'fern').gold, 500 - ITEMS['antidote-herb'].price * 2);

  // 전투 보조 소모품 3종 동작 검증
  const alive = { hp: 80, maxHp: 100, slowed: false, internalDamage: 0 };
  assert.equal(canUse('whetstone', alive), true);
  assert.equal(canUse('steady-salve', alive), true);
  assert.equal(canUse('rally-incense', alive), false, '내상이 없으면 내상 진정 향초를 쓰지 않는다');
  assert.equal(canUse('rally-incense', { ...alive, internalDamage: 18 }), true);
  const usedWhetstone = useConsumable(addItem(emptyInventory(), 'whetstone', 1), 'whetstone', alive);
  assert.equal(usedWhetstone?.buff, 'whetstone');
  assert.equal(CONSUMABLE_BUFFS.whetstone.damageScale, 1.15);
  const usedIncense = useConsumable(addItem(emptyInventory(), 'rally-incense', 1), 'rally-incense', { ...alive, internalDamage: 20 });
  assert.equal(usedIncense?.curedRally, true);
  const usedSalve = useConsumable(addItem(emptyInventory(), 'steady-salve', 1), 'steady-salve', { ...alive, slowed: true });
  assert.equal(usedSalve?.cured, true);
  assert.equal(usedSalve?.buff, 'steady');
  assert.match(itemEffectText('whetstone'), /공격력/);
  assert.match(itemEffectText('rally-incense'), /내상/);
  assert.match(itemEffectText('steady-salve'), /둔화 저항/);
});

test('1장 서브 보상 아이템: 기념품(도시락 보자기·조약돌·연구 메모)은 사용·판매할 수 없다', async () => {
  const { canUse, itemEffectText } = await import('../src/items/inventory.ts');
  let inv = addItem(addItem(addItem(emptyInventory(), 'serena-lunch', 1), 'sia-pebble', 1), 'vernel-memo', 1);
  for (const id of ['serena-lunch', 'sia-pebble', 'vernel-memo']) {
    assert.equal(ITEMS[id].kind, 'keepsake');
    assert.equal(canUse(id, { hp: 10, maxHp: 100, slowed: true }), false);
    assert.equal(sell(inv, id), null, `${id} 기념품은 팔 수 없다`);
    assert.match(itemEffectText(id), /기념품/);
  }
  assert.deepEqual(parseInventory(serializeInventory(inv)), inv);
});

test('옛 가방을 불러올 때 보상에서 빠진 도르의 약초 주머니를 건너뛴다', () => {
  const raw = JSON.stringify({ version: 1, gold: 9, items: { 'dor-herb-pouch': 1, 'antidote-herb': 1 } });
  assert.deepEqual(parseInventory(raw), { gold: 9, items: { 'antidote-herb': 1 } });
});

test('승급 재료는 상점에 팔 수 없고, 슬라임 점액은 일반 판매 재료로 표시된다', async () => {
  const { itemEffectText } = await import('../src/items/inventory.ts');
  for (const id of ['iron-shard', 'bronze-ingot', 'tanned-leather', 'resonance-ore']) {
    assert.equal(ITEMS[id].sellPrice, 0, `${id}는 팔 수 없다`);
    const inv = addItem(emptyInventory(), id, 1);
    assert.equal(sell(inv, id), null, `${id} 판매 차단`);
    assert.equal(itemEffectText(id), '승급 재료 · 팔 수 없다');
  }
  assert.equal(itemEffectText('slime-gel'), '재료 · 상점 판매 가능');
  assert.ok(ITEMS['slime-gel'].sellPrice > 0);
});
