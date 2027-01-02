import { spacingStepScale } from './spacing';
import Phaser from 'phaser';
import shotFrame from '../assets/monsters/waterdrop-mushroom/projectile_frame.json';
import toadShotFrame from '../assets/monsters/shoal-toad/projectile_frame.json';
import magpieShotFrame from '../assets/monsters/water-magpie/projectile_frame.json';
import { BLOCK, ENEMY, VERTICAL_SPEED_RATIO } from '../config';
import type { GlintKind } from './ImpactEffects';
import { hitJolt, hitSquash } from './hitFeel';
import { bossParryOutcome, type BossParryOutcome } from './parry';
import { Character } from '../entities/Character';
import { bakeTexture } from '../world/bakedTexture';
import type { NavGrid } from '../world/navGrid';
import type { WalkArea } from '../world/walkArea';
import { KEEPER_SHOT_TEXTURE, SNOW_MOLE_MOUND, MonsterSprite, registerKeeperShot, waterShotTexture } from './MonsterSprite';
import { CHANNEL_KEEPER, HOUND_BREATH, MONSTERS, WATER_SHOT, chargeDistanceOf, hasShell, isCharger, isEliteKind, isWaterShooter, keeperRolls, monsterKind, enemyHitReaches, staggerMaxOf, type EnemyHit, type EnemyKey, type MonsterKind, type MonsterStats } from './monsterTypes';
import { STAGGER, applyStaggerAmount, applyStaggerHit, canBreakExecute, consumeBreakExecute, createStagger, isStaggerRegenerating, isStaggerStunned, resetStagger, staggerStunRatio, stepStagger, type StaggerHitResult, type StaggerState } from './stagger';
import { ENEMY_COMBO, pickCombo, type ComboPattern } from './enemyCombo';
import { buildMeleeLungeHit, plannedMeleeLunge, stepAimTracking, trackLockMs, trackingTurnRate } from './enemyTracking';
import { FOG_CROW, fogEscape } from './fogCrow';
import { STRIKE_FEEL, strikeAnticipation } from './strikeFeel';
import { scaleMonster } from './monsterLevel';
import { FRESH_POISE, poiseArmored, poiseHit, type PoiseState } from './poise';
import { BOSS, bossWindupMs, retreatDone, type BossPhase } from './bossPattern';
import { BossHazards } from './BossHazards';
import { SWAMP_JET, SwampWaterJet } from './SwampWaterJet';
import { SNOW_MOLE, burrowArrived, insidePop, wantsBurrow, type BurrowPhase } from './snowMole';
import { bossPhase, type MidBossId } from './midBoss';
import { BramDuelFx } from './BramDuelFx';
import { BossStrikeFx } from './BossStrikeFx';
import type { BossBody, BossSkills, Foe, SkillGrip, SkillTurn, Swing } from './bosses/BossSkills';
import { bossLook, createBossSkills, skilledBossId, type BossSkillBook, type SkilledBossId } from './bosses/registry';
import type { EnemyShot } from './EnemyShot';
import { FRESH_PRESSURE, bossLunge, bossMovesFor, bossStrikeHit, hasBossString, noteCloseness, notePressureHit, pickBossString, pressesOn, punishDue, spendPunish,
  type BossMoveSet, type BossStrike, type BossStrikeTheme, type PressureState, type StrikePose } from './bossMoves';
import { footworkId, footworkSpeed, footworkStep, nextFootwork, SLIDE_TURNS, startFootwork, turnVector, type Footwork, type FootworkId } from './bossFootwork';
import { MobStrikeFx } from './MobStrikeFx';
import { EarlyMonsterStrike } from './EarlyMonsterStrike';
import { FRESH_HIT_COUNTER, FROST_WOLF, MOLE_ESCAPE, MOSS_STATUE, ROCK_SHELL, SHOAL_GLIDER, SHOAL_TOAD, SNAIL_SHELL, SNAIL_TRAIL, WATER_MAGPIE,
  airDropOf, featherFanDirections, flankChaseGoal, insideMobEllipse, isMidLateMob, mobStrikeTheme, recordCounterHit, statueWakes, wantsToadHop, wantsAirDrop, wantsWolfPounce,
  type HitCounterState } from './mobPatterns';

const FAIRY_BLINK = { cooldownMs: 2400, durationMs: 540, escapeDistance: 190, minPlayerDistance: 125 };
const SENTRY_PATROL_HALF = 92;
const MOB_SHOT_SHADOW_KEY = 'mob-shot-shadow';
const MOB_SHOT_HALO_KEY = 'mob-shot-halo';

function ensureMobShotArt(scene: Phaser.Scene): void {
  bakeTexture(scene.textures, MOB_SHOT_SHADOW_KEY, 40, 16, pen => {
    const g = pen.createRadialGradient(20, 8, 2, 20, 8, 18);
    g.addColorStop(0, 'rgba(6, 10, 18, 0.56)');
    g.addColorStop(0.65, 'rgba(6, 10, 18, 0.28)');
    g.addColorStop(1, 'rgba(6, 10, 18, 0)');
    pen.fillStyle = g;
    pen.beginPath();
    pen.ellipse(20, 8, 18, 7, 0, 0, Math.PI * 2);
    pen.fill();
  });
  bakeTexture(scene.textures, MOB_SHOT_HALO_KEY, 68, 30, pen => {
    // 어두운 먹선 테두리 + 밝은 청백 꼬리 광채로 어떤 배경 위에서도 고속 투사체 실루엣이 또렷하게 분리된다.
    pen.fillStyle = 'rgba(8, 20, 32, 0.58)';
    pen.beginPath();
    pen.ellipse(44, 15, 22, 13, 0, 0, Math.PI * 2);
    pen.fill();
    const tail = pen.createLinearGradient(2, 15, 62, 15);
    tail.addColorStop(0, 'rgba(130, 232, 255, 0)');
    tail.addColorStop(0.55, 'rgba(130, 232, 255, 0.45)');
    tail.addColorStop(1, 'rgba(238, 252, 255, 0.92)');
    pen.fillStyle = tail;
    pen.beginPath();
    pen.moveTo(4, 15);
    pen.quadraticCurveTo(38, 5, 64, 15);
    pen.quadraticCurveTo(38, 25, 4, 15);
    pen.closePath();
    pen.fill();
  });
}

type State = 'wander' | 'chase' | 'footwork' | 'windup' | 'recover' | 'roar' | 'retreat' | 'skill' | 'dive' | 'mob-hop' | 'mob-tuck' | 'air-drop' | 'dead';

/**
 * 보스·몬스터의 범위 기술이 터졌음을 알린다. hit: 주인공이 범위 안이었는지.
 * 부식(1장 보스): 웅덩이 틱, 장막. 정원지기(3장): 물방울 비, 가짜 물의 물기둥(pillar), 들킴(found: 맞히지 않는다),
 * 회복 시도(heal: 맞히지 않는다, 연출과 물풀 덩굴이), 비 장막(downpour: 맞히지 않는다, 비와 젖은 땅).
 * 브람(4장 오해의 결투): 눕혀 베기(sweep: 막을 수 없다, 회피로 지나거나 물러선다).
 * 서리갈기 곰(4장): 내려찍기(slam: 막을 수 없다, hit는 주인공 기준), 수레를 먹음(feast: 맞히지 않는다, 회복).
 * 떠돌이 추(3장): 공중 중력 낙하(weight-slam: 바닥 범위 공격이라 회피로 빠지며 중력장이 남는다).
 * 서리 박쥐(7장): 급강하(bat-dive: 바닥 범위 공격).
 * 카르가스(10장): 불고리(fire-ring)와 뒤이은 역파동(fire-echo)은 막을 수 없는 바닥 공격, 불타는 가장자리(edge-fire)와 불벽(fire-wall)은
 * 닿아 있는 동안 조금씩 데는 바닥, 벽이 섬(wall-up)·꺾임(bounce)·뿔의 불이 커짐(horn-lit)은 맞히지 않는다(연출).
 * 벽을 내려온 자(15장): 내리꽂기(wall-plunge)는 막을 수 없는 바닥 공격이다.
 * 돌을 껴입는 자(13장): 떨어지는 돌(rock-rain), 내리꽂기(rock-crash), 솟는 돌(stone-spikes)은 막을 수 없는 바닥 공격, 나머지는 돌을 입고 벗은 일의 알림이다(맞히지 않는다).
 */
export type HazardKind = 'pool' | 'veil' | 'pop' | 'rain' | 'pillar' | 'heal' | 'downpour' | 'sweep' | 'slam' | 'feast' | 'weight-slam' | 'bat-dive'
  | 'found' | 'buds' | 'vine' | 'petals' | 'harvest' | 'raise' | 'quake' | 'shatter' | 'watch-light' | 'dimmed' | 'last-stand' | 'crumble'
  | 'pillar-tether' | 'stone-drop'
  | 'fire-ring' | 'fire-echo' | 'edge-fire' | 'fire-wall' | 'wall-up' | 'bounce' | 'horn-lit' | 'fissure' | 'fire-trail' | 'volley'
  | 'rock-rain' | 'rock-crash' | 'stone-spikes' | 'paw-off' | 'back-off' | 'tail-off' | 'mantle-on' | 'mantle-off' | 'grain-shown' | 'plates-on' | 'bloom'
  | 'fire-leap' | 'feint-brake' | 'ember-cut' | 'ember-fed' | 'wall-plunge' | 'mimic-cross';
