import type { MonsterKind } from '../combat/monsterTypes.ts';

/**
 * 골드와 아이템.
 *
 * - 회복 물약은 가방 아이템이 아니다: 횟수가 정해진 물약 병(items/healFlask.ts)이고 치료받거나 쉬면 다시 찬다.
 *   체력을 채우는 아이템은 없다. 체력은 물약 병, 치유소, 휴식으로만 채운다.
 * - 슬라임 점액: 슬라임이 가끔 떨어뜨리는 재료. 잡화점에 판다.
 * - 해독 약초: 메리나의 잡화점과 페른(2장)이 파는 물품. 잿빛 나방의 느려짐을 푼다. (마나는 게임에서 없앴다.)
 * 상점마다 파는 물건이 다르다(SHOP_STOCK). 파는 쪽은 어느 상점이든 sellPrice로 사 준다.
 * 골드는 몬스터 처치와 퀘스트 보상으로 얻는다. 쓰러지면 잔광(story/afterglow.ts)에 전액 떨어지며, 회수하지 못하고 다시 쓰러지면 사라진다.
 * 이 파일은 Phaser를 쓰지 않아 tools/inventory.test.mjs가 직접 불러 검사한다.
 */

export type ItemId = 'slime-gel' | 'antidote-herb'
  // 전투 보조 소모품 (체력 직접 회복은 넣지 않고 물약 병 원칙을 유지한다)
  | 'whetstone' | 'rally-incense' | 'steady-salve'
  // 1장 축제 전야: 시아가 손목에 묶어 준 하늘색 리본 (습격 뒤 찾는 붉은 머리끈과 다른 물건)
  | 'sia-festival-ribbon'
  | 'serena-lunch' | 'sia-pebble' | 'vernel-memo'
  // 2장 서브 퀘스트: 리네아의 편지지
  | 'linea-letter-paper'
  // 2장 서브 10: 조안이 처음 깎은 작은 노
  | 'joan-oar'
  // 2장 퀘스트 13: 마르타가 되찾은 밀랍으로 빚은 귀마개 (섬에서 쓰고 기념으로 남는다)
  | 'marta-wax-earplug'
  // 3장 메인 2 "강 끝의 약속": 렌에게 산 큰 길 지도, 역참에서 받은 리네아의 편지
  | 'ren-road-map' | 'linea-letter-willow'
  // 3장 서브 "아린의 화분": 아린이 그려 준 그림
  | 'arin-drawing'
  // 4장 메인 2 "역참의 정보상": 라젠이 하얀 샘 가는 길을 적어 준 쪽지
  | 'razen-note'
  // 4장 서브 "목검 하나": 피오가 목검을 깎고 남은 조각에 새긴 얼굴, "흩어진 이름": 오르사가 옮겨 적어 준 이름 넷
  | 'pio-carving' | 'orsa-ledger-page'
  // 5장 메인 2 "흐려진 샘": 샘의 근원이 맑아진 뒤 미렐이 쥐여 준 흰 꽃잎
  | 'mirel-petal'
  // 5장 메인 3 "하얀 샘의 약속": 미렐이 리네아의 이름을 적어 준 순례 수레 통행 증표
  | 'pilgrim-cart-pass'
  // 5장 서브 1 "손등의 흰 꽃": 테사가 손등의 꽃 자국에 먹을 묻혀 찍어 준 편지
  | 'flower-mark-letter'
  // 6장 메인 2 "등불 상자와 첫 빛": 헤르만이 지키는 봉인된 서신을 베르넬이 베껴 준 것
  | 'ancient-letter-copy'
  // 7장 마물 수첩: 다 채운 수첩에 리네아가 그려 준 표지
  | 'notebook-cover'
  // 8장 메인 2: 석주 파수꾼의 가슴에서 나온 돌 (서브 「두 번째 벼림」에서 칼에 들어간다)
  | 'pillar-core'
  // 10장 메인 1: 카르가스가 쓰러진 자리에 남은 뿔 조각 (바위 고원으로 가는 실마리)
  | 'kargas-horn'
  // 11장 서브 「할머니의 답장」
  | 'stone-rubbing'
  // 12장 「벽 안쪽의 하루」
  | 'graben-guest-token' | 'knights-spare-socks'
  // 13장 메인 3: 갇힌 석공들이 신호를 보내던 돌
  | 'knocking-stone'
  // 14장 메인 2: 이리스가 어릴 때 쓰던 신호 거울
  | 'iris-signal-mirror'
  // 15장 메인 3: 요른이 덧문에 매던 신호 끈
  | 'jorn-signal-cord'
  // 16장 메인 1: 석 장을 겹쳐 접은 리네아의 편지
  | 'overlaid-letter'
  // 대장간 승급 재료: 철광석 조각(무기), 청동 주괴(투구·갑옷), 무두질한 가죽(장갑·신발), 공명 광석(3~5단계)
  | 'iron-shard' | 'bronze-ingot' | 'tanned-leather' | 'resonance-ore';

