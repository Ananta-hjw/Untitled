import plateauImpactUrl from '../assets/effects/chapter11/plateau-impact.webp?url';
import plateauImpactFrames from '../assets/effects/chapter11/plateau-impact-frames.json';
import forgeBellowsUrl from '../assets/effects/forge-bellows.webp?url';
import forgeBellowsFrames from '../assets/effects/forge-bellows-frames.json';
import type Phaser from 'phaser';
import bossUrl from '../assets/effects/boss-attacks/impact.webp?url';
import bossFrames from '../assets/effects/boss-attacks/impact-frames.json';
import waterUrl from '../assets/effects/boss-attacks/water.webp?url';
import waterFrames from '../assets/effects/boss-attacks/water-frames.json';
import gardenFocusUrl from '../assets/effects/boss-attacks/gardener-focus.webp?url';
import gardenFocusFrames from '../assets/effects/boss-attacks/gardener-focus-frames.json';
import rainUrl from '../assets/effects/boss-attacks/rain.webp?url';

import whipUrl from '../assets/effects/boss-attacks/gardener-whip.webp?url';
import whipFrames from '../assets/effects/boss-attacks/gardener-whip-frames.json';
import detailsUrl from '../assets/effects/boss-attacks/gardener-details.webp?url';
import detailsFrames from '../assets/effects/boss-attacks/gardener-details-frames.json';
import executionerUrl from '../assets/effects/boss-attacks/executioner-attacks.webp?url';
import executionerFrames from '../assets/effects/boss-attacks/executioner-attacks-frames.json';

import mistThreadUrl from '../assets/effects/boss-attacks/mist-threads.webp?url';
import mistThreadFrames from '../assets/effects/boss-attacks/mist-threads-frames.json';

import bearUrl from '../assets/effects/boss-attacks/frost-mane-effects.webp?url';
import bearFrames from '../assets/effects/boss-attacks/frost-mane-effects-frames.json';
import bearSlamUrl from '../assets/effects/boss-attacks/frost-mane-slam-outer.webp?url';
import bearSlamFrames from '../assets/effects/boss-attacks/frost-mane-slam-outer-frames.json';
import movementUrl from '../assets/effects/boss-attacks/bear-bram-motion.webp?url';
import movementFrames from '../assets/effects/boss-attacks/bear-bram-motion-frames.json';
import guardUrl from '../assets/effects/boss-attacks/bram-blade-catch.webp?url';
import guardFrames from '../assets/effects/boss-attacks/bram-blade-catch-frames.json';
import ruanSweepUrl from '../assets/effects/boss-attacks/ruan-sweep.webp?url';
import ruanSweepFrames from '../assets/effects/boss-attacks/ruan-sweep-frames.json';
import emberBiteUrl from '../assets/effects/monster-ground/ember-wolf-bite.webp?url';
import emberBiteFrames from '../assets/effects/monster-ground/ember-wolf-bite-frames.json';
import frostBatImpactUrl from '../assets/effects/monster-ground/frost-bat-impact.webp?url';
import frostBatImpactFrames from '../assets/effects/monster-ground/frost-bat-impact-frames.json';
import wardenResonanceUrl from '../assets/effects/boss-attacks/pillar-warden-resonance.webp?url';
import wardenResonanceFrames from '../assets/effects/boss-attacks/pillar-warden-resonance-frames.json';
import wardenEffectsUrl from '../assets/effects/boss-attacks/pillar-warden.webp?url';
import wardenEffectsFrames from '../assets/effects/boss-attacks/pillar-warden-frames.json';
import rockCounterUrl from '../assets/effects/monster-ground/rock-shell-counter.webp?url';
import rockCounterFrames from '../assets/effects/monster-ground/rock-shell-counter-frames.json';
import bladeUrl from '../assets/effects/slash_fx.png?url';
import bladeAtlas from '../assets/effects/slash_fx_atlas.json';
import lotusUrl from '../assets/effects/boss-attacks/lotus-attacks.webp?url';
import lotusFrames from '../assets/effects/boss-attacks/lotus-attacks-frames.json';
import lotusRebloomUrl from '../assets/effects/boss-attacks/lotus-rebloom.webp?url';
import lotusRebloomFrames from '../assets/effects/boss-attacks/lotus-rebloom-frames.json';
import mudEmergeUrl from '../assets/effects/boss-attacks/mud-maw-emerge.webp?url';
import mudEmergeFrames from '../assets/effects/boss-attacks/mud-maw-emerge-frames.json';
import mudWaveUrl from '../assets/effects/boss-attacks/mud-maw-wave.webp?url';
import mudWaveFrames from '../assets/effects/boss-attacks/mud-maw-wave-frames.json';
import mudEffectsUrl from '../assets/effects/boss-attacks/mud-maw-effects.webp?url';
import mudEffectsFrames from '../assets/effects/boss-attacks/mud-maw-effects-frames.json';
import shieldWaveUrl from '../assets/chapter4/hagel/shield-wave.webp?url';
import shieldWaveFrames from '../assets/chapter4/hagel/shield-wave-frames.json';
import executionerComboUrl from '../assets/effects/boss-attacks/executioner-combo.webp?url';
import executionerComboFrames from '../assets/effects/boss-attacks/executioner-combo-frames.json';
import mirelUrl from '../assets/chapter4/mirel/support-effects.webp?url';
import mirelFrames from '../assets/chapter4/mirel/support-effects-frames.json';
import lotusVineUrl from '../assets/effects/boss-attacks/lotus-vines.webp?url';
import lotusVineFrames from '../assets/effects/boss-attacks/lotus-vines-frames.json';

