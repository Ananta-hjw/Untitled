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
/** 그림 자세: 앞발 할퀴기, 칼로 베기, 어깨로 들이받기, 도약 덮치기, 몸 둘레 휩쓸기, 물줄기 채찍, 뒤로 빠지며 긋기, 아가리 물어뜯기 */
export type StrikePose = 'claw' | 'slash' | 'rush' | 'leap' | 'sweep' | 'whip' | 'backstep' | 'bite';
/** 보스별 궤적·파편 색감 */
export type BossStrikeTheme = 'frost' | 'water' | 'mud' | 'corrosion' | 'lotus' | 'steel';

export interface BossStrike {
  /** 예비 동작 (안광은 끝나기 조금 전에 뜬다) */
  windupMs: number;
  /** 일격: 이 시간 동안 몸이 lunge만큼 나아간다 (음수면 뒤로 빠지며 전방을 긋는다) */
  strikeMs: number;
  /** 일격 동안 나아가는 거리의 상한 (양수는 상대 앞 stopGap에서 멈춤, 음수는 반대 방향으로 백스텝) */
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

export interface BossFollowUp {
  /** 연계 마지막 타 직후 주인공이 이 거리 안에 남아 있으면 조건부 후속타를 잇는다 */
  radius: number;
  /** 1차 연계 끝과 후속타 시작 사이의 짧은 긴장 박자 (ms) */
  gapMs: number;
  /** 후속타 한 번 쓴 뒤 다시 발동할 수 있는 쿨타임 (ms) */
  cooldownMs: number;
  strike: BossStrike;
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
  /** 전진 연계 직후 주인공이 여전히 가까우면 이어 치는 조건부 마무리 (멀어지면 끊는다) */
  followUp?: BossFollowUp;
  /** 2페이즈 전용 조건부 마무리 (1페이즈는 부드럽게 유지하고 2페이즈부터 압박을 더한다) */
  phaseTwoFollowUp?: BossFollowUp;
  punish: BossPunish;
  /**
   * 밀고 들어오기: 거리를 재는 동안에도 빈틈이 이만큼 지났는데 상대가 pressOnRange 안에 붙어 있으면
   * 물러나기를 그만두고 연계로 들어온다 (붙어서 거저 때리는 시간을 줄인다).
   */
  pressOnMs: number;
  pressOnRange: number;
  /** 들이받기가 끝날 때 남기는 궤적 (곰은 발톱 자국, 정원지기는 채찍 물줄기, 루안은 칼빛) */
  rushEnd: 'claw' | 'whip' | 'slash';
  /** 궤적·충격파·파편의 보스 고유 색감 */
  theme: BossStrikeTheme;
}

const claw = (windupMs: number, lunge: number, damageScale = 1): BossStrike => ({
  windupMs, strikeMs: 170, lunge, reach: 100, radiusX: 128, radiusY: 78, shape: 'front', pose: 'claw', damageScale,
});

const bearLeap = (windupMs: number, lunge: number, damageScale = 1.25): BossStrike => ({
  windupMs, strikeMs: 290, lunge, reach: 75, radiusX: 146, radiusY: 88, shape: 'front', pose: 'leap', damageScale, arcHeight: 82,
});

/**
 * 서리갈기 곰 (4장, combat/frostMane.ts): 큰 몸을 던져 할퀴고 뛰어올라 덮친다.
 * 할퀴기 둘 뒤 늦게 오는 어깨 들이받기, 멀리서 달려들어 할퀴기, 공중 도약 덮치기 뒤 할퀴기, 지연 할퀴기.
 * 연계 직후 가까이 남아 있으면 마무리 휩쓸기로 이어 가고, 빈틈에 붙어서 두들겨도 몸 둘레를 휩쓴다.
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
    // 중·원거리 공중 도약 덮치기 → 착지 직후 이어 할퀴기
    [bearLeap(680, 320, 1.25), claw(440, 135, 0.85)],
    // 야수의 3보 전진 러시: 왼발 전진 → 오른발 전진 → 한 박자 늦은 소형 도약 양발 찍기
    [claw(540, 155, 0.9), claw(390, 155, 0.85), { ...bearLeap(760, 185, 1.2), strikeMs: 240, arcHeight: 58 }],
  ],
  followUp: {
    radius: 195,
    gapMs: 280,
    cooldownMs: 4800,
    strike: { windupMs: 560, strikeMs: 200, lunge: 0, reach: 0, radiusX: 235, radiusY: 132, shape: 'around', pose: 'sweep', damageScale: 1.15 },
  },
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
  theme: 'frost',
};

/** 물줄기 채찍 한 타: 곰 앞발보다 길게 뻗고(reach) 덜 나아간다 */
function whip(windupMs: number, lunge: number, damageScale = 1): BossStrike {
  return { windupMs, strikeMs: 190, lunge, reach: 150, radiusX: 120, radiusY: 70, shape: 'front', pose: 'whip', damageScale };
}

/** 뒤로 미끄러지며 전방을 길게 긋는 백스텝 채찍질 (근접 말뚝딜을 끊고 중거리 공방으로 잇는다) */
function backstepWhip(windupMs: number, stepBack: number, damageScale = 0.95): BossStrike {
  return { windupMs, strikeMs: 200, lunge: -Math.abs(stepBack), reach: 165, radiusX: 126, radiusY: 74, shape: 'front', pose: 'backstep', damageScale };
}

/**
 * 시들지 않는 정원지기 (3장 메인 3). 물줄기 채찍을 휘두르며 미끄러지듯 다가오거나 뒤로 빠지며 긋는다.
 * 곰보다 가볍고 길다: 한 걸음씩 밀고 들어오며 채찍을 긋고, 멀면 물살을 타고 미끄러져 들어와 휘감으며,
 * 가까우면 뒤로 훅 빠지며 채찍을 그은 뒤 다시 물살로 파고든다.
 * 붙어서 두들기거나 연계 뒤 가까이 남아 있으면 채찍을 몸 둘레로 한 바퀴 돌려 쳐낸다(곰보다 넓고 낮다).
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
    // 백스텝 채찍 긋기(뒤로 미끄러지며 전방 견제) → 물살 타고 재돌진
    [backstepWhip(560, 130, 0.95),
      { windupMs: 620, strikeMs: 260, lunge: 270, reach: 130, radiusX: 120, radiusY: 72, shape: 'front', pose: 'rush', damageScale: 1.15 }],
  ],
  followUp: {
    radius: 205,
    gapMs: 300,
    cooldownMs: 5200,
    strike: { windupMs: 600, strikeMs: 240, lunge: 0, reach: 0, radiusX: 255, radiusY: 142, shape: 'around', pose: 'sweep', damageScale: 1.1 },
  },
  punish: {
    strike: { windupMs: 600, strikeMs: 240, lunge: 0, reach: 0, radiusX: 255, radiusY: 142, shape: 'around', pose: 'sweep', damageScale: 1.15 },
    hits: 3, windowMs: 1800, closeRadius: 180, closeMs: 1500, minOpenMs: 420, cooldownMs: 4600,
  },
  pressOnMs: 1100,
  pressOnRange: 240,
  rushEnd: 'whip',
  theme: 'water',
};

/**
 * 거듭 피어나는 수련 어미 (5장 메인 2). 연못에서 뻗은 덩굴 채찍으로 다가오며 친다(정원지기와 같은 아우레아 계열의 채찍,
 * 조금 짧고 촘촘하다). 1페이즈는 기본 2연타 중심으로 익히게 두고, 2페이즈부터 엇박 3타('탁-탁-엇박 강채찍')와
 * 백스텝 변주·조건부 근접 꽃잎 휩쓸기가 점진적으로 해금된다.
 */
export const LOTUS_MOTHER_MOVES: BossMoveSet = {
  recoverMs: 780,
  stopGap: 70,
  strings: [
    // 덩굴 채찍 → 이어 채찍 (짧게 두 번)
    [whip(580, 140), whip(400, 90, 0.8)],
    // 연못 물살을 타고 미끄러져 들어와 휘감기 → 한 박자 늦춘 채찍
    [{ windupMs: 680, strikeMs: 280, lunge: 300, reach: 120, radiusX: 120, radiusY: 72, shape: 'front', pose: 'rush', damageScale: 1.1 },
      whip(900, 130, 1.15)],
    // 뒤로 빠지며 긋기 → 다시 채찍
    [backstepWhip(560, 120, 0.9), whip(520, 160)],
  ],
  phaseTwoStrings: [
    // 2페이즈 진화 1: '탁-탁-(한 박자 엇박)-강채찍!' 3연타 (초반 1~4장에 없던 첫 엇박 리듬 입문)
    [whip(560, 140), whip(400, 95, 0.8), { ...whip(820, 165, 1.2), strikeMs: 210 }],
    // 2페이즈 진화 2: 물살 파고들기 → 빠른 채찍 → 뒤로 빠지며 전방 견제 긋기
    [{ windupMs: 660, strikeMs: 270, lunge: 300, reach: 120, radiusX: 120, radiusY: 72, shape: 'front', pose: 'rush', damageScale: 1.05 },
      whip(420, 105, 0.85),
      backstepWhip(540, 125, 0.95)],
    // 2페이즈 진화 3: 뒤로 빠지며 긋기 → 한 박자 늦춘 강채찍
    [backstepWhip(540, 120, 0.9), { ...whip(840, 180, 1.15), strikeMs: 210 }],
  ],
  phaseTwoFollowUp: {
    radius: 190,
    gapMs: 340,
    cooldownMs: 5600,
    strike: { windupMs: 600, strikeMs: 240, lunge: 0, reach: 0, radiusX: 245, radiusY: 138, shape: 'around', pose: 'sweep', damageScale: 1.05 },
  },
  punish: {
    // 꽃잎 펼치기: 몸 둘레를 휩쓴다
    strike: { windupMs: 600, strikeMs: 240, lunge: 0, reach: 0, radiusX: 250, radiusY: 140, shape: 'around', pose: 'sweep', damageScale: 1.15 },
    hits: 3, windowMs: 1800, closeRadius: 180, closeMs: 1500, minOpenMs: 420, cooldownMs: 4600,
  },
  pressOnMs: 1100,
  pressOnRange: 240,
  rushEnd: 'whip',
  theme: 'lotus',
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
  followUp: {
    radius: 175,
    gapMs: 300,
    cooldownMs: 5400,
    strike: { windupMs: 620, strikeMs: 240, lunge: 0, reach: 0, radiusX: 235, radiusY: 132, shape: 'around', pose: 'sweep', damageScale: 1.05 },
  },
  punish: {
    strike: { windupMs: 620, strikeMs: 240, lunge: 0, reach: 0, radiusX: 235, radiusY: 132, shape: 'around', pose: 'sweep', damageScale: 1.1 },
    hits: 3, windowMs: 1800, closeRadius: 175, closeMs: 1500, minOpenMs: 420, cooldownMs: 4600,
  },
  pressOnMs: 1100,
  pressOnRange: 200,
  rushEnd: 'claw',
  theme: 'mud',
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
    strike: { windupMs: 640, strikeMs: 230, lunge: 0, reach: 0, radiusX: 240, radiusY: 135, shape: 'around', pose: 'sweep', damageScale: 1.1 },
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
  ...slash(900, lunge, damageScale), strikeMs: 160, lowerBlade: true,
});

