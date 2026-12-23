import type Phaser from 'phaser';

export const GAME_ART = {
  pumpkin: 'festival-pumpkin', pumpkinLeft: 'festival-pumpkin-left', pumpkinRight: 'festival-pumpkin-right',
  pot: 'festival-pot', bag: 'festival-bean-bag',
  bellBig: 'festival-bell-big', bellSmall: 'festival-bell-small', bellGold: 'festival-bell-gold',
  glow: 'festival-firefly-glow',
} as const;

const URLS = import.meta.glob<string>('../../assets/festival/games/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export function preloadFestivalGameArt(scene: Phaser.Scene): void {
  for (const key of Object.values(GAME_ART)) {
    if (!scene.textures.exists(key)) scene.load.image(key, URLS[`../../assets/festival/games/${key}.webp`]!);
  }
}
