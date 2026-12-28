import { BLOCK } from '../../config.ts';
import {
  BRAM_DUEL, counterCatches, cutLunge, flankGoal, holdMs, nextStances, sweepReaches, tempo, type BramStance, type StanceMove,
} from '../bramDuel.ts';
import type { BramDuelFx } from '../BramDuelFx';
import type { EnemyHit } from '../monsterTypes';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';

/** 브람이 잡은 자세 하나와 거기서 이어지는 칼 */
export interface DuelCast {
  skill: BramStance;
  /** feint(속이는 자세) → hold → strike → recover. 받아치면 riposte → strike, 자세가 무너지면 broken */
  step: 'feint' | 'hold' | 'riposte' | 'strike' | 'recover' | 'broken';
  at: number;
  /** 속이려고 먼저 보여 주는 자세 */
  feint?: BramStance;
  /** 버티는 시간 */
  holdMs: number;
  /** 내려치며 내디딜 거리와 지금까지 옮긴 비율 */
  lunge: number;
  done: number;
  /** 내려치기 시작한 자리 */
  from?: Vec;
  /** 칼이 지나갔는지 (한 번만 친다) */
  landed?: boolean;
  /** 내린 칼끝에 시온의 칼이 걸렸는지 */
  caught?: boolean;
}

/** 보통 공격처럼 저스트 회피로 끊긴다 */
const CUT_GRIP: SkillGrip = { ...CAST_GRIP, parryable: true };
/** 칼을 거두거나 자세가 무너져 열려 있다 */
/** 자세마다 보이는 그림: 치켜든 칼, 옆으로 뻗은 칼, 칼끝을 내린 자세 (공격 시트의 칸) */
const POSE: Record<BramStance, number> = { raised: 1, level: 2, lowered: 3 };
/** 칼날이 지나간 것으로 치는 때 (strikeMs 안의 비율) */
const CONTACT = 0.72;

/** 브람 (4장 오해의 결투, 규칙은 bramDuel.ts): 자세를 잡고 다가온다. 자세마다 답이 다르다 */
export class BramDuelSkills extends SkillCaster<DuelCast> {
  private readonly fx: BramDuelFx;
  /** 쉬지 않고 이어 잡을 자세들 */
  private queue: StanceMove[] = [];
  private last?: BramStance;
  /** 옆으로 도는 방향과 바꾼 때 */
  private side: 1 | -1 = 1;
  private sideAt = 0;

  constructor(body: BossBody, fx: BramDuelFx) {
    super(body);
    this.fx = fx;
  }

  protected get restMs(): number {
    return BRAM_DUEL.restMs[this.phaseIndex];
  }

  start(time: number): void {
    this.readyAt = time + BRAM_DUEL.firstSkillMs;
  }

  override get grip(): SkillGrip {
    const { cast } = this;
    if (cast?.step === 'recover' || cast?.step === 'broken') return OPEN_GRIP;
    return cast && cast.skill !== 'level' && (cast.step === 'strike' || cast.step === 'riposte') ? CUT_GRIP : CAST_GRIP;
  }

  get strikePose(): 'slash' | 'sweep' | undefined {
    if (this.cast?.step !== 'strike') return undefined;
    return this.cast.skill === 'level' ? 'sweep' : 'slash';
  }

  /** 시온의 칼이 닿았다: 칼끝을 내리고 기다리던 중이면 막고 곧바로 되받아 벤다 */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean {
    const { cast } = this;
    const { character: c, aim, stats } = this.body;
    if (cast?.skill !== 'lowered' || cast.step !== 'hold' || time - cast.at < BRAM_DUEL.settleMs
      || !counterCatches(aim, heroX - c.x, heroY - c.y, piercing)) return false;
    this.next(cast, 'riposte', time, { caught: true });
    this.fx.bladeCaught(c.x, c.y, stats.height, aim, time);
    c.flash(0xfff4c8);
    return true;
  }

