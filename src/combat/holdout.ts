import type { DialogueLine } from '../story/dialogues.ts';

/**
 * 2장 퀘스트 14 "안개를 잣는 자"의 버티기 (docs/story-chapter2.md "안개섬과 보스").
 * 쓰러뜨릴 수 없는 권속에게서 종이 매달릴 때까지 버틴다. 진행 막대는 세 단계를 지난다:
 *  - 나르기(carry, 0~25%): 에반과 모르간이 종을 메고 갈림길에서 들보까지 올라온다. 돌풍을 맞으면 잠깐 멈춘다.
 *  - 들어 올리기(lift, 25~50%): 모르간이 고리를 고정하고 에반이 줄을 당긴다. 에반이 안개 실에 묶이면 멈추고,
 *    holdLimitMs 넘게 묶여 있으면 버티지 못한다(실패). 들보에 닿은 돌풍은 모르간의 손을 멈추게 한다.
 *  - 마지막 매듭(tie, 50~100%): 안전 고정 뒤 에반은 조안의 고치 곁으로 가고, 분신이 매듭과 고치로 간다.
 *    매듭의 분신이 일을 마치면 종이 떨어지고(실패), 고치에 닿은 분신은 고치를 옅게 만든다(cocoons가 0이면 실패).
 *    들보에 돌풍이 morganGrip번 닿으면 모르간이 버티지 못한다(실패).
 * 시온이 쓰러지는 것은 보통 죽음과 같다(잔광, 쉼터). 나머지 실패는 잔광 없이 버티기를 처음부터 다시 한다.
 * 이 파일은 Phaser를 쓰지 않아 tools/holdout.test.mjs가 직접 불러 검사한다.
 */
export const HOLDOUT = {
  /** 종을 메고 걷는 빠르기 (px/s) */
  carrySpeed: 62,
  liftMs: 22000,
  tieMs: 32000,
  /** 줄을 당기는 에반이 안개 실에 묶여 버티는 시간 */
  holdLimitMs: 7000,
  /** 돌풍이 종을 나르는 두 사람이나 들보에 닿으면 손이 멈추는 시간 */
  gustStallMs: 1800,
  /** 들보의 모르간이 버티는 돌풍 수 */
  morganGrip: 3,
  /** 고치가 버티는 분신의 손길 수 */
  cocoonStrength: 3,
  /** 안전 고정 뒤 첫 분신, 그 뒤로 분신을 보내는 간격 */
  firstCloneMs: 2500,
  cloneEveryMs: 12500,
  /** 매듭과 고치의 분신이 일을 마치는 시간 (에반이 지키는 고치는 더 오래 걸린다) */
  untieMs: 6500,
  reachMs: 7500,
  guardedReachMs: 11000,
  /** 종에서 이 거리 안에 들어온 본체는 몸이 풀려 물러선다 */
  bellRepel: 300,
  /** 진짜를 베면 흩어져 다음 기술이 늦어지는 시간, 다시 흩어질 수 있을 때까지 */
  scatterDelayMs: 1400,
  scatterCooldownMs: 2600,
  /** 기술 사이의 간격 */
  skillGapMs: 2900,
  /** 진행 막대에서 나르기·들어 올리기가 차지하는 몫 */
  carryShare: 0.25,
  liftShare: 0.25,
} as const;

export type HoldoutStage = 'carry' | 'lift' | 'tie' | 'done';
export type HoldoutFailure = 'evan' | 'morgan' | 'knot' | 'cocoons';

export interface HoldoutState {
  stage: HoldoutStage;
  /** 나른 거리(px), 들어 올린 시간·매듭을 묶은 시간(ms) */
  carried: number;
  lifted: number;
  tied: number;
  /** 이때까지 손이 멈춘다(돌풍) */
  stallUntil: number;
  /** 에반이 실에 묶인 때 */
  evanBoundSince?: number;
  grip: number;
  cocoons: number;
  nextCloneAt?: number;
  failed?: HoldoutFailure;
}

