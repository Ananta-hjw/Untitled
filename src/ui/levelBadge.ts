import type Phaser from 'phaser';
import { bakeTexture } from '../world/bakedTexture';

const RESOLUTION = 2;
const STYLE = {
  fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#f0d27a', stroke: '#1a1008', strokeThickness: 4, resolution: RESOLUTION,
} as const;

/**
 * 마물 머리 위의 작은 글씨("Lv. 22"). 같은 글씨는 한 번만 그려 두고 모두가 나눠 쓴다.
 * 마물마다 글자를 새로 그리면 여럿이 한꺼번에 나타나는 프레임이 툭 끊긴다.
 */
export function levelBadge(scene: Phaser.Scene, x: number, y: number, text: string): Phaser.GameObjects.Image {
  const key = `level-badge-${text}`;
  if (!scene.textures.exists(key)) {
    const label = scene.make.text({ x: 0, y: 0, text, style: STYLE }, false), { canvas } = label;
    bakeTexture(scene.textures, key, canvas.width, canvas.height, pen => pen.drawImage(canvas, 0, 0));
    label.destroy();
  }
  return scene.add.image(x, y, key).setOrigin(0.5, 1).setScale(1 / RESOLUTION);
}
