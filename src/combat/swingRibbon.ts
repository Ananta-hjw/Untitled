/**
 * 칼 궤적(기울어진 타원 호를 따라가는 리본)의 점 계산 (Phaser 없음, tools/swing-ribbon.test.mjs).
 * 휘두르는 동안 매 프레임 수백 점을 찍으므로, 점마다 객체를 만들지 않고 숫자만 다룬다(가비지가 쌓이면 멈칫한다).
 */

/** 호의 자리: 각도는 start에서 frac × sweep만큼 나아가고, 세로를 ySquash로 누른 뒤 (cos, sin)만큼 기울인다. */
export interface SwingArc {
  cx: number;
  cy: number;
  radius: number;
  ySquash: number;
  start: number;
  sweep: number;
  cos: number;
  sin: number;
}

/** 리본의 폭: 양 끝에서 뾰족하고 선두 쪽 배가 부르다. */
export interface RibbonTaper {
  /** 양 끝이 좁아지는 정도 */
  end: number;
  /** 배가 선두로 쏠리는 정도 */
  belly: number;
  /** 안쪽 가장자리가 이보다 가운데로 들어오지 않는다(px) */
  minRadius: number;
  /** 호 전체의 마디 수와 짧은 구간의 최소 마디 수 */
  segments: number;
  minSegments: number;
}

// 마디는 화면에서 12~20px마다 하나다. 곧은 선분과 진짜 호의 차이가 반 픽셀도 안 되어, 더 촘촘히 나눠도 계산만 늘어난다.
export const SWING_TAPER: RibbonTaper = { end: 0.94, belly: 1.15, minRadius: 16, segments: 30, minSegments: 10 };
export const SPIN_TAPER: RibbonTaper = { end: 0.92, belly: 1.1, minRadius: 20, segments: 48, minSegments: 12 };

/** Phaser의 Graphics 가운데 리본을 칠하는 데 필요한 것 */
export interface RibbonPath {
  beginPath(): unknown;
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  closePath(): unknown;
  fillPath(): unknown;
}

interface Point { x: number; y: number }

/** 호 위의 한 점을 out에 적어 돌려준다. */
export function arcPoint(arc: SwingArc, frac: number, r: number, out: Point): Point {
  const a = arc.start + arc.sweep * frac;
  const lx = Math.cos(a) * r, ly = Math.sin(a) * r * arc.ySquash;
  out.x = arc.cx + lx * arc.cos - ly * arc.sin;
  out.y = arc.cy + lx * arc.sin + ly * arc.cos;
  return out;
}

/** 안쪽 가장자리의 점(x, y가 번갈아 놓인다). 부를 때마다 다시 쓴다. */
const inner: number[] = [];
const point: Point = { x: 0, y: 0 };

/**
 * 호의 tail~head에서 fromLocal(0~1) 뒤쪽을 리본으로 칠한다. 바깥선은 radius + offset, 폭은 가장 넓은 곳이 maxWidth다.
 * bellyBias는 선두 쪽 배가 차지하는 비율. 색과 투명도는 부르는 쪽이 미리 정해 둔다.
 */
export function fillRibbon(
  path: RibbonPath, arc: SwingArc, taper: RibbonTaper,
  tail: number, head: number, fromLocal: number,
  maxWidth: number, offset: number, bellyBias: number,
): void {
  const from = tail + (head - tail) * fromLocal;
  const count = Math.max(taper.minSegments, Math.round(taper.segments * (1 - fromLocal)));
  const outerR = arc.radius + offset;
  path.beginPath();
  for (let i = 0; i <= count; i++) {
    const sub = i / count;
    const local = fromLocal + (1 - fromLocal) * sub;
    const frac = from + (head - from) * sub;
    const width = maxWidth * Math.pow(Math.sin(Math.PI * sub), taper.end)
      * ((1 - bellyBias) + bellyBias * Math.pow(Math.sin(Math.PI * 0.5 * local), taper.belly));
    arcPoint(arc, frac, Math.max(taper.minRadius, outerR - width), point);
    inner[i * 2] = point.x;
    inner[i * 2 + 1] = point.y;
    arcPoint(arc, frac, outerR, point);
    if (i === 0) path.moveTo(point.x, point.y);
    else path.lineTo(point.x, point.y);
  }
  for (let i = count; i >= 0; i--) path.lineTo(inner[i * 2], inner[i * 2 + 1]);
  path.closePath();
  path.fillPath();
}
