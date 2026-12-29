// 13장 보스의 갑옷, 등장·쓰러짐 자세와 전투 이펙트.
import Phaser from 'phaser';
import { preloadQuarryEffects, registerQuarryEffects } from './quarryEffectsArt';
import armorUrl from '../assets/monsters/stone-clad/armor.webp?url';
import armorFrames from '../assets/monsters/stone-clad/armor-frames.json';
import storyUrl from '../assets/monsters/stone-clad/story.webp?url';
import storyFrames from '../assets/monsters/stone-clad/story-frames.json';
import effectsUrl from '../assets/monsters/stone-clad/effects.webp?url';
import effectFrames from '../assets/monsters/stone-clad/effects-frames.json';
import crashUrl from '../assets/monsters/stone-clad/crash.webp?url';
import crashFrames from '../assets/monsters/stone-clad/crash-frames.json';
import motionUrl from '../assets/monsters/stone-clad/motion-effects.webp?url';
import motionFrames from '../assets/monsters/stone-clad/motion-effects-frames.json';

export const CLAD_ARMOR = 'stone-clad-armor';
export const CLAD_STORY = 'stone-clad-story';
export const CLAD_EFFECT = 'stone-clad-effects';
export const CLAD_CRASH = 'stone-clad-crash';
export const CLAD_MOTION = 'stone-clad-motion-effects';
export type CladMotionFrame = keyof typeof motionFrames;
export type RockFrame = keyof typeof armorFrames;

const atlases = [
  { key: CLAD_ARMOR, url: armorUrl, frames: armorFrames },
  { key: CLAD_STORY, url: storyUrl, frames: storyFrames },
  { key: CLAD_EFFECT, url: effectsUrl, frames: effectFrames },
  { key: CLAD_CRASH, url: crashUrl, frames: crashFrames },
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

interface CladReturn {
  x: number; y: number; dx: number; dy: number; unbound: boolean;
  source: { kind?: string };
}

/** 패링으로 되돌아가는 돌조각은 날아올 때와 같은 원화를 쓰고 외곽만 밝힌다. */
export class StoneCladReturns {
  private readonly images: { stone: Phaser.GameObjects.Image; edge: Phaser.GameObjects.Image }[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  sync(shots: readonly CladReturn[]): boolean {
    const texture = this.scene.textures.exists(CLAD_ARMOR) ? this.scene.textures.get(CLAD_ARMOR) : undefined;
    const ready = !!texture?.has('falling');
    let used = 0;
    if (ready) for (const shot of shots) {
      if (shot.source.kind !== 'stone-clad') continue;
      const pair = this.images[used] ?? (this.images[used] = this.make());
      used++;
      const rotation = Math.atan2(shot.dy, shot.dx) - Math.PI / 2;
      const y = shot.y - 54;
      pair.edge.setPosition(shot.x, y).setDepth(shot.y + 2).setRotation(rotation)
        .setScale(54 / pair.edge.width).setTint(shot.unbound ? 0xffd785 : 0xb8eaff).setAlpha(0.9).setVisible(true);
      pair.stone.setPosition(shot.x, y).setDepth(shot.y + 3).setRotation(rotation)
        .setScale(46 / pair.stone.width).setTint(0xb9cede).setVisible(true);
    }
    for (let i = used; i < this.images.length; i++) {
      this.images[i]!.edge.setVisible(false);
      this.images[i]!.stone.setVisible(false);
    }
    return ready;
  }

  private make(): { stone: Phaser.GameObjects.Image; edge: Phaser.GameObjects.Image } {
    return {
      edge: this.scene.add.image(0, 0, CLAD_ARMOR, 'falling').setName('clad-return-edge').setTintMode(Phaser.TintModes.FILL),
      stone: this.scene.add.image(0, 0, CLAD_ARMOR, 'falling').setName('clad-return-stone'),
    };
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
