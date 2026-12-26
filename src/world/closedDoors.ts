import type { Interactable } from './interactables.ts';

/**
 * 이름이 붙었거나 문이 그려진 건물 가운데 아직 들어갈 수 없는 곳의 「닫힌 문」.
 * 문 앞에 서면 살펴보기 버튼이 뜨고, 누르면 그 건물에 맞는 알림 한 줄만 띄운다(대화창 없이).
 *
 * `interiorPlanned`가 true인 건물은 안으로 들어가는 것이 자연스러워 나중에 실내를 만들 곳이다
 * (docs/story-chapter5.md 「나중에 만들 실내」). 실내를 만들면 그 건물의 줄을 지우고
 * 대신 문(`enter`)을 단다. false인 곳은 남의 집·헛간처럼 닫혀 있는 것이 자연스러운 곳이다.
 */
export interface ClosedDoor {
  readonly id: string;
  readonly map: ClosedDoorMap;
  /** 문 자리(땅 위, 건물 그림 아래 가운데 근처) */
  readonly x: number;
  readonly y: number;
  /** 머리 위 표시 글 */
  readonly name: string;
  /** 눌렀을 때 띄우는 알림 */
  readonly text: string;
  readonly interiorPlanned: boolean;
}

export type ClosedDoorMap =
  | 'willow-village' | 'pond-village' | 'jaeneomi-station'
  | 'white-spring-town' | 'lily-herb-garden' | 'graben';

/** 다른 건물 문과 같은 높이: 건물 그림의 바닥(발 자리)에서 43px 아래 */
const DOOR_DROP = 43;
const door = (
  id: string, map: ClosedDoorMap, prop: { x: number; y: number },
  name: string, text: string, interiorPlanned: boolean,
): ClosedDoor => ({
  id: `closed-${id}`, map, x: prop.x, y: prop.y + DOOR_DROP, name, text, interiorPlanned,
});

export const CLOSED_DOORS: readonly ClosedDoor[] = [
  // 3장 버들목
  door('dona-house', 'willow-village', { x: 2805, y: 2440 }, '도나의 집',
    '도나의 집이다 · 주인 없이 들어갈 수는 없다', false),
  door('willow-house', 'willow-village', { x: 345, y: 3040 }, '닫힌 문',
    '누군가의 집이다 · 문이 닫혀 있다', false),
  // 3장 연못골
  door('odel-house', 'pond-village', { x: 880, y: 1120 }, '오델의 집',
    '촌장 오델의 집이다 · 오델은 대개 바깥 모닥불 곁에 있다', false),
  door('pond-house-east', 'pond-village', { x: 2800, y: 1340 }, '닫힌 문',
    '연못골 사람의 집이다 · 문이 닫혀 있다', false),
  door('pond-house-small', 'pond-village', { x: 2520, y: 1980 }, '닫힌 문',
    '연못골 사람의 집이다 · 문이 닫혀 있다', false),
  door('pond-house-south', 'pond-village', { x: 1350, y: 1990 }, '닫힌 문',
    '연못골 사람의 집이다 · 문이 닫혀 있다', false),
  door('pond-house-west', 'pond-village', { x: 560, y: 2090 }, '닫힌 문',
    '연못골 사람의 집이다 · 문이 닫혀 있다', false),
  // 4장 재너미 역참
  door('jaeneomi-stable', 'jaeneomi-station', { x: 1620, y: 2140 }, '마구간',
    '말 냄새와 건초 냄새가 난다 · 빗장이 걸려 있다', false),
  door('jaeneomi-cottage', 'jaeneomi-station', { x: 400, y: 900 }, '닫힌 문',
    '역참지기의 오두막이다 · 문이 닫혀 있다', false),
  // 5장 하얀 샘 성읍
  door('town-house-a', 'white-spring-town', { x: 1050, y: 2060 }, '닫힌 문',
    '성읍 사람의 집이다 · 문이 닫혀 있다', false),
  door('town-house-b', 'white-spring-town', { x: 1900, y: 2110 }, '닫힌 문',
    '성읍 사람의 집이다 · 문이 닫혀 있다', false),
  // 5장 약초밭
  door('herb-shed', 'lily-herb-garden', { x: 900, y: 700 }, '약초 헛간',
    '괭이와 말린 약초 다발이 걸려 있다 · 자물쇠가 채워져 있다', false),
  // 11장 그라벤 (성문 광장)
  door('graben-house-east', 'graben', { x: 1690, y: 600 }, '석공의 집',
    '문 앞에 돌가루가 하얗다 · 주인은 마당에 있다', false),
  door('graben-house-north', 'graben', { x: 880, y: 410 }, '닫힌 문',
    '「용건을 적어 아래 틈에 넣으시오」 · 종이가 몇 장 쌓여 있다', false),
];

/** 나중에 실내를 만들 건물(문서와 테스트가 읽는다) */
export const PLANNED_INTERIORS = CLOSED_DOORS.filter(d => d.interiorPlanned);

/** 한 맵의 닫힌 문을 살펴보기 자리로 */
export function closedDoorSpots(map: ClosedDoorMap): Interactable[] {
  return CLOSED_DOORS.filter(d => d.map === map).map(d => ({
    id: d.id, x: d.x, y: d.y, radius: 72, markerHeight: 163, reach: { rx: 85, up: 41, down: 58 },
    inspect: { label: d.name, text: d.text },
  }));
}
