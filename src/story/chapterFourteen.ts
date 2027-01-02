import { BARRACKS_DESK, GRABEN, GRABEN_BARRACKS } from '../world/graben.ts';
import { GRABEN_CAMP, GRABEN_CAMP_FIRE } from '../world/grabenCamp.ts';
import { GRABEN_STREET, STREET_BELL_TOWER } from '../world/grabenStreet.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { OLD_STONE, SIGNAL_STAND, SUNLIT_VILLAGE, SUPPER_TABLE } from '../world/sunlitVillage.ts';
import { hero, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import {
  chapterFourteenDone, chapterFourteenStarted, guestStep, ladleStep, letterStep, parcelStep, razenAtGraben, sunStep, towerNight, villageNight, vouching,
} from './chapterFourteenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import { LIGHT_WORDS_SPOT_ID } from './lightWords.ts';
import { OLD_LETTERS_SPOT_ID } from './oldLetters.ts';
import type { QuestState } from './quests.ts';
import { SOUP_SPOT_ID } from './soupTaste.ts';
import { VOUCH_SPOT_ID, WITNESS_TALK, type WitnessId } from './twoVouchers.ts';

/**
 * 14장 「반만 읽은 편지」 (docs/story-part3.md 제14장): 라젠의 보증인을 찾아 주고, 이리스의 고향 해받이 마을에 다녀와, 오래된 서신을 절반 읽는다.
 * 사람과 자리, 살펴보는 자리의 대사, 평소 말. 단계는 chapterFourteenSteps.ts, 퍼즐은 twoVouchers.ts·lightWords.ts·oldLetters.ts·soupTaste.ts,
 * 싸움은 combat/shutterWatch.ts와 scenes/game/encounters/ShutterWatch.ts.
 */
export type ChapterFourteenNpcId = 'jorn' | 'nora' | 'sun-villager-a' | 'sun-villager-b' | 'parcel-stranger';

type Folk = Omit<NpcDef, 'x' | 'y'>;
const FOLK = {
  jorn: { id: 'jorn', name: '요른', role: '해받이 마을의 신호대지기, 이리스의 아버지', visualSkin: 'jorn', height: 154, dialogue: 'npc-jorn' },
  nora: { id: 'nora', name: '노라', role: '해받이 마을 아이', visualSkin: 'nora', height: 114, dialogue: 'npc-nora' },
  'sun-villager-a': { id: 'sun-villager-a', name: '마을 사람', role: '해받이 마을 주민', visualSkin: 'sun-villager-a', height: 136, dialogue: 'npc-sun-villager' },
  'sun-villager-b': { id: 'sun-villager-b', name: '마을 사람', role: '해받이 마을 주민', visualSkin: 'sun-villager-b', height: 140, dialogue: 'npc-sun-villager' },
  'parcel-stranger': { id: 'parcel-stranger', name: '낯선 나그네', role: '두건을 눌러쓴 나그네', visualSkin: 'parcel-stranger', height: 146, dialogue: 'npc-parcel-stranger' },
  razen: { id: 'razen', name: '라젠', role: '정보상', height: 152, dialogue: 'npc-razen' },
  iris: { id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris' },
} satisfies Record<ChapterFourteenNpcId | 'razen' | 'iris', Folk>;
type FolkId = keyof typeof FOLK;
const stand = (id: FolkId, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], x: at.x, y: at.y, facing });

/** 14장에 세우는 사람 (그림 미리 읽기, 이름) */
export const CHAPTER_FOURTEEN_FOLK: readonly NpcDef[] = (Object.keys(FOLK) as FolkId[]).map(id => stand(id, { x: 0, y: 0 }));

// ---------------------------------------------------------------- 자리

/** 그라벤: 성벽에 기댄 라젠, 보증을 받는 자리, 광장에 들어온 라젠 */
export const RAZEN_AT_WALL: Point = { x: 1700, y: 1370 };
export const VOUCH_AT: Point = { x: 960, y: 1390 };
const RAZEN_IN_SQUARE: Point = { x: 1290, y: 600 };
/** 휴가를 여쭈러 함께 온 이리스 (카이렌 곁) */
const IRIS_BY_KAIREN: Point = { x: 600, y: 830 };
/** 종탑 거리: 라젠의 자리와 서신을 펴 놓는 곳 */
export const RAZEN_ON_STREET: Point = { x: 1500, y: 1400 };
export const LETTER_CLOTH: Point = { x: 1310, y: 1480 };
const IRIS_BY_TOWER: Point = { x: STREET_BELL_TOWER.x + 210, y: STREET_BELL_TOWER.y + 130 };
export const TOWER_NIGHT_AT: Point = { x: STREET_BELL_TOWER.x + 40, y: STREET_BELL_TOWER.y + 260 };
const TOWER_FRONT: Point = { x: STREET_BELL_TOWER.x, y: STREET_BELL_TOWER.y + 70 };
/** 야영지: 길목의 나그네, 한나의 국 솥 */
export const STRANGER_AT: Point = { x: 420, y: 1420 };
export const SOUP_POT: Point = { x: GRABEN_CAMP_FIRE.x + 125, y: GRABEN_CAMP_FIRE.y + 150 };

