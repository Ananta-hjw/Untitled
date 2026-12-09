// 맵 id → 그 맵에서 쓰는 연출 (docs/refactor-plan.md 3-2).
// 새 맵이나 새 장의 맵 연출은 GameScene을 고치지 않고 여기에 등록한다. 등록 순서대로 불린다.
// 2단계부터 GameScene의 맵 분기를 하나씩 옮겨 온다. 옮긴 연출은 tools/map-smoke-browser.mjs의 MOVED_STAGES에도 적는다.
import { EAST_PASS_SCENERY } from './eastPass';
import { FERRY_ART, FERRY_GATES, FERRY_INN_ROOF, FERRY_SCENERY } from './ferryVillage';
import type { StageRegistry } from './MapStage';
import { ALLEY_CLUE_ART, FERN_CART_STAGE, FIELD_SPOT_ART, RAID_GATE } from './rowen';
import { ISLAND_STAGE } from './mistIsland';
import { PILGRIM_PATH } from './pilgrimRoad';
import { BACKWOOD_STAGE } from './pondBackwood';
import { GARDEN_SKILLS, POND_STAGE } from './pondVillage';
import { ARIN_POT_STAGE, PILGRIM_ROAD_GATE } from './willowVillage';

export const MAP_STAGES: StageRegistry = {
  'village': [RAID_GATE, FERN_CART_STAGE],
  'village-north': [ALLEY_CLUE_ART],
  'south-field': [FIELD_SPOT_ART],
  'east-pass': [EAST_PASS_SCENERY],
  'pilgrim-road': [PILGRIM_PATH],
  'willow-village': [ARIN_POT_STAGE, PILGRIM_ROAD_GATE],
  'pond-backwood': [BACKWOOD_STAGE],
  'pond-village': [POND_STAGE, GARDEN_SKILLS],
  'mist-island': [ISLAND_STAGE],
  'ferry-village': [FERRY_ART, FERRY_SCENERY, FERRY_GATES, FERRY_INN_ROOF],
};
