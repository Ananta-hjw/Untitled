import { spacingStepScale } from './spacing';
import { BEAR_OUTER_ART, LOTUS_REBLOOM_ART, MUD_EMERGE_ART, MUD_WAVE_ART, registerBossEffect } from './bossEffectArt';
import { BossEffectBursts } from './BossEffectBursts';
import Phaser from 'phaser';
import shotFrame from '../assets/monsters/waterdrop-mushroom/projectile_frame.json';
import toadShotFrame from '../assets/monsters/shoal-toad/projectile_frame.json';
import magpieShotFrame from '../assets/monsters/water-magpie/projectile_frame.json';
import { BLOCK, ENEMY, VERTICAL_SPEED_RATIO } from '../config';
import type { GlintKind } from './ImpactEffects';
import { hitJolt, hitSquash } from './hitFeel';
import { bossParryOutcome, type BossParryOutcome } from './parry';
import { Character } from '../entities/Character';
import type { NavGrid } from '../world/navGrid';
import type { WalkArea } from '../world/walkArea';
import { BEAR_GROUND, KEEPER_SHOT_TEXTURE, SNOW_MOLE_MOUND, MonsterSprite, registerKeeperShot, waterShotTexture } from './MonsterSprite';
import { BRONZE_ART, MUD_ART, RIPPLE_FRAMES } from '../world/bronzeArt';
import { CHANNEL_KEEPER, HOUND_BREATH, MONSTERS, WATER_SHOT, chargeDistanceOf, hasShell, isCharger, isEliteKind, isWaterShooter, keeperRolls, monsterKind, enemyHitReaches, staggerMaxOf, type EnemyHit, type EnemyKey, type MonsterKind, type MonsterStats } from './monsterTypes';
import { STAGGER, applyStaggerAmount, applyStaggerHit, canBreakExecute, consumeBreakExecute, createStagger, isStaggerRegenerating, isStaggerStunned, resetStagger, staggerStunRatio, stepStagger, type StaggerHitResult, type StaggerState } from './stagger';
import { ENEMY_COMBO, pickCombo, type ComboPattern } from './enemyCombo';
import { buildMeleeLungeHit, meleeLungeConfig, plannedMeleeLunge, stepAimTracking, trackLockMs, trackingTurnRate } from './enemyTracking';
import { FOG_CROW, fogEscape } from './fogCrow';
import { STRIKE_FEEL, strikeAnticipation } from './strikeFeel';
import { scaleMonster } from './monsterLevel';
import { FRESH_POISE, poiseArmored, poiseHit, type PoiseState } from './poise';
import { BOSS, bossWindupMs, fanDirections, insideEllipse, retreatDone, shouldVeil, wantsVolley, type BossPhase } from './bossPattern';
import { BossHazards } from './BossHazards';
import { SWAMP_JET, SwampWaterJet } from './SwampWaterJet';
import { SNOW_MOLE, burrowArrived, insidePop, wantsBurrow, type BurrowPhase } from './snowMole';
import { SWAMP_MAW, insideEmerge, mawPhase, midBossStats, travelDone, wantsDive, type MidBossId } from './swampMaw';
import { BRAM_DUEL, NO_FRONTAL_HITS, counterCatches, flankGoal, frontalHit, grabDistance, nextBramSkill, shoveReaches, sidestepVector, skillGap, tempo, wideWindups, withinArc, type BramSkill, type FrontalHits } from './bramDuel';
import { BramDuelFx } from './BramDuelFx';
import { BossStrikeFx } from './BossStrikeFx';
import { FRESH_PRESSURE, activeFollowUp, bossLunge, bossMovesFor, bossStrikeHit, followUpDue, hasBossString, noteCloseness, notePressureHit, pickBossString, pressesOn, punishDue, spendPunish,
  type BossMoveSet, type BossStrike, type BossStrikeTheme, type PressureState, type StrikePose } from './bossMoves';
import { FROST_MANE, cartFar, cartRunMs, cartStop, insideSlam, insideSlamOuterRing, nextBearSkill, slamCenter, type BearSkill } from './frostMane';
import { footworkId, footworkSpeed, footworkStep, nextFootwork, SLIDE_TURNS, startFootwork, turnVector, type Footwork, type FootworkId } from './bossFootwork';
import { LOTUS, insideWhirl, nextLotusSkill, rebloomRetreatDone, type LotusSkill } from './lotusMother';
import { GARDENER, insideDrop, insidePillar, nextGardenSkill, pillarCenter, rainDrops, retreatDone as gardenRetreatDone, type GardenSkill } from './undyingGardener';
import { MobStrikeFx } from './MobStrikeFx';
import { DRIFTING_WEIGHT, FRESH_HIT_COUNTER, FROST_WOLF, MOLE_ESCAPE, ROCK_SHELL, SHOAL_GLIDER, SHOAL_TOAD, SNAIL_SHELL, SNAIL_TRAIL, WATER_MAGPIE,
  featherFanDirections, flankChaseGoal, insideMobEllipse, isMidLateMob, mobStrikeTheme, recordCounterHit, wantsToadHop, wantsWeightDrop, wantsWolfPounce,
  type HitCounterState } from './mobPatterns';

const FAIRY_BLINK = { cooldownMs: 2400, durationMs: 540, escapeDistance: 190, minPlayerDistance: 125 };
const SENTRY_PATROL_HALF = 92;
const BOSS_CAST_POSE_MS = 140;

const MUD_WAVE_LIFETIME_MS = 1750;
const MUD_WAVE_IMPACT_FRAMES = ['wave-impact', 'wave-ripple'] as const;
const MUD_EMERGE_FRAMES = ['emerge-burst', 'emerge-fall', 'emerge-splash', 'emerge-ripple'] as const;
const BEAR_OUTER_BURST_FRAMES = ['outer-hit', 'outer-spread', 'outer-shards', 'outer-fade'] as const;

type State = 'wander' | 'chase' | 'footwork' | 'windup' | 'recover' | 'roar' | 'retreat' | 'volley' | 'veil' | 'dive' | 'garden' | 'lotus' | 'duel' | 'bear' | 'mob-hop' | 'mob-tuck' | 'weight-drop' | 'dead';

/**
 * 보스·몬스터의 범위 기술이 터졌음을 알린다. hit: 주인공이 범위 안이었는지.
 * 부식(1장 보스): 웅덩이 틱, 장막. 진흙 아가리: 튀어 오르기. 정원지기(3장): 물방울 비, 물기둥,
 * 회복 시도(heal: 맞히지 않는다, 연출과 물풀 덩굴이), 비 장막(downpour: 맞히지 않는다, 비와 젖은 땅).
 * 브람(4장 오해의 결투): 어깨 밀치기(shove: 막을 수 없다, 옆으로 피한다).
 * 서리갈기 곰(4장): 내려찍기(slam: 막을 수 없다, hit는 주인공 기준), 수레를 먹음(feast: 맞히지 않는다, 회복),
 * 포효(bear-roar: 맞히지 않는다, 서리 늑대를 부른다).
 * 떠돌이 추(3장): 공중 중력 낙하(weight-slam: 바닥 범위 공격이라 회피로 빠지며 중력장이 남는다).
 */
export type HazardKind = 'pool' | 'veil' | 'emerge' | 'pop' | 'rain' | 'pillar' | 'heal' | 'downpour' | 'shove' | 'slam' | 'feast' | 'bear-roar' | 'weight-slam'
  | 'buds' | 'whirl' | 'rebloom';
export type HazardHandler = (enemy: Enemy, kind: HazardKind, hit: boolean, dirX: number, dirY: number) => void;

/** 정원지기가 지금 쓰는 기술 (씬의 combat/GardenSkills.ts가 예고 원·물기둥을 그린다) */
export interface GardenCast {
  skill: GardenSkill;
  step: 'cast' | 'telegraph' | 'retreat' | 'channel' | 'burst';
  at: number;
  drops?: Array<{ x: number; y: number }>;
  /** 도미노 물방울 비: 지금까지 터진 방울 수와 방금 터진 방울 자리 */
  burstIndex?: number;
  lastDrop?: { x: number; y: number };
  center?: { x: number; y: number };
  /** 회복 시도: 물을 불렀다고 씬에 알렸는지 (한 번만) */
  called?: boolean;
}
/** 수련 어미(combat/lotusMother.ts)가 지금 쓰는 기술 (싸움 encounters/LotusMother.ts가 봉오리·회오리를 그린다) */
export interface LotusCast {
  skill: LotusSkill;
  step: 'cast' | 'telegraph' | 'burst' | 'retreat' | 'sink';
  at: number;
  /** 꽃잎 회오리의 가운데 (예고가 시작될 때 몸 자리로 굳는다) */
  center?: { x: number; y: number };
  /** 거듭 피어나기: 봉오리를 거둔다고 씬에 알렸는지 (한 번만) */
  called?: boolean;
  rebloomFueled?: boolean;
}
/**
 * 브람(combat/bramDuel.ts)이 지금 쓰는 앞 단계 기술: 받아치기 자세(stance), 흘려 넘기기 옆걸음(step), 어깨 밀치기(windup → strike).
 * 넓게 베기·붙잡기 돌진과, 받아치기·흘려 넘기기 뒤의 한 칼은 보통 공격(windup 상태)으로 친다(패링·저스트 회피가 그대로 통한다).
 */
interface DuelCast {
  skill: Exclude<BramSkill, 'wide' | 'grab'>;
  step: 'stance' | 'step' | 'windup' | 'strike';
  at: number;
  side: 1 | -1;
  /** 옆걸음 방향 (흘려 넘기기) */
  dir?: { x: number; y: number };
  /** 옆걸음·밀고 들어오기에서 지금까지 옮긴 비율 */
  done: number;
  /** 받아치기 자세에서 앞쪽 칼을 막았는지 */
  caught?: boolean;
  /** 어깨 밀치기가 닿았는지 */
  landed?: boolean;
}
/**
 * 서리갈기 곰(combat/frostMane.ts)이 지금 쓰는 기술. 내려찍기: cast → telegraph(갈라짐) → burst.
 * 수레 돌진: windup(몸을 낮춤) → run(곧게 달림) → eat(수레를 먹음) 또는 막혀서 멈춤. 포효: roar.
 */
export interface BearCast {
  skill: BearSkill;
  step: 'cast' | 'telegraph' | 'burst' | 'windup' | 'run' | 'eat' | 'roar';
  at: number;
  /** 내려찍기의 갈라짐 가운데 */
  center?: { x: number; y: number };
  /** 내려찍기 2차 바깥 서리 도넛 파동을 이미 터뜨렸는지 */
  outerFired?: boolean;
  /** 수레 돌진: 달리기 시작한 자리, 멈출 자리, 달리는 시간, 지금까지 옮긴 비율 */
  from?: { x: number; y: number };
  stop?: { x: number; y: number };
  runMs?: number;
  done?: number;
  /** 포효로 늑대를 불렀다고 알렸는지 */
  called?: boolean;
}
/** 적 공격이 닿기 직전 예고 안광을 띄울 위치, 안광 종류(parry/charge/dodge), 실제 타격까지 남은 예고 시간(ms) */
export type GlintHandler = (enemy: Enemy, x: number, y: number, kind: GlintKind, leadMs?: number) => void;
/** 패링 처리 결과: 보스 연타가 이어지는지, 연타 마지막을 파훼했는지, 일반 경직인지 */
export interface ParryBreakResult {
  outcome: BossParryOutcome;
  step: number;
  total: number;
  /** 돌진을 멈추지 않고 지나가게 했는지 (정예·보스의 돌진, 흘린 돌진) */
  passing?: boolean;
}

/** 패링당한 돌진이 끝난 뒤에 줄 경직 (지나가는 동안은 미뤄 둔다) */
interface DeferredParry { outcome: BossParryOutcome; stun: number; perfect: boolean }

/**
 * 슬라임 근접·버섯 원거리·도마뱀 돌진과 습격 임시 권속의 AI.
 *
 *   배회 → (플레이어가 가까우면) 추격 → 사거리 안이면 준비 동작 → 돌진 공격 → 숨 고르기 → 추격 …
 *
 * 준비 동작(몸을 움츠림) 동안 플레이어가 옆으로 빠지면 공격이 빗나간다.
 */
/** 사건이 정한 칼 닿음의 결과 (blocked면 피해·밀림이 없다). popup이 있으면 머리 위에 띄운다 */
export interface ContactResult {
  readonly blocked: boolean;
  readonly popup?: string;
  readonly color?: string;
  /** 크게 흔들렸다 (불꽃·소리를 세게) */
  readonly heavy?: boolean;
}

/** 칼이 닿을 때 사건이 정하는 규칙. 결과가 없으면 보통처럼 맞는다 */
export type ContactRule = (hero: { x: number; y: number }, piercing: boolean) => ContactResult | undefined;

export class Enemy {
  readonly character: Character;
  readonly kind?: MonsterKind;
  /** 레벨을 반영한 능력치 */
  readonly stats: MonsterStats;
  readonly level: number;
  private readonly aim = { x: 1, y: 0 };
  private chargeProgress = 0;
  /** 근접 전진 스텝(Lunge)의 목표 거리·진행도·시작 위치 */
  private lungeDist = 0;
  private lungeProgress = 0;
  private lungeStartX = 0;
  private lungeStartY = 0;
  private projectiles: Array<{ image: Phaser.GameObjects.Image; x: number; y: number; dx: number; dy: number; expires: number; speed: number; radiusX: number; radiusY: number; damageScale?: number; yOffset: number }> = [];
  private readonly mobFx?: MobStrikeFx;
  /** 3·4장 일반 몬스터 고유 기믹(두꺼비 점프·까치 이탈·달팽이 껍질·떠돌이 추 낙하·늑대 도약·등딱지 반격·두더지 재잠복) */
  private mobReadyAt = 0;
  private wolfHopReadyAt = 0;
  private mobHop?: { start: number; durationMs: number; dirX: number; dirY: number; distance: number; arcHeight: number; progress: number; recoverMs: number };
  private mobTuckUntil = 0;
  private weightDrop?: { phase: 'rise' | 'telegraph' | 'slam' | 'recover'; at: number; targetX: number; targetY: number };
  private mobSpecialAttack?: 'wolf-pounce' | 'rock-counter' | 'snail-counter';
  private shellCounter: HitCounterState = FRESH_HIT_COUNTER;
  private molePressure: HitCounterState = FRESH_HIT_COUNTER;
  private lastTrailPos?: { x: number; y: number };
  private snailTrail?: { x: number; y: number };
  private gravityDrop?: { x: number; y: number };
  private readonly patrolHome?: { x: number; y: number };
  private blink?: { x: number; y: number; start: number; moved: boolean };
  private readonly waterJet?: SwampWaterJet;
  private readonly waterline?: { x: number; y: number };
  state: State = 'wander';
  /** 마지막 돌진이 닿은 시각(게임 시계). 저스트 회피 판정에 쓴다. */
  lastStrikeAt?: number;

  private readonly scene: Phaser.Scene;
  private readonly target = new Phaser.Math.Vector2();
  private readonly scratch = new Phaser.Math.Vector2();
  private readonly waypoint = { x: 0, y: 0 };
  private readonly wanderSpeed: number;
  private timer = 0;
  private attackStartedAt?: number;
  private strikeLanded = false;
  houndBreath = false;
  private breathReadyAt = 0;
  private breathArea?: Phaser.GameObjects.Graphics;
  /** 이번 공격의 예고 안광을 이미 띄웠는지 */
  private glintShown = false;
  /** 패링으로 경직되어 휘청이는 기한(게임 시계)과 머리 위 경직 표시 */
  private parryStunUntil = 0;
  private parryStunPerfect = false;
  private readonly staggerMark: Phaser.GameObjects.Graphics;
  /** 마지막으로 맞은 시각(게임 시계). 맞은 뒤 잠깐 몸이 출렁인다. */
  private hitAt?: number;
  private escapedAt = -Infinity;
  private decoy?: { image: Phaser.GameObjects.Image; born: number };

  /** 쓰러질 때 흩어지는 파편의 색 */
  readonly color: number;
  /** 1장 보스인지 (combat/bossPattern.ts): 돌진을 잇달아 하고, 보통 공격에 움찔하지 않으며, 절반에서 포효한다 */
  readonly boss: boolean;
  /** 정예·보스 노란색 게이지(태세/기절 게이지, combat/stagger.ts) */
  readonly stagger?: StaggerState;
  phase: BossPhase = 1;
  /** 이번 연속 공격에서 남은 돌진 수 */
  private chainLeft = 0;
  /** 이번 연속 공격의 전체 타수 및 연속으로 패링당한 횟수 */
  private chainTotal = 1;
  private comboParries = 0;
  /** 다음 돌진을 기다리는 중 (recover가 끝나면 바로 준비 동작) */
  private chainPending = false;
  /** 연속으로 맞은 움찔 횟수와 버티는 시간 (combat/poise.ts) */
  private poise: PoiseState = FRESH_POISE;
  private retreatStartedAt = 0;
  /** 2페이즈의 부식 웅덩이·산탄·장막 (보스만) */
  readonly hazards?: BossHazards;
  private veilUsed = false;
  private shotReadyAt = 0;
  private volleyStartedAt?: number;
  private volleyDirs: Array<{ x: number; y: number }> = [];
  /** 이번 연타 묶음(타마다의 예비 동작, combat/enemyCombo.ts)과 지금 몇 번째 타인지 */
  private comboWindups?: ComboPattern;
  private comboIndex = 0;
  /** 지금 공격의 예비 동작 길이 */
  private windupMs = 0;
  /** 흡수한 서리로 언 동안 (combat/absorb.ts): 이동 속도 배율과 예비 동작 배율 */
  private chillUntil = 0;
  private chillSpeed = 1;
  private chillWindup = 1;
  private deferredParry?: DeferredParry;
  /** 이번 공격에서 치는 순간(예비 동작 끝)을 알렸는지, 씬이 아직 가져가지 않은 알림이 있는지 */
  private swingCued = false;
  private swingCue = false;
  /** 돌진 잔상 (strikeFeel.ts — 파괴 대신 풀 재사용으로 보스전 GC 억제) */
  private readonly ghosts: Array<{ image: Phaser.GameObjects.Image; born: number }> = [];
  private readonly ghostPool: Phaser.GameObjects.Image[] = [];
  private nextGhostAt = 0;
  /** 중간 보스 (combat/swampMaw.ts): 1장 보스의 돌진·포효 대신 제 기술을 쓴다. 보스 체력 막대와 결계는 씬이 맡는다. */
  readonly midBoss?: MidBossId;
  /** 진흙 아가리의 파고들기: 가라앉기 → 헤엄 → 물결 예고 → 튀어 오르기 (2페이즈 2연속 솟구침) */
  private dive?: { phase: 'sink' | 'travel' | 'mark' | 'rise'; at: number; chainsLeft?: number };
  /** 진흙 아가리의 원거리 교대 카운터 (짝수: 물대포, 홀수: 3갈래 진흙 파도) */
  private mawRangedCount = 0;
  /** 1장 보스 부식의 집행자: 근접 2단 엇박자 오른팔 후려치기 쿨다운 */
  private execCleaveReadyAt = 0;
  private diveReadyAt = 0;
  private diveMark?: Phaser.GameObjects.Graphics;
  /** 눈더미 두더지의 파고들기 (combat/snowMole.ts). 상태는 'dive'를 함께 쓴다(파고든 동안 다른 기술·경직을 받지 않는다). */
  private burrow?: { phase: BurrowPhase; at: number };
  /** 보스의 거리 재기 (combat/bossFootwork.ts): 공격 하나가 끝날 때마다 물러서고 옆으로 돌거나 노려본 뒤 다음 공격을 고른다. */
  private footwork?: Footwork;
  private burrowReadyAt = 0;
  private burrowMark?: Phaser.GameObjects.Graphics;
  private burrowMound?: Phaser.GameObjects.Image;
  /** 파고들기 물결 그림 (mud-ripple: 작은 물결 → 번짐 → 크게 일렁임) */
  private diveRipple?: Phaser.GameObjects.Image;
  private diveEmerge?: Phaser.GameObjects.Image;
  private mudWaveGather?: Phaser.GameObjects.Image;
  private mudWaveImpact?: BossEffectBursts;
  /** 수로지기: 지금까지 시작한 공격 수(짝수 번째는 물대포, 홀수 번째는 몸 굴리기)와 이번 공격이 굴러 오는지 */
  private keeperAttacks = 0;
  private keeperRoll = false;
  /** 땅에 효과를 남기는 적의 착지 위치. takeLanding으로 한 번만 가져간다. */
  private landing?: { x: number; y: number };
  /** 정원지기(combat/undyingGardener.ts): 지금 쓰는 기술, 다음 기술을 쓸 수 있는 때, 바로 앞에 쓴 기술 */
  private garden?: GardenCast;
  private gardenReadyAt = 0;
  private gardenLast?: GardenSkill;
  private healUsed = false;
  /** 비 장막이 끝나는 때 (씬이 비를 그리고 젖은 땅을 남긴다) */
  downpourUntil = 0;
  private downpourReadyAt = 0;
  /** 수련 어미: 지금 쓰는 기술, 다음 기술을 쓸 수 있는 때, 바로 앞에 쓴 기술, 거듭 피어났는지 */
  private lotus?: LotusCast;
  private lotusReadyAt = 0;
  private lotusLast?: LotusSkill;
  private rebloomUsed = false;
  /** 연못가에 살아 있는 봉오리 수 (싸움 encounters/LotusMother.ts가 알려 준다) */
  budsAlive = 0;
  /** 쓰러뜨려도 경험치와 전리품을 주지 않는 적 (보스가 계속 낳는 수련 봉오리와 거기서 핀 덩굴이: 보스를 살려 두고 벌지 못하게) */
  rewardless = false;
  /** 회복 시도·거듭 피어나기 때 물러나는 연못 가장자리 */
  private gardenHome?: { x: number; y: number };
  /** 브람(combat/bramDuel.ts): 앞 단계 기술, 다음 기술을 쓸 수 있는 때, 기술 차례 자리, 기술을 쓰는 중이었는지 */
  private duel?: DuelCast;
  private duelReadyAt = 0;
  private duelIndex = 0;
  private duelBusy = false;
  /** 발놀림으로 도는 방향과 바꾼 때 */
  private duelSide: 1 | -1 = 1;
  private duelSideAt = 0;
  /** 흘려 넘기기를 부르는 정면 연타 */
  private frontal: FrontalHits = NO_FRONTAL_HITS;
  /** 지금 공격의 피해 배율 (기술마다)과 붙잡기 돌진인지 */
  private duelScale = 1;
  private duelGrab = false;
  /** 이번 붙잡기 돌진이 달려드는 거리 (시온 앞에서 멈춘다) */
  private duelGrabDistance = 0;
  private readonly duelFx?: BramDuelFx;
  /** 서리갈기 곰(combat/frostMane.ts): 지금 쓰는 기술, 다음 기술·수레 돌진을 쓸 수 있는 때, 포효했는지, 식량 수레 자리 */
  private bear?: BearCast;
  private bearReadyAt = 0;
  private cartReadyAt = 0;
  private roared = false;
  /** 파쇄 일격에 등딱지가 깨져 정면도 막지 못하는 시각까지 (combat/shatter.ts) */
  private shellOpenUntil = 0;
  private cartGoal?: { x: number; y: number };
  /** 칼이 닿을 때 싸움이 정하는 규칙 (하겔처럼 사건이 몸을 움직이는 적). 없으면 보통 */
  private contactRule?: ContactRule;
  private bearMark?: Phaser.GameObjects.Graphics;
  private bearGround?: Phaser.GameObjects.Image;
  private bearOuter?: Phaser.GameObjects.Image;
  private lotusGather?: Phaser.GameObjects.Image;
  private lotusBlooms?: BossEffectBursts;
  /**
   * 보스 연계(combat/bossMoves.ts): 공격하면서 다가오는 근접 연타와, 빈틈에 붙어 두들기는 주인공을 쳐내는 휩쓸기.
   * 지금 치는 연계(타는 comboIndex), 응징 판정, 빈틈이 열린 때, 휘두르기 그림.
   */
  private readonly moves?: BossMoveSet;
  private bossString?: readonly BossStrike[];
  private pressure: PressureState = FRESH_PRESSURE;
  private pressureHp = 0;
  private openSince?: number;
  private readonly strikeFx?: BossStrikeFx;
  /** 지난 기술 뒤로 친 연계 수 (곰은 기술 사이에 연계를 하나 이상 친다) */
  private stringsSinceSkill = 0;
  /** 연계 마지막 타 직후 주인공이 가까우면 이어 치는 조건부 후속타 상태 */
  private followUpPending = false;
  private followUpReadyAt = 0;
  /** 도약 착지·연쇄 돌진 급제동 등 씬에 전달할 묵직한 타격 연출 신호 */
  private bossImpactCue?: 'leap-land' | 'skid';
  /** 중간 보스 2페이즈(체력 절반 이하) 첫 진입 연출 신호 */
  private phaseTwoSignaled = false;
  private phaseTwoCue = false;

