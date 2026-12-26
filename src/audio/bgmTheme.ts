import type { MapId } from '../world/maps.ts';

/**
 * 지역·상황별 배경음 테마 선택 (Phaser·Web Audio 없음, `tools/bgm-theme.test.mjs`).
 */
export type BgmTheme = 'title' | 'rowen' | 'danger' | 'field' | 'snow' | 'white-spring' | 'boss';

export interface BgmContext {
  readonly bossActive?: boolean;
  readonly raid?: boolean;
  readonly ferryNight?: boolean;
}

const SNOW_MAPS: ReadonlySet<MapId> = new Set<MapId>([
  'frost-ridge-road', 'refugee-camp', 'jaeneomi-station', 'messenger-post', 'blizzard-pass', 'white-spring-fork',
]);

const WHITE_SPRING_MAPS: ReadonlySet<MapId> = new Set<MapId>([
  'lily-pilgrim-road', 'white-spring-town', 'in-white-spring-inn', 'in-white-spring-town-hall', 'white-spring-hospice', 'spring-source', 'lily-herb-garden',
]);

const DANGER_MAPS: ReadonlySet<MapId> = new Set<MapId>([
  'reed-swamp', 'mist-island', 'abandoned-foundry', 'north-ruins-outer', 'north-ruins-sanctum',
]);

export function bgmThemeFor(mapId: MapId, ctx: BgmContext = {}): BgmTheme {
  if (ctx.bossActive) return 'boss';
  if (ctx.raid || ctx.ferryNight || DANGER_MAPS.has(mapId)) return 'danger';
  if (WHITE_SPRING_MAPS.has(mapId) || mapId.startsWith('in-white-spring-hospice-')) return 'white-spring';
  if (SNOW_MAPS.has(mapId) || mapId.startsWith('in-jaeneomi-')) return 'snow';
  if (mapId === 'village' || mapId === 'village-north' || (mapId.startsWith('in-') && !mapId.startsWith('in-ferry-') && !mapId.startsWith('in-willow-') && !mapId.startsWith('in-graben-'))) {
    return 'rowen';
  }
  return 'field';
}
