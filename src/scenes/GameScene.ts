import { outdoorArtBounds } from '../world/maps';
import { withParticle } from '../core/particle';
import { BOUNTY_SAVE_KEY, activeBountiesOnMap, parseBountySave } from '../story/bounties';
import { retiredArt } from '../story/retiredArt';
import { FISHER_REUNION_ART, preloadStorySpotArt } from '../world/ferryVillageArt';
import { FERRY_EAST_BANK_BOAT } from '../world/eastBank';
import { mapPoint } from '../world/mapScale';
import { interiorArtRect } from '../world/interiors';
import Phaser from 'phaser';
import type { BladeSweep } from '../combat/blade';
import { CombatEffects } from '../combat/CombatEffects';
import { Enemy, type HazardKind } from '../combat/Enemy';
import { bossArt, skilledBossId } from '../combat/bosses/registry';
import { GRABEN_CAMP_STAGE } from '../world/stages/grabenCamp';
import { preloadBountyArt } from '../combat/bountyArt';
import { MonsterSprite, preloadMonsters } from '../combat/MonsterSprite';
import { WHITE_FLOWER_STAFF_TEXTURE } from '../world/riverRoad';
import { MistThreads } from '../combat/MistThreads';
import { MistWeaverClones, preloadMistWeaverClones } from '../combat/MistWeaverClones';
import { MistWeaverEffects, preloadMistWeaverEffects } from '../combat/MistWeaverEffects';
import { FogApparition, placePreviewBell, preloadFogEncounter, SHRINE_BELL_SPOT, SIA_APPARITION_SPOT } from '../story/fogApparition';
import { MONSTERS, WATER_PUDDLE, monsterDamageTaken, type EnemyHit, type EnemyKey } from '../combat/monsterTypes';
import { ABSORB, NO_ABSORB, absorbDamageScale, waterMobilityActive, type AbsorbState } from '../combat/absorb';
import { BossFightTracker } from '../combat/bossSummary';
import { isParryRiposteActive } from '../combat/parry';
import { staggerDamageMultiplier, staggerStunRatio } from '../combat/stagger';
import { BossRematch, resumeAfterRematch } from './game/systems/BossRematch';
import { sessionDialogueLog } from '../story/dialogueLog';
import { HeroInput } from './game/hero/HeroInput';
import { HeroDodge, dodgeCooldownMs } from './game/hero/HeroDodge';
import { HeroAttack } from './game/hero/HeroAttack';
import { HeroGuard } from './game/hero/HeroGuard';
import { HeroHurt, mitigatedTaken, type TakenScales } from './game/hero/HeroHurt';
import { TimeFeel } from './game/hero/TimeFeel';
import { CombatFeedback, type FeedbackParts } from './game/CombatFeedback';
import { EnemyCues, type EnemyCuesHost } from './game/EnemyCues';
import { HeroKit, type HeroKitHost } from './game/hero/HeroKit';
import { breakable, breakDistance } from './game/hero/FlashFinisher';
import { woundFrom } from './game/hero/HeroDamage';
import type { SwingTrace } from './game/hero/HeroBlade';
import { CombatGuide, type CombatGuideHost } from './game/systems/CombatGuide';
import { OverlayStack, overlay, type OverlayInput } from './game/OverlayStack';
import { BreakReticle } from '../combat/BreakReticle';
import { WorldGates, type WorldGatesHost } from './game/systems/WorldGates';
import { WORLD_GATES_SAVE_KEY } from '../world/gates';
import { EconomyUi, type EconomyUiHost } from './game/systems/EconomyUi';
import { GamePanels, type GamePanelsHost } from './game/GamePanels';
import { GameUi, type GameUiHost } from './game/GameUi';
import { weaponSlashPalette } from '../combat/attackFeel';
import { canMoveCancelAttack } from '../entities/attackTiming';
import { LOCOMOTION, type LocomotionVelocity } from '../entities/locomotion';
import { CombatAudio } from '../audio/combatAudio';
import { bgmPlayer } from '../audio/bgm';
import { bgmThemeFor } from '../audio/bgmTheme';
import { ImpactEffects, preloadImpactEffects, type GlintKind } from '../combat/ImpactEffects';
import {
  DEPTH_LIGHTING,
  JUST_DODGE,
  MIST_THREADS,
  ENEMY,
  NPC_COMBAT,
  KNOCKBACK_DAMPING,
  PLAYER,
  PLAYER_SPEED,
  VERTICAL_SPEED_RATIO,
  VIEW_HEIGHT,
  STYLE_COMBAT,
  HERO_WALK_NATURAL_SPEED,
  RESONANCE,
  BLOCK,
} from '../config';
import { DUSK_MOTH_LEVEL, levelHint, spawnLevel, xpForKill } from '../combat/monsterLevel';
import { deriveStats, pointsLeft, totalStats, type DerivedStats, type StatId } from '../entities/attributes';
import { newCharacter, type CharacterData } from '../entities/characterData';
import {
  GEAR, NO_PASSIVES, SLOT_INFO, armorAppearanceStage, clampRank, equip, gearBonus, gearCount, gearPassives, gearScales, unequip,
  type AggregatedPassives, type EnhanceSlotId, type GearId, type GearShopId,
} from '../items/equipment';
import { weaponVisualForRank } from '../entities/weaponPose';
import type { CharacterPanel, CharacterTab, CharacterView } from '../ui/CharacterPanel';
import { preloadIcons } from '../ui/icons';
import { locomotionRate } from '../entities/movement';
import { Character } from '../entities/Character';
import { addXp, statsForLevel, xpToNext, type LevelStats, type Progress } from '../entities/progression';
import { browserStorage, loadProgress, saveProgress, type SaveStorage } from '../entities/saveData';
import { ActionButton } from '../ui/ActionButton';
import { actionIcon, type ActionIcon } from '../ui/actionIcons';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import { preloadMineRescue } from '../combat/mineRescueArt';
import { HERO_SPRITE_HEIGHT, HeroSprite, preloadHeroSprite } from '../entities/HeroSprite';
import { attackVector, dodgeFacingFor, type Facing } from '../entities/heroFrames';
import { createPlaceholderArt } from '../world/placeholderArt';
import type { WalkArea } from '../world/walkArea';
import { NavGrid } from '../world/navGrid';
import { npcExitPath } from '../world/npcExitPath';
import { preloadKeepingMemory } from '../world/textureMemory';
import { buildMap, preloadVillage } from '../world/village';
import { nearestClear, type Obstacle } from '../world/obstacles';
import { SHADE_FILL, shadeFor, storyProps, type StoryPropArt } from '../story/storyShade';
import { Cutscenes, type CutsceneHost } from './game/cutscenes/Cutscenes';
import type { FestivalGameTools } from './game/cutscenes/FestivalGames';
import { festivalEveStep } from '../story/festivalGames';
import { RAID_MORNING, Transitions, type MorningCaption, type TransitionHost } from './game/cutscenes/Transitions';
import { InteractionSystem, type InteractionHost } from './game/systems/InteractionSystem';
import { MonsterNotebook, type NotebookHost } from './game/systems/MonsterNotebook';
import { TalkFlow, type TalkHost } from './game/TalkFlow';
import { titleResume } from './game/startMap';
import { MAPS, START_MAP, findExit, isMapId, isTownMap, mapObstacles, type GameMap, type MapExit, type MapId, type Point } from '../world/maps';
import { mapPreview } from '../ui/mapPreview';
import { Hud, ORBS, type HudAbsorbInfo } from '../ui/Hud';
import { DamageNumbers } from '../ui/DamageNumbers';
import { DialogueBox, preloadDialogue } from '../ui/DialogueBox';
import type { PauseMenu } from '../ui/PauseMenu';
import { TITLE_FADE_MS } from './TitleScene';
import { softenShake } from '../core/SoftCameraShake';
import { bakeLevelBadge, levelText } from '../ui/levelBadge';
import { sceneTurns } from '../ui/sceneTurns';
import { IDLE_FPS, PLAY_FPS, frameRate } from '../core/frameRate';
import { resonanceSpeed, orbFill, grownResonance, resonanceGrowthRows, type ResonancePower } from '../combat/resonance';
import { SKILL_SLOT_COUNT } from '../ui/buttonLayout';
import { SKILLS, SKILL_SAVE_KEY, learnSkill, parseSkills, serializeSkills, type SkillId, type SkillState } from '../entities/skills';
import { OpeningDirector } from './OpeningDirector';
import { OPENING_SAVE_KEY, shouldPlayOpening } from '../story/opening';
import type { ChapterNumber } from '../story/chapterCards';
import { FESTIVAL_SAVE_KEY, festivalNpcs, shouldPlayFestival } from '../story/festival';
import { preloadFestival } from './FestivalStage';
import { preloadRestArt } from './RestStage';
import { campfirePartner, preloadCampfireArt } from './game/cutscenes/CampfireStage';
import { afterglowApplies, afterglowSpot, arenaCenterSpot, wakeLines, type AfterglowSave } from '../story/afterglow';
import { CAMPFIRE_SAVE_KEY, campfireTalk, markCampfireSeen, parseCampfireSave, serializeCampfireSave, type CampfireContext } from '../story/campfireTalks';
import { AFTERGLOW_TRAINING_NOTE, AfterglowSystem } from './game/systems/AfterglowSystem';
import { ResonanceSystem } from './game/systems/ResonanceSystem';
import { EconomySystem } from './game/systems/EconomySystem';
import { CompanionSystem, type CompanionHost } from './game/systems/CompanionSystem';
import { GuildSystem, type GuildSystemHost } from './game/systems/GuildSystem';
import { GUILD_TOWN_ID } from '../story/guild';
import { BossArenaSystem, type BossArenaHost } from './game/systems/BossArenaSystem';
import { AllySystem, type AllyHost, type AllyTrap } from './game/systems/AllySystem';
import { ShatterSkill, type ShatterHost } from './game/systems/ShatterSkill';
import { QuestDirector } from './game/systems/QuestDirector';
import { StoryFoes } from './game/systems/StoryFoes';
import { StorySpotMarkers } from './game/StorySpotMarkers';
import { AbsorbSystem, type AbsorbHost, type AllyPool, type ReflectedShot } from './game/systems/AbsorbSystem';
import { inspectScenes, type TalkScene } from '../story/talkScenes';
import { NightBellStage } from './NightBellStage';
import type { StealthStage } from '../world/StealthStage';
import type { DeathPanel } from '../ui/DeathPanel';
import { deathReport, emptyDamageLog, recordDamage, type DamageLog } from '../combat/damageLog';
import { audioScale, justDodgeWindowMs, parryWindowScale, sizeScale, type Settings } from '../ui/settingsData';
import { HERO_NAME, type DialogueLine } from '../story/dialogues';
import { type Interactable } from '../world/interactables';
import { MARKER_STYLE, Npc, preloadNpcs, type NpcCombatActs } from '../entities/Npc';
import { companionNpcDef } from '../entities/companion';
import { blessDamageScale, type NpcCombatAlly } from '../entities/npcCombat';
import { preloadNpcStoryActions, SIA_UNLIT_LANTERN } from '../entities/npcStoryActions';
import { BRONZE_ART, placeBronzeProp, preloadBronzeArt, registerBronzeArt } from '../world/bronzeArt';
import { NPCS, stressNpcs } from '../world/npcs';
import { drawFerryArtPreview, preloadFerryArtPreview } from '../world/ferryArtPreview';
import { chapterTwoPreviewNpcs, isCastPreviewGroup, isFerryArtPreview, previewCastNpcs, type CastPreviewGroup } from '../world/chapterTwoNpcs';
import { FERN, chapterTwoNpcs, chapterTwoSpots, FERRY_INN, FERRY_NIGHT_LEVEL, ferryNight, ferryNightSpawns, ferryNightStep, riverAnglerPreload, RIVER_ANGLER_LEVEL, fernMothHunt } from '../story/chapterTwo';
import { PerfOverlay } from '../ui/PerfOverlay';
import { Minimap } from '../ui/Minimap';
import { QuestTracker } from '../ui/QuestTracker';
import type { QuestJournal } from '../ui/QuestJournal';
import type { StoryChoice } from '../ui/StoryChoice';
import { lanternAreaLevels } from '../story/threeLanterns';
import { JOAN_DOCK, REN_DEBT_KEY, REN_LEAVE_PATH, parseRenDebt, WHITE_FLOWER_QUEST, chapterThreeKillCounts, chapterThreeNpcs, chapterThreeSpawnsAnyStep, joanLeftParty, whiteFlowerStep } from '../story/chapterThree';
import { BorrowedSave, adoptSharedBorrow } from '../story/borrowedSave';
import { MindTraining } from './game/systems/MindTraining';
import { BOSS_PRACTICES, BossPracticeSession, practiceStorage, type BossPracticeId } from '../story/bossPractice';
import { REST_POINTS, REST_SAVE_KEY, canRest, parseRestPoint, serializeRestPoint, storyRestart, type RestPointId } from '../story/restPoints';
import { PIE_GUESS_KEY, parsePieGuess } from '../story/pumpkinPie';
import { DUSK_MOTH_POINTS, chapterPhase, chapterNpcs, chapterSpots, hasDuskMoths, lineaPose } from '../story/chapterOne';
import { BOSS, entersPhaseTwo } from '../combat/bossPattern';
import { BOSS_FINALE, bossTitle } from '../combat/bossTitles';
import { GardenSkills } from '../combat/GardenSkills';
import { WaterPuddles } from '../combat/WaterPuddles';
import { MobGroundZones } from '../combat/MobGroundZones';
import { isMidLateMob } from '../combat/mobPatterns';
import { StageHost } from './game/StageHost';
import type { EncounterHost, GroundHit } from './game/encounters/Encounter';
import { EncounterRunner } from './game/encounters/EncounterRunner';
import { MAP_ENCOUNTERS } from './game/encounters/registry';
import { RAID_WAVES_ENCOUNTER, type RaidWaves } from './game/encounters/RaidWaves';
import { BossFight, type BossFightHost, type BossSpawn } from './game/encounters/BossFight';
import { RUAN_DUEL_ENCOUNTER } from './game/encounters/RuanDuel';
import { MIST_HOLDOUT_ENCOUNTER, type MistHoldoutFight } from './game/encounters/MistHoldoutFight';
import { SPRING_HOLDOUT_ENCOUNTER, type SpringHoldoutState } from './game/encounters/SpringHoldout';
import type { StageContext } from './game/GameContext';
import { MAP_STAGES } from '../world/stages/registry';
import { GARDEN_SKILLS } from '../world/stages/pondVillage';
import { ISLAND_STAGE } from '../world/stages/mistIsland';
import { FERRY_NIGHT } from '../world/stages/ferryVillage';
import { LINEA_OUTING_STAGE } from '../world/stages/lineaOuting';
import { FESTIVAL_SQUARE } from '../world/stages/festivalSquare';
import { GUILD_HUNT_STAGE } from '../world/stages/guildHunt';
import { GUILD_TOWN_STAGE } from '../world/stages/guildTown';
import { GUILD_NIGHT_STAGE } from '../world/stages/guildNight';
import { BLIZZARD_STAGE } from '../world/stages/blizzardPass';
import { PLATEAU_FOOT_STAGE } from '../world/stages/plateauFoot';
import { OLD_MINE_STAGE } from '../world/stages/oldMine';
import { STONE_GORGE_STAGE } from '../world/stages/stoneGorge';
import { SUNLIT_VILLAGE_STAGE } from '../world/stages/sunlitVillage';
import { SUNLIT_RESCUE_STAGE } from '../world/stages/sunlitRescue';
import { WARD_VISITOR_STAGE } from '../world/stages/wardVisitor';
import { NORTH_SANCTUM_STAGE } from '../world/stages/northSanctum';
import { PILGRIM_GORGE_STAGE } from '../world/stages/pilgrimGorge';
import { SWAMP_ESCAPE_STAGE } from '../world/stages/reedSwamp';
import {
  SNARE_BIND_MS, SNARE_RADIUS, SNARE_REARM_MS, snareTraps, snaresSet,
} from '../story/chapterThreeSides';
import { guestCompanion } from '../story/chapterThree';
import { chapterFourMainOneDone, chargeParryLearned } from '../story/chapterFour';
import { BRAM_DUEL_SAVE_KEY, parseBramDuel, rematchOffered, requestRematch, serializeBramDuel } from '../combat/bramDuel';
import { SHATTER } from '../combat/shatter';
import { ABILITY_SAVE_KEY, learnAbility, parseAbilities, serializeAbilities } from '../entities/abilities';
import { companionDamage, fromBehind, type CompanionId } from '../entities/companion';
import { arenaPost } from '../story/arenaPosts';
import { bossLanding, insideArena, type Arena } from '../combat/bossArena';
import { BossHud } from '../ui/BossHud';
import { MistHoldout, type HoldoutEvents } from '../combat/MistHoldout';
import { FAILURE_LINES } from '../combat/holdout';
import type { IslandStage } from '../world/IslandStage';
import { HOLDOUT_START } from '../world/mistIsland';
import { islandBoatBlock, mistIslandStep } from '../story/chapterTwo';
import { GuideCard } from '../ui/GuideCard';
import { RangeGuide } from '../ui/RangeGuide';
import { activeLesson, type GuideButton } from '../story/tutorial';
import { maxCharge } from '../combat/resonance';
import {
  currentObjective, earnedResonanceGrowths, earnedStepFlaskCharges, questFlaskHealBonus, reportTo, trackedQuests, type QuestEvent, type QuestMarker, type QuestState,
  type InspectSpot,
} from '../story/quests';
import { guardsForMap } from '../world/guards';
import { defenderRecovery, loadDefenderInjuries, saveDefenderInjuries } from '../story/defenderRecovery';
import type { NpcId } from '../world/npcs';
import { FLASK, flaskHeal, flaskMax, type FlaskState } from '../items/healFlask';
import { preloadItemIcons, registerItemIcons } from '../ui/itemIcons';
import type { ItemPanel, PanelAction } from '../ui/ItemPanel';
import type { WorldMap } from '../ui/WorldMap';
import { ExitHint } from '../ui/ExitHint';
import { DoorVisuals } from '../ui/DoorVisuals';
import { VISITED_SAVE_KEY, parseVisited, regionOf, serializeVisited, type RegionId } from '../world/worldMap';
import { type Inventory, type ItemId, type ShopId, type UseStatus } from '../items/inventory';
import { ProgressEffects } from '../ui/ProgressEffects';
import { UpgradeCelebration, type UpgradeVisual } from '../ui/UpgradeCelebration';
import { upgradeStageTheme } from '../ui/upgradeTheme';

/** 고개의 쉼터에서 하룻밤을 보낼 때 화면이 어두워지고 밝아지는 시간 (ms, 연출만) */
/** 일반 휴식(시온의 집·여관·쉼터)에서 화면이 스르르 어두워졌다 밝아지는 시간 (ms, 연출만) */

/** Scale shared by all academy frames. */
/** 기술 칸에 넣을 수 있는 기술 (배우는 방법은 아직 없다) */

const HERO_SCALE = 0.5;
const NAV_CELL = 32;
/** 결계 시스템이 만들어지기 전에 읽힐 때의 빈 집합 */
const NO_NPCS: ReadonlySet<Npc> = new Set();
const NO_BOUND: ReadonlyMap<Enemy, number> = new Map();
const NO_ENEMIES: ReadonlySet<Enemy> = new Set();
const NO_QUESTS: QuestState = {};
/** 카메라가 시온을 따라갈 때 시온을 화면 가운데보다 이만큼 아래에 둔다 */
const CAMERA_FOLLOW_OFFSET_Y = 170;
/** 맵을 옮길 때 화면이 어두워졌다 밝아지는 시간(ms). 연출만 담당하고 게임 시계와는 무관하다. */
const TRAVEL_FADE_MS = 220;

/** scene.restart()로 넘기는 값. 아무것도 넘기지 않으면 지금 맵에서 다시 시작한다. */
interface SceneData {
  map?: MapId;
  /** 처음 화면에서 시작하기를 눌러 들어왔다: 화면을 스르르 밝힌다. */
  fromTitle?: boolean;
  /** 성능 테스트 인원 (0 = 끔) */
  stress?: number;
  /** 도착 지점. 없으면 맵의 시작 지점 */
  at?: Point;
  /** 맵을 옮길 때 이어지는 체력. 한 번 쓰고 지운다. */
  hp?: number;
  /** 맵을 옮길 때 이어지는 약초 기운(최대 체력 보너스). 한 번 쓰고 지운다. */
  herb?: number;
  /** 맵을 옮길 때 이어지는 공명 남은 시간(ms). 한 번 쓰고 지운다. */
  resonance?: number;
  /** 도착 시 화면이 밝아지는 시간(ms). 생략하면 기본 이동 속도. */
  fadeInMs?: number;
  /** 도착한 맵에 머무는 동안은 밤이다 (화면 전환 자막의 night). 한 번 쓰고 지운다. */
  night?: boolean;
  /** 쓰러진 뒤 쉼터에서 깨어난다: 어둠 속 빛 한 점 연출(AwakenStage)과 깨어남 대사. 한 번 쓰고 지운다. */
  awaken?: boolean;
}

export class GameScene extends Phaser.Scene {
  private player!: Character;
  private effects!: CombatEffects;
  private walkArea!: WalkArea;
  /** 연출이 `addObstacles`로 더한 장애물. 지름길이 열려 맵 장애물을 다시 만들 때 함께 되살린다. */
  private stageObstacles: Obstacle[] = [];
  private enemies: Enemy[] = [];
  /** 게임 시계(ms). update()에서만 흐른다. */
  private now = 0;
  private enemyRespawns: Array<{ at: number; enemy: Enemy }> = [];
  private playerRespawnAt?: number;
  private deathMessage?: Phaser.GameObjects.Text;
  /** 이 맵에 들어오거나 다시 일어난 뒤 받은 피해 (쓰러지면 보여 준다) */
  private damageLog: DamageLog = emptyDamageLog();
  /** 1장 보스: 경고·체력 막대, 싸우는 보스, 경고가 끝나는 시각과 그때 나올 무리, 포효가 끝나는 시각 (게임 시계) */
  private bossHud?: BossHud;
  private bossTracker = new BossFightTracker();
  /** 보스전의 공통 흐름: 경고·결계·등장·체력 막대 (scenes/game/encounters/BossFight.ts) */
  private bossFight!: BossFight<Enemy>;
  /** 대화 흐름: 말을 건 자리의 계획을 차례로 한다 (scenes/game/TalkFlow.ts) */
  private talkFlow!: TalkFlow<Interactable, Npc>;
  private interaction!: InteractionSystem<Npc>;
  private transitions!: Transitions;
  /** 숨어들기 (퀘스트 11의 모르간 창고, world/StealthStage.ts) */
  /** 연출이나 숨어들기 화면에서 코드로 그린 이야기 소품(천 덮인 종, 진흙 속 추, 대장간의 종) */
  /** 퀘스트 11·12의 이야기 소품 그림 (창고의 종·밀랍 자루·장부, 늪의 진흙 속 추) */
  private storyProps?: Phaser.GameObjects.Image[];
  /** 보스전 패배 후 재진입 시 바로 결계에 가두지 않고 북쪽 길 전투 지점에 다가갔을 때 보스전을 연다. */
  private bossRoarUntil = 0;
  /** 보스전 결계 (scenes/game/systems/BossArenaSystem.ts) */
  private arenas!: BossArenaSystem;
  /** 맵을 다시 열지 않고 걸어가 사라지는 사람과 그 도착점 (퀘스트 8: 모르간에게 끌려가는 사내) */
  private leavingNpcs = new Map<Npc, Point>();
  /** 동료와 함께 싸우는 손님 (scenes/game/systems/CompanionSystem.ts) */
  private companions!: CompanionSystem;
  /** 혼자 키우는 별채 길드 터 & 동행 토벌 파티 (scenes/game/systems/GuildSystem.ts) */
  private guild!: GuildSystem;
  /** 초반 전투 가이드(story/tutorial.ts): 안내 창과 이미 본 안내 */
  private guideCard?: GuideCard;
  /** 전투 가이드의 범위 보기·연습 중 범위 그림(ui/RangeGuide.ts) */
  private rangeGuide?: RangeGuide;
  /** 전투 가이드를 때맞춰 보여 주는 일 (scenes/game/systems/CombatGuide.ts). init()에서 새로 만든다. */
  private combatGuide!: CombatGuide;
  /** 주인공의 전투를 이루는 객체들: 칼질, 일섬·발도, 막기, 피격, 걸음 … (hero/HeroKit.ts). init()에서 새로 만든다. */
  private hero!: HeroKit;
  /** 싸움에서 보이고 들리는 것의 창구 (CombatFeedback.ts) */
  private feedback!: CombatFeedback;
  /** 적이 치는 순간의 몸짓과 예고 안광 (EnemyCues.ts) */
  private cues!: EnemyCues;
  /** 콤보·다음 칼질 시각·일섬 기한·칼질의 전진(11단계 ③). init()에서 새로 만든다. */
  private heroAttack!: HeroAttack;
  /** 공격·막기 눌림의 걸쇠와 버퍼(11단계 ①). init()에서 새로 만든다. */
  private heroInput!: HeroInput;
  /** 막기: 2단 패링 창·헛막기 연타·차지 패링·정밀 패링 체인·막기 자세 기한(11단계 ④). init()에서 새로 만든다. */
  private guard!: HeroGuard<Enemy>;
  /** 맞음: 내상과 그 회복, 둔화, 잿빛 반점, 약초 기운, 받는 피해 배율(11단계 ⑤). init()에서 새로 만든다. */
  private heroHurt!: HeroHurt;
  private nextNavAt = 0;
  /** 태세가 무너진 적의 처형 조준 표식 */
  private breakReticle?: BreakReticle;
  /** 히트스톱·저스트 회피 슬로모션·여운 슬로우아웃·카메라 줌 펀치(12단계 ④). resetState()에서 새로 만든다. */
  private timeFeel!: TimeFeel;
  /** 흡수: 정밀 패링으로 칼에 담은 힘, 되돌린 원거리 공격, 부식 일격의 웅덩이와 그 표시 (combat/absorb.ts) */
  private absorbSystem!: AbsorbSystem;
  /** 아군(수비대·동료·손님)의 화살, 덫, 축복 */
  private allies!: AllySystem;
  /** 기술 「파쇄 일격」 (combat/shatter.ts): create()에서 만든다 */
  private shatterSkill!: ShatterSkill;
  /** Web Audio 기반 패링·전투 효과음 + 모바일 진동 */
  private readonly combatAudio = new CombatAudio();
  /** 막는 동안 주인공 앞에 그리는 방패 빛 */
  private shield?: Phaser.GameObjects.Graphics;
  /** 회피 진행·무적·재사용 대기·저스트 회피 판정 자리(11단계 ②). init()에서 새로 만든다. */
  private dodge!: HeroDodge;
  /** 섬광·불꽃·먼지·파편 (게임 시계로 움직인다) */
  private impacts!: ImpactEffects;
  /** 넉백으로 미끄러지는 캐릭터가 마지막으로 먼지를 일으킨 시각 */
  private readonly slideDustAt = new WeakMap<Character, number>();
  private damageNumbers!: DamageNumbers;
  private progressEffects!: ProgressEffects;
  private upgradeCelebration?: UpgradeCelebration;
  /** 대장간·축하창을 닫고 필드로 돌아온 직후 재생할 시온 외형 진화 변신 연출 */
  private pendingAppearanceReveal?: UpgradeVisual;
  private dialogue!: DialogueBox;
  private dialogueLogKey?: Phaser.Input.Keyboard.Key;
  private primaryAction: ActionIcon = 'attack';
  /** 설정에 따른 저스트 회피 인정 시간(ms) */
  private justDodgeWindow = JUST_DODGE.windowMs;
  /** 말풍선 표시. 대화할 수 있는 대상 위에 뜬다. */
  private talkMarker!: Phaser.GameObjects.Text;
  /** 플레이어의 레벨과 경험치. 쓰러져도 잃지 않고, 바뀔 때마다 기기에 저장한다. */
  private progress: Progress = { level: 1, xp: 0 };
  private stats: LevelStats = statsForLevel(1);
  /** 레벨·능력치·장비로 계산한 전투 수치. 바뀔 때마다 recomputeStats()로 다시 만든다. */
  private derived: DerivedStats = deriveStats(1, totalStats(newCharacter().alloc));
  private passives: AggregatedPassives = NO_PASSIVES;
  private storage?: SaveStorage;
  private arrivalFadeInMs?: number;
  private arrivedAtNight = false;
  private fromTitle = false;
  private resumeEastBankCrossing = false;
  /** 루안의 수련장 도전 「마음속 수련」의 창과 드나들기 (systems/MindTraining.ts). init()에서 새로 만든다. */
  private mindTraining!: MindTraining;
  /** 기억 속의 대련 (scenes/game/systems/BossRematch.ts) */
  private bossRematch!: BossRematch;
  /** 이야기 연출(scenes/game/cutscenes/Cutscenes.ts). init에서 새로 만든다. */
  private cutscenes!: Cutscenes;
  /** 지금 도는 대본 연출(오프닝·수확제·밤의 종 …). 끝나면 undefined */
  private get opening(): OpeningDirector | undefined { return this.cutscenes?.director; }
  private playOpening = false;
  /** 1장 수확제 연출(story/festival.ts)을 이번에 광장에서 보여 주는지. 연출 동안 마을 사람 배치와 권속이 다르다. */
  private playFestival = false;
  /** 물풀 덩굴이가 떨어진 자리, 비 장막이 적신 땅의 얕은 물웅덩이 (밟으면 조금 느려진다) */
  private waterPuddles?: WaterPuddles;
  private mobGroundZones?: MobGroundZones;
  /** 정원지기의 기술 그림 (예고 원·물기둥·비 장막). 연못골 연출(world/stages/pondVillage.ts)이 들고 있다. */
  private get gardenSkills(): GardenSkills | undefined { return this.stages.get(GARDEN_SKILLS)?.skills; }
  /** 서브 「카야의 덫」의 샘터 버티기 상태 (encounters/SpringHoldout.ts, 화면 테스트도 읽는다) */
  private get springHoldout(): SpringHoldoutState<Enemy> | undefined { return this.encounters.get(SPRING_HOLDOUT_ENCOUNTER)?.state; }
  // 맵에 등록된 연출(world/stages/registry.ts). 장면 재시작마다 preload에서 다시 고른다.
  private readonly stages = new StageHost(MAP_STAGES);
  /** 이 맵의 전투 사건 (scenes/game/encounters/registry.ts, docs/refactor-plan.md 8단계) */
  private readonly encounters = new EncounterRunner<Enemy>(MAP_ENCOUNTERS);
  // 화면 테스트가 읽는 연출 객체들 (Cutscenes가 들고 있다)
  private get festivalStage() { return this.cutscenes.festivalStage; }
  private get nightBellStage() { return this.cutscenes.nightBellStage; }
  private get kiteStage() { return this.cutscenes?.kiteStage; }
  /** 게임 시계를 멈추고 하는 놀이 (연 날리기, 축제 놀이) */
  private get miniGame() { return this.cutscenes?.miniGame; }
  private get festivalRaiders() { return this.cutscenes.festivalRaiders; }
  /** 이번 시작에 쓰러진 뒤 깨어나는 연출(Transitions.awaken)을 한다 */
  private awakenOnCreate = false;
  /** 잔광: 저장·빛·되찾기·남기기 (scenes/game/systems/AfterglowSystem.ts). init에서 새로 만든다. */
  private afterglow!: AfterglowSystem;
  private fogApparition?: FogApparition;
  /** 지금 도는 숨어들기 화면 (맵 연출이 가진다: 창고 WAREHOUSE_STEALTH, 광장 PIE_CHASE) */
  private get stealth(): StealthStage | undefined {
    return this.stages.stealth?.view;
  }

  /** 종소리의 밤, 물가의 안개 길 (나루 연출 FERRY_NIGHT가 가진다) */
  private get ferryFog(): NightBellStage | undefined {
    return this.stages.get(FERRY_NIGHT)?.fog;
  }

