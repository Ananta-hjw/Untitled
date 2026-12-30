import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { GameMap, MapEnemySpawn, MapId, Point } from './maps.ts';

/**
 * 4대 탐색 능력(파쇄 일격·도약 점프·희미한 빛·허무)으로 여는 숨은 굴·석실 14곳 (docs/metroidvania-design.md).
 * 바닥 그림 하나(assets/maps/hidden-cave)를 색만 달리해 함께 쓰고, 안쪽 끝의 상자는 world/hiddenCaches.ts,
 * 숨은 보스가 지키는 방은 scenes/game/encounters/HiddenCaveBoss.ts가 맡는다.
 */
export type HiddenCaveId =
  // 파쇄 일격 (13장, 5곳)
  | 'forest-cave' | 'pass-cave' | 'foundry-cave' | 'ridge-cave' | 'gorge-cave'
  // 도약 점프 (18장, 3곳)
  | 'stream-island' | 'swamp-isle' | 'river-ruin'
  // 희미한 빛 (23장, 3곳)
  | 'field-vault' | 'island-shrine-vault' | 'backwood-vault'
  // 허무 (29장, 3곳)
  | 'forest-void-nest' | 'sanctum-archive' | 'gorge-rift-chamber'
  // 근원의 울림 (37장, 4곳)
  | 'blizzard-echo-vault' | 'spring-origin-sanctum' | 'ruins-origin-chamber' | 'plateau-origin-forge'
  // 시간 감속 (43장, 3곳)
  | 'willow-time-vault' | 'lily-time-sanctum' | 'camp-time-armory';

/** 바닥 그림과 같은 점 (tools/build_chapter_thirteen_ground.py) */
export const CAVE_FLOOR: readonly (readonly [number, number])[] = [
  [640, 990], [600, 880], [380, 830], [210, 690], [170, 520], [260, 350], [470, 240], [750, 200], [1030, 240], [1240, 350],
  [1330, 520], [1290, 690], [1120, 830], [900, 880], [860, 990],
];
export const CAVE_ENTRY: Point = { x: 750, y: 850 };
export const CAVE_CACHE_AT: Point = { x: 750, y: 290 };
export const CAVE_BOSS_SPAWN: Point = { x: 750, y: 460 };
export const CAVE_BOSS_ARENA = { x: 750, y: 560, rx: 520, ry: 310 } as const;

/** 숨은 보스 방의 보스 정의 (격파해야 안쪽 상자가 열린다) */
export interface HiddenCaveBossDef {
  readonly id: string;
  readonly key: EnemyKey;
  readonly name: string;
  readonly epithet: string;
  readonly level: number;
  readonly entrance: string;
  readonly hpScale?: number;
  readonly damageScale?: number;
  readonly tint?: number;
}

export interface HiddenCave {
  readonly id: HiddenCaveId;
  /** 이 굴을 막은 문 (world/gates.ts의 HIDDEN_GATES) */
  readonly wall: string;
  readonly name: string;
  readonly hint: string;
  readonly outside: { readonly map: MapId; readonly at: Point };
  readonly tint?: number;
  readonly enemies: readonly MapEnemySpawn[];
  /** 있으면 진입 시 숨은 보스가 깨어나고, 쓰러뜨려야 상자를 열 수 있다 */
  readonly boss?: HiddenCaveBossDef;
}

