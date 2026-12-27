/**
 * 가운데가 빈 고리 그림을 가로 띠로 잘라 색이 있는 부분만 그리게 한다 (Phaser 없음, tools/ring-strips.test.mjs).
 *
 * 화면을 덮는 투명한 그림도 칠하는 값은 불투명한 그림과 같다. 보스전 결계는 그런 그림이 세 겹이라
 * 통째로 그리면 화면을 세 번 더 칠하는 셈이었다. 띠로 자르면 빈 가운데와 귀퉁이를 건너뛴다.
 */

/** 고리의 색이 있는 범위: 안쪽 타원과 바깥 타원의 반지름 */
export interface RingBand {
  readonly inRx: number;
  readonly inRy: number;
  readonly outRx: number;
  readonly outRy: number;
}

export interface RingStrip {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 중심에서 세로로 dy만큼 떨어진 높이에서 타원의 가로 반폭 (타원 밖이면 0) */
const halfWidth = (rx: number, ry: number, dy: number): number => {
  const t = ry > 0 ? dy / ry : 1;
  return t >= 1 ? 0 : rx * Math.sqrt(1 - t * t);
};

/** width×height 그림 한가운데의 고리를 rowHeight 높이의 줄로 자른 직사각형들 (정수 좌표, 서로 겹치지 않는다) */
export function ringStrips(width: number, height: number, band: RingBand, rowHeight: number): RingStrip[] {
  const cx = width / 2, cy = height / 2, strips: RingStrip[] = [];
  const put = (from: number, to: number, y: number, h: number): void => {
    const x = Math.max(0, Math.floor(from)), right = Math.min(width, Math.ceil(to));
    if (right > x) strips.push({ x, y, width: right - x, height: h });
  };
  for (let y = 0; y < height; y += rowHeight) {
    const h = Math.min(rowHeight, height - y), top = y - cy, bottom = y + h - cy;
    const near = top < 0 && bottom > 0 ? 0 : Math.min(Math.abs(top), Math.abs(bottom)), far = Math.max(Math.abs(top), Math.abs(bottom));
    const out = halfWidth(band.outRx, band.outRy, near), hole = halfWidth(band.inRx, band.inRy, far);
    if (out <= 0) continue;
    // 빈 가운데가 1픽셀도 안 남으면 하나로 잇는다.
    if (Math.floor(cx + hole) <= Math.ceil(cx - hole)) put(cx - out, cx + out, y, h);
    else {
      put(cx - out, cx - hole, y, h);
      put(cx + hole, cx + out, y, h);
    }
  }
  return strips;
}
