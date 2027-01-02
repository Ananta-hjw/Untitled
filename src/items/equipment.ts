import { PROMOTION_BONUS } from '../config.ts';
import type { StatBlock, StatId, StatScales } from '../entities/attributes.ts';
import { MAX_GOLD, countOf, removeItem, type Inventory, type ItemId } from './inventory.ts';

/**
 * 장비 시스템 (강화 / 승급 분리 + 장신구 교체 하이브리드):
 * - 기본 5칸(무기·머리·몸·장갑·신발):
 *   1) 강화(enhance): 골드만 필요, 상한 없음(단계가 높을수록 골드 비용이 커짐). 능력치만 오르며 외형은 바뀌지 않는다.
 *   2) 승급(rank, 0~5): 골드 + 재료가 필요. 단계마다 승급 보너스가 오르고, 외형은 1·3·5단계(APPEARANCE_RANKS)에서만 바뀐다.
 *      - 무기: 무기 칸이 1·3·5단계에 닿을 때 외형이 바뀐다 (1장 끝 도란의 검 이벤트로 1단계 진화 무료 부여).
 *      - 방어구(머리·몸·장갑·신발): 네 부위 승급 단계의 최솟값(세트 단계)이 오를 때마다 세트 보너스가 오르고,
 *        세트 단계가 1·3·5에 닿을 때만 방어구 외형(색)이 바뀐다. 2·4단계 외형은 그 아래 단계와 같다.
 * - 장신구 2칸(accessory1·accessory2): 퀘스트 유품·상점 장신구를 기존처럼 자유롭게 교체 착용한다.
 * Phaser를 쓰지 않아 tools/equipment.test.mjs가 직접 불러 검사한다.
 */

export type EnhanceSlotId = 'weapon' | 'head' | 'body' | 'hands' | 'feet';
export type ArmorSlotId = 'head' | 'body' | 'hands' | 'feet';
export type AccessorySlotId = 'accessory1' | 'accessory2';
export type SlotId = EnhanceSlotId | AccessorySlotId;

export const ENHANCE_SLOT_IDS: EnhanceSlotId[] = ['weapon', 'head', 'body', 'hands', 'feet'];
export const ARMOR_SLOT_IDS: ArmorSlotId[] = ['head', 'body', 'hands', 'feet'];
export const ACCESSORY_SLOT_IDS: AccessorySlotId[] = ['accessory1', 'accessory2'];
export const SLOT_IDS: SlotId[] = [...ENHANCE_SLOT_IDS, ...ACCESSORY_SLOT_IDS];

export type GearKind = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'accessory';

export const SLOT_INFO: Record<SlotId, { name: string; kind: GearKind; enhanceable: boolean; description: string }> = {
  weapon: { name: '무기', kind: 'weapon', enhanceable: true, description: '공격력(힘)을 높이는 주 무기 칸. 1·3·5단계로 승급하면 검 외형이 진화한다.' },
  head: { name: '머리', kind: 'head', enhanceable: true, description: '방어력과 체력을 높이는 머리 칸. 방어구 4부위를 모두 1·3·5단계로 맞추면 방어구 외형이 진화한다.' },
  body: { name: '몸', kind: 'body', enhanceable: true, description: '방어력과 체력을 높이는 몸통 칸. 방어구 4부위를 모두 1·3·5단계로 맞추면 방어구 외형이 진화한다.' },
  hands: { name: '장갑', kind: 'hands', enhanceable: true, description: '힘과 민첩을 높이는 장갑 칸. 방어구 4부위를 모두 1·3·5단계로 맞추면 방어구 외형이 진화한다.' },
  feet: { name: '신발', kind: 'feet', enhanceable: true, description: '민첩과 방어력을 높이는 신발 칸. 방어구 4부위를 모두 1·3·5단계로 맞추면 방어구 외형이 진화한다.' },
  accessory1: { name: '장신구 1', kind: 'accessory', enhanceable: false, description: '유품·부적 등 장신구를 자유롭게 끼고 뺄 수 있는 칸.' },
  accessory2: { name: '장신구 2', kind: 'accessory', enhanceable: false, description: '유품·부적 등 장신구를 자유롭게 끼고 뺄 수 있는 칸.' },
};

export function isEnhanceSlot(slot: SlotId): slot is EnhanceSlotId {
  return SLOT_INFO[slot].enhanceable;
}

export function isArmorSlot(slot: SlotId): slot is ArmorSlotId {
  return slot === 'head' || slot === 'body' || slot === 'hands' || slot === 'feet';
}

/** 승급(진화) 최대 단계: 0(기본) ~ 5(5단계 진화). 장이나 칸에 따른 상한은 없고, 재료와 골드가 있으면 오른다(사용자 결정). */
export const MAX_RANK = 5;

export interface PromotionStageDef {
  rank: number;
  label: string;
}

export const PROMOTION_STAGES: readonly PromotionStageDef[] = [
  { rank: 0, label: '기본' },
  { rank: 1, label: '1단계 진화' },
  { rank: 2, label: '2단계 진화' },
  { rank: 3, label: '3단계 진화' },
  { rank: 4, label: '4단계 진화' },
  { rank: 5, label: '5단계 진화' },
];

export function sanitizeEnhanceLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.floor(level));
}

export function clampRank(rank: number): number {
  if (!Number.isFinite(rank)) return 0;
  return Math.max(0, Math.min(MAX_RANK, Math.floor(rank)));
}

export function rankLabel(rank: number): string {
  return PROMOTION_STAGES[clampRank(rank)].label;
}

/** 외형이 바뀌는 승급 단계. 그 사이 단계(2·4)는 바로 아래 외형을 그대로 쓴다. */
export const APPEARANCE_RANKS = [1, 3, 5] as const;

/** 승급 단계가 보여 줄 외형 단계: 0(기본), 1, 3, 5 중 그 단계 이하로 가장 높은 것. */
export function appearanceStage(rank: number): number {
  const r = clampRank(rank);
  return APPEARANCE_RANKS.filter((stage) => stage <= r).at(-1) ?? 0;
}

/** rank보다 높은 다음 외형 단계. 마지막 외형이면 null */
export function nextAppearanceRank(rank: number): number | null {
  const r = clampRank(rank);
  return APPEARANCE_RANKS.find((stage) => stage > r) ?? null;
}

/** 단계별 무기 외형 이름 (1·3·5단계에서 외형이 바뀐다). */
export function weaponAppearanceName(rank: number): string {
  return ({ 0: '나무검', 1: '도란의 검', 3: '벼린 강철검', 5: '성광의 검' } as Record<number, string>)[appearanceStage(rank)] ?? '나무검';
}

/** 단계별 방어구 세트 외형 이름 (1·3·5단계에서 외형이 바뀐다). */
export function armorAppearanceName(setRank: number): string | undefined {
  return ({ 1: '수련 가죽갑', 3: '비늘 철갑', 5: '성광의 갑주' } as Record<number, string>)[appearanceStage(setRank)];
}

