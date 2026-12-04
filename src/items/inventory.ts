import type { MonsterKind } from '../combat/monsterTypes.ts';

/**
 * 골드와 아이템.
 *
 * - 회복 물약은 가방 아이템이 아니다: 횟수가 정해진 물약 병(items/healFlask.ts)이고 치유소에서 다시 찬다.
 *   체력을 채우는 아이템은 없다. 체력은 물약 병, 치유소, 휴식으로만 채운다.
 * - 슬라임 점액: 슬라임이 가끔 떨어뜨리는 재료. 잡화점에 판다.
 * - 푸른 이슬·해독 약초: 페른(2장)이 파는 여행 물품. 푸른 이슬은 마나를 채우고, 해독 약초는 잿빛 나방의 느려짐을 푼다.
 *   메리나의 잡화점은 해독 약초를 판다.
 * 상점마다 파는 물건이 다르다(SHOP_STOCK). 파는 쪽은 어느 상점이든 sellPrice로 사 준다.
 * 골드는 슬라임과 퀘스트 보상으로 얻는다. 쓰러져도 잃지 않는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/inventory.test.mjs가 직접 불러 검사한다.
 */

export type ItemId = 'slime-gel' | 'blue-dew' | 'antidote-herb'
  | 'serena-lunch' | 'sia-pebble' | 'vernel-memo'
  // 2장 서브 퀘스트: 리네아의 편지지, 도르의 약초 주머니
  | 'linea-letter-paper' | 'dor-herb-pouch'
  // 대장간 승급 재료: 철광석 조각(1단계), 청동 주괴(2단계), 공명 광석(3~5단계)
  | 'iron-shard' | 'bronze-ingot' | 'resonance-ore';

export interface ItemDef {
  id: ItemId;
  name: string;
  description: string;
  kind: 'consumable' | 'material' | 'keepsake';
  /** 쓰면 채우는 마나 */
  mana?: number;
  /** 쓰면 푸는 상태 (slow: 잿빛 나방·부식 웅덩이의 느려짐) */
  cures?: 'slow';
  /** 물품 창의 효과 줄을 대신하는 설명 (기념품의 숨은 효과 등) */
  note?: string;
  /** 잡화점에서 살 때 값. 없으면 팔지 않는다 */
  price?: number;
  /** 잡화점에 팔 때 받는 값. 0이면 팔 수 없다 */
  sellPrice: number;
}

/** 도르의 약초 주머니가 가방에 있으면 회복 물약이 더 채우는 체력 */
export const HERB_POUCH_BONUS = 10;

export const ITEMS: Record<ItemId, ItemDef> = {
  'slime-gel': { id: 'slime-gel', name: '슬라임 점액', description: '끈적한 재료. 대장간 1단계 승급 재료로 쓰거나 상점에 팔 수 있다.', kind: 'material', sellPrice: 4 },
  'blue-dew': { id: 'blue-dew', name: '푸른 이슬', description: '새벽 약초에서 받은 푸른 물. 마나를 40 채운다.', kind: 'consumable', mana: 40, price: 30, sellPrice: 12 },
  'antidote-herb': { id: 'antidote-herb', name: '해독 약초', description: '씹으면 몸이 가벼워진다. 잿빛 가루의 느려짐을 푼다.', kind: 'consumable', cures: 'slow', price: 15, sellPrice: 6 },
  'serena-lunch': { id: 'serena-lunch', name: '세레나의 도시락 보자기', description: '세레나가 도시락을 싸 준 붉은 체크 보자기. 도시락은 따뜻할 때 다 먹었다.', kind: 'keepsake', sellPrice: 0 },
  'sia-pebble': { id: 'sia-pebble', name: '시아의 조약돌', description: '시아가 개울가에서 오빠 몫으로 하나 더 주워 둔 매끈한 조약돌.', kind: 'keepsake', sellPrice: 0 },
  'vernel-memo': { id: 'vernel-memo', name: '베르넬의 연구 메모', description: '들판 석판 조각에 새겨진 낯선 유적 표식을 베르넬이 옮겨 적은 쪽지. 헤르만 촌장 집안의 서신에도 같은 표식이 있었다.', kind: 'keepsake', sellPrice: 0 },
  'linea-letter-paper': { id: 'linea-letter-paper', name: '리네아의 편지지', description: '리네아가 새 공책에서 떼어 준 편지지. "가는 곳마다 한 장씩 써 보내."', kind: 'keepsake', sellPrice: 0 },
  'dor-herb-pouch': { id: 'dor-herb-pouch', name: '도르의 약초 주머니', description: '도르가 말린 약초를 채워 준 작은 주머니. 회복 물약 병에 약초를 한 줌 섞어 마신다.', kind: 'keepsake', sellPrice: 0,
    note: `가방에 있으면 회복 물약 병이 한 번에 체력을 ${HERB_POUCH_BONUS} 더 채운다 · 팔 수 없다` },
  'iron-shard': { id: 'iron-shard', name: '철광석 조각', description: '단단한 철광석 조각. 대장간에서 장비 승급 재료로 쓴다.', kind: 'material', sellPrice: 12 },
  'bronze-ingot': { id: 'bronze-ingot', name: '청동 주괴', description: '불순물을 걷어 낸 청동 주괴. 대장간에서 2단계 이상 승급 재료로 쓴다.', kind: 'material', sellPrice: 25 },
  'resonance-ore': { id: 'resonance-ore', name: '공명 광석', description: '은은한 울림이 배어 있는 희귀 광석. 대장간에서 고단계 승급 재료로 쓴다.', kind: 'material', sellPrice: 45 },
};

