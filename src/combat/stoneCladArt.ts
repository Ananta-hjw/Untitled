// 돌을 껴입는 자의 돌과 부서지는 조각. 전용 그림이 생기기 전까지 바위 고원의 소품과 석주 파수꾼의 파편을 함께 쓴다.
import type Phaser from 'phaser';
import propsUrl from '../assets/maps/plateau-foot/props.webp?url';
import propsData from '../assets/maps/plateau-foot/props-frames.json';
import bearData from '../assets/monsters/frost-mane/animation_frames.json';
import { PILLAR_WARDEN_ART, preloadBossEffect, registerBossEffect } from './bossEffectArt';
import { HAWK_STONE_ART } from './cliffHawkArt';

/** 바위 고원 소품 시트 (무대 world/stages/plateauFoot.ts와 같은 텍스처) */
export const PLATEAU_PROPS = { key: 'plateau-foot-props', url: propsUrl } as const;
export type RockFrame = 'boulder' | 'falling-stone';

export function preloadStoneClad(scene: Phaser.Scene): void {
  for (const { key, url } of [PLATEAU_PROPS, HAWK_STONE_ART]) if (!scene.textures.exists(key)) scene.load.image(key, url);
  preloadBossEffect(scene, PILLAR_WARDEN_ART);
}

export function registerStoneClad(scene: Phaser.Scene): void {
  registerBossEffect(scene, PILLAR_WARDEN_ART);
  registerRocks(scene);
}

export function registerRocks(scene: Phaser.Scene): void {
  const texture = scene.textures.get(PLATEAU_PROPS.key);
  for (const { name, x, y, w, h } of propsData.frames) if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
}

const BEAR = 'monster-frost-mane-skills-source';
/** 돌을 다 잃고 모로 쓰러진 몸과, 둘레에 흩어진 돌 (싸움이 끝난 뒤 무대가 세운다) */
export function standFallenClad(scene: Phaser.Scene, { x, y }: { readonly x: number; readonly y: number }): Phaser.GameObjects.Image[] {
  const rocks = ([[-210, 40, 110], [170, 60, 130], [60, -70, 90], [-120, -60, 84]] as const).map(([dx, dy, width]) => {
    const rock = scene.add.image(x + dx, y + dy, PLATEAU_PROPS.key, 'falling-stone').setOrigin(0.5, 0.9).setDepth(y + dy);
    return rock.setScale(width / rock.width).setName('fallen-clad-stone');
  });
  if (!scene.textures.exists(BEAR)) return rocks;
  const texture = scene.textures.get(BEAR), { name, x: fx, y: fy, w, h } = bearData.frames.find(f => f.name === 'bear-slam-down-left-3')!;
  // 좌표는 원본 시트에서 쟀고, 게임은 줄인 시트를 쓴다.
  const k = texture.getSourceImage().width / bearData.sheets['skills-source.png'].width;
  if (!texture.has(name)) texture.add(name, 0, Math.round(fx * k), Math.round(fy * k), Math.round(w * k), Math.round(h * k));
  const body = scene.add.image(x, y, BEAR, name).setOrigin(0.5, 0.9).setDepth(y).setTint(0x8b97a4).setName('fallen-clad');
  return [...rocks, body.setScale(262 / body.width, 138 / body.height).setAngle(7)];
}
