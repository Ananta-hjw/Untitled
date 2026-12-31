/**
 * 숨은 굴 21곳과 옛 갱도의 오래된 상자. 한 번 열면 다시 채워지지 않는다. 그림과 여는 일은 world/stages/hiddenCaches.ts.
 * 능력으로 여는 굴의 보상에는 골드·고유 장신구·무기/방어구 승급 재료가 포함된다(docs/metroidvania-design.md).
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
  // ① 파쇄 일격 숨은 굴 5곳 (13장부터 즉시 진입 가능)
  {
    map: 'forest-cave', at: CAVE_CACHE_AT, gold: 800,
    items: [{ id: 'tanned-leather', count: 1 }],
    line: '(상자 뚜껑 안쪽에 아이 글씨가 있다. "우리 비밀 금고. 어른 출입 금지.")',
  },
  {
    map: 'pass-cave', at: CAVE_CACHE_AT, gold: 300,
    gear: ['ice-bead-necklace'],
    items: [{ id: 'bronze-ingot', count: 1 }],
    line: '(얼음처럼 차가운 구슬 목걸이와 잘 다듬어진 청동 주괴가 들어 있다.)',
  },
  {
    map: 'foundry-cave', at: CAVE_CACHE_AT, gold: 900,
    items: [{ id: 'iron-shard', count: 1 }, { id: 'antidote-herb', count: 2 }],
    line: '(종을 팔고 받은 돈과 단단한 철광석 조각이다. 꾸러미마다 마을 이름이 적혀 있다.)',
  },
  {
    map: 'ridge-cave', at: CAVE_CACHE_AT, gold: 1200,
    items: [{ id: 'iron-shard', count: 1 }, { id: 'bronze-ingot', count: 1 }],
    line: '(설벽 안쪽에 숨겨 둔 대장간 보급 상자다. 쓸 만한 승급 재료가 고스란히 남았다.)',
  },
  {
    map: 'gorge-cave', at: CAVE_CACHE_AT, gold: 1000,
    items: [{ id: 'tanned-leather', count: 1 }, { id: 'resonance-ore', count: 1 }],
    line: '(화산재 밑에서 은은하게 울리는 광석과 질긴 가죽 묶음을 찾아냈다.)',
  },

  // ② 도약 점프 숨은 구역 3곳 (18장 해금)
  {
    map: 'stream-island', at: CAVE_CACHE_AT, gold: 1000,
    gear: ['stream-pebble-charm'],
    items: [{ id: 'tanned-leather', count: 1 }],
    line: '(급류 너머 작은 돌무덤 곁에 매끈한 조약돌 부적과 꾸러미가 놓여 있다.)',
  },
  {
    map: 'swamp-isle', at: CAVE_CACHE_AT, gold: 1400,
    items: [{ id: 'bronze-ingot', count: 1 }, { id: 'resonance-ore', count: 1 }],
    line: '(오래된 수로지기가 지키던 상자다. 젖지 않은 기름종이에 귀한 광석이 싸여 있다.)',
  },
  {
    map: 'river-ruin', at: CAVE_CACHE_AT, gold: 1100,
    gear: ['old-ferry-seal'],
    items: [{ id: 'iron-shard', count: 1 }],
    line: '(끊어진 다리 너머 낡은 나루터 인장과 단단한 철광석 조각이 남아 있다.)',
  },

  // ③ 희미한 빛 숨은 구역 3곳 (23장 해금)
  {
    map: 'field-vault', at: CAVE_CACHE_AT, gold: 1200,
    items: [{ id: 'resonance-ore', count: 1 }],
    line: '(돌판에 옛 글이 새겨져 있다. "빛은 숨은 길을 비출 뿐, 무엇을 고를지는 네 몫이다.")',
  },
  {
    map: 'island-shrine-vault', at: CAVE_CACHE_AT, gold: 1600,
    items: [{ id: 'iron-shard', count: 1 }, { id: 'resonance-ore', count: 1 }],
    line: '(짙은 안개가 걷힌 제단 아래에 빛을 머금은 광석과 철광석 조각이 놓여 있다.)',
  },
  {
    map: 'backwood-vault', at: CAVE_CACHE_AT, gold: 1300,
    items: [{ id: 'bronze-ingot', count: 1 }, { id: 'tanned-leather', count: 1 }],
    line: '(맑은 샘물이 감싸고 있던 옛 제실 상자다. 청동 주괴와 질긴 가죽이 고스란히 있다.)',
  },

  {
    map: 'sanctum-outer-archive', at: { x: 460, y: 400 }, gold: 1200,
    items: [{ id: 'resonance-ore', count: 1 }],
    line: '(벽화 아래 조각난 글이 남아 있다. "억지로 붙인 힘에는 이음새가 있다. 빛으로 읽고…")',
  },

  // ④ 허무 숨은 구역 3곳 (29장 해금)
  {
    map: 'forest-void-nest', at: CAVE_CACHE_AT, gold: 2200,
    gear: ['void-iron-ring'],
    items: [{ id: 'resonance-ore', count: 2 }],
    line: '(결계 안쪽의 낡은 궤짝이다. 검붉은 쇠반지와 묵직한 공명 광석 두 점이 들어 있다.)',
  },
  {
    map: 'sanctum-archive', at: CAVE_CACHE_AT, gold: 2000,
    items: [{ id: 'resonance-ore', count: 2 }],
    line: '(오르웬의 기록판이다. "허무로 끊어라. 상쇄축이 끊기면 충격파가 지상마저 쓸어버린다.")',
  },
  {
    map: 'gorge-rift-chamber', at: CAVE_CACHE_AT, gold: 2500,
    items: [{ id: 'iron-shard', count: 1 }, { id: 'bronze-ingot', count: 1 }, { id: 'resonance-ore', count: 1 }],
    line: '(바위 틈 안쪽의 오래된 무기고 상자다. 장비 승급 재료가 한 꾸러미 가득 들어 있다.)',
  },

  // ⑤ 근원의 울림 숨은 구역 4곳 (37장 해금 · 빛+허무 이중 봉인)
  {
    map: 'blizzard-echo-vault', at: CAVE_CACHE_AT, gold: 2600,
    gear: ['origin-echo-pendant'],
    items: [{ id: 'iron-shard', count: 2 }, { id: 'resonance-ore', count: 2 }],
    line: '(서리 낀 이중 봉인함 안에서 맑게 울리는 펜던트와 귀한 승급 재료를 꺼냈다.)',
  },
  {
    map: 'spring-origin-sanctum', at: CAVE_CACHE_AT, gold: 3000,
    items: [{ id: 'bronze-ingot', count: 2 }, { id: 'resonance-ore', count: 2 }],
    line: '(심원의 수호자가 지키던 보물함이다. 묵직한 청동 주괴와 공명 광석이 가지런히 담겼다.)',
  },
  {
    map: 'ruins-origin-chamber', at: CAVE_CACHE_AT, gold: 2800,
    items: [{ id: 'tanned-leather', count: 2 }, { id: 'resonance-ore', count: 2 }],
    line: '(서고 안쪽 석판에 새겨져 있다. "빛과 허무가 맞물린 자리에 비로소 닫힘의 길이 열린다.")',
  },
  {
    map: 'plateau-origin-forge', at: CAVE_CACHE_AT, gold: 3500,
    gear: ['twin-seal-band'],
    items: [{ id: 'iron-shard', count: 2 }, { id: 'bronze-ingot', count: 1 }, { id: 'tanned-leather', count: 1 }, { id: 'resonance-ore', count: 2 }],
    line: '(고대 단련실의 화로 옆 상자다. 이중 봉인 팔찌와 최상급 승급 재료 꾸러미가 남아 있다.)',
  },

  // ⑥ 시간 감속 숨은 구역 3곳 (43장 업그레이드 해금)
  {
    map: 'willow-time-vault', at: CAVE_CACHE_AT, gold: 3600,
    gear: ['hourglass-charm'],
    items: [{ id: 'tanned-leather', count: 2 }, { id: 'resonance-ore', count: 2 }],
    line: '(닫히는 석문 너머에 잠들어 있던 모래시계 부적과 귀한 승급 재료를 챙겼다.)',
  },
  {
    map: 'lily-time-sanctum', at: CAVE_CACHE_AT, gold: 4000,
    items: [{ id: 'iron-shard', count: 2 }, { id: 'bronze-ingot', count: 2 }, { id: 'resonance-ore', count: 2 }],
    line: '(찰나의 환영이 지키던 전당 상자다. 온전한 최상급 승급 재료들이 고스란히 남았다.)',
  },
  {
    map: 'camp-time-armory', at: CAVE_CACHE_AT, gold: 4500,
    gear: ['stasis-crest'],
    items: [{ id: 'iron-shard', count: 2 }, { id: 'bronze-ingot', count: 2 }, { id: 'tanned-leather', count: 2 }, { id: 'resonance-ore', count: 3 }],
    line: '(고대 시간 무기고의 최심부 궤짝이다. 정지된 찰나의 문장과 승급 재료 꾸러미가 가득하다.)',
  },

  // 13장 옛 갱도 비상 상자
  {
    map: 'old-mine', at: { x: 480, y: 330 }, gold: 500,
    items: [{ id: 'antidote-herb', count: 2 }],
    line: '(석공들이 숨겨 둔 비상 주머니다. 쪽지가 있다. "꺼내 쓰고 채워 놓을 것. 안 채우면 밥 없음.")',
  },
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
