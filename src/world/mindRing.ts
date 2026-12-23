import type { GameMap } from './maps.ts';
import { MIND_CENTER } from '../story/mindTraining.ts';

/** 마음속 수련의 자리: 눈을 감은 시온이 떠올린 둥근 터. 나가는 길이 없고, 도전이 끝나면 눈을 뜬다. */
export const MIND_RING = { rx: 600, ry: 350 } as const;
const SIDES = 40;
const ART = { width: 1536, height: 1024 };

export const MIND_RING_MAP: GameMap = {
  id: 'mind-ring',
  name: '마음속',
  hint: '숨을 고르고, 떠올린 적을 똑바로 보세요',
  artBounds: { left: MIND_CENTER.x - ART.width / 2, top: MIND_CENTER.y - ART.height / 2,
    right: MIND_CENTER.x + ART.width / 2, bottom: MIND_CENTER.y + ART.height / 2 },
  bounds: { left: MIND_CENTER.x - MIND_RING.rx, top: MIND_CENTER.y - MIND_RING.ry, right: MIND_CENTER.x + MIND_RING.rx, bottom: MIND_CENTER.y + MIND_RING.ry },
  walkPolygon: Array.from({ length: SIDES }, (_, i) => i / SIDES * Math.PI * 2)
    .flatMap(a => [Math.round(MIND_CENTER.x + Math.cos(a) * MIND_RING.rx), Math.round(MIND_CENTER.y + Math.sin(a) * MIND_RING.ry)]),
  obstacles: [],
  props: [],
  buildings: [],
  npcs: [],
  spawn: { ...MIND_CENTER },
  enemies: [],
  exits: [],
  interactables: [],
};
