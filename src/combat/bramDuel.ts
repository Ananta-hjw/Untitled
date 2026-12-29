// 4장 메인 1 「행렬의 뒤」의 오해의 결투와 야영지 재대결 (docs/story-chapter4.md "브람 (적, 오해의 결투와 재대결)").
// 브람은 권능 없이 칼 한 자루로 싸운다. 달려들어 휘두르지 않고, 자세를 잡은 채 다가온다. 자세가 곧 물음이다:
//   치켜든 칼(raised)  → 내려친다. 막아 낸다(패링하면 자세가 무너진다).
//   눕힌 칼(level)     → 몸 둘레를 크게 벤다. 막을 수 없다. 회피로 지나거나 물러선다.
//   내린 칼끝(lowered) → 기다린다. 먼저 치면 받아쳐 벤다. 치지 않으면 스스로 자세를 푼다.
// 2페이즈("이제 몸이 풀렸군")에는 두 자세를 쉬지 않고 잇고, 잡았던 자세를 바꿔 속인다.
// 둘 중 먼저 체력 20%에 닿는 쪽에서 싸움이 끝난다(죽음도 잔광도 없다).
// 이 모듈은 Phaser를 쓰지 않는다(tools/bram-duel.test.mjs). 자세를 실제로 움직이는 것은 bosses/BramDuelSkills.ts,
// 결투의 흐름(경고, 끝, 끼어듦 연출, 표식)은 scenes/game/encounters/BramDuel.ts.

/** 자세 */
export type BramStance = 'raised' | 'level' | 'lowered';
export type DuelOutcome = 'won' | 'lost';
export type BramPhase = 1 | 2;

export const BRAM_DUEL = {
  name: '늙은 용병',
  /** 이 비율(최대 체력)에 닿으면 싸움이 끝난다. 그 아래로는 떨어지지 않는다. */
  endRatio: 0.2,
  /** 체력이 이 비율 아래로 내려가면 "몸이 풀렸다" */
  phaseTwoRatio: 0.5,
  /** 2페이즈의 박자 배율 */
  phaseTwoTempo: 0.86,
  /** 나타나서 첫 자세까지, 자세와 자세 사이의 틈 */
  firstSkillMs: 1350,
  restMs: [520, 400] as const,
  /** 자세를 풀고 있는 동안: 시온 둘레를 이 거리에서 경쾌하게 돈다. 멀면 곧장 걸어온다 */
  footwork: {
    standOff: 175,
    /** 한 번에 옆으로 도는 각(라디안) */
    stepAngle: 0.5,
    /** 이 시간이 지나면 도는 방향을 바꾼다 */
    switchMs: 1650,
    speedScale: [0.95, 1.15] as const,
    /** 이보다 멀면 돌지 않고 다가온다 */
    closeIn: 280,
    closeInScale: 1.35,
  },
  /** 이 거리 안에서 자세를 잡는다 */
  range: 290,
  /** 칼이 자세로 옮겨 가는 시간 (모든 자세) */
  settleMs: 260,
  /** 자세를 잡은 채 다가오는 빠르기 (치켜든 칼·눕힌 칼) */
  pressScale: 0.5,
  /** 자세가 가려지지 않게, 다가오다가 이 거리에서 멈춘다 */
  pressStop: 135,
  /** 치켜든 칼: 버티는 시간이 그때그때 다르다. 떨어지는 칼을 보고 막는다 */
  raised: {
    holdMs: [610, 1090] as const,
    strikeMs: 190,
    /** 내려치며 내딛는 거리와, 시온 앞에서 멈추는 간격 */
    lunge: 210,
    stopGap: 58,
    reach: 96,
    radiusX: 62,
    radiusY: 46,
    damageScale: 1.3,
    recoverMs: 560,
    /** 정밀 패링당해 자세가 무너진 동안 */
    brokenMs: [2100, 1800] as const,
  },
  /** 눕힌 칼: 몸 둘레 타원을 한 바퀴 벤다 */
  level: {
    holdMs: [620, 820] as const,
    strikeMs: 210,
    rx: 235,
    ry: 132,
    damageScale: 1.35,
    push: 1.6,
    /** 크게 휘두른 뒤 칼에 끌려 몸이 열린 동안 */
    recoverMs: 1250,
  },
  /** 내린 칼끝: 앞에서 친 칼을 받아쳐 벤다 */
  lowered: {
    waitMs: [1700, 1450] as const,
    /** 앞쪽으로 치는 칼을 막는 범위(바라보는 방향에서 ±도) */
    guardHalfDeg: 100,
    riposteWindupMs: 480,
    riposteStrikeMs: 130,
    damageScale: 1.25,
    /** 아무도 치지 않아 칼을 고쳐 쥐는 틈 */
    recoverMs: 1350,
  },
  /** 2페이즈에 잡은 자세를 바꿔 속일 확률과, 속이는 자세를 보여 주는 시간 */
  feint: { chance: 0.4, showMs: 430 },
} as const;

