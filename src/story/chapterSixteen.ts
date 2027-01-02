import { CLIMB_FROM, DRY_GULLY, FOOTPRINT_AT, GULLY_ENTRY, GULLY_ROCKS_FRONT, SLOPE_RETRY, STAIRS_AT } from '../world/dryGully.ts';
import { BARRACKS_DESK, GRABEN_BARRACKS } from '../world/graben.ts';
import { GRABEN_CAMP } from '../world/grabenCamp.ts';
import { GRABEN_STREET } from '../world/grabenStreet.ts';
import { HOSPICE_WARD } from '../world/hospiceRooms.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { PATROL_FIRE, PLATEAU_FOOT } from '../world/plateauFoot.ts';
import { FIELD_MIRRORS, SUNLIT_VILLAGE } from '../world/sunlitVillage.ts';
import { chapterFifteenNpcs, RELIEF_AT } from './chapterFifteen.ts';
import { RAZEN_ON_STREET } from './chapterFourteen.ts';
import { hero, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import {
  chapterSixteenDone, chapterSixteenStarted, gullyStep, irisWithLetter, jornVisit, kairenAtDesk, linesStep, patrolSupper, routeStep, sparrowStep, wardMemory, waterStep,
} from './chapterSixteenSteps.ts';
import { WARD_AT_NIGHT } from './chapterTen.ts';
import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';

/**
 * 16장 「참새 세 마리」 (docs/story-part4.md 제16장): 리네아가 보낸 종이 석 장, 벽 위를 지나는 검은 떼, 막혔다던 골과 끊긴 계단.
 * 사람과 자리, 살펴보는 자리의 대사, 평소 말. 단계는 chapterSixteenSteps.ts, 놀이의 규칙은 sparrowOverlay.ts·threeLines.ts·fasterRoute.ts·waterYoke.ts·gullyFollow.ts,
 * 싸움은 combat/rollingSlope.ts. 시아가 리네아를 찾아왔다는 것은 시온과 이리스만 안다.
 */
type Folk = Omit<NpcDef, 'x' | 'y'>;
const FOLK = {
  iris: { id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris' },
  kairen: { id: 'kairen', name: '카이렌', role: '그라벤 기사단장', skin: 'graben-folk', visualSkin: 'kairen', height: 158, dialogue: 'npc-kairen' },
} satisfies Record<string, Folk>;
const stand = (id: keyof typeof FOLK, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], x: at.x, y: at.y, facing });

// ---------------------------------------------------------------- 자리

const IRIS_AT_DESK: Point = { x: BARRACKS_DESK.x - 110, y: BARRACKS_DESK.y + 70 };
const KAIREN_AT_DESK: Point = { x: 700, y: 520 };
/** 라젠의 값을 옆에서 못 듣는 척하는 자리 */
const IRIS_BY_RAZEN: Point = { x: RAZEN_ON_STREET.x - 260, y: RAZEN_ON_STREET.y + 70 };
/** 숙소에 들어서는 자리 (낮으로 넘어온 뒤) */
export const BARRACKS_BY_DAY: Point = { x: 820, y: 700 };
/** 거울 밭 옆, 지도를 편 탁자 */
export const MAP_TABLE: Point = { x: FIELD_MIRRORS[1]!.x + 10, y: 1330 };
export const VILLAGE_DUSK_AT: Point = { x: RELIEF_AT.x - 160, y: RELIEF_AT.y + 90 };
export const VILLAGE_MORNING_AT: Point = { x: MAP_TABLE.x - 220, y: MAP_TABLE.y + 90 };
/** 순찰조의 모닥불: 이리스가 밥을 하는 자리와 시온이 앉는 자리 */
const IRIS_COOKS: Point = { x: PATROL_FIRE.x + 110, y: PATROL_FIRE.y + 30 };
export const PATROL_SUPPER_AT: Point = { x: PATROL_FIRE.x - 120, y: PATROL_FIRE.y + 70 };
export const STAIRS_FRONT: Point = { x: STAIRS_AT.x, y: STAIRS_AT.y + 76 };
/** 물지게를 세워 둔 비탈 아래 */
export const WATER_YOKE_AT: Point = { x: 720, y: 1700 };
/** 물지게를 지고 오르는 비탈길: 물가에서 모닥불 곁의 한나까지 */
export const YOKE_PATH: readonly Point[] = [WATER_YOKE_AT, { x: 800, y: 1600 }, { x: 815, y: 1430 }, { x: 850, y: 1300 }, { x: 880, y: 1200 }];
/** 청사 곁에 편 거리 지도 */
export const ROUTE_MAP_AT: Point = { x: 700, y: 800 };

