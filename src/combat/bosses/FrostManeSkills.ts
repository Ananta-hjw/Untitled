import { BLOCK } from '../../config.ts';
import type { BossStrike } from '../bossMoves';
import type { BossStrikeFx } from '../BossStrikeFx';
import { FROST_MANE, cartFar, cartRunMs, cartStop, insideSlam, insideSlamOuterRing, nextBearSkill, slamCenter, type BearSkill } from '../frostMane.ts';
import { CAST_GRIP, CHANNEL_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { FrostManePainter } from './FrostManePainter';
import { SkillCaster } from './SkillCaster.ts';

/**
 * 서리갈기 곰이 지금 쓰는 기술. 내려찍기: cast → telegraph(갈라짐) → burst.
 * 수레 돌진: windup(몸을 낮춤) → run(곧게 달림) → eat(수레를 먹음) 또는 막혀서 멈춤. 포효: roar.
 */
export interface BearCast {
  skill: BearSkill;
  step: 'cast' | 'telegraph' | 'burst' | 'windup' | 'run' | 'eat' | 'roar';
  at: number;
  /** 내려찍기의 갈라짐 가운데 */
  center?: Vec;
  /** 내려찍기 2차 바깥 서리 도넛 파동을 이미 터뜨렸는지 */
  outerFired?: boolean;
  /** 수레 돌진: 달리기 시작한 자리, 멈출 자리, 달리는 시간, 지금까지 옮긴 비율 */
  from?: Vec;
  stop?: Vec;
  runMs?: number;
  done?: number;
  /** 포효로 늑대를 불렀다고 알렸는지 */
  called?: boolean;
}

const FIRST_STEP = { slam: 'cast', cart: 'windup', roar: 'roar' } as const;

/** 서리갈기 곰 (4장, 규칙은 frostMane.ts): 내려찍기·수레 돌진, 절반 아래에서 한 번 포효 */
export class FrostManeSkills extends SkillCaster<BearCast> {
  protected readonly restMs = FROST_MANE.skillEveryMs;
  private readonly painter: FrostManePainter;
  private cartReadyAt = 0;
  private roared = false;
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

  override get grip(): SkillGrip {
    return this.cast?.skill === 'roar' ? CHANNEL_GRIP : CAST_GRIP;
  }

  /** 도약 덮치기나 수레 돌진 중 */
  get heavyRush(): boolean {
    return this.cast?.skill === 'cart' || this.body.strike?.pose === 'leap';
  }

  /** 포효는 연계를 기다리지 않는다 */
  protected override get urgent(): boolean {
    const { hp, maxHp } = this.body.character;
    return !this.roared && hp / maxHp < FROST_MANE.roar.below;
  }

  choose({ time, opponent, area }: SkillTurn): boolean {
    if (this.waits) return false;
    const { character: c } = this.body;
    const { dx, dy } = this.toward(opponent);
    const { cart } = this;
    // 수레 한가운데는 수레 장애물 안이라, 수레 앞에서 멈출 자리까지 길이 트였는지 본다.
    const stop = cart && cartStop(c, cart);
    const skill = nextBearSkill({ now: time, readyAt: this.readyAt, hpRatio: c.hp / c.maxHp, roared: this.roared,
      distance: Math.hypot(dx, dy), cartReadyAt: this.cartReadyAt,
      cartOpen: !!cart && !!stop && cartFar(c, cart) && area.hasClearPath(c.x, c.y, stop.x, stop.y) });
    if (!skill) return false;
    const cast: BearCast = { skill, step: FIRST_STEP[skill], at: time };
    if (skill === 'roar') this.roared = true;
    if (skill === 'cart' && cart) {
      this.cartReadyAt = time + FROST_MANE.cart.cooldownMs;
      this.begin(cast, cart.x - c.x, cart.y - c.y);
    } else this.begin(cast, dx, dy);
    return true;
  }

  /** 연계 타의 자세: 돌진, 도약 뒤 내려찍기, 포효 뒤 휩쓸기 (할퀴기는 보통 공격 그림) */
  showStrikePose({ pose }: BossStrike, elapsed: number, windupMs: number, strikeMs: number, returnMs: number): boolean {
    if (pose === 'claw') return false;
    const { sprite } = this.body;
    if (elapsed >= windupMs + strikeMs + returnMs) {
      sprite?.endPose();
      return true;
    }
    const step = elapsed < windupMs * 0.55 ? 0 : elapsed < windupMs ? 1 : elapsed < windupMs + strikeMs ? 2 : 3;
    if (pose === 'rush') sprite?.showPose('bear-charge', step);
    else if (pose === 'leap') sprite?.showPose(step < 2 ? 'bear-charge' : 'bear-slam', step);
    else if (pose === 'sweep') sprite?.showPose(step < 2 ? 'bear-roar' : 'bear-slam', step < 2 ? step + 1 : step);
    else sprite?.showPose('bear-slam', step);
    return true;
  }

  /** 포효의 서리 숨과 수레로 달리는 바람 줄 */
  paintCast(fx: BossStrikeFx, time: number): boolean {
    const { cast } = this;
    const { character: c, aim, facing, stats } = this.body;
    if (cast?.skill === 'roar') {
      fx.frostRoar(c.x, c.y, stats.height, facing, (time - cast.at) / FROST_MANE.roar.castMs);
      return true;
    }
    if (cast?.step === 'run' && cast.runMs) {
      fx.rush(c.x, c.y, stats.height, aim, (time - cast.at) / cast.runMs);
      return true;
    }
    return false;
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
    else if (cast.skill === 'cart') this.rushCart(cast, turn);
    else this.roar(cast, turn);
  }

  /** 내려찍기: 앞발을 드는 동안만 몸을 돌리고, 갈라짐이 터진 뒤 바깥 고리가 한 번 더 터진다 (안쪽은 안전하다) */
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
      this.crack(cast.center!, insideSlam, turn);
      return;
    }
    if (!cast.outerFired && elapsed >= S.outerDelayMs && cast.center) {
      cast.outerFired = true;
      body.cueSwing();
      this.crack(cast.center, insideSlamOuterRing, turn);
    }
    sprite?.showPose('bear-slam', elapsed < S.outerDelayMs + 180 ? 2 : 3);
    if (elapsed >= Math.max(S.recoverMs, S.outerDelayMs + 340)) this.finish(time, 160);
  }

  /** 땅이 터진다. 맞았는지는 주인공 기준이다 (동료는 싸움이 따로 본다) */
  private crack(center: Vec, inside: (center: Vec, x: number, y: number) => boolean, { player, blow }: SkillTurn): void {
    const dx = player.x - center.x, dy = player.y - center.y;
    const distance = Math.hypot(dx, dy) || 1;
    blow('slam', player.alive && inside(center, player.x, player.y), dx / distance, dy / distance);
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

  /** 포효: 서리 늑대는 싸움이 부른다 */
  private roar(cast: BearCast, { time, opponent, signal }: SkillTurn): void {
    const { character: c, sprite } = this.body;
    const R = FROST_MANE.roar;
    const elapsed = time - cast.at;
    c.setMotion(false, opponent.x - c.x);
    sprite?.showPose('bear-roar', Math.min(3, Math.floor(4 * elapsed / R.castMs)));
    if (!cast.called && elapsed >= R.castMs * 0.4) {
      cast.called = true;
      c.flash(0xdff3ff);
      signal('bear-roar');
    }
    if (elapsed >= R.castMs) this.finish(time, 300);
  }
}
