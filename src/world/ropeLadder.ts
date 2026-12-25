import type { Interactable } from './interactables.ts';
import type { GameMap, MapId } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 절벽 위에서 내려 여는 밧줄 사다리 지름길.
 * 처음에는 위(top)에서만 내릴 수 있고, 한 번 내리면 같은 맵의 위아래를 오간다(localShortcut).
 * 맵마다 자리와 이름만 다르다: 동쪽 고갯길(eastPass.ts), 순례 협곡(pilgrimGorge.ts). 목록은 ropeLadders.ts.
 */
export interface RopeLadder {
  readonly mapId: MapId;
  /** 열림 기록의 이름 (world/gates.ts의 'untitled-rpg.<id>') */
  readonly key: string;
  readonly propId: string;
  readonly top: Interactable;
  readonly bottom: Interactable;
  /** 아직 내리기 전에 아래에서 살펴보는 자리 */
  readonly bottomHint: Interactable;
  /** 사다리 그림의 바닥 */
  readonly footY: number;
  /** 머리 위 표시 */
  readonly marker: string;
  /** 처음 내렸을 때 띄우는 말 */
  readonly openedText: string;
}

export function ropeLadderMap(map: GameMap, ladder: RopeLadder, opened: boolean): GameMap {
  if (map.id !== ladder.mapId) return map;
  const prop: VillageProp = { id: ladder.propId, frame: 'rope-ladder',
    texture: `east-pass-rope-ladder-${opened ? 'open' : 'closed'}`,
    x: ladder.top.x, y: ladder.footY, width: 96 };
  return {
    ...map,
    props: [...map.props, prop],
    interactables: [...map.interactables, ladder.top, opened ? ladder.bottom : ladder.bottomHint],
    localShortcut: opened ? { from: ladder.top, to: ladder.bottom } : undefined,
  };
}
