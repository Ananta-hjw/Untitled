import type { GameMap, MapExit } from './maps.ts';
import type { Interactable } from './interactables.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';

export const FERRY_BACK_GATE_KEY = 'untitled-rpg.ferry-back-gate';
export const SWAMP_DECK_KEY = 'untitled-rpg.reed-swamp-deck';
export const FERRY_BACK_GATE_PROP = 'ferry-back-gate';
export const SWAMP_DECK_PROP = 'reed-swamp-deck';

export const FERRY_GATE_LATCH: Interactable = {
  id: 'ferry-gate-latch', x: 2460, y: 1212, radius: 92, markerHeight: 110,
};
export const SWAMP_GATE_LATCH: Interactable = {
  id: 'swamp-gate-latch', x: 1960, y: 1244, radius: 82, markerHeight: 100,
};
export const SWAMP_DECK_WINCH: Interactable = {
  id: 'swamp-deck-winch', x: 916, y: 1128, radius: 88, markerHeight: 86,
  reach: { rx: 76, up: 28, down: 70 },
};

const FERRY_EXIT: MapExit = {
  to: 'reed-swamp', arrive: { x: 1960, y: 1172 }, shortcut: true,
  label: '창고 뒷길 · 갈대밭 늪', labelAt: { x: 2460, y: 1120 },
  zone: { left: 2421, top: 1096, right: 2499, bottom: 1130 },
};
const SWAMP_EXIT: MapExit = {
  to: 'ferry-village', arrive: { x: 2460, y: 1240 }, shortcut: true,
  label: '늪 외곽길 · 물안개 나루', labelAt: { x: 1960, y: 1310 },
  zone: { left: 1923, top: 1310, right: 1997, bottom: 1338 },
};
const DECK = { x: 700, artX: 735, y: 1130, width: 548, waterline: 1027, radius: 220, gap: 112 };

function passageWalls(x: number, y: number, radius: number, gap: number, depth: number, opened: boolean): Obstacle[] {
  if (!opened) return [{ x, y, rx: radius, ry: depth, shape: 'rect' }];
  const halfWing = (radius - gap) / 2;
  return [-1, 1].map(side => ({ x: x + side * (gap + halfWing), y, rx: halfWing, ry: depth, shape: 'rect' }));
}

export function ferrySwampShortcutMap(map: GameMap, gateOpened: boolean, deckOpened: boolean): GameMap {
  if (map.id !== 'ferry-village' && map.id !== 'reed-swamp') return map;
  const swamp = map.id === 'reed-swamp';
  const gate = swamp ? { x: 1960, y: 1300, width: 248 } : { x: 2460, y: 1168, width: 292 };
  const props: VillageProp[] = [...map.props, { ...gate, id: FERRY_BACK_GATE_PROP, frame: 'ferry-back-gate',
    texture: `ferry-back-gate-${gateOpened ? 'open' : 'closed'}` }];
  const obstacles = [...(map.obstacles ?? []), ...passageWalls(gate.x, gate.y - 13, gate.width * .43, 27, 22, gateOpened)];
  const interactables = [...map.interactables];
  if (swamp) {
    props.push({ id: SWAMP_DECK_PROP, frame: 'swamp-hinged-deck', x: DECK.artX, y: DECK.y, width: DECK.width,
      // Deck boards lie under feet after opening.
      depth: deckOpened ? DECK.waterline - 133 : DECK.y,
      texture: `swamp-hinged-deck-${deckOpened ? 'open' : 'closed'}` });
    obstacles.push(...passageWalls(DECK.x, DECK.waterline, DECK.radius, DECK.gap, 73, deckOpened));
    if (!gateOpened) interactables.push(SWAMP_GATE_LATCH);
    if (!deckOpened) interactables.push(SWAMP_DECK_WINCH);
  } else if (!gateOpened) {
    interactables.push(FERRY_GATE_LATCH);
  }
  return {
    ...map, props, obstacles, interactables,
    exits: gateOpened ? [...map.exits, swamp ? SWAMP_EXIT : FERRY_EXIT] : map.exits,
    localShortcut: swamp && deckOpened ? { from: { x: DECK.x, y: 975 }, to: { x: DECK.x, y: 1120 } } : undefined,
  };
}
