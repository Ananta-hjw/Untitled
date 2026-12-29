// 13장 보스의 갑옷, 등장·쓰러짐 자세와 전투 이펙트.
import type Phaser from 'phaser';
import { preloadQuarryEffects, registerQuarryEffects } from './quarryEffectsArt';
import armorUrl from '../assets/monsters/stone-clad/armor.webp?url';
import armorFrames from '../assets/monsters/stone-clad/armor-frames.json';
import storyUrl from '../assets/monsters/stone-clad/story.webp?url';
import storyFrames from '../assets/monsters/stone-clad/story-frames.json';
import effectsUrl from '../assets/monsters/stone-clad/effects.webp?url';
import effectFrames from '../assets/monsters/stone-clad/effects-frames.json';
import motionUrl from '../assets/monsters/stone-clad/motion-effects.webp?url';
import motionFrames from '../assets/monsters/stone-clad/motion-effects-frames.json';

export const CLAD_ARMOR = 'stone-clad-armor';
export const CLAD_STORY = 'stone-clad-story';
export const CLAD_EFFECT = 'stone-clad-effects';
export const CLAD_MOTION = 'stone-clad-motion-effects';
export type CladMotionFrame = keyof typeof motionFrames;
export type RockFrame = keyof typeof armorFrames;

const atlases = [
  { key: CLAD_ARMOR, url: armorUrl, frames: armorFrames },
  { key: CLAD_STORY, url: storyUrl, frames: storyFrames },
  { key: CLAD_EFFECT, url: effectsUrl, frames: effectFrames },
  { key: CLAD_MOTION, url: motionUrl, frames: motionFrames },
] as const;

export function preloadStoneClad(scene: Phaser.Scene): void {
  preloadQuarryEffects(scene);
  for (const { key, url } of atlases) if (!scene.textures.exists(key)) scene.load.image(key, url);
}

export function registerStoneClad(scene: Phaser.Scene): void {
  registerQuarryEffects(scene);
  for (const { key, frames } of atlases) {
    const texture = scene.textures.get(key);
    for (const [name, { x, y, w, h }] of Object.entries(frames)) {
      if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
    }
  }
}

/** 돌을 다 잃고 모로 쓰러진 몸과 둘레에 흩어진 돌 */
export function standFallenClad(scene: Phaser.Scene, { x, y }: { readonly x: number; readonly y: number }): Phaser.GameObjects.Image[] {
  const rocks = ([[-210, 40, 110], [170, 60, 130], [60, -70, 90], [-120, -60, 84]] as const).map(([dx, dy, width]) => {
    const rock = scene.add.image(x + dx, y + dy, CLAD_ARMOR, 'lying').setOrigin(0.5, 0.9).setDepth(y + dy);
    return rock.setScale(width / rock.width).setName('fallen-clad-stone');
  });
  const body = scene.add.image(x, y, CLAD_STORY, 'fallen').setOrigin(0.5, 0.95).setDepth(y).setName('fallen-clad');
  return [...rocks, body.setScale(325 / body.width)];
}