/** 무기 외형 설명 (예: "2단계 진화 (도란의 검)", "3단계 진화 (벼린 강철검)"). */
export function weaponAppearanceLabel(rank: number): string {
  return `${rankLabel(rank)} (${weaponAppearanceName(rank)})`;
}

/** 방어구 세트 설명 (예: "기본", "3단계 진화 (비늘 철갑)"). */
export function armorAppearanceLabel(setRank: number): string {
  const s = clampRank(setRank);
  if (s === 0) return '기본';
  return `${rankLabel(s)} (${armorAppearanceName(s) ?? `외형 ${appearanceStage(s)}단계`})`;
}

/** 장비 창·대장간에 표시할 칸 제목 (예: "무기 +3 · 1단계 진화"). */
export function slotDisplayName(slot: EnhanceSlotId, enhance: number, rank: number): string {
  return `${SLOT_INFO[slot].name} +${sanitizeEnhanceLevel(enhance)} · ${rankLabel(rank)}`;
}

/**
 * 각 강화 칸의 표시 아이콘 ID.
 * - 무기: 무기 승급 단계(rank)에만 반응(강화로는 바뀌지 않는다).
 * - 몸: 방어구 4부위 일치 승급 단계(armorStage)에만 반응.
 * 전용 아이콘이 있는 단계부터 새 그림을 쓴다.
 */
export function slotIconId(slot: EnhanceSlotId, rank: number, armorSet = 0): string {
  const r = appearanceStage(rank);
  if (slot === 'weapon') {
    if (r === 5) return 'radiant-sword';
    return r === 0 ? 'wooden-sword' : r === 1 ? 'iron-sword' : 'tempered-sword';
  }
  if (slot === 'body') {
    const stage = appearanceStage(armorSet);
    if (stage === 5) return 'radiant-armor';
    return stage === 0 ? 'worn-tunic' : stage === 1 ? 'leather-armor' : 'scale-armor';
  }
  if (slot === 'head') return r >= 3 ? 'bronze-helm' : 'cloth-hood';
  if (slot === 'hands') return r >= 1 ? 'bronze-bracers' : 'leather-gloves';
  return r >= 3 ? 'heron-feather-boots' : 'light-boots';
}

/**
 * 강화(+1당 능력치 +1, 상한 없음)와 승급(단계당 큰 능력치 도약)을 합산한 칸 능력치.
 * - 무기: 기본 STR +1, 강화 +1당 STR +1. 승급은 능력치 대신 최종 공격력 배율(gearScales)을 준다.
 * - 몸: 기본 DEF +1, 유효치(강화 + 승급×4)로 DEF/VIT 배분
 * - 머리·장갑·신발: 유효치(강화 + 승급×3)로 주·보조 능력치 배분
 */
export function slotStats(slot: EnhanceSlotId, enhance: number, rank: number): Partial<StatBlock> {
  const lv = sanitizeEnhanceLevel(enhance);
  const rk = clampRank(rank);
  if (slot === 'weapon') return { str: 1 + lv };
  if (slot === 'body') {
    const power = lv + rk * 4;
    const vit = Math.floor((power * 4) / 10);
    const def = 1 + (power - vit);
    return vit > 0 ? { def, vit } : { def };
  }
  const power = lv + rk * 3;
  if (power === 0) return {};
  if (slot === 'head') {
    const vit = Math.floor(power / 2);
    const def = power - vit;
    return vit > 0 ? { def, vit } : { def };
  }
  if (slot === 'hands') {
    const dex = Math.floor(power / 2);
    const str = power - dex;
    return dex > 0 ? { str, dex } : { str };
  }
  const def = Math.floor((power * 3) / 10);
  const dex = power - def;
  return def > 0 ? { dex, def } : { dex };
}

/** 대장간·상점 구분: 로웬 도란, 물안개 나루 마르타, 하얀 샘 순례 공방, 그라벤 종탑 대장간(강화·승급 가능), 페른의 수레(장신구 전용) */
export type GearShopId = 'doran' | 'fern' | 'marta' | 'white-spring' | 'graben';

/** 이 상점이 대장간(강화·승급 가능)인지 */
export function canSmithyWork(shop: GearShopId): boolean {
  return shop === 'doran' || shop === 'marta' || shop === 'white-spring' || shop === 'graben';
}

/**
 * 강화 비용(골드만 필요, 강화 상한 없음).
 * 강화 단계가 높아질수록 비용이 가파르게 늘어나며(2차 곡선), 모든 단계에서 cost(lv+1) > cost(lv)를 보장한다.
 */
export function enhanceCost(slot: EnhanceSlotId, currentLevel: number): number {
  const lv = sanitizeEnhanceLevel(currentLevel);
  const raw = 40 + lv * 25 + lv * lv * 10;
  const weighted = slot === 'weapon' ? raw * 1.15 : raw;
  return Math.round(weighted / 10) * 10;
}

export interface MaterialNeed {
  id: ItemId;
  count: number;
}

export interface PromotionRecipe {
  targetRank: number;
  gold: number;
  materials: readonly MaterialNeed[];
}

/** 단계별 승급 골드 (0 → 1, 1 → 2, … 4 → 5) */
const PROMOTION_GOLD: ReadonlyArray<{ weaponGold: number; armorGold: number }> = [
  { weaponGold: 200, armorGold: 150 },
  { weaponGold: 500, armorGold: 380 },
  { weaponGold: 1100, armorGold: 850 },
  { weaponGold: 2200, armorGold: 1700 },
  { weaponGold: 4000, armorGold: 3200 },
];

/**
 * 부위마다 다른 승급 재료: 무기는 철광석 조각, 투구·갑옷은 청동 주괴, 장갑·신발은 무두질한 가죽.
 * 어느 단계든 그 재료 1개씩이고, 3단계부터는 공명 광석 1개를 더 넣는다.
 */
export const SLOT_MATERIAL: Record<EnhanceSlotId, ItemId> = {
  weapon: 'iron-shard',
  head: 'bronze-ingot',
  body: 'bronze-ingot',
  hands: 'tanned-leather',
  feet: 'tanned-leather',
};

/** 이 단계부터 공명 광석이 든다 */
export const RESONANCE_ORE_FROM_RANK = 3;

/** 현재 승급 단계에서 다음 단계로 승급할 때 필요한 골드와 재료. 최대 승급(5단계)이면 null. */
export function promotionRecipe(slot: EnhanceSlotId, currentRank: number): PromotionRecipe | null {
  const rk = clampRank(currentRank);
  if (rk >= MAX_RANK) return null;
  const row = PROMOTION_GOLD[rk];
  const targetRank = rk + 1;
  const materials: MaterialNeed[] = [{ id: SLOT_MATERIAL[slot], count: 1 }];
  if (targetRank >= RESONANCE_ORE_FROM_RANK) materials.push({ id: 'resonance-ore', count: 1 });
  return {
    targetRank,
    gold: slot === 'weapon' ? row.weaponGold : row.armorGold,
    materials,
  };
}

