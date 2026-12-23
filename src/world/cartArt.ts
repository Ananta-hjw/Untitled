import type Phaser from 'phaser';
import type { Npc } from '../entities/Npc';

const ART = {
  back: 'handcart-back', front: 'handcart-front', wheel: 'handcart-wheel', handle: 'handcart-handle',
  endFront: 'handcart-end-front', endBack: 'handcart-end-back',
} as const;

const URLS = import.meta.glob<string>('../assets/chapter6/linea-outing/handcart-*.webp', {
  eager: true, query: '?url', import: 'default',
});

/** 뒤판과 앞판 사이에 앉은 사람을 놓을 수 있도록 수레 부품을 따로 불러온다. */
export function preloadHandcart(scene: Phaser.Scene): void {
  for (const key of Object.values(ART)) {
    if (!scene.textures.exists(key)) scene.load.image(key, URLS[`../assets/chapter6/linea-outing/${key}.webp`]!);
  }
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
  private facing: 'right' | 'left' | 'down' | 'up' = 'right';

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.shadow = scene.add.ellipse(0, 0, 170, 46, 0x000000, 0.26);
    this.back = scene.add.image(0, 0, ART.back).setScale(SCALE).setName(ART.back).setOrigin(0.5, 1);
    this.handle = scene.add.image(0, 0, ART.handle).setScale(SCALE).setName(ART.handle);
    this.front = scene.add.image(0, 0, ART.front).setScale(SCALE).setName('handcart-near-panel').setOrigin(0.5, 1);
    this.wheel = scene.add.image(0, 0, ART.wheel).setScale(SCALE).setName(ART.wheel);
    this.place(x, y, 1, 0, 0);
  }

  /** (x, y)는 바닥에 닿은 가운데, (dx, dy)는 나아가는 방향, rolled는 굴러온 거리, lift는 덜컹하며 튀어 오른 높이 */
  place(x: number, y: number, dx: number, dy: number, rolled: number, lift = 0): void {
    const side = Math.abs(dx) >= Math.abs(dy);
    this.facing = side ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    const left = this.facing === 'left', face = left ? -1 : 1, top = y - lift;
    const nearPanel = side ? ART.front : this.facing === 'up' ? ART.endBack : ART.endFront;
    this.shadow.setPosition(x, y - 4).setDepth(y - 3);
    this.back.setPosition(x, top + BED_Y - 26).setScale(side ? SCALE : SCALE * .8)
      .setFlipX(left).setDepth(y - 2);
    this.front.setTexture(nearPanel).setPosition(x, side ? top + BED_Y + 6 : top + 2).setFlipX(left).setDepth(y + 1);
    this.wheel.setVisible(side).setPosition(x + 12 * face, top - WHEEL_RADIUS + 4).setRotation(rolled / WHEEL_RADIUS * face).setDepth(y + 2);
    this.handle.setVisible(side).setPosition(x - 96 * face, top - 50).setFlipX(left).setDepth(y + 1);
  }

  /** 발 기준 대신 수레의 바닥 기준을 써서 몸과 판이 같은 높이만큼 들린다. */
  seat(passenger: Npc, x: number, y: number, lift = 0, bracing = false): void {
    const direction = this.facing === 'right' ? '' : `-${this.facing}`;
    const action = `cart-seat${direction}${bracing ? '-brace' : ''}`;
    if (passenger.currentStoryAction !== action) passenger.setStoryAction(action);
    passenger.placeAt(x, y - lift);
    passenger.setDepth(y);
  }

  destroy(): void {
    for (const part of [this.back, this.front, this.wheel, this.handle, this.shadow]) part.destroy();
  }
}