  constructor(scene: Phaser.Scene, key: EnemyKey, x: number, y: number, level = 1, boss = false, midBoss?: MidBossId) {
    this.scene = scene;
    this.boss = boss;
    this.midBoss = midBoss;
    if (boss || midBoss === 'swamp-maw' || midBoss === 'lotus-mother') {
      this.hazards = new BossHazards(scene, midBoss === 'lotus-mother' ? 'pollen' : midBoss ? 'mud' : 'corrosion');
    }
    if (midBoss === 'bram-duel' || midBoss === 'ruan-duel') this.duelFx = new BramDuelFx(scene);
    if (midBoss === 'frost-mane') {
      this.bearMark = scene.add.graphics().setDepth(-40);
      this.bearGround = scene.add.image(0, 0, BEAR_GROUND.slam).setDepth(-41).setVisible(false).setName('bear-ground-effect');
      if (registerBossEffect(scene, BEAR_OUTER_ART)) {
        this.bearOuter = scene.add.image(0, 0, BEAR_OUTER_ART, 'outer-warn').setDepth(-41).setVisible(false).setName(BEAR_OUTER_ART);
      }
    }
    if (midBoss === 'lotus-mother' && registerBossEffect(scene, LOTUS_REBLOOM_ART)) {
      this.lotusGather = scene.add.image(0, 0, LOTUS_REBLOOM_ART, 'rebloom-gather')
        .setOrigin(0.5, 0.88).setVisible(false).setName('rebloom-gather');
      this.lotusBlooms = new BossEffectBursts(scene, LOTUS_REBLOOM_ART);
    }
    this.kind = monsterKind(key);
    // 보스 연계(bossMoves.ts): 중간 보스는 id로, 1장 보스는 몬스터 종류로 찾는다.
    this.moves = bossMovesFor(midBoss, boss ? this.kind : undefined);
    if (this.moves) this.strikeFx = new BossStrikeFx(scene, this.moves.theme);
    const mobTheme = !boss && !midBoss ? mobStrikeTheme(this.kind) : undefined;
    if (mobTheme) this.mobFx = new MobStrikeFx(scene, mobTheme);
    if (this.kind === 'spring-snail') this.lastTrailPos = { x, y };
    if (this.kind === 'stone-sentry') this.patrolHome = { x, y };
    if (this.kind === 'river-fish-hunter') this.waterline = { x, y };
    if (this.kind === 'swamp-lurker') this.waterJet = new SwampWaterJet(scene, midBoss === 'swamp-maw');
    this.level = level;
    const scaled = scaleMonster<MonsterStats>(MONSTERS[this.kind ?? 'slime'], level);
    this.stats = midBoss ? midBossStats(scaled, midBoss) : scaled;
    const staggerMax = staggerMaxOf(this.kind, boss);
    if (staggerMax !== undefined) this.stagger = createStagger(staggerMax);
    this.color = key === 'slime-blue' ? 0x5aa8e6 : this.stats.color;
    this.character = new Character(scene, x, y, {
      key,
      monster: this.kind,
      monsterArt: midBoss === 'swamp-maw' ? 'mud-maw' : undefined,
      shadowWidth: this.kind === 'mist-phantom' || this.kind === 'river-fish-hunter' ? 0 : this.kind === 'fog-crow' ? 54 : 100,
      maxHp: this.stats.hp,
      // 하겔(4장 메인 3)은 쓰러뜨릴 수 없는 시험이라 체력 막대를 띄우지 않는다(버티기 진행 막대만 보인다).
      alwaysShowHpBar: !boss && !midBoss && this.stagger !== undefined && this.kind !== 'hagel',
      showHpBar: !midBoss && this.kind !== 'hagel',
      // 안개를 잣는 자는 정체를 알 수 없는 존재라 레벨 대신 ???를 띄운다.
      levelTag: key === 'mist-weaver' ? '???' : level,
      labelOffset: this.kind ? this.stats.height + (this.kind === 'fog-crow' ? 36 : 8) : 96,
    });
    this.syncStaggerBar();
    this.pressureHp = this.character.hp;
    this.staggerMark = scene.add.graphics().setVisible(false);
    if (midBoss === 'swamp-maw' && this.character.sprite instanceof MonsterSprite) {
      this.character.sprite.grow(this.stats.height / MONSTERS[this.kind ?? 'slime'].height);
      this.diveMark = scene.add.graphics().setDepth(-40);
      if (registerBossEffect(scene, MUD_EMERGE_ART)) {
        this.diveEmerge = scene.add.image(x, y, MUD_EMERGE_ART, 'emerge-swell')
          .setOrigin(0.5, 0.84).setVisible(false).setName(MUD_EMERGE_ART);
      }
      if (registerBossEffect(scene, MUD_WAVE_ART)) {
        this.mudWaveGather = scene.add.image(x, y, MUD_WAVE_ART, 'wave-gather')
          .setOrigin(0.5).setVisible(false).setName('mud-wave-gather');
        this.mudWaveImpact = new BossEffectBursts(scene, MUD_WAVE_ART);
      }
      if (scene.textures.exists(BRONZE_ART.ripple)) {
        this.diveRipple = scene.add.image(x, y, BRONZE_ART.ripple, RIPPLE_FRAMES[0]).setDepth(-41).setVisible(false);
      }
    }
    // 동쪽 개울가의 푸른 슬라임은 초록 슬라임 시트에 푸른 물빛을 입혀 구분한다.
    if (this.character.sprite instanceof MonsterSprite && key === 'slime-blue') {
      this.character.sprite.setTint(0x7cc4ff);
    }
    // 봉오리 전용 그림을 쓰지 못했을 때만 대체 그림에 연분홍빛을 입힌다.
    if (this.character.sprite instanceof MonsterSprite && this.kind === 'lotus-bud' && !this.character.sprite.hasLotusBudArt) {
      this.character.sprite.setTint(0xffc8de);
    }
    if (this.kind === 'snow-mole') {
      this.burrowMark = scene.add.graphics().setDepth(-40);
      this.burrowMound = scene.add.image(x, y, SNOW_MOLE_MOUND.travel).setDepth(-41).setVisible(false);
    }
    // 안개 환영은 안개 한 줄기에서 몸이 생기며 나타난다.
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.playFade('materialize');
    this.target.set(x + (this.patrolHome ? SENTRY_PATROL_HALF : 0), y);
    this.wanderSpeed = Phaser.Math.Between(50, 80);
    this.timer = Phaser.Math.Between(300, 1800);
  }

  /** onStrike: 돌진이 닿는 순간 호출된다. 실제로 맞았는지는 씬이 판정한다. */
  update(
    time: number,
    dt: number,
    player: Character,
    area: WalkArea,
    nav: NavGrid,
    onStrike: (enemy: Enemy, hit?: EnemyHit) => boolean | void,
    onHazard?: HazardHandler,
    chaseTarget?: { x: number; y: number; alive: boolean },
    onGlint?: GlintHandler,
    pack?: { slot: number; allyAttacking: boolean },
  ): void {
    const c = this.character;
    // 쓰러진 안개 환영은 흩어지는 그림을 게임 시계로 마저 보여 준다.
    if (this.state === 'dead' && c.sprite instanceof MonsterSprite && c.sprite.hasFade) c.sprite.advance(dt * 1000);
    if (this.state === 'dead' || this.kind === 'mist-weaver' || this.kind === 'hagel' || this.kind === 'lotus-bud') return;
    this.mudWaveImpact?.update(time);
    this.drawMudWaveGather(time);
    this.lotusBlooms?.update(time);
    this.drawLotusGather(time);
    this.hazards?.update(time, dt, player, area, {
      strike: (hit) => {
        this.lastStrikeAt = time;
        return onStrike(this, hit) === true;
      },
      pool: () => onHazard?.(this, 'pool', true, 0, 0),
    });
    if (this.midBoss) this.drawDiveMark(time);
    if (this.burrowMark) this.drawBurrowMark(time);
    this.updateDecoy(time);
    this.updateGhosts(time);
    this.updateHitSquash(time);
    this.updateParryStun(time);
    this.drawDuelFx(time);
    this.drawBearMark(time);
    this.drawStrikeFx(time);
    this.drawMobFx(time);
    if (this.kind === 'spring-snail' && this.lastTrailPos && Math.hypot(c.x - this.lastTrailPos.x, c.y - this.lastTrailPos.y) >= SNAIL_TRAIL.stepDistance) {
      this.lastTrailPos = { x: c.x, y: c.y };
      this.snailTrail = { x: c.x, y: c.y };
    }
    if (this.stagger) {
      const step = stepStagger(this.stagger, dt * 1000, this.state === 'roar');
      if (step.recoveredFromStun || step.regenerated > 0 || isStaggerStunned(this.stagger)) {
        this.syncStaggerBar();
      }
    }
    this.updateProjectile(time, dt, player, area, onStrike);
    if (c.sprite instanceof MonsterSprite) c.sprite.advance(dt * 1000);
    // 정원지기의 비 장막: 굵은 비 속에서 몸이 흐려진다(얼굴의 흰 꽃잎만 빛난다, 씬이 그린다).
    if (this.midBoss === 'undying-gardener') c.sprite.setAlpha(time < this.downpourUntil ? GARDENER.downpour.bodyAlpha : 1);
    // 수련 어미가 거듭 피어나려고 물에 가라앉은 동안 몸이 흐려진다.
    if (this.midBoss === 'lotus-mother') {
      const sink = this.lotus?.step === 'sink' ? this.lotus : undefined;
      const rise = sink ? Phaser.Math.Clamp(((time - sink.at) / LOTUS.rebloom.sinkMs - 0.82) / 0.18, 0, 1) : 1;
      c.sprite.setAlpha(LOTUS.rebloom.sinkAlpha + (1 - LOTUS.rebloom.sinkAlpha) * rise);
    }
    // 안개 환영은 안개에서 몸이 다 생길 때까지 움직이지 않는다.
    if (c.sprite instanceof MonsterSprite && c.sprite.materializing) return;

    if (this.blink && this.updateBlink(time, area)) return;

    const opponent = chaseTarget ?? player;
    const dx = opponent.x - c.x;
    const dy = opponent.y - c.y;
    // 보스는 나타나면 주인공이 어디 있든 쫓는다. 순찰형(stone-sentry)은 자기 영역 안에서 접근 시 추격·교전한다.
    const sentryLeash = this.patrolHome
      ? Math.hypot(c.x - this.patrolHome.x, c.y - this.patrolHome.y) <= 260
      : true;
    const playerNear = opponent.alive && (this.patrolHome
      ? Math.abs(dx) < 220 && Math.abs(dy) < 110 && sentryLeash
        && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)
      : this.boss || !!this.midBoss || (Math.abs(dx) < ENEMY.aggroX && Math.abs(dy) < ENEMY.aggroY));
    if (this.midBoss) {
      const nextPhase = mawPhase(c.hp, c.maxHp);
      if (nextPhase === 2 && this.phase === 1 && !this.phaseTwoSignaled) {
        this.phaseTwoSignaled = true;
        this.phaseTwoCue = true;
      }
      // 한 번 2페이즈에 들어가면 체력을 되찾아도(수련 어미의 거듭 피어나기, 곰의 수레 먹기) 끝까지 2페이즈다.
      if (nextPhase > this.phase) this.phase = nextPhase;
    }
    if (this.moves) this.trackPressure(time, opponent.alive ? Math.hypot(dx, dy) : Infinity);
    if (this.state === 'dive') {
      if (this.burrow) this.updateBurrow(time, dt, player, opponent, area, onHazard, onGlint);
      else this.updateDive(time, dt, opponent, area, onHazard, onGlint);
      return;
    }
    if (this.waterJet && c.sprite instanceof MonsterSprite) {
      if (playerNear && c.sprite.swampConcealed) c.sprite.setMovement(dx, dy);
      const sinking = this.state === 'footwork' && this.footwork?.move === 'sink';
      const transitioning = c.sprite.setSwampBurrowed((this.state === 'wander' && !playerNear) || sinking);
      c.setConcealed(c.sprite.swampConcealed);
      // 숨은 상태는 가라앉아 있는 내내 이어지므로, 거리 재기로 가라앉은 동안에는 멈추지 않고 진흙 속을 옮겨 간다.
      if (transitioning && !sinking) {
        c.setMotion(false);
        return;
      }
    }

