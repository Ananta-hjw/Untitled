import { heroArmorPalette } from '../../../entities/armorMaterials.ts';
import type { MonsterKind } from '../../../combat/monsterTypes.ts';
import {
  STAT_IDS, STAT_INFO, allocate, canRespec, deriveStats, pointsLeft, pointsSpent, respecCost, totalStats,
  type DerivedStats, type StatId,
} from '../../../entities/attributes.ts';
import type { CharacterData } from '../../../entities/characterData.ts';
import {
  GEAR, MAX_RANK, SLOT_INFO, appearanceStage, armorAppearanceStage, armorSetRank, gearBonus, gearScales,
  rankLabel, weaponAppearanceLabel, weaponAppearanceName,
  type EnhanceSlotId, type GearId, type GearShopId,
} from '../../../items/equipment.ts';
import { weaponVisualForRank } from '../../../entities/weaponPose.ts';
import { flaskHeal, flaskMax } from '../../../items/healFlask.ts';
import { ITEMS, buy, enemyDrop, sell, type Inventory, type ItemId, type ShopId, type UseStatus } from '../../../items/inventory.ts';
import { HERO_NAME } from '../../../story/dialogues.ts';
import { questFlaskHealBonus, type QuestState } from '../../../story/quests.ts';
import type { CharacterPanel, CharacterTab, CharacterView } from '../../../ui/CharacterPanel.ts';
import type { PanelAction } from '../../../ui/ItemPanel.ts';
import type { ChoiceOption } from '../../../ui/StoryChoice.ts';
import type { UpgradeNotice, UpgradeRow, UpgradeVisual } from '../../../ui/UpgradeCelebration.ts';
import type { PanelHandle } from '../LazyPanel.ts';
import type { EconomySystem, FlaskReward } from './EconomySystem.ts';

/**
 * 상점·대장간·가방·캐릭터 창을 열고 그 결과(상태 문구, 머리 위 팝업, 승급·물약 축하 카드)를 처리한다.
 * 골드·가방·장비를 바꾸는 규칙은 EconomySystem에 있고, 이 모듈은 그 결과를 창과 화면에 보여 준다.
 * 창과 장면은 좁은 EconomyUiHost로만 만나므로 Phaser 없이 tools/economy-ui.test.mjs가 검사한다.
 * 장면의 init()에서 새로 만든다 (어느 상점이었는지, 일시정지 메뉴로 돌아갈지 같은 상태가 함께 새로 시작된다).
 */

/** 캐릭터 창 가운데 이 모듈이 쓰는 것 */
export type CharacterPanelView = Pick<CharacterPanel, 'isOpen' | 'shop' | 'show' | 'showSmithy' | 'setStatus' | 'refresh'> & {
  flashSlot?: (slot: EnhanceSlotId, evolved?: boolean, stage?: number) => void;
};

/** 가방·상점 창 가운데 이 모듈이 쓰는 것 */
export interface ItemPanelView {
  show(mode: 'bag' | 'shop', inventory: Inventory, shop?: ShopId, status?: UseStatus): void;
  setStatus(message: string, error?: boolean): void;
  refresh(inventory: Inventory, status?: UseStatus): void;
}

export interface CelebrationView {
  show(notice: UpgradeNotice, afterConfirm?: () => void): void;
}

export interface HeroView { readonly x: number; readonly y: number; readonly hp: number; readonly maxHp: number; readonly alive: boolean }

