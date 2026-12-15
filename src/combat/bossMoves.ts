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
/** 그림 자세: 앞발 할퀴기, 어깨로 들이받기, 몸 둘레 휩쓸기, 물줄기 채찍, 아가리 물어뜯기 */
export type StrikePose = 'claw' | 'rush' | 'sweep' | 'whip' | 'bite';

export interface BossStrike {
  /** 예비 동작 (안광은 끝나기 조금 전에 뜬다) */
  windupMs: number;
  /** 일격: 이 시간 동안 몸이 lunge만큼 나아간다 */
  strikeMs: number;
  /** 일격 동안 나아가는 거리의 상한 (상대 앞 stopGap에서 멈춘다) */
  lunge: number;
  /** 나아간 끝에서 앞발이 더 뻗는 거리 (front만) */
  reach: number;
  /** 타격 범위 반지름 (바닥 원근으로 세로가 짧다) */
  radiusX: number;
  radiusY: number;
  shape: StrikeShape;
  pose: StrikePose;
  damageScale: number;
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
  punish: BossPunish;
  /**
   * 밀고 들어오기: 거리를 재는 동안에도 빈틈이 이만큼 지났는데 상대가 pressOnRange 안에 붙어 있으면
   * 물러나기를 그만두고 연계로 들어온다 (붙어서 거저 때리는 시간을 줄인다).
   */
  pressOnMs: number;
  pressOnRange: number;
  /** 들이받기가 끝날 때 남기는 궤적 (곰은 발톱 자국, 정원지기는 채찍 물줄기) */
  rushEnd: 'claw' | 'whip';
}

const claw = (windupMs: number, lunge: number, damageScale = 1): BossStrike => ({
  windupMs, strikeMs: 170, lunge, reach: 100, radiusX: 128, radiusY: 78, shape: 'front', pose: 'claw', damageScale,
});

/**
 * 서리갈기 곰 (4장, combat/frostMane.ts): 큰 몸을 던져 할퀴며 파고든다.
 * 할퀴기 둘 뒤 늦게 오는 어깨 들이받기, 멀리서 달려들어 할퀴기, 할퀴고 한 박자 늦게 또 할퀴기.
 * 붙어서 두들기면 뒷발로 서서 앞발로 몸 둘레를 휩쓴다.
 */
export const FROST_MANE_MOVES: BossMoveSet = {
  recoverMs: 720,
  stopGap: 56,
  strings: [
    // 할퀴기 → 이어 할퀴기 → (늦게) 어깨 들이받기
    [claw(560, 170), claw(400, 130, 0.8),
      { windupMs: 780, strikeMs: 260, lunge: 300, reach: 70, radiusX: 124, radiusY: 78, shape: 'front', pose: 'rush', damageScale: 1.3 }],
    // 멀리서 달려들어 할퀴기 → 할퀴기
    [{ windupMs: 640, strikeMs: 240, lunge: 330, reach: 100, radiusX: 128, radiusY: 78, shape: 'front', pose: 'rush', damageScale: 1.1 },
      claw(420, 130, 0.8)],
    // 할퀴기 → 한 박자 늦은 할퀴기 (지연 타)
    [claw(560, 170), claw(920, 210, 1.1)],
  ],
  punish: {
    strike: { windupMs: 540, strikeMs: 200, lunge: 0, reach: 0, radiusX: 235, radiusY: 132, shape: 'around', pose: 'sweep', damageScale: 1.2 },
    hits: 3,
    windowMs: 1800,
    closeRadius: 175,
    closeMs: 1500,
    minOpenMs: 420,
    cooldownMs: 4200,
  },
  pressOnMs: 1000,
  pressOnRange: 230,
  rushEnd: 'claw',
};

