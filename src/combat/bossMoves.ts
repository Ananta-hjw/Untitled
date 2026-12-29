import type { EnemyHit } from './monsterTypes.ts';

/**
 * 보스의 연계 패턴 (공격하면서 다가오는 근접 연타와, 붙어서 두들기는 주인공을 쳐내는 휩쓸기).
 *
 * - 연계(string)는 정해진 순서의 타격 몇 개다. 타마다 예비 동작(안광) → 일격 동안 몸이 크게 나아가며(lunge) 친다.
 *   그래서 보스는 걸어와서 멈춰 치지 않고, 떨어진 자리에서 안광과 함께 훅 파고들어 친다.
 * - 연계 하나가 기술 하나다(CLAUDE.md: 한 번에 기술 하나). 연계 중에는 다른 기술을 쓰지 않는다.
 *   타마다 정밀 패링을 받으면 짧게 튕겼다가 다음 타로 이어 가고, 끝까지 받아 내면 파훼된다(기존 연타 규칙, enemyCombo.ts).
 * - 응징(punish): 공격이 끝난 뒤 빈틈에 주인공이 붙어서 계속 때리거나 몸 곁에 오래 머물면,
 *   잠깐 버틴 뒤 몸 둘레를 휩쓰는 한 타(around)로 쳐낸다. 이것도 패링·회피로 받을 수 있다.
 * 이 파일은 Phaser를 쓰지 않아 tools/boss-moves.test.mjs가 직접 검사한다.
 */

export type StrikeShape = 'front' | 'around';
/** 그림 자세: 앞발 할퀴기, 칼로 베기, 어깨로 들이받기, 도약 덮치기, 몸 둘레 휩쓸기, 물줄기 채찍 */
export type StrikePose = 'claw' | 'slash' | 'rush' | 'leap' | 'sweep' | 'whip';
/** 보스별 궤적·파편 색감 */
export type BossStrikeTheme = 'frost' | 'water' | 'corrosion' | 'steel';

export interface BossStrike {
  /** 예비 동작 (안광은 끝나기 조금 전에 뜬다) */
  windupMs: number;
  /** 일격: 이 시간 동안 몸이 lunge만큼 나아간다 */
  strikeMs: number;
  /** 일격 동안 나아가는 거리의 상한 (상대 앞 stopGap에서 멈춘다) */
  lunge: number;
  /** 나아간 끝에서 앞발·채찍이 더 뻗는 거리 (front만) */
  reach: number;
  /** 타격 범위 반지름 (바닥 원근으로 세로가 짧다) */
  radiusX: number;
  radiusY: number;
  shape: StrikeShape;
  pose: StrikePose;
  /** 늦은 베기에서 실제 타격 전에 칼끝을 한 번 낮춘다. */
  lowerBlade?: boolean;
  damageScale: number;
  /** 도약 덮치기(leap) 시 공중으로 솟아오르는 최고 높이 (px, 그림자는 바닥 유지) */
  arcHeight?: number;
}

export interface BossPunish {
  strike: BossStrike;
  /** 빈틈(공격이 끝난 뒤)에 windowMs 안에 hits대 맞으면 쳐낸다 */
  hits: number;
  windowMs: number;
  /** 몸 곁(closeRadius 안)에 closeMs 넘게 머물러도 쳐낸다 */
  closeRadius: number;
  closeMs: number;
  /** 빈틈이 열리고 이만큼은 그대로 맞아 준다 (반격할 틈) */
  minOpenMs: number;
  /** 한 번 쳐낸 뒤 다음 응징까지 */
  cooldownMs: number;
}

