import { BARRACKS_DESK, GRABEN, GRABEN_BARRACKS } from '../world/graben.ts';
import { GRABEN_CAMP, GRABEN_CAMP_FIRE, GRABEN_CAMP_REST_AT, PIO_SPAR_CENTER, ROSTER_TABLE } from '../world/grabenCamp.ts';
import {
  GRABEN_STREET, STREET_BELL_TOWER, STREET_BOARD, STREET_FOUNTAIN, STREET_WALL_OVERLOOK,
} from '../world/grabenStreet.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { PLATEAU_FOOT } from '../world/plateauFoot.ts';
import { hero, say, scene } from './chapterSixParts.ts';
import {
  bramGuardsCamp, chapterTwelveDone, chapterTwelveStarted, curfewNight, curfewStep,
  firstBountyActive, grabenCampOpen, pioSparStep, rosterStep, sockStep, tokenStep, twoGapsActive,
} from './chapterTwelveSteps.ts';
import { partyAtGorge } from './chapterThirteenSteps.ts';
import { irisAway } from './chapterFifteenSteps.ts';
import { irisOnLeave } from './chapterSixteenSteps.ts';
import { guestStep, towerNight, villageStay } from './chapterFourteenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import { ROSTER_PUZZLE_ID } from './rosterPuzzle.ts';

/**
 * 12장 「벽 안쪽의 하루」 (docs/story-part3.md 제12장):
 * 메인 1 「제 발로 걷는 날」(제7조 손님 증표 · 낮의 종탑 거리 · 첫 현상금),
 * 메인 2 「벽 밖의 명부」(브람·행렬 재회 · 빈칸 채우기 · 두 군데의 틈),
 * 메인 3 「종이 열 번 울리면」(통금 밤 순찰 · 달라진 다섯 곳 · 성벽 위 · 종탑 위 · 토벌 명령서),
 * 서브 1 「아홉 번째 양말」, 서브 2 「피오와의 겨루기」, 현상금 게시판(story/bounties.ts).
 */

export type ChapterTwelveNpcId =
  | 'graben-clerk' | 'graben-merchant' | 'graben-smith' | 'graben-medic'
  | 'benya' | 'ida';

type Folk = Omit<NpcDef, 'x' | 'y'>;

const FOLK: Record<ChapterTwelveNpcId, Folk> = {
  'graben-clerk': { id: 'graben-clerk', name: '서기관', role: '그라벤 서기관', skin: 'graben-folk', visualSkin: 'graben-clerk', height: 148, dialogue: 'npc-graben-clerk' },
  'graben-merchant': { id: 'graben-merchant', name: '그라벤 상인', role: '종탑 거리 잡화 상인', skin: 'graben-folk', visualSkin: 'graben-merchant', height: 148, dialogue: 'npc-graben-merchant', shop: true },
  'graben-smith': { id: 'graben-smith', name: '그라벤 대장장이', role: '종탑 거리 대장장이', skin: 'graben-folk', visualSkin: 'graben-smith', height: 154, dialogue: 'npc-graben-smith', shop: true },
  'graben-medic': { id: 'graben-medic', name: '기사단 의무병', role: '기사단 의무실 치유 담당', skin: 'graben-folk', visualSkin: 'graben-medic', height: 148, dialogue: 'npc-graben-medic' },
  benya: { id: 'benya', name: '베냐', role: '포구에서 온 피난민', visualSkin: 'benya', height: 146, dialogue: 'npc-benya' },
  ida: { id: 'ida', name: '이다', role: '밤나무골에서 온 염소 소녀', visualSkin: 'ida', height: 128, dialogue: 'npc-ida' },
};

/** 4장 행렬 식구들을 성벽 밖 야영지에 세울 때 쓰는 기본 정의 */
const CAMP_RETURNERS: Record<'bram' | 'orsa' | 'pio' | 'hanna' | 'toma', Folk> = {
  bram: { id: 'bram', name: '브람', role: '행렬의 늙은 용병', visualSkin: 'bram', height: 158, dialogue: 'npc-bram' },
  orsa: { id: 'orsa', name: '오르사', role: '명부를 적는 이', visualSkin: 'orsa', height: 148, dialogue: 'npc-orsa' },
  pio: { id: 'pio', name: '피오', role: '목검을 쥔 아이', visualSkin: 'pio', height: 118, dialogue: 'npc-pio' },
  hanna: { id: 'hanna', name: '한나', role: '피오의 어머니', visualSkin: 'hanna', height: 140, dialogue: 'npc-hanna' },
  toma: { id: 'toma', name: '토마', role: '수레꾼', visualSkin: 'toma', height: 148, dialogue: 'npc-toma' },
};