/** 골드와 재료가 모두 충분하고 아직 최대 단계가 아닌지 확인한다. */
export function canAffordPromotion(inv: Inventory, slot: EnhanceSlotId, currentRank: number): boolean {
  const recipe = promotionRecipe(slot, currentRank);
  if (!recipe || inv.gold < recipe.gold) return false;
  return recipe.materials.every((m) => countOf(inv, m.id) >= m.count);
}

// ---------------------------------------------------------------- 장신구 (교체형 유품·부적)

export type GearId =
  | 'clover-charm'
  | 'blue-bead'
  | 'wildflower-bracelet'
  | 'bronze-bell-earring'
  | 'reed-knot-bracelet'
  | 'finn-kite-charm'
  // 1장 마음속 수련: 처음 셋을 은패 이상으로 마치면 루안이 매어 주는 띠 (story/mindTraining.ts)
  | 'trainee-sash'
  // 2장 서브 6: 마르타가 사당 종을 붓고 남은 청동으로 만들어 준 반지
  | 'bronze-ring'
  // 3장 서브 "카야의 덫": 카야가 활 끝에 매어 두었던 사냥꾼 표식
  | 'kaya-feather'
  // 4장 메인 1 「행렬의 뒤」: 브람을 결투에서 이기면 건네는 옛 용병단 표식 (docs/story-chapter4.md)
  | 'mercenary-crest'
  // 5장 하얀 샘 성읍 순례 용품점 장신구
  | 'white-lily-rosary'
  | 'pilgrim-lily-brooch'
  // 6장 서브 「돌아온 제자의 검」: 루안이 젊을 때부터 매던 손목끈
  | 'mentor-wrist-cord'
  // 7장 서브 「도란의 새 벼림」: 도란이 유적의 쇠로 말아 준 반지
  | 'ruins-iron-ring'
  // 10장 서브 「주인 잃은 짐」: 연기 속에서 길을 알려 준 방울
  | 'singed-bell'
  // 12장 「벽 안쪽의 하루」: 종탑 대장간 장신구, 피오 겨루기 유품, 현상금 게시판 완수 휘장
  | 'graben-wall-seal' | 'pio-wood-charm' | 'graben-bounty-badge'
  // 13장: 돌탑 내기에서 받은 다림추, 고갯길 절벽 속 굴에서 찾은 목걸이
  | 'mason-plumb' | 'ice-bead-necklace'
  // 14장 서브 「봉한 꾸러미」: 라젠이 심부름 값으로 준 매듭
  | 'untied-knot'
  // 15장 서브 「휜 거울」: 셋째 거울에서 떨어져 나온 조각
  | 'sunlit-shard'
  | 'yoke-ring'
  // 메트로배니아 숨은 구역 고유 장신구 (팔 수 없다)
  | 'stream-pebble-charm' | 'old-ferry-seal' | 'void-iron-ring'
  | 'origin-echo-pendant' | 'twin-seal-band'
  | 'hourglass-charm' | 'stasis-crest'
  // 별채 길드 터 전용 장신구 (팔 수 없다)
  | 'guild-bronze-crest' | 'guild-mason-signet' | 'guild-captain-seal';

export interface GearPassive {
  /** 캐릭터 창·상점에 표시할 한 줄 설명 */
  readonly label: string;
  /** 발도 반격 피해 추가 비율 (예: 0.15 = +15%) */
  readonly riposteDamageBonus?: number;
  /** 태세 붕괴(기절) 적 추가 피해 비율 (예: 0.2 = +20%) */
  readonly staggerDamageBonus?: number;
  /** 저스트 회피 감속 연장 (ms) */
  readonly justDodgeSlowBonusMs?: number;
  /** 내상 회복(랠리·자연 회복) 효율 추가 비율 (예: 0.35 = +35%) */
  readonly rallyRecoverBonus?: number;
  /** 패링 시 공명 충전 추가 조각 */
  readonly resonanceGainBonus?: number;
  /** 회복 물약 한 모금 회복량 추가 (+HP) */
  readonly flaskHealBonus?: number;
  /** 정밀 패링 판정 창 연장 (ms) */
  readonly parryWindowBonusMs?: number;
}

export interface AggregatedPassives {
  readonly riposteDamageBonus: number;
  readonly staggerDamageBonus: number;
  readonly justDodgeSlowBonusMs: number;
  readonly rallyRecoverBonus: number;
  readonly resonanceGainBonus: number;
  readonly flaskHealBonus: number;
  readonly parryWindowBonusMs: number;
}

export const NO_PASSIVES: AggregatedPassives = {
  riposteDamageBonus: 0,
  staggerDamageBonus: 0,
  justDodgeSlowBonusMs: 0,
  rallyRecoverBonus: 0,
  resonanceGainBonus: 0,
  flaskHealBonus: 0,
  parryWindowBonusMs: 0,
};

export interface GearDef {
  id: GearId;
  name: string;
  description: string;
  kind: 'accessory';
  stats: Partial<StatBlock>;
  /** 장신구 고유 패시브 (착용 시 전투·회복에 반영) */
  passive?: GearPassive;
  /** 살 때 값. 없으면 상점에서 팔지 않는다(퀘스트 유품 등). */
  price?: number;
  /** 파는 곳. 없으면 도란의 대장간 */
  shop?: GearShopId;
  /** 팔 때 값. 0이면 팔 수 없는 기념품 */
  sellPrice: number;
}

