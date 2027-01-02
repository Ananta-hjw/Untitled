import { GRABEN_BARRACKS, BARRACKS_DESK } from '../world/graben.ts';
import type { Interactable } from '../world/interactables.ts';
import { JORN_CELLAR } from '../world/jornCellar.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { CELLAR_FRONT, DESCENDER_ARENA, FIELD_MIRRORS, HIDING_PATH, SIGNAL_STAND, SUNLIT_VILLAGE, SUPPER_TABLE, SWARM_ARENA } from '../world/sunlitVillage.ts';
import { hero, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import {
  beaconStep, beforeDeparture, cellarStep, chapterFifteenDone, chapterFifteenStarted, daysStep, mirrorStep, signalerStep, villageRestored,
} from './chapterFifteenSteps.ts';
import { DARK_SIGNAL_SPOT_ID } from './darkSignal.ts';
import type { DialogueLine } from './dialogues.ts';
import { MIRROR_MEND_SPOT_ID } from './mirrorMend.ts';
import type { QuestState } from './quests.ts';
import { THREE_DAYS_SPOT_ID } from './threeDaysRoad.ts';

/**
 * 15장 「반나절」 (docs/story-part3.md 제15장): 불이 꺼진 해받이 마을을 구하는 하루와, 사흘이 걸린 명령서의 까닭. 3부의 마지막 장.
 * 사람과 자리, 살펴보는 자리의 대사, 평소 말. 단계는 chapterFifteenSteps.ts, 퍼즐은 darkSignal.ts·eyeTurn.ts·threeDaysRoad.ts·mirrorMend.ts·signalEcho.ts,
 * 싸움은 combat/roofSwarm.ts·combat/wallDescender.ts와 scenes/game/encounters의 같은 이름.
 */
type Folk = Omit<NpcDef, 'x' | 'y'>;
const FOLK = {
  kairen: { id: 'kairen', name: '카이렌', role: '그라벤 기사단장', skin: 'graben-folk', visualSkin: 'kairen', height: 158, dialogue: 'npc-kairen' },
  iris: { id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris' },
  jorn: { id: 'jorn', name: '요른', role: '해받이 마을의 신호대지기, 이리스의 아버지', visualSkin: 'jorn', height: 154, dialogue: 'npc-jorn' },
  nora: { id: 'nora', name: '노라', role: '해받이 마을 아이', visualSkin: 'nora', height: 114, dialogue: 'npc-nora' },
  'sun-villager-a': { id: 'sun-villager-a', name: '마을 사람', role: '해받이 마을 주민', visualSkin: 'sun-villager-a', height: 136, dialogue: 'npc-sun-villager' },
  'sun-villager-b': { id: 'sun-villager-b', name: '마을 사람', role: '해받이 마을 주민', visualSkin: 'sun-villager-b', height: 140, dialogue: 'npc-sun-villager' },
} satisfies Record<string, Folk>;
type FolkId = keyof typeof FOLK;
const stand = (id: FolkId, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], x: at.x, y: at.y, facing });

/** 카이렌이 무게를 모으고 누르는 자세 (entities/npcStoryActions.ts의 kairen gravity-*) */
const GRAVITY_READY = 'gravity-ready';
const GRAVITY_READY_LEFT = 'gravity-ready-left';
/** 15장에 세우는 사람 (그림 미리 읽기) */
export const CHAPTER_FIFTEEN_FOLK: readonly NpcDef[] = (Object.keys(FOLK) as FolkId[]).map(id => stand(id, { x: 0, y: 0 }));

// ---------------------------------------------------------------- 자리