/** 해받이 마을 */
export const VILLAGE_ARRIVAL: Point = { x: 1720, y: 1560 };
/** 저녁을 먹고 밤에 신호대로 온 자리 (쓰러지면 여기서 다시 일어난다), 이튿날 아침 */
export const VILLAGE_NIGHT_AT: Point = { x: 2330, y: 1500 };
export const VILLAGE_MORNING_AT: Point = { x: 1700, y: 1620 };
const JORN_AT_HOUSE: Point = { x: 2020, y: 1970 };
const IRIS_AT_HOUSE: Point = { x: 1760, y: 1990 };
const IRIS_AT_MIRRORS: Point = { x: 1500, y: 1270 };
/** 밤의 신호대: 덧문을 잡은 이리스, 벽 밑에 거울을 비추는 요른 */
export const IRIS_AT_SHUTTER: Point = { x: SIGNAL_STAND.x - 95, y: SIGNAL_STAND.y - 40 };
export const JORN_AT_MIRROR: Point = { x: SIGNAL_STAND.x + 230, y: SIGNAL_STAND.y - 150 };
const VILLAGE_FOLK_AT = { a: { x: 900, y: 1130 }, b: { x: 1290, y: 1560 } } as const;

/** 해받이 마을 체류와 종탑의 밤에 쓰러지거나 이어 하면 다시 일어날 자리 */
export function chapterFourteenRestart(state: QuestState): { readonly map: MapId; readonly at: Point; readonly name: string } | undefined {
  if (villageNight(state)) return { map: SUNLIT_VILLAGE, at: { ...VILLAGE_NIGHT_AT }, name: '해받이 마을 신호대' };
  const sun = sunStep(state);
  if (sun === 2) return { map: SUNLIT_VILLAGE, at: { ...VILLAGE_ARRIVAL }, name: '해받이 마을' };
  if (sun !== undefined && sun >= 5 && sun <= 7) return { map: SUNLIT_VILLAGE, at: { ...VILLAGE_MORNING_AT }, name: '해받이 마을' };
  if (towerNight(state)) return { map: GRABEN_STREET, at: { ...TOWER_NIGHT_AT }, name: '그라벤 종탑 앞' };
  return undefined;
}

// ---------------------------------------------------------------- 사람

function villagePeople(step: number | undefined): NpcDef[] {
  if (step === undefined || step === Infinity) return [];
  const folk = [stand('sun-villager-a', VILLAGE_FOLK_AT.a, 'right'), stand('sun-villager-b', VILLAGE_FOLK_AT.b, 'up')];
  const jornHome = stand('jorn', JORN_AT_HOUSE, 'down-left');
  switch (step) {
    case 0: return [jornHome, stand('iris', IRIS_AT_HOUSE, 'right'), ...folk];
    case 1: return [jornHome, stand('iris', IRIS_AT_MIRRORS, 'up'), ...folk];
    case 2: return [stand('jorn', { x: SUPPER_TABLE.x - 130, y: SUPPER_TABLE.y + 10 }, 'right'), stand('iris', { x: SUPPER_TABLE.x + 140, y: SUPPER_TABLE.y + 10 }, 'left')];
    case 3: case 4: return [stand('iris', IRIS_AT_SHUTTER, 'down-right'), stand('jorn', JORN_AT_MIRROR, 'up-left')];
    case 5: return [{ ...stand('nora', { x: 1200, y: 1330 }, 'down-right'), storyAction: 'sun-song' }, stand('iris', { x: 1450, y: 1500 }, 'up-left'), { ...jornHome, x: OLD_STONE.x - 210, y: OLD_STONE.y + 130, facing: 'down' }, folk[0]!];
    case 6: return [stand('jorn', { x: OLD_STONE.x - 210, y: OLD_STONE.y + 130 }, 'right'), stand('iris', { x: OLD_STONE.x + 170, y: OLD_STONE.y + 150 }, 'left'), stand('nora', { x: 1200, y: 1330 }, 'down-right'), folk[0]!];
    default: return [stand('iris', { x: 470, y: 1430 }, 'right'), stand('jorn', { x: 700, y: 1370 }, 'left'), stand('nora', { x: 760, y: 1560 }, 'up-left'), folk[0]!];
  }
}

