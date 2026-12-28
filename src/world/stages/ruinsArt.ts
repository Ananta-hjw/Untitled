// 북쪽 유적의 원화와 돌벽 그리기. 외곽 회랑(northRuins.ts)과 안쪽 성소(northSanctum.ts)가 함께 쓴다.
import type Phaser from 'phaser';
import type { HorizontalWall, VerticalWall } from '../ruinsWalls';
import { loadStageImage } from './frostRidge';

const TEXTURES = import.meta.glob<string>('../../assets/maps/north-ruins-outer/objects/*.webp', {
  eager: true, query: '?url', import: 'default',
});
export const RUINS_ART = {
  wall: 'ruins-wall', side: 'ruins-side', cap: 'ruins-cap',
  stele: 'ruins-stele', tablet: 'ruins-tablet', relief: 'ruins-relief',
  door: 'ruins-door', doorOpen: 'ruins-door-open',
  gate: 'ruins-gate', gateUp: 'ruins-gate-up', pulley: 'ruins-pulley', statue: 'ruins-statue',
} as const;
const WALL_HEIGHT = 128;
const SIDE_WIDTH = 56;

export function preloadRuinsArt(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(TEXTURES)) {
    loadStageImage(scene, path.slice(path.lastIndexOf('/') + 1, -5), url);
  }
}

/** 같은 충돌 경계를 외곽과 성소의 각 벽 원화로 그린다. */
type WallArt = { readonly wall: string; readonly side: string; readonly cap: string };
export function buildRuinsWalls(scene: Phaser.Scene, horizontal: readonly HorizontalWall[], vertical: readonly VerticalWall[], art: WallArt = RUINS_ART): Phaser.GameObjects.GameObject[] {
  const parts: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.Image>(part: T): T => {
    parts.push(part);
    return part;
  };
  // 정적 돌벽을 TileSprite 대신 일반 Image 조각으로 이어 붙여 WebGL 배치가 끊기지 않게 한다.
  const tile = (key: string, x: number, y: number, w: number, h: number, depth: number) => {
    if (w <= 0 || h <= 0) return;
    const frame = scene.textures.getFrame(key);
    const fw = frame?.width || w, fh = frame?.height || h;
    for (let oy = 0; oy < h; oy += fh) {
      const segH = Math.min(fh, h - oy);
      for (let ox = 0; ox < w; ox += fw) {
        const segW = Math.min(fw, w - ox);
        const image = add(scene.add.image(x + ox, y + oy, key).setOrigin(0, 0).setDepth(depth));
        if (segW < fw || segH < fh) image.setCrop(0, 0, segW, segH);
      }
    }
  };
  for (const { x, from, to } of vertical) {
    // 벽 끝은 윗면과 별도로 놓아 통로의 기존 너비를 지킨다.
    tile(art.side, x - SIDE_WIDTH / 2, from - 100, SIDE_WIDTH, to - from + 22, to + 20);
    add(scene.add.image(x, to + 22, art.cap).setOrigin(0.5, 1).setDepth(to + 21));
  }
  for (const { y, from, to } of horizontal) tile(art.wall, from - 22, y + 22 - WALL_HEIGHT, to - from + 44, WALL_HEIGHT, y + 22);
  return parts;
}
