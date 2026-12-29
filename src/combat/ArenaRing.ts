import type Phaser from 'phaser';
import { sceneTurns } from '../ui/sceneTurns';
import { bakeTexture } from '../world/bakedTexture';
import type { Arena } from './bossArena';
import { ringStrips, type RingBand } from './ringStrips';

/** 부드러운 안개는 절반 해상도로 굽고 두 배로 늘려 그린다 */
const BAKE = 0.5;
const PAD = 240;
const ROW = 56;
const DEPTH = -40;
/** 획의 가장자리가 옅게 번지는 몫 */
const FEATHER = 8;
type Pen = CanvasRenderingContext2D;

/** 고리의 색이 있는 범위 (반지름에 더하고 뺄 길이) */
const band = (rx: number, ry: number, inX: number, inY: number, outX: number, outY: number): RingBand => ({
  inRx: Math.max(0, rx - inX - FEATHER) * BAKE, inRy: Math.max(0, ry - inY - FEATHER) * BAKE,
  outRx: (rx + outX + FEATHER) * BAKE, outRy: (ry + outY + FEATHER) * BAKE,
});

/**
 * 보스전 결계의 바닥 고리: 겹겹이 두른 안개 띠, 천천히 도는 안개 구슬, 깜박이는 안쪽 선.
 * 그림은 한 번만, 한 프레임에 한 겹씩 굽고 매 프레임에는 크기·회전·투명도만 바꾼다. 세 겹 모두 화면보다 크고 가운데가 비어 있어서
 * 색이 있는 띠만 잘라 그린다(ringStrips.ts). 통째로 그리면 투명한 가운데까지 화면을 세 번 더 칠해 휴대폰이 버벅였다.
 */
export class ArenaRing {
  private readonly scene: Phaser.Scene;
  private size = '';
  private group?: Phaser.GameObjects.Container;
  private wisps?: Phaser.GameObjects.Container;
  private inner?: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) { this.scene = scene; }

  /** 이 크기의 고리를 미리 구워 둔다. 큰 그림 세 장이라 한꺼번에 구우면 보스 경고가 뜨는 순간 화면이 멈춘다. */
  prepare(arena: Arena): void {
    const size = `${Math.round(arena.rx)}x${Math.round(arena.ry)}`;
    if (size !== this.size) {
      this.size = size;
      this.group?.destroy();
      this.build(arena, size);
    }
  }

  /** 이 결계에 맞춘 고리를 제자리에 놓는다. 아직 덜 구운 겹은 다음 프레임들에 하나씩 나타난다. */
  show(arena: Arena): void {
    this.prepare(arena);
    this.group?.setPosition(arena.x, arena.y).setVisible(true);
  }

  draw(arena: Arena, time: number, scale: number, alpha: number): void {
    const group = this.group;
    if (group) {
      if (group.x !== arena.x || group.y !== arena.y) group.setPosition(arena.x, arena.y);
      if (group.scaleX !== scale || group.scaleY !== scale) group.setScale(scale);
      if (group.alpha !== alpha) group.setAlpha(alpha);
      if (!group.visible) group.setVisible(true);
    }
    this.wisps?.setRotation(time / 8000);
    this.inner?.setAlpha(0.72 + 0.28 * Math.sin(time / 180));
  }

  hide(): void { this.group?.setVisible(false); }

  private build({ rx, ry }: Arena, size: string): void {
    const { scene } = this, w = Math.ceil((rx + PAD) * 2 * BAKE), h = Math.ceil((ry + PAD * 1.3) * 2 * BAKE);
    const group = this.group = scene.add.container(0, 0).setDepth(DEPTH).setName('arena-ring').setVisible(false);
    // 안개 구슬은 둥근 궤도에 구워 두고, 납작하게 누른 틀 안에서 돌려 타원을 따라 돌게 한다.
    const flattened = scene.add.container(0, 0).setScale(1, ry / Math.max(1, rx));
    const wide = Math.ceil((rx + 60) * 2 * BAKE);
    this.wisps = this.inner = undefined;
    sceneTurns(scene).put('arena-ring', () => {
      group.add(this.layer(`boss-arena-base-${size}`, w, h, band(rx, ry, 8, 14, 122, 78), pen => paintBands(pen, w / 2, h / 2, rx * BAKE, ry * BAKE)));
      return true;
    }, () => {
      this.wisps = this.layer(`boss-arena-wisp-${size}`, wide, wide, band(rx, rx, 12, 12, 58, 58), pen => paintWisps(pen, wide / 2, rx));
      group.add(flattened.add(this.wisps));
      return true;
    }, () => {
      this.inner = this.layer(`boss-arena-inner-${size}`, w, h, band(rx, ry, 9, 6, 0, 0), pen => paintInner(pen, w / 2, h / 2, rx * BAKE, ry * BAKE));
      group.add(this.inner);
      return true;
    });
  }

  /** 한 겹을 구워 색이 있는 띠들로 놓는다 */
  private layer(key: string, w: number, h: number, colored: RingBand, paint: (pen: Pen) => void): Phaser.GameObjects.Container {
    const { scene } = this, { textures } = scene;
    const texture = bakeTexture(textures, key, w, h, paint);
    return scene.add.container(0, 0, ringStrips(w, h, colored, ROW).map(({ x, y, width, height }, i) => {
      const frame = `strip-${i}`;
      if (!texture.has(frame)) texture.add(frame, 0, x, y, width, height);
      return scene.add.image((x - w / 2) / BAKE, (y - h / 2) / BAKE, key, frame).setOrigin(0).setScale(1 / BAKE);
    }));
  }
}