/** 해 뜰 때의 마을 어귀 */
export const RESCUE_ARRIVAL: Point = { x: 420, y: 1440 };
/** 쓰러지면 다시 서는 자리: 싸움터 바로 바깥, 창고 앞, 신호대 아래 */
export const SWARM_RETRY: Point = { x: 760, y: 1480 };
export const CELLAR_RETRY: Point = { x: 1700, y: 2110 };
export const DESCENDER_RETRY: Point = { x: 2560, y: 1470 };
export const RELIEF_AT: Point = { x: 2300, y: 2000 };
export const STREET_NEXT_DAY: Point = { x: 1144, y: 1880 };
/** 흔적을 다 본 뒤 카이렌과 간밤의 일을 맞추는 자리 */
export const KAIREN_ON_WATCH: Point = { x: 1500, y: 1500 };
/** 「지붕 위의 떼」: 싸움터 가장자리에서 셋을 세는 카이렌, 창고 문을 지키는 이리스 */
export const KAIREN_COUNTS: Point = { x: SWARM_ARENA.x + 425, y: SWARM_ARENA.y - 262 };
export const IRIS_AT_DOOR: Point = { x: 1690, y: 2030 };
/** 창고 조사에서 이리스가 문틈에 거울빛을 보내는 줄 */
export const CELLAR_SIGNAL_LINE = 5;
const KAIREN_AT_DOOR: Point = { x: 1360, y: 2090 };
const IRIS_AT_HOUSE: Point = { x: 2060, y: 1980 };
/** 보스전: 카이렌은 결계 남서쪽 바깥, 이리스와 요른은 남동쪽 바깥에서 덧문 끈을 잡는다 */
export const KAIREN_PRESSES: Point = { x: DESCENDER_ARENA.x - 440, y: DESCENDER_ARENA.y + 322 };
export const IRIS_WITH_CORD: Point = { x: DESCENDER_ARENA.x + 300, y: DESCENDER_ARENA.y + 368 };
export const JORN_WITH_CORD: Point = { x: DESCENDER_ARENA.x + 440, y: DESCENDER_ARENA.y + 326 };
export const NORA_BY_LAMP: Point = { x: SIGNAL_STAND.x - 210, y: SIGNAL_STAND.y + 90 };

/** 「지붕 위의 떼」를 기다리는 카이렌 (자세 그림을 미리 읽는다) */
export const KAIREN_READY: NpcDef = { ...stand('kairen', KAIREN_COUNTS, 'down-left'), storyAction: GRAVITY_READY_LEFT };

/** 해받이 마을에서 보내는 하루에 쓰러지거나 이어 하면 다시 설 자리 */
export function chapterFifteenRestart(state: QuestState): { readonly map: MapId; readonly at: Point; readonly name: string } | undefined {
  const beacon = beaconStep(state), cellar = cellarStep(state), days = daysStep(state);
  const at = (point: Point, name: string) => ({ map: SUNLIT_VILLAGE, at: { ...point }, name });
  if (days === 0) return at(DESCENDER_RETRY, '해받이 마을 신호대 아래');
  if (days === 1) return at(RELIEF_AT, '요른의 집 마당');
  if (cellar !== undefined && cellar <= 3) return at(CELLAR_RETRY, '지하 창고 앞');
  if (beacon === 1) return at(RESCUE_ARRIVAL, '해받이 마을 어귀');
  if (beacon === 2) return at(SWARM_RETRY, '해받이 마을 밭 앞');
  if (beacon === 3 || beacon === 4) return at(CELLAR_RETRY, '지하 창고 앞');
  return undefined;
}

// ---------------------------------------------------------------- 사람