/** 마을, 병실, 벽 밑에서 보내는 동안 쓰러지거나 이어 하면 다시 설 자리 */
export function chapterSixteenRestart(state: QuestState): { readonly map: MapId; readonly at: Point; readonly name: string } | undefined {
  const at = (map: MapId, point: Point, name: string) => ({ map, at: { ...point }, name });
  if (wardMemory(state)) return at(HOSPICE_WARD, WARD_AT_NIGHT, '하얀 샘 치유원 병실');
  if (jornVisit(state)) return linesStep(state) === 2 ? at(SUNLIT_VILLAGE, VILLAGE_DUSK_AT, '요른의 집 마당') : at(SUNLIT_VILLAGE, VILLAGE_MORNING_AT, '해받이 마을 거울 밭');
  if (patrolSupper(state)) return at(PLATEAU_FOOT, PATROL_SUPPER_AT, '순찰조의 모닥불');
  switch (gullyStep(state)) {
    case 2: return at(DRY_GULLY, GULLY_ENTRY, '마른 물골 어귀');
    case 3: return at(DRY_GULLY, { x: FOOTPRINT_AT.x + 120, y: FOOTPRINT_AT.y + 90 }, '마른 물골의 벽 밑');
    case 4: return at(DRY_GULLY, SLOPE_RETRY, '구르는 비탈 아래');
    case 5: return at(DRY_GULLY, { x: STAIRS_FRONT.x - 160, y: STAIRS_FRONT.y + 160 }, '비탈 위');
    default: return undefined;
  }
}

// ---------------------------------------------------------------- 사람

/** 요른이 선 자리 곁 (신호대 곁에 서기도 하고 집 앞에 서기도 한다) */
function besideJorn(state: QuestState): Point {
  const jorn = chapterFifteenNpcs(state, SUNLIT_VILLAGE).find(n => n.id === 'jorn');
  return { x: (jorn?.x ?? RELIEF_AT.x) + 150, y: (jorn?.y ?? RELIEF_AT.y) + 60 };
}

/** 16장이 세우는 사람 (story/chapterTwo.ts가 더한다. 제자리에서 빼는 것은 chapterEleven.ts·chapterTwelve.ts) */
export function chapterSixteenNpcs(state: QuestState, map: MapId): NpcDef[] {
  if (!chapterSixteenStarted(state)) return [];
  const lines = linesStep(state);
  switch (map) {
    case GRABEN_BARRACKS:
      if (irisWithLetter(state)) return [stand('iris', IRIS_AT_DESK, 'right')];
      return kairenAtDesk(state) ? [stand('kairen', KAIREN_AT_DESK), stand('iris', { x: KAIREN_AT_DESK.x + 210, y: KAIREN_AT_DESK.y + 50 }, 'left')] : [];
    case GRABEN_STREET: return lines === 0 || lines === 1 ? [stand('iris', IRIS_BY_RAZEN, 'right')] : [];
    case SUNLIT_VILLAGE:
      if (lines === 2) return [stand('iris', besideJorn(state), 'left')];
      return lines === 3 ? [stand('iris', { x: MAP_TABLE.x + 150, y: MAP_TABLE.y + 10 }, 'left')] : [];
    case PLATEAU_FOOT: return patrolSupper(state) ? [stand('iris', IRIS_COOKS, 'left')] : [];
    default: return [];
  }
}