/** 중간 보스별 연계 (아직 곰만) */
/** 물줄기 채찍 한 타: 곰 앞발보다 길게 뻗고(reach) 덜 나아간다 */
function whip(windupMs: number, lunge: number, damageScale = 1): BossStrike {
  return { windupMs, strikeMs: 190, lunge, reach: 150, radiusX: 120, radiusY: 70, shape: 'front', pose: 'whip', damageScale };
}

/**
 * 시들지 않는 정원지기 (3장 메인 3). 물줄기 채찍을 휘두르며 미끄러지듯 다가온다.
 * 곰보다 가볍고 길다: 한 걸음씩 밀고 들어오며 채찍을 긋고, 멀면 물살을 타고 미끄러져 들어와 휘감는다.
 * 붙어서 두들기면 채찍을 몸 둘레로 한 바퀴 돌려 쳐낸다(곰보다 넓고 낮다).
 */
export const UNDYING_GARDENER_MOVES: BossMoveSet = {
  recoverMs: 760,
  stopGap: 70,
  strings: [
    // 채찍 → 이어 채찍 → (늦게) 내려 감기
    [whip(600, 150), whip(420, 100, 0.8), { ...whip(880, 160, 1.25), strikeMs: 220 }],
    // 물살 미끄럼으로 파고들기 → 채찍 한 번
    [{ windupMs: 700, strikeMs: 280, lunge: 320, reach: 120, radiusX: 120, radiusY: 72, shape: 'front', pose: 'rush', damageScale: 1.1 },
      whip(460, 100, 0.8)],
    // 채찍 → 한 박자 늦춘 채찍 (서두르면 맞는다)
    [whip(600, 150), whip(980, 170, 1.15)],
  ],
  punish: {
    strike: { windupMs: 600, strikeMs: 240, lunge: 0, reach: 0, radiusX: 255, radiusY: 142, shape: 'around', pose: 'sweep', damageScale: 1.15 },
    hits: 3, windowMs: 1800, closeRadius: 180, closeMs: 1500, minOpenMs: 420, cooldownMs: 4600,
  },
  pressOnMs: 1100,
  pressOnRange: 240,
  rushEnd: 'whip',
};

/** 아가리 물어뜯기 한 타: 짧게 튀어나와 문다 (첫 타가 물대포 거리 SWAMP_JET.standOff 215보다 짧게 닿는다) */
function bite(windupMs: number, lunge: number, damageScale = 1): BossStrike {
  return { windupMs, strikeMs: 180, lunge, reach: 50, radiusX: 100, radiusY: 62, shape: 'front', pose: 'bite', damageScale };
}

/**
 * 진흙 아가리 (2장 중간 보스). 떨어져 있으면 물대포를 뱉고 멀면 진흙 속으로 파고든다(swampMaw.ts, 그대로).
 * 붙으면 서서 맞지 않고 아가리를 내밀어 물어뜯는다. 연계는 첫 타가 물대포를 쏘는 거리보다 짧아서,
 * 물대포 자리에서는 물대포를, 코앞에서는 물어뜯기를 쓴다. 붙어서 두들기면 진흙을 튀기며 몸부림쳐 쳐낸다.
 */
export const SWAMP_MAW_MOVES: BossMoveSet = {
  recoverMs: 760,
  stopGap: 60,
  strings: [
    // 물기 → 이어 물기
    [bite(600, 90), bite(440, 70, 0.85)],
    // 물기 → 한 박자 늦게 크게 물어 삼키기
    [bite(600, 90), bite(980, 110, 1.2)],
  ],
  punish: {
    strike: { windupMs: 620, strikeMs: 240, lunge: 0, reach: 0, radiusX: 235, radiusY: 132, shape: 'around', pose: 'sweep', damageScale: 1.1 },
    hits: 3, windowMs: 1800, closeRadius: 175, closeMs: 1500, minOpenMs: 420, cooldownMs: 4600,
  },
  pressOnMs: 1100,
  pressOnRange: 200,
  rushEnd: 'claw',
};

