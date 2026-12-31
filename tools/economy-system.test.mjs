import assert from 'node:assert/strict';
import test from 'node:test';
import { EconomySystem } from '../src/scenes/game/systems/EconomySystem.ts';
import { FLASK, FLASK_SAVE_KEY } from '../src/items/healFlask.ts';
import { INVENTORY_SAVE_KEY, USE_COOLDOWN_MS } from '../src/items/inventory.ts';

function memory(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

test('저장된 가방과 물약 병을 읽고, 바꿀 때마다 저장한다', () => {
  const storage = memory();
  const first = new EconomySystem(storage);
  assert.deepEqual(first.inventory, { gold: 0, items: {} });
  first.receive(120, [{ id: 'slime-gel', count: 2 }]);
  first.collect({ gold: 5, items: [{ id: 'antidote-herb', count: 1 }] });
  first.changeGold(-25);
  assert.equal(first.gold, 100);
  assert.ok(storage.data.has(INVENTORY_SAVE_KEY));

  const again = new EconomySystem(storage);
  assert.deepEqual(again.inventory, { gold: 100, items: { 'slime-gel': 2, 'antidote-herb': 1 } });
  assert.equal(again.flask.left, FLASK.baseCharges);
});

test('물약은 재사용 시간 동안 다시 마실 수 없고, 비면 치유소에서 다시 채운다', () => {
  const storage = memory();
  const economy = new EconomySystem(storage);
  assert.equal(economy.canDrink(0, 200, 200), false, '체력이 가득하면 못 마신다');
  assert.equal(economy.drink(0, 40, 200, 0), 50);
  assert.equal(economy.flask.left, FLASK.baseCharges - 1);
  assert.equal(economy.flaskCooldown(0), FLASK.cooldownMs);
  assert.equal(economy.drink(FLASK.cooldownMs - 1, 90, 200, 0), undefined, '재사용 시간 안');
  assert.equal(economy.drink(FLASK.cooldownMs, 90, 200, 25), 75, '퀘스트 회복량 강화를 더한다');
  assert.equal(economy.flask.left, 0);
  assert.equal(economy.drink(FLASK.cooldownMs * 3, 90, 200, 0), undefined, '비었다');
  assert.equal(economy.flaskLabel(), `물약 0/${FLASK.baseCharges}`);
  assert.equal(JSON.parse(storage.data.get(FLASK_SAVE_KEY)).left, 0);
  assert.equal(economy.refillFlask(), FLASK.baseCharges);
  assert.equal(economy.refillFlask(), 0, '이미 가득');
});

test('퀘스트 보상과 단계 보상이 병을 키운다', () => {
  const economy = new EconomySystem(memory());
  economy.drink(0, 10, 200, 0);
  economy.applyFlaskReward({ charges: 1, refill: true });
  assert.equal(economy.flask.left, FLASK.baseCharges + 1);
  assert.equal(economy.claimStepCharges(0), false, '받을 것이 없으면 그대로');
  assert.equal(economy.claimStepCharges(1), true);
  assert.equal(economy.claimStepCharges(1), false, '같은 단계 보상은 한 번만');
});

test('소모품은 함께 쓰는 재사용 시간이 있고, 맵을 옮겨도 남은 시간이 이어진다', () => {
  const storage = memory({ [INVENTORY_SAVE_KEY]: JSON.stringify({ version: 1, gold: 0, items: { 'antidote-herb': 2 } }) });
  const economy = new EconomySystem(storage);
  const hurt = { hp: 100, maxHp: 200, slowed: true };
  assert.equal(economy.useItem('antidote-herb', { ...hurt, slowed: false }, 0), undefined, '효과가 없으면 쓰지 않는다');
  assert.equal(economy.useItem('antidote-herb', hurt, 0)?.cured, true);
  assert.equal(economy.useItem('antidote-herb', hurt, USE_COOLDOWN_MS - 1), undefined, '재사용 시간 안');
  const carried = economy.useCarryMs(5000);
  assert.equal(carried, USE_COOLDOWN_MS - 5000);
  const next = new EconomySystem(storage, carried);
  assert.equal(next.nextUseAt, carried);
  assert.equal(next.inventory.items['antidote-herb'], 1);
  assert.equal(new EconomySystem(storage, 'bad').nextUseAt, 0);
  assert.equal(new EconomySystem(storage, 10 ** 9).nextUseAt, USE_COOLDOWN_MS);
});

test('이야기에서 건넨 물건은 가방과 저장에서 빠지고, 없는 물건은 넘어간다', async () => {
  const { QUESTS } = await import('../src/story/quests.ts');
  const { handsOver } = QUESTS.find(q => q.id === 'second-forging');
  assert.deepEqual(handsOver, ['pillar-core']);
  const storage = memory(), economy = new EconomySystem(storage);
  economy.receive(10, [{ id: 'pillar-core', count: 1 }, { id: 'antidote-herb', count: 1 }]);
  economy.handOver(handsOver);
  economy.handOver(handsOver);
  assert.deepEqual(new EconomySystem(storage).inventory.items, { 'antidote-herb': 1 });
  assert.equal(economy.gold, 10);
});

test('저장소가 막혀 있어도 이번 실행 동안은 기억한다', () => {
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
  const economy = new EconomySystem(broken);
  economy.changeGold(30);
  assert.equal(economy.gold, 30);
  assert.equal(economy.drink(0, 10, 200, 0), 50);
});

test('대장간 강화·승급과 장신구 거래는 가방과 장비를 함께 바꿔 둘 다 저장한다', async () => {
  const { CHARACTER_SAVE_KEY } = await import('../src/entities/characterData.ts');
  const { enhanceCost, promotionRecipe, GEAR } = await import('../src/items/equipment.ts');
  const storage = memory();
  const economy = new EconomySystem(storage);
  economy.loadCharacter(1);
  const cost = enhanceCost('hands', 0);
  assert.equal(economy.enhance('hands', 'doran'), undefined, '골드가 없으면 못 한다');
  economy.changeGold(cost);
  assert.equal(economy.enhance('hands', 'fern')?.level, undefined, '페른은 강화하지 않는다');
  assert.equal(economy.enhance('hands', 'doran')?.level, 1);
  assert.equal(economy.gold, 0);

  const recipe = promotionRecipe('head', 0);
  assert.equal(economy.promote('head', 'doran'), 'gold');
  economy.changeGold(recipe.gold);
  assert.equal(economy.promote('head', 'doran'), 'material', '골드는 있으나 재료가 없다');
  economy.receive(0, recipe.materials);
  const promoted = economy.promote('head', 'doran');
  assert.equal(typeof promoted === 'object' && promoted.rank, 1);

  economy.changeGold(GEAR['clover-charm'].price);
  assert.equal(economy.tradeGear('clover-charm', 'buy', 'doran'), true);
  assert.equal(economy.tradeGear('reed-knot-bracelet', 'buy', 'doran'), false, '다른 가게의 물건');

  const again = new EconomySystem(storage);
  again.loadCharacter(1);
  assert.equal(again.gear.enhance.hands, 1);
  assert.equal(again.gear.rank.head, 1);
  assert.equal(again.gear.bag['clover-charm'], 1);
  assert.equal(again.gold, 0);
  assert.ok(storage.data.has(CHARACTER_SAVE_KEY));
});

test('퀘스트의 장비 보상은 무료 승급 → 무료 강화 → 장신구 순서로 받고, 받기 전 장비를 알려 준다', () => {
  const economy = new EconomySystem(memory());
  economy.loadCharacter(1);
  const result = economy.grantGear({
    promote: [{ slot: 'weapon', targetRank: 1 }],
    enhance: [{ slot: 'weapon', levels: 1 }],
    gear: ['blue-bead'],
  });
  assert.equal(result.before.rank.weapon, 0);
  assert.deepEqual(result.enhanced, [{ slot: 'weapon', level: 1 }]);
  assert.equal(economy.gear.rank.weapon, 1);
  assert.equal(economy.gear.bag['blue-bead'], 1);
  const none = economy.grantGear({});
  assert.equal(none.before, economy.gear, '받을 것이 없으면 그대로');
});

test('분배한 능력치가 레벨에 비해 많으면 분배만 처음으로 돌린다', () => {
  const storage = memory();
  const economy = new EconomySystem(storage);
  economy.loadCharacter(5);
  economy.setAlloc({ ...economy.character.alloc, vit: 8 });
  const high = new EconomySystem(storage);
  assert.equal(high.loadCharacter(5).alloc.vit, 8);
  const low = new EconomySystem(storage);
  assert.equal(low.loadCharacter(1).alloc.vit, 0);
});

test('능력치 초기화: 골드를 차감하고 분배한 능력치를 모두 되돌리며, 부족하면 거절한다', () => {
  const storage = memory();
  const economy = new EconomySystem(storage);
  economy.loadCharacter(10);
  assert.equal(economy.respecStats(10), undefined, '분배가 없으면 초기화하지 않는다');
  economy.setAlloc({ str: 5, vit: 3, def: 2, dex: 0 });
  economy.changeGold(300);
  assert.equal(economy.respecStats(10), undefined, '골드가 모자라면(500G 필요) 초기화하지 않는다');
  economy.changeGold(300);
  const res = economy.respecStats(10);
  assert.deepEqual(res, { cost: 500, refunded: 10 });
  assert.equal(economy.gold, 100);
  assert.deepEqual(economy.character.alloc, { str: 0, vit: 0, def: 0, dex: 0 });
  const reloaded = new EconomySystem(storage);
  reloaded.loadCharacter(10);
  assert.deepEqual(reloaded.character.alloc, { str: 0, vit: 0, def: 0, dex: 0 });
  assert.equal(reloaded.gold, 100);
});