/** 마른 물골에서 이리스가 손님 동료로 함께 걷는지. 떼를 따라 걷는 동안에는 무대가 그늘마다 세운다(stages/dryGully.ts). */
export const irisInGully = (state: QuestState, map: MapId): boolean => {
  const step = gullyStep(state);
  return map === DRY_GULLY && step !== undefined && step >= 3 && step <= 5;
};
/** 무대가 숨기고 옮기는 이리스 */
export const irisInShade = (at: Point): NpcDef => stand('iris', at, 'up');

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 110, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });
const DESK_FRONT: Point = { x: BARRACKS_DESK.x, y: BARRACKS_DESK.y + 55 };
export const RAZEN_PRICE_ID = 'story-razen-price';
const ROWS: readonly (readonly [(state: QuestState) => number | undefined, readonly SpotRow[]])[] = [
  [sparrowStep, [
    { step: 1, map: GRABEN_BARRACKS, at: spot('sparrow-letter', DESK_FRONT, 130) },
    { step: 2, map: GRABEN_BARRACKS, at: spot('sparrow-overlay', DESK_FRONT, 130) },
  ]],
  [linesStep, [
    { step: 1, map: GRABEN_STREET, at: spot('razen-price', RAZEN_ON_STREET, 190) },
    { step: 3, map: SUNLIT_VILLAGE, at: spot('three-lines', { x: MAP_TABLE.x, y: MAP_TABLE.y + 40 }) },
  ]],
  [gullyStep, [
    { step: 1, map: PLATEAU_FOOT, at: { ...spot('gully-rocks', GULLY_ROCKS_FRONT, 170), needs: 'shatter' } },
    { step: 3, map: DRY_GULLY, at: spot('small-footprint', FOOTPRINT_AT, 80) },
    { step: 5, map: DRY_GULLY, at: spot('broken-stairs', STAIRS_FRONT, 190) },
  ]],
  [routeStep, [{ step: 0, map: GRABEN_STREET, at: spot('faster-route', ROUTE_MAP_AT) }]],
  [waterStep, [{ step: 0, map: GRABEN_CAMP, at: spot('water-yoke', WATER_YOKE_AT) }]],
];
export const chapterSixteenSpots = (state: QuestState, map: MapId): Interactable[] => ROWS.flatMap(([step, rows]) => spotsAt(rows, step(state), map));
export const CHAPTER_SIXTEEN_SPOT_LABELS: Record<string, string> = {
  'story-sparrow-letter': '◆ 리네아의 편지', 'story-sparrow-overlay': '◆ 얇은 종이 석 장', [RAZEN_PRICE_ID]: '◆ 소식 값',
  'story-three-lines': '◆ 펼친 지도', 'story-gully-rocks': '◆ 바람이 새는 돌 더미', 'story-small-footprint': '◆ 굳은 진흙 위의 발자국',
  'story-broken-stairs': '◆ 벽에 깎은 계단', 'story-faster-route': '◆ 거리 지도', 'story-water-yoke': '◆ 물지게',
};

const iris = (text: string): DialogueLine => say('iris', '이리스', text);
const linea = (text: string): DialogueLine => say('linea', '리네아', text);
const razen = (text: string): DialogueLine => say('razen', '라젠', text);

