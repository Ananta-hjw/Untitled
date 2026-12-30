/**
 * 가운데가 빈 고리 그림에서 색이 있는 띠만 고리 모양 그대로 잘라 보여 주는 삼각형 띠 (Phaser 없음, tools/ring-ribbon.test.mjs).
 *
 * 화면을 덮는 투명한 그림도 칠하는 값은 불투명한 그림과 같다. 보스전 결계는 그런 그림이 세 겹이라 통째로 그리면 화면을 세 번
 * 더 칠하고, 가로줄로 잘라 그려도 귀퉁이가 남아 바닥 그림 한 장만큼 더 칠했다. 고리를 따라 자르면 빈 곳을 칠하지 않는다.
 */

/** 고리의 색이 있는 범위: 안쪽 타원과 바깥 타원의 반지름 */
export interface RingBand {
  readonly inRx: number;
  readonly inRy: number;
  readonly outRx: number;
  readonly outRy: number;
}

/** 그림이 텍스처에서 차지하는 자리 (0~1) */
export interface RingFrame {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

/** 고리를 나누는 마디 수. 마디마다 안쪽과 바깥쪽 점이 하나씩이고, 끝은 처음과 이어진다. */
export const RING_SEGMENTS = 48;

/**
 * width×height 그림 한가운데의 고리를 채운다. 점은 그림 가운데를 원점으로 scale배 늘린 자리다.
 * vertices와 uv는 마디마다 네 칸(안쪽 x, y, 바깥 x, y)이고, 처음 마디로 돌아와 닫히므로 (마디 수 + 1)×4칸이다.
 */
export function ringRibbon(vertices: Float32Array, uv: Float32Array, width: number, height: number, band: RingBand, scale: number, frame: RingFrame): void {
  const segments = vertices.length / 4 - 1;
  // 바깥 변은 곧은 선이라 타원을 파고든다. 그만큼 넓혀 색이 있는 곳을 깎지 않는다. 안쪽 변은 빈 가운데로 파고드므로 그대로 둔다.
  const spread = 1 / Math.cos(Math.PI / segments);
  const put = (at: number, x: number, y: number): void => {
    vertices[at] = x * scale;
    vertices[at + 1] = y * scale;
    uv[at] = frame.u0 + (x / width + 0.5) * (frame.u1 - frame.u0);
    uv[at + 1] = frame.v0 + (y / height + 0.5) * (frame.v1 - frame.v0);
  };
  const halfWidth = width / 2, halfHeight = height / 2;
  for (let i = 0; i <= segments; i++) {
    const angle = i % segments / segments * Math.PI * 2, cos = Math.cos(angle), sin = Math.sin(angle);
    put(i * 4, band.inRx * cos, band.inRy * sin);
    // 그림 밖으로는 나가지 않는다.
    const x = band.outRx * spread * cos, y = band.outRy * spread * sin;
    put(i * 4 + 2, Math.max(-halfWidth, Math.min(halfWidth, x)), Math.max(-halfHeight, Math.min(halfHeight, y)));
  }
}
