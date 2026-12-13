// 4장 메인 1 「행렬의 뒤」의 오해의 결투와 야영지 재대결 (docs/story-chapter4.md "브람 (적, 오해의 결투와 재대결)").
// 브람은 넓은 칼과 빠른 발로 싸운다(권능은 쓰지 않는다). 기술은 한 번에 하나씩:
//   받아치기(counter) · 흘려 넘기기(sidestep) · 넓게 베기(wide) · 어깨 밀치기(shove) · 붙잡기 돌진(grab)
// 둘 중 먼저 체력 20%에 닿는 쪽에서 싸움이 끝난다(죽음도 잔광도 없다).
// 이 모듈은 Phaser를 쓰지 않는다(tools/bram-duel.test.mjs). 기술을 실제로 움직이는 것은 적(Enemy)의 duel 상태,
// 결투의 흐름(경고, 끝, 끼어듦 연출, 표식)은 scenes/game/encounters/BramDuel.ts.

export type BramSkill = 'counter' | 'sidestep' | 'wide' | 'shove' | 'grab';
export type DuelOutcome = 'won' | 'lost';
export type BramPhase = 1 | 2;

export const BRAM_DUEL = {
  name: '늙은 용병',
  /** 시온보다 한두 레벨 위 */
  level: 20,
  /** 이 비율(최대 체력)에 닿으면 싸움이 끝난다. 그 아래로는 떨어지지 않는다. */
  endRatio: 0.2,
  /** 체력이 이 비율 아래로 내려가면 "몸이 풀렸다": 더 빨라지고 넓게 베기가 세 번 베기가 된다 */
  phaseTwoRatio: 0.5,
  /** 2페이즈의 예비 동작·틈 배율 */
  phaseTwoTempo: 0.86,
  /** 나타나서 첫 기술까지 */
  firstSkillMs: 950,
  /** 기술과 기술 사이의 틈 (페이즈마다). 3장 정원지기보다 빠르되 보고 대응할 여유를 남긴다. */
  skillGapMs: [880, 680] as const,
  /** 기술을 쓰지 않는 동안의 발놀림: 시온 둘레를 이 거리에서 옆으로 돈다 */
  footwork: {
    standOff: 150,
    /** 한 번에 옆으로 도는 각(라디안). 걸음이 닿으면 다음 자리를 고른다. */
    stepAngle: 0.55,
    /** 이 시간이 지나면 도는 방향을 바꾼다 */
    switchMs: 1600,
    speedScale: [1.25, 1.5] as const,
  },
  /** 받아치기: 칼을 세우고 기다린다. 앞에서 치면 막고 곧바로 되받아 벤다. */
  counter: {
    stanceMs: 1250,
    /** 칼을 세울 때 번뜩임을 띄우고, 막은 뒤 되받아 베기까지의 예비 동작 */
    riposteWindupMs: 380,
    /** 앞쪽으로 치는 칼을 막는 범위(바라보는 방향에서 ±도) */
    guardHalfDeg: 75,
    damageScale: 1.25,
    /** 아무도 치지 않아 자세를 풀고 숨 고르기 */
    recoverMs: 260,
  },
  /** 흘려 넘기기: 정면에서 세 번 이어 맞으면 옆걸음으로 흘리고 옆구리를 벤다. */
  sidestep: {
    hits: 3,
    /** 이 시간 안에 이어 맞아야 센다 */
    chainMs: 1500,
    /** 정면으로 치는 칼이라고 볼 범위(±도) */
    frontHalfDeg: 60,
    stepMs: 220,
    distance: 150,
    cutWindupMs: 420,
    damageScale: 1.1,
  },
  /** 넓게 베기: 앞쪽 반원을 두 번(2페이즈 세 번) 휩쓴다. 패링할 수 있다. */
  wide: {
    /** 타마다의 예비 동작 (보고 패링·회피할 수 있는 박자) */
    windupsMs: [[620, 520], [580, 500, 460]] as const,
    range: 190,
    damageScale: 1,
  },
  /** 어깨 밀치기: 몇 걸음 밀고 들어와 밀쳐 낸다. 막을 수 없어 옆으로 피해야 한다. */
  shove: {
    range: 170,
    windupMs: 840,
    /** 밀고 들어오는 거리와 시간 */
    distance: 150,
    strikeMs: 170,
    recoverMs: 420,
    /** 밀쳐 내는 범위 (몸 앞의 타원) */
    reachForward: 70,
    rx: 95,
    ry: 60,
    damageScale: 0.7,
    knockback: 2.4,
  },
  /** 붙잡기 돌진: 거리가 벌어지면 짧게 달려들어 칼등으로 내려친다. */
  grab: {
    minDistance: 330,
    windupMs: 680,
    /** 가장 멀리 달려드는 거리 */
    distance: 380,
    /** 시온 몸에 겹치지 않게 이만큼 앞에서 멈춘다 (돌진의 맞는 범위 65 안) */
    stopShort: 50,
    damageScale: 0.9,
  },
  /** 거리별 기술 차례 (같은 차례를 돌며 고른다, 사거리 밖의 기술은 건너뛴다) */
  rotation: [['wide', 'counter', 'wide', 'shove'], ['wide', 'shove', 'counter', 'wide', 'wide']] as const,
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

/** 넓게 베기의 타마다 예비 동작: 1페이즈 두 번, 2페이즈 세 번 */
export function wideWindups(phase: BramPhase): number[] {
  return BRAM_DUEL.wide.windupsMs[phase - 1].map(ms => tempo(ms, phase));
}

/** 다음 기술까지의 틈 */
export function skillGap(phase: BramPhase): number {
  return BRAM_DUEL.skillGapMs[phase - 1];
}

/** 바라보는 방향(facing)에서 (dx, dy) 쪽이 ±halfDeg 안인지 */
export function withinArc(facing: { x: number; y: number }, dx: number, dy: number, halfDeg: number): boolean {
  const fl = Math.hypot(facing.x, facing.y), dl = Math.hypot(dx, dy);
  if (fl < 1e-6 || dl < 1e-6) return true;
  return (facing.x * dx + facing.y * dy) / (fl * dl) >= Math.cos((halfDeg * Math.PI) / 180);
}

/** 받아치기: 칼을 세운 동안 앞에서 친 칼을 막는다(저스트 회피의 반격과 흡수한 기운을 푸는 칼은 뚫는다) */
export function counterCatches(stance: boolean, facing: { x: number; y: number }, heroDx: number, heroDy: number, piercing: boolean): boolean {
  return stance && !piercing && withinArc(facing, heroDx, heroDy, BRAM_DUEL.counter.guardHalfDeg);
}

/** 흘려 넘기기를 세는 정면 연타 기록 */
export interface FrontalHits { count: number; lastAt: number }
export const NO_FRONTAL_HITS: FrontalHits = { count: 0, lastAt: -Infinity };

/** 맞았을 때: 정면에서 이어 맞으면 하나 더, 옆·뒤에서 맞았거나 틈이 길면 처음부터 */
export function frontalHit(state: FrontalHits, now: number, inFront: boolean): FrontalHits {
  if (!inFront) return NO_FRONTAL_HITS;
  const chained = now - state.lastAt <= BRAM_DUEL.sidestep.chainMs;
  return { count: chained ? state.count + 1 : 1, lastAt: now };
}

export interface SkillChoice {
  skill: BramSkill;
  /** 다음에 볼 차례 자리 */
  next: number;
}

/**
 * 다음 기술 (한 번에 하나: 기술을 쓰는 중에는 부르지 않는다).
 *  - 정면에서 세 번 이어 맞았으면 틈과 상관없이 흘려 넘기기(되받는 기술)
 *  - 틈이 남았으면 아무것도 쓰지 않고 발놀림
 *  - 멀면 붙잡기 돌진
 *  - 가까우면 차례(rotation)대로: 사거리 밖의 기술은 건너뛰고, 다 밖이면 다가간다(undefined)
 */
export function nextBramSkill(input: {
  phase: BramPhase;
  distance: number;
  now: number;
  readyAt: number;
  frontal: FrontalHits;
  index: number;
}): SkillChoice | undefined {
  const { phase, distance, now, readyAt, frontal, index } = input;
  if (frontal.count >= BRAM_DUEL.sidestep.hits && now - frontal.lastAt <= BRAM_DUEL.sidestep.chainMs) {
    return { skill: 'sidestep', next: index };
  }
  if (now < readyAt) return undefined;
  if (distance >= BRAM_DUEL.grab.minDistance) return { skill: 'grab', next: index };
  const order = BRAM_DUEL.rotation[phase - 1];
  for (let k = 0; k < order.length; k++) {
    const i = (index + k) % order.length;
    const skill = order[i]!;
    if (distance <= skillRange(skill)) return { skill, next: (i + 1) % order.length };
  }
  return undefined;
}

/** 붙잡기 돌진이 달려드는 거리: 시온 앞에서 멈추되 최대 distance (시작할 때의 거리로 정한다) */
export function grabDistance(distance: number): number {
  const G = BRAM_DUEL.grab;
  return Math.max(0, Math.min(G.distance, distance - G.stopShort));
}

/** 그 기술을 시작할 수 있는 거리 */
export function skillRange(skill: BramSkill): number {
  if (skill === 'shove') return BRAM_DUEL.shove.range;
  if (skill === 'grab') return Infinity;
  // 받아치기는 칼끝이 닿을 만한 거리에서 세운다(멀리서 세우면 의미가 없다).
  return BRAM_DUEL.wide.range;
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

/** 흘려 넘기기의 옆걸음 방향: 시온을 본 채 옆으로(side: 1이면 시계 방향) */
export function sidestepVector(bram: { x: number; y: number }, hero: { x: number; y: number }, side: 1 | -1): { x: number; y: number } {
  const dx = hero.x - bram.x, dy = hero.y - bram.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: (-dy / len) * side, y: (dx / len) * side };
}

/** 어깨 밀치기가 닿는지: 밀고 들어온 몸 앞의 타원 */
export function shoveReaches(body: { x: number; y: number }, aim: { x: number; y: number }, x: number, y: number): boolean {
  const S = BRAM_DUEL.shove;
  const cx = body.x + aim.x * S.reachForward, cy = body.y + aim.y * S.reachForward;
  return ((x - cx) / S.rx) ** 2 + ((y - cy) / S.ry) ** 2 <= 1;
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