export const CHAPTER_SIXTEEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-sparrow-letter': [
    scene('리네아의 편지', '「시온에게. 나 잘 있어. 밥도 잘 먹어. 창가에 앉아 있으면 할 일이 별로 없어서, 옛날 메모를 옮겨 적어 봤어. 창가에서 읽어.」'),
    scene('리네아의 편지', '비칠 만큼 얇은 종이가 석 장 더 들어 있다. 장마다 날씨 한 줄, 작은 달력, 그리고 참새.'),
    iris('맑음. 참새 셋. 흐림. 참새 셋. …이게 다야?'),
    hero('리네아는 창가 메모를 아무한테나 안 보여 줘. 그걸 석 장이나 보냈어.'),
    iris('근데 참새가 다 똑같이 생겼다? 셋 다 고개를 오른쪽으로 돌렸어.'),
    hero('…「창가에서 읽어」.'),
  ],
  // 놀이와 흥정은 무대가 연다(world/stages/chapterSixteen.ts). 무대가 없을 때만 이 한 줄이 보인다.
  'story-sparrow-overlay': [scene('얇은 종이 석 장', '창에 대니 획과 점이 비친다.')],
  [RAZEN_PRICE_ID]: [scene('소식 값', '라젠이 손바닥을 내민다. 삼백, 아니면 얘기 하나.')],
  'story-three-lines': [scene('펼친 지도', '흔적 넷이 적힌 지도가 펼쳐져 있다.')],
  'story-faster-route': [scene('거리 지도', '편지 여섯 통이 갈 집에 표시가 되어 있다.')],
  'story-water-yoke': [scene('물지게', '물통 둘이 가득 차 있다.')],
  'story-gully-rocks': [
    scene('돌 더미', '이리스가 등을 기대던 돌이 한 번에 갈라진다. 안쪽에서 마른 흙냄새가 밀려 나온다.'),
    iris('바람이 나와. …막힌 골에서 바람이 왜 나와?'),
    hero('안 막혔으니까.'),
  ],
  'story-small-footprint': [
    scene('굳은 진흙', '떼는 사람이 못 오르는 벽을 타고 사라졌다. 큰 발톱 자국 사이에 작은 신발 자국이 하나 있다.'),
    { ...scene('작은 신발 자국', '가장자리가 부스러지고 먼지가 앉았다.'), illustration: 'chapter16-footprint' },
    hero('…시아 신발이야. 뒤축이 한쪽만 닳았어. 맨날 그쪽으로 뛰거든.'),
    iris('언제 거야?'),
    hero('오래됐어. 그래도 두 발로 서 있었어. 자기 발로.'),
    scene('마른 물골', '비탈 위에서 새 떼가 한꺼번에 날아오르는 소리가 난다.'),
    iris('매다! 떼가 지나가서 놀랐나 봐. 저것들 날면 꼭 돌을 떨어뜨려. 조심해!'),
  ],
  'story-broken-stairs': [
    iris('…계단? 여기에 왜 계단이 있어?'),
    hero('모르던 거야?'),
    iris('벽 밑을 그렇게 돌았는데, 처음 봐.'),
    scene('벽에 깎은 계단', '사람이 깎은 계단이 벽을 따라 올라간다. 중간이 무너져 건너편으로 이어지는 것이 보이지만, 뛰어서는 닿지 않는다.'),
    scene('첫 단', '옆면에 낀 이끼를 손으로 문지른다. 그 밑에서 도장이 나온다. 그라벤의 문장이다.'),
    iris('우리 거네. …우리 건데, 왜 아무도 말 안 해 줬지.'),
    hero('카이렌 님한테 물어보자.'),
  ],
};

// ---------------------------------------------------------------- 맵에 들어설 때의 안내 문구

const HINTS: readonly { readonly map: MapId; readonly step: (state: QuestState) => number | undefined; readonly lines: Readonly<Record<number, string>> }[] = [
  { map: GRABEN_STREET, step: sparrowStep, lines: { 0: '종탑 거리 · 서기관이 편지를 들고 뛰어다닌다' } },
  { map: GRABEN_BARRACKS, step: sparrowStep, lines: { 1: '기사단 숙소 · 책상에서 리네아의 편지를 읽자', 2: '기사단 숙소 · 창가 책상에서 얇은 종이를 겹쳐 보자', 4: '기사단 숙소 · 이리스가 창가에 있다' } },
  { map: GRABEN_STREET, step: linesStep, lines: { 0: '종탑 거리 · 라젠에게 새 소식을 묻자', 1: '종탑 거리 · 라젠이 소식 값을 기다린다' } },
  { map: SUNLIT_VILLAGE, step: linesStep, lines: { 2: '해받이 마을의 저녁 · 요른이 기다린다', 3: '해받이 마을의 아침 · 거울 밭 옆 탁자에 지도를 폈다' } },
  { map: GRABEN_BARRACKS, step: linesStep, lines: { 4: '기사단 숙소 · 카이렌이 서류를 보고 있다' } },
  { map: PLATEAU_FOOT, step: gullyStep, lines: { 0: '벽 밑 길의 저녁 · 모닥불에서 짠 냄새가 난다', 1: '벽 밑 길의 저녁 · 모닥불 북동쪽 돌 더미에서 바람이 샌다' } },
  { map: DRY_GULLY, step: gullyStep, lines: {
    2: '마른 물골 · 떼가 멈칫하면 바위 그늘로 숨자', 3: '마른 물골 · 떼가 사라진 벽 밑을 살피자',
    4: '마른 물골 · 북동쪽 비탈에서 돌이 굴러 내려온다', 5: '마른 물골 · 비탈 위 벽에 뭔가 있다',
  } },
  { map: GRABEN_BARRACKS, step: gullyStep, lines: { 6: '기사단 숙소 · 카이렌에게 계단을 물어보자' } },
  { map: GRABEN_CAMP, step: waterStep, lines: { 0: '성벽 밖 야영지 · 비탈 아래에 물지게가 있다' } },
];

