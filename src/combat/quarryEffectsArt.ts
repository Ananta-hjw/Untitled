import type Phaser from 'phaser';
import url from '../assets/chapter13/effects/quarry-effects.webp?url';
import frames from '../assets/chapter13/effects/quarry-effects-frames.json';

export const QUARRY_EFFECTS = 'quarry-effects';

export function preloadQuarryEffects(scene: Phaser.Scene): void {
  if (!scene.textures.exists(QUARRY_EFFECTS)) scene.load.image(QUARRY_EFFECTS, url);
}

export function registerQuarryEffects(scene: Phaser.Scene): void {
  const texture = scene.textures.get(QUARRY_EFFECTS);
  for (const [name, { x, y, w, h }] of Object.entries(frames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
}
