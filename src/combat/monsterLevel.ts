import type { MapId } from '../world/maps.ts';

/**
 * 몬스터 레벨과 사냥터 권장 레벨.
 *  - 사냥터마다 몬스터 레벨 범위가 있다(AREA_LEVELS). 같은 맵의 몬스터는 배치 순서대로 그 범위를 돌아가며 받는다.
 *  - 레벨이 1 오를 때마다 체력·경험치는 LEVEL_SCALE.hp·xp만큼, 공격력은 LEVEL_SCALE.damage만큼 늘어난다(레벨 1 기준 배율).
 *  - 주인공이 몬스터보다 XP_PENALTY.freeGap 레벨을 넘게 높으면, 넘는 레벨마다 경험치가 perLevel씩 줄어든다(최소 minScale).
 * Phaser를 쓰지 않아 tools/monster-level.test.mjs가 직접 불러 검사한다.
 */

export interface LevelRange { min: number; max: number }

/** 사냥터 권장 레벨(= 그곳 몬스터의 레벨 범위). 습격·해 질 무렵처럼 따로 정한 적은 별도 레벨을 쓴다. */
export const AREA_LEVELS: Partial<Record<MapId, LevelRange>> = {
  'south-field': { min: 1, max: 3 },
  'west-forest': { min: 4, max: 6 },
  'east-stream': { min: 7, max: 9 },
  'east-pass': { min: 8, max: 10 },
  'reed-swamp': { min: 11, max: 11 },
  'abandoned-foundry': { min: 11, max: 12 },
  'mist-island': { min: 12, max: 13 },
  // 3장 (docs/story-chapter3.md "3장의 성장")
  'river-road': { min: 13, max: 15 },
  'willow-field': { min: 14, max: 15 },
  'pilgrim-road': { min: 15, max: 16 },
  'pond-village': { min: 16, max: 17 },
  // 서브 "카야의 덫"의 뒷숲 (권장 레벨 17)
  'pond-backwood': { min: 16, max: 17 },
  // 4장 (docs/story-chapter4.md "4장의 성장")
  'frost-ridge-road': { min: 18, max: 19 },
  // 메인 2 「역참의 정보상」의 전령 초소 언덕
  'messenger-post': { min: 19, max: 20 },
  // 메인 3 「서리 수레」의 눈보라 고개
  'blizzard-pass': { min: 20, max: 22 },
  // 5장 (docs/story-chapter5.md "5장의 일반 몬스터")
  'lily-pilgrim-road': { min: 21, max: 22 },
  // 메인 2 「흐려진 샘」의 샘의 근원
  'spring-source': { min: 22, max: 23 },
  // 7장 (docs/story-part2.md 제7장)
  'north-ruins-outer': { min: 23, max: 25 },
  'north-ruins-sanctum': { min: 25, max: 26 },
  // 9장 (docs/story-part2.md 제9장)
  'pilgrim-gorge': { min: 26, max: 27 },
  // 11장·12장 (docs/story-part3.md)
  'plateau-foot': { min: 28, max: 29 },
  'graben-camp': { min: 29, max: 30 },
  // 13장: 채석장과 옛 갱도, 파쇄 일격으로 여는 숨은 굴
  'stone-gorge': { min: 30, max: 31 },
  // 14장 (docs/story-part3.md 제14장)
  'sunlit-village': { min: 31, max: 32 },
  // 16장: 벽 밑 길의 돌 더미 뒤에 숨은 골
  'dry-gully': { min: 33, max: 34 },
  'forest-cave': { min: 30, max: 31 },
  'pass-cave': { min: 30, max: 31 },
  'foundry-cave': { min: 30, max: 31 },
  'ridge-cave': { min: 31, max: 32 },
  'gorge-cave': { min: 31, max: 32 },
  // 18장 도약 점프 숨은 구역
  'stream-island': { min: 34, max: 35 },
  'swamp-isle': { min: 34, max: 35 },
  'river-ruin': { min: 34, max: 35 },
  // 23장 희미한 빛 숨은 구역
  'field-vault': { min: 38, max: 39 },
  'island-shrine-vault': { min: 38, max: 39 },
  'backwood-vault': { min: 38, max: 39 },
  'sanctum-outer-archive': { min: 38, max: 39 },
  // 29장 허무 숨은 구역
  'forest-void-nest': { min: 44, max: 45 },
  'sanctum-archive': { min: 44, max: 45 },
  'gorge-rift-chamber': { min: 44, max: 45 },
  // 37장 근원의 울림 숨은 구역
  'blizzard-echo-vault': { min: 47, max: 48 },
  'spring-origin-sanctum': { min: 48, max: 49 },
  'ruins-origin-chamber': { min: 48, max: 49 },
  'plateau-origin-forge': { min: 49, max: 50 },
  // 43장 시간 감속 숨은 구역
  'willow-time-vault': { min: 51, max: 52 },
  'lily-time-sanctum': { min: 52, max: 53 },
  'camp-time-armory': { min: 53, max: 54 },
  // 별채 길드 터 동행 토벌 (각 의뢰가 자체 레벨을 지정)
  'guild-hunt': { min: 15, max: 32 },
};

