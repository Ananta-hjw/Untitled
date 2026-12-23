import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { MapId } from '../world/maps.ts';
import type { NpcDef } from '../world/npcs.ts';
import type { Interactable } from '../world/interactables.ts';
import type { SneakPoint } from '../world/stealth.ts';
import { mapPoint } from '../world/mapScale.ts';

/**
 * 1장 서브 「사라지는 호박파이」: 여관의 파이가 구울 때마다 한 판씩 없어진다. 범인은 단것을 숨기는 루안이다.
 * 로제타의 부탁 → 빈 접시 → 테온 → 도란 → 통 뒤에 숨기(범인을 짐작해 본다) → 두건 쓴 사람 뒤쫓기 → 로제타.
 * 뒤쫓기는 2장 창고와 같은 숨어들기(world/stealth.ts)이고, 들키면 여관 앞에서 다시 시작한다.
 * Phaser를 쓰지 않아 tools/pumpkin-pie.test.mjs가 직접 불러 검사한다.
 */
export const PUMPKIN_PIE_QUEST = 'pumpkin-pie';
/** 두건 쓴 사람을 뒤쫓는 단계와, 로제타에게 알리는 마지막 단계 */
export const PIE_CHASE_STEP = 4;
export const PIE_REPORT_STEP = 5;

/** 진행 중이면 지금 단계, 아니면 undefined */
export function pumpkinPieStep(state: QuestState): number | undefined {
  const p = state[PUMPKIN_PIE_QUEST];
  return p && p.status !== 'done' ? p.step ?? 0 : undefined;
}

/** 두건 쓴 사람이 광장을 걷는 동안인지 (잔치가 시작되면 첫날 의뢰는 멈춘다) */
export function pieChase(state: QuestState, map: MapId): boolean {
  return map === 'village' && pumpkinPieStep(state) === PIE_CHASE_STEP && state['festival-eve']?.status !== 'done';
}

const hero = (text: string): DialogueLine => ({ speaker: '시온', portrait: 'hero-neutral', text });
const ruan = (text: string): DialogueLine => ({ speaker: '루안', portrait: 'ruan', text });
const kitchen = (text: string): DialogueLine => ({ speaker: '여관 부엌', text });

// ---------------------------------------------------------------- 여관 부엌 (실내 맵 좌표)

/** 창가 선반 위의 빈 접시와, 그 옆의 큰 통 */
export const PIE_PLATE = { x: 1280, y: 768 };
export const PIE_BARREL = { x: 1465, y: 915, rx: 46, ry: 24 };

export const PIE_SPOTS = {
  'pie-plate': { id: 'story-pie-plate', x: 1270, y: 915, radius: 95, markerHeight: 175 },
  'pie-barrel': { id: 'story-pie-barrel', x: PIE_BARREL.x, y: PIE_BARREL.y + 35, radius: 95, markerHeight: 150 },
} satisfies Record<string, Interactable>;

export const PIE_SPOT_LABELS: Readonly<Record<string, string>> = {
  'story-pie-plate': '◆ 빈 접시',
  'story-pie-barrel': '◆ 큰 통',
};

const PEEK: readonly DialogueLine[] = [
  kitchen('통 뒤에 웅크린 지 한참. 새로 구운 파이가 식을 즈음, 뒷문이 소리 없이 열렸다.'),
  hero('(두건 쓴 사람이다! 파이를 들고… 접시 밑에 동전을 밀어 넣었어.)'),
  hero('(나간다. 들키지 않게 뒤쫓자.)'),
];

export const PIE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-pie-plate': [hero('접시 밑에… 동전? 도둑이 값을 치르고 갔어.')],
  'story-pie-barrel': [...PEEK],
};

// ---------------------------------------------------------------- 범인 짐작

export type PieSuspect = 'teon' | 'doran' | 'ruan' | 'cat';
/** 통 뒤에 숨기 전에 짐작한 범인. 틀려도 벌은 없고 대사만 달라진다. */
export const PIE_GUESS_KEY = 'untitled-rpg.pie-guess';

export const PIE_SUSPECTS: readonly { readonly id: PieSuspect; readonly label: string; readonly line: string }[] = [
  { id: 'teon', label: '테온', line: '(테온이 수상해. 파이 얘기를 꺼내니까 눈이 반짝했잖아.)' },
  { id: 'doran', label: '도란', line: '(도란 아저씨라면 냄비째 없어졌을 텐데… 그래도 모르는 일이지.)' },
  { id: 'ruan', label: '루안', line: '(설마 스승님이… 에이, 단것은 쳐다보지도 않으시는데.)' },
  { id: 'cat', label: '배고픈 고양이', line: '(고양이일지도 몰라. …돈을 내는 고양이?)' },
];

