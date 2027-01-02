import type { QuestDef } from '../../../story/quests.ts';
import type { SaveStorage } from '../../../entities/saveData.ts';
import { canRespec, pointsSpent, respecCost, zeroStats, type StatBlock } from '../../../entities/attributes.ts';
import { CHARACTER_SAVE_KEY, newCharacter, parseCharacter, serializeCharacter, type CharacterData } from '../../../entities/characterData.ts';
import {
  addGear, buyGear, enhanceSlot, grantEnhance, grantSlotRank, promoteSlotWithCost, promotionRecipe, sellGear,
  type EnhanceResult, type EnhanceSlotId, type Gear, type GearId, type GearShopId, type PromoteResult,
} from '../../../items/equipment.ts';
import {
  FLASK, applyStepFlaskCharges, canDrink, drinkFlask, flaskMax, loadFlask, refillFlask, saveFlask, upgradeFlask,
  type FlaskState,
} from '../../../items/healFlask.ts';
import {
  INVENTORY_SAVE_KEY, USE_COOLDOWN_MS, addGold, addItem, applyDrop, parseInventory, removeItem, serializeInventory, useConsumable,
  type Drop, type Inventory, type ItemId, type UseResult, type UseStatus,
} from '../../../items/inventory.ts';

/** 퀘스트 보상으로 받는 장비 몫: 무료 승급, 무료 강화, 장신구 */
export interface GearReward {
  promote?: ReadonlyArray<{ slot: EnhanceSlotId; targetRank: number }>;
  enhance?: ReadonlyArray<{ slot: EnhanceSlotId; levels: number }>;
  gear?: readonly GearId[];
}

/** 장비 보상을 받은 결과: 받기 전 장비(승급 축하 창이 비교한다)와 무료 강화로 오른 단계 */
export interface GearRewardResult {
  before: Gear;
  enhanced: Array<{ slot: EnhanceSlotId; level: number }>;
}

/** 승급할 수 없을 때의 까닭 */
export type PromoteRefusal = 'gold' | 'material';

/** 퀘스트 보상으로 물약 병이 받는 것 (`QuestDef.rewardFlask`) */
export type FlaskReward = NonNullable<QuestDef['rewardFlask']>;

/**
 * 가진 것: 골드와 가방(소모품·재료), 회복 물약 병, 분배한 능력치와 장비(캐릭터 저장), 재사용 시간과 저장.
 *
 * Phaser를 모르는 순수 시스템이라 Node 테스트(`tools/economy-system.test.mjs`)로 확인한다.
 * 장면은 화면(HUD 골드, 물약 버튼, 숫자 팝업, 캐릭터 창 글, 승급 축하 창)과 퀘스트 이벤트, 바뀐 장비로 전투 수치를 다시 계산하는 일만 맡는다.
 * 대장간·장신구 거래는 가방과 장비를 함께 바꾸므로 둘 다 이 시스템이 한 번에 저장한다.
 */
export class EconomySystem {
  inventory: Inventory;
  flask: FlaskState;
  /** 분배한 능력치와 장비. 레벨을 알아야 읽으므로 `loadCharacter(level)` 전에는 새 캐릭터다. */
  character: CharacterData = newCharacter();
  /** 다음 한 모금을 마실 수 있는 게임 시각 */
  nextFlaskAt = 0;
  /** 가방 소모품을 다시 쓸 수 있는 게임 시각 (모든 소모품이 함께 쓴다) */
  nextUseAt = 0;
  private readonly storage?: SaveStorage;

  /** carriedUseMs: 맵을 옮기기 전 남아 있던 소모품 재사용 시간 */
  constructor(storage: SaveStorage | undefined, carriedUseMs?: unknown) {
    this.storage = storage;
    this.inventory = loadInventory(storage);
    this.flask = loadFlask(storage);
    this.nextUseAt = typeof carriedUseMs === 'number' && Number.isFinite(carriedUseMs)
      ? Math.max(0, Math.min(USE_COOLDOWN_MS, carriedUseMs)) : 0;
  }

  get gold(): number { return this.inventory.gold; }

  /** 맵을 옮길 때 넘길 소모품 재사용 시간 */
  useCarryMs(now: number): number { return Math.max(0, this.nextUseAt - now); }