import kargasFireUrl from '../assets/effects/boss-attacks/kargas/fire.webp?url';
import kargasFireFrames from '../assets/effects/boss-attacks/kargas/frames.json';

import kargasGroundUrl from '../assets/effects/boss-attacks/kargas/ground.webp?url';
import kargasGroundFrames from '../assets/effects/boss-attacks/kargas/ground-frames.json';
import kargasEmberUrl from '../assets/effects/boss-attacks/kargas/ember.webp?url';
import kargasEmberFrames from '../assets/effects/boss-attacks/kargas/ember-frames.json';

export const PLATEAU_IMPACT_ART = 'plateau-impact-art';
export const ROLLER_CRASH_FRAMES = ['roller-crash-start', 'roller-crash-burst', 'roller-crash-fade'] as const;
export const SHIELD_IMPACT_FRAMES = ['shield-impact-start', 'shield-impact-burst', 'shield-impact-fade'] as const;
export const FORGE_BELLOWS_ART = 'forge-bellows-art';

export const KARGAS_GROUND_ART = 'kargas-ground-art';
export const KARGAS_EMBER_ART = 'kargas-ember-art';
export const KARGAS_FIRE_ART = 'kargas-fire-art';
export const FROST_MANE_EFFECT_ART = 'frost-mane-effect-art';
export const FROST_MANE_SLAM_ART = 'frost-mane-slam-outer-art';
export const BEAR_BRAM_MOTION_ART = 'bear-bram-motion-art';
export const BRAM_CATCH_ART = 'bram-catch-art';
export const RUAN_SWEEP_ART = 'ruan-sweep-art';
export const STEEL_SWEEP_FRAMES = ['sweep-start', 'sweep-crest', 'sweep-release'] as const;
export const EMBER_WOLF_BITE_ART = 'ember-wolf-bite-art';
export const FROST_BAT_IMPACT_ART = 'frost-bat-impact-art';
export const WARDEN_RESONANCE_ART = 'pillar-warden-resonance';
export const PILLAR_WARDEN_ART = 'pillar-warden-effects';
export const ROCK_COUNTER_ART = 'rock-shell-counter-art';
export const BRAM_SLASH_ART = 'bram-slash-art';
export const LOTUS_ATTACK_ART = 'lotus-attack-art';
export const LOTUS_REBLOOM_ART = 'lotus-rebloom-art';
export const MUD_EMERGE_ART = 'mud-maw-emerge-art';
export const MUD_WAVE_ART = 'mud-maw-wave-art';
export const MUD_EFFECT_ART = 'mud-maw-effect-art';
export const HAGEL_WAVE_ART = 'hagel-shield-wave';
export const EXECUTIONER_COMBO_ART = 'executioner-combo-art';
export const MIREL_SUPPORT_ART = 'mirel-support-art';
export const LOTUS_VINE_ART = 'lotus-vine-art';

export const MIST_THREAD_ART = 'mist-thread-art';

export const GARDEN_WHIP_ART = 'gardener-whip-art';
export const GARDEN_DETAILS_ART = 'gardener-details-art';
export const EXECUTIONER_ATTACK_ART = 'executioner-attack-art';
export const BOSS_IMPACT_ART = 'boss-impact-art';
export const GARDEN_CURRENT_ART = 'garden-current-art';
export const GARDEN_FOCUS_ART = 'gardener-focus-art';
export const GARDEN_RAIN_ART = 'garden-rain-art';

