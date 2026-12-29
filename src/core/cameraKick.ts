/**
 * 화면 흔들림의 움직임 (Phaser 없음, tools/camera-kick.test.mjs).
 * 프레임마다 아무 데로나 튀면 화면이 끊겨 보이므로, 모든 흔들림은 0에서 시작해 이어지는 곡선으로 움직이고 0으로 돌아온다.
 *  - 방향이 있으면(맞은 쪽) 그쪽으로 한 번 밀렸다가 돌아온다.
 *  - 방향이 없으면(포효, 땅울림) 느린 물결로 흔들리며 잦아든다.
 */
export interface KickOffset { x: number; y: number }

export const CAMERA_KICK = {
  /** 세기에 곱하는 값. 예전의 무작위 흔들림보다 작게 움직인다 */
  pushScale: 0.5,
  rumbleScale: 0.45,
  /** 이보다 짧으면 몇 프레임 만에 튀었다 돌아와 끊겨 보인다 */
  minMs: 150,
  /** 땅울림의 물결 (초당 횟수). 가로와 세로가 어긋나야 한 줄로 흔들리지 않는다 */
  rumbleHz: { x: 5, y: 6.5 },
  /** 여럿이 겹쳐도 넘지 않는 거리 (px) */
  maxOffset: 14,
  /** 함께 이어질 수 있는 흔들림 수. 넘으면 가장 많이 잦아든 것을 바꾼다 */
  slots: 4,
} as const;

/** 한 번 밀렸다가 돌아오는 곡선 (진행 0~1 → 0에서 1 가까이 올랐다가 0) */
export function pushCurve(progress: number): number {
  if (progress <= 0 || progress >= 1) return 0;
  return Math.sin(Math.PI * progress ** 0.9) * (1 - progress) * 1.6;
}

interface Kick { elapsed: number; ms: number; x: number; y: number; directed: boolean }

/** 이어지고 있는 흔들림들. 새 흔들림은 앞의 것을 끊지 않고 그 위에 더해진다. */
export class CameraKicks {
  private readonly kicks: Kick[] = Array.from({ length: CAMERA_KICK.slots }, () => ({ elapsed: 0, ms: 0, x: 0, y: 0, directed: false }));
  private readonly offset: KickOffset = { x: 0, y: 0 };

  get running(): boolean { return this.kicks.some(alive); }

  /** dir 쪽으로 distance(px)만큼 밀린다 */
  push(ms: number, dir: Readonly<KickOffset>, distance: number): void {
    const length = Math.hypot(dir.x, dir.y);
    if (length < 1e-4) { this.rumble(ms, distance); return; }
    const size = distance * CAMERA_KICK.pushScale / length;
    this.add(ms, dir.x * size, dir.y * size, true);
  }

  /** 방향 없이 distance(px) 안에서 울린다 */
  rumble(ms: number, distance: number): void {
    const size = distance * CAMERA_KICK.rumbleScale;
    this.add(ms, size * 0.7, size, false);
  }

  /** ms만큼 흐른 뒤의 화면 자리. 돌려주는 객체는 다음에 부를 때 다시 쓴다. */
  step(ms: number): Readonly<KickOffset> {
    let x = 0, y = 0;
    for (const k of this.kicks) {
      if (!alive(k)) continue;
      k.elapsed += ms;
      const progress = k.elapsed / k.ms;
      if (progress >= 1) continue;
      if (k.directed) {
        const amount = pushCurve(progress);
        x += k.x * amount; y += k.y * amount;
      } else {
        const fade = (1 - progress) ** 2, turn = k.elapsed / 1000 * Math.PI * 2;
        x += k.x * fade * Math.sin(turn * CAMERA_KICK.rumbleHz.x);
        y += k.y * fade * Math.sin(turn * CAMERA_KICK.rumbleHz.y);
      }
    }
    const length = Math.hypot(x, y), scale = length > CAMERA_KICK.maxOffset ? CAMERA_KICK.maxOffset / length : 1;
    this.offset.x = x * scale;
    this.offset.y = y * scale;
    return this.offset;
  }

  clear(): void {
    for (const k of this.kicks) k.ms = 0;
  }

  private add(ms: number, x: number, y: number, directed: boolean): void {
    const slot = this.kicks.find(k => !alive(k)) ?? this.kicks.reduce((a, b) => remaining(a) <= remaining(b) ? a : b);
    slot.elapsed = 0;
    slot.ms = Math.max(CAMERA_KICK.minMs, ms);
    slot.x = x;
    slot.y = y;
    slot.directed = directed;
  }
}

const alive = (k: Kick): boolean => k.elapsed < k.ms;
const remaining = (k: Kick): number => Math.hypot(k.x, k.y) * (1 - k.elapsed / k.ms);
