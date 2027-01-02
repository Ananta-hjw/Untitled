import { mapPoint } from './mapScale.ts';
import type { DialogueId } from '../story/dialogues.ts';
import { interiorShop, type InteriorId } from './interiors.ts';
import { LINEA_YARD, type VillageArea } from './villageLayout.ts';
import type { ChapterThreeNpcId } from '../story/chapterThree.ts';
import type { ChapterFiveNpcId } from '../story/chapterFive.ts';
import type { ChapterElevenNpcId } from '../story/chapterEleven.ts';
import type { ChapterThirteenNpcId } from '../story/chapterThirteen.ts';
import type { ChapterFourteenNpcId } from '../story/chapterFourteen.ts';
import type { ChapterTwelveNpcId } from '../story/chapterTwelve.ts';
import type { ChapterTenNpcId } from '../story/chapterTen.ts';
import type { ChapterFourNpcId } from '../story/chapterFour.ts';

/**
 * 로웬 마을 사람들 (docs/story.md 마을 사람들, docs/rowen-village.md 배치).
 *
 * 모두 8방향 걷기 그림(walk_cardinal/walk_diagonal 시트)으로 그린다.
 * 장사를 하는 사람(도란, 메리나, 로제타)은 가게 안(실내 맵)에서 자기 자리를 지키며, 도란은 모루 앞에서 망치질한다.
 * 치유사 에일라는 낮에는 치유소 안에서 지낸다(가게 주인은 아니라 조금씩 오간다).
 * 나머지는 자기 자리 주변을 천천히 돌아다닌다.
 * 페른은 습격 다음 날 도착하므로(docs/story-chapter1.md) 첫날에는 없다.
 * 이 파일은 Phaser를 쓰지 않아 tools/npcs.test.mjs가 직접 불러 검사한다.
 */

export type NamedNpcId =
  | 'serena' | 'sia' | 'linea' | 'ruan' | 'herman' | 'eila'
  | 'merina' | 'doran' | 'rosetta' | 'vernel' | 'teon'
  // 2장부터 광장 남문 안쪽에 수레를 세우는 떠돌이 행상인 (story/chapterTwo.ts)
  | 'fern';

export type ChapterTwoNpcId = 'evan' | 'joan' | 'marta' | 'morgan' | 'finn' | 'dor' | 'fog-innkeeper' | 'toby' | 'bell-ringer' | 'bell-ringer-mother'
  | 'mill-apprentice' | 'fisher-daughter' | 'herbalist-elder' | 'innkeeper-wife' | 'ferry-fisher' | 'fishing-elder';
/** 1장에서 숲에 숨었다가 돌아오는 남문의 막내 병사 (story/forestVoice.ts) */
export type RescuedNpcId = 'rick';
/** 1장 서브 「사라지는 호박파이」의 두건 쓴 사람 (story/pumpkinPie.ts) */
export type PieNpcId = 'hooded-figure';
export type SuccessorNpcId = 'bram' | 'mirel' | 'kairen' | 'velka' | 'razen';
/** 이름 없이 그림만 있는 사람들 (모르간 창고와 나루의 일꾼) */
export type ExtraSkin = 'warehouse-worker-a' | 'warehouse-worker-b' | 'ferry-fisher-crew-a' | 'ferry-fisher-crew-b' | PieNpcId;
/** 11장: 제 그림이 있는 이리스와 루미에라, 병사 그림을 빌리되 수비대로 싸우지 않는 그라벤 사람 */
export type PlateauSkin = 'iris' | 'lumiera' | 'graben-folk' | 'graven-knight' | 'graben-gatekeeper' | 'graben-mason';
export type ChapterTwelveSkin = 'graben-clerk' | 'graben-merchant' | 'graben-smith' | 'graben-medic'
  | 'benya' | 'ida' | 'graben-knight-recovered' | 'graben-knight-weary';
