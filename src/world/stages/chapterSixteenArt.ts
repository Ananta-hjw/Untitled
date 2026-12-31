// 16장의 소품. 전용 원화가 오기 전까지 코드로 그리는 임시 그림이다 (필요한 원화 목록은 docs/story-part4.md의 「맵과 그림」).
import type Phaser from 'phaser';
import type { Point } from '../maps';

/** 탁자나 땅에 편 지도 한 장 */
export function placeMapPaper(scene: Phaser.Scene, { x, y }: Point, width: number, depth: number, name: string): Phaser.GameObjects.Graphics {
  const w = width, h = width * 0.42, g = scene.add.graphics({ x, y }).setDepth(depth).setName(name);
  g.fillStyle(0x000000, 0.25).fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
  g.fillStyle(0xdcc593).fillRect(-w / 2, -h / 2, w, h).lineStyle(2, 0x8a6a3c).strokeRect(-w / 2, -h / 2, w, h);
  g.lineStyle(2, 0x9a7a48, 0.9);
  for (let i = 0; i < 4; i++) g.lineBetween(-w * 0.36 + i * w * 0.2, h * 0.22, -w * 0.26 + i * w * 0.2, -h * 0.2 + (i % 2) * 6);
  g.fillStyle(0xa33a2a).fillCircle(w * 0.18, -h * 0.05, 3);
  return g;
}

/** 비탈 아래 세워 둔 물지게: 막대와 물통 둘 */
export function placeWaterYoke(scene: Phaser.Scene, { x, y }: Point): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }).setDepth(y).setName('camp-water-yoke');
  g.fillStyle(0x000000, 0.22).fillEllipse(0, 2, 120, 22);
  g.lineStyle(6, 0x7a5630).lineBetween(-52, -34, 52, -40);
  for (const side of [-1, 1]) {
    const px = side * 34;
    g.fillStyle(0x8a6238).fillRect(px - 17, -30, 34, 30).fillStyle(0x5f4022).fillRect(px - 17, -11, 34, 4);
    g.fillStyle(0x6fc0ea).fillEllipse(px, -30, 32, 10, 16).lineStyle(2, 0xc9b28a).strokeEllipse(px, -30, 34, 11, 16);
  }
  return g;
}

/** 큰 발톱 자국 사이의 작은 신발 자국: 가장자리가 부스러진 오래된 자국 */
export function placeSmallFootprint(scene: Phaser.Scene, { x, y }: Point): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }).setDepth(-94).setName('small-footprint');
  g.fillStyle(0x4a3826, 0.55).fillEllipse(0, 0, 250, 104, 24);
  g.lineStyle(7, 0x2a1e14, 0.75);
  for (const [cx, cy] of [[-78, -10], [74, 18], [66, -30]] as const) {
    for (let i = -1; i <= 1; i++) g.lineBetween(cx + i * 13, cy + 12, cx + i * 17, cy - 16);
  }
  g.fillStyle(0x2f2115, 0.9).fillEllipse(0, -7, 17, 24, 16).fillEllipse(1, 13, 13, 13, 14);
  // 뒤축 한쪽이 더 닳았다.
  g.fillStyle(0x6b5338, 0.9).fillEllipse(5, 16, 6, 7, 10);
  return g;
}

/** 벽을 깎아 만든 돌계단. 가운데가 무너져 위쪽 단과 이어지지 않는다 */
export function placeBrokenStairs(scene: Phaser.Scene, { x, y }: Point): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }).setDepth(y - 20).setName('broken-stairs');
  const step = (i: number) => {
    const left = -88 + i * 30, top = -26 - i * 25, tall = 26 + i * 4;
    g.fillStyle(0x74503f).fillRect(left, top, 66, tall).fillStyle(0xb88f76).fillRect(left, top - 9, 66, 10);
    g.lineStyle(2, 0x3f281f, 0.9).strokeRect(left, top - 9, 66, tall + 9);
  };
  for (const i of [7, 8, 9, 2, 1, 0]) step(i);
  // 무너진 자리에서 굴러 내린 돌
  g.fillStyle(0x8a6350);
  for (const [dx, dy, r] of [[34, -46, 13], [60, -30, 10], [16, -18, 9], [84, -8, 12]] as const) g.fillEllipse(dx, dy, r * 2, r * 1.4, 12);
  // 이끼가 덮인 첫 단의 도장
  g.fillStyle(0x5c7040, 0.9).fillEllipse(-66, -12, 34, 12, 14).lineStyle(2, 0xd8c79c, 0.9).strokeCircle(-48, -13, 8);
  return g;
}

/** 파쇄 일격으로 깎아 세운 바위 턱: 깨기 전에는 금이 비치는 바위 뿌리 */
export function drawLedge(g: Phaser.GameObjects.Graphics, built: boolean, glow: number): void {
  g.clear();
  if (built) {
    g.fillStyle(0x000000, 0.25).fillRect(-86, -4, 172, 26);
    g.fillStyle(0x6f6457).fillRect(-84, -44, 168, 54).fillStyle(0xa89a84).fillRect(-84, -52, 168, 13);
    g.lineStyle(3, 0x3f362c, 0.9).strokeRect(-84, -52, 168, 62);
    for (let i = -2; i <= 2; i++) g.lineBetween(i * 30, -38, i * 30 + 9, 6);
    return;
  }
  g.fillStyle(0x7c705f).fillEllipse(0, -2, 150, 44, 20).lineStyle(3, 0x4b4136, 0.9).strokeEllipse(0, -2, 150, 44, 20);
  g.lineStyle(4, 0xf0cf8a, 0.45 + 0.45 * glow).beginPath().moveTo(-46, -8).lineTo(-14, 2).lineTo(10, -9).lineTo(48, 4).strokePath();
}
