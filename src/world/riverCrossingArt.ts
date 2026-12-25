import type Phaser from 'phaser';

const TEXTURES = import.meta.glob<string>('../assets/maps/river-crossing/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export const riverArt = (name: string): string => `river-crossing-${name}`;

export function preloadRiverCrossingArt(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(TEXTURES)) {
    const key = riverArt(path.slice(path.lastIndexOf('/') + 1, -5));
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}
