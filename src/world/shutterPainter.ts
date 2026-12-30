/** 해받이 마을의 무대(world/stages/sunlitVillage.ts)가 「덧문이 열리는 동안」(encounters/ShutterWatch.ts)에 내주는 것. 타입만 담는다. */
import type { Point } from './maps.ts';

export const CLIMBER_DESCENT_MS = 420;

export interface ShutterView {
  /** 덧문이 열려 불빛이 벽 밑으로 뻗는지 */
  readonly open: boolean;
  /** 덧문이 다음에 움직일 때까지 남은 몫 (1에서 0으로) */
  readonly left: number;
  /** 보내는 낱말의 불빛 차례(길면 true)와 그중 보낸 수 */
  readonly beats: readonly boolean[];
  readonly sent: number;
  /** 벽타기가 등불을 긁어 흔들리기 직전인 정도 (0~1) */
  readonly danger: number;
}
export interface ShutterPainter {
  /** 싸우는 동안의 덧문을 그린다. 끝나면 undefined */
  shutter(view: ShutterView | undefined): void;
  /** 15장 보스전: 요른과 이리스가 멀리서 끈을 당겨 등불을 켜고 끈다 */
  beacon(lit: boolean): void;
  climberMotion?(kind: 'descent' | 'recoil', at: Point, now: number): void;
  clearClimberDescents?(): void;
}