export const GEAR: Record<GearId, GearDef> = {
  'clover-charm': { id: 'clover-charm', name: '네잎 부적', description: '발걸음을 가볍게 하고 급소를 노리게 해 주는 작은 부적.', kind: 'accessory', stats: { dex: 3 }, passive: { label: '정밀 패링 여유 +10ms', parryWindowBonusMs: 10 }, price: 150, sellPrice: 60 },
  'blue-bead': { id: 'blue-bead', name: '푸른 구슬 목걸이', description: '몸을 단단히 지켜 주는 푸른 구슬 목걸이.', kind: 'accessory', stats: { def: 2, vit: 2 }, passive: { label: '물약 회복량 +10 HP', flaskHealBonus: 10 }, price: 150, sellPrice: 60 },
  // 1장 서브 퀘스트 "축제 장식용 들꽃" 보상: 리네아가 엮어 준 약속의 팔찌라 상점에 팔 수 없다.
  'wildflower-bracelet': { id: 'wildflower-bracelet', name: '리네아의 들꽃 팔찌', description: '리네아가 하늘색 들꽃으로 엮어 준 팔찌. 손목에 차면 마음이 놓인다.', kind: 'accessory', stats: { vit: 2 }, passive: { label: '내상 회복 효율 +20%', rallyRecoverBonus: 0.2 }, sellPrice: 0 },
  'trainee-sash': { id: 'trainee-sash', name: '수련생의 띠', description: '루안이 처음 가르친 제자에게 매어 주던 낡은 띠. 매듭이 단단해 쉽게 풀리지 않는다.', kind: 'accessory', stats: { str: 2 }, passive: { label: '발도 반격 피해 +10%', riposteDamageBonus: 0.1 }, sellPrice: 0 },
  // 2장 물안개 나루 마르타의 대장간: 종을 부었던 집안의 청동 장신구
  'bronze-bell-earring': { id: 'bronze-bell-earring', name: '청동 방울 귀걸이', description: '울리지 않게 속을 막은 작은 청동 방울. 손놀림과 일격이 날카로워진다.', kind: 'accessory', stats: { str: 3, dex: 3 }, passive: { label: '패링 공명 충전 +1조각', resonanceGainBonus: 1 }, price: 300, sellPrice: 115, shop: 'marta' },
  // 2장 페른의 수레: 길 떠나는 사람의 장신구
  'reed-knot-bracelet': { id: 'reed-knot-bracelet', name: '갈대 매듭 팔찌', description: '물가 사람들이 무사히 돌아오라고 엮는 갈대 매듭 팔찌.', kind: 'accessory', stats: { vit: 3, dex: 3 }, passive: { label: '내상 회복 효율 +20%', rallyRecoverBonus: 0.2 }, price: 300, sellPrice: 115, shop: 'fern' },
  // 2장 서브 퀘스트 "다시 나는 연" 보상: 핀의 연 꼬리 천으로 만든 부적이라 팔 수 없다. 행운(급소·회피)은 민첩으로 준다.
  'finn-kite-charm': { id: 'finn-kite-charm', name: '핀의 행운 부적', description: '핀의 빨간 연 꼬리 천을 접어 만든 작은 부적. 몸이 가벼워지고 운이 따른다.', kind: 'accessory', stats: { dex: 4 }, passive: { label: '저스트 회피 감속 +0.1초', justDodgeSlowBonusMs: 100 }, sellPrice: 0 },
  // 3장 서브 "카야의 덫" 보상: 사냥꾼의 표식이라 팔 수 없다. 숲길을 잃지 않는 발걸음은 민첩으로 준다.
  'kaya-feather': { id: 'kaya-feather', name: '카야의 깃털 장신구', description: '카야가 활 끝에 매어 두었던 깃털 장식. 이걸 단 사람은 숲에서 길을 잃지 않는다고 한다. 발걸음이 가벼워진다.', kind: 'accessory', stats: { dex: 5 }, passive: { label: '저스트 회피 감속 +0.12초', justDodgeSlowBonusMs: 120 }, sellPrice: 0 },
  // 4장: 브람을 이기면 받는 표식. 팔 수 없다. 용병의 칼(힘)과 버티는 몸(방어·체력)을 준다.
  'mercenary-crest': { id: 'mercenary-crest', name: '녹슨 용병단 표식', description: '브람과 옛 동료들이 함께 달았던 용병단의 표식. 녹이 슬어 문양이 반쯤 지워졌다.', kind: 'accessory', stats: { str: 6, def: 5, vit: 4 }, passive: { label: '태세 붕괴 피해 +14%', staggerDamageBonus: 0.14 }, sellPrice: 0 },
  'bronze-ring': { id: 'bronze-ring', name: '청동 반지', description: '마르타가 집안에 전해 내려온 사당 종의 남은 청동으로 두드려 만든 반지. 안쪽에 물결무늬가 새겨져 있다. 몸이 단단해진다.', kind: 'accessory', stats: { vit: 3, def: 3 }, passive: { label: '물약 회복량 +12 HP', flaskHealBonus: 12 }, sellPrice: 0 },
  // 5장 하얀 샘 성읍 순례 용품점 장신구
  'white-lily-rosary': { id: 'white-lily-rosary', name: '백합 묵주', description: '하얀 샘 성읍 순례자들이 품에 지니는 하얀 나무 묵주. 묵직한 온기가 몸을 지켜 준다.', kind: 'accessory', stats: { vit: 5, def: 4 }, passive: { label: '내상 회복 효율 +25%', rallyRecoverBonus: 0.25 }, price: 550, sellPrice: 210, shop: 'white-spring' },
  'pilgrim-lily-brooch': { id: 'pilgrim-lily-brooch', name: '순례자의 백합 브로치', description: '백합 꽃잎을 새긴 은빛 순례 브로치. 먼 길을 버텨 내는 발걸음과 손끝을 날카롭게 다듬어 준다.', kind: 'accessory', stats: { str: 5, dex: 5 }, passive: { label: '패링 공명 충전 +1조각', resonanceGainBonus: 1 }, price: 550, sellPrice: 210, shop: 'white-spring' },
  // 6장: 스승을 이긴 제자가 받는 손목끈. 팔 수 없다. 칼을 놓치지 않는 손(힘)과 끝까지 기다리는 눈(민첩)을 준다.
  'mentor-wrist-cord': { id: 'mentor-wrist-cord', name: '스승의 손목끈', description: '루안이 젊을 때부터 매던 낡은 가죽 손목끈. 지친 날에도 손에서 칼이 떨어지지 않게 붙잡아 준다.', kind: 'accessory', stats: { str: 6, dex: 6 }, passive: { label: '발도 반격 피해 +15%', riposteDamageBonus: 0.15 }, sellPrice: 0 },
  // 7장: 녹슬지 않는 유적의 쇠. 팔 수 없다. 버티는 몸(방어)과 조금의 힘을 준다.
  'ruins-iron-ring': { id: 'ruins-iron-ring', name: '유적의 철반지', description: '천 년을 녹슬지 않고 버틴 유적의 쇠를 도란이 가늘게 말아 만든 반지. 손끝까지 묵직하고 단단해진다.', kind: 'accessory', stats: { def: 7, str: 4 }, passive: { label: '정밀 패링 여유 +15ms', parryWindowBonusMs: 15 }, sellPrice: 0 },
  // 10장: 불길 속에서도 소리가 맑은 방울. 팔 수 없다. 버티는 몸(방어)과 가벼운 발(민첩)을 준다.
  'singed-bell': { id: 'singed-bell', name: '그을린 방울', description: '연기 속에서 할머니가 흔들던 작은 방울. 겉은 까맣게 그을렸는데 소리는 맑다. 길을 잃은 쪽도, 찾는 쪽도 듣는다.', kind: 'accessory', stats: { def: 7, dex: 5 }, passive: { label: '정밀 패링 여유 +15ms', parryWindowBonusMs: 15 }, sellPrice: 0 },
  // 12장: 그라벤 종탑 대장간 장신구, 피오의 목검 부적, 현상금 게시판 완수 휘장
  'graben-wall-seal': { id: 'graben-wall-seal', name: '그라벤 성벽 인장', description: '그라벤 대장장이가 성벽 문양을 작게 본떠 두드린 쇠 인장. 몸이 흔들리지 않게 받쳐 준다.', kind: 'accessory', stats: { def: 6, vit: 5 }, passive: { label: '물약 회복량 +18 HP', flaskHealBonus: 18 }, price: 720, sellPrice: 260, shop: 'graben' },
  'pio-wood-charm': { id: 'pio-wood-charm', name: '피오의 목검 부적', description: '겨루기 뒤 피오가 깎아 건넨 손가락만 한 작은 목검 부적. 받아 내는 손목이 가벼워진다.', kind: 'accessory', stats: { dex: 6, def: 4 }, passive: { label: '정밀 패링 여유 +18ms', parryWindowBonusMs: 18 }, sellPrice: 0 },
  'graben-bounty-badge': { id: 'graben-bounty-badge', name: '그라벤 현상금 휘장', description: '여섯 현상금 의뢰를 모두 끝낸 이에게 시민들이 모아 준 놋쇠 휘장. 어떤 길에서도 흔들리지 않는다.', kind: 'accessory', stats: { str: 7, dex: 7, vit: 5 }, passive: { label: '태세 붕괴 피해 +20%', staggerDamageBonus: 0.2 }, sellPrice: 0 },
  // 13장: 팔 수 없다. 다림추는 버티는 몸과 힘을, 얼음 구슬은 가벼운 발과 체력을 준다.
  'mason-plumb': { id: 'mason-plumb', name: '석공의 다림추', description: '늙은 석공이 평생 쓴 작은 쇠 추. 실에 매달면 늘 똑바로 아래를 가리킨다. 지금 똑바로 서 있는지 모르겠을 때 보라고 했다.', kind: 'accessory', stats: { str: 7, def: 6 }, passive: { label: '태세 붕괴 피해 +15%', staggerDamageBonus: 0.15 }, sellPrice: 0 },
  'ice-bead-necklace': { id: 'ice-bead-necklace', name: '얼음 구슬 목걸이', description: '고갯길 절벽 속 굴에서 찾은 구슬 목걸이. 여름에도 녹지 않고, 쥐고 있으면 숨이 고르게 가라앉는다.', kind: 'accessory', stats: { dex: 7, vit: 5 }, passive: { label: '내상 회복 효율 +35%', rallyRecoverBonus: 0.35 }, sellPrice: 0 },
  // 14장: 팔 수 없다. 서두르지 않는 손끝(민첩)과 봉한 것을 봉한 채로 두는 버팀(방어)을 준다.
  'untied-knot': { id: 'untied-knot', name: '안 푼 매듭', description: '라젠이 묶은 작은 가죽 매듭. 아직 아무도 풀지 못했다고 한다. 궁금해도 풀지 않는 사람에게만 어울린다.', kind: 'accessory', stats: { dex: 8, def: 6 }, passive: { label: '정밀 패링 여유 +20ms', parryWindowBonusMs: 20 }, sellPrice: 0 },
  // 15장: 팔 수 없다. 멀리까지 닿는 볕(힘)과 휘어도 다시 펴지는 버팀(체력)을 준다.
  'sunlit-shard': { id: 'sunlit-shard', name: '볕이 드는 조각', description: '휜 거울에서 떨어져 나온 유리 조각에 요른이 테를 둘러 주었다. 볕이 없는 데서도 조금 빛난다.', kind: 'accessory', stats: { str: 8, vit: 7 }, passive: { label: '패링 공명 충전 +1조각', resonanceGainBonus: 1 }, sellPrice: 0 },
  // 16장: 팔 수 없다.
  'yoke-ring': { id: 'yoke-ring', name: '물지게 고리', description: '한나가 물지게에서 남은 쇠고리를 다듬어 준 것. 무거운 것을 지고 비탈을 오를 때 어깨가 덜 흔들린다.', kind: 'accessory', stats: { vit: 8, def: 7 }, passive: { label: '내상 회복 효율 +20%', rallyRecoverBonus: 0.2 }, sellPrice: 0 },
  // 숨은 구역 고유 장신구 (능력 잠금 구역에서만 획득, 팔 수 없다)
  'stream-pebble-charm': { id: 'stream-pebble-charm', name: '급류 조약돌 부적', description: '동쪽 개울가 급류 너머 섬에서 주운 매끈한 조약돌 부적. 거센 물살을 버텨 낸 듯 발걸음이 가벼워진다.', kind: 'accessory', stats: { dex: 8, vit: 6 }, passive: { label: '저스트 회피 감속 +0.15초', justDodgeSlowBonusMs: 150 }, sellPrice: 0 },
  'old-ferry-seal': { id: 'old-ferry-seal', name: '옛 나루 인장', description: '강가 길 끊어진 다리 너머 창고에서 찾은 청동 인장. 낡았지만 무게감이 손끝에 착 감긴다.', kind: 'accessory', stats: { str: 8, dex: 6 }, passive: { label: '정밀 패링 여유 +15ms', parryWindowBonusMs: 15 }, sellPrice: 0 },
  'void-iron-ring': { id: 'void-iron-ring', name: '허무의 검은 반지', description: '서쪽 숲길 깊은 결계 너머에서 얻은 검붉은 쇠반지. 차갑지만 쥐고 있으면 흔들림이 사라진다.', kind: 'accessory', stats: { str: 10, dex: 8, def: 6 }, passive: { label: '태세 붕괴 피해 +18%', staggerDamageBonus: 0.18 }, sellPrice: 0 },
  'origin-echo-pendant': { id: 'origin-echo-pendant', name: '근원의 울림 펜던트', description: '눈보라 고개의 이중 봉인실에 잠들어 있던 맑고 깊은 펜던트. 두 울림이 고르게 맞물려 몸놀림을 깨운다.', kind: 'accessory', stats: { str: 11, dex: 11, vit: 8 }, passive: { label: '패링 공명 충전 +2조각', resonanceGainBonus: 2 }, sellPrice: 0 },
  'twin-seal-band': { id: 'twin-seal-band', name: '이중 봉인 팔찌', description: '바위 고원 절벽 속 단련실에서 거둔 팔찌. 밝은 고리와 어두운 고리가 엮여 굳건한 버팀을 준다.', kind: 'accessory', stats: { str: 12, def: 10, vit: 10 }, passive: { label: '물약 회복량 +25 HP', flaskHealBonus: 25 }, sellPrice: 0 },
  'hourglass-charm': { id: 'hourglass-charm', name: '모래시계 부적', description: '버들밭 시간봉인 석실에서 찾은 작은 유리 모래시계. 모래가 아주 천천히 떨어져 찰나의 틈을 읽게 해 준다.', kind: 'accessory', stats: { str: 10, dex: 13, vit: 8 }, passive: { label: '저스트 회피 감속 +0.2초', justDodgeSlowBonusMs: 200 }, sellPrice: 0 },
  'stasis-crest': { id: 'stasis-crest', name: '정지된 찰나의 문장', description: '고대 시간 무기고를 지키던 수호자 너머에서 얻은 청은 문장. 흔들림 없는 호흡과 날카로운 반격을 이끌어 낸다.', kind: 'accessory', stats: { str: 14, dex: 13, def: 10, vit: 10 }, passive: { label: '발도 반격 피해 +18%', riposteDamageBonus: 0.18 }, sellPrice: 0 },
  // 별채 길드 터 전용 장신구 (팔 수 없다)
  'guild-bronze-crest': { id: 'guild-bronze-crest', name: '길드 동빛 문장', description: '단원들과 함께 첫 늑대 무리를 쫓아낸 증표. 굳센 방패처럼 태세 붕괴를 노리게 돕는다.', kind: 'accessory', stats: { str: 6, def: 6, vit: 5 }, passive: { label: '태세 붕괴 피해 +15%', staggerDamageBonus: 0.15 }, sellPrice: 0 },
  'guild-mason-signet': { id: 'guild-mason-signet', name: '별채 석공의 인장', description: '유적 석상을 함께 쓰러뜨린 기념 인장. 다친 숨을 고르는 데 든든한 온기가 밴다.', kind: 'accessory', stats: { def: 9, vit: 8 }, passive: { label: '내상 회복 효율 +25%', rallyRecoverBonus: 0.25 }, sellPrice: 0 },
  'guild-captain-seal': { id: 'guild-captain-seal', name: '길드 대장의 인장', description: '별채 길드 최상급 토벌을 마친 이의 인장. 단원들의 믿음이 깃들어 칼끝이 흔들리지 않는다.', kind: 'accessory', stats: { str: 10, dex: 9, def: 8, vit: 8 }, passive: { label: '정밀 패링 여유 +20ms', parryWindowBonusMs: 20 }, sellPrice: 0 },
};