export const HIDDEN_CAVES: readonly HiddenCave[] = [
  // ① 파쇄 일격 (13장 해금 · 5곳)
  {
    id: 'forest-cave', wall: 'forest-cracked-wall', name: '이끼 굴',
    hint: '이끼 굴 · 젖은 이끼 냄새가 고여 있다',
    outside: { map: 'west-forest', at: { x: 270, y: 1090 } }, tint: 0xbcd3b0,
    enemies: [{ key: 'moss-statue', x: 400, y: 360 }, { key: 'moss-statue', x: 1100, y: 360 }],
  },
  {
    id: 'pass-cave', wall: 'east-pass-cracked-wall', name: '절벽 속 굴',
    hint: '절벽 속 굴 · 숨을 쉴 때마다 하얗게 김이 난다',
    outside: { map: 'east-pass', at: { x: 3290, y: 1040 } }, tint: 0xb9cfe4,
    enemies: [{ key: 'frost-bat', x: 400, y: 360 }, { key: 'frost-bat', x: 1100, y: 360 }],
  },
  {
    id: 'foundry-cave', wall: 'foundry-cracked-wall', name: '가마 뒤 곳간',
    hint: '가마 뒤 곳간 · 오래된 그을음 냄새가 난다',
    outside: { map: 'abandoned-foundry', at: { x: 2280, y: 600 } }, tint: 0xd9bfa6,
    enemies: [{ key: 'rock-shell', x: 400, y: 360 }, { key: 'ash-roller', x: 1100, y: 360 }],
  },
  {
    id: 'ridge-cave', wall: 'ridge-cracked-boulder', name: '서리 바위 굴',
    hint: '서리 바위 굴 · 얼어붙은 거대한 숨결이 울린다',
    outside: { map: 'frost-ridge-road', at: { x: 1620, y: 460 } }, tint: 0xaec8df,
    enemies: [],
    boss: {
      id: 'hidden-frost-behemoth',
      key: 'frost-mane',
      name: '서리갑각 거수',
      epithet: '설벽 속에 잠든 묵직한 짐승',
      level: 32,
      entrance: '바위 안쪽의 서리가 떨리며 거대한 짐승이 몸을 일으킨다!',
      hpScale: 1.15,
      tint: 0xd0e8ff,
    },
  },
  {
    id: 'gorge-cave', wall: 'gorge-cracked-wall', name: '뜨거운 잿굴',
    hint: '뜨거운 잿굴 · 식지 않은 화산재 냄새가 감돈다',
    outside: { map: 'pilgrim-gorge', at: { x: 1550, y: 520 } }, tint: 0xd8a88c,
    enemies: [{ key: 'ash-roller', x: 400, y: 360 }, { key: 'cliff-hawk', x: 1100, y: 360 }],
  },

  // ② 도약 점프 (18장 해금 · 3곳)
  {
    id: 'stream-island', wall: 'stream-gap-crossing', name: '급류 너머 작은 섬',
    hint: '급류 너머 작은 섬 · 물소리가 사방을 감싼다',
    outside: { map: 'east-stream', at: { x: 1050, y: 810 } }, tint: 0xb0d8cf,
    enemies: [{ key: 'shoal-glider', x: 400, y: 360 }, { key: 'shoal-glider', x: 1100, y: 360 }],
  },
  {
    id: 'swamp-isle', wall: 'swamp-gap-crossing', name: '침수된 외딴 섬',
    hint: '침수된 외딴 섬 · 진흙 아래에서 무거운 물살이 일렁인다',
    outside: { map: 'reed-swamp', at: { x: 1880, y: 725 } }, tint: 0x99bdb3,
    enemies: [],
    boss: {
      id: 'hidden-swamp-keeper',
      key: 'channel-keeper',
      name: '고대 늪지 수로지기',
      epithet: '깊은 늪을 지키는 오래된 물결',
      level: 35,
      entrance: '늪 바닥의 묵은 물길이 솟구치며 거대한 수로지기가 깨어난다!',
      hpScale: 1.5,
      damageScale: 1.1,
      tint: 0x8cc9b6,
    },
  },
  {
    id: 'river-ruin', wall: 'river-broken-span', name: '강 건너 옛 창고 터',
    hint: '강 건너 옛 창고 터 · 오래전 끊긴 나루의 흔적이 남아 있다',
    outside: { map: 'river-road', at: { x: 2650, y: 1190 } }, tint: 0xc2d0ba,
    enemies: [{ key: 'water-magpie', x: 400, y: 360 }, { key: 'drifting-weight', x: 1100, y: 360 }],
  },

  // ③ 희미한 빛 (23장 해금 · 3곳)
  {
    id: 'field-vault', wall: 'field-light-monolith', name: '고대 비석 석실',
    hint: '고대 비석 석실 · 오래된 돌벽에 희미한 글귀가 새겨져 있다',
    outside: { map: 'south-field', at: { x: 1120, y: 1680 } }, tint: 0xd8d3b8,
    enemies: [{ key: 'moss-statue', x: 400, y: 360 }, { key: 'ashen-moth', x: 1100, y: 360 }],
  },
  {
    id: 'island-shrine-vault', wall: 'island-light-seal', name: '안개 심층 제단',
    hint: '안개 심층 제단 · 등불 빛조차 흔들리는 고요한 석실',
    outside: { map: 'mist-island', at: { x: 850, y: 590 } }, tint: 0xb4b0d2,
    enemies: [],
    boss: {
      id: 'hidden-mist-remnant',
      key: 'mist-phantom',
      name: '안개 너머의 잔영',
      epithet: '사당 뒤편에 가라앉은 짙은 안개',
      level: 39,
      entrance: '봉인석 뒤편의 안개가 한데 엉겨 서늘한 그림자를 빚어낸다!',
      hpScale: 1.6,
      damageScale: 1.15,
      tint: 0xc2b0ff,
    },
  },
  {
    id: 'backwood-vault', wall: 'backwood-light-arch', name: '수몰된 옛 제실',
    hint: '수몰된 옛 제실 · 맑은 샘물이 돌바닥 위로 얇게 흐른다',
    outside: { map: 'pond-backwood', at: { x: 1900, y: 410 } }, tint: 0xa7cbbd,
    enemies: [{ key: 'channel-keeper', x: 400, y: 360 }, { key: 'spring-snail', x: 1100, y: 360 }],
  },

  // ④ 허무 (29장 해금 · 3곳)
  {
    id: 'forest-void-nest', wall: 'forest-void-barrier', name: '부식의 둥지',
    hint: '부식의 둥지 · 검붉은 기운이 바닥까지 배어 있다',
    outside: { map: 'west-forest', at: { x: 740, y: 1860 } }, tint: 0xa78da8,
    enemies: [],
    boss: {
      id: 'hidden-void-executioner',
      key: 'corrosion-executioner',
      name: '부식의 옛 집행자',
      epithet: '숲 깊은 곳의 오래된 잿빛 칼날',
      level: 44,
      entrance: '짙은 부식 결계 너머에서 오래된 집행자가 무겁게 칼을 들어 올린다!',
      hpScale: 1.35,
      damageScale: 1.15,
      tint: 0xb693c9,
    },
  },
  {
    id: 'sanctum-archive', wall: 'sanctum-void-door', name: '오르웬 심층 기록실',
    hint: '오르웬 심층 기록실 · 천 년 된 돌판들이 줄지어 서 있다',
    outside: { map: 'north-ruins-sanctum', at: { x: 900, y: 520 } }, tint: 0xb2bcc8,
    enemies: [],
  },
  {
    id: 'gorge-rift-chamber', wall: 'gorge-void-rift', name: '균열 속 석실',
    hint: '균열 속 석실 · 깨진 바위 틈에서 묵직한 울림이 번진다',
    outside: { map: 'stone-gorge', at: { x: 2700, y: 720 } }, tint: 0x9b8fa8,
    enemies: [],
    boss: {
      id: 'hidden-rift-shell',
      key: 'rock-shell',
      name: '균열의 석갑수',
      epithet: '바위 틈에 깃든 단단한 껍질',
      level: 45,
      entrance: '검붉은 바위 틈이 갈라지며 거대한 석갑수가 몸을 일으킨다!',
      hpScale: 1.7,
      damageScale: 1.2,
      tint: 0xa892c4,
    },
  },

  // ⑤ 근원의 울림 (37장 해금 · 빛+허무 이중 봉인, 4곳)
  {
    id: 'blizzard-echo-vault', wall: 'blizzard-origin-seal', name: '설원 이중 봉인실',
    hint: '설원 이중 봉인실 · 찬 서리 속으로 두 갈래 울림이 감돈다',
    outside: { map: 'blizzard-pass', at: { x: 640, y: 500 } }, tint: 0xb8c8e2,
    enemies: [{ key: 'frost-bat', x: 400, y: 360 }, { key: 'rock-shell', x: 1100, y: 360 }],
  },
  {
    id: 'spring-origin-sanctum', wall: 'spring-origin-gate', name: '샘 밑 이중 석실',
    hint: '샘 밑 이중 석실 · 맑은 물소리와 묵직한 울림이 겹쳐 흐른다',
    outside: { map: 'spring-source', at: { x: 2400, y: 530 } }, tint: 0xaec4d8,
    enemies: [],
    boss: {
      id: 'hidden-origin-keeper',
      key: 'channel-keeper',
      name: '심원의 고대 수로지기',
      epithet: '이중 봉인 아래 잠든 깊은 물길',
      level: 48,
      entrance: '빛과 어둠의 봉인이 풀리자 샘 밑바닥에서 고대의 수로지기가 솟아오른다!',
      hpScale: 1.85,
      damageScale: 1.25,
      tint: 0xd0b8ff,
    },
  },
  {
    id: 'ruins-origin-chamber', wall: 'ruins-origin-vault', name: '북쪽 유적 이중 서고',
    hint: '북쪽 유적 이중 서고 · 두 고리가 새겨진 오래된 석판들이 줄지어 있다',
    outside: { map: 'north-ruins-outer', at: { x: 2320, y: 520 } }, tint: 0xbec0d4,
    enemies: [{ key: 'moss-statue', x: 400, y: 360 }, { key: 'rock-shell', x: 1100, y: 360 }],
  },
  {
    id: 'plateau-origin-forge', wall: 'plateau-origin-gate', name: '절벽 속 고대 단련실',
    hint: '절벽 속 고대 단련실 · 식지 않은 열기와 두 빛깔 울림이 부딪힌다',
    outside: { map: 'plateau-foot', at: { x: 2780, y: 715 } }, tint: 0xc2b0cc,
    enemies: [],
    boss: {
      id: 'hidden-origin-roller',
      key: 'ash-roller',
      name: '고원의 잿빛 폭주수',
      epithet: '절벽 깊은 곳에 봉인된 맹렬한 바퀴',
      level: 49,
      entrance: '이중 봉인이 깨지자 뜨거운 재를 일으키며 거대한 폭주수가 굴러 나온다!',
      hpScale: 1.85,
      damageScale: 1.25,
      tint: 0xdab0ff,
    },
  },

  // ⑥ 시간 감속 (43장 근원의 울림 업그레이드 해금 · 3곳)
  {
    id: 'willow-time-vault', wall: 'willow-time-gate', name: '버들밭 시간봉인 석실',
    hint: '버들밭 시간봉인 석실 · 물방울마저 느리게 떨어지는 듯 고요하다',
    outside: { map: 'willow-field', at: { x: 1150, y: 375 } }, tint: 0xaad4dc,
    enemies: [{ key: 'moss-statue', x: 400, y: 360 }, { key: 'channel-keeper', x: 1100, y: 360 }],
  },
  {
    id: 'lily-time-sanctum', wall: 'lily-time-arch', name: '백합길 시간의 전당',
    hint: '백합길 시간의 전당 · 공중에 멈춘 듯 떠도는 흰 꽃잎이 보인다',
    outside: { map: 'lily-pilgrim-road', at: { x: 1580, y: 480 } }, tint: 0xb6d6e8,
    enemies: [],
    boss: {
      id: 'hidden-time-phantom',
      key: 'mist-phantom',
      name: '찰나의 안개 환영',
      epithet: '닫히는 석문 틈에 머무는 서늘한 그림자',
      level: 52,
      entrance: '멈춘 듯한 공기가 갈라지며 찰나의 그림자가 날카롭게 모습을 드러낸다!',
      hpScale: 2.0,
      damageScale: 1.3,
      tint: 0x9ce8ff,
    },
  },
  {
    id: 'camp-time-armory', wall: 'camp-time-vault', name: '고대 시간 무기고',
    hint: '고대 시간 무기고 · 오래된 돌톱니가 묵직한 침묵 속에 멈춰 있다',
    outside: { map: 'graben-camp', at: { x: 1760, y: 820 } }, tint: 0x9ec4d8,
    enemies: [],
    boss: {
      id: 'hidden-time-executioner',
      key: 'corrosion-executioner',
      name: '정지된 시간의 집행자',
      epithet: '고대 무기고를 지키는 서늘한 검날',
      level: 53,
      entrance: '돌톱니의 울림이 멎는 순간, 무기고 깊은 곳에서 낡은 집행자가 깨어난다!',
      hpScale: 1.9,
      damageScale: 1.3,
      tint: 0x8adfff,
    },
  },
];

