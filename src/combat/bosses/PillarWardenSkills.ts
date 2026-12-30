import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import {
  PILLAR_WARDEN, WATCH_MS, aroundPillars, asideTether, beamAt, beamLights, crackedPillarNear, inBeamFoot, insideRaise, nextWardenSkill, openBeam,
  pillarSpots, rammedPillar, ringOut, shardDirections, shelterFor, standFall, standFloor, standQuakeMs, standSpots, tetherHit, tetherLines,
  type Pillar, type TetherLine, type WardenSkill, type WatchBeam,
} from '../pillarWarden.ts';
import { CAST_GRIP, CHANNEL_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { PillarWardenPainter } from './PillarWardenPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 석주 파수꾼이 지금 쓰는 기술. open은 가슴이 열려 무너진 동안이다 */
export interface WardenCast {
  skill: WardenSkill | 'open';
  step: 'cast' | 'telegraph' | 'burst' | 'walk' | 'windup' | 'run' | 'strike' | 'turn' | 'recover' | 'open';
  at: number;
  /** 기둥이 솟을 자리들 */
  spots?: readonly Vec[];
  /** 울림이나 3연타 주먹을 몇 번째 치는지 (0부터) */
  strike?: number;
  /** 2페이즈 3연타 중 정밀 패링 성공 횟수 */
  parries?: number;
  /** 달리거나 내디딘 거리 */
  ran?: number;
  landed?: boolean;
  openMs?: number;
  /** 왜 가슴이 열렸는지: 돌진 충돌, 돌주먹 정밀 패링, 3연타 차지 패링, 살피는 빛 소진, 파편 반사 */
  openWhy?: 'ram' | 'fist' | 'fist-charge' | 'watch' | 'shard';
  /** 살피는 빛: 도는 빛줄기, 지금 시온을 숨겨 주는 기둥, 마지막으로 비춘 때 */
  beam?: WatchBeam;
  cover?: Pillar;
  litAt?: number;
  /** 버티는 동안의 돌진이 차지 패링에 멈췄다: 기둥 하나 몫이 아직 남았다 */
  stopped?: boolean;
  /** 금 간 기둥 후려치기 대상 기둥 */
  targetPillar?: Pillar;
  /** 기둥 공명선 현재 선분들과 계산 시점 기둥 수 */
  tethers?: readonly TetherLine[];
  tetherCount?: number;
  /** 2페이즈 연쇄 추적 기둥 진행 여부와 남은 솟구침 수 */
  chase?: boolean;
  chaseLeft?: number;
}

/** 부서진 기둥에서 날아가는 돌파편 */
export interface WardenShard extends Vec { dx: number; dy: number; gone: number; speed: number; core: boolean }

const FIRST_STEP = { raise: 'cast', quake: 'cast', ram: 'windup', fist: 'windup', watch: 'cast', stand: 'cast', shatter: 'walk', tether: 'cast', open: 'open' } as const;
const W = PILLAR_WARDEN;
const WAKE_MS = 780;

/** 석주 파수꾼 (8장, 규칙은 pillarWarden.ts): 기둥 세우기, 성소의 울림, 석벽 돌진, 돌주먹, 살피는 빛, 마지막 버티기 */
export class PillarWardenSkills extends SkillCaster<WardenCast> {
  /** 서 있는 기둥들 */
  readonly pillars: Pillar[] = [];
  /** 금 간 기둥을 부숴 날린 돌파편들 */
  readonly shards: WardenShard[] = [];
  /** 싸움이 벌어지는 결계 (싸움 encounters/PillarWarden.ts가 정한다) */
  arena?: Arena;
  private readonly painter: PillarWardenPainter;
  private readonly used: WardenSkill[] = [];
  private usedPhase = 1;
  private wakeAt = -Infinity;
  private lastStand = false;
  /** 지금 시온에게 닿는지 묻고 있는 파편과, 되받아친 핵심 파편이 몸에 닿기를 기다리는 때 */
  private landing?: WardenShard;
  private shardReflectUntil = 0;

  constructor(body: BossBody, painter: PillarWardenPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number {
    return this.lastStand ? W.stand.restMs : W.restMs[this.body.phase - 1]!;
  }

  /** 마지막 버티기가 시작됐다 (기둥 여섯이 솟은 뒤로 끝까지) */
  get standing(): boolean { return this.lastStand; }
  /** 버티는 동안 기둥이 모두 무너졌다: 시온이 버텨 냈다 */
  get outlasted(): boolean { return this.lastStand && this.pillars.length === 0; }

  private get standDue(): boolean {
    const { hp, maxHp } = this.body.character;
    return !this.lastStand && this.body.phase === 2 && hp <= standFloor(maxHp);
  }

  override get grip(): SkillGrip {
    if (this.cast?.skill === 'stand') return CHANNEL_GRIP;
    return this.cast?.step === 'open' || this.cast?.step === 'recover' ? OPEN_GRIP : CAST_GRIP;
  }

  /** 가슴이 열렸다: 돌 몸이 칼을 막아 주지 못한다 */
  get opened(): boolean {
    return this.cast?.step === 'open' || this.body.stunned;
  }

  get damageTakenScale(): number {
    return this.opened ? W.damageTaken.open : W.damageTaken.closed;
  }

  /** 달리는 동안은 흘리면 크게 미끄러진다 */
  get heavyRush(): boolean {
    return this.cast?.step === 'run';
  }

  start(time: number): void {
    this.readyAt = time + W.firstSkillMs;
    this.wakeAt = time;
    this.body.sprite?.showPose('warden-wake', 0);
  }

  choose({ time, opponent }: SkillTurn): boolean {
    if (!opponent.alive) return false;
    const { phase } = this.body;
    // 2페이즈에 들면 차례를 처음부터 다시 센다.
    if (phase !== this.usedPhase) { this.usedPhase = phase; this.used.length = 0; }
    const { dx, dy } = this.toward(opponent);
    const skill = nextWardenSkill({ now: time, readyAt: this.readyAt, distance: Math.hypot(dx, dy), phase, pillars: this.pillars, recent: this.used,
      standDue: this.standDue, standing: this.lastStand });
    if (!skill) return false;
    this.used.push(skill);
    this.begin({ skill, step: FIRST_STEP[skill], at: time, strike: 0, ran: 0 }, dx, dy);
    return true;
  }

  /** 기술 사이: 멀리 떨어져 있으면 잔상을 남기며 보폭을 넓혀 빠르게 거리를 좁힌다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this;
    const { character: c, stats, sprite } = body;
    const { dx, dy } = this.toward(opponent);
    const dist = Math.hypot(dx, dy);
    if (!opponent.alive || dist <= W.walkStop) {
      c.setMotion(false, dx);
      sprite?.setMovement(dx, dy);
      return true;
    }
    const stride = dist > 280 ? 1.55 : 1.15;
    const goal = aroundPillars(c, opponent, this.pillars);
    if (body.stepToward(goal.x, goal.y, stats.speed * stride * body.speedScale(time) * dt, area, opponent) && dist > 280) {
      body.ghost(time);
    }
    return true;
  }

  /** 돌주먹 정밀 패링: 1페이즈는 즉시 개방, 2페이즈 3연타는 1·2타를 이어가고 3타까지 다 받아 내면 개방 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || cast?.skill !== 'fist' || cast.step !== 'strike') return false;
    if (this.body.phase === 1) {
      this.breakOpen(cast, time, W.fist.openMs, 'fist');
      return true;
    }
    const round = cast.strike ?? 0;
    cast.parries = (cast.parries ?? 0) + 1;
    this.painter.impact('parry', { x: this.body.character.x + this.body.aim.x * 60, y: this.body.character.y - 90 }, time, this.body.character.y + 4);
    if (round < W.fist.combo.length - 1) return false;
    if (cast.parries >= W.fist.combo.length) {
      this.breakOpen(cast, time, W.fist.openMs, 'fist');
      return true;
    }
    return false;
  }

  /**
   * 차지 패링 대응:
   * - 버티는 동안 돌진을 세우면 그 자리에 멈추고 기둥 하나 몫이 지나간다.
   * - 2페이즈 3연타 주먹의 마지막 파쇄 내려찍기를 차지 패링하면 팔이 크게 튕겨 가슴이 오래 열린다.
   */
  unbound(time: number): boolean {
    const { cast } = this;
    if (this.lastStand && cast?.skill === 'ram' && cast.step === 'run') {
      this.next(cast, 'recover', time, { stopped: true });
      return true;
    }
    if (!this.lastStand && this.body.phase === 2 && cast?.skill === 'fist'
      && (cast.strike ?? 0) === W.fist.combo.length - 1 && (cast.step === 'strike' || cast.step === 'windup')) {
      this.painter.impact('charge-parry', { x: this.body.character.x + this.body.aim.x * 60, y: this.body.character.y - 90 }, time, this.body.character.y + 4);
      this.breakOpen(cast, time, W.fist.comboOpenMs, 'fist-charge');
      return true;
    }
    return false;
  }

  /** 파편을 받아쳤다: 부서진 기둥이 아니라 파수꾼에게 날아간다. 가슴을 여는 것은 핵심 파편뿐이다 */
  shotParried(time: number): Vec {
    if (this.landing?.core) this.shardReflectUntil = time + W.shatter.reflectWindowMs;
    return this.body.character;
  }

  /** 금 간 기둥 파편을 정밀 패링으로 되돌려 맞혔다: 가슴이 즉시 크게 열린다 */
  reflected(time: number): boolean {
    if (this.lastStand || this.cast?.skill === 'stand' || time > this.shardReflectUntil) return false;
    this.shardReflectUntil = 0;
    this.shards.length = 0;
    this.painter.impact('collision', { x: this.body.character.x, y: this.body.character.y - 90 }, time, this.body.character.y + 4);
    if (this.cast) this.breakOpen(this.cast, time, W.shatter.openMs, 'shard');
    else this.begin({ skill: 'open', step: 'open', at: time, openMs: W.shatter.openMs, openWhy: 'shard' }, this.body.aim.x, this.body.aim.y);
    return true;
  }

  /** 날아가는 돌파편을 매 프레임 갱신한다 (기술이 끝나도 날아가던 파편은 끝까지 간다) */
  linger(turn: SkillTurn): void {
    const { shards } = this, S = W.shatter;
    for (let i = shards.length - 1; i >= 0; i--) {
      const shard = shards[i]!, from = { x: shard.x, y: shard.y }, step = shard.speed * turn.dt;
      shard.x += shard.dx * step;
      shard.y += shard.dy * step;
      shard.gone += step;
      this.landing = shard;
      const hit = turn.strike({
        fromX: from.x, fromY: from.y, toX: shard.x, toY: shard.y,
        radiusX: S.rx, radiusY: S.ry, dx: shard.dx, dy: shard.dy,
        damageScale: shard.core ? S.coreDamageScale : S.damageScale,
      });
      this.landing = undefined;
      if ((hit || shard.gone >= S.range) && shards[i] === shard) {
        if (!hit) this.painter.impact('crumble', shard, turn.time, shard.y + 2);
        shards.splice(i, 1);
      }
    }
  }

  parryImpact(at: Vec, time: number, charge: boolean): void {
    this.painter.impact(charge ? 'charge-parry' : 'parry', at, time, this.body.character.y + 4);
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, height: body.stats.height, aim: body.aim, cast: this.cast, pillars: this.pillars, shards: this.shards, opened: this.opened, arena: this.arena, phase: body.phase,
      quakeMs: this.cast ? this.quakeMs(this.cast) : 0, ramWindupMs: this.ramWindupMs }, time);
  }

  /** 싸움이 끝났다: 서 있던 기둥과 파편이 모두 가라앉는다 */
  override clear(): void {
    super.clear();
    this.body.sprite?.endPose();
    this.pillars.length = 0;
    this.shards.length = 0;
    this.shardReflectUntil = 0;
    this.painter.clear();
  }

  destroy(): void {
    this.clear();
    this.painter.destroy();
  }

  protected override dropped(): void {
    super.dropped();
    this.body.sprite?.setPosition?.(0, 0);
    this.body.sprite?.setScale?.(1);
    this.body.sprite?.endStrike();
    this.painter.settle();
  }

  protected run(cast: WardenCast, turn: SkillTurn): void {
    const { time } = turn, elapsed = time - cast.at;
    this.body.character.setMotion(cast.step === 'run' || cast.step === 'walk', this.body.aim.x);
    if (cast.step === 'open') {
      // 버틸 때가 되면 열린 가슴부터 닫는다.
      if (elapsed >= cast.openMs! || this.standDue) this.finish(time, 200);
      return;
    }
    switch (cast.skill) {
      case 'raise': return this.raise(cast, turn, elapsed);
      case 'quake': return this.quake(cast, turn, elapsed);
      case 'ram': return this.ram(cast, turn, elapsed);
      case 'fist': return this.fist(cast, turn, elapsed);
      case 'watch': return this.watch(cast, turn, elapsed);
      case 'stand': return this.stand(cast, turn, elapsed);
      case 'shatter': return this.shatter(cast, turn, elapsed);
      case 'tether': return this.tether(cast, turn, elapsed);
    }
  }

  /** 기둥 세우기: 1페이즈는 단발, 2페이즈는 시온 발밑을 연달아 쫓아 솟구치며 여유 기둥이 있으면 즉시 파편 후려치기로 연계한다 */
  private raise(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, opponent } = turn, { character: c, phase } = this.body, R = W.raise;
    if (cast.step === 'cast') {
      this.trackAim(turn);
      const waitMs = cast.chase ? R.chaseGapMs : R.castMs;
      if (elapsed < waitMs) return;
      if (!this.arena) { this.finish(time, R.recoverMs); return; }
      if (phase === 2 && !this.lastStand) {
        const room = W.raise.max - this.pillars.length;
        const left = cast.chase ? (cast.chaseLeft ?? 0) : Math.min(R.count[1], room);
        const spots = left > 0 ? pillarSpots(opponent, c, this.pillars, 1, this.arena) : [];
        if (spots.length === 0) { this.finish(time, R.recoverMs); return; }
        this.open(cast);
        this.next(cast, 'telegraph', time, { spots, chase: true, chaseLeft: left - 1 });
        return;
      }
      const spots = pillarSpots(opponent, c, this.pillars, phase, this.arena);
      if (spots.length === 0) this.finish(time, R.recoverMs);
      else this.next(cast, 'telegraph', time, { spots });
      return;
    }
    if (cast.step === 'telegraph') {
      const teleMs = cast.chase ? R.chaseTelegraphMs : R.telegraphMs;
      this.dodgeGlint(turn, teleMs - elapsed);
      if (elapsed < teleMs) return;
      this.erupt(cast, turn);
      return;
    }
    if (cast.chase && (cast.chaseLeft ?? 0) > 0 && this.pillars.length < W.raise.max && elapsed >= R.chaseGapMs) {
      this.next(cast, 'cast', time);
      return;
    }
    if (cast.chase && elapsed >= R.chaseGapMs + 80) {
      // 기둥이 충분히 서 있거나 금 간 기둥이 있으면 곧장 파편 후려치기(3발 부채꼴, 핵심 파편 반사 가능)로 매끄럽게 연계한다.
      const target = crackedPillarNear(c, this.pillars) ?? (this.pillars.length >= 3 ? this.pillars[this.pillars.length - 1] : undefined);
      if (target && opponent.alive) {
        this.aimAt(opponent.x - target.x, opponent.y - target.y);
        cast.skill = 'shatter';
        cast.chase = false;
        this.open(cast);
        this.next(cast, 'windup', time, { targetPillar: target, spots: undefined });
        return;
      }
    }
    if (elapsed >= R.recoverMs) this.finish(time, 80);
  }

  /** 예고한 자리마다 기둥이 솟는다 */
  private erupt(cast: WardenCast, turn: SkillTurn): void {
    const { player } = turn;
    this.next(cast, 'burst', turn.time);
    this.body.cueSwing();
    const under = cast.spots!.find(p => player.alive && insideRaise(p, player));
    for (const p of cast.spots!) this.pillars.push({ x: p.x, y: p.y, cracked: false });
    const away = under && player.x === under.x && player.y === under.y ? this.toward(player) : under && this.from(under, player);
    turn.blow('raise', !!under, away?.dirX ?? 0, away?.dirY ?? 0);
  }

  /** 마지막 버티기: 서 있던 기둥을 모두 허물고 여섯을 새로 세운다. 그 뒤는 돌진과 울림이 번갈아 온다 */
  private stand(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time } = turn, S = W.stand;
    if (cast.step === 'cast') {
      if (elapsed < S.castMs || !this.arena) return;
      this.painter.crumble(this.pillars.splice(0), time);
      this.next(cast, 'telegraph', time, { spots: standSpots(this.arena, this.body.character) });
      turn.signal('last-stand');
      return;
    }
    if (cast.step === 'telegraph') {
      this.dodgeGlint(turn, S.telegraphMs - elapsed);
      if (elapsed < S.telegraphMs) return;
      this.erupt(cast, turn);
      this.lastStand = true;
      return;
    }
    if (elapsed >= S.recoverMs) this.finish(time, 80);
  }

  /** 버티는 한 차례가 끝났다: 기둥 하나가 무너진다 */
  private wear(turn: SkillTurn, hit?: Pillar): void {
    const gone = standFall(turn.player, this.pillars, hit);
    if (gone) this.painter.crumble([gone], turn.time);
    turn.signal('crumble');
  }

  /** 살피는 빛: 한 바퀴, 거꾸로 한 바퀴. 숨겨 준 기둥은 빛이 지나가면 무너진다 */
  private watch(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, player } = turn, { character: c } = this.body, L = W.watch;
    if (cast.step === 'cast') {
      this.dodgeGlint(turn, L.castMs - elapsed);
      if (elapsed < L.castMs) return;
      this.next(cast, 'turn', time, { beam: openBeam(c, player) });
      this.body.cueSwing();
      return;
    }
    if (cast.step === 'recover') {
      if (elapsed >= L.recoverMs) this.finish(time, 80);
      return;
    }
    const beam = beamAt(cast.beam!, elapsed), on = beam.lit && elapsed < WATCH_MS && player.alive && beamLights(c, beam.angle, player);
    if (on) this.shine(cast, turn);
    else if (cast.cover) {
      const at = this.pillars.indexOf(cast.cover);
      if (at >= 0) this.painter.crumble(this.pillars.splice(at, 1), time);
      cast.cover = undefined;
    }
    if (elapsed < WATCH_MS) return;
    if (cast.litAt !== undefined) return this.next(cast, 'recover', time);
    this.breakOpen(cast, time, L.openMs, 'watch');
    turn.signal('dimmed');
  }

  /** 빛이 시온 쪽에 닿아 있다: 기둥 뒤거나 구르는 중이면 넘긴다 */
  private shine(cast: WardenCast, { time, player, blow }: SkillTurn): void {
    const { character: c } = this.body, L = W.watch;
    const cover = inBeamFoot(c, player) ? undefined : shelterFor(c, player, cast.cover ? [cast.cover] : this.pillars);
    if (cover) { cast.cover = cover; return; }
    if (player.invulnerableUntil > time || (cast.litAt !== undefined && time < cast.litAt + L.againMs)) return;
    cast.litAt = time;
    const { dirX, dirY } = this.toward(player);
    blow('watch-light', true, dirX, dirY);
  }

  /** 성소의 울림: 2페이즈에는 두 번 이어진다 */
  private quake(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, player } = turn, { character: c, phase } = this.body, Q = W.quake, stand = this.lastStand;
    if (cast.step === 'cast') {
      if (elapsed >= (stand ? W.stand.quakeCastMs : Q.castMs)) this.next(cast, 'telegraph', time);
      return;
    }
    if (cast.step === 'telegraph') {
      const whole = this.quakeMs(cast);
      if (!cast.strike) this.dodgeGlint(turn, whole - elapsed);
      if (elapsed < whole) return;
      const { dirX, dirY } = this.toward(player);
      const sheltered = stand ? this.standQuake(turn) : this.quakeOnce(turn);
      this.painter.ring(c, time);
      this.body.cueSwing();
      const again = !cast.strike && phase === 2 && !stand;
      this.next(cast, again ? 'telegraph' : 'recover', time, { strike: (cast.strike ?? 0) + 1 });
      turn.blow('quake', player.alive && !sheltered, dirX, dirY);
      return;
    }
    if (elapsed >= (stand ? W.stand.quakeRecoverMs : Q.recoverMs)) this.finish(time, 80);
  }

  /** 지금 울림의 예고 길이 (그림도 읽는다) */
  private quakeMs(cast: Readonly<WardenCast>): number {
    return this.lastStand ? standQuakeMs(this.pillars.length) : cast.strike ? W.quake.secondMs : W.quake.telegraphMs;
  }

  /** 울림 한 번. 가려졌으면 true */
  private quakeOnce({ time, player }: SkillTurn): boolean {
    const { sheltered, fallen } = ringOut(this.body.character, player, this.pillars);
    this.painter.crumble(fallen, time);
    return sheltered;
  }

  /** 버티는 동안의 울림: 숨겨 준 기둥이 그 자리에서 무너진다 */
  private standQuake(turn: SkillTurn): boolean {
    const cover = shelterFor(this.body.character, turn.player, this.pillars);
    this.wear(turn, cover);
    return !!cover;
  }

  /** 석벽 돌진: 겨눈 뒤에는 방향을 바꾸지 못한다. 기둥을 들이받으면 부서지고 가슴이 열린다 */
  private ram(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area } = turn, { body } = this, { character: c, aim, sprite } = body, R = W.ram, stand = this.lastStand;
    if (cast.step === 'windup') {
      const windupMs = this.ramWindupMs;
      if (elapsed < windupMs - R.lockMs) this.trackAim(turn);
      // 8장 석벽 돌진(차지 패링 전용): 공격 중에도 여유 있게 전환해 충전할 수 있도록 진홍 안광을 880ms 전에 켠다.
      const ramGlintLead = Math.min(windupMs, 880);
      if (elapsed >= windupMs - ramGlintLead) {
        this.glintOnce(turn, c.x + aim.x * 50, c.y - body.stats.height * 0.6, 'charge', Math.max(0, windupMs - elapsed));
      }
      if (sprite) {
        const p = Math.min(1, elapsed / Math.max(1, windupMs));
        const coil = 1 - (1 - p) ** 2;
        const tremble = p > 0.65 ? Math.sin(time / 22) * 3.2 : 0;
        sprite.setPosition?.(-aim.x * 20 * coil + tremble, 6 * coil);
        sprite.setScale?.(1 + 0.1 * coil, 1 - 0.11 * coil);
      }
      if (elapsed < windupMs) return;
      sprite?.setPosition?.(0, 0);
      sprite?.setScale?.(1);
      this.next(cast, 'run', time);
      body.cueSwing();
      return;
    }
    if (cast.step === 'recover') {
      if (cast.stopped) { cast.stopped = false; this.wear(turn); }
      if (elapsed >= (stand ? W.stand.ramRecoverMs : R.recoverMs)) this.finish(time, 80);
      return;
    }
    const from = { x: c.x, y: c.y }, step = Math.min(R.speed * dt, R.distance - cast.ran!);
    const moved = step > 0 && body.shift(aim.x * step, aim.y * step, area);
    const gone = Math.hypot(c.x - from.x, c.y - from.y);
    cast.ran! += step;
    sprite?.setMovement(aim.x, aim.y);
    body.ghost(time);
    const hit = rammedPillar(c, this.pillars);
    if (hit && stand) {
      this.painter.impact('collision', { x: hit.x, y: hit.y - 53 }, time, hit.y + 3);
      this.wear(turn, hit);
      this.next(cast, 'recover', time);
      return;
    }
    if (hit) {
      this.pillars.splice(this.pillars.indexOf(hit), 1);
      this.painter.crumble([hit], time);
      this.painter.impact('collision', { x: hit.x, y: hit.y - 53 }, time, hit.y + 3);
      const hard = cast.ran! >= R.runUp;
      if (hard) this.breakOpen(cast, time, R.openMs, 'ram');
      else this.next(cast, 'recover', time);
      turn.signal('shatter', hard, aim.x, aim.y);
      return;
    }
    if (!cast.landed && turn.strike({ fromX: from.x, fromY: from.y, toX: c.x + aim.x * R.reach, toY: c.y + aim.y * R.reach * 0.6,
      radiusX: R.rx, radiusY: R.ry, dx: aim.x, dy: aim.y, damageScale: R.damageScale, melee: true, chargeOnly: true })) cast.landed = true;
    // 차지 패링으로 멈췄으면 이미 다른 단계다.
    if (this.cast !== cast) return;
    if (cast.ran! >= R.distance || (step > 0 && (!moved || gone < step * 0.4))) {
      if (stand) this.wear(turn);
      this.next(cast, 'recover', time);
    }
  }

  private get ramWindupMs(): number { return this.lastStand ? W.stand.ramWindupMs : W.ram.windupMs; }

  /** 돌주먹: 1페이즈는 느린 단타, 2페이즈는 좌(금)→엇박 우(금)→파쇄 내려찍기(빨강 차지 패링) 3연타 */
  private fist(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, area } = turn, { body } = this, { character: c, aim } = body, F = W.fist;
    const isCombo = body.phase === 2, round = cast.strike ?? 0;
    const blow = isCombo ? F.combo[round]! : { windupMs: F.windupMs, strikeMs: F.strikeMs, lunge: F.lunge, scale: F.damageScale, kind: 'parry' as const };
    if (cast.step === 'windup') {
      if (elapsed < blow.windupMs * 0.8) this.trackAim(turn);
      const left = blow.windupMs + blow.strikeMs * 0.5 - elapsed;
      const lead = blow.kind === 'charge' ? BLOCK.unblockableGlintLeadMs : BLOCK.bossGlintLeadMs;
      if (left <= lead) this.glintOnce(turn, c.x + aim.x * 50, c.y - body.stats.height * 0.75, blow.kind, Math.max(0, left));
      if (body.sprite) {
        const p = Math.min(1, elapsed / Math.max(1, blow.windupMs));
        const coil = 1 - (1 - p) ** 2;
        const tremble = p > 0.72 ? Math.sin(time / 22) * 2.8 : 0;
        body.sprite.setPosition?.(-aim.x * 16 * coil + tremble, 5 * coil);
        body.sprite.setScale?.(1 + 0.08 * coil, 1 - 0.09 * coil);
      }
      if (elapsed < blow.windupMs) return;
      this.next(cast, 'strike', time, { ran: 0, landed: false });
      body.cueSwing();
      return;
    }
    if (cast.step === 'recover') {
      body.sprite?.setPosition?.(0, 0);
      body.sprite?.setScale?.(1);
      if (elapsed >= F.recoverMs) this.finish(time, 80);
      return;
    }
    const t = Math.min(1, elapsed / blow.strikeMs), step = blow.lunge * t - cast.ran!;
    const snap = Math.sin(Math.min(1, t / 0.55) * Math.PI);
    body.sprite?.setPosition?.(aim.x * 20 * snap, aim.y * 8 * snap);
    body.sprite?.setScale?.(1 + 0.09 * snap, 1 - 0.07 * snap);
    if (step > 0) {
      body.shift(aim.x * step, aim.y * step, area);
      cast.ran = blow.lunge * t;
    }
    if (!cast.landed && t >= 0.5) {
      cast.landed = true;
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x + aim.x * F.reach, toY: c.y + aim.y * F.reach * 0.7,
        radiusX: F.rx, radiusY: F.ry, dx: aim.x, dy: aim.y, damageScale: blow.scale, melee: true, chargeOnly: blow.kind === 'charge' });
    }
    if (this.cast !== cast || cast.step !== 'strike' || t < 1) return;
    body.sprite?.setPosition?.(0, 0);
    body.sprite?.setScale?.(1);
    if (isCombo && round + 1 < F.combo.length) {
      this.open(cast);
      this.next(cast, 'windup', time, { strike: round + 1, ran: 0, landed: false });
    } else {
      this.next(cast, 'recover', time);
    }
  }

  /** 2페이즈 금 간 기둥 후려치기: 금 간 기둥으로 다가가 부수며 부채꼴 돌파편 3발 발사 (가운데 핵심 파편 반사 시 즉시 개방) */
  private shatter(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area, opponent, player } = turn, { body } = this, { character: c, stats } = body, S = W.shatter;
    if (cast.step === 'walk') {
      if (!cast.targetPillar || !this.pillars.includes(cast.targetPillar)) {
        cast.targetPillar = crackedPillarNear(c, this.pillars);
      }
      const target = cast.targetPillar;
      if (!target) { this.finish(time, 120); return; }
      const dx = target.x - c.x, dy = target.y - c.y, dist = Math.hypot(dx, dy);
      if (dist <= S.reach || elapsed >= S.walkMs) {
        this.aimAt(opponent.x - target.x, opponent.y - target.y);
        this.next(cast, 'windup', time);
        return;
      }
      const others: Pillar[] = [];
      for (const p of this.pillars) if (p !== target) others.push(p);
      const goal = aroundPillars(c, target, others);
      if (body.stepToward(goal.x, goal.y, stats.speed * 1.65 * body.speedScale(time) * dt, area)) body.ghost(time);
      return;
    }
    if (cast.step === 'windup') {
      const target = cast.targetPillar;
      if (!target || !this.pillars.includes(target)) { this.next(cast, 'recover', time); return; }
      const left = S.windupMs - elapsed;
      // 발사 직전까지 계속 따라오지 않고 안광 시점에 조준을 잠가 플레이어가 궤적을 읽고 피하거나 패링할 수 있게 한다.
      if (left > BLOCK.bossGlintLeadMs) this.aimAt(player.x - target.x, player.y - target.y);
      const dist = Math.hypot(player.x - target.x, player.y - target.y);
      const flightMs = Math.max(0, dist - 28) / S.coreSpeed * 1000;
      if (left <= BLOCK.bossGlintLeadMs) this.glintOnce(turn, target.x, target.y - 80, 'parry', Math.max(0, left) + flightMs);
      if (elapsed < S.windupMs) return;
      // 기둥을 산산조각 내며 잠긴 조준 방향 그대로 부채꼴 3발 발사
      const at = this.pillars.indexOf(target);
      if (at >= 0) this.pillars.splice(at, 1);
      this.painter.crumble([target], time);
      this.painter.impact('collision', { x: target.x, y: target.y - 55 }, time, target.y + 3);
      const lockedGoal = { x: target.x + body.aim.x * 300, y: target.y + body.aim.y * 300 };
      for (const d of shardDirections(target, lockedGoal)) {
        this.shards.push({ x: target.x + d.dx * 28, y: target.y + d.dy * 18, dx: d.dx, dy: d.dy, gone: 0, speed: d.core ? S.coreSpeed : S.speed, core: d.core });
      }
      body.cueSwing();
      this.next(cast, 'strike', time);
      return;
    }
    if (cast.step === 'strike') {
      if (elapsed >= S.strikeMs) this.next(cast, 'recover', time);
      return;
    }
    if (elapsed >= S.recoverMs) this.finish(time, 80);
  }

  /** 2페이즈 기둥 공명선: 서 있는 기둥들 사이를 빛줄기로 잇고 1.25초 뒤 선 전체 폭발 */
  private tether(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, player } = turn, T = W.tether;
    if (cast.step === 'cast') {
      if (elapsed < T.castMs) return;
      const lines = tetherLines(this.pillars);
      if (lines.length === 0) { this.finish(time, 120); return; }
      this.next(cast, 'telegraph', time, { tethers: lines, tetherCount: this.pillars.length });
      return;
    }
    if (cast.step === 'telegraph') {
      // 기둥 수가 바뀐 경우에만 남은 기둥 선분을 다시 계산한다.
      if (cast.tetherCount !== this.pillars.length) {
        cast.tethers = tetherLines(this.pillars);
        cast.tetherCount = this.pillars.length;
      }
      if (!cast.tethers?.length) { this.finish(time, 120); return; }
      this.dodgeGlint(turn, T.telegraphMs - elapsed);
      if (elapsed < T.telegraphMs) return;
      const hitLine = player.alive ? tetherHit(cast.tethers, player) : undefined;
      const away = hitLine ? asideTether(hitLine, player) : { x: 0, y: 0 };
      this.painter.tetherBurst(cast.tethers, time);
      this.body.cueSwing();
      this.next(cast, 'recover', time);
      turn.blow('pillar-tether', !!hitLine, away.x, away.y);
      return;
    }
    if (elapsed >= T.recoverMs) this.finish(time, 80);
  }

  private breakOpen(cast: WardenCast, time: number, openMs: number, openWhy?: WardenCast['openWhy']): void {
    this.body.sprite?.setPosition?.(0, 0);
    this.body.sprite?.setScale?.(1);
    this.body.sprite?.endStrike();
    this.next(cast, 'open', time, { openMs, openWhy });
  }

  /** 판정이 쓰는 단계에서 몸 그림도 고른다. 가슴이 열린 자세가 항상 우선한다. */
  private showBodyPose(now: number): void {
    const sprite = this.body.sprite;
    if (!sprite) return;
    if (this.opened) {
      sprite.showPose('warden-open', 0);
      return;
    }
    const cast = this.cast;
    if (!cast) {
      const age = now - this.wakeAt;
      if (age < WAKE_MS) sprite.showPose('warden-wake', age < WAKE_MS / 2 ? 0 : 1);
      else sprite.endPose();
      return;
    }
    const step = cast.step;
    switch (cast.skill) {
      case 'raise':
      case 'stand':
      case 'tether':
        sprite.showPose('warden-raise', step === 'burst' || step === 'recover' ? 1 : 0);
        break;
      case 'watch':
        sprite.showPose('warden-quake', 0);
        break;
      case 'quake':
        sprite.showPose('warden-quake', step === 'recover' || step === 'telegraph' && now - cast.at < 140 && !!cast.strike ? 1 : 0);
        break;
      case 'ram':
        sprite.showPose('warden-ram', step === 'run' ? 1 + (Math.floor((now - cast.at) / 130) % 2) : step === 'recover' ? 3 : 0);
        break;
      case 'fist':
      case 'shatter':
        if (step === 'walk') sprite.endPose();
        else sprite.showPose('warden-fist', step === 'strike' ? 1 : step === 'recover' ? 2 : 0);
        break;
    }
  }

  private dodgeGlint(turn: SkillTurn, leftMs: number): void {
    const { character: c, stats } = this.body;
    if (leftMs <= BLOCK.unblockableGlintLeadMs) this.glintOnce(turn, c.x, c.y - stats.height * 0.8, 'dodge', Math.max(0, leftMs));
  }

  private from(a: Vec, b: Vec): { dirX: number; dirY: number } {
    const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy) || 1;
    return { dirX: dx / distance, dirY: dy / distance };
  }
}
