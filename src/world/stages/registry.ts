// 맵 id → 그 맵에서 쓰는 연출 (docs/refactor-plan.md 3-2).
// 새 맵이나 새 장의 맵 연출은 GameScene을 고치지 않고 여기에 등록한다. 등록 순서대로 불린다.
// 2단계부터 GameScene의 맵 분기를 하나씩 옮겨 온다. 옮긴 연출은 tools/map-smoke-browser.mjs의 MOVED_STAGES에도 적는다.
import { DRY_GULLY_STAGE } from './dryGully';
import { CHAPTER_SIXTEEN_HINTS, GULLY_ROCKS_STAGE, MAP_TABLE_STAGE, SPARROW_DESK_STAGE, STREET_ERRANDS_STAGE, WARD_MEMORY_STAGE, WATER_YOKE_STAGE } from './chapterSixteen';
import { FESTIVAL_SQUARE } from './festivalSquare';
import { FOREST_VOICE_STAGE, RICK_RETURNS } from './forestVoice';
import { BLIZZARD_STAGE, FORK_STAGE } from './blizzardPass';
import { FORK_LILY_GATE, HERB_GARDEN_STAGE, LILY_ROAD_STAGE, SPRING_SOURCE_STAGE, WHITE_SPRING_HOSPICE_STAGE, WHITE_SPRING_HALL_STAGE, WHITE_SPRING_INN_STAGE, WHITE_SPRING_TOWN_STAGE } from './whiteSpring';
import { HOSPICE_WARD, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM } from '../hospiceRooms';
import { GORGE_EMBERS_STAGE } from './gorgeEmbers';
import { LINEA_IN_YARD_STAGE, LINEA_WARD_STAGE, WHITE_CART_ARRIVES } from './whiteWard';
import { PLATEAU_FOOT_STAGE } from './plateauFoot';
import { OLD_MINE_STAGE } from './oldMine';
import { STONE_GORGE_STAGE } from './stoneGorge';
import { SUNLIT_VILLAGE_STAGE } from './sunlitVillage';
import { JORN_CELLAR_STAGE, SUNLIT_RESCUE_STAGE } from './sunlitRescue';
import { GRABEN_BARRACKS_STAGE, GRABEN_STAGE } from './graben';
import { GRABEN_STREET_STAGE } from './grabenStreet';
import { GRABEN_CAMP_STAGE } from './grabenCamp';
import { HIDDEN_CACHE_STAGE } from './hiddenCaches';
import { PRAYER_VISITOR_STAGE, WARD_VISITOR_STAGE } from './wardVisitor';
import { IRIS_SCOUT_ART, LUMIERA_WARD_ART } from './chapterElevenArt';
import { HOSPICE_WARD_STAGE, HOSPICE_HERB_ROOM_STAGE, HOSPICE_PRAYER_ROOM_STAGE } from './hospiceRooms';
import { DEAD_END_STAGE } from './deadEnds';
import { EAST_BANK_HINT, EAST_BANK_WAGON } from './eastBank';
import { LOG_JAM_STAGE } from './logJam';
import { PILGRIM_GORGE_STAGE } from './pilgrimGorge';
import { FERN_CART_AT_FERRY_STAGE, PASS_EVENING_STAGE } from './whiteCartTrip';
import { EAST_PASS_SCENERY } from './eastPass';
import { EAST_PASS_GATE } from './eastStream';
import { FROST_RIDGE_STAGE, REFUGEE_CAMP_STAGE } from './frostRidge';
import { APOTHECARY_BED, POST_STAGE, STATION_PEOPLE, STATION_OFFICE_STAGE, STATION_STAGE } from './jaeneomiStation';
import { STATION_OFFICE_ID } from '../jaeneomiStation';
import { FERRY_INTERIOR_MAPS, type FerryRoomId } from '../ferryInteriors';
import { BELL_RINGER_STAGE, FERRY_ART, FERRY_PEOPLE_ART, FERRY_BOATS, FERRY_GATES, FERRY_INN_ROOF, FERRY_NIGHT, FERRY_SCENERY, FERRY_WITNESSES } from './ferryVillage';
import type { StageRegistry } from './MapStage';
import { ISLAND_STAGE } from './mistIsland';
import { LINEA_FIRST_LIGHT_STAGE } from './lineaFirstLight';
import { LANTERN_BOX_STAGE } from './lanternBox';
import { PILGRIM_PATH } from './pilgrimRoad';
import { BACKWOOD_STAGE } from './pondBackwood';
import { GARDEN_SKILLS, POND_STAGE } from './pondVillage';
import { SWAMP_ESCAPE_STAGE } from './reedSwamp';
import { RIVER_ROAD_PILGRIMS } from './riverRoad';
import { LINEA_OUTING_STAGE } from './lineaOuting';
import { LIT_NIGHT_STAGE, LIT_NIGHT_TRAINING } from './litNight';
import { CLINIC_BED, FERN_CART_STAGE, FIRST_WELL_STAGE, FORGE_BELLOWS_STAGE_ART, HOME_BED, LANTERN_BOX_PEOPLE, RAID_GATE, RAID_NORTH, ROWEN_RECOVERY, SIA_KNOT, SOUTH_FIELD_STORY } from './rowen';
import { LANTERN_MAKERS_LEAVE, LANTERN_TWIGS } from './threeLanterns';
import { NORTH_RUINS_STAGE, NORTH_VILLAGE_GATE } from './northRuins';
import { NORTH_SANCTUM_STAGE } from './northSanctum';
import { MIND_RING_STAGE } from './mindRing';
import { GUILD_TOWN_STAGE } from './guildTown';
import { GUILD_NIGHT_STAGE } from './guildNight';
import { GUILD_HUNT_STAGE } from './guildHunt';
import { PIE_BESIDE_RUAN_STAGE, PIE_CHASE, PIE_KITCHEN } from './pumpkinPie';
import { WAREHOUSE_STEALTH, WAREHOUSE_WORKER_ART } from './warehouse';
import { ARIN_POT_STAGE, ARIN_SCAR_STAGE, PILGRIM_ROAD_GATE, WILLOW_DOCK_STORY, WILLOW_STORE_STAGE } from './willowVillage';

