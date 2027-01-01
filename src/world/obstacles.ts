export interface Obstacle {
  x: number;
  y: number;
  rx: number;
  ry: number;
  shape?: 'ellipse' | 'rect';
}

/** Obstacles describe the ground footprint, leaving canopies and roofs free to overlap figures. */
export function insideObstacle(obstacle: Obstacle, x: number, y: number): boolean {
  if (obstacle.shape === 'rect') {
    return Math.abs(x - obstacle.x) < obstacle.rx && Math.abs(y - obstacle.y) < obstacle.ry;
  }
  const nx = (x - obstacle.x) / obstacle.rx, ny = (y - obstacle.y) / obstacle.ry;
  return nx * nx + ny * ny < 1;
}

/** 막힌 자리에서 나갈 때 한 바퀴씩 넓혀 살피는 간격과, 한 바퀴에 짚는 방향 수 */
const CLEAR_STEP = 6, CLEAR_TURNS = 16;

/**
 * at에서 가장 가까운 빈자리. 이미 비었으면 at 그대로, reach 안에 없으면 undefined.
 * 놀이 도중 솟은 물건이 사람을 덮었을 때 밖으로 내보내는 데 쓴다.
 */
export function nearestClear(
  clear: (x: number, y: number) => boolean, at: { readonly x: number; readonly y: number }, reach = 240,
): { x: number; y: number } | undefined {
  if (clear(at.x, at.y)) return { x: at.x, y: at.y };
  for (let r = CLEAR_STEP; r <= reach; r += CLEAR_STEP) {
    for (let i = 0; i < CLEAR_TURNS; i++) {
      const turn = i * Math.PI * 2 / CLEAR_TURNS, x = at.x + Math.cos(turn) * r, y = at.y + Math.sin(turn) * r;
      if (clear(x, y)) return { x, y };
    }
  }
  return undefined;
}