/** 착용 중인 장신구 2칸의 고유 패시브를 모두 합산한다. */
export function gearPassives(gear: Gear): AggregatedPassives {
  let riposteDamageBonus = 0;
  let staggerDamageBonus = 0;
  let justDodgeSlowBonusMs = 0;
  let rallyRecoverBonus = 0;
  let resonanceGainBonus = 0;
  let flaskHealBonus = 0;
  let parryWindowBonusMs = 0;
  for (const slot of ACCESSORY_SLOT_IDS) {
    const id = gear.equipped[slot];
    const p = id ? GEAR[id]?.passive : undefined;
    if (!p) continue;
    riposteDamageBonus += p.riposteDamageBonus ?? 0;
    staggerDamageBonus += p.staggerDamageBonus ?? 0;
    justDodgeSlowBonusMs += p.justDodgeSlowBonusMs ?? 0;
    rallyRecoverBonus += p.rallyRecoverBonus ?? 0;
    resonanceGainBonus += p.resonanceGainBonus ?? 0;
    flaskHealBonus += p.flaskHealBonus ?? 0;
    parryWindowBonusMs += p.parryWindowBonusMs ?? 0;
  }
  return {
    riposteDamageBonus: Math.round(riposteDamageBonus * 1000) / 1000,
    staggerDamageBonus: Math.round(staggerDamageBonus * 1000) / 1000,
    justDodgeSlowBonusMs: Math.min(400, justDodgeSlowBonusMs),
    rallyRecoverBonus: Math.round(rallyRecoverBonus * 1000) / 1000,
    resonanceGainBonus,
    flaskHealBonus,
    parryWindowBonusMs: Math.min(45, parryWindowBonusMs),
  };
}
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export const MAX_GEAR_STACK = 9;