export type ConsumableBuff = 'whetstone' | 'steady';

export const CONSUMABLE_BUFFS = {
  whetstone: { durationMs: 30_000, damageScale: 1.15, staggerScale: 1.2 },
  steady: { durationMs: 25_000 },
} as const;

export interface ItemDef {
  id: ItemId;
  name: string;
  description: string;
  kind: 'consumable' | 'material' | 'keepsake';
  /** 쓰면 푸는 상태 (slow: 느려짐, rally: 쌓인 내상 즉시 회복) */
  cures?: 'slow' | 'rally';
  /** 쓰면 걸리는 전투 보조 버프 */
  buff?: ConsumableBuff;
  /** 물품 창의 효과 줄을 대신하는 설명 (기념품의 숨은 효과 등) */
  note?: string;
  /** 잡화점에서 살 때 값. 없으면 팔지 않는다 */
  price?: number;
  /** 잡화점에 팔 때 받는 값. 0이면 팔 수 없다 */
  sellPrice: number;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  'slime-gel': { id: 'slime-gel', name: '슬라임 점액', description: '끈적한 재료. 상점에 팔 수 있다.', kind: 'material', sellPrice: 4 },
  'antidote-herb': { id: 'antidote-herb', name: '해독 약초', description: '씹으면 몸이 가벼워진다. 잿빛 가루의 느려짐을 푼다.', kind: 'consumable', cures: 'slow', price: 15, sellPrice: 6 },
  'whetstone': { id: 'whetstone', name: '벼림 숫돌', description: '칼날을 빠르게 갈아 예리함을 깨운다. 30초 동안 공격력과 태세 피해가 오른다.', kind: 'consumable', buff: 'whetstone', price: 45, sellPrice: 18 },
  'rally-incense': { id: 'rally-incense', name: '내상 진정 향초', description: '막기 충격으로 쌓인 내상을 가라앉히는 마른 향초. 지금 쌓인 내상을 즉시 회복한다.', kind: 'consumable', cures: 'rally', price: 35, sellPrice: 14 },
  'steady-salve': { id: 'steady-salve', name: '부동 연고', description: '발목에 바르는 진득한 약초 연고. 느려짐을 풀고 25초 동안 둔화에 저항한다.', kind: 'consumable', cures: 'slow', buff: 'steady', price: 40, sellPrice: 16 },
  'serena-lunch': { id: 'serena-lunch', name: '세레나의 도시락 보자기', description: '세레나가 도시락을 싸 준 붉은 체크 보자기. 도시락은 따뜻할 때 다 먹었다.', kind: 'keepsake', sellPrice: 0 },
  'sia-festival-ribbon': { id: 'sia-festival-ribbon', name: '시아의 축제 리본', description: '축제 전야에 시아가 손목에 묶어 준 하늘색 리본. "내가 묶었으니까 안 풀려."', kind: 'keepsake', sellPrice: 0 },
  'sia-pebble': { id: 'sia-pebble', name: '시아의 조약돌', description: '시아가 개울가에서 오빠 몫으로 하나 더 주워 둔 매끈한 조약돌.', kind: 'keepsake', sellPrice: 0 },
  'vernel-memo': { id: 'vernel-memo', name: '베르넬의 연구 메모', description: '들판 석판 조각에 새겨진 낯선 유적 표식을 베르넬이 옮겨 적은 쪽지. 북쪽 유적 외벽과 같은 양식이라고 한다.', kind: 'keepsake', sellPrice: 0 },
  'linea-letter-paper': { id: 'linea-letter-paper', name: '리네아의 편지지', description: '리네아가 새 공책에서 떼어 준 편지지. "가는 곳마다 한 장씩 써 보내."', kind: 'keepsake', sellPrice: 0 },
  'joan-oar': { id: 'joan-oar', name: '조안의 나무 노', description: '조안이 처음 깎은 손바닥 두 뼘 길이의 노. 배는 못 젓지만, 쥐면 강이 어느 쪽으로 흐르는지 떠오른다.', kind: 'keepsake', sellPrice: 0 },
  'marta-wax-earplug': { id: 'marta-wax-earplug', name: '마르타의 밀랍 귀마개', description: '마르타가 창고에서 되찾은 노란 밀랍으로 빚은 귀마개. 안개섬에서 종소리와 그리운 목소리를 막아 주었다. 섬의 환영까지 막지는 못했다.', kind: 'keepsake', sellPrice: 0 },
  'ren-road-map': { id: 'ren-road-map', name: '렌의 큰 길 지도', description: '버들목 역참 마당에서 지도장수 렌에게 산 큰 길 지도. 순례자 길을 따라 연못골을 지나 남동쪽 하얀 샘까지 이어진다. 귀퉁이에 작은 등불 그림이 그려져 있다.', kind: 'keepsake', sellPrice: 0 },
  'linea-letter-willow': { id: 'linea-letter-willow', name: '리네아의 편지', description: '물안개 나루를 거쳐 버들목 역참에 닿은 리네아의 편지. 끝 무렵 글씨가 조금 삐뚤다. "걱정하지 마. 정말로."', kind: 'keepsake', sellPrice: 0 },
  'arin-drawing': { id: 'arin-drawing', name: '아린의 그림', description: '버들목의 아린이 그려 준 그림. 화분의 흰 꽃과 꽃 자국이 난 손을 흔드는 아이. 귀퉁이에 작은 물고기가 있다. 같은 그림 한 장은 "반점 누나"에게 갔다.', kind: 'keepsake', sellPrice: 0 },
  'razen-note': { id: 'razen-note', name: '라젠의 쪽지', description: '재너미 주막 뒷방에서 라젠이 적어 준 쪽지. 눈보라 고개를 넘어 하얀 샘 치유원까지 가는 길과 "미렐"이라는 이름. 끝에 작게 "값은 받았음"이라고 적혀 있다.', kind: 'keepsake', sellPrice: 0 },
  'pio-carving': { id: 'pio-carving', name: '피오의 나뭇조각', description: '재너미 역참에서 브람이 목검을 깎고 남긴 물푸레 조각. 피오가 칼끝으로 서툴게 시온의 얼굴을 새겼다. 눈이 하나 더 큰 것 같다.', kind: 'keepsake', sellPrice: 0 },
  'mirel-petal': { id: 'mirel-petal', name: '미렐의 흰 꽃잎', description: '샘의 근원이 맑아진 뒤 미렐이 쥐여 준 흰 꽃잎. 시들지 않고 손바닥에 닿으면 조금 따뜻하다. "이번 건 제대로 쓰일 데에 드릴게요."', kind: 'keepsake', sellPrice: 0 },
  'pilgrim-cart-pass': { id: 'pilgrim-cart-pass', name: '순례 수레 통행 증표', description: '하얀 샘 치유원에서 미렐이 숯으로 적어 준 얇은 나무패. 리네아, 로웬, 그리고 맨 아래 작은 백합 하나. 순례 수레의 사제에게 보이면 강 건너부터 하얀 샘까지 수레가 실어 준다.', kind: 'keepsake', sellPrice: 0 },
  'flower-mark-letter': { id: 'flower-mark-letter', name: '흰 꽃 자국의 편지', description: '하얀 샘 성읍 여관 앞에서 버들목의 테사가 건넨 종이 한 장. 손등의 흰 꽃 자국 위에 먹을 묻혀 꾹 눌러 찍었다. "편지를 날라 준 사람에게."', kind: 'keepsake', sellPrice: 0 },
  'ancient-letter-copy': { id: 'ancient-letter-copy', name: '고대 서신 사본', description: '헤르만이 지키는 봉인된 서신을 베르넬이 한 자도 빠짐없이 베낀 종이. 아무도 읽지 못하는 글자가 빼곡하고, 맨 위에 북쪽 유적 입구와 같은 표식이 있다.', kind: 'keepsake', sellPrice: 0 },
  'pillar-core': { id: 'pillar-core', name: '석주의 심', description: '잠든 성역의 석주 파수꾼이 비켜 주며 내려놓은 돌. 주먹만 한데 천 년이 지나도록 따뜻하다.', kind: 'keepsake', sellPrice: 0 },
  'notebook-cover': { id: 'notebook-cover', name: '리네아가 그린 표지', description: '다 채운 마물 수첩에 리네아가 씌워 준 종이 표지. 슬라임부터 돌 병사까지 한데 모여 웃고 있다. "무섭게 생긴 애들도 이렇게 그리면 괜찮지?"', kind: 'keepsake', sellPrice: 0 },
  'kargas-horn': { id: 'kargas-horn', name: '식은 뿔 조각', description: '순례 협곡에서 쓰러진 카르가스의 뿔 조각. 타오르던 것이 돌처럼 차갑다. 안쪽에 붉은 바윗가루가 박혀 있다. 고원의 돌이다.', kind: 'keepsake', sellPrice: 0 },
  'stone-rubbing': { id: 'stone-rubbing', name: '돌 글자 탁본', description: '그라벤의 석공이 종이에 떠 준 성벽의 한 줄. 「짐을 든 이에게는 길을 먼저 내준다.」 작아서 아무도 안 읽지만 다들 지킨다고 한다.', kind: 'keepsake', sellPrice: 0 },
  'graben-guest-token': { id: 'graben-guest-token', name: '제7조 손님 증표', description: '그라벤 서기관이 내준 둥근 납 증표. 기사단 명령에 묶이지 않고 성문을 드나들며 벽 밑을 돌 수 있는 표식이다.', kind: 'keepsake', sellPrice: 0 },
  'knights-spare-socks': { id: 'knights-spare-socks', name: '기사단의 여분 양말', description: '누명이 풀린 지친 기사가 고맙다며 건넨 두툼한 양말 한 켤레. 아직 마른 채로 잘 접혀 있다.', kind: 'keepsake', sellPrice: 0 },
  'knocking-stone': { id: 'knocking-stone', name: '두드리던 돌', description: '바위 협곡의 늙은 석공이 갱도 안에서 사흘 동안 벽을 두드린 주먹만 한 돌. 한쪽 면이 반들반들하게 닳았다. "대답이 와서 다행이었소."', kind: 'keepsake', sellPrice: 0 },
  'iris-signal-mirror': { id: 'iris-signal-mirror', name: '이리스의 신호 거울', description: '이리스가 해받이 마을에서 어릴 때 쓰던 손바닥만 한 거울. 해를 받아 세 번 비추면 "나 여기 있어". 뒷면에 삐뚤빼뚤하게 이름이 새겨져 있다.', kind: 'keepsake', sellPrice: 0 },
  'jorn-signal-cord': { id: 'jorn-signal-cord', name: '요른의 신호 끈', description: '요른이 신호대 덧문에 매어 쓰던 끈의 한 토막. 이십 년 동안 하루에 세 번 당겨 손때가 까맣게 배었다. "새 끈이 길들 때까지 네가 갖고 있어라."', kind: 'keepsake', sellPrice: 0 },
  'overlaid-letter': { id: 'overlaid-letter', name: '겹친 편지', description: '날씨와 참새 이야기뿐인 얇은 종이 석 장. 겹쳐서 창에 대면 참새가 한 마리가 되고, 그 밑에 한 줄이 떠오른다. 접은 자국까지 꼭 맞는다.', kind: 'keepsake', sellPrice: 0 },
  'orsa-ledger-page': { id: 'orsa-ledger-page', name: '명부의 한 장', description: '오르사가 행렬의 명부에서 옮겨 적어 준 이름 넷. 고갯길의 노인과 소년, 주막의 수레꾼, 염소 키우는 소녀. 이름마다 옆에 작은 점이 찍혀 있다.', kind: 'keepsake', sellPrice: 0 },
  'iron-shard': { id: 'iron-shard', name: '철광석 조각', description: '단단한 철광석 조각. 대장간에서 무기 승급 재료로 쓴다.', kind: 'material', sellPrice: 0 },
  'bronze-ingot': { id: 'bronze-ingot', name: '청동 주괴', description: '불순물을 걷어 낸 청동 주괴. 대장간에서 투구·갑옷 승급 재료로 쓴다.', kind: 'material', sellPrice: 0 },
  'tanned-leather': { id: 'tanned-leather', name: '무두질한 가죽', description: '질기게 무두질한 가죽. 대장간에서 장갑·신발 승급 재료로 쓴다.', kind: 'material', sellPrice: 0 },
  'resonance-ore': { id: 'resonance-ore', name: '공명 광석', description: '은은한 울림이 배어 있는 희귀 광석. 대장간에서 3단계부터 모든 장비 승급에 쓴다.', kind: 'material', sellPrice: 0 },
};