const ring = (pen: Pen, cx: number, cy: number, rx: number, ry: number, width: number, color: string): void => {
  pen.strokeStyle = color;
  pen.lineWidth = width * BAKE;
  pen.beginPath();
  pen.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  pen.stroke();
};

/** 짙은 보라·자홍빛 안개 여섯 띠와 선명한 경계선 */
function paintBands(pen: Pen, cx: number, cy: number, rx: number, ry: number): void {
  for (let i = 0; i < 6; i++) {
    const grow = (28 + i * 34) * BAKE, alpha = (0.46 - i * 0.06).toFixed(3);
    ring(pen, cx, cy, rx + grow * 0.5, ry + grow * 0.28, 42, i % 2 ? `rgba(75, 18, 72, ${alpha})` : `rgba(42, 11, 58, ${alpha})`);
  }
  ring(pen, cx, cy, rx + 3 * BAKE, ry + 1.5 * BAKE, 12, 'rgba(36, 6, 51, 0.70)');
  ring(pen, cx, cy, rx, ry, 7, 'rgba(217, 102, 255, 0.92)');
}

/** 고리 안쪽의 밝은 실선 */
function paintInner(pen: Pen, cx: number, cy: number, rx: number, ry: number): void {
  ring(pen, cx, cy, Math.max(4, rx - 7 * BAKE), Math.max(4, ry - 4 * BAKE), 2.5, 'rgba(255, 230, 255, 0.78)');
}

/** 고리를 따라 도는 안개 구슬 48개 */
function paintWisps(pen: Pen, center: number, rx: number): void {
  const count = 48;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, wobble = Math.sin(i * 1.7), dist = (rx + 14 + 8 * wobble) * BAKE, alpha = (0.48 + 0.16 * wobble).toFixed(3);
    pen.fillStyle = i % 3 === 0 ? `rgba(169, 56, 152, ${alpha})` : `rgba(111, 38, 156, ${alpha})`;
    pen.beginPath();
    pen.arc(center + Math.cos(a) * dist, center + Math.sin(a) * dist, (27 + 9 * wobble) * BAKE, 0, Math.PI * 2);
    pen.fill();
  }
}
