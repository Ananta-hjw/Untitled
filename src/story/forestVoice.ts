import { RAID_LEVELS } from '../combat/monsterLevel.ts';
import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef } from '../world/npcs.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import { litNightDialogue, rickOnDuty } from './litNight.ts';
import type { QuestId, QuestState } from './quests.ts';

/**
 * 1장 메인 「숲에서 들린 소리」 (docs/story-chapter1.md): 습격 다음 날, 돌아오지 않은 또 한 사람인 남문의 막내 병사 릭을 찾아 숲으로 들어간다.
 * 시온은 릭을 찾으러 간다. 시아일지 모른다는 희망은 숲에서 울음소리를 들었을 때 처음 생긴다.
 * 권속을 누가 불러 갔는지, 어디로 갔는지는 말하지 않는다(동쪽으로 갔다는 말은 2장의 페른이 처음 한다).
 *
 * 단계: 0 테온 · 1 들판의 부러진 창 · 2 추적자 셋 · 3 숲길의 끌린 자국 · 4 숲 안쪽의 소리 · 5 추적자 넷과 나방 둘 · 6 릭 · 7 테온에게 · 8 세레나
 * 퀘스트 정의는 quests.ts에 있다. 이 파일은 Phaser를 쓰지 않아 tools/forest-voice.test.mjs가 직접 불러 검사한다.
 */
export const FOREST_VOICE_QUEST: QuestId = 'forest-voice';

/** 진행 중인 단계 (받지 않았거나 마쳤으면 undefined) */
export function forestVoiceStep(state: QuestState): number | undefined {
  const progress = state[FOREST_VOICE_QUEST];
  return progress && progress.status !== 'done' ? progress.step ?? 0 : undefined;
}

/** 릭을 마을로 데려왔다 (세레나에게 이야기하는 단계부터 그 뒤로 내내) */
function rickRescued(state: QuestState): boolean {
  return state[FOREST_VOICE_QUEST]?.status === 'done' || (forestVoiceStep(state) ?? 0) >= 8;
}

// ---------------------------------------------------------------- 사람

/** 릭이 숨은 속 빈 참나무 (서쪽 숲길 남서쪽의 참나무 앞) */
export const HOLLOW_OAK: Point = { x: 585, y: 1680 };
/** 테온이 릭을 맞는 남문 안 광장 (남문 아치 그림에 가리지 않는 위쪽). 이 단계 동안에는 순찰하지 않고 서 있는다. */
export const TEON_WAITING: Point = { x: 1790, y: 1810 };
export const RICK_BY_TEON: Point = { x: 1650, y: 1800 };
/** 화면이 밝아질 때 시온이 서는 자리 (릭과 테온 앞) */
export const HERO_BY_TEON: Point = { x: 1735, y: 1890 };
/** 돌아온 뒤로 내내 지키는 남문 안쪽 (망루 왼쪽. 오른쪽에는 2장부터 페른의 수레가 선다) */
export const RICK_AT_GATE: Point = { x: 1090, y: 1800 };

/** 싸우지 않는 이야기 인물. */
export const RICK: NpcDef = {
  id: 'rick', name: '릭', role: '남문의 막내 병사', skin: 'rick', area: 'village', ...RICK_AT_GATE, height: 142,
  dialogue: 'npc-rick', facing: 'down',
};

/** 이 맵에 서 있는 릭. map이 없으면 어디에 있든. */
export function rickNpcs(state: QuestState, map: MapId | undefined): NpcDef[] {
  // 6장 「불 켜진 밤」에는 수련장과 북쪽 길에 있다.
  const duty = rickOnDuty(state);
  if (duty) return map === undefined || map === duty.map
    ? [{ ...RICK, area: duty.map, ...duty.at, facing: duty.facing, storyAction: duty.action }] : [];
  const step = forestVoiceStep(state);
  const [home, at, facing] = rickRescued(state) ? ['village', RICK_AT_GATE, 'down'] as const
    : step === 7 ? ['village', RICK_BY_TEON, 'right'] as const
      : step === 6 ? ['west-forest', { x: HOLLOW_OAK.x + 80, y: HOLLOW_OAK.y + 20 }, 'down-right'] as const : [undefined, RICK, 'down'] as const;
  return home && (map === undefined || map === home) ? [{ ...RICK, x: at.x, y: at.y, facing, ...(home === 'west-forest' ? { storyAction: 'oak-hide' } : {}) }] : [];
}

/** 습격 뒤의 마을 사람들에 릭을 더하고, 테온은 이야기할 동안 자리를 지키게 한다. */
export function placeForestPeople(people: NpcDef[], state: QuestState, map: MapId | undefined): NpcDef[] {
  const step = forestVoiceStep(state);
  const waiting = step === 0 || step === 7;
  return [
    ...people.map(n => waiting && n.id === 'teon' ? { ...n, ...TEON_WAITING, wander: undefined, duty: undefined, facing: 'down-left' as const } : n),
    ...rickNpcs(state, map),
  ];
}

