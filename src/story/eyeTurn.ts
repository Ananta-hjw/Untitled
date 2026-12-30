/**
 * 「눈 돌리기」 (15장 메인 2 「창고 안의 사람들」, docs/story-part3.md 제15장).
 * 절벽에 붙은 큰 놈은 반짝이는 것을 보면 고개를 돌린다. 밭 거울 셋의 덮개를 벗겨 놈의 눈을 돌리는 동안,
 * 창고의 사람들이 숨을 곳에서 숨을 곳으로 건너 어귀까지 간다.
 *
 *  - 거울 하나는 `holdMs` 동안 놈의 눈을 잡는다. 다른 거울을 벗기면 눈이 그리로 옮겨 가고 처음부터 다시 센다
 *  - 한 번 쓴 거울은 놈이 익숙해져 `restMs`가 지나야 다시 통한다
 *  - 사람들은 놈이 막 고개를 돌렸거나, 남은 시간이 넉넉할 때 다음 숨을 곳으로 나선다
 *  - 길에 있는 동안 놈이 돌아보면 들킨다. 다치지는 않고, 그 무리만 창고로 되돌아가 처음부터 간다
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/chapter-fifteen.test.mjs가 직접 검사한다.
 */
export interface EyePoint { readonly x: number; readonly y: number }
export type GroupId = 'children' | 'grown-ups' | 'jorn';
export interface WalkGroup { readonly id: GroupId; readonly name: string; readonly speed: number }

export const EYE_TURN = {
  holdMs: 4600,
  restMs: 7000,
  /** 막 돌린 눈으로 치는 시간: 이 안에는 남은 시간을 따지지 않고 나선다 */
  freshMs: 260,
  /** 들킨 무리가 창고에서 숨을 고르는 시간 */
  scareMs: 1600,
  groups: [
    { id: 'children', name: '아이들', speed: 190 },
    { id: 'grown-ups', name: '어른들', speed: 175 },
    { id: 'jorn', name: '요른', speed: 112 },
  ] satisfies readonly WalkGroup[],
} as const;

export type EyeEvent =
  | { readonly kind: 'leave' | 'cover' | 'safe' | 'caught'; readonly group: WalkGroup }
  | { readonly kind: 'back' }
  | { readonly kind: 'done' };

export class EyeTurnRun {
  /** 건너는 무리와, 지금 선 숨을 곳 (0은 창고 앞) */
  group = 0;
  cover = 0;
  /** 다음 숨을 곳까지 나아간 몫 (서 있으면 undefined) */
  walked?: number;
  caught = 0;
  /** 놈이 보고 있는 거울 */
  gaze?: number;
  private gazeAt = 0;
  private readyAt = 0;
  private readonly usedAt: number[];
  private readonly covers: readonly EyePoint[];

  constructor(covers: readonly EyePoint[], mirrors: number) {
    this.covers = covers;
    this.usedAt = Array.from({ length: mirrors }, () => -Infinity);
  }

  get done(): boolean { return this.group >= EYE_TURN.groups.length; }
  get walker(): WalkGroup | undefined { return EYE_TURN.groups[this.group]; }
  /** 지금 무리가 있는 자리 */
  get at(): EyePoint {
    const from = this.covers[this.cover]!, to = this.covers[this.cover + 1] ?? from, t = this.walked ?? 0;
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  /** 다음 숨을 곳까지 걸리는 시간 */
  legMs(cover = this.cover, group = this.group): number {
    const from = this.covers[cover]!, to = this.covers[cover + 1]!;
    return (Math.hypot(to.x - from.x, to.y - from.y) / EYE_TURN.groups[group]!.speed) * 1000;
  }
  /** 놈의 눈이 거울에 머무는 남은 시간 */
  gazeLeft(now: number): number { return this.gaze === undefined ? 0 : Math.max(0, this.gazeAt + EYE_TURN.holdMs - now); }
  /** 거울이 다시 통할 때까지 남은 시간 */
  mirrorLeft(mirror: number, now: number): number { return Math.max(0, this.usedAt[mirror]! + EYE_TURN.holdMs + EYE_TURN.restMs - now); }

  /** 덮개를 벗긴다. 놈이 익숙해진 거울이면 false */
  uncover(mirror: number, now: number): boolean {
    if (this.done || this.mirrorLeft(mirror, now) > 0) return false;
    this.gaze = mirror;
    this.gazeAt = this.usedAt[mirror] = now;
    return true;
  }

  step(now: number, dtMs: number): EyeEvent[] {
    const events: EyeEvent[] = [], { walker } = this;
    if (!walker) return events;
    if (this.gaze !== undefined && this.gazeLeft(now) <= 0) {
      this.gaze = undefined;
      events.push({ kind: 'back' });
      if (this.walked !== undefined) {
        this.walked = undefined;
        this.cover = 0;
        this.caught++;
        this.readyAt = now + EYE_TURN.scareMs;
        events.push({ kind: 'caught', group: walker });
        return events;
      }
    }
    if (this.walked === undefined) {
      const fresh = this.gaze !== undefined && now - this.gazeAt <= EYE_TURN.freshMs;
      if (now >= this.readyAt && this.gaze !== undefined && (fresh || this.gazeLeft(now) >= this.legMs() + 200)) {
        this.walked = 0;
        events.push({ kind: 'leave', group: walker });
      }
      return events;
    }
    this.walked = Math.min(1, this.walked + dtMs / this.legMs());
    if (this.walked < 1) return events;
    this.walked = undefined;
    if (++this.cover < this.covers.length - 1) {
      events.push({ kind: 'cover', group: walker });
      return events;
    }
    events.push({ kind: 'safe', group: walker });
    this.group++;
    this.cover = 0;
    this.readyAt = now + 600;
    if (this.done) events.push({ kind: 'done' });
    return events;
  }
}