export interface EconomyUiHost {
  readonly now: number;
  readonly quests: QuestState;
  readonly level: number;
  /** 주인공 (아직 없으면 undefined) */
  readonly hero: HeroView | undefined;
  /** 레벨·능력치·장비로 계산한 전투 수치 */
  readonly derived: DerivedStats;
  /** 약초 기운을 뺀 최대 체력 */
  readonly baseMaxHp: number;
  /** 약초 기운으로 늘어난 최대 체력 */
  readonly herb: number;
  readonly characterPanel: PanelHandle<CharacterPanelView>;
  readonly itemPanel: PanelHandle<ItemPanelView>;
  readonly celebration: CelebrationView | undefined;
  /** 잿빛 가루·부식으로 느려져 있는지 */
  slowed(): boolean;
  /** 쌓인 내상 수치 (내상 진정 향초 표시용) */
  internalDamage?(): number;
  /** 장신구 패시브로 늘어난 물약 한 모금 회복량 */
  flaskHealBonus?(): number;
  /** 창을 열 수 있는지 (살아 있고, 연출·메뉴·대화 중이 아님) */
  canOpenPanel(): boolean;
  /** 창을 열 때: 누르고 있던 입력을 비우고 전투 버튼·대화 표시를 숨긴다. */
  hideForPanel(): void;
  /** 누르고 있던 입력만 비운다 (축하 카드를 띄울 때) */
  clearHoldInputs(): void;
  pick(options: readonly ChoiceOption[], title: string, hint: string): void;
  openPause(): void;
  resume(): void;
  /** 능력치나 장비가 바뀐 뒤: 최대 체력·겉모습·HUD를 맞추고 캐릭터 창을 새로 그린다. */
  applyCharacterChange(): void;
  /** HUD의 골드와 물약 버튼을 맞춘다. */
  refreshInventory(): void;
  popup(x: number, y: number, text: string, color: string): void;
  /** 가방의 소모품을 쓴다. 효과가 없으면 쓰지 않고 false. */
  useBagItem(id: ItemId): boolean;
  /** 강화·승급 효과음 재생 */
  onForgeUpgrade?: (evolved: boolean, stage: number) => void;
  /** 무기·방어구 외형 진화 시 필드로 돌아온 뒤 시온 변신 연출 예약 */
  onAppearanceUpgrade?: (visual: UpgradeVisual) => void;
}

export class EconomyUi {
  /** 지금 열린(마지막으로 연) 물품 상점 */
  shopId: ShopId = 'merina';
  /** 캐릭터 창을 일시정지 메뉴에서 열었으면, 닫을 때 메뉴로 돌아간다. */
  returnToPause = false;
  private readonly economy: EconomySystem;
  private readonly host: EconomyUiHost;

  constructor(economy: EconomySystem, host: EconomyUiHost) {
    this.economy = economy;
    this.host = host;
  }

  // ------------------------------------------------------------ 창 열기·닫기

  characterView(): CharacterView {
    const { economy, host } = this;
    const character = economy.character;
    const bonus = gearBonus(character.gear);
    return {
      name: HERO_NAME,
      level: host.level,
      hp: host.hero?.hp ?? host.baseMaxHp,
      slowed: host.slowed(),
      internalDamage: host.internalDamage?.() ?? 0,
      pointsLeft: pointsLeft(host.level, character.alloc),
      spentPoints: pointsSpent(character.alloc),
      respecCost: respecCost(host.level),
      stats: totalStats(character.alloc, bonus),
      bonus,
      derived: { ...host.derived, maxHp: host.hero?.maxHp ?? host.derived.maxHp },
      inventory: economy.inventory,
      gear: character.gear,
      promotionUnlocked: host.quests['first-sword']?.status === 'done',
    };
  }

  /** 캐릭터 창을 연다. smithy면 shop의 대장간(강화·승급·장신구). 대화·메뉴·이동 중에는 열지 않는다. */
  openCharacterPanel(tab: CharacterTab, smithy = false, fromPause = false, shop: GearShopId = 'doran'): boolean {
    const { host } = this;
    if (!host.hero?.alive || !host.canOpenPanel()) return false;
    this.returnToPause = fromPause;
    host.hideForPanel();
    const panel = host.characterPanel.get();
    if (smithy) panel.showSmithy(this.characterView(), shop);
    else panel.show(tab, this.characterView(), fromPause);
    return true;
  }

