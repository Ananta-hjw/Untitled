import { HIDDEN_CAVES } from './hiddenCaves.ts';
import type { MapId } from './maps.ts';

/**
 * 지역 연결과 방문 기록. 현재 지도 UI는 ui/WorldMap.ts에서 실제 맵 원화를 보여 준다.
 *
 * 지역마다 지도 위의 칸 위치(gx, gy: 로웬 마을이 가운데 0, 0)와 이어진 길을 정한다. 길은 가로·세로·대각선으로 이웃한 칸끼리 잇는다.
 * 건물 실내는 방문 기록상 건물이 있는 마을에 속한다.
 * 아직 갈 수 없는 곳(mapId 없음)은 방문 기록에서 제외한다.
 * 가 본 지역은 기기에 따로 저장한다(untitled-rpg.visited).
 * 이 파일은 Phaser를 쓰지 않아 tools/world-map.test.mjs가 직접 불러 검사한다.
 */

export type RegionId = 'village' | 'south-field' | 'west-forest' | 'east-stream' | 'north-ruins' | 'east-pass' | 'reed-swamp' | 'ferry-village' | 'abandoned-foundry' | 'mist-island' | 'east-bank'
  | 'river-road' | 'willow-village' | 'willow-field' | 'pilgrim-road' | 'pond-village' | 'pond-backwood'
  | 'frost-ridge-road' | 'refugee-camp' | 'jaeneomi-station' | 'messenger-post'
  | 'blizzard-pass' | 'white-spring-fork'
  | 'pilgrim-gorge' | 'plateau-foot' | 'graben' | 'graben-camp' | 'stone-gorge' | 'sunlit-village'
  | 'lily-pilgrim-road' | 'white-spring-town' | 'white-spring-hospice' | 'spring-source' | 'lily-herb-garden';

export interface Region {
  id: RegionId;
  name: string;
  /** 갈 수 있는 맵. 없으면 아직 갈 수 없는 곳이다. */
  mapId?: MapId;
  gx: number;
  gy: number;
  /** 지도 칸에 깔 땅의 색조 (맵의 groundTint와 맞춘다) */
  tint?: number;
}