function razenAt(state: QuestState, map: MapId): NpcDef[] {
  if (!razenAtGraben(state) || towerNight(state)) return [];
  const step = guestStep(state) ?? 0;
  if (step === Infinity) return map === GRABEN_STREET ? [stand('razen', RAZEN_ON_STREET, 'down-left')] : [];
  return map === GRABEN ? [step < 2 ? stand('razen', RAZEN_AT_WALL, 'down-left') : stand('razen', RAZEN_IN_SQUARE, 'down')] : [];
}

/** 14장이 세우는 사람 (story/chapterTwo.ts가 더한다. 마을과 종탑에 가 있는 이리스를 거리에서 빼는 것은 chapterTwelve.ts) */
export function chapterFourteenNpcs(state: QuestState, map: MapId): NpcDef[] {
  switch (map) {
    case SUNLIT_VILLAGE: return villagePeople(sunStep(state));
    case GRABEN: return [...razenAt(state, map), ...(guestStep(state) === 4 ? [stand('iris', IRIS_BY_KAIREN, 'right')] : [])];
    case GRABEN_STREET: return towerNight(state) ? [stand('iris', IRIS_BY_TOWER, 'down-left')] : razenAt(state, map);
    case GRABEN_CAMP: return parcelStep(state) === 0 ? [stand('parcel-stranger', STRANGER_AT, 'right')] : [];
    default: return [];
  }
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 110, radius = 115): Interactable => ({ id, x: at.x, y: at.y, radius, markerHeight });
export const PARCEL_SPOT_ID = 'story-parcel-stranger';
const GUEST_ROWS: readonly SpotRow[] = [{ step: 1, map: GRABEN, at: spot(VOUCH_SPOT_ID, VOUCH_AT, 120) }];
const SUN_ROWS: readonly SpotRow[] = [
  { step: 2, map: SUNLIT_VILLAGE, at: spot('story-supper-table', { x: SUPPER_TABLE.x, y: SUPPER_TABLE.y + 44 }, 120) },
  { step: 3, map: SUNLIT_VILLAGE, at: spot(LIGHT_WORDS_SPOT_ID, { x: SIGNAL_STAND.x, y: SIGNAL_STAND.y + 50 }, 190, 120) },
  { step: 6, map: SUNLIT_VILLAGE, at: spot('story-old-stone', { x: OLD_STONE.x, y: OLD_STONE.y + 52 }, 264, 120) },
];
const LETTER_ROWS: readonly SpotRow[] = [
  { step: 1, map: GRABEN_STREET, at: spot(OLD_LETTERS_SPOT_ID, { x: LETTER_CLOTH.x, y: LETTER_CLOTH.y + 40 }, 90) },
  { step: 3, map: GRABEN_BARRACKS, at: spot('story-letter-desk', { x: BARRACKS_DESK.x, y: BARRACKS_DESK.y + 55 }, 130) },
  { step: 4, map: GRABEN_STREET, at: spot('story-bell-tower-night', TOWER_FRONT, 150, 125) },
];
const PARCEL_ROWS: readonly SpotRow[] = [{ step: 0, map: GRABEN_CAMP, at: spot(PARCEL_SPOT_ID, { x: STRANGER_AT.x, y: STRANGER_AT.y + 20 }, 215, 125) }];
const LADLE_ROWS: readonly SpotRow[] = [{ step: 0, map: GRABEN_CAMP, at: spot(SOUP_SPOT_ID, { x: SOUP_POT.x, y: SOUP_POT.y + 34 }, 100) }];

export const chapterFourteenSpots = (state: QuestState, map: MapId): Interactable[] => [
  ...spotsAt(GUEST_ROWS, guestStep(state), map), ...spotsAt(SUN_ROWS, sunStep(state), map), ...spotsAt(LETTER_ROWS, letterStep(state), map),
  ...spotsAt(PARCEL_ROWS, parcelStep(state), map), ...spotsAt(LADLE_ROWS, ladleStep(state), map),
];
export const CHAPTER_FOURTEEN_SPOT_LABELS: Record<string, string> = {
  [VOUCH_SPOT_ID]: '◆ 보증을 받는 자리', 'story-supper-table': '◆ 저녁상', [LIGHT_WORDS_SPOT_ID]: '◆ 신호대', 'story-old-stone': '◆ 옛 돌',
  [OLD_LETTERS_SPOT_ID]: '◆ 펼친 서신', 'story-letter-desk': '◆ 편지 쓰는 책상', 'story-bell-tower-night': '◆ 그라벤 종탑',
  [PARCEL_SPOT_ID]: '◆ 낯선 나그네', [SOUP_SPOT_ID]: '◆ 국 솥',
};