  /** 캐릭터 창이 닫힐 때: 일시정지 메뉴에서 열었으면 메뉴로, 아니면 게임으로 돌아간다. */
  closeCharacterPanel(): void {
    if (this.returnToPause) {
      this.returnToPause = false;
      this.host.openPause();
    } else this.host.resume();
  }

  private itemUseStatus(): UseStatus {
    const hero = this.host.hero;
    return {
      hp: hero?.hp ?? 1,
      maxHp: hero?.maxHp ?? 1,
      slowed: this.host.slowed(),
      internalDamage: this.host.internalDamage?.() ?? 0,
    };
  }

  /** 가방이나 상점을 연다. 상점이면 shop이 파는 물건을 보여 준다. */
  openItemPanel(mode: 'bag' | 'shop', shop: ShopId = 'merina'): void {
    this.shopId = shop;
    this.host.hideForPanel();
    this.host.itemPanel.get().show(mode, this.economy.inventory, shop, this.itemUseStatus());
  }

  /** 페른의 수레: 여행 물품(아이템 창)과 여행 장신구(장신구 상점 창) 가운데 고른다. */
  openFernShop(): void {
    this.host.pick([
      { label: '여행 물품', onPick: () => this.openItemPanel('shop', 'fern') },
      { label: '여행 장신구', onPick: () => { this.openCharacterPanel('items', true, false, 'fern'); } },
    ], '페른의 수레', '무엇을 볼까요?');
  }

  /** 하얀 샘 성읍 순례 용품점: 여행 물품과 장비 강화·순례 장신구 가운데 고른다. */
  openWhiteSpringShop(): void {
    this.host.pick([
      { label: '순례 물품', onPick: () => this.openItemPanel('shop', 'white-spring') },
      { label: '장비 강화 · 순례 장신구', onPick: () => { this.openCharacterPanel('items', true, false, 'white-spring'); } },
    ], '하얀 샘 순례 용품점', '무엇을 도와드릴까요?');
  }

  // ------------------------------------------------------------ 가방·물품 상점

  onItemAction(action: PanelAction): void {
    const { economy, host } = this;
    const items = host.itemPanel.made, character = host.characterPanel.made;
    if (action.type === 'use') {
      if (host.now < economy.nextUseAt) {
        const message = `재사용까지 ${Math.ceil((economy.nextUseAt - host.now) / 1000)}초 · 창을 닫으면 시간이 흐릅니다.`;
        items?.setStatus(message, true);
        character?.setStatus(message, true);
        return;
      }
      const slowedBefore = host.slowed();
      const used = host.useBagItem(action.id);
      const def = ITEMS[action.id];
      const gained = def.buff === 'whetstone'
        ? '공격력 +15% · 태세 피해 +20% (30초)'
        : def.buff === 'steady'
          ? (slowedBefore && !host.slowed() ? '느려짐 해소 · 둔화 저항 (25초)' : '둔화 저항 (25초)')
          : def.cures === 'rally'
            ? '내상 회복'
            : slowedBefore && !host.slowed() ? '느려짐 해소' : '';
      items?.setStatus(used ? `${def.name} 사용 · ${gained}` : '지금은 이 물품을 사용할 수 없어요.', !used);
      items?.refresh(economy.inventory, this.itemUseStatus());
      if (character?.isOpen) {
        character.setStatus(used ? `${def.name} 사용 · ${gained}` : '지금은 사용할 수 없어요.', !used);
        character.refresh(this.characterView());
      }
      return;
    }
    const next = action.type === 'buy' ? buy(economy.inventory, action.id, 1, this.shopId) : sell(economy.inventory, action.id);
    if (!next) {
      items?.setStatus('거래할 수 없어요. 골드와 보유 수량을 확인해 주세요.', true);
      return;
    }
    economy.setInventory(next);
    host.refreshInventory();
    items?.refresh(economy.inventory);
    const item = ITEMS[action.id];
    items?.setStatus(action.type === 'buy'
      ? `${item.name} 1개 구매 · −${item.price} G`
      : `${item.name} 1개 판매 · +${item.sellPrice} G`);
  }