export type SlotLevels = Record<EnhanceSlotId, number>;

export interface Gear {
  /** 기본 5칸의 강화 단계 (+0, +1, ... 제한 없음 · 능력치만 상승) */
  enhance: SlotLevels;
  /** 기본 5칸의 승급 단계 (0~5 · 승급 보너스, 외형은 1·3·5단계에서 진화) */
  rank: SlotLevels;
  /** 가방에 있는(끼지 않은) 장신구 개수 */
  bag: Partial<Record<GearId, number>>;
  /** 장신구 2칸에 착용 중인 장신구 */
  equipped: Partial<Record<AccessorySlotId, GearId>>;
}

export function zeroSlotLevels(): SlotLevels {
  return { weapon: 0, head: 0, body: 0, hands: 0, feet: 0 };
}

/** 처음 상태: 모든 칸 강화 +0·승급 0(기본 보너스 무기 STR+1·몸 DEF+1), 장신구 비어 있음. */
export function startingGear(): Gear {
  return { enhance: zeroSlotLevels(), rank: zeroSlotLevels(), bag: {}, equipped: {} };
}

/**
 * 방어구 세트 단계: 머리·몸·장갑·신발 네 부위 승급 단계의 최솟값.
 * 전부 1 이상이면 1단계, 전부 2 이상이면 2단계 식으로 네 부위가 모두 맞춰질 때만 오르며, 세트 보너스(받는 피해 감소)를 정한다.
 */
export function armorSetRank(gear: Gear): number {
  return clampRank(Math.min(...ARMOR_SLOT_IDS.map((slot) => clampRank(gear.rank[slot]))));
}

/** 방어구 외형 단계: 세트 단계가 1·3·5에 닿을 때만 오른다 (0, 1, 3, 5). */
export function armorAppearanceStage(gear: Gear): number {
  return appearanceStage(armorSetRank(gear));
}

export interface ArmorPromotionStatus {
  stage: number;
  nextStage: number | null;
  readyCount: number;
  total: number;
  missing: ArmorSlotId[];
}

export function armorPromotionStatus(gear: Gear): ArmorPromotionStatus {
  const stage = armorSetRank(gear);
  if (stage >= MAX_RANK) {
    return { stage, nextStage: null, readyCount: ARMOR_SLOT_IDS.length, total: ARMOR_SLOT_IDS.length, missing: [] };
  }
  const nextStage = stage + 1;
  const missing = ARMOR_SLOT_IDS.filter((slot) => clampRank(gear.rank[slot]) < nextStage);
  return { stage, nextStage, readyCount: ARMOR_SLOT_IDS.length - missing.length, total: ARMOR_SLOT_IDS.length, missing };
}

export interface EnhanceResult {
  inventory: Inventory;
  gear: Gear;
  slot: EnhanceSlotId;
  level: number;
  cost: number;
}

/**
 * 대장간 강화: 골드만 소모해 지정 칸을 +1 강화한다(상한 없음, 외형 변화 없음).
 */
