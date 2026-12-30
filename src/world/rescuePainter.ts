/** 해받이 마을을 구하는 날의 무대(world/stages/sunlitRescue.ts)가 「지붕 위의 떼」(encounters/RoofSwarm.ts)에 내주는 것. 타입만 담는다. */
import type { Point } from './maps.ts';

/** 카이렌이 짚은 자리: 셈이 찬 몫(0~1)과, 무게로 눌러 두는 중인지 */
export interface SwarmMark { readonly at: Point; readonly share: number; readonly held: boolean }

export interface RescuePainter {
  /** 짚은 자리를 그린다. 없으면 지운다 */
  swarmMark(mark: SwarmMark | undefined): void;
  /** 카이렌의 무게가 ms 동안 그 자리를 누른다 */
  press(at: Point, now: number, ms: number): void;
}