function villagePeople(state: QuestState): NpcDef[] {
  const beacon = beaconStep(state), cellar = cellarStep(state), days = daysStep(state);
  if (villageRestored(state)) {
    // 신호지기 연습을 마친 뒤에는 요른이 노라와 나란히 신호대를 지킨다.
    const keepers = signalerStep(state) === Infinity && mirrorStep(state) !== 0 && mirrorStep(state) !== 1
      ? [{ ...stand('jorn', NORA_BY_LAMP), storyAction: 'with-nora' }]
      : [stand('jorn', { x: 1880, y: 2010 }, 'down-left'), stand('nora', NORA_BY_LAMP, 'up-right')];
    return [
      ...keepers,
      stand('sun-villager-a', { x: 900, y: 1130 }, 'right'), stand('sun-villager-b', { x: 1290, y: 1560 }, 'up'),
    ];
  }
  if (days === 1) {
    return [
      { ...stand('jorn', { x: SUPPER_TABLE.x - 130, y: SUPPER_TABLE.y + 10 }, 'right'), storyAction: 'jorn-ladle' },
      stand('iris', { x: SUPPER_TABLE.x + 140, y: SUPPER_TABLE.y + 10 }, 'left'),
      { ...stand('kairen', { x: SUPPER_TABLE.x + 40, y: SUPPER_TABLE.y - 95 }, 'left'), storyAction: 'kairen-offer-bowl' },
      stand('nora', { x: SUPPER_TABLE.x - 60, y: SUPPER_TABLE.y + 120 }, 'up'),
      stand('sun-villager-a', { x: SUPPER_TABLE.x + 290, y: SUPPER_TABLE.y + 90 }, 'left'), stand('sun-villager-b', { x: SUPPER_TABLE.x + 260, y: SUPPER_TABLE.y - 60 }, 'left'),
    ];
  }
  if (days === 0) return [{ ...stand('kairen', KAIREN_PRESSES, 'up-right'), storyAction: GRAVITY_READY }, stand('iris', IRIS_WITH_CORD, 'up-left'), stand('jorn', JORN_WITH_CORD, 'up-left')];
  if (cellar === 3) {
    const [x, y] = [430, 1500];
    return [
      stand('jorn', { x: x + 210, y: y - 30 }, 'right'), stand('iris', { x: x + 60, y: y - 110 }, 'right'), stand('kairen', { x: x - 60, y: y + 130 }, 'up-right'),
      stand('nora', { x: x - 170, y: y + 20 }, 'right'), stand('sun-villager-a', { x: x - 260, y: y - 90 }, 'right'), stand('sun-villager-b', { x: x - 270, y: y + 110 }, 'right'),
    ];
  }
  // 건너가는 무리는 무대가 움직인다(stages/sunlitRescue.ts). 이리스는 창고 문에서 때를 본다.
  if (cellar === 2) {
    const [door] = HIDING_PATH;
    return [
      stand('iris', IRIS_AT_DOOR, 'up-left'), stand('kairen', { x: 330, y: 1400 }, 'right'), stand('nora', door!, 'left'),
      stand('sun-villager-a', { x: door!.x + 70, y: door!.y + 50 }, 'left'), stand('sun-villager-b', { x: door!.x - 60, y: door!.y + 66 }, 'left'),
      stand('jorn', { x: door!.x + 10, y: door!.y + 100 }, 'left'),
    ];
  }
  if (cellar !== undefined) return [stand('kairen', KAIREN_AT_DOOR, 'up-right')];
  switch (beacon) {
    case 1: return [stand('kairen', KAIREN_ON_WATCH, 'left'), stand('iris', IRIS_AT_HOUSE, 'up')];
    case 2: return [KAIREN_READY, stand('iris', IRIS_AT_DOOR, 'up-left')];
    case 3: case 4: case Infinity: return [stand('kairen', KAIREN_AT_DOOR, 'up-right'), stand('iris', IRIS_AT_DOOR, 'left')];
    default: return [];
  }
}