/** 페이즈: 체력이 절반 아래면 2 */
export function bramPhase(hp: number, maxHp: number): BramPhase {
  return maxHp > 0 && hp <= maxHp * BRAM_DUEL.phaseTwoRatio ? 2 : 1;
}

/** 결투에서 더 떨어지지 않는 체력 (최대 체력의 20%, 적어도 1) */
export function duelFloor(maxHp: number): number {
  return Math.max(1, Math.ceil(maxHp * BRAM_DUEL.endRatio));
}

/**
 * 결투에 들어설 때 시온이 더 떨어지지 않을 체력. 보통은 최대 체력의 20%지만, 이미 그보다 낮게 들어왔으면
 * 지금 체력보다 1 낮은 곳이 바닥이다(한 대만 맞아도 진다). 싸움 중에 최대 체력이 바뀌어도 바닥은 그대로다.
 */
export function heroDuelFloor(hp: number, maxHp: number): number {
  return Math.max(1, Math.min(duelFloor(maxHp), hp - 1));
}

/**
 * 결투가 끝났는지. 둘 중 하나가 자기 바닥까지 내려오면 끝난다.
 * 같은 순간 둘 다 닿았으면 시온의 칼이 먼저 닿은 것으로 본다(이긴다).
 */
export function duelOutcome(hero: { hp: number; floor: number }, bram: { hp: number; floor: number }): DuelOutcome | undefined {
  if (bram.hp <= bram.floor) return 'won';
  if (hero.hp <= hero.floor) return 'lost';
  return undefined;
}

/** 페이즈에 맞춘 시간 (2페이즈는 더 빠르다) */
export function tempo(ms: number, phase: BramPhase): number {
  return Math.round(phase === 2 ? ms * BRAM_DUEL.phaseTwoTempo : ms);
}

/** 바라보는 방향(facing)에서 (dx, dy) 쪽이 ±halfDeg 안인지 */
export function withinArc(facing: { x: number; y: number }, dx: number, dy: number, halfDeg: number): boolean {
  const fl = Math.hypot(facing.x, facing.y), dl = Math.hypot(dx, dy);
  if (fl < 1e-6 || dl < 1e-6) return true;
  return (facing.x * dx + facing.y * dy) / (fl * dl) >= Math.cos((halfDeg * Math.PI) / 180);
}

/** 내린 칼끝에 앞에서 친 칼이 걸렸는지(저스트 회피의 반격과 흡수한 기운을 푸는 칼은 뚫는다) */
export function counterCatches(facing: { x: number; y: number }, heroDx: number, heroDy: number, piercing: boolean): boolean {
  return !piercing && withinArc(facing, heroDx, heroDy, BRAM_DUEL.lowered.guardHalfDeg);
}

const STANCES: readonly BramStance[] = ['raised', 'level', 'lowered'];

/** 자세 하나. feint가 있으면 그 자세를 잠깐 보인 뒤 stance로 바꾼다 */
export interface StanceMove { readonly stance: BramStance; readonly feint?: BramStance }

function pick<T>(list: readonly T[], rand: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))]!;
}

/**
 * 다음에 이어 잡을 자세들: 1페이즈는 하나, 2페이즈는 서로 다른 둘(가끔 첫 자세를 바꿔 속인다).
 * 바로 앞 자세(last)는 다시 잡지 않으므로, 외워서가 아니라 보고 답해야 한다.
 */