const stand = (id: ChapterTwelveNpcId, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], x: at.x, y: at.y, facing });
const campFolk = (id: keyof typeof CAMP_RETURNERS, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...CAMP_RETURNERS[id], x: at.x, y: at.y, facing });

/** 12장에 새로 세우는 사람 목록 (그림 미리 읽기 및 테스트용) */
export const CHAPTER_TWELVE_FOLK: readonly NpcDef[] = [
  ...(Object.keys(FOLK) as ChapterTwelveNpcId[]).map(id => stand(id, { x: 0, y: 0 })),
  ...(Object.keys(CAMP_RETURNERS) as (keyof typeof CAMP_RETURNERS)[]).map(id => campFolk(id, { x: 0, y: 0 })),
];

// ---------------------------------------------------------------- 자리

export const STREET_CLERK_AT: Point = { x: 560, y: 760 };
export const STREET_MERCHANT_AT: Point = { x: 520, y: 1560 };
export const STREET_SMITH_AT: Point = { x: 1740, y: 1560 };
export const STREET_MEDIC_AT: Point = { x: 1760, y: 760 };
export const STREET_IRIS_AT: Point = { x: STREET_BOARD.x + 140, y: STREET_BOARD.y + 80 };
export const STREET_IRIS_NIGHT_AT: Point = { x: STREET_FOUNTAIN.x - 120, y: STREET_FOUNTAIN.y + 130 };

export const SQUARE_LAME_AT: Point = { x: 960, y: 820 };
export const SQUARE_TIRED_AT: Point = { x: 1380, y: 790 };
export const CHAPTER_TWELVE_KNIGHTS: readonly NpcDef[] = [
  { id: 'graben-knight-a', name: '다친 기사', role: '회복한 그라벤 기사', skin: 'graben-folk', visualSkin: 'graben-knight-recovered', height: 150, dialogue: 'npc-graben-knight', x: SQUARE_LAME_AT.x, y: SQUARE_LAME_AT.y, facing: 'down-right' },
  { id: 'graben-knight-b', name: '지친 기사', role: '숙소 규칙 여덟 번의 기사', skin: 'graben-folk', visualSkin: 'graben-knight-weary', height: 150, labelOffset: 109, dialogue: 'npc-graben-knight', x: SQUARE_TIRED_AT.x, y: SQUARE_TIRED_AT.y, facing: 'down-left' },
];
export const SQUARE_AFTER_CURFEW: Point = { x: 940, y: 880 };
export const STREET_CURFEW_START: Point = { x: STREET_FOUNTAIN.x, y: STREET_FOUNTAIN.y + 190 };

const CAMP_BRAM_AT: Point = { x: 1220, y: 1080 };
const CAMP_ORSA_AT: Point = { x: ROSTER_TABLE.x + 80, y: ROSTER_TABLE.y + 70 };
const CAMP_PIO_AT: Point = { x: PIO_SPAR_CENTER.x + 40, y: PIO_SPAR_CENTER.y + 20 };
const CAMP_HANNA_AT: Point = { x: GRABEN_CAMP_FIRE.x - 135, y: GRABEN_CAMP_FIRE.y + 90 };
export const TOMA_AT_CAMP: Point = { x: 780, y: 1320 };
const CAMP_BENYA_AT: Point = { x: 1180, y: 1340 };
const CAMP_IDA_AT: Point = { x: 960, y: 870 };

/** 이리스가 12장 동안 종탑 거리에 나와 있어야 하는지 (그렇지 않으면 기사단 숙소에 있다) */
export function irisOnGrabenStreet(state: QuestState): boolean {
  // 14장: 카이렌에게 휴가를 여쭈러 광장에 함께 가 있거나, 해받이 마을에 가 있다.
  // 15장: 해받이 마을을 구하러 떠날 채비를 하거나 그 마을에 가 있다. 16장: chapterSixteen.ts가 따로 세운다.
  if (partyAtGorge(state) || guestStep(state) === 4 || villageStay(state) || irisAway(state) || irisOnLeave(state)) return false;
  const token = tokenStep(state);
  if (token === 2 || token === 4) return true;
  if (curfewStep(state) !== undefined) return true;
  return token === Infinity && rosterStep(state) === undefined;
}

