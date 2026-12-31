import type Phaser from 'phaser';
import { bakeTexture } from '../world/bakedTexture';

const RESOLUTION = 2;
const FONT = `bold ${16 * RESOLUTION}px system-ui, sans-serif`;
const OUTLINE = 4 * RESOLUTION;
const LINE_HEIGHT = 24 * RESOLUTION;
const BASELINE = 17 * RESOLUTION;

const keyOf = (text: string): string => `level-badge-${text}`;
export const levelText = (level: number | string): string => typeof level === 'string' ? level : `Lv. ${level}`;

/** 글자 폭을 재는 붓 (화면에는 쓰지 않는다) */
let ruler: CanvasRenderingContext2D | null | undefined;

/** 그 글씨를 미리 그려 둔다. 새로 그렸으면 true (보스 경고 동안 부른다) */
export function bakeLevelBadge(scene: Phaser.Scene, text: string): boolean {
  if (scene.textures.exists(keyOf(text))) return false;
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return false;
  ruler.font = FONT;
  const width = Math.ceil(ruler.measureText(text).width) + OUTLINE;
  bakeTexture(scene.textures, keyOf(text), width, LINE_HEIGHT, pen => {
    pen.font = FONT;
    pen.textBaseline = 'alphabetic';
    pen.lineJoin = 'round';
    pen.lineWidth = OUTLINE;
    pen.strokeStyle = '#1a1008';
    pen.fillStyle = '#f0d27a';
    pen.strokeText(text, OUTLINE / 2, BASELINE);
    pen.fillText(text, OUTLINE / 2, BASELINE);
  });
  return true;
}

/**
 * 마물 머리 위의 작은 글씨("Lv. 22"). 같은 글씨는 한 번만 그려 두고 모두가 나눠 쓴다.
 * 마물마다 글자를 새로 그리면 여럿이 한꺼번에 나타나는 프레임이 툭 끊긴다.
 */
export function levelBadge(scene: Phaser.Scene, x: number, y: number, level: number | string): Phaser.GameObjects.Image {
  const text = levelText(level);
  bakeLevelBadge(scene, text);
  return scene.add.image(x, y, keyOf(text)).setOrigin(0.5, 1).setScale(1 / RESOLUTION);
}