export type HazardHandler = (enemy: Enemy, kind: HazardKind, hit: boolean, dirX: number, dirY: number) => void;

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
export interface BladeImpact { readonly x: number; readonly y: number; readonly time: number }
export type ContactRule = (hero: { x: number; y: number }, piercing: boolean, impact?: BladeImpact) => ContactResult | undefined;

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
  private readonly projectiles: EnemyShot[] = [];
  private readonly shotShadowPool: Phaser.GameObjects.Image[] = [];
  private readonly shotHaloPool: Phaser.GameObjects.Image[] = [];
  private readonly shotHitBuf: EnemyHit = { fromX: 0, fromY: 0, toX: 0, toY: 0, radiusX: 24, radiusY: 24, dx: 1, dy: 0 };
  private telegraphG?: Phaser.GameObjects.Graphics;
  private telegraphDirty = false;
  private earlySlashG?: Phaser.GameObjects.Graphics;
  private readonly earlyStrike?: EarlyMonsterStrike;
  private earlySlashDirty = false;
  private readonly earlySlashPoly: Array<{ x: number; y: number }> = Array.from({ length: 18 }, () => ({ x: 0, y: 0 }));
  private readonly mobFx?: MobStrikeFx;
  /** 3·4장 일반 몬스터 고유 기믹(두꺼비 점프·까치 이탈·달팽이 껍질·떠돌이 추 낙하·늑대 도약·등딱지 반격·두더지 재잠복) */
  private mobReadyAt = 0;
  private wolfHopReadyAt = 0;
  private mobHop?: {
    start: number; durationMs: number; dirX: number; dirY: number; distance: number; arcHeight: number; progress: number; recoverMs: number;
    feathers?: { dx: number; dy: number; fired: boolean };
  };
  private mobTuckUntil = 0;
  /** 떠올라 내리꽂히기 (떠돌이 추·서리 박쥐, mobPatterns.ts의 AirDrop) */
  private airDrop?: { phase: 'rise' | 'telegraph' | 'slam' | 'recover'; at: number; targetX: number; targetY: number };
  private mobSpecialAttack?: 'wolf-pounce' | 'rock-counter' | 'snail-counter';
  private shellCounter: HitCounterState = FRESH_HIT_COUNTER;
  private molePressure: HitCounterState = FRESH_HIT_COUNTER;
  /** 이끼 낀 석상 병사: 깨어나기 전이면 dormant, 깨어나는 중이면 wakeAt에 움직이기 시작한다 (mobPatterns.ts MOSS_STATUE) */
  private dormant = false;
  private wakeAt?: number;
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

  private skillsStarted = false;
  /** 쓰러질 때 흩어지는 파편의 색 */
  readonly color: number;
  /** 1장 보스인지 (combat/bossPattern.ts): 돌진을 잇달아 하고, 보통 공격에 움찔하지 않으며, 절반에서 포효한다 */
  readonly boss: boolean;
  /** 정예·보스 노란색 게이지(태세/기절 게이지, combat/stagger.ts) */
  stagger?: StaggerState;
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
  /** 바닥 기술의 웅덩이·산탄·장막 (그런 기술이 있는 보스만) */
  readonly hazards?: BossHazards;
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
  /** promote()로 정예가 된 개체인지 */
  private promoted = false;
  /** 제 기술이 있는 적이면 그 기술 객체의 이름 (combat/bosses/registry.ts) */
  private readonly skilled?: SkilledBossId;
  /** 보스의 제 기술 (combat/bosses/). 기술을 쓰는 동안 상태는 'skill'이다. */
  private readonly skills?: BossSkills;
  /** 눈더미 두더지의 파고들기 (combat/snowMole.ts). 상태는 'dive'다(파고든 동안 다른 기술·경직을 받지 않는다). */
  private burrow?: { phase: BurrowPhase; at: number };
  /** 보스의 거리 재기 (combat/bossFootwork.ts): 공격 하나가 끝날 때마다 물러서고 옆으로 돌거나 노려본 뒤 다음 공격을 고른다. */
  private footwork?: Footwork;
  private burrowReadyAt = 0;
  private burrowMark?: Phaser.GameObjects.Graphics;
  private burrowMarkDirty = false;
  private burrowMound?: Phaser.GameObjects.Image;
  /** 수로지기: 지금까지 시작한 공격 수(짝수 번째는 물대포, 홀수 번째는 몸 굴리기)와 이번 공격이 굴러 오는지 */
  private keeperAttacks = 0;
  private keeperRoll = false;
  /** 땅에 효과를 남기는 적의 착지 위치. takeLanding으로 한 번만 가져간다. */
  private landing?: { x: number; y: number };
  /** 쓰러뜨려도 경험치와 전리품을 주지 않는 적 (보스가 계속 낳는 수련 봉오리와 거기서 핀 덩굴이: 보스를 살려 두고 벌지 못하게) */
  rewardless = false;
  /** 강철 칼빛 (루안의 연계) */
  private readonly steelFx?: BramDuelFx;
  /** 파쇄 일격에 등딱지가 깨져 정면도 막지 못하는 시각까지 (combat/shatter.ts) */
  private shellOpenUntil = 0;
  /** 칼이 닿을 때 싸움이 정하는 규칙 (하겔처럼 사건이 몸을 움직이는 적). 없으면 보통 */
  private contactRule?: ContactRule;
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
  /** 지난 기술 뒤로 친 연계 수 (기술 사이에는 연계를 하나 이상 친다) */
  private stringsSinceSkill = 0;
  /** 도약 착지·연쇄 돌진 급제동 등 씬에 전달할 묵직한 타격 연출 신호 */
  private bossImpactCue?: 'leap-land' | 'skid';
  /** 보스 궤적·충격파의 색 (없으면 제 색이 없는 적) */
  readonly strikeTheme: BossStrikeTheme | undefined;
  /** 중간 보스 2페이즈(체력 절반 이하) 첫 진입 연출 신호 */
  private phaseTwoSignaled = false;
  private phaseTwoCue = false;
  private destroyed = false;

  constructor(scene: Phaser.Scene, key: EnemyKey, x: number, y: number, level = 1, boss = false, midBoss?: MidBossId) {
    this.scene = scene;
    this.boss = boss;
    this.midBoss = midBoss;
    this.kind = monsterKind(key);
    if (!boss && !midBoss) this.earlyStrike = EarlyMonsterStrike.create(scene, this.kind);
    const skilled = skilledBossId(boss, midBoss, this.kind);
    this.skilled = skilled;
    const look = bossLook(skilled);
    if (look.hazards) this.hazards = new BossHazards(scene, look.hazards);
    // 연계(bossMoves.ts): 중간 보스는 id로, 1장 보스와 정예는 몬스터 종류로 찾는다.
    this.moves = bossMovesFor(midBoss, skilled && this.kind);
    this.strikeTheme = this.moves?.theme ?? look.strikes;
    if (this.strikeTheme) this.strikeFx = new BossStrikeFx(scene, this.strikeTheme, look.sweepArt);
    if (this.strikeTheme === 'steel') this.steelFx = new BramDuelFx(scene);
    const mobTheme = !boss && !midBoss ? mobStrikeTheme(this.kind) : undefined;
    if (mobTheme) this.mobFx = new MobStrikeFx(scene, mobTheme, this.kind);
    if (this.kind === 'spring-snail') this.lastTrailPos = { x, y };
    if (this.kind === 'stone-sentry') this.patrolHome = { x, y };
    if (this.kind === 'river-fish-hunter') this.waterline = { x, y };
    if (this.kind === 'swamp-lurker') this.waterJet = new SwampWaterJet(scene);
    this.level = level;
    this.stats = scaleMonster<MonsterStats>(MONSTERS[this.kind ?? 'slime'], level);
    const staggerMax = staggerMaxOf(this.kind, boss);
    if (staggerMax !== undefined) this.stagger = createStagger(staggerMax);
    this.color = key === 'slime-blue' ? 0x5aa8e6 : this.stats.color;
    this.character = new Character(scene, x, y, {
      key,
      monster: this.kind,
      shadowWidth: this.kind === 'mist-phantom' || this.kind === 'river-fish-hunter' ? 0 : this.kind === 'fog-crow' || this.kind === 'cliff-hawk' ? 54 : 100,
      maxHp: this.stats.hp,
      // 하겔(4장 메인 3)은 쓰러뜨릴 수 없는 시험이라 체력 막대를 띄우지 않는다(버티기 진행 막대만 보인다).
      alwaysShowHpBar: !boss && !midBoss && this.stagger !== undefined && this.kind !== 'hagel',
      showHpBar: !midBoss && this.kind !== 'hagel',
      // 안개를 잣는 자는 정체를 알 수 없는 존재라 레벨 대신 ???를 띄운다.
      levelTag: key === 'mist-weaver' ? '???' : level,
      labelOffset: this.kind ? this.stats.height + (this.kind === 'fog-crow' || this.kind === 'cliff-hawk' ? 36 : 8) : 96,
    });
    this.syncStaggerBar();
    this.pressureHp = this.character.hp;
    this.staggerMark = scene.add.graphics().setVisible(false);
    if (skilled) this.skills = createBossSkills(skilled, scene, this.bossBody(), this.steelFx);
    // 동쪽 개울가의 푸른 슬라임은 초록 슬라임 시트에 푸른 물빛을 입혀 구분한다.
    if (this.character.sprite instanceof MonsterSprite && key === 'slime-blue') {
      this.character.sprite.dye(0x7cc4ff);
    }
    this.dormant = this.kind === 'moss-statue';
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

  /** 이 적이 현재 길찾기 격자(NavGrid)를 필요로 하는지 (추격 중이며 전용 접근법이 없을 때만) */
  get needsNav(): boolean {
    return this.character.alive && this.state === 'chase' && !this.skills?.approach;
  }

  /** onStrike: 돌진이 닿는 순간 호출된다. 실제로 맞았는지는 씬이 판정한다. */
  update(
    time: number,
    dt: number,
    player: Character,
    area: WalkArea,
    nav: NavGrid | undefined,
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
    this.hazards?.update(time, dt, player, area, {
      strike: (hit) => {
        this.lastStrikeAt = time;
        return onStrike(this, hit) === true;
      },
      pool: () => onHazard?.(this, 'pool', true, 0, 0),
    });
    if (this.burrowMark) this.drawBurrowMark(time);
    this.updateDecoy(time);
    this.updateGhosts(time);
    this.updateHitSquash(time);
    this.updateParryStun(time);
    this.skills?.draw?.(time);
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
    this.updateProjectile(time, dt, player, area, onStrike, onGlint);
    if (c.sprite instanceof MonsterSprite) c.sprite.advance(dt * 1000);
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
      const nextPhase = bossPhase(c.hp, c.maxHp);
      if (nextPhase === 2 && this.phase === 1 && !this.phaseTwoSignaled) {
        this.phaseTwoSignaled = true;
        this.phaseTwoCue = true;
      }
      // 한 번 2페이즈에 들어가면 체력을 되찾아도(수련 어미의 거두기) 끝까지 2페이즈다.
      if (nextPhase > this.phase) this.phase = nextPhase;
    }
    if (this.moves) this.trackPressure(time, opponent.alive ? Math.hypot(dx, dy) : Infinity);
    if (this.state === 'dive') {
      this.updateBurrow(time, dt, player, opponent, area, onHazard, onGlint);
      return;
    }
    const turn = this.skills && this.skillTurn(time, dt, player, opponent, area, onStrike, onHazard, onGlint);
    if (turn && this.state !== 'roar' && this.state !== 'retreat') this.skills!.linger?.(turn);
    if (this.state === 'skill') {
      this.skills!.update(turn!);
      return;
    }
    if (this.waterJet && c.sprite instanceof MonsterSprite) {
      if (playerNear && c.sprite.swampConcealed) c.sprite.setMovement(dx, dy);
      const transitioning = c.sprite.setSwampBurrowed(this.state === 'wander' && !playerNear);
      c.setConcealed(c.sprite.swampConcealed);
      if (transitioning) {
        c.setMotion(false);
        return;
      }
    }

    switch (this.state) {
      case 'wander': {
        if (this.stoneStill(time, opponent.alive && statueWakes(dx, dy))) break;
        if (playerNear) {
          this.state = 'chase';
          if (!this.skillsStarted && this.skills) { this.skillsStarted = true; this.skills.start(time); }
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
        // 제 기술이 있는 보스(combat/bosses/): 쉴 차례가 끝났으면 기술 하나를 쓴다.
        if (turn && !this.skills!.stringsFirst && this.skills!.choose(turn)) break;
        // 연계가 있는 보스(bossMoves.ts): 첫 타가 닿는 거리면 안광과 함께 파고들어 친다. 아직 멀면 다가간다.
        if (this.moves && opponent.alive) {
          if (this.tryPunish(time, dx, dy)) break;
          const close = this.skills?.closeString?.(time, Math.hypot(dx, dy));
          if (close) {
            this.beginBossString(time, close, dx, dy);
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
        if (turn && this.skills!.stringsFirst && this.skills!.choose(turn)) break;
        if (turn && this.skills!.approach?.(turn)) break;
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
        // 떠돌이 추(3장)·서리 박쥐(7장): 공중으로 떠올라 바닥 원 예고 뒤 내리꽂힌다. 추는 중력장을 남긴다.
        const airDrop = airDropOf(this.kind);
        if (airDrop && opponent.alive && wantsAirDrop(airDrop, distNow, time, this.mobReadyAt)) {
          this.cancelStrike();
          this.state = 'air-drop';
          this.glintShown = false;
          this.airDrop = { phase: 'rise', at: time, targetX: opponent.x, targetY: opponent.y };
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
          : airDrop ? false
          : this.kind === 'moss-statue' ? Math.abs(dx) < MOSS_STATUE.attackRange && Math.abs(dy) < MOSS_STATUE.attackDepth
          : this.kind === 'shoal-glider' ? distNow <= SHOAL_GLIDER.startRange && area.hasClearPath(c.x, c.y, opponent.x, opponent.y)
          : this.kind === 'river-fish-hunter' ? distNow <= 145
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
        // 3·4장 일반 근접 몬스터는 다수 교전 시 정면에 겹치지 않고 측면으로 포위하며 각을 잡는다.
        const side = dx > 0 ? -1 : 1;
        const stand = this.waterJet ? SWAMP_JET.standOff : ranged ? 180 : this.meleeStandOff;
        const flank = !this.boss && !this.midBoss && !ranged && pack && isMidLateMob(this.kind)
          ? flankChaseGoal(c, opponent, stand, pack.slot, pack.allyAttacking, VERTICAL_SPEED_RATIO)
          : { x: opponent.x + side * stand, y: opponent.y };
        const goalX = flank.x, goalY = flank.y;
        const step = this.stats.speed * this.speedScale(time) * dt;
        // 곧장 갈 수 있으면 곧장 가고, 테이블이나 카운터에 막혀 있으면 격자가 알려 주는 길로 돌아간다.
        if (!chaseTarget && !area.hasClearPath(c.x, c.y, goalX, goalY) && nav?.next(c.x, c.y, this.waypoint)) {
          this.stepToward(this.waypoint.x, this.waypoint.y, step, area, opponent);
        } else {
          this.stepToward(goalX, goalY, step, area, opponent);
        }
        break;
      }

      case 'windup':
        c.setMotion(false);
        this.trackDuringWindup(time, dt, opponent, area, turn);
        this.updateStrike(time, dt, opponent, onStrike, area, onGlint, turn);
        break;

      case 'mob-hop':
        this.updateMobHop(time, area);
        break;

      case 'mob-tuck':
        this.updateMobTuck(time, opponent, dx, dy);
        break;

      case 'air-drop':
        this.updateAirDrop(time, dt, player, opponent, area, onHazard, onGlint);
        break;

      case 'recover':
        c.setMotion(false);
        // 빈틈에 붙어서 계속 두들기면 숨 고르기를 끊고 몸 둘레를 휩쓴다 (기절·패링 경직 중에는 하지 않는다).
        if (this.moves && !this.chainPending && opponent.alive && time >= this.parryStunUntil && !this.staggerStunned
          && this.tryPunish(time, dx, dy)) break;
        if (time < this.timer) break;
        if (c.sprite instanceof MonsterSprite) c.sprite.endSpecial();
        if (this.chainPending && opponent.alive) {
          // 연속 공격의 다음 타: 쉬는 동안 움직인 주인공 쪽을 다시 겨눈다.
          this.chainPending = false;
          this.beginWindup(time, dx, dy);
        } else {
          this.chainPending = false;
          this.bossString = undefined;
          // 보스는 곧장 다시 붙지 않고 거리를 잰 뒤 다음 공격을 고른다.
          if (!this.beginFootwork(time) || !opponent.alive) this.state = 'chase';
        }
        break;

      case 'footwork':
        if (this.moves && opponent.alive
          && (this.tryPunish(time, dx, dy) || this.tryPressOn(time, dx, dy, area))) break;
        this.updateFootwork(time, dt, opponent, area);
        break;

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
    if (this.state === 'skill' && this.skills?.parried?.(time, perfect)) {
      c.flash(0xffe880);
      return { outcome: 'chainBreak', step: 1, total: 1 };
    }
    if (this.state === 'dead' || this.state === 'roar' || this.state === 'retreat' || this.state === 'dive' || (this.skillGrip && !this.skillGrip.parryable)) {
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
      this.dropAll(time);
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
    // 끝까지 하는 기술(회복 시도, 거듭 피어나기, 포효)은 공격이 아니라 끊기지 않는다.
    if (this.skillGrip?.unbreakable) return;
    const c = this.character;
    if (this.state === 'skill' && this.skills?.unbound?.(time)) {
      c.flash(0xfff2a6);
      return;
    }
    this.breakAll(time);
    this.comboParries = 0;
    this.state = 'recover';
    this.timer = time + (durationMs > 0 ? durationMs : this.stats.recoverMs);
    if (durationMs <= 0) this.staggerMark.setVisible(false);
    this.triggerHitReaction(time, true);
    c.flash(0xfff2a6);
    c.knockback.set(dirX * push * 1.65, dirY * push * 1.65 * VERTICAL_SPEED_RATIO);
  }

  /**
   * 공격 중인지: 예비 동작~일격~되돌림(windup), 버티는 보스 기술, 연타의 다음 타를 기다리는 짧은 틈.
   * 이때 칼에 맞아도 공격은 끊기지 않는다(패링·저스트 회피·차지 패링만 끊는다).
   */
  get midAttack(): boolean {
    return this.state === 'windup' || !!this.skillGrip?.steady
      || this.state === 'mob-hop' || this.state === 'mob-tuck' || this.state === 'air-drop'
      || (this.state === 'recover' && this.chainPending);
  }

  /** 껍질로 움츠린 샘물 달팽이와, 제 기술로 몸이 단단해지거나 무너진 보스가 받는 피해의 배율 */
  get damageTakenScale(): number {
    return this.state === 'mob-tuck' ? SNAIL_SHELL.damageTakenScale : this.skills?.damageTakenScale ?? 1;
  }

  /** 돌처럼 서 있던 석상을 깨운다 (이야기가 부른 석상, 유적 석판을 뜨는 동안) */
  wake(time: number): void {
    if (this.dormant) this.wakeAt ??= time + MOSS_STATUE.wakeMs;
    else if (this.state === 'wander') {
      this.state = 'chase';
      if (!this.skillsStarted && this.skills) { this.skillsStarted = true; this.skills.start(time); }
    }
  }

  /** 이끼 낀 석상 병사가 아직 돌처럼 서 있거나 몸을 떨며 깨어나는 중이면 true (그동안 움직이지 않는다) */
  private stoneStill(time: number, disturbed: boolean): boolean {
    if (!this.dormant) return false;
    const c = this.character;
    c.setMotion(false);
    if (disturbed) this.wake(time);
    if (this.wakeAt === undefined) return true;
    if (time < this.wakeAt) {
      if (c.sprite instanceof MonsterSprite) c.sprite.showPose('wake', time >= this.wakeAt - MOSS_STATUE.wakeMs / 2 ? 1 : 0);
      c.sprite.setPosition(Math.sin(time / 18) * 3, 0);
      return true;
    }
    this.dormant = false;
    this.wakeAt = undefined;
    if (c.sprite instanceof MonsterSprite) c.sprite.endPose();
    c.sprite.setPosition(0, 0);
    c.flash(0xd8e8c8);
    this.state = 'chase';
    return true;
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
  /** 벼랑 매가 막 떨어뜨린 돌의 자리 */
  takeFallenStone(): { x: number; y: number } | undefined {
    return this.skills?.takeStone?.();
  }
  /** 방금 돌이 떨어진 자리 (먼지 연출이 본다) */
  get stoneImpactSpot(): { x: number; y: number } | undefined {
    return this.skills?.stoneImpact;
  }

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
    if (this.state === 'windup' || this.state === 'roar' || this.state === 'dive' || (this.skillGrip && !this.skillGrip.flinches)) return;
    this.triggerHitReaction(time);
  }

  /** 현재 패링 경직 상태인지 */
  isParryStunned(time: number): boolean {
    return this.state === 'recover' && time < this.parryStunUntil;
  }

  /** 파쇄 일격으로 등딱지를 깬다: until까지 정면에서 쳐도 막지 못한다. 제 돌을 입은 보스는 그 돌이 깨진다. */
  breakShell(until: number, time: number): void {
    if (this.state !== 'dead' && this.state !== 'roar') this.skills?.shattered?.(time);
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
      preventBreak: this.unbreakable,
    });
    if (result.broke) this.triggerStaggerStun(time, STAGGER.stunMs);
    if (result.lost > 0 || result.broke) this.syncStaggerBar();
    return result;
  }

  /** 연속 패링 파훼 등 지정량만큼 노란색 게이지를 깎고, 0이 되면 기절시킨다. */
  applyStaggerAmount(time: number, amount: number): StaggerHitResult {
    if (!this.stagger || this.state === 'dead') return { lost: 0, broke: false };
    const result = applyStaggerAmount(this.stagger, amount, {
      preventBreak: this.unbreakable,
    });
    if (result.broke) this.triggerStaggerStun(time, STAGGER.stunMs);
    if (result.lost > 0 || result.broke) this.syncStaggerBar();
    return result;
  }

  /** 노란색 게이지가 비어도 기절하지 않는 때 */
  private get unbreakable(): boolean {
    return this.state === 'roar' || !!this.skillGrip?.unbreakable;
  }

  private triggerStaggerStun(time: number, durationMs: number): void {
    if (this.state === 'dead' || this.state === 'roar') return;
    const c = this.character;
    this.clearBurrow(time);
    this.breakAll(time);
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
    if (this.state === 'dead' || this.state === 'roar' || this.state === 'retreat' || this.state === 'dive' || (this.skillGrip && !this.skillGrip.parryable)) return;
    if (this.deferredParry !== undefined) return;
    if (this.state === 'recover' && this.timer > time + durationMs) return;
    // 패링·저스트 회피로 멈칫하면 이어 하려던 돌진도 끊긴다.
    this.dropAll(time);
    this.character.sprite.setScale(1).setPosition(0, 0);
    this.state = 'recover';
    this.timer = time + durationMs;
  }

  /** 기절·차지 패링: 하던 것에 더해 남은 칼빛과 장막까지 지운다. 다음 상태는 부른 쪽이 정한다. */
  private breakAll(time: number): void {
    this.skills?.cancel(time);
    this.steelFx?.clear();
    this.hazards?.cancelVeil();
    this.dropAll(time);
  }

  /** 하던 공격과 기술, 이어 하려던 타를 모두 접는다. 다음 상태는 부른 쪽이 정한다. */
  private dropAll(time: number): void {
    if (this.state === 'skill') this.skills?.cancel(time);
    this.hazards?.clearAim();
    this.cancelStrike();
    this.chainLeft = 0;
    this.chainPending = false;
    this.bossString = undefined;
  }

  private readonly staggerPts = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];

  /** 패링으로 경직된 동안 몸이 흔들리고 머리 위에 경직 표식이 회전한다. */
  private updateParryStun(time: number): void {
    const active = this.state === 'recover' && time < this.parryStunUntil && !this.untouchable;
    if (this.staggerMark.visible !== active) this.staggerMark.setVisible(active);
    if (!active) {
      if (this.parryStunUntil > 0) {
        this.parryStunUntil = 0;
        this.character.sprite.setPosition(0, 0);
      }
      return;
    }
    const c = this.character;
    const remain = Math.max(0, (this.parryStunUntil - time) / 1200);
    const wobble = Math.sin(time / 42) * (this.parryStunPerfect ? 3.2 : 1.8) * Math.min(1, remain + 0.25);
    c.sprite.setPosition(wobble, 0);
    const headY = c.y - (this.stats.height || 100) - 24;
    const g = this.staggerMark.clear();
    const depth = c.y + 420;
    if (g.depth !== depth) g.setDepth(depth);
    const color = this.parryStunPerfect ? 0xffe270 : 0xffa654;
    const orbit = time / 190;
    const pts = this.staggerPts;
    for (let i = 0; i < 3; i++) {
      const a = orbit + (i * Math.PI * 2) / 3;
      const sx = c.x + Math.cos(a) * 20;
      const sy = headY + Math.sin(a) * 6;
      const r = this.parryStunPerfect ? 5 : 3.5;
      pts[0]!.x = sx; pts[0]!.y = sy - r;
      pts[1]!.x = sx + r * 0.45; pts[1]!.y = sy;
      pts[2]!.x = sx; pts[2]!.y = sy + r;
      pts[3]!.x = sx - r * 0.45; pts[3]!.y = sy;
      g.fillStyle(color, 0.95).fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
    }
  }

  /** 칼에 맞았을 때: 그 자리에서 납작해졌다가 출렁이며 돌아온다 (게임 시계 기준). 패링 경직 중에는 점멸·도주하지 않는다. */
  onHit(time: number, area?: WalkArea, threat?: { x: number; y: number }): void {
    if (this.dormant && this.character.sprite instanceof MonsterSprite) this.character.sprite.endPose();
    this.dormant = false;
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
    if (this.hitAt === undefined || this.state === 'windup' || this.skillGrip?.parryable) return;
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

  // ---------------------------------------------------------------- 보스의 제 기술 (combat/bosses/)

  /** 이 보스의 기술 객체 (그 보스가 아니면 없음). 싸움과 그림이 보스만의 값을 읽는다. */
  skillsOf<K extends SkilledBossId>(id: K): BossSkillBook[K] | undefined {
    return this.skilled === id ? this.skills as unknown as BossSkillBook[K] : undefined;
  }

  /** 등장하기 전에 몸만 미리 만들어 숨겨 둔다 (보스 경고 동안). arrive로 그 자리에 나타난다 */
  standBy(): this {
    this.character.setVisible(false);
    return this;
  }

  arrive(x: number, y: number): this {
    this.character.placeAt(x, y);
    this.character.setVisible(true);
    this.target.set(x, y);
    return this;
  }

  /** 중간 보스가 처음 나타났을 때: 곧바로 기술을 쓰지 않게 쉰다. home은 물러날 자리 */
  startMidBoss(time: number, home?: { x: number; y: number }): void {
    this.skillsStarted = true;
    this.skills?.start(time, home);
  }

  /** 기술을 쓰는 중이면 그 기술이 버티는 방식 */
  private get skillGrip(): SkillGrip | undefined {
    return this.state === 'skill' ? this.skills?.grip : undefined;
  }

  /** 기술 객체가 빌려 쓰는 몸 */
  private bossBody(): BossBody {
    const enemy = this;
    const { character, stats, kind, hazards, aim } = this;
    return {
      character, stats, kind, hazards, aim,
      sprite: character.sprite instanceof MonsterSprite ? character.sprite : undefined,
      get phase() { return enemy.phase; },
      get facing() { return enemy.facing; },
      get swing() { return enemy.swing; },
      get strike() { return enemy.state === 'windup' ? enemy.currentStrike : undefined; },
      get stunned() { return enemy.staggerStunned; },
      get owesString() { return !!enemy.moves && enemy.stringsSinceSkill < 1; },
      dropAttack: () => {
        this.cancelStrike();
        this.chainLeft = 0;
        this.chainPending = false;
      },
      enterSkill: () => {
        this.state = 'skill';
        this.stringsSinceSkill = 0;
        this.bossString = undefined;
        this.footwork = undefined;
      },
      recover: (time, ms) => {
        this.state = 'recover';
        this.timer = time + ms;
      },
      chase: () => { this.state = 'chase'; },
      attack: (time, windups, dx, dy) => this.beginCombo(time, windups, dx, dy),
      cueSwing: () => { this.swingCue = true; },
      ghost: time => this.spawnGhost(time),
      speedScale: time => this.speedScale(time),
      shift: (dx, dy, area) => {
        const { x, y } = character;
        const next = area.move(x, y, dx, dy, this.scratch);
        character.placeAt(next.x, next.y);
        return character.x !== x || character.y !== y;
      },
      stepToward: (x, y, step, area, keepClear) => this.stepToward(x, y, step, area, keepClear),
      clearStrikeFx: () => this.strikeFx?.clear(),
      regain: amount => {
        character.hp = Math.min(character.maxHp, character.hp + amount);
        // 최대 체력은 그대로 두고 체력 막대만 다시 그린다.
        character.setMaxHp(character.maxHp, false);
        this.pressureHp = character.hp;
      },
    };
  }

  /** 뿌리를 내려 걷지도 밀리지도 않는 보스인지 (수련 어미) */
  get rooted(): boolean {
    return !!this.skills?.rooted;
  }

  private turnOnStrike?: (enemy: Enemy, hit?: EnemyHit) => boolean | void;
  private turnOnHazard?: HazardHandler;
  private turnOnGlint?: GlintHandler;
  private reusableTurn?: {
    time: number; dt: number; player: Character; opponent: Foe; area: WalkArea;
    struck: () => void;
    signal: SkillTurn['signal'];
    blow: SkillTurn['blow'];
    strike: SkillTurn['strike'];
    glint: SkillTurn['glint'];
  };

  /** 이번 프레임에 기술이 보는 세상 (매 프레임 객체·클로저 5개 할당을 피하기 위해 재사용한다) */
  private skillTurn(time: number, dt: number, player: Character, opponent: Foe, area: WalkArea,
    onStrike: (enemy: Enemy, hit?: EnemyHit) => boolean | void, onHazard?: HazardHandler, onGlint?: GlintHandler): SkillTurn {
    this.turnOnStrike = onStrike;
    this.turnOnHazard = onHazard;
    this.turnOnGlint = onGlint;
    if (!this.reusableTurn) {
      const struck = (): void => { this.lastStrikeAt = this.reusableTurn!.time; };
      const signal: SkillTurn['signal'] = (kind, hit = false, dirX = 0, dirY = 0) => this.turnOnHazard?.(this, kind, hit, dirX, dirY);
      this.reusableTurn = {
        time, dt, player, opponent, area, struck, signal,
        blow: (kind, hit, dirX, dirY) => {
          struck();
          signal(kind, hit, dirX, dirY);
        },
        strike: hit => {
          struck();
          return this.turnOnStrike?.(this, hit) === true;
        },
        glint: (x, y, kind, leadMs) => this.turnOnGlint?.(this, x, y, kind, leadMs),
      };
    } else {
      this.reusableTurn.time = time;
      this.reusableTurn.dt = dt;
      this.reusableTurn.player = player;
      this.reusableTurn.opponent = opponent;
      this.reusableTurn.area = area;
    }
    return this.reusableTurn;
  }

  /** 지금 휘두르는 보통 공격의 시계 */
  private get swing(): Swing | undefined {
    if (this.state !== 'windup' || this.attackStartedAt === undefined) return undefined;
    return { startedAt: this.attackStartedAt, windupMs: this.windupMs, strikeMs: this.strikeMs, returnMs: this.stats.returnMs, index: this.comboIndex };
  }

  /** 주인공의 칼이 닿았다: 보스가 기술로 막았으면 true (장면이 피해를 주기 전에 묻는다) */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean {
    return this.state !== 'dead' && !!this.skills?.bladeContact?.(time, heroX, heroY, piercing);
  }

  /** 이 적의 투사체를 시온이 받아쳤다. 보스가 되날아갈 자리를 정하면 그 자리 */
  shotParried(time: number): { x: number; y: number } | undefined {
    return this.state !== 'dead' ? this.skills?.shotParried?.(time) : undefined;
  }

  /** 되돌아온 제 공격에 맞았다: 보스가 제 방식으로 무너졌으면 true */
  reflected(time: number): boolean {
    return this.state !== 'dead' && !!this.skills?.reflected?.(time);
  }

  /** 되돌아온 제 투사체를 맞지 않고 다시 쳐 냈으면 true (카르가스의 불바위) */
  volleys(time: number): boolean {
    return this.state === 'skill' && !!this.skills?.swatShot?.(time);
  }

  /** 봉오리가 다 자란 그림으로 바뀐다 (수련 봉오리) */
  growLotusBud(): void {
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.growLotusBud();
  }

  /** 물풀 덩굴이가 덮친 뒤 떨어진 자리를 한 번 가져간다 (씬이 작은 물웅덩이를 남긴다). */
  takeLanding(): { x: number; y: number } | undefined {
    const landing = this.landing;
    this.landing = undefined;
    return landing;
  }

  // ---------------------------------------------------------------- 사건이 몸을 움직이는 적 (4장 메인 3 하겔, encounters/HagelTrial.ts)

  /** 칼이 닿을 때의 규칙을 정한다 (막힘 알림 등). 이 적의 스스로 움직이는 상태 기계는 돌지 않는다(update가 건너뛴다). */
  setContactRule(rule: ContactRule | undefined): void {
    this.contactRule = rule;
  }

  /** 지금 바라보는 방향 */
  get facing(): { x: number; y: number } {
    const { sprite } = this.character;
    return sprite instanceof MonsterSprite ? sprite.facingVector() : this.aim;
  }

  /** 칼이 닿았다: 규칙이 있으면 그 결과 (undefined면 보통처럼 맞는다). `piercing`은 막기를 꿰뚫는 칼 */
  scriptedContact(heroX: number, heroY: number, piercing: boolean, impact?: BladeImpact): ContactResult | undefined {
    return this.contactRule?.({ x: heroX, y: heroY }, piercing, impact);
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

  /** 잠근 방향으로 몸이 실제로 옮겨 가는 공격인지 (돌진류, 수로지기의 몸 굴리기) */
  private get charging(): boolean {
    // 연계 타(휩쓸기 포함)와 공중에서 내리꽂히는 몬스터(떠돌이 추·서리 박쥐)는 지상 돌진을 하지 않는다.
    if (this.bossString || airDropOf(this.kind)) return false;
    return isCharger(this.kind) || (this.kind === 'channel-keeper' && this.keeperRoll) || this.skills?.chargeDistance !== undefined;
  }

  /** 물대포를 쏘는 적이면 그 물줄기 */
  private get jet(): SwampWaterJet | undefined {
    return this.waterJet;
  }

  /** 물방울이나 물대포를 쏘는 공격인지 */
  private get shooting(): boolean {
    return isWaterShooter(this.kind) || (this.kind === 'channel-keeper' && !this.keeperRoll);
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
    return this.skills?.standOff ?? (this.kind === 'moss-statue' ? MOSS_STATUE.attackRange : ENEMY.attackRangeX) - 25;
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
    const burrow = this.burrow;
    const active = !!burrow && this.state === 'dive' && burrow.phase !== 'rise' && burrow.phase !== 'sink';
    if (!active) {
      if (this.burrowMarkDirty) {
        g.clear();
        this.burrowMarkDirty = false;
      }
      if (this.burrowMound?.visible) this.burrowMound.setVisible(false);
      return;
    }
    const c = this.character;
    if (burrow.phase === 'travel') {
      if (this.burrowMarkDirty) {
        g.clear();
        this.burrowMarkDirty = false;
      }
      const wobble = 1 + 0.06 * Math.sin(time / 70);
      this.burrowMound?.setTexture(SNOW_MOLE_MOUND.travel).setPosition(c.x, c.y - 6).setDisplaySize(84 * wobble, 34).setVisible(true);
      return;
    }
    g.clear();
    this.burrowMarkDirty = true;
    const t = Math.min(1, (time - burrow.at) / SNOW_MOLE.telegraphMs);
    this.burrowMound?.setTexture(SNOW_MOLE_MOUND.mark).setPosition(c.x, c.y - 8).setDisplaySize(90 + t * 18, 47).setVisible(true);
    const blink = 0.5 + 0.5 * Math.sin(time / 55);
    const { rx, ry } = SNOW_MOLE;
    g.fillStyle(0xdfe9f2, 0.35).fillEllipse(c.x, c.y, rx * 2, ry * 2);
    g.fillStyle(0xffffff, 0.3 + 0.3 * t).fillEllipse(c.x, c.y, rx * 2 * t, ry * 2 * t);
    g.lineStyle(4, 0xffb04a, 0.5 + 0.5 * blink).strokeEllipse(c.x, c.y, rx * 2, ry * 2);
  }

  /** 높은 데 붙어 있을 때 카메라가 올려다볼 자리 */
  get perch(): { x: number; y: number } | undefined { return this.character.alive ? this.skills?.perch : undefined; }

  get untouchable(): boolean {
    return this.state === 'roar' || this.kind === 'mist-weaver' || this.blink !== undefined
      || (this.state === 'skill' && !!this.skills?.untouchable)
      || (this.burrow !== undefined && this.burrow.phase !== 'rise')
      || (this.kind === 'river-fish-hunter' && this.character.sprite instanceof MonsterSprite && !this.character.sprite.riverExposed)
      || (this.character.sprite instanceof MonsterSprite && this.character.sprite.swampConcealed);
  }

  /** 보스 2페이즈 전환: 하던 공격을 멈추고 포효한 뒤 물러난다. 포효 시작과 동시에 2페이즈로 전환해 후퇴 중 재발동을 막는다. */
  startRoar(time: number): void {
    if (!this.boss || this.state === 'dead' || this.phase >= 2) return;
    this.phase = 2;
    this.skills?.cancel(time);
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
    this.skills?.clear();
    this.steelFx?.clear();
    this.footwork = undefined;
    this.bossString = undefined;
    this.strikeFx?.clear();
    this.mobFx?.clear();
    this.mobHop = undefined;
    this.airDrop = undefined;
    this.mobSpecialAttack = undefined;
    this.snailTrail = undefined;
    this.gravityDrop = undefined;
    this.character.sprite.setAlpha(1);
    this.landing = undefined;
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
    const { sprite } = this.character;
    if (sprite instanceof MonsterSprite) {
      if (this.kind === 'wall-descender') sprite.setPosition(0, 0).setScale(1).showSpecial('descender-fallen');
      else sprite.showRiverDefeat();
    }
    this.character.playDeath();
  }

  /** 적이 장면에서 영구 제거(vanish 등)될 때 소유한 Graphics·풀·캐릭터 객체를 모두 해제한다. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.kill();
    this.skills?.destroy?.();
    this.hazards?.destroy();
    this.strikeFx?.destroy();
    this.steelFx?.destroy();
    this.mobFx?.destroy();
    this.waterJet?.destroy();
    this.staggerMark.destroy();
    this.breathArea?.destroy();
    this.breathArea = undefined;
    this.telegraphG?.destroy();
    this.telegraphG = undefined;
    this.earlySlashG?.destroy();
    this.earlyStrike?.destroy();
    this.earlySlashG = undefined;
    this.burrowMark?.destroy();
    this.burrowMark = undefined;
    this.burrowMound?.destroy();
    this.burrowMound = undefined;
    for (const s of this.shotShadowPool) s.destroy();
    for (const h of this.shotHaloPool) h.destroy();
    for (const g of this.ghostPool) g.destroy();
    this.shotShadowPool.length = 0;
    this.shotHaloPool.length = 0;
    this.ghostPool.length = 0;
    this.character.destroy();
  }

  respawn(x: number, y: number): void {
    this.breathReadyAt = 0;
    this.mobReadyAt = 0;
    this.wolfHopReadyAt = 0;
    this.mobHop = undefined;
    this.airDrop = undefined;
    this.dormant = this.kind === 'moss-statue';
    this.wakeAt = undefined;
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
    const every = this.boss ? 48 : STRIKE_FEEL.ghostEveryMs;
    const max = this.boss ? 5 : STRIKE_FEEL.ghostMax;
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
    this.skills?.attackDropped?.();
    if (this.blink) this.character.setConcealed(false);
    this.blink = undefined;
    if (this.character.sprite instanceof MonsterSprite) this.character.sprite.endSpecial();
    this.deferredParry = undefined;
    this.attackStartedAt = undefined;
    this.strikeLanded = false;
    this.glintShown = false;
    this.swingCue = false;
    this.swingCued = false;
    this.lungeProgress = 0;
    this.waterJet?.clear();
    this.houndBreath = false;
    this.breathArea?.clear();
    this.bossImpactCue = undefined;
    this.mobSpecialAttack = undefined;
    this.strikeFx?.clear();
    this.mobFx?.clear();
    if (this.telegraphDirty) { this.telegraphG?.clear(); this.telegraphDirty = false; }
    if (this.earlySlashDirty) { this.earlySlashG?.clear(); this.earlySlashDirty = false; }
    this.character.sprite.setPosition(0, 0).setScale(1);
    this.earlyStrike?.hide();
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
    turn?: SkillTurn,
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

    // 2) 공격이 닿기 glintLead 전: 조준 잠금과 맞물려 안광이 번쩍인다.
    // 투사체·돌진은 '발사'가 아니라 플레이어 '도착 예상 시각'에 맞춰 안광을 띄워 보고 패링할 박자를 맞춘다.
    const impactLeadAt = immediate ? windupMs : strikeAt;
    if (!this.glintShown) {
      const distToOp = Math.hypot(opponent.x - c.x, opponent.y - c.y);
      let etaMs = impactLeadAt - elapsed;
      let deferShotGlint = false;
      if (this.shooting) {
        const shotSpeed = this.kind === 'channel-keeper' ? CHANNEL_KEEPER.cannon.speed
          : this.kind === 'shoal-toad' ? SHOAL_TOAD.shot.speed : WATER_SHOT.speed;
        const flightMs = (Math.max(0, distToOp - 35) / shotSpeed) * 1000;
        etaMs = (strikeAt - elapsed) + flightMs;
        // 멀리서 쏘는 투사체는 발사 후 비행 중 도착 직전(updateProjectile)에 안광을 띄운다.
        if (etaMs > glintLead) deferShotGlint = true;
      } else if (this.charging) {
        const totalCharge = this.skills?.chargeDistance ?? (this.boss ? BOSS.chargeDistance + BOSS.chargeOvershoot : this.kind === 'fog-crow' ? FOG_CROW.swoopDistance : chargeDistanceOf(this.kind));
        const chargeSpeed = totalCharge / Math.max(0.05, strikeMs / 1000);
        const travelMs = Math.min(strikeMs * 0.85, (Math.max(0, distToOp - 65) / Math.max(1, chargeSpeed)) * 1000);
        etaMs = (windupMs - elapsed) + travelMs;
      }
      if (!deferShotGlint && etaMs <= glintLead && (elapsed >= Math.max(0, impactLeadAt - glintLead) || this.shooting || this.charging)) {
        this.glintShown = true;
        const gx = c.x + this.aim.x * 36;
        const gy = c.y - Math.round((this.stats.height || 96) * 0.56) + this.aim.y * 12;
        onGlint?.(this, gx, gy, 'parry', Math.max(100, Math.min(glintLead, etaMs)));
      }
    }

    // 치는 순간: 근접 타격은 판정 직전(strikeMs*0.35), 원거리 발사는 발사 순간(strikeAt), 돌진은 출발 순간(windupMs)에
    // 플래시·소리·궤적을 동기화해 눈·귀·판정 박자가 어긋나지 않게 한다.
    const cock = strikeAnticipation(elapsed, windupMs) * STRIKE_FEEL.pullBack;
    const meleeLunge = !this.houndBreath && !this.jet && !this.charging && !this.shooting;
    const swingCueAt = this.shooting ? strikeAt : meleeLunge ? windupMs + strikeMs * 0.35 : windupMs;
    if (!this.swingCued && elapsed >= swingCueAt) {
      this.swingCued = true;
      this.swingCue = true;
      c.flash(0xffffff);
    }

    // 돌진·원거리 발사 지면 예고선 및 1·2장 일반 몹 경량 베기 궤적 그리기
    this.drawWindupTelegraph(elapsed, windupMs, strikeMs, returnMs, time);

    // 3) 근접 적의 전진 스텝 (몸이 겹치기 직전에 멈춘다)
    if (meleeLunge && elapsed >= windupMs) {
      if (this.lungeProgress === 0) {
        this.lungeStartX = c.x;
        this.lungeStartY = c.y;
      }
      const raw = Math.min(1, (elapsed - windupMs) / Math.max(1, strikeMs));
      const eased = this.currentStrike?.pose === 'leap' ? raw : raw * raw;
      if (eased > this.lungeProgress) {
        const stepDist = (eased - this.lungeProgress) * this.lungeDist;
        const keep = opponent.alive ? spacingStepScale(c, this.aim.x * stepDist, this.aim.y * stepDist, [opponent]) : 1;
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
        this.showStrikePose(sprite, this.currentStrike, elapsed, windupMs, strikeMs, returnMs);
      } else {
        sprite.showAttack(elapsed, windupMs, strikeMs, returnMs, this.comboIndex);
      }
      const jet = this.jet;
      if (jet) {
        if (elapsed < windupMs) jet.warn(elapsed / windupMs);
        else if (elapsed >= strikeAt) jet.fade(elapsed - strikeAt, returnMs, strikeMs);
        else {
          const hit = jet.strike(elapsed - windupMs, strikeMs);
          if (hit && !this.strikeLanded) {
            this.lastStrikeAt = time;
            this.strikeLanded = onStrike(this, hit) === true;
            if (this.state !== 'windup') return;
          }
        }
      } else if (this.charging && elapsed < windupMs) {
        const p = Math.min(1, elapsed / Math.max(1, windupMs));
        const coil = 1 - (1 - p) ** 2;
        const tremble = p > 0.72 ? Math.sin(time / 22) * (this.boss ? 3.2 : 2.2) : 0;
        const pull = (this.boss ? 22 * coil + cock * 1.6 : 12 * coil + cock);
        sprite.setPosition(-this.aim.x * pull + tremble, -this.aim.y * pull * 0.55 + (this.boss ? 5 * coil : 3 * coil));
        const sx = 1 + (this.boss ? 0.16 : 0.1) * coil;
        const sy = 1 - (this.boss ? 0.16 : 0.11) * coil;
        sprite.setScale(sx, sy);
      } else if (this.charging && elapsed >= windupMs) {
        sprite.setPosition(0, 0);
        sprite.setScale(elapsed < strikeAt ? 1.06 : 1, elapsed < strikeAt ? 0.94 : 1);
        if (elapsed < strikeAt) this.spawnGhost(time);
        // 수로지기는 몸을 말아 굴러 온다 (roll 그림 4칸을 돌린다).
        if (this.kind === 'channel-keeper') {
          if (elapsed < strikeAt) sprite.showPose('roll', Math.floor((elapsed - windupMs) / 70) % 4);
          else sprite.endPose();
        }
        const progress = Math.min(1, (elapsed - windupMs) / strikeMs);
        if (progress > this.chargeProgress) {
          const fromX = c.x, fromY = c.y;
          const totalCharge = this.skills?.chargeDistance ?? (this.boss ? BOSS.chargeDistance + BOSS.chargeOvershoot : this.kind === 'fog-crow' ? FOG_CROW.swoopDistance : chargeDistanceOf(this.kind));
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
        // 3·4장 일반 몬스터: 준비 구간 전체에 걸쳐 확실한 뒤로 당김·정점 떨림 → 폭발적 전진 타격 → 잔심 복귀
        if (this.kind === 'shoal-glider' && elapsed >= windupMs && elapsed < strikeAt) this.spawnGhost(time);
        if (elapsed < windupMs) {
          const p = 1 - (1 - Math.min(1, elapsed / Math.max(1, windupMs))) ** 2;
          const tremble = p > 0.74 ? Math.sin(time / 22) * 2.2 : 0;
          const back = 11 * p + cock * 1.15;
          sprite.setPosition(-this.aim.x * back + tremble, -this.aim.y * back * 0.42 - 4 * p)
            .setScale(1 - 0.07 * p, 1 + 0.09 * p);
        } else if (elapsed < strikeAt) {
          const p = ((elapsed - windupMs) / Math.max(1, strikeMs)) ** 0.65;
          sprite.setPosition(this.aim.x * 26 * p, this.aim.y * 12 * p + 2 * p).setScale(1 + 0.11 * p, 1 - 0.09 * p);
        } else {
          const p = 1 - (1 - Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs))) ** 2;
          sprite.setPosition(this.aim.x * 26 * (1 - p), this.aim.y * 12 * (1 - p)).setScale(1 + 0.11 * (1 - p), 1 - 0.09 * (1 - p));
        }
      } else if (meleeLunge) {
        // 1·2장 일반 근접 몹도 준비 움츠림·정점 떨림·전진 타격 신장을 명확히 보여 준다.
        if (elapsed < windupMs) {
          const p = 1 - (1 - Math.min(1, elapsed / Math.max(1, windupMs))) ** 2;
          const tremble = p > 0.74 ? Math.sin(time / 22) * 2 : 0;
          const back = 10 * p + cock;
          sprite.setPosition(-this.aim.x * back + tremble, -this.aim.y * back * 0.45 + 3 * p)
            .setScale(1 + 0.08 * p, 1 - 0.1 * p);
        } else if (elapsed < strikeAt) {
          const p = ((elapsed - windupMs) / Math.max(1, strikeMs)) ** 0.65;
          sprite.setPosition(this.aim.x * 24 * p, this.aim.y * 14 * p).setScale(1.12 - 0.04 * p, 0.9 + 0.04 * p);
        } else {
          const p = 1 - (1 - Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs))) ** 2;
          sprite.setPosition(this.aim.x * 24 * (1 - p), this.aim.y * 14 * (1 - p)).setScale(1 + 0.08 * (1 - p), 1 - 0.06 * (1 - p));
        }
      } else if (this.shooting) {
        // 원거리 슈터(물방울버섯·여울두꺼비·수로지기 대포): 발사 전 몸을 부풀려 기를 모았다가 발사 반동으로 뒤로 젖힌다.
        if (elapsed < strikeAt) {
          const p = Math.min(1, elapsed / Math.max(1, strikeAt));
          const tremble = p > 0.72 ? Math.sin(time / 24) * 2.2 : 0;
          const puff = this.kind === 'shoal-toad' ? 0.18 : 0.13;
          sprite.setPosition(-this.aim.x * 9 * p + tremble, 3 * p).setScale(1 + puff * p, 1 - puff * 0.65 * p);
        } else {
          const p = Math.min(1, (elapsed - strikeAt) / Math.max(1, returnMs));
          const recoil = 1 - p;
          sprite.setPosition(-this.aim.x * 12 * recoil, 0).setScale(0.9 + 0.1 * p, 1.12 - 0.12 * p);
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
          if (this.currentStrike) this.showStrikePose(sprite, this.currentStrike, strikeAt - 1, windupMs, strikeMs, returnMs);
          else sprite.showAttack(strikeAt - 1, windupMs, strikeMs, returnMs, this.comboIndex);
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

      // 물빛 까치(3장): 쪼기 직후 뒤로 날아 오르며 예고 번쩍임을 준 뒤 정점에서 물방울 깃 3발을 흩뿌린다.
      if (!chained && this.kind === 'water-magpie' && opponent.alive && time >= this.mobReadyAt) {
        this.mobReadyAt = time + WATER_MAGPIE.retreat.cooldownMs;
        this.attackStartedAt = undefined;
        sprite.setPosition(0, 0).setScale(1);
        if (sprite instanceof MonsterSprite) sprite.endStrike();
        c.flash(0xbef4ff);
        this.startMobHop(time, c.x - opponent.x, c.y - opponent.y, WATER_MAGPIE.retreat.distance, WATER_MAGPIE.retreat.durationMs, WATER_MAGPIE.retreat.arcHeight, 520,
          { dx: opponent.x - c.x, dy: opponent.y - c.y, fired: false });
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

      // 돌진 묶음이 끝난 자리에서 바로 제 기술로 잇는 보스 (부식의 집행자 2페이즈의 산탄)
      if (wasBossCharge && !chained && !this.deferredParry && opponent.alive && turn && this.skills?.afterCharge?.(turn)) {
        this.attackStartedAt = undefined;
        sprite.setPosition(0, 0).setScale(1);
        if (sprite instanceof MonsterSprite) sprite.endStrike();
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
      this.chainPending = chained;
      this.timer = this.attackStartedAt + endAt + (chained ? (this.boss ? BOSS.chainGapMs : ENEMY_COMBO.gapMs)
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
    return this.boss || this.promoted || isEliteKind(this.kind);
  }

  /** 보통 마물을 정예로 올린다: 숨은 굴의 수호자처럼 체력·공격력·빛깔·크기가 다르고 맞아도 잘 밀리지 않는다 */
  promote(hpScale = 1, damageScale = 1, tint?: number, scale = 1): void {
    this.promoted = true;
    this.stagger ??= createStagger(STAGGER.defaultEliteMax);
    this.character.pinHpBar();
    this.syncStaggerBar();
    if (hpScale > 0 && hpScale !== 1) {
      this.character.setMaxHp(Math.max(1, Math.round(this.character.maxHp * hpScale)), true);
      this.pressureHp = this.character.hp;
    }
    if (damageScale > 0 && damageScale !== 1) {
      (this.stats as { damage: number }).damage = Math.max(1, Math.round(this.stats.damage * damageScale));
    }
    if (scale !== 1) this.character.setScale(scale);
    if (tint !== undefined && this.character.sprite instanceof MonsterSprite) {
      this.character.sprite.dye(tint);
    }
  }

  /** 지금 치는 타의 공격력 배율: 연타의 둘째 타부터는 조금 약하다 */
  get strikeDamageScale(): number {
    // 보스 연계의 타는 타마다 정한 배율(bossStrikeHit의 damageScale)만 쓴다.
    if (this.currentStrike) return 1;
    if (this.mobSpecialAttack === 'wolf-pounce' && this.comboIndex === 0) return FROST_WOLF.pounce.damageScale;
    if (this.mobSpecialAttack === 'snail-counter') return SNAIL_SHELL.counterDamageScale;
    return (this.skills?.attackScale ?? 1) * (!this.boss && this.comboIndex > 0 ? ENEMY_COMBO.followDamageScale : 1);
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
  private trackDuringWindup(time: number, dt: number, opponent: { x: number; y: number }, area: WalkArea, turn?: SkillTurn): void {
    // 방향 고치기는 updateStrike의 지연 추적(enemyTracking.ts)이 맡는다. 여기서는 근접 연타 적이 옆자리로 다가서기만 한다.
    if (!this.comboWindups || this.boss || this.attackStartedAt === undefined || this.jet || this.charging) return;
    // 몸 둘레 휩쓸기는 제자리에서 버티며 모은다.
    if (this.currentStrike?.shape === 'around') return;
    // 준비 후반 35% 구간에는 발을 딛고 버티며 응축해 '체스 말처럼 미끄러지는' 어색함을 줄인다.
    const trackLimit = Math.min(trackLockMs(this.windupMs, this.strikeMs, false), this.windupMs * 0.65);
    if (time - this.attackStartedAt > trackLimit) return;
    if (turn && this.skills?.windupStep?.(turn)) return;
    const c = this.character;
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

  private acquireShotShadow(x: number, y: number, scaleX: number, scaleY: number): Phaser.GameObjects.Image {
    ensureMobShotArt(this.scene);
    const s = this.shotShadowPool.pop() ?? this.scene.add.image(x, y, MOB_SHOT_SHADOW_KEY).setDepth(-38).setName('mob-shot-shadow');
    return s.setPosition(x, y).setScale(scaleX, scaleY).setAlpha(0.9).setVisible(true);
  }

  private acquireShotHalo(x: number, y: number, w: number, h: number, rot: number, tint: number): Phaser.GameObjects.Image {
    ensureMobShotArt(this.scene);
    const halo = this.shotHaloPool.pop() ?? this.scene.add.image(x, y, MOB_SHOT_HALO_KEY).setOrigin(0.76, 0.5).setName('mob-shot-halo');
    return halo.setPosition(x, y).setDisplaySize(w, h).setRotation(rot).setTint(tint).setAlpha(0.88).setVisible(true);
  }

  private retireShot(shot: EnemyShot): void {
    shot.image.destroy();
    if (shot.shadow) { shot.shadow.setVisible(false); this.shotShadowPool.push(shot.shadow); }
    if (shot.halo) { shot.halo.setVisible(false); this.shotHaloPool.push(shot.halo); }
  }

  private fireProjectile(time: number): void {
    this.clearProjectile();
    const rot = Math.atan2(this.aim.y, this.aim.x);
    // 수로지기의 물대포: 크고 빠른 물줄기 (막기·패링으로 되돌려 보낼 수 있다)
    if (this.kind === 'channel-keeper' && registerKeeperShot(this.scene)) {
      const x = this.character.x + this.aim.x * 60, y = this.character.y + this.aim.y * 40;
      const image = this.scene.add.image(x, y - 70, KEEPER_SHOT_TEXTURE, 'cannon').setOrigin(0.75, 0.5).setDisplaySize(118, 50)
        .setRotation(rot).setDepth(y + 1);
      const shadow = this.acquireShotShadow(x, y, 1.55, 1.25);
      const halo = this.acquireShotHalo(x, y - 70, 140, 62, rot, 0x7ce6ff);
      halo.setDepth(y);
      this.projectiles.push({
        image, shadow, halo, glintFired: this.glintShown, x, y, dx: this.aim.x, dy: this.aim.y,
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
      .setRotation(rot).setDepth(y + 1);
    const shadow = this.acquireShotShadow(x, y, toad ? 1.15 : 0.85, toad ? 0.95 : 0.8);
    const halo = this.acquireShotHalo(x, y - 45, shotW * 1.48, shotH * 1.4, rot, toad ? 0x62e6ff : 0x8ae8ff);
    halo.setDepth(y);
    this.projectiles.push({
      image, shadow, halo, glintFired: this.glintShown, x, y, dx: this.aim.x, dy: this.aim.y,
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
    for (let idx = 0; idx < dirs.length; idx++) {
      const d = dirs[idx]!;
      const x = this.character.x + d.x * 24, y = this.character.y + d.y * 24;
      const rot = Math.atan2(d.y, d.x);
      const image = this.scene.add.image(x, y - 46, key, 'bead').setOrigin(0.8, 0.5).setDisplaySize(50, 20)
        .setRotation(rot).setDepth(y + 1);
      const shadow = this.acquireShotShadow(x, y, 0.82, 0.72);
      const halo = this.acquireShotHalo(x, y - 46, 72, 28, rot, 0x9cf0ff);
      halo.setDepth(y);
      this.projectiles.push({
        image, shadow, halo, glintFired: idx !== 1, x, y, dx: d.x, dy: d.y,
        expires: time + F.lifetimeMs, speed: F.speed,
        radiusX: F.radiusX, radiusY: F.radiusY, damageScale: F.damageScale, yOffset: 46,
      });
    }
  }

  private updateProjectile(time: number, dt: number, player: Character, area: WalkArea,
    onStrike: (enemy: Enemy, hit?: EnemyHit) => boolean | void, onGlint?: GlintHandler): void {
    if (!this.projectiles.length) return;
    const hit = this.shotHitBuf;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const shot = this.projectiles[i]!;
      if (time >= shot.expires || !player.alive) {
        if (player.alive) shot.splash?.(shot.x, shot.y, time);
        this.retireShot(shot);
        this.projectiles.splice(i, 1);
        continue;
      }
      const x = shot.x + shot.dx * shot.speed * dt, y = shot.y + shot.dy * shot.speed * dt;
      if (!area.hasClearPath(shot.x, shot.y, x, y)) {
        shot.splash?.(shot.x, shot.y, time);
        this.retireShot(shot);
        this.projectiles.splice(i, 1);
        continue;
      }
      // 도착 기준 패링 안광: 비행 중인 투사체가 플레이어 정면 도달 직전(glintLeadMs)에 들어오면 딱 맞춰 번쩍인다.
      if (!shot.glintFired && onGlint && player.alive) {
        const px = player.x - x, py = player.y - y;
        const ahead = px * shot.dx + py * shot.dy;
        const perp = Math.abs(px * -shot.dy + py * shot.dx);
        if (ahead > 18 && perp <= shot.radiusY + 95) {
          const etaMs = (ahead / shot.speed) * 1000;
          if (etaMs <= BLOCK.glintLeadMs) {
            shot.glintFired = true;
            onGlint(this, x + shot.dx * 18, y - shot.yOffset + shot.dy * 10, 'parry', Math.max(90, etaMs));
          }
        }
      }
      hit.fromX = shot.x; hit.fromY = shot.y; hit.toX = x; hit.toY = y;
      hit.radiusX = shot.radiusX; hit.radiusY = shot.radiusY; hit.dx = shot.dx; hit.dy = shot.dy;
      hit.damageScale = shot.damageScale;
      this.lastStrikeAt = time;
      const consumed = onStrike(this, hit) === true;
      if (consumed || enemyHitReaches(hit, player.x, player.y)) {
        if (this.character.alive) shot.splash?.(x, y, time);
        this.retireShot(shot);
        this.projectiles.splice(i, 1);
        continue;
      }
      shot.x = x; shot.y = y;
      const depth = Math.round(y) + 1;
      shot.image.setPosition(x, y - shot.yOffset);
      if (shot.image.depth !== depth) shot.image.setDepth(depth);
      shot.shadow?.setPosition(x, y);
      if (shot.halo) {
        shot.halo.setPosition(x, y - shot.yOffset);
        if (shot.halo.depth !== depth - 1) shot.halo.setDepth(depth - 1);
      }
      shot.animate?.(time);
    }
  }

  private clearProjectile(): void {
    for (const p of this.projectiles) this.retireShot(p);
    this.projectiles.length = 0;
  }

  // ---------------------------------------------------------------- 3·4장 일반 몬스터 고유 기믹 (combat/mobPatterns.ts)

  private startMobHop(
    time: number, dx: number, dy: number, distance: number, durationMs: number, arcHeight: number, recoverMs: number,
    feathers?: { dx: number; dy: number; fired: boolean },
  ): void {
    const len = Math.hypot(dx, dy) || 1;
    this.state = 'mob-hop';
    this.mobHop = { start: time, durationMs, dirX: dx / len, dirY: dy / len, distance, arcHeight, progress: 0, recoverMs, feathers };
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
    // 물빛 까치: 도약 정점(p >= 0.42)에서 부채꼴 깃을 발사해 0ms 즉발 기습을 없앤다.
    if (hop.feathers && !hop.feathers.fired && p >= 0.42) {
      hop.feathers.fired = true;
      this.fireMagpieFeathers(time, hop.feathers.dx, hop.feathers.dy);
      this.swingCue = true;
    }
    if (p < 0.85) this.spawnGhost(time);
    if (p >= 1) {
      c.sprite.setPosition(0, 0).setScale(1);
      this.mobHop = undefined;
      this.state = 'recover';
      this.timer = time + hop.recoverMs;
    }
  }

  /** 돌진 경로 예고선, 원거리 조준선·총구 모으기, 1·2장 일반 근접 몹 베기 궤적을 가볍게 그린다. */
  private drawWindupTelegraph(elapsed: number, windupMs: number, strikeMs: number, returnMs: number, time: number): void {
    const c = this.character;
    if (this.telegraphDirty) { this.telegraphG?.clear(); this.telegraphDirty = false; }
    if (this.earlySlashDirty) { this.earlySlashG?.clear(); this.earlySlashDirty = false; }
    this.earlyStrike?.hide();
    const blink = 0.5 + 0.5 * Math.sin(time / 48);

    // 1) 돌진형(집행자 포함): 준비 중 바닥에 돌진 경로 띠와 방향선을 선명히 표시한다.
    if (this.charging && elapsed < windupMs) {
      const g = this.telegraphG ??= this.scene.add.graphics().setDepth(-39).setName('enemy-telegraph');
      this.telegraphDirty = true;
      const p = Math.min(1, elapsed / Math.max(1, windupMs));
      const total = this.skills?.chargeDistance ?? (this.boss ? BOSS.chargeDistance + BOSS.chargeOvershoot : this.kind === 'fog-crow' ? FOG_CROW.swoopDistance : chargeDistanceOf(this.kind));
      const halfW = this.kind === 'fog-crow' ? 28 : this.kind === 'channel-keeper' ? 48 : this.boss ? 50 : 34;
      const nx = -this.aim.y * halfW, ny = this.aim.x * halfW * VERTICAL_SPEED_RATIO;
      const ex = c.x + this.aim.x * total, ey = c.y + this.aim.y * total;
      const col = this.boss ? 0xd28cff : 0xffc66e;
      g.fillStyle(col, 0.1 + 0.14 * p).beginPath()
        .moveTo(c.x + nx, c.y + ny).lineTo(ex + nx * 0.85, ey + ny * 0.85)
        .lineTo(ex - nx * 0.85, ey - ny * 0.85).lineTo(c.x - nx, c.y - ny).closePath().fillPath();
      g.lineStyle(2.5, col, 0.35 + 0.45 * blink)
        .lineBetween(c.x + nx, c.y + ny, ex + nx * 0.85, ey + ny * 0.85)
        .lineBetween(c.x - nx, c.y - ny, ex - nx * 0.85, ey - ny * 0.85);
      // 진행 막대(차오르며 출발 박자를 알려 준다)
      const progX = c.x + this.aim.x * total * p, progY = c.y + this.aim.y * total * p;
      g.lineStyle(3.5, 0xffffff, 0.5 + 0.35 * p).lineBetween(c.x, c.y, progX, progY);
      return;
    }

    // 2) 원거리 슈터(물방울버섯·여울두꺼비·수로지기 대포): 발사 전 조준선과 총구 기 모으기
    if (this.shooting && elapsed < windupMs + strikeMs) {
      const g = this.telegraphG ??= this.scene.add.graphics().setDepth(-39).setName('enemy-telegraph');
      this.telegraphDirty = true;
      const p = Math.min(1, elapsed / Math.max(1, windupMs + strikeMs));
      const len = this.kind === 'channel-keeper' ? 460 : 360;
      const yOff = this.kind === 'channel-keeper' ? 70 : 45;
      const sx = c.x + this.aim.x * 26, sy = c.y + this.aim.y * 18;
      const ex = sx + this.aim.x * len, ey = sy + this.aim.y * len;
      g.lineStyle(3.5, 0x6ee4ff, 0.16 + 0.34 * p).lineBetween(sx, sy, ex, ey);
      g.lineStyle(1.5, 0xe8fbff, 0.25 + 0.55 * blink).lineBetween(sx, sy, sx + this.aim.x * len * p, sy + this.aim.y * len * p);
      // 총구 응축 구슬(공중 높이)
      const sg = this.earlySlashG ??= this.scene.add.graphics().setName('enemy-early-fx');
      this.earlySlashDirty = true;
      const d = Math.round(c.y) + 2;
      if (sg.depth !== d) sg.setDepth(d);
      const r = 4 + 10 * p;
      sg.fillStyle(0x6ee4ff, 0.32 + 0.35 * p).fillCircle(sx, sy - yOff, r * 1.45);
      sg.fillStyle(0xf2fdff, 0.75 + 0.25 * blink).fillCircle(sx, sy - yOff, r * 0.65);
      return;
    }

    // 3) 1·2장 일반 근접 몹(mobFx·strikeFx 없음): 타격 순간 선명한 초승달 베기 궤적을 더해 공격 모션을 분명히 한다.
    if (!this.mobFx && !this.strikeFx && !this.houndBreath && !this.jet && elapsed >= windupMs) {
      const after = elapsed - windupMs;
      const span = strikeMs + returnMs * 0.65;
      if (after >= span) return;
      const t = after / Math.max(1, span);
      if (this.earlyStrike) {
        this.earlyStrike.draw(c, this.aim, this.stats.height, t);
        return;
      }
      const sg = this.earlySlashG ??= this.scene.add.graphics().setName('enemy-early-fx');
      this.earlySlashDirty = true;
      const d = Math.round(c.y) + 2;
      if (sg.depth !== d) sg.setDepth(d);
      const swing = Math.min(1, t / 0.38);
      const fade = t < 0.38 ? 1 : 1 - (t - 0.38) / 0.62;
      const base = Math.atan2(this.aim.y, this.aim.x);
      const side = this.comboIndex % 2 === 0 ? 1 : -1;
      const cy = c.y - (this.stats.height || 92) * 0.44;
      const reach = Math.max(70, (this.stats.height || 92) * 0.88);
      const from = base - side * 1.0, to = from + side * 2.0 * swing;
      const steps = 8;
      const poly = this.earlySlashPoly;
      for (let i = 0; i <= steps; i++) {
        const a = from + (to - from) * (i / steps);
        const thick = Math.sin((i / steps) * Math.PI) * 9 + 2;
        const r0 = reach * 0.66 - thick, r1 = reach * 0.66 + thick * 0.45;
        const cos = Math.cos(a), sin = Math.sin(a) * VERTICAL_SPEED_RATIO;
        const rev = steps * 2 + 1 - i;
        poly[i]!.x = c.x + cos * r1; poly[i]!.y = cy + sin * r1;
        poly[rev]!.x = c.x + cos * r0; poly[rev]!.y = cy + sin * r0;
      }
      sg.fillStyle(0x16101c, 0.44 * fade).fillPoints(poly as unknown as Phaser.Math.Vector2[], true);
      sg.fillStyle(this.color, 0.72 * fade).fillPoints(poly as unknown as Phaser.Math.Vector2[], true);
      sg.lineStyle(2, 0xffffff, 0.85 * fade).strokePoints(poly.slice(0, steps + 1) as unknown as Phaser.Math.Vector2[], false);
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
  private updateAirDrop(
    time: number, dt: number, player: Character, opponent: { x: number; y: number; alive: boolean },
    area: WalkArea, onHazard?: HazardHandler, onGlint?: GlintHandler,
  ): void {
    const drop = this.airDrop;
    const c = this.character;
    if (!drop) {
      this.state = 'chase';
      return;
    }
    const W = airDropOf(this.kind)!;
    const elapsed = time - drop.at;
    const bat = this.kind === 'frost-bat' && c.sprite instanceof MonsterSprite ? c.sprite : undefined;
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
        this.airDrop = { phase: 'telegraph', at: time, targetX: c.x, targetY: c.y };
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
        this.airDrop = { phase: 'slam', at: time, targetX: drop.targetX, targetY: drop.targetY };
      }
      return;
    }
    if (drop.phase === 'slam') {
      bat?.showPose('dive', 0);
      const p = Math.min(1, elapsed / W.slamMs);
      c.sprite.setPosition(0, -W.hoverHeight * (1 - p * p));
      if (p < 1) return;
      c.sprite.setPosition(0, 0).setScale(1.24, 0.76);
      c.flash(0xdce4ff);
      this.lastStrikeAt = time;
      if (this.kind === 'drifting-weight') this.gravityDrop = { x: c.x, y: c.y };
      const hit = player.alive && insideMobEllipse(c.x, c.y, W.rx, W.ry, player.x, player.y);
      const len = Math.hypot(player.x - c.x, player.y - c.y) || 1;
      onHazard?.(this, W.hazard, hit, (player.x - c.x) / len, (player.y - c.y) / len);
      this.airDrop = { phase: 'recover', at: time, targetX: c.x, targetY: c.y };
      return;
    }
    const p = Math.min(1, elapsed / W.recoverMs);
    if (p < .55) bat?.showPose('dive', 1);
    else bat?.endPose();
    const settle = Math.min(1, p * 2.5);
    c.sprite.setPosition(0, 0).setScale(1.24 - 0.24 * settle, 0.76 + 0.24 * settle);
    if (p >= 1) {
      this.airDrop = undefined;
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
    if (this.state === 'air-drop' && this.airDrop) {
      const W = airDropOf(this.kind)!;
      const elapsed = time - this.airDrop.at;
      if (this.airDrop.phase === 'telegraph') {
        fx.dropTelegraph(c.x, c.y, W.rx, W.ry, Math.min(1, elapsed / W.telegraphMs), time);
      } else if (this.airDrop.phase === 'recover') {
        if (this.kind !== 'frost-bat' || !fx.frostBatImpact(c.x, c.y, elapsed)) {
          fx.impactRing(c.x, c.y, W.rx * 1.1, W.ry * 1.1, Math.min(1, elapsed / 320));
        }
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
    if (this.mobSpecialAttack === 'rock-counter' && fx.rockCounter(c.x, c.y, this.aim, after, this.strikeMs, this.stats.returnMs)) return;
    if (this.mobSpecialAttack === 'rock-counter' && after >= this.strikeMs) {
      fx.impactRing(c.x + this.aim.x * 52, c.y + this.aim.y * 28, ROCK_SHELL.rx, ROCK_SHELL.ry, (after - this.strikeMs) / Math.max(1, this.stats.returnMs));
      return;
    }
    if (this.kind === 'moss-statue') {
      fx.wake(c.x, c.y, height, this.aim, after / Math.max(1, this.strikeMs));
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
    return this.state === 'windup' ? this.currentStrike?.pose : this.state === 'skill' ? this.skills?.strikePose : undefined;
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

  /** 받아치거나 흘리면 크게 무너지는 큰 돌진 중인지 (곰의 도약 덮치기와 수레 돌진) */
  get heavyRush(): boolean {
    return !!this.skills?.heavyRush;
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

  /** 연계 하나를 시작한다 (한 번에 기술 하나: 연계가 곧 기술이다). 타마다 패링은 기존 연타 규칙을 따른다. */
  private beginBossString(time: number, string: readonly BossStrike[], dx: number, dy: number): void {
    // 쳐내는 휩쓸기는 세지 않는다: 정해진 연계만 센다.
    if (this.moves && hasBossString(this.moves, string)) this.stringsSinceSkill++;
    this.footwork = undefined;
    this.bossString = string;
    this.chainPending = false;
    this.beginCombo(time, string.map(s => s.windupMs), dx, dy);
  }

  /** 연타 묶음을 첫 타부터 친다 (windups는 타마다의 예비 동작) */
  private beginCombo(time: number, windups: ComboPattern, dx: number, dy: number): void {
    this.comboWindups = windups;
    this.comboIndex = 0;
    this.chainTotal = windups.length;
    this.chainLeft = windups.length - 1;
    this.comboParries = 0;
    this.beginWindup(time, dx, dy);
  }

  /** 빈틈에 맞은 것과 몸 곁에 붙은 것을 센다. 공격·포효 중이나 기절 중에는 세지 않는다. */
  private trackPressure(time: number, distance: number): void {
    const hp = this.character.hp;
    const busy = this.state === 'windup' || this.state === 'skill' || this.state === 'roar' || this.state === 'retreat'
      || this.chainPending;
    const stunned = this.staggerStunned || time < this.parryStunUntil;
    if (busy) this.openSince = undefined;
    else this.openSince ??= time;
    const { punish } = this.moves!;
    if (!punish) return;
    if (hp < this.pressureHp && !busy && !stunned) this.pressure = notePressureHit(this.pressure, time, punish);
    this.pressureHp = hp;
    if (busy || stunned) {
      if (this.pressure.closeSince !== undefined) this.pressure = { ...this.pressure, closeSince: undefined };
    } else {
      this.pressure = noteCloseness(this.pressure, time, distance, punish);
    }
  }

  /** 쳐낼 차례면 몸 둘레 휩쓸기를 시작하고 true */
  private tryPunish(time: number, dx: number, dy: number): boolean {
    const punish = this.moves?.punish;
    if (!punish) return false;
    const open = this.openSince === undefined ? 0 : time - this.openSince;
    if (!punishDue(this.pressure, time, open, punish)) return false;
    this.pressure = spendPunish(time, punish);
    this.beginBossString(time, [punish.strike], dx, dy);
    return true;
  }

  /** 거리를 재다가 상대가 계속 붙어 있으면 연계로 밀고 들어오고 true */
  private tryPressOn(time: number, dx: number, dy: number, area: WalkArea): boolean {
    const m = this.moves;
    if (!m || this.openSince === undefined) return false;
    const c = this.character, distance = Math.hypot(dx, dy);
    // 제 기술 차례면 쫓기로 넘겨 기술을 고르게 한다 (기술은 쫓는 동안에 고른다).
    if (this.skills?.due(time) && time - this.openSince >= (m.pressOnMs ?? Infinity)) {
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
   * - front(전진 할퀴기·베기·들이받기): 뒤로 젖히며 장전 → 낮고 길게 늘어나며 앞으로 쏠린다.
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

  /** 연계 타의 그림 자세 (제 그림이 있는 보스는 기술 객체가 그린다) */
  private showStrikePose(sprite: MonsterSprite, blow: BossStrike, elapsed: number, windup: number, strike: number, recovery: number): void {
    if (!this.skills?.showStrikePose?.(blow, elapsed, windup, strike, recovery)) sprite.showAttack(elapsed, windup, strike, recovery);
  }

  /** 보스 기술과 연계 타의 궤적 (combat/BossStrikeFx.ts). */
  private drawStrikeFx(time: number): void {
    const fx = this.strikeFx;
    if (!fx) return;
    const c = this.character;
    const height = this.stats.height || 200;
    if (this.state === 'skill' && this.skills?.paintCast?.(fx, time)) return;
    const strike = this.state === 'windup' && this.attackStartedAt !== undefined ? this.currentStrike : undefined;
    if (!strike || this.attackStartedAt === undefined) {
      fx.clear();
      this.steelFx?.clear();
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
    if (strike.pose === 'rush' && after < this.strikeMs) {
      fx.rush(c.x, c.y, height, this.aim, after / this.strikeMs);
      this.spawnGhost(time);
      return;
    }
    const from = strike.pose === 'rush' ? this.strikeMs * 0.7 : 0;
    const side = this.comboIndex % 2 === 0 ? 1 : -1;
    if (this.moves?.theme === 'steel') {
      this.steelFx?.slash(c.x, c.y, height, this.aim, (after - from) / (span - from), side, strike.reach + 65);
      return;
    }
    fx.claw(c.x, c.y, height, this.aim, (after - from) / (span - from), side, strike.reach + 70, (this.strikeMs - from) / (span - from));
  }

  /** 이 적의 거리 재기 방식 (부식의 집행자와 루안만) */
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
    // 루안·집행자가 날렵하게 뒤로 빠질 때 잔상을 남겨 칼싸움 리듬감을 살린다.
    if (fw.move === 'back' && step > 0 && !blocked) this.spawnGhost(time);
    const dx = opponent.x - c.x, dy = opponent.y - c.y;
    // 몸은 늘 주인공을 본다.
    c.setMotion(step > 0 && !blocked, dx);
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
    if (this.rooted || distance < 6) {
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