/** 상점 */
export type ShopId = 'merina' | 'fern' | 'willow' | 'white-spring' | 'graben';
/** 상점마다 파는 물건 (보여 주는 순서) */
export const SHOP_STOCK: Record<ShopId, ItemId[]> = {
  merina: ['antidote-herb', 'whetstone'],
  fern: ['antidote-herb', 'whetstone', 'steady-salve'],
  // 3장 버들목 역참의 카운터 (바스크).
  willow: ['antidote-herb', 'whetstone', 'rally-incense'],
  // 5장 하얀 샘 성읍의 순례 용품점.
  'white-spring': ['antidote-herb', 'whetstone', 'rally-incense', 'steady-salve'],
  // 12장 그라벤 종탑 거리의 잡화점.
  graben: ['antidote-herb', 'whetstone', 'rally-incense', 'steady-salve'],
};

/** 물품 창에 보여 줄 효과 한 줄 (예: "느려짐 해소") */
export function itemEffectText(id: ItemId): string {
  const def = ITEMS[id];
  if (def.note) return def.note;
  if (def.kind === 'keepsake') return '소중한 기념품 · 팔 수 없다';
  if (def.kind === 'material') return def.sellPrice > 0 ? '재료 · 상점 판매 가능' : '승급 재료 · 팔 수 없다';
  if (def.buff === 'whetstone') return '30초간 공격력 +15% · 태세 피해 +20%';
  if (def.buff === 'steady') return '느려짐 해소 · 25초간 둔화 저항';
  if (def.cures === 'rally') return '쌓인 내상 즉시 회복';
  return def.cures === 'slow' ? '느려짐 해소' : '';
}

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** 한 칸에 들고 다닐 수 있는 최대 개수 */
export const MAX_STACK = 99;
export const MAX_GOLD = 999_999;
/** 가방의 소모품(해독 약초)을 연달아 쓰지 못하게 하는 간격 (게임 시계 ms) */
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
export interface UseStatus { hp: number; maxHp: number; slowed: boolean; internalDamage?: number }
export interface UseResult {
  inventory: Inventory;
  cured: boolean;
  curedRally?: boolean;
  buff?: ConsumableBuff;
}

