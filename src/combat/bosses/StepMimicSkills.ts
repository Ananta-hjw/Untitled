import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import type { GlintKind } from '../ImpactEffects';
import {
  STEP_MIMIC, StepMemory, allSame, fillSteps, inLane, inSpin, recital, ringDistance, ringTimes, runInside, SQUASH,
  type MimicStep,
} from '../stepMimic.ts';
import { CAST_GRIP, CHANNEL_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';
import type { StepMimicPainter } from './StepMimicPainter';

const M = STEP_MIMIC;

/** 무너진 까닭: 셋을 모두 맞받았다, 같은 것 셋에 걸려 넘어졌다, 소리 고리를 모두 받아 냈다 */
export type MimicFall = 'answered' | 'tripped' | 'silenced';

export interface MimicCast {
  skill: 'listen' | 'recite' | 'echo' | 'open';
  /** listen → learned → (windup → strike → gap)* → breath. 막기를 건드리면 riposte. 메아리는 leap → windup → strike */
  step: 'listen' | 'learned' | 'leap' | 'windup' | 'riposte' | 'strike' | 'gap' | 'breath' | 'open';
  at: number;
  /** 되돌려 칠 차례와 지금 몇 번째인지 */
  beats: readonly MimicStep[];
  round: number;
  /** 맞받은 수 */
  answers: number;
  /** 이번 타: 안광을 띄웠는지, 쳤는지, 시온을 맞혔는지, 시온이 위험한 자리에 있었는지, 맞받았는지 */
  glinted?: boolean;
  landed?: boolean;
  hurt?: boolean;
  threatened?: boolean;
  answered?: boolean;
  from?: Vec;
  /** 가로지르는 길이와 지금까지 나아간 몫 */
  run?: number;
  done?: number;
  /** 소리 고리마다: 울리는 때와 이미 시온에게 닿았는지 */
  rings?: { readonly at: number; met: boolean; warned: boolean }[];
  why?: MimicFall;
  openMs?: number;
}

/** 길드 보스 「흉내 내는 자」 (규칙은 stepMimic.ts) */
export class StepMimicSkills extends SkillCaster<MimicCast> {
  readonly memory = new StepMemory();
  /** 싸움이 벌어지는 결계 (싸움 encounters/StepMimic.ts가 정한다) */
  arena?: Arena;
  private before: readonly MimicStep[] = [];
  /** 이미 걸려 넘어진 동작 */
  private readonly tripped = new Set<MimicStep>();
  /** 이미 모두 맞받힌 차례 */
  private readonly solved = new Set<string>();
  private echoed = false;
  private heroWas?: Vec;
  private readonly painter: StepMimicPainter;

  constructor(body: BossBody, painter: StepMimicPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number { return M.restMs[this.phaseIndex]; }
  private get phaseIndex(): 0 | 1 { return this.body.phase === 2 ? 1 : 0; }
  private get beat(): MimicStep | undefined { return this.cast?.skill === 'recite' ? this.cast.beats[this.cast.round] : undefined; }

  override get grip(): SkillGrip {
    const { cast } = this;
    if (cast?.skill === 'echo') return CHANNEL_GRIP;
    return !cast || cast.step === 'listen' || cast.step === 'breath' || cast.step === 'open' ? OPEN_GRIP : CAST_GRIP;
  }

  get opened(): boolean { return this.cast?.step === 'open' || this.body.stunned; }
  get damageTakenScale(): number { return this.opened ? M.damageTaken.open : M.damageTaken.body; }
  /** 지금 귀를 기울이고 있는지 (싸움이 시온의 동작을 들려준다) */
  get listening(): boolean { return this.cast?.step === 'listen'; }

  /** 시온이 한 동작을 들었다 */
  hear(step: MimicStep, time: number): void {
    if (this.listening) this.memory.hear(step, time);
  }

  start(time: number): void { this.readyAt = time + M.firstSkillMs; }

  choose(turn: SkillTurn): boolean {
    const { time, opponent } = turn;
    if (!opponent.alive || time < this.readyAt) return false;
    const { character: c } = this.body, { dx, dy } = this.toward(opponent);
    const cast: MimicCast = { skill: 'listen', step: 'listen', at: time, beats: [], round: 0, answers: 0 };
    if (!this.echoed && c.hp <= c.maxHp * M.echo.at) {
      this.echoed = true;
      Object.assign(cast, { skill: 'echo', step: 'leap', from: { x: c.x, y: c.y } });
    } else this.memory.clear();
    this.heroWas = undefined;
    this.begin(cast, dx, dy);
    return true;
  }

  /** 기술 사이의 짧은 틈: 시온을 본 채 선다. 보통 공격은 하지 않는다 */
  approach({ opponent }: SkillTurn): boolean {
    this.look(opponent);
    this.body.character.setMotion(false, this.body.aim.x);
    return true;
  }

  /** 막는 몸을 건드렸다: 받아 내고 곧바로 되받아 친다 */
  bladeContact(time: number, _heroX: number, _heroY: number, piercing: boolean): boolean {
    const { cast } = this;
    if (piercing || this.beat !== 'guard' || cast?.step !== 'windup' || time - cast.at < M.guard.settleMs) return false;
    this.next(cast, 'riposte', time, { glinted: false, hurt: true });
    this.painter.caught(this.body.character, this.body.aim, this.body.stats.height, time);
    this.body.character.flash(0xfff4c8);
    return true;
  }

  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!cast || cast.step !== 'strike') return false;
    if (!perfect) return true;
    if (cast.skill === 'echo') {
      if (++cast.answers >= M.echo.rings) this.fall(time, 'silenced', M.echo.fallMs);
      return true;
    }
    // 건드려서 되받은 칼은 막아도 맞받은 것으로 치지 않는다.
    if (this.beat === 'cut') cast.answered = true;
    return true;
  }

  /** 차지 패링은 붉은 회전을 그 자리에서 세운다 */
  unbound(time: number): boolean {
    const { cast } = this;
    if (!cast) return false;
    if (cast.skill === 'echo') return true;
    if (cast.step !== 'strike' && cast.step !== 'windup' && cast.step !== 'riposte') return false;
    if (this.beat === 'heavy' || this.beat === 'cut') cast.answered = true;
    this.next(cast, 'gap', time);
    this.settle(cast);
    return true;
  }

  draw(time: number): void {
    const { body, cast } = this;
    this.pose(time);
    this.painter.draw({
      body: body.character, height: body.stats.height, aim: body.aim, cast, notes: cast?.skill === 'recite' ? cast.beats : this.listening ? this.memory.steps : [],
      phaseIndex: this.phaseIndex, opened: this.opened,
    }, time);
  }

  override clear(): void {
    super.clear();
    this.painter.clear();
  }

  destroy(): void { this.painter.destroy(); }

  protected override dropped(): void {
    super.dropped();
    this.painter.settle();
  }

  protected run(cast: MimicCast, turn: SkillTurn): void {
    const elapsed = turn.time - cast.at, { phaseIndex } = this;
    if (cast.step !== 'listen') this.body.character.setMotion(false, this.body.aim.x);
    switch (cast.step) {
      case 'listen': return this.listen(cast, turn, elapsed);
      case 'learned':
        this.look(turn.opponent);
        if (elapsed >= M.listen.learnedMs) this.ready(cast, turn.time);
        return;
      case 'leap': return this.leap(cast, turn, elapsed);
      case 'windup': return cast.skill === 'echo' ? this.inhale(cast, turn, elapsed) : this.windup(cast, turn, elapsed);
      case 'riposte':
        this.look(turn.opponent);
        this.glint(cast, turn, 'parry', M.guard.riposteMs + M.cut.strikeMs / 2 - elapsed);
        if (elapsed >= M.guard.riposteMs) this.launch(cast, turn);
        return;
      case 'strike': return cast.skill === 'echo' ? this.ring(cast, turn, elapsed) : this.strike(cast, turn, elapsed);
      case 'gap': if (elapsed >= M.gapMs[phaseIndex]) this.advance(cast, turn.time); return;
      case 'breath': if (elapsed >= M.breathMs[phaseIndex]) this.finish(turn.time, 60); return;
      case 'open': if (elapsed >= cast.openMs!) this.finish(turn.time, 140); return;
    }
  }

  // ---------------------------------------------------------------- 귀 기울이기

  /** 시온을 거울처럼 따라 걷는다: 다가오면 다가가고, 옆으로 돌면 함께 돈다 */
  private listen(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    const { opponent, dt, area, time } = turn, { body } = this, { character: c } = body, L = M.listen;
    const { dx, dy, dirX, dirY } = this.toward(opponent), away = Math.hypot(dx, dy);
    const was = this.heroWas ?? opponent, mx = opponent.x - was.x, my = opponent.y - was.y, along = mx * dirX + my * dirY;
    this.heroWas = { x: opponent.x, y: opponent.y };
    let sx = mx - 2 * along * dirX, sy = my - 2 * along * dirY;
    const pull = away > L.far ? 1 : away < L.near ? -1 : 0;
    sx += dirX * pull * L.speed * dt;
    sy += dirY * pull * L.speed * dt;
    // 구르는 시온까지 그대로 따라 뛰지는 않는다.
    const size = Math.hypot(sx, sy), most = L.speed * 1.6 * body.speedScale(time) * dt, scale = size > most ? most / size : 1;
    const moved = size > 0.4 && body.shift(sx * scale, sy * scale, area);
    this.look(opponent);
    c.setMotion(moved, dx);
    if (!this.memory.full && elapsed < L.ms[this.phaseIndex]) return;
    this.learn(cast, time);
  }

  /** 셋을 다 외웠다 (모자라면 지난번 것으로 채운다) */
  private learn(cast: MimicCast, time: number): void {
    const steps = fillSteps(this.memory.steps, this.before, Math.random);
    this.before = steps;
    if (allSame(steps) && !this.tripped.has(steps[0]!) && this.memory.full) {
      this.tripped.add(steps[0]!);
      this.fall(time, 'tripped', M.tripMs);
      return;
    }
    this.next(cast, 'learned', time, { skill: 'recite', beats: recital(steps, this.body.phase, Math.random, this.solved.has(steps.join())) });
  }

  // ---------------------------------------------------------------- 되돌려 치기

  private ready(cast: MimicCast, time: number): void {
    this.next(cast, 'windup', time, { glinted: false, landed: false, hurt: false, threatened: false, answered: false, done: 0 });
  }

  private windup(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    const { opponent } = turn, beat = this.beat!, full = M[beat].windupMs[this.phaseIndex], left = full - elapsed;
    switch (beat) {
      case 'cut':
        if (elapsed < full * 0.78) this.closeIn(turn);
        this.glint(cast, turn, 'parry', left + M.cut.strikeMs / 2);
        break;
      case 'roll':
        if (left > M.roll.lockMs) this.look(opponent);
        this.glint(cast, turn, 'dodge', left);
        break;
      case 'guard':
        this.look(opponent);
        if (left <= 0) {
          cast.answered = true;
          this.next(cast, 'gap', turn.time);
          this.settle(cast);
        }
        return;
      case 'heavy':
        if (elapsed < full * 0.6) this.closeIn(turn);
        this.glint(cast, turn, 'charge', left + M.heavy.strikeMs / 2);
        break;
    }
    if (left <= 0) this.launch(cast, turn);
  }

  private launch(cast: MimicCast, turn: SkillTurn): void {
    const { character: c, aim } = this.body, from = { x: c.x, y: c.y };
    this.next(cast, 'strike', turn.time, {
      landed: false, done: 0, from, run: this.beat === 'roll' ? runInside(this.arena, from, aim, M.roll.length) : 0,
    });
    this.body.cueSwing();
    this.strike(cast, turn, 0);
  }

  private strike(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    switch (this.beat) {
      case 'roll': return this.cross(cast, turn, elapsed);
      case 'heavy': return this.spin(cast, turn, elapsed);
      default: return this.slash(cast, turn, elapsed);
    }
  }

  /** 시온의 베기. 막기를 건드렸을 때 되받아 치는 칼도 같다 */
  private slash(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    const { body } = this, { character: c, aim } = body, C = M.cut;
    const t = Math.min(1, elapsed / C.strikeMs), step = (t - cast.done!) * C.lunge;
    cast.done = t;
    if (step > 0) body.shift(aim.x * step, aim.y * step, turn.area);
    if (!cast.landed && t >= 0.5) {
      cast.landed = true;
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x + aim.x * C.reach, toY: c.y + aim.y * C.reach * 0.7,
        radiusX: C.rx, radiusY: C.ry, dx: aim.x, dy: aim.y, damageScale: C.damageScale, melee: true });
    }
    if (t >= 1) this.close(cast, turn.time);
  }

  /** 시온의 구르기: 안개 몸으로 곧게 가로지른다. 바로 곁을 스쳤는데 맞지 않았으면 맞받은 것이다 */
  private cross(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    const { body } = this, { character: c, aim } = body, { player, time } = turn, { from, run } = cast;
    const t = Math.min(1, elapsed / M.roll.strikeMs), before = { x: c.x, y: c.y };
    c.placeAt(from!.x + aim.x * run! * t, from!.y + aim.y * run! * t);
    body.ghost(time);
    if (inLane(from!, aim, run!, player, M.roll.near)) cast.threatened = true;
    const passed = Math.hypot(c.x - before.x, c.y - before.y);
    if (!cast.landed && player.alive && inLane(before, aim, passed, player)) {
      cast.landed = true;
      const side = (player.x - before.x) * -aim.y + (player.y - before.y) * aim.x >= 0 ? 1 : -1;
      const hp = player.hp;
      turn.blow('mimic-cross', true, -aim.y * side, aim.x * side);
      cast.hurt ||= player.hp < hp;
      if (this.cast !== cast || cast.step !== 'strike') return;
    }
    if (t < 1) return;
    cast.answered = !!cast.threatened && !cast.hurt;
    this.close(cast, time);
  }

  /** 시온의 큰 동작: 몸 둘레를 도는 붉은 회전. 차지 패링으로만 막고, 곁에서 피해도 맞받은 것이다 */
  private spin(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    const { character: c } = this.body, { player, time } = turn, H = M.heavy;
    if (inSpin(c, player, H.near)) cast.threatened = true;
    if (!cast.landed && elapsed >= H.strikeMs / 2) {
      cast.landed = true;
      if (inSpin(c, player)) {
        const { dirX, dirY } = this.toward(player), hp = player.hp;
        turn.strike({ fromX: c.x, fromY: c.y, toX: c.x, toY: c.y, radiusX: H.rx, radiusY: H.ry, dx: dirX, dy: dirY,
          damageScale: H.damageScale, push: H.push, melee: true, chargeOnly: true });
        if (player.hp < hp) cast.hurt = true;
        if (this.cast !== cast || cast.step !== 'strike') return;
      }
    }
    if (elapsed < H.strikeMs) return;
    cast.answered = !!cast.threatened && !cast.hurt;
    this.close(cast, time);
  }

  private close(cast: MimicCast, time: number): void {
    if (this.cast !== cast || cast.step !== 'strike') return;
    this.next(cast, 'gap', time);
    this.settle(cast);
  }

  /** 이번 타를 맞받았으면 센다 */
  private settle(cast: MimicCast): void {
    if (cast.answered) cast.answers++;
  }

  private advance(cast: MimicCast, time: number): void {
    if (cast.round + 1 < cast.beats.length) {
      cast.round++;
      this.ready(cast, time);
      return;
    }
    if (cast.answers >= cast.beats.length) {
      this.solved.add(this.before.join());
      this.fall(time, 'answered', M.fallMs[this.phaseIndex]);
    } else this.next(cast, 'breath', time);
  }

  // ---------------------------------------------------------------- 메아리

  /** 결계 한가운데로 건너뛴다 */
  private leap(cast: MimicCast, { time }: SkillTurn, elapsed: number): void {
    const { character: c } = this.body, to = this.arena ?? cast.from!, t = Math.min(1, elapsed / M.echo.leapMs), eased = t * t * (3 - 2 * t);
    c.placeAt(cast.from!.x + (to.x - cast.from!.x) * eased, cast.from!.y + (to.y - cast.from!.y) * eased);
    this.body.ghost(time);
    if (t >= 1) this.next(cast, 'windup', time);
  }

  private inhale(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    this.look(turn.opponent);
    if (elapsed < M.echo.windupMs) return;
    this.next(cast, 'strike', turn.time, { answers: 0, rings: ringTimes(this.memory.gaps).map(at => ({ at, met: false, warned: false })) });
  }

  /** 소리 고리 셋이 차례로 퍼진다. 저마다 한 번 시온에게 닿는다 */
  private ring(cast: MimicCast, turn: SkillTurn, elapsed: number): void {
    const { character: c } = this.body, { player } = turn, E = M.echo, away = ringDistance(c, player);
    this.look(turn.opponent);
    for (const ring of cast.rings!) {
      const r = (elapsed - ring.at) / 1000 * E.speed;
      if (ring.met || r < 0) continue;
      const left = (away - E.half - r) / E.speed * 1000;
      if (!ring.warned && left <= BLOCK.bossGlintLeadMs) {
        ring.warned = true;
        turn.glint(player.x - this.body.aim.x * 60, player.y - 70, 'parry', Math.max(0, left));
      }
      if (left > 0) continue;
      ring.met = true;
      const { dirX, dirY } = this.toward(player);
      turn.strike({ fromX: player.x - dirX * 50, fromY: player.y - dirY * 50 * SQUASH, toX: player.x, toY: player.y, radiusX: 60, radiusY: 44,
        dx: dirX, dy: dirY, damageScale: E.damageScale, melee: true, remoteParry: true });
      if (this.cast !== cast || cast.step !== 'strike') return;
    }
    if (elapsed >= cast.rings!.at(-1)!.at + E.maxR / E.speed * 1000) this.next(cast, 'breath', turn.time);
  }

  // ---------------------------------------------------------------- 몸

  private fall(time: number, why: MimicFall, openMs: number): void {
    const { cast } = this;
    if (!cast) return;
    this.painter.settle();
    this.next(cast, 'open', time, { skill: 'open', why, openMs });
    this.body.sprite?.showPose('mimic-open', 0);
    this.body.character.flash(0xfff0c8);
  }

  private closeIn(turn: SkillTurn): void {
    const { opponent, dt, area, time } = turn, { body } = this, { character: c } = body;
    this.look(opponent);
    const away = Math.hypot(opponent.x - c.x, (opponent.y - c.y) / SQUASH), step = Math.min(M.cut.closeSpeed * body.speedScale(time) * dt, away - M.cut.stopAt);
    if (step > 0) body.shift(body.aim.x * step, body.aim.y * step, area);
  }

  private look(at: Vec): void {
    const { dx, dy } = this.toward(at);
    if (!dx && !dy) return;
    this.aimAt(dx, dy);
    this.body.sprite?.setMovement(dx, dy);
  }

  private glint(cast: MimicCast, turn: SkillTurn, kind: GlintKind, left: number): void {
    const lead = kind === 'parry' ? BLOCK.bossGlintLeadMs : BLOCK.unblockableGlintLeadMs;
    if (cast.glinted || left > lead) return;
    cast.glinted = true;
    const { character: c, aim, stats } = this.body;
    turn.glint(c.x + aim.x * 50, c.y - stats.height * 0.5, kind, Math.max(0, left));
  }

  private pose(time: number): void {
    const { cast, body: { sprite } } = this;
    if (!sprite) return;
    if (this.opened) { sprite.showPose('mimic-open', 0); return; }
    if (!cast || cast.step === 'listen' || cast.step === 'breath') { sprite.endPose(); return; }
    const swing = cast.step === 'strike' || cast.step === 'gap' && time - cast.at < 90;
    if (cast.skill === 'echo') {
      sprite.showPose(cast.step === 'leap' ? 'mimic-roll' : 'mimic-heavy', swing ? 1 : 0);
    } else if (cast.step === 'riposte' || swing && this.beat === 'guard') {
      sprite.showPose('mimic-cut', 1);
    } else {
      sprite.showPose(`mimic-${this.beat ?? 'guard'}`, swing ? 1 : 0);
    }
  }
}
