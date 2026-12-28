import type Phaser from 'phaser';
import rescueUrl from '../assets/chapter13/old-mine/rescue.webp?url';
import rescueFrames from '../assets/chapter13/old-mine/rescue-frames.json';

export const MINE_RESCUE = 'mine-rescue';

export function preloadMineRescue(scene: Phaser.Scene): void {
  if (!scene.textures.exists(MINE_RESCUE)) scene.load.image(MINE_RESCUE, rescueUrl);
}

export function registerMineRescue(scene: Phaser.Scene): void {
  const texture = scene.textures.get(MINE_RESCUE);
  for (const [name, { x, y, w, h }] of Object.entries(rescueFrames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
}
