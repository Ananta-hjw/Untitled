import type Phaser from 'phaser';
import plateUrl from '../assets/maps/chapter1-pumpkin-pie/plate-empty.webp?url';
import pieUrl from '../assets/maps/chapter1-pumpkin-pie/pumpkin-pie.webp?url';
import barrelUrl from '../assets/maps/chapter1-pumpkin-pie/hiding-barrel.webp?url';

export const PIE_ART = { plate: 'pie-plate-empty', pie: 'pie-pumpkin', barrel: 'pie-barrel' } as const;

const URLS = { plate: plateUrl, pie: pieUrl, barrel: barrelUrl } as const;

export function preloadPieArt(scene: Phaser.Scene, pieces: readonly (keyof typeof PIE_ART)[]): void {
  for (const piece of pieces) {
    const key = PIE_ART[piece];
    if (!scene.textures.exists(key)) scene.load.image(key, URLS[piece]);
  }
}