export type NpcSkin = ChapterFourteenNpcId | ChapterThirteenNpcId | ChapterTwelveSkin | RescuedNpcId | ChapterTenNpcId | NamedNpcId | ChapterTwoNpcId | ChapterThreeNpcId | ChapterFiveNpcId | SuccessorNpcId | ExtraSkin | PlateauSkin | 'enok-empty' | 'soldier' | 'toma' | 'gord' | 'tavern-keeper' | 'magda' | 'pio' | 'hanna' | 'orsa' | 'deserter-a' | 'deserter-b' | 'deserter-c';
export type NpcId = NamedNpcId | RescuedNpcId | PieNpcId | ChapterTwoNpcId | ChapterThreeNpcId | ChapterFourNpcId | ChapterTenNpcId | ChapterElevenNpcId | ChapterTwelveNpcId | ChapterThirteenNpcId | ChapterFourteenNpcId | SuccessorNpcId | `guard-${string}` | `companion-${string}` | `guild-${string}`;

export interface NpcDef {
  id: NpcId;
  /** 여러 일반 병사는 위치·대화만 다르고 하나의 그래픽을 공유한다. */
  skin?: NpcSkin;
  /** 전투 수치는 기존 프로필을 쓰더라도 외형은 이 인물의 그림으로 표시한다. */
  visualSkin?: NpcSkin;
  facing?: Direction8;
  /** 머리 위 이름표와 대화창에 나오는 이름 */
  name: string;
  /** 하는 일 (문서용, 화면에는 아직 쓰지 않는다) */
  role: string;
  /** 처음 서 있는 자리 (발 위치) */
  x: number;
  y: number;
  /** 화면에 그리는 키 (발에서 머리끝까지) */
  height: number;
  dialogue: DialogueId;
  /** 가게를 지키는 사람. 돌아다니지 않는다. */
  shop?: boolean;
  /** 돌아다니는 범위 (처음 자리에서의 반지름). 장사하는 사람은 없다(서 있는다). */
  wander?: number;
  /** 건물 안에 있으면 그 실내. 없으면 바깥(area)에 있다. */
  inside?: InteriorId;
  /** 바깥에 있을 때 어느 마을 맵인지. 없으면 광장(village) */
  area?: VillageArea;
  /** 카운터 뒤처럼 바로 다가갈 수 없는 자리면, 말을 거는 자리를 이만큼 앞(아래)으로 옮긴다. */
  talkOffset?: number;
  /** Horizontal offset from the character to a reachable interaction point. */
  talkOffsetX?: number;
  /** A fixed story pose, restored from the quest-derived NPC definition. */
  storyAction?: string;
  labelOffset?: number;
  shadow?: boolean;
  /** Keep a patient above the bed art even when the torso pivot is behind its floor contact. */
  depthOffset?: number;
  /**
   * 맡은 일 (습격 뒤 복구·치료·경계): 이 자리들을 차례로 오가며, 각 자리에 멈춰 있는 동안 머리 위에 하는 일을 띄운다.
   * 있으면 wander 대신 이것을 따른다. 첫 자리가 처음 서 있는 자리다.
   */
  duty?: DutyPoint[];
}

export interface DutyPoint {
  x: number; y: number; label: string; facing?: Direction8;
  /** Character-specific work animation while stopped at this station. */
  action?: string;
  durationMs?: number;
}

/** 맡은 일 자리에 멈춰 일하는 시간(ms, 게임 시계) */
export function dutyPauseMs(rand: () => number): number {
  return 3200 + rand() * 3300;
}

export function npcSkin(def: NpcDef): NpcSkin { return def.visualSkin ?? def.skin ?? def.id as NpcSkin; }

const BASE_NPCS: NpcDef[] = [
  // 북쪽 맵: 집들 앞
  { id: 'serena', name: '세레나', role: '시온의 어머니', area: 'village-north', x: 700, y: 600, height: 148, dialogue: 'npc-serena', wander: 110 },
  { id: 'sia', name: '시아', role: '시온의 여동생', area: 'village-north', x: 290, y: 680, height: 132, dialogue: 'npc-sia', wander: 150 },
  { id: 'linea', name: '리네아', role: '시온의 친한 친구', area: 'village-north', ...LINEA_YARD, height: 142, dialogue: 'npc-linea', wander: 100 },
  { id: 'herman', name: '헤르만', role: '촌장', area: 'village-north', x: 1290, y: 525, height: 150, dialogue: 'npc-herman', wander: 100 },
  // 광장
  { id: 'ruan', name: '루안', role: '첫 스승', x: 780, y: 900, height: 156, dialogue: 'npc-ruan', wander: 120 },
  // 장사하는 사람은 가게 안: 메리나와 로제타는 카운터 뒤, 도란은 모루 옆
  { id: 'merina', name: '메리나', role: '잡화점 주인', ...interiorShop('store'), height: 144, dialogue: 'npc-merina', shop: true },
  { id: 'doran', name: '도란', role: '대장장이', ...interiorShop('smithy'), height: 156, dialogue: 'npc-doran', shop: true },
  { id: 'rosetta', name: '로제타', role: '여관 주인', ...interiorShop('inn'), height: 146, dialogue: 'npc-rosetta', shop: true },
  // 치유사 에일라는 낮에는 치유소 안에서 조금씩 오간다. 습격 뒤 자리는 story/chapterOne.ts가 정한다.
  { id: 'eila', name: '에일라', role: '치유사', ...interiorShop('clinic'), talkOffset: 0, height: 146, dialogue: 'npc-eila', wander: 70 },
  { id: 'vernel', name: '베르넬', role: '유적 연구자', x: 1660, y: 1610, height: 150, dialogue: 'npc-vernel', wander: 70 },
  { id: 'teon', name: '테온', role: '경비대장', x: 1340, y: 1450, height: 150, dialogue: 'npc-teon', wander: 100 },
];