export interface BossMoveSet {
  /** 연계 사이 숨 고르기 (연계가 끝나면 이만큼 빈틈) */
  recoverMs: number;
  /** 몸 앞 최소 간격: 나아가다가 상대 앞 이 거리에서 멈춘다 */
  stopGap: number;
  /** 정해진 연계. 비어 있으면 연계 없이 제 공격(돌진 등)을 그대로 쓰고, 붙어서 두들길 때 쳐내기만 더한다. */
  strings: readonly (readonly BossStrike[])[];
  /** 2페이즈 진화 연계(5장 보스부터 점진적으로 추가): 엇박·후속 변주를 더해 1페이즈와 리듬을 차별화한다. */
  phaseTwoStrings?: readonly (readonly BossStrike[])[];
  /** 빈틈에 붙어서 두들기면 쳐낸다. 모든 보스가 같은 답을 하지 않도록 그 싸움에 꼭 어울리는 적만 갖는다. */
  punish?: BossPunish;
  /**
   * 밀고 들어오기: 거리를 재는 동안에도 빈틈이 이만큼 지났는데 상대가 pressOnRange 안에 붙어 있으면
   * 물러나기를 그만두고 연계로 들어온다 (붙어서 거저 때리는 시간을 줄인다). 거리를 재지 않는 적은 쓰지 않는다.
   */
  pressOnMs?: number;
  pressOnRange?: number;
  /** 들이받기가 끝날 때 남기는 궤적 (곰은 발톱 자국, 루안은 칼빛) */
  rushEnd: 'claw' | 'slash';
  /** 궤적·충격파·파편의 보스 고유 색감 */
  theme: BossStrikeTheme;
}

const claw = (windupMs: number, lunge: number, damageScale = 1): BossStrike => ({
  windupMs, strikeMs: 170, lunge, reach: 100, radiusX: 128, radiusY: 78, shape: 'front', pose: 'claw', damageScale,
});

/**
 * 서리갈기 곰 (4장의 정예, combat/frostMane.ts): 큰 몸을 던져 할퀴고 어깨로 들이받는다.
 * 보스가 아니라서 몸 둘레 휩쓸기도, 물러나 거리 재기도 없다: 치고 나면 숨을 고르고 다시 다가온다.
 */
export const FROST_MANE_MOVES: BossMoveSet = {
  recoverMs: 740,
  stopGap: 56,
  strings: [
    // 할퀴기 → 이어 할퀴기 → (늦게) 어깨 들이받기
    [claw(710, 170), claw(550, 130, 0.8),
      { windupMs: 930, strikeMs: 260, lunge: 300, reach: 70, radiusX: 124, radiusY: 78, shape: 'front', pose: 'rush', damageScale: 1.3 }],
    // 멀리서 달려들어 할퀴기 → 할퀴기
    [{ windupMs: 790, strikeMs: 240, lunge: 330, reach: 100, radiusX: 128, radiusY: 78, shape: 'front', pose: 'rush', damageScale: 1.1 },
      claw(570, 130, 0.8)],
    // 할퀴기 → 한 박자 늦은 할퀴기 (지연 타)
    [claw(710, 170), claw(1070, 210, 1.1)],
  ],
  rushEnd: 'claw',
  theme: 'frost',
};

/**
 * 부식의 집행자 (1장 보스). 거대한 부식 갑각 오른팔을 앞세운 연이은 돌진(bossPattern.ts)이 이미 "다가오며 치는" 공격이라
 * 연계는 더하지 않는다. 돌진이 끝난 빈틈에 붙어서 두들기면 거대한 부식 오른팔을 몸 둘레로 크게 휘둘러 쳐낸다.
 */
export const EXECUTIONER_MOVES: BossMoveSet = {
  recoverMs: 0,
  stopGap: 60,
  strings: [],
  punish: {
    strike: { windupMs: 790, strikeMs: 230, lunge: 0, reach: 0, radiusX: 240, radiusY: 135, shape: 'around', pose: 'sweep', damageScale: 1.1 },
    hits: 3, windowMs: 1800, closeRadius: 170, closeMs: 1600, minOpenMs: 380, cooldownMs: 5000,
  },
  pressOnMs: 0,
  pressOnRange: 0,
  rushEnd: 'claw',
  theme: 'corrosion',
};

/** 수련검 한 타: 반달을 그리며 벤다 */
const slash = (windupMs: number, lunge: number, damageScale = 1): BossStrike => ({
  windupMs, strikeMs: 140, lunge, reach: 92, radiusX: 112, radiusY: 72, shape: 'front', pose: 'slash', damageScale,
});
/** 루안의 버릇: 칼끝을 한 번 낮췄다가 반 박자 늦게 오는 마지막 칼. 시온의 세 번째 베기도 여기서 배웠다. */
const lateSlash = (lunge: number, damageScale = 1.3): BossStrike => ({
  ...slash(1050, lunge, damageScale), strikeMs: 160, lowerBlade: true,
});

/**
 * 루안 (6장 서브 「돌아온 제자의 검」, combat/ruanDuel.ts): 뛰어다니지 않고 한 걸음씩 들어오며 벤다.
 * 연계는 모두 정직한 박자로 시작해 마지막 칼만 반 박자 늦다. 끝까지 패링하면 자세가 무너진다.
 */
