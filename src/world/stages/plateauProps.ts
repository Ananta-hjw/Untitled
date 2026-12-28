import type Phaser from 'phaser';
import url from '../../assets/maps/plateau-foot/props.webp?url';
import data from '../../assets/maps/plateau-foot/props-frames.json';

export const PLATEAU_PROPS = { key: 'plateau-foot-props', url } as const;

export function registerPlateauProps(scene: Phaser.Scene): void {
  const texture = scene.textures.get(PLATEAU_PROPS.key);
  for (const { name, x, y, w, h } of data.frames) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
}