  /** 내려친 칼을 정밀 패링했다: 자세가 크게 무너진다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || cast?.step !== 'strike' || cast.skill === 'level') return false;
    this.queue = [];
    this.next(cast, 'broken', time);
    return true;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    if (time < this.readyAt || !opponent.alive) return false;
    const { dx, dy } = this.toward(opponent);
    if (Math.hypot(dx, dy) > BRAM_DUEL.range) return false;
    this.queue = nextStances(this.body.phase, this.last, Math.random);
    this.takeStance(time, dx, dy);
    return true;
  }

  /** 자세를 풀고 있는 동안: 멀면 걸어오고, 가까우면 시온을 본 채 천천히 돈다. 벽이나 결계에 막히면 반대쪽으로 돈다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this;
    const { character: c, sprite, stats } = body;
    const F = BRAM_DUEL.footwork;
    const { dx, dy } = this.toward(opponent);
    const pace = stats.speed * body.speedScale(time) * dt;
    if (Math.hypot(dx, dy) > F.closeIn) {
      body.stepToward(opponent.x, opponent.y, pace * F.closeInScale, area, opponent);
      return true;
    }
    if (time - this.sideAt >= F.switchMs) this.turnBack(time);
    const goal = flankGoal(c, opponent, this.side);
    if (!body.stepToward(goal.x, goal.y, pace * F.speedScale[this.phaseIndex], area, opponent)
      && Math.hypot(goal.x - c.x, goal.y - c.y) >= 6) this.turnBack(time);
    // 옆으로 돌면서도 몸은 시온을 본다.
    sprite?.setMovement(dx, dy);
    return true;
  }

  override cancel(time: number): void {
    super.cancel(time);
    this.queue = [];
    this.fx.cancelCatch();
  }

  override clear(): void {
    super.clear();
    this.fx.clear();
    this.fx.cancelCatch();
  }

  protected override dropped(): void {
    super.dropped();
    const sp = this.body.character.sprite;
    sp?.setPosition?.(0, 0);
    sp?.setScale?.(1);
    this.fx.clear();
  }

  /** 자세의 그림과 검기 (BramDuelFx) */
  draw(time: number): void {
    const { cast, fx, body } = this;
    const { character: c, aim, sprite, stats } = body;
    fx.updateCatch(time);
    if (!cast) return;
    const elapsed = time - cast.at;
    if (cast.step === 'feint' || cast.step === 'hold') {
      const stance = cast.step === 'feint' ? cast.feint! : cast.skill;
      // 눕혀 베기(level)가 준비·타격·후딜 모두 attack-2에 고정되던 문제 수정: 준비(hold)에서는 0(낮게 모으기) + 응축 기울기, 타격 때 2로 폭발
      const poseIdx = stance === 'level' ? 0 : POSE[stance];
      sprite?.showPose('attack', poseIdx);
      const settled = Math.min(1, elapsed / BRAM_DUEL.settleMs);
      const holdP = cast.step === 'hold' ? Math.min(1, elapsed / Math.max(1, cast.holdMs)) : 0;
      const tremble = holdP > 0.72 ? Math.sin(time / 22) * 2.5 : 0;
      c.sprite.setPosition(-aim.x * 14 * holdP + tremble, stance === 'level' ? 5 * holdP : -2 * holdP);
      c.sprite.setScale?.(1 + 0.08 * holdP, 1 - 0.09 * holdP);
      fx.stance(stance, c.x, c.y, stats.height, aim, time, settled, holdP);
    } else if (cast.step === 'riposte') {
      sprite?.showPose('attack', POSE.raised);
      c.sprite.setPosition(-aim.x * 10, 0);
      c.sprite.setScale?.(1.04, 0.96);
      fx.clear();
    } else if (cast.step === 'strike') {
      sprite?.showPose('attack', 2);
      const sT = Math.min(1, elapsed / Math.max(1, this.strikeMs(cast)));
      const snap = Math.sin(Math.min(1, sT / CONTACT) * Math.PI);
      c.sprite.setPosition(aim.x * 22 * snap, aim.y * 8 * snap);
      c.sprite.setScale?.(1 + 0.1 * snap, 1 - 0.08 * snap);
      this.slash(cast, elapsed);
    } else if (cast.step === 'recover') {
      c.sprite.setPosition(0, 0);
      c.sprite.setScale?.(1);
      if (cast.skill === 'lowered' && !cast.caught) {
        sprite?.endPose();
        fx.clear();
      } else {
        sprite?.showPose('attack', cast.skill === 'level' && elapsed < 140 ? 2 : 3);
        this.slash(cast, elapsed + this.strikeMs(cast));
      }
    } else {
      c.sprite.setPosition(0, 0);
      c.sprite.setScale?.(1);
      sprite?.showPose('bram-defense', 1);
      fx.clear();
    }
  }

