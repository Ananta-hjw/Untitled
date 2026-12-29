import type { HazardKind } from './Enemy';
import type { MonsterKind } from './monsterTypes.ts';

/**
 * 3·4장 일반 몬스터 고유 기믹·측면 포위·지면 효과 순수 계산 모듈.
 *
 * - 1·2장 일반 몬스터는 기존 규칙을 유지하고, 3장부터 몬스터별 개성(물줄기/슬라이드/깃털 치고빠지기/
 *   미끄러운 물길·껍질 방어/공중 중력 낙하/늑대 포위·도약/바위 등딱지 가드 반격/두더지 근접 재잠복)과
 *   다수 교전 시 측면 포위(Flanking)를 적용한다.
 * - 한 번에 기술 하나 규칙(CLAUDE.md)을 지킨다. 남은 지면 효과(물길·중력장)만 다른 기술과 겹친다.
 * - Phaser를 쓰지 않아 tools/mob-patterns.test.mjs가 직접 검사한다.
 */

export type MobStrikeTheme = 'water' | 'gravity' | 'frost' | 'corrosion' | 'ember';

/** 여울 두꺼비 (3장): 빠른 직선 물줄기 + 근접 시 뒤로 깡충 뛰어 거리 유지 */
export const SHOAL_TOAD = {
  shot: { speed: 840, lifetimeMs: 1400, radiusX: 30, radiusY: 26, damageScale: 1.05 },
  hop: { crowdRadius: 155, distance: 145, durationMs: 260, arcHeight: 38, cooldownMs: 3200 },
} as const;

/** 여울 미끄럼이 (3장): 중거리에서 물 위를 미끄러지듯 2연속 장거리 슬라이드 돌진 */
export const SHOAL_GLIDER = {
  startRange: 255,
  lunges: [185, 155] as const,
} as const;

/** 물빛 까치 (3장): 빠르게 쪼고 뒤로 날아 빠지며 물방울 깃 3발 부채꼴 투척 (패링 반사 가능) */
export const WATER_MAGPIE = {
  retreat: { distance: 175, durationMs: 260, arcHeight: 42, cooldownMs: 3600 },
  feathers: { count: 3, spreadDeg: 26, speed: 590, lifetimeMs: 1400, radiusX: 22, radiusY: 24, damageScale: 0.7 },
} as const;

/** 샘물 달팽이 (3장): 지나간 자리에 미끄러운 물길(회피 거리 단축) + 피격 시 껍질 움츠림 후 박치기 반격 */
export const SNAIL_TRAIL = {
  stepDistance: 56,
  rx: 46,
  ry: 24,
  lifeMs: 3600,
  dodgeScale: 0.72,
  max: 14,
} as const;

export const SNAIL_SHELL = {
  tuckMs: 720,
  damageTakenScale: 0.45,
  cooldownMs: 4800,
  counterWindupMs: 440,
  counterLunge: 96,
  counterDamageScale: 1.15,
} as const;

/** 떠올라 쫓다가 바닥 원을 예고하고 내리꽂히는 공격: 바닥 공격이라 회피나 범위 밖으로만 피한다 */
export interface AirDrop {
  readonly triggerRange: number;
  readonly riseMs: number;
  readonly trackSpeed: number;
  readonly hoverHeight: number;
  readonly telegraphMs: number;
  readonly slamMs: number;
  /** 내려앉은 뒤의 빈틈 */
  readonly recoverMs: number;
  readonly cooldownMs: number;
  readonly rx: number;
  readonly ry: number;
  readonly damageScale: number;
  readonly push: number;
  /** 터질 때 알리는 바닥 공격 (scenes/game/hero/GroundHazards.ts) */
  readonly hazard: HazardKind;
}

/** 떠돌이 추 (3장): 공중 부양 추적 → 바닥 원 예고 → 수직 낙하 → 3.2초 중력장(둔화) */
export const DRIFTING_WEIGHT = {
  hazard: 'weight-slam',
  triggerRange: 340,
  riseMs: 420,
  trackSpeed: 155,
  hoverHeight: 96,
  telegraphMs: 680,
  slamMs: 140,
  recoverMs: 820,
  cooldownMs: 3800,
  rx: 108,
  ry: 58,
  damageScale: 1.35,
  push: 1.35,
  gravity: { rx: 118, ry: 64, lifeMs: 3200, speedScale: 0.58, max: 6 },
} as const;