  // ------------------------------------------------------------ 능력치·장비·대장간

  allocateStat(stat: StatId): void {
    const { economy, host } = this;
    const next = allocate(economy.character.alloc, stat, host.level);
    if (!next) {
      host.characterPanel.made?.setStatus('남은 포인트가 없어요. 레벨이 오르면 받을 수 있어요.', true);
      return;
    }
    economy.setAlloc(next);
    host.applyCharacterChange();
    host.characterPanel.made?.setStatus(`능력치를 올렸어요 · 남은 포인트 ${pointsLeft(host.level, next)}`);
  }

  /** 분배한 능력치를 모두 초기화하고 포인트를 돌려받는다. */
  respecStats(): void {
    const { economy, host } = this;
    const panel = host.characterPanel.made;
    if (!canRespec(economy.character.alloc)) {
      panel?.setStatus('되돌릴 분배 능력치가 없어요.', true);
      return;
    }
    const cost = respecCost(host.level);
    if (economy.gold < cost) {
      panel?.setStatus(`골드가 부족해요. 능력치 초기화에는 ${cost.toLocaleString()} G가 필요합니다.`, true);
      return;
    }
    const result = economy.respecStats(host.level);
    if (!result) return;
    host.refreshInventory();
    host.applyCharacterChange();
    panel?.setStatus(`능력치 초기화 완료 · ${result.refunded}포인트 반환 · −${result.cost.toLocaleString()} G`);
  }

  /** 장신구를 끼거나 뺀다. next가 null이면 그 칸에 낄 수 없다. */
  changeGear(next: CharacterData['gear'] | null, message: string): void {
    const { host } = this;
    if (!next) {
      host.characterPanel.made?.setStatus('이 칸에는 낄 수 없어요.', true);
      return;
    }
    this.economy.setGear(next);
    host.applyCharacterChange();
    host.characterPanel.made?.setStatus(message);
  }

  enhanceGearSlot(slot: EnhanceSlotId): void {
    const { host } = this;
    const result = this.economy.enhance(slot, host.characterPanel.made?.shop ?? 'doran');
    if (!result) {
      host.characterPanel.made?.setStatus('골드가 부족해 강화할 수 없어요.', true);
      return;
    }
    host.refreshInventory();
    host.applyCharacterChange();
    host.onForgeUpgrade?.(false, 1);
    host.characterPanel.made?.flashSlot?.(slot, false, 1);
    host.characterPanel.made?.setStatus(`${SLOT_INFO[slot].name} +${result.level} 강화 · −${result.cost} G`);
  }

  promoteGearSlot(slot: EnhanceSlotId): void {
    const { economy, host } = this;
    const panel = host.characterPanel.made;
    if (host.quests['first-sword']?.status !== 'done') {
      panel?.setStatus("1장 '도란의 검' 퀘스트 완료 후 승급할 수 있어요.", true);
      return;
    }
    if (economy.character.gear.rank[slot] >= MAX_RANK) {
      panel?.setStatus(`${SLOT_INFO[slot].name} 칸은 이미 최대 승급(${rankLabel(MAX_RANK)})입니다.`, true);
      return;
    }
    const beforeGear = economy.character.gear;
    const result = economy.promote(slot, panel?.shop ?? 'doran');
    if (typeof result === 'string') {
      panel?.setStatus(result === 'gold' ? '승급에 필요한 골드가 부족해요.' : '승급에 필요한 재료가 부족해요.', true);
      return;
    }
    host.refreshInventory();
    host.applyCharacterChange();
    const visualStage = slot === 'weapon' ? appearanceStage(result.rank) : armorAppearanceStage(economy.character.gear);
    const current = economy.character.gear;
    const hasNewLook = slot === 'weapon'
      ? weaponVisualForRank(beforeGear.rank.weapon) !== weaponVisualForRank(current.rank.weapon)
      : heroArmorPalette(armorAppearanceStage(beforeGear)) !== heroArmorPalette(armorAppearanceStage(current));
    panel?.flashSlot?.(slot, hasNewLook, Math.max(1, visualStage));
    this.showGearPromotion(beforeGear, [slot]);
    const look = hasNewLook ? ' · 외형 해금' : '';
    const visualNote = slot === 'weapon'
      ? (hasNewLook ? ` · ${weaponAppearanceLabel(result.rank)} 외형 해금!` : '')
      : result.armorStage > armorSetRank(beforeGear) ? ` · 방어구 4부위 일치 → ${rankLabel(result.armorStage)} 달성${look}!` : '';
    panel?.setStatus(`${SLOT_INFO[slot].name} ${rankLabel(result.rank)} 승급 · −${result.gold} G${visualNote}`);
  }