/** 15장이 세우는 사람 (story/chapterTwo.ts가 더한다. 그라벤에서 이리스와 카이렌을 빼는 것은 chapterTwelve.ts와 chapterEleven.ts) */
export function chapterFifteenNpcs(state: QuestState, map: MapId): NpcDef[] {
  if (!chapterFifteenStarted(state)) return [];
  switch (map) {
    case SUNLIT_VILLAGE: return villagePeople(state);
    case JORN_CELLAR: {
      const step = cellarStep(state);
      if (step === undefined || step > 1) return [];
      return [
        stand('jorn', { x: 640, y: 480 }, 'down-right'), stand('iris', { x: 790, y: 520 }, 'left'), stand('nora', { x: 1080, y: 590 }, 'down-left'),
        stand('sun-villager-a', { x: 430, y: 560 }, 'right'), stand('sun-villager-b', { x: 1000, y: 410 }, 'down'),
      ];
    }
    case GRABEN_BARRACKS:
      if (beforeDeparture(state)) {
        return [stand('kairen', { x: 640, y: 540 }, 'down-right'), stand('iris', { x: BARRACKS_DESK.x - 110, y: BARRACKS_DESK.y + 70 }, 'left')];
      }
      return villageRestored(state) && !chapterFifteenDone(state) ? [stand('kairen', { x: 700, y: 520 }, 'down')] : [];
    default: return [];
  }
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 110, radius = 115): Interactable => ({ id, x: at.x, y: at.y, radius, markerHeight });
/** 잠긴 문(map의 door-sunlit-cellar)보다 넓게 잡아 먼저 닿는다 */
const BEACON_ROWS: readonly SpotRow[] = [
  { step: 3, map: SUNLIT_VILLAGE, at: { ...spot('story-cellar-knock', CELLAR_FRONT, 150, 150), reach: { rx: 150, up: 80, down: 97 } } },
];
const DAYS_ROWS: readonly SpotRow[] = [
  { step: 1, map: SUNLIT_VILLAGE, at: spot('story-supper-again', { x: SUPPER_TABLE.x, y: SUPPER_TABLE.y + 44 }, 120) },
  { step: 3, map: 'graben-street', at: spot(THREE_DAYS_SPOT_ID, { x: 700, y: 800 }, 110) },
];
const MIRROR_ROWS: readonly SpotRow[] = [{ step: 0, map: SUNLIT_VILLAGE, at: spot(MIRROR_MEND_SPOT_ID, { x: FIELD_MIRRORS[2]!.x, y: FIELD_MIRRORS[2]!.y + 46 }, 130) }];

export const chapterFifteenSpots = (state: QuestState, map: MapId): Interactable[] => [
  ...spotsAt(BEACON_ROWS, beaconStep(state), map), ...spotsAt(DAYS_ROWS, daysStep(state), map), ...spotsAt(MIRROR_ROWS, mirrorStep(state), map),
];
export const CHAPTER_FIFTEEN_SPOT_LABELS: Record<string, string> = {
  [DARK_SIGNAL_SPOT_ID]: '◆ 간밤의 일 맞추기', 'story-cellar-knock': '◆ 지하 창고 문', 'story-supper-again': '◆ 국 한 솥',
  [THREE_DAYS_SPOT_ID]: '◆ 늦은 명령서', [MIRROR_MEND_SPOT_ID]: '◆ 휜 거울',
};

const iris = (text: string): DialogueLine => say('iris', '이리스', text);
const jorn = (text: string): DialogueLine => say('jorn', '요른', text);
const nora = (text: string): DialogueLine => say('nora', '노라', text);
const kairen = (text: string): DialogueLine => say('kairen', '카이렌', text);