export const RUAN_DUEL_MOVES: BossMoveSet = {
  recoverMs: 700,
  stopGap: 58,
  strings: [
    // 하나, 둘, (반 박자) 셋: 시온에게 가르친 연속 베기 그대로
    [slash(770, 120), slash(610, 90, 0.9), lateSlash(140)],
    // 하나, (반 박자) 둘
    [slash(770, 130), lateSlash(150)],
    // 한 걸음 크게 들어오며 찌르듯 베기 → 이어 베기
    [{ ...slash(870, 260, 1.1), strikeMs: 220, pose: 'rush' }, slash(630, 90, 0.9)],
  ],
  phaseTwoStrings: [
    // 땀이 나기 시작하면 하나를 더 얹는다: 하나, 둘, 셋, (반 박자) 넷
    [slash(710, 120), slash(570, 90, 0.9), slash(570, 90, 0.9), lateSlash(150)],
    [{ ...slash(810, 280, 1.1), strikeMs: 220, pose: 'rush' }, slash(590, 90, 0.9), lateSlash(140)],
    // 빠른 2연 베기 → 반 박자 늦은 발도 돌진(패링·저스트 회피 모두 쾌감 있는 칼맞대기 댄스)
    [slash(680, 130), slash(550, 95, 0.9), { ...slash(880, 290, 1.25), strikeMs: 210, pose: 'rush', lowerBlade: true }],
  ],
  punish: {
    // 붙어서 두들기면 한 발을 축으로 한 바퀴 돌려 벤다
    strike: { windupMs: 770, strikeMs: 200, lunge: 0, reach: 0, radiusX: 190, radiusY: 108, shape: 'around', pose: 'sweep', damageScale: 1.1 },
    hits: 4, windowMs: 1900, closeRadius: 150, closeMs: 2200, minOpenMs: 700, cooldownMs: 5200,
  },
  pressOnMs: 1500,
  pressOnRange: 220,
  rushEnd: 'slash',
  theme: 'steel',
};

/** 중간 보스 id, 또는 보스(boss)는 몬스터 종류로 찾는다 */
export const BOSS_MOVES: Partial<Record<string, BossMoveSet>> = {
  'frost-mane': FROST_MANE_MOVES,
  'corrosion-executioner': EXECUTIONER_MOVES,
  'ruan-duel': RUAN_DUEL_MOVES,
};

/** 이 적의 연계 (중간 보스 id가 먼저, 아니면 제 기술이 있는 몬스터 종류로) */
export function bossMovesFor(midBoss: string | undefined, skilledKind?: string): BossMoveSet | undefined {
  const id = midBoss ?? skilledKind;
  return id ? BOSS_MOVES[id] : undefined;
}

/** 이 타가 닿을 수 있는 거리 (전진 거리 + 앞발·칼 + 범위) */
export function strikeReach(strike: BossStrike): number {
  return strike.lunge + strike.reach + strike.radiusX * 0.6;
}

/** 일격 동안 실제로 움직일 거리: 상한 lunge, 상대 앞 stopGap에서 멈추되 너무 짧지는 않게 */
export function bossLunge(strike: BossStrike, targetDistance: number, stopGap: number): number {
  if (strike.lunge === 0) return 0;
  const minStep = Math.round(strike.lunge * 0.35);
  if (!Number.isFinite(targetDistance) || targetDistance <= 0) return strike.lunge;
  return Math.max(minStep, Math.min(strike.lunge, targetDistance - stopGap));
}

/** 현재 페이즈에 활성화된 보스 연계 목록 (2페이즈 진화 연계가 있으면 그것을 쓴다) */
export function activeStrings(set: BossMoveSet, phase: 1 | 2 = 1): readonly (readonly BossStrike[])[] {
  return phase === 2 && set.phaseTwoStrings?.length ? set.phaseTwoStrings : set.strings;
}

/** 주어진 연계가 이 보스의 1·2페이즈 기본 연계 중 하나인지 (응징 단타는 제외) */
export function hasBossString(set: BossMoveSet, string: readonly BossStrike[]): boolean {
  return set.strings.includes(string) || (set.phaseTwoStrings?.includes(string) ?? false);
}

