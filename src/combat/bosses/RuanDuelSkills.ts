import type { BossStrike } from '../bossMoves';
import type { BramDuelFx } from '../BramDuelFx';
import type { BladeImpact } from '../Enemy';
import { CAST_GRIP, type BossBody, type BossSkills } from './BossSkills.ts';

/** 루안의 결투 자세 그림의 차례 (monsters/ruan-duelist) */
const FRAME = { ready: 0, lowered: 1, slash: 2, recover: 3, spin: 4 } as const;
/** 늦은 베기에서 칼끝을 낮추는 때 (예비 동작의 비율) */
const LOWER_FROM = 0.55;

/** 루안 (6장 친선 대련): 제 기술 없이 연계(RUAN_DUEL_MOVES)로만 싸우고, 연계의 타마다 제 자세를 그린다 */
export class RuanDuelSkills implements BossSkills {
  readonly grip = CAST_GRIP;
  private readonly body: BossBody;
  private readonly fx?: BramDuelFx;

  constructor(body: BossBody, fx?: BramDuelFx) {
    this.body = body;
    this.fx = fx;
  }

  start(): void {}
  update(): void {}
  cancel(): void { this.fx?.cancelCatch(); }
  clear(): void { this.cancel(); }

  draw(time: number): void { this.fx?.updateCatch(time); }

  choose(): boolean {
    return false;
  }

  due(): boolean {
    return false;
  }

  /** 앞에서 온 칼을 흘려 넘기는 자세를 잠깐 보인다 (싸움이 부른다) */
  showDeflect(impact?: BladeImpact): void {
    this.body.sprite?.showDuelDeflect();
    if (impact) this.fx?.bladeCaughtAt(impact.x, impact.y, this.body.character.y + 4, impact.time);
  }

  showStrikePose({ pose, lowerBlade }: BossStrike, elapsed: number, windupMs: number, strikeMs: number, returnMs: number): boolean {
    const { sprite } = this.body;
    if (elapsed >= windupMs + strikeMs + returnMs) sprite?.endPose();
    else if (elapsed < windupMs) sprite?.showPose('ruan-duel', lowerBlade && elapsed >= windupMs * LOWER_FROM ? FRAME.lowered : FRAME.ready);
    else if (pose === 'rush' && lowerBlade) sprite?.showPose('ruan-draw', elapsed < windupMs + strikeMs ? 0 : 1);
    else if (elapsed < windupMs + strikeMs) sprite?.showPose('ruan-duel', pose === 'sweep' ? FRAME.spin : FRAME.slash);
    else sprite?.showPose('ruan-duel', FRAME.recover);
    return true;
  }
}
