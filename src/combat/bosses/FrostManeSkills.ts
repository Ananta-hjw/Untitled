import { BLOCK } from '../../config.ts';
import type { BossStrike } from '../bossMoves';
import type { BossStrikeFx } from '../BossStrikeFx';
import { FROST_MANE, cartFar, cartRunMs, cartStop, insideSlam, nextBearSkill, slamCenter, type BearSkill } from '../frostMane.ts';
import { type BossBody, type SkillTurn, type Vec } from './BossSkills.ts';
import type { FrostManePainter } from './FrostManePainter';
import { SkillCaster } from './SkillCaster.ts';

/**
 * 서리갈기 곰이 지금 쓰는 기술. 내려찍기: cast → telegraph(갈라짐) → burst.
 * 수레 돌진: windup(몸을 낮춤) → run(곧게 달림) → eat(수레를 먹음) 또는 막혀서 멈춤.
 */
export interface BearCast {
  skill: BearSkill;
  step: 'cast' | 'telegraph' | 'burst' | 'windup' | 'run' | 'eat';
  at: number;
  /** 내려찍기의 갈라짐 가운데 */
  center?: Vec;
  /** 수레 돌진: 달리기 시작한 자리, 멈출 자리, 달리는 시간, 지금까지 옮긴 비율 */
  from?: Vec;
  stop?: Vec;
  runMs?: number;
  done?: number;
}

const FIRST_STEP = { slam: 'cast', cart: 'windup' } as const;

/** 서리갈기 곰 (4장, 규칙은 frostMane.ts): 내려찍기와 수레 돌진 */
export class FrostManeSkills extends SkillCaster<BearCast> {
  protected readonly restMs = FROST_MANE.skillEveryMs;
  private readonly painter: FrostManePainter;
  private cartReadyAt = 0;
  /** 냄새를 맡고 달려들 식량 수레 자리 */
  private cart?: Vec;

  constructor(body: BossBody, painter: FrostManePainter) {
    super(body);
    this.painter = painter;
  }

  start(time: number): void {
    this.readyAt = time + FROST_MANE.firstSkillMs;
    this.cartReadyAt = time + FROST_MANE.cart.firstMs;
  }

  /** 식량 수레 자리를 정한다 (싸움이 부른다) */
  aimCart(at: Vec): void {
    this.cart = { ...at };
  }

  /** 수레 돌진 중 */
  get heavyRush(): boolean {
    return this.cast?.skill === 'cart';
  }

  choose({ time, opponent, area }: SkillTurn): boolean {
    if (this.waits) return false;
    const { character: c } = this.body;
    const { dx, dy } = this.toward(opponent);
    const { cart } = this;
    // 수레 한가운데는 수레 장애물 안이라, 수레 앞에서 멈출 자리까지 길이 트였는지 본다.
    const stop = cart && cartStop(c, cart);
    const skill = nextBearSkill({ now: time, readyAt: this.readyAt, distance: Math.hypot(dx, dy), cartReadyAt: this.cartReadyAt,
      cartOpen: !!cart && !!stop && cartFar(c, cart) && area.hasClearPath(c.x, c.y, stop.x, stop.y) });
    if (!skill) return false;
    const cast: BearCast = { skill, step: FIRST_STEP[skill], at: time };
    if (skill === 'cart' && cart) {
      this.cartReadyAt = time + FROST_MANE.cart.cooldownMs;
      this.begin(cast, cart.x - c.x, cart.y - c.y);
    } else this.begin(cast, dx, dy);
    return true;
  }

  /** 연계 타의 자세: 어깨 들이받기 (할퀴기는 보통 공격 그림) */
  showStrikePose({ pose }: BossStrike, elapsed: number, windupMs: number, strikeMs: number, returnMs: number): boolean {
    if (pose !== 'rush') return false;
    const { sprite } = this.body;
    if (elapsed >= windupMs + strikeMs + returnMs) sprite?.endPose();
    else sprite?.showPose('bear-charge', elapsed < windupMs * 0.55 ? 0 : elapsed < windupMs ? 1 : elapsed < windupMs + strikeMs ? 2 : 3);
    return true;
  }

  /** 수레로 달리는 바람 줄 */
  paintCast(fx: BossStrikeFx, time: number): boolean {
    const { cast } = this;
    if (cast?.step !== 'run' || !cast.runMs) return false;
    const { character: c, aim, stats } = this.body;
    fx.rush(c.x, c.y, stats.height, aim, (time - cast.at) / cast.runMs);
    return true;
  }

  draw(time: number): void {
    this.painter.draw(this.cast, this.body.character, this.body.aim, this.cart, time);
  }

  override clear(): void {
    super.clear();
    this.painter.clear();
  }

  protected override dropped(): void {
    super.dropped();
    this.painter.clear();
    this.body.clearStrikeFx();
  }

  protected run(cast: BearCast, turn: SkillTurn): void {
    if (cast.skill === 'slam') this.slam(cast, turn);
    else this.rushCart(cast, turn);
  }