const iris = (text: string): DialogueLine => say('iris', '이리스', text);
export const jorn = (text: string): DialogueLine => say('jorn', '요른', text);
export const nora = (text: string): DialogueLine => say('nora', '노라', text);
const razen = (text: string): DialogueLine => say('razen', '라젠', text);
const stranger = (text: string): DialogueLine => say('parcel-stranger', '낯선 나그네', text);

export const CHAPTER_FOURTEEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-supper-table': [
    scene('저녁상', '국 세 그릇에서 김이 오른다. 이리스가 먼저 한 숟가락 뜬다.'),
    iris('…아버지. 짜.'),
    jorn('안 짜다.'),
    hero('(짜다.)'),
    jorn('짜냐.'),
    hero('…조금요. 맛있어요.'),
    jorn('거봐라.'),
    iris('조금이라잖아. 쟤는 예의가 있어서 조금이라고 하는 거야.'),
    scene('저녁상', '요른이 말없이 국을 비우고, 물을 한 그릇 다 마신다.'),
    iris('거봐.'),
    jorn('…해 진다. 신호대로 가자. 종탑에 답할 시간이다.'),
  ],
  'story-old-stone': [
    scene('옛 돌', '첫째 거울이 아침 해를 돌 위에 내려놓는다. 닳아서 민숭민숭하던 돌에 글자가 하나씩 떠오른다.'),
    hero('지붕 아래 점. 감은 눈, 발자국 둘, 문. …다 있어.'),
    iris('노래에서 매일 듣던 게 글자였다니. 나 이 돌 위에서 낮잠 잤는데.'),
    jorn('만져 봐라. 더 깊이 파인 데가 있다.'),
    scene('옛 돌', '손끝으로 훑자, 눈에는 똑같아 보이던 획 가운데 유독 깊은 것이 있다.'),
    jorn('이름이라더라. 이름은 깊게 눌러 쓴다고. 우리 할머니가.'),
    hero('이름은 깊게…. (적어 두자.)'),
    iris('그럼 여기 우리 집안 이름도 있어?'),
    jorn('있다. 못 읽을 뿐이다.'),
    scene('옛 돌', '글자 넷의 모양을 종이에 옮겨 그렸다.'),
  ],
  'story-letter-desk': [
    { ...scene('숙소 책상', '촛불을 켜고 종이를 편다. 받는 사람은 로웬의 베르넬.'), illustration: 'chapter14-letter-desk' },
    hero('"베르넬 씨. 지난번에 베껴 주신 서신, 반은 읽었어요. 나머지 반은 이름이 빠져서 못 읽는대요."'),
    hero('"이름은 깊게 눌러 쓴 글자라서, 모양만 옮기면 안 보인대요. 원본을 탁본으로 떠 주실 수 있어요?"'),
    hero('"급한 건 아니에요."'),
    scene('숙소 책상', '펜이 멈춘다. …깨어나거든, 그 아이를 이곳으로 데려오라.'),
    hero('(오르웬 씨가 그랬지. "우물 곁의 아이인가." 나한테.)'),
    hero('(그 아이가 나야? …리네아야?)'),
    { ...scene('숙소 책상', '한참 뒤에 마지막 줄을 고쳐 쓴다. "조금 급해요."'), illustration: 'chapter14-letter-desk' },
    hero('"어머니께는 잘 먹고 있다고 전해 주세요. 국이 짰던 것만 빼고요."'),
    scene('숙소 책상', '창밖에서 이리스가 돌멩이 대신 솔방울을 던진다. 종탑에 올라갈 시간이다.'),
  ],
  'story-bell-tower-night': [
    scene('그라벤 종탑', '종탑 난간에 나란히 기대앉았다. 성벽 밖 야영지의 불빛 너머로, 벽 그늘이 길게 누워 있다.'),
    iris('저기 저 끝이 우리 마을. 조금 있으면 불이 켜질 거야. "별일 없다" 하고.'),
    iris('그나저나 너, 아까부터 말이 없다? 라젠 아저씨가 뭐라고 했길래.'),
    hero('…이리스. 나 왜 여기까지 왔는지, 제대로 말한 적 없지.'),
    iris('응. 물어보려다 말았어. 네가 말할 때까지 기다리려고.'),
    hero('우리 마을에 검은 짐승들이 왔었어. 수확제 전야에. 소꿉친구 리네아는 그날 밤 쓰러진 뒤로 몸이 안 나아서, 하얀 샘 치유원에 맡겨 뒀고.'),
    { ...hero('내 동생 시아는 그날 밤에 없어졌어. 말없이 간 줄 알았는데, 나중에 집 안 등불 상자에서 쪽지랑 불 안 붙은 등불을 찾았지.'), illustration: 'sia-wax-note' as const },
    { ...hero('같이 만든 등불이거든. 셋이서. 그 등불 하나만 끝까지 안 켜졌어.'), illustration: 'sia-recovered-lantern' as const },
    scene('그라벤 종탑', '이리스는 끼어들지 않는다. 바람이 한 번 지나갈 때까지 기다린다.'),
    iris('…찾으면, 제일 먼저 뭐 하고 싶어?'),
    hero('어?'),
    iris('찾으면 말이야. 정찰병은 돌아올 약속부터 적어 두거든. 누구를, 어디서, 뭐 하러. 그래야 길을 안 잃어.'),
    hero('…밥. 같이 밥 먹고 싶어. 별것 아닌 거.'),
    iris('좋아. 적어. "이리스, 시온, 시아. 해받이 마을. 국 먹으러."'),
    hero('왜 하필 그 국이야.'),
    iris('안 까먹잖아. 짜서.'),
    hero('…날짜는?'),
    iris('비워 둬. 찾은 날로 하면 되지.'),
    { ...scene('시온의 수첩', '「이리스, 시온, 시아. 해받이 마을. 국 먹으러.」 날짜 자리는 비워 두었다.'), illustration: 'chapter14-notebook' as const },
    scene('그라벤 종탑', '발밑에서 종이 울리기 시작한다. 하나, 둘, 셋….'),
  ].map(line => ({ ...line, backdrop: 'graben-tower-view' as const })),
  [VOUCH_SPOT_ID]: [scene('보증을 받는 자리', '문지기가 장부를 펴 놓고 기다린다. 이름 칸이 두 줄 비어 있다.')],
  [LIGHT_WORDS_SPOT_ID]: [scene('신호대', '덧문 달린 등불이 멀리 종탑을 마주 보고 있다.')],
  [OLD_LETTERS_SPOT_ID]: [scene('펼친 서신', '베르넬이 베껴 준 서신에 모르는 글자 넷이 붉게 표시되어 있다.')],
  [PARCEL_SPOT_ID]: [{ ...stranger('실례합니다. 그 꾸러미, 라젠이라는 사람한테 받으셨지요.'), illustration: 'chapter14-parcel-sealed' }],
  [SOUP_SPOT_ID]: [scene('국 솥', '커다란 솥에서 구수하고 짠 냄새가 난다. 아주 짠 냄새가.')],
};