  /** 휘두른 칼빛은 거두는 동안에도 잠깐 남는다 */
  private slash(cast: DuelCast, elapsed: number): void {
    const { character: c, aim, stats } = this.body;
    const strikeMs = this.strikeMs(cast), total = strikeMs + 260, t = elapsed / total;
    if (cast.skill === 'level') this.fx.sweep(c.x, c.y, stats.height, aim, t, strikeMs / total, BRAM_DUEL.level.rx, BRAM_DUEL.level.ry);
    else this.fx.slash(c.x, c.y, stats.height, aim, t, cast.caught ? -1 : 1, BRAM_DUEL.raised.reach + 66);
  }

  protected run(cast: DuelCast, turn: SkillTurn): void {
    const { time } = turn;
    const elapsed = time - cast.at;
    this.body.character.setMotion(false, this.toward(turn.opponent).dx);
    switch (cast.step) {
      case 'feint':
        this.press(turn);
        if (elapsed >= tempo(BRAM_DUEL.feint.showMs, this.body.phase)) this.next(cast, 'hold', time);
        return;
      case 'hold': return this.hold(cast, turn);
      case 'riposte':
        this.trackAim(turn);
        this.glint(turn, 'parry', BRAM_DUEL.lowered.riposteWindupMs - elapsed);
        if (elapsed >= BRAM_DUEL.lowered.riposteWindupMs) this.swing(cast, turn);
        return;
      case 'strike': return cast.skill === 'level' ? this.sweep(cast, turn) : this.cutDown(cast, turn);
      case 'recover':
        if (elapsed >= this.recoverMs(cast)) this.after(turn);
        return;
      case 'broken':
        if (elapsed >= BRAM_DUEL.raised.brokenMs[this.phaseIndex]) this.finish(time, 120);
        return;
    }
  }

  /** 자세를 잡은 채 다가온다. 내린 칼끝은 제자리에서 기다린다 */
  private hold(cast: DuelCast, turn: SkillTurn): void {
    const { time } = turn;
    const left = cast.holdMs - (time - cast.at);
    if (cast.skill === 'lowered') {
      this.trackAim(turn);
      // 치지 않고 기다렸다: 브람이 먼저 자세를 푼다.
      if (left <= 0) this.next(cast, 'recover', time);
      return;
    }
    this.press(turn);
    if (cast.skill === 'raised') this.glint(turn, 'parry', left + BRAM_DUEL.raised.strikeMs * CONTACT);
    else this.glint(turn, 'dodge', left + BRAM_DUEL.level.strikeMs * CONTACT);
    if (left <= 0) this.swing(cast, turn);
  }

  private press(turn: SkillTurn): void {
    const { body } = this;
    const { time, dt, opponent, area } = turn;
    this.trackAim(turn);
    const { aim, stats, character: c } = body;
    const step = stats.speed * BRAM_DUEL.pressScale * body.speedScale(time) * dt;
    if (step <= 0 || !opponent.alive || Math.hypot(opponent.x - c.x, opponent.y - c.y) <= BRAM_DUEL.pressStop) return;
    body.shift(aim.x * step, aim.y * step, area);
  }

  private swing(cast: DuelCast, { time, opponent }: SkillTurn): void {
    const { character: c } = this.body;
    const { dx, dy } = this.toward(opponent);
    this.next(cast, 'strike', time, { done: 0, landed: false, from: { x: c.x, y: c.y },
      lunge: cast.skill === 'level' ? 0 : cutLunge(Math.hypot(dx, dy)) });
    this.body.cueSwing();
  }