/** 벽 하나 너머의 굴 */
export const caveBehind = (wall: string): HiddenCave | undefined => HIDDEN_CAVES.find(cave => cave.wall === wall);

/** 맵 id로 숨은 굴 찾기 */
export const hiddenCaveOn = (mapId: MapId): HiddenCave | undefined => HIDDEN_CAVES.find(cave => cave.id === mapId);

/** 숨은 보스가 있는 굴 목록 */
export const HIDDEN_BOSS_CAVES: readonly (HiddenCave & { readonly boss: HiddenCaveBossDef })[] =
  HIDDEN_CAVES.filter((cave): cave is HiddenCave & { readonly boss: HiddenCaveBossDef } => !!cave.boss);

/** 쓰러뜨린 숨은 보스를 남기는 저장 키 (한 번 쓰러뜨리면 다시 나오지 않고 상자가 열린다) */
export const HIDDEN_BOSSES_SAVE_KEY = 'untitled-rpg.hidden-bosses';

const KNOWN_HIDDEN_BOSS_IDS = new Set(HIDDEN_BOSS_CAVES.map(cave => cave.boss.id));

export function parseDefeatedHiddenBosses(raw: string | null): ReadonlySet<string> {
  if (!raw) return new Set();
  try {
    const data = JSON.parse(raw) as { version?: unknown; defeated?: unknown };
    if (data?.version !== 1 || !Array.isArray(data.defeated)) return new Set();
    return new Set(data.defeated.filter((id): id is string => typeof id === 'string' && KNOWN_HIDDEN_BOSS_IDS.has(id)));
  } catch {
    return new Set();
  }
}