/** 지금 쓰면 효과가 있는지. 쓰러진 뒤에는 못 쓴다. */
export function canUse(id: ItemId, status: UseStatus): boolean {
  const def = ITEMS[id];
  if (def.kind !== 'consumable' || status.hp <= 0) return false;
  if (def.buff) return true;
  if (def.cures === 'rally') return (status.internalDamage ?? 0) > 0;
  return def.cures === 'slow' && status.slowed;
}

/**
 * 아이템을 쓴다. 없거나, 재료이거나, 써도 아무 효과가 없으면 null(가방은 그대로).
 */
export function useConsumable(inv: Inventory, id: ItemId, status: UseStatus): UseResult | null {
  if (!canUse(id, status)) return null;
  const inventory = removeItem(inv, id);
  if (!inventory) return null;
  const def = ITEMS[id];
  const result: UseResult = {
    inventory,
    cured: def.cures === 'slow' && status.slowed,
  };
  if (def.cures === 'rally' && (status.internalDamage ?? 0) > 0) result.curedRally = true;
  if (def.buff) result.buff = def.buff;
  return result;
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

/**
 * 몬스터 종류·레벨별 전리품(레벨 비례 골드 + 정예/보스 가중치).
 * 장비 승급 재료(부위 재료·공명 광석)는 몬스터가 떨어뜨리지 않는다. 정해진 퀘스트 보상과 숨은 구역 상자로 얻는다.
 */
export function enemyDrop(kind: MonsterKind | undefined, rand: () => number, level = 1): Drop {
  if (kind === 'slime') return slimeDrop(rand, level);
  const tierScale = kind === 'corrosion-executioner' || kind === 'mist-weaver'
    || kind === 'undying-gardener' || kind === 'frost-mane' || kind === 'lotus-mother' || kind === 'pillar-warden' || kind === 'kargas' || kind === 'stone-clad' || kind === 'wall-descender'
    ? 3
    : kind === 'swamp-lurker' || kind === 'ashen-hound' || kind === 'channel-keeper' || kind === 'ward-beetle'
      ? 2
      : 1;
  const gold = scaleGoldForLevel((5 + Math.floor(rand() * 5)) * tierScale, level);
  return { gold, items: [] };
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
