import type Phaser from 'phaser';
import propsUrl from '../../assets/chapter13/quarry/props.webp?url';
import propsFrames from '../../assets/chapter13/quarry/props-frames.json';
import gapsUrl from '../../assets/chapter13/quarry/gaps.webp?url';
import gapFrames from '../../assets/chapter13/quarry/gaps-frames.json';
import towerUrl from '../../assets/chapter13/quarry/tower.webp?url';
import towerFrames from '../../assets/chapter13/quarry/tower-frames.json';
import closedUrl from '../../assets/chapter13/quarry/mine-closed.webp?url';
import openUrl from '../../assets/chapter13/quarry/mine-open.webp?url';

export const QUARRY_PROPS = 'quarry-props';
export const QUARRY_GAPS = 'quarry-gaps';
export const QUARRY_TOWER = 'quarry-tower';
const atlases = [
  { key: QUARRY_PROPS, url: propsUrl, frames: propsFrames },
  { key: QUARRY_GAPS, url: gapsUrl, frames: gapFrames },
  { key: QUARRY_TOWER, url: towerUrl, frames: towerFrames },
] as const;
const walls = [
  { key: 'gorge-mine-wall-closed', url: closedUrl },
  { key: 'gorge-mine-wall-open', url: openUrl },
] as const;

export function preloadQuarryArt(scene: Phaser.Scene): void {
  for (const { key, url } of [...atlases, ...walls]) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

export function registerQuarryArt(scene: Phaser.Scene): void {
  for (const { key, frames } of atlases) {
    const texture = scene.textures.get(key);
    for (const [name, { x, y, w, h }] of Object.entries(frames)) {
      if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
    }
  }
}