/** 회복 물약 병을 한 번 마실 때 더 채우는 체력 (도르의 약초 주머니가 가방에 있으면) */
export function herbPouchBonus(inv: Inventory): number {
  return countOf(inv, 'dor-herb-pouch') > 0 ? HERB_POUCH_BONUS : 0;
}

/** 상점 */
export type ShopId = 'merina' | 'fern';
/** 상점마다 파는 물건 (보여 주는 순서) */
export const SHOP_STOCK: Record<ShopId, ItemId[]> = {
  merina: ['antidote-herb'],
  fern: ['blue-dew', 'antidote-herb'],
};

/** 물품 창에 보여 줄 효과 한 줄 (예: "마나 40 회복") */
export function itemEffectText(id: ItemId): string {
  const def = ITEMS[id];
  if (def.note) return def.note;
  if (def.kind === 'keepsake') return '소중한 기념품 · 팔 수 없다';
  if (def.kind !== 'consumable') return '승급 재료 · 상점 판매 가능';
  return [def.mana ? `마나 ${def.mana} 회복` : '', def.cures === 'slow' ? '느려짐 해소' : '']
    .filter(Boolean).join(' · ');
}

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** 한 칸에 들고 다닐 수 있는 최대 개수 */
export const MAX_STACK = 99;
export const MAX_GOLD = 999_999;
/** 가방의 소모품(푸른 이슬·해독 약초)을 연달아 쓰지 못하게 하는 간격 (게임 시계 ms) */
export const USE_COOLDOWN_MS = 20_000;

export interface Inventory {
  gold: number;
  items: Partial<Record<ItemId, number>>;
}

export function emptyInventory(): Inventory {
  return { gold: 0, items: {} };
}

export function countOf(inv: Inventory, id: ItemId): number {
  return inv.items[id] ?? 0;
}

export function addGold(inv: Inventory, amount: number): Inventory {
  return { ...inv, gold: Math.max(0, Math.min(MAX_GOLD, inv.gold + Math.round(amount))) };
}

/** 넣은 뒤의 가방. 칸이 가득 차서 못 넣은 개수는 버린다. */
export function addItem(inv: Inventory, id: ItemId, count = 1): Inventory {
  const next = Math.min(MAX_STACK, countOf(inv, id) + count);
  return { ...inv, items: { ...inv.items, [id]: next } };
}

/** 모자라면 null */
export function removeItem(inv: Inventory, id: ItemId, count = 1): Inventory | null {
  const have = countOf(inv, id);
  if (have < count) return null;
  const items = { ...inv.items };
  if (have === count) delete items[id];
  else items[id] = have - count;
  return { ...inv, items };
}

/** 아이템을 쓸 때의 몸 상태 */
export interface UseStatus { hp: number; maxHp: number; mp: number; maxMp: number; slowed: boolean }
export interface UseResult { inventory: Inventory; mana: number; cured: boolean }

/** 지금 쓰면 효과가 있는지 (마나가 모자라거나 느려져 있을 때). 쓰러진 뒤에는 못 쓴다. */
export function canUse(id: ItemId, status: UseStatus): boolean {
  const def = ITEMS[id];
  if (def.kind !== 'consumable' || status.hp <= 0) return false;
  return (!!def.mana && status.mp < status.maxMp) || (def.cures === 'slow' && status.slowed);
}

/**
 * 아이템을 쓴다. 없거나, 재료이거나, 써도 아무 효과가 없으면 null(가방은 그대로).
 * mana는 실제로 채워지는 양(최대치를 넘지 않는다).
 */
export function useConsumable(inv: Inventory, id: ItemId, status: UseStatus): UseResult | null {
  if (!canUse(id, status)) return null;
  const inventory = removeItem(inv, id);
  if (!inventory) return null;
  const def = ITEMS[id];
  return {
    inventory,
    mana: def.mana ? Math.max(0, Math.min(def.mana, status.maxMp - status.mp)) : 0,
    cured: def.cures === 'slow' && status.slowed,
  };
}