/**
 * 루안 (6장 서브 「돌아온 제자의 검」, combat/ruanDuel.ts): 뛰어다니지 않고 한 걸음씩 들어오며 벤다.
 * 연계는 모두 정직한 박자로 시작해 마지막 칼만 반 박자 늦다. 끝까지 패링하면 자세가 무너진다.
 */
export const RUAN_DUEL_MOVES: BossMoveSet = {
  recoverMs: 900,
  stopGap: 58,
  strings: [
    // 하나, 둘, (반 박자) 셋: 시온에게 가르친 연속 베기 그대로
    [slash(620, 120), slash(460, 90, 0.9), lateSlash(140)],
    // 하나, (반 박자) 둘
    [slash(620, 130), lateSlash(150)],
    // 한 걸음 크게 들어오며 찌르듯 베기 → 이어 베기
    [{ ...slash(720, 260, 1.1), strikeMs: 220, pose: 'rush' }, slash(480, 90, 0.9)],
  ],
  phaseTwoStrings: [
    // 땀이 나기 시작하면 하나를 더 얹는다: 하나, 둘, 셋, (반 박자) 넷
    [slash(560, 120), slash(420, 90, 0.9), slash(420, 90, 0.9), lateSlash(150)],
    [{ ...slash(660, 280, 1.1), strikeMs: 220, pose: 'rush' }, slash(440, 90, 0.9), lateSlash(140)],
  ],
  punish: {
    // 붙어서 두들기면 한 발을 축으로 한 바퀴 돌려 벤다
    strike: { windupMs: 620, strikeMs: 200, lunge: 0, reach: 0, radiusX: 190, radiusY: 108, shape: 'around', pose: 'sweep', damageScale: 1.1 },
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
  'undying-gardener': UNDYING_GARDENER_MOVES,
  'swamp-maw': SWAMP_MAW_MOVES,
  'lotus-mother': LOTUS_MOTHER_MOVES,
  'corrosion-executioner': EXECUTIONER_MOVES,
  'ruan-duel': RUAN_DUEL_MOVES,
};

/** 이 적의 연계 (중간 보스 id가 먼저, 아니면 보스일 때만 몬스터 종류로) */
export function bossMovesFor(midBoss: string | undefined, bossKind?: string): BossMoveSet | undefined {
  const id = midBoss ?? bossKind;
  return id ? BOSS_MOVES[id] : undefined;
}

/** 이 타가 닿을 수 있는 거리 (전진 거리 + 앞발·채찍 + 범위. 백스텝은 제자리 앞 기준) */
export function strikeReach(strike: BossStrike): number {
  return Math.max(0, strike.lunge) + strike.reach + strike.radiusX * 0.6;
}

/**
 * 일격 동안 실제로 움직일 거리:
 * - 양수(전진): 상한 lunge, 상대 앞 stopGap에서 멈추되 너무 짧지는 않게
 * - 음수(백스텝): 상대 반대 방향으로 그대로 빠진다
 */
export function bossLunge(strike: BossStrike, targetDistance: number, stopGap: number): number {
  if (strike.lunge === 0) return 0;
  if (strike.lunge < 0) return strike.lunge;
  const minStep = Math.round(strike.lunge * 0.35);
  if (!Number.isFinite(targetDistance) || targetDistance <= 0) return strike.lunge;
  return Math.max(minStep, Math.min(strike.lunge, targetDistance - stopGap));
}

/** 현재 페이즈에 활성화된 보스 연계 목록 (2페이즈 진화 연계가 있으면 그것을 쓴다) */
export function activeStrings(set: BossMoveSet, phase: 1 | 2 = 1): readonly (readonly BossStrike[])[] {
  return phase === 2 && set.phaseTwoStrings?.length ? set.phaseTwoStrings : set.strings;
}

/** 현재 페이즈에 활성화된 조건부 후속타 (2페이즈 전용 후속타가 있으면 우선 적용) */
export function activeFollowUp(set: BossMoveSet, phase: 1 | 2 = 1): BossFollowUp | undefined {
  return phase === 2 && set.phaseTwoFollowUp ? set.phaseTwoFollowUp : set.followUp;
}

/** 주어진 연계가 이 보스의 1·2페이즈 기본 연계 중 하나인지 (후속타·응징 단타는 제외) */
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
 * - front(전진): 나아가기 시작한 자리부터 끝자리 + 앞발까지 훑는 캡슐.
 * - front(백스텝): 뒤로 빠지기 시작한 자리(from)에서 전방(from + aim * reach)을 훑어 붙은 상대를 견제한다.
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
  if (strike.lunge < 0) {
    return { fromX: from.x, fromY: from.y, toX: from.x + dx * strike.reach, toY: from.y + dy * strike.reach,
      radiusX: strike.radiusX, radiusY: strike.radiusY, dx, dy, melee: true, damageScale: strike.damageScale };
  }
  return { fromX: from.x, fromY: from.y, toX: to.x + dx * strike.reach, toY: to.y + dy * strike.reach,
    radiusX: strike.radiusX, radiusY: strike.radiusY, dx, dy, melee: true, damageScale: strike.damageScale };
}

/** 전진 연계가 막 끝난 시점에 조건부 근접 후속타를 이어 칠지 */
export function followUpDue(set: BossMoveSet, distance: number, now: number, readyAt: number, phase: 1 | 2 = 1): boolean {
  const fu = activeFollowUp(set, phase);
  return !!fu && now >= readyAt && distance <= fu.radius;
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