/** 16장이 이 맵에서 할 일을 알려 줄 때의 문구 */
export function chapterSixteenHint(state: QuestState, map: MapId): string | undefined {
  for (const { map: where, step, lines } of HINTS) {
    const line = where === map ? lines[step(state) ?? -1] : undefined;
    if (line) return line;
  }
  return undefined;
}

// ---------------------------------------------------------------- 무대와 놀이가 쓰는 대사

/** 「겹쳐 보기」 (world/tableGames/SparrowTable.ts) */
export const SPARROW_TABLE_TEXT = {
  hint: '이리스: 참새 부리부터 맞춰 봐!',
  miss: '이리스: 음… 참새가 아홉 마리로 보이는데?',
  done: [
    scene('겹친 편지', '석 장의 참새가 하나로 겹친다. 흩어져 있던 획이 모여 글자가 된다. 「시아가 왔었다」.'),
    iris('…시아? 네 동생?'),
    hero('응.'),
    scene('겹친 편지', '작은 달력 셋도 겹쳤다. 석 장의 점이 한데 만나는 밤이 셋이다.'),
    hero('(첫 장은 꽃이 시든 날. 둘째 장은 창문 끈이 다시 묶인 날. 셋째 장은 반점이 번지지 않고 몸이 편했던 날. …셋이 한꺼번에 온 밤이, 세 번.)'),
    hero('(리네아. 이걸 언제 알았어.)'),
  ] satisfies DialogueLine[],
} as const;

/** 병실의 기억 (world/stages/wardMemory.ts). 시온이 본 것이 아니라, 편지 너머에서 있었던 일이다. */
export const WARD_MEMORY_LINES: readonly DialogueLine[] = [
  scene('치유원 병실', '창틀에 미렐이 꽂아 둔 꽃이 있다.'),
  say('mirel', '미렐', '이 꽃, 오래가네요. 벌써 이레째예요.'),
  linea('…그러게요. 여기 와서는 하루도 안 시들었네.'),
  { ...scene('리네아', '리네아가 웃다가 멈춘다. 베개 밑에서 일기장을 꺼내 앞쪽으로, 자꾸 앞쪽으로 넘긴다.'), illustration: 'chapter16-journal-open' },
  linea('꽃이 시든 날. 끈이 다시 묶인 날. …반점이 번지지 않고 몸이 편했던 날.'),
  { ...scene('리네아의 일기장', '손가락이 같은 날짜에서 멈춘다. 한 번. 두 번. 세 번.'), illustration: 'chapter16-journal-found' },
  linea('꿈인 줄 알았는데. 「언니, 등불은 나중에 같이 띄우자」.'),
  linea('두 번 감고, 끝은 안쪽으로. …그렇게 묶는 애는 하나밖에 없잖아.'),
  say('lily-priest', '순례 사제', '그라벤으로 가는 편지는 성에서 먼저 뜯어본다오. 급한 말은 안 적는 게 좋소.'),
  linea('괜찮아요. 참새 얘기만 쓸 거예요.'),
];