// ---------------------------------------------------------------- 무대가 쓰는 대사

/** 봉한 꾸러미: 나그네의 제안(처음, 다시)과 시온이 고른 뒤 */
export const PARCEL_LINES = {
  ask: '낯선 나그네: 안을 한 번만 보여 주시면 삼백 골드 드리겠습니다',
  askAgain: '낯선 나그네: 저번 값은 잊으시고, 사백',
  refuse: [
    { ...hero('봉해 둔 거예요. 열어 달라는 말은 못 들었고요.'), illustration: 'chapter14-parcel-sealed' },
    stranger('…안에 뭐가 들었는지는 아십니까?'),
    hero('몰라요. 모르는 채로 전해 주는 일이에요.'),
    stranger('요즘 보기 드문 심부름꾼이시군요. 실례했습니다.'),
    scene('성벽 밖 야영지', '나그네는 두건을 고쳐 쓰고 왔던 길로 돌아간다. 꾸러미의 매듭은 그대로다.'),
  ],
  refuseAgain: [
    hero('봉해 둔 거예요. 한 번 보셨잖아요. 이번엔 안 보여 드려요.'),
    stranger('…백지라더니, 끝내 매듭을 지키시는군요. 실례했습니다.'),
    scene('성벽 밖 야영지', '나그네는 두건을 고쳐 쓰고 왔던 길로 돌아간다. 꾸러미의 매듭은 그대로다.'),
  ],
  open: [
    { ...scene('봉한 꾸러미', '매듭을 풀고 종이를 편다. 앞에도, 뒤에도 아무것도 적혀 있지 않다.'), illustration: 'chapter14-parcel-open' },
    { ...stranger('…백지군요.'), illustration: 'chapter14-parcel-open' },
    hero('삼백 골드는요?'),
    stranger('백지 값이 삼백이면 저도 종이 장사를 하지요.'),
    scene('성벽 밖 야영지', '나그네가 바위 뒤로 사라지자, 등 뒤에서 손 하나가 쑥 나와 꾸러미를 가져간다. 라젠이다.'),
    hero('어? 언제부터….'),
    { ...scene('라젠', '아무 말 없이 매듭을 다시 묶어 손에 쥐여 주고, 휘파람을 불며 가 버린다.'), illustration: 'chapter14-parcel-sealed' },
    hero('(…차라리 뭐라고 하지.)'),
  ],
  openAgain: [
    { ...scene('봉한 꾸러미', '매듭을 다시 풀고 종이를 편다. 여전히 앞에도, 뒤에도 아무것도 적혀 있지 않다.'), illustration: 'chapter14-parcel-open' },
    stranger('…여전히 백지군요.'),
    hero('사백 골드는요?'),
    stranger('백지 값이 사백이면 저도 종이 장사를 하지요.'),
    { ...scene('성벽 밖 야영지', '나그네가 바위 뒤로 사라지자, 등 뒤에서 라젠이 또 나타나 말없이 매듭을 묶어 쥐여 주고 가 버린다.'), illustration: 'chapter14-parcel-sealed' },
    hero('(…이젠 정말 안 열어야지.)'),
  ],
} as const satisfies Record<string, string | readonly DialogueLine[]>;

