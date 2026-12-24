import type { Obstacle } from './obstacles.ts';

/**
 * 북쪽 유적의 돌벽 (외곽 회랑 world/northRuins.ts, 안쪽 성소 world/northSanctum.ts가 함께 쓴다).
 * 벽은 줄 하나로 적고, 두께와 걷지 못하는 넓이는 여기서 정한다. 그림은 world/stages/ruinsArt.ts.
 */

/** 벽 두께의 절반 */
export const WALL_HALF = 22;
/** 세로 벽 옆에 선 사람의 몸이 벽에 파묻히지 않게 두는 여유 */
export const WALL_SIDE_ROOM = 44;

export interface HorizontalWall { readonly y: number; readonly from: number; readonly to: number }
export interface VerticalWall { readonly x: number; readonly from: number; readonly to: number }

export const block = (x: number, y: number, rx: number, ry: number): Obstacle => ({ x, y, rx, ry, shape: 'rect' });
const across = ({ y, from, to }: HorizontalWall): Obstacle => block((from + to) / 2, y, (to - from) / 2 + WALL_HALF, WALL_HALF);
const along = ({ x, from, to }: VerticalWall): Obstacle => block(x, (from + to) / 2, WALL_HALF + WALL_SIDE_ROOM, (to - from) / 2 + WALL_HALF);

export const wallObstacles = (horizontal: readonly HorizontalWall[], vertical: readonly VerticalWall[]): Obstacle[] =>
  [...horizontal.map(across), ...vertical.map(along)];

/** 통로(gap)를 비운 가로벽 두 토막 */
export const wallWithGap = (y: number, from: number, to: number, gap: { readonly left: number; readonly right: number }): HorizontalWall[] =>
  [{ y, from, to: gap.left }, { y, from: gap.right, to }];
