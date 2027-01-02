import { insideObstacle, type Obstacle } from './obstacles.ts';
import { insidePolygon } from './southFieldLayout.ts';
export type { Obstacle } from './obstacles.ts';

export interface WalkVector2 {
  x: number;
  y: number;
  set(x: number, y: number): this;
}

export interface WalkBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly centerX: number;
  readonly centerY: number;
}

function computeBounds(points: readonly number[]): WalkBounds {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = points[i];
    const y = points[i + 1];
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) { left = 0; right = 0; top = 0; bottom = 0; }
  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
    left,
    right,
    top,
    bottom,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

/**
 * 걸어다닐 수 있는 바닥 영역 (Phaser 없음 — Node 단위 테스트 가능).
 * 한 장짜리 배경 그림 위에 다각형으로 "밟을 수 있는 곳"을 지정하고,
 * 건물의 벽은 사각형, 나무줄기·바위 등은 타원 장애물로 막는다.
 */
export class WalkArea {
  readonly polygon: readonly number[];
  readonly obstacles: Obstacle[];
  private readonly cachedBounds: WalkBounds;
  private revision = 0;

  constructor(points: number[], obstacles: Obstacle[] = []) {
    this.polygon = points;
    this.obstacles = obstacles;
    this.cachedBounds = computeBounds(points);
  }

  /** 장애물 목록에 항목을 더하고 캐시된 부분 목록(결계 등)을 갱신한다. */
  addObstacles(items: readonly Obstacle[]): void {
    this.obstacles.push(...items);
    this.revision++;
  }

  /** 장애물 목록 전체를 교체하고 캐시된 부분 목록(결계 등)을 갱신한다. */
  setObstacles(items: readonly Obstacle[]): void {
    this.obstacles.splice(0, this.obstacles.length, ...items);
    this.revision++;
  }

  contains(x: number, y: number): boolean {
    if (!insidePolygon(this.polygon, x, y)) return false;
    for (const o of this.obstacles) {
      if (insideObstacle(o, x, y)) return false;
    }
    return true;
  }

  /**
   * (x, y)에서 (dx, dy)만큼 이동을 시도한다.
   * 막히면 가로/세로 한 축만이라도 움직여서 벽을 따라 미끄러지게 하고,
   * 그것도 안 되면 이동량을 줄여서 벽에 닿는 곳까지만 간다.
   */
  move<V extends WalkVector2>(x: number, y: number, dx: number, dy: number, out: V): V {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 12));
    for (let i = 0; i < steps; i++) {
      this.moveStep(x, y, dx / steps, dy / steps, out);
      x = out.x;
      y = out.y;
    }
    return out;
  }

  private moveStep<V extends WalkVector2>(x: number, y: number, dx: number, dy: number, out: V): V {
    if (this.contains(x + dx, y + dy)) return out.set(x + dx, y + dy);
    if (dx !== 0 && this.contains(x + dx, y)) return out.set(x + dx, y);
    if (dy !== 0 && this.contains(x, y + dy)) return out.set(x, y + dy);

    // 한 걸음이 클 때(회피, 낮은 프레임) 벽 앞에서 멀찍이 멈추지 않도록 갈 수 있는 만큼은 간다.
    let reach = 0;
    let blocked = 1;
    for (let i = 0; i < 4; i++) {
      const middle = (reach + blocked) / 2;
      if (this.contains(x + dx * middle, y + dy * middle)) reach = middle;
      else blocked = middle;
    }
    return out.set(x + dx * reach, y + dy * reach);
  }

  /** 두 지점 사이를 일정 간격으로 짚어 보아 막힌 곳이 없는지 확인한다. */
  hasClearPath(fromX: number, fromY: number, toX: number, toY: number, spacing = 20): boolean {
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(1, Math.ceil(distance / spacing));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (!this.contains(fromX + (toX - fromX) * t, fromY + (toY - fromY) * t)) return false;
    }
    return true;
  }

  /**
   * 이 영역 가운데 fence 안만 걸을 수 있는 영역 (보스전 결계). 원래 영역은 그대로 두고,
   * move·hasClearPath·randomPoint가 모두 새 contains를 따르도록 이 객체를 원형으로 삼는다.
   * bounds를 넘기면 그 경계와 겹치는 장애물만 추려 검사해 넓은 던전에서의 매 프레임 충돌 검사 비용을 줄인다.
   */
  fenced(fence: (x: number, y: number) => boolean, bounds?: { left: number; top: number; right: number; bottom: number }): WalkArea {
    const base = this;
    const area: WalkArea = Object.create(base);
    area.addObstacles = (items: readonly Obstacle[]) => base.addObstacles(items);
    area.setObstacles = (items: readonly Obstacle[]) => base.setObstacles(items);
    if (!bounds) {
      area.contains = (x: number, y: number) => fence(x, y) && base.contains(x, y);
      return area;
    }
    let cachedRevision = -1;
    let local: Obstacle[] = [];
    const syncLocal = () => {
      cachedRevision = base.revision;
      local = base.obstacles.filter(o =>
        o.x + o.rx >= bounds.left && o.x - o.rx <= bounds.right
        && o.y + o.ry >= bounds.top && o.y - o.ry <= bounds.bottom);
    };
    area.contains = (x: number, y: number) => {
      if (!fence(x, y) || !insidePolygon(base.polygon, x, y)) return false;
      if (cachedRevision !== base.revision) syncLocal();
      for (let i = 0; i < local.length; i++) {
        if (insideObstacle(local[i]!, x, y)) return false;
      }
      return true;
    };
    return area;
  }

  /** 걸을 수 있는 영역을 감싸는 사각형 */
  get bounds(): WalkBounds {
    return this.cachedBounds;
  }

  randomPoint<V extends WalkVector2>(out: V): V {
    const bounds = this.cachedBounds;
    for (let i = 0; i < 40; i++) {
      const x = bounds.left + Math.random() * (bounds.right - bounds.left);
      const y = bounds.top + Math.random() * (bounds.bottom - bounds.top);
      if (this.contains(x, y)) return out.set(x, y);
    }
    return out.set(bounds.centerX, bounds.bottom - 20);
  }
}