export const PIE_GUESS_TEXT = { title: '누가 파이를 가져갔을까?', hint: '숨기 전에 짐작해 보세요. 틀려도 괜찮아요.' } as const;

export function parsePieGuess(raw: string | null | undefined): PieSuspect | undefined {
  return PIE_SUSPECTS.find(s => s.id === raw)?.id;
}

/** 짐작을 고른 뒤 통 뒤에서 보는 것 */
export function pieHideLines(guess: PieSuspect): DialogueLine[] {
  return [hero(PIE_SUSPECTS.find(s => s.id === guess)!.line), ...PEEK];
}

// ---------------------------------------------------------------- 뒤쫓기

/** 여관 문을 나선 시온이 서는 자리 (들켜도 여기서 다시) */
export const PIE_CHASE_START = { x: 2390, y: 2110 };
/** 여관 앞 → 큰길 → 큰 나무 아래 → 수련장 옆 → 수련장 뒤 */
export const PIE_CHASE_PATH: readonly SneakPoint[] = [
  { x: 2010, y: 2090 },
  { x: 1960, y: 1790, looks: ['down-right'] },
  { x: 1790, y: 1440, looks: ['down-right', 'right'] },
  { x: 1390, y: 1330, looks: ['right'] },
  { x: 1385, y: 1010, looks: ['down', 'down-right'] },
  { x: 1385, y: 700, looks: ['down'] },
  { x: 1120, y: 560 },
  { x: 930, y: 570 },
];
/** 두건을 벗는 곳: 수련장 뒤 */
export const PIE_HIDEOUT = PIE_CHASE_PATH.at(-1)!;

export const HOODED_FIGURE: NpcDef = {
  id: 'hooded-figure', name: '두건 쓴 사람', role: '파이 도둑', x: PIE_HIDEOUT.x, y: PIE_HIDEOUT.y, height: 156,
  dialogue: 'hooded-figure', facing: 'up',
};

export const PIE_CAUGHT_LINES: DialogueLine[] = [
  { speaker: '두건 쓴 사람', text: '……!' },
  hero('(들켰다! 지붕 그늘로 사라졌어… 여관 앞에서 다시 기다려 보자.)'),
];

/** 수련장 뒤의 대화. 첫 줄은 짐작에 따라 바뀌고, 둘째 줄에서 두건을 벗는다. */
export const PIE_UNMASK_LINE = 1;
export const PIE_REVEAL_LINES: DialogueLine[] = [
  hero('…스승님?'),
  ruan('…….'),
  ruan('기척을 얼마나 읽는지 시험한 거다. 합격이다.'),
  hero('입가에 호박 묻었어요.'),
  ruan('……이건 수련의 일부다.'),
  hero('그냥 사 드시면 되잖아요.'),
  ruan('제자들 앞에서 단것을 사 먹으라고? …검은 놓아도 체면은 못 놓는다.'),
];

export function pieRevealLines(guess: PieSuspect | undefined): DialogueLine[] {
  return guess === 'ruan' ? [hero('…진짜 스승님이었네요.'), ...PIE_REVEAL_LINES.slice(1)] : PIE_REVEAL_LINES;
}

/** 뒤쫓는 동안 광장에 루안은 없다: 두건을 쓰고 걷고 있다. */
export function withoutPieThief(people: NpcDef[], state: QuestState, map: MapId | undefined): NpcDef[] {
  return map !== undefined && pieChase(state, map) ? people.filter(n => n.id !== 'ruan') : people;
}

// ---------------------------------------------------------------- 습격 뒤: 다친 루안 곁의 파이

const pieDone = (state: QuestState): boolean => state[PUMPKIN_PIE_QUEST]?.status === 'done';

/** 습격이 끝난 뒤부터 1장이 끝날 때까지, 다친 루안 곁에 로제타의 파이가 놓여 있다. */
export function pieBesideRuan(state: QuestState): boolean {
  return pieDone(state) && state['village-raid']?.status === 'done' && state['first-sword']?.status !== 'done';
}
/** 다친 루안(습격 뒤의 자리)의 오른쪽 */
export const PIE_BESIDE_RUAN = (() => { const at = mapPoint({ x: 1080, y: 1150 }); return { x: at.x + 78, y: at.y + 10 }; })();
export const PIE_AFTER_RAID_LINES: readonly DialogueLine[] = [ruan('이 파이 말이냐. 로제타가 두고 갔다. …고양이 몫이라더구나.')];