const ATLASES = {
  [PLATEAU_IMPACT_ART]: { url: plateauImpactUrl, frames: plateauImpactFrames },
  [FORGE_BELLOWS_ART]: { url: forgeBellowsUrl, frames: forgeBellowsFrames },
  [KARGAS_GROUND_ART]: { url: kargasGroundUrl, frames: kargasGroundFrames },
  [KARGAS_EMBER_ART]: { url: kargasEmberUrl, frames: kargasEmberFrames },
  [KARGAS_FIRE_ART]: { url: kargasFireUrl, frames: kargasFireFrames },
  [EXECUTIONER_COMBO_ART]: { url: executionerComboUrl, frames: executionerComboFrames },
  [MIREL_SUPPORT_ART]: { url: mirelUrl, frames: mirelFrames },
  [LOTUS_VINE_ART]: { url: lotusVineUrl, frames: lotusVineFrames },
  [LOTUS_ATTACK_ART]: { url: lotusUrl, frames: lotusFrames },
  [LOTUS_REBLOOM_ART]: { url: lotusRebloomUrl, frames: lotusRebloomFrames },
  [MUD_EMERGE_ART]: { url: mudEmergeUrl, frames: mudEmergeFrames },
  [MUD_WAVE_ART]: { url: mudWaveUrl, frames: mudWaveFrames },
  [MUD_EFFECT_ART]: { url: mudEffectsUrl, frames: mudEffectsFrames },
  [HAGEL_WAVE_ART]: { url: shieldWaveUrl, frames: shieldWaveFrames },
  [FROST_MANE_EFFECT_ART]: { url: bearUrl, frames: bearFrames },
  [FROST_MANE_SLAM_ART]: { url: bearSlamUrl, frames: bearSlamFrames },
  [BEAR_BRAM_MOTION_ART]: { url: movementUrl, frames: movementFrames },
  [BRAM_CATCH_ART]: { url: guardUrl, frames: guardFrames },
  [RUAN_SWEEP_ART]: { url: ruanSweepUrl, frames: ruanSweepFrames },
  [EMBER_WOLF_BITE_ART]: { url: emberBiteUrl, frames: emberBiteFrames },
  [FROST_BAT_IMPACT_ART]: { url: frostBatImpactUrl, frames: frostBatImpactFrames },
  [WARDEN_RESONANCE_ART]: { url: wardenResonanceUrl, frames: wardenResonanceFrames },
  [PILLAR_WARDEN_ART]: { url: wardenEffectsUrl, frames: wardenEffectsFrames },
  [ROCK_COUNTER_ART]: { url: rockCounterUrl, frames: rockCounterFrames },
  [BRAM_SLASH_ART]: { url: bladeUrl, frames: Object.fromEntries(bladeAtlas.frames.map(frame => [frame.name, frame])) },
  [MIST_THREAD_ART]: { url: mistThreadUrl, frames: mistThreadFrames },
  [BOSS_IMPACT_ART]: { url: bossUrl, frames: bossFrames },
  [GARDEN_CURRENT_ART]: { url: waterUrl, frames: waterFrames },
  [GARDEN_WHIP_ART]: { url: whipUrl, frames: whipFrames },
  [GARDEN_FOCUS_ART]: { url: gardenFocusUrl, frames: gardenFocusFrames },
  [GARDEN_DETAILS_ART]: { url: detailsUrl, frames: detailsFrames },
  [EXECUTIONER_ATTACK_ART]: { url: executionerUrl, frames: executionerFrames },
};

export function preloadBossImpact(scene: Phaser.Scene): void {
  preloadBossEffect(scene, BOSS_IMPACT_ART);
}

export function preloadGardenCurrent(scene: Phaser.Scene): void {
  preloadBossEffect(scene, GARDEN_CURRENT_ART);
  preloadBossEffect(scene, GARDEN_DETAILS_ART);
  preloadBossEffect(scene, GARDEN_FOCUS_ART);
  if (!scene.textures.exists(GARDEN_RAIN_ART)) scene.load.image(GARDEN_RAIN_ART, rainUrl);
}

export type BossEffectArt = keyof typeof ATLASES;

export function preloadBossEffect(scene: Phaser.Scene, key: BossEffectArt): void {
  if (!scene.textures.exists(key)) scene.load.image(key, ATLASES[key].url);
}

export function registerBossEffect(scene: Phaser.Scene, key: BossEffectArt): boolean {
  if (!scene.textures.exists(key)) return false;
  const texture = scene.textures.get(key);
  for (const [name, { x, y, w, h }] of Object.entries(ATLASES[key].frames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
  return true;
}
