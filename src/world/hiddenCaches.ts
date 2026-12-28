/**
 * 숨은 자리의 오래된 상자 (13장). 한 번 열면 다시 채워지지 않는다. 그림과 여는 일은 world/stages/hiddenCaches.ts.
 * Phaser를 쓰지 않아 tools/hidden-caves.test.mjs가 직접 불러 검사한다.
 */
import type { GearId } from '../items/equipment.ts';
import type { ItemId } from '../items/inventory.ts';
import { HERO_NAME, type DialogueLine } from '../story/dialogues.ts';
import { CAVE_CACHE_AT } from './hiddenCaves.ts';
import type { MapId, Point } from './maps.ts';

export interface HiddenCache {
  readonly map: MapId;
  readonly at: Point;
  readonly gold: number;
  readonly items?: readonly { readonly id: ItemId; readonly count: number }[];
  readonly gear?: readonly GearId[];
  /** 열 때 시온의 말 */
  readonly line: string;
}
export const HIDDEN_CACHES: readonly HiddenCache[] = [
  { map: 'forest-cave', at: CAVE_CACHE_AT, gold: 800, line: '(상자 뚜껑 안쪽에 아이 글씨가 있다. "우리 비밀 금고. 어른 출입 금지.")' },
  { map: 'pass-cave', at: CAVE_CACHE_AT, gold: 300, gear: ['ice-bead-necklace'], line: '(얼음처럼 차가운 구슬 목걸이. 손에 쥐어도 따뜻해지지 않는다.)' },
  { map: 'foundry-cave', at: CAVE_CACHE_AT, gold: 900, items: [{ id: 'antidote-herb', count: 2 }], line: '(종을 팔고 받은 돈 같다. 꾸러미마다 마을 이름이 적혀 있다.)' },
  { map: 'old-mine', at: { x: 480, y: 330 }, gold: 500, items: [{ id: 'antidote-herb', count: 2 }], line: '(석공들이 숨겨 둔 비상 주머니다. 쪽지가 있다. "꺼내 쓰고 채워 놓을 것. 안 채우면 밥 없음.")' },
];
export const cacheOn = (map: MapId): HiddenCache | undefined => HIDDEN_CACHES.find(cache => cache.map === map);
export const cacheLines = (cache: HiddenCache): DialogueLine[] => [{ speaker: HERO_NAME, text: cache.line, portrait: 'hero-neutral' }];

export const HIDDEN_CACHES_SAVE_KEY = 'untitled-rpg.hidden-caches';
export function parseOpenedCaches(raw: string | null): ReadonlySet<MapId> {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return new Set(Array.isArray(data) ? HIDDEN_CACHES.map(cache => cache.map).filter(map => data.includes(map)) : []);
  } catch {
    return new Set();
  }
}
export const serializeOpenedCaches = (opened: ReadonlySet<MapId>): string =>
  JSON.stringify(HIDDEN_CACHES.map(cache => cache.map).filter(map => opened.has(map)));
