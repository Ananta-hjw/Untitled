import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import {
  PILLAR_WARDEN, aroundPillars, insideRaise, nextWardenSkill, pillarSpots, rammedPillar, ringOut, type Pillar, type WardenSkill,
} from '../pillarWarden.ts';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { PillarWardenPainter } from './PillarWardenPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 석주 파수꾼이 지금 쓰는 기술. open은 가슴이 열려 무너진 동안이다 */
export interface WardenCast {
  skill: WardenSkill | 'open';
  step: 'cast' | 'telegraph' | 'burst' | 'windup' | 'run' | 'strike' | 'recover' | 'open';
  at: number;
  /** 기둥이 솟을 자리들 */
  spots?: readonly Vec[];
  /** 울림을 몇 번째 치는지 (0부터) */
  strike?: number;
  /** 달리거나 내디딘 거리 */
  ran?: number;
  landed?: boolean;
  openMs?: number;
}

const FIRST_STEP = { raise: 'cast', quake: 'cast', ram: 'windup', fist: 'windup', open: 'open' } as const;
const W = PILLAR_WARDEN;
const WAKE_MS = 780;

/** 석주 파수꾼 (8장, 규칙은 pillarWarden.ts): 기둥 세우기, 성소의 울림, 석벽 돌진, 돌주먹 */
export class PillarWardenSkills extends SkillCaster<WardenCast> {
  /** 서 있는 기둥들 */
  readonly pillars: Pillar[] = [];
  /** 싸움이 벌어지는 결계 (싸움 encounters/PillarWarden.ts가 정한다) */
  arena?: Arena;
  private readonly painter: PillarWardenPainter;
  private readonly used: WardenSkill[] = [];
  private usedPhase = 1;
  private wakeAt = -Infinity;

  constructor(body: BossBody, painter: PillarWardenPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number {
    return W.restMs[this.body.phase - 1]!;
  }

  override get grip(): SkillGrip {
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
    const skill = nextWardenSkill({ now: time, readyAt: this.readyAt, distance: Math.hypot(dx, dy), phase, pillars: this.pillars, recent: this.used });
    if (!skill) return false;
    this.used.push(skill);
    this.begin({ skill, step: FIRST_STEP[skill], at: time, strike: 0, ran: 0 }, dx, dy);
    return true;
  }

  /** 기술 사이: 기둥을 돌아 천천히 다가온다. 보통 공격은 하지 않는다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this;
    const { character: c, stats, sprite } = body;
    const { dx, dy } = this.toward(opponent);
    if (!opponent.alive || Math.hypot(dx, dy) <= W.walkStop) {
      c.setMotion(false, dx);
      sprite?.setMovement(dx, dy);
      return true;
    }
    const goal = aroundPillars(c, opponent, this.pillars);
    body.stepToward(goal.x, goal.y, stats.speed * body.speedScale(time) * dt, area, opponent);
    return true;
  }

  /** 돌주먹을 정밀 패링했다: 팔이 튕겨 가슴이 열린다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || cast?.skill !== 'fist' || cast.step !== 'strike') return false;
    this.breakOpen(cast, time, W.fist.openMs);
    return true;
  }

  parryImpact(at: Vec, time: number, charge: boolean): void {
    this.painter.impact(charge ? 'charge-parry' : 'parry', at, time, this.body.character.y + 4);
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, height: body.stats.height, aim: body.aim, cast: this.cast, pillars: this.pillars, opened: this.opened, arena: this.arena, phase: body.phase }, time);
  }

  /** 싸움이 끝났다: 서 있던 기둥이 모두 가라앉는다 */
  override clear(): void {
    super.clear();
    this.body.sprite?.endPose();
    this.pillars.length = 0;
    this.painter.clear();
  }

  protected override dropped(): void {
    super.dropped();
    this.body.sprite?.endStrike();
    this.painter.settle();
  }

  protected run(cast: WardenCast, turn: SkillTurn): void {
    const { time } = turn, elapsed = time - cast.at;
    this.body.character.setMotion(cast.step === 'run', this.body.aim.x);
    if (cast.step === 'open') {
      if (elapsed >= cast.openMs!) this.finish(time, 200);
      return;
    }
    switch (cast.skill) {
      case 'raise': return this.raise(cast, turn, elapsed);
      case 'quake': return this.quake(cast, turn, elapsed);
      case 'ram': return this.ram(cast, turn, elapsed);
      case 'fist': return this.fist(cast, turn, elapsed);
    }
  }

  /** 기둥 세우기: 팔을 드는 동안 시온을 따라가다가, 예고가 뜨면 자리가 굳는다 */
  private raise(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, opponent, player } = turn, { character: c, phase } = this.body, R = W.raise;
    if (cast.step === 'cast') {
      this.trackAim(turn);
      if (elapsed < R.castMs) return;
      const spots = this.arena ? pillarSpots(opponent, c, this.pillars, phase, this.arena) : [];
      if (spots.length === 0) this.finish(time, R.recoverMs);
      else this.next(cast, 'telegraph', time, { spots });
      return;
    }
    if (cast.step === 'telegraph') {
      this.dodgeGlint(turn, R.telegraphMs - elapsed);
      if (elapsed < R.telegraphMs) return;
      this.next(cast, 'burst', time);
      this.body.cueSwing();
      const under = cast.spots!.find(p => player.alive && insideRaise(p, player));
      for (const p of cast.spots!) this.pillars.push({ x: p.x, y: p.y, cracked: false });
      const away = under && player.x === under.x && player.y === under.y ? this.toward(player) : under && this.from(under, player);
      turn.blow('raise', !!under, away?.dirX ?? 0, away?.dirY ?? 0);
      return;
    }
    if (elapsed >= R.recoverMs) this.finish(time, 80);
  }