export const CHAPTER_FIFTEEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-cellar-knock': [
    scene('지하 창고 문', '이리스가 문을 두드린다. 안에서는 아무 소리도 나지 않는다.'),
    iris('아버지! 나야, 이리스! …왜 대답이 없어.'),
    hero('숨을 죽이고 있는 거야. 밤새 문을 긁은 게 있었을 테니까.'),
    scene('해받이 마을', '벽 너머로 해가 넘어온다. 첫 햇살이 마당을 건너 문 앞까지 닿는다.'),
    hero('(…거울.)'),
    scene('이리스의 신호 거울', '손바닥만 한 거울에 해를 받아 문틈으로 비춘다. 한 번. 두 번. 세 번.'),
    iris('…「나 여기 있어」.'),
    scene('지하 창고 문', '한참 조용하다. 그러다 안쪽에서, 나무를 두드리는 소리가 난다. 똑. 똑. 똑.'),
  ],
  'story-supper-again': [
    scene('해받이 마을', '해가 완전히 넘어가자 요른이 덧문을 연다. 짧게, 길게, 짧게. 「별일 없다」.'),
    scene('신호대', '벽 그늘 너머 그라벤 종탑의 불이 한 번 짧게 깜빡인다. 「읽었다」.'),
    nora('읽었대! 방금 읽었대!'),
    scene('국 한 솥', '마당에 솥이 걸렸다. 창고에서 나온 사람들이 그릇을 하나씩 들고 둘러앉는다.'),
    jorn('밤새 굶었다. 많이들 먹어라.'),
    iris('단장님, 드세요. 우리 아버지 국이에요.'),
    scene('국 한 솥', '카이렌이 한 숟가락 뜬다. 모두가 숟가락을 멈추고 그 얼굴을 본다.'),
    kairen('…짭니다.'),
    iris('푸하하하!'),
    jorn('안 짜다.'),
    kairen('저는 거짓말을 하지 못합니다. 짭니다. 그리고.'),
    scene('국 한 솥', '카이렌이 빈 그릇을 두 손으로 내민다.'),
    kairen('한 그릇 더 주시겠습니까.'),
    jorn('…….'),
    scene('국 한 솥', '요른이 말없이 국자를 든다. 아까보다 듬뿍 뜬다.'),
    hero('(반나절 만에 닿은 게 아니야. 오늘은 해 뜰 때 왔고, 해 지고도 남아 있어.)'),
    iris('시온, 너도 한 그릇 더?'),
    hero('물부터.'),
  ],
  [DARK_SIGNAL_SPOT_ID]: [scene('해받이 마을', '간밤에 무슨 일이 있었는지, 본 것들을 차례대로 놓아 본다.')],
  [THREE_DAYS_SPOT_ID]: [scene('늦은 명령서', '도장 여섯이 나란히 찍혀 있다. 시각은 또렷한데 책상 이름이 닳았다.')],
  [MIRROR_MEND_SPOT_ID]: [scene('휜 거울', '뒤판이 군데군데 움푹하다. 나무망치가 놓여 있다.')],
};

// ---------------------------------------------------------------- 무대와 싸움이 쓰는 대사

export const SWARM_DONE_LINES: readonly DialogueLine[] = [
  scene('해받이 마을', '마지막 벽타기가 재로 흩어진다. 지붕 위가 조용해진다.'),
  kairen('다친 데는 없습니까.'),
  hero('네. 그런데… 창고에서 소리가 하나도 안 나요. 이렇게 시끄러웠는데.'),
  kairen('밤새 겁을 먹은 사람은 조용해졌다고 문을 열지 않습니다.'),
];
/** 「눈 돌리기」 (story/eyeTurn.ts, 화면은 stages/eyeTurnView.ts) */
export const EYE_TURN_LINES = {
  opening: [
    scene('절벽 위', '마을 뒤 절벽에 커다란 놈이 거꾸로 붙어 있다. 마당을 천천히 훑어본다.'),
    iris('밭의 거울마다 천을 씌워 뒀어. 네가 하나를 벗기면 놈이 그쪽을 볼 거야.'),
    iris('놈이 딴 데를 보는 동안 숨을 곳 하나씩 건너게 할게. 아이들, 어른들, 아버지 차례로.'),
    iris('같은 거울은 금세 싫증을 낸대. 셋을 번갈아 써. 아버지는 걸음이 느리니까, 놈이 돌아보기 전에 하나 더 벗겨 줘야 해.'),
    hero('응. 거울은 나한테 맡겨.'),
  ] satisfies DialogueLine[],
  hint: '이리스: 놈이 고개를 되돌리기 전에 다른 거울을 이어서 벗겨 줘!',
  safe: {
    children: '아이들이 어귀에 닿았다! 다음은 어른들',
    'grown-ups': '어른들이 어귀에 닿았다! 마지막은 요른이다. 걸음이 느리니 거울을 이어 벗기자',
    jorn: '요른이 어귀에 닿았다!',
  },
  done: [
    scene('마을 어귀', '요른이 마지막으로 어귀의 돌담을 짚는다. 스물셋. 이리스가 소리 내어 다시 센다. 스물셋.'),
    iris('…다 왔다. 다 왔어!'),
    scene('해받이 마을', '절벽 위에서 큰 놈이 길게 돌을 긁는다. 이쪽을 보지 못한 채로.'),
  ] satisfies DialogueLine[],
} as const;
export const DESCENDER_DONE_LINES: readonly DialogueLine[] = [
  scene('벽을 내려온 자', '커다란 몸이 벽에 한 번 기댔다가, 돌가루처럼 무너져 내린다.'),
  say('kairen', '카이렌', '끝났습니다. …시온 님, 앉아 계셔도 됩니다.'),
  hero('저 말이에요. 사흘 동안 아무도 안 왔다고 했어요. 그걸 먹고 자랐다고.'),
  kairen('…들었습니다. 그 사흘이 어디서 났는지, 저도 알아야겠습니다.'),
  jorn('불 켠다. 이제 켜도 된다.'),
];