/** 서리 박쥐 (7장): 높이 떠올라 빠르게 쫓다가 짧은 예고 뒤 내리꽂힌다. 내려앉은 직후가 빈틈이다. */
export const FROST_BAT = {
  hazard: 'bat-dive',
  triggerRange: 380, riseMs: 360, trackSpeed: 235, hoverHeight: 150, telegraphMs: 460, slamMs: 120, recoverMs: 1250, cooldownMs: 2600,
  rx: 82, ry: 46, damageScale: 1.1, push: 0.9,
} as const satisfies AirDrop;

/** 내리꽂히는 공격만 하는 몬스터의 수치. 그런 몬스터가 아니면 undefined */
export function airDropOf(kind: MonsterKind | undefined): AirDrop | undefined {
  return kind === 'drifting-weight' ? DRIFTING_WEIGHT : kind === 'frost-bat' ? FROST_BAT : undefined;
}

/**
 * 이끼 낀 석상 병사 (7장): 주인공이 wakeRadius(바닥 거리) 안에 들어오거나 얻어맞기 전에는 돌처럼 서 있고,
 * 깨어나면 wakeMs 동안 몸을 떨며 이끼를 턴 뒤 쫓는다. 창이 길어 attackRange에서부터 찌른다.
 */
export const MOSS_STATUE = { wakeRadius: 215, wakeMs: 760, attackRange: 175, attackDepth: 80 } as const;

/** 다가온 주인공에게 깨어날지 */
export function statueWakes(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) <= MOSS_STATUE.wakeRadius;
}

/** 서리 늑대 (4장): 중거리 도약 덮치기 + 연타 끝 짧은 뒤걸음 + 무리 측면 포위 */
export const FROST_WOLF = {
  pounce: { minRange: 165, maxRange: 295, windupMs: 460, strikeMs: 200, lunge: 195, arcHeight: 46, damageScale: 1.15, cooldownMs: 3200 },
  backHop: { distance: 72, durationMs: 190, arcHeight: 22, cooldownMs: 2600 },
} as const;

/** 바위 등딱지 (4장): 정면 등딱지 막기가 이어지면 짧은 전방 지면 박치기로 반격 */
export const ROCK_SHELL = {
  hitsToCounter: 2,
  windowMs: 2400,
  cooldownMs: 4200,
  windupMs: 560,
  strikeMs: 160,
  lunge: 88,
  rx: 120,
  ry: 72,
  damageScale: 1.25,
} as const;

/** 눈더미 두더지 (4장): 근접에서 연타를 맞으면 눈보라를 흩뿌리며 즉시 재잠복 */
export const MOLE_ESCAPE = {
  hits: 2,
  windowMs: 1600,
  cooldownMs: 4500,
} as const;

const MID_LATE_MOBS = new Set<MonsterKind>([
  'shoal-toad', 'shoal-glider', 'water-magpie', 'spring-snail', 'drifting-weight',
  'ashen-hound', 'pondweed-creeper', 'channel-keeper',
  'frost-wolf', 'rock-shell', 'snow-mole',
  'moss-statue', 'frost-bat', 'ward-beetle', 'ember-wolf',
  'ash-roller', 'cliff-hawk', 'wall-climber',
]);

/** 3·4장 일반 몬스터인지 (측면 포위·경량 궤적 대상) */
export function isMidLateMob(kind: MonsterKind | undefined): boolean {
  return kind !== undefined && MID_LATE_MOBS.has(kind);
}

/** 3·4장 일반 몬스터의 경량 공격 궤적 색감 테마 */
export function mobStrikeTheme(kind: MonsterKind | undefined): MobStrikeTheme | undefined {
  if (!kind) return undefined;
  switch (kind) {
    case 'shoal-toad':
    case 'shoal-glider':
    case 'water-magpie':
    case 'spring-snail':
    case 'pondweed-creeper':
    case 'channel-keeper':
      return 'water';
    case 'drifting-weight':
    case 'rock-shell':
    case 'moss-statue':
    case 'ward-beetle':
    case 'ash-roller':
    case 'cliff-hawk':
    case 'wall-climber':
      return 'gravity';
    case 'frost-wolf':
    case 'snow-mole':
    case 'frost-bat':
      return 'frost';
    case 'ashen-hound':
      return 'corrosion';
    case 'ember-wolf':
      return 'ember';
    default:
      return undefined;
  }
}

