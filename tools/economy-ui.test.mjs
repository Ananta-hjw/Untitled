import assert from 'node:assert/strict';
import test from 'node:test';
import { EconomyUi } from '../src/scenes/game/systems/EconomyUi.ts';
import { EconomySystem } from '../src/scenes/game/systems/EconomySystem.ts';
import { deriveStats, totalStats } from '../src/entities/attributes.ts';
import { ITEMS, USE_COOLDOWN_MS } from '../src/items/inventory.ts';
import { gearCount } from '../src/items/equipment.ts';
import { FLASK } from '../src/items/healFlask.ts';
import { upgradeStageTheme } from '../src/ui/upgradeTheme.ts';

function memory() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

/** 창과 장면의 호출을 적어 두는 가짜 호스트 */
function setup({ quests = {}, level = 3, slowed = false, canOpen = true } = {}) {
  const log = [];
  const economy = new EconomySystem(memory());
  economy.loadCharacter(level);
  const characterPanel = {
    isOpen: false,
    shop: 'doran',
    statuses: [],
    show(tab, view, fromPause) { this.isOpen = true; log.push(`character:${tab}:${!!fromPause}`); this.view = view; },
    showSmithy(view, shop) { this.isOpen = true; this.shop = shop; log.push(`smithy:${shop}`); this.view = view; },
    setStatus(message, error = false) { this.statuses.push({ message, error }); },
    refresh(view) { this.view = view; log.push('character-refresh'); },
  };
  const itemPanel = {
    statuses: [],
    show(mode, inventory, shop) { log.push(`items:${mode}:${shop}`); },
    setStatus(message, error = false) { this.statuses.push({ message, error }); },
    refresh() { log.push('items-refresh'); },
  };
  const cards = [];
  const popups = [];
  const state = { slowed, hero: { x: 100, y: 500, hp: 80, maxHp: 120, alive: true } };
  const host = {
    now: 0,
    quests,
    level,
    get hero() { return state.hero; },
    derived: deriveStats(level, totalStats(economy.character.alloc)),
    baseMaxHp: 120,
    herb: 0,
    characterPanel: { made: characterPanel, get: () => characterPanel },
    itemPanel: { made: itemPanel, get: () => itemPanel },
    celebration: { show(notice, after) { cards.push(notice); after?.(); } },
    slowed: () => state.slowed,
    canOpenPanel: () => canOpen,
    hideForPanel: () => log.push('hide'),
    clearHoldInputs: () => log.push('clear'),
    pick: (options, title) => { log.push(`pick:${title}`); host.options = options; },
    openPause: () => log.push('pause'),
    resume: () => log.push('resume'),
    applyCharacterChange: () => log.push('apply'),
    refreshInventory: () => log.push('inventory'),
    popup: (x, y, text) => popups.push(text),
    useBagItem: (id) => {
      const result = economy.useItem(id, { hp: 80, maxHp: 120, slowed: state.slowed }, host.now);
      if (result?.cured) state.slowed = false;
      return !!result;
    },
  };
  return { ui: new EconomyUi(economy, host), economy, host, log, cards, popups, characterPanel, itemPanel, state };
}

test('캐릭터 창은 살아 있고 다른 창이 없을 때만 열고, 일시정지에서 열었으면 메뉴로 돌아간다', () => {
  const closed = setup({ canOpen: false });
  assert.equal(closed.ui.openCharacterPanel('status'), false);
  assert.deepEqual(closed.log, []);

  const { ui, log, state } = setup();
  assert.equal(ui.openCharacterPanel('status', false, true), true);
  assert.deepEqual(log.splice(0), ['hide', 'character:status:true']);
  ui.closeCharacterPanel();
  ui.closeCharacterPanel();
  assert.deepEqual(log.splice(0), ['pause', 'resume'], '메뉴로는 한 번만 돌아간다');

  assert.equal(ui.openCharacterPanel('items', true, false, 'marta'), true);
  assert.deepEqual(log.splice(0), ['hide', 'smithy:marta']);
  state.hero = { ...state.hero, alive: false };
  assert.equal(ui.openCharacterPanel('status'), false);
});

test('캐릭터 창의 보기: 승급 해금은 도란의 검을 마친 뒤', () => {
  const before = setup();
  const view = before.ui.characterView();
  assert.equal(view.level, 3);
  assert.equal(view.hp, 80);
  assert.equal(view.derived.maxHp, 120);
  assert.equal(view.promotionUnlocked, false);
  assert.equal(setup({ quests: { 'first-sword': { status: 'done', step: 0, count: 0 } } }).ui.characterView().promotionUnlocked, true);
});

