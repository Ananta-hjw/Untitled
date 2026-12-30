// 15장 보스 「벽을 내려온 자」의 이펙트: 발톱 궤적과 석편, 착지 고리, 카이렌의 중력.
import type Phaser from 'phaser';
import effectsUrl from '../assets/chapter15/effects/boss-combat.webp?url';
import effectFrames from '../assets/chapter15/effects/boss-combat-frames.json';
import gravityUrl from '../assets/chapter15/effects/gravity.webp?url';
import gravityFrames from '../assets/chapter15/effects/gravity-frames.json';
import { HAWK_STONE_ART } from './cliffHawkArt';
import { GRAVITY_RELEASE_MS } from './wallDescender';

export const DESCENDER_EFFECT = 'wall-descender-effects';
export const GRAVITY_EFFECT = 'kairen-gravity-effects';

const ATLASES = [
  { key: DESCENDER_EFFECT, url: effectsUrl, frames: effectFrames.frames },
  { key: GRAVITY_EFFECT, url: gravityUrl, frames: gravityFrames.frames },
] as const;

/** 카이렌의 중력만 (「지붕 위의 떼」가 먼저 쓴다) */
export function preloadGravity(scene: Phaser.Scene): void {
  if (!scene.textures.exists(GRAVITY_EFFECT)) scene.load.image(GRAVITY_EFFECT, gravityUrl);
}

export function preloadWallDescender(scene: Phaser.Scene): void {
  for (const { key, url } of ATLASES) if (!scene.textures.exists(key)) scene.load.image(key, url);
  if (!scene.textures.exists(HAWK_STONE_ART.key)) scene.load.image(HAWK_STONE_ART.key, HAWK_STONE_ART.url);
}

export function registerWallDescender(scene: Phaser.Scene): void {
  for (const { key, frames } of ATLASES) {
    if (!scene.textures.exists(key)) continue;
    const texture = scene.textures.get(key);
    for (const { name, x, y, w, h } of frames) if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
}

/** 중력 원 하나: 모이고 눌렀다가 정한 때에 풀린다 */
export class GravityPress {
  readonly image: Phaser.GameObjects.Image;
  private from = 0;
  private ms = 0;

  constructor(scene: Phaser.Scene, private readonly width: number) {
    registerWallDescender(scene);
    this.image = scene.add.image(0, 0, GRAVITY_EFFECT, 'gather-ripple').setName('gravity-press').setVisible(false);
  }

  start(x: number, y: number, depth: number, now: number, ms: number): void {
    this.from = now;
    this.ms = ms;
    this.image.setPosition(x, y).setDepth(depth).setVisible(true);
    this.update(now);
  }

  update(now: number): void {
    const { image } = this;
    if (!image.visible) return;
    const elapsed = now - this.from, left = this.ms - elapsed;
    if (left <= 0) { image.setVisible(false); return; }
    const frame = left < GRAVITY_RELEASE_MS / 2 ? 'fade' : left < GRAVITY_RELEASE_MS ? 'release'
      : elapsed < 90 ? 'gather-ripple' : elapsed < 180 ? 'gather-stones' : elapsed < 300 ? 'compress' : 'hold';
    if (image.frame.name !== frame) image.setFrame(frame);
    const swell = elapsed < 300 ? 1.25 - 0.25 * (elapsed / 300) : left < GRAVITY_RELEASE_MS ? 1 + 0.2 * (1 - left / GRAVITY_RELEASE_MS) : 1 + 0.015 * Math.sin(now / 90);
    image.setScale((this.width / image.frame.width) * swell).setAlpha(Math.min(0.92, left / 160));
  }

  hide(): void { this.image.setVisible(false); }
  destroy(): void { this.image.destroy(); }
}
