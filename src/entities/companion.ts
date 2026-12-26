import type { NpcDef } from '../world/npcs.ts';

/**
 * 동료: 플레이어가 조작하지 않고 주인공을 따라다니며 스스로 싸우는 사람 (Phaser를 쓰지 않아
 * tools/companion.test.mjs가 직접 불러 검사한다). 싸움은 1장 수비대의 entities/npcCombat.ts(NpcFighter)를 그대로 쓴다.
 *
 * - 따라오기: 주인공에게서 followDistance보다 멀면 다가오고, runDistance보다 멀면 뛰며, warpDistance보다 멀면
 *   (길이 막혔거나 맵을 옮긴 뒤) 주인공 뒤로 옮겨 온다.
 * - 싸우기: 주인공에게서 leash 안의 적만 노린다(멀리 혼자 쫓아가지 않는다). 보스는 노리지 않는다.
 * - 쓰러지지 않는다: 체력이 다하면 무릎을 꿇었다가 recoverMs 뒤 다시 일어난다. 주인공이 동료를 지킬 필요가 없다.
 * - 연계: 주인공이 패링·저스트 회피로 적을 휘청이게 하면 동료가 focusMs 동안 그 적을 먼저 노리고, 휘청이는 적에게는 더 세게 친다.
 * - 동료는 주인공보다 약하다: 피해는 주인공 피해의 damageScale.
 */
export const COMPANION = {
  followDistance: 120,
  runDistance: 360,
  warpDistance: 1000,
  /**
   * 따라올 때 주인공 걸음에 대한 빠르기: followDistance에서 walkScale, runDistance부터 runScale이고 그 사이는 매끄럽게 오른다
   * (followScale). 둘을 거리 하나로 딱 나누면 걷는 동료가 주인공보다 느려 runDistance 근처에 처진 채 걷기와 뛰기를 오갔다.
   */
  walkScale: 0.95,
  runScale: 1.5,
  /** 주인공에게서 이 거리 안의 적만 노린다 */
  leash: 520,
  recoverMs: 8000,
  focusMs: 2500,
  /** 주인공 피해(평균)에 대한 동료의 피해 비율, 휘청이는 적에게 더하는 배율 */
  damageScale: 0.6,
  staggerBonus: 1.5,
} as const;

/** 함께 다닐 수 있는 동료 */
export type CompanionId = 'joan' | 'kaya' | 'bram' | 'mirel' | 'teon' | 'iris';

export interface CompanionDef {
  id: CompanionId;
  name: string;
  /**
   * 전투 프로필(config.ts NPC_COMBAT.profiles): 조안은 긴 노로 싸우는 창술사, 카야는 활과 덫을 쓰는 사냥꾼,
   * 브람은 넓은 칼로 막아서고 밀쳐 내는 늙은 용병, 미렐은 치지 않고 곁에서 정화와 장막으로 돕는 치유사, 테온은 길목을 막아서는 경비대장 프로필이다.
   */
  skin: 'joan' | 'kaya' | 'bram' | 'mirel' | 'teon' | 'iris';
  /** 그림: 조안은 자신의 걷기·전투 SD, 카야·브람·미렐은 전투 그림이 오기 전까지 걷기 그림으로 싸운다(미렐의 고갈은 치료 자세). */
  visualSkin: 'joan' | 'kaya' | 'bram' | 'mirel' | 'teon';
  height: number;
  role: string;
  /**
   * 함께 싸우는 사람(guest): 동료처럼 따라다니며 싸우지만 저장되지 않고, 장면이 정한 맵과 단계에서만 나온다
   * (3장 메인 3의 카야: 연못골에서만). 보스전 결계 안에서도 물러나지 않고 보스 대신 졸개를 맡는다.
   */
  guest?: boolean;
  /** 보스(중간 보스 포함)도 노린다 (브람: 시온 곁에서 정면으로 맞서는 사람이다). 없으면 졸개만 맡는다. */
  fightsBosses?: boolean;
}

export const COMPANIONS: Record<CompanionId, CompanionDef> = {
  joan: { id: 'joan', name: '조안', skin: 'joan', visualSkin: 'joan', height: 142, role: '동료' },
  kaya: { id: 'kaya', name: '카야', skin: 'kaya', visualSkin: 'kaya', height: 140, role: '연못골의 사냥꾼', guest: true },
  bram: { id: 'bram', name: '브람', skin: 'bram', visualSkin: 'bram', height: 158, role: '행렬의 늙은 용병', guest: true, fightsBosses: true },
  mirel: { id: 'mirel', name: '미렐', skin: 'mirel', visualSkin: 'mirel', height: 144, role: '흰 꽃의 치유사', guest: true },
  teon: { id: 'teon', name: '테온', skin: 'teon', visualSkin: 'teon', height: 150, role: '경비대장', guest: true },
  // 전용 걷기·전투 그림이 오기 전까지 카야의 걷기 그림을 빌린다.
  iris: { id: 'iris', name: '이리스', skin: 'iris', visualSkin: 'kaya', height: 144, role: '그라벤 정찰병', guest: true },
};

export const COMPANION_SAVE_KEY = 'untitled-rpg.companion';

export function isCompanionId(id: unknown): id is CompanionId {
  return typeof id === 'string' && Object.hasOwn(COMPANIONS, id);
}

/** 저장된 동료를 읽는다. 깨졌거나 모르는 값, 저장하지 않는 사람(guest)이면 없음 */
export function parseCompanion(raw: string | null): CompanionId | undefined {
  return isCompanionId(raw) && !COMPANIONS[raw].guest ? raw : undefined;
}

