// 보스 기술 객체들이 함께 쓰는 뼈대: 지금 쓰는 기술 하나, 다음 기술까지의 쉼, 예고 안광 한 번, 물러나기.
// Phaser를 쓰지 않아 tools/boss-skills.test.mjs가 직접 불러 검사한다.
import { stepAimTracking, trackingTurnRate } from '../enemyTracking.ts';
import type { GlintKind } from '../ImpactEffects';
import { CAST_GRIP, type BossBody, type BossSkills, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';

/** 지금 쓰는 기술: 어느 기술의 어느 단계를 언제 시작했는지 */
export interface SkillCast { skill: string; step: string; at: number }

/** 기술이 끊기면 다음 기술까지 보통 쉼의 이만큼은 쉰다 */
const CUT_REST = 0.6;

export abstract class SkillCaster<C extends SkillCast> implements BossSkills {
  protected readonly body: BossBody;
  protected cast?: C;
  protected readyAt = 0;
  private glinted = false;

  constructor(body: BossBody) {
    this.body = body;
  }

  /** 지금 쓰는 기술 (그림과 싸움이 읽는다) */
  get casting(): Readonly<C> | undefined {
    return this.cast;
  }

  get grip(): SkillGrip {
    return CAST_GRIP;
  }

  abstract start(time: number, home?: Vec): void;
  abstract choose(turn: SkillTurn): boolean;
  /** 기술 하나를 한 프레임 진행한다 */
  protected abstract run(cast: C, turn: SkillTurn): void;
  /** 기술과 기술 사이의 쉼 */
  protected abstract readonly restMs: number;

  /** 기술이 끊겼을 때의 쉼 */
  protected get cutRestMs(): number {
    return this.restMs * CUT_REST;
  }

  /** 연계를 기다리지 않고 바로 써야 하는 기술이 있는지 */
  protected get urgent(): boolean {
    return false;
  }

  /** 기술 사이에는 연계를 한 번은 친다 */
  protected get waits(): boolean {
    return this.body.owesString && !this.urgent;
  }

  due(time: number): boolean {
    return !this.waits && time >= this.readyAt;
  }

  update(turn: SkillTurn): void {
    if (this.cast) this.run(this.cast, turn);
    else this.body.chase();
  }

  cancel(time: number): void {
    if (!this.cast) return;
    this.cast = undefined;
    this.dropped();
    this.readyAt = Math.max(this.readyAt, time + this.cutRestMs);
  }

  clear(): void {
    this.cast = undefined;
  }

  /** 하던 공격을 접지 않고 그대로 기술로 넘어간다 */
  protected open(cast: C): void {
    this.body.enterSkill();
    this.glinted = false;
    this.cast = cast;
  }

  /** 하던 공격을 접고 (dx, dy) 쪽을 보며 기술을 시작한다 */
  protected begin(cast: C, dx: number, dy: number): void {
    const { body } = this;
    body.dropAttack();
    this.open(cast);
    this.aimAt(dx, dy);
    body.character.setMotion(false, dx);
    body.sprite?.setMovement(dx, dy);
  }

  /** 기술을 끝내고 recoverMs 동안 숨을 고른다 */
  protected finish(time: number, recoverMs: number): void {
    this.cast = undefined;
    this.dropped();
    this.readyAt = Math.max(this.readyAt, time + this.restMs);
    this.body.recover(time, recoverMs);
  }

  /** 기술이 끝나거나 끊겼을 때 치울 것 */
  protected dropped(): void {
    this.body.sprite?.endPose();
  }

  /** 다음 단계로 넘어간다 */
  protected next(cast: C, step: C['step'], time: number, extra?: Partial<C>): void {
    Object.assign(cast, extra, { step, at: time });
  }

  /** 이 기술의 예고 안광을 한 번만 띄운다 */
  protected glintOnce(turn: SkillTurn, x: number, y: number, kind: GlintKind, leadMs: number): void {
    if (this.glinted) return;
    this.glinted = true;
    turn.glint(x, y, kind, leadMs);
  }

  protected aimAt(dx: number, dy: number): void {
    const distance = Math.hypot(dx, dy) || 1;
    this.body.aim.x = dx / distance;
    this.body.aim.y = dy / distance;
  }

  /** 상대 쪽으로 겨눔을 조금씩 돌린다 */
  protected trackAim({ dt, opponent }: SkillTurn): void {
    if (dt <= 0 || !opponent.alive) return;
    const { aim, character: c, kind, sprite } = this.body;
    const next = stepAimTracking(aim, opponent.x - c.x, opponent.y - c.y, dt, trackingTurnRate(kind));
    aim.x = next.x;
    aim.y = next.y;
    sprite?.setMovement(aim.x, aim.y);
  }

  /** home으로 한 걸음 물러난다. 다 왔거나(arrived) 더 갈 수 없으면 true */
  protected backOff(home: Vec, speed: number, { dt, area }: SkillTurn, arrived: (distance: number) => boolean): boolean {
    const { body } = this;
    const { character: c, sprite } = body;
    const dx = home.x - c.x, dy = home.y - c.y;
    const distance = Math.hypot(dx, dy);
    if (arrived(distance)) return true;
    const step = distance > 0 ? Math.min(distance, speed * dt) : 0;
    const moved = step > 0 && body.shift((dx / distance) * step, (dy / distance) * step, area);
    if (dt > 0 && !moved) return true;
    c.setMotion(true, dx);
    sprite?.setMovement(dx, dy);
    sprite?.endPose();
    return false;
  }

  /** 상대까지의 벡터와 방향 */
  protected toward(at: Vec): { dx: number; dy: number; dirX: number; dirY: number } {
    const { character: c } = this.body;
    const dx = at.x - c.x, dy = at.y - c.y;
    const distance = Math.hypot(dx, dy) || 1;
    return { dx, dy, dirX: dx / distance, dirY: dy / distance };
  }
}