  /** 내려치기(받아치기도 같은 칼): 내디디며 벤다. 막아 낼 수 있다 */
  private cutDown(cast: DuelCast, turn: SkillTurn): void {
    const { body } = this;
    const { character: c, aim } = body;
    const strikeMs = this.strikeMs(cast);
    const t = Math.min(1, (turn.time - cast.at) / strikeMs);
    const eased = 1 - (1 - t) ** 2;
    const step = (eased - cast.done) * cast.lunge;
    cast.done = eased;
    if (step > 0) {
      body.shift(aim.x * step, aim.y * step, turn.area);
      body.ghost(turn.time);
    }
    if (!cast.landed && t >= CONTACT) {
      cast.landed = true;
      turn.strike(this.blade(cast.from!, c, cast.caught ? BRAM_DUEL.lowered.damageScale : BRAM_DUEL.raised.damageScale));
    }
    // 패링당했거나 저스트 회피로 끊겼으면 이미 다른 단계다.
    if (this.cast === cast && cast.step === 'strike' && t >= 1) this.next(cast, 'recover', turn.time);
  }

  /** 눕힌 칼: 몸 둘레를 한 바퀴 벤다. 막을 수 없다 */
  private sweep(cast: DuelCast, turn: SkillTurn): void {
    const { opponent, time } = turn;
    const elapsed = time - cast.at;
    if (!cast.landed && elapsed >= BRAM_DUEL.level.strikeMs * CONTACT) {
      cast.landed = true;
      const { dirX, dirY } = this.toward(opponent);
      turn.blow('sweep', opponent.alive && sweepReaches(this.body.character, opponent.x, opponent.y), dirX, dirY);
    }
    if (this.cast === cast && elapsed >= BRAM_DUEL.level.strikeMs) this.next(cast, 'recover', time);
  }

  /** 자세 하나가 끝났다: 이어 잡을 자세가 있으면 곧바로 잡고, 없으면 숨을 고른다 */
  private after(turn: SkillTurn): void {
    if (this.queue.length === 0 || !turn.opponent.alive) return this.finish(turn.time, 80);
    const { dx, dy } = this.toward(turn.opponent);
    this.takeStance(turn.time, dx, dy);
  }

  private takeStance(time: number, dx: number, dy: number): void {
    const move = this.queue.shift()!;
    this.last = move.stance;
    this.begin({ skill: move.stance, step: move.feint ? 'feint' : 'hold', at: time, feint: move.feint,
      holdMs: holdMs(move.stance, this.body.phase, Math.random), lunge: 0, done: 0 }, dx, dy);
  }

  private blade(from: Vec, to: Vec, damageScale: number): EnemyHit {
    const { aim } = this.body;
    const R = BRAM_DUEL.raised;
    return { fromX: from.x, fromY: from.y, toX: to.x + aim.x * R.reach, toY: to.y + aim.y * R.reach,
      radiusX: R.radiusX, radiusY: R.radiusY, dx: aim.x, dy: aim.y, melee: true, damageScale };
  }

  /** 닿기까지 leftMs 남았을 때 안광을 한 번: 금빛은 막아라, 보랏빛은 피해라 */
  private glint(turn: SkillTurn, kind: 'parry' | 'dodge', leftMs: number): void {
    const { character: c, aim, stats } = this.body;
    if (leftMs > (kind === 'parry' ? BLOCK.bossGlintLeadMs : BLOCK.unblockableGlintLeadMs)) return;
    this.glintOnce(turn, c.x + aim.x * 30, c.y - stats.height * 0.8, kind, Math.max(0, leftMs));
  }

  private strikeMs(cast: DuelCast): number {
    if (cast.caught) return BRAM_DUEL.lowered.riposteStrikeMs;
    return cast.skill === 'level' ? BRAM_DUEL.level.strikeMs : BRAM_DUEL.raised.strikeMs;
  }

  /** 칼을 거두는 틈. 이어 잡을 자세가 있으면 짧게 줄인다 */
  private recoverMs(cast: DuelCast): number {
    const whole = cast.caught ? BRAM_DUEL.raised.recoverMs : BRAM_DUEL[cast.skill].recoverMs;
    return this.queue.length > 0 ? Math.min(whole, BRAM_DUEL.settleMs) : tempo(whole, this.body.phase);
  }

  private get phaseIndex(): 0 | 1 {
    return this.body.phase === 2 ? 1 : 0;
  }

  private turnBack(time: number): void {
    this.side = this.side === 1 ? -1 : 1;
    this.sideAt = time;
  }
}
