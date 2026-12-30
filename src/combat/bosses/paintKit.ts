// 보스 그림들이 함께 쓰는 것: 돌려쓰는 이미지 묶음과, 예고 고리·그림자 원반.
import type Phaser from 'phaser';
import { bakeTexture } from '../../world/bakedTexture';

export const WARN_RING = 'clad-ring-tex';
export const WARN_DISC = 'clad-disc-tex';
const SIZE = 160;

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
