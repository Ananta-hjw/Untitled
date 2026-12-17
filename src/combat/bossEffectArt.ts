import type Phaser from 'phaser';
import bossUrl from '../assets/effects/boss-attacks/impact.webp?url';
import bossFrames from '../assets/effects/boss-attacks/impact-frames.json';
import waterUrl from '../assets/effects/boss-attacks/water.webp?url';
import waterFrames from '../assets/effects/boss-attacks/water-frames.json';
import rainUrl from '../assets/effects/boss-attacks/rain.webp?url';

import whipUrl from '../assets/effects/boss-attacks/gardener-whip.webp?url';
import whipFrames from '../assets/effects/boss-attacks/gardener-whip-frames.json';
import detailsUrl from '../assets/effects/boss-attacks/gardener-details.webp?url';
import detailsFrames from '../assets/effects/boss-attacks/gardener-details-frames.json';
import executionerUrl from '../assets/effects/boss-attacks/executioner-attacks.webp?url';
import executionerFrames from '../assets/effects/boss-attacks/executioner-attacks-frames.json';

export const GARDEN_WHIP_ART = 'gardener-whip-art';
export const GARDEN_DETAILS_ART = 'gardener-details-art';
export const EXECUTIONER_ATTACK_ART = 'executioner-attack-art';
export const BOSS_IMPACT_ART = 'boss-impact-art';
export const GARDEN_CURRENT_ART = 'garden-current-art';
export const GARDEN_RAIN_ART = 'garden-rain-art';

const ATLASES = {
  [BOSS_IMPACT_ART]: { url: bossUrl, frames: bossFrames },
  [GARDEN_CURRENT_ART]: { url: waterUrl, frames: waterFrames },
  [GARDEN_WHIP_ART]: { url: whipUrl, frames: whipFrames },
  [GARDEN_DETAILS_ART]: { url: detailsUrl, frames: detailsFrames },
  [EXECUTIONER_ATTACK_ART]: { url: executionerUrl, frames: executionerFrames },
};

export function preloadBossImpact(scene: Phaser.Scene): void {
  preloadBossEffect(scene, BOSS_IMPACT_ART);
}

export function preloadGardenCurrent(scene: Phaser.Scene): void {
  preloadBossEffect(scene, GARDEN_CURRENT_ART);
  preloadBossEffect(scene, GARDEN_DETAILS_ART);
  if (!scene.textures.exists(GARDEN_RAIN_ART)) scene.load.image(GARDEN_RAIN_ART, rainUrl);
}

export function preloadBossEffect(scene: Phaser.Scene, key: keyof typeof ATLASES): void {
  if (!scene.textures.exists(key)) scene.load.image(key, ATLASES[key].url);
}

export function registerBossEffect(scene: Phaser.Scene, key: keyof typeof ATLASES): boolean {
  if (!scene.textures.exists(key)) return false;
  const texture = scene.textures.get(key);
  for (const [name, { x, y, w, h }] of Object.entries(ATLASES[key].frames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
  return true;
}
