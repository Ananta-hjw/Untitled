import { BLOCK } from '../../config.ts';
import { SWAMP_MAW, insideEmerge, travelDone, wantsDive } from '../swampMaw.ts';
import type { EnemyShot } from '../EnemyShot';
import type { BossBody, SkillGrip, SkillTurn } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';
import type { SwampMawPainter } from './SwampMawPainter';

/** 파고들기: 가라앉기 → 헤엄 → 물결 예고 → 튀어 오르기 */
export interface DiveCast {
  skill: 'dive';
  step: 'sink' | 'travel' | 'mark' | 'rise';
  at: number;
  /** 이어서 더 솟구칠 횟수 (2페이즈는 2연속) */
  chainsLeft: number;
  /** 물결 예고의 길이 */
  markMs: number;
}

const SINK_MS = 480;
const RISE_MS = 900;
/** 2페이즈의 이어지는 솟구침: 일찍 다시 잠기고, 짧게 헤엄쳐 짧게 예고한다 */
const CHAINED = { riseMs: 680, travelHeadStartMs: 550, markMs: 880 };
/** 진흙에 잠기고 솟구치는 동안에는 맞아도 움찔하지 않고, 기절로만 끊긴다 */
const DIVE_GRIP: SkillGrip = { steady: false, flinches: false, parryable: false, unbreakable: false };

/** 진흙 아가리 (2장, 규칙은 swampMaw.ts): 멀리서 파고들기, 원거리 공격은 물대포와 세 갈래 진흙 파도를 번갈아 */
export class SwampMawSkills extends SkillCaster<DiveCast> {
  /** 가까이서는 물기 연계가 먼저다 */
  readonly stringsFirst = true;
  protected readonly restMs = SWAMP_MAW.dive.cooldownMs;
  private readonly painter: SwampMawPainter;
  private rangedCount = 0;

  constructor(body: BossBody, painter: SwampMawPainter) {
    super(body);
    this.painter = painter;
  }

  start(time: number): void {
    this.readyAt = time + SWAMP_MAW.dive.firstMs;
  }

  override get grip(): SkillGrip {
    return DIVE_GRIP;
  }

  protected override get cutRestMs(): number {
    return this.restMs;
  }

  /** 파고들기는 멀리서만 쓰므로, 붙어 있는 상대를 두고 거리 재기를 끊지 않는다 */
  override due(): boolean {
    return false;
  }

  /** 홀수 번째 원거리 차례는 진흙 파도 */
  get shoots(): boolean {
    return this.rangedCount % 2 === 1;
  }

  shoot(time: number): readonly EnemyShot[] {
    return this.painter.mudWaves(this.body.character, this.body.aim, time);
  }

  attackBegun(): void {
    this.rangedCount++;
  }

  attackDropped(): void {
    this.painter.hideGather();
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { body } = this;
    const { dx, dy } = this.toward(opponent);
    if (!wantsDive(Math.hypot(dx, dy), time, this.readyAt)) return false;
    body.dropAttack();
    this.open({ skill: 'dive', step: 'sink', at: time, chainsLeft: body.phase === 2 ? 1 : 0, markMs: 0 });
    return true;
  }

  override cancel(time: number): void {
    if (!this.cast) return;
    super.cancel(time);
    this.painter.clearMark();
    this.surface();
  }

  draw(time: number): void {
    const { character, aim, swing, strike } = this.body;
    this.painter.draw(this.cast, character, time);
    this.painter.drawGather(character, aim, swing && !strike && this.shoots ? (time - swing.startedAt) / swing.windupMs : undefined);
  }

  override clear(): void {
    super.clear();
    this.painter.clear();
  }

  protected run(cast: DiveCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { body } = this;
    const elapsed = time - cast.at;
    body.character.setMotion(false);
    switch (cast.step) {
      case 'sink':
        body.sprite?.setSwampBurrowed(true);
        body.character.setConcealed(!!body.sprite?.swampConcealed);
        if (elapsed >= SINK_MS) this.next(cast, 'travel', time);
        return;
      case 'travel':
        this.swim(cast, turn);
        return;
      case 'mark':
        if (elapsed >= cast.markMs) this.burst(cast, turn);
        return;
      case 'rise':
        // 떠오르는 그림이 남았으면 기다린다. 2연속 솟구침이면 한 번 더 잠겨 기습한다.
        if (body.sprite?.setSwampBurrowed(false) && elapsed < (cast.chainsLeft ? CHAINED.riseMs : RISE_MS)) return;
        if (cast.chainsLeft > 0 && opponent.alive) this.next(cast, 'sink', time, { chainsLeft: cast.chainsLeft - 1 });
        else this.finish(time, SWAMP_MAW.dive.recoverMs);
    }
  }

  /** 상대 발밑까지 진흙 속을 헤엄친다. 닿았거나 막히면 그 자리에서 예고한다 */
  private swim(cast: DiveCast, turn: SkillTurn): void {
    const { time, dt, opponent, area } = turn;
    const { dx, dy } = this.toward(opponent);
    const distance = Math.hypot(dx, dy);
    if (travelDone(time - cast.at + (this.chained(cast) ? CHAINED.travelHeadStartMs : 0), distance)) {
      this.mark(cast, turn);
      return;
    }
    const step = Math.min(distance, SWAMP_MAW.dive.travelSpeed * dt);
    if (!this.body.shift((dx / distance) * step, (dy / distance) * step, area)) this.mark(cast, turn);
  }

  private mark(cast: DiveCast, turn: SkillTurn): void {
    const { telegraphMs } = SWAMP_MAW.dive;
    const { x, y } = this.body.character;
    this.next(cast, 'mark', turn.time, { markMs: this.chained(cast) ? CHAINED.markMs : telegraphMs });
    turn.glint(x, y - 36, 'dodge', Math.min(telegraphMs, BLOCK.unblockableGlintLeadMs));
  }

  /** 발밑에서 튀어 오른다. 2페이즈에는 그 자리에 발을 붙잡는 진흙 웅덩이가 남는다 */
  private burst(cast: DiveCast, { time, opponent, blow }: SkillTurn): void {
    const { character: c, hazards, phase } = this.body;
    this.next(cast, 'rise', time);
    this.surface();
    const { dirX, dirY } = this.toward(opponent);
    blow('emerge', opponent.alive && insideEmerge(c.x, c.y, opponent.x, opponent.y), dirX, dirY);
    if (phase === 2) hazards?.addPool(c.x, c.y, SWAMP_MAW.mud.poolScale, time);
  }

  /** 2페이즈의 이어지는(마지막) 솟구침인지 */
  private chained(cast: DiveCast): boolean {
    return cast.chainsLeft === 0 && this.body.phase === 2;
  }

  private surface(): void {
    this.body.sprite?.setSwampBurrowed(false);
    this.body.character.setConcealed(false);
  }
}