export function enhanceSlot(inv: Inventory, gear: Gear, slot: EnhanceSlotId, shop: GearShopId = 'doran'): EnhanceResult | null {
  if (!canSmithyWork(shop)) return null;
  const current = sanitizeEnhanceLevel(gear.enhance[slot]);
  const cost = enhanceCost(slot, current);
  if (inv.gold < cost) return null;
  const level = current + 1;
  return {
    inventory: { ...inv, gold: inv.gold - cost },
    gear: { ...gear, enhance: { ...gear.enhance, [slot]: level } },
    slot,
    level,
    cost,
  };
}

export interface PromoteResult {
  inventory: Inventory;
  gear: Gear;
  slot: EnhanceSlotId;
  rank: number;
  gold: number;
  materials: readonly MaterialNeed[];
  /** 이번 승급으로 실제 인게임 외형(무기 외형 또는 방어구 외형)이 바뀌었는지: 1·3·5단계에 닿을 때만 true */
  appearanceChanged: boolean;
  /** 승급 뒤 방어구 세트 단계(네 부위의 최솟값) */
  armorStage: number;
}

/**
 * 대장간 승급: 골드 + 재료를 소모해 지정 칸의 승급 단계를 +1 올린다(최대 5단계 진화).
 * 외형은 1·3·5단계에서만 바뀐다: 무기는 그 칸이, 방어구는 네 부위(머리·몸·장갑·신발)의 세트 단계가 그 단계에 닿을 때.
 */
export function promoteSlotWithCost(
  inv: Inventory,
  gear: Gear,
  slot: EnhanceSlotId,
  shop: GearShopId = 'doran',
): PromoteResult | null {
  if (!canSmithyWork(shop)) return null;
  const current = clampRank(gear.rank[slot]);
  const recipe = promotionRecipe(slot, current);
  if (!recipe || !canAffordPromotion(inv, slot, current)) return null;
  let nextInv: Inventory = { ...inv, gold: inv.gold - recipe.gold };
  for (const mat of recipe.materials) {
    const after = removeItem(nextInv, mat.id, mat.count);
    if (!after) return null;
    nextInv = after;
  }
  const rank = current + 1;
  const nextGear: Gear = { ...gear, rank: { ...gear.rank, [slot]: rank } };
  const armorAfter = armorSetRank(nextGear);
  const appearanceChanged = appearanceRaised(gear, nextGear, slot);
  return {
    inventory: nextInv,
    gear: nextGear,
    slot,
    rank,
    gold: recipe.gold,
    materials: recipe.materials,
    appearanceChanged,
    armorStage: armorAfter,
  };
}

/**
 * 스토리 이벤트 승급(1장 완료 '도란의 검' 전용):
 * 지정 칸을 무료로 최소 targetRank(1단계 진화)까지 승급한다. 이미 targetRank 이상이면 +1(최대 5단계).
 */
/** 퀘스트 보상: 지정 칸을 비용 없이 levels만큼 +강화한다. */
export function grantEnhance(gear: Gear, slot: EnhanceSlotId, levels: number): { gear: Gear; level: number } {
  const level = sanitizeEnhanceLevel(sanitizeEnhanceLevel(gear.enhance[slot]) + Math.max(0, Math.floor(levels)));
  return { gear: { ...gear, enhance: { ...gear.enhance, [slot]: level } }, level };
}

export function grantSlotRank(gear: Gear, slot: EnhanceSlotId, targetRank: number): { gear: Gear; rank: number; appearanceChanged: boolean; armorStage: number } {
  const current = clampRank(gear.rank[slot]);
  const desired = current < targetRank ? targetRank : current + 1;
  const rank = clampRank(desired);
  const nextGear: Gear = { ...gear, rank: { ...gear.rank, [slot]: rank } };
  return { gear: nextGear, rank, appearanceChanged: appearanceRaised(gear, nextGear, slot), armorStage: armorSetRank(nextGear) };
}

/** slot을 승급해 before → after가 될 때 그 칸이 보여 주는 외형 단계가 올랐는지 */
function appearanceRaised(before: Gear, after: Gear, slot: EnhanceSlotId): boolean {
  return slot === 'weapon'
    ? appearanceStage(after.rank.weapon) > appearanceStage(before.rank.weapon)
    : armorAppearanceStage(after) > armorAppearanceStage(before);
}

export function gearCount(gear: Gear, id: GearId): number {
  return gear.bag[id] ?? 0;
}

export function fits(id: GearId, slot: SlotId): boolean {
  return GEAR[id].kind === SLOT_INFO[slot].kind;
}

/** 장신구가 들어갈 칸: 비어 있는 칸을 먼저, 둘 다 차 있으면 1번 칸 */
export function slotFor(gear: Gear, _id?: GearId): AccessorySlotId {
  return !gear.equipped.accessory1 ? 'accessory1' : !gear.equipped.accessory2 ? 'accessory2' : 'accessory1';
}

function addBag(gear: Gear, id: GearId, count: number): Gear {
  const bag = { ...gear.bag };
  const next = (bag[id] ?? 0) + count;
  if (next <= 0) delete bag[id];
  else bag[id] = Math.min(MAX_GEAR_STACK, next);
  return { ...gear, bag };
}

/** 가방의 장신구를 낀다. 그 칸에 있던 장신구는 가방으로 돌아간다. 없거나 맞지 않는 칸이면 null */
export function equip(gear: Gear, id: GearId, slot: SlotId = slotFor(gear, id)): Gear | null {
  if (gearCount(gear, id) <= 0 || !fits(id, slot)) return null;
  const accSlot = slot as AccessorySlotId;
  let next = addBag(gear, id, -1);
  const previous = gear.equipped[accSlot];
  if (previous) next = addBag(next, previous, 1);
  return { ...next, equipped: { ...next.equipped, [accSlot]: id } };
}

/** 장신구 칸의 장비를 벗어 가방에 넣는다. 기본 칸이거나 비어 있으면 null */
export function unequip(gear: Gear, slot: SlotId): Gear | null {
  if (isEnhanceSlot(slot)) return null;
  const id = gear.equipped[slot];
  if (!id) return null;
  const equipped = { ...gear.equipped };
  delete equipped[slot];
  return addBag({ ...gear, equipped }, id, 1);
}

/** 무기 승급 단계의 최종 공격력 배율 (1단계 ×1.25) */
export function weaponDamageScale(rank: number): number {
  return 1 + PROMOTION_BONUS.weaponDamage * clampRank(rank);
}

/** 방어구 4부위 일치 단계의 받는 피해 배율 (1단계 ×0.92) */
export function armorTakenScale(stage: number): number {
  return Math.max(0, 1 - PROMOTION_BONUS.armorSetTaken * clampRank(stage));
}

