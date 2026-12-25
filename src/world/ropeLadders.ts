import { PASS_LADDER } from './eastPass.ts';
import { GORGE_LADDER } from './pilgrimGorge.ts';
import type { RopeLadder } from './ropeLadder.ts';

/** 밧줄 사다리가 있는 맵들. 사다리를 더하려면 여기와 world/gates.ts의 SHORTCUT_GATES에 한 줄씩 적는다. */
export const ROPE_LADDERS: readonly RopeLadder[] = [PASS_LADDER, GORGE_LADDER];

export const ladderOn = (mapId: string): RopeLadder | undefined => ROPE_LADDERS.find(ladder => ladder.mapId === mapId);

/** 이 자리가 어느 사다리의 위 또는 아래인지 */
export function ladderAt(spotId: string): { ladder: RopeLadder; top: boolean } | undefined {
  for (const ladder of ROPE_LADDERS) {
    if (ladder.top.id === spotId) return { ladder, top: true };
    if (ladder.bottom.id === spotId) return { ladder, top: false };
  }
  return undefined;
}