export function newHoldout(): HoldoutState {
  return { stage: 'carry', carried: 0, lifted: 0, tied: 0, stallUntil: 0, grip: HOLDOUT.morganGrip, cocoons: HOLDOUT.cocoonStrength };
}

/** 진행 막대 (0~1) */
export function holdoutProgress(s: HoldoutState, carryLength: number): number {
  const { carryShare, liftShare } = HOLDOUT;
  switch (s.stage) {
    case 'carry': return carryShare * Math.min(1, s.carried / carryLength);
    case 'lift': return carryShare + liftShare * Math.min(1, s.lifted / HOLDOUT.liftMs);
    case 'tie': return carryShare + liftShare + (1 - carryShare - liftShare) * Math.min(1, s.tied / HOLDOUT.tieMs);
    case 'done': return 1;
  }
}

/** 지금 하는 일 (막대 옆의 글) */
export function stageLabel(s: HoldoutState): string {
  return s.stage === 'carry' ? '종을 옮기는 중' : s.stage === 'lift' ? '종을 들어 올리는 중' : s.stage === 'tie' ? '마지막 매듭' : '종이 걸렸다';
}

/** 손이 멈춰 있는지 (돌풍) */
export function stalled(s: HoldoutState, now: number): boolean {
  return now < s.stallUntil;
}

/**
 * 한 걸음 진행한다. evanBound: 줄을 당기는 에반이 지금 실에 묶여 있는지.
 * 단계가 바뀌면 그 단계의 시작 값을 정한다(매듭 단계의 첫 분신 시각).
 */
export function stepHoldout(s: HoldoutState, now: number, dtMs: number, carryLength: number, evanBound: boolean): HoldoutState {
  if (s.failed || s.stage === 'done') return s;
  if (evanBound && s.stage === 'lift') s.evanBoundSince ??= now;
  else s.evanBoundSince = undefined;
  if (s.evanBoundSince !== undefined && now - s.evanBoundSince >= HOLDOUT.holdLimitMs) {
    s.failed = 'evan';
    return s;
  }
  if (stalled(s, now)) return s;
  if (s.stage === 'carry') {
    s.carried = Math.min(carryLength, s.carried + HOLDOUT.carrySpeed * dtMs / 1000);
    if (s.carried >= carryLength) s.stage = 'lift';
  } else if (s.stage === 'lift') {
    if (!evanBound) s.lifted = Math.min(HOLDOUT.liftMs, s.lifted + dtMs);
    if (s.lifted >= HOLDOUT.liftMs) {
      s.stage = 'tie';
      s.nextCloneAt = now + HOLDOUT.firstCloneMs;
    }
  } else if (s.stage === 'tie') {
    s.tied = Math.min(HOLDOUT.tieMs, s.tied + dtMs);
    if (s.tied >= HOLDOUT.tieMs) s.stage = 'done';
  }
  return s;
}

/** 돌풍이 종을 나르는 사람들이나 들보에 닿았다: 손이 멈추고, 들보면 모르간이 한 번 버틴다. */
export function gustLanded(s: HoldoutState, now: number, onGantry: boolean): HoldoutState {
  if (s.failed || s.stage === 'done') return s;
  s.stallUntil = Math.max(s.stallUntil, now + HOLDOUT.gustStallMs);
  if (onGantry && s.stage !== 'carry') {
    s.grip = Math.max(0, s.grip - 1);
    if (s.grip === 0) s.failed = 'morgan';
  }
  return s;
}

/** 분신이 일을 마쳤다: 매듭이면 종이 떨어지고, 고치면 그만큼 옅어진다. */
export function clonesReached(s: HoldoutState, roles: readonly ('untie' | 'reach')[]): HoldoutState {
  if (s.failed || s.stage === 'done') return s;
  if (roles.includes('untie')) {
    s.failed = 'knot';
    return s;
  }
  s.cocoons = Math.max(0, s.cocoons - roles.filter(r => r === 'reach').length);
  if (s.cocoons === 0) s.failed = 'cocoons';
  return s;
}