/** 라젠의 값 (stages/grabenStreet.ts) */
export const RAZEN_PRICE = 300;
const RAZEN_NEWS: readonly DialogueLine[] = [
  razen('너머로 간 줄 알았던 놈들이, 가장자리에 있다더라.'),
  hero('하얀 샘에서도 들었어요. 다들 술 취한 소리라던데.'),
  razen('안 취했던 거지. 한 번 지나간 게 아니라 눌러산대.'),
  hero('가장자리 어디요?'),
  razen('거기까진 나도 못 샀어. 네 동생이 어디 있는지도 몰라. 아는 만큼만 파는 게 규칙이야.'),
  razen('덤 하나. 그 벽을 밤마다 보는 사람이 있잖아. 비가 와도, 다리를 다쳐도, 하루도 안 빼먹고.'),
  hero('…요른 아저씨.'),
  iris('나 오늘부터 이틀 쉬어. 사람을 구한 기사는 이틀을 쉰다! 이번엔 내가 신청했어. 가자, 시온.'),
];
export const RAZEN_PRICE_TEXT = {
  title: '라젠의 소식 값', hint: '어느 쪽이든 같은 소식을 듣는다', pay: `${RAZEN_PRICE}골드를 낸다`, tell: '시아 이야기를 한다',
  short: [razen('주머니가 가볍네. 그럼 얘기로 해. 얘기는 안 무겁잖아.')] satisfies DialogueLine[],
  paid: [razen('깔끔하네. …동생 얘기는 안 물을게. 비싸 보여서.'), ...RAZEN_NEWS],
  told: [
    razen('동생. 어떤 애야?'),
    hero('…제일 먼저 뛰어가고, 제일 먼저 배고프다고 해요. 지는 사람이 설거지하자고 해 놓고, 지면 내가 발을 걸었다고 우겨요.'),
    razen('…그건 삼백보다 비싸네. 거스름돈이 없는데.'),
    ...RAZEN_NEWS,
  ],
} as const;

/** 「세 줄이 만나는 곳」 (world/tableGames/LinesTable.ts) */
export const LINES_TABLE_TEXT = {
  opening: [
    { ...scene('거울 밭 옆 탁자', '지도를 펴고 본 것들을 하나씩 옮긴다. 벽 밑 길의 발자국, 채석장, 요른의 공책, 휜 거울 테.'), illustration: 'chapter16-notebook' },
    iris('석공 아저씨가 알려 줬어. 채석장 턱에 이런 게 있더래. 그 짐승 옆구리에 있던 거랑 똑같지?'),
    hero('넷 중에 하나는 다른 놈 거야. 모양이 달라.'),
  ] satisfies DialogueLine[],
  wrong: '이리스: 그건 나란한 줄이 있잖아. 모양이 혼자 다른 걸 찾아봐!',
  sorted: '맞다. 굵고 깊은 자국은 저번에 쓰러뜨린 놈 것이다. 이제 남은 셋의 방향을 맞추자',
  done: [
    scene('펼친 지도', '줄 셋이 한 점에서 만난다. 벽 밑 길의 모닥불 바로 옆이다.'),
    iris('잠깐, 여기 우리 모닥불 자리잖아! 그 옆 돌 더미!'),
    hero('돌 더미?'),
    iris('막힌 골이야. 순찰 지도에 「막힘」이라고 적혀 있어. 내가 들어오기 전부터.'),
  ] satisfies DialogueLine[],
} as const;