// ---------------------------------------------------------------- 평소 말

function irisTalk(state: QuestState): DialogueLine[] | undefined {
  const beacon = beaconStep(state), days = daysStep(state);
  if (beacon === 0) return [iris('준비 끝! 단장님이 말씀만 하시면 돼.')];
  if (days === Infinity) {
    return mirrorStep(state) === Infinity
      ? [iris('아버지한테 편지 왔어. 거울은 이제 반듯하대. 다음엔 같이 들르재.')]
      : [iris('아버지한테 편지 왔어. 거울이 또 휘었대. …거짓말 같은데, 가 봐야지 뭐.')];
  }
  if (days !== undefined && days >= 2) return [iris('어제 단장님 두 그릇 드셨어. 나 이거 십 년은 얘기할 거야.')];
  return [iris('조금만 더 힘내자. 다 왔어.')];
}

/** 15장을 마친 뒤: 해받이 마을 소식을 들은 그라벤과 성벽 밖 야영지 사람들의 평소 말 */
const RESCUE_NEWS: Partial<Record<NpcId, readonly [speaker: string, text: string]>> = {
  'graben-mason': ['석공', '명령서도 없이 나가셨다면서요? 형님들이 그래요. 우리 때보다도 빨랐다고. …조금 샘난대요.'],
  'graben-knight-a': ['다친 기사', '규칙판에 새 줄 보셨죠? 저 벌써 외웠어요. 「먼저 간다」. 다음엔 저도 갑니다!'],
  'graben-knight-b': ['지친 기사', '단장님이 마당에 앉아서 국을 드셨대요. 두 그릇이나요. 저희는 아무도 안 믿어요. …진짜예요?'],
  'graben-merchant': ['그라벤 상인', '밭에 세우는 거울이 얼마냐고 묻는 분이 부쩍 늘었어요. 그늘에 볕 드는 이야기가 그렇게 좋았나 봐요.'],
  'graben-smith': ['그라벤 대장장이', '명령을 안 기다렸다는 기사가 날을 갈러 왔었소. 날은 상했는데 얼굴은 밝더구려. 그대 칼도 맡겨 두시오.'],
  'graben-medic': ['기사단 의무병', '해받이 마을에 다녀왔습니다. 스물세 분 가운데 아픈 분이 없었습니다. 제 일이 없는 날이 가장 좋은 날입니다.'],
  razen: ['라젠', '명령도 없이 셋이 가서 마을 하나를 데리고 나왔다며. 그런 얘기는 못 팔아. 더 부풀릴 데가 없거든.'],
  bram: ['브람', '셋이 갔다더군. 스물셋이 나왔고. …그 셈이면 됐다.'],
  pio: ['피오', '형! 불 꺼진 마을에 제일 먼저 갔다며! 나도 등불 꺼 놓고 형 기다려 봤어. 엄마가 먼저 왔어. 혼났어.'],
  hanna: ['한나', '이리스 씨 마을 이야기 들었어요. 다들 무사하다니 제가 다 마음이 놓여요. 모닥불 옆에 죽 데워 뒀으니 쉬고 가세요.'],
  orsa: ['오르사', '스물셋 가운데 스물셋이라 들었소. 빈칸 없는 명부는 남의 마을 것이라도 듣기 좋구려.'],
  toma: ['토마', '그 마을 지하 창고 문이 밤새 버텼다지? 누가 짠 문인지 한번 보고 싶구려. 경첩을 아끼지 않았을 거요.'],
  benya: ['베냐', '불빛으로 말하는 마을이라니, 우리 포구 같구려. 우리도 밤배가 늦으면 등을 흔들어 불렀소.'],
  ida: ['이다', '염소들이 요즘은 벽 밑에 가도 안 떨어요. 벽에 붙어 있던 게 없어진 걸 아나 봐요.'],
};

