import type Phaser from 'phaser';
import streetUrl from '../assets/maps/graben-street/objects.webp?url';
import streetFrames from '../assets/maps/graben-street/objects.json';
import campUrl from '../assets/maps/graben-camp/objects.webp?url';
import campFrames from '../assets/maps/graben-camp/objects.json';

const ART = {
  street: { key: 'graben-street-objects', url: streetUrl, frames: streetFrames },
  camp: { key: 'graben-camp-objects', url: campUrl, frames: campFrames },
} as const;

export function preloadGrabenArt(scene: Phaser.Scene, area: keyof typeof ART): void {
  const { key, url } = ART[area];
  if (!scene.textures.exists(key)) scene.load.image(key, url);
}

export function grabenProp(scene: Phaser.Scene, area: keyof typeof ART, frame: string, x: number, y: number,
  width: number, name: string): Phaser.GameObjects.Image {
  const { key, frames } = ART[area], texture = scene.textures.get(key);
  for (const { name, x, y, w, h } of frames) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
  const image = scene.add.image(x, y, key).setOrigin(0.5, 1).setDepth(y).setName(name);
  return setGrabenPropFrame(image, frame, width);
}

export function setGrabenPropFrame(image: Phaser.GameObjects.Image, frame: string, width: number): Phaser.GameObjects.Image {
  return image.setFrame(frame).setScale(width / image.frame.realWidth);
}
