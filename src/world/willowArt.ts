import Phaser from 'phaser';
import { willowTexture } from './willowVillage';
import type { WillowObjectId } from './villageLayout';

const urls = import.meta.glob<string>('../assets/maps/willow-village/objects/*.webp', { eager: true, query: '?url', import: 'default' });

/** 버들목의 건물 그림을 하나씩 따로 불러온다(각 그림이 하나의 텍스처, 프레임은 '__BASE'). */
export function preloadWillowVillage(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(urls)) {
    const id = `willow-${path.slice(path.lastIndexOf('/') + 1, -'.webp'.length)}` as WillowObjectId;
    const key = willowTexture(id);
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}