  /** 내려찍기: 앞발을 드는 동안만 몸을 돌리고, 예고가 차면 땅이 터진다 */
  private slam(cast: BearCast, turn: SkillTurn): void {
    const { time } = turn;
    const { body } = this;
    const { character: c, aim, sprite, stats } = body;
    const S = FROST_MANE.slam;
    const elapsed = time - cast.at;
    c.setMotion(false, aim.x);
    if (cast.step === 'cast') {
      sprite?.showPose('bear-slam', elapsed < S.castMs / 2 ? 0 : 1);
      this.trackAim(turn);
      if (elapsed >= S.castMs) this.next(cast, 'telegraph', time, { center: slamCenter(c, aim) });
      return;
    }
    if (cast.step === 'telegraph') {
      sprite?.showPose('bear-slam', 1);
      if (elapsed >= Math.max(0, S.telegraphMs - BLOCK.unblockableGlintLeadMs)) {
        this.glintOnce(turn, c.x + aim.x * 40, c.y - stats.height * 0.8, 'dodge', BLOCK.unblockableGlintLeadMs);
      }
      if (elapsed < S.telegraphMs) return;
      this.next(cast, 'burst', time);
      sprite?.showPose('bear-slam', 2);
      body.cueSwing();
      c.flash(0xffffff);
      this.crack(cast.center!, turn);
      return;
    }
    sprite?.showPose('bear-slam', elapsed < 260 ? 2 : 3);
    if (elapsed >= S.recoverMs) this.finish(time, 160);
  }

  /** 최근 내려찍기의 실제 타격 중심 (바닥 균열 연출용) */
  get slamCenter(): Vec | undefined {
    return this.cast?.skill === 'slam' ? this.cast.center : undefined;
  }

  /** 땅이 터진다. 맞았는지는 주인공 기준이다 (동료는 싸움이 따로 본다) */
  private crack(center: Vec, { player, blow }: SkillTurn): void {
    const dx = player.x - center.x, dy = player.y - center.y;
    const distance = Math.hypot(dx, dy) || 1;
    blow('slam', player.alive && insideSlam(center, player.x, player.y), dx / distance, dy / distance);
  }

  /** 수레 돌진: 앞을 막아선 사람에게 닿으면 (맞든 패링하든) 멈추고, 수레에 닿으면 먹는다 */
  private rushCart(cast: BearCast, turn: SkillTurn): void {
    const { time } = turn;
    const { body } = this;
    const { character: c, aim, sprite, stats } = body;
    const C = FROST_MANE.cart;
    const elapsed = time - cast.at;
    if (cast.step === 'windup') {
      c.setMotion(false, aim.x);
      sprite?.showPose('bear-charge', elapsed < C.windupMs / 2 ? 0 : 1);
      if (elapsed >= Math.max(0, C.windupMs - BLOCK.bossGlintLeadMs)) {
        this.glintOnce(turn, c.x + aim.x * 40, c.y - stats.height * 0.55, 'parry', BLOCK.bossGlintLeadMs);
      }
      if (elapsed < C.windupMs) return;
      const stop = cartStop(c, this.cart ?? { x: c.x + aim.x * 400, y: c.y + aim.y * 400 });
      this.next(cast, 'run', time, { from: { x: c.x, y: c.y }, stop, runMs: Math.max(1, cartRunMs(c, stop)), done: 0 });
      body.cueSwing();
      c.flash(0xffffff);
      return;
    }
    if (cast.step === 'run') {
      this.runToCart(cast, turn);
      return;
    }
    // 수레를 먹는다 (맞아도 멈추지 않는다)
    c.setMotion(false, aim.x);
    sprite?.showPose('bear-charge', 3);
    if (elapsed >= C.eatMs) this.finish(time, 200);
  }

  private runToCart(cast: BearCast, turn: SkillTurn): void {
    const { time, area } = turn;
    const { body, cart } = this;
    const { character: c, aim, sprite } = body;
    const C = FROST_MANE.cart;
    const elapsed = time - cast.at;
    const from = cast.from!, stop = cast.stop!;
    const t = Math.min(1, elapsed / cast.runMs!);
    const prev = { x: c.x, y: c.y };
    const step = t - (cast.done ?? 0);
    if (step > 0) {
      body.shift((stop.x - from.x) * step, (stop.y - from.y) * step, area);
      cast.done = t;
    }
    c.setMotion(true, aim.x);
    sprite?.setMovement(aim.x, aim.y);
    sprite?.showPose('bear-charge', Math.floor(elapsed / 100) % 2 + 2);
    body.ghost(time);
    if (turn.strike({ fromX: prev.x, fromY: prev.y, toX: c.x, toY: c.y, radiusX: C.rx, radiusY: C.ry,
      dx: aim.x, dy: aim.y, damageScale: C.damageScale, melee: true })) {
      if (this.cast === cast) this.finish(time, C.blockedRecoverMs);
      return;
    }
    const stuck = step > 0 && Math.hypot(c.x - prev.x, c.y - prev.y) < 0.5;
    if (t < 1 && !stuck) return;
    if (cart && Math.hypot(cart.x - c.x, cart.y - c.y) <= C.stopShort + 60) {
      this.next(cast, 'eat', time);
      turn.signal('feast', false, aim.x, aim.y);
    } else this.finish(time, 400);
  }
}
