import Phaser from 'phaser';
import { foundryTexture } from './abandonedFoundry';
import type { FoundryPropId } from './villageLayout';

const urls = import.meta.glob<string>('../assets/maps/abandoned-foundry/*.webp', { eager: true, query: '?url', import: 'default' });

export function preloadFoundryTracks(scene: Phaser.Scene): void {
  const key = foundryTexture('ford-beast-tracks');
  if (!scene.textures.exists(key)) {
    scene.load.image(key, urls['../assets/maps/abandoned-foundry/ford-beast-tracks.webp']);
  }
}

/** 버려진 주물터의 소품을 하나씩 따로 불러온다(각 그림이 하나의 텍스처, 프레임은 '__BASE'). 바닥은 mapArt.ts가 읽는다. */
export function preloadFoundry(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(urls)) {
    const name = path.slice(path.lastIndexOf('/') + 1, -'.webp'.length);
    if (name === 'ground') continue;
    const key = foundryTexture(name as FoundryPropId);
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}
