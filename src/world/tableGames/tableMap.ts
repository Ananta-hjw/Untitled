import type Phaser from 'phaser';

export interface MapFrame { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** 탁자에 편 낡은 지도 한 장: 누런 종이, 접은 자국, 희미한 산줄기 */
export function drawTableMap(scene: Phaser.Scene, { x, y, w, h }: MapFrame): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 5, y + 7, w, h, 6);
  g.fillStyle(0xd9c08d).fillRoundedRect(x, y, w, h, 6);
  g.lineStyle(3, 0x8a6a3c, 0.9).strokeRoundedRect(x, y, w, h, 6);
  g.lineStyle(2, 0xb99a62, 0.6);
  for (let i = 1; i < 4; i++) g.lineBetween(x + w * i / 4, y + 4, x + w * i / 4, y + h - 4);
  g.lineBetween(x + 4, y + h / 2, x + w - 4, y + h / 2);
  g.lineStyle(3, 0xa98852, 0.75);
  for (let i = 0; i < 12; i++) {
    const px = x + 30 + i * (w - 80) / 11, py = y + 34 + (i * 37 % 22);
    g.lineBetween(px, py, px + 16, py - 20).lineBetween(px + 16, py - 20, px + 34, py);
  }
  return g;
}
