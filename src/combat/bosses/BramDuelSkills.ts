import { BLOCK, VERTICAL_SPEED_RATIO } from '../../config.ts';
import { BRAM_DUEL, NO_FRONTAL_HITS, counterCatches, flankGoal, frontalHit, grabDistance, nextBramSkill, shoveReaches, sidestepVector, skillGap, tempo, wideWindups, withinArc,
  type BramSkill, type FrontalHits } from '../bramDuel.ts';
import type { BramDuelFx } from '../BramDuelFx';
import { meleeLungeConfig } from '../enemyTracking.ts';
import { spacingStepScale } from '../spacing.ts';
import type { BossBody, SkillTurn, Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';

/**
 * 브람이 지금 쓰는 앞 단계 기술: 받아치기 자세(stance), 흘려 넘기기 옆걸음(step), 어깨 밀치기(windup → strike).
 * 넓게 베기·붙잡기 돌진과, 받아치기·흘려 넘기기 뒤의 한 칼은 보통 공격으로 친다(패링·저스트 회피가 그대로 통한다).
 */
export interface DuelCast {
  skill: Exclude<BramSkill, 'wide' | 'grab'>;
  step: 'stance' | 'step' | 'windup' | 'strike';
  at: number;
  /** 옆걸음 방향 (흘려 넘기기) */
  dir?: Vec;
  /** 옆걸음·밀고 들어오기에서 지금까지 옮긴 비율 */
  done: number;
  /** 받아치기 자세에서 앞쪽 칼을 막았는지 */
  caught?: boolean;
  /** 어깨 밀치기가 닿았는지 */
  landed?: boolean;
}

const FIRST_STEP = { counter: 'stance', sidestep: 'step', shove: 'windup' } as const;
/** 2페이즈 어깨 밀치기 뒤, 시온이 가까우면 반 박자 뒤에 잇는 회전 베기 */
const SHOVE_CUT = { range: 235, windupMs: 520, damageScale: 1.05 };
/** 연속 베기 2·3타의 예비 동작 동안 비스듬히 딛는 걸음 */
const COMBO_SIDE_SPEED = 0.62;

/** 브람 (4장 오해의 결투, 규칙은 bramDuel.ts): 한 번에 기술 하나, 기술 사이에는 시온 둘레를 옆으로 돈다 */
export class BramDuelSkills extends SkillCaster<DuelCast> {
  readonly standOff = BRAM_DUEL.footwork.standOff - 30;
  /** 기술 사이의 틈은 기술이 다 끝난 뒤(되받는 칼까지)부터 재므로 choose가 정한다 */
  protected readonly restMs = 0;
  private readonly fx: BramDuelFx;
  /** 기술 차례 자리와, 방금까지 기술을 쓰는 중이었는지 */
  private index = 0;
  private busy = false;
  /** 옆으로 도는 방향과 바꾼 때 */
  private side: 1 | -1 = 1;
  private sideAt = 0;
  /** 흘려 넘기기를 부르는 정면 연타 */
  private frontal: FrontalHits = NO_FRONTAL_HITS;
  private scale = 1;
  /** 붙잡기 돌진 중이면 달려드는 거리 (시온 앞에서 멈춘다) */
  private grab?: number;

  constructor(body: BossBody, fx: BramDuelFx) {
    super(body);
    this.fx = fx;
  }

  start(time: number): void {
    this.readyAt = time + BRAM_DUEL.firstSkillMs;
  }

  get attackScale(): number {
    return this.scale;
  }

  get chargeDistance(): number | undefined {
    return this.grab;
  }

  /** 흘려 넘기는 옆걸음에는 칼이 닿지 않는다 */
  get untouchable(): boolean {
    return this.cast?.step === 'step';
  }

  /**
   * 시온의 칼이 닿았다. 받아치기 자세로 앞쪽 칼을 막았으면 true (곧바로 되받아 벤다).
   * 아니면 정면 연타를 센다 (세 번이면 흘려 넘기기).
   */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean {
    const { cast } = this;
    const { character: c, aim, facing, stats } = this.body;
    const dx = heroX - c.x, dy = heroY - c.y;
    if (cast?.step === 'stance' && !cast.caught && counterCatches(true, aim, dx, dy, piercing)) {
      cast.caught = true;
      this.fx.bladeCaught(c.x, c.y, stats.height, aim, time);
      c.flash(0xfff4c8);
      return true;
    }
    this.frontal = frontalHit(this.frontal, time, withinArc(facing, dx, dy, BRAM_DUEL.sidestep.frontHalfDeg));
    return false;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { phase } = this.body;
    if (this.busy) {
      this.busy = false;
      this.readyAt = Math.max(this.readyAt, time + skillGap(phase));
    }
    const { dx, dy } = this.toward(opponent);
    const choice = nextBramSkill({ phase, distance: Math.hypot(dx, dy), now: time, readyAt: this.readyAt, frontal: this.frontal, index: this.index });
    if (!choice) return false;
    this.index = choice.next;
    this.frontal = NO_FRONTAL_HITS;
    this.busy = true;
    this.startSkill(time, choice.skill, dx, dy);
    return true;
  }

  /** 정면에 멈춰 서지 않고 시온 둘레를 돈다. 벽이나 결계에 막히면 반대쪽으로 돈다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this;
    const { character: c, sprite, stats } = body;
    const { dx, dy } = this.toward(opponent);
    if (time - this.sideAt >= BRAM_DUEL.footwork.switchMs) this.turnBack(time);
    const goal = flankGoal(c, opponent, this.side);
    const step = stats.speed * BRAM_DUEL.footwork.speedScale[body.phase - 1]! * body.speedScale(time) * dt;
    if (!body.stepToward(goal.x, goal.y, step, area, opponent) && Math.hypot(goal.x - c.x, goal.y - c.y) >= 6) this.turnBack(time);
    // 옆으로 돌면서도 몸은 시온을 본다.
    sprite?.setMovement(dx, dy);
    return true;
  }

  windupStep({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this;
    const { character: c, stats, swing } = body;
    if (!swing || swing.index === 0) return false;
    const dir = sidestepVector(c, opponent, swing.index % 2 === 0 ? 1 : -1);
    const step = stats.speed * COMBO_SIDE_SPEED * dt;
    const dx = dir.x * step, dy = dir.y * step * VERTICAL_SPEED_RATIO;
    const keep = spacingStepScale(c, dx, dy, [opponent]);
    body.shift(dx * keep, dy * keep, area);
    body.ghost(time);
    return true;
  }

  attackDropped(): void {
    this.grab = undefined;
  }

  override cancel(time: number): void {
    super.cancel(time);
    this.grab = undefined;
    this.fx.clear();
    this.fx.cancelCatch();
  }

  override clear(): void {
    super.clear();
    this.grab = undefined;
    this.fx.clear();
    this.fx.cancelCatch();
  }

  protected override dropped(): void {
    this.fx.clear();
  }

  /** 자세와 검기 (BramDuelFx) */
  draw(time: number): void {
    const { cast, fx, body } = this;
    const { character: c, aim, sprite, stats, swing } = body;
    fx.updateCatch(time);
    if (cast?.skill === 'counter') {
      sprite?.showPose('bram-defense', cast.caught ? 2 : 0);
      fx.stance(c.x, c.y, stats.height, aim, time, !!cast.caught);
      return;
    }
    if (cast?.skill === 'shove') {
      const windupMs = tempo(BRAM_DUEL.shove.windupMs, body.phase);
      const rushing = cast.step === 'strike';
      const elapsed = time - cast.at;
      sprite?.showPose('bram-shove', rushing ? 2 : elapsed < windupMs / 2 ? 0 : 1);
      fx.shove(c.x, c.y, stats.height, aim, Math.min(1, elapsed / (rushing ? BRAM_DUEL.shove.strikeMs : windupMs)), rushing);
      return;
    }
    sprite?.endPose();
    const after = swing ? time - swing.startedAt - swing.windupMs : -1;
    if (!swing || after < 0) {
      fx.clear();
      return;
    }
    fx.slash(c.x, c.y, stats.height, aim, after / (swing.strikeMs + swing.returnMs), swing.index % 2 === 0 ? 1 : -1,
      meleeLungeConfig(body.kind).reachForward + 70);
  }

  protected run(cast: DuelCast, turn: SkillTurn): void {
    if (cast.skill === 'counter') this.counter(cast, turn);
    else if (cast.skill === 'sidestep') this.sidestep(cast, turn);
    else this.shove(cast, turn);
  }

  private startSkill(time: number, skill: BramSkill, dx: number, dy: number): void {
    const { body } = this;
    const { character: c, phase } = body;
    if (skill === 'wide' || skill === 'grab') {
      body.dropAttack();
      if (skill === 'grab') this.grab = grabDistance(Math.hypot(dx, dy) || 1);
      this.cut(time, skill === 'wide' ? wideWindups(phase) : [tempo(BRAM_DUEL.grab.windupMs, phase)], BRAM_DUEL[skill].damageScale, dx, dy);
      return;
    }
    this.begin({ skill, step: FIRST_STEP[skill], at: time, done: 0,
      ...(skill === 'sidestep' ? { dir: sidestepVector(c, { x: c.x + dx, y: c.y + dy }, this.side) } : {}) }, dx, dy);
  }

  /** 패링할 수 있는 칼로 친다 */
  private cut(time: number, windups: readonly number[], damageScale: number, dx: number, dy: number): void {
    this.cast = undefined;
    this.scale = damageScale;
    this.body.attack(time, windups, dx, dy);
  }

  /** 받아치기 자세: 앞에서 친 칼을 막으면 곧바로 되받아 벤다. 자세는 공격이 아니라 안광을 띄우지 않는다 */
  private counter(cast: DuelCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, phase } = this.body;
    const C = BRAM_DUEL.counter;
    const { dx, dy } = this.toward(opponent);
    c.setMotion(false, dx);
    this.trackAim(turn);
    if (cast.caught) this.cut(time, [tempo(C.riposteWindupMs, phase)], C.damageScale, dx, dy);
    else if (time - cast.at >= tempo(C.stanceMs, phase)) this.finish(time, C.recoverMs);
  }

  /** 흘려 넘기기: 옆구리로 들어서서 한 칼 */
  private sidestep(cast: DuelCast, { time, opponent, area }: SkillTurn): void {
    const { body } = this;
    const { character: c, sprite, phase } = body;
    const S = BRAM_DUEL.sidestep;
    const { dx, dy } = this.toward(opponent);
    const elapsed = time - cast.at;
    const t = Math.min(1, elapsed / S.stepMs);
    const eased = 1 - (1 - t) ** 2;
    const dir = cast.dir ?? { x: 0, y: 1 };
    const step = (eased - cast.done) * S.distance;
    if (step > 0) {
      body.shift(dir.x * step, dir.y * step * VERTICAL_SPEED_RATIO, area);
      cast.done = eased;
    }
    c.setMotion(true, dx);
    sprite?.setMovement(dx, dy);
    if (elapsed >= S.stepMs * 0.4) body.ghost(time);
    if (t < 1) return;
    const after = this.toward(opponent);
    this.cut(time, [tempo(S.cutWindupMs, phase)], S.damageScale, after.dx, after.dy);
  }

  /** 어깨 밀치기: 막을 수 없어 회피로만 피한다 */
  private shove(cast: DuelCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { body } = this;
    const { character: c, aim, stats, phase } = body;
    const elapsed = time - cast.at;
    if (cast.step !== 'windup') {
      this.shoveIn(cast, turn);
      return;
    }
    const windupMs = tempo(BRAM_DUEL.shove.windupMs, phase);
    const glintAt = Math.max(0, windupMs - BLOCK.unblockableGlintLeadMs);
    c.setMotion(false, this.toward(opponent).dx);
    if (elapsed <= Math.min(windupMs * 0.6, Math.max(windupMs * 0.25, glintAt))) this.trackAim(turn);
    if (elapsed >= glintAt) {
      this.glintOnce(turn, c.x + aim.x * 30, c.y - stats.height * 0.6, 'dodge', Math.min(windupMs, BLOCK.unblockableGlintLeadMs));
    }
    if (elapsed < windupMs) return;
    this.next(cast, 'strike', time, { done: 0 });
    body.cueSwing();
    c.flash(0xffffff);
  }

  /** 밀고 들어온다: 몸이 겹치기 직전에 멈추고, 밀쳐 내는 범위가 그 앞으로 닿는다 */
  private shoveIn(cast: DuelCast, turn: SkillTurn): void {
    const { time, opponent, area } = turn;
    const { body } = this;
    const { character: c, aim, phase } = body;
    const S = BRAM_DUEL.shove;
    const t = Math.min(1, (time - cast.at) / S.strikeMs);
    const eased = t * t;
    const step = (eased - cast.done) * S.distance;
    if (step > 0) {
      const keep = opponent.alive ? spacingStepScale(c, aim.x * step, aim.y * step, [opponent]) : 1;
      body.shift(aim.x * step * keep, aim.y * step * keep, area);
      cast.done = eased;
    }
    c.setMotion(true, aim.x);
    body.ghost(time);
    if (!cast.landed && opponent.alive && shoveReaches(c, aim, opponent.x, opponent.y)) {
      cast.landed = true;
      turn.blow('shove', true, aim.x, aim.y);
      if (this.cast !== cast) return;
    }
    if (t < 1) return;
    const { dx, dy } = this.toward(opponent);
    if (phase === 2 && opponent.alive && Math.hypot(dx, dy) <= SHOVE_CUT.range) {
      this.cut(time, [tempo(SHOVE_CUT.windupMs, phase)], SHOVE_CUT.damageScale, dx, dy);
    } else this.finish(time, tempo(S.recoverMs, phase));
  }

  private turnBack(time: number): void {
    this.side = this.side === 1 ? -1 : 1;
    this.sideAt = time;
  }
}
