import { GRAVITY_RELEASE_MS } from '../../../combat/wallDescender.ts';

type GravityPose = 'ready' | 'gather' | 'press' | 'hold' | 'release' | 'recover';
const PRESS_POSE_MS = 180;

/** 두 싸움에서 카이렌의 손과 바닥의 중력이 같은 게임 시계를 쓴다. */
export class KairenGravityPose {
  private pose?: GravityPose;
  private pressedAt = 0;
  private until = 0;
  private readonly show: (action: string) => void;
  private readonly side: '' | '-left';

  constructor(show: (action: string) => void, side: '' | '-left' = '') {
    this.show = show;
    this.side = side;
  }

  gather(): void { this.set('gather'); }

  press(now: number, duration: number): void {
    this.pressedAt = now;
    this.until = now + duration;
    this.set('press');
  }

  update(now: number): void {
    if (!this.until) return;
    const left = this.until - now;
    if (left <= 0) return this.ready();
    this.set(left <= GRAVITY_RELEASE_MS / 2 ? 'recover' : left <= GRAVITY_RELEASE_MS ? 'release'
      : now - this.pressedAt < PRESS_POSE_MS ? 'press' : 'hold');
  }

  ready(): void {
    this.until = 0;
    this.set('ready');
  }

  private set(pose: GravityPose): void {
    if (this.pose === pose) return;
    this.pose = pose;
    this.show(`gravity-${pose}${this.side}`);
  }
}
