import type Phaser from 'phaser';
import { drawOnce } from './chapterOneArt';

/**
 * 도란의 손수레 (전용 그림이 생기기 전까지 쓰는 코드 그림). 앉은 사람을 뒤판과 앞판 사이에 끼워 그린다.
 * 옆모습은 오른쪽으로 나아가는 방향이고, 왼쪽은 뒤집어 쓴다. 길을 오르내릴 때는 손잡이와 옆바퀴 없이 앞모습을 쓴다.
 */
const ART = {
  back: 'handcart-back', front: 'handcart-front', wheel: 'handcart-wheel', handle: 'handcart-handle', endFront: 'handcart-end-front',
} as const;
type Ctx = CanvasRenderingContext2D;
const LINE = '#2a190d';

function poly(g: Ctx, points: readonly (readonly [number, number])[], fill: string, width = 5): void {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (!width) return;
  g.lineWidth = width;
  g.strokeStyle = LINE;
  g.stroke();
}

function line(g: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, color: string): void {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

/** 널빤지 판과 그 위로 늘어진 초록 담요 */
function board(g: Ctx, blanketFrom: number, blanketTo: number): void {
  poly(g, [[8, 30], [292, 30], [276, 122], [24, 122]], '#9a6a3a');
  for (const y of [60, 91]) line(g, 14 + (y - 30) * 0.17, y, 286 - (y - 30) * 0.17, y, 3, '#6d4724');
  line(g, 14, 38, 286, 38, 5, '#c08f55');
  g.beginPath();
  g.moveTo(blanketFrom, 18);
  g.lineTo(blanketTo, 18);
  const folds = 5, width = (blanketTo - blanketFrom) / folds;
  g.lineTo(blanketTo, 84);
  for (let i = 0; i < folds; i++) g.quadraticCurveTo(blanketTo - width * (i + 0.5), 104, blanketTo - width * (i + 1), 84);
  g.closePath();
  g.fillStyle = '#5f8a72';
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = LINE;
  g.stroke();
  line(g, blanketFrom + 6, 72, blanketTo - 6, 72, 5, '#d9c27a');
  for (let i = 1; i < folds; i++) line(g, blanketFrom + width * i, 28, blanketFrom + width * i, 66, 2.5, '#46705a');
}

export function drawHandcart(scene: Phaser.Scene): void {
  drawOnce(scene, ART.back, 300, 80, g => {
    poly(g, [[10, 12], [290, 12], [290, 76], [10, 76]], '#7a4f29');
    line(g, 14, 22, 286, 22, 5, '#a87643');
    line(g, 14, 48, 286, 48, 3, '#573617');
  });
  drawOnce(scene, ART.front, 300, 128, g => board(g, 70, 230));
  drawOnce(scene, ART.endFront, 300, 176, g => {
    for (const x of [34, 266]) {
      poly(g, [[x - 13, 92], [x + 13, 92], [x + 13, 168], [x - 13, 168]], '#4d3620');
      line(g, x - 5, 100, x - 5, 160, 4, '#7d5c39');
    }
    board(g, 78, 222);
  });
  drawOnce(scene, ART.wheel, 140, 140, g => {
    g.lineWidth = 17;
    g.strokeStyle = LINE;
    g.beginPath(); g.arc(70, 70, 56, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 9;
    g.strokeStyle = '#8a6136';
    g.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4, x = Math.cos(a) * 52, y = Math.sin(a) * 52;
      line(g, 70 - x, 70 - y, 70 + x, 70 + y, 10, LINE);
      line(g, 70 - x, 70 - y, 70 + x, 70 + y, 5, '#a97a46');
    }
    g.beginPath(); g.arc(70, 70, 13, 0, Math.PI * 2); g.fillStyle = '#59616b'; g.fill();
    g.lineWidth = 5; g.strokeStyle = LINE; g.stroke();
  });
  drawOnce(scene, ART.handle, 190, 60, g => {
    line(g, 14, 14, 182, 46, 17, LINE);
    line(g, 14, 14, 182, 46, 9, '#a97a46');
    line(g, 12, 14, 42, 20, 13, '#4a3423');
  });
}

/** 그림 픽셀 → 맵 */
const SCALE = 0.46;
/** 앉은 바닥의 높이. 사람 그림(entities/npcStoryActions.ts의 cart-seat)이 이 높이에서 앞판 뒤로 잘린다. */
const BED_Y = -18;
const WHEEL_RADIUS = 64 * SCALE;

export class HandcartArt {
  private readonly back: Phaser.GameObjects.Image;
  private readonly front: Phaser.GameObjects.Image;
  private readonly wheel: Phaser.GameObjects.Image;
  private readonly handle: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private left = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.shadow = scene.add.ellipse(0, 0, 170, 46, 0x000000, 0.26);
    this.back = scene.add.image(0, 0, ART.back).setScale(SCALE).setOrigin(0.5, 1);
    this.handle = scene.add.image(0, 0, ART.handle).setScale(SCALE);
    this.front = scene.add.image(0, 0, ART.front).setScale(SCALE).setOrigin(0.5, 1);
    this.wheel = scene.add.image(0, 0, ART.wheel).setScale(SCALE);
    this.place(x, y, 1, 0, 0);
  }

  /** (x, y)는 바닥에 닿은 가운데, (dx, dy)는 나아가는 방향, rolled는 굴러온 거리, lift는 덜컹하며 튀어 오른 높이 */
  place(x: number, y: number, dx: number, dy: number, rolled: number, lift = 0): void {
    const side = Math.abs(dx) >= Math.abs(dy);
    if (side) this.left = dx < 0;
    const face = this.left ? -1 : 1, top = y - lift;
    this.shadow.setPosition(x, y - 4).setDepth(y - 3);
    this.back.setPosition(x, top + BED_Y - 26).setDepth(y - 2);
    this.front.setTexture(side ? ART.front : ART.endFront).setPosition(x, side ? top + BED_Y + 6 : top + 2).setFlipX(this.left).setDepth(y + 1);
    this.wheel.setVisible(side).setPosition(x + 12 * face, top - WHEEL_RADIUS + 4).setRotation(rolled / WHEEL_RADIUS * face).setDepth(y + 2);
    this.handle.setVisible(side).setPosition(x - 96 * face, top - 50).setFlipX(this.left).setDepth(y + 1);
  }

  destroy(): void {
    for (const part of [this.back, this.front, this.wheel, this.handle, this.shadow]) part.destroy();
  }
}
