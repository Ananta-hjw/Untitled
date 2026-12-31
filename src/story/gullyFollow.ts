import { CLIMB_FROM, GULLY_ENTRY, SHELTERS } from '../world/dryGully.ts';
import type { Point } from '../world/maps.ts';
import type { SneakPoint } from '../world/stealth.ts';

/**
 * 「따라 걷기」 (16장 메인 3, docs/story-part4.md). 골을 거슬러 가는 검은 떼를 바위 그늘에서 그늘로 따라간다.
 * 맨 뒤에 선 놈이 멈칫한 뒤 돌아본다(world/stealth.ts의 Sneaker). 들켜도 떼는 덤비지 않고, 마지막 그늘에서 다시 한다.
 */
export const FOLLOW = {
  /** 돌아보는 놈의 눈이 닿는 거리: 멀리 떨어져 있는 것만으로는 숨지 못한다 */
  sight: 760,
  /** 그늘에 들었다고 치는 거리 */
  shadeRadius: 95,
  /** 앞서 가는 놈들: 맨 뒤에 선 놈보다 얼마나 앞에, 길에서 얼마나 비껴 걷는지 */
  herd: [
    { ahead: 95, aside: -46 }, { ahead: 130, aside: 44 }, { ahead: 215, aside: -30 }, { ahead: 260, aside: 48 }, { ahead: 345, aside: 4 },
  ],
} as const;

/** 맨 뒤에 선 놈이 걷는 길. 돌아보는 자리가 그늘 하나씩과 짝이다 */
export const FOLLOW_PATH: readonly SneakPoint[] = [
  { x: 1060, y: 2640 },
  { x: 1140, y: 2400, looks: ['down-left', 'down'] },
  { x: 1080, y: 2120, looks: ['down', 'down-left'] },
  { x: 960, y: 1800, looks: ['down-right', 'down'] },
  { x: 900, y: 1540, looks: ['down', 'down-right'] },
  { x: 800, y: 1400, looks: ['down-right', 'down'] },
  { ...CLIMB_FROM },
];

/** 들킨 뒤 다시 설 자리. shelter는 마지막으로 든 그늘의 차례(1부터), 아직 없으면 0 */
export const retryPoint = (shelter: number): Point => shelter === 0 ? GULLY_ENTRY : SHELTERS[shelter - 1]!.shade;
/** 그 자리에서 다시 할 때 떼가 걷는 길 */
export const followPathFrom = (shelter: number): readonly SneakPoint[] => FOLLOW_PATH.slice(shelter).map((p, i) => i === 0 ? { x: p.x, y: p.y } : p);

/** 그 자리가 몇 번째 그늘인지 (1부터, 그늘이 아니면 0) */
export const shelterAt = ({ x, y }: Point): number => SHELTERS.findIndex(s => Math.hypot(s.shade.x - x, s.shade.y - y) <= FOLLOW.shadeRadius) + 1;

/** 길 위의 자리에서 distance만큼 앞선 곳. 길 끝을 지나면 끝에 머문다 */
export function aheadOnPath(path: readonly Point[], from: Point, toward: number, distance: number): { readonly at: Point; readonly dir: Point } {
  let at = { x: from.x, y: from.y }, left = distance, dir = { x: 0, y: -1 };
  for (let i = toward; i < path.length; i++) {
    const next = path[i]!, dx = next.x - at.x, dy = next.y - at.y, length = Math.hypot(dx, dy);
    if (length < 1) continue;
    dir = { x: dx / length, y: dy / length };
    if (left <= length) return { at: { x: at.x + dir.x * left, y: at.y + dir.y * left }, dir };
    left -= length;
    at = { x: next.x, y: next.y };
  }
  return { at, dir };
}