export function chapterFifteenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (!chapterFifteenStarted(state)) return undefined;
  const news = daysStep(state) === Infinity ? RESCUE_NEWS[npc] : undefined;
  if (news) return [say(npc, ...news)];
  const beacon = beaconStep(state) ?? 0, cellar = cellarStep(state), days = daysStep(state);
  switch (npc) {
    case 'iris': return irisTalk(state);
    case 'jorn':
      if (days === undefined) return [jorn('급할 것 없다. 다들 무사하다.')];
      if (signalerStep(state) === Infinity && mirrorStep(state) !== 0 && mirrorStep(state) !== 1) {
        return [jorn(mirrorStep(state) === Infinity ? '왔냐. 밥은 먹었냐.' : '왔냐. 셋째 거울이 또 말썽이다.'), nora('어젯밤에 끝에 하나 더 반짝한 거 봤어? 그거 나야!')];
      }
      if (days === Infinity || days >= 2) return [jorn(mirrorStep(state) === Infinity ? '왔냐. 밥은 먹었냐.' : '왔냐. 셋째 거울이 또 말썽이다.')];
      return [jorn('불은 내가 켠다. 때가 되면.')];
    case 'nora':
      if (days === undefined) return [nora('스물셋 다 있어. 내가 세 번 셌어.')];
      return [nora('큰 거 없어졌지? 벽이 이제 그냥 벽이야!')];
    case 'sun-villager-a':
      return [say(npc, '마을 사람', days === undefined || days === 0 ? '요른이 아니었으면 불 켜 놓고 다 같이 자고 있었을 거유.' : '기사가 해 뜰 때 왔다고, 벌써 노래가 생겼수. 노라가 지었지.')];
    case 'sun-villager-b':
      return [say(npc, '마을 사람', days === undefined || days === 0 ? '창고가 이렇게 넓은 줄 처음 알았구먼. 다시 알고 싶진 않고.' : '단장이라는 양반, 국을 두 그릇이나 비우고 갔다지? 큰 사람이구먼.')];
    case 'kairen':
      if (days === Infinity) return [kairen('명령서는 늘 늦게 옵니다. 그래서 저희가 먼저 가기로 했습니다.')];
      if (days !== undefined && days >= 2) return [kairen('서기관께서 기록을 찾으셨다고 합니다. 종탑 거리로 가 주시겠습니까.')];
      return cellar === undefined || cellar <= 1 ? [kairen(cellar === undefined ? '서두르지 않겠습니다. 다만 늦지도 않겠습니다.' : '저는 밖에서 벽을 보겠습니다. 안에 계신 분들과 이야기를 나누십시오.')]
        : [kairen('어귀는 제가 지키겠습니다. 사람들을 이쪽으로 보내 주십시오.')];
    case 'graben-gatekeeper':
      return [say(npc, '문지기', days !== undefined && days >= 2 ? '해받이 마을에서 돌아오셨군요. 장부에는 「명령 없이 나가 모두 데리고 돌아옴」이라고 적었습니다.'
        : beacon === 0 ? '성문은 열어 두었습니다. 단장님께서 그러라고 하셨습니다.' : '단장님은 해받이 마을에 계십니다.')];
    case 'graben-clerk':
      if (days === undefined || days < 2) return [say(npc, '서기관', '해받이 마을 보고는 접수되었습니다. 첫 번째 책상입니다.')];
      return [say(npc, '서기관', days === 3 ? '조항을 대조해야 사람을 정하고, 사람 수를 알아야 짐을 쌉니다. 인장은 그다음입니다.'
        : '이제 제 책상은 한 시간이면 비웁니다. 기한은 반나절입니다만, 덜 쓰면 안 된다는 법은 없더군요.')];
    default: return undefined;
  }
}

