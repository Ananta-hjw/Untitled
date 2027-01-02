// 맵 id → 그 맵에서 일어나는 전투 사건 (docs/refactor-plan.md 8단계). 등록 순서대로 불린다.
// 새 보스·버티기·습격은 GameScene을 고치지 않고 여기에 등록한다.
import type { Enemy } from '../../../combat/Enemy';
import type { EncounterRegistry } from './Encounter';
import { SHUTTER_WATCH_ENCOUNTER } from './ShutterWatch.ts';
import { RAID_WAVES_ENCOUNTER } from './RaidWaves.ts';
import { MIST_HOLDOUT_ENCOUNTER } from './MistHoldoutFight.ts';
import { SPRING_HOLDOUT_ENCOUNTER } from './SpringHoldout.ts';
import { SWAMP_ESCAPE_ENCOUNTER } from './SwampEscape.ts';
import { UNDYING_GARDENER_ENCOUNTER } from './UndyingGardener.ts';
import { BRAM_DUEL_ENCOUNTER } from './BramDuel.ts';
import { RUAN_DUEL_ENCOUNTER } from './RuanDuel.ts';
import { FROST_MANE_ENCOUNTER } from './FrostMane.ts';
import { AVALANCHE_ROAD_ENCOUNTER } from './AvalancheRoad.ts';
import { HAGEL_TRIAL_ENCOUNTER } from './HagelTrial.ts';
import { MIND_TRIAL_ENCOUNTER } from './MindTrial.ts';
import { LOTUS_MOTHER_ENCOUNTER } from './LotusMother.ts';
import { PILLAR_WARDEN_ENCOUNTER } from './PillarWarden.ts';
import { TABLET_RUBBING_ENCOUNTER } from './TabletRubbing.ts';
import { WAGON_ESCORT_ENCOUNTER } from './WagonEscort.ts';
import { SHIELD_LINE_ENCOUNTER } from './ShieldLine.ts';
import { WARD_VISITOR_ENCOUNTER } from './WardVisitor.ts';
import { KARGAS_ENCOUNTER } from './Kargas.ts';
import { BOUNTY_HUNT_ENCOUNTER } from './BountyHunt.ts';
import { TWO_GAPS_ENCOUNTER } from './TwoGaps.ts';
import { PIO_SPAR_ENCOUNTER } from './PioSpar.ts';
import { CEILING_HOLD_ENCOUNTER } from './CeilingHold.ts';
import { HILL_STIRS_ENCOUNTER } from './HillStirs.ts';
import { STONE_CLAD_ENCOUNTER } from './StoneClad.ts';
import { ROLLING_SLOPE_ENCOUNTER } from './RollingSlope.ts';
import { ROOF_SWARM_ENCOUNTER } from './RoofSwarm.ts';
import { WALL_DESCENDER_ENCOUNTER } from './WallDescender.ts';
import { HIDDEN_CAVE_GUARDIAN } from './HiddenCaveGuardian.ts';
import { DUMMY_DRILL } from './DummyDrill.ts';
import { GUILD_HUNT_ENCOUNTER } from './GuildHunt.ts';

export const MAP_ENCOUNTERS: EncounterRegistry<Enemy> = {
  'village': [RAID_WAVES_ENCOUNTER, RUAN_DUEL_ENCOUNTER],
  'village-north': [RAID_WAVES_ENCOUNTER],
  'mind-ring': [MIND_TRIAL_ENCOUNTER],
  'reed-swamp': [SWAMP_ESCAPE_ENCOUNTER],
  'pond-village': [UNDYING_GARDENER_ENCOUNTER],
  'mist-island': [MIST_HOLDOUT_ENCOUNTER],
  'pond-backwood': [SPRING_HOLDOUT_ENCOUNTER],
  'frost-ridge-road': [BRAM_DUEL_ENCOUNTER, FROST_MANE_ENCOUNTER],
  'refugee-camp': [BRAM_DUEL_ENCOUNTER],
  'jaeneomi-station': [BRAM_DUEL_ENCOUNTER],
  // 4장 메인 3 「서리 수레」: 눈사태 길과 하겔의 시험
  'blizzard-pass': [AVALANCHE_ROAD_ENCOUNTER, HAGEL_TRIAL_ENCOUNTER],
  // 5장 메인 2 「흐려진 샘」: 샘의 근원의 수련 어미
  'spring-source': [LOTUS_MOTHER_ENCOUNTER],
  // 7장 메인 2 「세 개의 석판」: 탁본을 뜨는 베르넬 지키기
  'north-ruins-outer': [TABLET_RUBBING_ENCOUNTER],
  // 8장 메인 2 「천 년을 지킨 자」: 안쪽 성소의 석주 파수꾼
  'north-ruins-sanctum': [PILLAR_WARDEN_ENCOUNTER],
  // 9장 메인 2 「순례자 아랫길」: 하얀 수레 호위, 10장 메인 1 「협곡의 잿불」: 잿불 뿔짐승 카르가스, 12장 현상금
  'pilgrim-gorge': [WAGON_ESCORT_ENCOUNTER, KARGAS_ENCOUNTER, BOUNTY_HUNT_ENCOUNTER],
  // 11장 메인 1: 병실의 손님, 메인 2: 카이렌의 방패선, 12장 현상금
  'in-white-spring-hospice-ward': [WARD_VISITOR_ENCOUNTER],
  'plateau-foot': [SHIELD_LINE_ENCOUNTER, BOUNTY_HUNT_ENCOUNTER],
  // 12장 메인 2 「두 군데의 틈」, 서브 「피오와의 겨루기」, 현상금, 브람 재대결
  'graben-camp': [TWO_GAPS_ENCOUNTER, PIO_SPAR_ENCOUNTER, BOUNTY_HUNT_ENCOUNTER, BRAM_DUEL_ENCOUNTER],
  // 13장: 메인 1의 움직이는 언덕과 메인 3의 보스, 옛 갱도의 「천장이 버티는 동안」
  'stone-gorge': [HILL_STIRS_ENCOUNTER, STONE_CLAD_ENCOUNTER],
  'old-mine': [CEILING_HOLD_ENCOUNTER],
  // 14장 메인 2: 신호를 보내는 동안 등불 지키기, 15장: 지붕 위의 떼와 보스 벽을 내려온 자
  'dry-gully': [ROLLING_SLOPE_ENCOUNTER],
  'sunlit-village': [SHUTTER_WATCH_ENCOUNTER, ROOF_SWARM_ENCOUNTER, WALL_DESCENDER_ENCOUNTER],
  // 탐색 능력 수호자가 지키는 숨은 굴 9곳
  'ridge-cave': [HIDDEN_CAVE_GUARDIAN],
  'swamp-isle': [HIDDEN_CAVE_GUARDIAN],
  'island-shrine-vault': [HIDDEN_CAVE_GUARDIAN],
  'forest-void-nest': [HIDDEN_CAVE_GUARDIAN],
  'gorge-rift-chamber': [HIDDEN_CAVE_GUARDIAN],
  'spring-origin-sanctum': [HIDDEN_CAVE_GUARDIAN],
  'plateau-origin-forge': [HIDDEN_CAVE_GUARDIAN],
  'lily-time-sanctum': [HIDDEN_CAVE_GUARDIAN],
  'camp-time-armory': [HIDDEN_CAVE_GUARDIAN],
  'guild-town': [DUMMY_DRILL],
  'guild-hunt': [GUILD_HUNT_ENCOUNTER],
  'guild-night': [GUILD_HUNT_ENCOUNTER],
};
