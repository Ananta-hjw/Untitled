import { outdoorArtBounds } from '../world/maps';
import { EastPassScenery } from '../world/eastPassArt';
import { eastPassLadderMap, PASS_LADDER_BOTTOM, PASS_LADDER_BOTTOM_HINT, PASS_LADDER_KEY, PASS_LADDER_PROP, PASS_LADDER_TOP } from '../world/eastPass';
import { FERRY_BACK_GATE_KEY, FERRY_BACK_GATE_PROP, FERRY_GATE_LATCH, ferrySwampShortcutMap, SWAMP_DECK_KEY, SWAMP_DECK_PROP,
  SWAMP_DECK_WINCH, SWAMP_GATE_LATCH } from '../world/ferrySwampShortcuts';
import { FerryScenery, FERRY_INN_REPAIRED, FISHER_REUNION_ART, preloadStorySpotArt } from '../world/ferryVillageArt';
import { CHAPTER_ONE_SPOT_ART, preloadChapterOneSpotArt } from '../world/chapterOneArt';
import { EAST_BANK_ARRIVAL, FERRY_EAST_BANK_BOAT } from '../world/eastBank';
import brokenLanternUrl from '../assets/village/alley-clues/broken-lantern.webp?url';
import siaRibbonUrl from '../assets/village/alley-clues/sia-hair-ribbon.webp?url';
import { mapPoint } from '../world/mapScale';
import { interiorArtRect } from '../world/interiors';
import Phaser from 'phaser';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { attackBladeSweep, bladeHitsEllipse, type Blade } from '../combat/blade';
import { CombatEffects, type AttackEffect } from '../combat/CombatEffects';
import { Enemy, type HazardKind } from '../combat/Enemy';
import { preloadMonsterArt, MonsterSprite, preloadMonsters } from '../combat/MonsterSprite';
import { WHITE_FLOWER_STAFF_TEXTURE } from '../world/riverRoad';
import { MistThreads } from '../combat/MistThreads';
import { MistWeaverClones, preloadMistWeaverClones } from '../combat/MistWeaverClones';
import { MistWeaverEffects, preloadMistWeaverEffects } from '../combat/MistWeaverEffects';
import { FogApparition, placePreviewBell, preloadFogEncounter, SHRINE_BELL_SPOT, SIA_APPARITION_SPOT } from '../story/fogApparition';
import { ASH_SLOW, CORROSION_MARK, MONSTERS, WATER_PUDDLE, enemyHitReaches, hitParryKind, isCharger, monsterDamageTaken, shellBlocks, type EnemyHit, type EnemyKey } from '../combat/monsterTypes';
import { ABSORB, ABSORB_LOOK, NO_ABSORB, absorbDamageScale, absorbElementOf, absorbParry, absorbReach, activeAbsorb, elementReady, insidePool, spendElement, type AbsorbState } from '../combat/absorb';
import { STAGGER, staggerDamageMultiplier, staggerStunRatio } from '../combat/stagger';
import { isJustDodge, slowMotionScale, strikeReaches } from '../combat/justDodge';
import { critMultiplier, gameTimeScale, heavierKind, hitStopMs, strikeKind, type HitKind, type StrikeHitKind } from '../combat/hitFeel';
import {
  addResonanceParts,
  chargeParryProgress,
  effectivePerfectWindowMs,
  gradeParry,
  imperfectGuardDamage,
  isAttackInGuardDirection,
  isChargeParryReady,
  isParryRiposteActive,
  isUnboundActive,
  nextParryChain,
  parrySlowOutFor,
  parryZoom,
  recordParryWhiff,
  recoverInternal,
  reflectDirection,
  stepInternalHeal,
  type ParryChainState,
  type WhiffState,
} from '../combat/parry';
import {
  attackTrailStyle,
  attackZoomPeak,
  counterLungeDistance,
  hitRecoilOffset,
  isHitComboActive,
  nextHitCombo,
  type HitComboState,
} from '../combat/attackFeel';
import { canMoveCancelAttack } from '../entities/attackTiming';
import { LOCOMOTION, locomotionGait, stepLocomotionVelocity, type LocomotionVelocity } from '../entities/locomotion';
import { CombatAudio, swingCueAt } from '../audio/combatAudio';
import { ImpactEffects } from '../combat/ImpactEffects';
import {
  DEPTH_LIGHTING,
  DEPTH_UI,
  DODGE,
  JUST_DODGE,
  MIST_THREADS,
  ENEMY,
  NPC_COMBAT,
  KNOCKBACK_DAMPING,
  PLAYER,
  PLAYER_SPEED,
  VERTICAL_SPEED_RATIO,
  VIEW_HEIGHT,
  HIT_FEEL,
  ATTACK_FEEL,
  HERO_WALK_NATURAL_SPEED,
  RESONANCE,
  BLOCK,
} from '../config';
import { DUSK_MOTH_LEVEL, GARDENER_LEVEL, levelHint, spawnLevel, xpForKill } from '../combat/monsterLevel';
import { STAT_IDS, STAT_INFO, allocate, deriveStats, mitigate, pointsLeft, totalStats, type DerivedStats, type StatId } from '../entities/attributes';
import { CHARACTER_SAVE_KEY, newCharacter, parseCharacter, serializeCharacter, type CharacterData } from '../entities/characterData';
import {
  CURRENT_CHAPTER_MAX_RANK, GEAR, MAX_RANK, SLOT_INFO, addGear, armorAppearanceRank, buyGear, enhanceSlot, equip, gearBonus,
  grantEnhance, grantSlotRank, promoteSlotWithCost, promotionRecipe, rankLabel, sellGear, unequip, weaponAppearanceLabel, weaponAppearanceName,
  type EnhanceSlotId, type GearId, type GearShopId,
  gearScales,
} from '../items/equipment';
import { weaponVisualForRank } from '../entities/weaponPose';
import { CharacterPanel, type CharacterTab, type CharacterView } from '../ui/CharacterPanel';
import { preloadIcons } from '../ui/icons';
import { dodgeDistanceRatio, lungeProgress, locomotionRate } from '../entities/movement';
import { Character } from '../entities/Character';
import { addXp, statsForLevel, xpToNext, type LevelStats, type Progress } from '../entities/progression';
import { browserStorage, loadProgress, saveProgress, type SaveStorage } from '../entities/saveData';
import { ActionButton } from '../ui/ActionButton';
import { actionIcon, createActionIcons, type ActionIcon } from '../ui/actionIcons';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import { HERO_SPRITE_HEIGHT, HeroSprite, preloadHeroSprite } from '../entities/HeroSprite';
import { attackFacingFor, attackVector, dodgeFacingFor, insideAttackLane, insideDiagonalReach, insideFrontReach, insideUpDiagonalReach, movementFacing, strikePoseStart, type Facing } from '../entities/heroFrames';
import { createPlaceholderArt } from '../world/placeholderArt';
import type { WalkArea } from '../world/walkArea';
import { NavGrid } from '../world/navGrid';
import { npcExitPath } from '../world/npcExitPath';
import { buildMap, preloadVillage } from '../world/village';
import { MAPS, START_MAP, findExit, isMapId, isTownMap, mapObstacles, type GameMap, type MapExit, type MapId, type Point } from '../world/maps';
import { FOREST_BRIDGE_LEVER, ROWEN_SHORTCUT_KEY, ROWEN_SHORTCUT_PROP, rowenShortcutMap } from '../world/rowenShortcut';
import { mapPreview } from '../ui/mapPreview';
import { Hud, ORBS } from '../ui/Hud';
import { DamageNumbers } from '../ui/DamageNumbers';
import { DialogueBox, preloadDialogue } from '../ui/DialogueBox';
import { PauseMenu } from '../ui/PauseMenu';
import { TITLE_FADE_MS } from './TitleScene';
import { IDLE_FPS, PLAY_FPS, frameRate } from '../core/frameRate';
import { RESONANCE_SAVE_KEY, resonanceSpeed, resonanceTaken, canResonate, chargeOnParry, orbFill, parseCharge } from '../combat/resonance';
import { BUTTON_RADIUS, JOYSTICK_REST, SKILL_SLOT_COUNT, combatButtonLayout, joystickRestPosition, joystickZone } from '../ui/buttonLayout';
import { SKILLS, SKILL_SAVE_KEY, learnSkill, parseSkills, serializeSkills, type SkillId, type SkillState } from '../entities/skills';
import { OpeningDirector } from './OpeningDirector';
import { OPENING, OPENING_HINT, OPENING_SAVE_KEY, OPENING_WALK_SCALE, shouldPlayOpening, type OpeningStep } from '../story/opening';
import { BONFIRE, FEAST_TABLES, FESTIVAL, FESTIVAL_RAIDERS, FESTIVAL_SAVE_KEY, FESTIVAL_WALK_SCALE, RAIDER_ENTRY_MS, festivalNpcs, shouldPlayFestival } from '../story/festival';
import { FestivalStage, preloadFestival } from './FestivalStage';
import { RestStage, preloadRestArt } from './RestStage';
import { AwakenStage } from './AwakenStage';
import { spacingStepScale } from '../combat/spacing';
import { AFTERGLOW, AFTERGLOW_SAVE_KEY, EMPTY_AFTERGLOW_SAVE, absorbTierCap, afterglowApplies, afterglowSpot, arenaCenterSpot, dropAfterglow, moveAfterglow, parseAfterglow,
  recoverAfterglow, resonanceCracked, serializeAfterglow, wakeLines, type Afterglow, type AfterglowSave } from '../story/afterglow';
import { NightBellStage } from './NightBellStage';
import { StealthStage } from '../world/StealthStage';
import { DULL_BELL, DULL_BELL_STEPS, INN_NIGHT, INN_SLEEPWALK_SPEED, NIGHT_BELL_INN, NIGHT_BELL_MORNING, NIGHT_BELL_WALK_SCALE, RIVER_WAKE_STEPS, THAT_NIGHT_CAPTION, THAT_NIGHT_MORNING } from '../story/nightBell';
import { DeathPanel } from '../ui/DeathPanel';
import { KiteStage, preloadKiteStage } from '../world/KiteStage';
import { deathReport, emptyDamageLog, recordDamage, type DamageLog } from '../combat/damageLog';
import { justDodgeWindowMs, loadSettings, saveSettings, sizeScale, type Settings } from '../ui/settingsData';
import { DIALOGUES, HERO_NAME } from '../story/dialogues';
import { findInteractable, talkChoices, type Interactable } from '../world/interactables';
import { MARKER_STYLE, Npc, preloadNpcs, type NpcCombatActs } from '../entities/Npc';
import { BLESS_DURATION_MS, blessDamageScale, blessedTaken, fighterSkills, insideTrap, isFighterSkin, type NpcCombatAlly } from '../entities/npcCombat';
import { preloadNpcStoryActions, SIA_UNLIT_LANTERN } from '../entities/npcStoryActions';
import { BRONZE_ART, placeBronzeProp, preloadBronzeArt, registerBronzeArt } from '../world/bronzeArt';
import { NPCS, nextStressCount, npcSkin, stressNpcs } from '../world/npcs';
import { drawFerryArtPreview, preloadFerryArtPreview } from '../world/ferryArtPreview';
import { chapterTwoPreviewNpcs, isCastPreviewGroup, isFerryArtPreview, previewCastNpcs, type CastPreviewGroup } from '../world/chapterTwoNpcs';
import { SWAMP_MAW as SWAMP_MAW_POINT, SWAMP_MAW_LEVEL, swampMawActive, warehouseDoorBlock, warehouseStealth, WAREHOUSE_SENTRIES, WAREHOUSE_WORKERS, WAREHOUSE_CAUGHT_LINES, WAREHOUSE_BELL, WAREHOUSE_LEDGER, RIVERBANK_HERO, BELL_CLAPPER, FISHER_REUNION } from '../story/chapterTwo';
import { CHAPTER_TWO_INSPECTIONS, FERN, FERN_CART, FERN_CART_FOOTPRINT, chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots, eastPassBlockedDialogue, eastPassOpen, ferryBackGateUnlocked, foundryOpen, FERRY_PEOPLE, FERRY_WITNESS_POSES, FERRY_INN, FERRY_SMITHY, STORY_SPOT_ART, ferryInnRepaired, ferryOpen, martaShopOpen, BELL_RINGER_CAUGHT_POSES, BELL_RINGER_LEAVE_PATH, ferryDusk, FERRY_NIGHT_START, FERRY_NIGHT_LEVEL, FERRY_RIVERBANK, FERRY_SLEEPWALK_PATH, ferryInnRestOpen, ferryNight, ferryNightSpawns, ferryNightStep, riverAnglerPreload, riverAnglerSpawns, RIVER_ANGLER_LEVEL, kiteFlightReady, thatNightStep, fernCartState, fernCartVisible, fernMothHunt, fernShopOpen, shelterRestOpen } from '../story/chapterTwo';
import fernCartDamagedUrl from '../assets/village/rowen/fern-cart-damaged.webp?url';
import fernCartRepairedUrl from '../assets/village/rowen/fern-cart-repaired.webp?url';
import { PerfOverlay } from '../ui/PerfOverlay';
import { Minimap } from '../ui/Minimap';
import { QuestTracker } from '../ui/QuestTracker';
import { QuestJournal } from '../ui/QuestJournal';
import { StoryChoice } from '../ui/StoryChoice';
import { CHAPTER_THREE_SPOT_LABELS, JOAN_DOCK, REN_DEBT_KEY, REN_LEAVE_PATH, REN_REMAINDER, RIVER_ROAD_PILGRIM_ART, WHITE_FLOWER_QUEST, chapterThreeKillCounts, chapterThreeNpcs, chapterThreeSpawns, chapterThreeSpawnsAnyStep, eastBankTrailDialogue, joanBackAtFerry, joanLeftParty, renFarewellLines, renMapBought, whiteFlowerStep, willowInnRestOpen, type RenDebt } from '../story/chapterThree';
import { WILLOW_DOCK_END } from '../world/willowVillage';
import { CLINIC_BED_SPOT, HOME_BED_SPOT, REST_POINTS, herbBonus, REST_SAVE_KEY, canRest, parseRestPoint, serializeRestPoint, type RestPointId } from '../story/restPoints';
import { DUSK_MOTH_POINTS, SIA_KNOT_SPOT, chapterPhase, raidDoorBlock, chapterNpcs, chapterSpots, chapterDialogue, chapterCanTalk, hasDuskMoths, lineaRecovery, isDusk, raidSpawns, raidSpawnsAnyStep, villageSignDialogue, INSPECTION_LINES, type RaidSpawn } from '../story/chapterOne';
import { BOSS, entersPhaseTwo } from '../combat/bossPattern';
import { GARDENER, creepersToSpawn } from '../combat/undyingGardener';
import { GardenSkills } from '../combat/GardenSkills';
import { WaterPuddles } from '../combat/WaterPuddles';
import { PondStage, drawPilgrimPath } from '../world/PondStage';
import { ArinPotStage, BackwoodStage } from '../world/SideQuestStage';
import { StageHost } from './game/StageHost';
import type { StageContext } from './game/GameContext';
import { MAP_STAGES } from '../world/stages/registry';
import { SPRING_ARENA } from '../world/pondBackwood';
import { ARIN_POT } from '../world/willowVillage';
import {
  KAYA_TO_BACKWOOD, SNARE_BIND_MS, SNARE_RADIUS, SNARE_REARM_MS, SPRING_WAVES, SPRING_WAVE_GAP_MS, arinStep, backwoodOpen, backwoodRestart,
  kayaPondSpot, nextSpringWave, snareStep, snareTraps, snaresSet, springHoldoutActive,
} from '../story/chapterThreeSides';
import { CHANNELS, CHANNEL_ORDER, GARDEN_ARENA, GARDENER_RISE, POND_FIRE, SHRINE_WELL, SOUTHEAST_FORK, WILTED_FLOWER } from '../world/pondVillage';
import { CREEPER_LEVEL, ENOK_LEAVE_PATH, GARDEN_CREEPER_POINTS, GARDEN_QUEST, POND_ART, gardenStep, gardenerActive, kayaFightsAlong, pilgrimRoadOpen, pondRestOpen, pondRestart } from '../story/chapterThree';
import { SWAMP_MAW, type MidBossId } from '../combat/swampMaw';
import { COMPANION, COMPANIONS, COMPANION_SAVE_KEY, canEngage, companionDamage, companionNpcDef, followPlan, followSpot, isCompanionId, parseCompanion, type CompanionId } from '../entities/companion';
import { ARENA, bossLanding, chooseArena, entryPoint, insideArena, pushTowardArena, type Arena } from '../combat/bossArena';
import { BossHud } from '../ui/BossHud';
import { MistHoldout } from '../combat/MistHoldout';
import { FAILURE_LINES } from '../combat/holdout';
import { IslandStage, preloadIslandStage } from '../world/IslandStage';
import { preloadEastBankCrossing, preloadMistIsland, registerMistIslandArt, ISLAND_SHEETS, placeRescuePassengers } from '../world/mistIslandArt';
import { COCOON_BODIES, HOLDOUT_ARENA, HOLDOUT_START, ISLAND_LANDING, EVAN_AT_JOAN } from '../world/mistIsland';
import { FERRY_ISLAND_BOAT, JOAN, cocoonsOnIsland, holdoutActive, islandBoatBlock, islandOpen, islandRestart, mistIslandStep, mistWeaverStep, risingBoatStep } from '../story/chapterTwo';
import { GuideCard } from '../ui/GuideCard';
import { RangeGuide } from '../ui/RangeGuide';
import { GUIDE_SAVE_KEY, activeLesson, lessonToShow, parseSeenLessons, practiceRange, rangeHintToShow, serializeSeenLessons, type GuideButton, type GuideId } from '../story/tutorial';
import { maxCharge } from '../combat/resonance';
import {
  currentObjective, earnedStepFlaskCharges, MARKER_PRIORITY, QUEST_SAVE_KEY, markerFor, parseQuests, questFlaskHealBonus, recordEvent, reportTo, stepRewardsBetween, trackedQuests, serializeQuests, talkTo, type QuestEvent, type QuestMarker, type QuestState,
  type InspectSpot, type QuestDef,
} from '../story/quests';
import { GUARDS, guardsForMap } from '../world/guards';
import { defenderRecovery, loadDefenderInjuries, saveDefenderInjuries } from '../story/defenderRecovery';
import type { NpcId } from '../world/npcs';
import { FLASK, applyStepFlaskCharges, canDrink, drinkFlask, flaskHeal, flaskMax, loadFlask, newFlask, refillFlask, saveFlask, upgradeFlask, type FlaskState } from '../items/healFlask';
import { ITEM_ICON_TEXTURE, preloadItemIcons, registerItemIcons } from '../ui/itemIcons';
import { ItemPanel, type PanelAction } from '../ui/ItemPanel';
import { WorldMap } from '../ui/WorldMap';
import { ExitHint } from '../ui/ExitHint';
import { DoorVisuals } from '../ui/DoorVisuals';
import { VISITED_SAVE_KEY, parseVisited, regionOf, serializeVisited, type RegionId } from '../world/worldMap';
import { LEGACY_GATE_KEYS, WORLD_GATES_SAVE_KEY, emptyWorldGates, gateOpened, migrateLegacyGates, openGate, parseWorldGates,
  serializeWorldGates, type WorldGateState } from '../world/gates';
import {
  INVENTORY_SAVE_KEY, ITEMS, USE_COOLDOWN_MS, addGold, addItem, applyDrop, buy, countOf, enemyDrop, parseInventory,
  sell, serializeInventory, useConsumable, type Inventory, type ItemId, type ShopId, type UseStatus,
} from '../items/inventory';
import { ProgressEffects } from '../ui/ProgressEffects';
import { UpgradeCelebration, type UpgradeRow } from '../ui/UpgradeCelebration';

/** 고개의 쉼터에서 하룻밤을 보낼 때 화면이 어두워지고 밝아지는 시간 (ms, 연출만) */
/** 일반 휴식(시온의 집·여관·쉼터)에서 화면이 스르르 어두워졌다 밝아지는 시간 (ms, 연출만) */
/** 위쪽 3타 찌르기 빛줄기를 원근으로 짧게 그린 칼끝 너머 먼 곳까지 늘이는 배율 */
const UP_THRUST_REACH = 1.9;

/** Scale shared by all academy frames. */
/** 기술 칸에 넣을 수 있는 기술 (배우는 방법은 아직 없다) */

const HERO_SCALE = 0.5;
const NAV_CELL = 32;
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
  /** 쓰러진 뒤 쉼터에서 깨어난다: 어둠 속 빛 한 점 연출(AwakenStage)과 깨어남 대사. 한 번 쓰고 지운다. */
  awaken?: boolean;
}

export class GameScene extends Phaser.Scene {
  private player!: Character;
  private effects!: CombatEffects;
  private joystick!: VirtualJoystick;
  private walkArea!: WalkArea;
  private attackButton!: ActionButton;
  private enemies: Enemy[] = [];
  private attackKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 게임 시계(ms). update()에서만 흐른다. */
  private now = 0;
  private enemyRespawns: Array<{ at: number; enemy: Enemy }> = [];
  private playerRespawnAt?: number;
  private deathMessage?: Phaser.GameObjects.Text;
  /** 이 맵에 들어오거나 다시 일어난 뒤 받은 피해 (쓰러지면 보여 준다) */
  private damageLog: DamageLog = emptyDamageLog();
  /** 쓰러졌을 때의 창: 누구에게 얼마나 맞았는지, 확인하면 마지막으로 쉰 곳으로 */
  private deathPanel?: DeathPanel;
  /** 1장 보스: 경고·체력 막대, 싸우는 보스, 경고가 끝나는 시각과 그때 나올 무리, 포효가 끝나는 시각 (게임 시계) */
  private bossHud?: BossHud;
  private boss?: Enemy;
  private bossWarningEnd?: number;
  private pendingBoss?: Array<Omit<RaidSpawn, 'key'> & { key: EnemyKey; midBoss?: MidBossId }>;
  /** 숨어들기 (퀘스트 11의 모르간 창고, world/StealthStage.ts) */
  private stealth?: StealthStage;
  /** 연출이나 숨어들기 화면에서 코드로 그린 이야기 소품(천 덮인 종, 진흙 속 추, 대장간의 종) */
  /** 퀘스트 11·12의 이야기 소품 그림 (창고의 종·밀랍 자루·장부, 늪의 진흙 속 추) */
  private storyProps?: Phaser.GameObjects.Image[];
  /** 중간 보스(퀘스트 12의 진흙 아가리)의 2페이즈를 알렸는지 */
  private midBossPhaseShown = false;
  /** 보스전 패배 후 재진입 시 바로 결계에 가두지 않고 북쪽 길 전투 지점에 다가갔을 때 보스전을 연다. */
  private bossAwaitingApproach = false;
  private bossRoarUntil = 0;
  /**
   * 보스전 결계(combat/bossArena.ts): 고리, 닫혔는지, 걷히는 시각, 원래 걸을 수 있는 영역, 물러난 병사들.
   * 경고가 뜨면 고리가 번지고 병사들이 물러나며, 보스가 나타나면 닫혀 walkArea가 고리 안으로 좁아진다.
   */
  private arena?: Arena;
  private arenaClosed = false;
  private arenaFadeAt?: number;
  private arenaOpenedAt = 0;
  private baseWalkArea?: WalkArea;
  private awayNpcs = new Set<Npc>();
  /** 맵을 다시 열지 않고 걸어가 사라지는 사람과 그 도착점 (퀘스트 8: 모르간에게 끌려가는 사내) */
  private leavingNpcs = new Map<Npc, Point>();
  private arenaRing?: Phaser.GameObjects.Graphics;
  /**
   * 동료(entities/companion.ts): 함께 다니는 사람(저장된다), 그려지는 NPC, 쓰러진 시각, 패링·저스트 회피로 먼저 노릴 적.
   * 동료는 this.npcs에 넣지 않는다(대화·퀘스트 표시·결계·습격 배치에서 빠진다).
   */
  private companionId?: CompanionId;
  private companion?: Npc;
  private companionDownAt?: number;
  private companionFocus?: { enemy: Enemy; until: number };
  /** 초반 전투 가이드(story/tutorial.ts): 안내 창과 이미 본 안내 */
  private guideCard?: GuideCard;
  private seenLessons = new Set<GuideId>();
  /** 전투 가이드의 범위 보기·연습 중 범위 그림(ui/RangeGuide.ts) */
  private rangeGuide?: RangeGuide;
  private potionPracticePrepared = false;
  private resonancePracticePrepared = false;
  private attackTrace?: { startedAt: number; stage: number; direction: { x: number; y: number }; previous: Blade; elapsed: number; hit: Set<Enemy>; effect?: AttackEffect; counter: boolean; riposte?: boolean; coneShown?: boolean; mistSparksShown?: boolean; recoiled?: boolean; counterCallout?: boolean; cutCocoon?: boolean;
    /** 이 칼질을 시작할 때 칼에 담겨 있던 힘 (combat/absorb.ts). 속성은 첫 명중 한 번에만 실린다 */
    absorb?: AbsorbState; elementHit?: Enemy };
  private attackStartedAt = -Infinity;
  private attackStageActive = 0;
  private nextAttackAt = 0;
  private attackBufferedUntil?: number;
  private keyboardAttackPressed = false;
  private attackLunge?: { startedAt: number; stage: number; direction: { x: number; y: number }; progress: number; distance: number; counter: boolean; nextGhostAt: number };
  private comboStage = 0;
  private comboExpiresAt = 0;
  /** 정밀 패링 직후 발도 반격(Riposte) 스텝·검호 연계 창 기한(게임 시계) */
  private parryRiposteUntil = 0;
  /** 주인공 이동 물리 속도(60ms 가속 / 70ms 정지)와 달리기 발먼지 타이머 */
  private moveVel: LocomotionVelocity = { vx: 0, vy: 0 };
  private nextStepDustAt = 0;
  /** 연속 히트 카운터와 반격 돌진 일섬의 우선 목표 적 */
  private hitCombo: HitComboState = { count: 0, lastAt: -Infinity };
  private counterTarget?: Enemy;
  private dodgeButton!: ActionButton;
  /** 막기 버튼(누르고 있는 동안 막는다) */
  private blockButton?: ActionButton;
  private blockKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 키보드 막기(L) 눌림 래치: 히트스톱이나 같은 프레임 keyup에 JustDown이 지워지는 것을 막는다. */
  private keyboardBlockPressed = false;
  /** 막기 입력 버퍼(실제 시간 ms) */
  private parryBufferLeft = 0;
  /** 현재 히트스톱이 패링·막기에서 비롯됐는지(연속 막기 입력 시 즉시 해제 가능) */
  private hitStopIsParry = false;
  /** 패링 직후 피격 보호 전용 유예(게임 시계 ms — 새 패링 판정을 막지 않는다) */
  private parryGraceUntil = 0;
  /** 정밀 패링 직후 동일 방향 초근접 동시 다중 타격 연쇄 패링 유예(게임 시계 ms) */
  private parryMultiUntil = 0;
  /** 같은 막기 한 번에 근접 공격이 중복 패링되지 않도록 이미 막은 적을 기록한다 */
  private parryMultiHitEnemies = new Set<Enemy>();
  /** 지금 막고 있는지 (패링 판정 시간 안인지, updatePlayer가 매 프레임 정한다) */
  private blocking = false;
  /** 막기를 시작한 시각, 패링 판정이 끝나는 시각, 다시 막을 수 있는 시각 (게임 시계) */
  private parryStartedAt = -Infinity;
  private parryUntil = 0;
  private parryReadyAt = 0;
  /** 헛막기 연타 시 정밀 패링 창 축소 추적(170 → 110 → 80ms) */
  private parryWhiff: WhiffState = { count: 0, lastWhiffAt: -Infinity };
  private parryPendingWhiff = false;
  private parryWhiffDeferred = false;
  private blockNeedsRelease = false;
  private activePerfectWindowMs = BLOCK.perfectWindowMs;
  /** 연속 정밀 패링 체인(음정 상승·연출 격상) */
  private parryChain: ParryChainState = { count: 0, lastAt: -Infinity };
  /** 정밀 패링·차지 패링 히트스톱 뒤 짧은 여운 슬로우아웃(실제 시간 ms) */
  private parrySlowOutLeft = 0;
  private parrySlowOutScaleVal = BLOCK.slowOutScale;
  private parrySlowOutDur = BLOCK.slowOutMs;
  /** 차지 패링 홀드 시작 시각, 충전 완료 여부, 릴리즈 발동 창 기한(게임 시계) */
  private chargeHoldStart?: number;
  private chargeParryReady = false;
  private unboundUntil = 0;
  /** 패링·공격·처치 카메라 줌 펀치(실제 시간 ms, 비활성 -1) */
  private parryZoomElapsed = -1;
  private parryZoomPeak = 1;
  private parryZoomInMs = BLOCK.zoomInMs;
  private parryZoomOutMs = BLOCK.zoomOutMs;
  /** 패링 직후 검 리코일 자세를 잠깐 유지하는 기한(게임 시계, 공격·회피·이동 시 즉시 해제) */
  private guardPoseUntil = 0;
  /** 정밀 패링·파훼·차지 패링 성공 직후 능동 튕겨내기(Deflect) 포즈를 유지하는 기한(게임 시계) */
  private guardDeflectUntil = 0;
  /** 직전 이동 자세(실내·약입력 걷기에서 감속 정지 시 달리기로 튀지 않게 유지) */
  private lastMoveGait: 'walk' | 'run' = 'walk';
  /** 불완전 막기로 쌓인 회복 가능 내상(HP 단위)과 회복 시작 시각·누적 소수 */
  private internalDamage = 0;
  /** 흡수: 정밀 패링으로 칼에 담은 적의 힘 (combat/absorb.ts) */
  private absorb: AbsorbState = NO_ABSORB;
  /** 흡수한 부식을 풀어 남긴 시온 편 웅덩이 */
  private allyPools: Array<{ x: number; y: number; until: number; nextTick: number; tier: number }> = [];
  /** 패링으로 원래 온 방향으로 반사된 원거리 탄환 */
  private reflectedShots: Array<{ x: number; y: number; dx: number; dy: number; travelled: number; damage: number; unbound: boolean; source: Enemy }> = [];
  private reflectedGraphics?: Phaser.GameObjects.Graphics;
  /** 원거리·보조 유형 아군이 쏜 화살: 쏜 자리에서 적의 지금 자리까지 travelMs 동안 날아가 맞는다(게임 시계) */
  private allyShots: Array<{ npc: Npc; enemy: Enemy; fromX: number; fromY: number; startAt: number; arriveAt: number; damage: number }> = [];
  private allyShotGraphics?: Phaser.GameObjects.Graphics;
  /** 보조 유형이 주인공에게 건 축복이 끝나는 때(게임 시계) */
  private blessUntil = 0;
  private blessGround?: Phaser.GameObjects.Graphics;
  private absorbGround?: Phaser.GameObjects.Graphics;
  private absorbGlow?: Phaser.GameObjects.Graphics;
  private internalHealAt = 0;
  private internalHealCarry = 0;
  /** Web Audio 기반 패링·전투 효과음 + 모바일 진동 */
  private readonly combatAudio = new CombatAudio();
  /** 막는 동안 주인공 앞에 그리는 방패 빛 */
  private shield?: Phaser.GameObjects.Graphics;
  private dodgeKeys: Phaser.Input.Keyboard.Key[] = [];
  private dodgeUntil = 0;
  private dodgeProgress = 1;
  private dodgeReadyAt = 0;
  /** 이번 회피를 시작한 시각과 위치. 저스트 회피는 "피하지 않았으면 맞았을 자리"로 판정한다. */
  private dodgeStartedAt?: number;
  private readonly dodgeOrigin = { x: 0, y: 0 };
  /** 이번 회피로 이미 저스트 회피가 났는지 (한 번의 회피에 한 번만) */
  private justDodged = false;
  /** 느린 화면이 끝날 때까지 남은 실제 시간(ms) */
  private slowMotionLeft = 0;
  /** 히트스톱이 끝날 때까지 남은 실제 시간(ms). 그동안 게임 시간이 멈춘다. */
  private hitStopLeft = 0;
  /** 섬광·불꽃·먼지·파편 (게임 시계로 움직인다) */
  private impacts!: ImpactEffects;
  /** 넉백으로 미끄러지는 캐릭터가 마지막으로 먼지를 일으킨 시각 */
  private readonly slideDustAt = new WeakMap<Character, number>();
  /** 이 시각(게임 시계)까지 시작한 공격 한 번은 저스트 회피 일섬(3배)으로 나간다 */
  private counterUntil = 0;
  private nextGhostAt = 0;
  private readonly dodgeDirection = new Phaser.Math.Vector2();
  private hud!: Hud;
  private damageNumbers!: DamageNumbers;
  private progressEffects!: ProgressEffects;
  private upgradeCelebration?: UpgradeCelebration;
  private dialogue!: DialogueBox;
  private primaryAction: ActionIcon = 'attack';
  private suppressAttackUntilRelease = false;
  private pauseButton!: ActionButton;
  private pauseMenu!: PauseMenu;
  private pauseKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 조작 설정. 바꿀 때마다 기기에 저장한다. */
  private settings!: Settings;
  /** 설정에 따른 저스트 회피 인정 시간(ms) */
  private justDodgeWindow = JUST_DODGE.windowMs;
  /** 안드로이드 뒤로가기 버튼 리스너 (앱에서만 동작) */
  private backButtonListener?: Promise<PluginListenerHandle>;
  private talkKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 말풍선 표시. 대화할 수 있는 대상 위에 뜬다. */
  private talkMarker!: Phaser.GameObjects.Text;
  /** 플레이어의 레벨과 경험치. 쓰러져도 잃지 않고, 바뀔 때마다 기기에 저장한다. */
  private progress: Progress = { level: 1, xp: 0 };
  private stats: LevelStats = statsForLevel(1);
  /** 능력치 분배와 장비 (untitled-rpg.character에 저장) */
  private character: CharacterData = newCharacter();
  /** 레벨·능력치·장비로 계산한 전투 수치. 바뀔 때마다 recomputeStats()로 다시 만든다. */
  private derived: DerivedStats = deriveStats(1, totalStats(newCharacter().alloc));
  private characterPanel?: CharacterPanel;
  private returnToPause = false;
  private characterButton?: ActionButton;
  private characterKeys: Phaser.Input.Keyboard.Key[] = [];
  private storage?: SaveStorage;
  private arrivalFadeInMs?: number;
  private fromTitle = false;
  private resumeEastBankCrossing = false;
  /** 새 게임 첫 시작에 보여 주는 오프닝 연출. 끝나면 undefined */
  private opening?: OpeningDirector;
  /** 오프닝 동안 조이스틱 대신 쓰는 시온의 이동 방향 */
  private readonly openingInput = new Phaser.Math.Vector2();
  /** 오프닝 동안 숨겨 둔 화면 고정 UI (끝나면 다시 보인다) */
  private openingHidden: Array<Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown }> = [];
  private playOpening = false;
  /** 1장 수확제 연출(story/festival.ts)을 이번에 광장에서 보여 주는지. 연출 동안 마을 사람 배치와 권속이 다르다. */
  private playFestival = false;
  /** 지금 연출의 걷는 빠르기 (오프닝·축제가 다르다) */
  private cutsceneWalkScale = OPENING_WALK_SCALE;
  private passScenery?: EastPassScenery;
  /** 3장 메인 3 연못골: 연못·물길·수문·덩굴을 그린다(world/PondStage.ts) */
  private pondStage?: PondStage;
  /** 물풀 덩굴이가 떨어진 자리, 비 장막이 적신 땅의 얕은 물웅덩이 (밟으면 조금 느려진다) */
  private waterPuddles?: WaterPuddles;
  /** 정원지기의 기술 그림 (예고 원·물기둥·비 장막) */
  private gardenSkills?: GardenSkills;
  /** 비 장막 동안 다음 젖은 땅이 고일 때 */
  private downpourPuddleAt = 0;
  /** 정원지기가 물을 부를 때와 2페이즈에 기어 올라온 물풀 덩굴이 (정원지기가 쓰러지면 함께 흩어진다) */
  private gardenCreepers = new Set<Enemy>();
  /** 카야의 덫: 놓인 자리, 걸리기 시작하는 때(armAt), 사라지는 때. 걸린 적은 잠깐 묶인다. */
  private allyTraps: Array<{ x: number; y: number; armAt: number; until: number; bindMs: number; radiusX: number; radiusY: number; fixed?: boolean }> = [];
  private trapGraphics?: Phaser.GameObjects.Graphics;
  /** 덫이 적을 붙잡아 둔 끝 시각(게임 시계). 서브 「카야의 덫」은 묶여 있는 동안 쓰러뜨린 덩굴이만 센다. */
  private trapBoundUntil = new Map<Enemy, number>();
  /** 쓰러져도 다시 나오는 3장 단계 몬스터(덫 사냥의 덩굴이)와 그 자리 */
  private respawnFoes = new Map<Enemy, { id: string; x: number; y: number }>();
  /** 서브 「카야의 덫」의 샘터 버티기: 지금 무리, 그 무리의 적, 다음 무리가 올라올 시각 */
  private springHoldout?: { wave: number; foes: Enemy[]; nextAt?: number; done?: boolean };
  private backwoodStage?: BackwoodStage;
  // 맵에 등록된 연출(world/stages/registry.ts). 장면 재시작마다 preload에서 다시 고른다.
  private readonly stages = new StageHost(MAP_STAGES);
  private arinPotStage?: ArinPotStage;
  private ferryScenery?: FerryScenery;
  private festivalStage?: FestivalStage;
  /** 퀘스트 6 "밤의 종소리"의 종소리·안개 길 */
  private nightBellStage?: NightBellStage;
  private restStage?: RestStage;
  /** 서브 9 연 날리기 장면 (열려 있는 동안 게임은 멈추고 이 장면만 움직인다) */
  private kiteStage?: KiteStage;
  private kiteHidden: Array<Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown }> = [];
  /** 쓰러진 뒤 깨어나는 연출 (AwakenStage) */
  private awakenStage?: AwakenStage;
  private awakenOnCreate = false;
  /** 잔광과 쓰러진 횟수 (story/afterglow.ts) */
  private afterglowSave: AfterglowSave = EMPTY_AFTERGLOW_SAVE;
  /** 이 맵에 남은 잔광의 빛 */
  private afterglowGlow?: Phaser.GameObjects.Graphics;
  /** 쓰러졌을 때 사망 창에 보일 잔광 안내 */
  private afterglowNote = '';
  /** 남문을 넘는 동안 연출로 움직이고, 끝나면 그대로 첫 전투에 참여한다. */
  private festivalRaiders: Array<{ enemy: Enemy; path: readonly Point[]; startedAt: number }> = [];
  /** 잿빛 나방의 가루에 닿아 느려진 상태가 끝나는 게임 시각 */
  private slowedUntil = 0;
  /** 잿빛 반점의 사냥개에게 맞은 뒤 받는 피해가 늘어나는 동안 (게임 시계, CORROSION_MARK) */
  private corrosionMarkUntil = 0;
  private slowSpeedScale = ASH_SLOW.speedScale;
  private fogApparition?: FogApparition;
  /** 안개섬의 이야기 그림 (고치, 종, 등불 그림자, 시아의 환영) */
  private islandStage?: IslandStage;
  /** 퀘스트 14 버티기: 경고가 끝나는 시각, 진행 중인 버티기와 그 본체, 끝난 뒤 섬을 다시 여는 시각 */
  private holdoutWarningEnd?: number;
  private holdout?: MistHoldout;
  private holdoutCaster?: Enemy;
  private holdoutReloadAt?: number;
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
  /** 약초 기운: 치유소에서 치료받으면 붙는 최대 체력 보너스. 처음 맞을 때 사라진다. 0이면 없음 */
  private herb = 0;
  /** 공명 게이지(구슬 조각 수, combat/resonance.ts)와 공명이 끝나는 시각(게임 시계) */
  private resonanceCharge = 0;
  private resonanceUntil = 0;
  private carriedResonance?: number;
  private resonanceButton?: ActionButton;
  private resonanceKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 공명 중 발밑의 금빛 고리 (한 번 그려 두고 옮기기만 한다) */
  private resonanceAura?: Phaser.GameObjects.Graphics;
  /** 공격 버튼 둘레의 기술 칸 넷. 기술은 배우면 칸에 넣는다(지금은 모두 비어 있다). 키 1~4. */
  private skillButtons: ActionButton[] = [];
  private skillSlots: (SkillId | null)[] = [];
  /** 배운 기술 (저장). skillSlots는 그 칸 배치를 그대로 쓴다. */
  private learnedSkills: SkillId[] = [];
  /** 지금 연 상점 (물품 창의 구매가 이 상점의 물건만 산다) */
  private shopId: ShopId = 'merina';
  private skillKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 다른 맵으로 옮겨 가는 중(화면이 어두워지는 동안). 그동안 게임은 멈춘다. */
  private traveling = false;
  /** 막힌 출구에 닿았을 때 안내 콜아웃 중복 방지 시각 */
  private lastExitBlockCalloutAt = -Infinity;
  private nav!: NavGrid;
  /** 이 맵의 마을 사람들 */
  private npcs: Npc[] = [];
  /** 마을 사람이 목적지로 고를 수 있는 곳: 맵 출구 안은 뺀다. */
  private readonly npcCanStand = (x: number, y: number): boolean => !findExit(this.map, x, y);
  /** 말을 걸 수 있는 대상: 맵의 표지판·문과 마을 사람들 */
  private interactables: Interactable[] = [];
  /** 성능 테스트로 마을에 더 세우는 사람 수 (0 = 끔). 재시작해도 유지한다. ?stress=100으로도 켤 수 있다. */
  private stressCount = Math.max(0, Math.min(500, Number(new URLSearchParams(location.search).get('stress')) || 0));
  private perf?: PerfOverlay;
  /** 퀘스트 진행. 바뀔 때마다 기기에 저장한다(진행 상황과 따로). */
  private quests: QuestState = {};
  private defenderInjuries = new Set<NpcId>();
  private storyChoice?: StoryChoice;
  /** 이름표를 정리해 둔 모여 있는 사람들(focusCrowd) */
  private crowdFocus = new Set<Npc>();
  /** 마지막으로 대화를 넘긴 누름 (onDialoguePointer) */
  private dialogueTap?: { id: number; downTime: number };
  /** 살펴보기 자리의 표시와 소품 그림 (퀘스트가 바뀔 때마다 지우고 다시 그린다) */
  private storyMarkers: Array<Phaser.GameObjects.Text | Phaser.GameObjects.Image> = [];
  private raidEnemies = new Set<Enemy>();
  /** 2장 밤의 종소리 등 리스폰하지 않는 이야기 전용 적 */
  private storyEnemies = new Set<Enemy>();
  /** 서브 8의 물 마물 (보통 몬스터처럼 다시 솟아난다) */
  private riverAnglers: Enemy[] = [];
  /** 3장 메인 1의 단계에 따라 나오는 적 (여울 미끄럼이 무리, 버들밭 사냥개 무리) */
  private chapterThreeFoes: Enemy[] = [];
  /** 이 맵에 이미 둔 3장 단계 적의 id (같은 적을 두 번 두지 않는다) */
  private chapterThreeFoeIds = new Set<string>();
  /** 습격의 밤 그늘. Rectangle의 반투명 채우기는 Phaser 4에서 훨씬 옅게 그려져 Graphics로 그린다. */
  private chapterShade?: Phaser.GameObjects.Graphics;
  /** 마을의 가게 문 위 퀘스트 표시: 안에 있는 사람의 표시를 문 위에 보여 준다. */
  private doorMarkers: Array<{ spot: Interactable; text: Phaser.GameObjects.Text; npcs: NpcId[]; marker?: QuestMarker }> = [];
  private minimap?: Minimap;
  private questTracker?: QuestTracker;
  /** 퀘스트 창 (추적 목록을 누르거나 O) */
  private questJournal?: QuestJournal;
  private questKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 골드와 아이템. 바뀔 때마다 기기에 저장한다(진행 상황과 따로). */
  private inventory: Inventory = { gold: 0, items: {} };
  private itemPanel?: ItemPanel;
  /** 전체 지도 화면과 가 본 지역 (기기에 따로 저장) */
  private worldMap?: WorldMap;
  private exitHint?: ExitHint;
  private doorVisuals?: DoorVisuals;
  private visited = new Set<RegionId>();
  /** 지름길·숨은 구역 열림 기록 (world/gates.ts) */
  private worldGates: WorldGateState = emptyWorldGates();
  private mapKeys: Phaser.Input.Keyboard.Key[] = [];
  private potionButton?: ActionButton;
  private potionKeys: Phaser.Input.Keyboard.Key[] = [];
  /** 다음에 회복 아이템을 쓸 수 있는 시각 (게임 시계) */
  private nextUseAt = 0;
  /** 회복 물약 병: 남은 횟수와 늘어난 최대 횟수·회복량 (items/healFlask.ts) */
  private flask: FlaskState = newFlask();
  /** 물약 병을 다시 마실 수 있는 게임 시각 */
  private nextFlaskAt = 0;
  private readonly boundsScratch = new Phaser.Geom.Rectangle();
  private keys?: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private readonly input2 = new Phaser.Math.Vector2();
  private readonly scratch = new Phaser.Math.Vector2();

  constructor() {
    super('game');
  }

  init(data: SceneData = {}): void {
    this.resetState();
    // 맵: 넘겨받은 값 → (개발 빌드) 주소의 ?map= → 지금 맵 순서로 정한다.
    const explicitMap = data.map;
    const fromUrl = import.meta.env.DEV ? new URLSearchParams(location.search).get('map') : null;
    // 처음 화면에서 시작할 때는 마지막으로 쉰 곳(여관·시온의 집)에서 시작한다. 쉰 적이 없으면 시온의 집 앞.
    const rested = data.fromTitle && !explicitMap ? this.loadRestPoint() : undefined;
    if (rested) { data.map = rested.map; data.at = { ...rested.at }; }
    if (isMapId(data.map)) this.mapId = data.map;
    else if (isMapId(fromUrl)) this.mapId = fromUrl;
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
    if (data.stress !== undefined) this.stressCount = data.stress;
    this.arrival = data.at;
    this.arrivalFadeInMs = data.fadeInMs;
    data.fadeInMs = undefined;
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
    this.afterglowSave = this.loadAfterglow();
    this.quests = this.loadQuests();
    this.defenderInjuries = loadDefenderInjuries(this.storage, this.quests);
    this.saveQuests();
    this.inventory = this.loadInventory();
    this.flask = loadFlask(this.storage);
    this.claimStepFlaskCharges();
    const cooldown = this.registry.get('quick-item-cooldown');
    this.nextUseAt = typeof cooldown === 'number' && Number.isFinite(cooldown) ? Math.max(0, Math.min(USE_COOLDOWN_MS, cooldown)) : 0;
    this.worldGates = this.loadWorldGates();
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
    this.character = this.loadCharacter();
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
    // 축제 연출 대기 중(pending)에 앱을 재실행하면 마지막 휴식처 대신 바로 광장으로 진입해 수확제 연출을 이어 본다.
    if (this.fromTitle && !explicitMap && !this.previewNpcGroup && festival === 'pending'
      && shouldPlayFestival({ map: 'village', quests: this.quests, saved: festival })) {
      this.mapId = 'village';
      this.map = MAPS.village;
      this.arrival = undefined;
      this.playOpening = false;
      if (!this.visited.has(regionOf('village'))) {
        this.visited.add(regionOf('village'));
        this.saveVisited();
      }
    }
    // 나루터 마을 밤 시퀀스(night-bell / that-night) 도중 타이틀에서 재시작하면 대낮 맵이나 빈 실내 대신 밤의 나루로 복귀한다.
    if (this.fromTitle && !explicitMap && !this.previewNpcGroup && ferryNight(this.quests)) {
      this.mapId = 'ferry-village';
      this.map = MAPS['ferry-village'];
      this.arrival = { ...FERRY_NIGHT_START };
      this.playOpening = false;
      if (!this.visited.has(regionOf('ferry-village'))) {
        this.visited.add(regionOf('ferry-village'));
        this.saveVisited();
      }
    }
    // 안개섬 진행(퀘스트 13 단계 2 ~ 퀘스트 15 단계 0) 도중 타이틀 이어하기 시 섬 모래톱으로 복귀한다.
    const islandAt = this.fromTitle && !explicitMap && !this.previewNpcGroup ? islandRestart(this.quests) : undefined;
    if (islandAt) {
      this.mapId = 'mist-island';
      this.map = MAPS['mist-island'];
      this.arrival = { ...islandAt };
      this.playOpening = false;
      if (!this.visited.has(regionOf('mist-island'))) {
        this.visited.add(regionOf('mist-island'));
        this.saveVisited();
      }
    }
    // 퀘스트 완료는 먼저 저장된다. 동쪽 강변에 내리기 전에 앱을 닫았으면 마지막 도강을 다시 보여 준다.
    this.resumeEastBankCrossing = this.fromTitle && !explicitMap && !this.previewNpcGroup
      && this.quests['rising-boat']?.status === 'done' && !this.visited.has('east-bank');
    if (this.resumeEastBankCrossing) {
      this.mapId = 'ferry-village';
      this.map = MAPS['ferry-village'];
      this.arrival = { ...RIVERBANK_HERO };
      this.playOpening = false;
    }
    if (!previewGroup && !(this.mapId === 'reed-swamp' && this.previewMonsterKey)) {
      if (this.mapId === 'east-pass') {
        this.map = eastPassLadderMap(this.map, this.shortcutOpened(PASS_LADDER_KEY));
      } else if (this.mapId === 'ferry-village' || this.mapId === 'reed-swamp') {
        this.map = ferrySwampShortcutMap(this.map, this.ferryBackGateOpened(), this.shortcutOpened(SWAMP_DECK_KEY));
      } else {
        this.map = rowenShortcutMap(this.map, this.shortcutOpened(ROWEN_SHORTCUT_KEY));
      }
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

  private resetState(): void {
    this.bossAwaitingApproach = false;
    this.midBossPhaseShown = false;
    this.shopId = 'merina';
    this.upgradeCelebration = undefined;
    this.potionPracticePrepared = false;
    this.resonancePracticePrepared = false;
    this.slowedUntil = 0;
    this.corrosionMarkUntil = 0;
    this.slowSpeedScale = ASH_SLOW.speedScale;
    this.mistWeaver = undefined;
    this.fogApparition = undefined;
    this.islandStage = undefined;
    this.holdoutWarningEnd = undefined;
    this.holdout = undefined;
    this.holdoutCaster = undefined;
    this.holdoutReloadAt = undefined;
    this.enemies = [];
    this.npcs = [];
    this.interactables = [];

    this.perf = undefined;
    this.quests = {};
    this.defenderInjuries = new Set();
    this.storyChoice = undefined;
    this.crowdFocus = new Set();
    this.dialogueTap = undefined;
    this.storyMarkers = [];
    this.raidEnemies = new Set();
    this.storyEnemies = new Set();
    this.riverAnglers = [];
    this.chapterThreeFoes = [];
    this.chapterThreeFoeIds = new Set();
    this.stealth = undefined;
    this.storyProps = undefined;
    this.chapterShade = undefined;
    this.doorMarkers = [];
    // 지난 장면의 UI는 재시작 때 사라지므로 새로 만들 때까지 비워 둔다.
    this.minimap = undefined;
    this.questTracker = undefined;
    this.questJournal = undefined;
    this.questKeys = [];
    this.inventory = { gold: 0, items: {} };
    this.itemPanel = undefined;
    this.worldMap = undefined;
    this.exitHint = undefined;
    this.doorVisuals = undefined;
    this.visited = new Set();
    this.worldGates = emptyWorldGates();
    this.mapKeys = [];
    this.potionButton = undefined;
    this.potionKeys = [];
    this.nextUseAt = 0;
    this.nextFlaskAt = 0;
    this.attackKeys = [];
    this.dodgeKeys = [];
    this.keys = undefined;
    this.now = 0;
    this.lastExitBlockCalloutAt = -Infinity;
    this.attackTrace = undefined;
    this.attackLunge = undefined;
    this.nextAttackAt = 0;
    this.attackBufferedUntil = undefined;
    this.keyboardAttackPressed = false;
    this.comboStage = 0;
    this.comboExpiresAt = 0;
    this.dodgeUntil = 0;
    this.dodgeProgress = 1;
    this.dodgeReadyAt = 0;
    this.dodgeStartedAt = undefined;
    this.justDodged = false;
    this.slowMotionLeft = 0;
    this.hitStopLeft = 0;
    this.counterUntil = 0;
    this.nextGhostAt = 0;
    this.dodgeDirection.set(0, 0);
    this.input2.set(0, 0);
    this.scratch.set(0, 0);
    this.enemyRespawns = [];
    this.talkKeys = [];
    this.pauseKeys = [];
    this.progress = { level: 1, xp: 0 };
    this.stats = statsForLevel(1);
    this.character = newCharacter();
    this.derived = deriveStats(1, totalStats(this.character.alloc));
    this.characterPanel = undefined;
    this.returnToPause = false;
    this.characterButton = undefined;
    this.characterKeys = [];
    this.blockButton = undefined;
    this.blockKeys = [];
    this.keyboardBlockPressed = false;
    this.parryBufferLeft = 0;
    this.hitStopIsParry = false;
    this.parryGraceUntil = 0;
    this.parryMultiUntil = 0;
    this.parryMultiHitEnemies = new Set();
    this.blocking = false;
    this.parryStartedAt = -Infinity;
    this.parryUntil = 0;
    this.parryReadyAt = 0;
    this.parryWhiff = { count: 0, lastWhiffAt: -Infinity };
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.blockNeedsRelease = false;
    this.activePerfectWindowMs = BLOCK.perfectWindowMs;
    this.parryChain = { count: 0, lastAt: -Infinity };
    this.parryRiposteUntil = 0;
    this.moveVel = { vx: 0, vy: 0 };
    this.nextStepDustAt = 0;
    this.attackStartedAt = -Infinity;
    this.attackStageActive = 0;
    this.parrySlowOutLeft = 0;
    this.parrySlowOutScaleVal = BLOCK.slowOutScale;
    this.parrySlowOutDur = BLOCK.slowOutMs;
    this.chargeHoldStart = undefined;
    this.chargeParryReady = false;
    this.unboundUntil = 0;
    this.parryZoomElapsed = -1;
    this.parryZoomPeak = 1;
    this.parryZoomInMs = BLOCK.zoomInMs;
    this.parryZoomOutMs = BLOCK.zoomOutMs;
    this.hitCombo = { count: 0, lastAt: -Infinity };
    this.counterTarget = undefined;
    this.guardPoseUntil = 0;
    this.guardDeflectUntil = 0;
    this.lastMoveGait = 'walk';
    this.internalDamage = 0;
    this.internalHealAt = 0;
    this.internalHealCarry = 0;
    this.shield = undefined;
    this.playerRespawnAt = undefined;
    this.deathMessage = undefined;
    this.damageLog = emptyDamageLog();
    this.deathPanel = undefined;
    this.bossHud = undefined;
    this.boss = undefined;
    this.bossWarningEnd = undefined;
    this.pendingBoss = undefined;
    this.bossRoarUntil = 0;
    this.arena = undefined;
    this.arenaClosed = false;
    this.arenaFadeAt = undefined;
    this.arenaOpenedAt = 0;
    this.baseWalkArea = undefined;
    this.awayNpcs = new Set();
    this.leavingNpcs = new Map();
    this.companion = undefined;
    this.companionDownAt = undefined;
    this.companionFocus = undefined;
    this.arenaRing = undefined;
    this.occluderCache = undefined;
    this.guideCard = undefined;
    this.rangeGuide = undefined;
    this.seenLessons = new Set();
    this.traveling = false;
    this.arrival = undefined;
    this.carriedHp = undefined;
    this.carriedHerb = undefined;
    this.herb = 0;
    this.opening = undefined;
    this.openingInput.set(0, 0);
    this.openingHidden = [];
    this.playOpening = false;
    this.playFestival = false;
    this.cutsceneWalkScale = OPENING_WALK_SCALE;
    this.festivalStage = undefined;
    this.nightBellStage = undefined;
    this.restStage = undefined;
    this.kiteStage = undefined;
    this.kiteHidden = [];
    this.awakenStage = undefined;
    this.afterglowGlow = undefined;
    this.afterglowNote = '';
    this.passScenery = undefined;
    this.ferryScenery = undefined;
    this.pondStage = undefined;
    this.waterPuddles = undefined;
    this.gardenSkills = undefined;
    this.downpourPuddleAt = 0;
    this.gardenCreepers = new Set();
    this.allyTraps = [];
    this.trapGraphics = undefined;
    this.trapBoundUntil = new Map();
    this.respawnFoes = new Map();
    this.springHoldout = undefined;
    this.backwoodStage = undefined;
    this.arinPotStage = undefined;
    this.festivalRaiders = [];
    this.carriedResonance = undefined;
    this.resonanceCharge = 0;
    this.resonanceUntil = 0;
    this.absorb = NO_ABSORB;
    this.allyPools = [];
    this.reflectedShots = [];
    this.reflectedGraphics = undefined;
    this.allyShots = [];
    this.allyShotGraphics = undefined;
    this.blessUntil = 0;
    this.blessGround = undefined;
    this.absorbGround = undefined;
    this.absorbGlow = undefined;
    this.resonanceButton = undefined;
    this.resonanceKeys = [];
    this.resonanceAura = undefined;
    this.skillButtons = [];
    this.skillSlots = Array<SkillId | null>(SKILL_SLOT_COUNT).fill(null);
    this.learnedSkills = [];
    this.skillKeys = [];
  }

  preload(): void {
    this.stages.choose(this.mapId, this.quests);
    this.stages.preload(this, this.quests, this.mapId);
    preloadHeroSprite(this);
    preloadRestArt(this, this.mapId);
    if (this.playFestival) {
      preloadFestival(this);
      preloadNpcStoryActions(this, 'sia', false, new Set([SIA_UNLIT_LANTERN]));
    }
    preloadIcons(this);
    // 습격 중에는 이 맵에 나올 모든 무리의 그림을 미리 읽는다(대화 뒤 다음 무리가 바로 나타난다).
    // 퀘스트 9의 밤에는 발자국을 따라가다 안개 환영이 나타나므로 미리 읽어 둔다.
    const trailPhantoms = this.mapId === 'ferry-village' && thatNightStep(this.quests) !== undefined ? [{ key: 'mist-phantom' as const, x: 0, y: 0 }] : [];
    preloadMonsters(this, [...this.map.enemies, ...this.duskSpawns(), ...ferryNightSpawns(this.quests, this.mapId), ...riverAnglerPreload(this.quests, this.mapId), ...chapterThreeSpawnsAnyStep(this.mapId), ...trailPhantoms, ...raidSpawnsAnyStep(this.quests, this.mapId), ...this.previewMonsters()]);
    if (this.previewMistWeaver || holdoutActive(this.quests, this.mapId)) {
      preloadMistWeaverEffects(this);
      preloadMistWeaverClones(this);
      preloadFogEncounter(this);
    }
    if (holdoutActive(this.quests, this.mapId)) preloadMonsters(this, [{ key: 'mist-weaver' }]);
    // 안개섬: 소품·고치·종·구출 그림. 나루에서는 배로 건너는 장면의 노 젓는 그림.
    if (this.mapId === 'mist-island') preloadIslandStage(this);
    else if (this.mapId === 'ferry-village' && (mistIslandStep(this.quests) !== undefined || risingBoatStep(this.quests) !== undefined)) preloadMistIsland(this);
    if (this.mapId === 'ferry-village' && (this.resumeEastBankCrossing || risingBoatStep(this.quests) !== undefined)) preloadEastBankCrossing(this);
    if (this.mapId === 'village-north' && chapterPhase(this.quests) === 'raid') {
      if (!this.textures.exists('alley-broken-lantern')) this.load.image('alley-broken-lantern', brokenLanternUrl);
      if (!this.textures.exists('alley-sia-ribbon')) this.load.image('alley-sia-ribbon', siaRibbonUrl);
    }
    preloadVillage(this, this.map);
    const preview = this.previewNpcGroup;
    preloadNpcs(this, [...NPCS, FERN, ...this.map.npcs, ...GUARDS, ...chapterTwoPreviewNpcs({ x: 0, y: 0 }),
      ...(this.mapId === 'ferry-village' || this.mapId === 'reed-swamp' || this.mapId.startsWith('in-ferry-') || this.mapId === 'mist-island' ? FERRY_PEOPLE : []),
      ...(this.mapId === 'river-road' ? RIVER_ROAD_PILGRIM_ART : []),
      // 연못골: 단계마다 바뀌는 사람들과 함께 싸우는 카야(동료 그림)
      ...(this.mapId === 'pond-village' ? [...POND_ART, companionNpcDef('kaya', { x: 0, y: 0 })] : []),
      ...(this.mapId === 'pond-backwood' ? [companionNpcDef('kaya', { x: 0, y: 0 })] : []),
      ...chapterTwoNpcs(this.quests, this.mapId), ...this.islandActionNpcs()], !!preview);
    if (isFerryArtPreview(preview)) preloadFerryArtPreview(this, preview);
    preloadStorySpotArt(this, this.mapId);
    if (this.mapId === 'south-field') preloadChapterOneSpotArt(this);
    if (this.mapId === 'ferry-village') preloadKiteStage(this);
    preloadBronzeArt(this, this.mapId);
    if (swampMawActive(this.quests, this.mapId)) preloadMonsterArt(this, 'mud-maw');
    if (this.mapId === 'in-ferry-morgan-warehouse') {
      preloadNpcs(this, WAREHOUSE_WORKERS.map((look, i) => ({ ...look, id: `guard-warehouse-${i}` as NpcId, x: 0, y: 0 })));
    }
    if (fernCartVisible(this.quests, this.mapId)) {
      this.load.image('fern-cart-damaged', fernCartDamagedUrl);
      this.load.image('fern-cart-repaired', fernCartRepairedUrl);
    }
    preloadDialogue(this);
    preloadItemIcons(this);
  }

  create(): void {
    createPlaceholderArt(this);
    registerBronzeArt(this);
    this.walkArea = buildMap(this, this.map);
    if (this.mapId === 'east-pass') this.passScenery = new EastPassScenery(this);
    // 3장 메인 3: 순례자 길의 흙길, 연못골의 연못·물길·수문·사당과 물웅덩이·정원지기의 기술
    if (this.mapId === 'pilgrim-road') drawPilgrimPath(this, 'pilgrim-road');
    if (this.mapId === 'pond-village') {
      drawPilgrimPath(this, 'pond-village');
      this.pondStage = new PondStage(this);
      this.waterPuddles = new WaterPuddles(this);
      this.gardenSkills = new GardenSkills(this);
    }
    // 3장 서브: 연못골 뒷숲의 샘터와 물꼬, 도나의 집 앞 아린의 화분
    if (this.mapId === 'pond-backwood') {
      this.backwoodStage = new BackwoodStage(this);
      this.waterPuddles = new WaterPuddles(this);
    }
    if (this.mapId === 'willow-village') this.arinPotStage = new ArinPotStage(this);
    if (this.mapId === 'ferry-village' && this.quests['mist-weaver']?.status !== 'done') this.ferryScenery = new FerryScenery(this);
    // 종소리의 밤, 여관 주인이 물가에 닿은 뒤에는 강 위에 안개 길이 깔려 있다.
    if (this.mapId === 'ferry-village' && ferryNightStep(this.quests) === 2) this.nightBellStage = new NightBellStage(this, { fogPath: true });
    this.placeFernCart();
    this.rebuildNavigation();
    this.bossHud = new BossHud(this);
    this.buildCharacters();
    // 퀘스트 11: 낮의 모르간 창고에는 일꾼 둘이 고개를 돌려 가며 지킨다.
    if (warehouseStealth(this.quests, this.mapId)) {
      this.stealth = new StealthStage(this, WAREHOUSE_SENTRIES, WAREHOUSE_WORKERS, mapObstacles(this.map));
      for (const s of WAREHOUSE_SENTRIES) this.walkArea.obstacles.push({ x: s.x, y: s.y, rx: 32, ry: 20 });
      this.rebuildNavigation();
    }
    this.drawStoryProps();
    if (this.mapId === 'mist-island') {
      this.islandStage = new IslandStage(this, this.quests);
      if (cocoonsOnIsland(this.quests)) {
        this.walkArea.obstacles.push(...COCOON_BODIES);
        this.rebuildNavigation();
      }
    }
    this.stages.create(this.stageContext());
    const preview = this.previewNpcGroup;
    if (isFerryArtPreview(preview)) drawFerryArtPreview(this, preview, this.map.spawn);
    this.effects = new CombatEffects(this);
    this.impacts = new ImpactEffects(this);
    this.absorbGround = this.add.graphics().setDepth(-48);
    this.absorbGlow = this.add.graphics();
    this.placeAfterglowGlow();
    this.reflectedGraphics = this.add.graphics().setDepth(9000);
    this.allyShotGraphics = this.add.graphics().setDepth(9000);
    this.trapGraphics = this.add.graphics().setDepth(-46);
    this.blessGround = this.add.graphics().setDepth(-47);
    this.buildUi();
    this.damageNumbers = new DamageNumbers(this);
    this.progressEffects = new ProgressEffects(this);
    this.upgradeCelebration = new UpgradeCelebration(this, () => {
      if (this.menuOpen()) this.clearHoldInputs();
      else this.onResume();
    });
    this.dialogue = new DialogueBox(this);
    this.storyChoice = new StoryChoice(this, () => this.onResume());
    this.deathPanel = new DeathPanel(this);
    this.guideCard = new GuideCard(this);
    this.rangeGuide = new RangeGuide(this);
    try { this.seenLessons = parseSeenLessons(this.storage?.getItem(GUIDE_SAVE_KEY) ?? null); } catch { this.seenLessons = new Set(); }
    this.loadCompanion();
    this.loadSkills();
    this.spawnCompanion();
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
    this.buildPause();
    this.minimap = new Minimap(this, this.map);
    this.questTracker = new QuestTracker(this, () => this.openQuestJournal());
    this.questJournal = new QuestJournal(this, () => this.onResume());
    this.questKeys = this.input.keyboard ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.O)] : [];
    registerItemIcons(this);
    // 회복 물약 병 버튼 (키 Q): 등록 없이 늘 물약 병이다. 글자는 남은 횟수.
    this.potionButton = new ActionButton(this, { x: 0, y: 0, radius: BUTTON_RADIUS.item, label: '', color: 0x3e2221, fontSize: 18, icon: { texture: ITEM_ICON_TEXTURE, frame: 'potion' }, cooldown: true, ignore: this.ignoreCombatPress });
    this.potionButton.setSizeScale(sizeScale(this.settings.buttonSize));
    this.potionKeys = this.input.keyboard ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q)] : [];
    this.skillButtons = this.skillSlots.map(() => new ActionButton(this, { x: 0, y: 0, radius: BUTTON_RADIUS.skill, label: '', color: 0x2a3140, fontSize: 13, cooldown: true, ignore: this.ignoreCombatPress }));
    for (const button of this.skillButtons) button.setSizeScale(sizeScale(this.settings.buttonSize));
    const digits = [Phaser.Input.Keyboard.KeyCodes.ONE, Phaser.Input.Keyboard.KeyCodes.TWO, Phaser.Input.Keyboard.KeyCodes.THREE,
      Phaser.Input.Keyboard.KeyCodes.FOUR];
    this.skillKeys = this.input.keyboard ? digits.slice(0, SKILL_SLOT_COUNT).map(code => this.input.keyboard!.addKey(code)) : [];
    this.refreshSkillButtons();
    this.itemPanel = new ItemPanel(this, (action) => this.onItemAction(action), () => this.onResume());
    this.characterPanel = new CharacterPanel(this, {
      allocate: (stat) => this.allocateStat(stat),
      enhance: (slot) => this.enhanceGearSlot(slot),
      promote: (slot) => this.promoteGearSlot(slot),
      equip: (id, slot) => this.changeGear(equip(this.character.gear, id, slot), `${GEAR[id].name} 장착`),
      unequip: (slot) => this.changeGear(unequip(this.character.gear, slot), `${SLOT_INFO[slot].name} 장신구 해제`),
      use: (id) => this.onItemAction({ type: 'use', id }),
      buy: (id) => this.tradeGear(id, 'buy'),
      sell: (id) => this.tradeGear(id, 'sell'),
      close: () => {
        if (this.returnToPause) {
          this.returnToPause = false;
          this.openPause();
        } else this.onResume();
      },
    });
    // 공명 버튼: 물약 칸 위(자리는 layout). 키 F.
    this.resonanceButton = new ActionButton(this, {
      x: 0, y: 0, radius: BUTTON_RADIUS.resonance, label: '공명', icon: actionIcon('resonance'), color: 0x6a4a12, fontSize: 22, cooldown: true, ignore: this.ignoreCombatPress,
    });
    this.resonanceButton.setSizeScale(sizeScale(this.settings.buttonSize));
    this.resonanceKeys = this.input.keyboard ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F)] : [];
    this.resonanceAura = this.add.graphics().setVisible(false);
    this.resonanceAura.lineStyle(5, 0xffd76a, 0.9).strokeEllipse(0, 0, 150, 150 * VERTICAL_SPEED_RATIO);
    this.resonanceAura.lineStyle(12, 0xffd76a, 0.25).strokeEllipse(0, 0, 166, 166 * VERTICAL_SPEED_RATIO);
    // 캐릭터 창 버튼(일시정지 버튼 아래). I: 아이템, C: 상태
    this.characterButton = new ActionButton(this, { x: 0, y: 0, radius: 30, label: '정보', color: 0x2a2018, fontSize: 17 });
    this.characterKeys = this.input.keyboard
      ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C), this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.I)] : [];
    this.worldMap = new WorldMap(this, this.map, () => this.onResume());
    this.exitHint = new ExitHint(this, this.map, (door) => {
      if (this.traveling || this.menuOpen() || this.opening || !this.player?.alive) return;
      this.enterDoor(door);
    });
    this.minimap.onTap(() => this.openWorldMap());
    this.mapKeys = this.input.keyboard ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M)] : [];
    this.refreshInventory();
    this.refreshQuests();
    this.layout();
    if (this.stressCount > 0) this.perf = new PerfOverlay(this, () => this.npcs.length);

    this.setCameraBounds();
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y);
    if (this.fromTitle) this.cameras.main.fadeIn(TITLE_FADE_MS, 0, 0, 0);
    else if (this.arrival) this.cameras.main.fadeIn(this.arrivalFadeInMs ?? TRAVEL_FADE_MS, 0, 0, 0);
    if (this.playOpening) this.startOpening();
    else if (this.playFestival) this.startFestival();
    else if (this.awakenOnCreate) this.startAwaken();
    else if (this.resumeEastBankCrossing) {
      if (!this.companionId) this.setCompanion('joan');
      this.startEastBankCrossing();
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
      void this.backButtonListener?.then((listener) => listener.remove()).catch(() => undefined);
      this.backButtonListener = undefined;
      this.registry.set('quick-item-cooldown', Math.max(0, this.nextUseAt - this.now));
      this.stages.destroy();
      this.resetState();
    });
    this.layout();

    if (new URLSearchParams(location.search).has('debug')) this.drawDebug();
  }

  update(_time: number, delta: number): void {
    this.perf?.update(delta);
    // 히트스톱이나 일시정지로 게임 시계가 멈추면 불꽃도 그 자리에 멈춘다.
    this.impacts?.update(this.now, delta);
    if (this.player) {
      this.minimap?.update(delta, this.player, this.collectMinimap);
      const exitHidden = !this.player.alive || this.menuOpen() || !!this.opening;
      const activeDoor = exitHidden ? undefined : this.findDoorTarget();
      this.exitHint?.update(this.player, exitHidden, (exit) => this.exitBlockReason(exit), activeDoor);
      this.doorVisuals?.updateFloor(this.now, activeDoor?.enter
        ? { x: activeDoor.x, y: activeDoor.y, leaving: !activeDoor.enter.to.startsWith('in-') }
        : undefined);
    }
    this.setQuickButtonsVisible(!!this.player?.alive && !this.menuOpen() && !this.opening);
    this.updateGuideHighlight();
    // 게임 안의 모든 시간 계산은 이 시계 하나만 쓴다.
    // 프레임이 끊겨도 이동 거리와 타이밍이 서로 어긋나지 않게 하기 위해서다.
    const step = Math.min(delta, 50);
    // A rest shot owns the render clock while the game and inputs are frozen.
    if (this.restStage) {
      this.restStage.update(step);
      return;
    }
    if (this.awakenStage) {
      this.awakenStage.update(step);
      return;
    }
    if (this.kiteStage) {
      if (this.pauseKeys.some(key => Phaser.Input.Keyboard.JustDown(key))) this.onBackButton();
      if (this.pauseMenu.isOpen) return;
      frameRate.fps = PLAY_FPS;
      this.kiteStage.update(step, this.attackKeys.some(key => key.isDown));
      return;
    }
    if (this.traveling) return;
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
    if (this.upgradeCelebration?.isOpen) {
      let confirm = escape || this.talkPressed();
      for (const key of this.attackKeys) if (Phaser.Input.Keyboard.JustDown(key)) confirm = true;
      if (confirm) this.upgradeCelebration.confirm();
      return;
    }
    // 전투 가이드 창과 범위 보기: 화면을 새로 누르거나(키보드는 Enter·E) 해야만 넘어간다.
    // 공격·회피 키나 Esc로는 넘기지 않는다: 싸우던 손이 안내를 못 보고 넘기지 않게. 그동안 게임은 멈춰 있다.
    if (this.guideCard?.isOpen) {
      this.guideCard.update(this.time.now);
      if (this.talkPressed()) this.guideCard.confirm();
      this.clearHoldInputs();
      return;
    }
    if (this.rangeGuide?.isOpen) {
      this.rangeGuide.update(this.time.now);
      if (this.talkPressed()) this.rangeGuide.confirm();
      this.clearHoldInputs();
      return;
    }
    // 쓰러진 뒤의 창: 확인(Enter·Space·E·J·Esc)을 누를 때까지 게임은 멈춰 있다.
    if (this.deathPanel?.isOpen) {
      let confirm = escape || this.talkPressed();
      for (const key of this.attackKeys) if (Phaser.Input.Keyboard.JustDown(key)) confirm = true;
      if (confirm) this.deathPanel.confirm();
      return;
    }
    if (this.storyChoice?.isOpen) {
      if (escape) this.storyChoice.cancel();
      else if (this.talkKeys.some(key => key.keyCode === Phaser.Input.Keyboard.KeyCodes.ENTER && Phaser.Input.Keyboard.JustDown(key))) this.storyChoice.accept();
      return;
    }
    if (this.pauseMenu.isOpen) {
      if (escape) this.pauseMenu.back();
      return;
    }
    // 가방·잡화점이 열려 있으면 게임 시계를 멈춘다. Esc로 닫는다.
    if (this.itemPanel?.isOpen) {
      if (escape) this.itemPanel.close();
      return;
    }
    // C/I는 정보 탭으로 이동하고, 같은 키나 Esc는 이전 화면으로 돌아간다.
    const characterKey = this.characterKeys.find(key => Phaser.Input.Keyboard.JustDown(key));
    const shortcut = characterKey?.keyCode === Phaser.Input.Keyboard.KeyCodes.I ? 'items' : 'status';
    if (this.characterPanel?.isOpen) {
      if (escape) this.characterPanel.close();
      else if (characterKey) this.characterPanel.shortcut(shortcut);
      return;
    }
    // 대화 중에는 게임 시계를 멈춘다. 일시정지·메뉴 버튼/Esc가 대화 위로 겹치지 않도록 먼저 처리한다.
    if (this.dialogue.isOpen) {
      this.pauseButton.consumePress();
      this.characterButton?.consumePress();
      this.dialogue.update(step);
      // 대화 키(E·Enter)와 공격 키(Space·J) 모두 넘기기로 쓴다.
      let advance = this.talkPressed();
      for (const key of this.attackKeys) {
        if (Phaser.Input.Keyboard.JustDown(key)) advance = true;
      }
      if (advance) this.dialogue.advance();
      return;
    }
    if (this.characterButton?.consumePress()) this.openCharacterPanel('status');
    else if (characterKey) this.openCharacterPanel(shortcut);
    if (this.characterPanel?.isOpen) return;
    // 전체 지도도 열려 있으면 게임 시계를 멈춘다. Esc나 M으로 닫는다.
    let mapKey = false;
    for (const key of this.mapKeys) if (Phaser.Input.Keyboard.JustDown(key)) mapKey = true;
    if (this.worldMap?.isOpen) {
      this.worldMap.update(this.time.now);
      if (escape || mapKey) this.worldMap.close();
      return;
    }
    if (mapKey) {
      this.openWorldMap();
      return;
    }
    // 퀘스트 창도 열려 있으면 게임 시계를 멈춘다. Esc는 상세 → 목록 → 닫기, O는 닫기.
    let questKey = false;
    for (const key of this.questKeys) if (Phaser.Input.Keyboard.JustDown(key)) questKey = true;
    if (this.questJournal?.isOpen) {
      if (questKey) this.questJournal.close();
      else if (escape) this.questJournal.back();
      return;
    }
    if (questKey) {
      this.openQuestJournal();
      return;
    }
    if (this.pauseButton.consumePress() || escape) {
      this.openPause();
      return;
    }

    // 수련 연습이 막 시작됐으면 시스템 안내 창을 한 번 띄운다.
    if (this.showLessonIfNew()) return;

    // 패링·공격·처치 카메라 줌 펀치는 실제 시간으로 움직여 히트스톱 순간에도 즉각 반응한다.
    if (this.parryZoomElapsed >= 0) {
      this.parryZoomElapsed += step;
      if (this.parryZoomElapsed >= this.parryZoomInMs + this.parryZoomOutMs) {
        this.parryZoomElapsed = -1;
        this.parryZoomPeak = 1;
        this.cameras.main.setZoom(1);
      } else {
        this.cameras.main.setZoom(parryZoom(this.parryZoomElapsed, this.parryZoomPeak, this.parryZoomInMs, this.parryZoomOutMs));
      }
    }

    // 타격 순간에는 게임 시간을 아주 잠깐 멈추고(히트스톱), 저스트 회피·정밀 패링 뒤에는 느리게 흘린다.
    // 적·플레이어·주인공 그림·타이머가 모두 이 시간을 따르므로 서로 어긋나지 않는다.
    const queuedBlockPress = !this.opening && !this.traveling && !this.menuOpen() && this.player.alive
      && ((this.blockButton?.hasPendingPress ?? false) || this.keyboardBlockPressed);
    if (queuedBlockPress) {
      this.parryBufferLeft = BLOCK.parryBufferMs;
      // 직전 패링 직후(쿨타임 초기화 상태)에 새 막기 입력이 들어오면 남은 패링 히트스톱을 즉시 풀어 ms 단위 연속 패링에 바로 반응한다.
      if (this.hitStopLeft > 0 && this.hitStopIsParry && this.now >= this.parryReadyAt) {
        this.hitStopLeft = 0;
        this.hitStopIsParry = false;
      }
    } else if (this.parryBufferLeft > 0) {
      this.parryBufferLeft = Math.max(0, this.parryBufferLeft - step);
    }
    const slow = slowMotionScale(this.slowMotionLeft, JUST_DODGE.slowScale, JUST_DODGE.rampMs);
    this.hud.setSlowMotion((1 - slow) / (1 - JUST_DODGE.slowScale));
    const wasHitStop = this.hitStopLeft > 0;
    const gameStep = step * gameTimeScale(
      this.hitStopLeft,
      this.slowMotionLeft,
      this.parrySlowOutLeft,
      this.parrySlowOutScaleVal,
      this.parrySlowOutDur,
    );
    this.slowMotionLeft = Math.max(0, this.slowMotionLeft - step);
    this.hitStopLeft = Math.max(0, this.hitStopLeft - step);
    if (this.hitStopLeft === 0) this.hitStopIsParry = false;
    // 패링 슬로우아웃은 히트스톱이 풀린 직후부터 카운트해 여운을 남긴다.
    if (!wasHitStop) this.parrySlowOutLeft = Math.max(0, this.parrySlowOutLeft - step);
    // 멈춘 동안에는 아무것도 진행하지 않는다. 눌린 입력은 그대로 남아 있다가 다음 프레임에 처리된다.
    if (gameStep === 0) return;

    if (this.player.sprite instanceof HeroSprite) this.player.sprite.advance(gameStep);

    this.now += gameStep;
    const time = this.now;
    const dt = gameStep / 1000;

    this.effects.update(time);
    this.opening?.update(time);
    this.festivalStage?.update(time);
    this.nightBellStage?.update(time);
    this.fogApparition?.update(time);
    this.islandStage?.update(time, { x: this.player.x, y: this.player.y, facing: this.player.facing }, this.holdout?.shadowBodies);
    this.passScenery?.update(time, this.player);
    this.ferryScenery?.update(time);
    this.pondStage?.update(time);
    this.stages.update(time, dt);
    this.updatePond(time);
    this.updateSpringHoldout(time);
    this.updateFestivalRaiders(time, gameStep);
    this.updateRespawns(time);
    this.updateBoss(time, dt);
    this.updateAfterglow(time);
    this.updateAttackLunge(time);
    this.updateInteraction(time);
    if (this.traveling || this.menuOpen()) return;
    // 보스가 포효하는 동안에는 주인공도 멈춰 선다.
    if (time < this.bossRoarUntil) {
      this.player.setMotion(false);
      this.clearAttackInput();
      this.keyboardBlockPressed = false;
      this.parryBufferLeft = 0;
      this.blockButton?.consumePress();
    } else {
      this.updatePlayer(time, dt);
      this.drawShield(time);
      if (this.checkExit()) return;
      this.updateStealth(time, dt);
      this.updateMistWeaver(time);
      this.updateHoldout(time);
      this.updateAttackTrace(time);
    }
    this.updateNpcCombat(time, dt);
    this.updateCompanion(time, dt);
    this.updateAllyShots(time);
    this.updateAllyTraps(time);
    this.drawBlessings();
    this.nav.setTarget(this.player.x, this.player.y);
    for (const enemy of this.enemies) {
      const defender = this.defenderTarget(enemy);
      enemy.update(time, dt, this.player, this.walkArea, this.nav, this.onEnemyStrike, this.onBossHazard,
        defender ? { x: defender.x, y: defender.y, alive: defender.canFight } : undefined, this.onEnemyGlint);
      if (enemy.takeSwingCue() && enemy.character.alive) this.onEnemySwing(enemy);
      if (enemy.kind !== 'river-fish-hunter') this.applyKnockback(enemy.character, dt);
    }
    this.separateEnemies(dt);
    for (const npc of this.npcs) {
      if (!this.awayNpcs.has(npc) && !this.mistThreads?.holds(npc)) {
        npc.update(time, dt, this.player, this.walkArea, this.npcCanStand);
      }
    }
    this.finishLeavingNpcs();
    for (const door of this.doorMarkers) if (door.marker) door.text.setY(door.spot.y - 150 - Math.abs(Math.sin(time / 320)) * 8);
    this.applyKnockback(this.player, dt);
    this.updateReflectedShots(time, dt);
    this.updateAbsorb(time);
    this.updateInternalHeal(time, dt);
    if (this.hitCombo.count > 0 && !isHitComboActive(this.hitCombo, time)) this.resetHitCombo();
    this.damageNumbers.update(gameStep);
    this.updatePotion(time);
    this.updateSkill(time, gameStep);
    this.updateResonance(time);
    this.updateCombatCooldowns(time);
  }

  /** 습격 때만 전투에 참여한다. 평소 NPC 순찰과 축제 연출은 기존 제어를 유지한다. */
  private updateNpcCombat(time: number, dt: number): void {
    const targets = this.enemies.map((enemy, id) => ({ id, x: enemy.character.x, y: enemy.character.y,
      alive: enemy.character.alive && !enemy.untouchable, attacking: enemy.state === 'windup' }));
    for (const npc of this.npcs) {
      if (this.awayNpcs.has(npc) || this.mistThreads?.holds(npc)) continue;
      this.syncDefenderRecovery(npc);
      npc.updateCombat(time, dt, targets, this.walkArea, this.npcCanStand, this.allyActs(npc, time), this.combatAllies());
    }
  }

  /**
   * 아군 한 사람의 싸움 처리: 근접 일격, 화살, 축복. damageFor가 있으면 일격·화살 피해를 그것으로 바꾼다(동료).
   * 동료 피해는 주인공 피해에서 오므로, 축복 배율은 여기서 한 번만 곱한다(Npc는 프로필 피해에만 곱한다).
   */
  private allyActs(npc: Npc, time: number, damageFor?: (enemy: Enemy) => number): NpcCombatActs {
    const damageOf = (enemy: Enemy, base: number): number => {
      const given = damageFor?.(enemy);
      return given === undefined ? base : given * blessDamageScale(npc.blessed(time));
    };
    return {
      strike: (id, damage) => {
        const enemy = this.enemies[id];
        if (enemy) this.allyStrike(npc, enemy, damageOf(enemy, damage), time);
      },
      // 연사(카야)는 화살마다 delayMs씩 늦게 시위를 떠난다. 떠나기 전에는 그리지 않는다(updateAllyShots).
      shoot: (id, damage, travelMs, delayMs = 0) => {
        const enemy = this.enemies[id];
        if (!enemy) return;
        const startAt = time + delayMs;
        this.allyShots.push({ npc, enemy, fromX: npc.x, fromY: npc.y, startAt, arriveAt: startAt + travelMs, damage: damageOf(enemy, damage) });
      },
      bless: (allyId) => this.allyBless(allyId),
      trap: (x, y) => this.placeAllyTrap(npc, x, y, time),
    };
  }

  /** 카야의 덫: 적의 발밑에 놓는다. armMs 뒤부터 lifeMs 동안, 처음 밟은 보통 적 하나를 bindMs 묶는다(보스는 묶지 않는다). */
  private placeAllyTrap(npc: Npc, x: number, y: number, time: number): void {
    const skin = npc.def.skin ?? npcSkin(npc.def);
    const rules = isFighterSkin(skin) ? fighterSkills(skin).trap : undefined;
    if (!rules) return;
    // 카야가 싸우며 놓는 덫은 셋까지(밭고랑에 놓아 둔 덫 자리는 세지 않는다).
    const placed = this.allyTraps.filter(t => !t.fixed);
    if (placed.length >= 3) this.allyTraps = this.allyTraps.filter(t => t !== placed[0]);
    this.allyTraps.push({ x, y, armAt: time + rules.armMs, until: time + rules.armMs + rules.lifeMs,
      bindMs: rules.bindMs, radiusX: rules.radiusX, radiusY: rules.radiusY });
  }

  /** 덫: 걸린 적을 묶고 사라진다. 놓인 동안 바닥에 나무 테와 덩굴 올가미를 그린다. */
  private updateAllyTraps(time: number): void {
    const g = this.trapGraphics;
    g?.clear();
    if (!this.allyTraps.length) return;
    this.allyTraps = this.allyTraps.filter((trap) => {
      if (time >= trap.until) return false;
      const armed = time >= trap.armAt;
      if (armed) {
        const caught = this.enemies.find(e => e.character.alive && !e.boss && !e.midBoss && !e.untouchable
          && insideTrap(trap, trap, e.character.x, e.character.y));
        if (caught) {
          const c = caught.character;
          caught.interrupt(time, trap.bindMs);
          this.trapBoundUntil.set(caught, time + trap.bindMs);
          c.knockback.set(0, 0);
          c.flash(0xd8f0b0);
          this.progressEffects.showPopup(c.x, c.y - 150, '덫에 걸렸다', '#d8f0b0');
          this.impacts.dust(c.x, c.y, 6, time, 60);
          // 밭고랑의 덫 자리(서브 「카야의 덫」)는 사라지지 않고 잠시 뒤 다시 놓인다.
          if (!trap.fixed) return false;
          trap.armAt = time + SNARE_REARM_MS;
          return true;
        }
      }
      if (g) {
        const a = armed ? 0.9 : 0.45;
        g.lineStyle(4, 0x7a5a36, a).strokeEllipse(trap.x, trap.y, trap.radiusX * 2, trap.radiusY * 2);
        g.lineStyle(2, 0x5f8a3a, a).strokeEllipse(trap.x, trap.y, trap.radiusX * 1.3, trap.radiusY * 1.3);
        for (let i = 0; i < 6; i++) {
          const angle = i / 6 * Math.PI * 2;
          g.lineBetween(trap.x + Math.cos(angle) * trap.radiusX * 0.65, trap.y + Math.sin(angle) * trap.radiusY * 0.65,
            trap.x + Math.cos(angle) * trap.radiusX, trap.y + Math.sin(angle) * trap.radiusY);
        }
      }
      return true;
    });
    // 덫에 묶인 적의 발밑에 덩굴 올가미를 그린다(묶여 있는 동안).
    if (g) {
      for (const [enemy, until] of this.trapBoundUntil) {
        if (until <= time || !enemy.character.alive) { this.trapBoundUntil.delete(enemy); continue; }
        const c = enemy.character;
        g.lineStyle(4, 0x5f8a3a, 0.85).strokeEllipse(c.x, c.y, 70, 26);
        g.lineStyle(2, 0xd8f0b0, 0.7).strokeEllipse(c.x, c.y, 50, 18);
      }
    }
  }

  /**
   * 보조 유형이 축복할 아군 목록. id 0은 주인공, 1부터는 싸우는 아군(수비대·동료) 순서.
   * allyBless가 같은 순서로 찾는다.
   */
  private combatAllyNpcs(): Npc[] {
    return [...this.npcs.filter(n => n.canFight && !this.awayNpcs.has(n)), ...this.companionFighters()];
  }

  private combatAllies(): NpcCombatAlly[] {
    const p = this.player;
    return [
      { id: 0, x: p.x, y: p.y, alive: p.alive, blessed: this.heroBlessed },
      ...this.combatAllyNpcs().map((n, i) => ({ id: i + 1, x: n.x, y: n.y, alive: n.canFight, blessed: n.blessed(this.now) })),
    ];
  }

  /** 주인공이 보조 유형의 축복을 받고 있는지 (주는 피해 +10%, 받는 피해 -10%) */
  private get heroBlessed(): boolean { return this.now < this.blessUntil; }

  /** 보조 유형의 기도가 끝났다: 그 아군에게 잠깐 축복을 건다(체력은 채우지 않는다). */
  private allyBless(allyId: number): void {
    if (allyId === 0) {
      const p = this.player;
      if (!p.alive) return;
      this.blessUntil = this.now + BLESS_DURATION_MS;
      this.progressEffects.showPopup(p.x, p.y - 200, '축복', '#cfe9a0');
      return;
    }
    const npc = this.combatAllyNpcs()[allyId - 1];
    if (!npc) return;
    npc.receiveBlessing(this.now);
    this.progressEffects.showPopup(npc.x, npc.y - 180, '축복', '#cfe9a0');
  }

  /** 축복을 받은 사람 발밑에 옅은 연둣빛 고리를 그린다(게임 시계로 깜박인다). */
  private drawBlessings(): void {
    const g = this.blessGround;
    if (!g) return;
    g.clear();
    const ring = (x: number, y: number, size: number): void => {
      const pulse = 0.7 + 0.2 * Math.sin(this.now / 220);
      g.fillStyle(0xe4f5a8, 0.16 * pulse).fillEllipse(x, y + 2, size, size * 0.32);
      g.lineStyle(4, 0xe4f5a8, pulse).strokeEllipse(x, y + 2, size, size * 0.32);
    };
    if (this.heroBlessed && this.player.alive) ring(this.player.x, this.player.y, 96);
    for (const npc of this.combatAllyNpcs()) if (npc.blessed(this.now)) ring(npc.x, npc.y, 86);
  }

  /** 아군 화살: 날아가는 동안 적의 지금 자리를 따라가고, 닿을 때 적이 살아 있으면 맞는다. */
  private updateAllyShots(time: number): void {
    const g = this.allyShotGraphics;
    g?.clear();
    if (!this.allyShots.length) return;
    this.allyShots = this.allyShots.filter((shot) => {
      const c = shot.enemy.character;
      if (!c.alive || shot.enemy.untouchable) return false;
      if (time < shot.startAt) return true;
      const t = shot.arriveAt <= shot.startAt ? 1 : Math.min(1, (time - shot.startAt) / (shot.arriveAt - shot.startAt));
      if (t >= 1) {
        this.allyStrike(shot.npc, shot.enemy, shot.damage, time);
        return false;
      }
      if (g) {
        const fromY = shot.fromY - 80, toY = c.y - 65;
        const x = shot.fromX + (c.x - shot.fromX) * t, y = fromY + (toY - fromY) * t - Math.sin(Math.PI * t) * 26;
        const dx = c.x - shot.fromX, dy = toY - fromY, len = Math.hypot(dx, dy) || 1;
        const tailX = x - dx / len * 30, tailY = y - dy / len * 30;
        g.lineStyle(3, 0xf3e2b8, 0.95).lineBetween(tailX, tailY, x, y);
        g.fillStyle(0xfff6dc, 1).fillCircle(x, y, 3);
      }
      return true;
    });
  }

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
  private allyStrike(npc: Npc, enemy: Enemy, damage: number, time: number): void {
    if (!enemy.character.alive || enemy.untouchable) return;
    const c = enemy.character, distance = Math.hypot(c.x-npc.x, c.y-npc.y) || 1;
    const dx = (c.x-npc.x)/distance, dy = (c.y-npc.y)/distance;
    const taken = monsterDamageTaken(damage, enemy.stats.defense);
    const died = c.hurt(taken);
    this.showDamage(c.x, c.y-95, taken, '#bfe9ff', 26);
    this.impacts.impact(c.x, c.y-65, dx, dy, 'normal', time, c.y);
    this.resolveEnemyHit(enemy, died, dx, dy, NPC_COMBAT.knockback);
  }

  private defenderTarget(enemy: Enemy): Npc | undefined {
    // 보스와 중간 보스는 주인공만 노린다.
    if (enemy.boss || enemy.midBoss) return;
    const c = enemy.character;
    const playerDistance = Math.hypot(this.player.x-c.x, this.player.y-c.y);
    // 습격의 적은 가까운 수비대를, 어느 적이든 가까운 동료를 노릴 수 있다.
    const candidates = [...(this.raidEnemies.has(enemy) ? this.npcs : []), ...this.companionFighters()];
    return candidates.filter(npc => npc.canFight
      && Math.hypot(npc.x-c.x, npc.y-c.y) < Math.min(NPC_COMBAT.engageRadius, playerDistance)
      && this.walkArea.hasClearPath(c.x, c.y, npc.x, npc.y))
      .sort((a, b) => Math.hypot(a.x-c.x, a.y-c.y)-Math.hypot(b.x-c.x, b.y-c.y))[0];
  }

  // ---------------------------------------------------------------- 오프닝

  /** 새 게임 첫 시작: 화면 고정 UI를 숨기고 오프닝 연출을 시작한다. */
  private startOpening(): void {
    this.startCutscene(OPENING, OPENING_WALK_SCALE, (skipped) => this.finishOpening(skipped));
  }

  /** 화면 고정 UI를 숨기고 연출 대본을 실행한다(오프닝·수확제 공통). 습격의 밤 그늘은 그대로 둔다. */
  private startCutscene(steps: OpeningStep[], walkScale: number, finish: (skipped: boolean) => void, cue?: (name: string) => void): void {
    this.clearAttackInput();
    this.joystick.vector.set(0, 0);
    this.cutsceneWalkScale = walkScale;
    // 연출 동안에는 머리 위 퀘스트 표시를 숨긴다(끝나면 refreshQuests가 되살린다).
    for (const npc of this.npcs) npc.setQuestMarker(undefined);
    // 화면에 고정된 UI(체력 막대·버튼·미니맵 등)를 잠시 숨긴다. 대화창은 열릴 때 스스로 나타난다.
    this.openingHidden = this.children.list.filter((o): o is Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown; visible: boolean; scrollFactorX: number } =>
      o !== this.chapterShade && 'scrollFactorX' in o && (o as { scrollFactorX: number }).scrollFactorX === 0 && 'visible' in o && (o as { visible: boolean }).visible);
    for (const o of this.openingHidden) o.setVisible(false);
    this.opening = new OpeningDirector({
      scene: this,
      hero: () => ({ x: this.player.x, y: this.player.y }),
      setHeroInput: (x, y) => this.openingInput.set(x, y),
      placeHero: (x, y) => this.player.placeAt(x, y),
      npc: (id) => this.npcs.find((n) => n.def.id === id),
      say: (lines, done) => {
        this.clearAttackInput();
        this.dialogue.open(lines, () => { done(); this.clearAttackInput(); });
      },
      closeDialogue: () => { if (this.dialogue.isOpen) this.dialogue.close(); },
      heroCamera: () => ({ x: this.player.x, y: this.player.y - CAMERA_FOLLOW_OFFSET_Y }),
      followHero: () => this.cameras.main.startFollow(this.player, true, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y),
      cue,
      finish,
    }, steps);
  }

  /** 1장 수확제 연출: 마을 사람을 잔치 자리에 세우고, 모닥불·등불을 그리고 대본을 시작한다. */
  private startFestival(): void {
    for (const npc of this.npcs) if (!npc.def.id.startsWith('guard-')) npc.placeAt(npc.x, npc.y);
    let stopMusic = this.combatAudio.startFestivalMusic();
    const startMusic = () => { stopMusic ??= this.combatAudio.startFestivalMusic(); };
    const silence = () => {
      this.input.off('pointerdown', startMusic);
      this.input.keyboard?.off('keydown', startMusic);
      stopMusic?.();
      stopMusic = undefined;
    };
    this.input.on('pointerdown', startMusic);
    this.input.keyboard?.on('keydown', startMusic);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, silence);
    this.startCutscene(FESTIVAL, FESTIVAL_WALK_SCALE, (skipped) => {
      silence();
      this.finishFestival(skipped);
    }, (name) => {
      if (name === 'alarm') {
        silence();
        this.combatAudio.playRaidAlarm();
        this.cameras.main.shake(220, .004);
        this.festivalStage?.cue(name);
      } else if (name === 'raiders') {
        this.spawnFestivalRaiders();
        this.evacuateFestivalResidents();
      } else if (name === 'sia-lantern') {
        this.npcById('sia')?.setStoryAction(SIA_UNLIT_LANTERN);
      } else if (name === 'ready') {
        const raiderX = FESTIVAL_RAIDERS[0]?.path.at(-1)?.x ?? BONFIRE.x;
        for (const id of ['ruan', 'teon', 'guard-south-west', 'guard-south-east']) this.npcById(id)?.setCutsceneReady(raiderX);
        if (this.player.sprite instanceof HeroSprite) this.player.sprite.triggerGuardRecoil();
      } else this.festivalStage?.cue(name);
    });
    this.festivalStage = new FestivalStage(this);
  }

  // ---------------------------------------------------------------- 2장 퀘스트 6 "밤의 종소리"

  private npcById(id: string): Npc | undefined { return this.npcs.find(npc => npc.def.id === id); }

  /** 평소처럼 잠들었다가 아침 대신 종소리가 찾아온다. */
  private startNightBell(): void {
    this.playRestStage('ferry-inn', { interrupted: true }, () => {
      this.npcById('innkeeper-wife')?.setVisible(false);
      this.drawChapterShade(this.scale.gameSize.width);
      const finn = () => this.npcById('finn'), innkeeper = () => this.npcById('fog-innkeeper');
      this.startCutscene(NIGHT_BELL_INN, NIGHT_BELL_WALK_SCALE, () => this.finishNightBell(), (name) => {
        if (name === 'finn-watch') finn()?.setStoryAction('watch-awake');
        else if (name === 'finn-up') finn()?.setStoryAction();
        else if (name === 'finn-wake') finn()?.setStoryAction('wake-sion');
        else if (name === 'finn-warn') finn()?.setStoryAction('warn-father-left');
        else if (name === 'bell') this.nightBellStage?.bell();
        else if (name === 'sleepwalk') innkeeper()?.startSleepwalk([...INN_NIGHT.sleepwalk], INN_SLEEPWALK_SPEED);
        else if (name === 'innkeeper-out') innkeeper()?.setVisible(false);
      });
      // Keep the bell haze above the world and below the cutscene dialogue.
      this.nightBellStage = new NightBellStage(this);
      this.nightBellStage.layout(this.scale.gameSize.width);
    });
  }

  private finishNightBell(): void {
    this.opening = undefined;
    this.openingInput.set(0, 0);
    this.clearAttackInput();
    // 여관 문 앞(바깥)으로 나간다. 잠든 여관 주인은 문 앞에서 물가로 걷기 시작한다.
    const at = { ...FERRY_NIGHT_START };
    this.travel({ to: 'ferry-village', arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
  }

  /**
   * 안개 환영 셋을 물리치면(단계 1 → 2) 맵을 다시 열지 않아도 물가에 안개 길이 깔리고, 잠든 여관 주인에게 말을 걸 수 있다.
   * 여관 주인은 하던 대로 물가까지 걸어간다.
   */
  private syncFerryNight(): void {
    if (this.mapId !== 'ferry-village' || ferryNightStep(this.quests) !== 2 || !this.player) return;
    if (!this.nightBellStage) {
      this.nightBellStage = new NightBellStage(this, { fogPath: true });
      this.nightBellStage.layout(this.scale.gameSize.width);
    }
    const sleeper = this.npcById('fog-innkeeper');
    if (sleeper && !this.interactables.includes(sleeper.spot)) this.interactables.push(sleeper.spot);
  }

  /** 물가에서 여관 주인을 깨우면: 안개 길이 물로 풀리고, 핀이 달려와 아버지를 끌어안는다. */
  private startRiverWake(): void {
    const finn = () => this.npcById('finn'), innkeeper = () => this.npcById('fog-innkeeper');
    this.nightBellStage ??= new NightBellStage(this, { fogPath: true });
    // 아직 물가로 걸어가던 중에 깨웠어도 장면은 강둑 끝에서 시작한다.
    const sleeper = innkeeper();
    if (sleeper && Math.hypot(sleeper.x - FERRY_RIVERBANK.x, sleeper.y - FERRY_RIVERBANK.y) > 4) sleeper.placeAt(FERRY_RIVERBANK.x, FERRY_RIVERBANK.y);
    this.startCutscene(RIVER_WAKE_STEPS, NIGHT_BELL_WALK_SCALE, () => {
      this.opening = undefined;
      this.openingInput.set(0, 0);
      this.clearAttackInput();
      // 그 자리에서 다시 연다: 핀이 물가에서 아버지를 끌어안고 있다(한 그림).
      const at = { x: this.player.x, y: this.player.y };
      this.travel({ to: 'ferry-village', arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
    }, (name) => {
      const inn = innkeeper();
      if (name === 'fog-dissolve') {
        this.nightBellStage?.dissolve();
        inn?.wake();
        inn?.setStoryAction('river-slip');
      } else if (name === 'inn-step-back') inn?.setStoryAction('river-step-back');
      else if (name === 'inn-steady') inn?.setStoryAction('river-steady');
      else if (name === 'finn-run') finn()?.setStoryAction();
      else if (name === 'hug') {
        inn?.setVisible(false);
        finn()?.placeAt(FERRY_RIVERBANK.x, FERRY_RIVERBANK.y);
        finn()?.setStoryAction('hug-father');
      }
    });
  }

  private evacuateFestivalResidents(): void {
    const north = this.map.exits.find(exit => exit.to === 'village-north');
    const inn = this.map.interactables.find(spot => spot.enter?.to === 'in-inn');
    if (!north || !inn) return;
    const northX = (north.zone.left + north.zone.right) / 2;
    const fleeing = ['sia', 'linea', 'herman', 'vernel', 'merina', 'eila', 'doran', 'rosetta', 'serena'];
    for (const [i, id] of fleeing.entries()) {
      const npc = this.npcById(id);
      if (!npc) continue;
      const toInn = id === 'rosetta' || id === 'serena';
      const to = toInn
        ? { x: inn.x + (id === 'serena' ? 36 : -24), y: inn.y }
        : { x: northX + (i - 3) * 16, y: north.zone.bottom - 20 };
      const path = npcExitPath(npc, to, this.map.bounds, (x, y) => this.walkArea.contains(x, y)
        && !FEAST_TABLES.some(table => Math.abs(x - table.x) < table.w / 2 - 12 && y >= table.y - table.d && y <= table.y)
        && Math.hypot((x - BONFIRE.x) / 68, (y - BONFIRE.y) / 42) >= 1
        && (!toInn || FESTIVAL_RAIDERS.every(raider => {
          const end = raider.path[raider.path.length - 1];
          return Math.hypot(x - end.x, y - end.y) >= 165;
        })));
      if (path.length) this.sendNpcAway(npc, path, id === 'serena' ? 3.5 : 3 + i % 3 * .3, id === 'sia');
    }
  }

  private spawnFestivalRaiders(): void {
    for (const raider of FESTIVAL_RAIDERS) {
      const start = raider.path[0];
      const enemy = new Enemy(this, raider.key, start.x, start.y, raider.level);
      enemy.character.setConcealed(true);
      enemy.character.sprite.setTint(0x373749);
      enemy.character.setVisible(false);
      this.festivalRaiders.push({ enemy, path: raider.path, startedAt: this.now + raider.delay });
    }
  }

  /** 어두운 문 밖에서 차례로 모습을 드러내고 광장 쪽으로 달려든다. */
  private updateFestivalRaiders(time: number, delta: number): void {
    for (const raider of this.festivalRaiders) {
      if (time < raider.startedAt) continue;
      const t = Math.min(1, (time - raider.startedAt) / RAIDER_ENTRY_MS);
      const p = raider.path;
      const lengths = p.slice(1).map((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y));
      let left = t * lengths.reduce((a, b) => a + b, 0);
      let i = 0;
      while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
      const f = lengths[i] > 0 ? Math.min(1, left / lengths[i]) : 1;
      const c = raider.enemy.character;
      c.setVisible(true);
      c.placeAt(p[i].x + (p[i + 1].x - p[i].x) * f, p[i].y + (p[i + 1].y - p[i].y) * f);
      if (c.y < p[1].y) c.sprite.clearTint();
      const dx = p[i + 1].x - p[i].x;
      if (c.sprite instanceof MonsterSprite) {
        c.sprite.setMovement(dx, p[i + 1].y - p[i].y);
        c.sprite.advance(delta);
      }
      c.setMotion(t < 1, dx, 1.5);
    }
  }

  private finishFestival(skipped: boolean): void {
    try {
      this.storage?.setItem(FESTIVAL_SAVE_KEY, 'seen');
    } catch {
      // 저장소가 막혀 있으면 다음에 광장에 들어올 때 다시 볼 수 있다.
    }
    this.openingInput.set(0, 0);
    this.clearAttackInput();
    this.opening = undefined;
    if (skipped) {
      const at = { x: this.player.x, y: this.player.y };
      this.travel({ to: 'village', arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
      return;
    }
    this.playFestival = false;
    for (const object of this.openingHidden) if (object.active) object.setVisible(true);
    this.openingHidden = [];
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
    for (const { enemy, path } of this.festivalRaiders) {
      const at = path[path.length - 1];
      const c = enemy.character;
      c.placeAt(at.x, at.y);
      c.sprite.clearTint();
      c.setVisible(true).setConcealed(false);
      this.enemies.push(enemy);
      this.raidEnemies.add(enemy);
    }
    this.festivalRaiders = [];
    this.refreshQuests();
    this.hud.setHint('마을 습격 · 남문을 막고 여관으로 피한 주민들을 지키세요');
    this.hud.showCallout('꺼져 가는 등불 · 남문을 지켜라');
    this.onResume();
  }

  /** 오프닝이 끝나거나 건너뛰었을 때: UI를 되돌리고, 마을 사람을 풀어 주고, 다시 보지 않게 저장한다. */
  private finishOpening(skipped: boolean): void {
    this.opening = undefined;
    this.openingInput.set(0, 0);
    for (const o of this.openingHidden) if (o.active) o.setVisible(true);
    this.openingHidden = [];
    for (const npc of this.npcs) npc.release();
    try {
      this.storage?.setItem(OPENING_SAVE_KEY, 'seen');
    } catch {
      // 저장소가 막혀 있으면 다음에 다시 볼 수 있다.
    }
    this.clearAttackInput();
    this.cameras.main.fadeIn(skipped ? 400 : 900, 0, 0, 0);
    this.hud.setHint(OPENING_HINT);
  }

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
    // 퀘스트 12의 진흙 아가리와 싸우는 동안 늪에는 다른 마물이 나오지 않는다.
    if (!swampMawActive(this.quests, this.mapId)) {
      this.map.enemies.forEach((spawn, i) => this.enemies.push(new Enemy(this, spawn.key, spawn.x, spawn.y, spawnLevel(this.mapId, i))));
    }
    for (const spawn of this.duskSpawns()) this.enemies.push(new Enemy(this, spawn.key, spawn.x, spawn.y, DUSK_MOTH_LEVEL));
    for (const spawn of ferryNightSpawns(this.quests, this.mapId)) {
      const phantom = new Enemy(this, spawn.key, spawn.x, spawn.y, FERRY_NIGHT_LEVEL);
      this.enemies.push(phantom);
      this.storyEnemies.add(phantom);
    }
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
    // 종소리의 밤: 잠든 여관 주인이 여관 문 앞에서 물가로 걸어가고(1), 물가에 닿으면 그 자리에서 잠든 채 서 있다(2).
    const nightStep = this.mapId === 'ferry-village' ? ferryNightStep(this.quests) : undefined;
    const sleeper = this.npcs.find(npc => npc.def.id === 'fog-innkeeper');
    if (sleeper && nightStep === 1) sleeper.startSleepwalk(FERRY_SLEEPWALK_PATH);
    if (sleeper && nightStep === 2) sleeper.startSleepwalk([FERRY_RIVERBANK]);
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
    this.interactables = [...this.map.interactables,
      // 섬에 건너간 뒤로 나루 강가의 밀수선으로 섬을 오간다.
      ...(this.mapId === 'ferry-village' && islandOpen(this.quests) ? [FERRY_ISLAND_BOAT] : []),
      ...(this.mapId === 'ferry-village' && this.quests['rising-boat']?.status === 'done' ? [FERRY_EAST_BANK_BOAT] : []),
      // 안개 환영을 물리치기 전에는 잠든 여관 주인에게 말을 걸 수 없다(깨우는 것은 물가에서).
      ...this.npcs.filter(npc => !(nightStep === 1 && npc.def.id === 'fog-innkeeper')).map((npc) => npc.spot),
      // 시온의 집 침대 앞: 쉬기 (저장)
      ...(this.mapId === 'in-home' ? [{ ...HOME_BED_SPOT }] : []),
      // 치유소 침대 옆: 치료받기 (저장하지 않음)
      ...(this.mapId === 'in-clinic' ? [{ ...CLINIC_BED_SPOT }] : [])];
    for (const spot of this.map.interactables) {
      if (!spot.enter) continue;
      // 문 위의 퀘스트 표시: 진행 중 실내 인원이 바뀌어도(예: 습격 step 5 치유소 에일라) refreshQuests에서 갱신한다.
      const to = spot.enter.to;
      if (!isMapId(to) || !(MAPS[to].interior || MAPS[to].indoorThreshold)) continue;
      const inside = MAPS[to].interior ? chapterNpcs(MAPS[to].npcs, this.quests, to).map((n) => n.id)
        : chapterTwoNpcs(this.quests, to).map((n) => n.id);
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
      this.player.sprite.setWeapon(weaponVisualForRank(this.character.gear.rank.weapon));
      this.player.sprite.setArmorRank(armorAppearanceRank(this.character.gear));
    }
    if (this.carriedHerb) {
      // 맵을 옮겨도 약초 기운은 이어진다.
      this.herb = herbBonus(this.stats.maxHp);
      this.player.setMaxHp(this.stats.maxHp + this.herb, true);
    }
    // 공명 게이지는 저장해 두고, 공명 중에 맵을 옮기면 남은 시간을 이어 받는다.
    this.resonanceCharge = parseCharge(this.readResonanceSave(), RESONANCE);
    this.resonanceUntil = this.carriedResonance !== undefined ? this.now + Math.max(0, this.carriedResonance) : 0;
    if (this.carriedHp !== undefined) this.player.hp = Phaser.Math.Clamp(Math.round(this.carriedHp), 1, this.player.maxHp);
    // 플레이어 생성 후 습격 무리/보스 접근 대기를 동기화한다.
    this.syncRaidEnemies(false);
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
          this.attackLunge = undefined;
        },
        bind: () => this.stopForMistBind(),
        damage: () => {
          const { taken, died } = this.hurtPlayer(weaver, 5, '고치 감기', true);
          this.showDamage(this.player.x, this.player.y - 125, taken, '#dec7ff', 37, 0);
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
    if (this.springHoldout && !this.springHoldout.done) return '샘터의 덩굴이 무리를 막아 내기 전에는 벗어날 수 없다';
    // 보스전 중에는 출구 영역에 투명 벽을 세우는 대신 맵 이동만 막아 결계 안쪽이 깔끔하게 유지되게 한다.
    if (this.arena !== undefined || this.bossWarningEnd !== undefined || this.boss !== undefined) {
      return '보스를 물리치기 전에는 벗어날 수 없습니다';
    }
    const staged = this.stages.exitBlock(exit, this.quests);
    if (staged) return staged;
    // 습격 중 광장에서는 바깥 사냥터로 나가지 못한다. 마을 북쪽(집들)으로는 갈 수 있다.
    if (chapterPhase(this.quests) === 'raid' && this.mapId === 'village' && exit.to !== 'village-north') {
      return '습격을 막은 뒤 이동할 수 있습니다';
    }
    // 2장 밤의 종소리 진행 중에는 나루를 벗어나 대낮 맵으로 이동하지 못한다.
    if (this.mapId === 'ferry-village' && ferryNight(this.quests)) {
      return '한밤중이다. 강가에서 들려오는 종소리부터 확인해야 한다';
    }
    // 1장 완료(도란의 검) 전에는 동쪽 개울가에서 동쪽 고갯길로 넘어가지 못한다.
    if (this.mapId === 'east-stream' && exit.to === 'east-pass' && !eastPassOpen(this.quests)) {
      return '아직 고개 너머로 갈 때가 아닙니다';
    }
    // 퀘스트 10(마르타의 노래)을 받기 전에는 나루 북쪽 끝 흙길로 주물터에 올라가지 않는다.
    if (this.mapId === 'ferry-village' && exit.to === 'abandoned-foundry' && !foundryOpen(this.quests)) {
      return '강 상류로 올라갈 일은 아직 없다';
    }
    // 3장 메인 3을 받기 전에는 버들목 남동쪽 흙길로 순례자 길에 나서지 않는다.
    if (this.mapId === 'willow-village' && exit.to === 'pilgrim-road' && !pilgrimRoadOpen(this.quests)) {
      return '남동쪽 순례자 길로 떠날 때가 아직 아니다';
    }
    // 서브 「카야의 덫」을 받기 전에는 연못골 북쪽 숲길로 뒷숲에 들어가지 않는다.
    if (this.mapId === 'pond-village' && exit.to === 'pond-backwood' && !backwoodOpen(this.quests)) {
      return '숲 안쪽으로 들어갈 일은 아직 없다';
    }
    // 고갯길 쉼터 일정(pass-shelter) 완료 전에는 물안개 나루로 조기 진입할 수 없다.
    if (this.mapId === 'east-pass' && exit.to === 'ferry-village' && !ferryOpen(this.quests)) {
      return '먼저 고갯길 일정을 마쳐야 나루로 내려갈 수 있습니다';
    }
    return undefined;
  }

  /** 발이 출구 영역에 들어가면 연결된 맵으로 옮겨 간다. 옮기기 시작했으면 true. */
  private checkExit(): boolean {
    const player = this.player;
    if (!player.alive) return false;
    const exit = findExit(this.map, player.x, player.y);
    if (!exit) return false;
    if (this.mapId === 'east-stream' && exit.to === 'east-pass' && !eastPassOpen(this.quests)) {
      // 경계선에서 한 걸음 안쪽으로 물린 뒤 시온의 자연스러운 독백으로 되돌려 보낸다.
      player.placeAt(Math.min(player.x, exit.zone.left - 24), player.y);
      player.setMotion(false, -1);
      this.clearAttackInput();
      this.joystick.vector.set(0, 0);
      this.attackButton.setVisible(false);
      this.hideTalkMarker();
      this.dialogue.open(eastPassBlockedDialogue(this.quests), () => this.onResume());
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
  private stageContext(): StageContext {
    const scene = this;
    return {
      scene,
      get now() { return scene.now; },
      get mapId() { return scene.mapId; },
      get map() { return scene.map; },
      get quests() { return scene.quests; },
      get hero() { return scene.player ?? scene.map.spawn; },
      callout: text => scene.hud.showCallout(text),
      addObstacles: obstacles => {
        scene.walkArea.obstacles.push(...obstacles);
        scene.rebuildNavigation();
      },
    };
  }

  private rebuildNavigation(): void {
    const bounds = this.walkArea.bounds;
    this.nav = new NavGrid(bounds.left, bounds.top, bounds.right, bounds.bottom, NAV_CELL,
      (x, y) => this.walkArea.contains(x, y));
  }

  /** key는 각 지름길 모듈의 예전 저장 키다(world/gates.ts의 LEGACY_GATE_KEYS가 항목 id로 바꾼다). */
  private shortcutOpened(key: string): boolean {
    const id = LEGACY_GATE_KEYS[key];
    return !!id && gateOpened(this.worldGates, id);
  }

  private saveOpenedShortcut(key: string): void {
    const id = LEGACY_GATE_KEYS[key];
    if (!id) return;
    this.worldGates = openGate(this.worldGates, id);
    this.saveWorldGates();
  }

  /**
   * 지름길·숨은 구역 열림 기록을 읽는다. 저장소가 막혀도 이번 실행 동안은 registry에 남은 것을 쓴다.
   * 예전에 지름길마다 따로 쓰던 키가 있으면 새 저장으로 옮기고 지운다.
   */
  private loadWorldGates(): WorldGateState {
    const session = this.registry.get(WORLD_GATES_SAVE_KEY) as WorldGateState | undefined;
    let state = session ?? emptyWorldGates();
    try {
      if (!session) state = parseWorldGates(this.storage?.getItem(WORLD_GATES_SAVE_KEY) ?? null);
      const migrated = migrateLegacyGates(state, key => this.storage?.getItem(key) ?? null);
      if (migrated.removeKeys.length) {
        state = migrated.state;
        this.storage?.setItem(WORLD_GATES_SAVE_KEY, serializeWorldGates(state));
        for (const key of migrated.removeKeys) this.storage?.removeItem(key);
      }
    } catch {
      // 저장소가 막혀 있으면 지금 가진 것만 쓴다.
    }
    this.registry.set(WORLD_GATES_SAVE_KEY, state);
    return state;
  }

  private saveWorldGates(): void {
    this.registry.set(WORLD_GATES_SAVE_KEY, this.worldGates);
    try { this.storage?.setItem(WORLD_GATES_SAVE_KEY, serializeWorldGates(this.worldGates)); } catch { /* 이번 실행 동안만 기억한다 */ }
  }

  private lowerForestBridge(): void {
    if (!this.map.interactables.includes(FOREST_BRIDGE_LEVER)) return;
    const opened = rowenShortcutMap(MAPS['west-forest'], true);
    if (!this.openPhysicalPassage(opened, ROWEN_SHORTCUT_PROP, FOREST_BRIDGE_LEVER, ROWEN_SHORTCUT_KEY)) return;
    this.hud.showCallout('통나무 다리를 내렸다 · 남쪽 들판 지름길 개통');
  }

  private openPhysicalPassage(opened: GameMap, propId: string, lever: Interactable, key: string): boolean {
    const artwork = opened.props.find(prop => prop.id === propId);
    const image = this.children.getByName(`village-prop-${propId}`);
    if (!(image instanceof Phaser.GameObjects.Image) || !artwork?.texture) return false;
    const newExits = opened.exits.filter(exit => !this.map.exits.includes(exit));
    image.setTexture(artwork.texture).setScale(artwork.width / image.width).setDepth(artwork.depth ?? artwork.y);
    Object.assign(this.map, opened);
    this.walkArea.obstacles.splice(0, this.walkArea.obstacles.length, ...mapObstacles(this.map));
    this.rebuildNavigation();
    this.interactables = this.interactables.filter(spot => spot !== lever);
    for (const exit of newExits) this.worldMap?.addExit(exit);
    mapPreview(this, this.map, true);
    this.saveOpenedShortcut(key);
    this.hideTalkMarker();
    return true;
  }

  /** 창고 뒷문이 열려 있는지: 열어 둔 기록이 있어도 퀘스트 11 "사라진 청동" 전이면 닫힌 것으로 본다. */
  private ferryBackGateOpened(): boolean {
    return ferryBackGateUnlocked(this.quests) && this.shortcutOpened(FERRY_BACK_GATE_KEY);
  }

  private openFerrySwampShortcut(lever: Interactable): void {
    const gate = lever === SWAMP_GATE_LATCH || lever === FERRY_GATE_LATCH;
    if (gate && !ferryBackGateUnlocked(this.quests)) {
      this.hud.showCallout(lever === FERRY_GATE_LATCH
        ? '모르간 창고 뒤로 이어진 문이다 · 지금은 잠겨 있다'
        : '안쪽에서 빗장이 질려 있다 · 열리지 않는다');
      this.hideTalkMarker();
      return;
    }
    const fromFerry = this.mapId === 'ferry-village';
    const baseMap = fromFerry ? MAPS['ferry-village'] : MAPS['reed-swamp'];
    const opened = ferrySwampShortcutMap(baseMap, gate || this.ferryBackGateOpened(),
      !gate || this.shortcutOpened(SWAMP_DECK_KEY));
    const key = gate ? FERRY_BACK_GATE_KEY : SWAMP_DECK_KEY;
    const prop = gate ? FERRY_BACK_GATE_PROP : SWAMP_DECK_PROP;
    if (!this.openPhysicalPassage(opened, prop, lever, key)) return;
    this.hud.showCallout(gate
      ? (fromFerry ? '창고 뒷문이 열렸다 · 갈대밭 늪 지름길 개통' : '창고 뒷문이 열렸다 · 물안개 나루 지름길 개통')
      : '나무 데크를 내렸다 · 늪 입구 지름길 개통');
  }

  private usePassLadder(fromTop: boolean): void {
    if (!this.map.localShortcut) {
      if (!fromTop) return;
      const opened = eastPassLadderMap(MAPS['east-pass'], true);
      const artwork = opened.props.find(prop => prop.id === PASS_LADDER_PROP);
      const ladder = this.children.getByName(`village-prop-${PASS_LADDER_PROP}`);
      if (!(ladder instanceof Phaser.GameObjects.Image) || !artwork?.texture) return;
      ladder.setTexture(artwork.texture).setScale(artwork.width / ladder.width);
      Object.assign(this.map, opened);
      this.interactables = this.interactables.filter(spot => spot !== PASS_LADDER_BOTTOM_HINT);
      this.interactables.push(PASS_LADDER_BOTTOM);
      mapPreview(this, this.map, true);
      this.saveOpenedShortcut(PASS_LADDER_KEY);
      this.hud.showCallout('사다리를 내렸다 · 고갯길 지름길 개통');
      this.hideTalkMarker();
      return;
    }

    const destination = fromTop ? PASS_LADDER_BOTTOM : PASS_LADDER_TOP;
    const camera = this.cameras.main;
    this.traveling = true;
    this.clearHoldInputs();
    this.player.knockback.set(0, 0);
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.player.placeAt(destination.x, destination.y);
      if (this.companion) {
        const at = this.companionSpot();
        this.companion.placeAt(at.x, at.y);
        this.companion.release();
      }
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
    this.traveling = true;
    this.clearAttackInput();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    const data: SceneData = revive
      ? { map: exit.to, at: exit.arrive, awaken: true }
      : { map: exit.to, at: exit.arrive, hp: this.player.hp, herb: this.herb, resonance: Math.max(0, this.resonanceUntil - this.now) };
    const camera = this.cameras.main;
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(data));
    camera.fadeOut(TRAVEL_FADE_MS, 0, 0, 0);
  }

  /**
   * 습격의 밤이 끝나고 다음 날 아침으로 넘어가는 전환:
   * 완료 보상 팝업이 잠시 보인 뒤 화면이 스르르 어두워지고, "습격 다음 날 아침" 자막을 띄운 뒤 밝은 광장으로 이어진다.
   */
  private transitionToMorning(at: Point, map: MapId = 'village', text: {
    title: string; sub: string; boat?: 'island' | 'rescue' | 'east-bank';
  } = { title: '습격 다음 날 아침', sub: '로웬 마을 광장' }): void {
    this.traveling = true;
    this.clearAttackInput();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    const data: SceneData = {
      map, at, hp: this.player.hp, herb: this.herb,
      resonance: Math.max(0, this.resonanceUntil - this.now), fadeInMs: 700,
    };
    this.time.delayedCall(650, () => {
      if (!this.scene.isActive()) return;
      const w = this.scale.gameSize.width, h = VIEW_HEIGHT;
      const veil = this.add.rectangle(0, 0, w, h, 0x05080f, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 90).setAlpha(0);
      const title = this.add.text(w / 2, h * 0.44, text.title, {
        fontFamily: 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
        fontSize: '42px', fontStyle: 'bold', color: '#f6e7c4', stroke: '#0c1218', strokeThickness: 5,
      }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 91).setAlpha(0).setResolution(2);
      const sub = this.add.text(w / 2, h * 0.54, text.sub, {
        fontFamily: 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
        fontSize: '23px', color: '#c8d6cc',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 91).setAlpha(0).setResolution(2);
      const hint = this.add.text(w / 2, h * 0.78, '계속하려면 화면을 누르거나 잠시 기다리세요', {
        fontFamily: 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
        fontSize: '17px', color: '#8fa399',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 91).setAlpha(0).setResolution(2);
      const eastBank = text.boat === 'east-bank';
      const rowSheet = eastBank ? ISLAND_SHEETS.eastBankRow : ISLAND_SHEETS.row;
      const cast: Phaser.GameObjects.Image[] = [];
      let rowTimer: Phaser.Time.TimerEvent | undefined;
      if (text.boat && this.textures.exists(rowSheet.key)) {
        registerMistIslandArt(this);
        const first = rowSheet.frames[0];
        const boat = this.add.image(w / 2 - (eastBank ? 64 : 0), h * 0.36, rowSheet.key, first.name)
          .setOrigin(first.originX, first.originY).setScrollFactor(0).setDepth(DEPTH_UI + 91)
          .setAlpha(0).setScale(320 / first.w).setName(eastBank ? 'east-bank-crossing-boat' : 'mist-island-crossing-boat');
        cast.push(boat);
        if (text.boat === 'rescue') cast.push(...placeRescuePassengers(this, boat, true));
        if (eastBank) {
          this.tweens.add({ targets: boat, x: w / 2 + 64, duration: 4400, ease: 'Sine.InOut' });
          this.tweens.add({ targets: boat, y: h * 0.36 + 6, duration: 720, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        }
        let pose = 0;
        rowTimer = this.time.addEvent({ delay: 1000 / rowSheet.fps, loop: true, callback: () => {
          pose = (pose + 1) % rowSheet.frames.length;
          const frame = rowSheet.frames[pose];
          boat.setFrame(frame.name).setOrigin(frame.originX, frame.originY);
        } });
        title.setY(h * 0.58);
        sub.setY(h * 0.66);
      }
      let finishing = false;
      let holdTimer: Phaser.Time.TimerEvent | undefined;
      const cleanup = () => {
        rowTimer?.remove(false);
        this.input.off('pointerdown', skip);
        this.input.keyboard?.off('keydown-SPACE', skip);
        this.input.keyboard?.off('keydown-ENTER', skip);
        holdTimer?.remove(false);
      };
      const finish = () => {
        if (finishing || !this.scene.isActive()) return;
        finishing = true;
        cleanup();
        this.tweens.add({
          targets: [title, sub, hint, ...cast], alpha: 0, duration: 280, ease: 'Sine.In',
          onComplete: () => { if (this.scene.isActive()) this.scene.restart(data); },
        });
      };
      const skip = () => finish();
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.tweens.add({
        targets: veil, alpha: 1, duration: 650, ease: 'Sine.InOut',
        onComplete: () => {
          if (!this.scene.isActive()) return;
          this.tweens.add({ targets: [title, sub, ...cast], alpha: 1, duration: 380, ease: 'Sine.Out' });
          this.tweens.add({ targets: hint, alpha: 0.85, delay: 450, duration: 320, ease: 'Sine.Out' });
          this.time.delayedCall(380, () => {
            if (finishing || !this.scene.isActive()) return;
            this.input.once('pointerdown', skip);
            this.input.keyboard?.once('keydown-SPACE', skip);
            this.input.keyboard?.once('keydown-ENTER', skip);
          });
          holdTimer = this.time.delayedCall(cast.length ? 3600 : 2100, finish);
        },
      });
    });
  }

  private startEastBankCrossing(): void {
    this.transitionToMorning(EAST_BANK_ARRIVAL, 'east-bank', {
      title: '2장 끝', sub: '동쪽 강변 · 조안이 동료로 합류했다', boat: 'east-bank',
    });
  }

  // ---------------------------------------------------------------- UI

  private buildUi(): void {
    // 포인터 수는 main.ts의 activePointers로 설정한다. 재시작 때 추가하지 않는다.
    this.joystick = new VirtualJoystick(this, {
      x: JOYSTICK_REST.x, y: VIEW_HEIGHT - JOYSTICK_REST.y,
      // 메뉴·창·대화·오프닝 중에는 그 아래 버튼을 누르는 것이므로 조이스틱을 잡지 않는다.
      canGrab: () => !this.menuOpen() && !this.opening,
    });

    createActionIcons(this);
    this.primaryAction = 'attack';
    this.suppressAttackUntilRelease = false;
    this.attackButton = new ActionButton(this, { x: 0, y: VIEW_HEIGHT - 170, label: '공격', fontSize: 22, icon: actionIcon('attack'), ignore: this.ignoreCombatPress });
    // 대화창은 화면 어디를 눌러도 넘어간다. 첫 입력(터치·클릭·키보드) 시 전투 음원도 즉시 미리 디코딩한다.
    const unlockAudio = () => this.combatAudio.unlock();
    this.combatAudio.unlock();
    this.input.on(Phaser.Input.Events.POINTER_DOWN, unlockAudio);
    this.input.keyboard?.on('keydown', unlockAudio);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDialoguePointer, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_DOWN, unlockAudio);
      this.input.keyboard?.off('keydown', unlockAudio);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onDialoguePointer, this);
    });
    this.dodgeButton = new ActionButton(this, {
      x: 0,
      y: VIEW_HEIGHT - 95,
      radius: BUTTON_RADIUS.dodge,
      label: '회피',
      icon: actionIcon('dodge'),
      cooldown: true,
      ignore: this.ignoreCombatPress,
      color: 0x2f4a86,
      fontSize: 24,
    });
    this.blockButton = new ActionButton(this, { x: 0, y: 0, radius: BUTTON_RADIUS.block, label: '막기', icon: actionIcon('block'), color: 0x5a6b7a, fontSize: 22, cooldown: true, ignore: this.ignoreCombatPress });
    this.blockKeys = this.input.keyboard ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.L)] : [];
    for (const key of this.blockKeys) key.on('down', this.onBlockKeyDown, this);
    const blockKeys = this.blockKeys;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const key of blockKeys) key.off('down', this.onBlockKeyDown, this);
    });
    this.shield = this.add.graphics().setVisible(false);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.attackKeys = [
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J),
      ];
      for (const key of this.attackKeys) key.on('down', this.onAttackKeyDown, this);
      const attackKeys = this.attackKeys;
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        for (const key of attackKeys) key.off('down', this.onAttackKeyDown, this);
      });
      this.talkKeys = [
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
      ];
      this.dodgeKeys = [
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      ];
      this.keys = keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        w: Phaser.Input.Keyboard.KeyCodes.W,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        s: Phaser.Input.Keyboard.KeyCodes.S,
        d: Phaser.Input.Keyboard.KeyCodes.D,
      }) as GameScene['keys'];
    }

    const raid = chapterPhase(this.quests) === 'raid';
    this.hud = new Hud(this, this.bossAwaitingApproach
      ? '리네아의 집 앞 북쪽 길에 강한 기운이 서려 있습니다 · 준비를 마치고 다가가세요'
      : raid && this.mapId === 'village' ? '마을 습격 · 권속을 저지하고 주민들의 안전을 확인하세요'
      : raid && this.mapId === 'village-north' ? '습격당한 마을 북쪽 · 길을 막은 권속을 물리치고 시아와 리네아를 찾으세요'
      : (fernMothHunt(this.quests) && this.mapId === 'south-field' ? '남쪽 들판 · 습격 뒤 남은 잿빛 나방이 날아다닙니다'
        : this.duskSpawns().length ? '해 질 무렵의 남쪽 들판 · 처음 보는 잿빛 나방이 날아다닙니다'
        : this.mapId === 'east-bank' && joanLeftParty(this.quests) ? '동쪽 강변 · 동쪽 숲길 너머 지류를 따라 버들목으로 이어진다' : this.map.hint) + levelHint(this.mapId));
    this.drawHud();
  }

  private drawHud(): void {
    this.internalDamage = Math.min(this.internalDamage, Math.max(0, this.player.maxHp - this.player.hp));
    this.hud.setHp(this.player.hp, this.player.maxHp, this.herb, this.internalDamage);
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

  /** 게임을 멈추는 메뉴·창·대화·연출이 열려 있는지 */
  private menuOpen(): boolean {
    return !!(this.storyChoice?.isOpen || this.pauseMenu?.isOpen || this.itemPanel?.isOpen
      || this.characterPanel?.isOpen || this.worldMap?.isOpen || this.dialogue?.isOpen || this.deathPanel?.isOpen || this.guideCard?.isOpen || this.rangeGuide?.isOpen
      || this.questJournal?.isOpen || this.upgradeCelebration?.isOpen || this.awakenStage || this.restStage || this.kiteStage || this.traveling);
  }

  private layout(): void {
    const { width } = this.scale.gameSize;
    if (this.map) this.setCameraBounds();
    this.hud.layout(width);
    this.kiteStage?.layout(width);
    // 전투 버튼 자리는 ui/buttonLayout.ts가 정한다(서로 겹치지 않음을 tools/button-layout.test.mjs가 검사).
    const buttonScale = sizeScale(this.settings.buttonSize);
    const buttons = combatButtonLayout(width, VIEW_HEIGHT, buttonScale);
    this.joystick.setZone(joystickZone(width, VIEW_HEIGHT, buttonScale));
    const rest = joystickRestPosition(width, VIEW_HEIGHT, buttonScale, this.joystick.size);
    this.joystick.setPosition(rest.x, rest.y);
    this.attackButton.setPosition(buttons.attack.x, buttons.attack.y);
    this.dodgeButton.setPosition(buttons.dodge.x, buttons.dodge.y);
    this.blockButton?.setPosition(buttons.block.x, buttons.block.y);
    this.potionButton?.setPosition(buttons.item.x, buttons.item.y);
    this.resonanceButton?.setPosition(buttons.resonance.x, buttons.resonance.y);
    this.skillButtons.forEach((button, i) => button.setPosition(buttons.skills[i].x, buttons.skills[i].y));
    this.pauseButton.setPosition(width - 46, 74);
    this.characterButton?.setPosition(width - 46, 148);
    this.characterPanel?.layout(width);
    this.opening?.layout(width);
    // 미니맵은 일시정지 버튼 왼쪽, 퀘스트 목록은 그 아래에 오른쪽으로 맞춘다.
    this.minimap?.layout(width - 172, 92);
    if (this.minimap) this.questTracker?.layout(width - 20, this.minimap.bottom + 4);
    this.itemPanel?.layout(width);
    this.worldMap?.layout(width);
    this.questJournal?.layout(width);
    this.upgradeCelebration?.layout(width);
    this.exitHint?.layout(width);
    this.dialogue.layout(width);
    this.storyChoice?.layout(width);
    this.deathPanel?.layout(width);
    this.bossHud?.layout(width);
    this.guideCard?.layout(width);
    this.rangeGuide?.layout(width);
    this.drawChapterShade(width);
    this.festivalStage?.layout(width);
    this.nightBellStage?.layout(width);
    this.restStage?.layout();
    this.awakenStage?.layout();
    this.pauseMenu.layout(width);
  }

  private drawChapterShade(width: number): void {
    const raid = chapterPhase(this.quests) === 'raid';
    // 해 질 무렵: 1장 순찰~축제 전야의 로웬, 2장 퀘스트 8 동안의 나루 바깥
    const dusk = (isDusk(this.quests) || (ferryDusk(this.quests) && this.mapId === 'ferry-village')) && !this.map.interior;
    // 종소리의 밤(퀘스트 6): 나루와 여관 안이 어둡다.
    const ferryDark = ferryNight(this.quests) && (this.mapId === 'ferry-village' || this.mapId === FERRY_INN);
    if (ferryDark) {
      this.chapterShade ??= this.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING);
      const indoor = this.mapId === FERRY_INN;
      this.chapterShade.clear().fillStyle(indoor ? 0x101830 : 0x0e1a30, indoor ? 0.34 : 0.5).fillRect(0, 0, width, VIEW_HEIGHT);
      return;
    }
    if (!raid && !dusk) {
      this.chapterShade?.destroy();
      this.chapterShade = undefined;
      return;
    }
    this.chapterShade ??= this.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING);
    const g = this.chapterShade.clear();
    if (raid) {
      // 실내는 난로·등불이 켜져 있으므로 은은한 밤 분위기만 남기고, 야외는 깊은 밤 그늘을 덮는다.
      g.fillStyle(this.map.interior ? 0x14182a : 0x122137, this.map.interior ? 0.09 : 0.42).fillRect(0, 0, width, VIEW_HEIGHT);
      return;
    }
    // 해 질 무렵(순찰~축제 전야): 야외 전체에 따뜻한 황혼 노을 색조를 덮는다.
    g.fillStyle(0xc95a22, 0.15).fillRect(0, 0, width, VIEW_HEIGHT);
    // 위쪽 하늘빛(보라)은 아래로 갈수록 서서히 옅어진다. 한 번에 칠하면 경계가 가로선으로 보인다.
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
    if (this.opening) return this.input2.copy(this.openingInput).scale(this.cutsceneWalkScale);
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
    let dodgePressed = this.dodgeButton.consumePress();
    for (const key of this.dodgeKeys) {
      if (Phaser.Input.Keyboard.JustDown(key)) dodgePressed = true;
    }
    if (!this.attackButton.isDown && !this.attackKeys.some(key => key.isDown)) this.suppressAttackUntilRelease = false;
    const attackPressed = this.attackButton.consumePress() || this.keyboardAttackPressed;
    this.keyboardAttackPressed = false;
    let parryPressed = (this.blockButton?.consumePress() ?? false) || this.keyboardBlockPressed;
    this.keyboardBlockPressed = false;
    for (const key of this.blockKeys) if (Phaser.Input.Keyboard.JustDown(key)) parryPressed = true;
    this.blocking = false;
    // 오프닝 동안에는 공격·회피·막기를 받지 않는다.
    if (this.opening) {
      dodgePressed = false;
      parryPressed = false;
      this.parryBufferLeft = 0;
      this.attackBufferedUntil = undefined;
    } else if (parryPressed) {
      this.parryBufferLeft = BLOCK.parryBufferMs;
    }
    if (!player.alive) {
      this.attackBufferedUntil = undefined;
      return;
    }

    if (this.attackBufferedUntil !== undefined && time > this.attackBufferedUntil) {
      this.attackBufferedUntil = undefined;
    }
    if (attackPressed && !this.opening && !this.suppressAttackUntilRelease && this.primaryAction === 'attack') {
      this.attackBufferedUntil = time + PLAYER.attackBufferMs;
      if (player.sprite instanceof HeroSprite && player.sprite.isInFollowPause) {
        this.attackBufferedUntil = Math.max(this.attackBufferedUntil, this.nextAttackAt + 1);
      }
    }

    const v = this.readInput();
    const force = v.length();
    const bound = this.mistThreads?.holds(player) || this.mistEffects?.bound;

    this.dodgeButton.setEnabled(!bound && time >= this.dodgeReadyAt);

    if (this.dodgeProgress < 1) {
      this.updateDodge(time);
      if (this.dodgeProgress === 1) player.setDodging(false);
      return;
    }
    player.setDodging(false);

    if (!bound && dodgePressed && time >= this.dodgeReadyAt) {
      this.combatAudio.unlock();
      this.guardPoseUntil = 0;
      this.guardDeflectUntil = 0;
      this.parryRiposteUntil = 0;
      this.moveVel = { vx: 0, vy: 0 };
      this.chargeHoldStart = undefined;
      this.chargeParryReady = false;
      this.unboundUntil = 0;
      this.startDodge(time, v);
      return;
    }

    // 막기는 공격보다 우선한다. 짧게 누르면 2단 패링, 길게 눌러(chargeHoldMs) 충전 후 떼면 차지 패링이 발동한다.
    const blockHeld = !this.opening && ((this.blockButton?.isDown ?? false) || this.blockKeys.some(k => k.isDown));
    if (!blockHeld) this.blockNeedsRelease = false;
    this.blockButton?.setEnabled(time >= this.parryReadyAt || this.chargeHoldStart !== undefined);
    const wantsParry = parryPressed || this.parryBufferLeft > 0;
    if (wantsParry && time >= this.parryReadyAt) {
      this.parryBufferLeft = 0;
      this.parryMultiUntil = 0;
      this.parryMultiHitEnemies.clear();
      this.combatAudio.unlock();
      this.clearAttackInput();
      player.endAttack();
      // 방향 입력과 함께 막기를 누르면 벽에 막혀 있거나 속박 중이어도 즉시 그 방향을 보고 막는다.
      if (force > 0 && player.sprite instanceof HeroSprite) {
        const nextFacing = movementFacing(v.x, v.y, player.sprite.lookDirection, false);
        player.sprite.setAttackFacing(nextFacing);
        if (Math.abs(v.x) > 0.05) player.face(v.x);
      }
      this.attackTrace = undefined;
      this.attackLunge = undefined;
      this.comboStage = 0;
      this.comboExpiresAt = 0;
      this.guardPoseUntil = 0;
      this.guardDeflectUntil = 0;
      this.unboundUntil = 0;
      this.blockNeedsRelease = false;
      this.parryWhiffDeferred = false;
      this.parryStartedAt = time;
      this.activePerfectWindowMs = effectivePerfectWindowMs(this.parryWhiff, time);
      this.parryPendingWhiff = true;
      this.parryUntil = time + BLOCK.windowMs;
      this.parryReadyAt = time + BLOCK.cooldownMs;
      this.nextAttackAt = Math.max(this.nextAttackAt, this.parryUntil);
      this.chargeHoldStart = time;
      this.chargeParryReady = false;
      this.dismissHint();
      // 막기 시전 즉시 방어 자세를 적용하고 검날 앞쪽에 나인솔즈식 찰나 방어 검호('탁!')를 띄운다.
      if (player.sprite instanceof HeroSprite) {
        player.sprite.setGuarding(true);
        player.sprite.setGuardMode('guard');
        const gb = player.sprite.getBlade();
        const gdx = gb.tip.x - gb.base.x, gdy = gb.tip.y - gb.base.y;
        if (Math.hypot(gdx, gdy) > 10) {
          const facingVec = attackVector(player.sprite.lookDirection);
          this.impacts.guardSnap(
            gb.base.x + gdx * 0.52,
            gb.base.y + gdy * 0.52,
            Math.atan2(gdy, gdx),
            Math.atan2(facingVec.y, facingVec.x),
            time,
            player.y + (player.sprite.guardWeaponBehind ? -0.2 : 4),
          );
        }
      }
    } else if (blockHeld && !this.blockNeedsRelease && this.chargeHoldStart === undefined && time >= this.parryReadyAt && !player.isAttacking) {
      this.combatAudio.unlock();
      this.chargeHoldStart = time;
      this.chargeParryReady = false;
    }
    if (blockHeld && this.chargeHoldStart !== undefined && !player.isAttacking) {
      const heldMs = time - this.chargeHoldStart;
      if (!this.chargeParryReady && isChargeParryReady(heldMs)) {
        this.chargeParryReady = true;
        this.parryWhiffDeferred = false;
        this.combatAudio.playChargeReady();
        player.flash(0xffe482);
        this.impacts.dust(player.x, player.y, 4, time, 45);
      }
    } else if (!blockHeld && this.chargeHoldStart !== undefined) {
      if (this.chargeParryReady && !player.isAttacking) {
        this.unboundUntil = time + BLOCK.unboundWindowMs;
        this.parryUntil = 0;
        this.parryPendingWhiff = false;
        this.parryWhiffDeferred = false;
        this.parryReadyAt = time + BLOCK.cooldownMs;
        this.guardPoseUntil = time + BLOCK.unboundWindowMs;
        this.nextAttackAt = Math.max(this.nextAttackAt, this.unboundUntil);
        this.combatAudio.playUnboundRelease();
        this.impacts.unboundReleasePulse(player.x, player.y - 85, time);
        if (player.sprite instanceof HeroSprite) player.sprite.triggerGuardRecoil();
      } else if (this.parryWhiffDeferred) {
        // 301~379ms 짧게 눌렀다 떼며 차지 패링도 완성하지 못한 경우 헛막기로 기록한다.
        this.parryWhiffDeferred = false;
        this.parryWhiff = recordParryWhiff(this.parryWhiff, time);
      }
      this.chargeHoldStart = undefined;
      this.chargeParryReady = false;
    }
    const chargingParry = blockHeld && this.chargeHoldStart !== undefined && !player.isAttacking && time >= this.parryUntil;
    this.blocking = time < this.parryUntil && !player.isAttacking;
    // 막기 창이 아무 공격도 막지 못하고 끝났을 때 헛막기로 기록한다(차지 충전 중이면 미완성 해제 시 기록).
    if (this.parryPendingWhiff && time >= this.parryUntil) {
      this.parryPendingWhiff = false;
      if (!chargingParry && !this.chargeParryReady) {
        this.parryWhiff = recordParryWhiff(this.parryWhiff, time);
      } else if (chargingParry && !this.chargeParryReady) {
        this.parryWhiffDeferred = true;
      }
    }

    // 초 단위 애니메이션과 밀리초 시계의 부동소수점 오차로 한 프레임 쉬지 않게 한다.
    if (!this.opening && !this.blocking && !chargingParry && this.wantsAttack(time) && time + 1e-6 >= this.nextAttackAt) {
      this.combatAudio.unlock();
      this.guardPoseUntil = 0;
      this.guardDeflectUntil = 0;
      this.chargeHoldStart = undefined;
      this.chargeParryReady = false;
      this.unboundUntil = 0;
      this.startAttack(time, v.x, v.y);
      this.attackBufferedUntil = undefined;
    }

    const fromX = player.x;
    const fromY = player.y;
    // 잔심(followPause)이 끝난 복귀 구간에서 이동을 입력하면 즉시 공격을 캔슬하고 달리기로 이어진다(오리식 흐름).
    if (player.isAttacking && force > 0.25 && !bound && canMoveCancelAttack(this.attackStageActive, time - this.attackStartedAt)) {
      player.endAttack();
      this.attackTrace = undefined;
      this.attackLunge = undefined;
    }

    const indoors = this.map.interior !== undefined || this.mapId.startsWith('in-');
    const gait = locomotionGait(bound || player.isAttacking ? 0 : force, indoors, false, this.blocking || chargingParry);
    if (gait !== 'idle') this.lastMoveGait = gait;
    const guardSpeedScale = chargingParry ? BLOCK.chargeMoveScale : this.blocking ? BLOCK.moveScale : 1;
    const indoorScale = indoors ? LOCOMOTION.indoorSpeedScale : 1;
    // 얕은 물웅덩이(물풀 덩굴이·비 장막)는 다른 둔화와 겹치지 않고 더 느린 쪽만 받는다.
    const puddleScale = this.waterPuddles?.slows(player.x, player.y, this.now) ? WATER_PUDDLE.speedScale : 1;
    const maxSpeed = PLAYER_SPEED * Math.min(this.now < this.slowedUntil ? this.slowSpeedScale : 1, puddleScale)
      * guardSpeedScale * indoorScale * resonanceSpeed(this.resonating, RESONANCE);

    let stepStarted = false;
    let stepStopped = false;
    let speedRatio = 0;
    if (!bound && !player.isAttacking) {
      if (force > 0 && !this.blocking && !chargingParry) {
        this.guardPoseUntil = 0;
        this.guardDeflectUntil = 0;
      }
      const targetVx = force > 0 ? v.x * maxSpeed : 0;
      const targetVy = force > 0 ? v.y * maxSpeed : 0;
      const step = stepLocomotionVelocity(this.moveVel, targetVx, targetVy, dt, maxSpeed);
      this.moveVel.vx = step.vx;
      this.moveVel.vy = step.vy;
      stepStarted = step.started;
      stepStopped = step.stopped;
      speedRatio = step.speedRatio;

      if (Math.hypot(step.vx, step.vy) > 0.5) {
        const next = this.walkArea.move(
          player.x,
          player.y,
          step.vx * dt,
          step.vy * VERTICAL_SPEED_RATIO * dt,
          this.scratch,
        );
        player.placeAt(next.x, next.y);
        if (force > 0) this.dismissHint();
      }
      // 달리기 출발·급선회·보폭 착지 시 가벼운 물안개·발먼지 퍼프로 속도감을 살린다.
      if (gait === 'run') {
        if (step.started || step.turned) {
          this.impacts.mistStep(player.x, player.y, step.vx || v.x, step.vy || v.y, time, true);
          this.nextStepDustAt = time + LOCOMOTION.stridePeriodMs * 0.5;
        } else if (step.speedRatio > 0.65 && time >= this.nextStepDustAt) {
          this.impacts.mistStep(player.x, player.y, step.vx, step.vy, time, false);
          this.nextStepDustAt = time + LOCOMOTION.stridePeriodMs * 0.5;
        }
      }
    } else {
      this.moveVel.vx = 0;
      this.moveVel.vy = 0;
    }

    const rate = locomotionRate(player.x - fromX, player.y - fromY, dt, PLAYER_SPEED);
    // 걸음 그림은 실제로 움직인 속도에 맞춘다 (발이 바닥에서 미끄러지지 않게).
    const unboundActive = isUnboundActive(time, this.unboundUntil) && !player.isAttacking;
    const lockGuardFacing = this.blocking || unboundActive;
    player.setMotion(rate > 0, lockGuardFacing ? 0 : (force > 0 ? v.x : this.moveVel.vx), rate * PLAYER_SPEED / HERO_WALK_NATURAL_SPEED);
    if (player.sprite instanceof HeroSprite) {
      const decelGait = indoors || this.blocking || chargingParry ? 'walk' : this.lastMoveGait;
      const effectiveGait = rate > 0 ? (gait === 'idle' ? decelGait : gait) : 'idle';
      player.sprite.setLocomotion(effectiveGait, speedRatio, stepStarted, stepStopped);
      if ((this.blocking || chargingParry) && force > 0) {
        // 막기·차지 중 방향 입력이 있으면 벽에 밀리거나 세로 비율에 휘지 않도록 입력 방향 그대로 막기 방향을 맞춘다.
        player.sprite.setAttackFacing(movementFacing(v.x, v.y, player.sprite.lookDirection, false));
        if (Math.abs(v.x) > 0.05) player.face(v.x);
      } else if (!lockGuardFacing && !chargingParry) {
        player.sprite.setMovement(player.x - fromX, player.y - fromY);
      }
    }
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
    this.dodgeProgress = 1;
    this.dodgeUntil = 0;
    this.player.setDodging(false);
    this.dodgeButton.setEnabled(false);
    this.player.setMotion(false);
    this.player.knockback.set(0, 0);
    this.attackLunge = undefined;
  }

  /** 지금 장면의 안개 실·안개 기술 (갈대밭 미리보기 또는 안개섬 버티기) */
  private get mistThreads(): MistThreads | undefined { return this.mistWeaver?.threads ?? this.holdout?.threads; }
  private get mistEffects(): MistWeaverEffects | undefined { return this.mistWeaver?.effects ?? this.holdout?.effects; }

  /** 섬 장면에서 쓰는 에반·모르간·조안의 연출 동작 그림(불러오기만, 놓는 것은 chapterTwoNpcs와 MistHoldout) */
  private islandActionNpcs(): typeof FERRY_PEOPLE[number][] {
    if (this.mapId !== 'mist-island' && this.mapId !== 'ferry-village') return [];
    const evan = FERRY_PEOPLE.find(n => n.id === 'evan'), morgan = FERRY_PEOPLE.find(n => n.id === 'morgan');
    if (!evan || !morgan) return [];
    return [
      ...['cocoon-kneel', 'cocoon-protect', 'rope-pull-loop'].map(storyAction => ({ ...evan, storyAction })),
      { ...morgan, storyAction: 'work-loop' },
      ...['awaken', 'supported-stand'].map(storyAction => ({ ...JOAN, storyAction })),
    ];
  }

  /**
   * 퀘스트 14 버티기 한 프레임: 결계 안에 들어서면 경고 뒤 권속이 일어서고, MistHoldout이 진행을 맡는다.
   * 시온이 쓰러지는 것만 보통 죽음(잔광)이고, 나머지 실패는 대사 뒤 버티기를 처음부터 다시 한다.
   */
  private updateHoldout(time: number): void {
    if (this.holdoutReloadAt !== undefined) {
      this.holdout?.update(time, false);
      if (time >= this.holdoutReloadAt) {
        this.holdoutReloadAt = undefined;
        const at = { x: this.player.x, y: this.player.y };
        this.travel({ to: this.mapId, arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
      }
      return;
    }
    if (!holdoutActive(this.quests, this.mapId) || !this.player.alive) return;
    if (!this.holdout && this.holdoutWarningEnd === undefined && this.holdoutReloadAt === undefined
      && insideArena(HOLDOUT_ARENA, this.player.x, this.player.y)) {
      this.holdoutWarningEnd = time + BOSS.warningMs;
      this.bossHud?.showWarning('안개를 잣는 자', time, '종이 걸릴 때까지 버티세요');
      this.openArena(HOLDOUT_ARENA);
      this.cameras.main.shake(BOSS.warningMs * 0.3, 0.003);
      for (const e of this.enemies) if (e.character.alive && e.kind !== 'mist-weaver') e.kill();
      this.hud.showCallout('사당 마당의 안개가 한데 뭉친다!');
    }
    if (this.holdoutWarningEnd !== undefined) {
      this.bossHud?.updateWarning(time);
      if (time < this.holdoutWarningEnd) return;
      this.holdoutWarningEnd = undefined;
      this.bossHud?.hideWarning();
      this.closeArena();
      this.startHoldout(time);
    }
    const holdout = this.holdout;
    if (!holdout) return;
    const dodging = this.dodgeProgress < 1 || time <= this.dodgeUntil + DODGE.graceMs;
    holdout.update(time, dodging);
    const caught = holdout.threads.holds(this.player);
    if (caught) this.player.setMotion(false);
    if (holdout.busy) this.bossHud?.setHoldout(holdout.progress, holdout.label, holdout.detail);
  }

  private startHoldout(time: number): void {
    const evan = this.npcs.find(n => n.def.id === 'evan');
    const morgan = this.npcs.find(n => n.def.id === 'morgan');
    const stage = this.islandStage;
    if (!evan || !morgan || !stage) return;
    const caster = new Enemy(this, 'mist-weaver', 1500, 600, 14);
    this.enemies.push(caster);
    this.storyEnemies.add(caster);
    this.holdoutCaster = caster;
    const sprite = caster.character.sprite;
    if (!(sprite instanceof MonsterSprite)) return;
    for (const npc of [evan, morgan]) this.interactables = this.interactables.filter(spot => spot !== npc.spot);
    this.holdout = new MistHoldout(this, caster.character, sprite, this.player, evan, morgan, stage, {
      placeCaster: at => caster.character.placeAt(at.x, at.y),
      showCaster: visible => caster.character.setVisible(visible),
      showCallout: text => this.hud.showCallout(text),
      push: direction => {
        this.player.knockback.set(direction.x * ENEMY.knockback * 1.6, direction.y * ENEMY.knockback * 1.6 * VERTICAL_SPEED_RATIO);
        this.attackLunge = undefined;
      },
      bind: () => this.stopForMistBind(),
      damage: () => {
        const { taken, died } = this.hurtPlayer(caster, 6, '고치 감기', true);
        this.showDamage(this.player.x, this.player.y - 125, taken, '#dec7ff', 37, 0);
        if (died) this.onPlayerDeath();
      },
      fail: failure => this.failHoldout(failure),
      succeed: () => this.finishHoldout(),
    }, time);
    this.impacts.screenFlash(0x1a1030, 0.3, 260);
    this.hud.showCallout('안개를 잣는 자가 일어선다 · 종이 걸릴 때까지 지키세요');
  }

  /** 시온이 쓰러지지 않은 실패: 그 장면의 대사 뒤 버티기를 처음부터 다시 한다(잔광 없음, 잃는 것 없음). */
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

  /** 종이 걸리고 매듭이 묶였다: 종이 울려 권속이 가라앉고, 고치가 이슬처럼 풀린다. */
  private finishHoldout(): void {
    const time = this.now;
    this.holdout?.ringBell(time);
    this.islandStage?.releaseCocoons();
    this.bossHud?.hideBar();
    this.liftArena();
    this.impacts.screenFlash(0xfff1c8, 0.45, 420);
    this.cameras.main.shake(260, 0.004);
    this.hud.showCallout('청동 종이 울렸다 · 안개를 잣는 자가 가라앉는다');
    this.questEvent({ type: 'kill', map: this.mapId, monster: 'mist-weaver', encounter: 'mist-holdout' });
    // 종소리가 가라앉으면 깨어난 사람들과 조안이 있는 사당 마당으로 다시 연다.
    this.holdoutReloadAt = time + 2600;
  }

  private updateMistWeaver(time: number): void {
    const fight = this.mistWeaver;
    if (!fight || !this.player.alive) return;
    const { caster, evan, threads, effects, clones } = fight;
    effects.update(time, this.dodgeProgress < 1 || time <= this.dodgeUntil + DODGE.graceMs);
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
      this.hud.showCallout('분신 · 매듭과 고치를 지키세요');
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
      this.hud.showCallout('발이 묶였다 · 공격으로 실을 베세요');
    } else if (caught === evan) this.hud.showCallout('에반이 묶였다 · 가까이서 실을 베세요');
  }

  private onAttackKeyDown(): void {
    // JustDown은 같은 프레임의 keyup에서 지워지므로 눌림 이벤트를 별도로 기억한다.
    this.keyboardAttackPressed = true;
  }

  private onBlockKeyDown(_key: Phaser.Input.Keyboard.Key, event?: KeyboardEvent): void {
    if (event?.repeat) return;
    // 히트스톱 중이나 같은 프레임에 빠르게 눌렀다 뗀 L 입력이 Key.onUp에서 지워지지 않도록 래치한다.
    this.keyboardBlockPressed = true;
  }

  private clearAttackInput(): void {
    this.attackBufferedUntil = undefined;
    this.keyboardAttackPressed = false;
    this.keyboardBlockPressed = false;
    this.parryBufferLeft = 0;
    this.attackButton?.consumePress();
    this.blockButton?.consumePress();
    for (const button of this.skillButtons) button.consumePress();
  }

  /** 포커스 이탈·메뉴·컷신 진입/종료 시 조이스틱·차지 패링·대기 입력을 모두 깔끔히 비운다. */
  private clearHoldInputs(): void {
    this.clearAttackInput();
    this.joystick?.release();
    this.attackButton?.release();
    this.dodgeButton?.release();
    this.blockButton?.release();
    this.potionButton?.release();
    this.resonanceButton?.release();
    for (const button of this.skillButtons) button.release();
    this.dodgeButton?.consumePress();
    this.resonanceButton?.consumePress();
    this.pauseButton?.consumePress();
    this.characterButton?.consumePress();
    this.clearQuickItemInput();
    this.chargeHoldStart = undefined;
    this.chargeParryReady = false;
    this.parryWhiffDeferred = false;
  }

  private wantsAttack(time = this.now): boolean {
    return this.primaryAction === 'attack' && !this.suppressAttackUntilRelease && (this.attackButton.isDown || this.attackKeys.some((key) => key.isDown) ||
      (this.attackBufferedUntil !== undefined && time <= this.attackBufferedUntil));
  }

  /** 회피 시작. 조이스틱 방향으로, 입력이 없으면 바라보는 쪽으로 미끄러진다. */
  private startDodge(time: number, input: Phaser.Math.Vector2): void {
    const player = this.player;
    this.dismissHint();
    this.clearAttackInput();
    this.blocking = false;
    this.parryUntil = 0;
    this.parryMultiUntil = 0;
    this.parryGraceUntil = 0;
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.parryMultiHitEnemies.clear();
    player.endAttack();
    this.attackTrace = undefined;
    this.attackLunge = undefined;
    this.comboStage = 0;

    const hero = player.sprite;
    const facing = dodgeFacingFor(input.x, input.y, hero instanceof HeroSprite ? hero.lookDirection : player.facing < 0 ? 'left' : 'right');
    const direction = attackVector(facing);
    this.dodgeDirection.set(direction.x, direction.y);
    player.face(direction.x);
    if (hero instanceof HeroSprite) hero.setAttackFacing(facing);

    this.dodgeUntil = time + DODGE.durationMs;
    this.dodgeProgress = 0;
    this.dodgeStartedAt = time;
    this.impacts.dust(player.x, player.y, 5, time, 50);
    this.dodgeOrigin.x = player.x;
    this.dodgeOrigin.y = player.y;
    this.justDodged = false;
    // 민첩(DEX)이 높을수록 회피를 빨리 다시 쓴다.
    this.dodgeReadyAt = time + this.dodgeCooldownMs();
    this.questEvent({ type: 'dodge' });
    this.nextAttackAt = Math.max(this.nextAttackAt, this.dodgeUntil);
    this.nextGhostAt = 0;
    player.invulnerableUntil = Math.max(player.invulnerableUntil, this.dodgeUntil + DODGE.graceMs);
    player.knockback.set(0, 0);
    player.setDodging(true);
    this.dodgeButton.setEnabled(false);
  }

  private updateDodge(time: number): void {
    const player = this.player;
    const elapsed = time + 1e-6 >= this.dodgeUntil
      ? DODGE.durationMs : time - (this.dodgeUntil - DODGE.durationMs);
    const progress = dodgeDistanceRatio(elapsed / DODGE.durationMs);
    const distance = (progress - this.dodgeProgress) * DODGE.distance;
    this.dodgeProgress = progress;
    const next = this.walkArea.move(
      player.x,
      player.y,
      this.dodgeDirection.x * distance,
      this.dodgeDirection.y * distance * VERTICAL_SPEED_RATIO,
      this.scratch,
    );
    player.placeAt(next.x, next.y);

    if (time >= this.nextGhostAt) {
      this.nextGhostAt = time + 45;
      if (player.sprite instanceof HeroSprite || player.sprite instanceof Phaser.GameObjects.Sprite) {
        this.effects.spawnGhost(player.sprite, player.x, player.y, player.y - 1, time);
      }
    }
  }

  private startAttack(time: number, inputX: number, inputY = 0): void {
    const player = this.player;
    const counter = time <= this.counterUntil;
    if (counter) this.counterUntil = 0;
    const riposte = !counter && isParryRiposteActive(time, this.parryRiposteUntil);
    this.parryRiposteUntil = 0;
    this.parryMultiUntil = 0;
    this.parryGraceUntil = 0;
    this.parryMultiHitEnemies.clear();
    this.moveVel.vx = 0;
    this.moveVel.vy = 0;
    if (time > this.comboExpiresAt || riposte) this.comboStage = 0;
    // 저스트 회피 직후의 반격은 전용 3타 돌진 일섬, 정밀 패링 직후 발도 반격은 초고속 1타 발도 스텝으로 발동한다.
    const stage = counter ? PLAYER.combo.length - 1 : riposte ? 0 : this.comboStage;
    const combo = PLAYER.combo[stage];
    this.attackStartedAt = time;
    this.attackStageActive = stage;
    this.nextAttackAt = time + combo.intervalMs;
    this.comboExpiresAt = this.nextAttackAt + PLAYER.comboWindowMs;
    this.comboStage = counter ? 0 : (stage + 1) % PLAYER.combo.length;
    this.dismissHint();
    if (stage === PLAYER.combo.length - 1) this.questEvent({ type: 'finisher' });

    const hero = player.sprite;
    if (!(hero instanceof HeroSprite)) return;
    let facing = attackFacingFor(hero.lookDirection, player.facing);
    let targetDist: number | undefined;
    const manualInput = Math.hypot(inputX, inputY) > 0.25;
    // Input wins. Otherwise retain the last facing unless an aimable enemy is nearby.
    if (manualInput) {
      facing = attackFacingFor(movementFacing(inputX, inputY, hero.lookDirection, false), player.facing);
    } else {
      let nearest = counter ? ATTACK_FEEL.counterRushRange : PLAYER.autoFaceRange;
      // 반격 돌진 일섬은 방금 패링·회피한 적을 최우선으로 추적한다.
      if (counter && this.counterTarget && this.counterTarget.character.alive && !this.counterTarget.untouchable) {
        const tc = this.counterTarget.character;
        const rawDx = tc.x - player.x, rawDy = tc.y - player.y;
        const dist = Math.hypot(rawDx, rawDy / VERTICAL_SPEED_RATIO);
        if (dist <= ATTACK_FEEL.counterRushRange) {
          nearest = dist;
          targetDist = dist;
          // 8방향 막기·적 조준과 같은 화면 각도(rawDx, rawDy)로 방향을 맞춰 자동 조준 직후 막기가 어긋나지 않게 한다.
          facing = movementFacing(rawDx, rawDy, hero.lookDirection, false);
        }
      }
      const held = this.mistThreads?.target;
      if (held && held !== player && targetDist === undefined) {
        const rawDx = held.x - player.x, rawDy = held.y - player.y;
        const distance = Math.hypot(rawDx, rawDy / VERTICAL_SPEED_RATIO);
        if (distance < nearest) {
          nearest = distance;
          facing = movementFacing(rawDx, rawDy, hero.lookDirection, false);
        }
      }
      if (targetDist === undefined) {
        for (const enemy of this.enemies) {
          const c = enemy.character;
          if (!c.alive || enemy.untouchable || enemy === this.mistWeaver?.caster || enemy === this.holdoutCaster) continue;
          const rawDx = c.x - player.x, rawDy = c.y - player.y;
          const candidate = movementFacing(rawDx, rawDy, hero.lookDirection, false);
          const distance = Math.hypot(rawDx, rawDy / VERTICAL_SPEED_RATIO);
          if (distance < nearest) {
            nearest = distance;
            if (counter) targetDist = distance;
            facing = candidate;
          }
        }
      }
    }
    this.counterTarget = undefined;

    const direction = attackVector(facing);
    if (counter && manualInput && targetDist === undefined) {
      let best = ATTACK_FEEL.counterRushRange;
      for (const enemy of this.enemies) {
        const c = enemy.character;
        if (!c.alive || enemy.untouchable) continue;
        const dx = c.x - player.x, dy = (c.y - player.y) / VERTICAL_SPEED_RATIO;
        const dist = Math.hypot(dx, dy);
        if (dist < best && (dx * direction.x + dy * direction.y) > 0) {
          best = dist;
          targetDist = dist;
        }
      }
    }

    const lungeDistance = counterLungeDistance(combo.lungeDistance, targetDist, counter)
      + (riposte ? BLOCK.riposteLungeBonus : 0);
    player.face(direction.x);
    hero.setAttackFacing(facing);
    player.playAttack(stage + 1);
    if (counter) {
      this.combatAudio.playSwing(stage, true, this.resonating);
      this.impacts.dust(player.x, player.y, 7, time, 55);
      this.effects.spawnGhost(hero, player.x, player.y, player.y - 1, time, 0x7ee0ff, 0.45);
    } else if (riposte) {
      this.impacts.mistStep(player.x, player.y, direction.x, direction.y, time, true);
      this.effects.spawnGhost(hero, player.x, player.y, player.y - 1, time, 0x9ceeff, 0.42);
    }
    this.attackLunge = { startedAt: time, stage, direction, progress: 0, distance: lungeDistance, counter, nextGhostAt: time + 24 };
    // 칼에 담긴 힘(피격·불완전 막기 전까지 유지)만큼 일반 칼질이 세진다. 3단이고 아직 속성을 싣지 않았으면 첫 명중에 싣는다.
    const absorbed = activeAbsorb(this.absorb);
    if (absorbed && elementReady(absorbed)) this.effects.spawnGhost(hero, player.x, player.y, player.y - 1, time, ABSORB_LOOK[absorbed.element].color, 0.4);
    this.attackTrace = { startedAt: time, stage, direction, previous: hero.getBlade(), elapsed: 0, hit: new Set(), counter, riposte, absorb: absorbed };
  }

  /** 전진 진행도의 차이를 적용해 프레임 속도와 관계없이 같은 거리를 이동한다. */
  private updateAttackLunge(time: number): void {
    const lunge = this.attackLunge;
    if (!lunge) return;
    if (!this.player.alive || !this.player.isAttacking || (this.mistThreads?.holds(this.player) || this.mistEffects?.bound)) {
      this.attackLunge = undefined;
      return;
    }
    const combo = PLAYER.combo[lunge.stage];
    const progress = lungeProgress(time - lunge.startedAt, combo.lungeStartMs, combo.lungeEndMs);
    const distance = (progress - lunge.progress) * lunge.distance;
    lunge.progress = progress;
    // 몸 간격(combat/spacing.ts): 앞의 적과 몸이 겹치기 직전에 전진을 멈춘다.
    let moveX = distance * lunge.direction.x, moveY = distance * lunge.direction.y * VERTICAL_SPEED_RATIO;
    const bodies = this.enemies.filter((e) => e.character.alive && e.state !== 'dead').map((e) => e.character);
    const keep = spacingStepScale(this.player, moveX, moveY, bodies);
    moveX *= keep; moveY *= keep;
    const next = this.walkArea.move(this.player.x, this.player.y, moveX, moveY, this.scratch);
    this.player.placeAt(next.x, next.y);
    // 반격 돌진 일섬과 3타 마무리 전진 중 잔상을 남겨 속도감을 살린다.
    if (progress > 0.05 && progress < 0.95 && time >= lunge.nextGhostAt && this.player.sprite instanceof HeroSprite) {
      if (lunge.counter) {
        lunge.nextGhostAt = time + 26;
        this.effects.spawnGhost(this.player.sprite, this.player.x, this.player.y, this.player.y - 1, time, 0x7ee0ff, 0.44);
      } else if (lunge.stage >= 2) {
        lunge.nextGhostAt = time + 44;
        this.effects.spawnGhost(this.player.sprite, this.player.x, this.player.y, this.player.y - 1, time, 0xffcf82, 0.28);
      }
    }
    if (progress === 1) this.attackLunge = undefined;
  }

  /** 시각 효과와 명중 판정이 같은 검날 좌표를 사용한다. 적마다 한 공격에 한 번만 맞는다. */
  private updateAttackTrace(time: number): void {
    const trace = this.attackTrace;
    const player = this.player;
    const rig = player.sprite;
    if (!trace) return;
    if (!player.alive || !player.isAttacking || !(rig instanceof HeroSprite)) {
      this.attackTrace = undefined;
      return;
    }
    const combo = PLAYER.combo[trace.stage];
    const elapsed = time - trace.startedAt;
    const current = rig.getBlade();
    const previous = trace.previous;
    trace.previous = current;
    const lastElapsed = trace.elapsed;
    trace.elapsed = elapsed;
    const end = combo.hitDelayMs + PLAYER.hitWindowMs;
    const strikeAt = strikePoseStart(trace.stage, rig.activeAttackFacing);
    const swingAt = swingCueAt(trace.stage, strikeAt);
    if (!trace.counter && lastElapsed < swingAt && elapsed >= swingAt) {
      this.combatAudio.playSwing(trace.stage, false, this.resonating);
    }
    // Keep updating the trail briefly through follow-through after the hit window closes.
    const visualEnd = end + 36;
    // 안개를 담은 칼은 칼끝이 안개로 길어진다: 보이는 자국과 판정 모두 길어진 칼로 잰다.
    const reach = absorbReach(trace.absorb);
    const longer = (b: Blade): Blade => reach === 1 ? b
      : { base: b.base, tip: { x: b.base.x + (b.tip.x - b.base.x) * reach, y: b.base.y + (b.tip.y - b.base.y) * reach } };
    const visualSweep = attackBladeSweep(longer(previous), longer(current), lastElapsed, elapsed, strikeAt, visualEnd);
    if (elapsed >= visualEnd) this.attackTrace = undefined;
    if (visualSweep) {
      // 위쪽 3타 찌르기는 원근으로 짧은 칼 위에 빛줄기를 얹어야 보인다(칼은 몸 뒤, 빛줄기는 몸 앞).
      const upThrust = trace.stage === 2 && rig.activeAttackFacing === 'up';
      const behind = (rig.activeAttackFacing === 'up' && !upThrust) || (trace.stage === 0
        && rig.activeAttackFacing !== 'down' && rig.activeAttackFacing !== 'up');
      const style = attackTrailStyle(trace.stage, trace.counter, this.resonating, trace.riposte);
      const thrustReach = upThrust ? UP_THRUST_REACH : trace.counter ? 1.38 : 1;
      const arcOrigin = { x: player.x, y: player.y - 78 };
      const absorbTier = trace.absorb?.tier ?? 0;
      const absorbColor = trace.absorb ? ABSORB_LOOK[trace.absorb.element].color : undefined;
      trace.effect ??= this.effects.beginAttack(
        trace.stage, trace.startedAt + strikeAt, trace.startedAt + visualEnd,
        strikeAt, player.y + (behind ? -4 : 4), thrustReach, style, rig.equippedWeapon,
        { origin: arcOrigin, direction: trace.direction, absorbTier, absorbColor },
      );
      // The samples stop at visualEnd, but the visible end must meet the displayed sword on that render.
      this.effects.drawAttack(trace.effect, visualSweep, time, longer(current), arcOrigin);
      if (trace.stage < 2 && !trace.mistSparksShown) {
        trace.mistSparksShown = true;
        const sparkColor = trace.riposte ? 0x9ceeff : absorbColor ?? (this.resonating ? 0xffe066 : 0xbce8ff);
        this.impacts.slashMistSparks(
          arcOrigin.x + trace.direction.x * 78,
          arcOrigin.y + trace.direction.y * VERTICAL_SPEED_RATIO * 60,
          trace.direction.x,
          trace.direction.y * VERTICAL_SPEED_RATIO,
          sparkColor,
          trace.riposte ? 7 : 4 + absorbTier,
          time,
        );
      }
      if ((trace.stage === 2 || trace.counter) && !trace.coneShown) {
        trace.coneShown = true;
        this.impacts.thrustCone(current.tip.x, current.tip.y, trace.direction.x, trace.direction.y * VERTICAL_SPEED_RATIO,
          trace.counter ? 0x8ee4ff : absorbColor ?? (this.resonating ? 0xffe066 : 0xffbe6b), time);
      }
    }

    const sweep = attackBladeSweep(longer(previous), longer(current), lastElapsed, elapsed, strikeAt, end);
    if (!sweep) return;
    if (this.holdout) {
      const cut = this.holdout.cut(sweep, time, !!trace.cutCocoon);
      if (cut.cutCocoon) trace.cutCocoon = true;
      if (cut.scattered && this.holdoutCaster) {
        const c = this.holdoutCaster.character;
        this.impacts.impact(c.x, c.y - 90, trace.direction.x, trace.direction.y, 'normal', time, c.y);
      }
    }
    this.mistWeaver?.clones.cut(sweep, time);
    if (this.mistWeaver?.effects.bound && !trace.cutCocoon) {
      trace.cutCocoon = true;
      this.mistWeaver.effects.strikeCocoon(time);
    }
    if (this.mistWeaver?.threads.cutWithBlade(player, sweep, time)) this.hud.showCallout('안개 실을 끊었다');
    const finisher = trace.stage === PLAYER.combo.length - 1;
    let heaviest: StrikeHitKind | undefined;
    let internalRecovered = false;
    let hitCount = 0;
    let killedCount = 0;
    let bossKilled = false;
    let staggerBroke = false;
    const cutAngle = Math.hypot(sweep.current.tip.x - sweep.previous.tip.x, sweep.current.tip.y - sweep.previous.tip.y) > 4
      ? Math.atan2(sweep.current.tip.y - sweep.previous.tip.y, sweep.current.tip.x - sweep.previous.tip.x)
      : Math.atan2(trace.direction.y * VERTICAL_SPEED_RATIO, trace.direction.x);
    for (const enemy of this.enemies) {
      const c = enemy.character;
      if (!c.alive || enemy.untouchable || trace.hit.has(enemy)) continue;
      // Use a corridor around the locked attack direction, then test the visible blade.
      if (!insideAttackLane(c.x - player.x, c.y - player.y, trace.direction,
        PLAYER.attackLane, VERTICAL_SPEED_RATIO)) continue;
      const bounds = c.sprite.getBounds(this.boundsScratch);
      // 타격·패링 직후 시각적 납작해짐(hitSquash) 때문에 수평 베기가 머리 위로 빗나가지 않도록 최소 키는 원래 신장을 유지한다.
      const hitHeight = Math.max(bounds.height, enemy.stats.height);
      const hitCenterY = Math.min(bounds.centerY, c.y - hitHeight * 0.5);
      // 정면·대각선 공격 사거리 보정(3단 안개 흡수로 늘어난 사거리 reach도 함께 반영한다).
      const facing = rig.activeAttackFacing;
      const scaledReach = PLAYER.frontReach[trace.stage] * reach;
      const frontHit = facing === 'down'
        ? insideFrontReach(c.y - player.y, scaledReach, VERTICAL_SPEED_RATIO)
        : facing.startsWith('down-')
          ? insideDiagonalReach(c.x - player.x, c.y - player.y, scaledReach, VERTICAL_SPEED_RATIO)
          : facing.startsWith('up-') && (trace.stage === 2 || trace.counter)
            && insideUpDiagonalReach(c.x - player.x, c.y - player.y, scaledReach, VERTICAL_SPEED_RATIO);
      if (!frontHit && !bladeHitsEllipse(sweep.previous, sweep.current, { x: bounds.centerX, y: hitCenterY },
        bounds.width * 0.42 + PLAYER.bladeRadius, hitHeight * 0.42 + PLAYER.bladeRadius)) continue;
      trace.hit.add(enemy);
      // 서리 딱정벌레의 얼음 껍질: 정면에서 벤 칼은 튕겨 나간다(반격과 흡수한 힘을 푸는 칼은 껍질을 뚫는다).
      const elementHit = this.claimElement(trace, enemy);
      if (this.shellBlocked(enemy, trace.counter || elementHit, bounds.centerX, bounds.centerY)) continue;

      hitCount++;
      // 민첩(DEX)만큼 치명타 확률과 치명타 피해 배율이 오른다: 굴린 값을 확률 증가분만큼 낮춘다.
      const strike = strikeKind(trace.counter, finisher, Math.random() - (this.derived.critChance - HIT_FEEL.critChance));
      heaviest = heavierKind(heaviest, strike.kind);
      // 일섬은 저스트 회피 전용이며 흡수 단수에 영향받지 않고 기본 공격력의 정확히 3배 피해를 준다. 기절 중 적은 1.2배 피해를 입는다.
      const stageMultiplier = trace.counter ? JUST_DODGE.counterDamage : combo.damage;
      const absorbScale = trace.counter ? 1 : absorbDamageScale(trace.absorb?.tier ?? 0);
      const staggerScale = staggerDamageMultiplier(enemy.stagger);
      const damage = monsterDamageTaken(Math.round(Phaser.Math.Between(this.stats.damageMin, this.stats.damageMax) * stageMultiplier * critMultiplier(strike.crit, this.derived.critDamage) * this.resonanceDamage() * absorbScale * staggerScale), enemy.stats.defense);
      const died = c.hurt(damage);
      if (elementHit) this.releaseAbsorb(trace, enemy, bounds.centerX, bounds.centerY, died);
      if (died) {
        killedCount++;
        if (enemy === this.boss) bossKilled = true;
      }
      if (trace.counter) this.showDamage(c.x, c.y - 100, damage, '#9fdcff', 52, trace.direction.x);
      else if (strike.crit) this.showDamage(c.x, c.y - 100, damage, '#ffd23f', finisher ? 58 : 52, trace.direction.x);
      else this.showDamage(c.x, c.y - 100, damage, finisher ? '#ffb35a' : '#fff3c4', finisher ? 46 : 34, trace.direction.x);
      // 칼이 닿은 자리(몸 가운데)에서 섬광·불꽃과 베인 각도 그대로의 참격선이 튄다.
      const impactKind = strike.crit && strike.kind === 'finisher' ? 'finisher' : strike.kind;
      this.impacts.impact(bounds.centerX, bounds.centerY, trace.direction.x, trace.direction.y, impactKind, this.now, c.y);
      this.impacts.slashCut(bounds.centerX, bounds.centerY, cutAngle, impactKind, this.now);
      // 흡수 기운이 담긴 타격이나 3타 일섬 관통 끝단에서는 맑은 공명 파문이 터진다.
      const absorbTier = trace.absorb?.tier ?? 0;
      if (absorbTier > 0 || trace.stage === 2 || trace.riposte) {
        const rippleColor = trace.absorb ? ABSORB_LOOK[trace.absorb.element].color
          : trace.riposte ? 0x9ceeff : this.resonating ? 0xffe066 : 0xd6f2ff;
        this.impacts.resonanceRipple(bounds.centerX, bounds.centerY, rippleColor, Math.max(1, absorbTier, trace.stage === 2 ? 2 : 1), this.now, c.y);
      }
      // 1·2타 근접 명중 시 할로우나이트식 미세 탄성 반동(Micro-Recoil)으로 칼이 닿은 물리 촉감을 준다.
      if (!trace.recoiled) {
        trace.recoiled = true;
        const recoil = hitRecoilOffset(trace.direction.x, trace.direction.y, trace.stage, trace.counter);
        if (recoil.x !== 0 || recoil.y !== 0) {
          const bumped = this.walkArea.move(player.x, player.y, recoil.x, recoil.y * VERTICAL_SPEED_RATIO, this.scratch);
          player.placeAt(bumped.x, bumped.y);
        }
      }
      // 검으로 벨 때마다 쌓여 있던 내상이 일부 즉시 회복된다.
      if (this.internalDamage > 0) {
        const healAmt = trace.counter ? BLOCK.internalHealOnHit * 2 : BLOCK.internalHealOnHit;
        const healed = recoverInternal(player.hp, player.maxHp, this.internalDamage, healAmt);
        if (healed.recovered > 0) {
          player.hp = healed.hp;
          this.internalDamage = healed.internal;
          internalRecovered = true;
        }
      }
      const heavy = (strike.kind !== 'normal' ? HIT_FEEL.heavyKnockback : 1)
        * (elementHit && trace.absorb?.element === 'force' ? ABSORB.force.knockbackScale : 1);
      this.resolveEnemyHit(enemy, died, trace.direction.x, trace.direction.y, PLAYER.knockback * combo.knockback * heavy);
      // 정예·보스 노란색 게이지: 정밀 패링 기운(1·2·3단)이 모인 칼질로 맞힐 때 단수만큼 닳고, 0이 되면 기절한다.
      if (!died && !trace.counter && (trace.absorb?.tier ?? 0) > 0 && enemy.stagger) {
        const staggerHit = enemy.applyStaggerDamage(this.now, trace.absorb!.tier);
        if (staggerHit.broke) {
          staggerBroke = true;
          heaviest = heavierKind(heaviest, 'finisher');
          this.impacts.parryBurst(bounds.centerX, bounds.centerY, trace.direction.x, trace.direction.y, 'chainBreak', 3, this.now, c.y + 2);
          this.impacts.screenFlash(0xffe066, 0.18, 220);
          this.combatAudio.playChainBreak();
          this.hud.showCallout(`${enemy.stats.name} 기절!`, { color: '#ffe875', stroke: '#2a1600', scale: 1.38 });
          this.progressEffects.showPopup(c.x, c.y - (enemy.stats.height + 55), '기절!', '#ffe875');
        }
      }
    }
    if (internalRecovered) this.drawHud();
    if (hitCount > 0) this.bumpHitCombo(hitCount, trace.counter ? 'counter' : 'normal');
    if (heaviest) {
      const killed = killedCount > 0;
      const lastKill = killed && (bossKilled || this.enemies.every(e => !e.character.alive || e.kind === 'mist-weaver'));
      const [ms, intensity] = HIT_FEEL.shake[heaviest];
      this.cameras.main.shake(ms, intensity);
      this.hitStop(killed ? heavierKind(heaviest, 'kill') : heaviest);
      this.combatAudio.playHit(heaviest, killed, lastKill, trace.stage);
      const zoomPeak = Math.max(attackZoomPeak(heaviest, killed, lastKill), staggerBroke ? 1.065 : 1);
      if (zoomPeak > 1) this.triggerCameraZoom(zoomPeak, ATTACK_FEEL.zoomInMs, lastKill ? 240 : ATTACK_FEEL.zoomOutMs);
      if (lastKill) {
        this.parrySlowOutScaleVal = ATTACK_FEEL.lastKillSlowScale;
        this.parrySlowOutDur = ATTACK_FEEL.lastKillSlowMs;
        this.parrySlowOutLeft = ATTACK_FEEL.lastKillSlowMs;
      }
      if (heaviest === 'counter') {
        this.impacts.screenFlash(0x9fdcff, 0.16);
        if (trace.counter && !trace.counterCallout) {
          trace.counterCallout = true;
          this.hud.showCallout('반격 일섬!', { color: '#b4f0ff', stroke: '#0a2540', scale: 1.4 });
        }
      } else if (heaviest !== 'normal' || lastKill) {
        this.impacts.screenFlash(0xffffff, lastKill ? 0.14 : heaviest === 'finisher' ? 0.1 : 0.07);
      }
    }
  }

  /**
   * 서리 딱정벌레(monsterTypes의 shellBlocks)가 정면의 칼을 껍질로 막았으면 true. 막힌 자리에 차가운 불꽃과 "막힘"을 띄운다.
   * 피해·밀림은 없다.
   */
  private shellBlocked(enemy: Enemy, counter: boolean, x: number, y: number): boolean {
    const c = enemy.character;
    if (!(c.sprite instanceof MonsterSprite)) return false;
    if (!shellBlocks(enemy.kind, c.sprite.facingVector(), this.player.x - c.x, this.player.y - c.y, counter)) return false;
    this.combatAudio.playShellBlock();
    this.impacts.impact(x, y, Math.sign(c.x - this.player.x) || 1, 0, 'normal', this.now, c.y);
    this.progressEffects.showPopup(c.x, c.y - 140, '막힘', '#bfe8ff');
    return true;
  }

  /** 맞은 적의 뒤처리: 쓰러졌으면 경험치·퀘스트·전리품·처치 폭발, 아니면 밀려나고 움찔한다. */
  private resolveEnemyHit(enemy: Enemy, died: boolean, dirX: number, dirY: number, push: number): void {
    const c = enemy.character;
    if (died) {
      const wasBoss = enemy === this.boss;
      const recoveringStaff = this.mapId === 'river-road' && enemy.kind === 'water-magpie' && whiteFlowerStep(this.quests) === 3;
      const staff = recoveringStaff && c.sprite instanceof MonsterSprite ? c.sprite.takePilgrimStaff() : undefined;
      enemy.kill();
      if (staff) this.animatePilgrimStaffPickup(staff, c.x, c.y);
      const lastKill = wasBoss || this.enemies.every(e => !e.character.alive || e.kind === 'mist-weaver');
      this.impacts.splatter(c.x, c.y, enemy.color, this.now);
      this.impacts.killBurst(c.x, c.y, enemy.color, dirX, dirY, lastKill, this.now);
      const raid = this.raidEnemies.has(enemy);
      if (!raid && !this.storyEnemies.has(enemy) && enemy.kind !== 'swamp-lurker') this.enemyRespawns.push({ at: this.now + ENEMY.respawnMs, enemy });
      // 주인공이 몬스터보다 너무 높으면 경험치가 줄어든다.
      this.gainXp(xpForKill(enemy.stats.xp, enemy.level, this.progress.level), c.x, c.y - 185);
      const encounter = raid ? 'village-raid' as const : enemy.midBoss;
      // 3장 단계 2: 순례자를 둘러싼 미끄럼이만 센다(맵에 원래 사는 미끄럼이는 세지 않는다).
      const trapBound = (this.trapBoundUntil.get(enemy) ?? 0) > this.now;
      if ((!recoveringStaff || staff) && chapterThreeKillCounts(this.quests, this.mapId, enemy.kind, this.chapterThreeFoes.includes(enemy), trapBound)) {
        this.questEvent({ type: 'kill', map: this.mapId, monster: enemy.kind, ...(encounter ? { encounter } : {}) });
      } else if (snaresSet(this.quests, this.mapId) && enemy.kind === 'pondweed-creeper') {
        // 서브 「카야의 덫」: 덫에 묶이지 않은 덩굴이는 흩어졌다가 다시 뭉친다(세지 않는다).
        this.progressEffects.showPopup(c.x, c.y - 150, '흩어졌다… 덫에 묶어서 쳐야 한다', '#d8f0b0');
      }
      this.collectDrop(c.x, c.y, enemy);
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
      if (this.herb) this.herb = herbBonus(this.stats.maxHp);
      player.setMaxHp(this.stats.maxHp + this.herb, player.alive);
      this.hud.showCallout(`능력치 포인트 +${pointsLeft(result.level, this.character.alloc)} · 상태창에서 올려 보세요`);
      player.setLevel(result.level);
      this.hud.showLevelUp(result.level);
      this.progressEffects.levelUpBurst(player.x, player.y);
    }
    this.drawHud();
  }

  // ---------------------------------------------------------------- 일시정지·설정

  private buildPause(): void {
    this.settings = loadSettings(this.storage);
    this.pauseButton = new ActionButton(this, { x: 0, y: 0, radius: 30, label: 'II', color: 0x2a2018, fontSize: 22 });
    this.pauseMenu = new PauseMenu(this, {
      settings: this.settings,
      onResume: () => this.onResume(),
      onSettingsChange: (settings) => {
        this.applySettings(settings);
        saveSettings(this.storage, settings);
      },
      canExit: Capacitor.isNativePlatform(),
      // 게임 종료: 앱 화면만 닫으면(finish) 같은 프로세스에 이전 게임(그림·WebGL·게임 루프)이 남아,
      // 다시 켰을 때 두 게임 몫의 메모리로 버벅인다. 먼저 Phaser 게임을 완전히 정리하고 앱을 닫는다.
      onExit: () => window.setTimeout(() => {
        this.game.destroy(true);
        void App.exitApp();
      }, 0),
      stressLabel: () => `성능 테스트: ${this.stressCount ? `${this.stressCount}명` : '끔'}`,
      // 마을에서 사람 수를 바꿔 다시 시작한다. 끔 → 50 → 100 → 200 → 끔.
      onStress: () => this.scene.restart({ map: 'village', stress: nextStressCount(this.stressCount) }),
      onCharacter: tab => this.openCharacterPanel(tab, false, true),
    });
    this.pauseKeys = this.input.keyboard ? [this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC)] : [];
    // 안드로이드 뒤로가기: 바로 앱을 끄지 않고 일시정지 메뉴를 연다 (웹에서는 아무 일도 없다).
    try {
      this.backButtonListener = App.addListener('backButton', () => this.onBackButton());
      this.backButtonListener.catch(() => undefined);
    } catch {
      this.backButtonListener = undefined;
    }
    this.applySettings(this.settings);
  }

  private applySettings(settings: Settings): void {
    this.settings = settings;
    const buttons = sizeScale(settings.buttonSize);
    this.attackButton.setSizeScale(buttons);
    this.dodgeButton.setSizeScale(buttons);
    this.blockButton?.setSizeScale(buttons);
    this.potionButton?.setSizeScale(buttons);
    this.resonanceButton?.setSizeScale(buttons);
    for (const button of this.skillButtons) button.setSizeScale(buttons);
    this.joystick.setSizeScale(sizeScale(settings.joystickSize));
    this.justDodgeWindow = justDodgeWindowMs(settings.justDodgeTiming);
    if (this.pauseMenu) this.layout();
  }

  /** 뒤로가기 버튼: 메뉴가 열려 있으면 한 단계 뒤로, 아니면 일시정지. */
  private onBackButton(): void {
    if (this.opening) { this.opening.skip(); return; }
    if (this.awakenStage || this.restStage || this.traveling) return;
    if (this.kiteStage) {
      this.kiteStage.clearPull();
      if (this.pauseMenu.isOpen) this.pauseMenu.back();
      else this.openPause();
      return;
    }
    if (this.upgradeCelebration?.isOpen) { this.upgradeCelebration.confirm(); return; }
    if (this.dialogue?.isOpen) { this.dialogue.advance(); return; }
    if (this.deathPanel?.isOpen) { this.deathPanel.confirm(); return; }
    // 전투 가이드는 뒤로 가기로 넘기지 않는다(화면을 눌러야 넘어간다).
    if (this.guideCard?.isOpen || this.rangeGuide?.isOpen) return;
    if (this.storyChoice?.isOpen) { this.storyChoice.cancel(); return; }
    if (this.worldMap?.isOpen) { this.worldMap.close(); return; }
    if (this.questJournal?.isOpen) { this.questJournal.back(); return; }
    if (this.itemPanel?.isOpen) { this.itemPanel.close(); return; }
    if (this.characterPanel?.isOpen) { this.characterPanel.close(); return; }
    if (this.pauseMenu.isOpen) this.pauseMenu.back();
    else this.openPause();
  }

  private openPause(): void {
    this.clearHoldInputs();
    if (this.traveling || !this.player?.alive || this.opening || this.awakenStage || this.restStage || this.dialogue?.isOpen || this.deathPanel?.isOpen || this.guideCard?.isOpen || this.rangeGuide?.isOpen || this.upgradeCelebration?.isOpen) return;
    if (this.storyChoice?.isOpen) return;
    if (!this.pauseMenu || this.pauseMenu.isOpen || this.characterPanel?.isOpen || this.itemPanel?.isOpen || this.worldMap?.isOpen || this.questJournal?.isOpen) return;
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.setQuickButtonsVisible(false);
    this.pauseMenu.open();
  }

  /** 메뉴를 닫을 때 메뉴를 누르던 입력이 공격·회피·대화로 이어지지 않게 비운다. */
  private onResume(): void {
    const keepControlsHidden = !!(this.dialogue?.isOpen || this.upgradeCelebration?.isOpen || this.kiteStage);
    this.attackButton.setVisible(!keepControlsHidden);
    this.suppressAttackUntilRelease = true;
    this.pauseButton.setVisible(!keepControlsHidden);
    this.characterButton?.setVisible(!keepControlsHidden);
    this.setQuickButtonsVisible(!keepControlsHidden);
    this.clearHoldInputs();
    for (const key of [...this.dodgeKeys, ...this.talkKeys, ...this.attackKeys, ...this.blockKeys, ...this.mapKeys]) Phaser.Input.Keyboard.JustDown(key);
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
    if (!this.dialogue.isOpen || this.pauseMenu.isOpen) return;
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
    return isTownMap(this.mapId) && !this.inCombat() ? DODGE.townCooldownMs : DODGE.cooldownMs * this.derived.dodgeCooldown;
  }

  private inCombat(): boolean {
    return this.bossWarningEnd !== undefined
      || !!this.mistWeaver?.threads.active
      || !!this.mistWeaver?.effects.active
      || !!this.mistWeaver?.clones.active
      || this.holdoutWarningEnd !== undefined || !!this.holdout?.busy
      || this.enemies.some((e) => e.state === 'chase' || e.state === 'windup' || e.state === 'recover' || e.state === 'roar' || e.state === 'retreat' || e.state === 'volley' || e.state === 'veil' || e.state === 'dive');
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

  /** 지금 플레이어가 서 있는 건물 문 또는 실내 출구를 찾는다. 전투·회피·공격 중에는 띄우지 않는다. */
  private findDoorTarget(): Interactable | undefined {
    const player = this.player;
    if (!player?.alive || player.isAttacking || this.dodgeProgress < 1 || this.inCombat()) return undefined;
    const target = findInteractable(player.x, player.y, this.interactables);
    return target?.enter ? target : undefined;
  }

  private enterDoor(target: Interactable): void {
    const enter = target.enter;
    if (!enter || !isMapId(enter.to)) return;
    if (this.mapId === 'ferry-village' && ferryNight(this.quests)) {
      this.hud.showCallout('한밤중이다. 강가의 종소리부터 확인하자');
      return;
    }
    const locked = raidDoorBlock(this.quests, enter.to) ?? warehouseDoorBlock(this.quests, enter.to)
      ?? (isMapId(enter.to) ? islandBoatBlock(this.quests, this.mapId, enter.to) : undefined);
    if (locked) {
      this.clearHoldInputs();
      this.player.setMotion(false);
      this.attackButton.setVisible(false);
      this.hideTalkMarker();
      this.dialogue.open(locked, () => this.onResume());
      return;
    }
    this.hud.dismissHint();
    this.clearAttackInput();
    this.travel({ to: enter.to, arrive: enter.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: enter.at });
  }

  /** 대상을 먼저 찾아 주 행동 버튼을 전환하고, 전투 입력을 받기 전에 상호작용을 처리한다. */
  private updateInteraction(time: number): void {
    const player = this.player;
    if (this.opening) {
      this.attackButton.setVisible(false);
      this.hideTalkMarker();
      this.talkPressed();
      return;
    }
    const canInteract = player.alive && !player.isAttacking && this.dodgeProgress >= 1 && !this.mistEffects?.bound;
    const free = canInteract && !this.inCombat();
    const target = free ? findInteractable(player.x, player.y, this.interactables)
      : canInteract && this.mistWeaver && this.interactables.includes(SHRINE_BELL_SPOT)
        ? findInteractable(player.x, player.y, [SHRINE_BELL_SPOT]) : undefined;
    // 문·살펴보기 자리가 가리켜지면(문은 사각 문턱 범위로 닿는다) 사람을 고르지 않는다.
    const crowd = free && target?.id.startsWith('npc-') ? talkChoices(player.x, player.y, this.interactables) : [];
    this.focusCrowd(crowd, target);
    this.attackButton.setVisible(true);
    if (!target) this.setPrimaryAction('attack', '공격');

    const marker = this.talkMarker;
    if (!target) {
      this.hideTalkMarker();
      this.talkPressed(); // 대상이 없을 때 누른 키는 버린다
      return;
    }
    // 건물 문 앞에서는 "들어가기", 그 밖에는 "대화"
    const enter = target.enter;
    // 실내에서 바깥으로 나가는 문은 "나가기"
    const boat = enter?.boat;
    const leaving = enter && !enter.to.startsWith('in-') && !boat;
    const observingPatient = target.id === 'npc-linea' && !chapterCanTalk('linea', this.quests);
    const bridgeLever = target === FOREST_BRIDGE_LEVER;
    const passLadder = target === PASS_LADDER_TOP || target === PASS_LADDER_BOTTOM;
    const swampGate = target === SWAMP_GATE_LATCH || target === FERRY_GATE_LATCH;
    const swampDeck = target === SWAMP_DECK_WINCH;
    const inspecting = target.inspect || bridgeLever || passLadder || swampGate || swampDeck
      || target.id.startsWith('story-') || target === SHRINE_BELL_SPOT || target === SIA_APPARITION_SPOT || observingPatient;
    const action: ActionIcon = leaving ? 'exit' : enter ? 'enter' : inspecting ? 'inspect' : target.id.startsWith('rest-') ? 'rest' : target.id.startsWith('heal-') ? 'heal' : 'talk';
    const ladderLabel = !this.map.localShortcut ? '사다리 내리기' : target === PASS_LADDER_TOP ? '내려가기' : '올라가기';
    const label = swampGate ? (ferryBackGateUnlocked(this.quests) ? '문 빗장 열기' : '살펴보기') : swampDeck ? '데크 내리기' : passLadder ? ladderLabel : bridgeLever ? '다리 내리기' : leaving ? '나가기' : boat ? '배 타기' : enter ? '들어가기' : target === SHRINE_BELL_SPOT ? '종 울리기' : action === 'inspect' ? '살펴보기' : action === 'rest' ? '쉬기' : action === 'heal' ? '치료받기' : '대화';
    this.setPrimaryAction(action, label);
    marker.setText(swampGate ? '창고 뒷문' : swampDeck ? '나무 데크' : passLadder ? '쉼터 사다리' : bridgeLever ? '통나무 다리' : leaving ? '▼ 나가기' : enter ? `▲ ${enter.label}` : target.inspect?.label ?? '···');
    marker.setVisible(true).setPosition(target.x + (target.markerOffsetX ?? 0), target.y - target.markerHeight - 6 * Math.abs(Math.sin(time / 260)));
    this.doorVisuals?.updateBadge(marker, leaving ? 'exit' : enter ? 'enter' : 'talk');

    const pressed = this.attackButton.consumePress() || this.keyboardAttackPressed;
    const talk = this.talkPressed();
    if (pressed || this.attackButton.isDown || this.attackKeys.some(key => key.isDown)) this.suppressAttackUntilRelease = true;
    this.clearAttackInput();
    if (!pressed && !talk) return;
    if (bridgeLever) {
      this.lowerForestBridge();
    } else if (swampGate || swampDeck) {
      this.openFerrySwampShortcut(target);
    } else if (passLadder) {
      this.usePassLadder(target === PASS_LADDER_TOP);
    } else if (enter && isMapId(enter.to)) {
      this.enterDoor(target);
    } else if (target.inspect) {
      if (target.dialogue) this.openDialogue(target);
      else this.hud.showCallout(target.inspect.text);
    } else if (crowd.length >= 2) {
      // 여러 사람이 모여 있으면 누구와 이야기할지 고른다(가장 가까운 사람이 첫 번째).
      this.joystick.vector.set(0, 0);
      this.storyChoice?.pick(crowd.map(spot => ({
        label: this.npcs.find(npc => npc.spot === spot)?.def.name ?? '대화',
        onPick: () => this.openDialogue(spot),
      })));
    } else {
      this.openDialogue(target);
    }
  }

  /** 모여 있는 사람들의 이름표: 대화 버튼이 가리키는 사람만 밝게, 나머지는 흐리게, 하는 일 표시는 숨긴다. */
  private focusCrowd(crowd: readonly Interactable[], target: Interactable | undefined): void {
    const focused = new Set<Npc>();
    if (crowd.length >= 2) {
      for (const spot of crowd) {
        const npc = this.npcs.find(n => n.spot === spot);
        if (!npc) continue;
        npc.setTalkFocus(spot === target ? 'target' : 'other');
        focused.add(npc);
      }
    }
    for (const npc of this.crowdFocus) if (!focused.has(npc)) npc.setTalkFocus('none');
    this.crowdFocus = focused;
  }

  private openDialogue(target: Interactable, confirmed = false): void {
    if (this.storyChoice?.isOpen) return;
    const festival = this.quests['festival-eve'];
    const pendingTeonLunch = target.id === 'npc-rosetta' && festival?.status === 'active' && this.quests['teon-lunch']?.status === 'active';
    if (!confirmed && !pendingTeonLunch && target.id === 'npc-rosetta' && festival?.status === 'active') {
      this.clearAttackInput();
      this.storyChoice?.open(() => this.openDialogue(target, true));
      return;
    }
    if (target === SHRINE_BELL_SPOT && this.mistWeaver) {
      this.mistWeaver.threads.clear();
      this.mistWeaver.clones.clear();
      this.mistWeaver.effects.ringBell(this.now);
      this.interactables = this.interactables.filter(spot => spot !== target);
      this.hud.showCallout('청동 종이 울렸다 · 안개를 잣는 자가 가라앉는다');
      return;
    }
    if (target === SIA_APPARITION_SPOT && this.fogApparition) {
      this.clearHoldInputs();
      this.player.setMotion(false);
      this.hideTalkMarker();
      this.dialogue.open(DIALOGUES['fog-sia-illusion'], () => {
        this.interactables = this.interactables.filter(spot => spot !== target);
        this.fogApparition?.dissolve(this.now);
        this.onResume();
      });
      return;
    }
    if (target.id === HOME_BED_SPOT.id) {
      this.clearHoldInputs();
      if (!canRest(this.quests)) {
        this.hud.showCallout('지금은 쉴 때가 아니야');
        return;
      }
      this.storyChoice?.open(() => this.restWithPresentation('home'), {
        title: '시온의 집에서 쉬어 가기',
        text: '익숙한 내 침대에서 잠시 쉬어 갈까?',
        summary: `체력 회복  ·  ${this.player.hp} / ${this.player.maxHp} → ${this.player.maxHp} / ${this.player.maxHp}\n다음 시작 위치  ·  시온의 집`,
        hint: '휴식은 무료이며 퀘스트 진행과 시간대는 바뀌지 않습니다.',
        yes: '쉬어 가기', no: '돌아가기',
      });
      return;
    }
    if (target.id === CLINIC_BED_SPOT.id) {
      this.clearAttackInput();
      this.healAtClinic();
      return;
    }
    if (target.id.startsWith('story-')) {
      this.clearHoldInputs();
      this.player.setMotion(false);
      this.attackButton.setVisible(false);
      this.hideTalkMarker();
      const camera = this.cameras.main;
      const fork = target.id === 'story-island-fork' && !!this.islandStage;
      const hiddenForFork = fork ? this.children.list.filter((o): o is Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible =>
        'scrollFactorX' in o && o.scrollFactorX === 0 && 'visible' in o && o.visible === true && o !== this.chapterShade) : [];
      if (fork) {
        for (const object of hiddenForFork) object.setVisible(false);
        camera.stopFollow();
        camera.pan(target.x, target.y + 32, 300, 'Sine.easeInOut');
        this.islandStage?.showForkComparison(this.now);
      }
      this.dialogue.open(INSPECTION_LINES[target.id] ?? CHAPTER_TWO_INSPECTIONS[target.id] ?? [], () => {
        if (fork) {
          for (const object of hiddenForFork) if (object.active) object.setVisible(true);
          camera.startFollow(this.player, true, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y);
        }
        const spot = target.id.slice('story-'.length) as InspectSpot;
        const islandBefore = mistIslandStep(this.quests);
        this.questEvent({ type: 'inspect', spot, map: this.mapId });
        this.onResume();
        this.drawStoryProps();
        // 퀘스트 13: 시아의 환영은 웃으며 흩어지고, 고치를 찾으면 에반과 모르간을 사당 마당으로 불러온다.
        if (spot === 'sia-illusion') this.islandStage?.dissolveSia(this.now);
        // 3장 메인 2: 강길 끝 나루터에 닿으면 조안이 동료에서 빠져 잔교 끝에 선다(다음 단계에서 말을 건다).
        if (spot === 'willow-dock' && joanLeftParty(this.quests)) this.joanStaysAtDock();
        // 3장 메인 3: 느슨해진 덩굴을 끊으면 사람들을 꺼내고, 약초 차를 나눈 다음 날 아침으로 넘어간다.
        if (spot === 'loosened-vines' && gardenStep(this.quests) === 14) {
          this.transitionToMorning({ x: POND_FIRE.x + 150, y: POND_FIRE.y + 130 }, 'pond-village', { title: '다시 흐르는 아침', sub: '덩굴을 끊고 사람들을 꺼냈다 · 연못골' });
        }
        // 서브 「카야의 덫」: 동쪽 물꼬까지 트면 연못골로 내려가 아침을 맞는다(모닥불 곁의 카야).
        if (spot === 'outlet-east' && snareStep(this.quests) === 9) {
          this.transitionToMorning({ x: POND_FIRE.x + 150, y: POND_FIRE.y + 130 }, 'pond-village', { title: '다시 흐르는 샘', sub: '물꼬를 트고 연못골로 내려왔다' });
        }
        if (spot === 'island-cocoons' && islandBefore === 4 && mistIslandStep(this.quests) === 5) {
          this.transitionToMorning({ x: EVAN_AT_JOAN.x - 40, y: EVAN_AT_JOAN.y + 150 }, 'mist-island', { title: '사당 마당', sub: '에반과 모르간을 불러왔다' });
        }
        // 퀘스트 11: 종을 찾으면 등 뒤에서 창고 문이 열린다(모르간이 들어와 있고, 일꾼들은 물러났다).
        if (spot === 'warehouse-bell' && this.quests['missing-bronze']?.step === 3) {
          const at = { x: this.player.x, y: this.player.y };
          this.travel({ to: this.mapId, arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
        }
      });
      return;
    }
    const beforePhase = chapterPhase(this.quests);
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
    // 마을 사람이면 퀘스트 대화를 먼저 본다. 단, 축제 전야 중 도시락 심부름이 남았으면 도시락부터 건넨다.
    const npc = target.id.startsWith('npc-') ? target.id.slice(4) as NpcId : undefined;
    let quest = npc && chapterCanTalk(npc, this.quests) ? talkTo(npc, this.quests) : undefined;
    if (pendingTeonLunch) {
      const sub = talkTo('rosetta', { 'teon-lunch': this.quests['teon-lunch'] });
      if (sub) quest = { ...sub, state: { ...this.quests, 'teon-lunch': sub.state['teon-lunch'] } };
    }
    // 서브 7 "약값", 3장 메인 2 렌의 지도: 사려면 골드를 낸다. 모자라면 단계가 넘어가지 않고 평소 대사를 한다.
    const cost = quest?.stepDone?.cost;
    if (cost) {
      const purchase = quest?.stepDone?.purchase ?? { title: '약 사기', text: '기침에 듣는 약초 한 봉과 고약을 산다.', what: '약값' };
      if (this.inventory.gold < cost) {
        this.hud.showCallout(`골드가 모자란다 (${purchase.what} ${cost}골드)`);
        quest = undefined;
      } else if (!confirmed) {
        this.storyChoice?.open(() => this.openDialogue(target, true), {
          title: purchase.title, text: purchase.text,
          summary: `${purchase.what}  ·  ${cost}골드 (가진 골드 ${this.inventory.gold})`,
          yes: '사기', no: '그만두기',
        });
        return;
      }
    }
    const signLines = target.id === 'village-sign' ? villageSignDialogue(this.quests)
      : target.id === 'east-bank-trail' ? eastBankTrailDialogue(this.quests) : undefined;
    const lines = quest?.lines.length ? quest.lines
      : signLines ?? ((npc && (chapterTwoDialogue(npc, this.quests) ?? chapterDialogue(npc, this.quests))) || (target.dialogue ? DIALOGUES[target.dialogue] : []));
    const dialoguePoses = npc === 'sia' && quest?.progressed?.id === 'sia-knot'
      ? ['take-cord', 'first-wrap', 'second-wrap', 'finish-knot']
      // 퀘스트 8: 종을 치다 들킨 사내는 놀라 종을 내리고 고개를 숙인다(한 번 재생).
      : npc === 'bell-ringer' && quest?.progressed?.id === 'two-bells' ? BELL_RINGER_CAUGHT_POSES
      : npc && quest?.progressed?.id === 'missing-five' ? FERRY_WITNESS_POSES[npc] : undefined;
    const previousPose = talked?.currentStoryAction;
    this.dialogue.open(lines, () => {
      if (dialoguePoses) talked?.setStoryAction(previousPose);
      if (talked?.def.id === 'fishing-elder') talked.setStoryAction(talked.def.storyAction);
      if (npc === 'sia' && quest?.progressed?.id === 'sia-knot') talked?.release();
      // 서브 퀘스트는 의뢰를 다 들은 뒤 받을지 고른다. '나중에'를 고르면 받지 않은 채 남고, 다시 말을 걸면 또 묻는다.
      if (quest?.accepted && !quest.accepted.main) {
        this.offerSideQuest(quest.accepted, quest.state, () => this.afterTalk(target, undefined));
        return;
      }
      const oldFlaskHeal = flaskHeal(this.flask, questFlaskHealBonus(this.quests));
      if (quest) {
        const before = this.quests;
        this.quests = quest.state;
        this.saveQuests();
        this.grantStepRewards(before);
        if (cost) {
          this.inventory = addGold(this.inventory, -cost);
          this.saveInventory();
          this.refreshInventory();
          this.progressEffects.showPopup(player.x, player.y - 185, `-${cost} G`, '#ffd76a');
        }
        if (quest.next?.id === 'sia-knot' && this.mapId === 'village-north') {
          this.npcs.find(n => n.def.id === 'sia')?.placeAt(SIA_KNOT_SPOT.x, SIA_KNOT_SPOT.y);
        }
        const deferShade = quest.stepDone?.cutscene === 'night-bell'
          || quest.completed?.id === 'night-bell'
          || quest.completed?.id === 'two-bells' || !!quest.stepDone?.morning
          || (beforePhase === 'raid' && chapterPhase(this.quests) === 'aftermath');
        this.refreshQuests(deferShade);
      }
      // 퀘스트 8: 붙잡힌 사내는 모르간이 창고 쪽으로 데려간다.
      if (npc === 'bell-ringer' && quest?.stepDone?.npc === 'bell-ringer' && talked) this.sendNpcAway(talked, BELL_RINGER_LEAVE_PATH);
      // 단계 보상: 이 대화로 마친 단계가 기술을 가르쳐 주면 배운다(떠날 채비의 루안).
      if (quest?.stepDone?.rewardSkill) this.learnSkill(quest.stepDone.rewardSkill);
      const nextMorning = quest?.stepDone?.morning ? () => {
        this.applyRest('ferry-inn');
        if (quest.stepDone?.wake) this.transitionToMorning({ ...RIVERBANK_HERO }, 'ferry-village', quest.stepDone.wake);
        else this.transitionToMorning(REST_POINTS['ferry-inn'].at, FERRY_INN, THAT_NIGHT_MORNING);
      } : undefined;
      const oldCapacity = flaskMax(this.flask);
      const oldCharges = this.flask.left;
      if (quest?.stepDone?.rewardFlaskCharges && this.claimStepFlaskCharges() && flaskMax(this.flask) > oldCapacity) {
        this.refreshFlaskButton();
        this.showFlaskUpgrade(oldFlaskHeal, oldCapacity, oldCharges, nextMorning);
      } else {
        nextMorning?.();
      }
      // 그 자리에서 하룻밤을 보내는 단계(고개의 쉼터): 화면이 어두워졌다 밝아지며 쉰다.
      if (quest?.stepDone?.night) this.spendNight(this.mapId === 'in-willow-inn' ? 'willow-inn' : 'shelter');
      // 퀘스트 13·15: 모르간의 밀수선으로 안개 속을 건넌다.
      if (quest?.stepDone?.cutscene === 'island-crossing') {
        this.transitionToMorning({ ...ISLAND_LANDING }, 'mist-island', { title: '안개섬', sub: '모르간이 안개 속으로 노를 저었다', boat: 'island' });
      }
      if (quest?.stepDone?.cutscene === 'return-crossing') {
        this.transitionToMorning({ ...RIVERBANK_HERO }, 'ferry-village', { title: '다시 뜨는 배', sub: '깨어난 사람들을 싣고 나루로 돌아왔다', boat: 'rescue' });
      }
      // 퀘스트 14: 모르간과 말을 마치면 권속이 일어선다(갈림길에서 종을 메고 버티기를 시작한다).
      if (quest?.progressed?.id === 'mist-weaver' && mistWeaverStep(this.quests) === 1 && this.mapId === 'mist-island') {
        this.travel({ to: 'mist-island', arrive: { ...HOLDOUT_START }, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: HOLDOUT_START });
      }
      // 퀘스트 6: 방을 얻으면 여관의 밤, 물가에서 깨우면 깨어나는 연출
      if (quest?.stepDone?.cutscene === 'night-bell') this.startNightBell();
      if (quest?.stepDone?.cutscene === 'river-wake') this.startRiverWake();
      // 퀘스트 12: 추를 가져가면 이튿날 밤 대장간의 둔한 종소리
      if (quest?.stepDone?.cutscene === 'dull-bell') this.startDullBell();
      // 3장 메인 2: 나루터에서 작별한 조안이 작은 배를 저어 물길을 내려간다(그 뒤로는 물안개 나루에 있다).
      if (quest?.progressed?.id === 'river-end-promise' && quest.stepDone?.npc === 'joan') {
        this.transitionToMorning({ x: WILLOW_DOCK_END.x - 120, y: WILLOW_DOCK_END.y }, 'willow-village', { title: '강 끝의 약속', sub: '조안이 작은 배를 저어 물길을 내려갔다' });
      }
      // 서브 「아린의 화분」: 화분에 물을 준 밤이 지나 아침이 된다(꽃이 고개를 든다).
      if (quest?.progressed?.id === 'arin-flowerpot' && quest.stepDone?.npc === 'arin' && arinStep(this.quests) === 13) {
        this.transitionToMorning({ x: ARIN_POT.x - 130, y: ARIN_POT.y + 70 }, 'willow-village', { title: '이튿날 아침', sub: '도나의 집 앞 · 아린의 화분' });
      }
      // 퀘스트 11: 고백한 모르간을 데리고 강가의 에반에게 간다.
      if (quest?.stepDone?.moveTo === 'riverbank') {
        this.transitionToMorning({ ...RIVERBANK_HERO }, 'ferry-village', { title: '강가', sub: '모르간을 데리고 에반에게 갔다' });
      }
      if (quest?.completed) {
        this.hud.showCallout(`퀘스트 완료: ${quest.completed.title}${quest.next ? ` → ${quest.next.title}` : ''}`);
        this.gainXp(quest.completed.rewardXp, player.x, player.y - 185);
        this.giveRewards(
          quest.completed.rewardGold ?? 0,
          quest.completed.rewardItems ?? [],
          quest.completed.rewardGear ?? [],
          quest.completed.rewardPromote ?? [],
          quest.completed.rewardEnhance ?? [],
        );
        if (quest.completed.rewardSkill) this.learnSkill(quest.completed.rewardSkill);
        if (quest.completed.rewardFlask) this.applyFlaskReward(quest.completed.rewardFlask, oldFlaskHeal);
        // 퀘스트 14를 마치면 깨어난 사람들을 배에 태운 모래톱으로 옮긴다(퀘스트 15 단계 0: 모래톱의 모르간).
        if (quest.completed.id === 'mist-weaver') {
          this.transitionToMorning({ ...ISLAND_LANDING }, 'mist-island', { title: '모래톱', sub: '깨어난 사람들을 배에 태웠다' });
        }
        // 퀘스트 15: 조안과 배를 타고 동쪽 강변에 내려 2장을 마친다.
        if (quest.completed.id === 'rising-boat') {
          this.hud.showCallout(`퀘스트 완료: ${quest.completed.title} · 2장 끝 → 3장 ${quest.next?.title ?? ''}`);
          this.setCompanion('joan');
          this.npcs.find(n => n.def.id === 'joan')?.setVisible(false);
          this.interactables = this.interactables.filter(spot => spot.id !== 'npc-joan');
          this.startEastBankCrossing();
        }
        // 3장 메인 3: 남동쪽 갈림길에서 교단 방면을 바라보며 3장을 마친다.
        if (quest.completed.id === GARDEN_QUEST) {
          this.hud.showCallout(`퀘스트 완료: ${quest.completed.title} · 3장 끝`);
          this.transitionToMorning({ x: SOUTHEAST_FORK.x - 140, y: SOUTHEAST_FORK.y + 40 }, 'pond-village', { title: '흰 꽃이 지나간 길', sub: '3장 끝' });
        }
        // 퀘스트 8을 마치면 그날 밤으로 넘어간다(퀘스트 9: 진짜 종소리에 토비가 사라진다).
        if (quest.completed.id === 'two-bells') this.transitionToMorning({ ...FERRY_NIGHT_START }, 'ferry-village', THAT_NIGHT_CAPTION);
        // 종소리의 밤이 끝나면 여관에서 아침을 맞는다.
        if (quest.completed.id === 'night-bell') {
          this.applyRest('ferry-inn');
          this.transitionToMorning(REST_POINTS['ferry-inn'].at, FERRY_INN, NIGHT_BELL_MORNING);
        }
      } else if (quest?.accepted) {
        this.hud.showCallout(`새 퀘스트: ${quest.accepted.title}`);
      } else if (quest?.progressed) {
        const p = this.quests[quest.progressed.id]!;
        this.hud.showCallout(`${quest.progressed.title}: ${p.status === 'ready' ? '보고하러 가기' : currentObjective(quest.progressed, p).label}`);
      }
      this.afterTalk(target, quest);
      // 대화를 넘기려고 누른 공격 키가 닫힌 뒤 공격으로 이어지지 않게 한다.
      this.clearAttackInput();
      this.dodgeButton.consumePress();
      this.clearQuickItemInput();
      for (const key of this.dodgeKeys) Phaser.Input.Keyboard.JustDown(key);
      if (beforePhase !== chapterPhase(this.quests)) {
        const nextPhase = chapterPhase(this.quests);
        // 잔치가 시작되면 광장에서 수확제 연출을 본다.
        if (nextPhase === 'raid') {
          try { this.storage?.setItem(FESTIVAL_SAVE_KEY, 'pending'); } catch { /* 저장소가 막혀 있으면 연출 없이 습격으로 */ }
        }
        const at = mapPoint({ x: 1180, y: 1130 });
        if (beforePhase === 'raid' && nextPhase === 'aftermath') {
          this.transitionToMorning(at);
        } else {
          this.travel({ to: 'village', arrive: at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: at });
        }
      }
    }, dialoguePoses ? index => talked?.setStoryAction(dialoguePoses[Math.min(index, dialoguePoses.length - 1)]) : undefined);
  }

  /** 숨어들기 한 프레임: 칼질·구르기는 소리를 낸다. 붙잡히면 일꾼의 외침 뒤 창고 문 밖으로 쫓겨난다. */
  private updateStealth(time: number, dt: number): void {
    if (!this.stealth || this.traveling) return;
    const noisy = !!this.attackTrace || time < this.dodgeUntil;
    if (!this.stealth.update(time, dt, this.player, noisy)) return;
    this.clearHoldInputs();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.cameras.main.shake(220, 0.006);
    this.dialogue.open(WAREHOUSE_CAUGHT_LINES, () => {
      const exit = this.map.interactables.find(spot => spot.enter)?.enter;
      if (!exit || !isMapId(exit.to)) return this.onResume();
      this.travel({ to: exit.to, arrive: exit.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: exit.at });
    });
  }

  /**
   * 이야기 소품: 퀘스트 11 창고 구석의 종(천을 덮었다가 모르간이 나타나면 걷힌다)과 밀랍 자루, 상자 위의 장부,
   * 퀘스트 12 진흙 속 종의 추(진흙 아가리를 쓰러뜨린 뒤).
   */
  private drawStoryProps(): void {
    for (const image of this.storyProps ?? []) image.destroy();
    const props: Phaser.GameObjects.Image[] = this.storyProps = [];
    if (this.mapId === 'ferry-village' && risingBoatStep(this.quests) === 1) {
      const { x, y } = FISHER_REUNION;
      const reunion = this.add.image(x, y, FISHER_REUNION_ART)
        .setOrigin(.5, 1).setDepth(y).setName(FISHER_REUNION_ART);
      props.push(reunion.setScale(150 / reunion.height));
    }
    const bronze = this.quests['missing-bronze'];
    if (this.mapId === 'in-ferry-morgan-warehouse' && bronze && bronze.status !== 'done' && (bronze.step ?? 0) <= 5) {
      const { x, y } = WAREHOUSE_BELL;
      const revealed = (bronze.step ?? 0) >= 3 || bronze.status === 'ready';
      // 종(사람 키만 한 청동): 천을 걷었으면 추가 빈 입이 보인다. 옆에 노란 밀랍 자루.
      props.push(placeBronzeProp(this, revealed ? BRONZE_ART.bellBare : BRONZE_ART.bellCovered, x - 10, y - 24, 150));
      // 노란 밀랍 자루 (강가로 옮겨 가기 전인 단계 3까지만 창고에 남아 있다)
      if ((bronze.step ?? 0) < 4) props.push(placeBronzeProp(this, BRONZE_ART.wax, x + 66, y - 14, 64));
      const ledger = WAREHOUSE_LEDGER;
      props.push(placeBronzeProp(this, BRONZE_ART.ledger, ledger.x + WAREHOUSE_LEDGER_ART.dx, ledger.y + WAREHOUSE_LEDGER_ART.dy,
        WAREHOUSE_LEDGER_ART.height, ledger.y + 40));
    }
    const tongue = this.quests['bell-tongue'];
    if (this.mapId === 'reed-swamp' && tongue?.status === 'active' && tongue.step === 4) {
      const { x, y } = BELL_CLAPPER;
      props.push(placeBronzeProp(this, BRONZE_ART.clapperMud, x, y, 90, y - 40));
    }
  }

  /** 퀘스트 12의 둔한 종소리: 이튿날 밤 대장간에서 방앗간 젊은이가 종을 쳐 버린다(싸움 없음). */
  private startDullBell(): void {
    const apprentice = new Npc(this, { id: 'mill-apprentice', name: '방앗간 젊은이', role: '방앗간 일꾼', ...DULL_BELL.apprenticeDoor,
      height: 142, dialogue: 'npc-mill-apprentice', facing: 'up' });
    this.npcs.push(apprentice);
    const marta = () => this.npcById('marta');
    // 대장간 가운데에 내려놓은 사당 종: 천을 걷은 추 없는 종 → 마르타가 추를 달면 추를 단 종
    let bell = placeBronzeProp(this, BRONZE_ART.bellBare, DULL_BELL.bell.x, DULL_BELL.bell.y, 150);
    // 밤 그늘은 연출이 시작된 뒤에 만든다: 연출은 시작할 때 화면에 고정된 것을 모두 숨기기 때문이다.
    let night: Phaser.GameObjects.Graphics | undefined;
    {
      this.startCutscene(DULL_BELL_STEPS, NIGHT_BELL_WALK_SCALE, () => {
        bell.destroy();
        night?.destroy();
        this.opening = undefined;
        this.openingInput.set(0, 0);
        this.clearAttackInput();
        this.transitionToMorning({ ...DULL_BELL.hero }, FERRY_SMITHY, { title: '이튿날 아침', sub: '마르타의 대장간' });
      }, (name) => {
        if (name === 'marta-repair') marta()?.setStoryAction('bell-repair');
        else if (name === 'marta-stop') {
          marta()?.setStoryAction();
          bell.destroy();
          bell = placeBronzeProp(this, BRONZE_ART.bellWhole, DULL_BELL.bell.x, DULL_BELL.bell.y, 164);
        }
        else if (name === 'door') {
          this.cameras.main.shake(150, 0.003);
          this.impacts.screenFlash(0xdce6ef, 0.1, 140);
        } else if (name === 'strike') apprentice.setStoryAction('bell-strike');
        else if (name === 'dull') {
          this.nightBellStage?.bell();
          this.cameras.main.shake(500, 0.004);
          this.impacts.screenFlash(0x9aa5b0, 0.18, 600);
        } else if (name === 'apprentice-down') {
          apprentice.setStoryAction('head-bowed');
        }
      });
      // Phaser 4에서 반투명 Rectangle은 알파보다 훨씬 옅게 그려지므로 Graphics로 칠한다(chapterShade와 같다).
      night = this.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING)
        .fillStyle(0x0a1020, 0.45).fillRect(0, 0, this.scale.gameSize.width, VIEW_HEIGHT);
      this.nightBellStage = new NightBellStage(this);
      this.nightBellStage.layout(this.scale.gameSize.width);
    }
  }

  private spendNight(id: RestPointId): void {
    this.playRestStage(id, { overnight: true }, () => this.hud.showCallout(`${REST_POINTS[id].name} · 다음 날 아침`));
  }

  private restWithPresentation(id: RestPointId): void {
    if (this.traveling) return;
    if (!canRest(this.quests)) {
      this.hud.showCallout('지금은 쉴 때가 아니야');
      return;
    }
    this.playRestStage(id, {}, () => {
      const overnight = id === 'inn' || id === 'ferry-inn' || id === 'willow-inn';
      this.hud.showCallout(overnight ? '개운하게 일어났다 · 체력 회복' : '체력을 회복했다');
    });
  }

  private playRestStage(id: RestPointId, options: { overnight?: boolean; interrupted?: boolean }, finish: () => void): void {
    if (this.traveling) return;
    const player = this.player;
    const hp = player.hp, internal = this.internalDamage;
    // The quest night heals Sion, but the inn becomes a restart point only after the quest's morning.
    this.applyRest(id, !options.interrupted);
    this.clearHoldInputs();
    this.suppressAttackUntilRelease = true;
    this.traveling = true;
    player.knockback.set(0, 0);
    player.setMotion(false);
    this.attackButton.setVisible(false);
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.setQuickButtonsVisible(false);
    this.hideTalkMarker();

    const pose = id === 'home' ? { kind: 'seat' as const, at: { x: HOME_BED_SPOT.x, y: HOME_BED_SPOT.y - 12 } }
      : id === 'shelter' ? { kind: 'camp' as const, at: REST_POINTS.shelter.at, overnight: options.overnight }
      : { kind: 'sleep' as const, interrupted: options.interrupted };
    if (pose.kind !== 'sleep') player.setVisible(false);
    this.restStage = new RestStage(this, pose, {
      sound: cue => this.combatAudio.playRestCue(cue),
      recover: progress => {
        this.hud.setHp(Math.round(hp + (player.hp - hp) * progress), player.maxHp, this.herb, Math.round(internal * (1 - progress)));
      },
      finish: () => {
        this.restStage = undefined;
        player.setVisible(true);
        this.traveling = false;
        this.onResume();
        this.drawHud();
        finish();
      },
    });
  }

  /** 체력 회복과 다음 시작 자리 저장만 수행한다 (HUD 갱신·알림은 호출 측 타이밍에 맞춘다). */
  private applyRest(id: RestPointId, save = true): void {
    this.player.setMaxHp(this.player.maxHp, true);
    this.internalDamage = 0;
    this.internalHealCarry = 0;
    if (!save) return;
    try {
      this.storage?.setItem(REST_SAVE_KEY, serializeRestPoint(id));
    } catch {
      // 저장소를 쓸 수 없으면 쉬기만 한다.
    }
  }

  /** 쉬기: 체력을 채우고 다음 시작 자리로 저장한다. */
  private rest(id: RestPointId, callout?: string): void {
    if (!canRest(this.quests)) {
      this.hud.showCallout('지금은 쉴 때가 아니야');
      return;
    }
    this.applyRest(id);
    this.drawHud();
    this.hud.showCallout(callout ?? `푹 쉬었다 · 다음에는 ${REST_POINTS[id].name}에서 시작한다`);
  }

  /**
   * 치유소 침대: 체력을 채우고 둔화를 풀고, 약초 기운(최대 체력 보너스)을 준다.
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
    this.herb = herbBonus(this.stats.maxHp);
    this.player.setMaxHp(this.stats.maxHp + this.herb, true);
    this.internalDamage = 0;
    this.internalHealCarry = 0;
    this.slowedUntil = 0;
    this.slowSpeedScale = ASH_SLOW.speedScale;
    const refilled = this.refillFlask();
    this.drawHud();
    this.hud.showCallout(`치료를 받았다 · 약초 기운으로 최대 체력 +${this.herb} (맞기 전까지)${refilled > 0 ? ` · 물약 병 ${flaskMax(this.flask)}회 가득` : ''}`);
  }

  private loadRestPoint() {
    try {
      return parseRestPoint(browserStorage()?.getItem(REST_SAVE_KEY) ?? null);
    } catch {
      return undefined;
    }
  }

  // ---------------------------------------------------------------- 퀘스트와 미니맵

  /** 처치·마무리 일격처럼 퀘스트 목표를 채우는 일이 일어났을 때 */
  private questEvent(event: QuestEvent): void {
    const { state, updates } = recordEvent(this.quests, event);
    if (updates.length === 0) return;
    const before = this.quests;
    this.quests = state;
    this.saveQuests();
    this.grantStepRewards(before);
    this.refreshQuests();
    const u = updates[0];
    const p = this.quests[u.quest.id]!;
    this.hud.showCallout(u.ready ? `${u.quest.title} 목표 달성!`
      : u.count >= u.need ? `${u.quest.title}: ${currentObjective(u.quest, p).label}`
        : `${u.quest.title} ${u.count}/${u.need}`);
  }

  /** 머리 위 표시와 퀘스트 목록을 지금 상태로 맞춘다. */
  /**
   * 습격의 다음 무리: 지금 단계에 이 맵에 나올 권속이 있고 살아 있는 권속이 없으면 소환한다.
   * 장면을 만들 때와, 대화·처치로 퀘스트 단계가 바뀔 때마다 부른다.
   */
  private syncRaidEnemies(announce = true): void {
    // 축제 연출 동안에는 싸울 무리를 내지 않는다(연출이 끝나면 광장을 다시 열면서 나온다).
    if (this.playFestival) return;
    if ([...this.raidEnemies].some((e) => e.character.alive && e.state !== 'dead') || this.bossWarningEnd !== undefined) return;
    const spawns = raidSpawns(this.quests, this.mapId);
    if (spawns.length === 0) {
      this.bossAwaitingApproach = false;
      return;
    }
    // 보스는 "보스 등장" 경고를 띄운 뒤 나타난다(updateBoss).
    if (spawns.some((s) => s.boss)) {
      if (!this.player?.alive) return;
      if (this.bossAwaitingApproach && !announce) return;
      const bossPoint = spawns.find((s) => s.boss)!;
      // 패배·재진입·재접속으로 마을 북쪽에 들어왔을 때는 바로 결계에 가두지 않고, 전투 길목(460px)에 다가가면 시작한다.
      const deferOnEntry = !announce && (this.awakenOnCreate || this.fromTitle || this.arrival !== undefined);
      if (deferOnEntry && Math.hypot(this.player.x - bossPoint.x, this.player.y - bossPoint.y) > 460) {
        this.bossAwaitingApproach = true;
        return;
      }
      this.bossAwaitingApproach = false;
      this.pendingBoss = spawns;
      this.bossWarningEnd = this.now + BOSS.warningMs;
      this.bossHud?.showWarning(MONSTERS[bossPoint.key].name, this.now);
      // 결계는 다음 프레임(updateBoss)에 연다: 장면을 만드는 중이면 아직 병사와 HUD가 없다.
      this.arena = undefined;
      this.cameras.main.shake(BOSS.warningMs * 0.3, 0.003);
      return;
    }
    for (const point of spawns) {
      const enemy = new Enemy(this, point.key, point.x, point.y, point.level);
      this.enemies.push(enemy);
      this.raidEnemies.add(enemy);
    }
    if (announce) this.hud.showCallout('권속이 몰려온다!');
  }

  private refreshQuests(deferShade = false): void {
    if (this.player && !this.bossAwaitingApproach) this.syncRaidEnemies();
    if (this.player) {
      this.syncStoryPhantoms();
      this.syncRiverAnglers();
      this.syncChapterThreeFoes();
      this.syncRiverRoadPilgrims();
      this.syncPondPeople();
      this.syncGuestCompanion();
      this.syncPilgrimStaffCarriers();
    }
    this.backwoodStage?.sync(this.quests);
    this.arinPotStage?.sync(this.quests);
    if (!deferShade) this.drawChapterShade(this.scale.gameSize.width);
    this.syncFerryNight();
    this.syncFernCart();
    this.syncFerryInnRoof();
    if (this.storyProps) this.drawStoryProps();
    this.islandStage?.sync(this.quests);
    this.stages.sync(this.quests);
    this.ensureTutorialPracticeState();
    this.interactables = this.interactables.filter(spot => !spot.id.startsWith('story-'));
    for (const marker of this.storyMarkers) marker.destroy();
    this.storyMarkers = [];
    const subSpotIds = new Set([
      'story-wildflower', 'story-ancient-tablet', 'story-silver-herb-1', 'story-silver-herb-2', 'story-silver-herb-3', 'story-stream-pebble', 'story-clear-water',
      'story-pass-herb-1', 'story-pass-herb-2', 'story-pass-herb-3', 'story-pass-herb-4', 'story-pass-herb-5',
      'story-reed-bundle-1', 'story-reed-bundle-2', 'story-reed-bundle-3',
      'story-tangled-net-1', 'story-tangled-net-2', 'story-tangled-net-3',
      'story-pass-charcoal', 'story-shrine-lantern',
    ]);
    const spotLabels: Record<string, string> = {
      'story-wildflower': '◆ 하늘색 들꽃',
      'story-white-flower-mark': '◆ 흰 꽃 표식',
      'story-ancient-tablet': '◆ 석판 조각',
      'story-silver-herb-1': '◆ 은빛 풀',
      'story-silver-herb-2': '◆ 은빛 풀',
      'story-silver-herb-3': '◆ 은빛 풀',
      'story-stream-pebble': '◆ 반짝이는 조약돌',
      'story-clear-water': '◆ 맑은 개울물',
      'story-pass-herb-1': '◆ 고개 약초',
      'story-toby-trail-1': '◆ 맨발 자국',
      'story-toby-trail-2': '◆ 물가의 맨발 자국',
      'story-bronze-shard': '◆ 청동 부스러기',
      'story-pass-herb-2': '◆ 고개 약초',
      'story-pass-herb-3': '◆ 고개 약초',
      'story-pass-herb-4': '◆ 고개 약초',
      'story-pass-herb-5': '◆ 고개 약초',
      'story-reed-bundle-1': '◆ 마른 갈대 묶음',
      'story-reed-bundle-2': '◆ 마른 갈대 묶음',
      'story-reed-bundle-3': '◆ 마른 갈대 묶음',
      'story-tangled-net-1': '◆ 엉킨 그물',
      'story-tangled-net-2': '◆ 엉킨 그물',
      'story-tangled-net-3': '◆ 엉킨 그물',
      'story-pass-charcoal': '◆ 숯 자루',
      'story-shrine-lantern': '◆ 사당 등잔',
      'story-north-alley': '◆ 골목의 단서',
      'story-reed-kite': '◆ 갈대에 걸린 연',
      ...CHAPTER_THREE_SPOT_LABELS,
    };
    for (const spot of [...chapterSpots(this.quests, this.mapId), ...chapterTwoSpots(this.quests, this.mapId)]) {
      this.interactables.push(spot);
      if (spot.id === 'story-north-alley') {
        this.storyMarkers.push(
          this.add.image(spot.x - 19, spot.y + 10, 'alley-broken-lantern').setOrigin(.5, .94)
            .setScale(.15).setDepth(spot.y + 10).setName('alley-broken-lantern'),
          this.add.image(spot.x + 20, spot.y + 5, 'alley-sia-ribbon').setOrigin(.5, .94)
            .setScale(.085).setDepth(spot.y + 5).setName('alley-sia-ribbon'),
        );
      }
      // 갈대 묶음·엉킨 그물처럼 그 자리에 놓인 물건 그림 (story/chapterTwo.ts STORY_SPOT_ART)
      for (const art of CHAPTER_ONE_SPOT_ART[spot.id] ?? STORY_SPOT_ART[spot.id] ?? []) {
        if (!this.textures.exists(art.key)) continue;
        const y = spot.y + (art.dy ?? (art.flat ? 0 : 18));
        const image = this.add.image(spot.x + (art.dx ?? 0), y, art.key)
          .setOrigin(0.5, art.flat ? 0.5 : 1).setDepth(art.flat ? -38 : y).setName(art.key);
        this.storyMarkers.push(image.setScale(art.width / image.width));
      }
      const isSub = subSpotIds.has(spot.id);
      this.storyMarkers.push(this.add.text(spot.x, spot.y - spot.markerHeight, spotLabels[spot.id] ?? '◆ 살펴보기', {
        fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: isSub ? '#8cf29e' : '#ffd23f', stroke: '#1a1008', strokeThickness: 5,
      }).setOrigin(0.5, 1).setDepth(DEPTH_LIGHTING + 2).setResolution(2));
    }
    for (const npc of this.npcs) {
      this.syncDefenderRecovery(npc);
      const recovery = npc.def.id === 'linea' ? lineaRecovery(this.quests) : undefined;
      if (recovery && npc.currentStoryAction !== recovery) npc.setStoryAction(recovery);
      npc.setQuestMarker(this.playFestival || this.opening || this.leavingNpcs.has(npc) || !chapterCanTalk(npc.def.id, this.quests)
        ? undefined : markerFor(npc.def.id, this.quests));
    }
    for (const door of this.doorMarkers) {
      const to = door.spot.enter?.to;
      // 나루 실내(원화 실내)의 사람은 2장 배치에서 온다
      if (to && isMapId(to)) door.npcs = (MAPS[to].interior ? chapterNpcs(MAPS[to].npcs, this.quests, to) : chapterTwoNpcs(this.quests, to)).map((n) => n.id);
      const markers = door.npcs.filter(id => chapterCanTalk(id, this.quests)).map((id) => markerFor(id, this.quests)).filter((m): m is QuestMarker => !!m);
      door.marker = MARKER_PRIORITY.find((m) => markers.includes(m));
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
    if ([...this.storyEnemies].some(e => e.character.alive)) return;
    for (const spawn of ferryNightSpawns(this.quests, this.mapId)) {
      const phantom = new Enemy(this, spawn.key, spawn.x, spawn.y, FERRY_NIGHT_LEVEL);
      this.enemies.push(phantom);
      this.storyEnemies.add(phantom);
    }
  }

  /** 서브 9 다시 나는 연: 화면 UI를 숨기고 연 날리기를 시작한다. 성공하면 퀘스트 단계가 넘어가고, 실패하면 다시 말을 걸어 해 본다. */
  private startKiteFlight(): void {
    const finn = this.npcs.find(npc => npc.def.id === 'finn');
    if (!finn || this.kiteStage) return;
    this.clearAttackInput();
    this.joystick.vector.set(0, 0);
    finn.setQuestMarker(undefined);
    this.kiteHidden = this.children.list.filter((o): o is Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown; visible: boolean; scrollFactorX: number } =>
      o !== this.chapterShade && 'scrollFactorX' in o && (o as { scrollFactorX: number }).scrollFactorX === 0 && 'visible' in o && (o as { visible: boolean }).visible);
    for (const o of this.kiteHidden) o.setVisible(false);
    this.kiteStage = new KiteStage(this, finn, (result) => {
      this.kiteStage?.destroy();
      this.kiteStage = undefined;
      for (const o of this.kiteHidden) if (o.active) o.setVisible(true);
      this.kiteHidden = [];
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12, 0, CAMERA_FOLLOW_OFFSET_Y);
      this.clearAttackInput();
      if (result === 'success') {
        finn.setStoryAction('kite-hold');
        this.onResume();
        this.questEvent({ type: 'inspect', spot: 'finn-kite', map: 'ferry-village' });
      } else {
        finn.setStoryAction('kite-ready');
        if (result === 'cancel') { this.onResume(); this.refreshQuests(); return; }
        this.attackButton.setVisible(false);
        this.pauseButton.setVisible(false);
        this.characterButton?.setVisible(false);
        this.hideTalkMarker();
        this.dialogue.open([{ speaker: '핀', portrait: 'finn', text: '아깝다! 바람은 늘 같은 차례로 불어. 돌풍 오기 전에 강 위에 바람결이 보이거든. 한 번 더 하자!' }], () => this.onResume());
      }
    });
  }

  /** 서브 8 강가의 낚시꾼: 물 마물 잡기 단계가 되면 맵을 다시 열지 않고 아래 선착장 둘레에 물 마물 셋을 둔다(한 번만). */
  private syncRiverAnglers(): void {
    if (this.riverAnglers.length) return;
    for (const spawn of riverAnglerSpawns(this.quests, this.mapId)) {
      const enemy = new Enemy(this, spawn.key, spawn.x, spawn.y, RIVER_ANGLER_LEVEL);
      this.enemies.push(enemy);
      this.riverAnglers.push(enemy);
    }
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

  /** 순례자 등장, 에녹의 지팡이 회수, 일행의 출발을 같은 맵에서 바로 반영한다. */
  private syncRiverRoadPilgrims(): void {
    if (this.mapId !== 'river-road' || this.previewNpcGroup) return;
    const defs = chapterThreeNpcs(this.quests, this.mapId) ?? [];
    for (const npc of this.npcs) {
      if (npc.def.id !== 'enok' && npc.def.id !== 'pilgrim-a' && npc.def.id !== 'pilgrim-b') continue;
      const def = defs.find(d => d.id === npc.def.id);
      if (def && def.visualSkin === npc.def.visualSkin) continue;
      this.interactables = this.interactables.filter(spot => spot !== npc.spot);
      npc.destroy();
    }
    this.npcs = this.npcs.filter(npc => npc.active);
    for (const def of defs) {
      if (this.npcById(def.id)) continue;
      const npc = new Npc(this, def);
      this.npcs.push(npc);
      this.interactables.push(npc.spot);
    }
  }

  /**
   * 연못골 사람들을 단계에 맞춘다(맵을 다시 열지 않는다). 풀려난 아침에 에녹과 이야기를 마치면 에녹 일행은 남동쪽 갈림길로
   * 걸어가 떠나고, 답장을 맡긴 뒤에는 갈림길에 순례자가 쉬고 있다. 덩굴과 수문은 PondStage가 다시 그린다.
   */
  private syncPondPeople(): void {
    if (this.mapId !== 'pond-village' || this.previewNpcGroup) return;
    const defs = chapterThreeNpcs(this.quests, this.mapId) ?? [];
    const pondPeople = new Set<string>(POND_ART.map(d => d.id));
    const party = ['enok', 'pilgrim-a', 'pilgrim-b'];
    for (const npc of [...this.npcs]) {
      const id = npc.def.id;
      if (!pondPeople.has(id) || this.leavingNpcs.has(npc)) continue;
      const def = defs.find(d => d.id === id);
      if (def && def.x === npc.def.x && def.y === npc.def.y) continue;
      // 카야는 함께 싸우는 동안 동료로 바뀐다(syncGuestCompanion).
      if (id === 'kaya' && kayaFightsAlong(this.quests, this.mapId)) continue;
      // 서브 「카야의 덫」: 샘터로 가기로 한 카야는 북쪽 숲길로 먼저 걸어간다(뒷숲에서 함께 싸운다).
      if (!def && id === 'kaya' && kayaPondSpot(this.quests) === null) {
        this.sendNpcAway(npc, KAYA_TO_BACKWOOD.map(p => ({ ...p })), .95);
        continue;
      }
      if (!def && party.includes(id)) {
        const i = party.indexOf(id);
        this.sendNpcAway(npc, ENOK_LEAVE_PATH.map(p => ({ x: p.x + (i - 1) * 50, y: p.y + Math.abs(i - 1) * 30 })), .85);
        continue;
      }
      this.interactables = this.interactables.filter(spot => spot !== npc.spot);
      this.npcs = this.npcs.filter(n => n !== npc);
      npc.destroy();
    }
    for (const def of defs) {
      if (this.npcById(def.id)) continue;
      if (def.id === 'kaya' && kayaFightsAlong(this.quests, this.mapId)) continue;
      const npc = new Npc(this, def);
      this.npcs.push(npc);
      this.interactables.push(npc.spot);
    }
    const bound = new Set(['odel', ...party, 'pond-villager-a', 'pond-villager-b', 'pond-villager-c', 'pond-villager-d']);
    this.pondStage?.sync(this.quests, this.npcs.filter(n => bound.has(n.def.id) && !this.leavingNpcs.has(n))
      .map(n => ({ x: n.x, y: n.y, height: n.def.height })));
  }

  /**
   * 3장: 단계가 되면 맵을 다시 열지 않고 그 단계의 적을 둔다. 같은 적(id)은 이 맵에 머무는 동안 한 번만 둔다.
   * 쓰러져도 다시 나타나지 않는다(storyEnemies). 연못골의 수로지기는 물길마다 id가 달라 다음 물길로 넘어가면 새로 선다.
   */
  private syncChapterThreeFoes(): void {
    const spawns = chapterThreeSpawns(this.quests, this.mapId);
    for (const spawn of spawns) {
      if (this.chapterThreeFoeIds.has(spawn.id)) continue;
      this.chapterThreeFoeIds.add(spawn.id);
      const enemy = new Enemy(this, spawn.key, spawn.x, spawn.y, spawn.level);
      this.enemies.push(enemy);
      this.chapterThreeFoes.push(enemy);
      // 덫 사냥의 덩굴이는 쓰러져도 제자리에서 다시 나온다(respawnEnemy). 나머지는 한 번뿐이다.
      if (spawn.respawn) this.respawnFoes.set(enemy, { id: spawn.id, x: spawn.x, y: spawn.y });
      else this.storyEnemies.add(enemy);
    }
    // 단계가 지나 더 나오지 않을 몬스터는 숲으로 물러난다(덫 사냥을 마친 뒤의 덩굴이).
    for (const [enemy, spawn] of this.respawnFoes) {
      if (spawns.some(s => s.id === spawn.id)) continue;
      if (enemy.character.alive) {
        this.impacts.dust(enemy.character.x, enemy.character.y, 8, this.now, 70);
        enemy.kill();
      }
    }
    this.syncSnareTraps();
  }

  /** 서브 「카야의 덫」: 덫 사냥 단계 동안 밭고랑에 카야의 덫 자리 셋을 놓고, 단계가 지나면 거둔다. */
  private syncSnareTraps(): void {
    const spots = snareTraps(this.quests, this.mapId);
    if (!spots.length) {
      this.allyTraps = this.allyTraps.filter(t => !t.fixed);
      return;
    }
    if (this.allyTraps.some(t => t.fixed)) return;
    for (const p of spots) {
      this.allyTraps.push({ x: p.x, y: p.y, armAt: this.now, until: Infinity, bindMs: SNARE_BIND_MS,
        radiusX: SNARE_RADIUS.x, radiusY: SNARE_RADIUS.y, fixed: true });
    }
  }

  /**
   * 서브 「카야의 덫」의 샘터 버티기: 샘 앞마당(결계 자리)에 들어서면 결계가 닫히고 덩굴이 무리가 세 차례 올라온다.
   * 한 무리를 다 쓰러뜨리면 잠시 뒤 다음 무리가 오고, 마지막 무리에는 수로지기가 함께 일어선다. 셋을 다 버티면 결계가 걷힌다.
   * 쓰러지면 맵을 다시 열 때 처음부터 다시 버틴다(단계는 그대로).
   */
  private updateSpringHoldout(time: number): void {
    if (!springHoldoutActive(this.quests, this.mapId)) return;
    const h = this.springHoldout;
    if (!h) {
      if (!this.player.alive || this.dialogue.isOpen || this.opening || this.traveling) return;
      if (!insideArena(SPRING_ARENA, this.player.x, this.player.y)) return;
      // 숲의 다른 마물은 물러나고, 싸움은 샘에서 올라오는 무리와만 한다.
      for (const e of this.enemies) if (e.character.alive && !this.storyEnemies.has(e)) e.kill();
      this.openArena(SPRING_ARENA);
      this.closeArena();
      this.springHoldout = { wave: -1, foes: [], nextAt: time + 700 };
      this.cameras.main.shake(300, 0.004);
      this.hud.showCallout('샘에서 물풀 덩굴이가 밀려 올라온다! 세 차례를 버텨라');
      return;
    }
    if (h.done) return;
    if (h.nextAt !== undefined) {
      if (time < h.nextAt) return;
      h.nextAt = undefined;
      h.wave += 1;
      const wave = SPRING_WAVES[h.wave] ?? [];
      h.foes = wave.map(f => {
        const enemy = new Enemy(this, f.key, f.x, f.y, f.level);
        this.enemies.push(enemy);
        this.storyEnemies.add(enemy);
        this.impacts.dust(f.x, f.y, 8, time, 80);
        return enemy;
      });
      const keeper = wave.some(f => f.key === 'channel-keeper');
      this.hud.showCallout(keeper ? `마지막 무리 (${h.wave + 1}/${SPRING_WAVES.length}) · 샘물을 머금은 수로지기가 일어선다!`
        : `덩굴이 무리 (${h.wave + 1}/${SPRING_WAVES.length})`);
      return;
    }
    const next = nextSpringWave(h.wave, h.foes.filter(e => e.character.alive).length);
    if (next === undefined) return;
    if (next !== 'done') {
      h.nextAt = time + SPRING_WAVE_GAP_MS;
      return;
    }
    h.done = true;
    this.liftArena();
    this.impacts.screenFlash(0xd8f0ff, 0.15, 260);
    this.hud.showCallout('샘에서 올라오던 무리가 멎었다. 물꼬를 트자');
    this.questEvent({ type: 'kill', map: this.mapId, encounter: 'spring-holdout' });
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

  private loadQuests(): QuestState {
    try {
      return parseQuests(this.storage?.getItem(QUEST_SAVE_KEY) ?? null);
    } catch {
      return {};
    }
  }

  private saveQuests(): void {
    try {
      this.storage?.setItem(QUEST_SAVE_KEY, serializeQuests(this.quests));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  // ---------------------------------------------------------------- 골드와 아이템

  /** 실제 게임 시계와 성공 시 초기화된 기한을 표시에도 그대로 반영한다. */
  private updateCombatCooldowns(time: number): void {
    // 마을에서 전투가 끝나면 남은 긴 대기도 마을 대기만큼으로 줄인다.
    const cooldown = this.dodgeCooldownMs();
    if (this.dodgeReadyAt - time > cooldown) this.dodgeReadyAt = time + cooldown;
    this.dodgeButton.setEnabled(time >= this.dodgeReadyAt);
    this.dodgeButton.setCooldown(Math.max(0, this.dodgeReadyAt - time), cooldown);
    const holdingCharge = this.chargeHoldStart !== undefined;
    this.blockButton?.setEnabled(time >= this.parryReadyAt || holdingCharge);
    this.blockButton?.setCooldown(holdingCharge ? 0 : Math.max(0, this.parryReadyAt - time), BLOCK.cooldownMs);
  }

  // ---------------------------------------------------------------- 기술 칸

  /** 빈 기술 칸 입력을 비워 둔다. 기술이 든 칸만 공격 버튼과 함께 보인다(지금은 배울 기술이 없어 모두 숨는다). */
  private updateSkill(_time: number, _gameStep: number): void {
    this.skillButtons.forEach((button, i) => {
      button.consumePress();
      const key = this.skillKeys[i];
      if (key) Phaser.Input.Keyboard.JustDown(key);
      button.setEnabled(false);
    });
    this.syncSkillButtonsVisible();
  }

  /** 기술이 든 칸만 보인다. 빈 칸은 화면에서 숨긴다. */
  private syncSkillButtonsVisible(): void {
    const controls = this.attackButton?.isShown ?? false;
    this.skillButtons.forEach((button, i) => {
      const skill = this.skillSlots[i];
      button.setVisible(controls && !!skill && !!SKILLS[skill]);
    });
  }

  // ---------------------------------------------------------------- 공명

  private get resonating(): boolean {
    return this.now < this.resonanceUntil;
  }

  /** 공명 중 주는 피해 배율(보조 유형의 축복도 함께 곱한다) */
  private resonanceDamage(): number {
    return (this.resonating ? RESONANCE.damageScale : 1) * blessDamageScale(this.heroBlessed);
  }

  private setResonanceCharge(charge: number): void {
    if (charge === this.resonanceCharge) return;
    this.resonanceCharge = charge;
    try { this.storage?.setItem(RESONANCE_SAVE_KEY, String(charge)); } catch { /* 저장이 막혀도 게임은 계속한다 */ }
    this.drawOrbs();
  }

  private readResonanceSave(): string | null {
    try { return this.storage?.getItem(RESONANCE_SAVE_KEY) ?? null; } catch { return null; }
  }

  private drawOrbs(): void {
    this.hud.setOrbs(orbFill(this.resonanceCharge, RESONANCE), this.resonating, resonanceCracked(this.afterglowSave));
  }

  /** 공명 버튼(또는 F): 구슬 하나를 쓰고 durationMs 동안 강해진다. 남은 시간은 버튼의 원형 대기로 보인다. */
  private updateResonance(time: number): void {
    const button = this.resonanceButton;
    if (!button) return;
    let pressed = button.consumePress();
    for (const key of this.resonanceKeys) if (Phaser.Input.Keyboard.JustDown(key)) pressed = true;
    const wasActive = this.resonanceAura?.visible ?? false;
    const active = this.resonating;
    const ready = this.player.alive && !this.opening && canResonate(this.resonanceCharge, RESONANCE, active);
    if (pressed && ready) {
      this.resonanceUntil = time + RESONANCE.durationMs;
      this.setResonanceCharge(this.resonanceCharge - RESONANCE.cost);
      this.questEvent({ type: 'resonance' });
      this.hud.showCallout('공명!');
      this.cameras.main.flash(160, 255, 215, 120);
      this.impacts.dust(this.player.x, this.player.y, 8, time, 60);
    } else if (pressed && !active && resonanceCracked(this.afterglowSave)) {
      this.hud.showCallout('공명 구슬에 금이 가 있다');
    } else if (pressed && !active) {
      this.hud.showCallout('공명 구슬이 모자라다');
    }
    const on = this.resonating;
    button.setEnabled(on || ready);
    button.setCooldown(on ? this.resonanceUntil - time : 0, RESONANCE.durationMs);
    const aura = this.resonanceAura;
    if (aura) {
      aura.setVisible(on);
      if (on) aura.setPosition(this.player.x, this.player.y).setDepth(this.player.depth - 1)
        .setAlpha(0.65 + 0.35 * Math.sin(time / 120));
    }
    if (on !== wasActive) this.drawOrbs();
  }

  /** 기술 칸의 글자: 빈 칸은 비워 두고 흐리게, 기술이 든 칸은 이름 한 줄(작은 칸이라 대기 초와 겹치지 않게). */
  private refreshSkillButtons(): void {
    this.skillButtons.forEach((button, i) => {
      const skill = this.skillSlots[i];
      button.setLabel(skill && SKILLS[skill] ? SKILLS[skill].label : '');
      if (!skill || !SKILLS[skill]) button.setEnabled(false);
    });
    this.syncSkillButtonsVisible();
  }

  /** 회복 물약 병 버튼(키 Q): 남은 횟수가 있고 체력이 모자랄 때 한 모금 마신다. */
  private updatePotion(time: number): void {
    const button = this.potionButton;
    if (!button) return;
    let pressed = button.consumePress();
    for (const key of this.potionKeys) if (Phaser.Input.Keyboard.JustDown(key)) pressed = true;
    if (this.opening) pressed = false;
    const player = this.player;
    const ready = time >= this.nextFlaskAt && player.alive && canDrink(this.flask, player.hp, player.maxHp);
    button.setEnabled(ready);
    button.setCooldown(Math.max(0, this.nextFlaskAt - time), FLASK.cooldownMs);
    if (pressed && ready) this.drinkFlask();
    else if (pressed && this.flask.left <= 0 && player.alive) this.hud.showCallout('물약 병이 비었다 · 치유소에서 다시 채울 수 있다');
  }

  /** 물약 병에서 한 모금 마신다. 완료한 퀘스트의 회복량 강화를 적용한다. */
  private drinkFlask(): boolean {
    const player = this.player;
    const result = drinkFlask(this.flask, player.hp, player.maxHp, questFlaskHealBonus(this.quests));
    if (!result || this.now < this.nextFlaskAt) return false;
    this.flask = result.flask;
    this.nextFlaskAt = this.now + FLASK.cooldownMs;
    player.hp += result.heal;
    this.showDamage(player.x, player.y - 190, result.heal, '#7dff8a', 38);
    this.effects.startPotionGlow(player, this.now);
    saveFlask(this.storage, this.flask);
    this.drawHud();
    this.refreshFlaskButton();
    this.questEvent({ type: 'item' });
    return true;
  }

  /** 치유소에서 물약 병을 가득 채운다. 채운 만큼(0이면 이미 가득) 돌려준다. */
  private refillFlask(): number {
    const before = this.flask.left;
    this.flask = refillFlask(this.flask);
    saveFlask(this.storage, this.flask);
    this.refreshFlaskButton();
    return this.flask.left - before;
  }

  /** 퀘스트 저장이 먼저 끝났으면 다음 로드에서 아직 받지 못한 단계 보상을 반영한다. */
  private claimStepFlaskCharges(): boolean {
    const next = applyStepFlaskCharges(this.flask, earnedStepFlaskCharges(this.quests));
    if (next === this.flask) return false;
    this.flask = next;
    saveFlask(this.storage, this.flask);
    return true;
  }

  /** 퀘스트 보상으로 병을 채우거나 키운다. */
  private applyFlaskReward(reward: { refill?: boolean; charges?: number; heal?: number }, oldHeal: number): void {
    const oldCapacity = flaskMax(this.flask), oldCharges = this.flask.left;
    if (reward.charges) this.flask = upgradeFlask(this.flask, { charges: reward.charges });
    if (reward.refill) this.flask = refillFlask(this.flask);
    saveFlask(this.storage, this.flask);
    this.refreshFlaskButton();
    this.showFlaskUpgrade(oldHeal, oldCapacity, oldCharges);
  }

  private showFlaskUpgrade(oldHeal: number, oldCapacity: number, oldCharges: number, afterConfirm?: () => void): void {
    const heal = flaskHeal(this.flask, questFlaskHealBonus(this.quests)), capacity = flaskMax(this.flask);
    const rows: UpgradeRow[] = [];
    if (heal > oldHeal) rows.push({ label: '한 모금 회복량', before: `${oldHeal} HP`, after: `${heal} HP`, change: `+${heal - oldHeal} HP` });
    if (capacity > oldCapacity) rows.push({ label: '최대 사용 횟수', before: `${oldCapacity}회`, after: `${capacity}회`, change: `+${capacity - oldCapacity}회` });
    if (!rows.length) return;
    const filled = this.flask.left - oldCharges;
    this.clearHoldInputs();
    this.upgradeCelebration?.show({
      title: capacity > oldCapacity ? '물약 병 확장' : '회복 물약 강화',
      subject: capacity > oldCapacity ? '회복 물약 병' : '도르의 약초 진액',
      rows,
      note: filled > 0 ? `물약 ${filled}회분을 채웠어요` : undefined,
    }, afterConfirm);
  }

  private setQuickButtonsVisible(visible: boolean): void {
    if (this.opening) visible = false;
    this.potionButton?.setVisible(visible);
  }

  /**
   * 물약 칸과 함께 막기·공명 버튼의 쌓인 눌림도 비운다. 대화를 넘기거나 창을 닫으려고 화면을 누른 자리가
   * 이 버튼들 위였으면, 닫힌 뒤 막기나 공명이 저절로 쓰이지 않게 한다.
   */
  private clearQuickItemInput(): void {
    this.potionButton?.consumePress();
    this.blockButton?.consumePress();
    this.keyboardBlockPressed = false;
    this.parryBufferLeft = 0;
    this.resonanceButton?.consumePress();
    for (const key of [...this.blockKeys, ...this.resonanceKeys]) Phaser.Input.Keyboard.JustDown(key);
    for (const key of this.potionKeys) Phaser.Input.Keyboard.JustDown(key);
  }

  /** 아이템을 쓸 때의 몸 상태 (체력·느려짐) */
  private useStatus(): UseStatus {
    const player = this.player;
    return { hp: player.hp, maxHp: player.maxHp, slowed: this.now < this.slowedUntil };
  }

  /** 소모품을 쓴다: 느려짐을 푼다. 효과가 없으면 쓰지 않는다. */
  private useBagItem(id: ItemId): boolean {
    const player = this.player;
    const result = useConsumable(this.inventory, id, this.useStatus());
    if (!result || this.now < this.nextUseAt) return false;
    this.inventory = result.inventory;
    this.nextUseAt = this.now + USE_COOLDOWN_MS;
    if (result.cured) {
      this.slowedUntil = 0;
      this.slowSpeedScale = ASH_SLOW.speedScale;
      this.hud.showCallout('몸이 가벼워졌다');
    }
    this.impacts.dust(player.x, player.y, 3, this.now, 30);
    this.drawHud();
    this.saveInventory();
    this.refreshInventory();
    return true;
  }

  /** 몬스터 보상을 바로 줍는다. 몬스터 레벨에 비례해 골드가 늘며, 슬라임은 점액을 떨어뜨린다(승급 재료는 퀘스트 보상으로만 얻는다). */
  private collectDrop(x: number, y: number, enemy: Enemy): void {
    const drop = enemyDrop(enemy.kind, Math.random, enemy.level);
    this.inventory = applyDrop(this.inventory, drop);
    this.progressEffects.showPopup(x, y - 150, `+${drop.gold} G`, '#ffd23f');
    drop.items.forEach((item, i) => this.progressEffects.showPopup(x, y - 120 + i * 26, `${ITEMS[item.id].name} +${item.count}`, '#a8f0ff'));
    this.saveInventory();
    this.refreshInventory();
  }

  /** 큰 퀘스트의 중간 보상: before 이후 새로 마친 단계의 보상을 준다(대화로 마쳤든 처치·살펴보기로 마쳤든). */
  private grantStepRewards(before: QuestState): void {
    const player = this.player;
    for (const { reward } of stepRewardsBetween(before, this.quests)) {
      if (reward.xp && player) this.gainXp(reward.xp, player.x, player.y - 185);
      this.giveRewards(reward.gold ?? 0, reward.items ?? [], reward.gear ?? []);
    }
  }

  private giveRewards(
    gold: number,
    items: Array<{ id: ItemId; count: number }>,
    gear: GearId[] = [],
    promote: Array<{ slot: EnhanceSlotId; targetRank: number }> = [],
    enhance: Array<{ slot: EnhanceSlotId; levels: number }> = [],
  ): void {
    if (gold === 0 && items.length === 0 && gear.length === 0 && promote.length === 0 && enhance.length === 0) return;
    this.inventory = addGold(this.inventory, gold);
    for (const item of items) this.inventory = addItem(this.inventory, item.id, item.count);
    const beforeGear = this.character.gear;
    const enhanceLabels: string[] = [];
    if (promote.length) {
      let nextGear = this.character.gear;
      for (const req of promote) {
        const res = grantSlotRank(nextGear, req.slot, req.targetRank);
        nextGear = res.gear;
      }
      this.character = { ...this.character, gear: nextGear };
    }
    // 무료 강화 (1장 서브 '담금질 재료': 도란이 무기를 +1 강화해 준다)
    for (const req of enhance) {
      const res = grantEnhance(this.character.gear, req.slot, req.levels);
      this.character = { ...this.character, gear: res.gear };
      enhanceLabels.push(`${SLOT_INFO[req.slot].name} 강화 +${res.level}!`);
    }
    if (gear.length) {
      // 보상 장신구는 가방에 들어간다. 장비 창에서 장신구 칸에 낀다.
      for (const id of gear) this.character = { ...this.character, gear: addGear(this.character.gear, id) };
    }
    if (promote.length || enhance.length) this.applyCharacterChange();
    else if (gear.length) this.saveCharacter();
    if (promote.length) this.showGearPromotion(beforeGear, promote.map(req => req.slot));

    const player = this.player;
    const labels = [
      gold ? `+${gold} G` : '',
      ...items.map((i) => `${ITEMS[i.id].name} +${i.count}`),
      ...enhanceLabels,
      ...gear.map((id) => `${GEAR[id].name} 획득`),
    ].filter(Boolean);
    labels.forEach((label, i) => this.progressEffects.showPopup(player.x, player.y - 150 + i * 28, label, i === 0 && gold ? '#ffd23f' : '#a8f0ff'));
    this.saveInventory();
    this.refreshInventory();
  }

  /** 전체 지도를 연다. 대화·메뉴·이동 중에는 열지 않는다. */
  private openWorldMap(): void {
    if (!this.player?.alive || this.opening) return;
    if (!this.worldMap || this.menuOpen()) return;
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
    this.worldMap.setBoats(boats);
    const blockNote = boatBlockNote ?? (this.mapId === 'east-stream' ? '동쪽 고갯길은 떠날 채비를 마친 뒤 열립니다'
      : this.mapId === 'willow-village' ? '순례자 길은 강 끝의 약속을 마친 뒤 열립니다'
      : ferryNight(this.quests) ? '밤의 종소리가 멈출 때까지 물안개 나루를 떠날 수 없습니다'
      : '습격 중에는 마을 밖 사냥터로 나갈 수 없습니다');
    // 3장 메인 2: 렌의 큰 길 지도를 산 뒤로 버들목 지도에 남동쪽 길(순례자 길 · 연못골)이 보인다. 아직 갈 수는 없다.
    if (this.mapId === 'willow-village' && renMapBought(this.quests) && !pilgrimRoadOpen(this.quests)) {
      this.worldMap.setPlannedRoad({ x: 3420, y: 2700 }, '연못골 · 하얀 샘 (렌의 지도)');
    }
    this.worldMap.show(this.player, { npcs: this.npcs.filter(n => n.visible).map(n => ({ x: n.x, y: n.y })),
      enemies: this.enemies.filter(e => e.character.alive).map(e => ({ x: e.character.x, y: e.character.y })),
      objective: this.mapId === 'ferry-village' || this.mapId === 'mist-island' ? this.mapQuestTarget() : undefined },
      blocked, blockNote);
  }

  private mapQuestTarget(): (Point & { caption: string }) | undefined {
    for (const { quest, progress } of trackedQuests(this.quests)) {
      const objective = currentObjective(quest, progress);
      if (objective.map && objective.map !== this.mapId && progress.status !== 'ready') continue;
      const npc = progress.status === 'ready' ? reportTo(quest) : objective.event === 'talk' ? objective.npc
        : objective.spot === 'finn-kite' ? 'finn' : undefined;
      const point = npc ? this.npcs.find(n => n.visible && n.def.id === npc) ?? this.doorMarkers.find(door => door.npcs.includes(npc))?.spot
        : objective.spot ? this.interactables.find(spot => spot.id === `story-${objective.spot}`)
        : objective.monster ? this.enemies.find(e => e.character.alive && e.kind === objective.monster)?.character : undefined;
      if (point) return { x: point.x, y: point.y, caption: quest.title };
    }
    return undefined;
  }

  /** 퀘스트 창을 연다 (추적 목록을 누르거나 O). 연출·메뉴·대화 중에는 열지 않는다. */
  private openQuestJournal(): void {
    if (!this.questJournal || !this.player?.alive || this.opening || this.menuOpen()) return;
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.exitHint?.update(this.player, true, false);
    this.setQuickButtonsVisible(false);
    this.questJournal.show(this.quests);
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
        player.sprite.setWeapon(weaponVisualForRank(this.character.gear.rank.weapon));
        player.sprite.setArmorRank(armorAppearanceRank(this.character.gear));
      }
      const max = this.stats.maxHp + this.herb;
      player.setMaxHp(max, false);
      if (max > beforeHp && player.alive) player.hp = Math.min(max, player.hp + (max - beforeHp));
    }
    this.saveCharacter();
    this.drawHud();
    this.characterPanel?.refresh(this.characterView());
  }

  private allocateStat(stat: StatId): void {
    const next = allocate(this.character.alloc, stat, this.progress.level);
    if (!next) {
      this.characterPanel?.setStatus('남은 포인트가 없어요. 레벨이 오르면 받을 수 있어요.', true);
      return;
    }
    this.character = { ...this.character, alloc: next };
    this.applyCharacterChange();
    this.characterPanel?.setStatus(`능력치를 올렸어요 · 남은 포인트 ${pointsLeft(this.progress.level, next)}`);
  }

  private changeGear(next: CharacterData['gear'] | null, message: string): void {
    if (!next) {
      this.characterPanel?.setStatus('이 칸에는 낄 수 없어요.', true);
      return;
    }
    this.character = { ...this.character, gear: next };
    this.applyCharacterChange();
    this.characterPanel?.setStatus(message);
  }

  private enhanceGearSlot(slot: EnhanceSlotId): void {
    const shop = this.characterPanel?.shop ?? 'doran';
    const result = enhanceSlot(this.inventory, this.character.gear, slot, shop);
    if (!result) {
      this.characterPanel?.setStatus('골드가 부족해 강화할 수 없어요.', true);
      return;
    }
    this.inventory = result.inventory;
    this.character = { ...this.character, gear: result.gear };
    this.saveInventory();
    this.refreshInventory();
    this.applyCharacterChange();
    this.characterPanel?.setStatus(`${SLOT_INFO[slot].name} +${result.level} 강화 · −${result.cost} G`);
  }

  private promoteGearSlot(slot: EnhanceSlotId): void {
    if (this.quests['first-sword']?.status !== 'done') {
      this.characterPanel?.setStatus("1장 '도란의 검' 퀘스트 완료 후 승급할 수 있어요.", true);
      return;
    }
    const shop = this.characterPanel?.shop ?? 'doran';
    const current = this.character.gear.rank[slot];
    if (current >= CURRENT_CHAPTER_MAX_RANK) {
      const msg = current >= MAX_RANK
        ? `${SLOT_INFO[slot].name} 칸은 이미 최대 승급(${rankLabel(MAX_RANK)})입니다.`
        : `현재 장에서는 ${rankLabel(CURRENT_CHAPTER_MAX_RANK)}(+${CURRENT_CHAPTER_MAX_RANK})까지 승급할 수 있어요.`;
      this.characterPanel?.setStatus(msg, true);
      return;
    }
    const recipe = promotionRecipe(slot, current);
    const result = promoteSlotWithCost(this.inventory, this.character.gear, slot, shop, CURRENT_CHAPTER_MAX_RANK);
    if (!result) {
      const needGold = recipe && this.inventory.gold < recipe.gold;
      this.characterPanel?.setStatus(needGold ? '승급에 필요한 골드가 부족해요.' : '승급에 필요한 재료가 부족해요.', true);
      return;
    }
    const beforeGear = this.character.gear;
    this.inventory = result.inventory;
    this.character = { ...this.character, gear: result.gear };
    this.saveInventory();
    this.refreshInventory();
    this.applyCharacterChange();
    this.showGearPromotion(beforeGear, [slot]);
    const visualNote = result.appearanceChanged
      ? (slot === 'weapon' ? ` · ${weaponAppearanceLabel(result.rank)} 외형 해금!` : ` · 방어구 4부위 일치 → ${rankLabel(result.armorStage)} 달성!`)
      : '';
    this.characterPanel?.setStatus(`${SLOT_INFO[slot].name} ${rankLabel(result.rank)} 승급 · −${result.gold} G${visualNote}`);
  }

  private showGearPromotion(previous: CharacterData['gear'], slots: EnhanceSlotId[]): void {
    const gear = this.character.gear;
    const promoted = [...new Set(slots)].filter(slot => gear.rank[slot] > previous.rank[slot]);
    if (!promoted.length) return;

    const before = totalStats(this.character.alloc, gearBonus(previous));
    const after = totalStats(this.character.alloc, gearBonus(gear));
    const oldDerived = deriveStats(this.progress.level, before, gearScales(previous)), newDerived = deriveStats(this.progress.level, after, gearScales(gear));
    const rows: UpgradeRow[] = promoted.map(slot => ({
      label: `${SLOT_INFO[slot].name} 승급 단계`, before: rankLabel(previous.rank[slot]), after: rankLabel(gear.rank[slot]),
    }));
    const add = (label: string, a: number, b: number) => {
      if (a !== b) rows.push({ label, before: String(a), after: String(b), change: b > a ? `+${b - a}` : String(b - a) });
    };
    for (const id of STAT_IDS) add(STAT_INFO[id].name, before[id], after[id]);
    const attack = (stats: DerivedStats) => `${stats.damageMin}–${stats.damageMax}`;
    if (attack(oldDerived) !== attack(newDerived)) {
      const delta = newDerived.damageMin - oldDerived.damageMin;
      const change = delta === newDerived.damageMax - oldDerived.damageMax ? `+${delta}` : undefined;
      rows.push({ label: '공격력', before: attack(oldDerived), after: attack(newDerived), change });
    }
    // 무기 승급은 힘 대신 최종 공격력 배율을 올린다.
    const oldScale = gearScales(previous).damage, newScale = gearScales(gear).damage;
    if (oldScale !== newScale) rows.push({ label: '공격력 배율', before: `×${oldScale}`, after: `×${newScale}`, change: `+${Math.round((newScale - oldScale) * 100)}%` });
    add('최대 체력', oldDerived.maxHp + this.herb, newDerived.maxHp + this.herb);
    const addPercent = (label: string, a: number, b: number) => {
      const value = (n: number) => `${Math.round(n * 1000) / 10}%`;
      if (value(a) !== value(b)) rows.push({ label, before: value(a), after: value(b) });
    };
    addPercent('받는 피해 감소', 1 - oldDerived.damageTaken, 1 - newDerived.damageTaken);
    addPercent('치명타 확률', oldDerived.critChance, newDerived.critChance);
    addPercent('치명타 피해', oldDerived.critDamage, newDerived.critDamage);
    addPercent('회피 재사용 대기', oldDerived.dodgeCooldown, newDerived.dodgeCooldown);
    const armor = armorAppearanceRank(gear);
    const note = armor > armorAppearanceRank(previous) ? `방어구 ${rankLabel(armor)} 외형 해금` : undefined;
    const subject = promoted.map(slot =>
      (slot === 'weapon' ? weaponAppearanceName(gear.rank.weapon) : undefined) ?? SLOT_INFO[slot].name).join(' · ');
    this.clearHoldInputs();
    this.upgradeCelebration?.show({ title: '장비 승급', subject, rows, note });
  }

  private tradeGear(id: GearId, type: 'buy' | 'sell'): void {
    const result = type === 'buy' ? buyGear(this.inventory, this.character.gear, id, this.characterPanel?.shop ?? 'doran') : sellGear(this.inventory, this.character.gear, id);
    if (!result) {
      this.characterPanel?.setStatus('거래할 수 없어요. 골드와 보유 수량을 확인해 주세요.', true);
      return;
    }
    this.inventory = result.inventory;
    this.character = { ...this.character, gear: result.gear };
    this.saveInventory();
    this.refreshInventory();
    this.saveCharacter();
    this.characterPanel?.refresh(this.characterView());
    const def = GEAR[id];
    this.characterPanel?.setStatus(type === 'buy' ? `${def.name} 구매 · −${def.price} G · 장비 탭 장신구 칸에 낄 수 있어요` : `${def.name} 판매 · +${def.sellPrice} G`);
  }

  private characterView(): CharacterView {
    const bonus = gearBonus(this.character.gear);
    return {
      name: HERO_NAME,
      level: this.progress.level,
      hp: this.player?.hp ?? this.stats.maxHp,
      slowed: this.now < this.slowedUntil,
      pointsLeft: pointsLeft(this.progress.level, this.character.alloc),
      stats: totalStats(this.character.alloc, bonus),
      bonus,
      derived: { ...this.derived, maxHp: this.player?.maxHp ?? this.derived.maxHp },
      inventory: this.inventory,
      gear: this.character.gear,
      promotionUnlocked: this.quests['first-sword']?.status === 'done',
      maxPromotionRank: CURRENT_CHAPTER_MAX_RANK,
    };
  }

  /** 캐릭터 창을 연다. smithy면 도란의 대장간(장비 구매·판매). 대화·메뉴·이동 중에는 열지 않는다. */
  private openCharacterPanel(tab: CharacterTab, smithy = false, fromPause = false, shop: GearShopId = 'doran'): boolean {
    if (!this.player?.alive || this.opening) return false;
    if (!this.characterPanel || this.menuOpen()) return false;
    this.returnToPause = fromPause;
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.setQuickButtonsVisible(false);
    if (smithy) this.characterPanel.showSmithy(this.characterView(), shop);
    else this.characterPanel.show(tab, this.characterView(), fromPause);
    return true;
  }

  private loadCharacter(): CharacterData {
    try {
      return parseCharacter(this.storage?.getItem(CHARACTER_SAVE_KEY) ?? null, this.progress.level);
    } catch {
      return newCharacter();
    }
  }

  private saveCharacter(): void {
    try {
      this.storage?.setItem(CHARACTER_SAVE_KEY, serializeCharacter(this.character));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  /** 가방이나 상점을 연다. 상점이면 shop이 파는 물건을 보여 준다. */
  private openItemPanel(mode: 'bag' | 'shop', shop: ShopId = 'merina'): void {
    this.shopId = shop;
    this.setQuickButtonsVisible(false);
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.itemPanel?.show(mode, this.inventory, shop);
  }

  /** 페른의 수레: 여행 물품(아이템 창)과 여행 장신구(장신구 상점 창) 가운데 고른다. */
  private openFernShop(): void {
    this.storyChoice?.pick([
      { label: '여행 물품', onPick: () => this.openItemPanel('shop', 'fern') },
      { label: '여행 장신구', onPick: () => { this.openCharacterPanel('items', true, false, 'fern'); } },
    ], '페른의 수레', '무엇을 볼까요?');
  }

  private onItemAction(action: PanelAction): void {
    let next: Inventory | null = null;
    if (action.type === 'use') {
      if (this.now < this.nextUseAt) {
        const message = `재사용까지 ${Math.ceil((this.nextUseAt - this.now) / 1000)}초 · 창을 닫으면 시간이 흐릅니다.`;
        this.itemPanel?.setStatus(message, true);
        this.characterPanel?.setStatus(message, true);
        return;
      }
      const before = this.useStatus();
      const used = this.useBagItem(action.id);
      const def = ITEMS[action.id];
      const gained = before.slowed && this.now >= this.slowedUntil ? '느려짐 해소' : '';
      this.itemPanel?.setStatus(used ? `${def.name} 사용 · ${gained}` : '지금은 이 물품을 사용할 수 없어요.', !used);
      this.itemPanel?.refresh(this.inventory);
      if (this.characterPanel?.isOpen) {
        this.characterPanel.setStatus(used ? `${def.name} 사용 · ${gained}` : '지금은 사용할 수 없어요.', !used);
        this.characterPanel.refresh(this.characterView());
      }
      return;
    }
    if (action.type === 'buy') next = buy(this.inventory, action.id, 1, this.shopId);
    if (action.type === 'sell') next = sell(this.inventory, action.id);
    if (!next) {
      this.itemPanel?.setStatus('거래할 수 없어요. 골드와 보유 수량을 확인해 주세요.', true);
      return;
    }
    this.inventory = next;
    this.saveInventory();
    this.refreshInventory();
    this.itemPanel?.refresh(this.inventory);
    const item = ITEMS[action.id];
    this.itemPanel?.setStatus(action.type === 'buy'
      ? `${item.name} 1개 구매 · −${item.price} G`
      : `${item.name} 1개 판매 · +${item.sellPrice} G`);
  }

  /** HUD의 골드와 물약 버튼 숫자를 맞춘다. */
  private refreshInventory(): void {
    this.hud.setGold(this.inventory.gold);
    this.refreshFlaskButton();
  }

  /** 물약 버튼의 글자: 남은 횟수/최대 횟수 */
  private refreshFlaskButton(): void {
    const button = this.potionButton;
    button?.setLabel(`물약 ${this.flask.left}/${flaskMax(this.flask)}`);
    button?.setCooldown(Math.max(0, this.nextFlaskAt - this.now), FLASK.cooldownMs);
  }

  private loadInventory(): Inventory {
    try {
      return parseInventory(this.storage?.getItem(INVENTORY_SAVE_KEY) ?? null);
    } catch {
      return { gold: 0, items: {} };
    }
  }

  private saveInventory(): void {
    try {
      this.storage?.setItem(INVENTORY_SAVE_KEY, serializeInventory(this.inventory));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  /** 미니맵이 다시 그릴 때만 부른다. */
  private readonly collectMinimap = () => ({
    npcs: [
      ...[...this.npcs, ...(this.companion ? [this.companion] : [])].filter((n) => n.visible).map((n) => ({ x: n.x, y: n.y, marker: n.questMarker })),
      ...this.doorMarkers.filter((d) => d.marker).map((d) => ({ x: d.spot.x, y: d.spot.y, marker: d.marker })),
      ...[...chapterSpots(this.quests, this.mapId), ...chapterTwoSpots(this.quests, this.mapId)].map(spot => ({ x: spot.x, y: spot.y, marker: 'target' as const })),
    ],
    enemies: this.enemies.filter((e) => e.character.alive).map((e) => ({ x: e.character.x, y: e.character.y })),
    glows: this.afterglowHere() ? [{ x: this.afterglowHere()!.x, y: this.afterglowHere()!.y }] : [],
  });

  /** 몬스터의 돌진이 닿는 순간. 화살표 함수라서 콜백으로 그대로 넘길 수 있다. */
  private readonly onEnemyStrike = (enemy: Enemy, hit?: EnemyHit): boolean => {
    const player = this.player;
    const c = enemy.character;
    const now = this.now;
    if (!player.alive || this.dialogue.isOpen) return false;
    const reaches = (x: number, y: number) => hit
      ? enemyHitReaches(hit, x, y) && ((!hit.cone && enemy.kind !== 'swamp-lurker') || this.walkArea.hasClearPath(hit.fromX, hit.fromY, x, y, 4))
      : strikeReaches(c.x, c.y, c.facing, x, y);
    if (!reaches(player.x, player.y)) {
      const defender = [...this.npcs.filter(npc => !this.awayNpcs.has(npc)), ...this.companionFighters()].filter(npc => npc.canFight && reaches(npc.x, npc.y))
        .sort((a, b) => Math.hypot(a.x-c.x, a.y-c.y)-Math.hypot(b.x-c.x, b.y-c.y))[0];
      if (defender) {
        const source = hit ? { x: defender.x-hit.dx, y: defender.y-hit.dy } : c;
        const result = defender.receiveCombatHit(now, source, enemy.stats.damage * enemy.strikeDamageScale * (hit?.damageScale ?? 1));
        if (result === 'injured' && this.npcs.includes(defender)) this.syncDefenderRecovery(defender);
        if (result !== 'miss') {
          this.impacts.impact(defender.x, defender.y-65, Math.sign(c.x-defender.x), 0,
            result === 'blocked' ? 'counter' : 'normal', now, defender.y+2);
          if (result === 'blocked' && hitParryKind(hit) === 'melee') enemy.interrupt(now, NPC_COMBAT.blockStunMs);
          return true;
        }
      }
    }

    // 공격이 닿기 직전에 피했고, 피하지 않았다면 맞았을 자리였으면 저스트 회피다.
    if (!this.justDodged && enemy.lastStrikeAt !== undefined
      && isJustDodge(this.dodgeStartedAt, enemy.lastStrikeAt, this.justDodgeWindow)
      && reaches(this.dodgeOrigin.x, this.dodgeOrigin.y)) {
      this.onJustDodge(enemy);
      return true;
    }

    if (now < player.invulnerableUntil) return false;
    if (!reaches(player.x, player.y)) return false;

    // 0) 차지 패링·2단 패링 공통: 바라보는 전방 130°(±65°) 안으로 들어오는 공격만 받아낸다.
    const sourceX = hit ? player.x - hit.dx : c.x;
    const awayX = sourceX >= player.x ? -1 : 1;
    const awayY = Math.sign(player.y - c.y) * 0.25;
    const enemyPushX = Math.sign(c.x - player.x) || -awayX;
    const enemyPushY = Math.sign(c.y - player.y) * 0.25;
    const blade = player.sprite instanceof HeroSprite ? player.sprite.getBlade() : undefined;
    const bladeDx = blade ? blade.tip.x - blade.base.x : 0;
    const bladeDy = blade ? blade.tip.y - blade.base.y : 0;
    const impactX = blade ? blade.base.x + bladeDx * 0.55 : player.x + player.facing * 60;
    const impactY = blade ? blade.base.y + bladeDy * 0.55 : player.y - 95;
    const heroDir = player.sprite instanceof HeroSprite ? player.sprite.lookDirection : (player.facing < 0 ? 'left' : 'right');
    // 몸이 겹칠 만큼 가까운 근접·부채꼴 공격은 조준 방향이 흔들리므로 정면에서 온 것으로 친다(BLOCK.overlapGuard).
    const parryKind = hitParryKind(hit);
    const overlapping = parryKind !== 'projectile'
      && ((c.x - player.x) / BLOCK.overlapGuard.x) ** 2 + ((c.y - player.y) / BLOCK.overlapGuard.y) ** 2 <= 1;
    const front = attackVector(heroDir);
    const incomingFromX = overlapping ? front.x : hit ? -hit.dx : c.x - player.x;
    const incomingFromY = overlapping ? front.y : hit ? -hit.dy : c.y - player.y;
    const inFront = isAttackInGuardDirection(heroDir, incomingFromX, incomingFromY);
    const ranged = parryKind === 'projectile';
    const charging = enemy.chargingNow(now);
    const blockDown = (this.blockButton?.isDown ?? false) || this.blockKeys.some(k => k.isDown);
    if (isUnboundActive(now, this.unboundUntil, inFront)) {
      if (blockDown) this.blockNeedsRelease = true;
      this.blocking = false;
      this.parryWhiffDeferred = false;
      this.triggerUnboundCounter(enemy, impactX, impactY, awayX, awayY, enemyPushX, enemyPushY, ranged ? hit : undefined);
      return true;
    }
    let grade = gradeParry(this.blocking, now - this.parryStartedAt, inFront, this.activePerfectWindowMs);
    const sameEnemyRepeat = !ranged && this.parryMultiHitEnemies.has(enemy);
    // 같은 프레임·초근접(<=multiParryGraceMs) 동시 다중 타격은 공격·회피·달리기로 전환하지 않은 방어 유지 상태에서만 연쇄 받아친다.
    const inParryStance = !player.isAttacking && this.dodgeProgress === 1
      && (this.blocking || now < this.guardDeflectUntil || now < this.guardPoseUntil);
    if (grade === 'none' && !sameEnemyRepeat && inFront && inParryStance && now <= this.parryMultiUntil) {
      grade = 'perfect';
    }
    if (grade !== 'none') {
      const x = impactX, y = impactY;
      this.blocking = false;
      this.parryPendingWhiff = false;
      this.parryWhiffDeferred = false;
      this.parryBufferLeft = 0;
      this.parryWhiff = { count: 0, lastWhiffAt: -Infinity };
      if (blockDown) this.blockNeedsRelease = true;
      // 피격 보호만 별도로 부여한다(player.invulnerableUntil에 넣지 않아 1ms 뒤 새 패링도 막히지 않는다).
      this.parryGraceUntil = Math.max(this.parryGraceUntil, now + BLOCK.parryGraceMs);

      if (grade === 'perfect') {
        this.parryMultiUntil = Math.max(this.parryMultiUntil, now + BLOCK.multiParryGraceMs);
        if (!ranged) this.parryMultiHitEnemies.add(enemy);
        this.parryChain = nextParryChain(this.parryChain, now);
        const chain = this.parryChain.count;
        // 정예·보스 돌진은 방향을 꺾지 않고 직진 통과하며, 원거리 공격은 원래 온 방향으로 그대로 되돌려 보낸다.
        let chainBreak = false;
        let continuing = false;
        let step = 1;
        let total = 1;
        if (ranged && hit) {
          const refDir = reflectDirection(hit.dx, hit.dy);
          this.launchReflectedShot(enemy, x, y, refDir.x, refDir.y, false, hit.damageScale ?? 1);
        } else if (parryKind === 'melee') {
          const pass = charging && enemy.elite ? ('straight' as const) : undefined;
          const result = enemy.onParried(now, BLOCK.stunMs, enemyPushX, enemyPushY, BLOCK.enemyKnockback, true, pass);
          chainBreak = result.outcome === 'chainBreak';
          continuing = result.outcome === 'continueChain';
          step = result.step;
          total = result.total;
        }
        // 흡수: 막아 낸 적의 힘과 속성을 칼에 담는다(연속 패링 파훼는 한 단 더).
        this.gainAbsorb(enemy, chainBreak ? 2 : 1);

        // 튕겨내기(deflect) 포즈를 먼저 적용한 뒤 실제 칼날 중앙 좌표를 읽어 섬광·초승달 아크가 칼날 위에서 정확히 터지게 한다.
        const parryVisualTier: 1 | 2 | 3 = chainBreak ? 3 : Math.min(3, Math.max(1, chain, this.absorb.tier)) as 1 | 2 | 3;
        const deflectDur = parryVisualTier === 3 ? 225 : parryVisualTier === 2 ? 190 : 165;
        this.guardPoseUntil = now + deflectDur;
        this.guardDeflectUntil = now + deflectDur;
        if (player.sprite instanceof HeroSprite) {
          player.sprite.setParryTier(parryVisualTier);
          player.sprite.setGuarding(true);
          player.sprite.setGuardMode('deflect');
          player.sprite.triggerGuardRecoil();
        }
        const deflectBlade = player.sprite instanceof HeroSprite ? player.sprite.getBlade() : blade;
        const dbDx = deflectBlade ? deflectBlade.tip.x - deflectBlade.base.x : bladeDx;
        const dbDy = deflectBlade ? deflectBlade.tip.y - deflectBlade.base.y : bladeDy;
        const clashX = deflectBlade ? deflectBlade.base.x + dbDx * 0.55 : x;
        const clashY = deflectBlade ? deflectBlade.base.y + dbDy * 0.55 : y;

        const sourceAngle = Math.atan2(incomingFromY, incomingFromX);
        const bladeAngle = dbDx || dbDy ? Math.atan2(dbDy, dbDx) : sourceAngle + Math.PI / 2;
        this.impacts.parryClash(clashX, clashY, bladeAngle, sourceAngle, chain, now, player.y + 2);
        this.parryRiposteUntil = now + BLOCK.riposteWindowMs;

        let brokeByChain = false;
        let staggerLost = 0;
        if (chainBreak) {
          this.combatAudio.playParry('perfect', chain, true);
          player.flash(0xfff0a0);
          if (enemy.stagger) {
            const ec = enemy.character;
            const staggerHit = enemy.applyStaggerAmount(now, STAGGER.chainBreakDamage);
            staggerLost = staggerHit.lost;
            if (staggerHit.broke) {
              brokeByChain = true;
              this.combatAudio.playChainBreak();
              this.impacts.parryBurst(ec.x, ec.y - 60, -awayX, -awayY, 'chainBreak', 3, now, ec.y + 2);
              this.impacts.screenFlash(0xffe066, 0.2, 240);
              this.progressEffects.showPopup(ec.x, ec.y - (enemy.stats.height + 55), '기절!', '#ffe875');
            } else if (staggerHit.lost > 0) {
              this.progressEffects.showPopup(ec.x, ec.y - (enemy.stats.height + 45), `태세 -${staggerHit.lost}`, '#ffe066');
            }
          }
        } else {
          this.combatAudio.playParry('perfect', chain);
          player.flash(chain >= 2 ? 0xfff0b0 : 0xd0f4ff);
        }
        player.knockback.set(awayX * BLOCK.perfectRecoil, awayY * BLOCK.perfectRecoil * VERTICAL_SPEED_RATIO);
        // 패링마다 공명 구슬이 1/3씩 차고(보스 연타 파훼 시 +1 보너스), 충돌 지점에서 공명 조각이 HUD 구슬로 빨려 들어간다.
        // 잔광을 되찾기 전에는 구슬에 금이 가 있어 차지 않는다(story/afterglow.ts).
        if (!resonanceCracked(this.afterglowSave)) {
          const bonusParts = chainBreak ? BLOCK.chainBreakResonanceBonus : 0;
          const prevCharge = this.resonanceCharge;
          const nextCharge = addResonanceParts(chargeOnParry(prevCharge, RESONANCE), bonusParts, maxCharge(RESONANCE));
          this.setResonanceCharge(nextCharge);
          if (nextCharge > prevCharge) {
            this.launchOrbAbsorb(clashX, clashY, nextCharge);
          }
        }
        // 쌓여 있던 내상도 정밀 패링 보상으로 즉시 일부 회복한다.
        let recoveredInternal = 0;
        if (this.internalDamage > 0) {
          const healAmt = chainBreak ? BLOCK.internalHealOnParry * 2 : BLOCK.internalHealOnParry;
          const healed = recoverInternal(player.hp, player.maxHp, this.internalDamage, healAmt);
          if (healed.recovered > 0) {
            recoveredInternal = healed.recovered;
            player.hp = healed.hp;
            this.internalDamage = healed.internal;
            this.drawHud();
          }
        }
        // 정밀 패링·연타 파훼 결과를 세련된 단일 카드로 표시(판정 제목 + 흡수 단수 + 태세/내상 칩)
        const parryChips: Array<{ label: string; color: string }> = [];
        if (brokeByChain) parryChips.push({ label: '태세 붕괴', color: '#ffe875' });
        else if (staggerLost > 0) parryChips.push({ label: `태세 -${staggerLost}`, color: '#ffe67a' });
        if (recoveredInternal > 0) parryChips.push({ label: `내상 +${recoveredInternal}`, color: '#9ff2c8' });
        const heavyBanner = chainBreak || chain >= 3;
        const bannerTitle = chainBreak
          ? (brokeByChain ? `${enemy.stats.name} 기절!` : '연타 파훼')
          : continuing ? `연속 패링  ${step} / ${total}`
          : ranged ? '투사체 반사'
          : chain >= 2 ? `정밀 패링 ×${chain}` : '정밀 패링';
        this.hud.showParryFeedback({
          title: bannerTitle,
          accent: heavyBanner ? 0xffd866 : continuing || chain >= 2 ? 0xffe08a : 0x8be4ff,
          titleColor: heavyBanner || continuing || chain >= 2 ? '#fff0b2' : '#eefaff',
          absorb: this.absorbBannerInfo(),
          chips: parryChips,
          heavy: heavyBanner,
        });
        this.focusCompanion(enemy);
        this.bumpHitCombo(1, 'counter');
        this.parryUntil = 0;
        this.parryReadyAt = now;
        this.chargeHoldStart = undefined;
        this.chargeParryReady = false;
        // 패링에 성공하면 즉시 반격 공격으로 이어갈 수 있게 공격 대기도 풀어 준다.
        this.nextAttackAt = Math.min(this.nextAttackAt, now);
        this.questEvent({ type: 'parry' });
        // 패링에 성공하면 회피 대기 시간도 줄어든다.
        this.dodgeReadyAt = Math.max(now, this.dodgeReadyAt - BLOCK.dodgeRefundMs);
        const parryStopKind: HitKind = chainBreak ? 'chainBreak' : chain >= 3 ? 'parryHeavy' : 'parry';
        const [shakeMs, shakeIntensity] = HIT_FEEL.shake[parryStopKind];
        this.cameras.main.shake(shakeMs, shakeIntensity);
        this.triggerCameraZoom(chainBreak ? BLOCK.zoomChainBreakPeak : chain >= 2 ? BLOCK.zoomChainPeak : BLOCK.zoomPeak);
        this.hitStop(parryStopKind);
        // 1·2회 정밀 패링은 슬로우아웃 없이 '탁-탁!' 경쾌하게, 3연속·파훼에서만 여운 슬로우아웃을 건다.
        const slowOut = parrySlowOutFor(chain, chainBreak);
        if (slowOut.durationMs > 0) {
          this.parrySlowOutScaleVal = slowOut.scale;
          this.parrySlowOutDur = slowOut.durationMs;
          this.parrySlowOutLeft = slowOut.durationMs;
        }
        return true;
      }

      // 불완전 막기(일반 막기): 담아 둔 정밀 패링 기운이 깨지고, 회복 가능한 내상만 입으며 밀려난다.
      this.parryMultiUntil = 0;
      const lostAbsorb = !!activeAbsorb(this.absorb);
      this.absorb = NO_ABSORB;
      this.syncAbsorbHud();
      this.parryChain = { count: 0, lastAt: -Infinity };
      this.parryRiposteUntil = 0;
      this.moveVel = { vx: 0, vy: 0 };
      this.nextStepDustAt = 0;
      this.attackStartedAt = -Infinity;
      this.attackStageActive = 0;
      this.combatAudio.playParry('imperfect', 1);
      this.impacts.parryBurst(x, y, -awayX, -awayY, 'imperfect', 1, now, player.y + 2);
      const raw = enemy.stats.damage * enemy.strikeDamageScale * (hit?.damageScale ?? 1);
      const mitigated = blessedTaken(resonanceTaken(mitigate(Math.round(raw), this.derived), this.resonating, RESONANCE), this.heroBlessed);
      const { applied, nextHp } = imperfectGuardDamage(mitigated, player.hp);
      if (applied > 0) {
        player.hp = nextHp;
        this.internalDamage = Math.min(player.maxHp - player.hp, this.internalDamage + applied);
        this.internalHealAt = now + BLOCK.internalHealDelayMs;
        this.internalHealCarry = 0;
        this.showDamage(player.x, player.y - 190, applied, '#e896dc', 32);
      }
      player.flash(0xffaa55);
      player.knockback.set(awayX * BLOCK.imperfectKnockback, awayY * BLOCK.imperfectKnockback * VERTICAL_SPEED_RATIO);
      this.guardPoseUntil = now + 130;
      this.guardDeflectUntil = 0;
      if (player.sprite instanceof HeroSprite) {
        player.sprite.setGuarding(true);
        player.sprite.setGuardMode('guard');
        player.sprite.triggerGuardRecoil();
      }
      const impResult = parryKind !== 'melee'
        ? undefined
        : enemy.onParried(now, BLOCK.imperfectStunMs, enemyPushX, enemyPushY, BLOCK.enemyKnockback * 0.55, false, charging && enemy.elite ? 'straight' : undefined);
      this.parryUntil = 0;
      this.parryReadyAt = now + BLOCK.imperfectCooldownMs;
      this.chargeHoldStart = undefined;
      this.chargeParryReady = false;
      this.nextAttackAt = Math.min(this.nextAttackAt, now + 90);
      const guardChips: Array<{ label: string; color: string }> = [];
      if (applied > 0) guardChips.push({ label: `내상 ${applied}`, color: '#f2a4e4' });
      if (lostAbsorb) guardChips.push({ label: '기운 흩어짐', color: '#b4becd' });
      this.hud.showParryFeedback({
        title: impResult?.outcome === 'continueChain' ? `막기  ${impResult.step} / ${impResult.total}` : '막기',
        accent: 0xe89348,
        titleColor: '#ffd4a3',
        chips: guardChips,
      });
      const [shakeMs, shakeIntensity] = HIT_FEEL.shake.imperfectGuard;
      this.cameras.main.shake(shakeMs, shakeIntensity);
      this.hitStop('imperfectGuard');
      this.drawHud();
      return true;
    }
    // 직전 패링 직후 짧은 보호 시간 안의 동시 피격은 피해만 막아 준다(새 패링 입력은 위에서 이미 우선 처리됨).
    if (now < this.parryGraceUntil) return false;
    // 막지 못하고 맞았을 때만 잠깐 무적이 된다. 막았을 때 무적을 주면 연타의 다음 타가 그냥 지나가 버린다.
    player.invulnerableUntil = now + PLAYER.invulnerableMs;
    // 방어력(DEF)만큼 받는 피해가 줄어든다.
    // 공명 중에는 받는 피해가 더 준다(최소 1).
    // 보스의 부식 산탄처럼 공격마다 배율(damageScale)이 다를 수 있다.
    const { taken, died } = this.hurtPlayer(enemy, enemy.stats.damage * enemy.strikeDamageScale * (hit?.damageScale ?? 1), enemy.stats.name);
    player.knockback.set((hit?.dx ?? c.facing) * ENEMY.knockback, (hit?.dy ?? 0) * ENEMY.knockback * VERTICAL_SPEED_RATIO);
    this.showDamage(player.x, player.y - 190, taken, '#ff8a7a');
    if (enemy.kind === 'ashen-moth') {
      // 부식성 가루: 잠깐 몸이 무거워진다.
      if (now >= this.slowedUntil) this.hud.showCallout('잿빛 가루에 몸이 무거워졌다');
      this.slowSpeedScale = ASH_SLOW.speedScale;
      this.slowedUntil = now + ASH_SLOW.durationMs;
      this.impacts.dust(player.x, player.y - 60, 5, now, 40);
    }
    if (enemy.kind === 'ashen-hound') {
      // 잿빛 반점: 잠깐 방어가 약해지고 느려진다(다시 맞으면 시간만 새로 잰다).
      if (now >= this.corrosionMarkUntil) this.hud.showCallout('잿빛 반점이 번졌다 · 방어 약화 · 둔화');
      this.corrosionMarkUntil = now + CORROSION_MARK.durationMs;
      // 기력 저하(둔화): 이미 더 강한 둔화(나방 가루·진흙)가 걸려 있으면 그쪽을 남긴다.
      if (now >= this.slowedUntil || this.slowSpeedScale >= CORROSION_MARK.speedScale) {
        this.slowSpeedScale = CORROSION_MARK.speedScale;
        this.slowedUntil = Math.max(this.slowedUntil, now + CORROSION_MARK.durationMs);
      }
    }
    const [shakeMs, shakeIntensity] = HIT_FEEL.shake.hurt;
    this.cameras.main.shake(shakeMs, shakeIntensity);
    this.impacts.screenFlash(0xff3b2f, 0.14, 160);
    this.impacts.dust(player.x, player.y, 4, now);
    this.hitStop('hurt');
    this.drawHud();
    if (died) this.onPlayerDeath();
    return true;
  };

  /**
   * 주인공이 피해를 받는다: 방어력(DEF)과 공명을 반영하고(최소 1), 받은 피해를 기록한다.
   * dot(부식 웅덩이 틱 피해)은 약초 기운·차지 패링 유지·콤보를 끊지 않도록 완화한다.
   * source: 쓰러졌을 때의 창에 보일 이름
   */
  private hurtPlayer(enemy: Enemy, damage: number, source: string, dot = false): { taken: number; died: boolean } {
    const player = this.player;
    if (!dot) {
      // 막지 못하고 정통으로 맞으면 회복 가능했던 내상도 사라지고 연속 패링 체인·차지·콤보가 끊긴다.
      this.internalDamage = 0;
      this.internalHealCarry = 0;
      // 칼에 담아 둔 힘도 흩어진다.
      if (activeAbsorb(this.absorb)) this.progressEffects.showPopup(player.x, player.y - 230, '기운이 흩어졌다', '#c8c8c8');
      this.absorb = NO_ABSORB;
      this.syncAbsorbHud();
      this.parryChain = { count: 0, lastAt: -Infinity };
      this.parryRiposteUntil = 0;
      this.moveVel = { vx: 0, vy: 0 };
      this.nextStepDustAt = 0;
      if (!player.isAttacking) {
        this.attackStartedAt = -Infinity;
        this.attackStageActive = 0;
      }
      this.blocking = false;
      this.parryUntil = 0;
      this.guardPoseUntil = 0;
      this.guardDeflectUntil = 0;
      this.parryWhiff = { count: 0, lastWhiffAt: -Infinity };
      this.parryPendingWhiff = false;
      this.parryWhiffDeferred = false;
      this.parryMultiUntil = 0;
      this.parryGraceUntil = 0;
      this.parryMultiHitEnemies.clear();
      this.chargeHoldStart = undefined;
      this.chargeParryReady = false;
      this.unboundUntil = 0;
      if (player.sprite instanceof HeroSprite) player.sprite.setGuarding(false);
      this.counterTarget = undefined;
      this.resetHitCombo();
    }
    const base = blessedTaken(resonanceTaken(mitigate(Math.round(damage), this.derived), this.resonating, RESONANCE), this.heroBlessed);
    const taken = this.now < this.corrosionMarkUntil ? Math.round(base * CORROSION_MARK.takenScale) : base;
    const died = player.hurt(taken, dot ? 0xb87ae6 : 0xff5a4a);
    this.damageLog = recordDamage(this.damageLog, { name: source, level: enemy.kind === 'mist-weaver' ? -1 : enemy.level }, taken);
    if (!dot && this.herb) {
      // 약초 기운은 직접 피격 시 사라진다(바닥 웅덩이 틱 피해에는 유지). 남은 체력이 기본 최대보다 많으면 기본 최대로 맞춘다.
      this.herb = 0;
      player.setMaxHp(this.stats.maxHp, false);
      if (!died) this.hud.showCallout('약초 기운이 사라졌다');
    }
    return { taken, died };
  }

  /**
   * 보스 2페이즈의 부식: 웅덩이 틱(작은 피해와 짧은 둔화, 무적 시간을 주지 않는다)과
   * 부식의 장막(터질 때 범위 안이면 큰 피해와 넉백).
   * 일반 패링으로는 장막을 막지 못하지만, 회피 무적 또는 차지 패링 릴리즈로 파훼할 수 있다.
   */
  private readonly onBossHazard = (enemy: Enemy, kind: HazardKind, hit: boolean, dirX: number, dirY: number): void => {
    const player = this.player, now = this.now;
    if (kind === 'rain' || kind === 'pillar' || kind === 'heal' || kind === 'downpour') {
      this.onGardenHazard(enemy, kind, hit, dirX, dirY);
      return;
    }
    // 진흙 아가리가 발밑에서 튀어 오른다: 막을 수 없고, 구르기 무적이나 물결 밖으로 벗어나 피한다.
    if (kind === 'emerge') {
      const c = enemy.character;
      this.cameras.main.shake(260, 0.01);
      this.impacts.dust(c.x, c.y, 14, now, 110);
      if (!hit || !player.alive || now < player.invulnerableUntil || this.dialogue.isOpen) return;
      const { taken, died } = this.hurtPlayer(enemy, enemy.stats.damage * SWAMP_MAW.dive.damageScale, `${enemy.stats.name}(튀어 오르기)`, false);
      this.showDamage(player.x, player.y - 190, taken, '#ffb47a');
      player.invulnerableUntil = now + PLAYER.invulnerableMs;
      player.knockback.set(dirX * ENEMY.knockback * 1.8, dirY * ENEMY.knockback * 1.8 * VERTICAL_SPEED_RATIO);
      this.hitStop('hurt');
      this.drawHud();
      if (died) this.onPlayerDeath();
      return;
    }
    const veil = kind === 'veil';
    const mud = enemy.midBoss === 'swamp-maw';
    // 차지 패링: 바라보는 8방향(±22.5°)에서 터진 부식의 장막 폭발을 정면으로 받아쳐 장막을 파훼한다(대경직 없음).
    if (veil && hit && player.alive && !this.dialogue.isOpen) {
      const c = enemy.character;
      const heroDir = player.sprite instanceof HeroSprite ? player.sprite.lookDirection : (player.facing < 0 ? 'left' : 'right');
      if (isUnboundActive(now, this.unboundUntil, isAttackInGuardDirection(heroDir, c.x - player.x, c.y - player.y))) {
        const awayX = dirX || (c.x >= player.x ? -1 : 1);
        const awayY = dirY * 0.25;
        const enemyPushX = Math.sign(c.x - player.x) || -awayX;
        const enemyPushY = Math.sign(c.y - player.y) * 0.25;
        this.triggerUnboundCounter(enemy, player.x, player.y - 95, awayX, awayY, enemyPushX, enemyPushY);
        return;
      }
    }
    if (veil) {
      this.cameras.main.shake(320, 0.012);
      this.impacts.screenFlash(0x8a2bd0, 0.18, 260);
    }
    if (!hit || !player.alive || now < player.invulnerableUntil || this.dialogue.isOpen) return;
    const scale = veil ? BOSS.veil.damageScale : mud ? SWAMP_MAW.mud.damageScale : BOSS.pool.damageScale;
    const { taken, died } = this.hurtPlayer(enemy, enemy.stats.damage * scale, `${enemy.stats.name}(${veil ? '부식의 장막' : mud ? '진흙 웅덩이' : '부식 웅덩이'})`, !veil);
    this.showDamage(player.x, player.y - 190, taken, veil ? '#ff8a7a' : '#c9a3e6');
    if (veil) {
      player.invulnerableUntil = now + PLAYER.invulnerableMs;
      player.knockback.set(dirX * ENEMY.knockback * 1.6, dirY * ENEMY.knockback * 1.6 * VERTICAL_SPEED_RATIO);
      this.impacts.screenFlash(0xff3b2f, 0.18, 200);
      this.hitStop('hurt');
    } else {
      if (now >= this.slowedUntil) this.hud.showCallout(mud ? '진흙이 발을 붙잡는다' : '부식 웅덩이에 발이 무거워졌다');
      this.slowSpeedScale = mud ? SWAMP_MAW.mud.slowScale : ASH_SLOW.speedScale;
      this.slowedUntil = Math.max(this.slowedUntil, now + (mud ? SWAMP_MAW.mud.slowMs : BOSS.pool.slowMs));
    }
    this.drawHud();
    if (died) this.onPlayerDeath();
  };

  /**
   * 시들지 않는 정원지기의 기술 (combat/undyingGardener.ts):
   *  - 물방울 비: 물빛 원 안이면 맞는다. 막을 수 없고, 회피(무적)나 원 밖으로 빠져 피한다.
   *  - 물기둥: 범위 안이면 크게 맞고 밀려나 흠뻑 젖어 잠시 느려진다. 회피나 차지 패링(정면)으로 파훼한다.
   *  - 회복 시도: 막아 둔 물길에서는 진흙과 물풀만 떨어지고 체력은 차지 않는다. 연못 기슭에서 물풀 덩굴이가 기어 올라온다.
   *  - 비 장막: 굵은 비가 화면을 흐리고, 젖은 땅(얕은 물웅덩이)이 고여 걸음을 늦춘다.
   */
  private onGardenHazard(enemy: Enemy, kind: 'rain' | 'pillar' | 'heal' | 'downpour', hit: boolean, dirX: number, dirY: number): void {
    const player = this.player, now = this.now;
    const cast = enemy.gardenCast;
    if (kind === 'heal') {
      this.gardenSkills?.failedHeal(CHANNEL_ORDER.map(id => {
        const path = CHANNELS[id].path;
        return { ...path[path.length - 1]! };
      }), now);
      this.hud.showCallout('정원지기가 연못 물을 부른다… 막힌 물길에서는 진흙과 물풀만 흘러내린다');
      this.spawnGardenCreepers(GARDENER.heal.creepers);
      return;
    }
    if (kind === 'downpour') {
      this.hud.showCallout('굵은 비가 쏟아진다! 정원지기의 얼굴에서 꽃잎만 빛난다');
      this.cameras.main.shake(260, 0.004);
      for (let i = 0; i < GARDENER.downpour.puddles; i++) this.addDownpourPuddle(now);
      this.downpourPuddleAt = now + GARDENER.downpour.puddleEveryMs;
      return;
    }
    if (kind === 'rain' && cast?.drops) this.gardenSkills?.splash(cast.drops, now);
    if (kind === 'pillar' && cast?.center) {
      this.gardenSkills?.pillar(cast.center, now);
      this.cameras.main.shake(260, 0.009);
      // 차지 패링: 바라보는 8방향(±22.5°)에서 솟구친 물기둥을 정면으로 받아쳐 흩어 버린다.
      if (hit && player.alive && !this.dialogue.isOpen) {
        const c = cast.center;
        const heroDir = player.sprite instanceof HeroSprite ? player.sprite.lookDirection : (player.facing < 0 ? 'left' : 'right');
        if (isUnboundActive(now, this.unboundUntil, isAttackInGuardDirection(heroDir, c.x - player.x, c.y - player.y))) {
          const body = enemy.character;
          const awayX = dirX || (body.x >= player.x ? -1 : 1);
          this.triggerUnboundCounter(enemy, player.x, player.y - 95, awayX, dirY * 0.25,
            Math.sign(body.x - player.x) || -awayX, Math.sign(body.y - player.y) * 0.25);
          return;
        }
      }
    }
    if (!hit || !player.alive || now < player.invulnerableUntil || this.dialogue.isOpen) return;
    const pillar = kind === 'pillar';
    const scale = pillar ? GARDENER.pillar.damageScale : GARDENER.rain.damageScale;
    const { taken, died } = this.hurtPlayer(enemy, enemy.stats.damage * scale, `${enemy.stats.name}(${pillar ? '솟구치는 물기둥' : '물방울 비'})`, false);
    this.showDamage(player.x, player.y - 190, taken, '#9fdcff');
    player.invulnerableUntil = now + PLAYER.invulnerableMs;
    this.hitStop('hurt');
    if (pillar) {
      player.knockback.set(dirX * ENEMY.knockback * 1.5, dirY * ENEMY.knockback * 1.5 * VERTICAL_SPEED_RATIO);
      if (now >= this.slowedUntil) this.hud.showCallout('흠뻑 젖어 몸이 무거워졌다');
      this.slowSpeedScale = GARDENER.pillar.slowScale;
      this.slowedUntil = Math.max(this.slowedUntil, now + GARDENER.pillar.slowMs);
    }
    this.drawHud();
    if (died) this.onPlayerDeath();
  }

  /** 비 장막: 주인공 둘레에 젖은 땅(조금 큰 물웅덩이)이 하나 고인다 */
  private addDownpourPuddle(now: number): void {
    const area = this.walkArea;
    for (let tries = 0; tries < 6; tries++) {
      const angle = Math.random() * Math.PI * 2, r = 60 + Math.random() * 200;
      const x = this.player.x + Math.cos(angle) * r, y = this.player.y + Math.sin(angle) * r * 0.55;
      if (!area.contains(x, y)) continue;
      this.waterPuddles?.add(x, y, now, 1.35, 5200);
      return;
    }
  }

  /** 정원지기의 부름으로 연못 기슭에서 물풀 덩굴이가 기어 올라온다 (결계 안, 다시 나오지 않는다) */
  private spawnGardenCreepers(wanted: number): void {
    const alive = [...this.gardenCreepers].filter(e => e.character.alive).length;
    const count = creepersToSpawn(wanted, alive);
    const points = GARDEN_CREEPER_POINTS.filter(p => !this.arena || insideArena(this.arena, p.x, p.y));
    for (let i = 0; i < count; i++) {
      const p = points[(alive + i) % points.length] ?? GARDEN_CREEPER_POINTS[0]!;
      const creeper = new Enemy(this, 'pondweed-creeper', p.x, p.y, CREEPER_LEVEL);
      this.enemies.push(creeper);
      this.storyEnemies.add(creeper);
      this.gardenCreepers.add(creeper);
      this.impacts.dust(p.x, p.y, 8, this.now, 70);
    }
    if (count > 0 && this.companion?.def.id === 'companion-kaya') this.hud.showCallout('카야: 덩굴이는 내가 맡을게! 넌 저 큰 걸!');
  }

  /** 연못골: 물풀 덩굴이가 떨어진 자리의 물웅덩이, 비 장막 동안 고이는 젖은 땅, 정원지기의 기술 그림 */
  private updatePond(time: number): void {
    if (!this.waterPuddles) return;
    for (const enemy of this.enemies) {
      if (enemy.kind !== 'pondweed-creeper') continue;
      const landing = enemy.takeLanding();
      if (landing) this.waterPuddles.add(landing.x, landing.y, time);
    }
    const gardener = this.enemies.find(e => e.midBoss === 'undying-gardener' && e.character.alive);
    if (gardener && time < gardener.downpourUntil && time >= this.downpourPuddleAt) {
      this.addDownpourPuddle(time);
      this.downpourPuddleAt = time + GARDENER.downpour.puddleEveryMs;
    }
    this.waterPuddles.update(time);
    this.gardenSkills?.update(time, gardener);
  }

  /** 흡수: 정밀 패링으로 막아 낸 적의 힘(속성)을 칼에 tiers단 담고 좌상단 흡수 뱃지를 갱신한다. */
  private gainAbsorb(enemy: Enemy, tiers: number): void {
    const element = absorbElementOf(enemy.kind);
    // 잔광을 되찾기 전에는 정밀 패링으로 담는 힘이 1단까지만 찬다(story/afterglow.ts).
    const cap = absorbTierCap(this.afterglowSave, ABSORB.maxTier);
    const next = absorbParry(this.absorb, element, tiers);
    this.absorb = next.tier > cap ? { ...next, tier: cap } : next;
    this.syncAbsorbHud();
  }

  private absorbBannerInfo() {
    const active = activeAbsorb(this.absorb);
    if (!active) return undefined;
    const look = ABSORB_LOOK[active.element];
    return {
      name: look.name,
      tier: active.tier,
      maxTier: ABSORB.maxTier,
      color: look.color,
      textColor: look.text,
      elementReady: elementReady(active),
    };
  }

  private syncAbsorbHud(): void {
    const active = activeAbsorb(this.absorb);
    if (!active) {
      this.hud?.setAbsorb(undefined);
      return;
    }
    const look = ABSORB_LOOK[active.element];
    this.hud?.setAbsorb({
      name: look.name,
      tier: active.tier,
      maxTier: ABSORB.maxTier,
      color: look.color,
      textColor: look.text,
      damageScale: absorbDamageScale(active.tier),
      elementReady: elementReady(active),
    });
  }

  /**
   * 이 명중에 속성을 싣는지: 3단일 때 정밀 패링 뒤 맨 첫 명중 한 번만 싣는다(같은 칼질의 다른 적에게는 싣지 않는다).
   * 실으면 칼에 담긴 속성을 비운다(단수와 남은 시간은 그대로).
   */
  private claimElement(trace: NonNullable<typeof this.attackTrace>, enemy: Enemy): boolean {
    if (trace.elementHit) return trace.elementHit === enemy;
    if (!elementReady(trace.absorb) || !this.absorb.charged) return false;
    trace.elementHit = enemy;
    this.absorb = spendElement(this.absorb);
    this.syncAbsorbHud();
    return true;
  }

  /**
   * 정밀 패링 뒤 첫 명중: 속성 효과(서리는 얼림, 부식은 웅덩이, 기운은 크게 밀어냄, 안개는 길어진 칼끝)와 알림.
   */
  private releaseAbsorb(trace: NonNullable<typeof this.attackTrace>, enemy: Enemy, x: number, y: number, died: boolean): void {
    const absorbed = trace.absorb;
    if (!absorbed) return;
    const now = this.now, c = enemy.character, look = ABSORB_LOOK[absorbed.element];
    this.hud.showCallout(`${look.name} 일격 ${'◆'.repeat(absorbed.tier)}`, { color: look.text, stroke: '#14202a', scale: 1.3 + absorbed.tier * 0.06 });
    this.impacts.screenFlash(look.color, 0.1 + absorbed.tier * 0.03, 160);
    this.impacts.parryBurst(x, y, trace.direction.x, trace.direction.y, absorbed.tier >= 3 ? 'chainBreak' : 'perfect', absorbed.tier, now, c.y + 2);
    if (absorbed.element === 'frost' && !died) {
      enemy.chill(now + ABSORB.frost.chillMs[absorbed.tier], ABSORB.frost.speedScale, ABSORB.frost.windupScale);
      this.progressEffects.showPopup(c.x, c.y - 165, '얼어붙음', look.text);
    } else if (absorbed.element === 'corrosion') {
      this.allyPools.push({ x: c.x, y: c.y, until: now + ABSORB.corrosion.poolMs, nextTick: now + ABSORB.corrosion.tickMs, tier: absorbed.tier });
    }
  }

  /**
   * 패링·차지 패링으로 받아친 원거리 공격을 원래 온 방향(dir)으로 그대로 되돌려 보낸다.
   */
  private launchReflectedShot(
    source: Enemy,
    x: number,
    y: number,
    dx: number,
    dy: number,
    unbound: boolean,
    damageScale = 1,
  ): void {
    const base = Math.max(this.stats.damageMax, source.stats.damage * damageScale);
    const mult = unbound ? BOSS.unboundCounterScale : 1.5;
    const damage = Math.max(1, Math.round(base * mult * this.resonanceDamage()));
    this.reflectedShots.push({ x: this.player.x + dx * 24, y: this.player.y + dy * 24, dx, dy, travelled: 0, damage, unbound, source });
    this.impacts.thrustCone(x, y, dx, dy * VERTICAL_SPEED_RATIO, unbound ? 0xffe478 : 0xbfe9ff, this.now);
  }

  /** 반사된 원거리 탄환이 날아가며 경로상의 첫 적(쏜 적 포함)에게 명중한다. */
  private updateReflectedShots(time: number, dt: number): void {
    const g = this.reflectedGraphics;
    if (g) g.clear();
    if (!this.reflectedShots.length) return;
    const speed = 640;
    const maxRange = 720;
    const remain: typeof this.reflectedShots = [];
    for (const shot of this.reflectedShots) {
      const step = speed * dt;
      const nx = shot.x + shot.dx * step;
      const ny = shot.y + shot.dy * step;
      if (!this.walkArea.hasClearPath(shot.x, shot.y, nx, ny) || shot.travelled + step >= maxRange) {
        this.impacts.dust(shot.x, shot.y, 4, time, 28);
        continue;
      }
      const hitBox: EnemyHit = {
        fromX: shot.x, fromY: shot.y, toX: nx, toY: ny,
        radiusX: 46, radiusY: 34, dx: shot.dx, dy: shot.dy,
      };
      let hitTarget: Enemy | undefined;
      for (const enemy of this.enemies) {
        const c = enemy.character;
        if (!c.alive || enemy.untouchable || enemy === this.mistWeaver?.caster || enemy === this.holdoutCaster) continue;
        if (enemyHitReaches(hitBox, c.x, c.y)) { hitTarget = enemy; break; }
      }
      if (hitTarget) {
        const tc = hitTarget.character;
        const damage = monsterDamageTaken(Math.round(shot.damage * staggerDamageMultiplier(hitTarget.stagger)), hitTarget.stats.defense);
        const died = tc.hurt(damage, shot.unbound ? 0xfff0a0 : 0xbfe9ff);
        this.showDamage(tc.x, tc.y - 110, damage, shot.unbound ? '#ffe878' : '#bfe9ff', shot.unbound ? 52 : 44, shot.dx);
        this.impacts.impact(tc.x, tc.y - 60, shot.dx, shot.dy, shot.unbound ? 'finisher' : 'counter', time, tc.y);
        this.impacts.slashCut(tc.x, tc.y - 60, Math.atan2(shot.dy * VERTICAL_SPEED_RATIO, shot.dx), 'counter', time);
        this.resolveEnemyHit(hitTarget, died, shot.dx, shot.dy, PLAYER.knockback * (shot.unbound ? 1.5 : 1.1));
        continue;
      }
      shot.x = nx;
      shot.y = ny;
      shot.travelled += step;
      if (g) {
        const vy = shot.y - 54;
        const tailX = shot.x - shot.dx * 34;
        const tailY = vy - shot.dy * 34;
        const core = shot.unbound ? 0xfff4b0 : 0xe8fbff;
        const aura = shot.unbound ? 0xffc84a : 0x67d6ff;
        g.lineStyle(10, aura, 0.35).lineBetween(tailX, tailY, shot.x, vy);
        g.lineStyle(4, core, 0.92).lineBetween(tailX, tailY, shot.x, vy);
        g.fillStyle(aura, 0.55).fillCircle(shot.x, vy, shot.unbound ? 13 : 10);
        g.fillStyle(core, 1).fillCircle(shot.x, vy, shot.unbound ? 7 : 5);
      }
      remain.push(shot);
    }
    this.reflectedShots = remain;
  }

  /**
   * 흡수 표시와 시온 편 부식 웅덩이 (게임 시계).
   *  - 칼에 힘이 담겨 있으면 칼날을 따라 속성 색으로 빛나고, 발밑에 단수만큼 마름모가 뜬다.
   *  - 언 적의 발밑에는 서리 고리.
   *  - 부식 웅덩이는 tickMs마다 위에 선 적을 갉는다.
   */
  private updateAbsorb(time: number): void {
    const glow = this.absorbGlow, ground = this.absorbGround;
    if (!glow || !ground) return;
    glow.clear();
    ground.clear();
    const player = this.player;
    const stored = player.alive ? activeAbsorb(this.absorb) : undefined;
    const held = stored;
    if (held && player.sprite instanceof HeroSprite) {
      const look = ABSORB_LOOK[held.element];
      // 속성을 실은 칼질 동안에는 안개의 길어진 칼끝까지 빛난다.
      const swing = player.isAttacking ? this.attackTrace?.absorb : undefined;
      const drawn = player.sprite.getBlade(), reach = swing ? absorbReach(swing) : 1;
      const blade = { base: drawn.base, tip: { x: drawn.base.x + (drawn.tip.x - drawn.base.x) * reach, y: drawn.base.y + (drawn.tip.y - drawn.base.y) * reach } };
      const pulse = 0.55 + 0.25 * Math.sin(time / 70);
      glow.setDepth(player.y + 6);
      // 칼을 뽑은 동안(공격·막기)은 칼날이 빛나고, 칼집에 있을 때는 발밑에 기운이 감돈다.
      if (Math.hypot(blade.tip.x - blade.base.x, blade.tip.y - blade.base.y) > 10) {
        glow.lineStyle(10 + held.tier * 4, look.color, 0.22 * pulse).lineBetween(blade.base.x, blade.base.y, blade.tip.x, blade.tip.y);
        glow.lineStyle(3 + held.tier, look.color, 0.85).lineBetween(blade.base.x, blade.base.y, blade.tip.x, blade.tip.y);
      }
    }
    if (stored && player.sprite instanceof HeroSprite) {
      const look = ABSORB_LOOK[stored.element], held = stored;
      const pulse = 0.55 + 0.25 * Math.sin(time / 70);
      const ring = 1 + 0.06 * Math.sin(time / 120);
      // 3단이고 속성을 아직 싣지 않았으면 고리가 또렷하고, 그 밖에는 흐리다.
      const charge = elementReady(held) ? 1 : 0.4;
      glow.lineStyle(2 + held.tier, look.color, 0.7 * charge).strokeEllipse(player.x, player.y, 96 * ring, 32 * ring);
      glow.fillStyle(look.color, 0.12 * pulse).fillEllipse(player.x, player.y, 96 * ring, 32 * ring);
      // 단수만큼의 마름모는 이름 위에 띄운다(발밑은 바위·풀에 가려진다).
      for (let i = 0; i < held.tier; i++) {
        const px = player.x + (i - (held.tier - 1) / 2) * 18, py = player.y - 236;
        glow.fillStyle(look.color, 0.95).fillPoints([
          new Phaser.Math.Vector2(px, py - 6), new Phaser.Math.Vector2(px + 5, py),
          new Phaser.Math.Vector2(px, py + 6), new Phaser.Math.Vector2(px - 5, py),
        ], true);
      }
    }
    for (const enemy of this.enemies) {
      const c = enemy.character;
      if (!c.alive || !enemy.chilled(time)) continue;
      const a = 0.55 + 0.2 * Math.sin(time / 90);
      ground.lineStyle(3, ABSORB_LOOK.frost.color, a).strokeEllipse(c.x, c.y, 110, 38);
      ground.fillStyle(ABSORB_LOOK.frost.color, 0.16).fillEllipse(c.x, c.y, 110, 38);
    }
    const { rx, ry, tickMs, tickRatio } = ABSORB.corrosion;
    this.allyPools = this.allyPools.filter(pool => pool.until > time);
    for (const pool of this.allyPools) {
      const left = Math.min(1, (pool.until - time) / 600);
      ground.fillStyle(ABSORB_LOOK.corrosion.color, 0.42 * left).fillEllipse(pool.x, pool.y, rx * 2, ry * 2);
      ground.lineStyle(3, 0xe0c4ff, 0.75 * left).strokeEllipse(pool.x, pool.y, rx * 2 - 8 + Math.sin(time / 110) * 6, ry * 2 - 4);
      if (time < pool.nextTick) continue;
      pool.nextTick = time + tickMs;
      for (const enemy of this.enemies) {
        const c = enemy.character;
        if (!c.alive || enemy.untouchable || !insidePool(c.x - pool.x, c.y - pool.y)) continue;
        const damage = monsterDamageTaken(Math.round(this.stats.damageMax * tickRatio[pool.tier] * this.resonanceDamage() * staggerDamageMultiplier(enemy.stagger)), enemy.stats.defense);
        const died = c.hurt(damage, ABSORB_LOOK.corrosion.color);
        this.showDamage(c.x, c.y - 100, damage, ABSORB_LOOK.corrosion.text, 28);
        if (died) this.resolveEnemyHit(enemy, true, 0, 0, 0);
        else if (enemy.boss && entersPhaseTwo(enemy.phase, c.hp, c.maxHp)) this.startBossRoar(enemy);
      }
    }
  }

  /** 충돌 지점의 월드 좌표를 화면 좌표로 바꿔 HUD 공명 구슬로 빨려 들어가는 조각을 띄운다. */
  private launchOrbAbsorb(worldX: number, worldY: number, nextCharge: number): void {
    const orbIdx = Math.min(RESONANCE.orbs - 1, Math.floor((nextCharge - 1) / RESONANCE.parts));
    const cam = this.cameras.main;
    const sx = (worldX - cam.worldView.x) * cam.zoom;
    const sy = (worldY - cam.worldView.y) * cam.zoom;
    const full = nextCharge >= RESONANCE.cost;
    this.impacts.absorbOrb(sx, sy, ORBS.x + orbIdx * ORBS.gap, ORBS.y, full ? 0xfff0a0 : 0xffe066, () => {
      this.hud.pulseOrb(orbIdx);
      this.combatAudio.playOrbAbsorb(full);
    });
  }

  /**
   * 차지 패링 파훼 연출과 보상:
   * 0 피해, 부식의 장막 포함 적 강공격 파훼 + 초대형 경직 + 반사 충격 피해 + 공명 구슬 1칸 통째 충전 + 내상 전량 회복.
   */
  private triggerUnboundCounter(
    enemy: Enemy,
    x: number,
    y: number,
    awayX: number,
    awayY: number,
    enemyPushX: number,
    enemyPushY: number,
    rangedHit?: EnemyHit,
  ): void {
    const player = this.player, now = this.now, c = enemy.character;
    this.unboundUntil = 0;
    this.parryUntil = 0;
    this.blocking = false;
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.parryBufferLeft = 0;
    this.parryWhiff = { count: 0, lastWhiffAt: -Infinity };
    this.parryReadyAt = now;
    this.chargeHoldStart = undefined;
    this.chargeParryReady = false;
    this.nextAttackAt = Math.min(this.nextAttackAt, now);
    this.parryChain = nextParryChain(this.parryChain, now);

    this.guardPoseUntil = now + 225;
    this.guardDeflectUntil = now + 225;
    if (player.sprite instanceof HeroSprite) {
      player.sprite.setParryTier(3);
      player.sprite.setGuarding(true);
      player.sprite.setGuardMode('deflect');
      player.sprite.triggerGuardRecoil();
    }
    const ub = player.sprite instanceof HeroSprite ? player.sprite.getBlade() : undefined;
    const clashX = ub ? ub.base.x + (ub.tip.x - ub.base.x) * 0.55 : x;
    const clashY = ub ? ub.base.y + (ub.tip.y - ub.base.y) * 0.55 : y;

    this.combatAudio.playUnboundCounter();
    this.impacts.parryBurst(clashX, clashY, -awayX, -awayY, 'unbound', 3, now, player.y + 2);
    player.flash(0xfff4b0);
    player.knockback.set(awayX * BLOCK.perfectRecoil * 1.15, awayY * BLOCK.perfectRecoil * VERTICAL_SPEED_RATIO);
    player.invulnerableUntil = Math.max(player.invulnerableUntil, now + 450);

    // 공명 구슬 1칸(3조각) 통째 충전 (잔광을 되찾기 전에는 금이 가 있어 차지 않는다)
    if (!resonanceCracked(this.afterglowSave)) {
      const prevCharge = this.resonanceCharge;
      const nextCharge = addResonanceParts(prevCharge, BLOCK.unboundResonanceParts, maxCharge(RESONANCE));
      this.setResonanceCharge(nextCharge);
      if (nextCharge > prevCharge) this.launchOrbAbsorb(clashX, clashY, nextCharge);
    }

    // 차지 패링은 칼에 힘을 단번에 가득 담는다(금 간 동안은 1단까지).
    this.gainAbsorb(enemy, ABSORB.maxTier);

    // 쌓여 있던 내상 전량 즉시 회복
    let recoveredUnbound = 0;
    if (this.internalDamage > 0) {
      const healed = recoverInternal(player.hp, player.maxHp, this.internalDamage, this.internalDamage);
      recoveredUnbound = healed.recovered;
      player.hp = healed.hp;
      this.internalDamage = healed.internal;
    }

    if (rangedHit) {
      // 원거리 공격을 차지 패링한 경우 원래 온 방향으로 강한 반사탄을 되돌려 보낸다.
      const refDir = reflectDirection(rangedHit.dx, rangedHit.dy);
      this.launchReflectedShot(enemy, x, y, refDir.x, refDir.y, true, rangedHit.damageScale ?? 1);
    } else {
      // 보스·적 패턴 파훼 + 차지 패링 반사 충격파 피해 (대경직 없음)
      enemy.onUnboundParried(now, BOSS.unboundStunMs, enemyPushX, enemyPushY, BLOCK.enemyKnockback);
      if (c.alive && !enemy.untouchable) {
        const shockDamage = monsterDamageTaken(
          Math.round(this.stats.damageMax * BOSS.unboundCounterScale * this.resonanceDamage() * staggerDamageMultiplier(enemy.stagger)),
          enemy.stats.defense,
        );
        const died = c.hurt(shockDamage, 0xfff0a0);
        this.showDamage(c.x, c.y - 125, shockDamage, '#ffe878', 56);
        if (died) this.resolveEnemyHit(enemy, true, enemyPushX, enemyPushY, BLOCK.enemyKnockback * 1.5);
        else if (enemy.boss && entersPhaseTwo(enemy.phase, c.hp, c.maxHp)) this.startBossRoar(enemy);
      }
    }

    this.focusCompanion(enemy);
    this.bumpHitCombo(1, 'counter');
    this.dodgeReadyAt = Math.max(now, this.dodgeReadyAt - BLOCK.unboundDodgeRefundMs);
    this.questEvent({ type: 'parry' });
    const unboundChips: Array<{ label: string; color: string }> = [];
    if (rangedHit) unboundChips.push({ label: '강화 반사', color: '#ffe67a' });
    if (recoveredUnbound > 0) unboundChips.push({ label: `내상 +${recoveredUnbound}`, color: '#9ff2c8' });
    this.hud.showParryFeedback({
      title: '차지 패링',
      accent: 0xffd24c,
      titleColor: '#fff4b8',
      absorb: this.absorbBannerInfo(),
      chips: unboundChips,
      heavy: true,
    });
    const [shakeMs, shakeIntensity] = HIT_FEEL.shake.unbound;
    this.cameras.main.shake(shakeMs, shakeIntensity);
    this.triggerCameraZoom(BLOCK.zoomUnboundPeak, BLOCK.zoomInMs, 240);
    this.hitStop('unbound');
    this.parrySlowOutScaleVal = BLOCK.unboundSlowOutScale;
    this.parrySlowOutDur = BLOCK.unboundSlowOutMs;
    this.parrySlowOutLeft = BLOCK.unboundSlowOutMs;
    this.drawHud();
  }

  /**
   * 대화가 끝난 뒤 그 사람에게 이어지는 일: 상점 열기, 쉬어 가기·치료 묻기.
   * 서브 퀘스트 의뢰를 '나중에'로 미뤘을 때는 평소 대화처럼 이어 간다(quest 없이 부른다).
   */
  private afterTalk(target: Interactable, quest: ReturnType<typeof talkTo>): void {
    // 3장 메인 2: 렌에게 지도값을 들은 뒤 이어서 지도를 살지 묻고(값을 내는 단계), 산 뒤에는 깎아 준 반값도 치를지 묻는다.
    if (target.id === 'npc-ren' && quest?.progressed?.id === 'river-end-promise' && quest.stepDone) {
      if (quest.stepDone.cost) this.offerRenRemainder();
      else this.openDialogue(target);
      return;
    }
    // 메리나와의 평소 대화가 끝나면 잡화점을 연다.
    if (!quest && target.id === 'npc-merina') this.openItemPanel('shop');
    // 페른: "남문의 수레"를 끝낸 대화 뒤, 그리고 그 뒤의 평소 대화 뒤에 수레(상점)를 연다.
    // 진행 안내(서브 퀘스트를 받은 뒤의 재촉 대사)는 평소 대화처럼 본다. "행상인의 짐"을 끝낸 뒤에도 바로 연다.
    const plainTalk = !quest?.accepted && !quest?.completed && !quest?.progressed;
    // 3장 메인 2 뒤 물안개 나루의 조안: 작별 때의 약속("강을 건널 땐 내가 노를 저어 줄게")대로 동쪽 강변으로 건네준다.
    if (plainTalk && target.id === 'npc-joan' && this.mapId === 'ferry-village' && joanBackAtFerry(this.quests)) {
      this.storyChoice?.open(() => this.enterDoor(FERRY_EAST_BANK_BOAT), {
        title: '조안의 배',
        text: '조안이 노를 쥐고 강 건너 동쪽 강변을 가리킨다.',
        summary: '동쪽 강변으로 건너간다',
        yes: '배 타기', no: '나중에',
      });
      return;
    }
    if (target.id === 'npc-fern' && fernShopOpen(this.quests)
      && (plainTalk || quest?.completed?.id === 'fern-cart' || quest?.completed?.id === 'fern-cover')) this.openFernShop();
    // 마르타: "멈춘 나루"를 끝낸 뒤 대장간 안에서 평소 대화가 끝나면 청동 장비를 판다.
    if (plainTalk && target.id === 'npc-marta' && this.mapId === FERRY_SMITHY && martaShopOpen(this.quests)) this.openCharacterPanel('items', true, false, 'marta');
    // 도란과 대장간에서 대화가 끝나면 장비 상점을 연다. 습격 중 야외나 퀘스트 수락·진행·완료 직후에는 열지 않는다.
    if (this.mapId === 'in-smithy' && !quest?.accepted && !quest?.completed && !quest?.progressed && target.id === 'npc-doran') this.openCharacterPanel('items', true);
    // '담금질 재료'를 끝내면 대장간 창을 열어 방금 받은 무료 강화와 강화 메뉴를 보여 준다.
    if (this.mapId === 'in-smithy' && quest?.completed?.id === 'doran-gel') this.openCharacterPanel('items', true);
    // 로제타와의 평소 대화가 끝나면 쉬어 갈지 묻는다 (습격의 밤에는 묻지 않는다).
    // 치유소 또는 리네아의 집에서 에일라와 대화가 끝나면(퀘스트 수락·진행·완료 직후 제외) 치료해 줄지 묻는다.
    if (!quest?.accepted && !quest?.completed && !quest?.progressed && target.id === 'npc-eila'
      && (this.mapId === 'in-clinic' || this.mapId === 'in-linea')) {
      this.storyChoice?.open(() => this.healAtClinic(), {
        title: '에일라의 치료',
        text: '다친 데가 있으면 봐 줄게.',
        summary: '체력 모두 회복 · 잿빛 둔화 해제\n약초 기운: 처음 맞을 때까지 최대 체력 +10%',
        yes: '치료받기', no: '괜찮아요',
      });
    }
    // 서브 9: 윗선착장의 핀에게 말을 걸면(진행 안내 뒤) 연을 띄울지 묻는다.
    if (plainTalk && target.id === 'npc-finn' && this.mapId === 'ferry-village' && kiteFlightReady(this.quests)) {
      this.storyChoice?.open(() => this.startKiteFlight(), {
        title: '다시 나는 연',
        text: '핀이 얼레를 내밀며 강 위 하늘을 가리킨다.',
        summary: '줄 당기기 버튼을 누르고 있으면 당기고, 떼면 풀어요.\n바람이 불 때 당기면 연이 오른다 · 줄이 너무 팽팽하면 연이 떨어진다\n45초 안에 끝까지 띄우면 성공',
        yes: '연 띄우기', no: '나중에',
      });
    }
    if (plainTalk && target.id === 'npc-dor' && shelterRestOpen(this.quests)) {
      this.storyChoice?.open(() => this.restWithPresentation('shelter'), {
        title: '고개 쉼터에서 쉬어 가기',
        text: '도르가 모닥불에 장작을 한 아름 더 얹는다.',
        summary: `체력 회복  ·  ${this.player.hp} / ${this.player.maxHp} → ${this.player.maxHp} / ${this.player.maxHp}\n다음 시작 위치  ·  동쪽 고갯길 고개 쉼터`,
        hint: '휴식은 무료이며 퀘스트 진행과 시간대는 바뀌지 않습니다.',
        yes: '쉬어 가기', no: '돌아가기',
      });
    }
    // 3장 메인 3을 마친 뒤: 연못골 오델의 모닥불에서 쉬어 간다(바깥 휴식 지점).
    if (plainTalk && target.id === 'npc-odel' && pondRestOpen(this.quests)) {
      this.storyChoice?.open(() => this.restWithPresentation('pond-village'), {
        title: '연못골 모닥불에서 쉬어 가기',
        text: '오델이 모닥불에 마른 갈대를 얹고 자리를 내준다.',
        summary: `체력 회복  ·  ${this.player.hp} / ${this.player.maxHp} → ${this.player.maxHp} / ${this.player.maxHp}\n다음 시작 위치  ·  연못골 모닥불`,
        hint: '휴식은 무료이며 퀘스트 진행과 시간대는 바뀌지 않습니다.',
        yes: '쉬어 가기', no: '돌아가기',
      });
    }
    // 나루 여관 주인: 평소 대화나 퀘스트 안내(진행·완료가 아닌 대화) 뒤에 쉬어 갈지 묻는다.
    if (!quest?.accepted && !quest?.completed && !quest?.progressed && target.id === 'npc-fog-innkeeper' && ferryInnRestOpen(this.quests)) {
      this.storyChoice?.open(() => this.restWithPresentation('ferry-inn'), {
        title: '나루 여관에서 잠자기',
        text: '여관 주인이 강 쪽 창을 닫고 방을 내준다.',
        summary: `체력 회복  ·  ${this.player.hp} / ${this.player.maxHp} → ${this.player.maxHp} / ${this.player.maxHp}\n다음 시작 위치  ·  물안개 나루 여관`,
        hint: '숙박은 무료입니다. 일반 숙박은 퀘스트 진행과 필드 시간대에 영향을 주지 않습니다.',
        yes: '잠자기', no: '돌아가기',
      });
    }
    // 버들목 여관 주인: 3장 메인 1에서 버들목에 닿은 뒤로 평소 대화 끝에 쉬어 갈지 묻는다.
    if (!quest?.accepted && !quest?.completed && !quest?.progressed && target.id === 'npc-willow-innkeeper' && willowInnRestOpen(this.quests)) {
      this.storyChoice?.open(() => this.restWithPresentation('willow-inn'), {
        title: '버들목 여관에서 잠자기',
        text: '여관 주인이 버드나무 쪽 창을 닫고 방을 내준다.',
        summary: `체력 회복  ·  ${this.player.hp} / ${this.player.maxHp} → ${this.player.maxHp} / ${this.player.maxHp}\n다음 시작 위치  ·  버들목 여관`,
        hint: '숙박은 무료이며 퀘스트 진행과 시간대는 바뀌지 않습니다.',
        yes: '잠자기', no: '돌아가기',
      });
    }
    if (!quest && target.id === 'npc-rosetta' && canRest(this.quests)) {
      this.storyChoice?.open(() => this.restWithPresentation('inn'), {
        title: '여관에서 잠자기',
        text: '로제타가 준비한 방에서 잠시 쉬어 가세요.',
        summary: `체력 회복  ·  ${this.player.hp} / ${this.player.maxHp} → ${this.player.maxHp} / ${this.player.maxHp}\n다음 시작 위치  ·  로웬 마을 여관`,
        hint: '숙박은 무료입니다. 일반 숙박은 퀘스트 진행과 필드 시간대에 영향을 주지 않습니다.',
        yes: '잠자기', no: '돌아가기',
      });
    }
  }

  /** 서브 퀘스트 수락 창: 수락하면 그때 진행 중이 되어 필드에 재료 자리가 생긴다. */
  private offerSideQuest(def: QuestDef, accepted: QuestState, onLater: () => void): void {
    const first = currentObjective(def, accepted[def.id]);
    const steps = def.steps?.length ?? 1;
    const rewards = [
      `경험치 ${def.rewardXp}`,
      def.rewardGold ? `${def.rewardGold} G` : '',
      ...(def.rewardItems ?? []).map(i => `${ITEMS[i.id].name}${i.count > 1 ? ` ×${i.count}` : ''}`),
      ...(def.rewardGear ?? []).map(id => GEAR[id].name),
      ...(def.rewardEnhance ?? []).map(e => `${SLOT_INFO[e.slot].name} 무료 강화 +${e.levels}`),
      def.rewardFlask?.heal ? `한 모금 회복량 +${def.rewardFlask.heal} HP` : '',
      def.rewardFlask?.charges ? `물약 최대 사용 횟수 +${def.rewardFlask.charges}회` : '',
      def.rewardFlask?.refill ? '물약 병 채우기' : '',
    ].filter(Boolean);
    this.storyChoice?.open(() => {
      this.quests = { ...this.quests, [def.id]: accepted[def.id]! };
      this.saveQuests();
      if (def.id === 'kite-again' && this.mapId === FERRY_INN) {
        const finn = this.npcs.find(n => n.def.id === 'finn');
        if (finn) {
          finn.setVisible(false);
          finn.setQuestMarker(undefined);
          this.interactables = this.interactables.filter(spot => spot !== finn.spot);
        }
      }
      this.refreshQuests();
      this.hud.showCallout(`새 퀘스트: ${def.title}`);
    }, {
      title: `서브 퀘스트 · ${def.title}`,
      text: '이 의뢰를 받을까요?',
      summary: `할 일  ·  ${first.label}${steps > 1 ? ` (외 ${steps - 1}단계)` : ''}\n보상  ·  ${rewards.join(', ')}`,
      hint: '나중에 받으려면 다시 말을 걸면 됩니다.',
      yes: '수락', no: '나중에',
    }, onLater);
  }

  /** 적이 치는 순간(combat/strikeFeel.ts): 앞쪽으로 날 선 빛줄기와 짧은 바람 소리. 보이는 것·소리만이고 판정은 바꾸지 않는다. */
  private onEnemySwing(enemy: Enemy): void {
    if (!this.player.alive || this.dialogue.isOpen || this.opening || this.playFestival) return;
    const c = enemy.character, aim = enemy.aimVector;
    if (enemy.houndBreath) {
      this.impacts.dust(c.x + aim.x * 86, c.y + aim.y * 86, 8, this.now, 95);
      this.combatAudio.playEnemySwing(false);
      return;
    }
    // 돌진은 몸이 빛줄기를 지나쳐 가므로 더 앞쪽에 띄운다.
    const lead = enemy.boss ? 150 : isCharger(enemy.kind) ? 120 : 46;
    const x = c.x + aim.x * lead, y = c.y - Math.round((enemy.stats.height || 96) * 0.45) + aim.y * lead * 0.4;
    if (enemy.boss) {
      // 보스 돌진 발사: 보라빛 외곽 충격파 + 핵심 섬광 + 발밑 흙먼지 폭발 + 묵직한 화면 떨림
      this.impacts.thrustCone(x, y, aim.x, aim.y * VERTICAL_SPEED_RATIO, 0xc77dff, this.now);
      this.impacts.thrustCone(c.x + aim.x * 70, y, aim.x, aim.y * VERTICAL_SPEED_RATIO, 0xffd2a6, this.now);
      this.impacts.dust(c.x, c.y, 10, this.now, 95);
      this.cameras.main.shake(120, 0.0055);
    } else {
      this.impacts.thrustCone(x, y, aim.x, aim.y * VERTICAL_SPEED_RATIO, enemy.elite ? 0xffb6a0 : 0xfff2ea, this.now);
    }
    this.combatAudio.playEnemySwing(enemy.elite);
  }

  /** 적 공격이 닿기 직전 예고 안광 + 짧은 경고음 */
  private readonly onEnemyGlint = (_enemy: Enemy, x: number, y: number, unblockable: boolean): void => {
    if (!this.player.alive || this.dialogue.isOpen || this.opening) return;
    this.impacts.glint(x, y, this.now, unblockable);
    this.combatAudio.playGlint(unblockable);
  };

  /** 대기 시간이 지난 내상(회복 가능 체력)을 서서히 체력으로 되돌린다. */
  private updateInternalHeal(time: number, dt: number): void {
    if (!this.player.alive || this.internalDamage <= 0) return;
    const next = stepInternalHeal(
      this.player.hp, this.player.maxHp, this.internalDamage, this.internalHealCarry,
      time, this.internalHealAt, dt,
    );
    const changed = next.hp !== this.player.hp || next.internal !== this.internalDamage;
    this.player.hp = next.hp;
    this.internalDamage = next.internal;
    this.internalHealCarry = next.carry;
    if (changed) this.drawHud();
  }

  /** 전용 검 막기 자세, 검날 반사광, 차지 패링 충전 고리를 표시한다. */
  private drawShield(time: number): void {
    const shield = this.shield, player = this.player;
    if (!shield) return;
    const hero = player.sprite;
    const charging = this.chargeHoldStart !== undefined && !player.isAttacking && this.dodgeProgress === 1 && !this.blocking;
    const unboundActive = isUnboundActive(time, this.unboundUntil) && !player.isAttacking;
    const deflectPose = time < this.guardDeflectUntil && !player.isAttacking && this.dodgeProgress === 1 && !charging;
    const recoilPose = (time < this.guardPoseUntil || deflectPose) && !player.isAttacking && this.dodgeProgress === 1;
    if (hero instanceof HeroSprite) {
      const active = this.blocking || charging || unboundActive || recoilPose;
      hero.setGuarding(active);
      if (active) {
        hero.setGuardMode(
          deflectPose ? 'deflect'
            : unboundActive ? 'unboundRelease'
            : charging ? (this.chargeParryReady ? 'chargeReady' : 'charging')
            : 'guard',
        );
      }
    }
    shield.clear();
    const visible = this.blocking || charging || unboundActive || deflectPose;
    shield.setVisible(visible);
    if (!visible || !(hero instanceof HeroSprite)) return;

    const { base, tip } = hero.getBlade();
    const pulse = 0.78 + 0.22 * Math.sin(time / (this.chargeParryReady || unboundActive || deflectPose ? 48 : 85));
    shield.setDepth(player.y + (hero.guardWeaponBehind ? -0.1 : 2));

    // 차지 패링 충전 진행 원 및 완료 황금-붉은 오라
    if (charging || unboundActive) {
      const progress = unboundActive ? 1 : chargeParryProgress(time - (this.chargeHoldStart ?? time));
      const ready = this.chargeParryReady || unboundActive;
      const cx = player.x, cy = player.y - 95;
      const radius = ready ? 58 + 5 * Math.sin(time / 55) : 46;
      if (ready) {
        shield.lineStyle(5, 0xffd86b, 0.38 * pulse).strokeCircle(cx, cy, radius + 6);
        shield.lineStyle(2.5, 0xfff5c0, 0.9 * pulse).strokeCircle(cx, cy, radius);
      } else if (progress > 0.1) {
        shield.lineStyle(3, 0xffc864, 0.55).beginPath();
        shield.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress, false);
        shield.strokePath();
      }
    }

    if (Math.hypot(tip.x - base.x, tip.y - base.y) < 1) return;
    const inPerfect = this.blocking && time - this.parryStartedAt <= this.activePerfectWindowMs;
    const palm = hero.getGuardSupportPoint();
    const dx = tip.x - base.x, dy = tip.y - base.y, length = Math.hypot(dx, dy);
    const at = palm ? ((palm.x - base.x) * dx + (palm.y - base.y) * dy) / (length * length) : 0;
    const gap = 22 * Math.abs(hero.scaleY) / length;
    const segments = palm ? [[0, Math.max(0, at - gap)], [Math.min(1, at + gap), 1]] : [[0, 1]];
    // 정밀 패링 직후(deflectPose)에도 칼날 잔광이 강렬하게 빛나다 서서히 식으며, 일반 막기 정밀 구간은 선명한 청백 검광을 유지한다.
    const readyGlow = this.chargeParryReady || unboundActive;
    const deflectFade = deflectPose ? Math.max(0.25, Math.min(1, (this.guardDeflectUntil - time) / 160)) : 1;
    const highParry = deflectPose && (this.parryChain.count >= 2 || this.absorb.tier >= 2);
    const sheenColor = readyGlow ? 0xffe478
      : deflectPose ? (highParry ? 0xffe588 : 0xd8f6ff)
      : inPerfect ? 0xdaf7ff : 0xffbe72;
    const outerW = readyGlow || deflectPose ? 10 : inPerfect ? 8 : 5;
    const innerW = readyGlow || deflectPose ? 3.2 : inPerfect ? 2.4 : 1.6;
    const sheenScale = (readyGlow ? 1.35 : deflectPose ? 1.35 * deflectFade : inPerfect ? 1.15 : 0.72);
    for (const [width, alpha] of [[outerW, 0.24], [innerW, 0.88]]) {
      shield.lineStyle(width, sheenColor, Math.min(1, alpha * pulse * sheenScale));
      for (const [from, to] of segments) {
        shield.lineBetween(base.x + dx * from, base.y + dy * from, base.x + dx * to, base.y + dy * to);
      }
    }
  }

  /** 게임 시간을 잠깐 멈춘다. 겹치면 더 긴 쪽을 따른다. */
  private hitStop(kind: HitKind): void {
    const ms = hitStopMs(kind);
    const isParry = kind === 'parry' || kind === 'parryHeavy' || kind === 'chainBreak' || kind === 'imperfectGuard';
    if (ms >= this.hitStopLeft) {
      this.hitStopLeft = ms;
      this.hitStopIsParry = isParry;
    }
  }

  /** 카메라 줌 펀치(실제 시간 기준). 더 강한 줌이 진행 중이면 약한 줌으로 덮어쓰지 않는다. */
  private triggerCameraZoom(peak: number, inMs = BLOCK.zoomInMs, outMs = BLOCK.zoomOutMs): void {
    if (peak <= 1) return;
    if (this.parryZoomElapsed >= 0 && peak < this.parryZoomPeak) return;
    this.parryZoomElapsed = 0;
    this.parryZoomPeak = peak;
    this.parryZoomInMs = inMs;
    this.parryZoomOutMs = outMs;
  }

  private bumpHitCombo(add = 1, accent: 'normal' | 'counter' = 'normal'): void {
    this.hitCombo = nextHitCombo(this.hitCombo, this.now, add);
    this.hud.setCombo(this.hitCombo.count, accent);
  }

  private resetHitCombo(): void {
    if (this.hitCombo.count === 0) return;
    this.hitCombo = { count: 0, lastAt: -Infinity };
    this.hud.clearCombo();
  }

  /** 저스트 회피 성공: 느린 화면, 다음 공격 일섬(3배), 회피 재사용 대기 30% 단축, 피한 적은 멈칫. */
  private onJustDodge(enemy: Enemy): void {
    const now = this.now;
    this.justDodged = true;
    this.slowMotionLeft = JUST_DODGE.slowMs;
    this.counterTarget = enemy;
    this.counterUntil = now + JUST_DODGE.counterMs;
    const fullCooldown = this.dodgeCooldownMs();
    this.dodgeReadyAt = Math.max(now, this.dodgeReadyAt - fullCooldown * JUST_DODGE.cooldownRefundRatio);
    this.dodgeButton.setEnabled(now >= this.dodgeReadyAt);
    enemy.interrupt(now, JUST_DODGE.stunMs);
    this.focusCompanion(enemy);
    this.hud.showCallout('저스트 회피!');
    this.impacts.dust(this.player.x, this.player.y, 6, now, 60);
    this.cameras.main.flash(120, 170, 220, 255);
  }

  private onPlayerDeath(): void {
    const player = this.player;
    this.absorb = NO_ABSORB;
    this.syncAbsorbHud();
    this.internalDamage = 0;
    this.internalHealCarry = 0;
    this.parryChain = { count: 0, lastAt: -Infinity };
    this.parryRiposteUntil = 0;
    this.moveVel = { vx: 0, vy: 0 };
    this.nextStepDustAt = 0;
    this.attackStartedAt = -Infinity;
    this.attackStageActive = 0;
    this.parryWhiff = { count: 0, lastWhiffAt: -Infinity };
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.keyboardBlockPressed = false;
    this.parryBufferLeft = 0;
    this.hitStopIsParry = false;
    this.parryGraceUntil = 0;
    this.parryMultiUntil = 0;
    this.parryMultiHitEnemies.clear();
    this.blockNeedsRelease = false;
    this.chargeHoldStart = undefined;
    this.chargeParryReady = false;
    this.unboundUntil = 0;
    this.counterTarget = undefined;
    this.resetHitCombo();
    this.parryZoomElapsed = -1;
    this.parryZoomPeak = 1;
    this.cameras.main.setZoom(1);
    this.mistWeaver?.threads.clear();
    this.mistWeaver?.effects.clear();
    this.mistWeaver?.clones.clear();
    this.holdout?.clear();
    this.holdout = undefined;
    if (this.holdoutCaster) {
      this.holdoutCaster.kill();
      this.holdoutCaster.character.setVisible(false);
      this.holdoutCaster = undefined;
    }
    if (this.mapId === 'mist-island') {
      for (const npc of this.npcs) if (npc.def.id === 'evan' || npc.def.id === 'morgan') npc.setVisible(true);
    }
    this.holdoutWarningEnd = undefined;
    this.bossHud?.hideWarning();
    this.bossHud?.hideBar();
    this.clearHoldInputs();
    this.dodgeProgress = 1;
    this.dodgeUntil = 0;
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
    this.drawArena(time);
    // 퀘스트 12: 늪 한가운데에 다가가면 진흙 아가리가 나타난다(보스 경고 → 결계).
    if (!this.boss && this.bossWarningEnd === undefined && this.player.alive && !this.opening
      && swampMawActive(this.quests, this.mapId) && ![...this.storyEnemies].some(e => e.midBoss && e.character.alive)
      && Math.hypot(this.player.x - SWAMP_MAW_POINT.x, this.player.y - SWAMP_MAW_POINT.y) <= 460) {
      this.pendingBoss = [{ key: 'swamp-lurker', ...SWAMP_MAW_POINT, level: SWAMP_MAW_LEVEL, boss: true, midBoss: 'swamp-maw' }];
      this.bossWarningEnd = this.now + BOSS.warningMs;
      this.bossHud?.showWarning(SWAMP_MAW.name, this.now);
      this.arena = undefined;
      this.cameras.main.shake(BOSS.warningMs * 0.3, 0.003);
      // 결계 안팎의 늪 마물은 진흙 속으로 흩어진다(싸움은 진흙 아가리 하나와).
      for (const e of this.enemies) if (e.character.alive && !this.storyEnemies.has(e)) e.kill();
      this.hud.showCallout('늪 한가운데의 진흙이 크게 부풀어 오른다!');
    }
    // 3장 메인 3: 사당 앞마당(결계 자리)에 들어서면 연못에서 정원지기가 일어선다.
    if (!this.boss && this.bossWarningEnd === undefined && this.player.alive && !this.opening && !this.dialogue.isOpen
      && gardenerActive(this.quests, this.mapId) && ![...this.storyEnemies].some(e => e.midBoss && e.character.alive)
      && insideArena(GARDEN_ARENA, this.player.x, this.player.y)) {
      this.pendingBoss = [{ key: 'undying-gardener', ...GARDENER_RISE, level: GARDENER_LEVEL, boss: true, midBoss: 'undying-gardener' }];
      this.bossWarningEnd = this.now + BOSS.warningMs;
      this.bossHud?.showWarning(GARDENER.name, this.now);
      this.arena = undefined;
      this.cameras.main.shake(BOSS.warningMs * 0.3, 0.003);
      this.hud.showCallout('연못 물이 발치로 밀려온다… 묶인 사람들이 웃으며 "아프지 않아… 쉬어…"');
    }
    if (this.bossAwaitingApproach && this.player.alive && this.bossWarningEnd === undefined && !this.boss) {
      const bossPoint = raidSpawns(this.quests, this.mapId).find((s) => s.boss);
      if (!bossPoint) this.bossAwaitingApproach = false;
      else if (Math.hypot(this.player.x - bossPoint.x, this.player.y - bossPoint.y) <= 460) {
        this.bossAwaitingApproach = false;
        this.syncRaidEnemies(true);
      }
    }
    if (this.bossWarningEnd !== undefined) {
      this.bossHud?.updateWarning(time);
      // 정원지기의 결계는 연못 남쪽 앞마당에 정해 둔 자리다(위쪽 끝이 연못 기슭에 닿는다).
      const fixed = this.pendingBoss?.some(b => b.midBoss === 'undying-gardener') ? GARDEN_ARENA : undefined;
      if (!this.arena || this.arenaFadeAt !== undefined) this.openArena(fixed);
      this.pushIntoArena(dt);
      if (time >= this.bossWarningEnd) this.spawnBoss(time);
    }
    const boss = this.boss;
    if (boss?.midBoss && boss.phase === 2 && !this.midBossPhaseShown && boss.character.alive) {
      this.midBossPhaseShown = true;
      if (boss.midBoss === 'undying-gardener') {
        this.hud.showCallout(`${boss.stats.name}의 몸이 출렁인다! 연못 기슭에서 물풀 덩굴이가 더 기어 올라온다`);
        this.spawnGardenCreepers(GARDENER.phaseTwoCreepers);
      } else {
        this.hud.showCallout(`${boss.stats.name}가 진흙을 토해 낸다! 진흙 웅덩이를 피하세요`);
      }
      this.cameras.main.shake(300, 0.008);
    }
    if (boss) {
      this.bossHud?.setHp(boss.character.hp, boss.character.maxHp, boss.phase);
      if (boss.stagger) {
        this.bossHud?.setStagger(
          boss.stagger.current,
          boss.stagger.max,
          boss.staggerStunned,
          staggerStunRatio(boss.stagger),
          boss.staggerRegenerating,
          time,
        );
      }
    }
  }

  private spawnBoss(time: number): void {
    const spawns = this.pendingBoss ?? [];
    this.bossWarningEnd = undefined;
    this.pendingBoss = undefined;
    this.bossHud?.hideWarning();
    this.closeArena();
    for (const spawn of spawns) {
      // 보스는 결계 안에서 주인공의 반대편에 내려앉는다. 정원지기는 연못 기슭(정해 둔 자리)에서 솟아오른다.
      const gardener = spawn.midBoss === 'undying-gardener';
      const point = spawn.boss && this.arena && !gardener ? { ...spawn, ...bossLanding(this.arena, this.player, this.arenaOpen) } : spawn;
      const enemy = new Enemy(this, point.key, point.x, point.y, point.level, !!point.boss && !point.midBoss, point.midBoss);
      this.enemies.push(enemy);
      // 중간 보스는 이야기 속 적: 다시 나타나지 않고, 처치는 그 싸움(encounter)으로 센다.
      if (point.midBoss) {
        this.storyEnemies.add(enemy);
        // 정원지기는 회복 시도 때 솟아오른 연못 기슭으로 물러난다.
        enemy.startMidBoss(time, gardener ? { ...GARDENER_RISE } : undefined);
        this.midBossPhaseShown = false;
      } else this.raidEnemies.add(enemy);
      if (!point.boss) continue;
      this.boss = enemy;
      const c = enemy.character;
      this.bossHud?.showBar(enemy.stats.name, enemy.level, c.hp, c.maxHp, enemy.stagger?.current ?? 0, enemy.stagger?.max ?? 0);
      // 검은 먼지와 충격파 속에서 나타난다.
      this.impacts.impact(c.x, c.y - 80, 0, -1, 'finisher', time, c.y);
      this.impacts.dust(c.x, c.y, 12, time, 90);
      this.impacts.screenFlash(0x2a0010, 0.3, 260);
      this.cameras.main.shake(380, 0.009);
      this.hud.showCallout(gardener ? `${enemy.stats.name}가 연못 물을 끌어올리며 일어선다!`
        : point.midBoss ? `${enemy.stats.name}가 진흙을 뚫고 솟아오른다!` : `${enemy.stats.name}가 결계를 치고 길을 막아선다!`);
    }
  }

  /** 체력이 절반 아래: 보스와 주인공이 함께 멈추고, 보스가 포효한 뒤 물러나 2페이즈를 시작한다. */
  private startBossRoar(enemy: Enemy): void {
    const now = this.now;
    enemy.startRoar(now);
    this.bossRoarUntil = now + BOSS.roarMs;
    this.player.invulnerableUntil = Math.max(this.player.invulnerableUntil, this.bossRoarUntil);
    this.player.knockback.set(0, 0);
    this.moveVel = { vx: 0, vy: 0 };
    this.dodgeProgress = 1;
    this.dodgeUntil = 0;
    this.player.setDodging(false);
    this.attackBufferedUntil = undefined;
    this.attackTrace = undefined;
    this.attackLunge = undefined;
    this.blocking = false;
    this.parryUntil = 0;
    this.guardPoseUntil = 0;
    this.guardDeflectUntil = 0;
    this.unboundUntil = 0;
    this.parryMultiUntil = 0;
    this.parryGraceUntil = 0;
    this.parryBufferLeft = 0;
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.keyboardBlockPressed = false;
    this.blockButton?.consumePress();
    this.parryMultiHitEnemies.clear();
    this.chargeHoldStart = undefined;
    this.chargeParryReady = false;
    if (this.player.sprite instanceof HeroSprite) this.player.sprite.setGuarding(false);
    this.shield?.clear();
    const c = enemy.character;
    this.cameras.main.shake(BOSS.roarMs * 0.85, 0.011);
    this.impacts.screenFlash(0x8c1010, 0.22, 420);
    this.impacts.impact(c.x, c.y - 90, 0, -1, 'finisher', now, c.y);
    this.impacts.dust(c.x, c.y, 14, now, 120);
    this.hud.showCallout(`${enemy.stats.name}가 포효한다!`);
  }

  private onBossDefeated(enemy: Enemy): void {
    this.boss = undefined;
    this.bossHud?.hideBar();
    this.bossRoarUntil = 0;
    this.liftArena();
    if (enemy.midBoss === 'undying-gardener') {
      // 마지막 물줄기를 우물 쪽으로 뻗다가 흩어지고, 얼굴의 꽃잎이 이제야 시들며 우물가로 떨어진다.
      const c = enemy.character;
      this.gardenSkills?.collapse({ x: c.x, y: c.y }, enemy.stats.height, SHRINE_WELL, WILTED_FLOWER, this.now);
      // 정원지기의 부름으로 올라온 덩굴이는 물이 빠지며 함께 풀어진다.
      for (const creeper of this.gardenCreepers) if (creeper.character.alive) creeper.kill();
      this.gardenCreepers.clear();
      this.downpourPuddleAt = 0;
    }
    this.impacts.screenFlash(0xffffff, 0.2, 300);
    this.cameras.main.shake(420, 0.01);
    this.hud.showCallout(`${enemy.stats.name}를 쓰러뜨렸다!`);
  }

  // ---------------------------------------------------------------- 2장

  /** 광장 남문 안쪽에 페른의 수레를 세우고, 바퀴와 짐칸 자리는 지나가지 못하게 막는다(story/chapterTwo.ts). */
  private placeFernCart(): void {
    if (!fernCartVisible(this.quests, this.mapId)) return;
    const key = `fern-cart-${fernCartState(this.quests)}`;
    if (this.textures.exists(key)) {
      const image = this.add.image(FERN_CART.x, FERN_CART.y, key).setOrigin(0.5, 1).setDepth(FERN_CART.y).setName('fern-cart');
      image.setScale(FERN_CART.width / image.width);
    }
    this.walkArea.obstacles.push({ ...FERN_CART_FOOTPRINT });
  }

  /** 서브 퀘스트 "새는 지붕"을 끝내면 나루 여관을 지붕을 고친 그림으로 바꾼다(그림 크기가 같다). */
  private syncFerryInnRoof(): void {
    if (this.mapId !== 'ferry-village' || !ferryInnRepaired(this.quests) || !this.textures.exists(FERRY_INN_REPAIRED)) return;
    const image = this.children.getByName('village-prop-inn') as Phaser.GameObjects.Image | null;
    if (!image || image.texture.key === FERRY_INN_REPAIRED) return;
    const width = image.displayWidth;
    image.setTexture(FERRY_INN_REPAIRED).setScale(1);
    image.setScale(width / image.width);
  }

  /** "행상인의 짐"으로 덮개를 갈면 그 자리에서 고친 수레 그림으로 바꾼다. */
  private syncFernCart(): void {
    const image = this.children.getByName('fern-cart') as Phaser.GameObjects.Image | null;
    const key = `fern-cart-${fernCartState(this.quests)}`;
    if (!image || image.texture.key === key || !this.textures.exists(key)) return;
    image.setTexture(key).setScale(1);
    image.setScale(FERN_CART.width / image.width);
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
    this.refreshSkillButtons();
    this.progressEffects.showPopup(this.player.x, this.player.y - 220, `새 기술: ${SKILLS[id].name}`, '#ffe08a');
  }

  // ---------------------------------------------------------------- 동료

  /** 저장된 동료를 읽는다. 개발 빌드에서는 ?companion=joan으로 정할 수 있다(?companion=none은 해제). */
  private loadCompanion(): void {
    let id: CompanionId | undefined;
    try { id = parseCompanion(this.storage?.getItem(COMPANION_SAVE_KEY) ?? null); } catch { id = undefined; }
    if (import.meta.env.DEV) {
      const fromUrl = new URLSearchParams(location.search).get('companion');
      if (fromUrl === 'none') id = undefined;
      else if (isCompanionId(fromUrl)) id = fromUrl;
    }
    // 3장 메인 2에서 강길 끝 나루터에 닿은 뒤로 조안은 동료가 아니다(나루터에 서 있다가 나루로 돌아간다).
    if (id === 'joan' && joanLeftParty(this.quests)) {
      id = undefined;
      try { this.storage?.removeItem(COMPANION_SAVE_KEY); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
    }
    // 3장 메인 3: 연못골에서는 카야가 함께 싸운다(저장하지 않는 손님, 연못골을 떠나면 따라오지 않는다).
    if (kayaFightsAlong(this.quests, this.mapId)) id = 'kaya';
    this.companionId = id;
  }

  /**
   * 함께 싸우는 손님(카야)을 퀘스트 단계에 맞춘다. 골목 끝에 서 있던 카야와 이야기를 마치면 그 자리에서 동료가 되고,
   * 덩굴을 다 끊은 아침(단계 14)부터는 다시 모닥불 곁의 사람이 된다.
   */
  private syncGuestCompanion(): void {
    const want = kayaFightsAlong(this.quests, this.mapId);
    if (want && this.companionId !== 'kaya') {
      const standing = this.npcById('kaya');
      const at = standing ? { x: standing.x, y: standing.y } : undefined;
      if (standing) {
        this.interactables = this.interactables.filter(spot => spot !== standing.spot);
        this.npcs = this.npcs.filter(n => n !== standing);
        standing.destroy();
      }
      this.setCompanion('kaya');
      if (at && this.companion && this.walkArea.contains(at.x, at.y)) this.companion.placeAt(at.x, at.y);
    } else if (!want && this.companionId === 'kaya') {
      this.setCompanion(undefined);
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

  /**
   * 3장 메인 2: 지도를 산 뒤, 수확제 이야기로 깎아 준 반값도 마저 치를지 묻는다(라젠 유대 "렌의 외상값"의 시작).
   * 고른 것은 REN_DEBT_KEY에 남긴다. 골드가 모자라면 묻지 않고 고맙다고만 한다. 작별 인사 뒤 렌은 서쪽 길로 떠난다.
   */
  private offerRenRemainder(): void {
    const ren = this.npcById('ren');
    const finish = (debt: RenDebt, canPay = true) => {
      try { this.storage?.setItem(REN_DEBT_KEY, debt); } catch { /* 저장소가 막히면 기록 없이(외상으로 친다) */ }
      this.attackButton.setVisible(false);
      this.pauseButton.setVisible(false);
      this.characterButton?.setVisible(false);
      this.setQuickButtonsVisible(false);
      this.hideTalkMarker();
      this.dialogue.open(renFarewellLines(debt, canPay), () => {
        if (ren && !this.leavingNpcs.has(ren)) this.sendNpcAway(ren, REN_LEAVE_PATH.map(p => ({ ...p })));
        this.onResume();
      });
    };
    if (this.inventory.gold < REN_REMAINDER) {
      finish('owed', false);
      return;
    }
    this.storyChoice?.open(() => {
      this.inventory = addGold(this.inventory, -REN_REMAINDER);
      this.saveInventory();
      this.refreshInventory();
      this.progressEffects.showPopup(this.player.x, this.player.y - 185, `-${REN_REMAINDER} G`, '#ffd76a');
      finish('paid');
    }, {
      title: '나머지 지도값',
      text: '렌은 수확제 이야기 하나로 지도값을 반으로 깎아 주었다.',
      summary: `깎아 준 ${REN_REMAINDER}골드도 마저 치를까?  ·  가진 골드 ${this.inventory.gold}`,
      yes: '마저 치르기', no: '고맙다고 하기',
    }, () => finish('owed'));
  }

  /** 동료를 정하거나(이야기에서 부른다) 떠나보낸다. 저장되어 맵을 옮기거나 다시 켜도 이어진다. */
  setCompanion(id: CompanionId | undefined): void {
    const wasGuest = !!this.companionId && !!COMPANIONS[this.companionId].guest;
    this.companionId = id;
    // 함께 싸우는 손님(카야)은 저장하지 않는다. 손님이 떠날 때도 저장된 동료를 지우지 않는다.
    try {
      if (id && !COMPANIONS[id].guest) this.storage?.setItem(COMPANION_SAVE_KEY, id);
      else if (!id && !wasGuest) this.storage?.removeItem(COMPANION_SAVE_KEY);
    } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
    this.companion?.destroy();
    this.companion = undefined;
    this.companionDownAt = undefined;
    this.spawnCompanion();
  }

  /** 주인공 뒤(걸을 수 있으면)에 동료를 세운다. */
  private spawnCompanion(): void {
    if (!this.companionId || this.companion || !this.player) return;
    const at = this.companionSpot();
    const npc = new Npc(this, companionNpcDef(this.companionId, at));
    npc.setBattle(true);
    this.companion = npc;
  }

  /** 동료가 설 자리: 주인공 뒤, 막혀 있으면 주인공 옆, 그것도 막히면 주인공 자리 */
  private companionSpot(): { x: number; y: number } {
    const p = this.player;
    const facing = { x: p.facing || 1, y: 0.4 };
    for (const spot of [followSpot(p, facing), followSpot(p, { x: -facing.x, y: 0.4 }), { x: p.x, y: p.y + 40 }]) {
      if (this.walkArea.contains(spot.x, spot.y) && this.npcCanStand(spot.x, spot.y)) return spot;
    }
    return { x: p.x, y: p.y };
  }

  /** 적이 노리거나 칠 수 있는 동료 (쓰러져 있거나 숨어 있으면 없음) */
  private companionFighters(): Npc[] {
    const c = this.companion;
    return c && c.visible && c.canFight ? [c] : [];
  }

  /** 주인공이 패링·저스트 회피로 휘청이게 한 적을 동료가 먼저 노린다. */
  private focusCompanion(enemy: Enemy): void {
    if (this.companion) this.companionFocus = { enemy, until: this.now + COMPANION.focusMs };
  }

  /**
   * 동료: 연출과 보스전(결계) 동안에는 물러나 있고, 쓰러졌으면 recoverMs 뒤 다시 일어난다.
   * 주인공 가까이(leash)에 적이 있으면 수비대와 같은 전투(NpcFighter)로 싸우고, 없으면 주인공을 따라온다.
   */
  private updateCompanion(time: number, dt: number): void {
    const c = this.companion;
    if (!c) return;
    // 보스전(결계) 동안 동료는 물러나 있다. 손님(카야)은 결계 안에서 물풀 덩굴이를 맡아 함께 싸운다.
    const guest = !!this.companionId && !!COMPANIONS[this.companionId].guest;
    const away = !!this.opening || (this.arena !== undefined && !guest);
    c.setVisible(!away);
    if (away) return;
    if (c.downed) {
      this.companionDownAt ??= time;
      if (time < this.companionDownAt + COMPANION.recoverMs) return;
      c.revive();
      this.companionDownAt = undefined;
    }
    const hero = this.player;
    const focus = this.companionFocus && time < this.companionFocus.until && this.companionFocus.enemy.character.alive ? this.companionFocus.enemy : undefined;
    if (!focus) this.companionFocus = undefined;
    const targets = this.enemies.map((e, id) => {
      const ok = canEngage({ x: e.character.x, y: e.character.y, alive: e.character.alive && e.state !== 'dead' && !e.untouchable, boss: e.boss || !!e.midBoss }, hero);
      return { id, x: e.character.x, y: e.character.y, alive: ok && (!focus || e === focus), attacking: e.state === 'windup' };
    });
    const near = targets.some((t) => t.alive && Math.hypot(t.x - c.x, t.y - c.y) <= NPC_COMBAT.engageRadius);
    if (near || c.fighting) {
      c.updateCombat(time, dt, targets, this.walkArea, this.npcCanStand,
        this.allyActs(c, time, (enemy) => companionDamage(this.stats.damageMin, this.stats.damageMax, enemy === focus)),
        this.combatAllies());
      return;
    }
    c.followHero(hero, dt, PLAYER_SPEED, this.walkArea, followPlan(c, hero), this.companionSpot());
  }

  // ---------------------------------------------------------------- 보스전 결계

  /** 결계 자리로 쓸 수 있는 바닥인지: 원래 걸을 수 있고, 출구가 아니고, 건물 그림·나무 뒤에 가려지지 않는 곳 */
  private readonly arenaOpen = (x: number, y: number): boolean => {
    const area = this.baseWalkArea ?? this.walkArea;
    if (!area.contains(x, y) || findExit(this.map, x, y)) return false;
    return !this.arenaOccluders().some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  };

  private occluderCache?: Array<{ left: number; top: number; right: number; bottom: number }>;

  /** 발이 이 안에 있으면 그림에 몸이 가려지는 사각형들 (건물 그림, 나무 갓). 그림의 아래 끝보다 위쪽만. */
  private arenaOccluders(): Array<{ left: number; top: number; right: number; bottom: number }> {
    if (this.occluderCache) return this.occluderCache;
    const rects: Array<{ left: number; top: number; right: number; bottom: number }> = [];
    for (const o of this.children.list) {
      if (!(o instanceof Phaser.GameObjects.Image)) continue;
      const key = o.texture.key;
      if (key !== 'village-buildings' && key !== 'village-props') continue;
      const w = o.displayWidth, h = o.displayHeight;
      // 꽃·덤불처럼 낮은 소품은 몸을 가리지 않는다.
      if (h < 140) continue;
      const inset = key === 'village-props' ? 0.28 : 0.08;
      rects.push({ left: o.x - w / 2 + w * inset, right: o.x + w / 2 - w * inset, top: o.y - h * 0.85, bottom: o.y - 8 });
    }
    return (this.occluderCache = rects);
  }

  /** "보스 등장" 경고와 함께: 결계 자리를 고르고 고리를 번지게 하며, 싸우던 병사들은 물러난다. */
  private openArena(fixed?: Arena): void {
    this.baseWalkArea = this.walkArea;
    this.arena = fixed ? { ...fixed } : chooseArena(this.player, this.map.bounds, this.arenaOpen);
    // 이 맵에 잔광이 남아 있으면 결계의 정중앙으로 옮긴다: 싸우면서 가운데로 들어가 되찾는다(story/afterglow.ts).
    if (this.afterglowHere()) {
      const base = this.baseWalkArea;
      const spot = arenaCenterSpot(this.arena, (x, y) => base.contains(x, y));
      this.afterglowSave = moveAfterglow(this.afterglowSave, this.mapId, spot);
      this.saveAfterglow();
      this.placeAfterglowGlow();
    }
    this.arenaClosed = false;
    this.arenaFadeAt = undefined;
    this.arenaOpenedAt = this.now;
    this.arenaRing ??= this.add.graphics().setDepth(-40);
    const away = this.npcs.filter((npc) => npc.isFighter && npc.canFight);
    for (const npc of away) this.awayNpcs.add(npc);
    const spots = new Set(away.map((npc) => npc.spot));
    this.interactables = this.interactables.filter((spot) => !spots.has(spot));
    if (away.length > 0) this.hud.showCallout('병사들이 주민들을 지키러 물러난다');
  }

  /** 경고 동안: 고리 밖에 있으면 안개가 주인공을 고리 안쪽으로 밀어 넣는다(조작은 막지 않는다). */
  private pushIntoArena(dt: number): void {
    const arena = this.arena;
    if (!arena || this.arenaClosed || !this.player.alive || insideArena(arena, this.player.x, this.player.y, ARENA.pushInner)) return;
    const to = pushTowardArena(arena, this.player.x, this.player.y, ARENA.pushSpeed * dt);
    const next = this.walkArea.move(this.player.x, this.player.y, to.x - this.player.x, to.y - this.player.y, this.scratch);
    this.player.placeAt(next.x, next.y);
  }

  /** 보스가 나타나는 순간: 타원 결계가 닫힌다. 출구 영역에 투명 벽을 세우지 않고 exitBlockReason으로 이탈만 막는다. */
  private closeArena(): void {
    const arena = this.arena;
    if (!arena || !this.baseWalkArea) return;
    const base = this.baseWalkArea;
    if (!insideArena(arena, this.player.x, this.player.y) || !base.contains(this.player.x, this.player.y)) {
      const at = entryPoint(arena, this.player.x, this.player.y, (x, y) => base.contains(x, y));
      this.player.placeAt(at.x, at.y);
      this.impacts.dust(at.x, at.y, 8, this.now, 70);
    }
    this.walkArea = base.fenced((x, y) => insideArena(arena, x, y));
    this.arenaClosed = true;
    // 결계 안에서 함께 싸우는 손님(카야)이 고리 밖에 있었으면 주인공 곁으로 들인다.
    const guest = this.companion;
    if (guest && this.companionId && COMPANIONS[this.companionId].guest && !insideArena(arena, guest.x, guest.y)) {
      const at = this.companionSpot();
      guest.placeAt(at.x, at.y);
    }
  }

  /** 보스를 쓰러뜨리면 결계가 걷히고, 걸을 수 있는 영역과 물러났던 병사들이 돌아온다. */
  private liftArena(): void {
    if (!this.arena) return;
    if (this.baseWalkArea) this.walkArea = this.baseWalkArea;
    this.baseWalkArea = undefined;
    this.arenaClosed = false;
    this.arenaFadeAt = this.now;
    const back = [...this.awayNpcs];
    this.awayNpcs.clear();
    for (const npc of back) {
      npc.setVisible(true).setAlpha(0);
      if (!this.interactables.includes(npc.spot)) this.interactables.push(npc.spot);
    }
    if (back.length > 0) this.hud.showCallout('결계가 걷히고 병사들이 돌아온다');
  }

  /**
   * 바닥의 부식 결계 고리. 풀밭·흙길과 확실히 구분되도록 짙은 보라·자홍빛 장막과 선명한 경계선으로 그린다.
   * 경고 동안 번지고, 닫히면 짙어지며, 걷힐 때 흐려진다. 물러나고 돌아오는 병사도 흐려졌다 나타난다.
   */
  private drawArena(time: number): void {
    const arena = this.arena, g = this.arenaRing;
    if (!arena || !g) return;
    const spread = Math.min(1, (time - this.arenaOpenedAt) / (BOSS.warningMs * 0.7));
    const fade = this.arenaFadeAt === undefined ? 1 : 1 - (time - this.arenaFadeAt) / ARENA.fadeOutMs;
    for (const npc of this.npcs) {
      if (this.awayNpcs.has(npc)) {
        const alpha = Math.max(0, 1 - (time - this.arenaOpenedAt) / 700);
        npc.setAlpha(alpha).setVisible(alpha > 0);
      } else if (npc.alpha < 1) npc.setAlpha(Math.min(1, npc.alpha + 0.04));
    }
    g.clear();
    if (fade <= 0) {
      for (const npc of this.npcs) if (!this.awayNpcs.has(npc) && npc.alpha < 1) npc.setAlpha(1);
      this.arena = undefined;
      return;
    }
    const strength = (this.arenaClosed ? 1 : 0.6 + 0.25 * spread) * fade;
    const scale = 0.35 + 0.65 * (1 - (1 - spread) ** 3);
    const rx = arena.rx * scale, ry = arena.ry * scale;
    // 바깥쪽으로 짙은 보라·자주 안개 띠를 겹겹이 둘러 잔디 위에서도 장벽이 한눈에 보이게 한다.
    for (let band = 0; band < 6; band++) {
      const grow = 28 + band * 34;
      g.lineStyle(42, band % 2 ? 0x4b1248 : 0x2a0b3a, (0.46 - band * 0.06) * strength)
        .strokeEllipse(arena.x, arena.y, rx * 2 + grow, ry * 2 + grow * 0.56);
    }
    const count = 68;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + time / 8000;
      const wobble = Math.sin(time / 380 + i * 1.7);
      const x = arena.x + Math.cos(a) * (rx + 14 + 8 * wobble);
      const y = arena.y + Math.sin(a) * (ry + 8 + 5 * wobble);
      g.fillStyle(i % 3 === 0 ? 0xa93898 : 0x6f269c, (0.48 + 0.16 * wobble) * strength).fillCircle(x, y, 27 + 9 * wobble);
    }
    const pulse = 0.72 + 0.28 * Math.sin(time / 180);
    // 실제 충돌 경계선: 바깥 어두운 그림자 테두리 + 선명한 자홍빛 장벽선 + 안쪽 밝은 맥동선
    g.lineStyle(12, 0x240633, 0.7 * strength).strokeEllipse(arena.x, arena.y, rx * 2 + 6, ry * 2 + 3);
    g.lineStyle(7, 0xd966ff, 0.92 * strength).strokeEllipse(arena.x, arena.y, rx * 2, ry * 2);
    g.lineStyle(2.5, 0xffe6ff, 0.75 * strength * pulse).strokeEllipse(arena.x, arena.y, rx * 2 - 14, ry * 2 - 8);
  }

  /**
   * 물약·공명 연습 단계가 진행 중이라면, 안내를 이미 본 뒤 새로고침했더라도 연습 조건(체력·물약·공명 구슬)을 보장한다.
   */
  private ensureTutorialPracticeState(): void {
    if (!this.player?.alive) return;
    const lesson = activeLesson(this.quests);
    if (!lesson) return;
    if (lesson.id === 'potion' && !this.potionPracticePrepared) {
      this.potionPracticePrepared = true;
      if (this.flask.left <= 0) this.refillFlask();
      if (this.player.hp >= this.player.maxHp) {
        this.player.hp = Math.max(1, Math.round(this.player.maxHp * 0.7));
        this.drawHud();
      }
    }
    if (lesson.id === 'resonance' && !this.resonancePracticePrepared) {
      this.resonancePracticePrepared = true;
      this.setResonanceCharge(Math.max(this.resonanceCharge, maxCharge(RESONANCE)));
    }
  }

  /**
   * 수련 연습이 막 시작됐고 아직 안내를 본 적이 없으면 시스템 안내 창을 띄운다(한 번만, 기기에 저장).
   * 물약 수련은 다친 상태에서 연습하도록 체력이 가득이면 조금 깎아 두고(에일라가 상처를 봐 주는 장면),
   * 공명 수련은 바로 써 볼 수 있게 구슬을 가득 채운다.
   */
  private showLessonIfNew(): boolean {
    if (!this.guideCard || this.opening || this.traveling || !this.player?.alive || this.menuOpen()) return false;
    this.ensureTutorialPracticeState();
    const lesson = lessonToShow(this.quests, this.seenLessons);
    if (lesson) {
      this.markGuideSeen(lesson.id);
      this.clearHoldInputs();
      this.guideCard.open(lesson, () => this.onResume());
      return true;
    }
    // 공격 수련은 안내 창 없이, 막기 수련은 안내 창 뒤에 범위를 땅 위에 그려 보여 준다.
    const hint = rangeHintToShow(this.quests, this.seenLessons);
    if (!hint || !this.rangeGuide) return false;
    this.markGuideSeen(hint.id);
    this.clearHoldInputs();
    this.rangeGuide.open(hint, this.player.x, this.player.y, this.heroLook(), () => this.onResume());
    return true;
  }

  private markGuideSeen(id: GuideId): void {
    this.seenLessons.add(id);
    try { this.storage?.setItem(GUIDE_SAVE_KEY, serializeSeenLessons(this.seenLessons)); } catch { /* 저장소가 막히면 다음에 다시 본다 */ }
  }

  /** 주인공이 바라보는 8방향 (막기 판정과 같은 방향) */
  private heroLook(): Facing {
    const hero = this.player.sprite;
    return hero instanceof HeroSprite ? hero.lookDirection : this.player.facing < 0 ? 'left' : 'right';
  }

  /** 연습 중인 수련의 버튼 둘레에 고리를 반짝인다. 메뉴·대화·연출 중에는 숨긴다. */
  private updateGuideHighlight(): void {
    const lesson = this.player && !this.opening && !this.traveling && !this.menuOpen() ? activeLesson(this.quests) : undefined;
    const buttons: Record<GuideButton, ActionButton | undefined> = {
      attack: this.attackButton, dodge: this.dodgeButton, block: this.blockButton, item: this.potionButton, resonance: this.resonanceButton,
    };
    // 공격 수련은 안내 창이 없어도 연습하는 동안 공격 버튼을 반짝이고 칼이 닿는 범위를 땅 위에 그려 둔다.
    const visible = !!this.player && !this.opening && !this.traveling && !this.menuOpen() && this.player.alive;
    const range = visible ? practiceRange(this.quests) : undefined;
    const button = lesson ? buttons[lesson.button] : range === 'attack' ? this.attackButton : undefined;
    this.guideCard?.highlight(button?.visible ? { ...button.center, radius: button.size } : undefined, this.time.now);
    if (this.rangeGuide && this.player) {
      const hero = this.player.sprite;
      // 공격 중에는 실제로 휘두른 방향, 막는 중에는 막는 방향을 밝게 보여 준다.
      const attacking = !!this.attackTrace && hero instanceof HeroSprite;
      const facing = attacking ? hero.activeAttackFacing : this.heroLook();
      const strength = range === 'attack' ? (attacking ? 1 : 0) : range === 'parry' && this.blocking ? 1 : 0;
      this.rangeGuide.practice(range, this.player.x, this.player.y, facing, strength);
    }
  }

  // ---------------------------------------------------------------- 잔광 (쓰러짐, story/afterglow.ts)

  private loadAfterglow(): AfterglowSave {
    try { return parseAfterglow(this.storage?.getItem(AFTERGLOW_SAVE_KEY) ?? null, Object.keys(MAPS)); } catch { return EMPTY_AFTERGLOW_SAVE; }
  }

  private saveAfterglow(): void {
    try { this.storage?.setItem(AFTERGLOW_SAVE_KEY, serializeAfterglow(this.afterglowSave)); } catch { /* 저장이 막혀도 이번 실행 동안은 기억한다 */ }
  }

  /** 이 맵에 남은 잔광 */
  private afterglowHere(): Afterglow | undefined {
    const a = this.afterglowSave.afterglow;
    return a && a.map === this.mapId ? a : undefined;
  }

  private placeAfterglowGlow(): void {
    this.afterglowGlow?.destroy();
    this.afterglowGlow = undefined;
    const a = this.afterglowHere();
    if (!a) return;
    this.afterglowGlow = this.add.graphics().setDepth(a.y + 1).setName('afterglow');
    this.drawAfterglowGlow(this.now);
  }

  /** 잔광: 바닥의 옅은 빛과, 그 위에 떠 있는 눈물방울 같은 흰금빛 한 점 */
  private drawAfterglowGlow(time: number): void {
    const a = this.afterglowHere(), g = this.afterglowGlow;
    if (!a || !g) return;
    const pulse = 1 + 0.12 * Math.sin(time / 260);
    const r = 7 * pulse, x = a.x, y = a.y - 48 - 6 * Math.sin(time / 520);
    g.clear();
    g.fillStyle(0xffe6a0, 0.18).fillEllipse(a.x, a.y, 80 * pulse, 80 * VERTICAL_SPEED_RATIO * pulse);
    for (let i = 4; i >= 1; i--) g.fillStyle(0xffe6a0, 0.07 * (5 - i)).fillCircle(x, y, r * (1 + i * 1.1));
    g.fillStyle(0xfffbea, 1).fillCircle(x, y, r);
    g.fillTriangle(x - r * 0.86, y - r * 0.5, x + r * 0.86, y - r * 0.5, x, y - r * 2.4);
  }

  /** 잔광을 비추고, 시온이 닿으면 되찾는다. */
  private updateAfterglow(time: number): void {
    const a = this.afterglowHere();
    if (!a) return;
    this.drawAfterglowGlow(time);
    // 보스 등장 경고 동안에는 줍지 못한다: 결계 정중앙의 잔광은 보스가 내려앉은 뒤 싸우면서 되찾는다.
    if (!this.player.alive || this.opening || this.traveling || this.menuOpen() || this.bossWarningEnd !== undefined || this.holdoutWarningEnd !== undefined) return;
    if (Math.hypot(this.player.x - a.x, this.player.y - a.y) <= AFTERGLOW.pickupRadius) this.reclaimAfterglow();
  }

  /** 잔광을 되찾는다: 골드·공명이 돌아오고 금이 사라진다. */
  private reclaimAfterglow(): void {
    const a = this.afterglowHere();
    if (!a) return;
    const result = recoverAfterglow(this.afterglowSave);
    this.afterglowSave = result.save;
    this.saveAfterglow();
    this.afterglowGlow?.destroy();
    this.afterglowGlow = undefined;
    // 빛이 시온에게 날아든다.
    const spark = this.add.graphics().setDepth(DEPTH_LIGHTING + 3);
    spark.fillStyle(0xffe6a0, 0.35).fillCircle(0, 0, 22).fillStyle(0xfffbea, 1).fillCircle(0, 0, 9);
    spark.setPosition(a.x, a.y - 48);
    this.tweens.add({ targets: spark, x: this.player.x, y: this.player.y - 90, scale: 0.4, duration: 420, ease: 'Sine.In', onComplete: () => spark.destroy() });
    if (result.gold > 0) {
      this.inventory = { ...this.inventory, gold: this.inventory.gold + result.gold };
      this.saveInventory();
      this.refreshInventory();
    }
    this.setResonanceCharge(Math.min(maxCharge(RESONANCE), result.resonance));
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
    this.afterglowNote = '';
    if (this.opening) return;
    if (!afterglowApplies(this.quests)) {
      this.afterglowNote = '전투 수련 중이라 쓰러져도 잃는 것이 없다 · 수련(칼끝의 울림)을 마치면 쓰러진 자리에 골드와 공명이 남는다';
      return;
    }
    const player = this.player;
    const base = this.baseWalkArea ?? this.walkArea;
    const spot = afterglowSpot(player, this.arena, (x, y) => base.contains(x, y));
    const { save, lost } = dropAfterglow(this.afterglowSave, {
      map: this.mapId, x: spot.x, y: spot.y, gold: this.inventory.gold, resonance: this.resonanceCharge,
    });
    const kept = save.afterglow!;
    this.afterglowSave = save;
    this.saveAfterglow();
    if (this.inventory.gold > 0) {
      this.inventory = { ...this.inventory, gold: 0 };
      this.saveInventory();
      this.refreshInventory();
    }
    this.resonanceUntil = 0;
    this.setResonanceCharge(0);
    this.drawOrbs();
    this.placeAfterglowGlow();
    const place = MAPS[kept.map].name;
    const lines = [`쓰러진 자리(${place})에 빛 한 점이 남았다 · 골드 ${kept.gold} · 공명 구슬 전부`];
    lines.push('되찾기 전까지 공명 구슬에 금이 간다 · 쓰러진 자리로 돌아가 빛에 닿으면 되찾는다');
    if (lost) lines.push(`앞서 남긴 빛(골드 ${lost.gold})은 어둠에 삼켜졌다.`);
    this.afterglowNote = lines.join('\n');
  }

  /** 쓰러진 뒤 쉼터에서 깨어난다: 어둠 속 빛 한 점 연출 뒤, 꿈 혼잣말과 그 자리 사람의 물음. */
  private startAwaken(): void {
    this.traveling = true;
    this.clearHoldInputs();
    this.player.setMotion(false);
    this.attackButton.setVisible(false);
    this.pauseButton.setVisible(false);
    this.characterButton?.setVisible(false);
    this.setQuickButtonsVisible(false);
    this.hideTalkMarker();
    const point = this.restartPoint();
    this.awakenStage = new AwakenStage(this, () => {
      this.awakenStage = undefined;
      this.traveling = false;
      this.clearHoldInputs();
      const present = (npc: string) => this.npcs.some((n) => n.def.id === npc && n.visible);
      const lines = wakeLines(this.afterglowSave.deaths, point.map === this.mapId ? point.id : undefined, present);
      if (lines.length > 0) this.dialogue.open(lines, () => this.onResume());
      else this.onResume();
    });
  }

  /** 다시 시작할 곳: 마지막으로 쉰 곳(여관·시온의 집), 쉰 적이 없으면 시온의 집 앞 */
  private restartPoint(): { name: string; map: MapId; at: Point; id?: RestPointId | 'ferry-night' } {
    // 종소리의 밤에 쓰러지면 밤의 나루(여관 문 앞)에서 다시 일어난다. 대낮의 다른 맵으로 가지 않는다.
    if (ferryNight(this.quests)) return { name: '물안개 나루 여관 문 앞', map: 'ferry-village', at: { ...FERRY_NIGHT_START }, id: 'ferry-night' };
    // 안개섬의 일을 하는 동안에는 섬의 모래톱(배와 사람들 곁)에서 다시 일어난다.
    const island = islandRestart(this.quests);
    if (island) return { name: '안개섬 모래톱', map: 'mist-island', at: island };
    // 3장 메인 3: 연못골의 일을 하는 동안에는 연못골 어귀에서 다시 일어난다(버들목까지 되돌아가지 않는다).
    const pond = pondRestart(this.quests);
    if (pond) return { name: '연못골 어귀', map: 'pond-village', at: pond };
    // 서브 「카야의 덫」: 뒷숲의 일을 하는 동안에는 연못골 북쪽 숲길 입구에서 다시 일어난다.
    const backwood = backwoodRestart(this.quests);
    if (backwood) return { name: '연못골 북쪽 숲길 입구', map: 'pond-village', at: backwood };
    const rested = this.loadRestPoint();
    return rested ? { name: `마지막으로 쉰 곳(${rested.name})`, map: rested.map, at: { ...rested.at }, id: rested.id }
      : { name: '처음 시작한 곳(시온의 집 앞)', map: START_MAP, at: { ...MAPS[START_MAP].spawn } };
  }

  private openDeathPanel(): void {
    this.clearHoldInputs();
    this.attackButton.setVisible(false);
    this.hideTalkMarker();
    const point = this.restartPoint();
    this.deathPanel?.open(deathReport(this.damageLog), point.name, () => {
      this.travel({ to: point.map, arrive: point.at, zone: { left: 0, top: 0, right: 0, bottom: 0 }, label: '', labelAt: point.at }, true);
    }, this.afterglowNote);
  }

  private respawnEnemy(enemy: Enemy): void {
    // 덫 사냥의 덩굴이: 그 단계 동안에만 제자리에서 다시 나온다.
    const foe = this.respawnFoes.get(enemy);
    if (foe) {
      if (chapterThreeSpawns(this.quests, this.mapId).some(s => s.id === foe.id)) enemy.respawn(foe.x, foe.y);
      return;
    }
    // 플레이어 바로 옆에서 다시 나타나지 않게 한다.
    const point = this.scratch;
    for (let i = 0; i < 20; i++) {
      this.walkArea.randomPoint(point);
      if (Math.abs(point.x - this.player.x) > ENEMY.aggroX + 80) break;
    }
    enemy.respawn(point.x, point.y);
    if (enemy.kind === 'water-magpie') this.syncPilgrimStaffCarriers();
  }

  private showDamage(x: number, y: number, amount: number, color: string, size = 34, dirX = 0): void {
    this.damageNumbers.show(x, y, amount, Number.parseInt(color.slice(1), 16), size, dirX);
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
const WAREHOUSE_LEDGER_ART = { dx: 0, dy: -8, height: 44 };