/** 3장 메인 3 연못골의 보스 시들지 않는 정원지기 */
export const GARDENER_LEVEL = 18;
/** 5장 메인 2 샘의 근원의 중간 보스 거듭 피어나는 수련 어미, 그 봉오리와 봉오리에서 기어 나오는 덩굴이 */
export const LOTUS_LEVEL = 23;
export const LOTUS_BUD_LEVEL = 22;

/** 해 질 무렵 남쪽 들판의 잿빛 나방, 습격의 권속 */
export const DUSK_MOTH_LEVEL = 4;
export const RAID_LEVELS = { tracker: 5, moth: 5, executioner: 7 };

export const LEVEL_SCALE = { hp: 0.25, damage: 0.15, xp: 0.25 };
export const XP_PENALTY = { freeGap: 2, perLevel: 0.2, minScale: 0.1 };

/** 맵의 index번째 몬스터 레벨: 범위를 차례로 돈다(1, 2, 3, 1, 2, 3 …). 범위가 없는 맵은 1. 이야기가 범위를 바꾸면 range로 넘긴다. */
export function spawnLevel(map: MapId, index: number, range: LevelRange | undefined = AREA_LEVELS[map]): number {
  if (!range) return 1;
  return range.min + (index % (range.max - range.min + 1));
}

export interface ScalableStats { hp: number; damage: number; xp: number }

/** level에서 싸울 때 체력이 정확히 hp가 되는 레벨 1 체력. 한 레벨로만 나오는 보스의 체력을 최종 값으로 적을 때 쓴다. */
export function hpAtLevel(hp: number, level: number): number {
  return hp / (1 + LEVEL_SCALE.hp * Math.max(0, level - 1));
}

/** 레벨에 맞춘 체력·공격력·경험치 (나머지 값은 그대로) */
export function scaleMonster<T extends ScalableStats>(base: T, level: number): T {
  const steps = Math.max(0, level - 1);
  return {
    ...base,
    hp: Math.round(base.hp * (1 + LEVEL_SCALE.hp * steps)),
    damage: Math.round(base.damage * (1 + LEVEL_SCALE.damage * steps)),
    xp: Math.round(base.xp * (1 + LEVEL_SCALE.xp * steps)),
  } as T;
}

/** 레벨 차이를 반영한 경험치. 주인공이 너무 높으면 줄어든다(최소 1). */
export function xpForKill(xp: number, monsterLevel: number, playerLevel: number): number {
  const over = playerLevel - monsterLevel - XP_PENALTY.freeGap;
  const scale = over > 0 ? Math.max(XP_PENALTY.minScale, 1 - XP_PENALTY.perLevel * over) : 1;
  return Math.max(1, Math.round(xp * scale));
}

/** 입장 안내에 붙이는 권장 레벨 글 (없으면 빈 문자열) */
export function levelHint(map: MapId, range: LevelRange | undefined = AREA_LEVELS[map]): string {
  if (!range) return '';
  return ` · 권장 Lv. ${range.min === range.max ? range.min : `${range.min}~${range.max}`}`;
}