  /** 안개섬의 이야기 그림 (고치, 종, 등불 그림자, 시아의 환영). 안개섬 연출(world/stages/mistIsland.ts)이 들고 있다. */
  private get islandStage(): IslandStage | undefined { return this.stages.get(ISLAND_STAGE)?.island; }
  /** 퀘스트 14 버티기 (encounters/MistHoldoutFight.ts): 진행 중인 버티기와 그 본체, 경고가 끝나는 시각, 끝난 뒤 섬을 다시 여는 시각 */
  private get mistHoldout(): MistHoldoutFight<Enemy> | undefined { return this.encounters.get(MIST_HOLDOUT_ENCOUNTER); }
  private get holdout(): MistHoldout | undefined { return this.mistHoldout?.run as MistHoldout | undefined; }
  private get holdoutCaster(): Enemy | undefined { return this.mistHoldout?.caster; }
  private get holdoutWarningEnd(): number | undefined { return this.mistHoldout?.warningEnd; }
  private get holdoutReloadAt(): number | undefined { return this.mistHoldout?.reloadAt; }
  private mistWeaver?: {
    caster: Enemy; evan: Npc; threads: MistThreads; effects: MistWeaverEffects;
    clones: MistWeaverClones; nextCloneAt: number;
    aimAtEvan: boolean; threadCasts: number; nextSkillAt: number; extraSkill: number;
  };
  /** 지금 있는 맵. 재시작해도 유지되고, 맵을 옮길 때만 바뀐다. */
  private mapId: MapId = START_MAP;
  private map: GameMap = MAPS[START_MAP];
  private arrival?: Point;
  private carriedHp?: number;
  private carriedHerb?: number;
  /** 공명: 게이지·저장·끝나는 시각·버튼·금빛 고리 (scenes/game/systems/ResonanceSystem.ts). init에서 새로 만든다. */
  private resonance!: ResonanceSystem;
  private carriedResonance?: number;
  private skillSlots: (SkillId | null)[] = [];
  /** 배운 기술 (저장). skillSlots는 그 칸 배치를 그대로 쓴다. */
  private learnedSkills: SkillId[] = [];
  /** 다른 맵으로 옮겨 가는 중(화면이 어두워지는 동안). 그동안 게임은 멈춘다. */
  private traveling = false;
  /** 막힌 출구에 닿았을 때 안내 콜아웃 중복 방지 시각 */
  private lastExitBlockCalloutAt = -Infinity;
  private nav?: NavGrid;
  /** 이 맵의 마을 사람들 */
  private npcs: Npc[] = [];
  /** 마을 사람이 목적지로 고를 수 있는 곳: 맵 출구 안은 뺀다. */
  private readonly npcCanStand = (x: number, y: number): boolean => !findExit(this.map, x, y);
  /** 말을 걸 수 있는 대상: 맵의 표지판·문과 마을 사람들 */
  private interactables: Interactable[] = [];
  /** 성능 테스트로 마을에 더 세우는 사람 수 (0 = 끔). 재시작해도 유지한다. DEV에서는 ?stress=100으로도 켤 수 있다. */
  private stressCount = import.meta.env.DEV
    ? Math.max(0, Math.min(500, Number(new URLSearchParams(location.search).get('stress')) || 0))
    : 0;
  private perf?: PerfOverlay;
  /** 퀘스트 진행. 바뀔 때마다 기기에 저장한다(진행 상황과 따로). */
  /** 퀘스트 상태와 저장 */
  private questDirector!: QuestDirector;
  private defenderInjuries = new Set<NpcId>();
  /** 마지막으로 대화를 넘긴 누름 (onDialoguePointer) */
  private dialogueTap?: { id: number; downTime: number };
  /** 살펴보기 자리의 표시와 소품 그림 (퀘스트가 바뀔 때마다 지우고 다시 그린다) */
  private spotMarkers!: StorySpotMarkers;
  /** 퀘스트 단계가 불러낸 적의 장부: 다시 나오지 않는 이야기의 적, 낚시꾼의 물 마물, 3장 단계의 적 */
  private storyFoes!: StoryFoes<Enemy>;
  /** 습격의 밤 그늘. Rectangle의 반투명 채우기는 Phaser 4에서 훨씬 옅게 그려져 Graphics로 그린다. */
  private chapterShade?: Phaser.GameObjects.Graphics;
  /** 마을의 가게 문 위 퀘스트 표시: 안에 있는 사람의 표시를 문 위에 보여 준다. */
  private doorMarkers: Array<{ spot: Interactable; text: Phaser.GameObjects.Text; npcs: NpcId[]; marker?: QuestMarker }> = [];
  /** 골드·가방·물약 병과 그 저장 (scenes/game/systems/EconomySystem.ts) */
  private economy!: EconomySystem;
  /** 게임을 멈추고 열리는 창들(처음 열 때 만든다). create()에서 새로 만든다. */
  private panels?: GamePanels;
  private doorVisuals?: DoorVisuals;
  private visited = new Set<RegionId>();
  /** 지름길·사다리·창고 뒷문과 그 열림 기록 (scenes/game/systems/WorldGates.ts). init에서 새로 만든다. */
  private gates!: WorldGates;
  private monsterNotebook!: MonsterNotebook;
  private economyUi!: EconomyUi;
  /** 버튼·조이스틱·키·HUD·일시정지 메뉴와 설정·미니맵·퀘스트 표시·월드맵·출구 안내 (scenes/game/GameUi.ts). init에서 새로 만든다. */
  private ui!: GameUi;
  /** 브라우저 테스트와 장면의 옛 이름: 화면 틀이 만든 것은 GameUi에 있다. */
  private get joystick(): VirtualJoystick { return this.ui.joystick; }
  private get attackButton(): ActionButton { return this.ui.attackButton; }
  private get dodgeButton(): ActionButton { return this.ui.dodgeButton; }
  /** 막기 버튼(누르고 있는 동안 막는다) */
  private get blockButton(): ActionButton | undefined { return this.ui.blockButton; }
  /** 전용 일섬·발도 해방 버튼(2단 이상 또는 기절 적 사거리 안에서 활성화, 키보드 U·R) */
  private get flashButton(): ActionButton | undefined { return this.ui.flashButton; }
  private get potionButton(): ActionButton | undefined { return this.ui.potionButton; }
  /** 공격 버튼 둘레의 기술 칸 넷. 기술은 배우면 칸에 넣는다(지금은 모두 비어 있다). 키 1~4. */
  private get skillButtons(): ActionButton[] { return this.ui.skillButtons; }
  private get pauseButton(): ActionButton { return this.ui.pauseButton; }
  private get characterButton(): ActionButton | undefined { return this.ui.characterButton; }
  private get hud(): Hud { return this.ui.hud; }
  // 창을 열거나 다루는 이름: 아직 없으면 지금 만든다. 열려 있는지만 볼 때는 panels.….made를 본다.
  private get pauseMenu(): PauseMenu | undefined { return this.panels?.pause.get(); }
  private get characterPanel(): CharacterPanel | undefined { return this.panels?.character.get(); }
  private get itemPanel(): ItemPanel | undefined { return this.panels?.items.get(); }
  private get storyChoice(): StoryChoice | undefined { return this.panels?.choice.get(); }
  private get deathPanel(): DeathPanel | undefined { return this.panels?.death.get(); }
  /** 조작 설정. 바꿀 때마다 기기에 저장한다. */
  private get settings(): Settings { return this.ui.settings; }
  private get minimap(): Minimap | undefined { return this.ui.minimap; }
  private get questTracker(): QuestTracker | undefined { return this.ui.questTracker; }
  /** 퀘스트 창 (추적 목록을 누르거나 O) */
  private get questJournal(): QuestJournal | undefined { return this.panels?.journal.get(); }
  /** 전체 지도 화면 */
  private get worldMap(): WorldMap | undefined { return this.panels?.worldMap.get(); }
  private get exitHint(): ExitHint | undefined { return this.ui.exitHint; }
  private get attackKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.attackKeys; }
  private get blockKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.blockKeys; }
  private get flashKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.flashKeys; }
  private get talkKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.talkKeys; }
  private get dodgeKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.dodgeKeys; }
  private get pauseKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.pauseKeys; }
  private get questKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.questKeys; }
  private get potionKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.potionKeys; }
  private get skillKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.skillKeys; }
  private get characterKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.characterKeys; }
  private get mapKeys(): Phaser.Input.Keyboard.Key[] { return this.ui.mapKeys; }
  private get keys() { return this.ui.keys; }
  private readonly input2 = new Phaser.Math.Vector2();
  private readonly scratch = new Phaser.Math.Vector2();

  constructor() {
    super('game');
  }

  init(data: SceneData = {}): void {
    this.resetState();
    // 처음 화면에서 시작하면(앱을 껐다 켠 경우 포함) 보스 연습·마음속 수련을 끝내고 맡겨 둔 저장을 되돌린다.
    if (data.fromTitle) {
      const storage = browserStorage();
      adoptSharedBorrow(storage);
      if (new BorrowedSave(practiceStorage(storage)).end()) this.clearPracticeRegistry();
    }
    // 대화 기록은 저장 칸마다 다르다: 처음 화면에서 다시 시작하면 비운다.
    if (data.fromTitle) sessionDialogueLog.clear();
    // 승부가 난 기억 속의 대련은 장면이 어떻게 다시 열리든 원래 자리로 돌아온다.
    const back = resumeAfterRematch(browserStorage());
    if (back) data = { map: back.map, at: { ...back.at }, hp: back.hp };
    // 맵: 넘겨받은 값 → (개발 빌드) 주소의 ?map= → (처음 화면/연습 끝내기) 시작 맵 → 지금 맵 순서로 정한다.
    const explicitMap = data.map;
    const fromUrl = import.meta.env.DEV ? new URLSearchParams(location.search).get('map') : null;
    // 처음 화면에서 시작할 때는 마지막으로 쉰 곳(여관·시온의 집)에서 시작한다. 쉰 적이 없으면 시온의 집 앞.
    const rested = data.fromTitle && !explicitMap ? this.loadRestPoint() : undefined;
    if (rested) { data.map = rested.map; data.at = { ...rested.at }; }
    if (isMapId(data.map)) this.mapId = data.map;
    else if (isMapId(fromUrl)) this.mapId = fromUrl;
    else if (data.fromTitle) this.mapId = START_MAP;
    this.map = MAPS[this.mapId];
    const previewGroup = this.previewNpcGroup;
    if (previewGroup) {
      // 본편의 1장 배치나 진행 조건을 바꾸지 않고 같은 NPC·대화 시스템으로 새 원화를 확인한다.
      const at = mapPoint({ x: 1400, y: 1250 });
      const aftermath = previewGroup === 'rescue-aftermath';
      this.map = { ...this.map, name: aftermath ? '나루 구출 후 확인' : '2장 인물 확인',
        hint: aftermath ? '배 오른쪽은 조안과 에반 · 왼쪽은 회복 중인 어부' : '2장 인물 확인 · 원화와 동작을 확인하세요',
        spawn: { x: at.x, y: at.y + 170 }, npcs: previewCastNpcs(previewGroup, at), enemies: [], exits: [],
        props: [], buildings: [], interactables: [], obstacles: [] };
    } else if (this.previewMistWeaver) {
      const spawn = this.map.spawn;
      this.map = { ...this.map, name: '안개를 잣는 자 연습', hint: '안개 전투 연습 · 북서쪽 시아의 환영 / 북동쪽 청동 종',
        spawn: { x: spawn.x + 205, y: spawn.y }, enemies: [] };
    } else if (this.mapId === 'reed-swamp') {
      const preview = this.previewMonsterKey;
      if (preview === 'river-fish-hunter') {
        this.map = { ...this.map, name: '나루 물 마물 연습', hint: '물 마물이 솟아오를 때 공격하세요',
          spawn: { x: 1020, y: 490 }, enemies: [] };
      } else if (preview === 'foundry-waterdrop-mushroom') {
        this.map = { ...this.map, name: '주물터 버섯 연습', hint: '보랏빛 물방울 버섯의 공격을 확인하세요',
          spawn: { x: 600, y: 915 }, enemies: [] };
      }
    }
    if (import.meta.env.DEV && data.stress !== undefined) this.stressCount = data.stress;
    this.arrival = data.at;
    this.arrivalFadeInMs = data.fadeInMs;
    data.fadeInMs = undefined;
    this.arrivedAtNight = !!data.night;
    data.night = undefined;
    this.fromTitle = !!data.fromTitle;
    // 다음 재시작에 같은 data가 넘어와도 다시 페이드하지 않게 한 번만 쓴다.
    data.fromTitle = undefined;
    this.awakenOnCreate = !!data.awaken;
    data.awaken = undefined;
    this.carriedHp = data.hp;
    // 같은 data가 다음 재시작에도 다시 넘어오므로, 체력은 한 번만 이어 받는다.
    data.hp = undefined;
    this.carriedHerb = data.herb;
    data.herb = undefined;
    this.carriedResonance = data.resonance;
    data.resonance = undefined;
    // 저장된 진행 상황이 있으면 그 레벨로 시작한다 (재시작 포함).
    this.storage = browserStorage();
    this.afterglow = new AfterglowSystem(this, this.storage);
    this.questDirector = new QuestDirector(this.storage);
    this.resonance = new ResonanceSystem(this.storage, this.carriedResonance, this.resonancePower());
    this.storyFoes = new StoryFoes((key, x, y, level, awake) => {
      const enemy = new Enemy(this, key, x, y, level);
      if (awake) enemy.wake(this.now);
      this.enemies.push(enemy);
      return enemy;
    });
    this.spotMarkers = new StorySpotMarkers(this);
    this.absorbSystem = new AbsorbSystem(this.absorbHost);
    this.defenderInjuries = loadDefenderInjuries(this.storage, this.quests);
    this.economy = new EconomySystem(this.storage, this.registry.get('quick-item-cooldown'));
    this.companions = new CompanionSystem(this.companionHost, this.storage);
    this.guild = new GuildSystem(this.guildHost(), import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('guild') === '1');
    this.arenas = new BossArenaSystem(this.arenaHost);
    this.bossFight = new BossFight(this.bossFightHost(), BOSS.warningMs);
    this.mindTraining = this.createMindTraining();
    this.bossRematch = this.createBossRematch();
    this.talkFlow = new TalkFlow(this.talkHost());
    this.interaction = new InteractionSystem(this.interactionHost());
    this.transitions = new Transitions(this.transitionHost());
    this.cutscenes = new Cutscenes(this.cutsceneHost());
    this.allies = new AllySystem(this.allyHost);
    this.claimStepFlaskCharges();
    this.claimBramCrest();
    this.gates = new WorldGates(this.storage, this.registry);
    this.monsterNotebook = new MonsterNotebook(this.notebookHost());
    this.economyUi = new EconomyUi(this.economy, this.economyUiHost());
    this.ui = new GameUi(this.gameUiHost());
    this.combatGuide = new CombatGuide(this.combatGuideHost());
    // 들어온 지역을 가 본 곳으로 기록한다.
    this.visited = this.loadVisited();
    if (this.mapId !== 'east-bank' && !this.visited.has(regionOf(this.mapId))) {
      this.visited.add(regionOf(this.mapId));
      this.saveVisited();
    }
    const saved = loadProgress(this.storage);
    if (saved) {
      this.progress = saved;
    }
    this.economy.loadCharacter(this.progress.level);
    this.recomputeStats();
    // 새 게임을 처음 시작하면 오프닝을 보여 준다. 개발 빌드에서는 ?opening으로 언제든 볼 수 있다.
    const forced = import.meta.env.DEV && new URLSearchParams(location.search).has('opening');
    let seen = false;
    try { seen = this.storage?.getItem(OPENING_SAVE_KEY) === 'seen'; } catch { seen = false; }
    this.playOpening = this.mapId === 'village-north' && (forced || shouldPlayOpening({
      fromTitle: this.fromTitle, hasProgress: !!saved, quests: this.quests, seen,
    }));
    // 로제타에게 잔치 준비가 됐다고 하면 광장에서 수확제 연출을 본다(아직 보지 않았으면 앱을 다시 켜도).
    // 개발 빌드에서는 습격이 막 시작된 저장으로 ?festival을 붙이면 다시 볼 수 있다.
    let festival: string | null = null;
    try { festival = this.storage?.getItem(FESTIVAL_SAVE_KEY) ?? null; } catch { festival = null; }
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('festival')) festival = 'pending';
    // 처음 화면에서 이어 하면 이야기가 붙잡는 자리(수확제 연출 대기, 나루의 밤, 안개섬, 마지막 도강)로 돌아간다
    // (scenes/game/startMap.ts). 축제 연출 대기 중이면 마지막 휴식처 대신 광장에서 연출을 이어 본다.
    const resume = this.fromTitle && !explicitMap && !this.previewNpcGroup
      ? titleResume(this.quests, festival, this.visited.has('east-bank')) : undefined;
    this.resumeEastBankCrossing = !!resume?.eastBankCrossing;
    if (resume) {
      this.mapId = resume.map;
      this.map = MAPS[resume.map];
      this.arrival = resume.at;
      this.playOpening = false;
      const fresh = resume.visits.map(regionOf).filter(region => !this.visited.has(region));
      if (fresh.length) {
        for (const region of fresh) this.visited.add(region);
        this.saveVisited();
      }
    }
    if (!previewGroup && !(this.mapId === 'reed-swamp' && this.previewMonsterKey)) {
      this.map = this.gates.mapFor(this.mapId, this.map, this.quests);
    }
    this.playFestival = !this.playOpening && shouldPlayFestival({ map: this.mapId, quests: this.quests, saved: festival });
  }

  /**
   * 해 질 무렵(chapterOne.isDusk)에는 남쪽 들판에 잿빛 나방이 더 나온다. 2장 "남문의 수레"의 나방 쫓기 동안에도
   * 습격 뒤 남은 나방 넷이 같은 자리에 있다(story/chapterTwo.ts).
   */
  private duskSpawns(): Array<{ key: 'ashen-moth'; x: number; y: number }> {
    if (this.mapId !== 'south-field' || (!hasDuskMoths(this.quests) && !fernMothHunt(this.quests))) return [];
    return DUSK_MOTH_POINTS.map(([x, y]) => ({ key: 'ashen-moth', x, y }));
  }

  /**
   * 한 판(장면 재시작 한 번) 동안만 쓰는 상태를 처음으로 되돌린다. 필드 초기값은 처음 한 번만 들어가므로
   * scene.restart() 뒤에도 같게 하려고 init()이 맨 먼저 부른다(장면이 내려갈 때도 부른다). 주인공 전투 상태는 시스템을 새로 만들고,
   * 나머지는 장면에만 있는 상태다. init()이 곧바로 다시 정하는 값(도착 자리, 이어 받은 체력·약초·공명,
   * 가 본 곳, 수비대 부상, 오프닝·축제 여부, 전투 수치)은 여기서 되돌리지 않는다.
   */
  private resetState(): void {
    this.heroInput = new HeroInput();
    this.dodge = new HeroDodge();
    this.heroAttack = new HeroAttack();
    this.guard = new HeroGuard<Enemy>();
    this.heroHurt = new HeroHurt();
    this.timeFeel = new TimeFeel();
    this.feedback = new CombatFeedback(this.feedbackParts());
    this.cues = new EnemyCues(this.enemyCuesHost());
    this.hero = new HeroKit(this.heroKitHost());
    this.bossTracker = new BossFightTracker();
    this.hero.style.onEvent = (kind, rank) => {
      if (!this.bossTracker.active) return;
      if (kind === 'hurt') { this.bossTracker.recordHitTaken(); return; }
      this.bossTracker.recordRank(rank);
      if (kind === 'parry' || kind === 'chainBreak' || kind === 'unbound') this.bossTracker.recordPerfectParry();
      else if (kind === 'justDodge') this.bossTracker.recordJustDodge();
    };
    this.stageObstacles = [];
    this.upgradeCelebration = undefined;
    this.pendingAppearanceReveal = undefined;
    this.mistWeaver = undefined;
    this.fogApparition = undefined;
    this.enemies = [];
    this.npcs = [];
    this.interactables = [];
    this.perf = undefined;
    this.dialogueTap = undefined;
    this.storyProps = undefined;
    this.chapterShade = undefined;
    this.doorMarkers = [];
    // 지난 장면의 창은 재시작 때 사라지므로 새로 만들 때까지 비워 둔다.
    this.panels = undefined;
    this.doorVisuals = undefined;
    this.now = 0;
    this.lastExitBlockCalloutAt = -Infinity;
    this.input2.set(0, 0);
    this.scratch.set(0, 0);
    this.enemyRespawns = [];
    this.progress = { level: 1, xp: 0 };
    this.nav = undefined;
    this.nextNavAt = 0;
    this.breakReticle = undefined;
    this.shield = undefined;
    this.playerRespawnAt = undefined;
    this.deathMessage = undefined;
    this.damageLog = emptyDamageLog();
    this.bossHud = undefined;
    this.bossRoarUntil = 0;
    this.leavingNpcs = new Map();
    this.guideCard = undefined;
    this.rangeGuide = undefined;
    this.traveling = false;
    this.waterPuddles = undefined;
    this.mobGroundZones = undefined;
    this.skillSlots = Array<SkillId | null>(SKILL_SLOT_COUNT).fill(null);
    this.learnedSkills = [];
  }

  /** 손맛의 부품들 (CombatFeedback.ts). create()에서 만들어지는 것이 많아 쓸 때 꺼내 준다. */
  private feedbackParts(): FeedbackParts {
    const scene = this;
    return {
      get impacts() { return scene.impacts; },
      get effects() { return scene.effects; },
      get audio() { return scene.combatAudio; },
      get hud() { return scene.hud; },
      get popups() { return scene.progressEffects; },
      get numbers() { return scene.damageNumbers; },
      get feel() { return scene.timeFeel; },
      // softenShake로 바꾼 카메라는 방향({ x, y })만 있어도 된다.
      get camera() { return scene.cameras.main as unknown as FeedbackParts['camera']; },
    };
  }

  private enemyCuesHost(): EnemyCuesHost {
    const scene = this;
    return {
      get now() { return scene.now; },
      get feedback() { return scene.feedback; },
      get hidden() { return !scene.player.alive || scene.dialogue.isOpen || !!scene.opening; },
      get festival() { return scene.playFestival; },
    };
  }

  /** 주인공의 전투가 장면에 바라는 것 (hero/HeroKit.ts). 어느 객체가 무엇을 쓰는지는 각 객체의 Host 형식에 있다. */
  private heroKitHost(): HeroKitHost {
    const scene = this;
    return {
      get now() { return scene.now; },
      get player() { return scene.player; },
      get rig() { return scene.player?.sprite instanceof HeroSprite ? scene.player.sprite : undefined; },
      get enemies() { return scene.enemies; },
      ground: {
        move: (x, y, dx, dy) => this.walkArea.move(x, y, dx, dy, this.scratch),
        hasClearPath: (x1, y1, x2, y2, step) => this.walkArea.hasClearPath(x1, y1, x2, y2, step),
      },
      get talking() { return scene.dialogue.isOpen; },
      get bound() { return !!(scene.mistThreads?.holds(scene.player) || scene.mistEffects?.bound); },
      get blockHeld() { return (scene.blockButton?.isDown ?? false) || scene.blockKeys.some(key => key.isDown); },
      get shield() { return scene.shield; },

      get feedback() { return scene.feedback; },
      get input() { return scene.heroInput; },
      get dodge() { return scene.dodge; },
      get attack() { return scene.heroAttack; },
      get guard() { return scene.guard; },
      get hurt() { return scene.heroHurt; },
      get absorb() { return scene.absorbSystem; },

      get stats() { return scene.stats; },
      get derived() { return scene.derived; },
      get passives() { return scene.passives; },
      get resonating() { return scene.resonating; },
      get weaponRank() { return scene.character.gear.rank.weapon; },
      get justDodgeWindow() { return scene.justDodgeWindow; },
      damageScale: () => this.resonanceDamage() * this.heroHurt.whetstoneDamageScale(this.now),
      mitigated: raw => mitigatedTaken(raw, this.takenScales()),
      taken: raw => this.heroHurt.taken(this.now, raw, this.takenScales()),

      get cracked() { return scene.afterglow.cracked; },
      absorbCap: max => this.afterglow.absorbCap(max),
      get resonancePower() { return scene.resonance.power; },
      resonanceCharge: () => this.resonanceCharge,
      setResonanceCharge: charge => this.setResonanceCharge(charge),
      showOrb: (at, charge) => this.showResonanceOrb(at, charge),

      dismissHint: () => this.dismissHint(),
      refreshHud: () => this.drawHud(),
      clearPresses: () => this.clearAttackInput(),
      dodgeCooldownMs: () => this.dodgeCooldownMs(),
      showDodgeReady: ready => this.dodgeButton.setEnabled(ready),
      flashScreen: (ms, red, green, blue) => this.cameras.main.flash(ms, red, green, blue),
      questEvent: event => this.questEvent(event.type === 'finisher' ? { ...event, map: this.mapId } : event),
      interruptSkills: () => {
        this.shatterSkill?.cancel();
        this.hero.flash.cancel(this.now);
      },
      record: (name, level, taken) => { this.damageLog = recordDamage(this.damageLog, { name, level }, taken); },
      died: () => this.onPlayerDeath(),

      heldAlly: () => {
        const held = this.mistThreads?.target;
        return held === this.player ? undefined : held;
      },
      untargetable: enemy => enemy === this.mistWeaver?.caster || enemy === this.holdoutCaster,
      cutStory: (sweep, trace, time) => this.cutStory(sweep, trace, time),
      resolveHit: (enemy, died, dirX, dirY, push) => this.resolveEnemyHit(enemy, died, dirX, dirY, push),
      flinch: enemy => enemy.onHit(this.now, this.walkArea, this.player),
      isBoss: enemy => enemy === this.boss,
      hasFinale: enemy => !!bossTitle(enemy.kind, enemy.midBoss),
      get finaleShowing() { return scene.bossHud?.cinematic === 'finale'; },
      bossRoar: enemy => this.startBossRoar(enemy),

      focusCompanion: (enemy, by) => this.focusCompanion(enemy, by),
      companions: () => this.companionFighters(),
      allies: () => [...this.npcs.filter(npc => !this.awayNpcs.has(npc)), ...this.companionFighters()],
      allyInjured: npc => { if (this.npcs.includes(npc)) this.syncDefenderRecovery(npc); },
      consumeWard: () => {
        if (!this.allies.consumeWard(this.now)) return false;
        this.guild.cue('ward');
        return true;
      },
      intercept: source => {
        const behind = fromBehind(this.player, attackVector(this.heroLook()), source);
        return this.companions.intercept(this.now, source, behind) ?? this.guild.intercept(this.now, source, behind);
      },
      waterWhip: (at, dirX) => this.gardenSkills?.whipImpact(at.x, at.y, dirX, this.now),
    };
  }

  preload(): void {
    preloadKeepingMemory(this, this.mapId, () => this.preloadMap(), retiredArt(this.quests));
  }

  /** 이 맵이 쓰는 그림을 모두 부른다. 여기서 부르지 않은 그림은 두 맵 뒤에 지워진다 (world/textureMemory.ts). */
  private preloadMap(): void {
    this.stages.choose(this.mapId, this.quests);
    this.stages.preload(this, this.quests, this.mapId);
    this.encounters.choose(this.mapId, this.quests);
    preloadHeroSprite(this, weaponVisualForRank(this.character.gear.rank.weapon), armorAppearanceStage(this.character.gear));
    preloadMineRescue(this);
    preloadImpactEffects(this);
    preloadRestArt(this, this.mapId);
    preloadCampfireArt(this, this.mapId);
    if (this.playFestival) {
      preloadFestival(this, true);
      preloadNpcStoryActions(this, 'sia', false, new Set([SIA_UNLIT_LANTERN]));
    }
    preloadIcons(this);
    // 습격 중에는 이 맵에 나올 모든 무리의 그림을 미리 읽는다(대화 뒤 다음 무리가 바로 나타난다).
    const readSave = (key: string) => { try { return this.storage?.getItem(key) ?? null; } catch { return null; } };
    preloadBountyArt(this, activeBountiesOnMap(parseBountySave(readSave(BOUNTY_SAVE_KEY)), this.quests, this.mapId));
    preloadMonsters(this, [...this.map.enemies, ...this.duskSpawns(), ...ferryNightSpawns(this.quests, this.mapId), ...riverAnglerPreload(this.quests, this.mapId), ...chapterThreeSpawnsAnyStep(this.quests, this.mapId), ...this.encounters.preloadSpawns(this.quests, this.mapId, readSave), ...this.previewMonsters()]);
    // 개발용 갈대밭의 안개를 잣는 자 연습. 안개섬 버티기의 그림은 안개섬 연출(ISLAND_STAGE)이 불러 둔다.
    if (this.previewMistWeaver) {
      preloadMistWeaverEffects(this);
      preloadMistWeaverClones(this);
      preloadFogEncounter(this);
    }
    preloadVillage(this, this.map);
    const preview = this.previewNpcGroup;
    this.loadCompanion();
    // 로웬의 바깥 맵과 실내(world/interiors.ts)에는 하루 동안 마을 사람 누구나 올 수 있다.
    const isRowen = this.mapId === 'village' || this.mapId === 'south-field' || this.mapId === 'west-forest' || this.mapId === 'east-stream'
      || !!this.map.interior;
    const mapGuards = guardsForMap(this.mapId);
    const neededNpcs = [
      ...this.map.npcs,
      ...mapGuards,
      ...chapterNpcs([...this.map.npcs, ...mapGuards], this.quests, this.mapId),
      ...chapterTwoNpcs(this.quests, this.mapId),
      ...(isRowen ? [...NPCS, FERN] : []),
      ...(this.playFestival ? festivalNpcs() : []),
      ...(preview ? chapterTwoPreviewNpcs({ x: 0, y: 0 }) : []),
      ...(this.mapId === 'mist-island' || this.mapId === 'ferry-village' || this.mapId === 'east-bank'
        ? chapterTwoPreviewNpcs({ x: 0, y: 0 }).filter(n => n.id === 'evan' || n.id === 'joan' || n.id === 'morgan')
        : []),
      ...(this.companionId ? [companionNpcDef(this.companionId, { x: 0, y: 0 })] : []),
      ...(this.resumeEastBankCrossing && this.companionId !== 'joan' ? [companionNpcDef('joan', { x: 0, y: 0 })] : []),
      ...this.guild.partyNpcDefs(),
    ];
    preloadNpcs(this, neededNpcs, !!preview);
    if (isFerryArtPreview(preview)) preloadFerryArtPreview(this, preview);
    preloadStorySpotArt(this, this.mapId);
    preloadBronzeArt(this, this.mapId);
    preloadDialogue(this, this.mapId, !!preview);
    preloadItemIcons(this);
  }

  create(): void {
    createPlaceholderArt(this);
    registerBronzeArt(this);
    this.walkArea = buildMap(this, this.map);
    // 맵에 등록된 연출(world/stages/registry.ts)은 맵을 그린 바로 뒤에 만든다.
    this.stages.create(this.stageContext());
    this.encounters.create(this.encounterHost());
    if (this.map.waterPuddles) this.waterPuddles = new WaterPuddles(this);
    this.mobGroundZones = new MobGroundZones(this);
    this.invalidateNavigation();
    this.bossHud = new BossHud(this);
    this.buildCharacters();
    this.drawStoryProps();
    const preview = this.previewNpcGroup;
    if (isFerryArtPreview(preview)) drawFerryArtPreview(this, preview, this.map.spawn);
    this.effects = new CombatEffects(this);
    this.impacts = new ImpactEffects(this);
    this.absorbSystem.build();
    this.afterglow.enter(this.mapId, this.now);
    this.allies.build();
    this.shatterSkill = new ShatterSkill(this, this.shatterHost());
    this.buildUi();
    this.damageNumbers = new DamageNumbers(this);
    this.progressEffects = new ProgressEffects(this);
    this.upgradeCelebration = new UpgradeCelebration(this, () => {
      if (this.menuOpen()) this.clearHoldInputs();
      else this.onResume();
    });
    this.dialogue = new DialogueBox(this);
    this.dialogueLogKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.H);
    this.panels = new GamePanels(this.panelsHost());
    this.guideCard = new GuideCard(this);
    this.rangeGuide = new RangeGuide(this);
    this.loadCompanion();
    this.loadSkills();
    this.companions.spawn();
    this.guild.spawnHuntParty(this.encounters.crewPosts());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.guild.destroy());
    this.drawChapterShade(this.scale.gameSize.width);
    if (chapterPhase(this.quests) === 'raid') {
      this.player.invulnerableUntil = 1500;
    }
    this.doorVisuals = new DoorVisuals(this, this.map);
    this.talkMarker = this.add
      .text(0, 0, '···', {
        fontFamily: 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#120c06',
        strokeThickness: 3,
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH_LIGHTING + 4)
      .setResolution(2)
      .setVisible(false);
    // 화면 틀(scenes/game/GameUi.ts)은 그리는 순서를 지키려고 몇 번에 나눠 만든다.
    this.ui.buildPause();
    registerItemIcons(this);
    this.ui.buildQuickBar();
    this.refreshSkillButtons();
    // 공명 버튼: 물약 칸 위(자리는 layout). 키 F.
    this.resonance.createUi(this, { ignore: this.ignoreCombatPress, sizeScale: sizeScale(this.settings.buttonSize) });
    this.ui.buildMapControls();
    // 보스가 나타나는 순간에 곡을 만드느라 멈칫하지 않게 미리 만들어 둔다.
    bgmPlayer.prepare('boss');
    this.refreshInventory();
    this.refreshQuests();
    this.layout();
    // 맵에 들어온 첫 화면부터 체력과 골드가 적혀 있게 한다. 나눠 그리는 것은 싸우는 동안의 일이다.
    sceneTurns(this).flush();
    if (this.stressCount > 0) this.perf = new PerfOverlay(this, () => this.npcs.length);

    // 태세 붕괴(기절) 적 위에 표시하는 브레이크 일섬 조준 표식
    this.breakReticle = new BreakReticle(this);

    this.setCameraBounds();
    // 흔들림은 프레임마다 튀지 않고 이어지는 움직임으로 (core/cameraKick.ts)
    softenShake(this.cameras.main);
    // roundPixels=false: 화면 확대 때 픽셀 스냅이 켜졌다 꺼지며 화면 전체가 1px 튀는 현상과
    // 느린 추적 시 1px 계단 끊김을 없앤다.
    this.cameras.main.startFollow(this.player, false, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y);
    // 전투 시작 첫 프레임에 7,700셀 NavGrid를 동기 생성하며 툭 멈추지 않게 맵 로드 시 미리 구축한다.
    // 조용한 보스/이벤트 전투 맵(enemies.length === 0)에서도 사건이 있으면 미리 구축한다.
    if (this.enemies.length > 0 || this.encounters.activeIds.length > 0) this.rebuildNavigation();
    if (this.fromTitle) this.cameras.main.fadeIn(TITLE_FADE_MS, 0, 0, 0);
    else if (this.arrival) this.cameras.main.fadeIn(this.arrivalFadeInMs ?? TRAVEL_FADE_MS, 0, 0, 0);
    if (this.playOpening) this.cutscenes.opening();
    else if (this.playFestival) this.cutscenes.festival();
    else if (this.awakenOnCreate) this.transitions.awaken();
    else if (this.resumeEastBankCrossing) {
      if (!this.companionId) this.setCompanion('joan');
      this.transitions.eastBankCrossing();
    }
    if (this.mapId === 'east-bank' && this.quests['rising-boat']?.status === 'done' && !this.visited.has('east-bank')) {
      this.visited.add('east-bank');
      this.saveVisited();
    }

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.clearHoldInputs, this);
    // 앱을 내리거나 다른 앱으로 넘어가면 돌아왔을 때 일시정지 상태로 보여 준다.
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.openPause, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.clearHoldInputs, this);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.openPause, this);
      this.ui.destroy();
      this.registry.set('quick-item-cooldown', this.economy.useCarryMs(this.now));
      this.transitions.closeCampfire(false);
      this.miniGame?.destroy();
      this.shatterSkill?.destroy();
      this.stages.destroy();
      this.encounters.destroy();
      this.resetState();
    });
    this.layout();

    if (import.meta.env.DEV && new URLSearchParams(location.search).has('debug')) this.drawDebug();
  }

  update(_time: number, delta: number): void {
    this.perf?.update(delta);
    // 히트스톱이나 일시정지로 게임 시계가 멈추면 불꽃도 그 자리에 멈춘다.
    this.impacts?.update(this.now, delta);
    if (this.player) {
      const pausedUi = this.menuOpen() || this.traveling;
      this.minimap?.update(delta, this.player, this.collectMinimap, pausedUi);
      const exitHidden = !this.player.alive || pausedUi || !!this.opening;
      const activeDoor = exitHidden ? undefined : this.interaction.doorTarget();
      this.exitHint?.update(this.player, exitHidden, (exit) => this.exitBlockReason(exit), activeDoor);
      if (!pausedUi) {
        this.doorVisuals?.updateFloor(this.now, activeDoor?.enter
          ? { x: activeDoor.x, y: activeDoor.y, leaving: !activeDoor.enter.to.startsWith('in-') }
          : undefined);
      }
    }
    this.setQuickButtonsVisible(!!this.player?.alive && !this.menuOpen() && !this.opening);
    this.combatGuide.highlight(this.time.now);
    // 게임 안의 모든 시간 계산은 이 시계 하나만 쓴다.
    // 프레임이 끊겨도 이동 거리와 타이밍이 서로 어긋나지 않게 하기 위해서다.
    const step = Math.min(delta, 50);
    // 60/90/120Hz 화면이나 프레임 변동에서도 카메라 추적 속도를 일정하게 유지한다.
    if (step !== this.lastCamStep) {
      this.lastCamStep = step;
      this.lastCamLerp = 1 - Math.pow(1 - 0.12, step / (1000 / 60));
      this.cameras.main.setLerp(this.lastCamLerp, this.lastCamLerp);
    }
    // A rest shot owns the render clock while the game and inputs are frozen.
    if (this.transitions.update(step)) return;
    if (this.miniGame && !this.dialogue.isOpen) {
      const pauseHit = this.pauseKeys.some(key => Phaser.Input.Keyboard.JustDown(key));
      const notebook = this.panels?.notebook.made;
      if (notebook?.isOpen) {
        if (pauseHit) notebook.close();
        return;
      }
      if (pauseHit) this.onBackButton();
      if (this.panels?.pause.made?.isOpen) return;
      frameRate.fps = PLAY_FPS;
      const pressed = this.attackKeys.map(key => Phaser.Input.Keyboard.JustDown(key)).some(Boolean);
      this.miniGame.update(step, { move: this.readInput(), held: this.attackKeys.some(key => key.isDown), pressed });
      return;
    }
    if (this.traveling) return;
    this.updateResonanceGrowth();
    if (this.guild.awaitingNews && this.quietForCards()) this.guild.tellNews();
    // 메뉴·대화·창이 열려 게임이 멈춰 있는 동안에는 덜 자주 그린다(발열·전력).
    frameRate.fps = this.menuOpen() ? IDLE_FPS : PLAY_FPS;

    // 일시정지 중에는 게임 시계를 멈춘다. Esc는 메뉴에서 한 단계 뒤로.
    let escape = false;
    for (const key of this.pauseKeys) {
      if (Phaser.Input.Keyboard.JustDown(key)) escape = true;
    }
    // 오프닝 중 Esc는 건너뛰기다. 축제 건너뛰기로 즉시 travel이 시작되면 그 프레임에 전투 UI를 다시 켜지 않는다.
    if (this.opening && escape) {
      this.opening.skip();
      escape = false;
      if (this.traveling) return;
    }
    const input = this.overlayInput(step, escape);
    if (this.overlays.update(input)) return;
    // C/I와 캐릭터 버튼은 캐릭터 창을, M은 전체 지도를, O는 퀘스트 창을 연다.
    if (this.characterButton?.consumePress()) this.openCharacterPanel('status');
    else if (input.character) this.openCharacterPanel(input.character);
    if (this.panels?.character.made?.isOpen) return;
    if (input.map) {
      this.openWorldMap();
      return;
    }
    if (input.quest) {
      this.openQuestJournal();
      return;
    }
    if (this.pauseButton.consumePress() || escape) {
      this.openPause();
      return;
    }

    // 수련 연습이 막 시작됐으면 시스템 안내 창을 한 번 띄운다.
    if (this.combatGuide.showIfNew()) return;

    // 패링·공격·처치 카메라 줌 펀치는 실제 시간으로 움직여 히트스톱 순간에도 즉각 반응한다.
    const zoom = this.timeFeel.stepZoom(step);
    if (zoom !== undefined) this.cameras.main.setZoom(zoom);

    // 타격 순간에는 게임 시간을 아주 잠깐 멈추고(히트스톱), 저스트 회피·정밀 패링 뒤에는 느리게 흘린다.
    // 적·플레이어·주인공 그림·타이머가 모두 이 시간을 따르므로 서로 어긋나지 않는다.
    const queuedBlockPress = this.heroInput.bufferBlock(
      !this.opening && !this.traveling && !this.menuOpen() && this.player.alive,
      this.blockButton?.hasPendingPress ?? false, step);
    if (queuedBlockPress || this.heroInput.parryBufferLeft > 0) {
      // 직전 공격·패링 히트스톱 중에 새 막기 입력이 들어오면(피격 경직 중이 아니고 막기 가능할 때)
      // 남은 히트스톱을 즉시 풀어 공격 캔슬 패링·연속 패링이 딜레이 없이 즉각 반응한다.
      if (this.now >= this.guard.parryReadyAt && this.now >= this.hero.damage.hitstunUntil) {
        this.timeFeel.releaseForParry();
      }
    }
    this.hud.setSlowMotion((1 - this.timeFeel.slowMotionScale()) / (1 - JUST_DODGE.slowScale));
    // 패링 슬로우아웃은 히트스톱이 풀린 직후부터 카운트해 여운을 남긴다(TimeFeel.advance).
    const gameStep = step * this.timeFeel.advance(step);
    // 멈춘 동안에는 아무것도 진행하지 않는다. 눌린 입력은 그대로 남아 있다가 다음 프레임에 처리된다.
    if (gameStep === 0) return;

    if (this.player.sprite instanceof HeroSprite) this.player.sprite.advance(gameStep);

    this.now += gameStep;
    const time = this.now;
    const dt = gameStep / 1000;

    this.effects.update(time);
    this.cutscenes.update(time);
    this.bossRematch.update();
    if (this.traveling) return;
    this.fogApparition?.update(time);
    this.islandStage?.update(time, { x: this.player.x, y: this.player.y, facing: this.player.facing }, this.holdout?.shadowBodies);
    this.stages.update(time, dt);
    this.updatePond(time);
    this.cutscenes.updateFestivalRaiders(time, gameStep);
    this.updateRespawns(time);
    this.updateBoss(time, dt);
    this.monsterNotebook.update(time, this.player, this.enemies);
    this.updateAfterglow(time);
    this.updateInteraction();
    if (this.traveling || this.menuOpen()) return;
    // 연출이 시작되면 하던 발도를 바로 거둔다.
    if (this.opening) this.hero.flash.cancel(time);
    // 보스가 포효하는 동안이나 발도 중에는 이동과 공격을 잠그고 연출을 진행한다.
    if (time < this.bossRoarUntil) {
      this.player.setMotion(false);
      this.clearAttackInput();
      this.dodgeButton?.consumePress();
      this.ui.clearDodgeKey();
      this.heroInput.dropBlock();
      this.blockButton?.consumePress();
    } else if (this.hero.flash.active && !this.opening) {
      this.player.setMotion(false);
      this.clearAttackInput();
      this.dodgeButton?.consumePress();
      this.ui.clearDodgeKey();
      this.shield?.clear();
      this.heroInput.dropBlock();
      this.blockButton?.consumePress();
      this.hero.flash.update(time);
      this.encounters.afterHero(time, dt);
    } else {
      this.updatePlayer(time, dt);
      // 패링·회피 캔슬이 먼저 처리된 뒤에 공격 전진을 진행해 캔슬 프레임에 앞으로 미끄러지지 않게 한다.
      this.hero.blade.updateLunge(time);
      this.hero.painter.update(time);
      if (this.checkExit()) return;
      this.updateStealth(time, dt);
      this.updateMistWeaver(time);
      // 안개섬 종 버티기처럼 주인공이 움직인 뒤에 도는 전투 사건 (scenes/game/encounters/)
      this.encounters.afterHero(time, dt);
      this.hero.blade.update(time);
    }
    this.updateNpcCombat(time, dt);
    this.updateCompanion(time, dt);
    if (this.guild.isInHunt) {
      this.guild.update(time, dt, {
        enemies: this.enemies,
        cutscene: !!this.opening,
        posts: this.encounters.crewPosts(),
        acts: (npc, scale) => this.allyActs(npc, time, () => Math.max(1, Math.round(companionDamage(this.stats.damageMin, this.stats.damageMax, false) * scale))),
        allies: () => this.combatAllies(),
        support: this.allies,
        dust: (x, y, count, spread) => this.impacts.dust(x, y, count, time, spread),
        popup: (x, y, text, color) => this.progressEffects.showPopup(x, y, text, color),
      });
    }
    this.allies.update(time, SNARE_REARM_MS);
    // 3·4장 일반 몬스터 무리 측면 포위 + 길찾기(실제로 NavGrid로 추격하는 적이 있을 때만 구축·갱신)
    let activeMobAttackers = 0;
    let hasNavChaser = false;
    for (const e of this.enemies) {
      if (!e.character.alive) continue;
      if (e.needsNav) hasNavChaser = true;
      if (!e.boss && !e.midBoss && isMidLateMob(e.kind) && e.midAttack) activeMobAttackers++;
    }
    if (hasNavChaser) {
      if (!this.nav) this.rebuildNavigation();
      if (time >= this.nextNavAt) {
        // 전투 반경(44셀 ≈ 1408px) 안만 국소 BFS 탐색해 매 180ms마다 전체 맵을 훑는 비용을 줄인다.
        this.nav!.setTarget(this.player.x, this.player.y, 44);
        this.nextNavAt = time + 180;
      }
    }
    let flankSlot = 0;
    const fighters = this.fightersBuf;
    fighters.length = 0;
    this.companions.fillFighters(fighters);
    this.guild.fillFighters(fighters);
    for (const enemy of this.enemies) {
      // 발도에 베인 적은 칼집에 칼을 꽂을 때까지 그 자리에 멈춘다.
      if (this.hero.flash.holds(enemy)) {
        enemy.character.setMotion(false);
        enemy.character.knockback.set(0, 0);
        continue;
      }
      const defender = this.defenderTarget(enemy, fighters);
      let quarry: { x: number; y: number; alive: boolean } | undefined;
      if (defender) {
        this.defenderBuf.x = defender.x;
        this.defenderBuf.y = defender.y;
        this.defenderBuf.alive = defender.canFight;
        quarry = this.defenderBuf;
      } else {
        quarry = this.encounters.quarry(enemy);
      }
      let pack: { slot: number; allyAttacking: boolean } | undefined;
      if (!enemy.boss && !enemy.midBoss && isMidLateMob(enemy.kind) && enemy.character.alive) {
        this.packBuf.slot = flankSlot++;
        this.packBuf.allyAttacking = activeMobAttackers > 0 && !enemy.midAttack;
        pack = this.packBuf;
      }
      enemy.update(time, dt, this.player, this.walkArea, this.nav, this.onEnemyStrike, this.onBossHazard,
        quarry, this.onEnemyGlint, pack);
      if (enemy.takeSwingCue() && enemy.character.alive) this.cues.swing(enemy);
      const impactCue = enemy.takeBossImpactCue();
      if (impactCue && enemy.character.alive) this.cues.bossImpact(enemy, impactCue);
      if (enemy.takePhaseTwoCue() && enemy.character.alive) this.cues.midBossPhaseTwo(enemy);
      const snailTrail = enemy.takeSnailTrail();
      if (snailTrail) this.mobGroundZones?.addSlick(snailTrail.x, snailTrail.y, time);
      const gravityDrop = enemy.takeGravityDrop();
      if (gravityDrop) this.mobGroundZones?.addGravity(gravityDrop.x, gravityDrop.y, time);
      const stone = enemy.takeFallenStone();
      if (stone) this.mobGroundZones?.addStone(stone.x, stone.y, time);
      if (enemy.kind !== 'river-fish-hunter' && !enemy.rooted) this.applyKnockback(enemy.character, dt);
    }
    this.mobGroundZones?.update(time, { obstacles: this.walkArea.obstacles, bodies: () => this.groundedBodies() });
    this.hero.flash.updateSevers(time);
    if (!this.hero.flash.holding) this.separateEnemies(dt);
    for (const npc of this.npcs) {
      if (!this.awayNpcs.has(npc) && !this.mistThreads?.holds(npc)) {
        npc.update(time, dt, this.player, this.walkArea, this.npcCanStand);
      }
    }
    this.finishLeavingNpcs();
    for (const door of this.doorMarkers) if (door.marker) door.text.setY(door.spot.y - 150 - Math.abs(Math.sin(time / 320)) * 8);
    this.applyKnockback(this.player, dt);
    this.player.setInvulnerableBlink(time < this.hero.damage.blinkUntil, time);
    this.absorbSystem.updateShots(time, dt);
    this.absorbSystem.update(time);
    this.updateInternalHeal(time, dt);
    this.hero.style.update(time, dt);
    this.updateBreakReticle(time);
    this.updateCombatCamera(time, dt);
    this.damageNumbers.update(gameStep);
    this.updatePotion(time);
    this.updateSkill(time, gameStep);
    this.updateResonance(time);
    this.updateCombatCooldowns(time);
  }

  /** 습격 때만 전투에 참여한다. 평소 NPC 순찰과 축제 연출은 기존 제어를 유지한다. */
  private updateNpcCombat(time: number, dt: number): void {
    let targets: { id: number; x: number; y: number; alive: boolean; attacking: boolean }[] | undefined;
    let allies: NpcCombatAlly[] | undefined;
    for (const npc of this.npcs) {
      if (!npc.isFighter || this.awayNpcs.has(npc) || this.mistThreads?.holds(npc)) continue;
      this.syncDefenderRecovery(npc);
      if (!npc.combatControlled) continue;
      if (!targets) {
        targets = this.enemies.map((enemy, id) => ({
          id, x: enemy.character.x, y: enemy.character.y,
          alive: enemy.character.alive && !enemy.untouchable, attacking: enemy.state === 'windup',
        }));
      }
      if (!allies) allies = this.combatAllies();
      npc.updateCombat(time, dt, targets, this.walkArea, this.npcCanStand, this.allyActs(npc, time), allies);
    }
  }

  /** 싸우는 아군 한 사람의 행동(치기·쏘기·축복·덫). 동료는 damageFor로 피해를 바꾼다. */
  private allyActs(npc: Npc, time: number, damageFor?: (enemy: Enemy) => number): NpcCombatActs {
    return this.allies.acts(npc, time, damageFor);
  }

  /**
   * 보조 유형이 축복할 아군 목록. id 0은 주인공, 1부터는 싸우는 아군(수비대·동료) 순서.
   * AllySystem.bless가 같은 순서로 찾는다.
   */
  private combatAllyNpcs(): Npc[] {
    return [...this.npcs.filter(n => n.canFight && !this.awayNpcs.has(n)), ...this.companionFighters()];
  }

  private combatAllies(): NpcCombatAlly[] {
    return this.allies.allies(this.now);
  }

  /** 주인공이 보조 유형의 축복을 받고 있는지 (주는 피해 +10%, 받는 피해 -10%) */
  private get heroBlessed(): boolean { return this.allies?.heroBlessed(this.now) ?? false; }

  /** 브라우저 테스트와 장면의 옛 이름: 덫은 AllySystem에 있다. */
  private get allyTraps(): readonly AllyTrap[] { return this.allies?.traps ?? []; }
  private get trapBoundUntil(): ReadonlyMap<Enemy, number> { return this.allies?.boundUntil ?? NO_BOUND; }

  private readonly allyHost: AllyHost = (() => {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const scene = this;
    return {
      scene,
      get hero() { return scene.player; },
      get enemies() { return scene.enemies; },
      allyNpcs: () => scene.combatAllyNpcs(),
      strike: (npc: Npc, enemy: Enemy, damage: number, time: number, push?: number) => scene.allyStrike(npc, enemy, damage, time, push),
      popup: (x: number, y: number, text: string, color: string) => scene.progressEffects.showPopup(x, y, text, color),
      dust: (x: number, y: number, count: number, time: number, spread: number) => scene.impacts.dust(x, y, count, time, spread),
      heroAfflicted: (now: number) => scene.heroHurt.slowed(now) || scene.heroHurt.marked(now),
      cleanseHero: () => scene.heroHurt.cleanse(),
      artName: (npc: Npc, art: 'cleanse' | 'ward' | 'spent') => scene.guild.artName(npc, art),
    };
  })();

  private readonly absorbHost: AbsorbHost = (() => {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const scene = this;
    return {
      graphics: (depth?: number) => {
        const g = scene.add.graphics();
        return depth === undefined ? g : g.setDepth(depth);
      },
      get hero() { return scene.player; },
      blade: () => scene.player.sprite instanceof HeroSprite ? scene.player.sprite.getBlade() : undefined,
      suppressBladeGlow: () => weaponSlashPalette(scene.character.gear.rank.weapon, scene.resonating).glowWrap,
      swing: () => scene.player.isAttacking ? scene.hero.blade.trace?.absorb : undefined,
      get enemies() { return scene.enemies; },
      shotImmune: (enemy: Enemy) => enemy === scene.mistWeaver?.caster || enemy === scene.holdoutCaster,
      clearPath: (x1: number, y1: number, x2: number, y2: number) => scene.walkArea.hasClearPath(x1, y1, x2, y2),
      heroDamageMax: () => scene.stats.damageMax,
      resonanceDamage: () => scene.resonanceDamage() * scene.heroHurt.whetstoneDamageScale(scene.now),
      get impacts() { return scene.impacts; },
      hud: (info: HudAbsorbInfo | undefined) => scene.hud?.setAbsorb(info),
      callout: (text: string, style: { color: string; stroke: string; scale: number }) => scene.hud.showCallout(text, style),
      popup: (x: number, y: number, text: string, color: string) => scene.progressEffects.showPopup(x, y, text, color),
      showDamage: (x: number, y: number, amount: number, color: string, size?: number, dirX?: number) => scene.feedback.damage(x, y, amount, color, size, dirX),
      resolveHit: (enemy: Enemy, died: boolean, dirX: number, dirY: number, push: number) => scene.resolveEnemyHit(enemy, died, dirX, dirY, push),
      bossRoar: (enemy: Enemy) => scene.startBossRoar(enemy),
    };
  })();

  /** 칼에 담긴 힘 (화면 테스트가 읽고 넣는다) */
  private get absorb(): AbsorbState { return this.absorbSystem?.state ?? NO_ABSORB; }
  private set absorb(state: AbsorbState) { this.absorbSystem.state = state; }
  private get reflectedShots(): readonly ReflectedShot[] { return this.absorbSystem?.shots ?? []; }
  private get allyPools(): readonly AllyPool[] { return this.absorbSystem?.pools ?? []; }

  private syncDefenderRecovery(npc: Npc): void {
    if (!npc.isFighter) return;
    const phase = chapterPhase(this.quests);
    if (phase === 'raid' && npc.downed && !this.defenderInjuries.has(npc.def.id)) {
      this.defenderInjuries.add(npc.def.id);
      saveDefenderInjuries(this.storage, this.defenderInjuries);
    }
    const recovery = this.playFestival ? undefined : defenderRecovery(npc.def.id, this.quests, this.defenderInjuries);
    const action = recovery === 'rest' || recovery === 'sentry' ? recovery : undefined;
    if (action !== undefined && (!npc.isRecovering || npc.currentStoryAction !== action)) npc.setRecovery(action);
    else if (action === undefined && npc.isRecovering) npc.setRecovery();
    npc.setBattle(phase === 'raid' && !this.playFestival && !action, recovery === 'injured');
  }

  /** 아군(수비대·동료)의 일격이 적에게 닿았다. 처치·다음 무리·경험치는 주인공의 일격과 같은 경로로 처리한다. */
  private allyStrike(npc: { readonly x: number; readonly y: number }, enemy: Enemy, damage: number, time: number, push: number = NPC_COMBAT.knockback): void {
    if (!enemy.character.alive || enemy.untouchable) return;
    const c = enemy.character, distance = Math.hypot(c.x-npc.x, c.y-npc.y) || 1;
    const dx = (c.x-npc.x)/distance, dy = (c.y-npc.y)/distance;
    const scripted = enemy.scriptedContact(npc.x, npc.y, false, { x: c.x, y: c.y - 65, time });
    if (scripted?.blocked) {
      if (scripted.popup) this.feedback.popup(c.x, c.y - 135, scripted.popup, scripted.color ?? '#bfe8ff');
      return;
    }
    const taken = monsterDamageTaken(Math.round(damage * staggerDamageMultiplier(enemy.stagger) * (enemy.damageTakenScale ?? 1)), enemy.stats.defense);
    const died = c.hurt(taken);
    this.feedback.damage(c.x, c.y-95, taken, '#bfe9ff', 26);
    this.impacts.impact(c.x, c.y-65, dx, dy, 'normal', time, c.y);
    this.resolveEnemyHit(enemy, died, dx, dy, push);
  }

  private defenderTarget(enemy: Enemy, fighters?: readonly Npc[]): Npc | undefined {
    // 호통(손님 브람)에 시선이 끌린 적은 보스라도 그 사람을 노린다.
    const taunter = this.allies.tauntedBy(enemy, this.now);
    if (taunter) return taunter;
    // 보스와 중간 보스는 주인공만 노린다.
    if (enemy.boss || enemy.midBoss) return;
    const isRaid = this.raidEnemies.has(enemy);
    const companions = fighters ?? this.companionFighters();
    if (!isRaid && companions.length === 0) return;
    const c = enemy.character;
    const playerDistance = Math.hypot(this.player.x - c.x, this.player.y - c.y);
    let best: Npc | undefined;
    let bestDist = Math.min(NPC_COMBAT.engageRadius, playerDistance);
    const checkList = (list: readonly Npc[]) => {
      for (const npc of list) {
        if (!npc.canFight) continue;
        const d = Math.hypot(npc.x - c.x, npc.y - c.y);
        if (d < bestDist && this.walkArea.hasClearPath(c.x, c.y, npc.x, npc.y)) {
          bestDist = d;
          best = npc;
        }
      }
    };
    if (isRaid) checkList(this.npcs);
    if (companions.length > 0) checkList(companions);
    return best;
  }

  private npcById(id: string): Npc | undefined { return this.npcs.find(npc => npc.def.id === id); }

  // ---------------------------------------------------------------- 월드

  private get previewMonsterKey(): string | null {
    return import.meta.env.DEV ? new URLSearchParams(location.search).get('monsters') : null;
  }

  private get previewMistWeaver(): boolean {
    return this.mapId === 'reed-swamp' && this.previewMonsterKey === 'mist-weaver';
  }
  /**
   * 개발용: ?monsters=종류 로 2장 몬스터의 원화와 동작을 확인한다.
   * 배포판에는 적용하지 않는다.
   */
  private previewMonsters(): Array<{ key: EnemyKey; x: number; y: number }> {
    const key = this.previewMonsterKey;
    const s = this.map.spawn;
    if (key === 'river-fish-hunter') return this.mapId === 'reed-swamp' ? [{ key, x: 935, y: 405 }] : [];
    if (key === 'foundry-waterdrop-mushroom' && this.mapId === 'reed-swamp') return [{ key, x: s.x, y: s.y - 145 }];
    if (this.mapId === 'reed-swamp' && (key === 'mist-phantom' || key === 'mist-weaver')) {
      return [{ key, x: s.x + 245, y: s.y }];
    }
    // 아무 몬스터나 셋을 시작 자리 둘레에 둔다(연타·흡수 확인용). 안개를 잣는 자와 슬라임은 빼고.
    if (!key || !(key in MONSTERS) || key === 'mist-weaver' || key === 'slime') return [];
    return [-260, 0, 260].map((dx) => ({ key: key as EnemyKey, x: s.x + dx, y: s.y - 260 }));
  }

  private get previewNpcGroup(): CastPreviewGroup | undefined {
    if (!import.meta.env.DEV || this.mapId !== 'east-stream') return undefined;
    const group = new URLSearchParams(location.search).get('npcs');
    return isCastPreviewGroup(group) ? group : undefined;
  }

  private buildCharacters(): void {
    // 사냥터 몬스터는 그 맵의 권장 레벨 범위를 차례로 받는다. 해 질 무렵의 나방은 따로 정한 레벨.
    // 퀘스트 12의 진흙 아가리가 깨어 있는 동안 늪에는 다른 마물이 나오지 않는다.
    if (!this.encounters.quietMap()) {
      // 1장 「셋이서 만드는 등불」 동안 개울가의 마물은 레벨이 낮다.
      const levels = lanternAreaLevels(this.quests, this.mapId);
      this.map.enemies.forEach((spawn, i) => this.enemies.push(new Enemy(this, spawn.key, spawn.x, spawn.y, spawnLevel(this.mapId, i, levels))));
    }
    for (const spawn of this.duskSpawns()) this.enemies.push(new Enemy(this, spawn.key, spawn.x, spawn.y, DUSK_MOTH_LEVEL));
    this.storyFoes.spawnPhantoms(this.quests, this.mapId, FERRY_NIGHT_LEVEL);
    // 서브 8 강가의 낚시꾼: 물 마물 잡기 단계 동안 아래 선착장 둘레 물속에 셋이 있다.
    this.syncRiverAnglers();
    this.syncChapterThreeFoes();
    for (const spawn of this.previewMonsters()) this.enemies.push(new Enemy(this, spawn.key, spawn.x, spawn.y, 9));
    // 축제 연출 동안에는 마을 사람 모두가 광장의 잔치 자리에 있다.
    let defs = this.previewNpcGroup ? this.map.npcs
      : this.playFestival ? festivalNpcs() : [...chapterNpcs([...this.map.npcs, ...guardsForMap(this.mapId)], this.quests, this.mapId), ...chapterTwoNpcs(this.quests, this.mapId)];
    if (this.stressCount > 0 && this.mapId === 'village' && chapterPhase(this.quests) === 'day') {
      const area = this.walkArea, b = this.map.bounds;
      defs = [...defs, ...stressNpcs(this.stressCount, defs, Math.random, b, (x, y) => area.contains(x, y) && !findExit(this.map, x, y))];
    }
    this.npcs = defs.map((def) => {
      const npc = new Npc(this, def);
      this.syncDefenderRecovery(npc);
      return npc;
    });
    if (this.previewNpcGroup === 'innkeeper' && new URLSearchParams(location.search).get('sleepwalk') === '1') {
      const innkeeper = this.npcs[0];
      innkeeper.startSleepwalk([{ x: innkeeper.x + 260, y: innkeeper.y + 65 }]);
    }
    const group = this.previewNpcGroup;
    const action = group && new URLSearchParams(location.search).get('action');
    if (group === 'support' || group === 'all') {
      for (const npc of this.npcs) {
        if (npc.def.id === 'toby') {
          npc.setStoryAction(action === 'cocoon' || action === 'sleepwalk' ? action : action === 'idle' ? undefined : 'bellows');
        }
        if (npc.def.id === 'bell-ringer' && action !== 'idle') npc.setStoryAction('ring');
      }
    }
    if (group && action) {
      const id = new URLSearchParams(location.search).get('actor');
      const npc = this.npcs.find(n => n.def.id === id);
      if (npc?.def.id === 'toby' && action === 'sleepwalk') {
        npc.startSleepwalk([{ x: npc.x + 160, y: npc.y + 50 }]);
      } else if (npc && action === 'walk') {
        npc.setStoryAction();
        npc.walkTo([{ x: npc.x + 96, y: npc.y }]);
      } else {
        npc?.setStoryAction(action);
      }
    }
    if (action === 'joan-cocoon' || action === 'joan-awaken') {
      this.npcs.find(npc => npc.def.id === 'joan')?.setStoryAction(action === 'joan-cocoon' ? 'cocoon' : 'awaken');
    }
    // 맵 연출이 더하는 자리(배 타는 곳, 침대 …)는 맵의 자리 바로 뒤에 둔다.
    // 종소리의 밤의 잠든 여관 주인(걷기, 말 걸기 자리)은 나루 연출 FERRY_NIGHT가 맞춘다.
    this.interactables = [...this.map.interactables, ...this.stages.spots(this.quests), ...this.npcs.map((npc) => npc.spot)];
    for (const spot of this.map.interactables) {
      if (!spot.enter) continue;
      // 문 위의 퀘스트 표시: 진행 중 실내 인원이 바뀌어도(예: 습격 step 5 치유소 에일라) refreshQuests에서 갱신한다.
      const to = spot.enter.to;
      if (!isMapId(to) || !(MAPS[to].interior || MAPS[to].indoorThreshold)) continue;
      const inside = this.questDirector.peopleInside(to, this.map.id);
      const text = this.add.text(spot.x, spot.y - 150, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '40px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1a1008', strokeThickness: 7,
      }).setOrigin(0.5, 1).setDepth(DEPTH_LIGHTING + 2).setResolution(2).setVisible(false);
      this.doorMarkers.push({ spot, text, npcs: inside });
    }

    const start = this.arrival ?? this.map.spawn;
    this.player = new Character(this, start.x, start.y, {
      key: 'hero',
      name: HERO_NAME,
      level: this.progress.level,
      hero: true,
      scale: HERO_SCALE,
      labelOffset: HERO_SPRITE_HEIGHT * HERO_SCALE + 8,
      shadowWidth: 110,
      maxHp: this.stats.maxHp,
    });
    if (this.player.sprite instanceof HeroSprite) {
      this.player.sprite.wear(weaponVisualForRank(this.character.gear.rank.weapon), armorAppearanceStage(this.character.gear));
    }
    if (this.carriedHerb) {
      // 맵을 옮겨도 약초 기운은 이어진다.
      this.heroHurt.grantHerb(this.stats.maxHp);
      this.player.setMaxHp(this.stats.maxHp + this.heroHurt.herb, true);
    }
    // 공명 게이지는 저장해 두고, 공명 중에 맵을 옮기면 남은 시간을 이어 받는다.
    this.resonance.begin(this.now);
    if (this.carriedHp !== undefined) this.player.hp = Phaser.Math.Clamp(Math.round(this.carriedHp), 1, this.player.maxHp);
    // 플레이어 생성 후 습격 무리/보스 접근 대기를 동기화한다.
    this.encounters.built();
    const weaver = this.enemies.find(enemy => enemy.kind === 'mist-weaver');
    const weaverSprite = weaver?.character.sprite;
    if (this.previewMistWeaver && weaver && weaverSprite instanceof MonsterSprite) {
      // 안개섬 구현 전에는 갈대밭 미리보기에서 두 대상의 속박을 확인한다.
      const def = chapterTwoPreviewNpcs({ x: 0, y: 0 }).find(npc => npc.id === 'evan')!;
      const spawn = this.map.spawn;
      const evan = new Npc(this, { ...def, x: spawn.x + 145, y: spawn.y + 118 });
      this.npcs.push(evan);
      const effects = new MistWeaverEffects(this, weaver.character, this.player, {
        placeCaster: at => weaver.character.placeAt(at.x, at.y),
        showCaster: visible => weaver.character.setVisible(visible),
        showCallout: text => this.hud.showCallout(text),
        push: direction => {
          this.player.knockback.set(direction.x * ENEMY.knockback * 1.6, direction.y * ENEMY.knockback * 1.6);
          this.heroAttack.lunge = undefined;
        },
        bind: () => this.stopForMistBind(),
        damage: () => {
          const { taken, died } = this.hero.damage.take({ ...woundFrom(weaver, 1, undefined), damage: 5, source: '안개 고리', dot: true });
          this.combatAudio.playHeroHurt(false);
          this.impacts.hurtVignette(0.28, 170);
          this.feedback.damage(this.player.x, this.player.y - 125, taken, '#dec7ff', 37, 0);
          this.drawHud();
          if (died) this.onPlayerDeath();
        },
      }, this.now);
      this.mistWeaver = { caster: weaver, evan, threads: new MistThreads(this, weaverSprite, this.now), effects,
        clones: new MistWeaverClones(this), nextCloneAt: new URLSearchParams(location.search).get('clones') === '1' ? this.now + 1050 : Infinity,
        aimAtEvan: false, threadCasts: 0, nextSkillAt: Infinity, extraSkill: 0 };
      this.fogApparition = new FogApparition(this, SIA_APPARITION_SPOT);
      placePreviewBell(this);
      this.interactables.push(this.fogApparition.spot, SHRINE_BELL_SPOT);
    }
  }

  // ---------------------------------------------------------------- 맵 이동

  /** 현재 이 출구로 넘어갈 수 없는 이유. 열려 있으면 undefined. */
  private exitBlockReason(exit: MapExit): string | undefined {
    // 샘터 버티기처럼 전투 사건이 막는 출구
    const held = this.encounters.exitBlock();
    if (held) return held;
    // 보스전 중에는 출구 영역에 투명 벽을 세우는 대신 맵 이동만 막아 결계 안쪽이 깔끔하게 유지되게 한다.
    if (this.arena !== undefined || this.bossWarningEnd !== undefined || this.boss !== undefined) {
      return '보스를 물리치기 전에는 벗어날 수 없습니다';
    }
    return this.stages.exitBlock(exit, this.quests);
  }

  /** 발이 출구 영역에 들어가면 연결된 맵으로 옮겨 간다. 옮기기 시작했으면 true. */
  private checkExit(): boolean {
    const player = this.player;
    if (!player.alive) return false;
    const exit = findExit(this.map, player.x, player.y);
    if (!exit) return false;
    // 맵 연출이 독백으로 되돌려 보내는 출구 (예: 떠날 채비 전 동쪽 개울가 → 고갯길)
    const turnBack = this.stages.turnBack(exit, this.quests, player);
    if (turnBack) {
      player.placeAt(turnBack.at.x, turnBack.at.y);
      player.setMotion(false, -1);
      this.speak(turnBack.lines);
      return true;
    }
    const blockReason = this.exitBlockReason(exit);
    if (blockReason) {
      if (this.now - this.lastExitBlockCalloutAt >= 2000) {
        this.lastExitBlockCalloutAt = this.now;
        this.hud.showCallout(blockReason);
      }
      return false;
    }
    this.travel(exit);
    return true;
  }

  /** 맵 연출에 넘기는 좁은 창구. 값은 부를 때마다 장면에서 읽는다. */
  /** 전투 사건이 빌려 쓰는 장면의 것 (scenes/game/encounters/Encounter.ts) */
  private encounterHost(): EncounterHost<Enemy> {
    const scene = this;
    return {
      get mapId() { return scene.mapId; },
      quests: () => this.quests,
      hero: () => this.player,
      heroAlive: () => !!this.player?.alive,
      arrived: () => this.awakenOnCreate || this.fromTitle || this.arrival !== undefined,
      holdSpawns: () => !!this.playFestival,
      bossWarning: () => this.bossWarningEnd !== undefined,
      bossPresent: () => !!this.boss,
      spawn: point => {
        const enemy = new Enemy(this, point.key, point.x, point.y, point.level);
        this.enemies.push(enemy);
        return enemy;
      },
      spawnStory: (key, x, y, level, hpScale) => {
        const enemy = new Enemy(this, key, x, y, level);
        if (hpScale !== undefined && hpScale > 0 && hpScale !== 1) {
          enemy.character.setMaxHp(Math.max(1, Math.round(enemy.character.maxHp * hpScale)), true);
        }
        this.enemies.push(enemy);
        this.storyFoes.add(enemy);
        return enemy;
      },
      fighting: enemy => enemy.character.alive && enemy.state !== 'dead',
      warnBoss: (spawns, name, options) => this.bossFight.warn(this.now, spawns, name, options),
      clearMapFoes: () => {
        this.enemyRespawns.length = 0;
        for (const e of this.enemies) if (e.character.alive && !this.storyFoes.isStory(e)) e.kill();
      },
      midBossAlive: () => this.storyFoes.midBossAlive(),
      cutscene: () => !!this.opening,
      talking: () => this.dialogue.isOpen,
      arena: () => this.arena,
      walkable: (x, y) => this.walkArea.contains(x, y),
      puddle: (x, y, now, scale, lifeMs) => this.waterPuddles?.add(x, y, now, scale, lifeMs),
      gapBreach: (lane, now) => this.stages.get(GRABEN_CAMP_STAGE)?.breach(lane, now),
      dust: (x, y, count, now, spread) => this.impacts.dust(x, y, count, now, spread),
      shake: (ms, intensity) => this.cameras.main.shake(ms, intensity),
      companionId: () => this.companion?.def.id,
      gardenSkills: () => this.gardenSkills,
      callout: text => this.hud.showCallout(text),
      traveling: () => this.traveling,
      heroDodging: () => this.dodge.dodging(this.now),
      stopHero: () => this.player.setMotion(false),
      clearFoesExcept: kind => {
        for (const e of this.enemies) if (e.character.alive && e.kind !== kind) e.kill();
      },
      vanish: enemy => {
        enemy.destroy();
        const idx = this.enemies.indexOf(enemy);
        if (idx >= 0) this.enemies.splice(idx, 1);
      },
      openArena: (fixed, clearPeople) => this.openArena(fixed, clearPeople),
      closeArena: () => this.closeArena(),
      liftArena: () => this.liftArena(),
      showWarning: (name, now, subtitle, title) => this.bossHud?.showWarning(name, now, subtitle, title),
      updateWarning: now => this.bossHud?.updateWarning(now),
      hideWarning: () => this.bossHud?.hideWarning(),
      hideBossBar: () => this.bossHud?.hideBar(),
      titleCard: (name, title, now) => {
        // 이름 카드가 뜨는 때가 버티기 싸움의 시작이다: 결산도 여기서부터 잰다.
        this.bossTracker.start(now);
        this.bossHud?.showTitleCard(name, title, now);
      },
      fightOver: won => { this.bossRematch.finish(won, this.bossTracker.finish(this.now, this.hero.style.rank)); },
      holdoutBar: (progress, label, detail, markers) => this.bossHud?.setHoldout(progress, label, detail, markers),
      fightGuide: id => this.combatGuide.showFight(id),
      flash: (color, alpha, ms) => this.impacts.screenFlash(color, alpha, ms),
      record: event => this.questEvent(event),
      mindTrial: () => this.mindTraining.active,
      finishMindTrial: score => this.mindTraining.finish(score),
      heroFinishing: () => {
        const swing = this.hero.blade.trace;
        return !swing || swing.counter || !!swing.dash || swing.stage === PLAYER.combo.length - 1;
      },
      reopenMap: (at = { x: this.player.x, y: this.player.y }) => {
        this.travel({ to: this.mapId, arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
      },
      startMistHoldout: (now, events) => this.startHoldout(now, events),
      failMistHoldout: failure => this.failHoldout(failure),
      releaseCocoons: () => this.islandStage?.releaseCocoons(),
      heroHealth: () => ({ hp: this.player.hp, maxHp: this.player.maxHp }),
      setHeroFloor: hp => {
        if (!this.player) return;
        this.player.hpFloor = hp;
        // 체력 1로 결투에 들어섰을 때 첫 프레임에 바로 지지 않게 1만 올려 "한 대만 맞아도 진다"가 되게 한다.
        if (hp > 0 && this.player.hp <= hp) {
          this.player.hp = Math.min(this.player.maxHp, hp + 1);
          this.drawHud();
        }
      },
      endBoss: () => {
        this.bossFight.defeated();
        this.bossHud?.hideBar();
        this.bossRoarUntil = 0;
        this.liftArena();
      },
      readSave: key => {
        try { return this.storage?.getItem(key) ?? null; } catch { return null; }
      },
      writeSave: (key, value) => {
        try { this.storage?.setItem(key, value); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
      },
      giveGear: ids => this.economyUi.giveRewards(0, [], ids),
      poseNpc: (id, action) => { this.npcById(id)?.setStoryAction(action); },
      standNpc: (id, at) => {
        const npc = this.npcById(id);
        if (!npc) return;
        const talkable = this.interactables.includes(npc.spot);
        if (!at) {
          npc.setVisible(false);
          if (talkable) this.interactables = this.interactables.filter(spot => spot !== npc.spot);
          return;
        }
        npc.setVisible(true);
        npc.placeAt(at.x, at.y);
        npc.release();
        if (!talkable) this.interactables.push(npc.spot);
      },
      playScript: (steps, finish) => { if (!this.bossRematch.returning) this.cutscenes.script(steps, finish); },
      now: () => this.now,
      blizzard: () => this.stages.get(BLIZZARD_STAGE),
      swamp: () => this.stages.get(SWAMP_ESCAPE_STAGE),
      sanctum: () => this.stages.get(NORTH_SANCTUM_STAGE),
      wagon: () => this.stages.get(PILGRIM_GORGE_STAGE),
      ward: () => this.stages.get(WARD_VISITOR_STAGE),
      shields: () => this.stages.get(PLATEAU_FOOT_STAGE),
      hill: () => this.stages.get(STONE_GORGE_STAGE),
      mine: () => this.stages.get(OLD_MINE_STAGE),
      shutter: () => this.stages.get(SUNLIT_VILLAGE_STAGE),
      rescue: () => this.stages.get(SUNLIT_RESCUE_STAGE),
      heroSwinging: () => !!this.hero.blade.trace,
      allyBlow: (id, enemy, scale, name) => {
        const npc = this.npcById(id);
        if (!npc) return;
        this.feedback.popup(npc.x, npc.y - 190, name, '#ffe9b0');
        this.allyStrike(npc, enemy, this.stats.damageMax * scale, this.now);
      },
      turnTo: (at, map, caption) => this.transitionToMorning(at, map, caption),
      speak: (lines, done) => { if (!this.bossRematch.returning) this.speak(lines, done); },
      groundHit: hit => this.groundHit(hit),
      placeHero: at => {
        this.dodge.stop();
        this.player.setDodging(false);
        this.player.placeAt(at.x, at.y);
      },
      nudgeHero: at => this.player.placeAt(at.x, at.y),
      sound: cue => {
        if (cue === 'heavy') this.combatAudio.playHeavyImpact(true);
        else if (cue === 'frost-crack') this.combatAudio.playFrostCrack();
        else if (cue === 'roar') this.combatAudio.playRoar();
        else if (cue === 'warn') this.combatAudio.playGlint('dodge');
      },
      glint: (x, y, kind, leadMs) => {
        this.impacts.glint(x, y, this.now, kind, leadMs);
        this.combatAudio.playGlint(kind);
      },
      parryProjectile: (_from, dir, damage, _source, chargeOnly, label) => this.hero.parry.projectile({ dir, damage, chargeOnly: !!chargeOnly, label }),
      heroAct: () => {
        const swing = this.hero.blade.trace, { flash } = this.hero;
        if (flash.active || this.shatterSkill.active) return { step: 'heavy', at: 0 };
        if (this.dodge.dodging(this.now) && this.dodge.startedAt !== undefined) return { step: 'roll', at: this.dodge.startedAt };
        if (swing) return { step: swing.counter || swing.dash || swing.stage === PLAYER.combo.length - 1 ? 'heavy' : 'cut', at: swing.startedAt };
        return this.guard.blocking ? { step: 'guard', at: this.guard.parryStartedAt } : undefined;
      },
      heroGuard: () => {
        const g = this.guard;
        const blocking = g.blocking;
        const perfect = blocking && Math.max(0, this.now - g.parryStartedAt) <= Math.max(1, g.activePerfectWindowMs);
        return { blocking, perfect };
      },
      healHero: () => {
        if (!this.player) return;
        this.player.hp = this.player.maxHp;
        this.player.knockback.set(0, 0);
        this.player.invulnerableUntil = 0;
        this.player.endAttack();
        this.heroHurt.clearInternal();
        this.heroHurt.cleanse();
        this.mobGroundZones?.clear(this.walkArea.obstacles);
        this.drawHud();
      },
      finishGuildHunt: result => this.guild.finishHunt(result),
      heroLevel: () => this.progress.level,
      snared: enemy => this.allies.trapBound(enemy, this.now),
      blowFrom: (from, enemy, scale) => this.allyStrike(from, enemy, this.stats.damageMax * scale, this.now),
      hunt: () => this.stages.get(GUILD_HUNT_STAGE) ?? this.stages.get(GUILD_NIGHT_STAGE),
      yard: () => this.stages.get(GUILD_TOWN_STAGE),
      finishDrill: score => this.guild.finishDrill(score),
      returnToGuildTown: () => this.restartWithFade({ map: GUILD_TOWN_ID, ...(this.player ? { hp: this.player.maxHp } : {}) }),
      hurtCompanionIn: (inside, source, damage) => {
        let hurt = false;
        for (const npc of this.companionFighters()) {
          if (!inside(npc.x, npc.y)) continue;
          const result = npc.receiveCombatHit(this.now, source, damage);
          if (result === 'miss') continue;
          hurt = true;
          this.impacts.impact(npc.x, npc.y - 65, Math.sign(npc.x - source.x), 0, result === 'blocked' ? 'counter' : 'normal', this.now, npc.y + 2);
        }
        return hurt;
      },
    };
  }

  /** 대화 흐름(scenes/game/TalkFlow.ts)에 빌려 주는 장면의 일 */
  private cutsceneHost(): CutsceneHost {
    const scene = this;
    return {
      scene: this,
      get now() { return scene.now; },
      get storage() { return scene.storage; },
      get hero() { return scene.player; },
      get npcs() { return scene.npcs; },
      npcById: id => this.npcById(id),
      addExtra: npc => { this.npcs.push(npc); },
      get map() { return scene.map; },
      walkable: (x, y) => this.walkArea.contains(x, y),
      get shade() { return scene.chapterShade; },
      get ferryFog() { return scene.ferryFog; },
      cameraOffsetY: CAMERA_FOLLOW_OFFSET_Y,
      clearAttackInput: () => this.clearAttackInput(),
      clearCallouts: () => this.hud.clearCallouts(),
      stopJoystick: () => this.joystick.vector.set(0, 0),
      say: (lines, done, onLine) => this.dialogue.open(lines, done, onLine),
      closeDialogue: () => { if (this.dialogue.isOpen) this.dialogue.close(); },
      setHint: text => this.hud.setHint(text),
      hideButtons: () => {
        this.attackButton.setVisible(false);
        this.pauseButton.setVisible(false);
        this.characterButton?.setVisible(false);
        this.hideTalkMarker();
      },
      resume: () => this.onResume(),
      refreshQuests: () => this.refreshQuests(),
      kiteFlown: () => this.questEvent({ type: 'inspect', spot: 'finn-kite', map: 'ferry-village' }),
      startFestivalMusic: () => this.combatAudio.startFestivalMusic(),
      playRaidAlarm: () => this.combatAudio.playRaidAlarm(),
      screenFlash: (color, alpha, ms) => this.impacts.screenFlash(color, alpha, ms),
      sendNpcAway: (npc, path, speed, keep) => this.sendNpcAway(npc, path, speed, keep),
      travel: (to, at) => this.travel({ to, arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at }),
      rest: (id, options, finish) => this.playRestStage(id, options, finish),
      morning: (at, map, caption) => this.transitionToMorning(at, map, caption),
      drawShade: () => this.drawChapterShade(this.scale.gameSize.width),
      festivalOver: raiders => this.festivalOver(raiders),
      gameTools: this.festivalGameTools(),
      cartTools: {
        get cart() { return scene.stages.get(LINEA_OUTING_STAGE)?.cart; },
        strideHero: (x, y, speed, stepMs) => this.strideInMiniGame(x, y, speed, stepMs),
        jolt: () => { this.combatAudio.playShellBlock(); this.cameras.main.shake(140, 0.004); },
        greet: () => this.combatAudio.playOrbAbsorb(false),
        inspected: spot => this.questEvent({ type: 'inspect', spot, map: this.mapId }),
      },
      forgeTools: {
        hammer: () => this.combatAudio.playShellBlock(),
        hiss: () => this.combatAudio.playSwing(1),
        inspected: spot => this.questEvent({ type: 'inspect', spot, map: this.mapId }),
      },
      crossingTools: {
        splash: () => this.combatAudio.playShellBlock(),
        pushOff: () => this.combatAudio.playSwing(1),
        bell: () => this.combatAudio.playRestCue('bell'),
        showJoystick: () => this.joystick.setVisible(true),
        inspected: spot => this.recordInspection(spot),
      },
      stageGameTools: {
        clearSpotMarkers: () => this.spotMarkers.clear(),
        strideHero: (x, y, speed, stepMs) => this.strideInMiniGame(x, y, speed, stepMs),
        cue: kind => {
          if (kind === 'tap') this.combatAudio.playUi('click');
          else if (kind === 'good') this.combatAudio.playOrbAbsorb(false);
          else this.combatAudio.playShellBlock();
        },
      },
    };
  }

  /** 축제 전야의 놀이(scenes/game/cutscenes/FestivalGames.ts)에 빌려 주는 장면의 일 */
  private festivalGameTools(): FestivalGameTools {
    const scene = this;
    const sounds: Record<Parameters<FestivalGameTools['sound']>[0], () => void> = {
      swing: () => this.combatAudio.playSwing(1), hit: () => this.combatAudio.playHit('normal'), perfect: () => this.combatAudio.playHit('crit'),
      clang: () => this.combatAudio.playShellBlock(), bell: () => this.combatAudio.playRestCue('bell'), catch: () => this.combatAudio.playOrbAbsorb(false),
    };
    return {
      get bells() { return scene.stages.get(FESTIVAL_SQUARE)?.bells; },
      get fireflyStep() { return festivalEveStep(scene.quests) === 1; },
      walkHero: (move, speed, stepMs) => this.walkInMiniGame(move, speed, stepMs),
      walkNpc: (npc, stepMs) => npc.update(this.now, stepMs / 1000, this.player, this.walkArea),
      sound: cue => sounds[cue](),
      showJoystick: () => this.joystick.setVisible(true),
      gold: amount => this.economyUi.giveRewards(amount, []),
      callout: text => this.hud.showCallout(text),
      inspected: spot => this.questEvent({ type: 'inspect', spot, map: this.mapId }),
    };
  }

  /** 게임 시계가 멈춘 놀이에서 시온을 걷게 한다 (전투 입력 없이 걸음과 그림만). */
  private walkInMiniGame(move: { readonly x: number; readonly y: number }, speed: number, stepMs: number): void {
    const dt = stepMs / 1000;
    const next = this.walkArea.move(this.player.x, this.player.y, move.x * speed * dt, move.y * speed * VERTICAL_SPEED_RATIO * dt, this.scratch);
    this.strideInMiniGame(next.x, next.y, speed, stepMs);
  }

  /** 놀이가 정한 자리로 시온을 한 걸음 옮기고, 옮긴 만큼 걷는 그림을 넘긴다. */
  private strideInMiniGame(x: number, y: number, speed: number, stepMs: number): void {
    const { player } = this, fromX = player.x, fromY = player.y;
    player.placeAt(x, y);
    const rate = locomotionRate(player.x - fromX, player.y - fromY, stepMs / 1000, speed);
    player.setMotion(rate > 0, player.x - fromX, rate * speed / HERO_WALK_NATURAL_SPEED);
    if (!(player.sprite instanceof HeroSprite)) return;
    player.sprite.setLocomotion(rate > 0 ? 'run' : 'idle', rate, false, false);
    player.sprite.setMovement(player.x - fromX, player.y - fromY);
    player.sprite.advance(stepMs);
  }

  /** 수확제가 끝났다: 광장 사람을 습격의 수비대로 바꾸고, 남문을 넘은 권속을 습격의 첫 무리로 넘긴다. */
  private festivalOver(raiders: readonly Enemy[]): void {
    this.playFestival = false;
    const defenders = chapterNpcs(guardsForMap('village'), this.quests, 'village');
    const keep = new Set(defenders.map(def => def.id));
    for (const npc of this.npcs) {
      if (keep.has(npc.def.id)) npc.release();
      else if (!this.leavingNpcs.has(npc)) {
        this.interactables = this.interactables.filter(spot => spot !== npc.spot);
        npc.destroy();
      }
    }
    this.npcs = this.npcs.filter(npc => npc.active);
    for (const def of defenders) {
      if (this.npcById(def.id)) continue;
      const npc = new Npc(this, def);
      this.npcs.push(npc);
      this.interactables.push(npc.spot);
    }
    for (const enemy of raiders) {
      this.enemies.push(enemy);
      this.raidWaves?.adopt(enemy);
    }
    this.refreshQuests();
    this.hud.setHint('마을 습격 · 남문을 막고 여관으로 피한 주민들을 지키세요');
    this.hud.showCallout('꺼져 가는 등불 · 남문을 지켜라');
    this.onResume();
  }

  private transitionHost(): TransitionHost {
    const scene = this;
    return {
      scene: this,
      get traveling() { return scene.traveling; },
      setTraveling: (traveling) => { this.traveling = traveling; },
      stopForCaption: () => {
        this.clearAttackInput();
        this.player.setMotion(false);
        this.attackButton.setVisible(false);
        this.hideTalkMarker();
      },
      hideControls: () => {
        this.clearHoldInputs();
        this.player.setMotion(false);
        this.attackButton.setVisible(false);
        this.pauseButton.setVisible(false);
        this.characterButton?.setVisible(false);
        this.setQuickButtonsVisible(false);
        this.hideTalkMarker();
      },
      holdHero: () => {
        this.heroInput.suppressAttack();
        this.player.knockback.set(0, 0);
      },
      clearInputs: () => this.clearHoldInputs(),
      drawHud: () => this.drawHud(),
      restartAt: (map, at, fadeInMs, night) => this.scene.restart({
        map, at, hp: this.player.hp, herb: this.heroHurt.herb, resonance: this.resonance.carryMs(this.now), fadeInMs, night,
      } satisfies SceneData),
      applyRest: (id, save) => this.applyRest(id, save),
      get hero() { return scene.player; },
      get internalDamage() { return scene.internalDamage; },
      showRecovery: (hp, internal) => this.hud.setHp(hp, this.player.maxHp, this.heroHurt.herb, internal),
      restSound: (cue) => this.combatAudio.playRestCue(cue),
      resume: () => this.onResume(),
      wakeLines: () => {
        const point = this.restartPoint();
        const present = (npc: string) => this.npcs.some((n) => n.def.id === npc && n.visible);
        return wakeLines(this.afterglow.deaths, point.map === this.mapId ? point.id : undefined, present);
      },
      say: (lines, done) => this.dialogue.open(lines, done),
      get quests() { return scene.quests; },
      get hasProgress() { return !!loadProgress(scene.storage) || Object.keys(scene.quests).length > 0; },
      openingSeen: () => {
        try { return this.storage?.getItem(OPENING_SAVE_KEY) === 'seen'; } catch { return false; }
      },
      chapterCardsReady: () => this.quietForCards(),
      chapterRecap: () => {
        const read = (key: string) => { try { return this.storage?.getItem(key) ?? null; } catch { return null; } };
        return {
          quests: this.quests,
          renDebt: parseRenDebt(read(REN_DEBT_KEY)),
          bramCrest: parseBramDuel(read(BRAM_DUEL_SAVE_KEY)).crest,
          joanAnswer: parseCampfireSave(read(CAMPFIRE_SAVE_KEY)).answers['joan-why'],
        };
      },
      readSave: key => { try { return this.storage?.getItem(key) ?? null; } catch { return null; } },
      writeSave: (key, value) => { try { this.storage?.setItem(key, value); } catch { /* 저장소가 막혀 있으면 이번 실행에서만 기억한다 */ } },
    };
  }

  private interactionHost(): InteractionHost<Npc> {
    const scene = this;
    return {
      get opening() { return !!scene.opening; },
      get quests() { return scene.quests; },
      get mapId() { return scene.mapId; },
      get ladderDown() { return !!scene.map.localShortcut; },
      get hero() { return scene.player; },
      get dodging() { return scene.dodge.active; },
      get bound() { return !!scene.mistEffects?.bound; },
      inCombat: () => this.inCombat(),
      get interactables() {
        const live = scene.stages.liveSpots;
        return live.length ? [...scene.interactables, ...live] : scene.interactables;
      },
      act: target => this.stages.use(target.id),
      get combatSpot() { return scene.mistWeaver && scene.interactables.includes(SHRINE_BELL_SPOT) ? SHRINE_BELL_SPOT : undefined; },
      get people() { return scene.npcs; },
      showButton: (visible) => this.attackButton.setVisible(visible),
      // 일섬·발도는 전용 버튼에서만 나가므로, 공격 버튼은 기절한 적 앞에서도 평소 공격 그대로다.
      setPrimary: (action, label) => this.setPrimaryAction(action, label),
      hideMarker: () => this.hideTalkMarker(),
      showMarker: (target, text, badge) => {
        const marker = this.talkMarker;
        marker.setText(text);
        marker.setVisible(true).setPosition(target.x + (target.markerOffsetX ?? 0), target.y - target.markerHeight - 6 * Math.abs(Math.sin(this.now / 260)));
        this.doorVisuals?.updateBadge(marker, badge);
      },
      talkPressed: () => this.talkPressed(),
      takePress: () => {
        const pressed = this.attackButton.consumePress() || this.heroInput.keyboardAttackPressed;
        if (pressed || this.attackButton.isDown || this.attackKeys.some(key => key.isDown)) this.heroInput.suppressAttack();
        this.clearAttackInput();
        return pressed;
      },
      openSwampShortcut: (target) => this.gates.openFerrySwampShortcut(this.gatesHost(), target),
      useLadder: (fromTop) => this.gates.useLadder(this.gatesHost(), fromTop),
      openDialogue: (target) => this.openDialogue(target),
      callout: (text) => this.hud.showCallout(text),
      pick: (choices) => {
        this.joystick.vector.set(0, 0);
        this.storyChoice?.pick(choices);
      },
      showLocked: (lines) => this.speak(lines),
      travelTo: (to, at) => {
        this.hud.dismissHint();
        this.clearAttackInput();
        this.travel({ to, arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
      },
    };
  }

  private talkHost(): TalkHost<Interactable, Npc> {
    const scene = this;
    return {
      get quests() { return scene.quests; },
      get map() { return scene.mapId; },
      get gold() { return scene.inventory.gold; },
      get hp() { return scene.player.hp; },
      get maxHp() { return scene.player.maxHp; },
      get weaverAwake() { return !!scene.mistWeaver; },
      get bramRematch() { return rematchOffered(parseBramDuel(scene.storage?.getItem(BRAM_DUEL_SAVE_KEY) ?? null), chapterFourMainOneDone(scene.quests)); },
      get renDebt() { return parseRenDebt(scene.storage?.getItem(REN_DEBT_KEY) ?? null); },
      get pieGuess() { return parsePieGuess(scene.storage?.getItem(PIE_GUESS_KEY)); },
      guessPieThief: suspect => { try { scene.storage?.setItem(PIE_GUESS_KEY, suspect); } catch { /* 저장소가 막히면 이번 실행 동안만 */ } },
      get apparition() { return !!scene.fogApparition; },
      get choosing() { return !!scene.panels?.choice.made?.isOpen; },
      choose: (yes, prompt, no, extra) => this.storyChoice?.open(yes, prompt, no, extra),
      pick: (options, title, hint, art) => this.storyChoice?.pick(options, title, hint, art),
      get knowsMindTraining() { return scene.mindTraining.met; },
      openMindTraining: () => this.mindTraining.open(),
      callout: text => this.hud.showCallout(text),
      clearAttackInput: () => this.clearAttackInput(),
      clearHoldInputs: () => this.clearHoldInputs(),
      clearAfterTalk: () => {
        // 대화를 넘기려고 누른 공격 키가 닫힌 뒤 공격으로 이어지지 않게 한다.
        this.clearAttackInput();
        this.dodgeButton.consumePress();
        this.clearQuickItemInput();
        for (const key of this.dodgeKeys) Phaser.Input.Keyboard.JustDown(key);
      },
      ringBell: target => {
        if (!this.mistWeaver) return;
        this.mistWeaver.threads.clear();
        this.mistWeaver.clones.clear();
        this.mistWeaver.effects.ringBell(this.now);
        this.interactables = this.interactables.filter(spot => spot !== target);
        this.hud.showCallout('청동 종이 울렸다 · 안개를 잣는 자가 가라앉는다');
      },
      showApparition: (target, lines) => {
        this.clearHoldInputs();
        this.player.setMotion(false);
        this.hideTalkMarker();
        this.dialogue.open(lines, () => {
          this.interactables = this.interactables.filter(spot => spot !== target);
          this.fogApparition?.dissolve(this.now);
          this.onResume();
        });
      },
      rest: point => this.restWithPresentation(point),
      campfire: point => {
        const save = parseCampfireSave(this.storage?.getItem(CAMPFIRE_SAVE_KEY) ?? null);
        const ctx: CampfireContext = {
          point, quests: this.quests, save,
          companion: this.companions?.guest ? undefined : this.companionId,
          deaths: this.afterglow.deaths,
          renDebt: parseRenDebt(this.storage?.getItem(REN_DEBT_KEY) ?? null),
          bramCrest: parseBramDuel(this.storage?.getItem(BRAM_DUEL_SAVE_KEY) ?? null).crest,
        };
        const talk = campfireTalk(ctx);
        return talk ? { id: talk.id, script: talk.script(ctx) } : undefined;
      },
      openCampfire: (point, id) => {
        const partnerId = campfirePartner(id);
        this.transitions.openCampfire(point, id, {
          hero: this.player,
          partner: partnerId === this.companionId ? this.companion : partnerId ? this.npcById(partnerId) : undefined,
          armorStage: armorAppearanceStage(this.character.gear),
          sound: cue => this.combatAudio.playRestCue(cue),
          followHero: () => this.cameras.main.startFollow(this.player, false, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y),
          walkable: (x, y) => this.walkArea.contains(x, y),
        });
      },
      campfireLine: line => this.transitions.campfireLine(line),
      campfireChoice: () => this.transitions.campfireChoice(),
      campfireSeen: (id, answer) => {
        const save = parseCampfireSave(this.storage?.getItem(CAMPFIRE_SAVE_KEY) ?? null);
        try {
          this.storage?.setItem(CAMPFIRE_SAVE_KEY, serializeCampfireSave(markCampfireSeen(save, id, answer)));
        } catch {
          // 저장이 막혀 있으면 이번 판에서만 다시 볼 수 있다.
        }
      },
      healAtClinic: () => this.healAtClinic(),
      inspect: (target, spot, lines, cue) => this.openInspection(target, spot, lines, cue),
      stagePlay: id => this.stages.playAt(id),
      stageChoice: id => this.stages.choice(id),
      prepareTalk: target => this.prepareTalk(target),
      dialoguePoses: talk => this.stages.dialoguePoses(talk),
      dialogueCue: talk => this.stages.dialogueCue(talk),
      showLines: (lines, onClose, onLine) => {
        this.attackButton.setVisible(false);
        this.pauseButton.setVisible(false);
        this.characterButton?.setVisible(false);
        this.setQuickButtonsVisible(false);
        this.hideTalkMarker();
        this.dialogue.open(lines, () => {
          onClose();
          if (!this.menuOpen() && !this.opening) this.onResume();
        }, onLine);
      },
      flaskHeal: () => flaskHeal(this.flask, questFlaskHealBonus(this.quests) + this.passives.flaskHealBonus),
      commit: (state, cost, deferShade) => {
        this.grantStepRewards(this.questDirector.commit(state));
        if (cost) this.economyUi.payGold(cost);
        this.refreshQuests(deferShade);
      },
      // 대화가 끝난 뒤 맵 연출이 사람을 옮긴다(시아를 매듭 자리로, 붙잡힌 종지기를 모르간이 데려간다 …).
      stageTalked: talk => this.stages.talked(talk),
      // 단계 보상: 이 대화로 마친 단계가 기술을 가르쳐 주면 배운다(떠날 채비의 루안).
      learnSkill: skill => this.learnSkill(skill),
      stepFlask: (oldHeal, then) => {
        const oldCapacity = flaskMax(this.flask);
        const oldCharges = this.flask.left;
        if (this.claimStepFlaskCharges() && flaskMax(this.flask) > oldCapacity) {
          this.refreshFlaskButton();
          this.economyUi.showFlaskUpgrade(oldHeal, oldCapacity, oldCharges, then);
        } else {
          then?.();
        }
      },
      playScene: scene => this.playTalkScene(scene),
      rewards: (def, oldHeal, next) => {
        const player = this.player;
        this.combatAudio.playQuest('complete');
        this.gainXp(def.rewardXp, player.x, player.y - 185);
        if (def.handsOver) this.economyUi.handOver(def.handsOver);
        this.economyUi.giveRewards(def.rewardGold ?? 0, def.rewardItems ?? [], def.rewardGear ?? [], def.rewardPromote ?? [], def.rewardEnhance ?? []);
        if (def.rewardSkill) this.learnSkill(def.rewardSkill);
        if (def.rewardFlask) this.economyUi.applyFlaskReward(def.rewardFlask, oldHeal, next);
        else next();
      },
      // 서브 퀘스트 수락: 그때 진행 중이 되어 필드에 재료 자리가 생긴다.
      acceptSide: (def, accepted) => {
        this.questDirector.accept(def, accepted);
        if (def.id === 'kite-again' && this.mapId === FERRY_INN) {
          const finn = this.npcs.find(n => n.def.id === 'finn');
          if (finn) {
            finn.setVisible(false);
            finn.setQuestMarker(undefined);
            this.interactables = this.interactables.filter(spot => spot !== finn.spot);
          }
        }
        this.refreshQuests();
        this.combatAudio.playQuest('accept');
        this.hud.showCallout(`새 퀘스트: ${def.title}`);
      },
      pay: cost => this.economyUi.payGold(cost),
      // 3장 메인 2: 고른 것은 REN_DEBT_KEY에 남긴다(라젠 유대 "렌의 외상값"). 작별 인사 뒤 렌은 서쪽 길로 떠난다.
      renFarewell: (debt, lines) => {
        const ren = this.npcById('ren');
        try { this.storage?.setItem(REN_DEBT_KEY, debt); } catch { /* 저장소가 막히면 기록 없이(외상으로 친다) */ }
        this.attackButton.setVisible(false);
        this.pauseButton.setVisible(false);
        this.characterButton?.setVisible(false);
        this.setQuickButtonsVisible(false);
        this.hideTalkMarker();
        let coinMotion: Phaser.Time.TimerEvent | undefined;
        this.dialogue.open(lines, () => {
          coinMotion?.remove(false);
          if (ren && !this.leavingNpcs.has(ren)) this.sendNpcAway(ren, REN_LEAVE_PATH.map(p => ({ ...p })));
          this.onResume();
        }, index => {
          if (!ren || index < lines.length - 3) return;
          coinMotion?.remove(false);
          if (index > lines.length - 3) {
            ren.setStoryAction(index === lines.length - 2 ? 'coin-caught' : undefined);
            return;
          }
          ren.setStoryAction('coin-ready');
          let frame = 0;
          coinMotion = this.time.addEvent({ delay: 170, repeat: 1, callback: () => {
            ren.setStoryAction(++frame === 1 ? 'coin-airborne' : 'coin-caught');
          } });
        });
      },
      openShop: offer => {
        if (offer.kind === 'item-shop') this.openItemPanel('shop', offer.shop);
        else if (offer.kind === 'fern-shop') this.economyUi.openFernShop();
        else if (offer.kind === 'white-spring-shop') this.economyUi.openWhiteSpringShop();
        else if (offer.shop === 'marta' || offer.shop === 'white-spring' || offer.shop === 'graben') this.openCharacterPanel('items', true, false, offer.shop);
        else this.openCharacterPanel('items', true);
      },
      boardJoanBoat: () => this.enterDoor(FERRY_EAST_BANK_BOAT),
      startKite: () => this.cutscenes.kite(),
      festivalBest: id => this.cutscenes.festivalGames.best(id),
      startFestivalGame: id => this.cutscenes.festivalGames.start(id),
      startCartRide: () => this.cutscenes.cartRide.start(),
      startForgeBellows: () => this.cutscenes.forgeBellows.start(),
      startRiverCrossing: () => this.cutscenes.riverCrossing.start(),
      startBramRematch: () => {
        const record = parseBramDuel(this.storage?.getItem(BRAM_DUEL_SAVE_KEY) ?? null);
        try { this.storage?.setItem(BRAM_DUEL_SAVE_KEY, serializeBramDuel(requestRematch(record))); } catch { /* 저장소가 막히면 겨루지 못한다 */ }
      },
      startRuanDuel: () => {
        const ruan = this.npcById('ruan');
        if (ruan) this.encounters.get(RUAN_DUEL_ENCOUNTER)?.request(ruan.def);
      },
      settleRenDebt: () => {
        try { this.storage?.setItem(REN_DEBT_KEY, 'paid'); } catch { /* 저장소가 막히면 기록 없이(다음에 또 묻는다) */ }
      },
      phase: (festival, morning) => {
        // 잔치가 시작되면 광장에서 수확제 연출을 본다.
        if (festival) {
          try { this.storage?.setItem(FESTIVAL_SAVE_KEY, 'pending'); } catch { /* 저장소가 막혀 있으면 연출 없이 습격으로 */ }
        }
        const at = mapPoint({ x: 1180, y: 1130 });
        if (morning) this.transitionToMorning(at);
        else this.travel({ to: 'village', arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
      },
    };
  }

  /** 보스전이 빌려 쓰는 장면의 것 (scenes/game/encounters/BossFight.ts) */
  private bossFightHost(): BossFightHost<Enemy> {
    const embody = ({ key, x, y, level, boss, midBoss }: BossSpawn): Enemy => new Enemy(this, key, x, y, level, !!boss && !midBoss, midBoss);
    // 경고 동안 미리 만들어 숨겨 둔 보스의 몸: 나타나는 프레임에 한꺼번에 만들면 화면이 툭 끊긴다.
    let waiting: { readonly lead: BossSpawn; readonly body: Enemy } | undefined;
    return {
      showWarning: (name, now, epithet, title) => this.bossHud?.showWarning(name, now, epithet, title),
      readyBoss: (lead, barName, arena) => {
        const { key, level, boss, midBoss } = lead;
        const kind = key as keyof typeof MONSTERS;
        this.bossHud?.readyBar(barName ?? MONSTERS[kind].name, level);
        sceneTurns(this).put('boss-badge', () => bakeLevelBadge(this, levelText(level)));
        sceneTurns(this).put('boss-art', ...bossArt(this, skilledBossId(!!boss, midBoss, kind), arena).map(bake => () => { bake(); return true; }));
        sceneTurns(this).put('boss-body', () => {
          waiting?.body.destroy();
          waiting = { lead, body: embody(lead).standBy() };
          return true;
        });
        // 적이 없던 맵은 싸우다 처음 쫓아올 때 길 찾기 지도를 만들어 멈칫했다.
        sceneTurns(this).put('boss-nav', () => { if (this.nav) return false; this.rebuildNavigation(); return true; });
      },
      updateWarning: now => this.bossHud?.updateWarning(now),
      hideWarning: () => this.bossHud?.hideWarning(),
      shake: (ms, intensity) => this.cameras.main.shake(ms, intensity),
      clearArena: () => { this.arena = undefined; },
      arenaNeeded: () => !this.arena || this.arenas.fadeAt !== undefined,
      openArena: (fixed, clearPeople) => this.openArena(fixed, clearPeople),
      pushIntoArena: dt => this.pushIntoArena(dt),
      closeArena: () => this.closeArena(),
      landing: () => this.arena ? bossLanding(this.arena, this.player, this.arenaOpen) : undefined,
      spawn: (at, now, home) => {
        const ready = at.boss && waiting?.lead.key === at.key && waiting.lead.level === at.level ? waiting.body : undefined;
        if (ready) waiting = undefined;
        const enemy = ready?.arrive(at.x, at.y) ?? embody(at);
        this.enemies.push(enemy);
        // 중간 보스는 이야기 속 적: 다시 나타나지 않는다.
        if (at.midBoss) this.storyFoes.add(enemy);
        if (at.midBoss) enemy.startMidBoss(now, home);
        return enemy;
      },
      enter: (boss, line, now, barName, title) => {
        const c = boss.character;
        this.bossTracker.start(now);
        this.bossHud?.showBar(barName ?? boss.stats.name, boss.level, c.hp, c.maxHp, boss.stagger?.current ?? 0, boss.stagger?.max ?? 0);
        // 칭호가 있는 보스는 이름 카드를 띄운다 (combat/bossTitles.ts).
        if (title) this.bossHud?.showTitleCard(barName ?? boss.stats.name, title, now);
        // 검은 먼지와 충격파 속에서 나타난다.
        this.impacts.impact(c.x, c.y - 80, 0, -1, 'finisher', now, c.y);
        this.impacts.dust(c.x, c.y, 12, now, 90);
        this.impacts.screenFlash(0x2a0010, 0.3, 260);
        this.cameras.main.shake(380, 0.009);
        this.hud.showCallout(line);
      },
      syncBar: (boss, now) => {
        this.bossHud?.setHp(boss.character.hp, boss.character.maxHp, boss.phase);
        if (boss.stagger) {
          this.bossHud?.setStagger(
            boss.stagger.current,
            boss.stagger.max,
            boss.staggerStunned,
            staggerStunRatio(boss.stagger),
            boss.staggerRegenerating,
            now,
          );
        }
      },
      inPhaseTwo: boss => !!boss.midBoss && boss.phase === 2 && boss.character.alive,
    };
  }

  /** 싸우는 보스 (화면 테스트와 맵 연기 테스트도 읽는다) */
  private get boss(): Enemy | undefined {
    return this.bossFight?.boss;
  }

  /** 보스 경고가 끝나는 시각 (게임 시계, 경고 중이 아니면 undefined) */
  private get bossWarningEnd(): number | undefined {
    return this.bossFight?.warningEnd;
  }

  private get raidWaves(): RaidWaves<Enemy> | undefined {
    return this.encounters.get(RAID_WAVES_ENCOUNTER);
  }

  /** 습격이 부른 권속 (화면 테스트도 읽는다) */
  private get raidEnemies(): ReadonlySet<Enemy> {
    return this.raidWaves?.enemies ?? NO_ENEMIES;
  }

  /** 습격 보스가 주인공이 다가오기를 기다리는 중 */
  private get bossAwaitingApproach(): boolean {
    return this.raidWaves?.awaiting ?? false;
  }

  private stageContext(): StageContext {
    const scene = this;
    return {
      scene,
      get now() { return scene.now; },
      get mapId() { return scene.mapId; },
      get map() { return scene.map; },
      get quests() { return scene.quests; },
      get hero() { return scene.player ?? scene.map.spawn; },
      get heroLook() {
        const player = scene.player;
        return player?.sprite instanceof HeroSprite ? attackVector(player.sprite.lookDirection) : { x: player?.facing ?? 1, y: 0 };
      },
      get heroArmorStage() { return armorAppearanceStage(scene.character.gear); },
      setHeroVisible: visible => scene.player?.setVisible(visible),
      setHeroShatterPose: (pose, facing) => {
        const sprite = scene.player?.sprite;
        if (!(sprite instanceof HeroSprite)) return;
        if (facing) sprite.setAttackFacing(facing);
        sprite.setShatterPose(pose);
      },
      placeHero: at => {
        scene.dodge.stop();
        scene.player?.placeAt(at.x, at.y);
      },
      record: event => scene.questEvent(event),
      inspected: spot => scene.recordInspection(spot),
      spend: gold => {
        if (scene.inventory.gold < gold) return false;
        scene.economyUi.payGold(gold);
        return true;
      },
      startGame: open => scene.cutscenes.stageGame.start(open),
      readSave: key => { try { return scene.storage?.getItem(key) ?? null; } catch { return null; } },
      writeSave: (key, value) => { try { scene.storage?.setItem(key, value); } catch { /* 저장소가 막히면 이번 실행 동안만 */ } },
      grantBounty: (xp, gold, gear, items) => {
        scene.combatAudio.playQuest('complete');
        if (xp > 0 && scene.player) scene.gainXp(xp, scene.player.x, scene.player.y - 185);
        scene.economyUi.giveRewards(gold, items ?? [], gear ?? []);
      },
      guildState: () => scene.guild.save,
      subscribeGuild: listener => scene.guild.subscribe(listener),
      openGuild: tab => scene.openGuildPanel(tab),
      leaveGuild: () => scene.guild.leaveTown(),
      guildGreeted: () => scene.guild.markGreeted(),
      guildTalkHeard: (id, answer) => scene.guild.hearTalk(id, answer),
      guildYard: {
        heardTale: id => scene.guild.heardTale(id),
        heardHearth: id => scene.guild.heardHearth(id),
        tend: () => scene.guild.tendPatch(),
      },
      ask: choice => scene.talkFlow.ask(choice),
      speak: (lines, done) => scene.speak(lines, done),
      get previewing() { return !!scene.previewNpcGroup; },
      get npcs() { return scene.npcs; },
      npcById: id => scene.npcById(id),
      isLeaving: npc => scene.leavingNpcs.has(npc),
      addNpc: def => {
        const npc = new Npc(scene, def);
        scene.npcs.push(npc);
        scene.interactables.push(npc.spot);
        return npc;
      },
      removeNpc: npc => {
        scene.interactables = scene.interactables.filter(spot => spot !== npc.spot);
        scene.npcs = scene.npcs.filter(n => n !== npc);
        npc.destroy();
      },
      setTalkable: (npc, talkable) => {
        const has = scene.interactables.includes(npc.spot);
        if (talkable && !has) scene.interactables.push(npc.spot);
        if (!talkable && has) scene.interactables = scene.interactables.filter(spot => spot !== npc.spot);
      },
      sendNpcAway: (npc, path, speed, keepStoryAction) => scene.sendNpcAway(npc, path, speed, keepStoryAction),
      callout: text => scene.hud.showCallout(text),
      addObstacles: obstacles => {
        scene.stageObstacles.push(...obstacles);
        scene.reshapeGround(() => scene.walkArea.addObstacles(obstacles));
      },
      setObstacles: obstacles => {
        scene.stageObstacles = [...obstacles];
        scene.reshapeGround(() => scene.walkArea.setObstacles([...mapObstacles(scene.map), ...scene.stageObstacles]));
      },
    };
  }

  /** 걷는 땅을 바꾼다. 서 있던 자리에 물건이 솟아 갇히게 된 주인공·동료·적은 가장 가까운 빈자리로 비켜 세운다. */
  private reshapeGround(change: () => void): void {
    const area = this.walkArea, clear = (x: number, y: number) => area.contains(x, y);
    const standing = [this.player, this.companion, ...(this.enemies ?? []).map(enemy => enemy.character)]
      .filter(body => body?.active && clear(body.x, body.y));
    change();
    for (const body of standing) {
      if (!body || clear(body.x, body.y)) continue;
      const free = nearestClear(clear, body);
      if (free) body.placeAt(free.x, free.y);
    }
    this.invalidateNavigation();
  }

  private invalidateNavigation(): void {
    this.nav = undefined;
    this.nextNavAt = 0;
  }

  private rebuildNavigation(): void {
    // 보스전 중에 처음 만들어도 맵 전체를 담는다: 결계 안만 담으면 걷힌 뒤 적이 벽을 돌아오지 못한다.
    const area = this.baseWalkArea ?? this.walkArea, { bounds } = area;
    this.nav = new NavGrid(bounds.left, bounds.top, bounds.right, bounds.bottom, NAV_CELL,
      (x, y) => area.contains(x, y));
    this.nextNavAt = 0;
  }

  /** 지름길을 열 때 장면이 해 주는 일 (scenes/game/systems/WorldGates.ts) */
  /** 화면 틀이 빌려 쓰는 장면의 것 (scenes/game/GameUi.ts) */
  private gameUiHost(): GameUiHost {
    const scene = this;
    return {
      scene: this,
      get storage() { return scene.storage; },
      get map() { return scene.map; },
      get stressCount() { return scene.stressCount; },
      get resonanceButton() { return scene.resonanceButton; },
      ignoreCombatPress: pointer => this.ignoreCombatPress(pointer),
      canGrabJoystick: () => !this.opening && (this.miniGame?.walks ? !this.panels?.pause.made?.isOpen && !this.dialogue.isOpen : !this.menuOpen()),
      unlockAudio: () => { this.combatAudio.unlock(); bgmPlayer.unlock(); },
      dialoguePointer: pointer => this.onDialoguePointer(pointer),
      attackKeyDown: () => this.onAttackKeyDown(),
      blockKeyDown: (key, event) => this.onBlockKeyDown(key, event),
      hudHint: () => this.bossAwaitingApproach
        ? '리네아의 집 앞 북쪽 길에 강한 기운이 서려 있습니다 · 준비를 마치고 다가가세요'
        : (this.stages.hint(this.quests) ?? this.map.hint) + levelHint(this.mapId, lanternAreaLevels(this.quests, this.mapId)),
      drawHud: () => this.drawHud(),
      settingsApplied: (settings) => {
        this.justDodgeWindow = justDodgeWindowMs(settings.justDodgeTiming);
        if (this.guard) this.guard.parryTimingScale = parryWindowScale(settings.parryTiming);
        bgmPlayer.setVolume(audioScale(settings.bgmVolume));
        this.combatAudio.setVolume(audioScale(settings.sfxVolume));
        this.syncBgm();
        this.layout();
      },
      resume: () => this.onResume(),
      backButton: () => this.onBackButton(),
      openQuestJournal: () => this.openQuestJournal(),
      openWorldMap: () => this.openWorldMap(),
      tapDoor: door => {
        if (this.traveling || this.menuOpen() || this.opening || !this.player?.alive) return;
        this.enterDoor(door);
      },
      pauseMenu: {
        miniGameOpen: () => !!this.miniGame,
        onCharacter: tab => this.openCharacterPanel(tab, false, true),
        chapters: {
          list: () => this.transitions.replayableChapters(),
          play: n => this.transitions.replayChapter(n as ChapterNumber),
        },
        notebook: { owned: () => this.monsterNotebook.owned, open: () => this.openNotebook() },
        guild: { open: () => this.guild.canOpenFromMenu(this.quests), enter: () => this.guild.enterTown() },
        rematch: {
          list: () => this.bossRematch.list(),
          start: id => this.startBossRematch(id as BossPracticeId),
        },
        // 보스 연습은 APK(정식 빌드)에서도 항상 보인다(사용자 요청).
        practice: {
          bosses: BOSS_PRACTICES.map(p => ({ id: p.id, label: `${p.chapter} · ${p.name}` })),
          active: () => this.bossRematch.active?.name ?? this.bossPractice.active?.name ?? this.mindTraining.active?.title,
          start: id => this.startBossPractice(id as BossPracticeId),
          end: () => {
            if (this.bossRematch.leave()) return;
            if (!this.mindTraining.leave()) this.endBossPractice();
          },
        },
        debugWeaponRank: {
          current: () => this.character.gear.rank.weapon,
          set: rank => this.setDebugWeaponRank(rank),
        },
      },
    };
  }

  /** 창들이 빌려 쓰는 장면의 것 (scenes/game/GamePanels.ts) */
  private panelsHost(): GamePanelsHost {
    const scene = this;
    const ui = this.economyUi;
    return {
      scene: this,
      get map() { return scene.map; },
      pauseOptions: () => this.ui.pauseOptions(),
      characterActions: {
        allocate: (stat) => ui.allocateStat(stat),
        respec: () => ui.respecStats(),
        enhance: (slot) => ui.enhanceGearSlot(slot),
        promote: (slot) => ui.promoteGearSlot(slot),
        equip: (id, slot) => ui.changeGear(equip(this.character.gear, id, slot), `${GEAR[id].name} 장착`),
        unequip: (slot) => ui.changeGear(unequip(this.character.gear, slot), `${SLOT_INFO[slot].name} 장신구 해제`),
        use: (id) => ui.onItemAction({ type: 'use', id }),
        buy: (id) => ui.tradeGear(id, 'buy'),
        sell: (id) => ui.tradeGear(id, 'sell'),
        close: () => ui.closeCharacterPanel(),
      },
      guildActions: {
        state: () => this.guild.save,
        heroLevel: () => this.progress.level,
        gold: () => this.economy.gold,
        inTown: () => this.guild.isInTown,
        upgradeFacility: id => this.guild.upgradeFacility(id),
        selectDecor: (slot, optionId) => this.guild.selectDecor(slot, optionId),
        recruit: id => this.guild.recruit(id),
        toggleParty: id => this.guild.toggleParty(id),
        startDispatch: (id, members) => this.guild.startDispatch(id, members),
        collectDispatch: (id, answer) => this.guild.collectDispatch(id, answer),
        startHunt: (id, fierce) => this.guild.startHunt(id, fierce),
        trade: id => this.guild.trade(id),
        leaveTown: () => this.guild.leaveTown(),
      },
      itemAction: action => ui.onItemAction(action),
      resume: () => this.onResume(),
    };
  }

  /** 디버그 설정: 무기 승급 단계를 0~5단계로 즉시 변경해 외형·공격력 배율·공명 칼빛을 확인한다. */
  private setDebugWeaponRank(rank: number): void {
    const next = clampRank(rank);
    if (this.character.gear.rank.weapon !== next) {
      const gear = this.character.gear;
      this.economy.setGear({ ...gear, rank: { ...gear.rank, weapon: next } });
      this.applyCharacterChange();
    }
    // 디버그로 무기 승급을 바꿨을 때 공명 칼빛을 바로 시험할 수 있도록 공명 구슬 1개를 채워 준다.
    if (this.resonanceCharge < this.resonance.power.cost) {
      this.setResonanceCharge(this.resonance.power.cost);
    }
  }

  // ---------------------------------------------------------------- 보스 연습 (디버그)

  /** 상태는 저장소에만 있어 쓸 때마다 만든다 (story/bossPractice.ts). */
  private get bossPractice(): BossPracticeSession {
    return new BossPracticeSession(practiceStorage(this.storage));
  }

  /** 기억 속의 대련을 드나들 때도 보스 연습처럼 장면을 다시 연다 (scenes/game/systems/BossRematch.ts). */
  private createBossRematch(): BossRematch {
    const scene = this;
    return new BossRematch({
      storage: this.storage,
      get quests() { return scene.quests; },
      get now() { return scene.now; },
      get spot() { return { map: scene.mapId, at: { x: scene.player.x, y: scene.player.y }, hp: scene.player.hp }; },
      callout: text => {
        // 결과가 싸움 끝의 다른 알림 뒤에서 기다리다 돌아가는 화면에 묻히지 않게 한다.
        this.hud.clearCallouts();
        this.hud.showCallout(text);
      },
      reopen: at => {
        this.clearPracticeRegistry();
        this.restartWithFade(at ? { map: at.map, at: { ...at.at }, ...(at.hp === undefined ? {} : { hp: at.hp }) } : {});
      },
    });
  }

  /** 쓰러뜨린 보스를 기록·S랭크·무피격 배지에 도전하러 다시 불러낸다. */
  private startBossRematch(id: BossPracticeId): void {
    if (this.bossRematch.start(id)) return;
    this.hud.showCallout('저장소를 쓸 수 없어 기억 속의 대련을 시작하지 못했다');
    if (this.player?.alive) this.onResume();
  }

  /** 보스 연습을 들어가거나 나올 때 세션 캐시(지름길·물약 대기)가 본편 저장에 섞이지 않게 비운다. */
  private clearPracticeRegistry(): void {
    this.registry.remove(WORLD_GATES_SAVE_KEY);
    this.registry.remove('quick-item-cooldown');
  }

  /** 지금 저장을 맡겨 두고, 그 보스의 단계로 바꾼 저장으로 보스 앞에서 다시 시작한다. */
  private startBossPractice(id: BossPracticeId): void {
    const practice = this.bossPractice.begin(id);
    if (!practice) {
      this.hud.showCallout('저장소를 쓸 수 없어 보스 연습을 시작하지 못했다');
      if (this.player?.alive) this.onResume();
      else {
        const point = this.restartPoint();
        this.travel({ to: point.map, arrive: point.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: point.at }, true);
      }
      return;
    }
    this.clearPracticeRegistry();
    this.restartWithFade({ map: practice.map, at: { ...practice.at } });
  }

  /** 마음속 수련의 창은 대화 흐름과 같은 창을 쓰고, 드나들 때는 보스 연습처럼 장면을 다시 연다. */
  private createMindTraining(): MindTraining {
    const scene = this;
    return new MindTraining({
      storage: this.storage,
      get quests() { return scene.quests; },
      get spot() { return { map: scene.mapId, at: { x: scene.player.x, y: scene.player.y }, hp: scene.player.hp }; },
      showLines: (lines, done) => this.dialogue.open([...lines], done),
      pick: (options, title, hint) => this.storyChoice?.pick(options, title, hint),
      choose: (yes, prompt, no) => this.storyChoice?.open(yes, prompt, no),
      callout: text => this.hud.showCallout(text),
      enter: (map, at, hp) => {
        this.clearPracticeRegistry();
        this.restartWithFade({ map, at: { ...at }, ...(hp === undefined ? {} : { hp }) });
      },
    });
  }

  /** 맡겨 둔 저장을 되돌리고, 처음 화면에서 이어 하듯 마지막으로 쉰 곳에서 다시 시작한다. */
  private endBossPractice(): void {
    if (!this.bossPractice.end()) {
      this.hud.showCallout('저장소를 되돌리지 못해 보스 연습을 끝내지 못했다');
      if (this.player?.alive) this.onResume();
      return;
    }
    this.clearPracticeRegistry();
    this.restartWithFade({ fromTitle: true });
  }

  /** 상점·대장간·가방·캐릭터 창이 빌려 쓰는 장면의 것 (scenes/game/systems/EconomyUi.ts) */
  private economyUiHost(): EconomyUiHost {
    const scene = this;
    return {
      get now() { return scene.now; },
      get quests() { return scene.quests; },
      get level() { return scene.progress.level; },
      get hero() { return scene.player; },
      get derived() { return scene.derived; },
      get baseMaxHp() { return scene.stats.maxHp; },
      get herb() { return scene.heroHurt.herb; },
      get characterPanel() { return scene.panels!.character; },
      get itemPanel() { return scene.panels!.items; },
      get celebration() { return scene.upgradeCelebration; },
      slowed: () => this.heroHurt.slowed(this.now),
      internalDamage: () => this.heroHurt.internalDamage,
      flaskHealBonus: () => this.passives.flaskHealBonus,
      canOpenPanel: () => !this.opening && !this.menuOpen(),
      hideForPanel: () => {
        this.setQuickButtonsVisible(false);
        this.clearHoldInputs();
        this.attackButton.setVisible(false);
        this.hideTalkMarker();
        this.pauseButton.setVisible(false);
        this.characterButton?.setVisible(false);
      },
      clearHoldInputs: () => this.clearHoldInputs(),
      pick: (options, title, hint) => this.storyChoice?.pick(options, title, hint),
      openPause: () => this.openPause(),
      resume: () => this.onResume(),
      applyCharacterChange: () => this.applyCharacterChange(),
      refreshInventory: () => this.refreshInventory(),
      popup: (x, y, text, color) => this.progressEffects.showPopup(x, y, text, color),
      useBagItem: id => this.useBagItem(id),
      onForgeUpgrade: (evolved, stage) => {
        this.combatAudio.unlock();
        this.combatAudio.playForgeUpgrade(evolved, stage);
      },
      onAppearanceUpgrade: visual => this.queueAppearanceReveal(visual),
    };
  }

  private gatesHost(): WorldGatesHost {
    const scene = this;
    return {
      get mapId() { return scene.mapId; },
      get map() { return scene.map; },
      get quests() { return scene.quests; },
      swapProp: (artwork, keepDepth) => {
        const image = this.children.getByName(`village-prop-${artwork.id}`);
        if (!(image instanceof Phaser.GameObjects.Image) || !artwork.texture) return false;
        image.setTexture(artwork.texture).setScale(artwork.width / image.width);
        if (keepDepth) image.setDepth(artwork.depth ?? artwork.y);
        return true;
      },
      applyMap: (opened, walls) => {
        const newExits = opened.exits.filter(exit => !this.map.exits.includes(exit));
        Object.assign(this.map, opened);
        if (walls) {
          this.walkArea.setObstacles([...mapObstacles(this.map), ...this.stageObstacles]);
          this.invalidateNavigation();
          for (const exit of newExits) this.panels?.worldMap.made?.addExit(exit);
        }
        mapPreview(this, this.map, true);
        this.minimap?.mapChanged();
      },
      removeSpot: (spot) => { this.interactables = this.interactables.filter(other => other !== spot); },
      addSpot: (spot) => { this.interactables.push(spot); },
      callout: (text) => this.hud.showCallout(text),
      hideTalkMarker: () => this.hideTalkMarker(),
      climb: (destination) => this.climbLadder(destination),
    };
  }

  /** 고갯길 사다리를 오르내린다: 화면을 어둡게 하고 같은 맵의 반대쪽 끝으로 옮긴다. */
  private climbLadder(destination: Point): void {
    const camera = this.cameras.main;
    this.traveling = true;
    this.clearHoldInputs();
    this.player.knockback.set(0, 0);
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.player.placeAt(destination.x, destination.y);
      this.companions.bringToHero(true);
      camera.centerOn(destination.x, destination.y - CAMERA_FOLLOW_OFFSET_Y);
      camera.once(Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE, () => {
        this.traveling = false;
        this.onResume();
      });
      camera.fadeIn(TRAVEL_FADE_MS, 0, 0, 0);
    });
    camera.fadeOut(TRAVEL_FADE_MS, 0, 0, 0);
  }

  /** 화면을 어둡게 한 뒤 장면을 새 맵으로 다시 시작한다. 레벨·경험치는 저장되어 있어 그대로 이어진다. */
  /** revive: 쓰러진 뒤 다시 시작하는 이동. 체력을 다 채워 도착한다. */
  private travel(exit: MapExit, revive = false): void {
    const data: SceneData = revive
      ? { map: exit.to, at: exit.arrive, awaken: true }
      : { map: exit.to, at: exit.arrive, hp: this.player.hp, herb: this.heroHurt.herb, resonance: this.resonance.carryMs(this.now) };
    this.restartWithFade(data);
  }

  /** 화면을 어둡게 한 뒤 장면을 data로 다시 시작한다 (이동, 보스 연습). */
  private restartWithFade(data: SceneData): void {
    this.traveling = true;
    this.clearAttackInput();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    const camera = this.cameras.main;
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(data));
    camera.fadeOut(TRAVEL_FADE_MS, 0, 0, 0);
  }

  /** 다음 날 아침으로 넘어가는 자막(cutscenes/Transitions.ts). */
  private transitionToMorning(at: Point, map: MapId = 'village', text: MorningCaption = RAID_MORNING): void {
    this.transitions.morning(at, map, text);
  }

  // ---------------------------------------------------------------- UI

  private buildUi(): void {
    this.primaryAction = 'attack';
    this.ui.buildControls();
    this.shield = this.add.graphics().setVisible(false);
  }

  private drawHud(): void {
    this.heroHurt.capInternal(this.player.hp, this.player.maxHp);
    this.hud.setHp(this.player.hp, this.player.maxHp, this.heroHurt.herb, this.heroHurt.internalDamage);
    this.drawOrbs();
    this.hud.setXp(this.progress.level, this.progress.xp, xpToNext(this.progress.level));
  }

  /** 화면 너비가 바뀔 때(회전, 창 크기 변경) 화면에 고정된 요소를 다시 배치한다. */
  /**
   * 카메라가 움직일 수 있는 범위. 바깥 맵은 월드 전체, 실내는 방 둘레만.
   * 방이 화면보다 작으면 방이 화면 가운데 오도록 범위를 화면 크기만큼 넓힌다.
   */
  private setCameraBounds(): void {
    const camera = this.cameras.main;
    const interior = this.map.interior;
    const { left, right, top, bottom } = interior ? interiorArtRect(interior) : outdoorArtBounds(this.map);
    const viewW = this.scale.gameSize.width / camera.zoom, viewH = VIEW_HEIGHT / camera.zoom;
    const width = Math.max(right - left, viewW), height = Math.max(bottom - top, viewH);
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    camera.setBounds(cx - width / 2, cy - height / 2, width, height);
  }

  /** 열려 있는 동안 게임을 멈추는 창들. 앞에 있을수록 먼저 입력을 받는다. 새 창은 여기에 한 줄 더한다. */
  private readonly overlays = new OverlayStack([
    overlay(() => this.upgradeCelebration, (card, input) => { if (input.escape || input.confirm()) card.confirm(); }, card => card.confirm()),
    // 전투 가이드는 화면을 새로 누르거나 Enter·E로만 넘어간다. 싸우던 손이 못 보고 넘기지 않게 공격 키, Esc, 뒤로 가기는 받지 않는다.
    overlay(() => this.guideCard, (card, input) => this.updateGuide(card, input), () => {}),
    overlay(() => this.rangeGuide, (guide, input) => this.updateGuide(guide, input), () => {}),
    overlay(() => this.panels?.death.made, (panel, input) => { if (input.escape || input.confirm()) panel.confirm(); }, panel => panel.confirm()),
    overlay(() => this.panels?.choice.made, (choice, input) => {
      if (input.escape) choice.cancel();
      else if (input.enter()) choice.accept();
    }, choice => choice.cancel()),
    overlay(() => this.panels?.pause.made, (menu, input) => { if (input.escape) menu.back(); }, menu => menu.back()),
    overlay(() => this.panels?.items.made, (panel, input) => { if (input.escape) panel.close(); }, panel => panel.close()),
    // 창을 연 키를 다시 누르면 닫히고, 다른 탭의 키는 그 탭으로 옮긴다.
    overlay(() => this.panels?.character.made, (panel, input) => {
      if (input.escape) panel.close();
      else if (input.character) panel.shortcut(input.character);
    }, panel => panel.close()),
    overlay(() => this.dialogue, (dialogue, input) => this.updateDialogue(dialogue, input), dialogue => dialogue.isLogOpen ? dialogue.closeLog() : dialogue.advance()),
    overlay(() => this.panels?.worldMap.made, (map, input) => {
      map.update(this.time.now);
      if (input.escape || input.map) map.close();
    }, map => map.close()),
    // Esc는 상세 → 목록 → 닫기, O는 바로 닫기
    overlay(() => this.panels?.journal.made, (journal, input) => {
      if (input.quest) journal.close();
      else if (input.escape) journal.back();
    }, journal => journal.back()),
    overlay(() => this.panels?.notebook.made, (notebook, input) => { if (input.escape) notebook.close(); }, notebook => notebook.close()),
    overlay(() => this.panels?.guild.made, (guild, input) => {
      guild.update();
      if (input.escape) guild.close();
    }, guild => guild.close()),
  ]);

  private updateGuide(guide: GuideCard | RangeGuide, input: OverlayInput): void {
    guide.update(this.time.now);
    if (input.talk()) guide.confirm();
    this.clearHoldInputs();
  }

  private updateDialogue(dialogue: DialogueBox, input: OverlayInput): void {
    // 대화 위로 일시정지나 캐릭터 창이 겹치지 않게 그 버튼의 눌림을 버린다.
    this.pauseButton.consumePress();
    this.characterButton?.consumePress();
    dialogue.update(input.step);
    this.stages.dialogueUpdate(input.step);
    this.miniGame?.dialogueUpdate?.(input.step);
    if (this.dialogueLogKey && Phaser.Input.Keyboard.JustDown(this.dialogueLogKey)) {
      dialogue.toggleLog();
      return;
    }
    if (dialogue.isLogOpen) {
      if (input.escape) dialogue.closeLog();
      return;
    }
    if (input.confirm()) dialogue.advance();
  }

  /** 창들이 이번 프레임에 볼 입력. 단축키의 눌림은 여기서 한 번 쓰고, 대화·공격 키는 창이 물어볼 때 쓴다. */
  private overlayInput(step: number, escape: boolean): OverlayInput {
    const { JustDown, KeyCodes } = Phaser.Input.Keyboard;
    // 여러 키 가운데 하나만 눌려도 나머지의 눌림까지 함께 비운다.
    const pressed = (keys: readonly Phaser.Input.Keyboard.Key[]) => {
      let hit = false;
      for (const key of keys) if (JustDown(key)) hit = true;
      return hit;
    };
    const character = this.characterKeys.find(key => JustDown(key));
    return {
      step, escape,
      character: character && (character.keyCode === KeyCodes.I ? 'items' : 'status'),
      map: pressed(this.mapKeys),
      quest: pressed(this.questKeys),
      talk: () => this.talkPressed(),
      confirm: () => {
        const talk = this.talkPressed();
        return pressed(this.attackKeys) || talk;
      },
      enter: () => pressed(this.talkKeys.filter(key => key.keyCode === KeyCodes.ENTER)),
    };
  }

  /** 게임을 멈추는 메뉴·창·대화·연출이 열려 있는지 */
  private menuOpen(): boolean {
    return this.overlays.isOpen || this.transitions.active || !!this.miniGame || this.traveling;
  }

  private layout(): void {
    const { width } = this.scale.gameSize;
    if (this.map) this.setCameraBounds();
    // 버튼·조이스틱·HUD·미니맵·퀘스트 표시·출구 안내, 그리고 창들
    this.ui.layout(width);
    this.panels?.layout(width);
    this.impacts?.layout(width);
    this.miniGame?.layout(width);
    this.opening?.layout(width);
    this.upgradeCelebration?.layout(width);
    this.dialogue.layout(width);
    this.bossHud?.layout(width);
    this.guideCard?.layout(width);
    this.rangeGuide?.layout(width);
    this.drawChapterShade(width);
    this.cutscenes.layout(width);
    this.stages.layout(width);
    this.transitions.layout();
  }

  /** 밤·해 질 녘 그늘(고르는 것은 story/storyShade.ts의 shadeFor). */
  private drawChapterShade(width: number): void {
    const kind = shadeFor(this.quests, this.mapId, !!this.map.interior, this.arrivedAtNight);
    if (!kind) {
      this.chapterShade?.destroy();
      this.chapterShade = undefined;
      return;
    }
    this.chapterShade ??= this.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING);
    const fill = SHADE_FILL[kind];
    const g = this.chapterShade.clear().fillStyle(fill.color, fill.alpha).fillRect(0, 0, width, VIEW_HEIGHT);
    if (kind !== 'dusk') return;
    // 해 질 무렵: 위쪽 하늘빛(보라)은 아래로 갈수록 서서히 옅어진다. 한 번에 칠하면 경계가 가로선으로 보인다.
    const bands = 32, skyHeight = VIEW_HEIGHT * 0.5;
    for (let i = 0; i < bands; i++) {
      // 띠끼리 겹치거나 틈이 생기면 그 줄만 진하거나 옅어 보이므로 정수 경계로 맞붙인다.
      const top = Math.round((skyHeight * i) / bands), bottom = Math.round((skyHeight * (i + 1)) / bands);
      g.fillStyle(0x522548, 0.13 * (1 - i / bands)).fillRect(0, top, width, bottom - top);
    }
  }

  // ---------------------------------------------------------------- 이동

  private readInput(): Phaser.Math.Vector2 {
    // 오프닝 동안에는 감독이 정한 방향으로만 천천히 걷는다.
    if (this.opening) return this.input2.copy(this.cutscenes.input).scale(this.cutscenes.walkScale);
    const v = this.input2.copy(this.joystick.vector);
    if (v.lengthSq() === 0 && this.keys) {
      const k = this.keys;
      v.set(
        (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0),
        (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0),
      );
      if (v.lengthSq() > 1) v.normalize();
    }
    return v;
  }

  private updatePlayer(time: number, dt: number): void {
    const player = this.player;
    let dodgePressed = this.dodgeButton.consumePress() || this.ui.consumeDodgeKey();
    this.heroInput.releaseAttack(this.attackButton.isDown || this.attackKeys.some(key => key.isDown));
    let blockKeyJustDown = false;
    const attackButtonPressed = this.attackButton.consumePress();
    const blockButtonPressed = this.blockButton?.consumePress() ?? false;
    for (const key of this.blockKeys) if (Phaser.Input.Keyboard.JustDown(key)) blockKeyJustDown = true;
    const presses = this.heroInput.takePresses(attackButtonPressed, blockButtonPressed, blockKeyJustDown);
    const attackPressed = presses.attack;
    let parryPressed = presses.parry;
    this.guard.blocking = false;
    // 오프닝 동안에는 공격·회피·막기를 받지 않는다.
    if (this.opening) {
      dodgePressed = false;
      parryPressed = false;
      this.heroInput.dropBuffers();
    } else if (parryPressed) {
      this.heroInput.bufferParry();
    }
    if (!player.alive) {
      this.heroInput.takeAttack();
      this.drainFlashInput();
      return;
    }
    // 파쇄 일격을 모으거나 내려치는 동안은 움직이지도, 다른 동작을 하지도 않는다. 단 내려친 뒤 후딜 후반부에는 회피·막기로 캔슬할 수 있다.
    if (this.shatterSkill.active) {
      const boundNow = this.mistThreads?.holds(player) || this.mistEffects?.bound;
      const canCancelShatter = !this.opening && this.shatterSkill.canCancel(time);
      if (canCancelShatter && ((dodgePressed && !boundNow && this.dodge.ready(time)) || (this.heroInput.wantsParry(parryPressed) && this.guard.ready(time)))) {
        this.shatterSkill.cancel();
      } else {
        this.shatterSkill.update(time);
        this.heroInput.dropBuffers();
        this.heroInput.takeAttack();
        this.drainFlashInput();
        this.dodgeButton.setEnabled(false);
        return;
      }
    }

    const followPause = player.sprite instanceof HeroSprite && player.sprite.isInFollowPause;
    this.heroInput.bufferAttack(time, attackPressed && !this.opening && this.primaryAction === 'attack',
      followPause ? this.heroAttack.nextAttackAt : undefined);

    const v = this.readInput();
    const force = v.length();
    const bound = this.mistThreads?.holds(player) || this.mistEffects?.bound;

    this.dodgeButton.setEnabled(!bound && this.dodge.ready(time));

    if (this.dodge.active) {
      this.updateDodge(time);
      // 회피 끝자락(80% 이상)에 막기·공격 입력이 들어오면 즉시 정밀 패링 또는 대시 공격으로 캔슬한다.
      if (this.dodge.canCancelToStrike() && !this.opening && this.heroInput.wantsParry(parryPressed) && this.guard.ready(time)) {
        this.dodge.finishForStrike(time);
        // 남은 회피 무적이 정밀 패링 창을 삼키지 않게 피격 무적이 아닐 때만 정리한다.
        if (time >= this.hero.damage.blinkUntil) player.invulnerableUntil = Math.min(player.invulnerableUntil, time);
        player.setDodging(false);
        this.heroAttack.allowBy(time);
      } else if (this.dodge.canCancelToStrike() && !this.opening && !bound && this.wantsAttack(time)) {
        this.dodge.finishForStrike(time);
        player.setDodging(false);
        this.heroAttack.allowBy(time);
      } else {
        this.drainFlashInput();
        if (!this.dodge.active) player.setDodging(false);
        return;
      }
    }
    player.setDodging(false);

    // 정통 피격 직후 짧은 경직 동안은 밀려남만 이어가고 공격·이동·막기·회피는 잠깐 묶는다(입력 버퍼는 유지).
    if (time < this.hero.damage.hitstunUntil) {
      player.setMotion(false);
      this.drainFlashInput();
      this.dodgeButton.setEnabled(false);
      return;
    }

    if (!bound && dodgePressed && this.dodge.ready(time)) {
      this.combatAudio.unlock();
      this.guard.cancelStance();
      this.guard.parryRiposteUntil = 0;
      this.hero.walk.halt();
      this.startDodge(time, v);
      return;
    }

    // 막기는 공격보다 우선한다. 짧게 누르면 2단 패링, 길게 눌러(chargeHoldMs) 충전 후 떼면 차지 패링이 발동한다.
    const blockHeld = !this.opening && ((this.blockButton?.isDown ?? false) || this.blockKeys.some(k => k.isDown));
    this.heroInput.noteBlockHeld(blockHeld);
    this.blockButton?.setEnabled(this.guard.buttonEnabled(time));
    const chargingParry = this.hero.stance.update(time, {
      pressed: parryPressed, held: blockHeld, move: v, canCharge: chargeParryLearned(this.quests),
    });

    const flashPressed = (this.flashButton?.consumePress() ?? false) || this.ui.consumeFlashKey();
    if (flashPressed && !this.opening && !bound && !this.dodge.active && !this.guard.blocking && !chargingParry
      && !this.shatterSkill.active && this.heroAttack.ready(time) && this.hero.flash.release(time, v)) return;

    // 초 단위 애니메이션과 밀리초 시계의 부동소수점 오차로 한 프레임 쉬지 않게 한다.
    if (!this.opening && !this.guard.blocking && !chargingParry && this.wantsAttack(time) && this.heroAttack.ready(time)) {
      this.combatAudio.unlock();
      this.guard.cancelStance();
      this.hero.blade.start(time, v);
      this.heroInput.takeAttack();
    }

    // 잔심이 끝난 복귀 구간에서 이동을 입력하면 공격을 거두고 달리기로 이어진다.
    if (player.isAttacking && force > 0.25 && !bound && canMoveCancelAttack(this.heroAttack.stageActive, time - this.heroAttack.startedAt)) {
      player.endAttack();
      this.hero.blade.drop();
    }
    const indoors = this.map.interior !== undefined || this.mapId.startsWith('in-');
    this.hero.walk.update(time, dt, {
      move: v, bound: !!bound, charging: chargingParry, indoors, maxSpeed: this.walkSpeedLimit(time, chargingParry, indoors),
    });
  }

  /** 지금 낼 수 있는 가장 빠른 걸음 (px/s): 둔화, 물웅덩이와 중력장, 막기, 실내, 전투 사건(메고 가는 짐), 공명 */
  private walkSpeedLimit(time: number, charging: boolean, indoors: boolean): number {
    const { x, y } = this.player;
    // 얕은 물웅덩이·떠돌이 추 중력장은 다른 둔화와 겹치지 않고 더 느린 쪽만 받는다.
    // 물결 기운이 칼에 담겨 있으면 물웅덩이에서 느려지는 대신 미끄러지듯 빨라지고,
    // 부동 연고(둔화 저항)가 켜져 있으면 물웅덩이·중력장 둔화를 무시한다.
    const steady = this.heroHurt.steadyActive(time);
    const wading = !!this.waterPuddles?.slows(x, y, this.now);
    const gliding = wading && waterMobilityActive(this.absorb);
    const puddle = wading && !gliding && !steady ? WATER_PUDDLE.speedScale : 1;
    const rawGravity = this.mobGroundZones?.speedScaleAt(x, y, this.now) ?? 1;
    const gravity = steady ? Math.max(1, rawGravity) : rawGravity;
    const guard = charging ? BLOCK.chargeMoveScale : this.guard.blocking ? BLOCK.moveScale : 1;
    return PLAYER_SPEED * Math.min(this.heroHurt.speedScale(time), puddle, gravity)
      * (gliding ? ABSORB.water.puddleSpeedBonus : 1)
      * guard * (indoors ? LOCOMOTION.indoorSpeedScale : 1) * this.encounters.walkScale() * resonanceSpeed(this.resonating, this.resonance.power);
  }

  private dismissHint(): void {
    this.hud.dismissHint();
  }

  /** 밀려남을 적용하고 서서히 줄인다. 벽은 통과하지 못한다. */
  private applyKnockback(character: Character, dt: number): void {
    const k = character.knockback;
    if (this.mistThreads?.holds(character) || (character === this.player && this.mistEffects?.bound)) { k.set(0, 0); return; }
    if (k.lengthSq() < 4) {
      k.set(0, 0);
      return;
    }
    if (character.alive) {
      const next = this.walkArea.move(character.x, character.y, k.x * dt, k.y * dt, this.scratch);
      character.placeAt(next.x, next.y);
      // 세게 밀려나면 발밑에 흙먼지가 인다.
      if (k.lengthSq() > 260 * 260 && this.now - (this.slideDustAt.get(character) ?? -1e9) > 70) {
        this.slideDustAt.set(character, this.now);
        this.impacts.dust(character.x, character.y, 1, this.now, 20);
      }
    }
    k.scale(Math.max(0, 1 - KNOCKBACK_DAMPING * dt));
  }

  private separateEnemies(dt: number): void {
    const push = ENEMY.separationSpeed * dt;
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i].character;
      if (!a.alive) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j].character;
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) >= ENEMY.separationX || Math.abs(dy) >= ENEMY.separationY) continue;
        // 완전히 같은 자리에 있으면 순서대로 좌우로 나눈다.
        const side = dx === 0 ? 1 : Math.sign(dx);
        let next = this.walkArea.move(a.x, a.y, -side * push, 0, this.scratch);
        a.placeAt(next.x, next.y);
        next = this.walkArea.move(b.x, b.y, side * push, 0, this.scratch);
        b.placeAt(next.x, next.y);
      }
    }
  }

  // ---------------------------------------------------------------- 전투

  private stopForMistBind(): void {
    this.dodge.stop();
    this.player.setDodging(false);
    this.dodgeButton.setEnabled(false);
    this.player.setMotion(false);
    this.player.knockback.set(0, 0);
    this.heroAttack.lunge = undefined;
  }

  /** 지금 장면의 안개 실·안개 기술 (갈대밭 미리보기 또는 안개섬 버티기) */
  private get mistThreads(): MistThreads | undefined { return this.mistWeaver?.threads ?? this.holdout?.threads; }
  private get mistEffects(): MistWeaverEffects | undefined { return this.mistWeaver?.effects ?? this.holdout?.effects; }

  /** 시온이 쓰러지지 않은 버티기 실패: 그 장면의 대사 뒤 버티기를 처음부터 다시 한다(잔광 없음, 잃는 것 없음). */
  private failHoldout(failure: keyof typeof FAILURE_LINES): void {
    this.bossHud?.hideBar();
    this.cameras.main.shake(320, 0.007);
    this.clearHoldInputs();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.dialogue.open(FAILURE_LINES[failure], () => {
      this.onResume();
      this.travel({ to: 'mist-island', arrive: { ...HOLDOUT_START }, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: HOLDOUT_START });
    });
  }

  /** 퀘스트 14: 안개를 잣는 자를 일으키고 MistHoldout을 만든다 (흐름은 encounters/MistHoldoutFight.ts) */
  private startHoldout(time: number, events: Pick<HoldoutEvents, 'fail' | 'succeed'>): { run: MistHoldout; caster: Enemy } | undefined {
    const evan = this.npcs.find(n => n.def.id === 'evan');
    const morgan = this.npcs.find(n => n.def.id === 'morgan');
    const stage = this.islandStage;
    if (!evan || !morgan || !stage) return undefined;
    const caster = new Enemy(this, 'mist-weaver', 1500, 600, 14);
    this.enemies.push(caster);
    this.storyFoes.add(caster);
    const sprite = caster.character.sprite;
    if (!(sprite instanceof MonsterSprite)) return undefined;
    for (const npc of [evan, morgan]) this.interactables = this.interactables.filter(spot => spot !== npc.spot);
    const run = new MistHoldout(this, caster.character, sprite, this.player, evan, morgan, stage, {
      placeCaster: at => caster.character.placeAt(at.x, at.y),
      showCaster: visible => caster.character.setVisible(visible),
      showCallout: text => this.hud.showCallout(text),
      push: direction => {
        this.player.knockback.set(direction.x * ENEMY.knockback * 1.6, direction.y * ENEMY.knockback * 1.6 * VERTICAL_SPEED_RATIO);
        this.heroAttack.lunge = undefined;
      },
      bind: () => this.stopForMistBind(),
      damage: () => {
        const { taken, died } = this.hero.damage.take({ ...woundFrom(caster, 1, undefined), damage: 6, source: '안개 고리', dot: true });
        this.combatAudio.playHeroHurt(false);
        this.impacts.hurtVignette(0.28, 170);
        this.feedback.damage(this.player.x, this.player.y - 125, taken, '#dec7ff', 37, 0);
        this.drawHud();
        if (died) this.onPlayerDeath();
      },
      fail: events.fail,
      succeed: events.succeed,
    }, time);
    this.impacts.screenFlash(0x1a1030, 0.3, 260);
    this.hud.showCallout('안개를 잣는 자가 일어선다 · 종이 걸릴 때까지 지키세요');
    return { run, caster };
  }

  private updateMistWeaver(time: number): void {
    const fight = this.mistWeaver;
    if (!fight || !this.player.alive) return;
    const { caster, evan, threads, effects, clones } = fight;
    effects.update(time, this.dodge.dodging(time));
    if (effects.active || effects.sleeping) return;
    const result = clones.update(time);
    if (result?.repelled) this.hud.showCallout('분신을 모두 막았다');
    else if (result?.reached.length) this.hud.showCallout('분신이 매듭과 고치에 닿았다');
    if (clones.active) return;
    if (!evan.walking && !threads.holds(evan)) {
      const x = evan.def.x + (evan.x <= evan.def.x ? 38 : -38);
      evan.walkTo([{ x, y: evan.def.y }], 0.65);
    }
    const target = fight.aimAtEvan ? evan : this.player;
    const c = caster.character;
    const range = Math.hypot(this.player.x - c.x, this.player.y - c.y);
    if (!threads.active && range <= MIST_THREADS.castRange && time >= fight.nextCloneAt) {
      fight.nextCloneAt = Infinity;
      clones.start(time, c);
    } else if (!threads.active && range <= MIST_THREADS.castRange && time >= fight.nextSkillAt) {
      switch (fight.extraSkill++ % 3) {
        case 0: effects.castGust(time); break;
        case 1: effects.castCocoon(time); break;
        case 2: {
          const at = [{ x: 605, y: c.y - 125 }, { x: 690, y: c.y + 125 }]
            .find(p => Math.hypot(p.x - this.player.x, p.y - this.player.y) > 110 && this.walkArea.contains(p.x, p.y));
          if (at) effects.relocate(time, at);
          break;
        }
      }
      if (fight.extraSkill % 3 === 0) {
        fight.threadCasts = 0;
        fight.nextSkillAt = Infinity;
        fight.nextCloneAt = time + 1650;
      } else fight.nextSkillAt = time + 4750;
    } else if (fight.threadCasts < 2 && range <= MIST_THREADS.castRange && threads.cast(time, c, target)) {
      fight.aimAtEvan = !fight.aimAtEvan;
      if (++fight.threadCasts === 2) fight.nextSkillAt = time + MIST_THREADS.cooldownMs;
      this.hud.showCallout(MIST_THREADS.name);
    }
    const caught = threads.update(time);
    if (caught === this.player) {
      this.stopForMistBind();
    }
  }

  private onAttackKeyDown(): void {
    // JustDown은 같은 프레임의 keyup에서 지워지므로 눌림 이벤트를 별도로 기억한다.
    this.heroInput.attackKeyDown();
  }

  private onBlockKeyDown(_key: Phaser.Input.Keyboard.Key, event?: KeyboardEvent): void {
    // 히트스톱 중이나 같은 프레임에 빠르게 눌렀다 뗀 L 입력이 Key.onUp에서 지워지지 않도록 래치한다.
    this.heroInput.blockKeyDown(event?.repeat ?? false);
  }

  private clearAttackInput(): void {
    this.heroInput.clear();
    this.attackButton?.consumePress();
    this.blockButton?.consumePress();
    this.flashButton?.consumePress();
    this.ui?.clearFlashKey();
    for (const button of this.skillButtons) button.consumePress();
    this.ui?.clearSkillKeys();
  }

  /** 포커스 이탈·메뉴·컷신 진입/종료 시 조이스틱·차지 패링·대기 입력을 모두 깔끔히 비운다. */
  private clearHoldInputs(): void {
    this.clearAttackInput();
    this.joystick?.release();
    this.attackButton?.release();
    this.dodgeButton?.release();
    this.blockButton?.release();
    this.flashButton?.release();
    this.potionButton?.release();
    this.resonanceButton?.release();
    for (const button of this.skillButtons) button.release();
    this.dodgeButton?.consumePress();
    this.ui?.clearDodgeKey();
    this.resonanceButton?.consumePress();
    this.pauseButton?.consumePress();
    this.characterButton?.consumePress();
    this.clearQuickItemInput();
    if (this.dialogueLogKey) Phaser.Input.Keyboard.JustDown(this.dialogueLogKey);
    this.guard.dropCharge();
    this.guard.parryWhiffDeferred = false;
  }

  private wantsAttack(time = this.now): boolean {
    return this.primaryAction === 'attack'
      && this.heroInput.wantsAttack(time, this.attackButton.isDown || this.attackKeys.some((key) => key.isDown));
  }

  /** 회피 시작. 조이스틱 방향으로, 입력이 없으면 바라보는 쪽으로 미끄러진다. */
  private startDodge(time: number, input: Phaser.Math.Vector2): void {
    const player = this.player;
    this.dismissHint();
    this.clearAttackInput();
    this.guard.breakBlock();
    player.endAttack();
    this.hero.blade.drop();
    this.heroAttack.comboStage = 0;

    const hero = player.sprite;
    const facing = dodgeFacingFor(input.x, input.y, hero instanceof HeroSprite ? hero.lookDirection : player.facing < 0 ? 'left' : 'right');
    const direction = attackVector(facing);
    player.face(direction.x);
    if (hero instanceof HeroSprite) hero.setAttackFacing(facing);

    // 민첩(DEX)이 높을수록 회피를 빨리 다시 쓴다. 물결 흡수 중이거나 부동 연고가 켜져 있으면 달팽이 물길 미끄러짐을 무시한다.
    const slickScale = waterMobilityActive(this.absorb) || this.heroHurt.steadyActive(time)
      ? 1 : (this.mobGroundZones?.dodgeScaleAt(player.x, player.y, time) ?? 1);
    const invulnerableUntil = this.dodge.start(time, player, direction, this.dodgeCooldownMs(), slickScale);
    this.combatAudio.playDodge();
    this.impacts.dust(player.x, player.y, 5, time, 50);
    this.questEvent({ type: 'dodge' });
    this.heroAttack.holdUntil(this.dodge.until);
    player.invulnerableUntil = Math.max(player.invulnerableUntil, invulnerableUntil);
    player.knockback.set(0, 0);
    player.setDodging(true);
    this.dodgeButton.setEnabled(false);
  }

  private updateDodge(time: number): void {
    const player = this.player;
    const { dx, dy } = this.dodge.step(time);
    const next = this.walkArea.move(player.x, player.y, dx, dy, this.scratch);
    player.placeAt(next.x, next.y);

    if (this.dodge.ghostDue(time)) {
      if (player.sprite instanceof HeroSprite || player.sprite instanceof Phaser.GameObjects.Sprite) {
        this.effects.spawnGhost(player.sprite, player.x, player.y, player.y - 1, time);
      }
    }
  }

  /** 맞은 적의 뒤처리: 쓰러졌으면 경험치·퀘스트·전리품·처치 폭발, 아니면 밀려나고 움찔한다. */
  private resolveEnemyHit(enemy: Enemy, died: boolean, dirX: number, dirY: number, push: number): void {
    const c = enemy.character;
    if (died) {
      const wasBoss = enemy === this.boss;
      const recoveringStaff = this.mapId === 'river-road' && enemy.kind === 'water-magpie' && whiteFlowerStep(this.quests) === 3;
      const staff = recoveringStaff && c.sprite instanceof MonsterSprite ? c.sprite.takePilgrimStaff() : undefined;
      enemy.kill();
      this.monsterNotebook.killed(enemy);
      if (staff) this.animatePilgrimStaffPickup(staff, c.x, c.y);
      const lastKill = wasBoss || this.enemies.every(e => !e.character.alive || e.kind === 'mist-weaver');
      this.impacts.splatter(c.x, c.y, enemy.color, this.now);
      this.impacts.killBurst(c.x, c.y, enemy.color, dirX, dirY, lastKill, this.now);
      const raid = this.raidEnemies.has(enemy);
      if (!raid && !this.storyFoes.isStory(enemy) && enemy.kind !== 'swamp-lurker') this.enemyRespawns.push({ at: this.now + ENEMY.respawnMs, enemy });
      // 주인공이 몬스터보다 너무 높으면 경험치가 줄어든다.
      if (!enemy.rewardless) this.gainXp(xpForKill(enemy.stats.xp, enemy.level, this.progress.level), c.x, c.y - 185);
      const encounter = raid ? 'village-raid' as const : enemy.midBoss;
      // 3장 단계 2: 순례자를 둘러싼 미끄럼이만 센다(맵에 원래 사는 미끄럼이는 세지 않는다).
      const trapBound = this.allies.trapBound(enemy, this.now);
      if ((!recoveringStaff || staff) && chapterThreeKillCounts(this.quests, this.mapId, enemy.kind, this.storyFoes.isChapterThree(enemy), trapBound)) {
        this.questEvent({ type: 'kill', map: this.mapId, monster: enemy.kind, ...(encounter ? { encounter } : {}) });
      } else if (snaresSet(this.quests, this.mapId) && enemy.kind === 'pondweed-creeper') {
        // 서브 「카야의 덫」: 덫에 묶이지 않은 덩굴이는 흩어졌다가 다시 뭉친다(세지 않는다).
        this.progressEffects.showPopup(c.x, c.y - 150, '흩어졌다… 덫에 묶어서 쳐야 한다', '#d8f0b0');
      }
      if (!enemy.rewardless) this.economyUi.collectDrop(c.x, c.y, enemy.kind, enemy.level);
      if (enemy === this.boss) this.onBossDefeated(enemy);
    } else if (enemy.boss) {
      // 보스는 보통 공격에 움찔하지 않고 조금만 밀린다. 체력이 절반 아래로 떨어지면 포효하며 2페이즈.
      c.knockback.set(dirX * push * BOSS.knockbackScale, dirY * push * BOSS.knockbackScale * VERTICAL_SPEED_RATIO);
      enemy.onHit(this.now, this.walkArea, this.player);
      if (entersPhaseTwo(enemy.phase, c.hp, c.maxHp)) this.startBossRoar(enemy);
    } else if (enemy.midAttack) {
      // 공격 중인 적은 맞아도 공격을 끊지 않는다(밀리지도, 멈칫하지도 않는다). 피해만 받고 붉게 번쩍인다.
      // 공격을 끊는 것은 패링·저스트 회피·차지 패링뿐이다.
      c.flash(0xffc4c4);
    } else if (enemy.elite) {
      // 정예는 공격 중이 아니어도 맞아서 움찔하지 않는다: 조금만 밀리고 바로 공격할 수 있다.
      c.knockback.set(dirX * push * BOSS.knockbackScale, dirY * push * BOSS.knockbackScale * VERTICAL_SPEED_RATIO);
      c.flash(0xffc4c4);
      enemy.flinchlessHit(this.now);
    } else if (!enemy.takeHitStagger(this.now)) {
      // 보통 적이 연속으로 맞아 버티는 중(combat/poise.ts): 움찔하지도 밀리지도 않고 공격할 수 있다.
      c.flash(0xffc4c4);
      enemy.flinchlessHit(this.now);
    } else {
      c.knockback.set(dirX * push, dirY * push * VERTICAL_SPEED_RATIO);
      enemy.interrupt(this.now);
      enemy.onHit(this.now, this.walkArea, this.player);
    }
  }

  /** 경험치를 더하고, 레벨이 오르면 능력치를 올리고 체력을 가득 채운다. */
  private gainXp(amount: number, x: number, y: number): void {
    const result = addXp(this.progress, amount);
    this.progress = { level: result.level, xp: result.xp };
    saveProgress(this.storage, this.progress);
    if (amount > 0) this.progressEffects.showXp(x, y, amount);

    if (result.levelsGained > 0) {
      const player = this.player;
      this.recomputeStats();
      this.heroHurt.rescaleHerb(this.stats.maxHp);
      player.setMaxHp(this.stats.maxHp + this.heroHurt.herb, player.alive);
      this.hud.showCallout(`능력치 포인트 +${pointsLeft(result.level, this.character.alloc)} · 상태창에서 올려 보세요`);
      player.setLevel(result.level);
      this.hud.showLevelUp(result.level);
      this.progressEffects.levelUpBurst(player.x, player.y);
    }
    this.drawHud();
  }

  // ---------------------------------------------------------------- 일시정지·설정

  /** 브라우저 테스트가 부르는 옛 이름: 설정 적용은 GameUi에 있다. */
  private applySettings(settings: Settings): void { this.ui.applySettings(settings); }

  /** 뒤로가기 버튼: 메뉴가 열려 있으면 한 단계 뒤로, 아니면 일시정지. */
  private onBackButton(): void {
    if (this.opening) { this.opening.skip(); return; }
    if (this.transitions.active || this.traveling) return;
    if (this.miniGame && !this.dialogue.isOpen) {
      this.miniGame.clearPull();
      const pause = this.panels?.pause.made;
      if (pause?.isOpen) pause.back();
      else this.openPause();
      return;
    }
    if (!this.overlays.back()) this.openPause();
  }

  private syncBgm(): void {
    if (this.festivalStage) { bgmPlayer.stop(0.2); return; }
    const bossActive = !!(this.boss?.character.alive || this.holdout || this.springHoldout);
    const theme = bgmThemeFor(this.mapId, {
      bossActive,
      raid: chapterPhase(this.quests) === 'raid',
      ferryNight: ferryNight(this.quests),
    });
    bgmPlayer.play(theme);
  }

  private openPause(): void {
    this.clearHoldInputs();
    if (!this.panels || this.overlays.isOpen || this.traveling || !this.player?.alive || this.opening || this.transitions.active) return;
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.setQuickButtonsVisible(false);
    this.combatAudio.unlock();
    this.combatAudio.playUi('open');
    this.pauseMenu?.open();
  }

  /** 메뉴를 닫을 때 메뉴를 누르던 입력이 공격·회피·대화로 이어지지 않게 비운다. */
  private onResume(): void {
    // 고르기 창이 닫히며 상점을 열었을 때도 단추는 그 상점이 닫힐 때까지 감춰 둔다.
    const panelOpen = this.panels?.items.made?.isOpen || this.panels?.character.made?.isOpen;
    const keepControlsHidden = !!(this.dialogue?.isOpen || this.upgradeCelebration?.isOpen || this.miniGame || panelOpen);
    this.attackButton.setVisible(!keepControlsHidden);
    this.heroInput.suppressAttack();
    this.pauseButton.setVisible(!keepControlsHidden);
    this.characterButton?.setVisible(!keepControlsHidden);
    this.setQuickButtonsVisible(!keepControlsHidden);
    this.clearHoldInputs();
    for (const key of [...this.dodgeKeys, ...this.talkKeys, ...this.attackKeys, ...this.blockKeys, ...this.mapKeys]) Phaser.Input.Keyboard.JustDown(key);
    if (!keepControlsHidden && this.pendingAppearanceReveal && this.player?.alive) {
      const reveal = this.pendingAppearanceReveal;
      this.pendingAppearanceReveal = undefined;
      this.time.delayedCall(120, () => this.playFieldAppearanceReveal(reveal));
    }
  }

  /** 무기·방어구 외형 진화가 메뉴 안에서 일어나면 필드로 돌아왔을 때 한 번에 변신 연출을 보여 준다. */
  private queueAppearanceReveal(visual: UpgradeVisual): void {
    const prev = this.pendingAppearanceReveal;
    if (prev) {
      const kind = prev.kind === visual.kind ? visual.kind : 'both';
      this.pendingAppearanceReveal = {
        kind,
        stage: Math.max(prev.stage, visual.stage),
        weaponId: visual.weaponId ?? prev.weaponId,
        armorBefore: prev.armorBefore ?? visual.armorBefore,
        armorAfter: visual.armorAfter ?? prev.armorAfter,
        badge: prev.badge && visual.badge && prev.badge !== visual.badge ? `${prev.badge} · ${visual.badge}` : (visual.badge ?? prev.badge),
      };
    } else {
      this.pendingAppearanceReveal = visual;
    }
    if (!this.menuOpen() && this.player?.alive) {
      const reveal = this.pendingAppearanceReveal;
      this.pendingAppearanceReveal = undefined;
      this.playFieldAppearanceReveal(reveal);
    }
  }

  /** 필드 위 시온에게 무기·방어구 외형 해금 변신 이펙트(빛기둥·광륜·칼날 별빛·줌·사운드)를 터뜨린다. */
  private playFieldAppearanceReveal(visual: UpgradeVisual): void {
    const player = this.player;
    if (!player?.alive || this.menuOpen()) return;
    const theme = upgradeStageTheme(visual.stage);
    let bladeMid: { x: number; y: number } | undefined;
    if (player.sprite instanceof HeroSprite) {
      const blade = player.sprite.getBlade();
      bladeMid = { x: (blade.base.x + blade.tip.x) / 2, y: (blade.base.y + blade.tip.y) / 2 };
    }
    player.flash(theme.glow);
    this.progressEffects.gearTransformBurst(player.x, player.y, visual, bladeMid);
    this.impacts.screenFlash(theme.primary, visual.stage >= 5 ? 0.16 : 0.1, 220);
    this.feedback.zoom(theme.zoomPeak, 160, 420);
    this.combatAudio.unlock();
    this.combatAudio.playForgeUpgrade(true, visual.stage);
  }

  // ---------------------------------------------------------------- 대화

  /** E·Enter 보조 상호작용 키의 눌림을 한 번만 센다. */
  private talkPressed(): boolean {
    let pressed = false;
    for (const key of this.talkKeys) {
      if (Phaser.Input.Keyboard.JustDown(key)) pressed = true;
    }
    return pressed;
  }

  private onDialoguePointer(pointer?: Phaser.Input.Pointer): void {
    if (!this.dialogue.isOpen || this.panels?.pause.made?.isOpen) return;
    if (this.dialogue.isLogOpen || (pointer && this.dialogue.isPointerOnControls(pointer.x, pointer.y))) return;
    // 이 누름은 대화를 넘기는 데 썼다. 같은 누름이 그 자리의 전투 버튼(공명·막기 등)으로 이어지지 않게 적어 둔다.
    if (pointer) this.dialogueTap = { id: pointer.id, downTime: pointer.downTime };
    this.dialogue.advance();
  }

  /**
   * 전투 버튼이 이 누름을 받지 않을지: 대화·메뉴·창이 열려 있거나, 대화를 넘기거나 닫은 바로 그 누름일 때.
   * 버튼과 대화의 누름 처리 순서가 정해져 있지 않아, 마지막 줄을 닫은 누름이 버튼에 먼저 닿지 않아도 막는다.
   */
  private readonly ignoreCombatPress = (pointer: Phaser.Input.Pointer): boolean =>
    this.menuOpen() || (this.dialogueTap?.id === pointer.id && this.dialogueTap.downTime === pointer.downTime);

  /** 싸우는 중에는 말을 걸 수 없다. 보스 등장 경고 중에도 건물·출구 이탈을 막는다. */
  /** 회피 재사용 대기: 마을에서 싸우지 않을 때는 DODGE.townCooldownMs, 그 밖(마을의 전투 포함)에는 민첩이 줄인 기본 대기 */
  private dodgeCooldownMs(): number {
    return dodgeCooldownMs(isTownMap(this.mapId), this.inCombat(), this.derived.dodgeCooldown);
  }

  private inCombat(): boolean {
    return this.bossFight.busy || this.encounters.busy
      || !!this.mistWeaver?.threads.active
      || !!this.mistWeaver?.effects.active
      || !!this.mistWeaver?.clones.active
      || this.holdoutWarningEnd !== undefined || !!this.holdout?.busy
      || this.enemies.some((e) => e.state === 'chase' || e.state === 'footwork' || e.state === 'windup' || e.state === 'recover' || e.state === 'roar' || e.state === 'retreat' || e.state === 'skill' || e.state === 'dive' || e.state === 'mob-hop' || e.state === 'mob-tuck' || e.state === 'air-drop');
  }

  private setPrimaryAction(action: ActionIcon, label: string): void {
    this.attackButton.setLabel(label);
    if (this.primaryAction === action) return;
    this.primaryAction = action;
    const icon = actionIcon(action);
    const colors: Partial<Record<ActionIcon, number>> = {
      attack: 0x8a2c2c,
      enter: 0x22644e,
      exit: 0x8b5e1e,
      talk: 0x2e4c6b,
      inspect: 0x2e4c6b,
      rest: 0x2f6440,
      heal: 0x2f6440,
    };
    this.attackButton.setColor(colors[action] ?? 0x8a2c2c);
    this.attackButton.setIcon(icon.texture, icon.frame);
  }

  private hideTalkMarker(): void {
    this.talkMarker.setVisible(false);
    this.doorVisuals?.hideBadge();
  }

  /** 가까운 대상과 주 행동 버튼 (InteractionSystem.update). 화면 테스트가 부르는 이름이라 남긴다. */
  private updateInteraction(_time?: number): void {
    this.interaction.update();
  }

  /** 문·배·나가기 (InteractionSystem.enterDoor). 화면 테스트와 출구 안내도 부른다. */
  private enterDoor(target: Interactable): void {
    this.interaction.enterDoor(target);
  }

  /** 말을 건 자리 하나: 계획(story/talkPlan.ts)을 대화 흐름(scenes/game/TalkFlow.ts)이 차례로 한다. 화면 테스트도 부른다. */
  private openDialogue(target: Interactable, confirmed = false): void {
    this.talkFlow.open(target, confirmed);
  }

  /** 조사 지점 살펴보기: 줄을 보이고, 닫히면 퀘스트에 알린 뒤 이어지는 연출(story/talkScenes.ts)을 한다. */
  private openInspection(target: Interactable, spot: InspectSpot, lines: readonly DialogueLine[], cue?: (line?: number) => void): void {
    this.clearHoldInputs();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    const camera = this.cameras.main;
    const fork = spot === 'island-fork' && !!this.islandStage;
    const hiddenForFork = fork ? this.children.list.filter((o): o is Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible =>
      'scrollFactorX' in o && o.scrollFactorX === 0 && 'visible' in o && o.visible === true && o !== this.chapterShade) : [];
    if (fork) {
      for (const object of hiddenForFork) object.setVisible(false);
      camera.stopFollow();
      camera.pan(target.x, target.y + 32, 300, 'Sine.easeInOut');
      this.islandStage?.showForkComparison(this.now);
    }
    this.dialogue.open(lines, () => {
      if (fork) {
        for (const object of hiddenForFork) if (object.active) object.setVisible(true);
        camera.startFollow(this.player, false, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y);
      }
      cue?.();
      this.recordInspection(spot);
    }, index => {
      this.stages.inspectionLine(spot, index);
      cue?.(index);
    });
  }

  /** 살펴본 것을 퀘스트에 적고, 뒤따르는 연출(환영이 흩어진다, 조안이 남는다, 아침, 창고 문 …)을 한다. 연출은 story/talkScenes.ts가 고른다. */
  private recordInspection(spot: InspectSpot): void {
    const islandBefore = mistIslandStep(this.quests);
    this.questEvent({ type: 'inspect', spot, map: this.mapId });
    this.onResume();
    this.drawStoryProps();
    for (const scene of inspectScenes(spot, islandBefore, this.quests)) this.playTalkScene(scene);
  }

  /** 시온을 세우고 대사를 보여 준다 (잠긴 문, 되돌아서기, 맵 연출의 독백) */
  private speak(lines: readonly DialogueLine[], done?: () => void): void {
    this.clearHoldInputs();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.dialogue.open([...lines], () => {
      this.onResume();
      done?.();
    });
  }

  /** 말을 걸기 전 준비: 그 사람을 세우고 주인공을 멈추고 버튼·표시를 숨긴다. 말을 건 사람을 돌려준다. */
  private prepareTalk(target: Interactable): Npc | undefined {
    const player = this.player;
    // 말을 건 사람만 걷던 것을 멈추고 이쪽을 본다.
    // 종소리의 밤 물가의 여관 주인은 대화 뒤 연출(story/nightBell.ts)이 깨운다. 대사 동안에는 잠든 채 안개 위에 발을 올리고 있다.
    const talked = this.npcs.find(npc => npc.spot === target);
    if (!(talked?.sleepwalking && ferryNightStep(this.quests) === 2)) talked?.talkedTo(this.now, player);
    this.hud.dismissHint();
    this.clearHoldInputs();
    player.setMotion(false, target.x - player.x);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    return talked;
  }

  /** 숨어들기 한 프레임: 칼질·구르기는 소리를 낸다. 붙잡히면 그 연출이 정한 대사 뒤 정한 자리에서 다시 한다. */
  private updateStealth(time: number, dt: number): void {
    const watch = this.stages.stealth;
    if (!watch || this.traveling) return;
    const noisy = !!this.attackTrace || time < this.dodge.until;
    if (!watch.view.update(time, dt, this.player, noisy)) return;
    this.clearHoldInputs();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.cameras.main.shake(220, 0.006);
    const { lines, to, retry } = watch.caught();
    this.dialogue.open(lines, () => {
      if (!to) {
        this.onResume();
        retry?.();
        return;
      }
      this.travel({ to: to.map, arrive: to.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: to.at });
    });
  }

  /**
   * 이야기 소품: 퀘스트 11 창고 구석의 종(천을 덮었다가 모르간이 나타나면 걷힌다)과 밀랍 자루, 상자 위의 장부,
   * 퀘스트 12 진흙 속 종의 추(찾아 메기 전까지).
   */
  private drawStoryProps(): void {
    for (const image of this.storyProps ?? []) image.destroy();
    this.storyProps = storyProps(this.quests, this.mapId).map(prop => {
      if (prop.art !== 'fisher-reunion') return placeBronzeProp(this, STORY_PROP_TEXTURE[prop.art], prop.x, prop.y, prop.height, prop.depth);
      const image = this.add.image(prop.x, prop.y, FISHER_REUNION_ART).setOrigin(.5, 1).setDepth(prop.depth ?? prop.y).setName(FISHER_REUNION_ART);
      return image.setScale(prop.height / image.height);
    });
  }

  /** 대화·살펴보기 뒤의 연출 하나를 한다(고르는 것은 story/talkScenes.ts). */
  private playTalkScene(scene: TalkScene): void {
    switch (scene.kind) {
      case 'morning':
        if (scene.rest) this.applyRest(scene.rest);
        this.transitionToMorning(scene.at, scene.map, scene.caption);
        return;
      case 'night': this.spendNight(scene.rest); return;
      case 'travel':
        this.travel({ to: scene.map, arrive: scene.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: scene.at });
        return;
      case 'reenter': {
        const at = { x: this.player.x, y: this.player.y };
        this.travel({ to: this.mapId, arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
        return;
      }
      case 'cutscene':
        this.cutscenes.play(scene.id);
        return;
      case 'callout': this.hud.showCallout(scene.text); return;
      case 'joan-joins':
        this.setCompanion('joan');
        this.npcs.find(n => n.def.id === 'joan')?.setVisible(false);
        this.interactables = this.interactables.filter(spot => spot.id !== 'npc-joan');
        this.transitions.eastBankCrossing();
        return;
      case 'dissolve-sia': this.islandStage?.dissolveSia(this.now); return;
      case 'joan-stays': this.joanStaysAtDock(); return;
    }
  }

  private spendNight(id: RestPointId): void {
    this.playRestStage(id, { overnight: true }, () => this.hud.showCallout(`${REST_POINTS[id].name} · 다음 날 아침`));
  }

  private restWithPresentation(id: RestPointId): void {
    if (this.traveling) return;
    if (!canRest(this.quests)) {
      this.transitions.closeCampfire();
      this.hud.showCallout('지금은 쉴 때가 아니야');
      return;
    }
    this.playRestStage(id, {}, () => {
      const overnight = REST_POINTS[id].kind === 'sleep';
      const flaskNote = activeLesson(this.quests)?.id === 'potion' ? '' : ` · 물약 병 ${flaskMax(this.flask)}회 가득`;
      this.hud.showCallout((overnight ? '개운하게 일어났다 · 체력 회복' : '체력을 회복했다') + flaskNote);
    });
  }

  private playRestStage(id: RestPointId, options: { overnight?: boolean; interrupted?: boolean }, finish: () => void): void {
    this.transitions.rest(id, { ...options, armorStage: armorAppearanceStage(this.character.gear) }, finish);
  }

  /** 체력 회복, 물약 병 충전과 다음 시작 자리 저장을 수행한다 (HUD 갱신·알림은 호출 측 타이밍에 맞춘다). */
  private applyRest(id: RestPointId, save = true): void {
    this.player.setMaxHp(this.player.maxHp, true);
    this.heroHurt.clearInternal();
    if (activeLesson(this.quests)?.id !== 'potion') this.refillFlask();
    if (!save) return;
    try {
      this.storage?.setItem(REST_SAVE_KEY, serializeRestPoint(id));
    } catch {
      // 저장소를 쓸 수 없으면 쉬기만 한다.
    }
  }

  /**
   * 치유소 침대(로웬)·약방 침대(재너미 역참)와 에일라·마그다의 치료: 체력을 채우고 둔화를 풀고, 약초 기운(최대 체력 보너스)을 준다.
   * 약초 기운은 처음 맞을 때까지 이어진다. 다시 시작할 자리는 저장하지 않는다.
   */
  private healAtClinic(): void {
    if (activeLesson(this.quests)?.id === 'potion') {
      const refilled = this.refillFlask();
      this.drawHud();
      this.hud.showCallout(refilled > 0
        ? `물약 병을 ${flaskMax(this.flask)}회 채웠다 · 이제 직접 한 모금 마셔 보세요`
        : '지금은 물약 병으로 직접 회복해 볼 차례예요');
      return;
    }
    this.heroHurt.clinic(this.stats.maxHp);
    this.stages.clinicTreated();
    this.player.setMaxHp(this.stats.maxHp + this.heroHurt.herb, true);
    const refilled = this.refillFlask();
    this.drawHud();
    this.hud.showCallout(`치료를 받았다 · 약초 기운으로 최대 체력 +${this.heroHurt.herb} (맞기 전까지)${refilled > 0 ? ` · 물약 병 ${flaskMax(this.flask)}회 가득` : ''}`);
  }

  private loadRestPoint() {
    try {
      const store = this.storage ?? browserStorage();
      return parseRestPoint(store?.getItem(REST_SAVE_KEY) ?? null);
    } catch {
      return undefined;
    }
  }

  // ---------------------------------------------------------------- 퀘스트와 미니맵

  /** 처치·마무리 일격처럼 퀘스트 목표를 채우는 일이 일어났을 때 */
  private questEvent(event: QuestEvent): void {
    if (event.type === 'finisher' || event.type === 'kill') this.guild.cue(event.type);
    if (this.encounters.event(event)) return;
    const record = this.questDirector.record(event);
    if (!record) return;
    this.grantStepRewards(record.before);
    this.refreshQuests();
    this.hud.showCallout(record.callout);
  }

  /** 습격의 다음 무리 (encounters/RaidWaves.ts). 화면 테스트가 부른다. */
  private syncRaidEnemies(announce = true): void {
    this.raidWaves?.sync(announce);
  }

  /** 머리 위 표시와 퀘스트 목록을 지금 상태로 맞춘다. */
  private refreshQuests(deferShade = false): void {
    this.encounters.questsChanged();
    const nextArena = this.encounters.nextArena(this.quests, this.map.id, key => this.storage?.getItem(key) ?? null);
    if (nextArena) this.arenas.prepare(nextArena);
    this.monsterNotebook.sync();
    // 공명은 마친 단계의 rewardResonance로 자란다(브람과의 첫 결투). 카드는 장면이 조용해지면 updateResonanceGrowth가 띄운다.
    this.resonance.setPower(this.resonancePower());
    if (this.player) {
      this.syncStoryPhantoms();
      this.syncRiverAnglers();
      this.syncChapterThreeFoes();
      // 맵 연출(연못골 사람들, 강가 길 순례자 등)은 동료 바꾸기(syncGuestCompanion) 앞에서 맞춘다.
      this.stages.sync(this.quests);
      this.syncGuestCompanion();
      this.syncPilgrimStaffCarriers();
    }
    if (!deferShade) this.drawChapterShade(this.scale.gameSize.width);
    if (this.storyProps) this.drawStoryProps();
    this.combatGuide.prepare();
    const spots = this.questDirector.spots(this.mapId);
    this.interactables = [...this.interactables.filter(spot => !spot.id.startsWith('story-')), ...spots];
    this.spotMarkers.sync(spots);
    for (const npc of this.npcs) {
      this.syncDefenderRecovery(npc);
      const recovery = npc.def.id === 'linea' ? lineaPose(this.quests) : undefined;
      if (recovery && npc.currentStoryAction !== recovery) npc.setStoryAction(recovery);
      npc.setQuestMarker(this.playFestival || this.opening || this.leavingNpcs.has(npc) ? undefined : this.questDirector.npcMarker(npc.def.id));
    }
    for (const door of this.doorMarkers) {
      const to = door.spot.enter?.to;
      // 나루 실내(원화 실내)의 사람은 2장 배치에서 온다
      if (to && isMapId(to)) door.npcs = this.questDirector.peopleInside(to, this.map.id);
      const inspectIn = door.spot.enter?.guideToInspection && to && isMapId(to) ? to : undefined;
      door.marker = this.questDirector.doorMarker(door.npcs, inspectIn, this.map.id);
      if (door.marker) door.text.setText(MARKER_STYLE[door.marker].text).setColor(MARKER_STYLE[door.marker].color);
      door.text.setVisible(!!door.marker);
    }
    this.questTracker?.refresh(this.quests);
    this.syncInnEvacuation();
  }

  /** 골목이 안전해지면 세레나와 로제타가 여관에서 치유소로 옮긴다. */
  private syncInnEvacuation(): void {
    if (this.mapId !== 'in-inn' || chapterPhase(this.quests) !== 'raid'
      || (this.quests['village-raid']?.step ?? 0) < 4) return;
    const door = this.map.interactables.find(spot => spot.enter?.to === 'village');
    if (!door) return;
    for (const id of ['serena', 'rosetta']) {
      const npc = this.npcById(id);
      if (!npc || this.leavingNpcs.has(npc)) continue;
      const path = npcExitPath(npc, door, this.map.bounds, (x, y) => this.walkArea.contains(x, y));
      this.sendNpcAway(npc, path.length ? path : [this.map.spawn], 1.6);
    }
  }

  /** 나루의 밤에 나와야 할 안개 환영이 하나도 없으면 그 자리에 불러낸다 (퀘스트 9: 발자국을 따라가다 단계가 바뀌면 맵을 다시 열지 않고 나타난다). */
  private syncStoryPhantoms(): void {
    this.storyFoes.syncPhantoms(this.quests, this.mapId, FERRY_NIGHT_LEVEL);
  }

  /** 서브 8 강가의 낚시꾼: 물 마물 잡기 단계가 되면 맵을 다시 열지 않고 아래 선착장 둘레에 물 마물 셋을 둔다(한 번만). */
  private syncRiverAnglers(): void {
    this.storyFoes.syncAnglers(this.quests, this.mapId, RIVER_ANGLER_LEVEL);
  }

  private syncPilgrimStaffCarriers(): void {
    if (this.mapId !== 'river-road') return;
    const magpies = this.enemies.flatMap(({ kind, character }) =>
      kind === 'water-magpie' && character.alive && character.sprite instanceof MonsterSprite ? [character.sprite] : []);
    // 저장된 회수 수만큼 제외한다. 같은 방문에서는 이미 물고 있는 까치에 우선 배정한다.
    const remaining = whiteFlowerStep(this.quests) === 3 ? 3 - (this.quests[WHITE_FLOWER_QUEST]?.count ?? 0) : 0;
    const carriers = [...magpies.filter(sprite => sprite.carriesPilgrimStaff), ...magpies.filter(sprite => !sprite.carriesPilgrimStaff)];
    carriers.forEach((sprite, i) => sprite.setPilgrimStaff(i < remaining));
  }

  /** 처치 전리품과 마찬가지로 바로 회수하되, 부리에서 떨어졌다가 시온에게 들어가는 모습을 보여 준다. */
  private animatePilgrimStaffPickup(from: Point & { angle: number }, x: number, y: number): void {
    const staff = this.add.image(from.x, from.y, WHITE_FLOWER_STAFF_TEXTURE)
      .setScale(86 / 512).setAngle(from.angle).setDepth(y + 1).setName('pilgrim-staff-drop');
    this.tweens.chain({
      targets: staff,
      tweens: [
        { x, y: y - 9, angle: 8, duration: 220, ease: 'Quad.easeIn' },
        { x: () => this.player.x, y: () => this.player.y - 65, scale: .07, alpha: 0, delay: 230, duration: 300, ease: 'Sine.easeIn' },
      ],
      onComplete: () => staff.destroy(),
    });
  }

  /**
   * 3장: 단계가 되면 맵을 다시 열지 않고 그 단계의 적을 둔다. 같은 적(id)은 이 맵에 머무는 동안 한 번만 둔다.
   * 쓰러져도 다시 나타나지 않는다(StoryFoes). 연못골의 수로지기는 물길마다 id가 달라 다음 물길로 넘어가면 새로 선다.
   */
  private syncChapterThreeFoes(): void {
    // 단계가 지나 더 나오지 않을 몬스터는 숲으로 물러난다(덫 사냥을 마친 뒤의 덩굴이).
    for (const enemy of this.storyFoes.syncChapterThree(this.quests, this.mapId)) {
      this.impacts.dust(enemy.character.x, enemy.character.y, 8, this.now, 70);
      enemy.kill();
    }
    this.syncSnareTraps();
  }

  /** 서브 「카야의 덫」: 덫 사냥 단계 동안 밭고랑에 카야의 덫 자리 셋을 놓고, 단계가 지나면 거둔다. */
  private syncSnareTraps(): void {
    const laid = this.encounters.snares();
    if (laid) this.allies.syncFixedTraps(laid.spots, this.now, laid);
    else this.allies.syncFixedTraps(snareTraps(this.quests, this.mapId), this.now,
      { bindMs: SNARE_BIND_MS, radiusX: SNARE_RADIUS.x, radiusY: SNARE_RADIUS.y });
  }

  /** 사람을 그 자리에서 대화할 수 없게 하고 to까지 걸어가게 한다. 닿으면 사라진다(finishLeavingNpcs). */
  private sendNpcAway(npc: Npc, path: Point[], speed = .9, keepStoryAction = false): void {
    if (!keepStoryAction) npc.setStoryAction();
    npc.setQuestMarker(undefined);
    npc.walkTo(path, speed);
    this.leavingNpcs.set(npc, path[path.length - 1]);
    this.interactables = this.interactables.filter(spot => spot !== npc.spot);
  }

  private finishLeavingNpcs(): void {
    for (const [npc, to] of this.leavingNpcs) {
      if (npc.walking && Math.hypot(npc.x - to.x, npc.y - to.y) > 24) continue;
      this.leavingNpcs.delete(npc);
      this.npcs = this.npcs.filter(n => n !== npc);
      npc.destroy();
    }
  }

  /** 살펴보기 자리에 그려 둔 표시와 소품 (화면 테스트가 읽는다) */
  private get storyMarkers(): readonly Phaser.GameObjects.GameObject[] { return this.spotMarkers?.objects ?? []; }
  /** 브라우저 테스트와 장면의 옛 이름: 퀘스트 상태는 QuestDirector에 있다(넣기만 하고 저장은 saveQuests). */
  private get quests(): QuestState { return this.questDirector?.state ?? NO_QUESTS; }
  private set quests(next: QuestState) { this.questDirector.state = next; }

  private saveQuests(): void {
    this.questDirector.save();
  }

  // ---------------------------------------------------------------- 골드와 아이템

  /** 실제 게임 시계와 성공 시 초기화된 기한을 표시에도 그대로 반영한다. */
  private updateCombatCooldowns(time: number): void {
    // 마을에서 전투가 끝나면 남은 긴 대기도 마을 대기만큼으로 줄인다.
    const cooldown = this.dodgeCooldownMs();
    const bound = this.mistThreads?.holds(this.player) || this.mistEffects?.bound;
    this.dodge.capCooldown(time, cooldown);
    this.dodgeButton.setEnabled(!bound && !this.shatterSkill.active && time >= this.hero.damage.hitstunUntil && this.dodge.ready(time));
    this.dodgeButton.setCooldown(Math.max(0, this.dodge.readyAt - time), cooldown);
    this.blockButton?.setEnabled(this.guard.buttonEnabled(time));
    this.blockButton?.setCooldown(this.guard.cooldownLeft(time), BLOCK.cooldownMs);
    this.syncFlashButton(time);
  }

  private drainFlashInput(): void {
    this.flashButton?.consumePress();
    this.ui?.clearFlashKey();
  }

  /** 전용 일섬·발도 버튼 상태 동기화: 2단 이상 또는 기절 적이 사거리 안에 있고 즉시 행동 가능할 때 활성화된다. */
  private syncFlashButton(time: number): void {
    const button = this.flashButton;
    if (!button) return;
    const { mode } = this.hero.flash.offer();
    const bound = this.mistThreads?.holds(this.player) || this.mistEffects?.bound;
    const ready = mode !== 'none' && !!this.player?.alive && !this.opening && !bound && !this.dodge.active
      && !this.guard.blocking && !this.guard.charging && time >= this.bossRoarUntil && time >= this.hero.damage.hitstunUntil
      && !this.hero.flash.active && !this.shatterSkill.active && this.heroAttack.ready(time);
    button.setLabel(mode === 'iaido' ? '발도' : '일섬');
    button.setEnabled(ready);
    button.setHighlight(ready, mode === 'iaido' ? 0xffe44a : 0xffb84d);
  }

  // ---------------------------------------------------------------- 기술 칸

  /**
   * 기술 칸(키 1–4): 기술이 든 칸을 누르면 그 기술을 쓴다. 지금 기술은 「파쇄 일격」 하나(ShatterSkill).
   * 빈 칸의 입력은 버린다. 기술이 든 칸만 공격 버튼과 함께 보인다.
   */
  private updateSkill(time: number, _gameStep: number): void {
    const player = this.player;
    const bound = this.mistThreads?.holds(player) || this.mistEffects?.bound;
    const canUse = player.alive && !this.opening && !this.traveling && !this.menuOpen() && !bound
      && !this.dodge.active && !this.guard.charging && !this.hero.flash.active && time >= this.bossRoarUntil && time >= this.hero.damage.hitstunUntil;
    this.skillButtons.forEach((button, i) => {
      const pressed = button.consumePress() || this.ui.consumeSkillKey(i);
      if (this.skillSlots[i] !== 'shatter') { button.setEnabled(false); return; }
      button.setEnabled(canUse && this.shatterSkill.ready(time));
      button.setCooldown(this.shatterSkill.cooldownLeft(time), SHATTER.cooldownMs);
      if (!pressed || !canUse) return;
      const quickCancel = isParryRiposteActive(time, this.guard.parryRiposteUntil);
      if (!this.shatterSkill.start(time, quickCancel)) return;
      if (quickCancel) {
        this.guard.parryRiposteUntil = 0;
        this.progressEffects.showPopup(player.x, player.y - 190, '캔슬 파쇄!', '#ffe875');
      }
      this.combatAudio.unlock();
      this.hero.blade.drop();
      this.heroAttack.resetCombo();
      this.clearAttackInput();
      this.guard.breakBlock();
      this.guard.cancelStance();
      this.hero.walk.halt();
      this.dismissHint();
    });
    this.syncSkillButtonsVisible();
  }

  /** 파쇄 일격이 장면에 바라는 것 (ShatterHost) */
  private shatterHost(): ShatterHost {
    const scene = this;
    return {
      get player() { return scene.player; },
      get impacts() { return scene.impacts; },
      enemies: () => this.enemies,
      untargetable: enemy => enemy === this.mistWeaver?.caster || enemy === this.holdoutCaster,
      spots: () => { const live = this.stages.liveSpots; return live.length ? [...this.interactables, ...live] : this.interactables; },
      input: () => { const v = this.readInput(); return { x: v.x, y: v.y }; },
      heroDamage: () => ({
        max: this.stats.damageMax,
        scale: this.resonanceDamage() * this.heroHurt.whetstoneDamageScale(this.now),
        absorbScale: absorbDamageScale(this.absorbSystem.active?.tier ?? 0),
      }),
      strikeEnemy: (enemy, damage, dirX, dirY, quickCancel) => this.hero.shatter.strike(enemy, damage, dirX, dirY, quickCancel),
      breakSpot: (spot) => {
        if (spot.act) this.stages.use(spot.id);
        else if (!this.gates.breakWall(this.gatesHost(), spot)) this.openDialogue(spot);
      },
      shake: (ms, intensity) => this.cameras.main.shake(ms, intensity),
      sound: () => {
        this.combatAudio.playSwing(2, true, this.resonating);
        this.combatAudio.playHeavyImpact(false);
      },
    };
  }

  /** 기술이 든 칸만 보인다. 빈 칸은 화면에서 숨긴다. */
  private syncSkillButtonsVisible(visible = this.attackButton?.isShown ?? false): void {
    if (this.opening) visible = false;
    this.skillButtons.forEach((button, i) => {
      const skill = this.skillSlots[i];
      button.setVisible(visible && !!skill && !!SKILLS[skill]);
    });
  }

  // ---------------------------------------------------------------- 공명

  private get resonating(): boolean {
    return this.resonance.isActive(this.now);
  }

  // 공명 상태를 이전 이름으로도 읽고 쓴다 (장면 곳곳과 화면 테스트가 쓴다)
  private get resonanceCharge(): number { return this.resonance.charge; }
  private set resonanceCharge(charge: number) { this.resonance.charge = charge; }
  private get resonanceUntil(): number { return this.resonance.until; }
  private set resonanceUntil(until: number) { this.resonance.until = until; }
  private get resonanceButton(): ActionButton | undefined { return this.resonance?.button; }
  private get resonanceAura(): Phaser.GameObjects.Graphics | undefined { return this.resonance?.aura; }

  /** 공명 중 주는 피해 배율(보조 유형의 축복도 함께 곱한다) */
  private resonanceDamage(): number {
    return (this.resonating ? this.resonance.power.damageScale : 1) * blessDamageScale(this.heroBlessed);
  }

  private setResonanceCharge(charge: number): void {
    if (this.resonance.setCharge(charge)) this.drawOrbs();
  }

  /** 싸운 자리에서 HUD의 구슬로 빨려 드는 조각을 띄운다. 구슬이 놓인 곳은 화면 좌표라 월드 좌표를 바꿔 넘긴다. */
  private showResonanceOrb(at: Point, charge: number): void {
    const { orbs, parts, cost } = this.resonance.power;
    const index = Math.min(orbs - 1, Math.floor((charge - 1) / parts));
    const cam = this.cameras.main;
    const full = charge >= cost;
    this.impacts.absorbOrb(
      (at.x - cam.worldView.x) * cam.zoom, (at.y - cam.worldView.y) * cam.zoom,
      ORBS.x + index * ORBS.gap, ORBS.y, full ? 0xfff0a0 : 0xffe066,
      () => {
        this.hud.pulseOrb(index);
        this.combatAudio.playOrbAbsorb(full);
      },
    );
  }

  private drawOrbs(): void {
    this.hud.setOrbs(orbFill(this.resonanceCharge, this.resonance.power), this.resonating, this.afterglow.cracked);
  }

  /** 공명 버튼(또는 F): 구슬 하나를 쓰고 durationMs 동안 강해진다. 남은 시간은 버튼의 원형 대기로 보인다. */
  private updateResonance(time: number): void {
    const weaponRank = this.character.gear.rank.weapon;
    const hideBladeOverlay = !!this.hero.blade.trace?.effect;
    const needsBlade = !hideBladeOverlay && (weaponRank >= 1 || this.resonating);
    const heldBlade = needsBlade && this.player.alive && this.player.sprite instanceof HeroSprite ? this.player.sprite.getBlade() : undefined;
    const canResonateNow = this.player.alive && !this.opening && !this.hero.flash.active && !this.shatterSkill.active
      && time >= this.bossRoarUntil && time >= this.hero.damage.hitstunUntil;
    const { press, toggled } = this.resonance.update(
      time,
      this.player,
      canResonateNow,
      this.afterglow.cracked,
      weaponRank,
      heldBlade,
      hideBladeOverlay,
    );
    if (press === 'started') {
      this.setResonanceCharge(this.resonanceCharge - this.resonance.power.cost);
      this.questEvent({ type: 'resonance' });
      this.hero.burst.burst(time);
    } else if (press === 'cracked') {
      this.hud.showCallout('공명 구슬에 금이 가 있다');
    } else if (press === 'empty') {
      this.hud.showCallout('공명 구슬이 모자라다');
    }
    if (toggled) this.drawOrbs();
    if (this.resonating && this.player.alive && !this.opening) this.hero.burst.sustain(time);
  }

  /** 기술 칸의 글자: 빈 칸은 비워 두고 흐리게, 기술이 든 칸은 이름 한 줄(작은 칸이라 대기 초와 겹치지 않게). */
  private refreshSkillButtons(): void {
    const shatterIcon = actionIcon('shatter');
    this.skillButtons.forEach((button, i) => {
      const skill = this.skillSlots[i];
      button.setLabel(skill && SKILLS[skill] ? SKILLS[skill].label : '');
      button.setIcon(shatterIcon.texture, skill === 'shatter' ? shatterIcon.frame : null);
      if (!skill || !SKILLS[skill]) button.setEnabled(false);
    });
    this.syncSkillButtonsVisible();
  }

  /** 회복 물약 병 버튼(키 Q): 남은 횟수가 있고 체력이 모자랄 때 한 모금 마신다. */
  private updatePotion(time: number): void {
    const button = this.potionButton;
    if (!button) return;
    let pressed = button.consumePress() || this.ui.consumePotionKey();
    const blocked = this.opening || this.hero.flash.active || this.shatterSkill.active || time < this.bossRoarUntil;
    if (blocked) pressed = false;
    const player = this.player;
    const ready = player.alive && !blocked && this.economy.canDrink(time, player.hp, player.maxHp);
    button.setEnabled(ready);
    button.setCooldown(this.economy.flaskCooldown(time), FLASK.cooldownMs);
    if (pressed && ready) this.drinkFlask();
    else if (pressed && this.flask.left <= 0 && player.alive) this.hud.showCallout('물약 병이 비었다 · 쉬거나 치료받으면 다시 찬다');
    else if (pressed && player.alive && player.hp >= player.maxHp) this.hud.showCallout('체력이 가득 차 있다');
  }

  /** 물약 병에서 한 모금 마신다. 완료한 퀘스트와 장신구 패시브의 회복량 강화를 적용한다. */
  private drinkFlask(): boolean {
    const player = this.player;
    const heal = this.economy.drink(this.now, player.hp, player.maxHp, questFlaskHealBonus(this.quests) + this.passives.flaskHealBonus);
    if (heal === undefined) return false;
    player.hp += heal;
    this.combatAudio.unlock();
    this.combatAudio.playPotion();
    this.feedback.damage(player.x, player.y - 190, heal, '#7dff8a', 38);
    if (player.sprite instanceof HeroSprite) player.sprite.showPotionDrink();
    this.effects.startPotionGlow(player, this.now);
    this.drawHud();
    this.refreshFlaskButton();
    this.questEvent({ type: 'item' });
    return true;
  }

  /** 치유소에서 물약 병을 가득 채운다. 채운 만큼(0이면 이미 가득) 돌려준다. */
  private refillFlask(): number {
    const filled = this.economy.refillFlask();
    this.refreshFlaskButton();
    return filled;
  }

  /** 지금 퀘스트 기록으로 자란 공명의 힘 (기본 RESONANCE에 마친 단계의 rewardResonance를 덮어쓴다) */
  private resonancePower(): ResonancePower {
    return grownResonance(RESONANCE, earnedResonanceGrowths(this.quests));
  }

  /**
   * 공명이 자랐으면, 대화·메뉴·연출·보스·싸움이 없을 때 강화 카드를 띄운다(브람과의 결투 연출이 끝난 뒤).
   * 저장을 불러올 때 이미 자라 있던 공명은 카드 없이 그 힘으로 시작한다.
   */
  private updateResonanceGrowth(): void {
    if (!this.resonance.growthPending || !this.quietForCards() || !this.upgradeCelebration) return;
    const grown = this.resonance.takeGrowth();
    if (!grown) return;
    this.clearHoldInputs();
    this.upgradeCelebration.show({ title: '공명 강화', subject: '버티는 싸움', rows: resonanceGrowthRows(grown.before, grown.after) });
  }

  /** 장 카드·강화 카드를 띄워도 되는 조용한 때: 살아 있고, 창·연출·보스·싸움이 없고, 기억 속의 대련에서 돌아가는 중이 아니다 */
  private quietForCards(): boolean {
    return !!this.player?.alive && !this.bossRematch.returning && !this.menuOpen() && !this.opening && !this.boss && !this.inCombat();
  }

  /** 퀘스트 저장이 먼저 끝났으면 다음 로드에서 아직 받지 못한 단계 보상을 반영한다. */
  private claimStepFlaskCharges(): boolean {
    return this.economy.claimStepCharges(earnedStepFlaskCharges(this.quests));
  }

  /** 브람 결투 승리 기록(crest)은 남았는데 연출 도중 앱을 닫아 표식을 못 받았으면 다음 로드에서 채워 준다. */
  private claimBramCrest(): void {
    try {
      if (!parseBramDuel(this.storage?.getItem(BRAM_DUEL_SAVE_KEY) ?? null).crest) return;
    } catch { return; }
    const has = gearCount(this.economy.gear, 'mercenary-crest') > 0 || Object.values(this.economy.gear.equipped).includes('mercenary-crest');
    if (!has) this.economy.grantGear({ gear: ['mercenary-crest'] });
  }

  private setQuickButtonsVisible(visible: boolean): void {
    if (this.opening) visible = false;
    this.flashButton?.setVisible(visible);
    this.potionButton?.setVisible(visible);
    this.syncSkillButtonsVisible(visible);
  }

  /**
   * 물약 칸과 함께 막기·공명 버튼의 쌓인 눌림도 비운다. 대화를 넘기거나 창을 닫으려고 화면을 누른 자리가
   * 이 버튼들 위였으면, 닫힌 뒤 막기나 공명이 저절로 쓰이지 않게 한다.
   */
  private clearQuickItemInput(): void {
    this.potionButton?.consumePress();
    this.blockButton?.consumePress();
    this.flashButton?.consumePress();
    this.heroInput.dropBlock();
    this.resonance.drainInput();
    for (const key of this.blockKeys) Phaser.Input.Keyboard.JustDown(key);
    this.ui?.clearFlashKey();
    this.ui?.clearQuickKeys();
    this.ui?.clearSkillKeys();
  }

  /** 아이템을 쓸 때의 몸 상태 (체력·느려짐·내상) */
  private useStatus(): UseStatus {
    const player = this.player;
    return { hp: player.hp, maxHp: player.maxHp, slowed: this.heroHurt.slowed(this.now), internalDamage: this.heroHurt.internalDamage };
  }

  /** 소모품을 쓴다: 느려짐 해소·내상 회복·전투 보조 버프. 효과가 없으면 쓰지 않는다. */
  private useBagItem(id: ItemId): boolean {
    const player = this.player;
    const result = this.economy.useItem(id, this.useStatus(), this.now);
    if (!result) return false;
    this.combatAudio.unlock();
    this.combatAudio.playPotion();
    if (result.curedRally) {
      const recovered = this.hero.gains.rallyAll();
      if (recovered > 0) {
        this.impacts.rallyHealPulse(player.x, player.y, this.now);
        this.progressEffects.showPopup(player.x, player.y - 190, `내상 +${recovered}`, '#9effc0');
      }
      this.hud.showCallout('내상이 가라앉았다');
    }
    if (result.buff === 'whetstone') {
      this.heroHurt.applyWhetstone(this.now);
      player.flash(0xffe49c);
      this.progressEffects.showPopup(player.x, player.y - 190, '공격력·태세 강화 (30초)', '#ffd97a');
      this.hud.showCallout('칼날을 갈았다 · 30초간 공격력 +15%, 태세 피해 +20%');
    } else if (result.buff === 'steady') {
      this.heroHurt.applySteady(this.now);
      player.flash(0x9ee8c4);
      this.progressEffects.showPopup(player.x, player.y - 190, '둔화 저항 (25초)', '#9ee8c4');
      this.hud.showCallout(result.cured ? '느려짐 해소 · 25초간 둔화 저항' : '25초간 둔화 저항');
    } else if (result.cured) {
      this.heroHurt.cure();
      this.hud.showCallout('몸이 가벼워졌다');
    }
    this.impacts.dust(player.x, player.y, 3, this.now, 30);
    this.drawHud();
    this.refreshInventory();
    return true;
  }

  /** 큰 퀘스트의 중간 보상: before 이후 새로 마친 단계의 보상을 준다(대화로 마쳤든 처치·살펴보기로 마쳤든). */
  private grantStepRewards(before: QuestState): void {
    const player = this.player;
    for (const { reward } of this.questDirector.stepRewards(before)) {
      if (reward.xp && player) this.gainXp(reward.xp, player.x, player.y - 185);
      this.economyUi.giveRewards(reward.gold ?? 0, reward.items ?? [], reward.gear ?? []);
    }
  }

  /** 전체 지도를 연다. 대화·메뉴·이동 중에는 열지 않는다. */
  private openWorldMap(): void {
    if (!this.player?.alive || this.opening) return;
    if (this.menuOpen()) return;
    const { worldMap } = this;
    if (!worldMap) return;
    this.combatAudio.unlock();
    this.combatAudio.playUi('open');
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.exitHint?.update(this.player, true, false);
    this.setQuickButtonsVisible(false);
    const blocked = new Set(this.map.exits.filter(e => !!this.exitBlockReason(e)).map(e => e.to));
    const boats = this.interactables.flatMap(({ x, y, enter }) => enter?.boat && isMapId(enter.to) ? [{ x, y, target: enter.to }] : []);
    let boatBlockNote: string | undefined;
    for (const boat of boats) {
      const reason = islandBoatBlock(this.quests, this.mapId, boat.target);
      if (reason || ferryNight(this.quests)) blocked.add(boat.target);
      boatBlockNote ??= reason?.[0]?.text;
    }
    worldMap.setBoats(boats);
    const blockNote = boatBlockNote ?? this.stages.worldMapNote(this.quests)
      ?? (ferryNight(this.quests) ? '밤의 종소리가 멈출 때까지 물안개 나루를 떠날 수 없습니다'
        : '습격 중에는 마을 밖 사냥터로 나갈 수 없습니다');
    // 아직 갈 수 없는 계획된 길 (예: 렌의 지도를 산 뒤 버들목의 남동쪽 길)
    const planned = this.stages.plannedRoad(this.quests);
    if (planned) worldMap.setPlannedRoad(planned.at, planned.label);
    worldMap.show(this.player, { npcs: this.npcs.filter(n => n.visible).map(n => ({ x: n.x, y: n.y })),
      enemies: this.enemies.filter(e => e.character.alive).map(e => ({ x: e.character.x, y: e.character.y })),
      objective: this.mapId === 'ferry-village' || this.mapId === 'mist-island' ? this.mapQuestTarget() : undefined },
      blocked, blockNote, this.visited);
  }

  private mapQuestTarget(): (Point & { caption: string }) | undefined {
    for (const { quest, progress } of trackedQuests(this.quests)) {
      const objective = currentObjective(quest, progress, this.quests);
      if (objective.map && objective.map !== this.mapId && progress.status !== 'ready') continue;
      const npc = progress.status === 'ready' ? reportTo(quest) : objective.npc
        ?? (objective.spot === 'finn-kite' ? 'finn' : undefined);
      const point = npc ? this.npcs.find(n => n.visible && n.def.id === npc) ?? this.doorMarkers.find(door => door.npcs.includes(npc))?.spot
        : objective.spot ? this.interactables.find(spot => spot.id === `story-${objective.spot}`)
        : objective.monster ? this.enemies.find(e => e.character.alive && e.kind === objective.monster)?.character : undefined;
      if (point) return { x: point.x, y: point.y, caption: quest.title };
    }
    return undefined;
  }

  /** 퀘스트 창을 연다 (추적 목록을 누르거나 O). 연출·메뉴·대화 중에는 열지 않는다. */
  private openQuestJournal(): void {
    if (!this.panels || !this.player?.alive || this.opening || this.menuOpen()) return;
    this.combatAudio.unlock();
    this.combatAudio.playUi('open');
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.exitHint?.update(this.player, true, false);
    this.setQuickButtonsVisible(false);
    this.questJournal?.show(this.quests);
  }

  /** 마물 수첩을 편다 (일시정지 메뉴에서) */
  private openNotebook(): void {
    this.panels?.notebook.get().open(this.monsterNotebook.pages, this.quests);
  }

  private openGuildPanel(tab?: import('../story/guild').GuildTab): void {
    this.panels?.guild.get().open(tab ?? this.guild.defaultTab());
  }

  private notebookHost(): NotebookHost {
    const scene = this;
    return {
      storage: this.storage,
      get quests() { return scene.quests; },
      say: text => this.hud.showCallout(text),
      reward: (gold, items) => this.economyUi.giveRewards(gold, items),
      milestone: (m) => {
        if (m.gold > 0) {
          this.economy.collect({ gold: m.gold, items: [] });
          this.refreshInventory();
          if (this.player) this.progressEffects.showPopup(this.player.x, this.player.y - 184, `수첩 달성 +${m.gold} G`, '#ffd23f');
        }
        if (m.flaskHeal || m.flaskCharges) {
          this.economy.upgradeFlaskBonus({ heal: m.flaskHeal, charges: m.flaskCharges });
          this.refreshInventory();
        }
      },
    };
  }

  private loadVisited(): Set<RegionId> {
    try {
      return parseVisited(this.storage?.getItem(VISITED_SAVE_KEY) ?? null);
    } catch {
      return new Set();
    }
  }

  private saveVisited(): void {
    try {
      this.storage?.setItem(VISITED_SAVE_KEY, serializeVisited(this.visited));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  // ---------------------------------------------------------------- 능력치와 장비

  /** 레벨·분배한 능력치·장비로 전투 수치를 다시 계산한다. */
  private recomputeStats(): void {
    const stats = totalStats(this.character.alloc, gearBonus(this.character.gear));
    this.passives = gearPassives(this.character.gear);
    if (this.guard) this.guard.parryWindowBonusMs = this.passives.parryWindowBonusMs;
    if (this.heroHurt) this.heroHurt.rallyBonusScale = 1 + this.passives.rallyRecoverBonus;
    this.derived = deriveStats(this.progress.level, stats, gearScales(this.character.gear));
    this.stats = { maxHp: this.derived.maxHp, damageMin: this.derived.damageMin, damageMax: this.derived.damageMax };
  }

  /** 능력치나 장비가 바뀐 뒤: 최대 체력을 맞추고(늘어난 만큼 채운다) 저장한다. */
  private applyCharacterChange(): void {
    const player = this.player;
    const beforeHp = player?.maxHp ?? 0;
    this.recomputeStats();
    if (player) {
      if (player.sprite instanceof HeroSprite) {
        player.sprite.wear(weaponVisualForRank(this.character.gear.rank.weapon), armorAppearanceStage(this.character.gear));
      }
      const max = this.stats.maxHp + this.heroHurt.herb;
      player.setMaxHp(max, false);
      if (max > beforeHp && player.alive) player.hp = Math.min(max, player.hp + (max - beforeHp));
      else if (player.hp > max) player.hp = max;
    }
    this.drawHud();
    this.panels?.character.made?.refresh(this.characterView());
  }

  /** 브라우저 테스트가 부르는 옛 이름: 창 열기와 그 결과는 EconomyUi에 있다. */
  private allocateStat(stat: StatId): void { this.economyUi.allocateStat(stat); }
  private enhanceGearSlot(slot: EnhanceSlotId): void { this.economyUi.enhanceGearSlot(slot); }
  private promoteGearSlot(slot: EnhanceSlotId): void { this.economyUi.promoteGearSlot(slot); }
  private tradeGear(id: GearId, type: 'buy' | 'sell'): void { this.economyUi.tradeGear(id, type); }
  private characterView(): CharacterView { return this.economyUi.characterView(); }
  private openCharacterPanel(tab: CharacterTab, smithy = false, fromPause = false, shop: GearShopId = 'doran'): boolean {
    const opened = this.economyUi.openCharacterPanel(tab, smithy, fromPause, shop);
    if (opened) {
      this.combatAudio.unlock();
      this.combatAudio.playUi('open');
    }
    return opened;
  }
  private openItemPanel(mode: 'bag' | 'shop', shop: ShopId = 'merina'): void { this.economyUi.openItemPanel(mode, shop); }
  private onItemAction(action: PanelAction): void { this.economyUi.onItemAction(action); }

  /** 브라우저 테스트와 장면의 옛 이름: 분배한 능력치와 장비는 EconomySystem에 있다. */
  private get character(): CharacterData { return this.economy.character; }
  private set character(next: CharacterData) { this.economy.character = next; }

  /** HUD의 골드와 물약 버튼 숫자를 맞춘다. */
  private refreshInventory(): void {
    this.hud.setGold(this.inventory.gold);
    this.refreshFlaskButton();
  }

  /** 물약 버튼의 글자: 남은 횟수/최대 횟수 */
  private refreshFlaskButton(): void {
    const button = this.potionButton;
    button?.setLabel(this.economy.flaskLabel());
    button?.setCooldown(this.economy.flaskCooldown(this.now), FLASK.cooldownMs);
  }

  /** 브라우저 테스트와 장면의 옛 이름: 가진 것은 EconomySystem에 있다. */
  private get inventory(): Inventory { return this.economy.inventory; }
  private set inventory(next: Inventory) { this.economy.inventory = next; }
  private get flask(): FlaskState { return this.economy.flask; }
  private set flask(next: FlaskState) { this.economy.flask = next; }
  private get nextFlaskAt(): number { return this.economy.nextFlaskAt; }
  private set nextFlaskAt(at: number) { this.economy.nextFlaskAt = at; }
  private get nextUseAt(): number { return this.economy.nextUseAt; }
  private set nextUseAt(at: number) { this.economy.nextUseAt = at; }

  /** 미니맵이 다시 그릴 때만 부른다. */
  private readonly collectMinimap = () => ({
    npcs: [
      ...[...this.npcs, ...(this.companion ? [this.companion] : [])].filter((n) => n.visible).map((n) => ({ x: n.x, y: n.y, marker: n.questMarker })),
      ...this.doorMarkers.filter((d) => d.marker).map((d) => ({ x: d.spot.x, y: d.spot.y, marker: d.marker })),
      ...[...chapterSpots(this.quests, this.mapId), ...chapterTwoSpots(this.quests, this.mapId)].map(spot => ({ x: spot.x, y: spot.y, marker: 'target' as const })),
    ],
    enemies: this.enemies.filter((e) => e.character.alive).map((e) => ({ x: e.character.x, y: e.character.y })),
    glows: this.afterglow.here() ? [{ x: this.afterglow.here()!.x, y: this.afterglow.here()!.y }] : [],
  });

  private readonly onEnemyStrike = (enemy: Enemy, hit?: EnemyHit): boolean => this.hero.strikes.receive(enemy, hit);

  /**
   * 적이 아닌 것이 주인공을 친다 (4장 메인 3 눈사태, 하겔의 기술: scenes/game/encounters/). 바닥에 깔리는 공격처럼
   * 패링은 받지 않고, 구르기 무적이나 대화 중이면 맞지 않는다. 맞으면 from 반대쪽으로 밀려난다.
   */
  private groundHit(hit: GroundHit): boolean {
    const { damage } = this.hero;
    if (!damage.open) return false;
    const dx = this.player.x - hit.from.x, dy = this.player.y - hit.from.y;
    const distance = Math.hypot(dx, dy) || 1;
    damage.land({
      level: hit.level, damage: hit.damage, source: `${hit.name}(${hit.what})`,
      dir: { x: dx / distance, y: dy / distance }, push: hit.push,
      color: hit.color ?? '#ffb47a', heavy: hit.push >= 1.3, slow: hit.slow,
    });
    return true;
  }

  /** 바닥에 깔리는 공격이 터질 때. 그 싸움(scenes/game/encounters/)이 맡은 것이 아니면 표(hero/GroundHazards.ts)를 따른다. */
  private readonly onBossHazard = (enemy: Enemy, kind: HazardKind, hit: boolean, dirX: number, dirY: number): void => {
    if (!this.encounters.hazard(enemy, kind, hit, this.now)) this.hero.hazards.strike(enemy, kind, hit, { x: dirX, y: dirY });
  };

  /** 연못골: 물풀 덩굴이가 떨어진 자리의 물웅덩이, 비 장막 동안 고이는 젖은 땅, 정원지기의 기술 그림 */
  private updatePond(time: number): void {
    if (!this.waterPuddles) return;
    for (const enemy of this.enemies) {
      if (enemy.kind !== 'pondweed-creeper') continue;
      const landing = enemy.takeLanding();
      if (landing) this.waterPuddles.add(landing.x, landing.y, time);
    }
    const gardener = this.enemies.find(e => e.midBoss === 'undying-gardener' && e.character.alive);
    this.waterPuddles.update(time);
    this.gardenSkills?.update(time, gardener);
  }

  private readonly onEnemyGlint = (enemy: Enemy, x: number, y: number, kind: GlintKind, leadMs?: number): void =>
    this.cues.glint(x, y, kind, leadMs, enemy.character);

  /** 대기 시간이 지난 내상(회복 가능 체력)을 서서히 체력으로 되돌린다. */
  private updateInternalHeal(time: number, dt: number): void {
    if (!this.player.alive) return;
    const next = this.heroHurt.stepHeal(this.player.hp, this.player.maxHp, time, dt);
    this.player.hp = next.hp;
    if (next.changed) this.drawHud();
  }

  private readonly breakTargetsBuf: Array<{ x: number; y: number; groundY: number; inRange: boolean }> = [];
  private readonly fightersBuf: Npc[] = [];
  private readonly groundedBodiesBuf: { x: number; y: number }[] = [];
  private readonly defenderBuf = { x: 0, y: 0, alive: false };
  private readonly packBuf = { slot: 0, allyAttacking: false };
  private lastCamStep = -1;
  private lastCamLerp = 0.12;

  /** 태세가 무너진 적에게 처형 조준 표식을 띄운다 */
  private updateBreakReticle(time: number): void {
    if (!this.breakReticle) return;
    if (!this.player.alive || this.opening || this.dialogue.isOpen) {
      this.breakReticle.hide();
      return;
    }
    const targets = this.breakTargetsBuf;
    let count = 0;
    for (const enemy of this.enemies) {
      if (!breakable(enemy)) continue;
      const { x, y } = enemy.character;
      const ty = y - Math.round((enemy.stats.height || 100) * 0.52);
      const inRange = breakDistance(enemy, this.player) <= STYLE_COMBAT.breakFinisherRange;
      let slot = targets[count];
      if (!slot) {
        slot = { x, y: ty, groundY: y, inRange };
        targets.push(slot);
      } else {
        slot.x = x;
        slot.y = ty;
        slot.groundY = y;
        slot.inRange = inRange;
      }
      count++;
    }
    targets.length = count;
    this.breakReticle.draw(time, targets);
  }

  /** 카메라를 공격한 쪽이나 맞선 보스 쪽으로 살짝 치우친다 (hero/CombatCamera.ts) */
  private updateCombatCamera(time: number, dt: number): void {
    const { camera } = this.hero;
    const paused = !this.player.alive || this.opening || this.dialogue.isOpen || this.traveling;
    const offset = paused ? camera.settle(dt) : camera.follow(time, dt, this.player, this.facedBoss()?.character, this.boss?.perch ?? this.stages.stealth?.lookAt);
    this.cameras.main.followOffset.set(-offset.x, CAMERA_FOLLOW_OFFSET_Y - offset.y);
  }

  private facedBoss(): Enemy | undefined {
    if (this.boss?.character.alive && !this.boss.untouchable) return this.boss;
    return this.enemies.find(e => !!e.midBoss && e.character.alive && !e.untouchable);
  }

  /** 칼이 적이 아닌 이야기의 것(안개 실, 고치, 분신)을 벤다 */
  private cutStory(sweep: BladeSweep, trace: SwingTrace, time: number): void {
    if (this.holdout) {
      const cut = this.holdout.cut(sweep, time, !!trace.cutCocoon);
      if (cut.cutCocoon) trace.cutCocoon = true;
      const caster = this.holdoutCaster?.character;
      if (cut.scattered && caster) {
        this.impacts.impact(caster.x, caster.y - 90, trace.direction.x, trace.direction.y, cut.interrupted ? 'finisher' : 'normal', time, caster.y);
        this.combatAudio.playHit(cut.interrupted ? 'finisher' : 'normal');
        this.feedback.popup(caster.x, caster.y - 170, cut.interrupted ? '기술 끊김!' : '안개 흩어짐!', cut.interrupted ? '#ffe88a' : '#e5d4ff');
      } else if (cut.brushed && caster) {
        this.impacts.dust(caster.x, caster.y - 80, 4, time, 45);
        this.feedback.popup(caster.x, caster.y - 160, '안개라 쓰러지지 않는다', '#d2c2f0');
      }
    }
    if (!this.mistWeaver) return;
    this.mistWeaver.clones.cut(sweep, time);
    if (this.mistWeaver.effects.bound && !trace.cutCocoon) {
      trace.cutCocoon = true;
      this.mistWeaver.effects.strikeCocoon(time);
    }
    if (this.mistWeaver.threads.cutWithBlade(this.player, sweep, time)) this.hud.showCallout('안개 실을 끊었다');
  }

  private onPlayerDeath(): void {
    const player = this.player;
    this.absorbSystem.lose();
    this.heroHurt.clearInternal();
    this.guard.down();
    this.shatterSkill?.cancel();
    this.hero.down(this.now);
    this.heroAttack.clearStage();
    this.heroInput.dropBlock();
    this.timeFeel.clearParryStop();
    this.heroInput.blockReleased();
    this.breakReticle?.hide();
    this.cameras.main.followOffset.set(0, CAMERA_FOLLOW_OFFSET_Y);
    this.timeFeel.clearZoom();
    this.cameras.main.setZoom(1);
    this.mistWeaver?.threads.clear();
    this.mistWeaver?.effects.clear();
    this.mistWeaver?.clones.clear();
    // 안개섬 종 버티기는 거두고 본체를 숨긴다(다시 일어나면 처음부터, encounters/MistHoldoutFight.ts).
    this.encounters.heroDown();
    this.bossFight.cancel();
    this.bossTracker.reset();
    if (this.mapId === 'mist-island') {
      for (const npc of this.npcs) if (npc.def.id === 'evan' || npc.def.id === 'morgan') npc.setVisible(true);
    }
    this.bossHud?.hideWarning();
    this.bossHud?.hideBar();
    this.bossHud?.hideCinematic();
    this.clearHoldInputs();
    this.dodge.stop();
    player.setDodging(false);
    player.playDeath();
    this.leaveAfterglow();

    const message = this.hud.showBanner('쓰러졌습니다', this.scale.gameSize.width, VIEW_HEIGHT);

    this.deathMessage = message;
    this.playerRespawnAt = this.now + PLAYER.respawnMs;
  }

  /** 부활은 시각 효과의 재생 시간과 무관하게 게임 시계로만 결정한다. */
  private updateRespawns(time: number): void {
    // 쓰러지는 모습을 보여 준 뒤 받은 피해를 정리한 창을 띄운다. 확인하면 마지막으로 쉰 곳에서 다시 시작한다.
    if (this.playerRespawnAt !== undefined && time >= this.playerRespawnAt) {
      this.playerRespawnAt = undefined;
      this.deathMessage?.destroy();
      this.deathMessage = undefined;
      if (!this.player.alive) this.openDeathPanel();
    }
    for (let i = this.enemyRespawns.length - 1; i >= 0; i--) {
      const pending = this.enemyRespawns[i];
      if (time < pending.at) continue;
      this.enemyRespawns.splice(i, 1);
      if (pending.enemy.state === 'dead') this.respawnEnemy(pending.enemy);
    }
  }

  /** 보스: 경고가 끝나면 나타나게 하고, 결계와 체력 막대를 맞춘다. */
  private updateBoss(time: number, dt: number): void {
    this.syncBgm();
    this.drawArena(time);
    // 정원지기가 깨어날 때와 습격 보스가 주인공을 기다리는 거리(scenes/game/encounters/).
    this.encounters.update(time, dt);
    this.bossFight.update(time, dt);
    this.bossHud?.update(time);
  }

  /** 체력이 절반 아래: 보스와 주인공이 함께 멈추고, 보스가 포효한 뒤 물러나 2페이즈를 시작한다. */
  private startBossRoar(enemy: Enemy): void {
    const now = this.now;
    // 보스가 무적(roar)에 들어가기 전에 진행 중인 7단 발도 납도 피해를 먼저 정산해 피해 증발을 막는다.
    this.hero.flash.cancel(now);
    enemy.startRoar(now);
    this.bossRoarUntil = now + BOSS.roarMs;
    this.player.invulnerableUntil = Math.max(this.player.invulnerableUntil, this.bossRoarUntil);
    this.player.knockback.set(0, 0);
    this.hero.walk.halt();
    this.dodge.stop();
    this.player.setDodging(false);
    this.heroInput.takeAttack();
    this.shatterSkill?.cancel();
    this.hero.blade.drop();
    this.guard.breakBlock();
    this.guard.cancelStance();
    this.heroInput.dropBlock();
    this.blockButton?.consumePress();
    if (this.player.sprite instanceof HeroSprite) this.player.sprite.setGuarding(false);
    this.shield?.clear();
    const c = enemy.character;
    this.combatAudio.playRoar();
    this.impacts.impactFrame(0xc864ff, 74);
    this.feedback.zoom(1.07, 200, 640);
    this.cameras.main.shake(BOSS.roarMs * 0.85, 0.011);
    this.impacts.screenFlash(0x8c1010, 0.22, 420);
    this.impacts.impact(c.x, c.y - 90, 0, -1, 'finisher', now, c.y);
    this.impacts.dust(c.x, c.y, 14, now, 120);
    this.hud.showCallout(`${withParticle(this.bossFight.barName ?? enemy.stats.name, '이/가')} 포효한다!`);
  }

  private onBossDefeated(enemy: Enemy): void {
    const barName = this.bossFight.barName ?? enemy.stats.name;
    const title = bossTitle(enemy.kind, enemy.midBoss);
    this.bossFight.defeated();
    this.bossHud?.hideBar();
    this.bossRoarUntil = 0;
    this.liftArena();
    const summary = this.bossTracker.finish(this.now, this.hero.style.rank);
    // 기억 속의 대련이면 여기서 승부가 난다: 아래 싸움들의 뒷이야기는 이어지지 않는다.
    const rematched = this.bossRematch.finish(true, summary);
    // 정원지기가 쓰러지면 무너지는 그림과 덩굴이 풀어짐 (encounters/UndyingGardener.ts)
    this.encounters.defeated(enemy, this.now);
    const c = enemy.character;
    // 보스 최후의 일격 처형 피니시: 2~3프레임 흑백 먹선 섬광 + 거대 참격선 + 줌인 + 0.42초 슬로우모션
    this.impacts.impactFrame(0xfff4d4, 92);
    this.impacts.iaidoCut(
      c.x, c.y - enemy.stats.height * 0.45,
      Math.atan2((c.y - this.player.y) * VERTICAL_SPEED_RATIO, c.x - this.player.x),
      0xffe896, this.now, { lengthScale: 4.1, thickScale: 1.25, holdMs: 165, fadeMs: 115 },
    );
    this.cameras.main.shake(460, 0.011);
    this.feedback.zoom(1.1, 160, 640);
    this.timeFeel.hitStop(110);
    // 칭호가 있는 보스는 느린 화면과 위아래 띠 속에 「격파」와 이름, 칭호를 띄운다 (combat/bossTitles.ts).
    if (title && this.bossHud) {
      this.bossHud.showFinale(barName, title, this.now);
      this.timeFeel.slowOut(Math.min(BOSS_FINALE.slowScale, 0.18), Math.max(BOSS_FINALE.slowMs, 420));
    } else {
      this.timeFeel.slowOut(0.18, 380);
      this.hud.showCallout(`${withParticle(barName, '을/를')} 쓰러뜨렸다!`);
    }
    if (rematched) return;
    if (summary) {
      this.hud.showCallout(summary.line);
      if (!this.bossPractice.active && !enemy.rewardless) {
        if (summary.bonusGold > 0) this.economyUi.giveRewards(summary.bonusGold, []);
        if (summary.bonusXp > 0 && this.player) this.gainXp(summary.bonusXp, this.player.x, this.player.y - 210);
      }
    }
  }

  // ---------------------------------------------------------------- 기술

  /** 저장된 배운 기술과 기술 칸을 읽는다. 버튼을 만들기 전에 부른다. */
  private loadSkills(): void {
    let state: SkillState;
    try { state = parseSkills(this.storage?.getItem(SKILL_SAVE_KEY) ?? null, SKILL_SLOT_COUNT); } catch { state = parseSkills(null, SKILL_SLOT_COUNT); }
    this.learnedSkills = state.learned;
    this.skillSlots = state.slots;
  }

  /** 기술을 배운다(퀘스트 보상). 비어 있는 첫 칸에 넣고 저장한다. */
  learnSkill(id: SkillId): void {
    const result = learnSkill({ learned: this.learnedSkills, slots: this.skillSlots }, id);
    if (!result.learned) return;
    this.learnedSkills = result.state.learned;
    this.skillSlots = result.state.slots;
    try { this.storage?.setItem(SKILL_SAVE_KEY, serializeSkills(result.state)); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
    // 파쇄 일격처럼 탐색 능력이 딸린 기술은 그 능력도 함께 얻는다(entities/abilities.ts).
    const ability = SKILLS[id].ability;
    if (ability) {
      try {
        const owned = parseAbilities(this.storage?.getItem(ABILITY_SAVE_KEY) ?? null);
        this.storage?.setItem(ABILITY_SAVE_KEY, serializeAbilities(learnAbility(owned, ability)));
      } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
    }
    this.refreshSkillButtons();
    this.progressEffects.showPopup(this.player.x, this.player.y - 220, `새 기술: ${SKILLS[id].name}`, '#ffe08a');
  }

  // ---------------------------------------------------------------- 동료

  /** 저장된 동료를 읽는다. 별채 길드 터·길드 토벌 터에서는 본편 동료를 불러오지 않는다(저장은 유지). */
  private loadCompanion(): void {
    if (this.guild.isInTown || this.guild.isInHunt) {
      this.companions.id = undefined;
      return;
    }
    this.companions.load({
      urlCompanion: import.meta.env.DEV ? new URLSearchParams(location.search).get('companion') : undefined,
      // 3장 메인 2에서 강길 끝 나루터에 닿은 뒤로 조안은 동료가 아니다(나루터에 서 있다가 나루로 돌아간다).
      left: (id) => id === 'joan' && joanLeftParty(this.quests),
      // 3장 메인 3의 연못골에서는 카야, 4장 메인 1의 고갯길에서는 브람이 함께 싸운다(저장하지 않는 손님, 그 맵을 떠나면 따라오지 않는다).
      guest: guestCompanion(this.quests, this.mapId),
    });
  }

  /**
   * 함께 싸우는 손님(카야·브람)을 퀘스트 단계에 맞춘다. 서 있던 그 사람과 이야기를 마치면 그 자리에서 동료가 되고,
   * 그 단계가 지나면(카야: 덩굴을 다 끊은 아침, 브람: 야영지) 다시 서 있는 사람이 된다.
   */
  private syncGuestCompanion(): void {
    const want = guestCompanion(this.quests, this.mapId);
    if (want && this.companionId !== want) {
      const standing = this.npcById(want);
      const at = standing ? { x: standing.x, y: standing.y } : undefined;
      if (standing) {
        this.interactables = this.interactables.filter(spot => spot !== standing.spot);
        this.npcs = this.npcs.filter(n => n !== standing);
        standing.destroy();
      }
      this.setCompanion(want);
      if (at && this.companion && this.walkArea.contains(at.x, at.y)) this.companion.placeAt(at.x, at.y);
    } else if (!want && this.companions.guest && !this.companions.previewing) {
      const left = this.companionId, from = this.companion && { x: this.companion.x, y: this.companion.y };
      this.setCompanion(undefined);
      // 싸움을 마치고 그 자리에 남는 사람(6장의 테온)은 싸우던 곳에서 제자리로 걸어간다. 정해진 몸짓이 있으면 바로 그 자리에 있다.
      const standing = left && this.npcById(left);
      if (standing && from && !standing.currentStoryAction && this.walkArea.contains(from.x, from.y)) {
        standing.placeAt(from.x, from.y);
        standing.walkTo([{ x: standing.def.x, y: standing.def.y }]);
      }
    }
  }

  /** 3장 메인 2: 동료 조안을 그 자리에서 떠나보내고, 같은 조안을 사람으로 세워 잔교 끝으로 걸어가게 한다. */
  private joanStaysAtDock(): void {
    const p = this.player;
    // 동료가 멀리 떨어져 있었으면(막 순간이동하기 전 등) 주인공 곁에서 걷기 시작한다.
    const near = this.companion && Math.hypot(this.companion.x - p.x, this.companion.y - p.y) < 400;
    const from = near ? { x: this.companion!.x, y: this.companion!.y } : this.companionSpot();
    this.setCompanion(undefined);
    if (this.npcById('joan')) return;
    const def = chapterThreeNpcs(this.quests, 'willow-village')?.find(n => n.id === 'joan');
    if (!def) return;
    const npc = new Npc(this, { ...def, ...from });
    if (Math.hypot(from.x - JOAN_DOCK.x, from.y - JOAN_DOCK.y) > 8) npc.walkTo([{ ...JOAN_DOCK }], .8);
    this.npcs.push(npc);
    this.interactables.push(npc.spot);
    this.refreshQuests();
  }

  /** 동료를 정하거나(이야기에서 부른다) 떠나보낸다. 저장되어 맵을 옮기거나 다시 켜도 이어진다. */
  setCompanion(id: CompanionId | undefined): void {
    this.companions.set(id);
  }

  /** 동료가 설 자리: 주인공 뒤, 막혀 있으면 주인공 옆, 그것도 막히면 주인공 자리 */
  private companionSpot(): { x: number; y: number } {
    return this.companions.spot();
  }

  /** 떨어진 돌이 덮치면 끼어 버릴 몸: 주인공과 살아 있는 적 */
  private groundedBodies(): { x: number; y: number }[] {
    const out = this.groundedBodiesBuf;
    out.length = 0;
    out.push(this.player);
    for (let i = 0; i < this.enemies.length; i++) {
      const c = this.enemies[i].character;
      if (c.alive) out.push(c);
    }
    return out;
  }

  /** 적이 노리거나 칠 수 있는 동료 (쓰러져 있거나 숨어 있으면 없음) */
  private companionFighters(): Npc[] {
    const out: Npc[] = [];
    this.companions.fillFighters(out);
    this.guild.fillFighters(out);
    return out;
  }

  private guildHost(): GuildSystemHost {
    const scene = this;
    return {
      scene,
      storage: this.storage,
      get mapId() { return scene.mapId; },
      get hero() { return scene.player; },
      get quests() { return scene.quests; },
      get walkArea() { return scene.walkArea; },
      canStand: (x, y) => scene.npcCanStand(x, y),
      canEnter: () => !!scene.player?.alive && !scene.opening && !scene.boss && !scene.arena && !scene.stages.stealth && !scene.inCombat() && canRest(scene.quests),
      herb: () => scene.heroHurt.herb,
      resonance: () => scene.resonance.carryMs(scene.now),
      flaskLeft: () => scene.economy.flask.left,
      setFlaskLeft: left => { scene.economy.setFlaskLeft(left); },
      gold: () => scene.economy.gold,
      adjustGold: delta => { scene.economy.changeGold(delta); scene.refreshInventory(); },
      giveGear: ids => scene.economyUi.giveRewards(0, [], ids),
      callout: text => scene.hud.showCallout(text),
      reopenMap: (map, at, hp, herb, resonance) => {
        scene.restartWithFade({
          map,
          ...(at ? { at: { ...at } } : {}),
          ...(hp === undefined ? {} : { hp }),
          ...(herb === undefined ? {} : { herb }),
          ...(resonance === undefined ? {} : { resonance }),
        });
      },
    };
  }

  /** 주인공이 패링·저스트 회피로 휘청이게 한 적을 동료가 먼저 노린다. */
  private focusCompanion(enemy: Enemy, by: 'parry' | 'dodge'): void {
    this.companions.focus(enemy, this.now);
    this.guild.cue(by, enemy);
  }

  /** 동료가 장면에서 읽는 것: 지금 주인공과 걷는 땅(결계가 서면 바뀐다) */
  private readonly companionHost: CompanionHost = (() => {
    const scene = this;
    return {
      scene,
      get hero() { return scene.player; },
      get walkArea() { return scene.walkArea; },
      canStand: (x: number, y: number) => scene.npcCanStand(x, y),
      say: (line: string) => scene.hud.showCallout(line),
    };
  })();

  private updateCompanion(time: number, dt: number): void {
    this.companions.update(time, dt, {
      cutscene: !!this.opening,
      arenaUp: this.arena !== undefined,
      post: this.encounters.companionPost() ?? arenaPost(this.companionId, this.boss?.midBoss),
      enemies: this.enemies,
      acts: (npc, focused) => this.allyActs(npc, time, (enemy) => companionDamage(this.stats.damageMin, this.stats.damageMax, focused(enemy))),
      allies: () => this.combatAllies(),
    });
    this.hud.setCompanion(this.companions.hudStatus(time));
  }

  /** 브라우저 테스트와 장면의 옛 이름: 동료는 CompanionSystem에 있다. */
  private get companion(): Npc | undefined { return this.companions?.npc; }
  private get companionId(): CompanionId | undefined { return this.companions?.id; }
  private get companionDownAt(): number | undefined { return this.companions?.downAt; }
  private set companionDownAt(at: number | undefined) { this.companions.downAt = at; }

  // ---------------------------------------------------------------- 보스전 결계

  /** 결계가 장면에서 읽고 바꾸는 것: 지금 맵·주인공·걷는 땅 */
  private readonly arenaHost: BossArenaHost = (() => {
    const scene = this;
    return {
      scene,
      get map() { return scene.map; },
      get hero() { return scene.player; },
      get walkArea() { return scene.walkArea; },
      set walkArea(area: WalkArea) { scene.walkArea = area; },
    };
  })();

  /** 결계 자리로 쓸 수 있는 바닥인지: 원래 걸을 수 있고, 출구가 아니고, 건물 그림·나무 뒤에 가려지지 않는 곳 */
  private get arenaOpen(): (x: number, y: number) => boolean { return this.arenas.openGround; }

  /** "보스 등장" 경고와 함께: 결계 자리를 고르고 고리를 번지게 하며, 싸우던 병사들은 물러난다. */
  private openArena(fixed?: Arena, clearPeople = false): void {
    // 싸우던 병사는 모두, 평소에는 고리 안에 서 있는 병사만 물러난다(감춰 둔 사람은 그대로).
    // clearPeople이면 고리 안의 주민도 함께 물러난다.
    const arena = this.arenas.open(fixed, this.now, (ring) => this.npcs.filter((npc) =>
      (npc.isFighter && npc.canFight) || ((npc.isFighter || clearPeople) && npc.visible && insideArena(ring, npc.x, npc.y))));
    const away = [...this.awayNpcs];
    // 이 맵에 잔광이 남아 있으면 결계의 정중앙으로 옮긴다: 싸우면서 가운데로 들어가 되찾는다(story/afterglow.ts).
    if (this.afterglow.here()) this.afterglow.moveTo(arenaCenterSpot(arena, this.arenas.baseContains), this.now);
    const spots = new Set(away.map((npc) => npc.spot));
    this.interactables = this.interactables.filter((spot) => !spots.has(spot));
    if (away.length > 0 && !clearPeople) this.hud.showCallout('병사들이 주민들을 지키러 물러난다');
  }

  /** 경고 동안: 고리 밖에 있으면 안개가 주인공을 고리 안쪽으로 밀어 넣는다(조작은 막지 않는다). */
  private pushIntoArena(dt: number): void {
    this.arenas.pushIn(dt);
  }

  /** 보스가 나타나는 순간: 타원 결계가 닫힌다. 출구 영역에 투명 벽을 세우지 않고 exitBlockReason으로 이탈만 막는다. */
  private closeArena(): void {
    const arena = this.arena;
    if (!arena) return;
    const moved = this.arenas.close();
    if (moved) this.impacts.dust(moved.x, moved.y, 8, this.now, 70);
    // 결계 안에서 함께 싸우는 손님(카야)이 고리 밖에 있었으면 주인공 곁으로 들인다.
    const guest = this.companions.npc;
    if (guest && this.companions.guest && !insideArena(arena, guest.x, guest.y)) this.companions.bringToHero();
  }

  /** 보스를 쓰러뜨리면 결계가 걷히고, 걸을 수 있는 영역과 물러났던 병사들이 돌아온다. */
  private liftArena(): void {
    const back = this.arenas.lift(this.now);
    for (const npc of back) if (!this.interactables.includes(npc.spot)) this.interactables.push(npc.spot);
    if (back.some((npc) => npc.isFighter)) this.hud.showCallout('결계가 걷히고 병사들이 돌아온다');
  }

  private drawArena(time: number): void {
    this.arenas.draw(time, this.npcs);
  }

  /** 브라우저 테스트와 장면의 옛 이름: 결계는 BossArenaSystem에 있다. */
  private get arena(): Arena | undefined { return this.arenas?.arena; }
  private set arena(next: Arena | undefined) { this.arenas.arena = next; }
  private get arenaClosed(): boolean { return this.arenas?.closed ?? false; }
  private get baseWalkArea(): WalkArea | undefined { return this.arenas?.base; }
  private get awayNpcs(): ReadonlySet<Npc> { return this.arenas?.away ?? NO_NPCS; }

  /** 전투 가이드가 장면에 바라는 것 (scenes/game/systems/CombatGuide.ts) */
  private combatGuideHost(): CombatGuideHost {
    const scene = this;
    const buttons: Record<GuideButton, () => ActionButton | undefined> = {
      attack: () => this.attackButton, dodge: () => this.dodgeButton, block: () => this.blockButton,
      item: () => this.potionButton, resonance: () => this.resonanceButton,
    };
    return {
      get quests() { return scene.quests; },
      get storage() { return scene.storage; },
      get card() { return scene.guideCard; },
      get range() { return scene.rangeGuide; },
      get hero() { return scene.player; },
      get quiet() { return !scene.opening && !scene.traveling && !scene.menuOpen(); },
      get menuOpen() { return scene.menuOpen(); },
      get look() { return scene.heroLook(); },
      get swinging() {
        return scene.hero.blade.trace && scene.player.sprite instanceof HeroSprite ? scene.player.sprite.activeAttackFacing : undefined;
      },
      get blocking() { return scene.guard.blocking; },
      get flaskEmpty() { return scene.flask.left <= 0; },
      button: id => buttons[id](),
      refillFlask: () => this.refillFlask(),
      refreshHud: () => this.drawHud(),
      fillResonance: () => this.setResonanceCharge(Math.max(this.resonanceCharge, maxCharge(this.resonance.power))),
      clearInput: () => this.clearHoldInputs(),
      resume: () => this.onResume(),
    };
  }

  /** 주인공이 바라보는 8방향 (막기 판정과 같은 방향) */
  private heroLook(): Facing {
    const hero = this.player.sprite;
    return hero instanceof HeroSprite ? hero.lookDirection : this.player.facing < 0 ? 'left' : 'right';
  }

  // ---------------------------------------------------------------- 잔광 (쓰러짐, story/afterglow.ts)

  /** 잔광을 비추고, 시온이 닿으면 되찾는다: 골드·공명이 돌아오고 금이 사라진다. */
  private updateAfterglow(time: number): void {
    // 보스 등장 경고 동안에는 줍지 못한다: 결계 정중앙의 잔광은 보스가 내려앉은 뒤 싸우면서 되찾는다.
    const canPickUp = this.player.alive && !this.opening && !this.traveling && !this.menuOpen()
      && this.bossWarningEnd === undefined && this.holdoutWarningEnd === undefined;
    const result = this.afterglow.update(time, this.player, canPickUp);
    if (!result) return;
    if (result.gold > 0) {
      this.economy.changeGold(result.gold);
      this.refreshInventory();
    }
    this.setResonanceCharge(Math.min(maxCharge(this.resonance.power), result.resonance));
    this.drawOrbs();
    this.progressEffects.showPopup(this.player.x, this.player.y - 200, result.gold > 0 ? `잔광 +${result.gold} 골드` : '잔광', '#fff1c4');
    this.hud.showCallout('잔광을 되찾았다', { color: '#fff1c4', stroke: '#2a1f08', scale: 1.3 });
    this.impacts.screenFlash(0xfff3cc, 0.16, 260);
  }

  /**
   * 쓰러졌다: 가진 골드와 공명을 전부 담은 잔광을 그 자리에 남긴다. 결계 안이면 결계 밖에 남는다.
   * 앞의 잔광은 사라진다. 전투 수련을 마치기 전에는 남기지 않는다.
   */
  private leaveAfterglow(): void {
    this.afterglow.note = '';
    if (this.opening) return;
    if (!afterglowApplies(this.quests)) {
      this.afterglow.note = AFTERGLOW_TRAINING_NOTE;
      return;
    }
    const base = this.baseWalkArea ?? this.walkArea;
    const spot = afterglowSpot(this.player, this.arena, (x, y) => base.contains(x, y));
    this.afterglow.leave({ map: this.mapId, x: spot.x, y: spot.y, gold: this.inventory.gold, resonance: this.resonanceCharge }, this.now);
    if (this.inventory.gold > 0) {
      this.economy.changeGold(-this.economy.gold);
      this.refreshInventory();
    }
    this.resonanceUntil = 0;
    this.setResonanceCharge(0);
    this.drawOrbs();
  }

  // 화면 테스트가 보는 잔광 상태
  private get awakenStage() { return this.transitions.awakenStage; }
  private get afterglowSave(): AfterglowSave { return this.afterglow.save; }
  private get afterglowGlow(): boolean { return this.afterglow.glowing; }
  private get afterglowNote(): string { return this.afterglow.note; }
  // 화면 테스트가 읽고 바꾸는 입력 상태(11단계 ①에서 HeroInput으로 옮김)
  private get attackBufferedUntil(): number | undefined { return this.heroInput.attackBufferedUntil; }
  private set attackBufferedUntil(value: number | undefined) { this.heroInput.attackBufferedUntil = value; }
  private get keyboardAttackPressed(): boolean { return this.heroInput.keyboardAttackPressed; }
  private set keyboardAttackPressed(value: boolean) { this.heroInput.keyboardAttackPressed = value; }
  private get keyboardBlockPressed(): boolean { return this.heroInput.keyboardBlockPressed; }
  private set keyboardBlockPressed(value: boolean) { this.heroInput.keyboardBlockPressed = value; }
  private get blockNeedsRelease(): boolean { return this.heroInput.blockNeedsRelease; }
  private set blockNeedsRelease(value: boolean) { this.heroInput.blockNeedsRelease = value; }
  // 화면 테스트가 읽고 바꾸는 회피 상태(11단계 ②에서 HeroDodge로 옮김)
  private get dodgeProgress(): number { return this.dodge.progress; }
  private set dodgeProgress(value: number) { this.dodge.progress = value; }
  private get dodgeUntil(): number { return this.dodge.until; }
  private set dodgeUntil(value: number) { this.dodge.until = value; }
  private get dodgeReadyAt(): number { return this.dodge.readyAt; }
  private set dodgeReadyAt(value: number) { this.dodge.readyAt = value; }
  private get justDodged(): boolean { return this.dodge.justDodged; }
  // 화면 테스트가 읽고 바꾸는 칼질 상태(11단계 ③에서 HeroAttack으로 옮김)
  private get comboStage(): number { return this.heroAttack.comboStage; }
  private set comboStage(value: number) { this.heroAttack.comboStage = value; }
  private get comboExpiresAt(): number { return this.heroAttack.comboExpiresAt; }
  private set comboExpiresAt(value: number) { this.heroAttack.comboExpiresAt = value; }
  private get nextAttackAt(): number { return this.heroAttack.nextAttackAt; }
  private set nextAttackAt(value: number) { this.heroAttack.nextAttackAt = value; }
  private get attackStartedAt(): number { return this.heroAttack.startedAt; }
  private set attackStartedAt(value: number) { this.heroAttack.startedAt = value; }
  private get attackLunge() { return this.heroAttack.lunge; }
  private set attackLunge(value) { this.heroAttack.lunge = value; }
  private get counterUntil(): number { return this.heroAttack.counterUntil; }
  private set counterUntil(value: number) { this.heroAttack.counterUntil = value; }
  private get internalDamage(): number { return this.heroHurt.internalDamage; }
  private set internalDamage(value: number) { this.heroHurt.internalDamage = value; }
  private get slowedUntil(): number { return this.heroHurt.slowedUntil; }
  private set slowedUntil(value: number) { this.heroHurt.slowedUntil = value; }
  private get corrosionMarkUntil(): number { return this.heroHurt.corrosionMarkUntil; }
  private get slowSpeedScale(): number { return this.heroHurt.slowSpeedScale; }
  private get hitStopLeft(): number { return this.timeFeel.hitStopLeft; }
  private set hitStopLeft(value: number) { this.timeFeel.hitStopLeft = value; }
  private get slowMotionLeft(): number { return this.timeFeel.slowMotionLeft; }
  private set slowMotionLeft(value: number) { this.timeFeel.slowMotionLeft = value; }
  private get parrySlowOutLeft(): number { return this.timeFeel.slowOutLeft; }
  private get herb(): number { return this.heroHurt.herb; }
  private set herb(value: number) { this.heroHurt.herb = value; }

  /** 받는 피해를 줄이는 것들: 방어력(DEF), 공명, 축복 (scenes/game/hero/HeroHurt.ts) */
  private takenScales(): TakenScales {
    return { derived: this.derived, resonating: this.resonating, power: this.resonance.power, blessed: this.heroBlessed };
  }
  // 화면 테스트가 부르는 옛 이름 (13단계에서 hero/ 아래로 옮김)
  private get attackTrace(): SwingTrace | undefined { return this.hero.blade.trace; }
  private set attackTrace(trace: SwingTrace | undefined) { this.hero.blade.trace = trace; }
  private get moveVel(): Readonly<LocomotionVelocity> { return this.hero.walk.velocity; }
  private startAttack(time: number, x: number, y: number): void { this.hero.blade.start(time, { x, y }); }
  private updateAttackTrace(time: number): void { this.hero.blade.update(time); }
  private updateAttackLunge(time: number): void { this.hero.blade.updateLunge(time); }
  private drawShield(time: number): void { this.hero.painter.update(time); }
  private shellBlocked(enemy: Enemy, piercing: boolean, x: number, y: number, breaksShell = false): boolean { return this.hero.shell.blocked(enemy, piercing, x, y, breaksShell); }
  private gainAbsorb(enemy: Pick<Enemy, 'kind'>, tiers: number): void { this.hero.gains.power(enemy.kind, tiers); }
  private onJustDodge(enemy: Enemy): void { this.hero.dodgeReward.reward(enemy); }
  private hurtPlayer(enemy: Enemy, damage: number, source: string, dot = false): { taken: number; died: boolean } {
    return this.hero.damage.take({ ...woundFrom(enemy, 1), damage, source, dot });
  }
  private launchOrbAbsorb(x: number, y: number, charge: number): void { this.showResonanceOrb({ x, y }, charge); }

  // 화면 테스트가 읽고 바꾸는 막기 상태(11단계 ④에서 HeroGuard로 옮김)
  private get blocking(): boolean { return this.guard.blocking; }
  private set blocking(value: boolean) { this.guard.blocking = value; }
  private get parryStartedAt(): number { return this.guard.parryStartedAt; }
  private set parryStartedAt(value: number) { this.guard.parryStartedAt = value; }
  private get parryUntil(): number { return this.guard.parryUntil; }
  private set parryUntil(value: number) { this.guard.parryUntil = value; }
  private get parryReadyAt(): number { return this.guard.parryReadyAt; }
  private set parryReadyAt(value: number) { this.guard.parryReadyAt = value; }
  private get parryWhiff() { return this.guard.parryWhiff; }
  private set parryWhiff(value) { this.guard.parryWhiff = value; }
  private get parryChain() { return this.guard.parryChain; }
  private set parryChain(value) { this.guard.parryChain = value; }
  private get parryRiposteUntil(): number { return this.guard.parryRiposteUntil; }
  private get parryGraceUntil(): number { return this.guard.parryGraceUntil; }
  private set parryGraceUntil(value: number) { this.guard.parryGraceUntil = value; }
  private get parryMultiUntil(): number { return this.guard.parryMultiUntil; }
  private set parryMultiUntil(value: number) { this.guard.parryMultiUntil = value; }
  private get activePerfectWindowMs(): number { return this.guard.activePerfectWindowMs; }
  private get unboundUntil(): number { return this.guard.unboundUntil; }
  private get guardPoseUntil(): number { return this.guard.guardPoseUntil; }
  private get guardDeflectUntil(): number { return this.guard.guardDeflectUntil; }
  private set guardDeflectUntil(value: number) { this.guard.guardDeflectUntil = value; }

  /** 다시 시작할 곳: 마지막으로 쉰 곳(여관·시온의 집), 쉰 적이 없으면 시온의 집 앞 */
  private restartPoint(): { name: string; map: MapId; at: Point; id?: RestPointId | 'ferry-night' } {
    // 이야기가 정한 자리(종소리의 밤, 안개섬, 연못골 …)가 먼저다: story/restPoints.ts의 storyRestart.
    const story = storyRestart(this.quests, this.mapId);
    if (story) return { ...story, at: { ...story.at } };
    const rested = this.loadRestPoint();
    return rested ? { name: `마지막으로 쉰 곳(${rested.name})`, map: rested.map, at: { ...rested.at }, id: rested.id }
      : { name: '처음 시작한 곳(시온의 집 앞)', map: START_MAP, at: { ...MAPS[START_MAP].spawn } };
  }


  private openDeathPanel(): void {
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    const rematch = this.bossRematch.active;
    if (rematch) {
      this.deathPanel?.open(deathReport(this.damageLog), `기억 대련 다시(${rematch.name})`, () => this.startBossRematch(rematch.id));
      return;
    }
    const practice = this.bossPractice.active;
    if (practice) {
      // 보스 연습 중에 쓰러지면 맡겨 둔 저장에서 같은 보스 앞으로 다시 시작한다(잔광도 남지 않는다).
      this.deathPanel?.open(deathReport(this.damageLog), `보스 연습 다시(${practice.name})`, () => this.startBossPractice(practice.id));
      return;
    }
    const point = this.restartPoint();
    this.deathPanel?.open(deathReport(this.damageLog), point.name, () => {
      this.travel({ to: point.map, arrive: point.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: point.at }, true);
    }, this.afterglow.note);
  }

  private respawnEnemy(enemy: Enemy): void {
    // 덫 사냥의 덩굴이: 그 단계 동안에만 제자리에서 다시 나온다.
    if (this.storyFoes.respawnFixed(enemy, this.quests, this.mapId)) return;
    // 플레이어 바로 옆에서 다시 나타나지 않게 한다.
    const point = this.scratch;
    for (let i = 0; i < 20; i++) {
      this.walkArea.randomPoint(point);
      if (Math.abs(point.x - this.player.x) > ENEMY.aggroX + 80) break;
    }
    enemy.respawn(point.x, point.y);
    if (enemy.kind === 'water-magpie') this.syncPilgrimStaffCarriers();
  }

  // ---------------------------------------------------------------- 디버그

  /** 주소 뒤에 ?debug 를 붙이면 이동 가능 영역과 장애물을 표시한다. */
  private drawDebug(): void {
    const g = this.add.graphics().setDepth(DEPTH_LIGHTING + 10);
    g.lineStyle(3, 0x37ff8b, 0.9);
    g.strokePoints(this.walkArea.polygon.points, true);
    g.lineStyle(3, 0xff5a5a, 0.9);
    for (const o of this.walkArea.obstacles) {
      if (o.shape === 'rect') g.strokeRect(o.x - o.rx, o.y - o.ry, o.rx * 2, o.ry * 2);
      else g.strokeEllipse(o.x, o.y, o.rx * 2, o.ry * 2);
    }
    g.lineStyle(3, 0xffd84a, 0.9);
    for (const { zone } of this.map.exits) g.strokeRect(zone.left, zone.top, zone.right - zone.left, zone.bottom - zone.top);
  }
}

/** 모르간의 장부: 장부를 살펴보는 자리(밀가루 자루 앞) 기준으로 바닥에 놓는다. */
/** 이야기 소품 그림(story/storyShade.ts) → 청동 그림 텍스처 */
const STORY_PROP_TEXTURE: Record<Exclude<StoryPropArt, 'fisher-reunion'>, string> = {
  'bell-covered': BRONZE_ART.bellCovered, 'bell-bare': BRONZE_ART.bellBare, wax: BRONZE_ART.wax,
  ledger: BRONZE_ART.ledger, 'clapper-mud': BRONZE_ART.clapperMud,
};
