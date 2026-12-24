// 석주 파수꾼과의 싸움(scenes/game/encounters/PillarWarden.ts)이 안쪽 성소의 연출에 맡기는 그림의 약속. 타입만 담는다.
import type { Point } from './maps.ts';

export interface SanctumPainter {
  /** 웅크린 파수꾼을 보이거나(싸우기 전) 거둔다(깨어난 뒤) */
  wardenAsleep(visible: boolean): void;
  /** 싸움을 마친 파수꾼이 from에서 노기사 곁으로 걸어가 무릎을 꿇는다 */
  wardenRetires(from: Point): void;
}