  saveInventory(): void {
    try {
      this.storage?.setItem(INVENTORY_SAVE_KEY, serializeInventory(this.inventory));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  /** 가방을 바꾸고 저장한다 (상점·대장간·보상이 돌려준 새 가방) */
  setInventory(next: Inventory): void {
    this.inventory = next;
    this.saveInventory();
  }

  /** 골드를 더하거나(음수면) 뺀다. */
  changeGold(amount: number): void {
    this.setInventory(addGold(this.inventory, amount));
  }

  /** 몬스터가 떨어뜨린 것을 줍는다. */
  collect(drop: Drop): void {
    this.setInventory(applyDrop(this.inventory, drop));
  }

  /** 퀘스트 보상의 골드와 아이템을 넣는다. */
  receive(gold: number, items: ReadonlyArray<{ id: ItemId; count: number }>): void {
    let next = addGold(this.inventory, gold);
    for (const item of items) next = addItem(next, item.id, item.count);
    this.setInventory(next);
  }

  /** 이야기에서 건넨 물건을 가방에서 뺀다. 갖고 있지 않은 것은 넘어간다. */
  handOver(ids: readonly ItemId[]): void {
    this.setInventory(ids.reduce((inv, id) => removeItem(inv, id) ?? inv, this.inventory));
  }

  /** 소모품을 쓴다. 재사용 시간이 남았거나 효과가 없으면 쓰지 않는다. */
  useItem(id: ItemId, status: UseStatus, now: number): UseResult | undefined {
    if (now < this.nextUseAt) return undefined;
    const result = useConsumable(this.inventory, id, status);
    if (!result) return undefined;
    this.nextUseAt = now + USE_COOLDOWN_MS;
    this.setInventory(result.inventory);
    return result;
  }

  /** 지금 한 모금 마실 수 있는가 */
  canDrink(now: number, hp: number, maxHp: number): boolean {
    return now >= this.nextFlaskAt && canDrink(this.flask, hp, maxHp);
  }

  /** 한 모금 마신다. 회복량을 돌려주고, 마실 수 없으면 undefined. */
  drink(now: number, hp: number, maxHp: number, healBonus: number): number | undefined {
    if (now < this.nextFlaskAt) return undefined;
    const result = drinkFlask(this.flask, hp, maxHp, healBonus);
    if (!result) return undefined;
    this.nextFlaskAt = now + FLASK.cooldownMs;
    this.setFlask(result.flask);
    return result.heal;
  }

  /** 물약 병을 가득 채운다. 채운 횟수(이미 가득이면 0)를 돌려준다. */
  refillFlask(): number {
    const before = this.flask.left;
    this.setFlask(refillFlask(this.flask));
    return this.flask.left - before;
  }

  /** 단계 보상으로 받은 사용 횟수 중 아직 반영하지 않은 것을 더한다. 바뀌었으면 true. */
  claimStepCharges(earned: number): boolean {
    const next = applyStepFlaskCharges(this.flask, earned);
    if (next === this.flask) return false;
    this.setFlask(next);
    return true;
  }

  /** 퀘스트 보상으로 병을 키우거나 채운다. */
  applyFlaskReward(reward: FlaskReward): void {
    let next = this.flask;
    if (reward.charges) next = upgradeFlask(next, { charges: reward.charges });
    if (reward.refill) next = refillFlask(next);
    this.setFlask(next);
  }

  /** 마물 수첩 누적 보상 등으로 물약 병의 회복량이나 최대 횟수를 직접 늘린다. */
  upgradeFlaskBonus(gain: { charges?: number; heal?: number }): void {
    if (!gain.charges && !gain.heal) return;
    this.setFlask(upgradeFlask(this.flask, gain));
  }

  /** 물약 버튼 글자: 남은 횟수/최대 횟수 */
  flaskLabel(): string {
    return `물약 ${this.flask.left}/${flaskMax(this.flask)}`;
  }

  /** 물약 버튼의 남은 재사용 시간 (ms) */
  flaskCooldown(now: number): number {
    return Math.max(0, this.nextFlaskAt - now);
  }

  // ------------------------------------------------------------ 능력치와 장비

  /** 저장된 캐릭터를 읽는다. 분배한 포인트가 이 레벨에서 받을 수 있는 것보다 많으면 분배만 처음으로 돌린다. */
  loadCharacter(level: number): CharacterData {
    try {
      this.character = parseCharacter(this.storage?.getItem(CHARACTER_SAVE_KEY) ?? null, level);
    } catch {
      this.character = newCharacter();
    }
    return this.character;
  }

  saveCharacter(): void {
    try {
      this.storage?.setItem(CHARACTER_SAVE_KEY, serializeCharacter(this.character));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  get gear(): Gear { return this.character.gear; }

  setGear(gear: Gear): void {
    this.character = { ...this.character, gear };
    this.saveCharacter();
  }

  setAlloc(alloc: StatBlock): void {
    this.character = { ...this.character, alloc };
    this.saveCharacter();
  }

  /** 분배한 능력치를 모두 되돌리고 골드를 낸다. 분배한 포인트가 없거나 골드가 모자라면 undefined. */
  respecStats(level: number): { cost: number; refunded: number } | undefined {
    const alloc = this.character.alloc;
    if (!canRespec(alloc)) return undefined;
    const cost = respecCost(level);
    if (this.inventory.gold < cost) return undefined;
    const refunded = pointsSpent(alloc);
    this.setInventory(addGold(this.inventory, -cost));
    this.setAlloc(zeroStats());
    return { cost, refunded };
  }

  /** 대장간 강화: 골드를 내고 한 칸을 +1. 골드가 모자라거나 강화하지 않는 가게면 undefined. */
  enhance(slot: EnhanceSlotId, shop: GearShopId): EnhanceResult | undefined {
    const result = enhanceSlot(this.inventory, this.gear, slot, shop);
    if (!result) return undefined;
    this.setInventory(result.inventory);
    this.setGear(result.gear);
    return result;
  }

  /** 대장간 승급: 골드와 재료를 내고 한 칸의 승급 단계를 +1. 못 하면 모자란 것을 돌려준다. */
  promote(slot: EnhanceSlotId, shop: GearShopId): PromoteResult | PromoteRefusal {
    const result = promoteSlotWithCost(this.inventory, this.gear, slot, shop);
    if (!result) {
      const recipe = promotionRecipe(slot, this.gear.rank[slot]);
      return recipe && this.inventory.gold < recipe.gold ? 'gold' : 'material';
    }
    this.setInventory(result.inventory);
    this.setGear(result.gear);
    return result;
  }

  /** 장신구를 사거나 판다. 거래하지 못하면 false. */
  tradeGear(id: GearId, type: 'buy' | 'sell', shop: GearShopId): boolean {
    const result = type === 'buy' ? buyGear(this.inventory, this.gear, id, shop) : sellGear(this.inventory, this.gear, id);
    if (!result) return false;
    this.setInventory(result.inventory);
    this.setGear(result.gear);
    return true;
  }

  /** 병에 남은 횟수를 되돌린다 (길드 터에서 쓴 물약은 떠날 때 처음대로 돌아온다). 가득보다 많아지지는 않는다 */
  setFlaskLeft(left: number): void {
    this.setFlask({ ...this.flask, left: Math.max(0, Math.min(flaskMax(this.flask), left)) });
  }

  /** 퀘스트 보상의 장비 몫: 무료 승급 → 무료 강화 → 장신구(가방으로) 순서로 받는다. */
  grantGear(reward: GearReward): GearRewardResult {
    const before = this.gear;
    let gear = before;
    for (const req of reward.promote ?? []) gear = grantSlotRank(gear, req.slot, req.targetRank).gear;
    const enhanced: GearRewardResult['enhanced'] = [];
    for (const req of reward.enhance ?? []) {
      const res = grantEnhance(gear, req.slot, req.levels);
      gear = res.gear;
      enhanced.push({ slot: req.slot, level: res.level });
    }
    for (const id of reward.gear ?? []) gear = addGear(gear, id);
    if (gear !== before) this.setGear(gear);
    return { before, enhanced };
  }

  setFlask(next: FlaskState): void {
    this.flask = next;
    saveFlask(this.storage, next);
  }
}

function loadInventory(storage: SaveStorage | undefined): Inventory {
  try {
    return parseInventory(storage?.getItem(INVENTORY_SAVE_KEY) ?? null);
  } catch {
    return { gold: 0, items: {} };
  }
}