  /** 승급한 칸이 있으면 바뀐 능력치를 축하 카드로 보여 준다. */
  showGearPromotion(previous: CharacterData['gear'], slots: EnhanceSlotId[]): void {
    const { economy, host } = this;
    const { alloc, gear } = economy.character;
    const promoted = [...new Set(slots)].filter(slot => gear.rank[slot] > previous.rank[slot]);
    if (!promoted.length) return;

    const before = totalStats(alloc, gearBonus(previous));
    const after = totalStats(alloc, gearBonus(gear));
    const oldDerived = deriveStats(host.level, before, gearScales(previous)), newDerived = deriveStats(host.level, after, gearScales(gear));
    const rows: UpgradeRow[] = promoted.map(slot => ({
      label: `${SLOT_INFO[slot].name} 승급 단계`, before: rankLabel(previous.rank[slot]), after: rankLabel(gear.rank[slot]),
    }));
    const add = (label: string, a: number, b: number) => {
      if (a !== b) rows.push({ label, before: String(a), after: String(b), change: b > a ? `+${b - a}` : String(b - a) });
    };
    for (const id of STAT_IDS) add(STAT_INFO[id].name, before[id], after[id]);
    const attack = (stats: DerivedStats) => `${stats.damageMin}–${stats.damageMax}`;
    if (attack(oldDerived) !== attack(newDerived)) {
      const delta = newDerived.damageMin - oldDerived.damageMin;
      const change = delta === newDerived.damageMax - oldDerived.damageMax ? `+${delta}` : undefined;
      rows.push({ label: '공격력', before: attack(oldDerived), after: attack(newDerived), change });
    }
    // 무기 승급은 힘 대신 최종 공격력 배율을 올린다.
    const oldScale = gearScales(previous).damage, newScale = gearScales(gear).damage;
    if (oldScale !== newScale) rows.push({ label: '공격력 배율', before: `×${oldScale}`, after: `×${newScale}`, change: `+${Math.round((newScale - oldScale) * 100)}%` });
    add('최대 체력', oldDerived.maxHp + host.herb, newDerived.maxHp + host.herb);
    const addPercent = (label: string, a: number, b: number) => {
      const value = (n: number) => `${Math.round(n * 1000) / 10}%`;
      if (value(a) !== value(b)) rows.push({ label, before: value(a), after: value(b) });
    };
    addPercent('받는 피해 감소', 1 - oldDerived.damageTaken, 1 - newDerived.damageTaken);
    addPercent('치명타 확률', oldDerived.critChance, newDerived.critChance);
    addPercent('치명타 피해', oldDerived.critDamage, newDerived.critDamage);
    addPercent('회피 재사용 대기', oldDerived.dodgeCooldown, newDerived.dodgeCooldown);
    const prevArmor = armorAppearanceStage(previous);
    const armor = armorAppearanceStage(gear);
    const armorEvolved = heroArmorPalette(armor) !== heroArmorPalette(prevArmor);
    const weaponStage = appearanceStage(gear.rank.weapon);
    const weaponEvolved = promoted.includes('weapon')
      && weaponVisualForRank(gear.rank.weapon) !== weaponVisualForRank(previous.rank.weapon);
    const visualStage = Math.max(weaponEvolved ? weaponStage : 0, armorEvolved ? armor : 0);
    let visual: UpgradeVisual | undefined;
    if (weaponEvolved || armorEvolved) {
      const kind = weaponEvolved && armorEvolved ? 'both' : weaponEvolved ? 'weapon' : 'armor';
      const weaponBadge = `${weaponAppearanceLabel(gear.rank.weapon)} 외형 해금`;
      const armorBadge = `방어구 ${rankLabel(armor)} 외형 해금`;
      visual = {
        kind,
        stage: visualStage,
        ...(weaponEvolved ? { weaponId: weaponVisualForRank(gear.rank.weapon) } : {}),
        ...(armorEvolved ? { armorBefore: prevArmor, armorAfter: armor } : {}),
        badge: kind === 'both' ? `${weaponBadge} · ${armorBadge}` : weaponEvolved ? weaponBadge : armorBadge,
      };
    }
    const note = armorEvolved ? `방어구 ${rankLabel(armor)} 외형 해금` : undefined;
    const subject = promoted.map(slot =>
      (slot === 'weapon' ? weaponAppearanceName(gear.rank.weapon) : undefined) ?? SLOT_INFO[slot].name).join(' · ');
    host.clearHoldInputs();
    host.onForgeUpgrade?.(!!visual, Math.max(1, visualStage));
    if (visual) host.onAppearanceUpgrade?.(visual);
    host.celebration?.show({ title: '장비 승급', subject, rows, note, visual });
  }

