import type Phaser from 'phaser';
import type { Point } from '../maps';
import { loadStageImage } from './frostRidge';
import { WAGON_WIDTH } from './whiteCartArt';

const ART = import.meta.glob<string>('../../assets/maps/pilgrim-gorge/embers/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export const embersArtKey = (name: string): string => `gorge-embers-${name}`;

export function preloadEmbersArt(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(ART)) {
    loadStageImage(scene, embersArtKey(path.slice(path.lastIndexOf('/') + 1, -5)), url);
  }
}

export function placeBurntCart(scene: Phaser.Scene, at: Point): Phaser.GameObjects.Image {
  const cart = scene.add.image(at.x, at.y, embersArtKey('burnt-cart'))
    .setOrigin(0.5, 1).setDepth(at.y).setName('burnt-cart');
  return cart.setScale(WAGON_WIDTH / cart.width);
}

const SMOKE_LAYERS = [
  { x: 1410, y: 348, width: 320, alpha: 0.42 },
  { x: 1510, y: 405, width: 345, alpha: 0.49 },
  { x: 1650, y: 375, width: 310, alpha: 0.48 },
  { x: 1760, y: 428, width: 360, alpha: 0.43 },
  { x: 1590, y: 500, width: 390, alpha: 0.36 },
] as const;
const SMOKE_CYCLE_MS = 6400;
const SMOKE_DRIFT_X = 155;

/** 벽 아래의 연기가 동쪽으로 흘러가고, 화면의 연기 결이 겹치며 천천히 걷힌다. */
export class GorgeRescueSmoke {
  private readonly clouds: readonly Phaser.GameObjects.Image[];
  private active = false;

  constructor(scene: Phaser.Scene) {
    this.clouds = SMOKE_LAYERS.map(({ x, y, width }, i) => {
      const cloud = scene.add.image(x, y, embersArtKey(`smoke-${i % 4 + 1}`))
        .setName(`gorge-smoke-${i + 1}`).setDepth(900 + i).setAlpha(0).setVisible(false);
      return cloud.setScale(width / cloud.width);
    });
  }

  setActive(active: boolean): void {
    this.active = active;
    for (const cloud of this.clouds) cloud.setVisible(active);
  }

  update(now: number): void {
    if (!this.active) return;
    this.clouds.forEach((cloud, i) => {
      const layer = SMOKE_LAYERS[i]!;
      const phase = ((now + i * 1560) % SMOKE_CYCLE_MS) / SMOKE_CYCLE_MS;
      cloud.setPosition(layer.x + (phase - 0.5) * SMOKE_DRIFT_X, layer.y - phase * 22)
        .setAlpha(layer.alpha * Math.sin(Math.PI * phase));
    });
  }

  destroy(): void {
    for (const cloud of this.clouds) cloud.destroy();
  }
}