/**
 * 거리에 맞는 연계를 하나 고른다: 첫 타가 닿는 연계 가운데 roll(0~1)로.
 * 아무 연계도 닿지 않으면 undefined (더 다가간다).
 */
export function pickBossString(set: BossMoveSet, distance: number, roll: number, phase: 1 | 2 = 1): readonly BossStrike[] | undefined {
  const pool = activeStrings(set, phase);
  const reachable = pool.filter(s => s.length > 0 && distance <= strikeReach(s[0]));
  if (!reachable.length) return undefined;
  const i = Math.min(reachable.length - 1, Math.max(0, Math.floor(roll * reachable.length)));
  return reachable[i];
}

/** 이 연계를 시작할 수 있는 가장 먼 거리 */
export function startRange(set: BossMoveSet, phase: 1 | 2 = 1): number {
  const pool = activeStrings(set, phase);
  return pool.length ? Math.max(...pool.map(s => strikeReach(s[0]))) : 0;
}

interface Point { x: number; y: number }

/**
 * 한 타의 타격 범위.
 * - front: 나아가기 시작한 자리부터 끝자리 + 앞발까지 훑는 캡슐.
 * - around: 몸 둘레 타원 하나, 막기 방향은 몸에서 상대 쪽 (toward).
 */
export function bossStrikeHit(strike: BossStrike, from: Point, to: Point, aim: Point, toward: Point): EnemyHit {
  if (strike.shape === 'around') {
    const len = Math.hypot(toward.x, toward.y);
    const dx = len > 1e-6 ? toward.x / len : aim.x, dy = len > 1e-6 ? toward.y / len : aim.y;
    return { fromX: to.x, fromY: to.y, toX: to.x, toY: to.y, radiusX: strike.radiusX, radiusY: strike.radiusY,
      dx, dy, melee: true, damageScale: strike.damageScale };
  }
  const len = Math.hypot(aim.x, aim.y) || 1;
  const dx = aim.x / len, dy = aim.y / len;
  return { fromX: from.x, fromY: from.y, toX: to.x + dx * strike.reach, toY: to.y + dy * strike.reach,
    radiusX: strike.radiusX, radiusY: strike.radiusY, dx, dy, melee: true, damageScale: strike.damageScale };
}

/** 응징 판정에 쓰는 상태: 빈틈에 맞은 때들, 몸 곁에 붙기 시작한 때, 다음 응징을 쓸 수 있는 때 */
export interface PressureState {
  hits: readonly number[];
  closeSince?: number;
  readyAt: number;
}

export const FRESH_PRESSURE: PressureState = { hits: [], readyAt: 0 };

/** 맞았다 (빈틈에서). windowMs보다 오래된 것은 버린다. */
export function notePressureHit(state: PressureState, time: number, punish: BossPunish): PressureState {
  return { ...state, hits: [...state.hits.filter(t => time - t <= punish.windowMs), time] };
}

/** 몸 곁에 있는지 갱신한다 (공격 중이 아닐 때 매 프레임) */
export function noteCloseness(state: PressureState, time: number, distance: number, punish: BossPunish): PressureState {
  if (distance <= punish.closeRadius) return state.closeSince === undefined ? { ...state, closeSince: time } : state;
  return state.closeSince === undefined ? state : { ...state, closeSince: undefined };
}

/**
 * 지금 쳐낼 차례인지: 빈틈이 openMs째 열려 있고(minOpenMs 이상), 쿨타임이 지났고,
 * windowMs 안에 hits대 맞았거나 closeMs 넘게 붙어 있었다.
 */
export function punishDue(state: PressureState, time: number, openMs: number, punish: BossPunish): boolean {
  if (time < state.readyAt || openMs < punish.minOpenMs) return false;
  const recent = state.hits.filter(t => time - t <= punish.windowMs).length;
  if (recent >= punish.hits) return true;
  return state.closeSince !== undefined && time - state.closeSince >= punish.closeMs;
}

/** 거리 재기를 끊고 연계로 밀고 들어올 차례인지 */
export function pressesOn(set: BossMoveSet, openMs: number, distance: number): boolean {
  return set.strings.length > 0 && openMs >= (set.pressOnMs ?? Infinity) && distance <= (set.pressOnRange ?? 0);
}

/** 쳐냈다: 쌓인 것을 비우고 쿨타임을 건다 */
export function spendPunish(time: number, punish: BossPunish): PressureState {
  return { hits: [], readyAt: time + punish.cooldownMs };
}