export const REGIONS: Region[] = [
  { id: 'village', name: '로웬 마을', mapId: 'village', gx: 0, gy: 0 },
  { id: 'south-field', name: '남쪽 들판', mapId: 'south-field', gx: 0, gy: 1, tint: 0xf2ecc8 },
  { id: 'west-forest', name: '서쪽 숲길', mapId: 'west-forest', gx: -1, gy: 0, tint: 0xb9cfa4 },
  { id: 'east-stream', name: '동쪽 개울가', mapId: 'east-stream', gx: 1, gy: 0, tint: 0xd6e8da },
  { id: 'east-pass', name: '동쪽 고갯길', mapId: 'east-pass', gx: 2, gy: 0 },
  { id: 'ferry-village', name: '물안개 나루', mapId: 'ferry-village', gx: 3, gy: 0 },
  { id: 'reed-swamp', name: '갈대밭 늪', mapId: 'reed-swamp', gx: 3, gy: 1 },
  // 나루 북쪽 강 상류 (퀘스트 10 "마르타의 노래")
  { id: 'abandoned-foundry', name: '버려진 주물터', mapId: 'abandoned-foundry', gx: 3, gy: -1 },
  // 나루 동쪽 강 한가운데 (퀘스트 13~15). 길이 아니라 모르간의 배로 건너므로 지도에 길을 그리지 않는다.
  { id: 'mist-island', name: '안개섬', mapId: 'mist-island', gx: 4, gy: 0, tint: 0xc9cbd6 },
  { id: 'east-bank', name: '동쪽 강변', mapId: 'east-bank', gx: 5, gy: 0 },
  // 3장 (docs/story-chapter3.md "3장 맵 구성")
  { id: 'river-road', name: '강가 길', mapId: 'river-road', gx: 6, gy: 0 },
  { id: 'willow-village', name: '버들목', mapId: 'willow-village', gx: 7, gy: 0 },
  { id: 'willow-field', name: '버들밭', mapId: 'willow-field', gx: 7, gy: -1 },
  // 3장 메인 3 "시들지 않는 정원". 메인 2에서 렌의 큰 길 지도를 사면 버들목 지도에 남동쪽 길로 표시되고, 메인 3을 받으면 갈 수 있다.
  { id: 'pilgrim-road', name: '순례자 길', mapId: 'pilgrim-road', gx: 8, gy: 1 },
  { id: 'pond-village', name: '연못골', mapId: 'pond-village', gx: 9, gy: 1, tint: 0xc8e6b4 },
  // 3장 서브 "카야의 덫": 연못골 북쪽 끝의 숲. 서브를 받기 전에는 들어갈 수 없다.
  { id: 'pond-backwood', name: '연못골 뒷숲', mapId: 'pond-backwood', gx: 9, gy: 0, tint: 0xa9c99c },
  // 4장 메인 1 "행렬의 뒤": 연못골 남동쪽 갈림길에서 고개를 넘는다(docs/story-chapter4.md).
  { id: 'frost-ridge-road', name: '서릿재 고갯길', mapId: 'frost-ridge-road', gx: 10, gy: 2, tint: 0xe4ebf2 },
  { id: 'refugee-camp', name: '피난민 야영지', mapId: 'refugee-camp', gx: 11, gy: 2, tint: 0xe8ece6 },
  // 4장 메인 2 "역참의 정보상": 야영지 동쪽 고개 너머의 역참 마을과 그 뒤 언덕의 전령 초소.
  { id: 'jaeneomi-station', name: '재너미 역참', mapId: 'jaeneomi-station', gx: 12, gy: 2, tint: 0xe9edf0 },
  { id: 'messenger-post', name: '전령 초소 언덕', mapId: 'messenger-post', gx: 12, gy: 1, tint: 0xdfe4e8 },
  // 4장 메인 3 "서리 수레": 역참 동쪽의 마지막 고개와 그 아래 갈림길.
  { id: 'blizzard-pass', name: '눈보라 고개', mapId: 'blizzard-pass', gx: 13, gy: 2, tint: 0xf0f4f8 },
  { id: 'white-spring-fork', name: '하얀 샘 갈림길', mapId: 'white-spring-fork', gx: 14, gy: 2, tint: 0xeef2f5 },
  // 5장 메인 1 "백합의 문": 갈림길 남동쪽의 순례길, 그 끝의 성읍과 성읍 북쪽 끝의 치유원(docs/story-chapter5.md).
  { id: 'lily-pilgrim-road', name: '백합 순례길', mapId: 'lily-pilgrim-road', gx: 15, gy: 3, tint: 0xe6efd8 },
  { id: 'white-spring-town', name: '하얀 샘 성읍', mapId: 'white-spring-town', gx: 16, gy: 3, tint: 0xefeadc },
  { id: 'white-spring-hospice', name: '하얀 샘 치유원', mapId: 'white-spring-hospice', gx: 16, gy: 2, tint: 0xf2f0e2 },
  // 5장 메인 2 "흐려진 샘": 치유원 뒤편의 샘의 근원.
  { id: 'spring-source', name: '샘의 근원', mapId: 'spring-source', gx: 16, gy: 1, tint: 0xdfeadf },
  // 5장 서브 2 "백합 수도회의 약초밭": 성읍 동문 밖.
  { id: 'lily-herb-garden', name: '백합 약초밭', mapId: 'lily-herb-garden', gx: 17, gy: 3, tint: 0xe4ecd2 },
  // 베르넬이 1장부터 조사하던 유적. 7장에서 마을 북쪽 문이 열린다(docs/story-part2.md 제7장).
  { id: 'north-ruins', name: '북쪽 유적', mapId: 'north-ruins-outer', gx: 0, gy: -1, tint: 0xc4d0c0 },
  // 9장: 눈 고개를 피해 남쪽으로 돌아가는 순례 수레의 길.
  { id: 'pilgrim-gorge', name: '순례 협곡', mapId: 'pilgrim-gorge', gx: 6, gy: 1, tint: 0xe2c9a4 },
  // 11장: 협곡 북동쪽 비탈 위의 벽 밑 길과 기사단의 도시(docs/story-part3.md 제11장).
  { id: 'plateau-foot', name: '벽 밑 길', mapId: 'plateau-foot', gx: 7, gy: 1, tint: 0xc8bfb4 },
  { id: 'graben', name: '그라벤', mapId: 'graben', gx: 8, gy: 2, tint: 0xd8d6d0 },
  // 12장: 성벽 밖 야영지 (종탑 거리는 그라벤 권역에 속한다)
  { id: 'graben-camp', name: '성벽 밖 야영지', mapId: 'graben-camp', gx: 9, gy: 2, tint: 0xd0cbc2 },
  // 13장: 야영지 북동쪽으로 두어 시간 거리의 채석장
  { id: 'stone-gorge', name: '바위 협곡', mapId: 'stone-gorge', gx: 10, gy: 1, tint: 0xc4c2be },
  // 14장: 야영지 남동쪽, 고원 벽의 그늘에 묻힌 이리스의 고향
  { id: 'sunlit-village', name: '해받이 마을', mapId: 'sunlit-village', gx: 10, gy: 3, tint: 0xb9b6a4 },
];