  /** 성소의 울림: 2페이즈에는 두 번 이어진다 */
  private quake(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, player } = turn, { character: c, phase } = this.body, Q = W.quake;
    if (cast.step === 'cast') {
      if (elapsed >= Q.castMs) this.next(cast, 'telegraph', time);
      return;
    }
    if (cast.step === 'telegraph') {
      const whole = cast.strike ? Q.secondMs : Q.telegraphMs;
      if (!cast.strike) this.dodgeGlint(turn, whole - elapsed);
      if (elapsed < whole) return;
      const { sheltered, fallen } = ringOut(c, player, this.pillars);
      const { dirX, dirY } = this.toward(player);
      this.painter.crumble(fallen, time);
      this.painter.ring(c, time);
      this.body.cueSwing();
      const again = !cast.strike && phase === 2;
      this.next(cast, again ? 'telegraph' : 'recover', time, { strike: (cast.strike ?? 0) + 1 });
      turn.blow('quake', player.alive && !sheltered, dirX, dirY);
      return;
    }
    if (elapsed >= Q.recoverMs) this.finish(time, 80);
  }

  /** 석벽 돌진: 겨눈 뒤에는 방향을 바꾸지 못한다. 기둥을 들이받으면 부서지고 가슴이 열린다 */
  private ram(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area } = turn, { body } = this, { character: c, aim, sprite } = body, R = W.ram;
    if (cast.step === 'windup') {
      if (elapsed < R.windupMs - R.lockMs) this.trackAim(turn);
      if (elapsed >= R.windupMs - BLOCK.bossGlintLeadMs) this.glintOnce(turn, c.x + aim.x * 50, c.y - body.stats.height * 0.6, 'charge', R.windupMs - elapsed);
      if (elapsed < R.windupMs) return;
      this.next(cast, 'run', time);
      body.cueSwing();
      return;
    }
    if (cast.step === 'recover') {
      if (elapsed >= R.recoverMs) this.finish(time, 80);
      return;
    }
    const from = { x: c.x, y: c.y }, step = Math.min(R.speed * dt, R.distance - cast.ran!);
    const moved = step > 0 && body.shift(aim.x * step, aim.y * step, area);
    const gone = Math.hypot(c.x - from.x, c.y - from.y);
    cast.ran! += step;
    sprite?.setMovement(aim.x, aim.y);
    body.ghost(time);
    const hit = rammedPillar(c, this.pillars);
    if (hit) {
      this.pillars.splice(this.pillars.indexOf(hit), 1);
      this.painter.crumble([hit], time);
      this.painter.impact('collision', { x: hit.x, y: hit.y - 53 }, time, hit.y + 3);
      const hard = cast.ran! >= R.runUp;
      if (hard) this.breakOpen(cast, time, R.openMs);
      else this.next(cast, 'recover', time);
      turn.signal('shatter', hard, aim.x, aim.y);
      return;
    }
    if (!cast.landed && turn.strike({ fromX: from.x, fromY: from.y, toX: c.x + aim.x * R.reach, toY: c.y + aim.y * R.reach * 0.6,
      radiusX: R.rx, radiusY: R.ry, dx: aim.x, dy: aim.y, damageScale: R.damageScale, melee: true })) cast.landed = true;
    // 차지 패링으로 멈췄으면 이미 다른 단계다.
    if (this.cast !== cast) return;
    if (cast.ran! >= R.distance || (step > 0 && (!moved || gone < step * 0.4))) this.next(cast, 'recover', time);
  }

  /** 돌주먹: 느리게 들어 올려 한 걸음 내디디며 친다 */
  private fist(cast: WardenCast, turn: SkillTurn, elapsed: number): void {
    const { time, area } = turn, { body } = this, { character: c, aim } = body, F = W.fist;
    if (cast.step === 'windup') {
      if (elapsed < F.windupMs * 0.8) this.trackAim(turn);
      const left = F.windupMs + F.strikeMs * 0.5 - elapsed;
      if (left <= BLOCK.bossGlintLeadMs) this.glintOnce(turn, c.x + aim.x * 50, c.y - body.stats.height * 0.75, 'parry', left);
      if (elapsed < F.windupMs) return;
      this.next(cast, 'strike', time, { ran: 0, landed: false });
      body.cueSwing();
      return;
    }
    if (cast.step === 'recover') {
      if (elapsed >= F.recoverMs) this.finish(time, 80);
      return;
    }
    const t = Math.min(1, elapsed / F.strikeMs), step = F.lunge * t - cast.ran!;
    if (step > 0) {
      body.shift(aim.x * step, aim.y * step, area);
      cast.ran = F.lunge * t;
    }
    if (!cast.landed && t >= 0.5) {
      cast.landed = true;
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x + aim.x * F.reach, toY: c.y + aim.y * F.reach * 0.7,
        radiusX: F.rx, radiusY: F.ry, dx: aim.x, dy: aim.y, damageScale: F.damageScale, melee: true });
    }
    if (this.cast === cast && cast.step === 'strike' && t >= 1) this.next(cast, 'recover', time);
  }

  private breakOpen(cast: WardenCast, time: number, openMs: number): void {
    this.body.sprite?.endStrike();
    this.next(cast, 'open', time, { openMs });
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
        sprite.showPose('warden-raise', step === 'burst' ? 1 : 0);
        break;
      case 'quake':
        sprite.showPose('warden-quake', step === 'recover' || step === 'telegraph' && now - cast.at < 140 && !!cast.strike ? 1 : 0);
        break;
      case 'ram':
        sprite.showPose('warden-ram', step === 'run' ? 1 + (Math.floor((now - cast.at) / 130) % 2) : step === 'recover' ? 3 : 0);
        break;
      case 'fist':
        sprite.showPose('warden-fist', step === 'strike' ? 1 : step === 'recover' ? 2 : 0);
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
