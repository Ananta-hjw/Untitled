import type Phaser from 'phaser';
import { ribbonRope } from './bandRope';
import { ringRibbon } from './ringRibbon';

/** 고리 그림의 빈 안쪽과 색이 있는 바깥쪽 (그림 반너비·반높이의 비율) */
export interface RingShape {
  readonly inner: number;
  readonly outer: number;
}

/**
 * 크기와 프레임이 바뀌는 고리 그림 하나. 이미지로 늘여 놓은 것과 똑같이 보이지만 색이 있는 띠만 칠한다.
 * 화면만큼 커지는 고리를 이미지로 놓으면 투명한 가운데까지 화면을 통째로 한 번 더 칠한다.
 */
export class RingArt<F extends string = '__BASE'> {
  readonly rope: Phaser.GameObjects.Rope;
  private readonly shapes: Readonly<Record<F, RingShape>>;
  private frame?: Phaser.Textures.Frame;

  constructor(scene: Phaser.Scene, key: string, shapes: Readonly<Record<F, RingShape>>) {
    this.shapes = shapes;
    this.rope = ribbonRope(scene, key).setVisible(false);
  }

  show(name: F, x: number, y: number, width: number, height: number, alpha: number): void {
    const { rope } = this, frame = this.cut(name);
    rope.setPosition(x, y).setScale(width / frame.width, height / frame.height).setAlpha(alpha);
    if (!rope.visible) rope.setVisible(true);
  }

  hide(): void { if (this.rope.visible) this.rope.setVisible(false); }

  destroy(): void { this.rope.destroy(); }

  /** 이 프레임의 띠 모양으로 자른다 (프레임이 바뀔 때만) */
  private cut(name: F): Phaser.Textures.Frame {
    if (this.frame?.name === name) return this.frame;
    const { rope } = this, frame = this.frame = rope.texture.get(name), { inner, outer } = this.shapes[name];
    const rx = frame.width / 2, ry = frame.height / 2;
    ringRibbon(rope.vertices, rope.uv, frame.width, frame.height,
      { inRx: rx * inner, inRy: ry * inner, outRx: rx * outer, outRy: ry * outer }, 1, frame);
    return frame;
  }
}
