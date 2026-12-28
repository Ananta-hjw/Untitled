/**
 * 네모난 그림에서 둥근 조각만 보여 주는 삼각형 띠 (Phaser 없음, tools/disc-strip.test.mjs).
 * 가면(마스크)이나 다시 그린 캔버스 없이 미니맵의 둥근 땅을 그린다: 원을 가로줄로 나눠 줄마다 왼쪽과 오른쪽 점을 둔다.
 */

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * 원점이 가운데인 반지름 radius의 원과 그림이 놓인 자리 art가 겹치는 부분을 채운다.
 * vertices와 uv는 줄마다 네 칸(왼쪽 x, y, 오른쪽 x, y)이고, 그림 좌표 frame을 고르게 이어 준다.
 */
export function discStrip(vertices: Float32Array, uv: Float32Array, radius: number, art: Box, frame: Box): void {
  const rows = vertices.length / 4, across = (frame.right - frame.left) / (art.right - art.left), down = (frame.bottom - frame.top) / (art.bottom - art.top);
  const clamp = (value: number, from: number, to: number): number => Math.max(from, Math.min(to, value));
  for (let row = 0; row < rows; row++) {
    // 각도로 고르게 나눠 위아래 끝도 둥글게 한다.
    const y = clamp(-radius * Math.cos(Math.PI * row / (rows - 1)), art.top, art.bottom), half = Math.sqrt(Math.max(0, radius * radius - y * y));
    const left = clamp(-half, art.left, art.right), right = clamp(half, art.left, art.right), i = row * 4, v = frame.top + (y - art.top) * down;
    vertices[i] = left;
    vertices[i + 1] = y;
    vertices[i + 2] = right;
    vertices[i + 3] = y;
    uv[i] = frame.left + (left - art.left) * across;
    uv[i + 1] = v;
    uv[i + 2] = frame.left + (right - art.left) * across;
    uv[i + 3] = v;
  }
}
