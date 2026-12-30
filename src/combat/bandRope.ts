import type Phaser from 'phaser';
import { RING_SEGMENTS, ringRibbon, type RingBand } from './ringRibbon';

/** 고리를 담을 빈 띠. 점은 ringRibbon이 채운다. */
export function ribbonRope(scene: Phaser.Scene, key: string): Phaser.GameObjects.Rope {
  const rope = scene.add.rope(0, 0, key, undefined, Array.from({ length: RING_SEGMENTS + 1 }, (_, x) => ({ x, y: 0 })));
  // 좌표를 직접 넣으니 Rope가 자기 점으로 다시 계산하지 않게 한다.
  rope.dirty = false;
  return rope;
}

/** 가운데가 빈 큰 고리 그림을 색이 있는 띠만 화면에 놓는다. 그림은 1/scale 크기로 구워 두고 scale배로 늘린다. */
export function bandRope(scene: Phaser.Scene, key: string, band: RingBand, scale: number): Phaser.GameObjects.Rope {
  const rope = ribbonRope(scene, key), { frame } = rope;
  ringRibbon(rope.vertices, rope.uv, frame.width, frame.height, band, scale, frame);
  return rope;
}