export function nextStances(phase: BramPhase, last: BramStance | undefined, rand: () => number): StanceMove[] {
  const first = pick(STANCES.filter(s => s !== last), rand);
  if (phase === 1) return [{ stance: first }];
  const others = STANCES.filter(s => s !== first);
  const feint = rand() < BRAM_DUEL.feint.chance ? pick(others, rand) : undefined;
  return [{ stance: first, ...(feint ? { feint } : {}) }, { stance: pick(others, rand) }];
}

/** 자세를 잡고 버티는 시간 (settleMs 포함) */
export function holdMs(stance: BramStance, phase: BramPhase, rand: () => number): number {
  if (stance === 'lowered') return BRAM_DUEL.settleMs + BRAM_DUEL.lowered.waitMs[phase - 1]!;
  const [min, max] = BRAM_DUEL[stance].holdMs;
  return tempo(BRAM_DUEL.settleMs + min + (max - min) * rand(), phase);
}

/** 내려치며 내딛는 거리: 시온 앞에서 멈춘다 */
export function cutLunge(distance: number): number {
  return Math.max(0, Math.min(BRAM_DUEL.raised.lunge, distance - BRAM_DUEL.raised.stopGap));
}

/** 눕힌 칼이 닿는지: 몸 둘레의 타원 */
export function sweepReaches(body: { x: number; y: number }, x: number, y: number): boolean {
  const { rx, ry } = BRAM_DUEL.level;
  return ((x - body.x) / rx) ** 2 + ((y - body.y) / ry) ** 2 <= 1;
}

/**
 * 발놀림: 시온 둘레를 standOff 거리에서 side 쪽으로 stepAngle만큼 돈 자리.
 * 정면에서 멈춰 서 있지 않고 옆으로 돈다(docs/story-chapter4.md).
 */
export function flankGoal(bram: { x: number; y: number }, hero: { x: number; y: number }, side: 1 | -1,
  standOff: number = BRAM_DUEL.footwork.standOff, stepAngle: number = BRAM_DUEL.footwork.stepAngle): { x: number; y: number } {
  const angle = Math.atan2(bram.y - hero.y, bram.x - hero.x) + side * stepAngle;
  return { x: hero.x + Math.cos(angle) * standOff, y: hero.y + Math.sin(angle) * standOff };
}

// ---------------------------------------------------------------- 저장 (승패와 표식)

export const BRAM_DUEL_SAVE_KEY = 'untitled-rpg.bram-duel';

export interface BramDuelRecord {
  /** 첫 싸움(오해의 결투)의 결과 */
  readonly first?: DuelOutcome;
  /** 녹슨 용병단 표식을 받았는지 */
  readonly crest: boolean;
  /** 야영지 재대결을 걸어 둔 채 아직 싸우지 않았는지 (겨루기를 고른 뒤) */
  readonly rematch?: boolean;
}

export const NO_DUEL: BramDuelRecord = { crest: false };

export function parseBramDuel(raw: string | null): BramDuelRecord {
  if (!raw) return NO_DUEL;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const first = data.first === 'won' || data.first === 'lost' ? data.first : undefined;
    return { ...(first ? { first } : {}), crest: data.crest === true, ...(data.rematch === true ? { rematch: true } : {}) };
  } catch {
    return NO_DUEL;
  }
}

export function serializeBramDuel(record: BramDuelRecord): string {
  return JSON.stringify(record);
}

/**
 * 결투가 끝났을 때. 첫 싸움이면 결과를 남기고, 이겼고 아직 표식이 없으면 표식을 준다(한 번만).
 * 재대결 예약은 지운다.
 */
export function afterDuel(record: BramDuelRecord, outcome: DuelOutcome): { record: BramDuelRecord; crest: boolean } {
  const crest = outcome === 'won' && !record.crest;
  return {
    record: { first: record.first ?? outcome, crest: record.crest || crest },
    crest,
  };
}

/** 야영지에서 재대결을 물을지: 메인 1을 마쳤고 첫 싸움에서 졌고 아직 표식이 없을 때 */
export function rematchOffered(record: BramDuelRecord, mainOneDone: boolean): boolean {
  return mainOneDone && record.first === 'lost' && !record.crest;
}

/** 겨루기를 골랐다 */
export function requestRematch(record: BramDuelRecord): BramDuelRecord {
  return { ...record, rematch: true };
}
