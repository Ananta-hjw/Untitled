import type Phaser from 'phaser';
import url from '../assets/monsters/cliff-hawk/falling-stone.webp?url';
import { FALLEN_STONE } from './plateauFoes';

export const HAWK_STONE_ART = { key: 'cliff-hawk-falling-stone', url } as const;
export function createHawkStoneArt(scene: Phaser.Scene): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(HAWK_STONE_ART.key)) return undefined;
  const stone = scene.add.image(0, 0, HAWK_STONE_ART.key).setOrigin(0.5, 1).setVisible(false);
  return stone.setScale(FALLEN_STONE.rx * 2 / stone.width);
}
