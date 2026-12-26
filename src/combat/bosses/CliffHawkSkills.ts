import { BLOCK } from '../../config.ts';
import { CLIFF_HAWK, underStone } from '../plateauFoes.ts';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { CliffHawkPainter } from './CliffHawkPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 돌 떨어뜨리기: rise(떠올라 쫓음) → fall(돌이 떨어지는 동안) → land(내려앉은 틈) */
export interface StoneCast { skill: 'stone'; step: 'rise' | 'fall' | 'land'; at: number; target?: Vec }

/** 벼랑 매 (11장, 규칙은 plateauFoes.ts): 떨어뜨린 돌이 잠시 남아 길을 막는다 */
export class CliffHawkSkills extends SkillCaster<StoneCast> {
  protected readonly restMs = CLIFF_HAWK.restMs;
  private readonly painter: CliffHawkPainter;
  private fallen?: Vec;
  stoneImpact?: Vec;

  constructor(body: BossBody, painter: CliffHawkPainter) {
    super(body);
    this.painter = painter;
  }

  start(time: number): void {
    this.readyAt = time + CLIFF_HAWK.firstMs;
  }

  override get grip(): SkillGrip {
    return this.cast?.step === 'land' ? OPEN_GRIP : CAST_GRIP;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { dx, dy } = this.toward(opponent);
    if (!opponent.alive || time < this.readyAt || Math.hypot(dx, dy) > CLIFF_HAWK.startRange) return false;
    this.begin({ skill: 'stone', step: 'rise', at: time }, dx, dy);
    return true;
  }

  /** 막 떨어진 돌을 한 번만 내준다 (장면이 땅에 남긴다) */
  takeStone(): Vec | undefined {
    const stone = this.fallen;
    this.fallen = undefined;
    return stone;
  }

  draw(time: number): void {
    this.painter.draw(this.cast, time);
    if (this.cast) this.body.sprite?.showPose('plateau-skill', this.cast.step === 'rise' ? 0 : this.cast.step === 'fall' ? 1 : 2);
  }

  override clear(): void {
    super.clear();
    this.dropped();
  }

  protected override dropped(): void {
    super.dropped();
    this.painter.clear();
    this.body.sprite?.endPose();
    this.body.character.sprite.setPosition(0, 0);
  }

  protected run(cast: StoneCast, turn: SkillTurn): void {
    const { time, dt, area, opponent, player } = turn;
    const { body } = this;
    const { character: c, sprite } = body;
    const H = CLIFF_HAWK, elapsed = time - cast.at;
    if (cast.step === 'rise') {
      const p = Math.min(1, elapsed / H.riseMs);
      const { dx, dy, dirX, dirY } = this.toward(opponent), step = Math.min(Math.hypot(dx, dy), H.trackSpeed * dt);
      if (step > 0) body.shift(dirX * step, dirY * step, area);
      sprite?.setMovement(dx, dy);
      c.sprite.setPosition(0, -H.hoverHeight * (1 - (1 - p) ** 2));
      if (p >= 1) this.next(cast, 'fall', time, { target: { x: opponent.x, y: opponent.y } });
      return;
    }
    if (cast.step === 'fall') {
      const target = cast.target!;
      c.sprite.setPosition(0, -H.hoverHeight - Math.sin(elapsed / 90) * 5);
      if (elapsed >= H.fallMs - BLOCK.unblockableGlintLeadMs) {
        this.glintOnce(turn, c.x, c.y - H.hoverHeight - 40, 'dodge', Math.min(H.fallMs, BLOCK.unblockableGlintLeadMs));
      }
      if (elapsed < H.fallMs) return;
      const dx = player.x - target.x, dy = player.y - target.y, far = Math.hypot(dx, dy) || 1;
      this.fallen = { ...target };
      this.stoneImpact = { ...target };
      this.next(cast, 'land', time);
      turn.blow('stone-drop', player.alive && underStone(target, player.x, player.y), dx / far, dy / far);
      return;
    }
    const p = Math.min(1, elapsed / 300);
    c.sprite.setPosition(0, -H.hoverHeight * (1 - p * p));
    if (elapsed >= H.landMs) this.finish(time, 160);
  }
}