/** 지도에 그리는 길 */
export const ROUTES: Array<[RegionId, RegionId]> = [
  ['village', 'south-field'],
  ['village', 'west-forest'],
  ['village', 'east-stream'],
  ['village', 'north-ruins'],
  ['east-stream', 'east-pass'],
  ['east-pass', 'ferry-village'],
  ['ferry-village', 'reed-swamp'],
  ['ferry-village', 'abandoned-foundry'],
  ['east-bank', 'river-road'],
  // 동쪽 강변 남쪽의 순례자 아랫길 (대각선 이웃)
  ['east-bank', 'pilgrim-gorge'],
  ['pilgrim-gorge', 'plateau-foot'],
  ['plateau-foot', 'graben'],
  ['graben', 'graben-camp'],
  // 야영지에서 바위 협곡으로 (대각선 이웃)
  ['graben-camp', 'stone-gorge'],
  // 야영지 남동쪽 길로 해받이 마을 (대각선 이웃)
  ['graben-camp', 'sunlit-village'],
  ['river-road', 'willow-village'],
  ['willow-village', 'willow-field'],
  // 버들목의 남동쪽 길목에서 순례자 길로 (대각선 이웃)
  ['willow-village', 'pilgrim-road'],
  ['pilgrim-road', 'pond-village'],
  ['pond-village', 'pond-backwood'],
  // 연못골 남동쪽 갈림길에서 서릿재 고갯길로 (대각선 이웃)
  ['pond-village', 'frost-ridge-road'],
  ['frost-ridge-road', 'refugee-camp'],
  ['refugee-camp', 'jaeneomi-station'],
  ['jaeneomi-station', 'messenger-post'],
  ['jaeneomi-station', 'blizzard-pass'],
  ['blizzard-pass', 'white-spring-fork'],
  // 갈림길 남동쪽 하얀 샘 길로 (대각선 이웃)
  ['white-spring-fork', 'lily-pilgrim-road'],
  ['lily-pilgrim-road', 'white-spring-town'],
  ['white-spring-town', 'white-spring-hospice'],
  ['white-spring-hospice', 'spring-source'],
  ['white-spring-town', 'lily-herb-garden'],
];

/** 맵이 속한 지역. */
export function regionOf(mapId: MapId): RegionId {
  if (mapId.startsWith('in-ferry-')) return 'ferry-village';
  if (mapId.startsWith('in-willow-')) return 'willow-village';
  if (mapId.startsWith('in-jaeneomi-')) return 'jaeneomi-station';
  if (mapId.startsWith('in-white-spring-hospice-')) return 'white-spring-hospice';
  if (mapId.startsWith('in-white-spring-')) return 'white-spring-town';
  if (mapId.startsWith('in-sunlit-')) return 'sunlit-village';
  if (mapId.startsWith('in-graben-') || mapId === 'graben-street') return 'graben';
  if (mapId.startsWith('in-') || mapId === 'village-north') return 'village';
  if (mapId === 'old-mine') return 'stone-gorge';
  if (mapId === 'dry-gully') return 'plateau-foot'; // 벽 밑 길의 돌 더미 뒤
  const cave = HIDDEN_CAVES.find(c => c.id === mapId);
  if (cave) return regionOf(cave.outside.map);
  if (mapId === 'north-ruins-sanctum') return 'north-ruins'; // 외곽 회랑의 돌문 안
  if (mapId === 'guild-town' || mapId === 'guild-hunt' || mapId === 'guild-night') return 'village';
  return REGIONS.find((r) => r.mapId === mapId)?.id ?? 'village';
}

// ---------------------------------------------------------------- 저장

export const VISITED_SAVE_KEY = 'untitled-rpg.visited';

/** 저장된 문자열에서 가 본 지역을 읽는다. 모르는 값은 버린다. */
export function parseVisited(raw: string | null): Set<RegionId> {
  const set = new Set<RegionId>();
  if (!raw) return set;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return set;
    for (const id of data) if (REGIONS.some((r) => r.id === id && r.mapId)) set.add(id as RegionId);
  } catch {
    // 깨진 저장은 버린다.
  }
  return set;
}

export function serializeVisited(visited: Set<RegionId>): string {
  return JSON.stringify(REGIONS.map((r) => r.id).filter((id) => visited.has(id)));
}