  /** 대장간·수레의 장신구를 사거나 판다. */
  tradeGear(id: GearId, type: 'buy' | 'sell'): void {
    const { host } = this;
    const panel = host.characterPanel.made;
    if (!this.economy.tradeGear(id, type, panel?.shop ?? 'doran')) {
      panel?.setStatus('거래할 수 없어요. 골드와 보유 수량을 확인해 주세요.', true);
      return;
    }
    host.refreshInventory();
    panel?.refresh(this.characterView());
    const def = GEAR[id];
    panel?.setStatus(type === 'buy' ? `${def.name} 구매 · −${def.price} G · 장비 탭 장신구 칸에 낄 수 있어요` : `${def.name} 판매 · +${def.sellPrice} G`);
  }

  // ------------------------------------------------------------ 보상·전리품·값 치르기

  /** 퀘스트 보상: 골드·물품·장신구와 무료 승급·강화. 받은 것을 머리 위에 띄운다. */
  giveRewards(
    gold: number,
    items: ReadonlyArray<{ id: ItemId; count: number }>,
    gear: readonly GearId[] = [],
    promote: ReadonlyArray<{ slot: EnhanceSlotId; targetRank: number }> = [],
    enhance: ReadonlyArray<{ slot: EnhanceSlotId; levels: number }> = [],
  ): void {
    if (gold === 0 && items.length === 0 && gear.length === 0 && promote.length === 0 && enhance.length === 0) return;
    const { economy, host } = this;
    economy.receive(gold, items);
    const { before: beforeGear, enhanced } = economy.grantGear({ promote: [...promote], enhance: [...enhance], gear: [...gear] });
    // 무료 강화 (1장 서브 '담금질 재료': 도란이 무기를 +1 강화해 준다)
    const enhanceLabels = enhanced.map(({ slot, level }) => `${SLOT_INFO[slot].name} 강화 +${level}!`);
    if (promote.length || enhance.length) host.applyCharacterChange();
    if (promote.length) this.showGearPromotion(beforeGear, promote.map(req => req.slot));

    const labels = [
      gold ? `+${gold} G` : '',
      ...items.map((i) => `${ITEMS[i.id].name} +${i.count}`),
      ...enhanceLabels,
      ...gear.map((id) => `${GEAR[id].name} 획득`),
    ].filter(Boolean);
    const hero = host.hero;
    if (hero) labels.forEach((label, i) => host.popup(hero.x, hero.y - 150 + i * 28, label, i === 0 && gold ? '#ffd23f' : '#a8f0ff'));
    host.refreshInventory();
  }