/** 불빛 말과 덧문 싸움이 끝난 뒤: 벽 밑의 순찰조가 답한다 */
export const SHUTTER_DONE_LINES: readonly DialogueLine[] = [
  scene('신호대', '마지막 덧문이 닫힌다. 벽 밑 어둠 속에서 작은 불 하나가 짧게 깜빡인다. 「읽었다」.'),
  iris('읽었다! 봤어? 순찰조가 문 닫고 들어갔대!'),
  scene('해받이 마을', '벽타기들이 불빛을 잃고 벽을 거슬러 올라간다. 돌 긁는 소리가 멀어진다.'),
  jorn('다친 데는.'),
  iris('없어. 아버지는.'),
  jorn('없다.'),
  hero('방금 그 신호, 얼마나 걸렸죠? 벽 밑까지.'),
  jorn('눈 한 번 감았다 뜰 동안. …빛은 반나절 안 걸린다.'),
  scene('신호대', '이리스가 뭐라고 말하려다 말고, 아버지 옆에 나란히 선다. 둘 다 벽 밑의 불빛을 보고 있다.'),
];

/** 성문에 기대 잠들었던 손님의 첫마디. 렌에게 남긴 지도값에 따라 달라진다. (story/talkPlan.ts가 맨 앞에 붙인다) */
export const razenGreeting = (debt: 'paid' | 'owed' | undefined): DialogueLine[] => [
  razen(debt === 'paid' ? '오, 반값까지 마저 치른 손님. 드물어서 얼굴을 외워 뒀지.' : '오, 내 외상 손님. 안 잊었지? 나도 안 잊었어.'),
];

// ---------------------------------------------------------------- 평소 말

const clerk = (text: string): DialogueLine => say('graben-clerk', '서기관', text);
const kairen = (text: string): DialogueLine => say('kairen', '카이렌', text);

function razenTalk(state: QuestState): DialogueLine[] {
  const guest = guestStep(state), letter = letterStep(state);
  if (guest === undefined) return [scene('라젠', '모자를 눌러쓴 채 성벽에 기대 자고 있다. 무릎에 놓인 종이에 조항 번호가 빼곡하다.')];
  if (guest <= 1) return [razen('나한테 물어봐야 소용없어. 난 내가 누군지 다 알거든. 문제는 저 사람들이지.')];
  if (guest <= 3) return [razen('편지는 게시판 앞의 정찰병한테. 뜯어보진 말고. …물론 안 뜯을 줄 알지만.')];
  if (guest === 4) return [razen('정찰병이랑 단장한테 가는 길이지? 휴가 나오면 해받이 마을에서 글자 넷, 잊지 마.')];
  if (letter === undefined) return [razen('해받이 마을은 야영지 남동쪽 길이야. 옛 돌의 글자 넷. 그것만 가져오면 돼.')];
  if (letter <= 2) return [razen('종이는 거기 펴 놨어. 노래 값은 안 받을 테니 마음껏 흥얼거려.')];
  if (letter === 3) return [razen('빠진 이름은 원본에 있어. 편지를 쓸 거면 오늘 쓰는 게 싸게 먹혀.')];
  return [razen(parcelStep(state) === Infinity ? '넌 안 궁금해하는 재주가 있어. 이 바닥에선 그게 제일 비싸.' : '성 안에 앉아서 장사하긴 처음이야. 벽이 다 듣고 있으니 말값이 두 배지.')];
}