/** 12장 손님 동료: 메인 1 첫 현상금(벽 밑 길)의 이리스, 메인 2 「두 군데의 틈」(야영지)의 브람 */
export const irisOnBounty = (state: QuestState, map: MapId): boolean => map === PLATEAU_FOOT && firstBountyActive(state);
export const bramInCampFight = (state: QuestState, map: MapId): boolean => map === GRABEN_CAMP && bramGuardsCamp(state);

/** 12장에서 쓰러졌을 때 다시 일어날 자리 */
export function chapterTwelveRestart(state: QuestState): Point | undefined {
  if (twoGapsActive(state)) return { ...GRABEN_CAMP_REST_AT };
  return undefined;
}

/** 12장이 추가하는 NPC 배치 (chapterEleven.ts가 12장 시작 후 그라벤·숙소와 함께 합친다) */
export function chapterTwelveNpcs(state: QuestState, map: MapId): NpcDef[] {
  if (!chapterTwelveStarted(state)) return [];
  switch (map) {
    case GRABEN:
      return [...CHAPTER_TWELVE_KNIGHTS];
    case GRABEN_STREET: {
      // 14장: 통금 뒤 종탑에 오르는 밤에는 이리스만 나와 있다(chapterFourteen.ts).
      if (towerNight(state)) return [];
      const irisHere = irisOnGrabenStreet(state);
      const irisNpc: NpcDef = {
        id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris',
        ...(curfewNight(state) ? STREET_IRIS_NIGHT_AT : STREET_IRIS_AT), facing: 'down',
      };
      if (curfewNight(state)) return [irisNpc];
      return [
        stand('graben-clerk', STREET_CLERK_AT, 'down'),
        stand('graben-merchant', STREET_MERCHANT_AT, 'down-right'),
        stand('graben-smith', STREET_SMITH_AT, 'down-left'),
        stand('graben-medic', STREET_MEDIC_AT, 'down-left'),
        ...(irisHere ? [irisNpc] : []),
      ];
    }
    case GRABEN_CAMP: {
      if (!grabenCampOpen(state)) return [];
      return [
        ...(bramGuardsCamp(state) ? [] : [campFolk('bram', CAMP_BRAM_AT, 'down-left')]),
        campFolk('orsa', CAMP_ORSA_AT, 'down'),
        campFolk('pio', CAMP_PIO_AT, 'left'),
        campFolk('hanna', CAMP_HANNA_AT, 'down-right'),
        campFolk('toma', TOMA_AT_CAMP, 'up-right'),
        stand('benya', CAMP_BENYA_AT, 'up-left'),
        stand('ida', CAMP_IDA_AT, 'down'),
      ];
    }
    case GRABEN_BARRACKS:
      return !irisOnGrabenStreet(state) && guestStep(state) !== 4 && !firstBountyActive(state) && !partyAtGorge(state) && !villageStay(state) && !irisAway(state) && !irisOnLeave(state)
        ? [{ id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris', x: BARRACKS_DESK.x - 150, y: BARRACKS_DESK.y + 60, facing: 'down-right' }]
        : [];
    default:
      return [];
  }
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 120, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });

const TWELVE_SPOTS: readonly { readonly active: (s: QuestState) => boolean; readonly map: MapId; readonly at: Interactable }[] = [
  { active: s => rosterStep(s) === 2, map: GRABEN_CAMP, at: spot('roster-blanks', { x: ROSTER_TABLE.x, y: ROSTER_TABLE.y + 30 }, 110, 120) },
  { active: s => curfewStep(s) === 2, map: GRABEN_STREET, at: spot('wall-overlook', STREET_WALL_OVERLOOK, 140, 125) },
  { active: s => curfewStep(s) === 3, map: GRABEN_STREET, at: spot('bell-tower', { x: STREET_BELL_TOWER.x, y: STREET_BELL_TOWER.y + 70 }, 150, 125) },
  { active: s => sockStep(s) === 0, map: GRABEN_BARRACKS, at: spot('barracks-ninth-rule', { x: 610, y: 475 }, 135, 110) },
];

export function chapterTwelveSpots(state: QuestState, map: MapId): Interactable[] {
  return TWELVE_SPOTS.filter(row => row.map === map && row.active(state)).map(row => row.at);
}

export const CHAPTER_TWELVE_SPOT_LABELS: Record<string, string> = {
  'story-bounty-board': '◆ 현상금 게시판',
  [ROSTER_PUZZLE_ID]: '◆ 오르사의 심사 서류',
  'story-wall-overlook': '◆ 성벽 위 전망',
  'story-bell-tower': '◆ 그라벤 종탑',
  'story-barracks-ninth-rule': '◆ 숙소 규칙판',
};

const iris = (text: string): DialogueLine => say('iris', '이리스', text);
const kairen = (text: string): DialogueLine => say('kairen', '카이렌', text);

export const CHAPTER_TWELVE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-bounty-board': [scene('현상금 게시판', '그라벤 시민과 상단이 붙인 마물 현상금 의뢰서가 빼곡히 붙어 있다.')],
  [ROSTER_PUZZLE_ID]: [scene('오르사의 심사 서류', '고향과 할 줄 아는 일을 적은 메모 네 장이 흩어져 있다.')],
  'story-wall-overlook': [
    scene('성벽 위 전망', '성벽 위에서 쪽문 안쪽을 내려다본다. 어둠 속에 익숙한 뒷모습이 서 있다. 브람이다.'),
    scene('성벽 위 전망', '맞은편에는 그라벤 기사단 망토를 두른 부관이 서 있다. 말소리는 바람에 묻혀 들리지 않는다.'),
    scene('성벽 위 전망', '브람이 접은 종이 한 장을 건네고 고개를 숙인다. 부관이 종이를 품에 넣고 쪽문 안으로 사라진다.'),
    hero('…브람 씨? 이 밤에 기사단 부관이랑 무슨 얘기를….'),
    iris('들어가서 물어볼까? …아니, 이미 가 버렸네. 일단 종탑으로 가자. 이 시간엔 거기서 성 안팎이 다 보여.'),
    hero('응, 알겠어. …브람 씨가 숨길 일이 있을 리 없는데, 일단 올라가 보자.'),
  ].map(line => ({ ...line, illustration: 'graben-overlook' })),
  'story-bell-tower': [
    scene('그라벤 종탑', '종탑 난간에 기대어 서자, 성 안의 꺼진 지붕들과 성벽 밖 야영지의 작은 불빛들이 한눈에 들어온다.'),
    iris('나, 처음엔 기사 될 생각 없었어. 법 같은 거 외우는 것도 딱 질색이고.'),
    hero('그런데 왜 됐어?'),
    iris('예전에 벽 밑 마을에 마물이 내려온 적이 있거든. 출동 명령 기다리다 반나절이 지나 버렸어. 그날 다친 사람 하나를 동네 사람이 업고 뛰는 걸 봤지.'),
    iris('명령 기다리는 사람이 아니라, 제일 먼저 보고 제일 먼저 뛰어가는 사람이 필요하다 싶었어. 정찰병이면 되겠다 싶었고.'),
    hero('…그래서 다친 기사도 혼자 업고 뛴 거구나.'),
    iris('응. 벽에 적힌 법도 중요하지만, 눈앞에 사람이 쓰러져 있으면 손부터 내밀어야지. 단장님도 말은 딱딱해도 사실 똑같아.'),
    scene('그라벤 종탑', '멀리 동쪽 능선 위로 새벽빛이 옅게 번진다. 날이 밝으면 성문 광장으로 내려가 카이렌에게 쪽문 이야기를 물어보자.'),
  ].map(line => ({ ...line, illustration: 'graben-tower-view' })),
  'story-barracks-ninth-rule': [
    scene('숙소 규칙판', '「하나, 신발은 가지런히. 둘, 남의 양말을 신지 않는다. 셋, 둘을 어긴 이는 이름을 적는다.」'),
    scene('숙소 규칙판', '같은 이름이 여덟 번 적혀 있고, 맨 아래 아홉 번째 줄에 반듯하고 굵은 글씨로 다른 이름이 적혀 있다.'),
    hero('…「카이렌」? 단장님이 직접 적으신 건가?'),
    hero('(광장에 계신 단장님께 직접 여쭤보자.)'),
  ].map(line => ({ ...line, illustration: 'graben-rules' })),
};

