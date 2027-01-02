// 보스 그림들이 함께 쓰는 것: 돌려쓰는 이미지 묶음과, 예고 고리·그림자 원반.
import type Phaser from 'phaser';
import { bakeTexture } from '../../world/bakedTexture';

export const WARN_RING = 'clad-ring-tex';
export const WARN_DISC = 'clad-disc-tex';
const SIZE = 160;

export function fillPoly(g: Phaser.GameObjects.Graphics, pts: ReadonlyArray<{ readonly x: number; readonly y: number }>, close = false): Phaser.GameObjects.Graphics {
  return g.fillPoints(pts as unknown as Phaser.Math.Vector2[], close);
}

export function strokePoly(g: Phaser.GameObjects.Graphics, pts: ReadonlyArray<{ readonly x: number; readonly y: number }>, close = false, closePath = false): Phaser.GameObjects.Graphics {
  return g.strokePoints(pts as unknown as Phaser.Math.Vector2[], close, closePath);
}

/** 4개 꼭짓점 버퍼에 방향성 사다리꼴/직사각형 좌표를 채워 돌려준다. */
export function setQuad(
  pts: Array<{ x: number; y: number }>,
  x0: number, y0: number,
  x1: number, y1: number,
  x2: number, y2: number,
  x3: number, y3: number,
): Array<{ x: number; y: number }> {
  pts[0]!.x = x0; pts[0]!.y = y0;
  pts[1]!.x = x1; pts[1]!.y = y1;
  pts[2]!.x = x2; pts[2]!.y = y2;
  pts[3]!.x = x3; pts[3]!.y = y3;
  return pts;
}

/** 예고 고리와 그림자 원반을 굽는 걸음 (한 걸음에 한 장) */
export const warnArt = (textures: Phaser.Textures.TextureManager): Array<() => void> => [
  () => bakeTexture(textures, WARN_RING, SIZE, SIZE, pen => {
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = 7;
    pen.beginPath();
    pen.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 5, 0, Math.PI * 2);
    pen.stroke();
  }),
  () => bakeTexture(textures, WARN_DISC, SIZE, SIZE, pen => {
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2);
    pen.fill();
  }),
];

/** 필요한 만큼만 만들어 돌려쓰는 그림들: begin … next … end */
export class ArtPool {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly make: () => Phaser.GameObjects.Image;
  private used = 0;

  constructor(make: () => Phaser.GameObjects.Image) { this.make = make; }

  begin(): void { this.used = 0; }
  next(): Phaser.GameObjects.Image {
    const art = this.images[this.used] ?? this.make();
    this.images[this.used++] = art;
    if (!art.visible) art.setVisible(true);
    return art;
  }
  end(): void {
    for (let i = this.used; i < this.images.length && this.images[i]!.visible; i++) this.images[i]!.setVisible(false);
  }
  clear(): void { this.begin(); this.end(); }
  destroy(): void {
    for (const art of this.images) art.destroy();
    this.images.length = 0;
    this.used = 0;
  }
}
