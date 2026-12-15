import type Phaser from 'phaser';
import bossUrl from '../assets/effects/boss-attacks/impact.webp?url';
import bossFrames from '../assets/effects/boss-attacks/impact-frames.json';
import waterUrl from '../assets/effects/boss-attacks/water.webp?url';
import waterFrames from '../assets/effects/boss-attacks/water-frames.json';
import rainUrl from '../assets/effects/boss-attacks/rain.webp?url';

export const BOSS_IMPACT_ART = 'boss-impact-art';
export const GARDEN_CURRENT_ART = 'garden-current-art';
export const GARDEN_RAIN_ART = 'garden-rain-art';

export function preloadBossImpact(scene: Phaser.Scene): void {
  if (!scene.textures.exists(BOSS_IMPACT_ART)) scene.load.image(BOSS_IMPACT_ART, bossUrl);
}

export function preloadGardenCurrent(scene: Phaser.Scene): void {
  if (!scene.textures.exists(GARDEN_CURRENT_ART)) scene.load.image(GARDEN_CURRENT_ART, waterUrl);
  if (!scene.textures.exists(GARDEN_RAIN_ART)) scene.load.image(GARDEN_RAIN_ART, rainUrl);
}

export function registerBossEffect(scene: Phaser.Scene, key: typeof BOSS_IMPACT_ART | typeof GARDEN_CURRENT_ART): boolean {
  if (!scene.textures.exists(key)) return false;
  const texture = scene.textures.get(key);
  const frames = key === BOSS_IMPACT_ART ? bossFrames : waterFrames;
  for (const [name, { x, y, w, h }] of Object.entries(frames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
  return true;
}