/** 동료를 그리는 데 쓰는 NPC 정의 (대화하지 않고, 돌아다니지 않는다) */
export function companionNpcDef(id: CompanionId, at: { x: number; y: number }): NpcDef {
  const def = COMPANIONS[id];
  return {
    id: `companion-${id}`, skin: def.skin, visualSkin: def.visualSkin, name: def.name, role: def.role,
    x: at.x, y: at.y, height: def.height, dialogue: `npc-${id}`,
  };
}

/** 주인공 뒤의 자리: 주인공이 바라보는 반대쪽으로 followDistance (바닥 원근으로 세로는 짧게) */
export function followSpot(hero: { x: number; y: number }, facing: { x: number; y: number }): { x: number; y: number } {
  const length = Math.hypot(facing.x, facing.y) || 1;
  return { x: hero.x - (facing.x / length) * COMPANION.followDistance, y: hero.y - (facing.y / length) * COMPANION.followDistance * 0.6 };
}

export type FollowPlan =
  | { kind: 'stay' }
  | { kind: 'move'; x: number; y: number; scale: number }
  | { kind: 'warp' };

/** 주인공(또는 지킬 자리)에서 distance만큼 떨어졌을 때의 빠르기 배율: walkScale에서 runScale까지 smoothstep */
export function followScale(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - COMPANION.followDistance) / (COMPANION.runDistance - COMPANION.followDistance)));
  return COMPANION.walkScale + (COMPANION.runScale - COMPANION.walkScale) * t * t * (3 - 2 * t);
}

/** 동료가 이번에 할 이동: 가까우면 서 있고, 멀수록 빨리 다가오고, 너무 멀면 옮겨 온다. x, y는 단위 방향 */
export function followPlan(self: { x: number; y: number }, hero: { x: number; y: number }): FollowPlan {
  const dx = hero.x - self.x, dy = hero.y - self.y, distance = Math.hypot(dx, dy);
  if (distance >= COMPANION.warpDistance) return { kind: 'warp' };
  if (distance <= COMPANION.followDistance) return { kind: 'stay' };
  return { kind: 'move', x: dx / distance, y: dy / distance, scale: followScale(distance) };
}

/**
 * 보스전에서 손님 동료가 지키는 자리 (story/arenaPosts.ts). 주인공을 따라다니지 않고 이 자리를 지키며,
 * 자리에서 radius 안에 든 적만 친다. line은 결계가 설 때 동료가 외치는 한마디.
 */
export interface ArenaPost {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly line: string;
}

/** 자리에 이만큼 가까우면 섰다고 본다 */
export const POST_STAY_DISTANCE = 30;

/** 자리를 지키는 동료가 이 적을 노려도 되는지: 살아 있고, 보스가 아니고(fightsBosses면 보스도), 자리에서 radius 안 */
export function canEngageFromPost(enemy: { x: number; y: number; alive: boolean; boss: boolean }, post: ArenaPost, fightsBosses = false): boolean {
  return enemy.alive && (fightsBosses || !enemy.boss) && Math.hypot(enemy.x - post.x, enemy.y - post.y) <= post.radius;
}

/** 자리로 돌아가는 걸음: 서 있거나 걷거나 뛴다 (결계 안이라 옮겨 오지는 않는다) */
export function postPlan(self: { x: number; y: number }, post: { x: number; y: number }): FollowPlan {
  const dx = post.x - self.x, dy = post.y - self.y, distance = Math.hypot(dx, dy);
  if (distance <= POST_STAY_DISTANCE) return { kind: 'stay' };
  return { kind: 'move', x: dx / distance, y: dy / distance, scale: followScale(distance) };
}

/** 이 적을 노려도 되는지: 살아 있고, 보스(중간 보스 포함)가 아니고(fightsBosses면 보스도), 주인공에게서 leash 안 */
export function canEngage(enemy: { x: number; y: number; alive: boolean; boss: boolean }, hero: { x: number; y: number }, fightsBosses = false): boolean {
  return enemy.alive && (fightsBosses || !enemy.boss) && Math.hypot(enemy.x - hero.x, enemy.y - hero.y) <= COMPANION.leash;
}

/** 막아서기로 동료가 설 자리: 주인공에게서 일격이 오는 쪽(source)으로 stepDistance (바닥 원근으로 세로는 짧게) */
export function interceptSpot(hero: { x: number; y: number }, source: { x: number; y: number }, stepDistance = 60): { x: number; y: number } {
  const dx = source.x - hero.x, dy = source.y - hero.y, distance = Math.hypot(dx, dy) || 1;
  return { x: hero.x + (dx / distance) * stepDistance, y: hero.y + (dy / distance) * stepDistance * 0.6 };
}

/** 그 일격이 주인공의 등 뒤(보는 쪽의 반대편 반원)에서 오는지. look은 몸이 향한 단위 방향 */
export function fromBehind(hero: { x: number; y: number }, look: { x: number; y: number }, source: { x: number; y: number }): boolean {
  return (source.x - hero.x) * look.x + (source.y - hero.y) * look.y < 0;
}

/** 동료가 한 번 칠 때의 피해 (최소 1) */
export function companionDamage(heroDamageMin: number, heroDamageMax: number, staggered: boolean): number {
  const base = ((heroDamageMin + heroDamageMax) / 2) * COMPANION.damageScale;
  return Math.max(1, Math.round(base * (staggered ? COMPANION.staggerBonus : 1)));
}