    switch (this.state) {
      case 'wander': {
        if (playerNear) {
          this.state = 'chase';
          break;
        }
        if (this.waterJet || this.kind === 'river-fish-hunter') {
          c.setMotion(false);
          break;
        }
        if (time < this.timer) {
          c.setMotion(false);
          break;
        }
        const pace = this.patrolHome ? this.stats.speed : this.wanderSpeed;
        if (!this.stepToward(this.target.x, this.target.y, pace * dt, area)) {
          if (this.patrolHome) {
            const side = this.target.x > this.patrolHome.x ? -1 : 1;
            this.target.set(this.patrolHome.x + side * SENTRY_PATROL_HALF, this.patrolHome.y);
          } else area.randomPoint(this.target);
          this.timer = time + Phaser.Math.Between(600, 2400);
        }
        break;
      }

      case 'chase': {
        const lostSentry = this.patrolHome && (Math.abs(dx) > 300 || Math.abs(dy) > 150
          || Math.hypot(c.x - this.patrolHome.x, c.y - this.patrolHome.y) > 260);
        if (!opponent.alive || (this.patrolHome ? lostSentry : !this.boss && !this.midBoss && Math.abs(dx) > ENEMY.aggroX * 1.5)) {
          this.state = 'wander';
          if (!this.patrolHome) this.target.set(c.x, c.y);
          break;
        }
        // 2페이즈: 체력이 1/4 아래로 처음 떨어지면 부식의 장막, 멀리 있으면 부식 산탄
        if (this.boss && shouldVeil(this.phase, c.hp, c.maxHp, this.veilUsed)) {
          this.startVeil(time);
          break;
        }
        if (this.boss && wantsVolley(this.phase, Math.hypot(dx, dy), time, this.shotReadyAt)) {
          this.startVolley(time, dx, dy);
          break;
        }
        // 정원지기: 쉴 차례가 아니면 물방울 비·물기둥·비 장막, 첫 상처 때는 회복 시도(undyingGardener.ts). 아니면 채찍으로 붙는다.
        if (this.midBoss === 'undying-gardener' && opponent.alive) {
          const skill = this.waitsForString ? undefined : nextGardenSkill({ phase: this.phase, distance: Math.hypot(dx, dy), now: time, readyAt: this.gardenReadyAt,
            healUsed: this.healUsed, hpRatio: c.hp / c.maxHp, downpourUntil: this.downpourUntil, downpourReadyAt: this.downpourReadyAt,
            last: this.gardenLast });
          if (skill) {
            this.startGarden(time, skill, dx, dy);
            break;
          }
        }
        // 수련 어미: 쉴 차례가 아니면 봉오리·꽃가루 화살·꽃잎 회오리, 체력 절반 아래에서 한 번 거듭 피어나기(lotusMother.ts).
        if (this.midBoss === 'lotus-mother' && opponent.alive) {
          const skill = this.waitsForString ? undefined : nextLotusSkill({ phase: this.phase, distance: Math.hypot(dx, dy), now: time,
            readyAt: this.lotusReadyAt, rebloomUsed: this.rebloomUsed, hpRatio: c.hp / c.maxHp, budsAlive: this.budsAlive, last: this.lotusLast });
          if (skill) {
            this.startLotus(time, skill, dx, dy);
            break;
          }
        }
        // 브람: 쉴 틈이 끝났으면 기술 하나(bramDuel.ts), 아니면 빠른 발로 옆으로 돈다.
        if (this.midBoss === 'bram-duel' && opponent.alive) {
          this.duelChase(time, dt, opponent, area, dx, dy);
          break;
        }
        // 서리갈기 곰: 쉴 차례가 끝났으면 포효(한 번)·수레 돌진·내려찍기(frostMane.ts), 아니면 다가가 앞발로 할퀸다.
        if (this.midBoss === 'frost-mane' && opponent.alive) {
          const cart = this.cartGoal;
          // 수레 한가운데는 수레 장애물 안이라, 수레 앞에서 멈출 자리까지 길이 트였는지 본다.
          const stop = cart ? cartStop(c, cart) : undefined;
          const skill = this.waitsForString ? undefined : nextBearSkill({ now: time, readyAt: this.bearReadyAt, hpRatio: c.hp / c.maxHp, roared: this.roared,
            distance: Math.hypot(dx, dy), cartReadyAt: this.cartReadyAt,
            cartOpen: !!cart && !!stop && cartFar(c, cart) && area.hasClearPath(c.x, c.y, stop.x, stop.y) });
          if (skill) {
            this.startBear(time, skill, dx, dy);
            break;
          }
        }
        // 연계가 있는 보스(bossMoves.ts): 첫 타가 닿는 거리면 안광과 함께 파고들어 친다. 아직 멀면 다가간다.
        if (this.moves && opponent.alive) {
          if (this.tryPunish(time, dx, dy)) break;
          // 1장 보스 부식의 집행자: 코앞에 붙어 있으면 직선 돌진 대신 2단 엇박자 오른팔 후려치기(횡쓸기 → 반 박자 늦은 찍기).
          if (this.boss && this.kind === 'corrosion-executioner' && Math.hypot(dx, dy) <= 175 && time >= this.execCleaveReadyAt) {
            this.execCleaveReadyAt = time + 4600;
            this.beginBossString(time, [
              { windupMs: 600, strikeMs: 170, lunge: 85, reach: 90, radiusX: 122, radiusY: 74, shape: 'front', pose: 'claw', damageScale: 0.95 },
              { windupMs: 760, strikeMs: 185, lunge: 115, reach: 95, radiusX: 136, radiusY: 82, shape: 'front', pose: 'leap', damageScale: 1.18, arcHeight: 44 },
            ], dx, dy);
            break;
          }
          // 연계가 없는 보스(집행자)는 고르지 않는다: 난수를 쓰지 않아야 전투 재생이 그대로다.
          const string = this.moves.strings.length && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)
            ? pickBossString(this.moves, Math.hypot(dx, dy), Math.random(), this.phase) : undefined;
          if (string) {
            this.beginBossString(time, string, dx, dy);
            break;
          }
        }
        // 진흙 아가리: 멀리 있으면 진흙 속으로 파고들어 발밑에서 튀어 오른다 (2페이즈는 2연속 솟구침).
        if (this.midBoss === 'swamp-maw' && opponent.alive && wantsDive(Math.hypot(dx, dy), time, this.diveReadyAt)) {
          this.dive = { phase: 'sink', at: time, chainsLeft: this.phase === 2 ? 1 : 0 };
          this.state = 'dive';
          this.cancelStrike();
          break;
        }
        // 눈더미 두더지: 멀리 있으면 눈 속으로 파고들어 발밑에서 튀어나온다(snowMole.ts). 처음 본 뒤 조금 있다가 쓴다.
        if (this.kind === 'snow-mole' && opponent.alive) {
          if (this.burrowReadyAt === 0) this.burrowReadyAt = time + SNOW_MOLE.firstMs;
          if (wantsBurrow(Math.hypot(dx, dy), time, this.burrowReadyAt)) {
            this.burrow = { phase: 'sink', at: time };
            this.state = 'dive';
            this.cancelStrike();
            break;
          }
        }
        // 여울 두꺼비(3장): 코앞에 붙으면 뒤로 깡충 뛰어 중거리 물줄기 각을 다시 잡는다.
        const distNow = Math.hypot(dx, dy);
        if (this.kind === 'shoal-toad' && opponent.alive && wantsToadHop(distNow, time, this.mobReadyAt)) {
          this.mobReadyAt = time + SHOAL_TOAD.hop.cooldownMs;
          this.startMobHop(time, -dx, -dy, SHOAL_TOAD.hop.distance, SHOAL_TOAD.hop.durationMs, SHOAL_TOAD.hop.arcHeight, 120);
          break;
        }
        // 떠돌이 추(3장): 공중으로 떠올라 바닥 원 예고 뒤 수직 낙하해 중력장을 남긴다.
        if (this.kind === 'drifting-weight' && opponent.alive && wantsWeightDrop(distNow, time, this.mobReadyAt)) {
          this.cancelStrike();
          this.state = 'weight-drop';
          this.glintShown = false;
          this.weightDrop = { phase: 'rise', at: time, targetX: opponent.x, targetY: opponent.y };
          break;
        }
        // 서리 늑대(4장): 중거리에서 낮게 웅크렸다가 포물선 도약으로 덮쳐 문다.
        if (this.kind === 'frost-wolf' && opponent.alive && wantsWolfPounce(distNow, time, this.mobReadyAt)
          && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)) {
          this.mobReadyAt = time + FROST_WOLF.pounce.cooldownMs;
          this.mobSpecialAttack = 'wolf-pounce';
          this.bossString = undefined;
          this.comboWindups = [FROST_WOLF.pounce.windupMs, 320];
          this.comboIndex = 0;
          this.chainTotal = 2;
          this.chainLeft = 1;
          this.comboParries = 0;
          this.beginWindup(time, dx, dy);
          break;
        }
        // 수로지기는 물대포와 몸 굴리기를 번갈아 쓴다: 이번에 쓸 것을 먼저 정하고 그 사거리로 잰다.
        if (this.kind === 'channel-keeper') this.keeperRoll = keeperRolls(this.keeperAttacks);
        const ranged = this.shooting || this.waterJet !== undefined;
        const charge = this.charging;
        // 연계가 있는 보스는 근접 연타 대신 연계를 쓴다(위). 물대포·돌진은 그대로 쓴다.
        const inRange = ranged ? distNow <= (this.waterJet ? SWAMP_JET.attackRange : this.kind === 'channel-keeper' ? CHANNEL_KEEPER.cannonRange : 350) && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)
          : charge ? distNow <= this.chargeRange && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)
          : this.moves ? false
          : this.kind === 'drifting-weight' ? false
          : this.kind === 'shoal-glider' ? distNow <= SHOAL_GLIDER.startRange && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)
          : this.kind === 'river-fish-hunter' ? distNow <= 145
          : this.midBoss === 'undying-gardener' ? Math.abs(dx) < GARDENER.whip.rangeX && Math.abs(dy) < GARDENER.whip.rangeY
          : Math.abs(dx) < ENEMY.attackRangeX && Math.abs(dy) < ENEMY.attackRangeY;
        const distance = distNow;
        this.houndBreath = this.kind === 'ashen-hound' && time >= this.breathReadyAt
          && distance >= HOUND_BREATH.minRange && distance <= HOUND_BREATH.range && area.hasClearPath(c.x, c.y, opponent.x, opponent.y);
        if (inRange || this.houndBreath) {
          if (this.houndBreath) this.breathReadyAt = time + HOUND_BREATH.cooldownMs;
          // 보스는 1페이즈 2연타(BOSS.chain), 2페이즈 3연타(BOSS.phaseTwoChain) 돌진을 잇달아 한다.
          // 연타를 쓰는 적은 연타 묶음(enemyCombo.ts) 하나를 골라 몰아친다.
          this.bossString = undefined;
          this.mobSpecialAttack = undefined;
          const pattern = this.boss || this.houndBreath ? undefined : pickCombo(this.kind, Math.random());
          const total = this.boss ? (this.phase === 2 ? BOSS.phaseTwoChain : BOSS.chain) : pattern?.length ?? 1;
          this.comboWindups = pattern;
          this.comboIndex = 0;
          this.chainTotal = total;
          this.chainLeft = total - 1;
          this.comboParries = 0;
          this.beginWindup(time, dx, dy);
          if (this.midBoss === 'swamp-maw') this.mawRangedCount++;
          if (this.jet && c.sprite instanceof MonsterSprite) {
            const mouth = c.sprite.swampMouthOffset();
            this.jet.prepare(area, c, { x: c.x + mouth.x, y: c.y + mouth.y }, this.aim.x, this.aim.y, Math.hypot(dx, dy));
            this.jet.warn(0);
          }
          break;
        }
        if (this.waterline) {
          c.setMotion(false);
          break;
        }
        // 정원지기 비 장막(downpour) 중: 빗속에서 반원으로 미끄러지며 사선 유령 스텝으로 접근한다.
        if (this.midBoss === 'undying-gardener' && time < this.downpourUntil) {
          const len = Math.hypot(dx, dy) || 1;
          const dir = Math.floor(time / 1400) % 2 === 0 ? 1 : -1;
          const tx = -dy / len * dir, ty = dx / len * dir;
          const gx = opponent.x + (-dx / len * 160) + tx * 115;
          const gy = opponent.y + (-dy / len * 95) + ty * 75;
          const step = this.stats.speed * 1.32 * this.speedScale(time) * dt;
          this.stepToward(gx, gy, step, area, opponent);
          this.spawnGhost(time);
          break;
        }
        // 3·4장 일반 근접 몬스터는 다수 교전 시 정면에 겹치지 않고 측면으로 포위하며 각을 잡는다.
        const side = dx > 0 ? -1 : 1;
        const stand = this.waterJet ? SWAMP_JET.standOff : ranged ? 180 : this.meleeStandOff;
        const flank = !this.boss && !this.midBoss && !ranged && pack && isMidLateMob(this.kind)
          ? flankChaseGoal(c, opponent, stand, pack.slot, pack.allyAttacking, VERTICAL_SPEED_RATIO)
          : { x: opponent.x + side * stand, y: opponent.y };
        const goalX = flank.x, goalY = flank.y;
        const step = this.stats.speed * this.speedScale(time) * dt;
        // 곧장 갈 수 있으면 곧장 가고, 테이블이나 카운터에 막혀 있으면 격자가 알려 주는 길로 돌아간다.
        if (!chaseTarget && !area.hasClearPath(c.x, c.y, goalX, goalY) && nav.next(c.x, c.y, this.waypoint)) {
          this.stepToward(this.waypoint.x, this.waypoint.y, step, area, opponent);
        } else {
          this.stepToward(goalX, goalY, step, area, opponent);
        }
        break;
      }

      case 'windup':
        c.setMotion(false);
        this.trackDuringWindup(time, dt, opponent, area);
        this.updateStrike(time, dt, opponent, onStrike, area, onGlint);
        break;

      case 'garden':
        this.updateGarden(time, dt, opponent, area, onHazard, onGlint);
        break;

      case 'lotus':
        this.updateLotus(time, dt, opponent, area, onHazard, onGlint);
        break;

      case 'duel':
        this.updateDuel(time, dt, opponent, area, onHazard, onGlint);
        break;

      case 'bear':
        this.updateBear(time, dt, player, opponent, area, onStrike, onHazard, onGlint);
        break;

      case 'mob-hop':
        this.updateMobHop(time, area);
        break;

      case 'mob-tuck':
        this.updateMobTuck(time, opponent, dx, dy);
        break;

      case 'weight-drop':
        this.updateWeightDrop(time, dt, player, opponent, area, onHazard, onGlint);
        break;

      case 'recover':
        c.setMotion(false);
        // 빈틈에 붙어서 계속 두들기면 숨 고르기를 끊고 몸 둘레를 휩쓴다 (기절·패링 경직·조건부 후속타 대기 중에는 하지 않는다).
        if (this.moves && !this.chainPending && !this.followUpPending && opponent.alive && time >= this.parryStunUntil && !this.staggerStunned
          && this.tryPunish(time, dx, dy)) break;
        if (time < this.timer) break;
        if (c.sprite instanceof MonsterSprite) c.sprite.endSpecial();
        if (this.chainPending && opponent.alive) {
          // 연속 공격의 다음 타: 쉬는 동안 움직인 주인공 쪽을 다시 겨눈다.
          this.chainPending = false;
          this.beginWindup(time, dx, dy);
        } else if (this.followUpPending && opponent.alive && this.moves) {
          this.followUpPending = false;
          const fu = activeFollowUp(this.moves, this.phase);
          // 짧은 긴장 박자 뒤에도 주인공이 여전히 근처에 남아 있으면 조건부 마무리 휩쓸기, 빠졌으면 헛치지 않고 물러난다.
          if (fu && Math.hypot(dx, dy) <= fu.radius * 1.18) {
            this.followUpReadyAt = time + fu.cooldownMs;
            this.beginBossString(time, [fu.strike], dx, dy);
          } else {
            this.bossString = undefined;
            if (!this.beginFootwork(time)) this.state = 'chase';
          }
        } else {
          this.chainPending = false;
          this.followUpPending = false;
          this.bossString = undefined;
          // 보스는 곧장 다시 붙지 않고 거리를 잰 뒤 다음 공격을 고른다.
          if (!this.beginFootwork(time) || !opponent.alive) this.state = 'chase';
        }
        break;

      case 'footwork':
        // 진흙 속에 가라앉아 옮기는 동안에는 치지 않는다 (떠오른 뒤에 쫓으며 고른다).
        if (this.moves && opponent.alive && this.footwork?.move !== 'sink'
          && (this.tryPunish(time, dx, dy) || this.tryPressOn(time, dx, dy, area))) break;
        this.updateFootwork(time, dt, opponent, area);
        break;

      case 'volley': {
        // 웅크렸다가 겨눈 방향으로 부채꼴 산탄 (예고 앞 70% 구간까지 지연 추적 후 잠금)
        const elapsed = this.volleyStartedAt !== undefined ? time - this.volleyStartedAt : BOSS.shot.windupMs;
        if (elapsed <= BOSS.shot.windupMs * 0.7 && dt > 0 && opponent.alive) {
          const next = stepAimTracking(this.aim, dx, dy, dt, trackingTurnRate(this.kind));
          this.aim.x = next.x;
          this.aim.y = next.y;
          this.volleyDirs = fanDirections(this.aim.x, this.aim.y, BOSS.shot.count, BOSS.shot.spreadDeg);
          this.hazards?.showAim(c.x, c.y, this.volleyDirs, time, this.timer);
          if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(this.aim.x, this.aim.y);
        }
        if (!this.glintShown && this.timer - time <= BLOCK.bossGlintLeadMs) {
          this.glintShown = true;
          onGlint?.(this, c.x + this.aim.x * 36, c.y - Math.round((this.stats.height || 120) * 0.56), 'parry', BLOCK.bossGlintLeadMs);
        }
        c.setMotion(false, this.aim.x);
        if (time >= this.timer) {
          if (c.sprite instanceof MonsterSprite) c.sprite.showSpecial('volley-cast', 'volley-recover', BOSS_CAST_POSE_MS);
          this.hazards?.fire(c.x, c.y, this.volleyDirs);
          this.shotReadyAt = time + BOSS.shot.cooldownMs;
          this.volleyStartedAt = undefined;
          this.state = 'recover';
          this.timer = time + BOSS.shot.recoverMs;
        }
        break;
      }

      case 'veil': {
        // 범위를 그리며 몸을 떨다가 터뜨린다. 시전 중에는 자리를 고정해 바닥 범위와 판정이 어긋나지 않게 한다.
        c.knockback.set(0, 0);
        c.setMotion(false, dx);
        const shake = Math.sin(time / 30) * 3;
        c.sprite.setPosition(shake, 0);
        if (!this.glintShown && this.timer - time <= BLOCK.unblockableGlintLeadMs) {
          this.glintShown = true;
          // 부식의 장막은 바닥 범위 공격이라 패링·차지 패링 모두 불가(보라색 회피 전용 안광)
          onGlint?.(this, c.x, c.y - Math.round((this.stats.height || 100) * 0.65), 'dodge', BLOCK.unblockableGlintLeadMs);
        }
        if (time >= this.timer) {
          c.sprite.setPosition(0, 0);
          if (c.sprite instanceof MonsterSprite) c.sprite.showSpecial('veil-cast', 'veil-recover', BOSS_CAST_POSE_MS);
          this.hazards?.burstVeil(time);
          const distance = Math.hypot(dx, dy) || 1;
          onHazard?.(this, 'veil', insideEllipse(dx, dy, BOSS.veil.rx, BOSS.veil.ry), dx / distance, dy / distance);
          if (this.state !== 'veil') break;
          this.state = 'recover';
          this.timer = time + BOSS.veil.recoverMs;
        }
        break;
      }

      case 'roar': {
        c.setMotion(false, dx);
        const remaining = this.timer - time;
        if (c.sprite instanceof MonsterSprite) {
          c.sprite.setMovement(dx, dy);
          if (remaining <= 0) c.sprite.endSpecial();
          else c.sprite.showSpecial(remaining > BOSS.roarMs * 0.72 ? 'roar-windup'
            : remaining > BOSS.roarMs * 0.26 ? 'roar-cast' : 'roar-recover');
        }
        if (remaining <= 0) {
          this.state = 'retreat';
          this.retreatStartedAt = time;
        }
        break;
      }

      case 'retreat': {
        // 주인공을 바라본 채 뒤로 물러나 거리를 벌린 뒤 2페이즈를 시작한다.
        const distance = Math.hypot(dx, dy) || 1;
        // 곧장 뒤가 결계에 막히면 결계를 따라 비스듬히 미끄러지며 물러난다.
        const step = BOSS.retreatSpeed * dt;
        const blocked = !this.slideMove((-dx / distance) * step, (-dy / distance) * step, step, area);
        c.setMotion(!blocked, dx);
        if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
        if (retreatDone(distance, time - this.retreatStartedAt, blocked)) {
          c.setMotion(false, dx);
          this.phase = 2;
          this.state = 'chase';
        }
        break;
      }
    }
  }

  /**
   * 패링·불완전 막기에 당했을 때:
   * - 보스 연타 중 남은 타격이 있으면 바로 끊지 않고 짧은 박자(BOSS.parryChainGapMs)로 다음 돌진을 이어 간다('continueChain').
   * - 마지막 타까지 정밀 패링으로 받아내면 대경직('chainBreak')에 빠진다.
   */
  onParried(
    time: number,
    durationMs: number,
    dirX: number,
    dirY: number,
    push: number,
    perfect: boolean,
    pass?: 'straight',
  ): ParryBreakResult {
    const c = this.character;
    if (this.state === 'dead' || this.state === 'roar' || this.state === 'retreat' || this.state === 'veil' || this.state === 'dive' || this.state === 'garden' || this.state === 'lotus' || this.state === 'duel' || this.state === 'bear') {
      return { outcome: 'normalBreak', step: 1, total: 1 };
    }
    if (perfect) this.comboParries += 1;
    const hitIndex = Math.max(1, Math.min(this.chainTotal, this.chainTotal - this.chainLeft));
    const step = perfect ? this.comboParries : hitIndex;
    const total = Math.max(step, this.chainTotal);
    const outcome = bossParryOutcome(this.boss || this.comboWindups !== undefined, this.chainLeft, this.comboParries, perfect, this.chainTotal);
    const breakStun = this.elite ? BOSS.parryChainStunMs : ENEMY_COMBO.breakStunMs;

    // 정예·보스의 돌진은 패링·막기를 당해도 방향을 꺾지 않고 원래 가려던 자리까지 직진 통과한 뒤 경직한다.
    if (pass && this.chargingNow(time)) {
      this.strikeLanded = true;
      this.hazards?.clearAim();
      this.deferredParry = { outcome, stun: outcome === 'chainBreak' ? breakStun : durationMs, perfect };
      c.flash(outcome === 'chainBreak' ? 0xffe880 : perfect ? 0xbef0ff : 0xffb35a);
      return { outcome, step, total, passing: true };
    }

    if (outcome === 'continueChain') {
      // 보스 연타 유지: 튕겨 나갔다가 짧은 리듬 간격 뒤에 바로 다음 돌진으로 이어진다.
      this.hazards?.clearAim();
      this.cancelStrike();
      this.chainLeft = Math.max(0, this.chainLeft - 1);
      this.comboIndex++;
      this.chainPending = true;
      this.parryStunUntil = 0;
      this.staggerMark.setVisible(false);
      this.state = 'recover';
      this.timer = time + (this.boss ? BOSS.parryChainGapMs : ENEMY_COMBO.parryGapMs);
      this.triggerHitReaction(time, true);
      c.flash(perfect ? 0xbef0ff : 0xffb35a);
      c.knockback.set(dirX * push * 0.45, dirY * push * 0.45 * VERTICAL_SPEED_RATIO);
      return { outcome, step, total };
    }

    const stun = outcome === 'chainBreak' ? breakStun : durationMs;
    const pushScale = outcome === 'chainBreak' ? 1.45 : this.boss ? 0.7 : 1;
    if (stun <= 0) {
      // 일반 정밀 패링: 기절(스턴) 없이 현재 공격만 끊고 평소 회복으로 넘어간다.
      this.hazards?.clearAim();
      this.cancelStrike();
      this.chainLeft = 0;
      this.chainPending = false;
      this.followUpPending = false;
      this.bossString = undefined;
      this.comboParries = 0;
      this.parryStunUntil = 0;
      this.staggerMark.setVisible(false);
      this.state = 'recover';
      this.timer = time + this.stats.recoverMs;
      this.triggerHitReaction(time);
      c.flash(0xbef0ff);
      c.knockback.set(dirX * push * pushScale, dirY * push * pushScale * VERTICAL_SPEED_RATIO);
      return { outcome, step, total };
    }
    this.interrupt(time, stun);
    if (this.state === 'recover') {
      if (outcome === 'chainBreak') {
        this.parryStunUntil = time + stun;
        this.parryStunPerfect = true;
      } else {
        this.parryStunUntil = 0;
        this.staggerMark.setVisible(false);
      }
      this.triggerHitReaction(time);
      c.flash(outcome === 'chainBreak' ? 0xffe880 : perfect ? 0xbef0ff : 0xffb35a);
      c.knockback.set(dirX * push * pushScale, dirY * push * pushScale * VERTICAL_SPEED_RATIO);
    }
    return { outcome, step, total };
  }

  /** 차지 패링 파훼: 보스의 강공격이나 연타를 즉시 끊고 밀쳐낸다(대경직·기절 없음). 바닥에 깔리는 범위 공격은 받지 않는다. */
  onUnboundParried(time: number, durationMs: number, dirX: number, dirY: number, push: number): void {
    if (this.state === 'dead' || this.state === 'roar' || this.state === 'retreat') return;
    // 정원지기의 회복 시도는 공격이 아니라 끊기지 않는다(물기둥·물방울 비 같은 바닥 범위 공격도 차지 패링을 받지 않는다).
    if (this.garden?.skill === 'heal' || this.bear?.skill === 'roar' || this.lotus?.skill === 'rebloom') return;
    this.clearGarden(time);
    this.clearLotus(time);
    this.clearDuel();
    this.clearBear(time);
    const c = this.character;
    this.hazards?.clearAim();
    this.hazards?.cancelVeil();
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    this.followUpPending = false;
    this.bossString = undefined;
    this.comboParries = 0;
    this.state = 'recover';
    this.timer = time + (durationMs > 0 ? durationMs : this.stats.recoverMs);
    if (durationMs <= 0) this.staggerMark.setVisible(false);
    this.triggerHitReaction(time, true);
    c.flash(0xfff2a6);
    c.knockback.set(dirX * push * 1.65, dirY * push * 1.65 * VERTICAL_SPEED_RATIO);
  }

  /**
   * 공격 중인지: 예비 동작~일격~되돌림(windup), 산탄 웅크림(volley), 연타의 다음 타를 기다리는 짧은 틈.
   * 이때 칼에 맞아도 공격은 끊기지 않는다(패링·저스트 회피·차지 패링만 끊는다).
   */
  get midAttack(): boolean {
    return this.state === 'windup' || this.state === 'volley' || this.state === 'garden' || this.state === 'lotus' || this.state === 'duel' || this.state === 'bear'
      || this.state === 'mob-hop' || this.state === 'mob-tuck' || this.state === 'weight-drop'
      || (this.state === 'recover' && this.chainPending);
  }

  /** 샘물 달팽이가 껍질로 움츠린 동안 받는 피해를 줄인다 */
  get damageTakenScale(): number {
    return this.state === 'mob-tuck' ? SNAIL_SHELL.damageTakenScale : 1;
  }

  /** 바위 등딱지(4장): 정면에서 연달아 막히면 짧은 전방 지면 박치기로 반격한다 */
  onShellBlocked(time: number, dx: number, dy: number): boolean {
    if (this.kind !== 'rock-shell' || this.state === 'dead' || this.midAttack || this.isParryStunned(time)) return false;
    const res = recordCounterHit(this.shellCounter, time, ROCK_SHELL.windowMs, ROCK_SHELL.hitsToCounter, ROCK_SHELL.cooldownMs);
    this.shellCounter = res.state;
    if (!res.triggered) return false;
    this.cancelStrike();
    this.bossString = undefined;
    this.mobSpecialAttack = 'rock-counter';
    this.comboWindups = [ROCK_SHELL.windupMs];
    this.comboIndex = 0;
    this.chainTotal = 1;
    this.chainLeft = 0;
    this.comboParries = 0;
    this.chainPending = false;
    this.beginWindup(time, dx, dy);
    return true;
  }

  /** 샘물 달팽이의 미끄러운 물길 자국을 한 번 꺼낸다 */
  takeSnailTrail(): { x: number; y: number } | undefined {
    const t = this.snailTrail;
    this.snailTrail = undefined;
    return t;
  }

  /** 떠돌이 추의 중력장 착지 자리를 한 번 꺼낸다 */
  takeGravityDrop(): { x: number; y: number } | undefined {
    const g = this.gravityDrop;
    this.gravityDrop = undefined;
    return g;
  }

  /**
   * 칼(또는 동료의 공격)에 맞아 움찔할지 정한다(공격 중이 아닌 보통 적만 부른다).
   * 연속으로 POISE.staggerHits번 움찔한 뒤에는 잠깐 버티며 움찔하지 않는다(combat/poise.ts).
   */
  takeHitStagger(time: number): boolean {
    const result = poiseHit(this.poise, time);
    this.poise = result.state;
    return result.stagger;
  }

  /** 지금 버티는 중인지 (맞아도 움찔하지 않는다) */
  poiseArmored(time: number): boolean {
    return poiseArmored(this.poise, time);
  }

  /** 움찔하지 않고 맞았을 때: 슬라임만 탄성 찌그러짐, 나머지는 단단한 수평 진동으로 충격을 표현한다. */
  flinchlessHit(time: number): void {
    if (this.state === 'windup' || this.state === 'volley' || this.state === 'roar' || this.state === 'dive' || this.state === 'garden' || this.state === 'lotus' || this.state === 'duel' || this.state === 'bear') return;
    this.triggerHitReaction(time);
  }

  /** 현재 패링 경직 상태인지 */
  isParryStunned(time: number): boolean {
    return this.state === 'recover' && time < this.parryStunUntil;
  }

  /** 파쇄 일격으로 등딱지를 깬다: until까지 정면에서 쳐도 막지 못한다. */
  breakShell(until: number): void {
    this.shellOpenUntil = Math.max(this.shellOpenUntil, until);
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.reactToShell(true);
  }

  /** 등딱지가 깨져 있는지 */
  shellOpen(time: number): boolean {
    return time < this.shellOpenUntil;
  }

  /** 정예·보스 노란색 게이지가 깨져 기절 중인지 */
  get staggerStunned(): boolean {
    return this.stagger !== undefined && isStaggerStunned(this.stagger);
  }

  /** 이번 기절에서 브레이크 일섬(처형 일격)을 아직 발동할 수 있는지 */
  get canBreakExecute(): boolean {
    return canBreakExecute(this.stagger);
  }

  /**
   * 브레이크 일섬(처형 일격)이 적중했을 때 이번 기절의 처형 기회만 소모한다.
   * 태세 게이지는 기절 중에 미리 채우지 않고, 기절에서 깨어날 때(stepStagger) 다시 가득 채운다.
   */
  consumeStaggerBreak(): boolean {
    if (!this.stagger) return false;
    return consumeBreakExecute(this.stagger);
  }

  /** 노란색 게이지가 15초 미피격 이후 회복 중인지 */
  get staggerRegenerating(): boolean {
    return this.stagger !== undefined && isStaggerRegenerating(this.stagger);
  }

  /** 정밀 패링이 모인 공격에 맞았을 때 노란색 게이지를 깎고, 0이 되면 기절시킨다. */
  applyStaggerDamage(time: number, absorbTier: number): StaggerHitResult {
    if (!this.stagger || this.state === 'dead') return { lost: 0, broke: false };
    const result = applyStaggerHit(this.stagger, absorbTier, {
      preventBreak: this.state === 'roar' || this.garden?.skill === 'heal' || this.bear?.skill === 'roar' || this.lotus?.skill === 'rebloom',
    });
    if (result.broke) this.triggerStaggerStun(time, STAGGER.stunMs);
    if (result.lost > 0 || result.broke) this.syncStaggerBar();
    return result;
  }

  /** 연속 패링 파훼 등 지정량만큼 노란색 게이지를 깎고, 0이 되면 기절시킨다. */
  applyStaggerAmount(time: number, amount: number): StaggerHitResult {
    if (!this.stagger || this.state === 'dead') return { lost: 0, broke: false };
    const result = applyStaggerAmount(this.stagger, amount, {
      preventBreak: this.state === 'roar' || this.garden?.skill === 'heal' || this.bear?.skill === 'roar' || this.lotus?.skill === 'rebloom',
    });
    if (result.broke) this.triggerStaggerStun(time, STAGGER.stunMs);
    if (result.lost > 0 || result.broke) this.syncStaggerBar();
    return result;
  }

  private triggerStaggerStun(time: number, durationMs: number): void {
    if (this.state === 'dead' || this.state === 'roar') return;
    const c = this.character;
    if (this.dive) {
      this.dive = undefined;
      this.diveMark?.clear();
      this.diveReadyAt = Math.max(this.diveReadyAt, time + SWAMP_MAW.dive.cooldownMs);
      if (c.sprite instanceof MonsterSprite) c.sprite.setSwampBurrowed(false);
      c.setConcealed(false);
    }
    this.clearBurrow(time);
    this.clearGarden(time);
    this.clearLotus(time);
    this.clearDuel();
    this.clearBear(time);
    this.hazards?.clearAim();
    this.hazards?.cancelVeil();
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    this.followUpPending = false;
    this.bossString = undefined;
    this.comboParries = 0;
    this.state = 'recover';
    this.timer = Math.max(this.timer, time + durationMs);
    this.parryStunUntil = Math.max(this.parryStunUntil, time + durationMs);
    this.parryStunPerfect = true;
    this.triggerHitReaction(time, true);
    c.flash(0xffe870);
  }

  private syncStaggerBar(): void {
    if (!this.stagger) return;
    this.character.setStagger(
      this.stagger.current,
      this.stagger.max,
      isStaggerStunned(this.stagger),
      staggerStunRatio(this.stagger),
    );
  }

  /** 맞으면 준비 동작이 끊기고 잠깐 멈칫한다. 이미 더 긴 패링 경직 중이거나 돌진 통과 경직 예약 중이면 덮어쓰지 않는다. */
  interrupt(time: number, durationMs: number = ENEMY.staggerMs): void {
    if (this.state === 'dead' || this.state === 'roar' || this.state === 'retreat' || this.state === 'veil' || this.state === 'dive' || this.state === 'garden' || this.state === 'lotus' || this.state === 'duel' || this.state === 'bear') return;
    if (this.deferredParry !== undefined) return;
    if (this.state === 'recover' && this.timer > time + durationMs) return;
    this.hazards?.clearAim();
    this.cancelStrike();
    // 패링·저스트 회피로 멈칫하면 이어 하려던 돌진도 끊긴다.
    this.chainLeft = 0;
    this.chainPending = false;
    this.followUpPending = false;
    this.bossString = undefined;
    this.character.sprite.setScale(1).setPosition(0, 0);
    this.state = 'recover';
    this.timer = time + durationMs;
  }

  /** 패링으로 경직된 동안 몸이 흔들리고 머리 위에 경직 표식이 회전한다. */
  private updateParryStun(time: number): void {
    const active = this.state === 'recover' && time < this.parryStunUntil && !this.untouchable;
    this.staggerMark.setVisible(active);
    if (!active) {
      if (this.parryStunUntil > 0) {
        this.parryStunUntil = 0;
        if (this.state !== 'veil') this.character.sprite.setPosition(0, 0);
      }
      return;
    }
    const c = this.character;
    const remain = Math.max(0, (this.parryStunUntil - time) / 1200);
    const wobble = Math.sin(time / 42) * (this.parryStunPerfect ? 3.2 : 1.8) * Math.min(1, remain + 0.25);
    c.sprite.setPosition(wobble, 0);
    const headY = c.y - (this.stats.height || 100) - 24;
    const g = this.staggerMark.clear().setDepth(c.y + 420);
    const color = this.parryStunPerfect ? 0xffe270 : 0xffa654;
    const orbit = time / 190;
    for (let i = 0; i < 3; i++) {
      const a = orbit + (i * Math.PI * 2) / 3;
      const sx = c.x + Math.cos(a) * 20;
      const sy = headY + Math.sin(a) * 6;
      const r = this.parryStunPerfect ? 5 : 3.5;
      g.fillStyle(color, 0.95).fillPoints([
        new Phaser.Math.Vector2(sx, sy - r),
        new Phaser.Math.Vector2(sx + r * 0.45, sy),
        new Phaser.Math.Vector2(sx, sy + r),
        new Phaser.Math.Vector2(sx - r * 0.45, sy),
      ], true);
    }
  }

  /** 칼에 맞았을 때: 그 자리에서 납작해졌다가 출렁이며 돌아온다 (게임 시계 기준). 패링 경직 중에는 점멸·도주하지 않는다. */
  onHit(time: number, area?: WalkArea, threat?: { x: number; y: number }): void {
    const stunned = this.isParryStunned(time) || this.deferredParry !== undefined;
    if (!stunned && this.kind === 'blink-fairy' && this.character.alive && area && threat
      && !this.blink && time - this.escapedAt >= FAIRY_BLINK.cooldownMs) {
      const c = this.character;
      const point = fogEscape(c, threat, (x, y) => area.hasClearPath(c.x, c.y, x, y)
        && [[0, 0], [-18, 0], [18, 0], [0, -12], [0, 12]].every(([dx, dy]) => area.contains(x + dx, y + dy)), FAIRY_BLINK);
      if (point && c.sprite instanceof MonsterSprite) {
        this.interrupt(time, FAIRY_BLINK.durationMs);
        this.escapedAt = time;
        this.blink = { ...point, start: time, moved: false };
        this.hitAt = undefined;
        c.knockback.set(0, 0);
        c.setMotion(false);
        c.sprite.showSpecial('blink-ready');
        return;
      }
    }
    if (!stunned && this.kind === 'fog-crow' && this.character.alive && area && threat && time - this.escapedAt >= FOG_CROW.cooldownMs) {
      const c = this.character;
      const point = fogEscape(c, threat, (x, y) => area.hasClearPath(c.x, c.y, x, y)
        && [[0, 0], [-18, 0], [18, 0], [0, -12], [0, 12]].every(([dx, dy]) => area.contains(x + dx, y + dy)));
      if (point && c.sprite instanceof MonsterSprite) {
        this.clearDecoy();
        this.decoy = { image: c.sprite.createAfterimage(c.x, c.y).setAlpha(0.48), born: time };
        this.escapedAt = time;
        this.interrupt(time, FOG_CROW.recoverMs);
        c.knockback.set(0, 0);
        c.placeAt(point.x, point.y);
        this.hitAt = undefined;
        return;
      }
    }
    // 샘물 달팽이(3장): 피격 시 껍질로 움츠려 방어한 뒤 짧은 박치기로 반격한다.
    if (!stunned && this.kind === 'spring-snail' && this.character.alive && !this.midAttack && time >= this.mobReadyAt) {
      this.mobReadyAt = time + SNAIL_SHELL.cooldownMs;
      this.cancelStrike();
      this.state = 'mob-tuck';
      this.mobTuckUntil = time + SNAIL_SHELL.tuckMs;
      this.character.knockback.set(0, 0);
      this.character.setMotion(false);
      this.character.sprite.setScale(1.14, 0.76).setPosition(0, 8);
      return;
    }
    // 눈더미 두더지(4장): 근접에서 연달아 맞으면 눈보라를 흩뿌리며 즉시 재잠복해 발밑 기습으로 전환한다.
    if (!stunned && this.kind === 'snow-mole' && this.character.alive && !this.burrow && this.state !== 'dive') {
      const res = recordCounterHit(this.molePressure, time, MOLE_ESCAPE.windowMs, MOLE_ESCAPE.hits, MOLE_ESCAPE.cooldownMs);
      this.molePressure = res.state;
      if (res.triggered) {
        this.cancelStrike();
        this.chainLeft = 0;
        this.chainPending = false;
        this.burrow = { phase: 'sink', at: time };
        this.state = 'dive';
        this.character.knockback.set(0, 0);
        this.bossImpactCue = 'skid';
        return;
      }
    }
    if (this.state === 'roar') return;
    this.triggerHitReaction(time);
  }

  private updateDecoy(time: number): void {
    if (!this.decoy) return;
    const age = (time - this.decoy.born) / FOG_CROW.decoyMs;
    if (age >= 1) this.clearDecoy();
    else this.decoy.image.setAlpha(0.48 * (1 - Math.max(0, age)));
  }

  private clearDecoy(): void {
    this.decoy?.image.destroy();
    this.decoy = undefined;
  }

  private updateBlink(time: number, area: WalkArea): boolean {
    const blink = this.blink!;
    const c = this.character;
    if (!(c.sprite instanceof MonsterSprite)) return false;
    const elapsed = time - blink.start;
    if (elapsed >= 280 && !blink.moved) {
      blink.moved = true;
      if (area.contains(blink.x, blink.y)) c.placeAt(blink.x, blink.y);
    }
    c.setConcealed(elapsed >= 200 && elapsed < 340);
    if (elapsed >= FAIRY_BLINK.durationMs) {
      this.blink = undefined;
      c.sprite.endSpecial();
      return false;
    }
    c.sprite.showSpecial(elapsed < 80 ? 'blink-ready' : elapsed < 200 ? 'blink-break'
      : elapsed < 340 ? 'blink-trace' : 'blink-return');
    return true;
  }

  /** 슬라임은 탄성 찌그러짐, 그 외 몬스터·보스는 날카로운 수평 진동으로 피격 반응을 시작한다. */
  private triggerHitReaction(time: number, resetPos = false): void {
    this.hitAt = time;
    if (this.kind === 'slime') {
      const { scaleX, scaleY } = hitSquash(0);
      this.character.sprite.setScale(scaleX, scaleY);
      if (resetPos) this.character.sprite.setPosition(0, 0);
    } else {
      const amp = this.boss ? 5.5 : 7.5;
      this.character.sprite.setScale(1, 1);
      if (resetPos) this.character.sprite.setPosition(hitJolt(0, this.boss ? 105 : 120, amp), 0);
      else this.character.sprite.setX(hitJolt(0, this.boss ? 105 : 120, amp));
    }
  }

  private updateHitSquash(time: number): void {
    if (this.hitAt === undefined || this.state === 'windup' || this.state === 'volley') return;
    if (this.kind === 'slime') {
      const { scaleX, scaleY } = hitSquash(time - this.hitAt);
      this.character.sprite.setScale(scaleX, scaleY);
      if (scaleX === 1 && scaleY === 1) this.hitAt = undefined;
      return;
    }
    const dur = this.boss ? 105 : 120;
    const elapsed = time - this.hitAt;
    if (elapsed >= dur) {
      if (!(this.state === 'recover' && time < this.parryStunUntil)) this.character.sprite.setX(0);
      this.hitAt = undefined;
      return;
    }
    if (!(this.state === 'recover' && time < this.parryStunUntil)) {
      this.character.sprite.setX(hitJolt(elapsed, dur, this.boss ? 5.5 : 7.5));
    }
  }

  /**
   * 중간 보스가 처음 나타났을 때: 곧바로 기술을 쓰지 않게 쉬는 시간을 준다.
   * home은 정원지기가 회복 시도 때 물러날 연못 가장자리.
   */
  startMidBoss(time: number, home?: { x: number; y: number }): void {
    this.diveReadyAt = time + SWAMP_MAW.dive.firstMs;
    this.gardenReadyAt = time + GARDENER.firstSkillMs;
    this.lotusReadyAt = time + LOTUS.firstSkillMs;
    this.duelReadyAt = time + BRAM_DUEL.firstSkillMs;
    this.bearReadyAt = time + FROST_MANE.firstSkillMs;
    this.cartReadyAt = time + FROST_MANE.cart.firstMs;
    this.gardenHome = home;
  }

  /** 정원지기가 지금 쓰는 기술 (그리기용) */
  get gardenCast(): Readonly<GardenCast> | undefined {
    return this.state === 'garden' ? this.garden : undefined;
  }

  /** 정원지기: 기술 하나를 시작한다(한 번에 하나: 하던 공격은 이미 끝났다). */
  private startGarden(time: number, skill: GardenSkill, dx: number, dy: number): void {
    const c = this.character;
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    const distance = Math.hypot(dx, dy) || 1;
    this.aim.x = dx / distance;
    this.aim.y = dy / distance;
    this.state = 'garden';
    this.glintShown = false;
    this.gardenLast = skill;
    this.stringsSinceSkill = 0;
    this.bossString = undefined;
    if (skill === 'heal') this.healUsed = true;
    this.garden = { skill, step: skill === 'heal' && this.gardenHome ? 'retreat' : skill === 'heal' ? 'channel' : 'cast', at: time };
    c.setMotion(false, dx);
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
  }

  /** 정원지기의 기술을 끝내고 숨을 고른다. 다음 기술은 skillEveryMs 뒤. */
  private endGarden(time: number, recoverMs: number): void {
    this.garden = undefined;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.gardenReadyAt = time + GARDENER.skillEveryMs;
    this.state = 'recover';
    this.timer = time + recoverMs;
  }

  /** 기술이 끊겼을 때 (기절·차지 패링): 기술을 지우고, 다음 기술까지 조금 쉰다. 상태는 부른 쪽이 정한다. */
  private clearGarden(time: number): void {
    if (!this.garden) return;
    this.garden = undefined;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.gardenReadyAt = Math.max(this.gardenReadyAt, time + GARDENER.skillEveryMs * 0.6);
  }

  /** 정원지기의 기술 진행 (게임 시계). 예고가 끝나면 씬에 범위 안이었는지 알린다(onHazard). */
  private updateGarden(time: number, dt: number, opponent: { x: number; y: number; alive: boolean }, area: WalkArea,
    onHazard?: HazardHandler, onGlint?: GlintHandler): void {
    const g = this.garden;
    const c = this.character;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    if (!g) {
      this.state = 'chase';
      return;
    }
    const elapsed = time - g.at;
    const dx = opponent.x - c.x, dy = opponent.y - c.y;
    const len = Math.hypot(dx, dy) || 1;
    c.setMotion(false, dx);
    switch (g.skill) {
      case 'rain': {
        const R = GARDENER.rain;
        if (g.step === 'cast') {
          sprite?.showPose('water-drop-rain', elapsed < R.castMs * 0.5 ? 0 : 1);
          if (elapsed >= R.castMs) {
            Object.assign(g, { step: 'telegraph', at: time, drops: rainDrops(opponent, Math.random), burstIndex: 0, lastDrop: undefined });
            onGlint?.(this, c.x, c.y - Math.round((this.stats.height || 110) * 0.7), 'dodge', Math.min(R.telegraphMs, BLOCK.unblockableGlintLeadMs));
          }
          return;
        }
        if (g.step === 'telegraph') {
          const drops = g.drops ?? [];
          let idx = g.burstIndex ?? 0;
          sprite?.showPose('water-drop-rain', idx > 0 ? 2 : 1);
          // 도미노 물방울 비: 0.18초 간격으로 톡-톡-톡-톡-톡 연쇄 낙하한다.
          while (idx < drops.length && elapsed >= R.telegraphMs + idx * R.staggerMs) {
            const drop = drops[idx]!;
            g.lastDrop = drop;
            g.burstIndex = idx + 1;
            const hit = opponent.alive && insideDrop(drop, opponent.x, opponent.y);
            this.lastStrikeAt = time;
            onHazard?.(this, 'rain', hit, dx / len, dy / len);
            idx++;
          }
          if (idx >= drops.length) Object.assign(g, { step: 'burst', at: time });
          return;
        }
        sprite?.showPose('water-drop-rain', elapsed < 220 ? 2 : 3);
        if (elapsed >= R.recoverMs) this.endGarden(time, 150);
        return;
      }
      case 'pillar': {
        const P = GARDENER.pillar;
        if (g.step === 'cast') {
          // 앞쪽 땅으로 물을 밀어 보낼 방향을 겨눈다(시전 동안만 따라 돌고, 예고가 시작되면 굳는다).
          if (dt > 0 && opponent.alive) {
            const next = stepAimTracking(this.aim, dx, dy, dt, trackingTurnRate(this.kind));
            this.aim.x = next.x;
            this.aim.y = next.y;
            sprite?.setMovement(this.aim.x, this.aim.y);
          }
          sprite?.showPose('water-pillar', 0);
          if (elapsed >= P.castMs) {
            Object.assign(g, { step: 'telegraph', at: time, center: pillarCenter(c, this.aim) });
            onGlint?.(this, c.x + this.aim.x * 36, c.y - Math.round((this.stats.height || 110) * 0.7), 'dodge', Math.min(P.telegraphMs, BLOCK.unblockableGlintLeadMs));
          }
          return;
        }
        if (g.step === 'telegraph') {
          sprite?.showPose('water-pillar', 1);
          const center = g.center!;
          // 바닥에 깔리는 범위 공격: 붉은 경고 없이 물빛 예고만 보이고, 회피나 범위 밖으로 빠져서만 피한다.
          if (elapsed < P.telegraphMs) return;
          Object.assign(g, { step: 'burst', at: time });
          const hit = opponent.alive && insidePillar(center, opponent.x, opponent.y);
          this.lastStrikeAt = time;
          onHazard?.(this, 'pillar', hit, dx / len, dy / len);
          return;
        }
        sprite?.showPose('water-pillar', elapsed < 260 ? 2 : 3);
        if (elapsed >= P.recoverMs) this.endGarden(time, 200);
        return;
      }
      case 'downpour': {
        const D = GARDENER.downpour;
        if (g.step === 'cast') {
          sprite?.showPose('rain-veil', elapsed < D.castMs * 0.5 ? 0 : 1);
          if (elapsed < D.castMs) return;
          Object.assign(g, { step: 'burst', at: time });
          this.downpourUntil = time + D.durationMs;
          this.downpourReadyAt = time + D.cooldownMs;
          onHazard?.(this, 'downpour', false, 0, 0);
          return;
        }
        sprite?.showPose('rain-veil', elapsed < 160 ? 2 : 3);
        if (elapsed >= D.recoverMs + 200) this.endGarden(time, 100);
        return;
      }
      case 'heal': {
        const H = GARDENER.heal;
        if (g.step === 'retreat') {
          const home = this.gardenHome!;
          const hx = home.x - c.x, hy = home.y - c.y;
          const distance = Math.hypot(hx, hy);
          // 연못 가장자리에 닿았거나(시간이 다 됐거나) 더 물러날 수 없으면 그 자리에서 물을 부른다.
          const step = distance > 0 ? Math.min(distance, H.retreatSpeed * dt) : 0;
          const next = step > 0 ? area.move(c.x, c.y, (hx / distance) * step, (hy / distance) * step, this.scratch) : c;
          if (gardenRetreatDone(elapsed, distance) || (dt > 0 && next.x === c.x && next.y === c.y)) {
            Object.assign(g, { step: 'channel', at: time });
            return;
          }
          c.placeAt(next.x, next.y);
          c.setMotion(true, hx);
          sprite?.setMovement(hx, hy);
          sprite?.endPose();
          return;
        }
        // 물을 부른다: 막아 둔 물길에서는 진흙과 물풀만 떨어지고, 연못 가장자리에서 물풀 덩굴이가 기어 올라온다(씬).
        if (!g.called) {
          g.called = true;
          onHazard?.(this, 'heal', false, 0, 0);
        }
        sprite?.setMovement(dx, dy);
        const t = elapsed / H.channelMs;
        sprite?.showPose('failed-heal', t < 0.3 ? 0 : t < 0.6 ? 1 : t < 0.85 ? 2 : 3);
        if (elapsed >= H.channelMs) this.endGarden(time, H.recoverMs);
        return;
      }
    }
  }

  /** 수련 어미가 지금 쓰는 기술 (그리기용) */
  get lotusCast(): Readonly<LotusCast> | undefined {
    return this.state === 'lotus' ? this.lotus : undefined;
  }

  growLotusBud(): void {
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.growLotusBud();
  }

  playLotusBloom(frame: 'bud-bloom' | 'bud-absorb' | 'rebloom-open', x: number, y: number, now: number): boolean {
    const art = this.lotusBlooms;
    if (!art || !this.character.alive) return false;
    const rebloom = frame === 'rebloom-open';
    art.play([frame], x, y, y + 3, now, rebloom ? 700 : 450, rebloom ? this.stats.height * 1.13 : 126, 0.5, 0.88);
    return true;
  }

  private drawLotusGather(time: number): void {
    const art = this.lotusGather;
    if (!art) return;
    const cast = this.lotusCast;
    if (cast?.skill !== 'rebloom' || cast.step !== 'sink' || !(cast.called ? cast.rebloomFueled : this.budsAlive > 0)) {
      art.setVisible(false);
      return;
    }
    const t = Phaser.Math.Clamp((time - cast.at) / LOTUS.rebloom.sinkMs, 0, 1);
    const { x, y } = this.character;
    art.setPosition(x, y).setDepth(y + 3).setScale(this.stats.height * (0.9 - 0.25 * t) / art.frame.width)
      .setAlpha(0.35 + 0.6 * t).setVisible(true);
  }

  /** 수련 어미: 기술 하나를 시작한다(한 번에 하나: 하던 연계는 이미 끝났다). */
  private startLotus(time: number, skill: LotusSkill, dx: number, dy: number): void {
    const c = this.character;
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    const distance = Math.hypot(dx, dy) || 1;
    this.aim.x = dx / distance;
    this.aim.y = dy / distance;
    this.state = 'lotus';
    this.glintShown = false;
    this.lotusLast = skill;
    this.stringsSinceSkill = 0;
    this.bossString = undefined;
    this.footwork = undefined;
    if (skill === 'rebloom') this.rebloomUsed = true;
    this.lotus = { skill, step: skill === 'rebloom' ? this.gardenHome ? 'retreat' : 'sink' : 'cast', at: time };
    c.setMotion(false, dx);
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
    if (skill === 'pollen') {
      this.volleyDirs = fanDirections(this.aim.x, this.aim.y, LOTUS.pollen.count, LOTUS.pollen.spreadDeg);
      this.hazards?.showAim(c.x, c.y, this.volleyDirs, time, time + LOTUS.pollen.windupMs);
    }
  }

  /** 수련 어미의 기술을 끝내고 숨을 고른다. 다음 기술은 skillEveryMs 뒤. */
  private endLotus(time: number, recoverMs: number): void {
    this.lotus = undefined;
    this.lotusGather?.setVisible(false);
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.lotusReadyAt = time + LOTUS.skillEveryMs;
    this.state = 'recover';
    this.timer = time + recoverMs;
  }

  /** 기술이 끊겼을 때 (기절·차지 패링): 기술을 지우고 다음 기술까지 조금 쉰다. 상태는 부른 쪽이 정한다. */
  private clearLotus(time: number): void {
    if (!this.lotus) return;
    this.lotus = undefined;
    this.lotusGather?.setVisible(false);
    this.hazards?.clearAim();
    this.hazards?.cancelVeil();
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.lotusReadyAt = Math.max(this.lotusReadyAt, time + LOTUS.skillEveryMs * 0.6);
  }

  /** 수련 어미의 기술 진행 (게임 시계). 기술이 터지는 때 씬에 알린다(onHazard). */
  private updateLotus(time: number, dt: number, opponent: { x: number; y: number; alive: boolean }, area: WalkArea,
    onHazard?: HazardHandler, onGlint?: GlintHandler): void {
    const g = this.lotus;
    const c = this.character;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    if (!g) {
      this.state = 'chase';
      return;
    }
    const elapsed = time - g.at;
    const dx = opponent.x - c.x, dy = opponent.y - c.y;
    const len = Math.hypot(dx, dy) || 1;
    const head = c.y - Math.round((this.stats.height || 110) * 0.7);
    c.setMotion(false, dx);
    switch (g.skill) {
      case 'buds': {
        const B = LOTUS.buds;
        if (g.step === 'cast') {
          sprite?.showPose('lotus-buds', elapsed < B.castMs * 0.5 ? 0 : 1);
          if (elapsed < B.castMs) return;
          Object.assign(g, { step: 'burst', at: time });
          onHazard?.(this, 'buds', false, 0, 0);
          return;
        }
        sprite?.showPose('lotus-buds', elapsed < 160 ? 2 : 3);
        if (elapsed >= B.recoverMs) this.endLotus(time, 150);
        return;
      }
      case 'pollen': {
        const P = LOTUS.pollen;
        if (g.step === 'cast') {
          sprite?.showPose('lotus-pollen', elapsed < P.windupMs * 0.5 ? 0 : 1);
          // 막을 수 있는 원거리 공격: 금빛 안광으로 패링을 알린다.
          if (!this.glintShown && P.windupMs - elapsed <= BLOCK.bossGlintLeadMs) {
            this.glintShown = true;
            onGlint?.(this, c.x, head, 'parry', Math.max(0, P.windupMs - elapsed));
          }
          if (elapsed < P.windupMs) return;
          Object.assign(g, { step: 'burst', at: time });
          this.lastStrikeAt = time;
          this.hazards?.fire(c.x, c.y, this.volleyDirs);
          return;
        }
        sprite?.showPose('lotus-pollen', elapsed < 200 ? 2 : 3);
        if (elapsed >= P.recoverMs) this.endLotus(time, 200);
        return;
      }
      case 'whirl': {
        const W = LOTUS.whirl;
        if (g.step === 'cast') {
          sprite?.showPose('lotus-whirl', 0);
          if (elapsed < W.castMs) return;
          Object.assign(g, { step: 'telegraph', at: time, center: { x: c.x, y: c.y } });
          this.hazards?.startVeil(c.x, c.y, time, W);
          onGlint?.(this, c.x, head, 'dodge', Math.min(W.telegraphMs, BLOCK.unblockableGlintLeadMs));
          return;
        }
        if (g.step === 'telegraph') {
          // 바닥에 깔리는 범위 공격: 꽃잎 빛만 번지고, 회피나 범위 밖으로 빠져서만 피한다.
          sprite?.showPose('lotus-whirl', 1);
          if (elapsed < W.telegraphMs) return;
          Object.assign(g, { step: 'burst', at: time });
          const hit = opponent.alive && insideWhirl(g.center!, opponent.x, opponent.y);
          this.lastStrikeAt = time;
          this.hazards?.burstVeil(time);
          onHazard?.(this, 'whirl', hit, dx / len, dy / len);
          return;
        }
        sprite?.showPose('lotus-whirl', elapsed < 260 ? 2 : 3);
        if (elapsed >= W.recoverMs) this.endLotus(time, 200);
        return;
      }
      case 'rebloom': {
        const R = LOTUS.rebloom;
        if (g.step === 'retreat') {
          const home = this.gardenHome!;
          const hx = home.x - c.x, hy = home.y - c.y;
          const distance = Math.hypot(hx, hy);
          const step = distance > 0 ? Math.min(distance, R.retreatSpeed * dt) : 0;
          const next = step > 0 ? area.move(c.x, c.y, (hx / distance) * step, (hy / distance) * step, this.scratch) : c;
          if (rebloomRetreatDone(elapsed, distance) || (dt > 0 && next.x === c.x && next.y === c.y)) {
            Object.assign(g, { step: 'sink', at: time });
            return;
          }
          c.placeAt(next.x, next.y);
          c.setMotion(true, hx);
          sprite?.setMovement(hx, hy);
          sprite?.endPose();
          return;
        }
        // 물에 가라앉아 살아 있는 봉오리를 거둔다(싸움이 봉오리 수만큼 체력을 되찾게 한다).
        if (!g.called) {
          g.called = true;
          onHazard?.(this, 'rebloom', false, 0, 0);
        }
        sprite?.setMovement(dx, dy);
        const t = elapsed / R.sinkMs;
        sprite?.showPose('lotus-rebloom', t < 0.18 ? 0 : t < 0.82 ? 1 : 2);
        if (elapsed >= R.sinkMs) {
          if (g.rebloomFueled) this.playLotusBloom('rebloom-open', c.x, c.y, time);
          this.endLotus(time, R.recoverMs);
        }
        return;
      }
    }
  }

  /** 거듭 피어나기로 되찾은 체력을 채운다 (싸움이 부른다). 최대 체력을 넘지 않는다. */
  regainHp(amount: number): void {
    const c = this.character;
    if (!c.alive || amount <= 0) return;
    if (this.lotus?.skill === 'rebloom') this.lotus.rebloomFueled = true;
    c.hp = Math.min(c.maxHp, c.hp + amount);
    // 최대 체력은 그대로 두고 체력 막대만 다시 그린다.
    c.setMaxHp(c.maxHp, false);
    this.pressureHp = c.hp;
  }

  /** 물풀 덩굴이가 덮친 뒤 떨어진 자리를 한 번 가져간다 (씬이 작은 물웅덩이를 남긴다). */
  takeLanding(): { x: number; y: number } | undefined {
    const landing = this.landing;
    this.landing = undefined;
    return landing;
  }

  // ---------------------------------------------------------------- 브람 (4장 오해의 결투, combat/bramDuel.ts)

  /**
   * 브람의 칼에 시온의 칼이 닿았다 (장면이 피해를 주기 전에 묻는다). 받아치기 자세로 앞쪽 칼을 막았으면 true
   * (막은 순간 곧바로 되받아 벤다). 아니면 정면 연타를 센다(세 번이면 흘려 넘기기). piercing: 저스트 회피 반격·흡수한 기운을 푸는 칼.
   */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean {
    if (this.midBoss !== 'bram-duel' || this.state === 'dead') return false;
    const c = this.character;
    const dx = heroX - c.x, dy = heroY - c.y;
    const duel = this.duel;
    if (this.state === 'duel' && duel?.skill === 'counter' && duel.step === 'stance' && !duel.caught
      && counterCatches(true, this.aim, dx, dy, piercing)) {
      duel.caught = true;
      this.duelFx?.bladeCaught(c.x, c.y, this.stats.height, this.aim, time);
      c.flash(0xfff4c8);
      return true;
    }
    this.frontal = frontalHit(this.frontal, time, withinArc(this.facing, dx, dy, BRAM_DUEL.sidestep.frontHalfDeg));
    return false;
  }

  /** 기술 사이: 쉴 틈이 끝났으면 다음 기술, 아니면 시온 둘레를 옆으로 돈다(정면에서 멈춰 서 있지 않는다). */
  private duelChase(time: number, dt: number, opponent: { x: number; y: number; alive: boolean }, area: WalkArea, dx: number, dy: number): void {
    const c = this.character;
    if (this.duelBusy) {
      // 방금 기술 하나가 끝났다: 다음 기술까지 짧은 틈 (2페이즈는 더 짧다)
      this.duelBusy = false;
      this.duelReadyAt = Math.max(this.duelReadyAt, time + skillGap(this.phase));
    }
    const choice = nextBramSkill({ phase: this.phase, distance: Math.hypot(dx, dy), now: time, readyAt: this.duelReadyAt,
      frontal: this.frontal, index: this.duelIndex });
    if (choice) {
      this.duelIndex = choice.next;
      this.frontal = NO_FRONTAL_HITS;
      this.startDuelSkill(time, choice.skill, dx, dy);
      return;
    }
    if (time - this.duelSideAt >= BRAM_DUEL.footwork.switchMs) {
      this.duelSide = this.duelSide === 1 ? -1 : 1;
      this.duelSideAt = time;
    }
    const goal = flankGoal(c, opponent, this.duelSide);
    const step = this.stats.speed * BRAM_DUEL.footwork.speedScale[this.phase - 1] * this.speedScale(time) * dt;
    if (!this.stepToward(goal.x, goal.y, step, area, opponent) && Math.hypot(goal.x - c.x, goal.y - c.y) >= 6) {
      // 벽이나 결계에 막히면 반대쪽으로 돈다.
      this.duelSide = this.duelSide === 1 ? -1 : 1;
      this.duelSideAt = time;
    }
    // 옆으로 돌면서도 몸은 시온을 본다.
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
  }

  /** 기술 하나를 시작한다 (한 번에 하나: 하던 공격은 이미 끝났다). */
  private startDuelSkill(time: number, skill: BramSkill, dx: number, dy: number): void {
    const c = this.character;
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    this.duelBusy = true;
    const distance = Math.hypot(dx, dy) || 1;
    this.aim.x = dx / distance;
    this.aim.y = dy / distance;
    if (skill === 'wide') {
      this.duelScale = BRAM_DUEL.wide.damageScale;
      this.startDuelAttack(time, wideWindups(this.phase), dx, dy);
      return;
    }
    if (skill === 'grab') {
      this.duelScale = BRAM_DUEL.grab.damageScale;
      this.duelGrab = true;
      this.duelGrabDistance = grabDistance(distance);
      this.startDuelAttack(time, [tempo(BRAM_DUEL.grab.windupMs, this.phase)], dx, dy);
      return;
    }
    this.state = 'duel';
    this.glintShown = false;
    this.duel = { skill, step: skill === 'counter' ? 'stance' : skill === 'sidestep' ? 'step' : 'windup', at: time,
      side: this.duelSide, done: 0, ...(skill === 'sidestep' ? { dir: sidestepVector(c, { x: c.x + dx, y: c.y + dy }, this.duelSide) } : {}) };
    c.setMotion(false, dx);
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
  }

  /** 보통 공격(windup 상태)으로 친다: 넓게 베기는 연타 묶음처럼 타마다 패링할 수 있다. */
  private startDuelAttack(time: number, windups: readonly number[], dx: number, dy: number): void {
    this.duel = undefined;
    this.comboWindups = windups;
    this.comboIndex = 0;
    this.chainTotal = windups.length;
    this.chainLeft = windups.length - 1;
    this.comboParries = 0;
    this.beginWindup(time, dx, dy);
  }

  /** 받아치기 자세·흘려 넘기기 옆걸음·어깨 밀치기 (게임 시계) */
  private updateDuel(time: number, dt: number, opponent: { x: number; y: number; alive: boolean }, area: WalkArea,
    onHazard?: HazardHandler, onGlint?: GlintHandler): void {
    const d = this.duel;
    const c = this.character;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    if (!d) {
      this.state = 'chase';
      return;
    }
    const elapsed = time - d.at;
    const dx = opponent.x - c.x, dy = opponent.y - c.y;
    const height = this.stats.height || 150;
    const track = (): void => {
      if (dt <= 0 || !opponent.alive) return;
      const next = stepAimTracking(this.aim, dx, dy, dt, trackingTurnRate(this.kind));
      this.aim.x = next.x;
      this.aim.y = next.y;
      sprite?.setMovement(this.aim.x, this.aim.y);
    };
    switch (d.skill) {
      case 'counter': {
        const C = BRAM_DUEL.counter;
        c.setMotion(false, dx);
        track();
        // 받아치기 대기 자세는 아직 공격이 아니므로 패링 안광을 띄우지 않는다(BramDuelFx 자세로 표시, 반격 시 별도 안광).
        if (d.caught) {
          // 앞에서 친 칼을 막았다: 곧바로 되받아 벤다(이 한 칼은 패링할 수 있다).
          this.duelScale = C.damageScale;
          this.startDuelAttack(time, [tempo(C.riposteWindupMs, this.phase)], dx, dy);
          return;
        }
        if (elapsed >= tempo(C.stanceMs, this.phase)) this.endDuel(time, C.recoverMs);
        return;
      }
      case 'sidestep': {
        const S = BRAM_DUEL.sidestep;
        const t = Math.min(1, elapsed / S.stepMs);
        const eased = 1 - (1 - t) ** 2;
        const dir = d.dir ?? { x: 0, y: 1 };
        const step = (eased - d.done) * S.distance;
        if (step > 0) {
          const next = area.move(c.x, c.y, dir.x * step, dir.y * step * VERTICAL_SPEED_RATIO, this.scratch);
          c.placeAt(next.x, next.y);
          d.done = eased;
        }
        c.setMotion(true, dx);
        sprite?.setMovement(dx, dy);
        if (elapsed >= S.stepMs * 0.4) this.spawnGhost(time);
        if (t >= 1) {
          // 옆구리로 들어섰다: 한 칼 (패링할 수 있다)
          this.duelScale = S.damageScale;
          this.startDuelAttack(time, [tempo(S.cutWindupMs, this.phase)], opponent.x - c.x, opponent.y - c.y);
        }
        return;
      }
      case 'shove': {
        const S = BRAM_DUEL.shove;
        if (d.step === 'windup') {
          const windup = tempo(S.windupMs, this.phase);
          const glintAt = Math.max(0, windup - BLOCK.unblockableGlintLeadMs);
          c.setMotion(false, dx);
          if (elapsed <= Math.min(windup * 0.6, Math.max(windup * 0.25, glintAt))) track();
          // 막을 수 없는 회피 전용 기술: 보라색 회피 전용 안광
          if (!this.glintShown && elapsed >= glintAt) {
            this.glintShown = true;
            onGlint?.(this, c.x + this.aim.x * 30, c.y - height * 0.6, 'dodge', Math.min(windup, BLOCK.unblockableGlintLeadMs));
          }
          if (elapsed >= windup) {
            Object.assign(d, { step: 'strike', at: time, done: 0 });
            this.swingCue = true;
            c.flash(0xffffff);
          }
          return;
        }
        const t = Math.min(1, elapsed / S.strikeMs);
        const eased = t * t;
        const step = (eased - d.done) * S.distance;
        if (step > 0) {
          // 몸이 겹치기 직전에 멈춘다(밀쳐 내는 범위가 그 앞으로 닿는다).
          const keep = opponent.alive ? spacingStepScale(c, this.aim.x * step, this.aim.y * step, [opponent]) : 1;
          const next = area.move(c.x, c.y, this.aim.x * step * keep, this.aim.y * step * keep, this.scratch);
          c.placeAt(next.x, next.y);
          d.done = eased;
        }
        c.setMotion(true, this.aim.x);
        this.spawnGhost(time);
        if (!d.landed && opponent.alive && shoveReaches(c, this.aim, opponent.x, opponent.y)) {
          d.landed = true;
          this.lastStrikeAt = time;
          onHazard?.(this, 'shove', true, this.aim.x, this.aim.y);
          if (this.state !== 'duel') return;
        }
        if (t >= 1) {
          // 2페이즈 브람: 어깨 밀치기 직후 시온이 여전히 가까우면 반 박자 뒤 회전 넓은 베기 1타로 연계(회피 → 즉시 패링!)
          if (this.phase === 2 && opponent.alive && Math.hypot(opponent.x - c.x, opponent.y - c.y) <= 235) {
            this.duelScale = 1.05;
            this.startDuelAttack(time, [tempo(520, this.phase)], opponent.x - c.x, opponent.y - c.y);
            return;
          }
          this.endDuel(time, tempo(S.recoverMs, this.phase));
        }
        return;
      }
    }
  }

  /** 앞 단계 기술을 끝내고 숨을 고른다 (다음 기술까지의 틈은 duelChase가 잰다). */
  private endDuel(time: number, recoverMs: number): void {
    this.duel = undefined;
    this.duelFx?.clear();
    this.state = 'recover';
    this.timer = time + recoverMs;
  }

  /** 기술이 끊겼을 때 (기절·차지 패링·쓰러짐) */
  private clearDuel(): void {
    this.duel = undefined;
    this.duelGrab = false;
    this.duelFx?.clear();
    this.duelFx?.cancelCatch();
  }

  /** 브람의 공격 자세와 검기 (combat/BramDuelFx.ts). 연계로 싸우는 루안의 칼빛은 drawStrikeFx가 그린다. */
  private drawDuelFx(time: number): void {
    const fx = this.duelFx;
    if (!fx || this.moves) return;
    fx.updateCatch(time);
    const c = this.character;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    const height = this.stats.height || 150;
    const duel = this.state === 'duel' ? this.duel : undefined;
    if (duel?.skill === 'counter') {
      sprite?.showPose('bram-defense', duel.caught ? 2 : 0);
      fx.stance(c.x, c.y, height, this.aim, time, !!duel.caught);
      return;
    }
    if (duel?.skill === 'shove') {
      const windup = tempo(BRAM_DUEL.shove.windupMs, this.phase);
      sprite?.showPose('bram-shove', duel.step === 'strike' ? 2 : time - duel.at < windup / 2 ? 0 : 1);
      const rushing = duel.step === 'strike';
      const duration = rushing ? BRAM_DUEL.shove.strikeMs : windup;
      fx.shove(c.x, c.y, height, this.aim, Math.min(1, (time - duel.at) / duration), rushing);
      return;
    }
    sprite?.endPose();
    if (this.state === 'windup' && this.attackStartedAt !== undefined) {
      const after = time - this.attackStartedAt - this.windupMs;
      if (after >= 0) {
        const reach = meleeLungeConfig(this.kind).reachForward + 70;
        fx.slash(c.x, c.y, height, this.aim, after / (this.strikeMs + this.stats.returnMs), this.comboIndex % 2 === 0 ? 1 : -1, reach);
        return;
      }
    }
    fx.clear();
  }

  // ---------------------------------------------------------------- 사건이 몸을 움직이는 적 (4장 메인 3 하겔, encounters/HagelTrial.ts)

  /** 칼이 닿을 때의 규칙을 정한다 (막힘 알림 등). 이 적의 스스로 움직이는 상태 기계는 돌지 않는다(update가 건너뛴다). */
  setContactRule(rule: ContactRule | undefined): void {
    this.contactRule = rule;
  }

  showDuelDeflect(): void {
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.showDuelDeflect();
  }

  /** 지금 바라보는 방향 */
  get facing(): { x: number; y: number } {
    const { sprite } = this.character;
    return sprite instanceof MonsterSprite ? sprite.facingVector() : this.aim;
  }

  /** 칼이 닿았다: 규칙이 있으면 그 결과 (undefined면 보통처럼 맞는다). `piercing`은 막기를 꿰뚫는 칼 */
  scriptedContact(heroX: number, heroY: number, piercing: boolean): ContactResult | undefined {
    return this.contactRule?.({ x: heroX, y: heroY }, piercing);
  }

  /** 싸움이 정한 자리에 세우고 그쪽을 보게 하고, 걷기·서기 그림을 게임 시계로 넘긴다 */
  script(at: { x: number; y: number }, facing: { x: number; y: number }, walking: boolean, dtMs: number, pose?: { name: string; index: number }): void {
    const c = this.character;
    c.setPosition(at.x, at.y);
    c.setDepth(at.y);
    c.setMotion(walking, facing.x);
    const sprite = c.sprite;
    if (!(sprite instanceof MonsterSprite)) return;
    sprite.snapFacing(facing.x, facing.y);
    if (pose) sprite.showPose(pose.name, pose.index);
    else sprite.endPose();
    sprite.advance(dtMs);
  }

  // ---------------------------------------------------------------- 서리갈기 곰 (4장 메인 1 단계 6, combat/frostMane.ts)

  /** 곰이 냄새를 맡고 달려들 식량 수레 자리 (싸움이 정한다) */
  setCartGoal(at: { x: number; y: number } | undefined): void {
    this.cartGoal = at ? { ...at } : undefined;
  }

  /** 곰이 지금 쓰는 기술 (그리기·시험용) */
  get bearCast(): Readonly<BearCast> | undefined {
    return this.state === 'bear' ? this.bear : undefined;
  }

  /** 곰: 기술 하나를 시작한다(한 번에 하나: 하던 공격은 이미 끝났다). */
  private startBear(time: number, skill: BearSkill, dx: number, dy: number): void {
    const c = this.character;
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    this.state = 'bear';
    this.glintShown = false;
    this.stringsSinceSkill = 0;
    if (skill === 'roar') this.roared = true;
    let aimX = dx, aimY = dy;
    if (skill === 'cart' && this.cartGoal) {
      aimX = this.cartGoal.x - c.x;
      aimY = this.cartGoal.y - c.y;
      this.cartReadyAt = time + FROST_MANE.cart.cooldownMs;
    }
    const distance = Math.hypot(aimX, aimY) || 1;
    this.aim.x = aimX / distance;
    this.aim.y = aimY / distance;
    this.bear = { skill, step: skill === 'slam' ? 'cast' : skill === 'cart' ? 'windup' : 'roar', at: time };
    c.setMotion(false, aimX);
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(aimX, aimY);
  }

  /** 곰의 기술 진행 (게임 시계). 내려찍기의 hit는 주인공(player) 기준이다(동료는 싸움이 따로 본다). */
  private updateBear(time: number, dt: number, player: Character, opponent: { x: number; y: number; alive: boolean }, area: WalkArea,
    onStrike: (enemy: Enemy, hit?: EnemyHit) => boolean | void, onHazard?: HazardHandler, onGlint?: GlintHandler): void {
    const b = this.bear;
    const c = this.character;
    if (!b) {
      this.state = 'chase';
      return;
    }
    const elapsed = time - b.at;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    const height = this.stats.height || 200;
    switch (b.skill) {
      case 'slam': {
        const S = FROST_MANE.slam;
        c.setMotion(false, this.aim.x);
        if (b.step === 'cast') {
          sprite?.showPose('bear-slam', elapsed < S.castMs / 2 ? 0 : 1);
          // 앞발을 드는 동안만 상대 쪽으로 몸을 돌린다. 땅이 갈라지기 시작하면 굳는다.
          if (dt > 0 && opponent.alive) {
            const next = stepAimTracking(this.aim, opponent.x - c.x, opponent.y - c.y, dt, trackingTurnRate(this.kind));
            this.aim.x = next.x;
            this.aim.y = next.y;
            if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(this.aim.x, this.aim.y);
          }
          if (elapsed >= S.castMs) Object.assign(b, { step: 'telegraph', at: time, center: slamCenter(c, this.aim) });
          return;
        }
        if (b.step === 'telegraph') {
          sprite?.showPose('bear-slam', 1);
          const center = b.center!;
          if (!this.glintShown && elapsed >= Math.max(0, S.telegraphMs - BLOCK.unblockableGlintLeadMs)) {
            this.glintShown = true;
            // 내려찍기는 바닥 범위 공격이라 패링·차지 패링 불가(보라색 회피 전용 안광)
            onGlint?.(this, c.x + this.aim.x * 40, c.y - height * 0.8, 'dodge', BLOCK.unblockableGlintLeadMs);
          }
          if (elapsed < S.telegraphMs) return;
          Object.assign(b, { step: 'burst', at: time });
          sprite?.showPose('bear-slam', 2);
          this.lastStrikeAt = time;
          this.swingCue = true;
          c.flash(0xffffff);
          const hit = player.alive && insideSlam(center, player.x, player.y);
          const len = Math.hypot(player.x - center.x, player.y - center.y) || 1;
          onHazard?.(this, 'slam', hit, (player.x - center.x) / len, (player.y - center.y) / len);
          return;
        }
        // 2중 서리 도넛 파동: 안쪽 원이 터진 뒤 outerDelayMs(0.46초) 후 바깥 도넛 고리가 터진다 (안쪽은 안전 지대!)
        if (!b.outerFired && elapsed >= S.outerDelayMs && b.center) {
          b.outerFired = true;
          this.lastStrikeAt = time;
          this.swingCue = true;
          const hit = player.alive && insideSlamOuterRing(b.center, player.x, player.y);
          const len = Math.hypot(player.x - b.center.x, player.y - b.center.y) || 1;
          onHazard?.(this, 'slam', hit, (player.x - b.center.x) / len, (player.y - b.center.y) / len);
        }
        sprite?.showPose('bear-slam', elapsed < (S.outerDelayMs + 180) ? 2 : 3);
        if (elapsed >= Math.max(S.recoverMs, S.outerDelayMs + 340)) this.endBear(time, 160);
        return;
      }
      case 'cart': {
        const C = FROST_MANE.cart;
        if (b.step === 'windup') {
          c.setMotion(false, this.aim.x);
          sprite?.showPose('bear-charge', elapsed < C.windupMs / 2 ? 0 : 1);
          if (!this.glintShown && elapsed >= Math.max(0, C.windupMs - BLOCK.bossGlintLeadMs)) {
            this.glintShown = true;
            onGlint?.(this, c.x + this.aim.x * 40, c.y - height * 0.55, 'parry', BLOCK.bossGlintLeadMs);
          }
          if (elapsed < C.windupMs) return;
          const goal = this.cartGoal ?? { x: c.x + this.aim.x * 400, y: c.y + this.aim.y * 400 };
          const stop = cartStop(c, goal);
          Object.assign(b, { step: 'run', at: time, from: { x: c.x, y: c.y }, stop, runMs: Math.max(1, cartRunMs(c, stop)), done: 0 });
          this.swingCue = true;
          c.flash(0xffffff);
          return;
        }
        if (b.step === 'run') {
          const from = b.from!, stop = b.stop!;
          const t = Math.min(1, elapsed / b.runMs!);
          const prev = { x: c.x, y: c.y };
          const step = t - (b.done ?? 0);
          if (step > 0) {
            const next = area.move(c.x, c.y, (stop.x - from.x) * step, (stop.y - from.y) * step, this.scratch);
            c.placeAt(next.x, next.y);
            b.done = t;
          }
          c.setMotion(true, this.aim.x);
          if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(this.aim.x, this.aim.y);
          sprite?.showPose('bear-charge', Math.floor(elapsed / 100) % 2 + 2);
          this.spawnGhost(time);
          // 앞을 막아선 사람(주인공·브람)에게 닿으면 멈춘다: 맞든 패링하든 수레는 지켜진다.
          // onStrike가 주인공과 곁의 아군(호통이 꺼진 손님 브람 포함)을 모두 확인한다.
          const hit: EnemyHit = { fromX: prev.x, fromY: prev.y, toX: c.x, toY: c.y, radiusX: C.rx, radiusY: C.ry,
            dx: this.aim.x, dy: this.aim.y, damageScale: C.damageScale, melee: true };
          this.lastStrikeAt = time;
          if (onStrike(this, hit) === true) {
            if (this.state === 'bear' && this.bear === b) this.endBear(time, C.blockedRecoverMs);
            return;
          }
          // 벽에 막혔거나 다 달렸으면: 수레 앞에 닿았으면 먹는다.
          const stuck = step > 0 && Math.hypot(c.x - prev.x, c.y - prev.y) < 0.5;
          if (t >= 1 || stuck) {
            const goal = this.cartGoal;
            if (goal && Math.hypot(goal.x - c.x, goal.y - c.y) <= C.stopShort + 60) {
              Object.assign(b, { step: 'eat', at: time });
              onHazard?.(this, 'feast', false, this.aim.x, this.aim.y);
            } else this.endBear(time, 400);
          }
          return;
        }
        // 수레를 먹는다 (맞아도 멈추지 않는다)
        c.setMotion(false, this.aim.x);
        sprite?.showPose('bear-charge', 3);
        if (elapsed >= C.eatMs) this.endBear(time, 200);
        return;
      }
      case 'roar': {
        const R = FROST_MANE.roar;
        c.setMotion(false, opponent.x - c.x);
        sprite?.showPose('bear-roar', Math.min(3, Math.floor(4 * elapsed / R.castMs)));
        if (!b.called && elapsed >= R.castMs * 0.4) {
          b.called = true;
          c.flash(0xdff3ff);
          onHazard?.(this, 'bear-roar', false, 0, 0);
        }
        if (elapsed >= R.castMs) this.endBear(time, 300);
        return;
      }
    }
  }

  /** 곰의 기술을 끝내고 숨을 고른다. 다음 기술은 skillEveryMs 뒤 (그 사이는 앞발로 할퀸다). */
  private endBear(time: number, recoverMs: number): void {
    this.bear = undefined;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.bearMark?.clear();
    this.bearGround?.setVisible(false);
    this.bearOuter?.setVisible(false);
    this.strikeFx?.clear();
    this.bearReadyAt = time + FROST_MANE.skillEveryMs;
    this.state = 'recover';
    this.timer = time + recoverMs;
  }

  /** 기술이 끊겼을 때 (기절·차지 패링): 기술을 지우고 다음 기술까지 조금 쉰다. 상태는 부른 쪽이 정한다. */
  private clearBear(time: number): void {
    if (!this.bear) return;
    this.bear = undefined;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.bearMark?.clear();
    this.bearGround?.setVisible(false);
    this.bearOuter?.setVisible(false);
    this.strikeFx?.clear();
    this.bearReadyAt = Math.max(this.bearReadyAt, time + FROST_MANE.skillEveryMs * 0.6);
  }

  /** 원화 위에 기존 공격 범위와 예고선을 표시한다. */
  private drawBearMark(time: number): void {
    const g = this.bearMark;
    const art = this.bearGround;
    if (!g || !art) return;
    g.clear();
    art.setVisible(false);
    const outer = this.bearOuter?.setVisible(false);
    const b = this.state === 'bear' ? this.bear : undefined;
    if (!b) return;
    const c = this.character;
    const blink = 0.5 + 0.5 * Math.sin(time / 60);
    if (b.skill === 'slam' && b.step === 'telegraph' && b.center) {
      const { rx, ry, telegraphMs } = FROST_MANE.slam;
      const t = Math.min(1, (time - b.at) / telegraphMs);
      const { x, y } = b.center;
      art.setTexture(BEAR_GROUND.slam).setRotation(0).setPosition(x, y)
        .setDisplaySize(rx * 2, ry * 2).setAlpha(.25 + .6 * t).setVisible(true);
      g.lineStyle(4, 0xffb04a, 0.5 + 0.5 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
      return;
    }
    if (b.skill === 'slam' && b.step === 'burst' && b.center) {
      const { rx, ry, outerDelayMs, outerInnerRx, outerInnerRy, outerRx, outerRy } = FROST_MANE.slam;
      const elapsed = time - b.at;
      const t = Math.min(1, elapsed / 320);
      art.setTexture(BEAR_GROUND.slam).setRotation(0).setPosition(b.center.x, b.center.y)
        .setDisplaySize(rx * 2, ry * 2).setAlpha(1 - t).setVisible(t < 1);
      if (t < 1) {
        g.lineStyle(6, 0xeaf6ff, 0.8 * (1 - t)).strokeEllipse(b.center.x, b.center.y, rx * 2 * (1 + 0.25 * t), ry * 2 * (1 + 0.25 * t));
      }
      // 2차 바깥 도넛 서리 파동 예고 및 폭발
      if (elapsed < outerDelayMs) {
        const ot = elapsed / outerDelayMs;
        outer?.setFrame(ot < 0.52 ? 'outer-warn' : 'outer-charge').setPosition(b.center.x, b.center.y)
          .setDisplaySize(outerRx * 2, outerRy * 2).setAlpha(0.30 + 0.55 * ot).setVisible(true);
        g.lineStyle(4, 0x9fe6ff, 0.45 + 0.45 * blink).strokeEllipse(b.center.x, b.center.y, outerRx * 2, outerRy * 2);
        g.lineStyle(2.5, 0xdff6ff, 0.35 + 0.4 * ot).strokeEllipse(b.center.x, b.center.y, outerInnerRx * 2, outerInnerRy * 2);
      } else {
        const bt = Math.min(1, (elapsed - outerDelayMs) / 280);
        if (outer && bt < 1) {
          outer.setFrame(BEAR_OUTER_BURST_FRAMES[Math.floor(bt * 4)]!).setPosition(b.center.x, b.center.y)
            .setDisplaySize(outerRx * 2 * (1 + 0.09 * bt), outerRy * 2 * (1 + 0.09 * bt))
            .setAlpha(1 - bt ** 1.5).setVisible(true);
        } else if (!outer) {
          g.lineStyle(12, 0xbfe8ff, 0.78 * (1 - bt)).strokeEllipse(b.center.x, b.center.y, (outerInnerRx + (outerRx - outerInnerRx) * (0.4 + 0.6 * bt)) * 2, (outerInnerRy + (outerRy - outerInnerRy) * (0.4 + 0.6 * bt)) * 2);
        }
        g.lineStyle(4, 0xffffff, 0.9 * (1 - bt)).strokeEllipse(b.center.x, b.center.y, outerRx * 2 * (1 + 0.1 * bt), outerRy * 2 * (1 + 0.1 * bt));
      }
      return;
    }
    if (b.skill === 'cart' && b.step === 'windup' && this.cartGoal) {
      const stop = cartStop(c, this.cartGoal);
      const t = Math.min(1, (time - b.at) / FROST_MANE.cart.windupMs);
      const nx = -this.aim.y, ny = this.aim.x;
      const w = FROST_MANE.cart.ry * 1.4;
      const dx = stop.x - c.x, dy = stop.y - c.y;
      const length = Math.hypot(dx, dy);
      if (length > 0) {
        art.setTexture(BEAR_GROUND.cart).setPosition(c.x + dx / 2, c.y + dy / 2)
          .setRotation(Math.atan2(dy, dx)).setDisplaySize(length, w * 2).setAlpha(.25 + .6 * t).setVisible(true);
      }
      g.fillStyle(0xff9a5a, 0.12 + 0.16 * t);
      g.beginPath();
      g.moveTo(c.x + nx * w, c.y + ny * w);
      g.lineTo(stop.x + nx * w, stop.y + ny * w);
      g.lineTo(stop.x - nx * w, stop.y - ny * w);
      g.lineTo(c.x - nx * w, c.y - ny * w);
      g.closePath();
      g.fillPath();
      g.lineStyle(3, 0xffb04a, 0.4 + 0.5 * blink);
      g.lineBetween(c.x, c.y, stop.x, stop.y);
    }
  }

  /** 잠근 방향으로 몸이 실제로 옮겨 가는 공격인지 (돌진류, 수로지기의 몸 굴리기) */
  private get charging(): boolean {
    // 연계 타(휩쓸기 포함)와 공중 중력 낙하를 쓰는 떠돌이 추는 지상 돌진을 하지 않는다.
    if (this.bossString || this.kind === 'drifting-weight') return false;
    return isCharger(this.kind) || (this.kind === 'channel-keeper' && this.keeperRoll) || this.duelGrab;
  }

  /** 이번 공격이 물대포인지 (진흙 아가리는 홀수 원거리 차례에 3갈래 진흙 파도를 쏜다) */
  private get jet(): SwampWaterJet | undefined {
    if (this.bossString) return undefined;
    if (this.midBoss === 'swamp-maw' && this.mawRangedCount % 2 === 1) return undefined;
    return this.waterJet;
  }

  /** 물방울·물대포·3갈래 진흙 파도를 쏘는 공격인지 */
  private get shooting(): boolean {
    return isWaterShooter(this.kind) || (this.kind === 'channel-keeper' && !this.keeperRoll)
      || (this.midBoss === 'swamp-maw' && !this.bossString && this.mawRangedCount % 2 === 1);
  }

  /** 돌진을 시작하는 거리 */
  private get chargeRange(): number {
    if (this.boss) return BOSS.chargeRange;
    if (this.kind === 'fog-crow') return 165;
    if (this.kind === 'channel-keeper') return CHANNEL_KEEPER.rollRange;
    if (this.kind === 'pondweed-creeper') return 200;
    return 250;
  }

  /** 근접 적이 주인공 옆에서 설 거리 */
  private get meleeStandOff(): number {
    if (this.midBoss === 'bram-duel') return BRAM_DUEL.footwork.standOff - 30;
    return this.midBoss === 'undying-gardener' ? GARDENER.whip.standOff : ENEMY.attackRangeX - 25;
  }

  /** 파고들기 진행 (한 번에 기술 하나: 파고드는 동안에는 물줄기를 쓰지 않는다). */
  private updateDive(time: number, dt: number, opponent: { x: number; y: number; alive: boolean }, area: WalkArea, onHazard?: HazardHandler, onGlint?: GlintHandler): void {
    const c = this.character;
    const dive = this.dive;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    if (!dive || !sprite) {
      this.state = 'chase';
      return;
    }
    c.setMotion(false);
    if (dive.phase === 'sink') {
      sprite.setSwampBurrowed(true);
      c.setConcealed(sprite.swampConcealed);
      // 가라앉는 그림이 끝나면(짧게) 헤엄친다.
      if (time - dive.at >= 480) this.dive = { phase: 'travel', at: time, chainsLeft: dive.chainsLeft };
      return;
    }
    if (dive.phase === 'travel') {
      const dx = opponent.x - c.x, dy = opponent.y - c.y;
      const distance = Math.hypot(dx, dy);
      const isSecond = dive.chainsLeft === 0 && this.phase === 2;
      if (travelDone(time - dive.at + (isSecond ? 550 : 0), distance)) {
        this.dive = { phase: 'mark', at: time, chainsLeft: dive.chainsLeft };
        onGlint?.(this, c.x, c.y - 36, 'dodge', Math.min(SWAMP_MAW.dive.telegraphMs, BLOCK.unblockableGlintLeadMs));
        return;
      }
      const step = Math.min(distance, SWAMP_MAW.dive.travelSpeed * dt);
      const next = area.move(c.x, c.y, (dx / distance) * step, (dy / distance) * step, this.scratch);
      if (next.x === c.x && next.y === c.y) {
        this.dive = { phase: 'mark', at: time, chainsLeft: dive.chainsLeft };
        onGlint?.(this, c.x, c.y - 36, 'dodge', Math.min(SWAMP_MAW.dive.telegraphMs, BLOCK.unblockableGlintLeadMs));
      }
      c.placeAt(next.x, next.y);
      return;
    }
    if (dive.phase === 'mark') {
      const telegraph = dive.chainsLeft === 0 && this.phase === 2 ? 880 : SWAMP_MAW.dive.telegraphMs;
      if (time - dive.at < telegraph) return;
      this.dive = { phase: 'rise', at: time, chainsLeft: dive.chainsLeft };
      sprite.setSwampBurrowed(false);
      c.setConcealed(false);
      const hit = opponent.alive && insideEmerge(c.x, c.y, opponent.x, opponent.y);
      const len = Math.hypot(opponent.x - c.x, opponent.y - c.y) || 1;
      this.lastStrikeAt = time;
      onHazard?.(this, 'emerge', hit, (opponent.x - c.x) / len, (opponent.y - c.y) / len);
      // 2페이즈: 튀어 오른 자리에 발을 붙잡는 진흙 웅덩이
      if (this.phase === 2) this.hazards?.addPool(c.x, c.y, SWAMP_MAW.mud.poolScale, time);
      return;
    }
    // rise: 2페이즈 2연속 솟구침이면 바로 한 번 더 진흙 속으로 잠겨 기습한다.
    if (sprite.setSwampBurrowed(false) && time - dive.at < (dive.chainsLeft ? 680 : 900)) return;
    if ((dive.chainsLeft ?? 0) > 0 && opponent.alive) {
      this.dive = { phase: 'sink', at: time, chainsLeft: (dive.chainsLeft ?? 1) - 1 };
      return;
    }
    this.dive = undefined;
    this.diveReadyAt = time + SWAMP_MAW.dive.cooldownMs;
    this.state = 'recover';
    this.timer = time + SWAMP_MAW.dive.recoverMs;
  }

  /** 눈더미 두더지의 파고들기 진행 (한 번에 기술 하나: 파고드는 동안에는 할퀴지 않는다). */
  private updateBurrow(time: number, dt: number, player: Character, opponent: { x: number; y: number; alive: boolean }, area: WalkArea, onHazard?: HazardHandler, onGlint?: GlintHandler): void {
    const c = this.character;
    const burrow = this.burrow!;
    const elapsed = time - burrow.at;
    const sprite = c.sprite instanceof MonsterSprite ? c.sprite : undefined;
    c.setMotion(false);
    if (burrow.phase === 'sink') {
      const t = Math.min(1, elapsed / SNOW_MOLE.sinkMs);
      sprite?.showPose('burrow', Math.min(3, Math.floor(t * 4)));
      if (t >= 1) {
        c.setConcealed(true);
        this.burrow = { phase: 'travel', at: time };
      }
      return;
    }
    if (burrow.phase === 'travel') {
      const dx = opponent.x - c.x, dy = opponent.y - c.y;
      const distance = Math.hypot(dx, dy);
      if (burrowArrived(elapsed, distance)) {
        this.burrow = { phase: 'mark', at: time };
        onGlint?.(this, c.x, c.y - 28, 'dodge', Math.min(SNOW_MOLE.telegraphMs, BLOCK.unblockableGlintLeadMs));
        return;
      }
      const step = Math.min(distance, SNOW_MOLE.travelSpeed * dt);
      const next = area.move(c.x, c.y, (dx / distance) * step, (dy / distance) * step, this.scratch);
      if (next.x === c.x && next.y === c.y) {
        this.burrow = { phase: 'mark', at: time };
        onGlint?.(this, c.x, c.y - 28, 'dodge', Math.min(SNOW_MOLE.telegraphMs, BLOCK.unblockableGlintLeadMs));
      }
      c.placeAt(next.x, next.y);
      return;
    }
    if (burrow.phase === 'mark') {
      if (elapsed < SNOW_MOLE.telegraphMs) return;
      this.burrow = { phase: 'rise', at: time };
      c.setConcealed(false);
      sprite?.showPose('emerge', 2);
      const hit = player.alive && insidePop(c.x, c.y, player.x, player.y);
      const len = Math.hypot(player.x - c.x, player.y - c.y) || 1;
      this.lastStrikeAt = time;
      onHazard?.(this, 'pop', hit, (player.x - c.x) / len, (player.y - c.y) / len);
      return;
    }
    // rise: 튀어나온 몸이 제 모양으로 돌아온 뒤 숨을 고른다.
    const t = Math.min(1, elapsed / SNOW_MOLE.riseMs);
    sprite?.showPose('emerge', t < .5 ? 2 : 3);
    if (t < 1) return;
    sprite?.endPose();
    this.burrow = undefined;
    this.burrowReadyAt = time + SNOW_MOLE.cooldownMs;
    this.state = 'recover';
    this.timer = time + SNOW_MOLE.recoverMs;
  }

  /** 파고들기를 멈춘다 (경직·죽음): 몸을 다시 보인다 */
  private clearBurrow(time: number): void {
    if (!this.burrow) return;
    this.burrow = undefined;
    this.burrowMark?.clear();
    this.burrowMound?.setVisible(false);
    this.burrowReadyAt = Math.max(this.burrowReadyAt, time + SNOW_MOLE.cooldownMs);
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.character.setConcealed(false);
  }

  /** 눈 밑을 기어 오는 눈더미와, 튀어나오기 전 부푸는 범위 예고 (게임 시계) */
  private drawBurrowMark(time: number): void {
    const g = this.burrowMark!;
    g.clear();
    const burrow = this.burrow;
    const mound = this.burrowMound?.setVisible(false);
    if (!burrow || this.state !== 'dive' || burrow.phase === 'rise' || burrow.phase === 'sink') return;
    const c = this.character;
    if (burrow.phase === 'travel') {
      const wobble = 1 + 0.06 * Math.sin(time / 70);
      mound?.setTexture(SNOW_MOLE_MOUND.travel).setPosition(c.x, c.y - 6).setDisplaySize(84 * wobble, 34).setVisible(true);
      return;
    }
    const t = Math.min(1, (time - burrow.at) / SNOW_MOLE.telegraphMs);
    mound?.setTexture(SNOW_MOLE_MOUND.mark).setPosition(c.x, c.y - 8).setDisplaySize(90 + t * 18, 47).setVisible(true);
    const blink = 0.5 + 0.5 * Math.sin(time / 55);
    const { rx, ry } = SNOW_MOLE;
    g.fillStyle(0xdfe9f2, 0.35).fillEllipse(c.x, c.y, rx * 2, ry * 2);
    g.fillStyle(0xffffff, 0.3 + 0.3 * t).fillEllipse(c.x, c.y, rx * 2 * t, ry * 2 * t);
    g.lineStyle(4, 0xffb04a, 0.5 + 0.5 * blink).strokeEllipse(c.x, c.y, rx * 2, ry * 2);
  }

  /** 진흙 속을 헤엄치는 물결과, 튀어 오르기 전 번지는 범위 예고 (게임 시계) */
  private drawDiveMark(time: number): void {
    const g = this.diveMark;
    if (!g) return;
    g.clear();
    const dive = this.dive;
    const ripple = this.diveRipple?.setVisible(false);
    const emerge = this.diveEmerge?.setVisible(false);
    if (!dive || this.state !== 'dive') return;
    const c = this.character;
    const { rx, ry } = SWAMP_MAW.dive;
    const elapsed = time - dive.at;
    if (dive.phase === 'rise') {
      const t = elapsed / 520;
      if (emerge && t >= 0 && t < 1) {
        emerge.setFrame(MUD_EMERGE_FRAMES[Math.floor(t * 4)]!).setPosition(c.x, c.y).setDepth(c.y + 2)
          .setScale(rx * (2.26 + 0.25 * t) / emerge.frame.width).setAlpha(1 - t ** 1.7).setVisible(true);
      }
      return;
    }
    if (emerge && dive.phase === 'mark') {
      const duration = dive.chainsLeft === 0 && this.phase === 2 ? 880 : SWAMP_MAW.dive.telegraphMs;
      const t = Phaser.Math.Clamp(elapsed / duration, 0, 1);
      emerge.setFrame(t < 0.80 ? 'emerge-swell' : 'emerge-break').setPosition(c.x, c.y).setDepth(-41)
        .setScale(rx * (1.9 + 0.36 * t) / emerge.frame.width).setAlpha(0.42 + 0.55 * t).setVisible(true);
      const blink = 0.5 + 0.5 * Math.sin(time / 60);
      g.lineStyle(4, 0xffb04a, 0.5 + 0.5 * blink).strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      return;
    }
    if (ripple) {
      // 헤엄치는 동안은 작은 물결이 따라오고, 예고 동안은 튀어 오를 범위만큼 번지며 일렁인다.
      const moving = dive.phase === 'sink' || dive.phase === 'travel';
      const t = moving ? 0 : Math.min(1, (time - dive.at) / SWAMP_MAW.dive.telegraphMs);
      const frame = moving ? 0 : t < 0.35 ? 1 : 2;
      const size = moving ? 0.45 + 0.05 * Math.sin(time / 90) : 0.7 + 0.3 * Math.min(1, t * 1.6);
      ripple.setVisible(true).setPosition(c.x, c.y).setFrame(RIPPLE_FRAMES[frame])
        .setScale(rx * 2 * size / MUD_ART.ripple.w, ry * 2 * size / MUD_ART.ripple.h);
      if (moving) return;
      const blink = 0.5 + 0.5 * Math.sin(time / 60);
      g.lineStyle(4, 0xffb04a, 0.5 + 0.5 * blink).strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      return;
    }
    if (dive.phase === 'sink' || dive.phase === 'travel') {
      for (let i = 0; i < 3; i++) {
        const t = ((time / 420) + i / 3) % 1;
        g.lineStyle(3, 0x6b5a3a, 0.55 * (1 - t)).strokeEllipse(c.x, c.y, 50 + 70 * t, 20 + 28 * t);
      }
      return;
    }
    const t = Math.min(1, (time - dive.at) / SWAMP_MAW.dive.telegraphMs);
    const blink = 0.5 + 0.5 * Math.sin(time / 60);
    g.fillStyle(0x3b2d1a, 0.35).fillEllipse(c.x, c.y, rx * 2, ry * 2);
    g.fillStyle(0x7a5c30, 0.35 + 0.25 * t).fillEllipse(c.x, c.y, rx * 2 * t, ry * 2 * t);
    g.lineStyle(4, 0xffb04a, 0.5 + 0.5 * blink).strokeEllipse(c.x, c.y, rx * 2, ry * 2);
  }

  get untouchable(): boolean {
    return this.state === 'roar' || this.kind === 'mist-weaver' || this.blink !== undefined
      || (this.state === 'duel' && this.duel?.step === 'step')
      || (this.burrow !== undefined && this.burrow.phase !== 'rise')
      || (this.kind === 'river-fish-hunter' && this.character.sprite instanceof MonsterSprite && !this.character.sprite.riverExposed)
      || (this.character.sprite instanceof MonsterSprite && this.character.sprite.swampConcealed);
  }

  private startVolley(time: number, dx: number, dy: number): void {
    const c = this.character;
    const distance = Math.hypot(dx, dy) || 1;
    this.aim.x = dx / distance;
    this.aim.y = dy / distance;
    this.volleyDirs = fanDirections(this.aim.x, this.aim.y, BOSS.shot.count, BOSS.shot.spreadDeg);
    this.state = 'volley';
    this.glintShown = false;
    this.volleyStartedAt = time;
    this.timer = time + BOSS.shot.windupMs;
    this.hazards?.showAim(c.x, c.y, this.volleyDirs, time, this.timer);
    c.setMotion(false, dx);
    if (c.sprite instanceof MonsterSprite) {
      c.sprite.setMovement(dx, dy);
      c.sprite.showSpecial('volley-windup');
    }
  }

  private startVeil(time: number): void {
    const c = this.character;
    this.veilUsed = true;
    this.glintShown = false;
    this.chainLeft = 0;
    this.chainPending = false;
    this.state = 'veil';
    this.timer = time + BOSS.veil.telegraphMs;
    this.hazards?.startVeil(c.x, c.y, time);
    c.setMotion(false);
    if (c.sprite instanceof MonsterSprite) c.sprite.showSpecial('veil-windup');
  }

  /** 보스 2페이즈 전환: 하던 공격을 멈추고 포효한 뒤 물러난다. 포효 시작과 동시에 2페이즈로 전환해 후퇴 중 재발동을 막는다. */
  startRoar(time: number): void {
    if (!this.boss || this.state === 'dead' || this.phase >= 2) return;
    this.phase = 2;
    this.cancelStrike();
    this.clearProjectile();
    this.chainLeft = 0;
    this.chainPending = false;
    this.hitAt = undefined;
    this.parryStunUntil = 0;
    this.staggerMark.setVisible(false);
    if (this.stagger && isStaggerStunned(this.stagger)) {
      resetStagger(this.stagger);
      this.syncStaggerBar();
    }
    this.character.sprite.setPosition(0, 0).setScale(1);
    this.character.knockback.set(0, 0);
    this.state = 'roar';
    this.timer = time + BOSS.roarMs;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.showSpecial('roar-windup');
  }

  kill(): void {
    // 칼에 맞지 않고 장면이 거둬 가는 경우(보스 등장 때 흩어지는 마물, 정원지기와 함께 풀어지는 덩굴이)도 쓰러진 것으로 친다.
    if (this.character.alive) {
      this.character.hp = 0;
      this.character.alive = false;
    }
    this.garden = undefined;
    this.lotus = undefined;
    this.lotusBlooms?.clear();
    this.lotusGather?.setVisible(false);
    this.footwork = undefined;
    this.clearDuel();
    this.bear = undefined;
    this.bearMark?.clear();
    this.bearGround?.setVisible(false);
    this.bearOuter?.setVisible(false);
    this.bossString = undefined;
    this.strikeFx?.clear();
    this.mobFx?.clear();
    this.mobHop = undefined;
    this.weightDrop = undefined;
    this.mobSpecialAttack = undefined;
    this.snailTrail = undefined;
    this.gravityDrop = undefined;
    this.downpourUntil = 0;
    this.character.sprite.setAlpha(1);
    this.landing = undefined;
    this.dive = undefined;
    this.diveMark?.clear();
    this.diveRipple?.setVisible(false);
    this.diveEmerge?.setVisible(false);
    this.mudWaveGather?.setVisible(false);
    this.mudWaveImpact?.clear();
    this.burrow = undefined;
    this.burrowMark?.clear();
    this.burrowMound?.setVisible(false);
    this.clearDecoy();
    this.clearGhosts();
    this.hazards?.clear();
    this.hitAt = undefined;
    this.parryStunUntil = 0;
    this.staggerMark.setVisible(false);
    this.state = 'dead';
    this.cancelStrike();
    this.clearProjectile();
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.showRiverDefeat();
    this.character.playDeath();
  }

  respawn(x: number, y: number): void {
    this.breathReadyAt = 0;
    this.mobReadyAt = 0;
    this.wolfHopReadyAt = 0;
    this.mawRangedCount = 0;
    this.execCleaveReadyAt = 0;
    this.mobHop = undefined;
    this.weightDrop = undefined;
    this.mobSpecialAttack = undefined;
    this.shellCounter = FRESH_HIT_COUNTER;
    this.molePressure = FRESH_HIT_COUNTER;
    this.snailTrail = undefined;
    this.gravityDrop = undefined;
    this.mobFx?.clear();
    this.poise = FRESH_POISE;
    this.clearDecoy();
    this.clearGhosts();
    this.escapedAt = -Infinity;
    this.hitAt = undefined;
    this.parryStunUntil = 0;
    this.staggerMark.setVisible(false);
    this.clearProjectile();
    this.cancelStrike();
    const spawn = this.patrolHome ?? this.waterline ?? { x, y };
    this.character.revive(spawn.x, spawn.y);
    if (this.stagger) {
      resetStagger(this.stagger);
      this.syncStaggerBar();
    }
    const sprite = this.character.sprite;
    if (sprite instanceof MonsterSprite && sprite.hasFade) sprite.playFade('materialize');
    else {
      this.character.setAlpha(0);
      this.scene.tweens.add({ targets: this.character, alpha: 1, duration: 400 });
    }
    this.target.set(spawn.x + (this.patrolHome ? SENTRY_PATROL_HALF : 0), spawn.y);
    this.state = 'wander';
    this.timer = 0;
  }

  /** 치는 순간을 한 번 알려 준다 (씬이 빛줄기와 소리를 낸다) */
  takeSwingCue(): boolean {
    const cue = this.swingCue;
    this.swingCue = false;
    return cue;
  }

  /** 지금 겨눈 방향 (단위 벡터) */
  get aimVector(): { x: number; y: number } {
    return { x: this.aim.x, y: this.aim.y };
  }

  private spawnGhost(time: number): void {
    const sprite = this.character.sprite;
    if (!(sprite instanceof MonsterSprite) || time < this.nextGhostAt) return;
    const every = this.boss ? 22 : STRIKE_FEEL.ghostEveryMs;
    const max = this.boss ? 9 : STRIKE_FEEL.ghostMax;
    this.nextGhostAt = time + every;
    let recycled: Phaser.GameObjects.Image | undefined;
    if (this.ghosts.length >= max) {
      recycled = this.ghosts.shift()?.image;
    } else {
      recycled = this.ghostPool.pop();
    }
    const c = this.character;
    const image = (recycled ? sprite.applyAfterimage(recycled, c.x, c.y) : sprite.createAfterimage(c.x, c.y))
      .setAlpha(this.boss ? 0.56 : STRIKE_FEEL.ghostAlpha)
      .setDepth(c.y - 1);
    if (this.boss) image.setTint(0x9f6ef5);
    this.ghosts.push({ image, born: time });
  }

  private updateGhosts(time: number): void {
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      const age = (time - g.born) / STRIKE_FEEL.ghostLifeMs;
      if (age >= 1 || age < 0) {
        g.image.setVisible(false);
        this.ghostPool.push(g.image);
        this.ghosts.splice(i, 1);
      } else g.image.setAlpha(STRIKE_FEEL.ghostAlpha * (1 - age));
    }
  }

  private clearGhosts(): void {
    for (const g of this.ghosts) {
      g.image.setVisible(false);
      this.ghostPool.push(g.image);
    }
    this.ghosts.length = 0;
  }

  private cancelStrike(): void {
    this.mudWaveGather?.setVisible(false);
    if (this.blink) this.character.setConcealed(false);
    this.blink = undefined;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endSpecial();
    this.deferredParry = undefined;
    this.attackStartedAt = undefined;
    this.volleyStartedAt = undefined;
    this.strikeLanded = false;
    this.glintShown = false;
    this.swingCue = false;
    this.swingCued = false;
    this.lungeProgress = 0;
    this.waterJet?.clear();
    this.houndBreath = false;
    this.breathArea?.clear();
    this.duelGrab = false;
    this.bossImpactCue = undefined;
    this.mobSpecialAttack = undefined;
    this.strikeFx?.clear();
    this.mobFx?.clear();
    this.character.sprite.setPosition(0, 0).setScale(1);
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endStrike();
  }

  private beginWindup(time: number, dx: number, dy = 0): void {
    this.state = 'windup';
    this.hitAt = undefined;
    this.attackStartedAt = time;
    this.strikeLanded = false;
    this.glintShown = false;
    const distance = Math.hypot(dx, dy) || 1;
    // 서리 딱정벌레는 느리게 도는 개성을 유지하기 위해 현재 몸이 향한 방향에서부터 서서히 추적한다.
    if (hasShell(this.kind) && this.character.sprite instanceof MonsterSprite) {
      const f = this.character.sprite.facingVector();
      this.aim.x = f.x;
      this.aim.y = f.y;
    } else {
      this.aim.x = dx / distance;
      this.aim.y = dy / distance;
    }
    this.chargeProgress = 0;
    this.swingCued = false;
    const base = this.bossString ? this.bossString[this.comboIndex].windupMs
      : this.boss ? bossWindupMs(this.phase, this.comboIndex) : (this.houndBreath ? HOUND_BREATH.windupMs : this.comboWindups?.[this.comboIndex] ?? this.stats.windupMs);
    // 수로지기의 물대포는 길게 모은다. 공격을 시작할 때마다 물대포와 몸 굴리기를 번갈아 센다.
    const cannon = this.kind === 'channel-keeper' && !this.keeperRoll ? CHANNEL_KEEPER.cannonWindupScale : 1;
    if (this.kind === 'channel-keeper') this.keeperAttacks++;
    this.windupMs = base * cannon * (time < this.chillUntil ? this.chillWindup : 1);
    this.lungeDist = this.plannedLunge(distance);
    this.lungeProgress = 0;
    this.lungeStartX = this.character.x;
    this.lungeStartY = this.character.y;
    this.character.setMotion(false, dx);
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.setMovement(dx, dy);
    this.character.sprite.setScale(1).setPosition(0, 0);
  }

  /** 명중과 자세 모두 씬의 게임 시계를 사용한다. Tween 완료로 피해를 주지 않는다. */
  private updateStrike(
    time: number,
    dt: number,
    opponent: { x: number; y: number; alive: boolean },
    onStrike: (enemy: Enemy, hit?: EnemyHit) => boolean | void,
    area: WalkArea,
    onGlint?: GlintHandler,
  ): void {
    if (this.attackStartedAt === undefined) return;
    const elapsed = time - this.attackStartedAt;
    const c = this.character;
    const sprite = c.sprite;
    const { returnMs, recoverMs } = this.stats;
    const strikeMs = this.strikeMs;
    const windupMs = this.windupMs;
    const strikeAt = windupMs + strikeMs;
    const endAt = strikeAt + returnMs;
    const immediate = this.jet !== undefined || this.charging;
    const longTelegraph = this.houndBreath;
    const glintLead = longTelegraph ? BLOCK.unblockableGlintLeadMs
      : (this.boss || !!this.midBoss || this.elite) ? BLOCK.bossGlintLeadMs : BLOCK.glintLeadMs;
    const lockAt = trackLockMs(windupMs, strikeMs, immediate, glintLead);

    // 1) 지연 추적(Late Tracking): 예고 앞쪽(안광 전) 구간에는 적이 플레이어 쪽으로 계속 방향을 틀며 조준한다.
    if (elapsed <= lockAt && dt > 0 && opponent.alive) {
      const tdx = opponent.x - c.x;
      const tdy = opponent.y - c.y;
      const tdist = Math.hypot(tdx, tdy);
      if (tdist > 1e-3) {
        const next = stepAimTracking(this.aim, tdx, tdy, dt, trackingTurnRate(this.kind));
        this.aim.x = next.x;
        this.aim.y = next.y;
        this.lungeDist = this.plannedLunge(tdist);
        c.face(this.aim.x);
        if (sprite instanceof MonsterSprite) sprite.setMovement(this.aim.x, this.aim.y);
        if (this.jet && sprite instanceof MonsterSprite) {
          const mouth = sprite.swampMouthOffset();
          this.jet.prepare(area, c, { x: c.x + mouth.x, y: c.y + mouth.y }, this.aim.x, this.aim.y, tdist);
        }
      }
    }

    // 2) 공격이 닿기 glintLead 전: 조준 잠금과 맞물려 십자 안광이 번쩍인다(사냥개 브레스도 일반 패링 가능하므로 황금 'parry').
    const impactLeadAt = immediate ? windupMs : strikeAt;
    if (!this.glintShown && elapsed >= Math.max(0, impactLeadAt - glintLead)) {
      this.glintShown = true;
      const gx = c.x + this.aim.x * 36;
      const gy = c.y - Math.round((this.stats.height || 96) * 0.56) + this.aim.y * 12;
      onGlint?.(this, gx, gy, 'parry', Math.min(impactLeadAt, glintLead));
    }

    // 치는 순간: 몸이 하얗게 번쩍이고 씬이 날 선 빛줄기와 바람 소리를 낸다(strikeFeel.ts). 장전은 그 직전에 몸을 뒤로 당긴다.
    const cock = strikeAnticipation(elapsed, windupMs) * STRIKE_FEEL.pullBack;
    if (!this.swingCued && elapsed >= windupMs) {
      this.swingCued = true;
      this.swingCue = true;
      c.flash(0xffffff);
    }

    // 3) 근접 적 전진·백스텝 스텝: 양수는 전진(몸 겹침 직전 정지), 음수는 뒤로 빠지며 전방 견제.
    const meleeLunge = !this.houndBreath && !this.jet && !this.charging && !this.shooting;
    if (meleeLunge && elapsed >= windupMs) {
      if (this.lungeProgress === 0) {
        this.lungeStartX = c.x;
        this.lungeStartY = c.y;
      }
      const raw = Math.min(1, (elapsed - windupMs) / Math.max(1, strikeMs));
      const eased = this.currentStrike?.pose === 'leap' ? raw : raw * raw;
      if (eased > this.lungeProgress) {
        const stepDist = (eased - this.lungeProgress) * this.lungeDist;
        // 뒤로 빠지는 백스텝(stepDist < 0)은 상대 몸 간격으로 막지 않는다.
        const keep = stepDist > 0 && opponent.alive ? spacingStepScale(c, this.aim.x * stepDist, this.aim.y * stepDist, [opponent]) : 1;
        area.move(c.x, c.y, this.aim.x * stepDist * keep, this.aim.y * stepDist * keep, this.scratch);
        c.placeAt(this.scratch.x, this.scratch.y);
        this.lungeProgress = eased;
      }
    }

    if (sprite instanceof MonsterSprite) {
      if (this.houndBreath) {
        sprite.showHoundBreath(elapsed, windupMs, strikeMs, this.aim);
        const angle = Math.atan2(this.aim.y, this.aim.x);
        this.breathArea ??= this.scene.add.graphics().setName('hound-breath-area');
        const alpha = elapsed < strikeAt ? .18 : .46 * Math.max(0, (endAt - elapsed) / returnMs);
        this.breathArea.clear().setDepth(c.y - 1).fillStyle(0x9a819d, alpha).beginPath()
          .slice(c.x, c.y, HOUND_BREATH.range, angle - HOUND_BREATH.halfAngle, angle + HOUND_BREATH.halfAngle)
          .closePath().fillPath();
      } else if (this.currentStrike) {
        this.showStrikePose(sprite, this.currentStrike.pose, elapsed, windupMs, strikeMs, returnMs);
      } else {
        sprite.showAttack(elapsed, windupMs, strikeMs, returnMs);
      }
      const jet = this.jet;
      if (jet) {
        if (elapsed < windupMs) jet.warn(elapsed / windupMs);
        else if (elapsed >= strikeAt) jet.fade(elapsed - strikeAt, returnMs);
        else {
          const hit = jet.strike(elapsed - windupMs, strikeMs);
          if (hit && !this.strikeLanded) {
            this.lastStrikeAt = time;
            this.strikeLanded = onStrike(this, hit) === true;
            if (this.state !== 'windup') return;
          }
        }
      } else if (this.charging && elapsed < windupMs) {
        const pull = this.boss ? cock * 1.9 : cock;
        sprite.setPosition(-this.aim.x * pull, -this.aim.y * pull);
        if (this.boss && cock > 0) {
          const squeeze = Math.min(1, cock / STRIKE_FEEL.pullBack);
          sprite.setScale(1 + 0.14 * squeeze, 1 - 0.14 * squeeze);
        }
      } else if (this.charging && elapsed >= windupMs) {
        sprite.setPosition(0, 0);
        if (this.boss) sprite.setScale(1);
        if (elapsed < strikeAt) this.spawnGhost(time);
        // 수로지기는 몸을 말아 굴러 온다 (roll 그림 4칸을 돌린다).
        if (this.kind === 'channel-keeper') {
          if (elapsed < strikeAt) sprite.showPose('roll', Math.floor((elapsed - windupMs) / 70) % 4);
          else sprite.endPose();
        }
        const progress = Math.min(1, (elapsed - windupMs) / strikeMs);
        if (progress > this.chargeProgress) {
          const fromX = c.x, fromY = c.y;
          const totalCharge = this.duelGrab ? this.duelGrabDistance : this.boss ? BOSS.chargeDistance + BOSS.chargeOvershoot : this.kind === 'fog-crow' ? FOG_CROW.swoopDistance : chargeDistanceOf(this.kind);
          const distance = (progress - this.chargeProgress) * totalCharge;
          area.move(c.x, c.y, this.aim.x * distance, this.aim.y * distance, this.scratch);
          c.placeAt(this.scratch.x, this.scratch.y);
          this.chargeProgress = progress;
          if (!this.strikeLanded) {
            this.lastStrikeAt = time;
            this.strikeLanded = onStrike(this, { fromX, fromY, toX: c.x, toY: c.y,
              radiusX: this.kind === 'fog-crow' ? 42 : this.kind === 'channel-keeper' ? 82 : 65,
              radiusY: this.kind === 'fog-crow' ? 28 : this.kind === 'channel-keeper' ? 46 : 38, dx: this.aim.x, dy: this.aim.y, melee: true }) === true;
            if (this.state !== 'windup') return;
          }
        }
      } else if (meleeLunge && this.currentStrike) {
        this.bossBodyMotion(sprite, this.currentStrike, elapsed, windupMs, strikeMs, returnMs, cock);
      } else if (meleeLunge && this.mobSpecialAttack === 'wolf-pounce' && this.comboIndex === 0) {
        // 서리 늑대 도약 덮치기: 낮게 웅크렸다가 포물선 도약 + 잔상
        if (elapsed < windupMs) {
          const p = 1 - (1 - elapsed / windupMs) ** 2;
          sprite.setPosition(-this.aim.x * (8 * p + cock), 6 * p).setScale(1 + 0.1 * p, 1 - 0.14 * p);
        } else if (elapsed < strikeAt) {
          const p = (elapsed - windupMs) / Math.max(1, strikeMs);
          const lift = Math.sin(p * Math.PI) * FROST_WOLF.pounce.arcHeight;
          sprite.setPosition(this.aim.x * 18 * p, -lift).setScale(0.95, 1.08);
          this.spawnGhost(time);
        } else {
          const p = Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs));
          sprite.setPosition(this.aim.x * 18 * (1 - p), 0).setScale(1.1 - 0.1 * p, 0.9 + 0.1 * p);
        }
      } else if (meleeLunge && this.mobFx) {
        // 3·4장 일반 몬스터 경량 체중 이동 (여울 미끄럼이는 슬라이드 중 잔상 추가)
        if (this.kind === 'shoal-glider' && elapsed >= windupMs && elapsed < strikeAt) this.spawnGhost(time);
        if (elapsed < windupMs) {
          const p = 1 - (1 - elapsed / windupMs) ** 2;
          const back = 5 * p + cock * 1.25;
          sprite.setPosition(-this.aim.x * back, -this.aim.y * back * 0.4 - 3 * p).setScale(1 - 0.04 * p, 1 + 0.06 * p);
        } else if (elapsed < strikeAt) {
          const p = ((elapsed - windupMs) / Math.max(1, strikeMs)) ** 0.7;
          sprite.setPosition(this.aim.x * 22 * p, this.aim.y * 10 * p + 2 * p).setScale(1 + 0.08 * p, 1 - 0.07 * p);
        } else {
          const p = 1 - (1 - Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs))) ** 2;
          sprite.setPosition(this.aim.x * 22 * (1 - p), this.aim.y * 10 * (1 - p)).setScale(1 + 0.08 * (1 - p), 1 - 0.07 * (1 - p));
        }
      } else if (meleeLunge) {
        const reach = elapsed < windupMs ? -cock : elapsed < strikeAt ? 18 * ((elapsed - windupMs) / strikeMs) ** 2
          : 18 * (1 - Math.min(1, (elapsed - strikeAt) / returnMs));
        sprite.setPosition(this.aim.x * reach, this.aim.y * reach);
      } else if (this.kind === 'shoal-toad' && this.shooting) {
        // 여울 두꺼비: 발사 전 볼과 몸을 부풀렸다가 쏘는 순간 반동으로 수축한다.
        if (elapsed < windupMs) {
          const p = Math.min(1, elapsed / Math.max(1, windupMs));
          sprite.setScale(1 + 0.14 * p, 1 + 0.08 * p);
        } else {
          const p = Math.min(1, (elapsed - windupMs) / Math.max(1, strikeMs + returnMs));
          sprite.setScale(0.92 + 0.08 * p, 1.06 - 0.06 * p);
        }
      }
    } else if (elapsed < windupMs) {
      const p = 1 - (1 - elapsed / windupMs) ** 2;
      sprite.setScale(1 + 0.25 * p, 1 - 0.3 * p).setPosition(-this.aim.x * cock, -this.aim.y * cock);
    } else if (elapsed < strikeAt) {
      const p = ((elapsed - windupMs) / strikeMs) ** 2;
      sprite.setPosition(this.aim.x * 18 * p, this.aim.y * 18 * p).setScale(1.25 - 0.35 * p, 0.7 + 0.45 * p);
    } else {
      const p = 1 - (1 - Math.min(1, (elapsed - strikeAt) / returnMs)) ** 2;
      sprite.setPosition(this.aim.x * 18 * (1 - p), this.aim.y * 18 * (1 - p)).setScale(0.9 + 0.1 * p, 1.15 - 0.15 * p);
    }
    if (elapsed >= strikeAt && !this.strikeLanded && !this.jet && !this.charging) {
      this.strikeLanded = true;
      this.lastStrikeAt = this.attackStartedAt + strikeAt;
      if (this.houndBreath) {
        if (sprite instanceof MonsterSprite) sprite.showHoundBreath(strikeAt - 1, windupMs, strikeMs, this.aim);
        onStrike(this, { fromX: c.x, fromY: c.y, toX: c.x, toY: c.y, radiusX: 0, radiusY: 0,
          dx: this.aim.x, dy: this.aim.y, cone: HOUND_BREATH });
      } else {
        if (sprite instanceof MonsterSprite) {
          if (this.currentStrike) this.showStrikePose(sprite, this.currentStrike.pose, strikeAt - 1, windupMs, strikeMs, returnMs);
          else sprite.showAttack(strikeAt - 1, windupMs, strikeMs, returnMs);
        }
        if (this.shooting) this.fireProjectile(time);
        else {
          const strike = this.currentStrike;
          if (strike?.pose === 'leap') this.bossImpactCue = 'leap-land';
          if (this.mobSpecialAttack === 'rock-counter') {
            this.bossImpactCue = 'skid';
            onStrike(this, {
              fromX: this.lungeStartX, fromY: this.lungeStartY,
              toX: c.x + this.aim.x * 58, toY: c.y + this.aim.y * 58,
              radiusX: ROCK_SHELL.rx, radiusY: ROCK_SHELL.ry,
              dx: this.aim.x, dy: this.aim.y, melee: true, damageScale: ROCK_SHELL.damageScale,
            });
          } else {
            onStrike(this, strike
              ? bossStrikeHit(strike, { x: this.lungeStartX, y: this.lungeStartY }, c, this.aim, { x: opponent.x - c.x, y: opponent.y - c.y })
              : buildMeleeLungeHit(this.kind, this.lungeStartX, this.lungeStartY, c.x, c.y, this.aim));
          }
        }
      }
      if (this.state !== 'windup') return;
    }
    if (elapsed >= endAt) {
      // 2페이즈: 돌진이 끝난 자리에 부식 웅덩이가 남는다.
      if (this.boss && this.phase === 2 && isCharger(this.kind) && !this.bossString) this.hazards?.addPool(this.character.x, this.character.y, 1, time);
      // 물풀 덩굴이가 철퍼덕 떨어진 자리에 작은 물웅덩이가 남는다(씬이 takeLanding으로 가져간다).
      if (this.kind === 'pondweed-creeper') this.landing = { x: this.character.x, y: this.character.y };
      const wasBossCharge = this.boss && this.charging;
      const finishedString = this.bossString;
      const chained = this.chainLeft > 0;
      const finishedSpecial = this.mobSpecialAttack;
      if (!chained) this.mobSpecialAttack = undefined;

      // 물빛 까치(3장): 쪼기 직후 뒤로 날아 빠지며 물방울 깃 3발을 부채꼴로 흩뿌린다.
      if (!chained && this.kind === 'water-magpie' && opponent.alive && time >= this.mobReadyAt) {
        this.mobReadyAt = time + WATER_MAGPIE.retreat.cooldownMs;
        this.attackStartedAt = undefined;
        sprite.setPosition(0, 0).setScale(1);
        if (sprite instanceof MonsterSprite) sprite.endStrike();
        this.fireMagpieFeathers(time, opponent.x - c.x, opponent.y - c.y);
        this.startMobHop(time, c.x - opponent.x, c.y - opponent.y, WATER_MAGPIE.retreat.distance, WATER_MAGPIE.retreat.durationMs, WATER_MAGPIE.retreat.arcHeight, 520);
        return;
      }
      // 서리 늑대(4장): 연타를 마치고 가까이 붙어 있으면 반 걸음 뒤로 뛰어 날렵하게 숨을 고른다.
      if (!chained && this.kind === 'frost-wolf' && opponent.alive && time >= this.wolfHopReadyAt
        && Math.hypot(opponent.x - c.x, opponent.y - c.y) <= 145) {
        this.wolfHopReadyAt = time + FROST_WOLF.backHop.cooldownMs;
        this.attackStartedAt = undefined;
        sprite.setPosition(0, 0).setScale(1);
        if (sprite instanceof MonsterSprite) sprite.endStrike();
        this.startMobHop(time, c.x - opponent.x, c.y - opponent.y, FROST_WOLF.backHop.distance, FROST_WOLF.backHop.durationMs, FROST_WOLF.backHop.arcHeight, 480);
        return;
      }

      // 부식의 집행자 2페이즈 V자 연쇄 돌진 끝: 중·원거리에서 산탄 쿨이 돌았으면 바로 부식 산탄 마무리!
      if (wasBossCharge && !chained && !this.deferredParry && this.phase === 2 && opponent.alive
        && Math.hypot(opponent.x - c.x, opponent.y - c.y) >= 180 && time >= this.shotReadyAt) {
        this.attackStartedAt = undefined;
        sprite.setPosition(0, 0).setScale(1);
        if (sprite instanceof MonsterSprite) sprite.endStrike();
        this.startVolley(time, opponent.x - c.x, opponent.y - c.y);
        return;
      }

      this.state = 'recover';
      if (chained) {
        this.chainLeft--;
        this.comboIndex++;
        if (finishedSpecial === 'wolf-pounce') this.mobSpecialAttack = undefined;
        // 부식의 집행자 연쇄 돌진이 다음 타로 꺾일 때 급제동 먼지·불꽃 신호
        if (wasBossCharge) this.bossImpactCue = 'skid';
      }
      const nextFollowUp = this.moves ? activeFollowUp(this.moves, this.phase) : undefined;
      const wantsFollowUp = !chained && !this.deferredParry && opponent.alive && !!nextFollowUp
        && !!finishedString && hasBossString(this.moves!, finishedString)
        && followUpDue(this.moves!, Math.hypot(opponent.x - c.x, opponent.y - c.y), time, this.followUpReadyAt, this.phase);
      this.chainPending = chained;
      this.followUpPending = wantsFollowUp;
      this.timer = this.attackStartedAt + endAt + (chained ? (this.boss ? BOSS.chainGapMs : ENEMY_COMBO.gapMs)
        : wantsFollowUp ? nextFollowUp!.gapMs
        : this.moves && finishedString ? this.moves.recoverMs : recoverMs);
      this.attackStartedAt = undefined;
      this.waterJet?.clear();
      this.houndBreath = false;
      this.breathArea?.clear();
      sprite.setPosition(0, 0).setScale(1);
      if (sprite instanceof MonsterSprite) sprite.endStrike();
      this.applyDeferredParry(time);
    }
  }

  /** 패링당한 채 지나간 돌진이 끝났다: 미뤄 둔 경직을 준다 (연타가 남았으면 짧은 박자로 다음 타). */
  private applyDeferredParry(time: number): void {
    const d = this.deferredParry;
    if (!d) return;
    this.deferredParry = undefined;
    if (d.outcome === 'continueChain') {
      this.timer = time + (this.boss ? BOSS.parryChainGapMs : ENEMY_COMBO.parryGapMs);
      return;
    }
    this.triggerHitReaction(time);
    if (d.stun <= 0) {
      this.parryStunUntil = 0;
      this.staggerMark.setVisible(false);
      return;
    }
    this.interrupt(time, d.stun);
    if (d.outcome === 'chainBreak') {
      this.parryStunUntil = time + d.stun;
      this.parryStunPerfect = true;
    } else {
      this.parryStunUntil = 0;
      this.staggerMark.setVisible(false);
    }
  }

  /** 돌진하는 몸이 실제로 움직이는 중인지 (예비 동작이 끝나고 돌진 끝 프레임까지 포함) */
  chargingNow(time: number): boolean {
    if (this.state !== 'windup' || !this.charging || this.attackStartedAt === undefined) return false;
    const elapsed = time - this.attackStartedAt;
    return elapsed >= this.windupMs && elapsed <= this.windupMs + this.strikeMs;
  }

  /**
   * 이번 타의 일격(돌진) 시간. 보스의 돌진은 주인공을 치고 지나간 뒤에도 BOSS.chargeOvershoot만큼 더 달리므로,
   * 빠르기는 그대로 두고 그 거리만큼 길어진다.
   */
  private get strikeMs(): number {
    const strike = this.currentStrike;
    if (strike) return strike.strikeMs;
    if (this.mobSpecialAttack === 'wolf-pounce' && this.comboIndex === 0) return FROST_WOLF.pounce.strikeMs;
    if (this.mobSpecialAttack === 'rock-counter') return ROCK_SHELL.strikeMs;
    const base = this.stats.strikeMs;
    return this.boss && isCharger(this.kind) ? base * (BOSS.chargeDistance + BOSS.chargeOvershoot) / BOSS.chargeDistance : base;
  }

  /** 정예(각 등급의 강화 개체) 또는 보스 */
  get elite(): boolean {
    return this.boss || isEliteKind(this.kind);
  }

  /** 지금 치는 타의 공격력 배율: 연타의 둘째 타부터는 조금 약하다 */
  get strikeDamageScale(): number {
    if (this.midBoss === 'bram-duel') return this.duelScale * (this.comboIndex > 0 ? ENEMY_COMBO.followDamageScale : 1);
    // 보스 연계의 타는 타마다 정한 배율(bossStrikeHit의 damageScale)만 쓴다.
    if (this.currentStrike) return 1;
    if (this.mobSpecialAttack === 'wolf-pounce' && this.comboIndex === 0) return FROST_WOLF.pounce.damageScale;
    if (this.mobSpecialAttack === 'snail-counter') return SNAIL_SHELL.counterDamageScale;
    return !this.boss && this.comboIndex > 0 ? ENEMY_COMBO.followDamageScale : 1;
  }

  /** 흡수한 서리에 맞아 언다: until까지 느려지고 예비 동작도 길어진다 */
  chill(until: number, speedScale: number, windupScale: number): void {
    this.chillUntil = Math.max(this.chillUntil, until);
    this.chillSpeed = speedScale;
    this.chillWindup = windupScale;
  }

  chilled(time: number): boolean {
    return time < this.chillUntil;
  }

  private speedScale(time: number): number {
    return time < this.chillUntil ? this.chillSpeed : 1;
  }

  /**
   * 연타 묶음을 쓰는 근접 적은 예비 동작 동안 주인공의 옆자리로 다가선다.
   * 조준이 굳는 순간(enemyTracking.ts의 trackLockMs)부터는 서서 친다.
   */
  private trackDuringWindup(time: number, dt: number, opponent: { x: number; y: number }, area: WalkArea): void {
    // 방향 고치기는 updateStrike의 지연 추적(enemyTracking.ts)이 맡는다. 여기서는 근접 연타 적이 옆자리로 다가서기만 한다.
    if (!this.comboWindups || this.boss || this.attackStartedAt === undefined || this.jet || this.charging) return;
    // 몸 둘레 휩쓸기는 제자리에서 버티며 모은다.
    if (this.currentStrike?.shape === 'around') return;
    if (time - this.attackStartedAt > trackLockMs(this.windupMs, this.strikeMs, false)) return;
    const c = this.character;
    // 브람(4장): 연속 베기 2·3타 예비 동작 중 살짝 측면으로 사선 스텝을 밟아 각도를 바꾼다.
    if (this.midBoss === 'bram-duel' && this.comboIndex > 0) {
      const sideDir = sidestepVector(c, opponent, this.comboIndex % 2 === 0 ? 1 : -1);
      const step = this.stats.speed * 0.62 * dt;
      const keep = spacingStepScale(c, sideDir.x * step, sideDir.y * step * VERTICAL_SPEED_RATIO, [opponent]);
      const next = area.move(c.x, c.y, sideDir.x * step * keep, sideDir.y * step * VERTICAL_SPEED_RATIO * keep, this.scratch);
      c.placeAt(next.x, next.y);
      this.spawnGhost(time);
      return;
    }
    const dx = opponent.x - c.x;
    const side = dx > 0 ? -1 : 1;
    const goalX = opponent.x + side * this.meleeStandOff, goalY = opponent.y;
    const gx = goalX - c.x, gy = goalY - c.y;
    const distance = Math.hypot(gx, gy);
    if (distance < 12) return;
    const step = Math.min(distance, this.stats.speed * ENEMY_COMBO.trackSpeedScale * this.speedScale(time) * dt);
    // 몸 간격(combat/spacing.ts): 따라붙더라도 상대와 몸이 겹치기 직전에 멈춘다(겹치면 조준이 위아래로 돌아 패링 방향이 틀어진다).
    const keep = spacingStepScale(c, (gx / distance) * step, (gy / distance) * step, [opponent]);
    const next = area.move(c.x, c.y, (gx / distance) * step * keep, (gy / distance) * step * keep, this.scratch);
    c.placeAt(next.x, next.y);
  }

  private drawMudWaveGather(time: number): void {
    const art = this.mudWaveGather?.setVisible(false);
    if (!art || this.state !== 'windup' || this.attackStartedAt === undefined || !this.shooting || this.jet) return;
    const t = (time - this.attackStartedAt) / this.windupMs;
    if (t < 0 || t >= 1) return;
    const { x, y } = this.character;
    art.setPosition(x + this.aim.x * 38, y + this.aim.y * 28 - 34).setDepth(y + 2)
      .setRotation(Math.atan2(this.aim.y, this.aim.x)).setScale((38 + 41 * t) / art.frame.width)
      .setAlpha(0.3 + 0.7 * t).setVisible(true);
  }

  private fireProjectile(time: number): void {
    this.clearProjectile();
    // 진흙 아가리(2장): 홀수 원거리 차례에 바닥을 낮게 쓸고 오는 3갈래 진흙 파도(사이로 회피 또는 패링 반사 가능)
    if (this.midBoss === 'swamp-maw') {
      const painted = this.mudWaveGather !== undefined;
      this.mudWaveGather?.setVisible(false);
      const dirs = fanDirections(this.aim.x, this.aim.y, 3, 24);
      for (const d of dirs) {
        const x = this.character.x + d.x * 42, y = this.character.y + d.y * 28;
        const image = this.scene.add.image(x, y - 34, painted ? MUD_WAVE_ART : waterShotTexture(this.kind), painted ? 'wave-rise' : undefined)
          .setName('swamp-maw-mud-wave').setOrigin(0.82, 0.58).setDisplaySize(88, 40)
          .setRotation(Math.atan2(d.y, d.x)).setDepth(y + 1);
        this.projectiles.push({
          image, x, y, dx: d.x, dy: d.y,
          expires: time + MUD_WAVE_LIFETIME_MS, speed: 470, radiusX: 30, radiusY: 26, damageScale: 0.85, yOffset: 34,
        });
      }
      return;
    }
    // 수로지기의 물대포: 크고 빠른 물줄기 (막기·패링으로 되돌려 보낼 수 있다)
    if (this.kind === 'channel-keeper' && registerKeeperShot(this.scene)) {
      const x = this.character.x + this.aim.x * 60, y = this.character.y + this.aim.y * 40;
      const image = this.scene.add.image(x, y - 70, KEEPER_SHOT_TEXTURE, 'cannon').setOrigin(0.75, 0.5).setDisplaySize(118, 50)
        .setRotation(Math.atan2(this.aim.y, this.aim.x)).setDepth(y + 1);
      this.projectiles.push({
        image, x, y, dx: this.aim.x, dy: this.aim.y,
        expires: time + CHANNEL_KEEPER.cannon.lifetimeMs,
        speed: CHANNEL_KEEPER.cannon.speed, radiusX: CHANNEL_KEEPER.cannon.radiusX, radiusY: CHANNEL_KEEPER.cannon.radiusY,
        damageScale: CHANNEL_KEEPER.cannon.damageScale, yOffset: 70,
      });
      return;
    }
    const x = this.character.x + this.aim.x * 25, y = this.character.y + this.aim.y * 25;
    const key = waterShotTexture(this.kind);
    const frame = this.kind === 'shoal-toad' ? toadShotFrame : this.kind === 'water-magpie' ? magpieShotFrame : shotFrame;
    const texture = this.scene.textures.get(key);
    if (!texture.has('bead')) texture.add('bead', 0, frame.x, frame.y, frame.w, frame.h);
    const toad = this.kind === 'shoal-toad';
    const [shotW, shotH] = toad ? [74, 24] : this.kind === 'water-magpie' ? [56, 22] : [44, 24];
    const image = this.scene.add.image(x, y - 45, key, 'bead').setOrigin(0.8, 0.5).setDisplaySize(shotW, shotH)
      .setRotation(Math.atan2(this.aim.y, this.aim.x)).setDepth(y + 1);
    this.projectiles.push({
      image, x, y, dx: this.aim.x, dy: this.aim.y,
      expires: time + (toad ? SHOAL_TOAD.shot.lifetimeMs : WATER_SHOT.lifetimeMs),
      speed: toad ? SHOAL_TOAD.shot.speed : WATER_SHOT.speed,
      radiusX: toad ? SHOAL_TOAD.shot.radiusX : WATER_SHOT.radiusX,
      radiusY: toad ? SHOAL_TOAD.shot.radiusY : WATER_SHOT.radiusY,
      ...(toad ? { damageScale: SHOAL_TOAD.shot.damageScale } : {}),
      yOffset: 45,
    });
  }

  /** 물빛 까치(3장): 뒤로 날아 빠지며 물방울 깃 3발을 부채꼴로 흩뿌린다 */
  private fireMagpieFeathers(time: number, dx: number, dy: number): void {
    const key = waterShotTexture(this.kind);
    const texture = this.scene.textures.get(key);
    if (!texture.has('bead')) texture.add('bead', 0, magpieShotFrame.x, magpieShotFrame.y, magpieShotFrame.w, magpieShotFrame.h);
    const dirs = featherFanDirections(dx, dy);
    const F = WATER_MAGPIE.feathers;
    for (const d of dirs) {
      const x = this.character.x + d.x * 24, y = this.character.y + d.y * 24;
      const image = this.scene.add.image(x, y - 46, key, 'bead').setOrigin(0.8, 0.5).setDisplaySize(50, 20)
        .setRotation(Math.atan2(d.y, d.x)).setDepth(y + 1);
      this.projectiles.push({
        image, x, y, dx: d.x, dy: d.y,
        expires: time + F.lifetimeMs, speed: F.speed,
        radiusX: F.radiusX, radiusY: F.radiusY, damageScale: F.damageScale, yOffset: 46,
      });
    }
  }

  private updateProjectile(time: number, dt: number, player: Character, area: WalkArea,
    onStrike: (enemy: Enemy, hit?: EnemyHit) => boolean | void): void {
    if (!this.projectiles.length) return;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const shot = this.projectiles[i];
      const mudWave = shot.image.texture.key === MUD_WAVE_ART;
      if (time >= shot.expires || !player.alive) {
        if (mudWave && player.alive) this.splashMudWave(shot.x, shot.y, shot.image.rotation, time);
        shot.image.destroy();
        this.projectiles.splice(i, 1);
        continue;
      }
      const x = shot.x + shot.dx * shot.speed * dt, y = shot.y + shot.dy * shot.speed * dt;
      if (!area.hasClearPath(shot.x, shot.y, x, y)) {
        if (mudWave) this.splashMudWave(shot.x, shot.y, shot.image.rotation, time);
        shot.image.destroy();
        this.projectiles.splice(i, 1);
        continue;
      }
      const hit: EnemyHit = {
        fromX: shot.x, fromY: shot.y, toX: x, toY: y,
        radiusX: shot.radiusX, radiusY: shot.radiusY, dx: shot.dx, dy: shot.dy,
        ...(shot.damageScale !== undefined ? { damageScale: shot.damageScale } : {}),
      };
      this.lastStrikeAt = time;
      const consumed = onStrike(this, hit) === true;
      if (consumed || enemyHitReaches(hit, player.x, player.y)) {
        if (mudWave && this.character.alive) this.splashMudWave(x, y, shot.image.rotation, time);
        shot.image.destroy();
        this.projectiles.splice(i, 1);
        continue;
      }
      shot.x = x; shot.y = y;
      shot.image.setPosition(x, y - shot.yOffset).setDepth(y + 1);
      if (mudWave) {
        const age = time - (shot.expires - MUD_WAVE_LIFETIME_MS);
        shot.image.setFrame(age < 100 ? 'wave-rise' : age < 360 ? 'wave-crest' : 'wave-low').setDisplaySize(88, 40);
      }
    }
  }

  private splashMudWave(x: number, y: number, rotation: number, time: number): void {
    this.mudWaveImpact?.play(MUD_WAVE_IMPACT_FRAMES, x, y, y + 2, time, 350, 112, 0.64, 0.73, rotation);
  }

  private clearProjectile(): void {
    for (const p of this.projectiles) p.image.destroy();
    this.projectiles.length = 0;
  }

  // ---------------------------------------------------------------- 3·4장 일반 몬스터 고유 기믹 (combat/mobPatterns.ts)

  private startMobHop(time: number, dx: number, dy: number, distance: number, durationMs: number, arcHeight: number, recoverMs: number): void {
    const len = Math.hypot(dx, dy) || 1;
    this.state = 'mob-hop';
    this.mobHop = { start: time, durationMs, dirX: dx / len, dirY: dy / len, distance, arcHeight, progress: 0, recoverMs };
    this.character.setMotion(false, -dx);
  }

  private updateMobHop(time: number, area: WalkArea): void {
    const hop = this.mobHop;
    const c = this.character;
    if (!hop) {
      this.state = 'chase';
      return;
    }
    const p = Math.min(1, (time - hop.start) / Math.max(1, hop.durationMs));
    const eased = 1 - (1 - p) ** 2;
    const step = (eased - hop.progress) * hop.distance;
    if (step > 0) {
      area.move(c.x, c.y, hop.dirX * step, hop.dirY * step, this.scratch);
      c.placeAt(this.scratch.x, this.scratch.y);
      hop.progress = eased;
    }
    const lift = Math.sin(p * Math.PI) * hop.arcHeight;
    c.sprite.setPosition(0, -lift);
    if (p < 0.85) this.spawnGhost(time);
    if (p >= 1) {
      c.sprite.setPosition(0, 0).setScale(1);
      this.mobHop = undefined;
      this.state = 'recover';
      this.timer = time + hop.recoverMs;
    }
  }

  private updateMobTuck(time: number, opponent: { x: number; y: number; alive: boolean }, dx: number, dy: number): void {
    const c = this.character;
    c.setMotion(false, dx);
    if (time < this.mobTuckUntil) return;
    c.sprite.setPosition(0, 0).setScale(1);
    if (!opponent.alive) {
      this.state = 'chase';
      return;
    }
    // 껍질에서 확 튀어나와 짧은 박치기 반격
    this.mobSpecialAttack = 'snail-counter';
    this.comboWindups = [SNAIL_SHELL.counterWindupMs];
    this.comboIndex = 0;
    this.chainTotal = 1;
    this.chainLeft = 0;
    this.comboParries = 0;
    this.beginWindup(time, dx, dy);
  }

  /** 떠돌이 추(3장): 공중 부양 추적(rise) → 원 예고(telegraph) → 수직 낙하(slam) → 중력장 생성 후 숨 고르기 */
  private updateWeightDrop(
    time: number, dt: number, player: Character, opponent: { x: number; y: number; alive: boolean },
    area: WalkArea, onHazard?: HazardHandler, onGlint?: GlintHandler,
  ): void {
    const drop = this.weightDrop;
    const c = this.character;
    if (!drop) {
      this.state = 'chase';
      return;
    }
    const W = DRIFTING_WEIGHT;
    const elapsed = time - drop.at;
    c.setMotion(false);
    if (drop.phase === 'rise') {
      const p = Math.min(1, elapsed / W.riseMs);
      c.sprite.setPosition(0, -W.hoverHeight * (1 - (1 - p) ** 2));
      if (opponent.alive) {
        const tx = opponent.x - c.x, ty = opponent.y - c.y;
        const dist = Math.hypot(tx, ty);
        if (dist > 8) {
          const step = Math.min(dist, W.trackSpeed * dt);
          area.move(c.x, c.y, (tx / dist) * step, (ty / dist) * step, this.scratch);
          c.placeAt(this.scratch.x, this.scratch.y);
        }
      }
      if (p >= 1) {
        this.weightDrop = { phase: 'telegraph', at: time, targetX: c.x, targetY: c.y };
        this.glintShown = false;
      }
      return;
    }
    if (drop.phase === 'telegraph') {
      const p = Math.min(1, elapsed / W.telegraphMs);
      const jitter = p > 0.6 ? Math.sin(time / 22) * 3 : 0;
      c.sprite.setPosition(jitter, -W.hoverHeight - 8 * p);
      if (!this.glintShown && elapsed >= Math.max(0, W.telegraphMs - BLOCK.unblockableGlintLeadMs)) {
        this.glintShown = true;
        onGlint?.(this, c.x, c.y - W.hoverHeight - 40, 'dodge', Math.min(W.telegraphMs, BLOCK.unblockableGlintLeadMs));
      }
      if (p >= 1) {
        this.weightDrop = { phase: 'slam', at: time, targetX: drop.targetX, targetY: drop.targetY };
      }
      return;
    }
    if (drop.phase === 'slam') {
      const p = Math.min(1, elapsed / W.slamMs);
      c.sprite.setPosition(0, -W.hoverHeight * (1 - p * p));
      if (p < 1) return;
      c.sprite.setPosition(0, 0).setScale(1.24, 0.76);
      c.flash(0xdce4ff);
      this.lastStrikeAt = time;
      this.gravityDrop = { x: c.x, y: c.y };
      const hit = player.alive && insideMobEllipse(c.x, c.y, W.rx, W.ry, player.x, player.y);
      const len = Math.hypot(player.x - c.x, player.y - c.y) || 1;
      onHazard?.(this, 'weight-slam', hit, (player.x - c.x) / len, (player.y - c.y) / len);
      this.weightDrop = { phase: 'recover', at: time, targetX: c.x, targetY: c.y };
      return;
    }
    const p = Math.min(1, elapsed / W.recoverMs);
    const settle = Math.min(1, p * 2.5);
    c.sprite.setPosition(0, 0).setScale(1.24 - 0.24 * settle, 0.76 + 0.24 * settle);
    if (p >= 1) {
      this.weightDrop = undefined;
      this.mobReadyAt = time + W.cooldownMs;
      this.state = 'chase';
    }
  }

  /** 3·4장 일반 몬스터 경량 공격 궤적·지면 예고 그리기 */
  private drawMobFx(time: number): void {
    const fx = this.mobFx;
    if (!fx) return;
    const c = this.character;
    const height = this.stats.height || 100;
    if (this.state === 'mob-tuck') {
      fx.shellGuard(c.x, c.y, height, time);
      return;
    }
    if (this.state === 'weight-drop' && this.weightDrop) {
      const W = DRIFTING_WEIGHT;
      const elapsed = time - this.weightDrop.at;
      if (this.weightDrop.phase === 'telegraph') {
        fx.dropTelegraph(c.x, c.y, W.rx, W.ry, Math.min(1, elapsed / W.telegraphMs), time);
      } else if (this.weightDrop.phase === 'recover') {
        fx.impactRing(c.x, c.y, W.rx * 1.1, W.ry * 1.1, Math.min(1, elapsed / 320));
      } else {
        fx.clear();
      }
      return;
    }
    if (this.state !== 'windup' || this.attackStartedAt === undefined || this.shooting || this.houndBreath || this.waterJet) {
      fx.clear();
      return;
    }
    const after = time - this.attackStartedAt - this.windupMs;
    if (after < 0) {
      fx.clear();
      return;
    }
    const span = this.strikeMs + this.stats.returnMs;
    if (this.mobSpecialAttack === 'rock-counter' && after >= this.strikeMs) {
      fx.impactRing(c.x + this.aim.x * 52, c.y + this.aim.y * 28, ROCK_SHELL.rx, ROCK_SHELL.ry, (after - this.strikeMs) / Math.max(1, this.stats.returnMs));
      return;
    }
    if ((this.kind === 'shoal-glider' || this.mobSpecialAttack === 'wolf-pounce') && after < this.strikeMs * 0.75) {
      fx.wake(c.x, c.y, height, this.aim, after / Math.max(1, this.strikeMs));
      return;
    }
    const side = this.comboIndex % 2 === 0 ? 1 : -1;
    fx.slash(c.x, c.y, height, this.aim, after / Math.max(1, span), side, Math.max(82, height * 0.95));
  }

  // ---------------------------------------------------------------- 보스 연계 (combat/bossMoves.ts)

  /** 지금 치고 있는 연계의 타 (연계 중이 아니면 없음) */
  private get currentStrike(): BossStrike | undefined {
    return this.bossString?.[this.comboIndex];
  }

  /** 휘두르기 연출이 고르는 자세 (씬의 onEnemySwing) */
  get strikePose(): StrikePose | undefined {
    return this.state === 'windup' ? this.currentStrike?.pose : undefined;
  }

  /** 보스 궤적·충격파 테마 색감 (씬의 onEnemySwing / onBossImpactCue) */
  get strikeTheme(): BossStrikeTheme | undefined {
    return this.moves?.theme;
  }

  /** 도약 착지·연쇄 돌진 급제동 연출 신호를 한 번 꺼낸다 */
  takeBossImpactCue(): 'leap-land' | 'skid' | undefined {
    const cue = this.bossImpactCue;
    this.bossImpactCue = undefined;
    return cue;
  }

  /** 중간 보스가 처음 2페이즈에 진입했는지 한 번 꺼낸다 */
  takePhaseTwoCue(): boolean {
    const cue = this.phaseTwoCue;
    this.phaseTwoCue = false;
    return cue;
  }

  /** 서리갈기 곰이 도약 덮치기나 수레 돌진 중인지 (전용 파훼 보너스 판정용) */
  get isBearHeavyRush(): boolean {
    return this.midBoss === 'frost-mane' && (this.strikePose === 'leap' || this.bear?.skill === 'cart');
  }

  /** 일격 동안 나아갈 거리: 연계 타는 타마다, 3·4장 특수 기동은 전용 거리, 아니면 몬스터마다 */
  private plannedLunge(distance: number): number {
    const strike = this.currentStrike;
    if (strike && this.moves) return bossLunge(strike, distance, this.moves.stopGap);
    if (this.kind === 'shoal-glider') {
      const cap = SHOAL_GLIDER.lunges[Math.min(this.comboIndex, SHOAL_GLIDER.lunges.length - 1)];
      return Math.max(Math.round(cap * 0.45), Math.min(cap, distance - 40));
    }
    if (this.mobSpecialAttack === 'wolf-pounce' && this.comboIndex === 0) {
      return Math.max(95, Math.min(FROST_WOLF.pounce.lunge, distance - 42));
    }
    if (this.mobSpecialAttack === 'rock-counter') return ROCK_SHELL.lunge;
    if (this.mobSpecialAttack === 'snail-counter') return SNAIL_SHELL.counterLunge;
    return plannedMeleeLunge(this.kind, distance);
  }

  /**
   * 아직 기술을 쓰지 않고 연계를 칠 차례인지: 기술 사이에는 연계를 한 번은 친다.
   * 곰의 포효(체력 절반 아래)와 정원지기의 회복 시도(첫 상처)는 기다리지 않는다.
   */
  private get waitsForString(): boolean {
    if (!this.moves || this.stringsSinceSkill >= 1) return false;
    const ratio = this.character.hp / this.character.maxHp;
    if (this.midBoss === 'frost-mane') return !(!this.roared && ratio < FROST_MANE.roar.below);
    if (this.midBoss === 'undying-gardener') return !(!this.healUsed && ratio < GARDENER.heal.below);
    if (this.midBoss === 'lotus-mother') return !(!this.rebloomUsed && ratio <= LOTUS.rebloom.below);
    return true;
  }

  /** 연계 말고 제 기술(곰: 내려찍기·수레·포효, 정원지기: 비·물기둥·비 장막)을 쓸 때가 됐는지 */
  private skillDue(time: number): boolean {
    if (this.waitsForString) return false;
    if (this.midBoss === 'frost-mane') return time >= this.bearReadyAt;
    if (this.midBoss === 'undying-gardener') return time >= this.gardenReadyAt;
    if (this.midBoss === 'lotus-mother') return time >= this.lotusReadyAt;
    return false;
  }

  /** 연계 하나를 시작한다 (한 번에 기술 하나: 연계가 곧 기술이다). 타마다 패링은 기존 연타 규칙을 따른다. */
  private beginBossString(time: number, string: readonly BossStrike[], dx: number, dy: number): void {
    // 쳐내는 휩쓸기는 세지 않는다: 정해진 연계만 센다.
    if (this.moves?.strings.includes(string)) this.stringsSinceSkill++;
    this.footwork = undefined;
    this.bossString = string;
    this.comboWindups = string.map(s => s.windupMs);
    this.comboIndex = 0;
    this.chainTotal = string.length;
    this.chainLeft = string.length - 1;
    this.comboParries = 0;
    this.chainPending = false;
    this.beginWindup(time, dx, dy);
  }

  /** 빈틈에 맞은 것과 몸 곁에 붙은 것을 센다. 공격·포효 중이나 기절 중에는 세지 않는다. */
  private trackPressure(time: number, distance: number): void {
    const m = this.moves!;
    const hp = this.character.hp;
    const busy = this.state === 'windup' || this.state === 'bear' || this.state === 'garden' || this.state === 'lotus' || this.state === 'roar'
      || this.state === 'retreat' || this.state === 'volley' || this.state === 'veil' || this.state === 'dive'
      || this.chainPending || this.followUpPending;
    const stunned = this.staggerStunned || time < this.parryStunUntil;
    if (busy) this.openSince = undefined;
    else this.openSince ??= time;
    if (hp < this.pressureHp && !busy && !stunned) this.pressure = notePressureHit(this.pressure, time, m.punish);
    this.pressureHp = hp;
    this.pressure = busy || stunned ? { ...this.pressure, closeSince: undefined } : noteCloseness(this.pressure, time, distance, m.punish);
  }

  /** 쳐낼 차례면 몸 둘레 휩쓸기를 시작하고 true */
  private tryPunish(time: number, dx: number, dy: number): boolean {
    const m = this.moves;
    if (!m) return false;
    const open = this.openSince === undefined ? 0 : time - this.openSince;
    if (!punishDue(this.pressure, time, open, m.punish)) return false;
    this.pressure = spendPunish(time, m.punish);
    this.beginBossString(time, [m.punish.strike], dx, dy);
    return true;
  }

  /** 거리를 재다가 상대가 계속 붙어 있으면 연계로 밀고 들어오고 true */
  private tryPressOn(time: number, dx: number, dy: number, area: WalkArea): boolean {
    const m = this.moves;
    if (!m || this.openSince === undefined) return false;
    const c = this.character, distance = Math.hypot(dx, dy);
    // 제 기술 차례면 쫓기로 넘겨 기술을 고르게 한다 (기술은 쫓는 동안에 고른다).
    if (this.skillDue(time) && time - this.openSince >= m.pressOnMs) {
      this.footwork = undefined;
      this.state = 'chase';
      return true;
    }
    if (!pressesOn(m, time - this.openSince, distance) || !area.hasClearPath(c.x, c.y, c.x + dx, c.y + dy)) return false;
    const string = pickBossString(m, distance, Math.random(), this.phase);
    if (!string) return false;
    this.beginBossString(time, string, dx, dy);
    return true;
  }

  /**
   * 연계 타의 몸 움직임 (그림이 몇 장뿐이라 몸 전체로 무게를 싣는다).
   * - around(휩쓸기): 웅크려 떨며 모았다가 몸을 크게 부풀리며 돈다.
   * - leap(도약 덮치기): 낮게 웅크려 장전 → 포물선 공중 도약(그림자는 바닥 유지) → 착지 압착 반동.
   * - backstep(백스텝 견제): 앞쪽으로 살짝 숙였다가 뒤로 젖혀지며 미끄러져 빠진다.
   * - front(전진 할퀴기·채찍·들이받기): 뒤로 젖히며 장전 → 낮고 길게 늘어나며 앞으로 쏠린다.
   */
  private bossBodyMotion(sprite: MonsterSprite, strike: BossStrike, elapsed: number, windupMs: number, strikeMs: number,
    returnMs: number, cock: number): void {
    const ax = this.aim.x, ay = this.aim.y;
    const strikeAt = windupMs + strikeMs;
    if (strike.shape === 'around') {
      if (elapsed < windupMs) {
        const p = elapsed / windupMs;
        const shake = p > 0.55 ? Math.sin(elapsed / 17) * 4 * p : 0;
        sprite.setPosition(shake, 5 * p).setScale(1 + 0.1 * p, 1 - 0.12 * p);
      } else if (elapsed < strikeAt) {
        const p = (elapsed - windupMs) / strikeMs;
        sprite.setPosition(0, -14 * Math.sin(p * Math.PI)).setScale(1.16 - 0.06 * p, 1.12 - 0.04 * p);
      } else {
        const p = Math.min(1, (elapsed - strikeAt) / returnMs);
        sprite.setPosition(0, 0).setScale(1.1 - 0.1 * p, 1.08 - 0.08 * p);
      }
      return;
    }
    if (strike.pose === 'leap') {
      const arc = strike.arcHeight ?? 80;
      if (elapsed < windupMs) {
        const p = 1 - (1 - elapsed / windupMs) ** 2;
        const back = 10 * p + cock * 1.4;
        sprite.setPosition(-ax * back, 10 * p).setScale(1 + 0.14 * p, 1 - 0.18 * p);
      } else if (elapsed < strikeAt) {
        const p = (elapsed - windupMs) / Math.max(1, strikeMs);
        const lift = Math.sin(p * Math.PI) * arc;
        const stretch = Math.sin(p * Math.PI);
        sprite.setPosition(ax * 14 * p, -lift).setScale(1 - 0.08 * stretch, 1 + 0.14 * stretch);
      } else {
        const p = Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs));
        const ease = 1 - (1 - p) ** 2;
        sprite.setPosition(ax * 14 * (1 - ease), 6 * (1 - ease)).setScale(1.22 - 0.22 * ease, 0.78 + 0.22 * ease);
      }
      return;
    }
    if (strike.pose === 'backstep') {
      if (elapsed < windupMs) {
        const p = 1 - (1 - elapsed / windupMs) ** 2;
        sprite.setPosition(ax * (8 * p), 4 * p).setScale(1 + 0.06 * p, 1 - 0.06 * p);
      } else if (elapsed < strikeAt) {
        const p = ((elapsed - windupMs) / Math.max(1, strikeMs)) ** 0.7;
        sprite.setPosition(-ax * 22 * p, -ay * 10 * p - 6 * Math.sin(p * Math.PI)).setScale(1.1 * p + (1 - p), 0.94 * p + (1 - p));
      } else {
        const p = 1 - (1 - Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs))) ** 2;
        sprite.setPosition(-ax * 22 * (1 - p), -ay * 10 * (1 - p)).setScale(1.1 - 0.1 * p, 0.94 + 0.06 * p);
      }
      return;
    }
    const heavy = strike.pose === 'rush' ? 1.5 : 1;
    if (elapsed < windupMs) {
      const p = 1 - (1 - elapsed / windupMs) ** 2;
      const back = (7 * p + cock * 1.6) * heavy;
      sprite.setPosition(-ax * back, -ay * back * 0.5 - 7 * p * heavy).setScale(1 - 0.05 * p * heavy, 1 + 0.08 * p * heavy);
    } else if (elapsed < strikeAt) {
      const p = ((elapsed - windupMs) / strikeMs) ** 0.6;
      const forward = 30 * heavy * p;
      sprite.setPosition(ax * forward, ay * forward * 0.5 + 4 * p).setScale(1 + 0.12 * heavy * p, 1 - 0.09 * heavy * p);
    } else {
      const p = 1 - (1 - Math.min(1, (elapsed - strikeAt) / returnMs)) ** 2;
      const forward = 30 * heavy * (1 - p);
      sprite.setPosition(ax * forward, ay * forward * 0.5 + 4 * (1 - p))
        .setScale(1 + 0.12 * heavy * (1 - p), 1 - 0.09 * heavy * (1 - p));
    }
  }

  /** 연계 타의 그림 자세 (곰: 기본 할퀴기, 돌진, 도약 후 내려찍기, 포효 후 휩쓸기) */
  private showStrikePose(sprite: MonsterSprite, pose: StrikePose, elapsed: number, windup: number, strike: number, recovery: number): void {
    if (this.kind === 'ruan-duelist') {
      if (elapsed >= windup + strike + recovery) sprite.endPose();
      else {
        const lowered = this.currentStrike?.lowerBlade && elapsed >= windup * .55;
        const frame = elapsed < windup ? (lowered ? 1 : 0)
          : elapsed < windup + strike ? (pose === 'sweep' ? 4 : 2) : 3;
        sprite.showPose('ruan-duel', frame);
      }
      return;
    }
    if (this.kind === 'lotus-mother' && pose === 'sweep') {
      if (elapsed >= windup + strike + recovery) sprite.endPose();
      else sprite.showPose('lotus-whirl', elapsed < windup * 0.5 ? 0 : elapsed < windup ? 1 : elapsed < windup + strike ? 2 : 3);
      return;
    }
    if (this.kind !== 'frost-mane' || pose === 'claw') {
      sprite.showAttack(elapsed, windup, strike, recovery);
      return;
    }
    if (elapsed >= windup + strike + recovery) {
      sprite.endPose();
      return;
    }
    const step = elapsed < windup * 0.55 ? 0 : elapsed < windup ? 1 : elapsed < windup + strike ? 2 : 3;
    if (pose === 'rush') sprite.showPose('bear-charge', step);
    else if (pose === 'leap') sprite.showPose(step < 2 ? 'bear-charge' : 'bear-slam', step < 2 ? step : step);
    else if (pose === 'sweep') sprite.showPose(step < 2 ? 'bear-roar' : 'bear-slam', step < 2 ? step + 1 : step);
    else sprite.showPose('bear-slam', step);
  }

  /** 보스 기술과 연계 타의 궤적 (combat/BossStrikeFx.ts). */
  private drawStrikeFx(time: number): void {
    const fx = this.strikeFx;
    if (!fx) return;
    const c = this.character;
    const height = this.stats.height || 200;
    const bear = this.state === 'bear' ? this.bear : undefined;
    if (bear?.skill === 'roar') {
      const facing = c.sprite instanceof MonsterSprite ? c.sprite.facingVector() : this.aim;
      fx.frostRoar(c.x, c.y, height, facing, (time - bear.at) / FROST_MANE.roar.castMs);
      return;
    }
    if (bear?.skill === 'cart' && bear.step === 'run' && bear.runMs) {
      fx.rush(c.x, c.y, height, this.aim, (time - bear.at) / bear.runMs);
      return;
    }
    const strike = this.state === 'windup' && this.attackStartedAt !== undefined ? this.currentStrike : undefined;
    if (!strike || this.attackStartedAt === undefined) {
      fx.clear();
      this.duelFx?.clear();
      return;
    }
    const started = time - this.attackStartedAt;
    const after = started - this.windupMs;
    const span = this.strikeMs + this.stats.returnMs;
    if (strike.shape === 'around') {
      if (after < 0) fx.sweepTelegraph(c.x, c.y, strike.radiusX, strike.radiusY, Math.min(1, started / this.windupMs), time);
      else fx.sweepBurst(c.x, c.y, height, strike.radiusX, strike.radiusY, after / span, Math.atan2(this.aim.y, this.aim.x) + Math.PI, this.strikeMs / span);
      return;
    }
    if (after < 0) {
      fx.clear();
      return;
    }
    if (strike.pose === 'leap') {
      if (after < this.strikeMs) {
        fx.leapAir(c.x, c.y, height, this.aim, after / this.strikeMs, strike.arcHeight ?? 80, strike.radiusX, strike.radiusY);
        this.spawnGhost(time);
      } else {
        fx.leapBurst(c.x + this.aim.x * 45, c.y + this.aim.y * 22, strike.radiusX, strike.radiusY, (after - this.strikeMs) / Math.max(1, this.stats.returnMs));
      }
      return;
    }
    const waterRush = strike.pose === 'rush' && this.moves?.rushEnd === 'whip';
    if (strike.pose === 'rush' && after < this.strikeMs * (waterRush ? 0.70 : 1)) {
      fx.rush(c.x, c.y, height, this.aim, after / this.strikeMs);
      this.spawnGhost(time);
      return;
    }
    if (strike.pose === 'backstep') {
      if (after < this.strikeMs) this.spawnGhost(time);
      const side = this.comboIndex % 2 === 0 ? 1 : -1;
      // 백스텝은 빠지기 시작한 자리(lungeStart)의 전방을 긋는다.
      fx.whip(this.lungeStartX, this.lungeStartY, height, this.aim, after / span, this.strikeMs / span, side, strike.reach + 50);
      return;
    }
    const from = strike.pose === 'rush' ? this.strikeMs * 0.7 : 0;
    const side = this.comboIndex % 2 === 0 ? 1 : -1;
    if (this.moves?.theme === 'steel') {
      this.duelFx?.slash(c.x, c.y, height, this.aim, (after - from) / (span - from), side, strike.reach + 65);
      return;
    }
    if (strike.pose === 'bite') {
      fx.bite(c.x, c.y, height, this.aim, after / span, this.strikeMs / span);
      return;
    }
    if (strike.pose === 'whip' || waterRush) {
      fx.whip(c.x, c.y, height, this.aim, (after - from) / (span - from), (this.strikeMs - from) / (span - from), side, strike.reach + 55);
      return;
    }
    fx.claw(c.x, c.y, height, this.aim, (after - from) / (span - from), side, strike.reach + 70, (this.strikeMs - from) / (span - from));
  }

  /** 이 적의 거리 재기 방식 (다섯 보스만) */
  private get footworkKind(): FootworkId | undefined {
    return footworkId(this.kind, this.boss, this.midBoss);
  }

  /** 공격 하나가 끝났을 때: 거리 재기를 하는 보스면 시작하고 true */
  private beginFootwork(time: number): boolean {
    const id = this.footworkKind;
    if (!id) return false;
    this.footwork = startFootwork(id, this.phase, time);
    this.state = 'footwork';
    return true;
  }

  /** 거리 재기 진행 (게임 시계): 주인공을 바라본 채 물러서기·가라앉기·옆걸음·노려보기. 끝나면 다시 쫓는다. */
  private updateFootwork(time: number, dt: number, opponent: { x: number; y: number; alive: boolean }, area: WalkArea): void {
    const c = this.character;
    const fw = this.footwork;
    if (!fw || !opponent.alive) {
      this.footwork = undefined;
      this.state = 'chase';
      return;
    }
    const step = footworkSpeed(fw) * this.speedScale(time) * dt;
    const move = footworkStep(fw, c, opponent, step);
    const blocked = step > 0 && !this.slideMove(move.x, move.y, step, area);
    const dx = opponent.x - c.x, dy = opponent.y - c.y;
    // 진흙 속으로 가라앉아 옮길 때는 걷는 그림을 쓰지 않는다. 몸은 늘 주인공을 본다.
    c.setMotion(step > 0 && !blocked && fw.move !== 'sink', dx);
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
    const after = nextFootwork(fw, { now: time, distance: Math.hypot(dx, dy), blocked });
    this.footwork = after ?? undefined;
    if (!after) this.state = 'chase';
  }

  /**
   * (mx, my)만큼 옮기되, 막히면 SLIDE_TURNS 차례로 비스듬히 틀어 벽·결계를 따라 미끄러진다.
   * step의 20% 이상 옮겼으면 true. 어느 쪽도 막혔으면 갈 수 있는 만큼만 가고 false.
   */
  private slideMove(mx: number, my: number, step: number, area: WalkArea): boolean {
    const c = this.character;
    let fallback: { x: number; y: number } | undefined;
    for (const turn of SLIDE_TURNS) {
      const v = turnVector(mx, my, turn);
      const next = area.move(c.x, c.y, v.x, v.y, this.scratch);
      const moved = Math.hypot(next.x - c.x, next.y - c.y);
      if (moved >= step * 0.2) {
        c.placeAt(next.x, next.y);
        return true;
      }
      if (turn === 0 && moved > 0) fallback = { x: next.x, y: next.y };
    }
    if (fallback) c.placeAt(fallback.x, fallback.y);
    return false;
  }

  /** 목표를 향해 한 걸음. 도착했거나 막혔으면 false. keepClear: 몸이 겹치지 않게 간격을 둘 상대(combat/spacing.ts) */
  private stepToward(x: number, y: number, step: number, area: WalkArea, keepClear?: { x: number; y: number }): boolean {
    const c = this.character;
    const dx = x - c.x;
    const dy = y - c.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 6) {
      c.setMotion(false);
      return false;
    }
    let moveX = (dx / distance) * step, moveY = (dy / distance) * step;
    if (keepClear) {
      const keep = spacingStepScale(c, moveX, moveY, [keepClear]);
      moveX *= keep; moveY *= keep;
    }
    const next = area.move(c.x, c.y, moveX, moveY, this.scratch);
    if (next.x === c.x && next.y === c.y) {
      c.setMotion(false);
      return false;
    }
    c.placeAt(next.x, next.y);
    c.setMotion(true, dx);
    if (c.sprite instanceof MonsterSprite) c.sprite.setMovement(dx, dy);
    return true;
  }
}
