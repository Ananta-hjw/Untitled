import type { AbilityId } from '../entities/abilities.ts';
import type { DialogueId } from '../story/dialogues.ts';
import { PROPS } from './villageLayout.ts';

/**
 * 말을 걸거나 살펴볼 수 있는 대상.
 *
 * 플레이어의 발이 대상 주변의 타원(가로 반지름 radius, 세로는 원근감 때문에 그 0.6배) 안에 들어오면
 * "대화" 버튼이 나타난다. NPC를 추가할 때도 여기에 위치와 대사 id를 적으면 된다.
 * 이 파일은 Phaser를 쓰지 않아 tools/dialogue.test.mjs가 직접 불러 검사한다.
 */

/** 문처럼 벽에 바짝 붙거나 좌우로 조금 비켜 서도 편하게 닿아야 하는 사각 문턱 범위 (기준점 상대 오프셋). */
export interface InteractableReach {
  /** 좌우 반폭 */
  rx: number;
  /** 기준점 위(안쪽·벽 쪽)로 닿는 거리 */
  up: number;
  /** 기준점 아래(바깥·앞마당 쪽)로 닿는 거리 */
  down: number;
}

export interface Interactable {
  id: string;
  /** 바닥 기준 위치 (발이 닿는 곳) */
  x: number;
  y: number;
  radius: number;
  /** 지정하면 기본 타원 대신 모서리가 깎이지 않는 비대칭 문턱 범위로 판정한다. */
  reach?: InteractableReach;
  /** 말풍선을 띄울 높이 (바닥에서 위로) */
  markerHeight: number;
  /** 말풍선 가로 오프셋 (대화 지점과 실제 인물 위치가 다를 때 인물 머리 위에 맞춘다) */
  markerOffsetX?: number;
  /** 말을 걸면 나오는 대사 */
  dialogue?: DialogueId;
  /** 현장에서 잠깐 확인할 수 있는 소품 이름과 단서 */
  inspect?: { label: string; text: string };
  /** 특정 탐색 능력(파쇄 일격·도약 점프·희미한 빛·허무)으로 열어야 하는 자리 */
  needs?: AbilityId;
  /** 문·배편처럼 누르면 목적지로 이동하는 자리. inward면 바깥 맵이라도 "들어가기"로 보인다(유적의 돌문). */
  enter?: { to: string; at: { x: number; y: number }; label: string; boat?: boolean; inward?: boolean; guideToInspection?: boolean;
    /** 버튼 글을 따로 쓴다 (없으면 들어가기·나가기·배 타기) */ button?: string };
  /** 맵 연출이 직접 처리하는 자리(상자 밀기, 불 옮기기 …)의 버튼 글과 머리 위 표시. 누르면 MapStage.use가 받는다. */
  act?: { readonly button: string; readonly marker: string };
}

/** 조사 지점의 원화를 지면 기준점에 맞춰 놓는다. */
export interface StorySpotArt {
  key: string;
  width: number;
  height?: number;
  flat?: boolean;
  dx?: number;
  dy?: number;
}

const SIGN = PROPS.find((p) => p.frame === 'sign')!;

export const INTERACTABLES: Interactable[] = [
  { id: 'village-sign', x: SIGN.x, y: SIGN.y, radius: 105, markerHeight: 150, dialogue: 'village-sign' },
];

const VERTICAL_RATIO = 0.6;

function interactableDistance(x: number, y: number, item: Interactable): number {
  if (item.reach) {
    const { rx, up, down } = item.reach;
    const dx = x - item.x;
    const dy = y - item.y;
    if (Math.abs(dx) > rx || dy < -up || dy > down) return Infinity;
    // 문턱 사각형 안에서는 모서리 사각지대 없이 항상 닿고, 문 중심에 가까울수록 우선권을 갖는다.
    const midY = (down - up) / 2;
    const halfH = (up + down) / 2;
    const nx = Math.abs(dx) / rx;
    const ny = Math.abs(dy - midY) / halfH;
    return Math.min(1, Math.max(nx, ny) ** 2);
  }
  const nx = (x - item.x) / item.radius;
  const ny = (y - item.y) / (item.radius * VERTICAL_RATIO);
  return nx * nx + ny * ny;
}

/** (x, y)에서 닿는 대상 중 가장 가까운 것. 없으면 undefined. */
export function findInteractable(x: number, y: number, list: readonly Interactable[] = INTERACTABLES): Interactable | undefined {
  let best: Interactable | undefined;
  let bestDistance = 1;
  for (const item of list) {
    const distance = interactableDistance(x, y, item);
    if (distance <= bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best;
}

/** (x, y)에서 닿는 대상 모두, 가까운 순서로 */
export function interactablesInReach(x: number, y: number, list: readonly Interactable[] = INTERACTABLES): Interactable[] {
  return list
    .map(item => ({ item, d: interactableDistance(x, y, item) }))
    .filter(e => e.d <= 1)
    .sort((a, b) => a.d - b.d)
    .map(e => e.item);
}

/**
 * 대화 버튼을 눌렀을 때 고를 사람들: 가장 가까운 대상이 사람이고 손이 닿는 사람이 둘 이상이면 그 사람들(가까운 순).
 * 문·살펴보기 자리가 가장 가까우면 고르지 않고 그 대상을 쓴다.
 */
export function talkChoices(x: number, y: number, list: readonly Interactable[]): Interactable[] {
  const near = interactablesInReach(x, y, list);
  if (!near[0]?.id.startsWith('npc-')) return [];
  const people = near.filter(item => item.id.startsWith('npc-'));
  return people.length >= 2 ? people : [];
}
