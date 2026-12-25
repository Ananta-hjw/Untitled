import type Phaser from 'phaser';
import { FIRE_LOOKOUT } from '../../story/chapterNine';
import { loadStageImage } from './frostRidge';

const TEXTURES = import.meta.glob<string>('../../assets/maps/pilgrim-gorge/omen/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const keyFor = (name: string) => `gorge-omen-${name}`;

export function preloadGorgeFire(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(TEXTURES)) {
    loadStageImage(scene, keyFor(path.slice(path.lastIndexOf('/') + 1, -5)), url);
  }
}

const DISTANT_DEPTH = 263;
const FIRE_FOOT = { x: FIRE_LOOKOUT.x - 62, y: 276 };
const SMOKE_OFFSET_X = 136;
const FALL_MS = 1400;
const HORN_MS = 1250;

/** 대사에 맞춰 먼 불기둥 위로 낙하하는 불티와 연기 사이의 뿔을 보여 준다. */
export class GorgeFireView {
  private readonly haze: Phaser.GameObjects.Image;
  private readonly flame: Phaser.GameObjects.Image;
  private readonly smoke: Phaser.GameObjects.Image;
  private readonly horns: Phaser.GameObjects.Image;
  private readonly debris: Phaser.GameObjects.Image;
  private active = false;
  private elapsed = 0;
  private falling?: number;
  private glimpse?: number;

  constructor(scene: Phaser.Scene) {
    const place = (name: string, x: number, y: number, width: number, depth: number, originY = 0.5) => {
      const art = scene.add.image(x, y, keyFor(name)).setOrigin(0.5, originY)
        .setDepth(depth).setName(keyFor(name)).setVisible(false);
      return art.setScale(width / art.width);
    };
    const { x, y } = FIRE_FOOT;
    this.haze = place('haze', x, y - 54, 700, DISTANT_DEPTH);
    this.flame = place('flame', x, y, 155, DISTANT_DEPTH + 1, 1);
    this.horns = place('horns', x + 112, y - 25, 152, DISTANT_DEPTH + 2);
    this.smoke = place('smoke', x + SMOKE_OFFSET_X, y - 59, 400, DISTANT_DEPTH + 3);
    this.debris = place('debris', x + 42, y + 23, 235, DISTANT_DEPTH + 4);
  }

  setActive(active: boolean): void {
    this.active = active;
    this.haze.setVisible(active);
    this.flame.setVisible(active);
    this.smoke.setVisible(active);
    if (!active) this.clearCue();
    this.update(0);
  }

  cue(line: number): void {
    if (line === 0) this.setActive(true);
    if (line === 1) this.falling = this.elapsed;
    if (line === 3) this.glimpse = this.elapsed;
    this.update(0);
  }

  clearCue(): void {
    this.falling = undefined;
    this.glimpse = undefined;
    this.debris.setVisible(false);
    this.horns.setVisible(false);
  }

  update(ms: number): void {
    if (!this.active) return;
    this.elapsed += ms;
    const t = this.elapsed;
    this.haze.setAlpha(0.55 + Math.sin(t / 660) * 0.1);
    this.flame.setAlpha(0.9 + Math.sin(t / 117) * 0.09);
    this.smoke.setX(FIRE_FOOT.x + SMOKE_OFFSET_X + Math.sin(t / 1800) * 24).setAlpha(this.glimpse === undefined ? 0.72 : 0.42);
    if (this.falling !== undefined) {
      const p = Math.min(1, (t - this.falling) / FALL_MS);
      this.debris.setPosition(FIRE_FOOT.x + 42 + 53 * p, FIRE_FOOT.y + 23 + 181 * p)
        .setAlpha(1 - p * p).setVisible(p < 1);
      if (p === 1) this.falling = undefined;
    }
    if (this.glimpse !== undefined) {
      const p = Math.min(1, (t - this.glimpse) / HORN_MS);
      this.horns.setPosition(FIRE_FOOT.x + 112 + 76 * p, FIRE_FOOT.y - 25 - 15 * p)
        .setAlpha(0.9 * (1 - p * p)).setVisible(p < 1);
      if (p === 1) this.glimpse = undefined;
    }
  }

  destroy(): void {
    for (const part of [this.haze, this.flame, this.smoke, this.horns, this.debris]) part.destroy();
  }
}