function irisTalk(state: QuestState): DialogueLine[] | undefined {
  const guest = guestStep(state) ?? 0, sun = sunStep(state), letter = letterStep(state);
  if (letter === Infinity) return [iris('조는 짜였어. 말만 준비되면 바로 출발이야. …괜찮을 거야. 아버지, 지하 창고에 자물쇠를 세 개나 달아 놨거든.')];
  if (letter !== undefined) return letter >= 4
    ? [iris('열 번 다 울린 뒤에도 여기 있어도 돼. 단장님이 같은 조로 적어 주셨잖아.')]
    : [iris('휴가 이틀이 이렇게 짧은 거였어? 이따 밤에 종탑 올라가자. 우리 마을 불 켜지는 거 보여 줄게.'), hero('응, 좋아. 꼭 보러 가자.')];
  switch (sun) {
    case undefined: return guest < 2
      ? [iris('성문 밖에 벽이랑 얘기하는 아저씨 봤어? 어제부터 저러고 있대.'), hero('아, 나 아는 사람이야. 잠깐 가서 얘기 좀 해 보고 올게.')]
      : guest === 2
        ? [iris('문지기 아저씨가 누구한테 져 주는 거 처음 봤어. 대체 어떤 사람이야?'), hero('말로 설명하기 좀 어려운데… 아무튼 빚진 게 좀 있는 사람이야.')]
        : [iris('거울이 또 휘었대. 저번에 휜 것도 나 때문인데.')];
    case 0: return [iris('먼저 인사해. 놀라지 마, 화난 거 아니야. 원래 저 얼굴이야.')];
    case 1: return [iris('이쪽! 거울 뒤로 와 봐. 앞에 서면 눈부셔.')];
    case 2: return [iris('물부터 떠 놔. 진짜로.')];
    case 3: return [iris('기둥에 글자표 새겨져 있어. 짧게, 길게. 천천히 봐.')];
    case 4: return [iris('덧문은 내가 잡을게. 넌 등불만 봐!')];
    case 5: return [iris('노라한테 노래 불러 달라고 해 봐. 나도 어릴 때 불렀는데, 뜻은 생각도 안 해 봤어.')];
    case 6: return [iris('해가 첫째 거울에 들 때만 보여. 지금이야, 얼른!')];
    default: return [iris('인사는 짧게 하는 게 좋아. 길게 하면 아버지가 밭으로 도망가.')];
  }
}

function jornTalk(step: number | undefined): DialogueLine[] {
  switch (step) {
    case 1: return [
      jorn('거울은 함부로 만지지 마라. 손자국 남으면 햇빛이 흐려진다.'),
      hero('네, 멀리서만 볼게요. 이리스한테 다녀오겠습니다!'),
    ];
    case 2: return [
      jorn('식는다. 서 있지 말고 얼른 앉아라.'),
      hero('네! …이리스가 물을 미리 떠 놓으라던데, 왜 그런 거예요?'),
      jorn('…쓸데없는 소리나 하고. 먹어 보면 안다.'),
    ];
    case 3: return [jorn('급하게 보지 마라. 종탑 불빛은 또 온다. 천천히 세어 봐라.')];
    case 5: return [
      jorn('노라는 저 노래를 하루에 백 번도 넘게 부른다. 마을에 모르는 애가 없지.'),
      hero('노래에 옛 글자 뜻이 다 들어 있다니 신기해요.'),
    ];
    case 6: return [jorn('돌은 도망 안 간다. 해가 가지. 첫째 거울에 볕 들 때 어서 보고 와라.')];
    default: return step === 7
      ? [jorn('…길 조심해라. 이리스 저 녀석, 또 무리하면 네가 좀 말려라.'), hero('네, 아버님. 국 정말 잘 먹었습니다!')]
      : [jorn('왔냐. 먼 길 오느라 고생했다.')];
  }
}

