import { BLOCK } from '../../config.ts';
import { ASH_ROLLER, bumped, knockProgress, wantsRoll } from '../plateauFoes.ts';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { AshRollerPainter } from './AshRollerPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 구르기: curl(몸을 말아 겨눔) → roll(곧게 구름) → belly(부딪혀 뒤집힘) 또는 stop(스스로 멈춤) */
export interface RollCast {
  skill: 'roll';
  step: 'curl' | 'roll' | 'belly' | 'stop';
  at: number;
  /** 지금까지 구른 거리 */
  gone?: number;
  /** 튕겨 나오기 시작한 자리와 지금까지 튕긴 비율 */
  knocked?: number;
  restMs?: number;
}

/** 잿돌 구르미 (11장, 규칙은 plateauFoes.ts): 벽이나 돌에 부딪히면 배가 드러난다 */
export class AshRollerSkills extends SkillCaster<RollCast> {
  protected readonly restMs = ASH_ROLLER.restMs;
  private readonly painter: AshRollerPainter;

  constructor(body: BossBody, painter: AshRollerPainter) {
    super(body);
    this.painter = painter;
  }

  start(time: number): void {
    this.readyAt = time + ASH_ROLLER.firstMs;
  }

  override get grip(): SkillGrip {
    return this.cast?.step === 'belly' ? OPEN_GRIP : CAST_GRIP;
  }

  get damageTakenScale(): number {
    return this.cast?.step === 'belly' ? ASH_ROLLER.belly.damageTakenScale : ASH_ROLLER.shellScale;
  }

  choose({ time, opponent, area }: SkillTurn): boolean {
    const { character: c } = this.body;
    const { dx, dy } = this.toward(opponent);
    if (!opponent.alive || !wantsRoll(time, this.readyAt, Math.hypot(dx, dy)) || !area.hasClearPath(c.x, c.y, opponent.x, opponent.y)) return false;
    this.begin({ skill: 'roll', step: 'curl', at: time }, dx, dy);
    return true;
  }

  /** 정밀하게 받아쳤다: 그 자리에서 뒤집힌다 */
  parried(time: number, perfect: boolean): boolean {
    if (!perfect || this.cast?.step !== 'roll') return false;
    this.tipOver(this.cast, time);
    return true;
  }

  unbound(time: number): boolean {
    return this.parried(time, true);
  }

  draw(time: number): void {
    this.painter.draw(this.cast, this.body.character, this.body.aim, time);
    const cast = this.cast;
    if (!cast || cast.step === 'stop') return;
    const frame = cast.step === 'curl' ? 0 : cast.step === 'belly' ? 3 : 1 + Math.floor((time - cast.at) / 85) % 2;
    this.body.sprite?.showPose('plateau-skill', frame);
  }

  override clear(): void {
    super.clear();
    this.dropped();
  }

  protected override dropped(): void {
    super.dropped();
    this.painter.clear();
    this.body.sprite?.endPose();
    this.body.character.sprite.setPosition(0, 0).setRotation(0).setScale(1);
  }

  protected run(cast: RollCast, turn: SkillTurn): void {
    const { time } = turn;
    const elapsed = time - cast.at;
    switch (cast.step) {
      case 'curl': return this.curl(cast, turn, elapsed);
      case 'roll': return this.roll(cast, turn);
      case 'belly': return this.lieOpen(cast, turn, elapsed);
      case 'stop': if (elapsed >= cast.restMs!) this.finish(time, 160);
    }
  }

  private curl(cast: RollCast, turn: SkillTurn, elapsed: number): void {
    const { character: c, aim, stats } = this.body;
    const { windupMs } = ASH_ROLLER.roll;
    const p = Math.min(1, elapsed / windupMs);
    c.setMotion(false, aim.x);
    c.sprite.setScale(1 + 0.06 * p, 1 - 0.2 * p).setPosition(p > 0.5 ? Math.sin(turn.time / 20) * 3 : 0, 0);
    if (elapsed < windupMs - BLOCK.glintLeadMs) this.trackAim(turn);
    else this.glintOnce(turn, c.x + aim.x * 34, c.y - stats.height * 0.5, 'parry', BLOCK.glintLeadMs);
    if (elapsed < windupMs) return;
    this.next(cast, 'roll', turn.time, { gone: 0 });
    this.body.cueSwing();
  }

  private roll(cast: RollCast, turn: SkillTurn): void {
    const { time, dt, area } = turn;
    const { body } = this;
    const { character: c, aim } = body;
    const R = ASH_ROLLER.roll;
    const from: Vec = { x: c.x, y: c.y };
    const step = Math.min(R.distance - cast.gone!, R.speed * body.speedScale(time) * dt);
    if (step > 0) body.shift(aim.x * step, aim.y * step, area);
    cast.gone = cast.gone! + step;
    c.setMotion(true, aim.x);
    c.sprite.setPosition(0, -8 - Math.abs(Math.sin(cast.gone / 60)) * 10).setScale(1, 0.86).setRotation(Math.sign(aim.x || 1) * (cast.gone / 52));
    body.ghost(time);
    const landed = turn.strike({ fromX: from.x, fromY: from.y, toX: c.x, toY: c.y, radiusX: R.rx, radiusY: R.ry,
      dx: aim.x, dy: aim.y, damageScale: R.damageScale, melee: true });
    if (this.cast !== cast || cast.step !== 'roll') return;
    if (landed) return this.rest(cast, time, R.hitStopMs);
    if (step > 0 && bumped({ x: aim.x * step, y: aim.y * step }, { x: c.x - from.x, y: c.y - from.y })) {
      this.painter.crash(c.x + aim.x * 40, c.y + aim.y * 20, time);
      return this.tipOver(cast, time);
    }
    if (cast.gone >= R.distance) this.rest(cast, time, R.stopMs);
  }

  private rest(cast: RollCast, time: number, restMs: number): void {
    this.body.character.setMotion(false);
    this.dropped();
    this.next(cast, 'stop', time, { restMs });
  }

  private tipOver(cast: RollCast, time: number): void {
    this.next(cast, 'belly', time, { knocked: 0 });
    this.body.character.setMotion(false);
    this.body.character.flash(0xfff0c8);
  }

  /** 뒤집혀 버둥거린다: 이때 칼이 깊이 든다 */
  private lieOpen(cast: RollCast, turn: SkillTurn, elapsed: number): void {
    const { body } = this;
    const { character: c, aim, stats } = body;
    const B = ASH_ROLLER.belly;
    const p = knockProgress(elapsed);
    const step = (p - cast.knocked!) * B.knockBack;
    if (step > 0) body.shift(-aim.x * step, -aim.y * step, turn.area);
    cast.knocked = p;
    c.setMotion(false);
    c.sprite.setScale(1).setRotation(Math.sin(turn.time / 90) * 0.12).setPosition(0, -Math.sin(p * Math.PI) * 34);
    if (elapsed >= B.ms) this.finish(turn.time, 200);
  }
}