/** 나루의 실내 맵. 모두 나루 사람 그림(FERRY_PEOPLE_ART)을 불러 둔다. */
const FERRY_ROOMS = Object.keys(FERRY_INTERIOR_MAPS) as FerryRoomId[];

export const MAP_STAGES: StageRegistry = {
  ...Object.fromEntries(FERRY_ROOMS.map(id => [id, [FERRY_PEOPLE_ART]])),
  'village': [FESTIVAL_SQUARE, PIE_CHASE, PIE_BESIDE_RUAN_STAGE, RICK_RETURNS, LIT_NIGHT_TRAINING, RAID_GATE, FERN_CART_STAGE, ROWEN_RECOVERY],
  'village-north': [RAID_NORTH, SIA_KNOT, LANTERN_MAKERS_LEAVE, FIRST_WELL_STAGE, LINEA_OUTING_STAGE, LIT_NIGHT_STAGE, NORTH_VILLAGE_GATE],
  'in-home': [HOME_BED, LANTERN_BOX_PEOPLE, LANTERN_BOX_STAGE],
  'in-inn': [PIE_KITCHEN],
  'in-linea': [LANTERN_BOX_PEOPLE, LINEA_FIRST_LIGHT_STAGE],
  'in-clinic': [CLINIC_BED],
  'in-smithy': [FORGE_BELLOWS_STAGE_ART],
  'south-field': [FOREST_VOICE_STAGE, SOUTH_FIELD_STORY, DEAD_END_STAGE],
  'west-forest': [FOREST_VOICE_STAGE, DEAD_END_STAGE],
  'east-stream': [EAST_PASS_GATE, LANTERN_TWIGS],
  'mind-ring': [MIND_RING_STAGE],
  'guild-town': [GUILD_TOWN_STAGE],
  'guild-night': [GUILD_NIGHT_STAGE],
  'guild-hunt': [GUILD_HUNT_STAGE],
  // 7장 「북쪽 유적의 문」
  'north-ruins-outer': [NORTH_RUINS_STAGE],
  // 8장 「천 년을 지킨 자」
  'north-ruins-sanctum': [NORTH_SANCTUM_STAGE],
  'east-pass': [EAST_PASS_SCENERY, PASS_EVENING_STAGE],
  'east-bank': [EAST_BANK_WAGON, EAST_BANK_HINT],
  // 9장 메인 2 「순례자 아랫길」
  'pilgrim-gorge': [GORGE_EMBERS_STAGE, PILGRIM_GORGE_STAGE, IRIS_SCOUT_ART],
  // 11장 「법이 새겨진 도시」 · 12장 「벽 안쪽의 하루」
  'plateau-foot': [CHAPTER_SIXTEEN_HINTS, PLATEAU_FOOT_STAGE, GULLY_ROCKS_STAGE],
  'dry-gully': [CHAPTER_SIXTEEN_HINTS, DRY_GULLY_STAGE],
  graben: [GRABEN_STAGE],
  'in-graben-barracks': [CHAPTER_SIXTEEN_HINTS, GRABEN_BARRACKS_STAGE, SPARROW_DESK_STAGE],
  'graben-street': [CHAPTER_SIXTEEN_HINTS, GRABEN_STREET_STAGE, STREET_ERRANDS_STAGE],
  'graben-camp': [CHAPTER_SIXTEEN_HINTS, GRABEN_CAMP_STAGE, WATER_YOKE_STAGE],
  // 13장 「받침돌 하나」와, 예전 맵의 금 간 벽 너머
  'stone-gorge': [STONE_GORGE_STAGE],
  // 14장 「반만 읽은 편지」
  'sunlit-village': [CHAPTER_SIXTEEN_HINTS, SUNLIT_VILLAGE_STAGE, SUNLIT_RESCUE_STAGE, MAP_TABLE_STAGE],
  'in-sunlit-cellar': [JORN_CELLAR_STAGE],
  'old-mine': [OLD_MINE_STAGE, HIDDEN_CACHE_STAGE],
  'forest-cave': [HIDDEN_CACHE_STAGE],
  'pass-cave': [HIDDEN_CACHE_STAGE],
  'foundry-cave': [HIDDEN_CACHE_STAGE],
  'ridge-cave': [HIDDEN_CACHE_STAGE],
  'gorge-cave': [HIDDEN_CACHE_STAGE],
  'stream-island': [HIDDEN_CACHE_STAGE],
  'swamp-isle': [HIDDEN_CACHE_STAGE],
  'river-ruin': [HIDDEN_CACHE_STAGE],
  'field-vault': [HIDDEN_CACHE_STAGE],
  'island-shrine-vault': [HIDDEN_CACHE_STAGE],
  'backwood-vault': [HIDDEN_CACHE_STAGE],
  'sanctum-outer-archive': [HIDDEN_CACHE_STAGE],
  'forest-void-nest': [HIDDEN_CACHE_STAGE],
  'sanctum-archive': [HIDDEN_CACHE_STAGE],
  'gorge-rift-chamber': [HIDDEN_CACHE_STAGE],
  'blizzard-echo-vault': [HIDDEN_CACHE_STAGE],
  'spring-origin-sanctum': [HIDDEN_CACHE_STAGE],
  'ruins-origin-chamber': [HIDDEN_CACHE_STAGE],
  'plateau-origin-forge': [HIDDEN_CACHE_STAGE],
  'willow-time-vault': [HIDDEN_CACHE_STAGE],
  'lily-time-sanctum': [HIDDEN_CACHE_STAGE],
  'camp-time-armory': [HIDDEN_CACHE_STAGE],
  'river-road': [RIVER_ROAD_PILGRIMS],
  'pilgrim-road': [PILGRIM_PATH],
  'willow-village': [ARIN_POT_STAGE, ARIN_SCAR_STAGE, PILGRIM_ROAD_GATE, WILLOW_DOCK_STORY],
  'in-willow-store': [WILLOW_STORE_STAGE],
  'pond-backwood': [BACKWOOD_STAGE],
  'pond-village': [POND_STAGE, GARDEN_SKILLS],
  // 4장 메인 1 「행렬의 뒤」
  'frost-ridge-road': [FROST_RIDGE_STAGE],
  'refugee-camp': [REFUGEE_CAMP_STAGE],
  // 4장 메인 2 「역참의 정보상」
  'jaeneomi-station': [STATION_STAGE],
  [STATION_OFFICE_ID]: [STATION_OFFICE_STAGE],
  'in-jaeneomi-tavern': [STATION_PEOPLE],
  'in-jaeneomi-backroom': [STATION_PEOPLE],
  'in-jaeneomi-apothecary': [STATION_PEOPLE, APOTHECARY_BED],
  'messenger-post': [POST_STAGE],
  // 4장 메인 3 「서리 수레」
  'blizzard-pass': [BLIZZARD_STAGE],
  'white-spring-fork': [FORK_STAGE, FORK_LILY_GATE, DEAD_END_STAGE],
  // 5장 메인 1 「백합의 문」
  'lily-pilgrim-road': [LILY_ROAD_STAGE],
  'white-spring-town': [WHITE_SPRING_TOWN_STAGE, WHITE_CART_ARRIVES],
  'in-white-spring-inn': [WHITE_SPRING_INN_STAGE],
  'in-white-spring-town-hall': [WHITE_SPRING_HALL_STAGE],
  'white-spring-hospice': [WHITE_SPRING_HOSPICE_STAGE, LINEA_IN_YARD_STAGE],
  [HOSPICE_WARD]: [HOSPICE_WARD_STAGE, LINEA_WARD_STAGE, WARD_VISITOR_STAGE, LUMIERA_WARD_ART, WARD_MEMORY_STAGE],
  [HOSPICE_HERB_ROOM]: [HOSPICE_HERB_ROOM_STAGE],
  [HOSPICE_PRAYER_ROOM]: [HOSPICE_PRAYER_ROOM_STAGE, PRAYER_VISITOR_STAGE],
  'spring-source': [SPRING_SOURCE_STAGE],
  'lily-herb-garden': [HERB_GARDEN_STAGE],
  'reed-swamp': [SWAMP_ESCAPE_STAGE, LOG_JAM_STAGE, FERRY_PEOPLE_ART],
  'mist-island': [ISLAND_STAGE, FERRY_PEOPLE_ART],
  'in-ferry-morgan-warehouse': [WAREHOUSE_WORKER_ART, WAREHOUSE_STEALTH, FERRY_PEOPLE_ART],
  'ferry-village': [FERRY_ART, FERRY_SCENERY, FERRY_NIGHT, FERRY_GATES, FERRY_BOATS, FERRY_INN_ROOF, BELL_RINGER_STAGE, FERRY_WITNESSES, FERRY_PEOPLE_ART, FERN_CART_AT_FERRY_STAGE, DEAD_END_STAGE],
  'in-ferry-fisherman-house': [FERRY_WITNESSES, FERRY_PEOPLE_ART],
  'in-ferry-herbalist-shop': [FERRY_WITNESSES, FERRY_PEOPLE_ART],
};