/** 「따라 걷기」 (stages/dryGully.ts) */
export const FOLLOW_TEXT = {
  opening: [
    scene('마른 물골', '달빛 아래, 검은 것들이 벽 위에서 줄지어 내려온다. 돌 하나 구르지 않는다.'),
    iris('(작게) 너희 마을에 왔던 게, 저거야?'),
    hero('…응.'),
    iris('지금 베면, 어디로 가는지는 영영 몰라.'),
    hero('알아. …따라가자.'),
  ] satisfies DialogueLine[],
  caught: [
    scene('검은 떼', '떼가 걸음을 멈추고 이쪽을 본다. 덤비지 않는다. 그저 본다.'),
    iris('(작게) 물러나자. 멈추면 곧 돌아본다는 거야. 그 전에 그늘로!'),
  ] satisfies DialogueLine[],
  shade: ['이리스: (작게) 맨 뒤에 선 놈이 돌아봐. 멈칫하면 숨어', '이리스: (작게) 좋아. 앞을 보고 걸으면 다음 바위로!', '이리스: (작게) 거의 다 왔어'],
  done: [
    scene('검은 떼', '떼가 벽을 타고 하나씩 올라간다. 마지막 하나가 어둠 속으로 사라진다.'),
    hero('…없어. 에반 할아버지가 봤다던 놈. 한가운데서, 등에 뭘 지고 천천히 가던.'),
    iris('그럼 지금 동생은….'),
    hero('여기 없어. 다른 데 있는 거야.'),
  ] satisfies DialogueLine[],
} as const;

/** 「구르는 비탈」 (scenes/game/encounters/RollingSlope.ts) */
export const SLOPE_DONE_LINES: readonly DialogueLine[] = [
  scene('비탈', '마지막 돌덩이가 굴러 내려가고, 매들이 벽 너머로 날아간다.'),
  iris('휴. 굴러오는 건 피하고, 뒤집힌 건 때리고. 요령 생겼지?'),
  hero('네가 매를 끌어내려 줘서 살았어. …저 위에, 뭐가 있다.'),
];

/** 「반나절보다 빠른 길」 (world/tableGames/RouteTable.ts) */
export const ROUTE_TABLE_TEXT = {
  stuck: '더 갈 길목이 없다. 청사에서 다시 짜 보자',
  blocked: '그 길목은 짐수레로 막혔다', far: '거기까지는 바로 이어지는 길목이 없다', visited: '이미 편지를 돌린 집이다',
  done: [
    scene('종탑 거리', '서기관과 나란히 뛴다. 종탑지기, 의무실, 빵집… 마지막 편지를 건넬 때까지 종은 울리지 않는다.'),
  ] satisfies DialogueLine[],
} as const;

// ---------------------------------------------------------------- 평소 말

/** 14장에서 부탁한 탁본은 아직 오지 않았다 (5부에서 온다) */
const ROWEN_LETTER: readonly DialogueLine[] = [
  hero('로웬에서 온 편지는 아직이에요?'),
  say('graben-clerk', '서기관', '아직입니다. 강과 고개를 넘어야 하는 길이라 기한을 적을 수가 없습니다. 닿으면 제가 먼저 뛰겠습니다.'),
];

const AFTER: Partial<Record<NpcId, readonly [speaker: string, text: string]>> = {
  iris: ['이리스', '순찰 지도 새로 그리자고 했어. 「막힘」 자리에 뭘 적을지는 아직 못 정했대. …일단 밥부터 먹고 정하자.'],
  kairen: ['카이렌', '물을 곳에 물었습니다. 답을 기다리고 있습니다. 답이 오면 시온 님께 먼저 말씀드리겠습니다.'],
  razen: ['라젠', '돌아왔네. 벽 밑은 밤에 춥지? …뭘 봤는지는 안 물어. 물으면 내가 값을 내야 하거든.'],
};

/** 겹친 편지를 읽은 시온이 병실에 찾아왔을 때. 미렐이 곁에 있으니 작게 말하고, 시아가 어디 있는지는 둘 다 모른다 */
const LINEA_KNOWS: readonly DialogueLine[] = [
  linea('(작게) …겹쳐 봤구나. 얼굴에 다 쓰여 있어.'),
  hero('(작게) 응, 창에 대고. 이리스 말고는 아무한테도 말 안 했어.'),
  linea('(작게) 잘했어. 여기서도 나만 알아. 꽃은 오늘도 안 시들었고.'),
  linea('그러니까 앉아. 남들 듣는 데서는 참새 얘기만 하자.'),
];
const LINEA_HEARS: readonly DialogueLine[] = [
  hero('(작게) 발자국을 봤어. 작은 거. 오래됐는데, 혼자 서 있었어.'),
  linea('(작게) …업혀 간 게 아니라?'),
  hero('(작게) 응. 자기 발로.'),
  linea('그럼 됐어. 제일 먼저 뛰어가는 애잖아. …우리가 따라가면 돼.'),
];