/** 승급이 주는 배율: deriveStats의 세 번째 인자로 넘긴다. */
export function gearScales(gear: Gear): StatScales {
  return { damage: weaponDamageScale(gear.rank.weapon), taken: armorTakenScale(armorSetRank(gear)) };
}

/** 기본 5칸(강화 + 승급) 보너스 + 착용 중인 장신구 2칸의 능력치 합계 */
export function gearBonus(gear: Gear): Partial<StatBlock> {
  const out: Partial<StatBlock> = {};
  const add = (stats: Partial<StatBlock>) => {
    for (const [stat, value] of Object.entries(stats) as [StatId, number][]) {
      if (value) out[stat] = (out[stat] ?? 0) + value;
    }
  };
  for (const slot of ENHANCE_SLOT_IDS) add(slotStats(slot, gear.enhance[slot], gear.rank[slot]));
  for (const slot of ACCESSORY_SLOT_IDS) {
    const id = gear.equipped[slot];
    if (id) add(GEAR[id].stats);
  }
  return out;
}

/** 받은 장신구를 가방에 넣는다 (퀘스트 보상) */
export function addGear(gear: Gear, id: GearId, count = 1): Gear {
  return addBag(gear, id, count);
}

/** 이 상점이 파는 장신구 (도란의 대장간이 기본) */
export function gearForSale(shop: GearShopId = 'doran'): GearId[] {
  return (Object.keys(GEAR) as GearId[]).filter((id) => GEAR[id].price !== undefined && (GEAR[id].shop ?? 'doran') === shop);
}

/** 장신구를 산다. 골드가 모자라거나 팔지 않는 장신구(그 상점에 없는 것)이거나 가득하면 null */
export function buyGear(inv: Inventory, gear: Gear, id: GearId, shop: GearShopId = 'doran'): { inventory: Inventory; gear: Gear } | null {
  const price = GEAR[id]?.price;
  if (price === undefined || (GEAR[id].shop ?? 'doran') !== shop || inv.gold < price || gearCount(gear, id) >= MAX_GEAR_STACK) return null;
  return { inventory: { ...inv, gold: inv.gold - price }, gear: addBag(gear, id, 1) };
}

/** 가방의(끼지 않은) 장신구를 판다. 없거나 팔 수 없는 기념품이면 null */
export function sellGear(inv: Inventory, gear: Gear, id: GearId): { inventory: Inventory; gear: Gear } | null {
  if (gearCount(gear, id) <= 0 || GEAR[id].sellPrice <= 0) return null;
  return {
    inventory: { ...inv, gold: Math.min(MAX_GOLD, inv.gold + GEAR[id].sellPrice) },
    gear: addBag(gear, id, -1),
  };
}

/** 예전(아이템 교체형) 저장 파일의 무기·방어구 ID를 강화/승급 상태로 부드럽게 변환한다. */
const LEGACY_ITEM_MAP: Record<string, { slot: EnhanceSlotId; enhance: number; rank: number }> = {
  'practice-sword': { slot: 'weapon', enhance: 0, rank: 0 },
  'wooden-sword': { slot: 'weapon', enhance: 0, rank: 0 },
  'short-sword': { slot: 'weapon', enhance: 1, rank: 0 },
  'long-sword': { slot: 'weapon', enhance: 3, rank: 0 },
  'iron-sword': { slot: 'weapon', enhance: 0, rank: 1 },
  'cloth-hood': { slot: 'head', enhance: 2, rank: 0 },
  'bronze-helm': { slot: 'head', enhance: 0, rank: 2 },
  'worn-tunic': { slot: 'body', enhance: 0, rank: 0 },
  'travel-cloak': { slot: 'body', enhance: 0, rank: 1 },
  'leather-armor': { slot: 'body', enhance: 0, rank: 1 },
  'scale-armor': { slot: 'body', enhance: 1, rank: 2 },
  'leather-gloves': { slot: 'hands', enhance: 2, rank: 0 },
  'bronze-bracers': { slot: 'hands', enhance: 2, rank: 1 },
  'light-boots': { slot: 'feet', enhance: 0, rank: 1 },
  'heron-feather-boots': { slot: 'feet', enhance: 1, rank: 2 },
};

/** 저장된 값에서 장비(강화·승급 + 장신구)를 읽는다. 예전 저장 형식도 자동 변환한다. */
export function parseGear(data: unknown): Gear {
  if (typeof data !== 'object' || data === null) return startingGear();
  const { enhance, rank, bag, equipped } = data as { enhance?: unknown; rank?: unknown; bag?: unknown; equipped?: unknown };
  const gear: Gear = startingGear();
  const knownAcc = (id: unknown): id is GearId => typeof id === 'string' && Object.hasOwn(GEAR, id);
  const bumpLegacy = (raw: unknown) => {
    if (typeof raw !== 'string' || !Object.hasOwn(LEGACY_ITEM_MAP, raw)) return;
    const mapped = LEGACY_ITEM_MAP[raw];
    gear.rank[mapped.slot] = Math.max(gear.rank[mapped.slot], mapped.rank);
    gear.enhance[mapped.slot] = Math.max(gear.enhance[mapped.slot], mapped.enhance);
  };

  const hasRank = typeof rank === 'object' && rank !== null;
  const hasEnhance = typeof enhance === 'object' && enhance !== null;

  if (hasRank) {
    for (const slot of ENHANCE_SLOT_IDS) {
      const value = (rank as Record<string, unknown>)[slot];
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
        gear.rank[slot] = clampRank(value);
      }
    }
  }
  if (hasEnhance) {
    for (const slot of ENHANCE_SLOT_IDS) {
      const value = (enhance as Record<string, unknown>)[slot];
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
        if (hasRank) {
          gear.enhance[slot] = sanitizeEnhanceLevel(value);
        } else {
          // 이전 통합 강화형 저장(rank 없음): 5강마다 승급 1단계 + 상한 초과분 포함 나머지 강화로 변환
          gear.rank[slot] = clampRank(Math.floor(value / 5));
          gear.enhance[slot] = sanitizeEnhanceLevel(value - gear.rank[slot] * 5);
        }
      }
    }
  }
  if (typeof bag === 'object' && bag !== null) {
    for (const [id, count] of Object.entries(bag)) {
      if (!Number.isInteger(count) || (count as number) <= 0) continue;
      if (knownAcc(id)) gear.bag[id] = Math.min(MAX_GEAR_STACK, count as number);
      else if (!hasEnhance && !hasRank) bumpLegacy(id);
    }
  }
  if (typeof equipped === 'object' && equipped !== null) {
    for (const [slot, id] of Object.entries(equipped)) {
      if ((slot === 'accessory1' || slot === 'accessory2') && knownAcc(id)) {
        gear.equipped[slot] = id;
      } else if (!hasEnhance && !hasRank) {
        bumpLegacy(id);
      }
    }
  }
  return gear;
}