test('물품 상점: 사고 팔면 가방이 바뀌고, 못 사면 이유를 보여 준다', () => {
  const { ui, economy, itemPanel, log } = setup();
  ui.openItemPanel('shop', 'merina');
  assert.deepEqual(log.splice(0), ['hide', 'items:shop:merina']);
  ui.onItemAction({ type: 'buy', id: 'antidote-herb' });
  assert.equal(itemPanel.statuses.at(-1).error, true, '골드가 없다');

  economy.changeGold(500);
  ui.onItemAction({ type: 'buy', id: 'antidote-herb' });
  assert.equal(economy.inventory.items['antidote-herb'], 1);
  assert.equal(economy.gold, 500 - ITEMS['antidote-herb'].price);
  assert.match(itemPanel.statuses.at(-1).message, /구매/);
  ui.onItemAction({ type: 'sell', id: 'antidote-herb' });
  assert.equal(economy.inventory.items['antidote-herb'] ?? 0, 0);
  assert.match(itemPanel.statuses.at(-1).message, /판매/);

  ui.openItemPanel('shop', 'fern');
  assert.equal(ui.shopId, 'fern');
});

test('소모품은 느려짐을 풀고, 재사용 시간 안에는 남은 초를 알려 준다', () => {
  const { ui, economy, host, itemPanel } = setup({ slowed: true });
  economy.receive(0, [{ id: 'antidote-herb', count: 2 }]);
  ui.onItemAction({ type: 'use', id: 'antidote-herb' });
  assert.match(itemPanel.statuses.at(-1).message, /느려짐 해소/);
  assert.equal(economy.inventory.items['antidote-herb'], 1);
  host.now = USE_COOLDOWN_MS - 1500;
  ui.onItemAction({ type: 'use', id: 'antidote-herb' });
  assert.equal(itemPanel.statuses.at(-1).message, '재사용까지 2초 · 창을 닫으면 시간이 흐릅니다.');
  assert.equal(itemPanel.statuses.at(-1).error, true);
});

test('승급: 장에 따른 상한 없이 재료와 골드가 있는 만큼 오르고, 5단계에서 멈춘다', () => {
  const { ui, economy, characterPanel } = setup({ quests: { 'first-sword': { status: 'done', step: 0, count: 0 } } });
  economy.changeGold(1_000_000);
  economy.receive(0, [{ id: 'bronze-ingot', count: 6 }, { id: 'resonance-ore', count: 2 }]);
  for (let i = 0; i < 4; i++) ui.promoteGearSlot('head');
  assert.equal(economy.character.gear.rank.head, 4);
  ui.promoteGearSlot('head');
  assert.equal(economy.character.gear.rank.head, 4, '공명 광석이 떨어지면 멈춘다');
  assert.equal(characterPanel.statuses.at(-1).message, '승급에 필요한 재료가 부족해요.');
  assert.equal(economy.inventory.items['bronze-ingot'], 2, '막힌 승급은 재료를 쓰지 않는다');
  economy.receive(0, [{ id: 'resonance-ore', count: 1 }]);
  ui.promoteGearSlot('head');
  ui.promoteGearSlot('head');
  assert.equal(economy.character.gear.rank.head, 5);
  assert.match(characterPanel.statuses.at(-1).message, /이미 최대 승급/);
});

test('승급은 도란의 검 전에는 막히고, 뒤에는 축하 카드를 띄운다', () => {
  const locked = setup();
  locked.ui.promoteGearSlot('weapon');
  assert.match(locked.characterPanel.statuses.at(-1).message, /도란의 검/);

  const done = { 'first-sword': { status: 'done', step: 0, count: 0 } };
  const { ui, economy, characterPanel, cards } = setup({ quests: done });
  ui.promoteGearSlot('weapon');
  assert.equal(characterPanel.statuses.at(-1).message, '승급에 필요한 골드가 부족해요.');
  economy.changeGold(5000);
  ui.promoteGearSlot('weapon');
  assert.equal(characterPanel.statuses.at(-1).message, '승급에 필요한 재료가 부족해요.');
  economy.receive(0, [{ id: 'iron-shard', count: 1 }]);
  ui.promoteGearSlot('weapon');
  assert.equal(economy.character.gear.rank.weapon, 1);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].title, '장비 승급');
  assert.ok(cards[0].rows.some(row => row.label === '공격력 배율'));
  ui.promoteGearSlot('weapon');
  assert.equal(characterPanel.statuses.at(-1).message, '승급에 필요한 재료가 부족해요.');
});