/** 산다. 골드가 모자라거나 팔지 않는 물건(그 상점에 없는 물건)이거나 가방이 가득하면 null. */
export function buy(inv: Inventory, id: ItemId, count = 1, shop?: ShopId): Inventory | null {
  const price = ITEMS[id].price;
  if (price === undefined || count < 1 || (shop && !SHOP_STOCK[shop].includes(id))) return null;
  if (countOf(inv, id) + count > MAX_STACK) return null;
  const cost = price * count;
  if (inv.gold < cost) return null;
  return addItem({ ...inv, gold: inv.gold - cost }, id, count);
}

/** 판다. 모자라거나 팔 수 없는 물건(기념품 등)이면 null */
export function sell(inv: Inventory, id: ItemId, count = 1): Inventory | null {
  if (ITEMS[id].sellPrice <= 0 || ITEMS[id].kind === 'keepsake') return null;
  const removed = removeItem(inv, id, count);
  return removed ? addGold(removed, ITEMS[id].sellPrice * count) : null;
}

export interface Drop { gold: number; items: Array<{ id: ItemId; count: number }> }

/** 몬스터 레벨 1 초과분 1레벨당 드롭 골드 증가 비율 (+20%/레벨). */
export const GOLD_LEVEL_SCALE = 0.2;

/** 레벨에 비례해 드롭 골드를 늘린다 (Lv.1 = 1배, Lv.6 = 2배, Lv.11 = 3배). */
export function scaleGoldForLevel(baseGold: number, level = 1): number {
  const steps = Math.max(0, Math.floor(level) - 1);
  return Math.max(1, Math.round(baseGold * (1 + GOLD_LEVEL_SCALE * steps)));
}

/** 슬라임 한 마리가 떨어뜨리는 것. rand는 0 이상 1 미만의 수를 돌려준다. */
export function slimeDrop(rand: () => number, level = 1): Drop {
  const gold = scaleGoldForLevel(3 + Math.floor(rand() * 4), level);
  const items: Drop['items'] = [];
  if (rand() < 0.35) items.push({ id: 'slime-gel', count: 1 });
  return { gold, items };
}

/** 몬스터 종류·레벨별 전리품(레벨 비례 골드 + 정예/보스 가중치 + 승급 재료). */
export function enemyDrop(kind: MonsterKind | undefined, rand: () => number, level = 1): Drop {
  if (kind === 'slime') return slimeDrop(rand, level);
  const tierScale = kind === 'corrosion-executioner' ? 3 : kind === 'swamp-lurker' ? 2 : 1;
  const gold = scaleGoldForLevel((5 + Math.floor(rand() * 5)) * tierScale, level);
  const items: Drop['items'] = [];
  if (kind === 'corrosion-executioner') {
    items.push({ id: 'iron-shard', count: 3 });
  } else if (kind === 'swamp-lurker') {
    items.push({ id: 'bronze-ingot', count: 2 });
  } else if (kind === 'reed-stalker' || kind === 'mist-phantom') {
    if (rand() < 0.35) items.push({ id: 'bronze-ingot', count: 1 });
  } else if (kind === 'ashen-moth' || kind === 'corrosion-tracker') {
    if (rand() < 0.35) items.push({ id: 'iron-shard', count: 1 });
  } else if (rand() < 0.2) {
    items.push({ id: 'iron-shard', count: 1 });
  }
  return { gold, items };
}

export function applyDrop(inv: Inventory, drop: Drop): Inventory {
  let next = addGold(inv, drop.gold);
  for (const item of drop.items) next = addItem(next, item.id, item.count);
  return next;
}

// ---------------------------------------------------------------- 저장

export const INVENTORY_SAVE_KEY = 'untitled-rpg.inventory';
export const INVENTORY_SAVE_VERSION = 1;

/** 저장된 문자열을 읽는다. 깨졌으면 빈 가방, 모르는 아이템이나 이상한 개수는 그 칸만 버린다. */
export function parseInventory(raw: string | null): Inventory {
  if (!raw) return emptyInventory();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptyInventory();
  }
  if (typeof data !== 'object' || data === null) return emptyInventory();
  const { version, gold, items } = data as { version?: unknown; gold?: unknown; items?: unknown };
  if (version !== INVENTORY_SAVE_VERSION) return emptyInventory();
  const inv = emptyInventory();
  if (Number.isInteger(gold) && (gold as number) >= 0) inv.gold = Math.min(MAX_GOLD, gold as number);
  if (typeof items === 'object' && items !== null) {
    for (const [id, count] of Object.entries(items)) {
      if (!(ITEM_IDS as string[]).includes(id) || !Number.isInteger(count) || (count as number) <= 0) continue;
      inv.items[id as ItemId] = Math.min(MAX_STACK, count as number);
    }
  }
  return inv;
}

export function serializeInventory(inv: Inventory): string {
  return JSON.stringify({ version: INVENTORY_SAVE_VERSION, gold: inv.gold, items: inv.items });
}