export function chapterFourteenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (npc === 'razen' && razenAtGraben(state)) return razenTalk(state);
  if (!chapterFourteenStarted(state)) return undefined;
  if (vouching(state) && npc in WITNESS_TALK) return [...WITNESS_TALK[npc as WitnessId]];
  const guest = guestStep(state) ?? 0, sun = sunStep(state), letter = letterStep(state), ladle = ladleStep(state);
  const done = chapterFourteenDone(state);
  switch (npc) {
    case 'iris': return irisTalk(state);
    case 'jorn': return jornTalk(sun);
    case 'fern':
      // 서신을 반 읽은 뒤에만. 그 전에는 10장의 말이 이어진다.
      return letter === undefined || letter < 3 ? undefined : [say(npc, '페른', '라젠을 만났다며? 오래된 편지 얘기는 내가 흘렸어. 옛날 글자를 읽는다는 사람이길래. …나쁜 장사는 아니었지?'), hero('덕분에 반은 읽었어요. 고마워요, 페른 아저씨.')];
    case 'nora': return sun === 7
      ? [nora('또 와! 다음엔 노래 뒷부분도 가르쳐 줄게. 내가 지은 거야!'), hero('응, 꼭 다시 들으러 올게, 노라.')]
      : [nora('지붕 아래 점 하나, 콩알만 한 우리 아이! …또 불러 줘?'), hero('응, 한 번 더 들려 줘. 목소리가 참 좋네.')];
    case 'sun-villager-a': return [say(npc, '마을 사람', sun !== undefined && sun >= 5 ? '어젯밤 불빛 봤수. 문 닫으라는 말이 저쪽까지 갔다지. 요른이 밤새 웃더라니까. …웃는 얼굴은 아니었지만.' : '여긴 해가 하루에 한 시간밖에 안 들어요. 거울이 나머지를 벌어다 주지.')];
    case 'sun-villager-b': return [say(npc, '마을 사람', '이리스가 왔다고? 거울 하나 더 휘겠구먼. 하하.')];
    case 'kairen':
      if (done) return [kairen('명령서를 기다리지 않습니다. 기사들이 모이는 대로 출발하겠습니다.')];
      if (letter !== undefined) return [kairen(letter >= 4 ? '두 분은 오늘 밤 같은 조입니다.' : '휴가는 내일 아침까지입니다. 이리스 경께도 전해 주십시오.')];
      if (sun !== undefined) return [kairen('쉬는 법을 모르는 기사에게는 같이 쉴 사람이 필요합니다. 부탁드립니다.')];
      return guest === 0
        ? [kairen('성문의 손님은 들어오셨습니까. 벽에 기대 주무시면 등이 젖습니다.'), hero('아직 문 밖에서 기다리고 계세요. 곧 모시고 들어올게요.')]
        : [kairen(guest === 1 ? '제3조에는 기사의 보증을 세지 않는다고 적혀 있습니다. 제가 도울 수 없는 일입니다.'
          : '손님께서 들어오신 모양이군요. 볼일이 끝나시면 말씀하십시오.')];
    case 'graben-gatekeeper':
      return [say(npc, '문지기', done ? '해받이 마을의 불이 아직 켜지지 않았습니다. 성문은 언제든 열어 드리겠습니다.'
        : guest < 1 ? '손님을 찾는 분입니다. 어제부터 조항을 세 번씩 읽으셨습니다.' : guest === 1 ? '두 분이 같은 이름을 대시면 됩니다. 기사단의 보증은 세지 않습니다.'
        : '말린 씨께서는 들어가셨습니다. 장부에는 그렇게 적었습니다.')];
    case 'graben-clerk':
      if (guest < 2) return undefined;
      return [clerk(guest <= 4 ? '손님 명부에 「못 장수 말린」이 올라왔습니다. 직업란에 못이라고 쓰셨더군요.' : '손님을 기사단 순찰 조에 넣은 전례는 없습니다. 넣지 말라는 조항도 없었습니다. 단장님께서 끝까지 찾아보셨습니다.')];
    case 'graben-smith': return guest < 2 || guest === Infinity ? undefined : [say(npc, '그라벤 대장장이', '말린이 성 안에 있으니 못을 직접 세 봐야겠소. 또 하나 모자라면 이번엔 잡아 두겠소.')];
    case 'hanna':
      if (ladle === undefined || ladle === Infinity) return ladle === undefined ? undefined : [say(npc, '한나', '이제 국은 한 솥에 소금 한 숟갈이에요. 진짜 숟갈로요.')];
      return [say(npc, '한나', ladle === 0 ? '솥은 모닥불 옆에 있어요. 세 가지만 더 넣어 봐요.' : '숟가락이 얼마나 큰지, 이리스 씨한테 꼭 물어봐 주세요.')];
    case 'benya': return parcelStep(state) !== Infinity ? undefined : [say(npc, '베냐', '백지가 이렇게 반가운 줄은 처음 알았소. 품에 넣고 다닌다오.')];
    default: return undefined;
  }
}