  /** 퀘스트를 마치며 건넨 물건을 가방에서 뺀다. */
  handOver(ids: readonly ItemId[]): void {
    this.economy.handOver(ids);
    this.host.refreshInventory();
  }

  /** 몬스터 보상을 바로 줍는다. 몬스터 레벨에 비례해 골드가 늘며, 슬라임은 점액을 떨어뜨린다(승급 재료는 퀘스트 보상으로만 얻는다). */
  collectDrop(x: number, y: number, kind: MonsterKind | undefined, level: number, random: () => number = Math.random): void {
    const drop = enemyDrop(kind, random, level);
    this.economy.collect(drop);
    this.host.popup(x, y - 150, `+${drop.gold} G`, '#ffd23f');
    drop.items.forEach((item, i) => this.host.popup(x, y - 120 + i * 26, `${ITEMS[item.id].name} +${item.count}`, '#a8f0ff'));
    this.host.refreshInventory();
  }

  /** 값을 치른다(약값, 렌의 지도값): 골드를 빼고 머리 위에 띄운다. */
  payGold(cost: number): void {
    this.economy.changeGold(-cost);
    this.host.refreshInventory();
    const hero = this.host.hero;
    if (hero) this.host.popup(hero.x, hero.y - 185, `-${cost} G`, '#ffd76a');
  }

  // ------------------------------------------------------------ 물약 병 보상

  /** 퀘스트 보상으로 병을 채우거나 키우고, 달라진 것을 축하 카드로 보여 준다. */
  /** 퀘스트의 물약 보상을 적용한다. 강해졌으면 축하 카드를 띄우고 닫은 뒤 afterConfirm을, 아니면 곧바로 부른다. */
  applyFlaskReward(reward: FlaskReward, oldHeal: number, afterConfirm?: () => void): void {
    const flask = this.economy.flask;
    const oldCapacity = flaskMax(flask), oldCharges = flask.left;
    this.economy.applyFlaskReward(reward);
    this.host.refreshInventory();
    this.showFlaskUpgrade(oldHeal, oldCapacity, oldCharges, afterConfirm, reward);
  }

  /** 한 모금 회복량이나 최대 사용 횟수가 늘었으면 축하 카드를 띄운다. 늘지 않았으면 카드 없이 afterConfirm만 부른다. */
  showFlaskUpgrade(oldHeal: number, oldCapacity: number, oldCharges: number, afterConfirm?: () => void, reward?: FlaskReward): void {
    const { host } = this;
    const flask = this.economy.flask;
    const heal = flaskHeal(flask, questFlaskHealBonus(host.quests) + (host.flaskHealBonus?.() ?? 0)), capacity = flaskMax(flask);
    const rows: UpgradeRow[] = [];
    if (heal > oldHeal) rows.push({ label: '한 모금 회복량', before: `${oldHeal} HP`, after: `${heal} HP`, change: `+${heal - oldHeal} HP` });
    if (capacity > oldCapacity) rows.push({ label: '최대 사용 횟수', before: `${oldCapacity}회`, after: `${capacity}회`, change: `+${capacity - oldCapacity}회` });
    if (!rows.length || !host.celebration) {
      afterConfirm?.();
      return;
    }
    const filled = flask.left - oldCharges;
    host.clearHoldInputs();
    host.celebration.show({
      title: capacity > oldCapacity ? '물약 병 확장' : '회복 물약 강화',
      subject: capacity > oldCapacity ? '회복 물약 병' : reward?.subject ?? '도르의 약초 진액',
      illustration: reward?.illustration,
      rows,
      note: filled > 0 ? `물약 ${filled}회분을 채웠어요` : undefined,
    }, afterConfirm);
  }
}