/** 분신을 보낼 때인지 (매듭 단계에서 간격마다). 보낸다고 하면 다음 시각을 정한다. */
export function cloneDue(s: HoldoutState, now: number): boolean {
  if (s.failed || s.stage !== 'tie' || s.nextCloneAt === undefined || now < s.nextCloneAt) return false;
  s.nextCloneAt = now + HOLDOUT.cloneEveryMs;
  return true;
}

/** 단계가 바뀔 때 화면 가운데에 크게 띄우는 지시 (제목과 할 일 한 줄) */
export interface HoldoutDirective { title: string; detail: string }

const DIRECTIVES: Record<Exclude<HoldoutStage, 'done'>, HoldoutDirective> = {
  carry: { title: '1단계 · 종 나르기', detail: '금빛 바람줄기 안에 서서 몸으로 돌풍을 막으세요 (버튼 불필요 · 구르지 마세요)' },
  lift: { title: '2단계 · 종 들어 올리기', detail: '에반이 묶이면 머리 위 매듭을 베고, 들보로 가는 돌풍은 금빛 길에 서서 막으세요' },
  tie: { title: '3단계 · 마지막 매듭', detail: '분신이 오면 매듭 기둥으로 간 분신부터 베세요' },
};

export function stageDirective(stage: HoldoutStage): HoldoutDirective | undefined {
  return stage === 'done' ? undefined : DIRECTIVES[stage];
}

/** 분신이 몰려올 때 화면 가운데에 띄우는 지시 */
export const CLONE_DIRECTIVE: HoldoutDirective = { title: '분신 셋!', detail: '매듭 기둥 → 고치 순서로 베세요 · 매듭을 놓치면 곧바로 실패' };

/** 머리 위 화살표로 알려 줄 지킬 대상: 종을 멘 두 사람, 줄을 당기는 에반, 들보의 모르간, 매듭 기둥 */
export type GuardTarget = 'bell' | 'evan' | 'gantry' | 'knot';
export interface GuardMark {
  target: GuardTarget;
  label: string;
  /** 지금 위태로운지 (붉게 깜박인다) */
  alert: boolean;
}

/** 이 단계에서 지킬 대상. evanBound: 줄을 당기는 에반이 지금 실에 묶여 있는지 */
export function guardMarks(s: HoldoutState, evanBound: boolean): GuardMark[] {
  if (s.failed) return [];
  const gantry: GuardMark = { target: 'gantry', label: `들보 ${s.grip}/${HOLDOUT.morganGrip}`, alert: s.grip <= 1 };
  switch (s.stage) {
    case 'carry': return [{ target: 'bell', label: '종 나르는 두 사람', alert: false }];
    case 'lift': return [{ target: 'evan', label: evanBound ? '에반의 매듭을 베세요' : '에반', alert: evanBound }, gantry];
    case 'tie': return [{ target: 'knot', label: '매듭 기둥', alert: false }, gantry];
    case 'done': return [];
  }
}

interface Spot { x: number; y: number }
export interface ViewRect { left: number; top: number; right: number; bottom: number }
/** 화살표를 그릴 자리와 방향: over는 대상 머리 위에서 아래를 가리키고, edge는 화면 가장자리에서 대상 쪽을 가리킨다 */
export interface ArrowPlacement { at: Spot; angle: number; kind: 'over' | 'edge' }

/**
 * 지킬 대상 화살표를 어디에 그릴지. tip: 대상 머리 위, feet: 대상의 발, screen: 카메라가 보는 땅,
 * room: 화살표를 둘 수 있는 곳(screen에서 HUD·버튼을 뺀 사각형), blocked: 오른쪽 위 미니맵·퀘스트 표 자리(이 왼쪽·아래로 비킨다).
 * 머리 위가 둘 수 있는 곳이면 그대로, 발이 보이면 둘 수 있는 곳 안에서 대상 쪽을, 발도 안 보이면 가장자리에서 대상 쪽을 가리킨다.
 */