/** 여울 두꺼비가 근접 압박에 뒤로 깡충 뛸지 */
export function wantsToadHop(distance: number, now: number, readyAt: number): boolean {
  return now >= readyAt && distance <= SHOAL_TOAD.hop.crowdRadius;
}

/** 서리 늑대가 중거리에서 도약 덮치기를 쓸지 */
export function wantsWolfPounce(distance: number, now: number, readyAt: number): boolean {
  return now >= readyAt && distance >= FROST_WOLF.pounce.minRange && distance <= FROST_WOLF.pounce.maxRange;
}

/** 떠올라 내리꽂히기를 시작할지 */
export function wantsAirDrop(drop: AirDrop, distance: number, now: number, readyAt: number): boolean {
  return now >= readyAt && distance <= drop.triggerRange;
}

/** (x, y)가 타원(cx, cy, rx, ry) 안인지 */
export function insideMobEllipse(cx: number, cy: number, rx: number, ry: number, x: number, y: number): boolean {
  const nx = (x - cx) / rx, ny = (y - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

/** 연속 카운터 기록(바위 등딱지 정면 가드 반격, 눈더미 두더지 근접 재잠복 공용) */
export interface HitCounterState {
  readonly hits: readonly number[];
  readonly readyAt: number;
}

export const FRESH_HIT_COUNTER: HitCounterState = { hits: [], readyAt: 0 };

export function recordCounterHit(
  state: HitCounterState,
  now: number,
  windowMs: number,
  threshold: number,
  cooldownMs: number,
): { state: HitCounterState; triggered: boolean } {
  if (now < state.readyAt) return { state, triggered: false };
  const recent = [...state.hits.filter(t => now - t <= windowMs), now];
  if (recent.length >= threshold) {
    return { state: { hits: [], readyAt: now + cooldownMs }, triggered: true };
  }
  return { state: { ...state, hits: recent }, triggered: false };
}

/**
 * 다수 교전 시 측면 포위(Flanking) 목표 자리 계산.
 * - slot 0(선봉)이고 다른 동료가 공격 중이 아니면 기존처럼 정면 옆자리.
 * - slot >= 1이거나 이미 동료가 공격 중이면, 주인공 둘레 ±55°~±108° 측면으로 각을 벌려 에워싼다.
 */
export function flankChaseGoal(
  self: { x: number; y: number },
  target: { x: number; y: number },
  standOff: number,
  slot: number,
  allyAttacking: boolean,
  verticalRatio = 0.65,
): { x: number; y: number } {
  const dx = self.x - target.x, dy = self.y - target.y;
  const side = dx >= 0 ? 1 : -1;
  if (slot <= 0 && !allyAttacking) {
    return { x: target.x + side * standOff, y: target.y };
  }
  const baseAngle = Math.atan2(dy, dx);
  const rank = Math.max(1, slot + (allyAttacking ? 1 : 0));
  const dir = rank % 2 === 1 ? 1 : -1;
  const spread = Math.min(1.88, 0.92 + Math.floor((rank - 1) / 2) * 0.42);
  const angle = baseAngle + dir * spread;
  const radius = standOff * (allyAttacking ? 1.28 : 1.08);
  return {
    x: target.x + Math.cos(angle) * radius,
    y: target.y + Math.sin(angle) * radius * verticalRatio,
  };
}

/** 3장 물빛 까치의 부채꼴 깃털 방향 벡터 목록 */
export function featherFanDirections(aimX: number, aimY: number): Array<{ x: number; y: number }> {
  const len = Math.hypot(aimX, aimY) || 1;
  const base = Math.atan2(aimY / len, aimX / len);
  const { count, spreadDeg } = WATER_MAGPIE.feathers;
  const step = (spreadDeg * Math.PI) / 180;
  return Array.from({ length: count }, (_, i) => {
    const a = base + (i - (count - 1) / 2) * step;
    return { x: Math.cos(a), y: Math.sin(a) };
  });
}