test('강화·능력치·장신구 거래는 결과를 캐릭터 창에 적는다', () => {
  const { ui, economy, characterPanel, log } = setup();
  ui.enhanceGearSlot('weapon');
  assert.equal(characterPanel.statuses.at(-1).error, true);
  economy.changeGold(1000);
  ui.enhanceGearSlot('weapon');
  assert.match(characterPanel.statuses.at(-1).message, /무기 \+1 강화/);

  ui.allocateStat('str');
  assert.match(characterPanel.statuses.at(-1).message, /남은 포인트/);
  assert.equal(economy.character.alloc.str, 1);

  ui.tradeGear('clover-charm', 'buy');
  assert.match(characterPanel.statuses.at(-1).message, /네잎 부적 구매/);
  assert.equal(gearCount(economy.character.gear, 'clover-charm'), 1);
  ui.changeGear(null, '');
  assert.equal(characterPanel.statuses.at(-1).message, '이 칸에는 낄 수 없어요.');
  assert.ok(log.includes('apply'));
});

test('퀘스트 보상과 전리품은 받은 것을 머리 위에 띄운다', () => {
  const { ui, economy, popups, cards } = setup();
  ui.giveRewards(0, []);
  assert.deepEqual(popups, [], '받을 것이 없으면 아무것도 하지 않는다');
  ui.giveRewards(40, [{ id: 'slime-gel', count: 2 }], ['clover-charm'], [{ slot: 'weapon', targetRank: 1 }]);
  assert.equal(economy.gold, 40);
  assert.equal(economy.character.gear.rank.weapon, 1);
  assert.deepEqual(popups.splice(0), ['+40 G', `${ITEMS['slime-gel'].name} +2`, '네잎 부적 획득']);
  assert.equal(cards.length, 1, '무료 승급도 축하한다');

  ui.collectDrop(0, 0, 'slime', 1, () => 0);
  assert.match(popups[0], /^\+\d+ G$/);
  ui.payGold(10);
  assert.equal(popups.at(-1), '-10 G');
});

test('물약 병 보상: 늘어난 것이 있을 때만 카드를 띄운다', () => {
  const { ui, economy, cards } = setup();
  ui.applyFlaskReward({ refill: true }, FLASK.baseHeal);
  assert.equal(cards.length, 0);
  ui.applyFlaskReward({ charges: 1 }, FLASK.baseHeal);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].title, '물약 병 확장');
  assert.equal(economy.flask.left, FLASK.baseCharges + 1);
});

test('페른의 수레는 물품과 장신구 가운데 고르게 한다', () => {
  const { ui, host, log } = setup();
  ui.openFernShop();
  assert.equal(log.at(-1), 'pick:페른의 수레');
  host.options[0].onPick();
  assert.equal(log.at(-1), 'items:shop:fern');
  host.options[1].onPick();
  assert.equal(log.at(-1), 'smithy:fern');
});

test('외형 진화 승급은 단계별 테마·축하 프리뷰 정보·필드 변신 예약을 함께 전달한다', () => {
  const { ui, host, cards } = setup();
  const audioLog = [];
  const reveals = [];
  host.onForgeUpgrade = (evolved, stage) => audioLog.push({ evolved, stage });
  host.onAppearanceUpgrade = (visual) => reveals.push(visual);

  // 무기 1단계 승급 → 무기 외형 해금(iron-sword, stage 1)
  ui.giveRewards(0, [], [], [{ slot: 'weapon', targetRank: 1 }]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].visual?.kind, 'weapon');
  assert.equal(cards[0].visual?.stage, 1);
  assert.equal(cards[0].visual?.weaponId, 'iron-sword');
  assert.deepEqual(audioLog.at(-1), { evolved: true, stage: 1 });
  assert.equal(reveals.length, 1);

  // 방어구 4부위 1단계 일치 → 방어구 외형 해금(armorBefore 0 → armorAfter 1)
  ui.giveRewards(0, [], [], [
    { slot: 'head', targetRank: 1 },
    { slot: 'body', targetRank: 1 },
    { slot: 'hands', targetRank: 1 },
    { slot: 'feet', targetRank: 1 },
  ]);
  assert.equal(cards.at(-1).visual?.kind, 'armor');
  assert.equal(cards.at(-1).visual?.armorBefore, 0);
  assert.equal(cards.at(-1).visual?.armorAfter, 1);
  assert.equal(reveals.length, 2);

  // 단계별 테마(1·3·5단계)가 위계에 따라 강화된다
  const t1 = upgradeStageTheme(1), t3 = upgradeStageTheme(3), t5 = upgradeStageTheme(5);
  assert.equal(t1.doubleRing, false);
  assert.equal(t3.doubleRing, true);
  assert.equal(t5.doubleRing, true);
  assert.ok(t1.sparkCount < t3.sparkCount && t3.sparkCount < t5.sparkCount);
  assert.ok(t1.zoomPeak < t3.zoomPeak && t3.zoomPeak < t5.zoomPeak);
});
