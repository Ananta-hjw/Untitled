import type { GameMap, MapExit } from './maps.ts';
import type { Interactable } from './interactables.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';

export const ROWEN_SHORTCUT_KEY = 'untitled-rpg.rowen-field-forest';
export const ROWEN_SHORTCUT_PROP = 'rowen-field-forest-passage';
export const FOREST_BRIDGE_LEVER: Interactable = {
  id: 'rowen-lower-bridge', x: 2470, y: 2045, radius: 95, markerHeight: 140,
  reach: { rx: 115, up: 65, down: 55 },
};
export const FIELD_BRUSH_HINT: Interactable = {
  id: 'rowen-brush-hint', x: 380, y: 2130, radius: 95, markerHeight: 115,
  inspect: { label: '우거진 덤불', text: '덤불 너머로 서쪽 숲길의 도랑이 보인다. 건너편에서 다리를 내리면 지날 수 있을 것 같다.' },
};

const FIELD_ARRIVAL = { x: 380, y: 2075 };
const FOREST_ARRIVAL = { x: 2470, y: 2005 };

const passages = {
  'south-field': {
    frame: 'shortcut-brush',
    x: 405, y: 2245, width: 360, crossingX: FIELD_ARRIVAL.x, crossingY: 2186, halfWidth: 164, gap: 26,
    exit: {
      to: 'west-forest', arrive: FOREST_ARRIVAL, shortcut: true, label: '↓ 서쪽 숲길',
      zone: { left: 358, top: 2200, right: 402, bottom: 2223 }, labelAt: { x: 380, y: 2200 },
    },
  },
  'west-forest': {
    frame: 'shortcut-log-bridge',
    x: FOREST_ARRIVAL.x, y: 2215, width: 342, crossingX: FOREST_ARRIVAL.x, crossingY: 2125, halfWidth: 140, gap: 46,
    exit: {
      to: 'south-field', arrive: FIELD_ARRIVAL, shortcut: true, label: '↓ 남쪽 들판',
      zone: { left: 2428, top: 2186, right: 2512, bottom: 2226 }, labelAt: { x: 2470, y: 2186 },
    },
  },
} as const satisfies Record<string, { frame: VillageProp['frame']; x: number; y: number; width: number; crossingX: number; crossingY: number;
  halfWidth: number; gap: number; exit: MapExit }>;

export function rowenShortcutMap(map: GameMap, opened: boolean): GameMap {
  if (map.id !== 'south-field' && map.id !== 'west-forest') return map;
  const { frame, x, y, width, crossingX, crossingY, halfWidth, gap, exit } = passages[map.id];
  const prop: VillageProp = { id: ROWEN_SHORTCUT_PROP, frame, x, y, width,
    texture: `${frame}-${opened ? 'open' : 'closed'}`, depth: opened && frame === 'shortcut-log-bridge' ? y - 150 : y };
  const sideWidth = (halfWidth - gap) / 2;
  const sideBottom = map.bounds.bottom;
  const blockers: Obstacle[] = [-1, 1].map(side => ({
    x: crossingX + side * (gap + sideWidth), y: (crossingY - 30 + sideBottom) / 2,
    rx: sideWidth, ry: (sideBottom - crossingY + 30) / 2, shape: 'rect',
  }));
  if (!opened) blockers.push({ x: crossingX, y: crossingY, rx: gap + 1, ry: 30, shape: 'rect' });
  const closedSpot = map.id === 'west-forest' ? FOREST_BRIDGE_LEVER : FIELD_BRUSH_HINT;
  return {
    ...map,
    props: [...map.props, prop],
    obstacles: [...(map.obstacles ?? []), ...blockers],
    exits: opened ? [...map.exits, exit] : map.exits,
    interactables: !opened ? [...map.interactables, closedSpot] : map.interactables,
  };
}