export function serializeDefeatedHiddenBosses(defeated: ReadonlySet<string>): string {
  return JSON.stringify({ version: 1, defeated: [...defeated].filter(id => KNOWN_HIDDEN_BOSS_IDS.has(id)).sort() });
}

export function isHiddenBossDefeated(raw: string | null, bossId: string): boolean {
  return parseDefeatedHiddenBosses(raw).has(bossId);
}

const caveMap = ({ id, name, hint, outside, tint, enemies }: HiddenCave): GameMap => ({
  id, name, hint,
  artBounds: { left: 0, top: 0, right: 1500, bottom: 1100 },
  bounds: { left: 170, top: 200, right: 1330, bottom: 990 },
  walkPolygon: CAVE_FLOOR.flat(),
  groundArt: 'hidden-cave', groundTint: tint,
  props: [], buildings: [], npcs: [], obstacles: [],
  spawn: CAVE_ENTRY,
  enemies: [...enemies],
  exits: [],
  interactables: [{
    id: `${id}-way-out`, x: 750, y: 965, radius: 78, markerHeight: 90,
    enter: { to: outside.map, at: outside.at, label: '나가기' },
  }],
});

export const HIDDEN_CAVE_MAPS = Object.fromEntries(HIDDEN_CAVES.map(cave => [cave.id, caveMap(cave)])) as Record<HiddenCaveId, GameMap>;