export function guardArrowPlacement(tip: Spot, feet: Spot, screen: ViewRect, room: ViewRect, blocked?: { left: number; bottom: number }): ArrowPlacement {
  const clamp = (p: Spot): Spot => {
    const at = { x: Math.min(Math.max(p.x, room.left), room.right), y: Math.min(Math.max(p.y, room.top), room.bottom) };
    if (blocked && at.x > blocked.left && at.y < blocked.bottom) at.x = blocked.left;
    return at;
  };
  const toward = (at: Spot) => Math.atan2(feet.y - at.y, feet.x - at.x);
  const placed = clamp(tip);
  if (placed.x === tip.x && placed.y === tip.y) return { at: placed, angle: Math.PI / 2, kind: 'over' };
  const feetSeen = feet.x >= screen.left && feet.x <= screen.right && feet.y >= screen.top && feet.y <= screen.bottom;
  if (feetSeen && placed.y < feet.y - 20 && Math.abs(placed.x - feet.x) < 40) return { at: placed, angle: Math.PI / 2, kind: 'over' };
  const at = feetSeen ? placed : clamp(feet);
  return { at, angle: toward(at), kind: 'edge' };
}

/** 본체가 고를 기술. 안개 고리(ring) 바로 뒤에는 붙드는 실(threads)이 오지 않는다. */
export type WeaverSkill = 'threads-player' | 'threads-evan' | 'gust-player' | 'gust-carriers' | 'gust-gantry' | 'ring' | 'relocate';
const ROTATION: Record<Exclude<HoldoutStage, 'done'>, readonly WeaverSkill[]> = {
  carry: ['threads-player', 'gust-carriers', 'ring', 'relocate', 'gust-player'],
  lift: ['threads-evan', 'gust-gantry', 'ring', 'relocate', 'threads-player', 'gust-gantry'],
  tie: ['gust-gantry', 'threads-player', 'ring', 'relocate', 'gust-gantry', 'gust-player'],
};
export function nextSkill(stage: HoldoutStage, turn: number): WeaverSkill {
  if (stage === 'done') return 'relocate';
  const list = ROTATION[stage];
  return list[turn % list.length];
}
export const SKILL_ROTATION = ROTATION;

const evan = (text: string): DialogueLine => ({ speaker: '에반', portrait: 'evan', text });
const morgan = (text: string): DialogueLine => ({ speaker: '모르간', portrait: 'morgan', text });
const hero = (text: string): DialogueLine => ({ speaker: '시온', portrait: 'hero-neutral', text });

/** 실패했을 때의 대사. 이 뒤에 버티기를 처음부터 다시 한다. */
export const FAILURE_LINES: Record<HoldoutFailure, DialogueLine[]> = {
  evan: [evan('…손이, 손이 안 움직여…!'), { speaker: '사당 마당', text: '줄이 에반의 손을 빠져나갔다. 반쯤 올라간 종이 쿵 하고 땅에 떨어졌다.' },
    hero('(에반 할아버지를 묶은 실부터 끊었어야 했어. …다시!)')],
  morgan: [morgan('들보가… 못 버티겠소!'), { speaker: '사당 마당', text: '거센 바람에 들보가 흔들리고, 모르간이 미끄러졌다. 종이 고리에서 빠져 땅에 떨어졌다.' },
    hero('(돌풍이 들보로 가는 길을 막아야 해. …다시!)')],
  knot: [{ speaker: '사당 마당', text: '기둥에 묶은 도르래 줄의 매듭이 스르르 풀렸다. 종이 들보에서 떨어져 둔하게 울렸다.' },
    morgan('매듭이…!'), hero('(매듭으로 간 분신부터 베어야 해. …다시!)')],
  cocoons: [{ speaker: '사당 마당', text: '고치들이 안개처럼 옅어졌다. 잠든 사람들의 숨이 가늘어진다.' },
    evan('안 돼… 조안!'), hero('(고치로 가는 분신을 놓치면 안 돼. …다시!)')],
};