// ---------------------------------------------------------------- 평소 말

const clerk = (text: string): DialogueLine => say('graben-clerk', '서기관', text);
const merchant = (text: string): DialogueLine => say('graben-merchant', '그라벤 상인', text);
const smith = (text: string): DialogueLine => say('graben-smith', '그라벤 대장장이', text);
const medic = (text: string): DialogueLine => say('graben-medic', '기사단 의무병', text);
const benya = (text: string): DialogueLine => say('benya', '베냐', text);
const ida = (text: string): DialogueLine => say('ida', '이다', text);
const recoveredKnight = (text: string): DialogueLine => ({ speaker: '다친 기사', portrait: 'graben-knight-recovered', text });
const wearyKnight = (text: string): DialogueLine => ({ speaker: '지친 기사', portrait: 'graben-knight-weary', text });
const gatekeeper = (text: string): DialogueLine => say('graben-gatekeeper', '문지기', text);

export function chapterTwelveDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (!chapterTwelveStarted(state)) return undefined;
  const token = tokenStep(state) ?? 0;
  const roster = rosterStep(state);
  const curfew = curfewStep(state);
  const sock = sockStep(state);
  switch (npc) {
    case 'graben-gatekeeper':
      return [gatekeeper(token < 2 ? '제9조 손님이시군요. 다친 분이 오늘 아침 제 발로 걸으셨다 들었습니다.'
        : curfewNight(state) ? '통금 시간입니다. 순찰 조가 아니면 성문 밖으로 나갈 수 없습니다.'
        : '제7조 증표를 확인했습니다. 언제든 드나드십시오.')];
    case 'kairen':
      if (chapterTwelveDone(state)) return [kairen('바위 협곡 토벌 명령서가 내려왔습니다. 준비가 되시면 언제든 말씀하십시오.')];
      if (sock === 2) return [kairen('제3조는 단장에게도 예외가 없습니다. 그분께 잘 전해 주십시오.')];
      return [kairen(token < 2 ? '제7조 손님 증표는 서기관 청사에 올려 두었습니다. 확인해 보십시오.'
        : '제7조 손님은 기사단 명령에 묶이지 않습니다. 필요하신 길을 걸으십시오.')];
    case 'iris':
      if (curfewNight(state)) return [iris(curfew === 1 ? '낮이랑 달라진 다섯 곳을 다 찾아보자. 서두르지 말고 천천히 봐.' : '성벽 위 전망이랑 종탑 쪽을 살펴보자.')];
      if (curfew === 4) return [iris('어젯밤 쪽문 일… 일단 광장의 카이렌 단장님께 먼저 여쭤보자.')];
      if (chapterTwelveDone(state)) return [iris('바위 협곡이라… 드디어 벽 밑 말고 딴 데로 가네. 준비되면 같이 가자, 시온!')];
      return [iris(token === Infinity ? '외출 신청서 통과된 김에 현상금 게시판도 틈틈이 보자. 난 상금은 못 받지만, 같이 뛰는 건 재밌잖아.'
        : token < 1 ? '광장에서 다친 녀석부터 보고 와. 아까부터 괜히 다리를 끌더라.'
        : '서기관한테 증표부터 받아 와. 난 종탑 거리 게시판 앞에서 기다릴게.')];
    case 'graben-knight-a':
      return [recoveredKnight(token < 1 ? '아이고, 발목이 아직도 시큰거리네…. 정말이에요.'
        : token < 2 ? '들켰네요. …서기관 청사에 제7조 증표가 올라가 있대요. 얼른 받아 오세요!'
        : '들켰네요. …그래도 제7조 증표 받으셨다니 다행이에요! 이제 저도 뛰어야죠.')];
    case 'graben-knight-b':
      return [wearyKnight(sock === Infinity ? '단장님이 직접 적으신 거였다니! …아, 앞으론 제 양말도 꼭 챙기겠습니다.'
        : token === Infinity ? '여덟 번은 제가 잘못 신은 게 맞아요. 근데 아홉 번째는 정말 저 아니라니까요!'
        : '순찰 교대가 밀려서 다들 눈이 퀭해요. 숙소 규칙판이나 잘 지켜야지….')];
    case 'graben-clerk':
      return [clerk(roster !== undefined && roster >= 4 ? '피난민 행렬의 심사 서류는 접수되었습니다. 허가까지는 시일이 걸립니다.'
        : token >= 2 ? '제7조 증표는 늘 몸에 지니십시오. 분실 시 재발급에는 사흘이 걸립니다.'
        : '제7조 손님 증표 건으로 오셨군요. 잠시만 기다리십시오.')];
    case 'graben-mason':
      // 채석장에 간 다섯이 돌아오지 않는다. 답장 이야기가 한창일 때는 그 말이 먼저다(story/stoneLetters.ts).
      return curfew !== undefined && (state['grandma-reply']?.status ?? 'done') === 'done'
        ? [say('graben-mason', '석공', '채석장 간 형님들이 늦네요. 신고는 했는데…. 이 시간이면 벌써 와서 밥 달라고 했을 텐데.')] : undefined;
    case 'graben-merchant':
      return [merchant('어서 오세요. 고원 바람이 차니까 길 나서기 전에 약초랑 짐 한 번 더 챙겨 가세요.')];
    case 'graben-smith':
      return [smith('어서 오시오. 칼날이 무뎌지면 큰일이니 강화나 손질은 맡겨 두시오. 쓸 만한 재료가 있으면 새 벼림도 받겠소.')];
    case 'graben-medic':
      return [medic('고생 많으십니다. 다친 데가 있거나 물약 병이 비었으면 사양 말고 언제든 들르십시오.')];
    case 'bram':
      return [say('bram', '브람', chapterTwelveDone(state) ? '네가 갈 길이 남았지. 여기 사람들은 내가 본다. 몸 조심해라.'
        : '성벽 앞까지 왔는데 문턱이 제일 높더군. …그 칼 버릇 얘긴 나중에 술이나 한잔하며 하자.')];
    case 'orsa':
      return roster === Infinity
        ? [say('orsa', '오르사', '서류가 접수된 것만 해도 다행이오. 여기서 기다리는 동안은 내가 명부를 잘 지키리다.')]
        : [say('orsa', '오르사', '심사 서류 빈칸 때문에 벌써 두 번이나 돌려받았소. 한 번만 같이 봐 주시겠소?'), hero('물론이죠. 어디가 비었는지 같이 볼게요.')];
    case 'pio':
      if (pioSparStep(state) === Infinity) return [say('pio', '피오', '형, 하나도 안 밀렸어! 다음엔 내가 진짜로 한 번 뚫어 볼 거야!')];
      return [
        say('pio', '피오', state['wooden-sword']?.status === 'done'
          ? '형! 브람 아저씨가 깎아 준 목검, 아직도 멀쩡해! 한 번 겨뤄 보자!'
          : '형! 오는 길에 깎은 막대기로 매일 연습했어! 약속대로 한 번 겨뤄 보자!'),
        hero('좋아, 그동안 얼마나 늘었는지 한 번 볼까?'),
      ];
    case 'hanna':
      return [say('hanna', '한나', '다시 만나서 정말 반가워요, 시온 씨. 모닥불 옆에 죽 데워 뒀으니 쉬고 가세요.')];
    case 'toma':
      return [say('toma', '토마', '고개를 넘고 또 넘어서 여기까지 왔소. 바퀴살이 다 닳았지만 아직 굴러간다오.')];
    case 'benya':
      return [benya('포구에서 그물 깁던 손으로 요즘은 천막을 꿰매고 있소. 바람이 차니 단단히 매야지.')];
    case 'ida':
      return state['scattered-names']?.status === 'done'
        ? [ida('시온 오빠! 재너미 역참에서 얼룩이 같이 찾아 주셨잖아요! 우리 염소, 여기까지 무사히 걸어왔어요!'), hero('오, 얼룩이도 무사히 왔구나! 고개 넘느라 둘 다 고생 많았네.')]
        : [ida('밤나무골에서 데려온 염소예요. 성벽 밑 풀이 억세도 잘 먹어요.')];
    default:
      return undefined;
  }
}