/**
 * 부식의 집행자 (1장 보스). 연이은 돌진(bossPattern.ts)이 이미 "다가오며 치는" 공격이라 연계는 더하지 않는다.
 * 돌진이 끝난 빈틈에 붙어서 두들기면 부식 칼날을 몸 둘레로 휘둘러 쳐낸다.
 */
export const EXECUTIONER_MOVES: BossMoveSet = {
  recoverMs: 0,
  stopGap: 60,
  strings: [],
  punish: {
    strike: { windupMs: 640, strikeMs: 230, lunge: 0, reach: 0, radiusX: 240, radiusY: 135, shape: 'around', pose: 'sweep', damageScale: 1.1 },
    hits: 3, windowMs: 1800, closeRadius: 170, closeMs: 1600, minOpenMs: 380, cooldownMs: 5000,
  },
  pressOnMs: 0,
  pressOnRange: 0,
  rushEnd: 'claw',
};

/** 중간 보스 id, 또는 보스(boss)는 몬스터 종류로 찾는다 */
export const BOSS_MOVES: Partial<Record<string, BossMoveSet>> = {
  'frost-mane': FROST_MANE_MOVES,
  'undying-gardener': UNDYING_GARDENER_MOVES,
  'swamp-maw': SWAMP_MAW_MOVES,
  'corrosion-executioner': EXECUTIONER_MOVES,
};

/** 이 적의 연계 (중간 보스 id가 먼저, 아니면 보스일 때만 몬스터 종류로) */
export function bossMovesFor(midBoss: string | undefined, bossKind?: string): BossMoveSet | undefined {
  const id = midBoss ?? bossKind;
  return id ? BOSS_MOVES[id] : undefined;
}

/** 이 타가 닿을 수 있는 거리 (나아가는 거리 + 앞발 + 범위) */
export function strikeReach(strike: BossStrike): number {
  return strike.lunge + strike.reach + strike.radiusX * 0.6;
}

/** 일격 동안 실제로 나아갈 거리: 상한 lunge, 상대 앞 stopGap에서 멈추되 너무 짧지는 않게 */
export function bossLunge(strike: BossStrike, targetDistance: number, stopGap: number): number {
  if (strike.lunge <= 0) return 0;
  const minStep = Math.round(strike.lunge * 0.35);
  if (!Number.isFinite(targetDistance) || targetDistance <= 0) return strike.lunge;
  return Math.max(minStep, Math.min(strike.lunge, targetDistance - stopGap));
}

/**
 * 거리에 맞는 연계를 하나 고른다: 첫 타가 닿는 연계 가운데 roll(0~1)로.
 * 아무 연계도 닿지 않으면 undefined (더 다가간다).
 */
export function pickBossString(set: BossMoveSet, distance: number, roll: number): readonly BossStrike[] | undefined {
  const reachable = set.strings.filter(s => s.length > 0 && distance <= strikeReach(s[0]));
  if (!reachable.length) return undefined;
  const i = Math.min(reachable.length - 1, Math.max(0, Math.floor(roll * reachable.length)));
  return reachable[i];
}

/** 이 연계를 시작할 수 있는 가장 먼 거리 */
export function startRange(set: BossMoveSet): number {
  return set.strings.length ? Math.max(...set.strings.map(s => strikeReach(s[0]))) : 0;
}

interface Point { x: number; y: number }

/**
 * 한 타의 타격 범위. front: 나아가기 시작한 자리부터 끝자리 + 앞발까지 훑는 캡슐.
 * around: 몸 둘레 타원 하나, 막기 방향은 몸에서 상대 쪽 (toward).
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
  return set.strings.length > 0 && openMs >= set.pressOnMs && distance <= set.pressOnRange;
}

/** 쳐냈다: 쌓인 것을 비우고 쿨타임을 건다 */
export function spendPunish(time: number, punish: BossPunish): PressureState {
  return { hits: [], readyAt: time + punish.cooldownMs };
}
