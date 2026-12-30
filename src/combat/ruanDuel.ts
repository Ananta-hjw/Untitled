// 6장 서브 「돌아온 제자의 검」의 친선 대련 (docs/story-part2.md 제6장 서브).
// 루안은 다리가 성치 않아 뛰어다니지 않는다. 대신 자리를 지키며 정면으로 오는 평범한 칼은 모두 흘려 낸다(흘려 막기).
// 틈은 셋: 루안이 칼을 휘두르는 동안과 막 거둔 뒤, 연계를 끝까지 패링해 자세가 무너졌을 때, 그리고 흡수한 기운을 푸는 칼(일섬)이나 반격.
// 연계(combat/bossMoves.ts의 RUAN_DUEL_MOVES)의 마지막 칼은 칼끝을 한 번 낮췄다가 반 박자 늦게 온다(루안의 버릇, 브람이 훗날 알아본다).
// 바닥(체력 20%)과 승패는 브람의 결투와 같은 규칙(combat/bramDuel.ts)을 쓴다. Phaser를 쓰지 않는다(tools/returned-sword.test.mjs).
import type { Arena } from './bossArena.ts';
import { withinArc } from './bramDuel.ts';

export const RUAN_DUEL = {
  name: '루안',
  level: 22,
  /** 칼을 흘려 내는 앞쪽 범위 (바라보는 방향에서 ±도) */
  deflectHalfDeg: 80,
} as const;

/**
 * 수련장 앞 광장의 결계. 집이 많은 광장에서는 빈자리를 찾는 데 오래 걸려 경고가 뜰 때 멈칫하므로,
 * 루안 앞에서 고르던 자리(chooseArena)를 그대로 적어 두었다. 광장의 집을 옮기면 다시 고른다(tools/returned-sword.test.mjs).
 */
export const RUAN_ARENA: Arena = { x: 1371.2, y: 1294.2, rx: 728, ry: 403 };

/** 칼을 겨누고 간격을 재는 상태에서만 흘려 낸다. 휘두르는 중, 거둔 뒤, 자세가 무너진 동안은 맞는다. */
const READY_STATES: ReadonlySet<string> = new Set(['chase', 'footwork']);

/** 루안이 이 칼을 흘려 내는지. `piercing`은 저스트 회피 반격, 흡수한 기운을 푸는 칼, 일섬처럼 막기를 꿰뚫는 칼. */
export function ruanDeflects(state: string, facing: { x: number; y: number }, heroDx: number, heroDy: number, piercing: boolean): boolean {
  return !piercing && READY_STATES.has(state) && withinArc(facing, heroDx, heroDy, RUAN_DUEL.deflectHalfDeg);
}
