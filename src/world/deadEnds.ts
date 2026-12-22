import type { MapId, Rect } from './maps.ts';

/**
 * 맵 가장자리에서 끊기는 길의 끝(막다른 길). 그림으로는 길이 이어져 보이지만 출구가 없는 곳이라,
 * 발이 이 영역에 들어서면 시온의 독백 한 줄을 알림으로 띄운다(world/stages/deadEnds.ts).
 * 걷는 범위가 이미 막고 있으니 밀어내지는 않는다. 영역은 출구와 겹치지 않는다(tools/dead-ends.test.mjs).
 */
export interface DeadEnd {
  readonly map: MapId;
  readonly zone: Rect;
  readonly text: string;
}

export const DEAD_ENDS: readonly DeadEnd[] = [
  // 1장 남쪽 들판: 서쪽 들길, 남쪽 길, 동쪽 개울 위 나무다리
  { map: 'south-field', zone: { left: 89, top: 600, right: 280, bottom: 880 },
    text: '서쪽 들길은 덤불 속으로 사라진다 · 이쪽으로는 더 갈 데가 없다' },
  { map: 'south-field', zone: { left: 1200, top: 2050, right: 1700, bottom: 2224 },
    text: '남쪽 길은 끝없는 풀밭으로 흩어진다 · 마을에서 너무 멀어지지 말자' },
  { map: 'south-field', zone: { left: 3100, top: 880, right: 3263, bottom: 1070 },
    text: '다리 건너편은 가시덤불이 빽빽하다 · 지나갈 길이 없다' },
  // 1장 서쪽 숲: 남쪽으로 빠지는 숲길
  { map: 'west-forest', zone: { left: 2250, top: 2100, right: 2650, bottom: 2236 },
    text: '숲길이 쓰러진 나무들에 막혀 있다 · 돌아가자' },
  // 2장 물안개 나루: 남쪽 흙길 (갈대 늪은 남서쪽 길로 간다)
  { map: 'ferry-village', zone: { left: 1950, top: 2960, right: 2350, bottom: 3100 },
    text: '남쪽 길은 물에 잠긴 논에서 끊겼다 · 갈대 늪은 남서쪽 길로 가야 한다' },
  // 4장 하얀 샘 갈림길: 북동쪽 길
  { map: 'white-spring-fork', zone: { left: 3000, top: 80, right: 3432, bottom: 360 },
    text: '북동쪽 길은 행렬이 큰 도시로 가는 길이다 · 하얀 샘은 남동쪽이다' },
];

/** 이 자리가 막다른 길이면 그 독백 */
export function deadEndAt(map: MapId, x: number, y: number): DeadEnd | undefined {
  return DEAD_ENDS.find(end => end.map === map && x >= end.zone.left && x <= end.zone.right && y >= end.zone.top && y <= end.zone.bottom);
}

/**
 * 독백을 언제 띄울지: 영역에 새로 들어설 때 한 번. 나갔다가 다시 들어오면 또 띄운다.
 * 맵에 들어설 때 이미 영역 안에 서 있었다면(되살아나기 등) 한 번 나갈 때까지 띄우지 않는다.
 */
export class DeadEndWatch {
  private inside: DeadEnd | undefined;
  private started = false;

  private readonly map: MapId;

  constructor(map: MapId) {
    this.map = map;
  }

  step(x: number, y: number): string | undefined {
    const here = deadEndAt(this.map, x, y);
    const entered = this.started && here !== undefined && here !== this.inside;
    this.started = true;
    this.inside = here;
    return entered ? here.text : undefined;
  }
}
