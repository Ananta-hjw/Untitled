import type Phaser from 'phaser';
import url from '../../assets/chapter14/signal-props.webp?url';
import frames from '../../assets/chapter14/signal-props-frames.json';

export const SIGNAL_ART = 'sunlit-signal-art';

export function preloadSignalArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(SIGNAL_ART)) scene.load.image(SIGNAL_ART, url);
}

export function registerSignalArt(scene: Phaser.Scene): void {
  const texture = scene.textures.get(SIGNAL_ART);
  for (const [name, { x, y, w, h }] of Object.entries(frames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
}