const say = (speaker: string, portrait: DialogueLine['portrait'], text: string): DialogueLine => ({ speaker, portrait, text });
const hero = (text: string): DialogueLine => say(HERO_NAME, 'hero-neutral', text);
export const rick = (text: string): DialogueLine => say('릭', 'rick', text);

/** 릭의 평소 대사. homecoming은 6장, 돌아온 로웬 */
export function rickDialogue(state: QuestState, homecoming: boolean): DialogueLine[] {
  if (homecoming) return litNightDialogue('rick', state) ?? [rick('시온 씨! 돌아오셨군요. 저 이제 문 앞에서 안 도망쳐요. …아, 그날도 도망친 건 아니었지만요.')];
  return forestVoiceStep(state) === 7
    ? [rick('대장님… 화나셨을까요? 창도 부러뜨렸는데.')]
    : [rick('다친 데는 없어요. 다리가 아직 후들거리긴 하는데… 문 앞에 서 있으면 조금 나아요.')];
}

// ---------------------------------------------------------------- 권속

/** 부러진 창 둘레를 뒤지던 추적자 셋 */
export const FIELD_TRACKERS: readonly Point[] = [{ x: 1840, y: 1010 }, { x: 1360, y: 1000 }, { x: 1650, y: 1130 }];
/** 참나무로 되돌아온, 다친 채 남은 권속 (추적자 넷과 잿빛 나방 둘) */
export const OAK_HUNTERS: readonly (Point & { readonly key: EnemyKey })[] = [
  { key: 'corrosion-tracker', x: 900, y: 1560 }, { key: 'corrosion-tracker', x: 900, y: 1800 },
  { key: 'corrosion-tracker', x: 420, y: 1900 }, { key: 'corrosion-tracker', x: 690, y: 1960 },
  { key: 'ashen-moth', x: 780, y: 1440 }, { key: 'ashen-moth', x: 350, y: 1480 },
];

export interface ForestSpawn extends Point { key: EnemyKey; level: number; id: string }

/** 이번 단계에 아직 쓰러뜨리지 못한 권속 (다시 들어와도 남은 수만 나온다) */
export function forestSpawns(state: QuestState, map: MapId): ForestSpawn[] {
  const step = forestVoiceStep(state);
  const pack = step === 2 && map === 'south-field' ? FIELD_TRACKERS.map(p => ({ ...p, key: 'corrosion-tracker' as const }))
    : step === 5 && map === 'west-forest' ? OAK_HUNTERS : [];
  const count = pack.length ? state[FOREST_VOICE_QUEST]!.count : 0;
  return pack.map((foe, i) => ({ ...foe, level: foe.key === 'ashen-moth' ? RAID_LEVELS.moth : RAID_LEVELS.tracker, id: `forest-voice-${step}-${i}` })).slice(count);
}

/** 이 퀘스트의 싸움에서는 불러낸 권속만 센다 (숲에 원래 사는 마물은 세지 않는다). */
export function forestKillCounts(state: QuestState, map: MapId, storyFoe: boolean): boolean {
  return storyFoe || !(map === 'west-forest' && forestVoiceStep(state) === 5);
}

// ---------------------------------------------------------------- 살펴보는 자리

export const FOREST_SPOTS = {
  'broken-spear': { id: 'story-broken-spear', x: 1590, y: 880, radius: 95, markerHeight: 60 },
  'drag-marks': { id: 'story-drag-marks', x: 2620, y: 1290, radius: 95, markerHeight: 55 },
  'forest-voice': { id: 'story-forest-voice', ...HOLLOW_OAK, radius: 110, markerHeight: 130 },
} satisfies Record<string, Interactable>;

export const FOREST_SPOT_LABELS: Readonly<Record<string, string>> = {
  'story-broken-spear': '◆ 부러진 창',
  'story-drag-marks': '◆ 끌린 자국',
  'story-forest-voice': '◆ 숲 안쪽의 소리',
};

export const FOREST_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-broken-spear': [
    hero('부러진 창… 남문 병사들이 쓰는 창이야. 릭이 여기까지 놈들을 끌고 왔어.'),
    hero('풀이 눌린 자국이 숲 쪽으로 이어져. 그런데… 놈들도 아직 이 근처에 있어!'),
  ],
  'story-drag-marks': [
    hero('다리를 끌며 걸은 자국이야. 숲 안쪽으로 들어갔어.'),
    hero('피는 거의 없어. 살아 있을 거야.'),
  ],
  'story-forest-voice': [
    { speaker: '???', text: '…흑… 흐윽…' },
    hero('…울음소리? 시아…? 시아야!'),
    hero('나무껍질이 발톱 자국투성이야. 안에 누가 있어!'),
    rick('시, 시온 씨…?'),
    hero('…릭이구나.'),
    rick('죄송해요. 여동생분인 줄 아셨죠. 저라서… 죄송해요.'),
    hero('아니야. 살아 있어서 다행이야. 정말로.'),
    rick('뒤, 뒤에요! 남은 놈들이 다시 와요!'),
    hero('거기 그대로 있어. 금방 끝낼게.'),
  ],
};