export const NPCS = BASE_NPCS.map(n => n.inside || n.id === 'linea' ? n : mapPoint(n));

/**
 * 마을 사람은 맵 안을 넓게 돌아다닌다: 지금 자리에서 이 거리 안의 아무 곳이나 다음 목적지로 고른다.
 * 처음 자리에 묶이지 않으므로 시간이 지나면 맵 곳곳으로 퍼진다. 순찰 병사만 자기 자리 주변(wander)을 돈다.
 */
export const NPC_ROAM_HOP = 520;
/** 말을 건 뒤 그 자리에 서서 플레이어 쪽을 보고 있는 시간(ms, 게임 시계). 대화 중에는 시계가 멈춘다. */
export const NPC_TALK_PAUSE_MS = 2500;

export const NPC_WALK_SPEED = 78;
/**
 * 한 걸음에 나아가는 거리 (키에 대한 비율). 걷기 시트의 옆모습에서 잰 보폭(키의 약 0.26~0.33)에 맞췄다.
 * 걸음 그림은 시간이 아니라 걸은 거리에 맞춰 넘긴다. 그래야 발이 바닥에서 미끄러지지 않는다.
 */
export const NPC_STEP_RATIO = 0.29;

/**
 * 걸은 거리(px)에 해당하는 걷기 그림. poses는 한 주기(두 걸음)의 그림 순서다(예: [1, 2, 3, 2]).
 * 한 그림이 반 걸음을 맡는다.
 */
export function walkPose(distance: number, height: number, poses: readonly number[]): number {
  const perPose = (NPC_STEP_RATIO * height * 2) / poses.length;
  return poses[Math.floor(Math.max(0, distance) / perPose) % poses.length];
}

/**
 * 빠른 추종·전투 이동 시 걷기 사이클이 과속(18fps+)되어 발이 허둥거리는 현상을 막기 위해
 * 한 프레임에 누적되는 보폭 거리를 최대 maxFps 기준으로 완만하게 제한한다.
 */
export function capWalkStep(moved: number, dt: number, height: number, posesLen: number, maxFps = 10.5): number {
  if (moved <= 0 || dt <= 0 || posesLen <= 0) return Math.max(0, moved);
  const perPose = (NPC_STEP_RATIO * height * 2) / posesLen;
  return Math.min(moved, perPose * maxFps * dt);
}

export type Direction8 = 'down' | 'down-right' | 'right' | 'up-right' | 'up' | 'up-left' | 'left' | 'down-left';

const DIRECTIONS: Direction8[] = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];

/** 이동 방향(화면 좌표, y는 아래로 +)에 가장 가까운 8방향 */
export function direction8(dx: number, dy: number, fallback: Direction8 = 'down'): Direction8 {
  if (dx === 0 && dy === 0) return fallback;
  const index = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return DIRECTIONS[(index + 8) % 8];
}

/**
 * 연속 이동 중 45° 경계에서 방향이 덜덜 깜박이는 현상을 막기 위한 히스테리시스 포함 8방향 판정.
 * 현재 방향(previous)의 중심각에서 ±marginDeg 안쪽이면 기존 방향을 유지한다.
 */
