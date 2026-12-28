// 흔들리는 불꽃 그림 다섯 칸 (6장 횃불의 원화). 횃불(world/stages/litNight.ts), 10장의 불붙은 풀밭과 카르가스의 불이 함께 쓴다.
import type Phaser from 'phaser';
import flamesUrl from '../assets/chapter6/lit-night/torch-flames.webp?url';

export const FLAME_ART = 'night-torch-flame';
export const FLAME_FRAMES = 5;
export const FLAME_FRAME_MS = 120;
const FRAME = { width: 120, height: 112 } as const;

export function preloadFlames(scene: Phaser.Scene): void {
  if (!scene.textures.exists(FLAME_ART)) scene.load.spritesheet(FLAME_ART, flamesUrl, { frameWidth: FRAME.width, frameHeight: FRAME.height });
}

export const flameFrame = (now: number, phaseMs = 0): number => Math.floor((now + phaseMs) / FLAME_FRAME_MS) % FLAME_FRAMES;

/** 미리 만들어 두고 돌려 쓰는 불꽃들: 매 프레임 begin → at(…)을 필요한 만큼 → end */
export class FlamePool {
  private readonly scene: Phaser.Scene;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly ready: boolean;
  private used = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ready = scene.textures.exists(FLAME_ART);
  }

  begin(): void { this.used = 0; }

  /** (x, y)를 발밑으로 하는 높이 height의 불꽃 하나 */
  at(x: number, y: number, height: number, now: number, depth: number = y, alpha = 1): void {
    if (!this.ready) return;
    const i = this.used++;
    let image = this.images[i];
    if (!image) this.images.push(image = this.scene.add.image(0, 0, FLAME_ART, 0).setOrigin(0.5, 1).setName('ember-flame'));
    const frame = flameFrame(now, i * 173);
    if (Number(image.frame.name) !== frame) image.setFrame(frame);
    const scale = height / FRAME.height;
    if (image.x !== x || image.y !== y) image.setPosition(x, y);
    if (image.scaleX !== scale || image.scaleY !== scale) image.setScale(scale);
    if (image.depth !== depth) image.setDepth(depth);
    if (image.alpha !== alpha) image.setAlpha(alpha);
    if (!image.visible) image.setVisible(true);
  }

  end(): void {
    for (let i = this.used; i < this.images.length; i++) {
      if (this.images[i]!.visible) this.images[i]!.setVisible(false);
    }
  }

  clear(): void { this.used = 0; this.end(); }

  destroy(): void {
    for (const image of this.images) image.destroy();
    this.images.length = 0;
  }
}