export function chapterSixteenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (!chapterSixteenStarted(state)) return undefined;
  const lines = linesStep(state), gully = gullyStep(state);
  const after = chapterSixteenDone(state) ? AFTER[npc] : undefined;
  if (after) return [say(npc, ...after)];
  switch (npc) {
    case 'linea': return chapterSixteenDone(state) ? [...LINEA_HEARS] : sparrowStep(state) === Infinity ? [...LINEA_KNOWS] : undefined;
    case 'iris': return [iris('밥 먹었어? …아니, 진짜로 묻는 거야.')];
    case 'kairen':
      return [say(npc, '카이렌', gully !== undefined ? '밤 순찰은 이리스 경과 시온 님 조입니다. 벽 밑의 밤은 깁니다. 불을 꺼뜨리지 마십시오.'
        : lines === 2 || lines === 3 ? '해받이 마을에 가시는 길이면 해 지기 전에 닿으십시오. 숙소 등불은 켜 두겠습니다.'
        : lines !== undefined ? '종탑 거리의 라젠을 만나고 오십시오. 무리 소식이 있다면 반드시 짚어 두어야 합니다.'
        : '하얀 샘에서 편지가 왔다고 들었습니다. 좋은 소식이기를 바랍니다.')];
    case 'razen':
      if (lines === undefined) return undefined;
      return [razen(lines <= 1 ? '삼백. 아니면 얘기 하나. 어느 쪽이든 새 소식이야.' : '가장자리까지가 내가 아는 전부야. 그 뒤는 네가 가서 나한테 팔아.')];
    case 'jorn': return jornVisit(state) || lines === 4 || gully !== undefined ? [say(npc, '요른', gully !== undefined ? '벽 밑에 갔었냐. 공책에 적어 뒀다. 불빛 둘, 하고.' : '적어 둔 건 다 보여 줬다. 국 먹고 가라.')] : undefined;
    case 'graben-clerk':
      if (routeStep(state) === Infinity && !chapterSixteenDone(state)) return [say(npc, '서기관', '정오 종이 울리기 전에 끝난 것은 오늘이 처음입니다. 남는 시간 칸을 새로 그었습니다. 아직은 비어 있습니다.')];
      return [say(npc, '서기관', '하얀 샘으로 보내실 편지는 제 책상에 바로 두십시오. 검사 책상까지는 제가 뛰겠습니다.'), ...ROWEN_LETTER];
    // 통금 밤에 본 일(12장)은 브람이 먼저 꺼낼 때까지 묻지 않는다. 무슨 일인지는 여기서 밝히지 않는다.
    case 'bram': return lines === undefined ? undefined
      : [say(npc, '브람', '물어볼 게 있는 얼굴이군. …아직 말할 때가 아니다. 때가 되면 내가 먼저 꺼내마.'), hero('네. 기다릴게요.')];
    case 'lily-priest': return sparrowStep(state) !== Infinity ? undefined
      : [say(npc, '순례 사제', '편지는 잘 닿았소? 나는 봉투만 맡았다오. 뭐라고 쓰셨는지는 묻지 않으리다.'), hero('네, 잘 받았어요. 고맙습니다, 사제님.')];
    case 'hanna': return waterStep(state) === Infinity ? [say(npc, '한나', '요즘은 저도 박자를 세면서 올라와요. 하나, 둘. 그래도 한 통 하고 조금 더예요.')] : undefined;
    case 'pio': return waterStep(state) === Infinity ? [say(npc, '피오', '형, 나도 물통 하나 졌어! 반 통짜리! …반의 반 통 됐어.')] : undefined;
    default: return undefined;
  }
}

/** 떼가 벽을 타기 시작하는 자리 곁, 이리스와 함께 지켜보는 곳 */
export const WATCH_CLIMB_AT: Point = { x: CLIMB_FROM.x + 360, y: CLIMB_FROM.y + 260 };