export function direction8Smooth(dx: number, dy: number, previous: Direction8, marginDeg = 28): Direction8 {
  if (dx === 0 && dy === 0) return previous;
  const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
  const prevIdx = DIRECTIONS.indexOf(previous);
  if (prevIdx >= 0) {
    const prevAngle = prevIdx * 45;
    const diff = Math.abs((angle - prevAngle + 540) % 360 - 180);
    if (diff <= marginDeg) return previous;
  }
  return DIRECTIONS[Math.round(angle / 45) % 8];
}

/**
 * 다음에 걸어갈 곳. 처음 자리를 중심으로 반지름 안에서 고르고, 걸을 수 없거나 곧게 갈 수 없으면 다시 고른다.
 * 마땅한 곳이 없으면 처음 자리로 돌아간다. rand는 0 이상 1 미만의 수를 돌려준다.
 */
export function pickWanderTarget(
  home: { x: number; y: number }, radius: number, rand: () => number,
  canGo: (x: number, y: number) => boolean,
): { x: number; y: number } {
  for (let i = 0; i < 10; i++) {
    const angle = rand() * Math.PI * 2;
    const distance = radius * (0.35 + 0.65 * rand());
    const x = home.x + Math.cos(angle) * distance;
    const y = home.y + Math.sin(angle) * distance * 0.6;
    if (canGo(x, y)) return { x, y };
  }
  return { x: home.x, y: home.y };
}

/** 맵 안을 자유롭게 돌아다니는지 (경비병·초소장 테온·치유소 에일라·장사하는 사람은 자기 자리 주변을 지킨다) */
export function roamsFreely(def: NpcDef): boolean {
  return def.wander !== undefined && !def.id.startsWith('guard-') && def.id !== 'teon' && def.id !== 'eila';
}

/**
 * 자유롭게 돌아다니는 사람의 다음 목적지: 지금 자리에서 NPC_ROAM_HOP 안의 갈 수 있는 곳.
 * 멀리 있는 곳부터 고르려고 거리의 하한을 둔다. 마땅한 곳이 없으면 없음(undefined) — 잠시 쉬고 다시 고른다.
 */
export function pickRoamTarget(
  from: { x: number; y: number }, rand: () => number, canGo: (x: number, y: number) => boolean,
): { x: number; y: number } | undefined {
  for (let i = 0; i < 16; i++) {
    const angle = rand() * Math.PI * 2;
    const distance = NPC_ROAM_HOP * (i < 8 ? 0.45 + 0.55 * rand() : 0.15 + 0.4 * rand());
    const x = from.x + Math.cos(angle) * distance;
    const y = from.y + Math.sin(angle) * distance * 0.7;
    if (canGo(x, y)) return { x, y };
  }
  return undefined;
}

/** 한 곳에 도착한 뒤 쉬는 시간 (ms) */
export function wanderPauseMs(rand: () => number): number {
  return 1500 + rand() * 2500;
}

/** 성능 테스트에서 고를 수 있는 인원 (0 = 끔). 일시정지 메뉴에서 차례로 바꾼다. */
export const STRESS_STEPS = [0, 50, 100, 200] as const;

export function nextStressCount(current: number): number {
  const i = STRESS_STEPS.indexOf(current as (typeof STRESS_STEPS)[number]);
  return STRESS_STEPS[(i + 1) % STRESS_STEPS.length];
}

/**
 * 성능 테스트용 마을 사람: 기존 사람들의 그림을 돌려 쓰며 count명을 마을 곳곳에 세운다.
 * 모두 돌아다니게 해서 가장 무거운 경우를 잰다. canStand는 서 있을 수 있는 곳인지 판단한다.
 */
export function stressNpcs(
  count: number, base: readonly NpcDef[], rand: () => number,
  bounds: { left: number; top: number; right: number; bottom: number },
  canStand: (x: number, y: number) => boolean,
): NpcDef[] {
  const result: NpcDef[] = [];
  for (let i = 0; i < count; i++) {
    const source = base[i % base.length];
    let x = source.x, y = source.y;
    for (let tries = 0; tries < 30; tries++) {
      const px = bounds.left + rand() * (bounds.right - bounds.left);
      const py = bounds.top + rand() * (bounds.bottom - bounds.top);
      if (canStand(px, py)) {
        x = px; y = py;
        break;
      }
    }
    result.push({ ...source, name: `${source.name} ${i + 1}`, x, y, shop: false, wander: 160 });
  }
  return result;
}
