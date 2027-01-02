import type { MonsterKind } from './monsterTypes.ts';

/**
 * 흡수: 정밀 패링으로 받아 낸 적의 힘을 칼에 담는다 (최대 7단).
 *  - 칼의 기본 공격력은 약하다: 담긴 힘이 없으면 칼질 피해가 damageScale[0](0.4배)이다.
 *  - 정밀 패링마다 한 단씩(최대 7단) 쌓이고, 막은 적의 속성이 칼에 묻는다(마지막에 막은 적의 속성).
 *    연속 패링 파훼는 한 단 더(+2단), 차지 패링은 +3단씩 찬다.
 *  - 담긴 힘은 시간 제한 없이 **피격되거나 불완전 막기(일반 막기)를 하기 전까지** 계속 유지되며,
 *    0~7단 일반 칼질(1·2·3타)이 단수만큼 세진다(0.4 / 0.55 / 0.7 / 0.9 / 1.2 / 1.5 / 1.9 / 2.5배).
 *  - 전용 해방 버튼(일섬·발도, 키보드 U/R)으로 **일반 필드·보스전 어디서나** 모아 둔 힘을 해방할 수 있다:
 *    - **2~6단**: 전방을 꿰뚫는 **관통 일섬** (기절 처형의 75% 배율 + 지연 참격, 정예·보스 기절 게이지 감소, 단수 0 소모).
 *    - **7단(최대)**: **뇌광 발도** (비기절 75% / 기절 처형 100% 풀 위력 + 지연 참격 40%, 속성 폭발, 단수 0 소모).
 *  - 태세 붕괴(기절) 상태의 적에게는 0단부터 즉시 **브레이크 일섬**(단수 배수 × 7.2배) · **7단 뇌광 발도**(2.5 × 8.4 × 치명타) 100% 풀 위력이 들어간다.
 * 속성별 효과:
 *  - 기운(force): 피해와 밀어내기만 커진다.
 *  - 서리(frost): 맞은 적이 잠깐 얼어 느려지고 공격도 굼떠진다.
 *  - 부식(corrosion): 맞은 자리에 시온 편 부식 웅덩이가 남아 그 위의 적을 갉는다.
 *  - 안개(mist): 칼끝이 안개로 길어져 더 멀리 닿는다.
 *  - 물결(water): 전방 물살 충격파 + 보유 중 물웅덩이·물길 둔화 면역 및 미끄럼 가속.
 * Phaser를 쓰지 않아 tools/absorb.test.mjs가 직접 검사한다.
 */
export type AbsorbElement = 'force' | 'frost' | 'corrosion' | 'mist' | 'water';

export const ABSORB = {
  maxTier: 7,
  /** 차지 패링 1회 성공 시 채워지는 흡수 단수 */
  chargeParryTiers: 3,
  /** 단수별 일반 칼질 피해 배율 (0단 0.4 ~ 7단 2.5). 일섬·발도·반격 일섬·파쇄 일격도 이 값에 곱해 정한다 */
  damageScale: [0.4, 0.55, 0.7, 0.9, 1.2, 1.5, 1.9, 2.5],
  /** 브레이크 일섬(0~6단) 즉시 피해: 현재 단수 공격 배수에 곱하는 배율 */
  breakFinisherMult: 7.2,
  /** 비기절 적 대상 자유 해방(전용 일섬/발도 버튼) 최소 요구 단수 */
  flashMinTier: 2,
  /** 비기절 적 대상 자유 해방 일섬·발도의 위력 비율 (기절 처형은 100% 풀 위력) */
  freeReleaseScale: 0.75,
  /** 자유 해방 관통 일섬(2~6단) 돌진·판정 수치 */
  flashDash: { minDist: 170, maxDist: 300, laneHalfWidth: 64, recoverMs: 250 },
  /** 7단 검붉은 발도 연출·판정 수치 */
  iaidoFlash: {
    /** 발도 자세로 깊게 웅크리며 기운을 모으는 정적 시간(ms) */
    chargeMs: 145,
    /** 돌파 직후 칼을 뽑은 잔심에서 칼집에 꽂아 넣기(납도)까지의 긴장 시간(ms) */
    sheathDelayMs: 280,
    /** 납도('찰칵!') 직후 여운을 남기는 마무리 시간(ms) */
    recoverMs: 220,
    /** 최대·최소 관통 돌파 거리(px) */
    dashMaxDist: 440,
    dashMinDist: 230,
    /** 경로 관통 판정 반폭(px) */
    laneHalfWidth: 74,
    /** 7단 공격 배수(2.5배)의 몇 배 × 항상 치명타인지 (8.4배) */
    damageMult: 8.4,
    /** 납도 합산 참격 배율 계산용 지연 계수(ms) */
    severDelayMs: 165,
  },
  force: { knockbackScale: 1.7, burstRatio: 1.1 },
  frost: { chillMs: [0, 1400, 1600, 1800, 2100, 2400, 2700, 3200], speedScale: 0.45, windupScale: 1.4, burstRatio: 1.2 },
  corrosion: { poolMs: 3200, rx: 95, ry: 42, tickMs: 400, tickRatio: [0, 0.22, 0.26, 0.30, 0.36, 0.42, 0.48, 0.55], burstRatio: 1.0 },
  mist: { reach: [1, 1.15, 1.22, 1.30, 1.38, 1.46, 1.55, 1.75], burstRatio: 0.95 },
  /** 물결(3장 아우레아): 최대 단수 방출 시 전방 물살 충격파 + 보유 중 물웅덩이·물길 둔화 면역 및 미끄럼 가속 */
  water: { burstRatio: 1.4, surgeRx: 175, surgeRy: 92, puddleSpeedBonus: 1.15 },
} as const;

export const ABSORB_LOOK: Record<AbsorbElement, { name: string; color: number; text: string }> = {
  force: { name: '기운', color: 0xffe08a, text: '#ffe08a' },
  frost: { name: '서리', color: 0x9fe6ff, text: '#bff0ff' },
  corrosion: { name: '부식', color: 0xb07ae8, text: '#d6b0ff' },
  mist: { name: '안개', color: 0xdfe8ec, text: '#eef6f8' },
  water: { name: '물결', color: 0x67d8ff, text: '#9eeeff' },
};

/** charged: 아직 속성을 싣지 않았다 (정밀 패링 뒤 첫 명중을 기다리는 중) */
export interface AbsorbState { tier: number; element: AbsorbElement; charged: boolean }
export const NO_ABSORB: AbsorbState = { tier: 0, element: 'force', charged: false };

/** 막은 적의 속성 (3·4장 몬스터·보스 포함) */
export function absorbElementOf(kind: MonsterKind | undefined): AbsorbElement {
  switch (kind) {
    case 'frost-beetle':
    case 'frost-wolf':
    case 'frost-mane':
    case 'stone-clad':
    case 'snow-mole':
    case 'frost-bat':
    case 'hagel':
      return 'frost';
    case 'corrosion-tracker':
    case 'corrosion-executioner':
    case 'ashen-moth':
    case 'ashen-hound':
      return 'corrosion';
    case 'mist-phantom':
    case 'step-mimic':
    case 'fog-crow':
    case 'mist-weaver':
    case 'blink-fairy':
      return 'mist';
    case 'undying-gardener':
    case 'lotus-mother':
    case 'shoal-toad':
    case 'shoal-glider':
    case 'water-magpie':
    case 'spring-snail':
    case 'pondweed-creeper':
    case 'channel-keeper':
    case 'swamp-lurker':
    case 'waterdrop-mushroom':
    case 'foundry-waterdrop-mushroom':
    case 'river-fish-hunter':
      return 'water';
    default:
      return 'force';
  }
}

/** 물결 기운을 칼에 담고 있는지 (물웅덩이·미끄러운 물길 둔화 면역 및 미끄럼 가속) */
export function waterMobilityActive(state: AbsorbState | undefined): boolean {
  return !!state && state.tier > 0 && state.element === 'water';
}

/** 정밀 패링 한 번(또는 tiers단)을 담는다. 피격·불완전 막기 전까지 단수가 유지된다. */
export function absorbParry(state: AbsorbState, element: AbsorbElement, tiers = 1): AbsorbState {
  const base = activeAbsorb(state)?.tier ?? 0;
  return { tier: Math.min(ABSORB.maxTier, base + Math.max(1, Math.floor(tiers))), element, charged: true };
}

/** 지금 칼에 담긴 힘 (0단이면 undefined). 시간으로 사라지지 않고 피격·불완전 막기 시에만 깨진다. */
export function activeAbsorb(state: AbsorbState): AbsorbState | undefined {
  return state.tier > 0 ? state : undefined;
}

/** 다음 명중에 속성이 실리는지: 최대 단수(7단)이고 정밀 패링 뒤 아직 속성을 쓰지 않았다 */
export function elementReady(state: AbsorbState | undefined): boolean {
  return !!state && state.charged && state.tier >= ABSORB.maxTier;
}

/** 2~6단 관통 일섬에 실리는 약화 속성 효과 */
export interface MinorFlashEffect {
  readonly element: AbsorbElement;
  readonly tier: number;
  /** 서리: 짧은 둔화 지속 시간(ms) */
  readonly chillMs?: number;
  /** 부식: 소형 부식 웅덩이 지속 시간(ms) */
  readonly poolMs?: number;
  /** 안개: 관통 일섬 사거리·폭 확장 배율 */
  readonly laneScale?: number;
  /** 물결: 소형 물살 충격파 피해 배율 */
  readonly waterBurstRatio?: number;
  /** 기운: 추가 밀치기 배율·태세 추가 피해 */
  readonly knockbackScale?: number;
  readonly staggerBonus?: number;
}

/** 2~6단 관통 일섬 시 현재 담은 속성의 약화 효과를 돌려준다. 0~1단·7단(전면 폭발)은 undefined. */
export function minorFlashElement(state: AbsorbState | undefined): MinorFlashEffect | undefined {
  if (!state || state.tier < ABSORB.flashMinTier || state.tier >= ABSORB.maxTier) return undefined;
  const { element, tier } = state;
  switch (element) {
    case 'frost':
      return { element, tier, chillMs: 700 + tier * 100 };
    case 'corrosion':
      return { element, tier, poolMs: 1600 };
    case 'mist':
      return { element, tier, laneScale: 1.25 };
    case 'water':
      return { element, tier, waterBurstRatio: 0.45 };
    case 'force':
      return { element, tier, knockbackScale: 1.35, staggerBonus: 1 };
  }
}

/** 7단 뇌광 발도가 준비되었는지 */
export function isIaidoReady(state: AbsorbState | undefined): boolean {
  return !!state && state.tier >= ABSORB.maxTier;
}

/** 전용 일섬/발도 버튼을 쓸 수 있는지: 기절 적이 사거리 안에 있거나, 흡수 단수가 flashMinTier(2단) 이상 */
export function canReleaseFlash(state: AbsorbState | undefined, hasStunnedTarget = false): boolean {
  if (hasStunnedTarget) return true;
  return !!state && state.tier >= ABSORB.flashMinTier;
}

/** 전용 일섬/발도 버튼의 현재 모드 */
export function flashMode(state: AbsorbState | undefined, hasStunnedTarget = false): 'iaido' | 'flash' | 'none' {
  if (!canReleaseFlash(state, hasStunnedTarget)) return 'none';
  return isIaidoReady(state) ? 'iaido' : 'flash';
}

/** 7단 뇌광 발도 피해 배율 (기절 처형 100%): 7단 공격 배수(2.5배) × 8.4배 × 항상 치명타 */
export function iaidoFlashDamageScale(critDamage: number): number {
  return Math.round(absorbDamageScale(ABSORB.maxTier) * ABSORB.iaidoFlash.damageMult * critDamage * 1000) / 1000;
}

/** 7단 뇌광 발도 비기절 자유 해방 피해 배율 (기절 처형의 75%) */
export function freeIaidoDamageScale(critDamage: number): number {
  return Math.round(iaidoFlashDamageScale(critDamage) * ABSORB.freeReleaseScale * 1000) / 1000;
}

/** 기절 적 브레이크 일섬(0~6단) 즉시 피해 배수 (100%): 현재 단수 공격 배수 × 7.2배 (0단 2.88배 ~ 6단 13.68배) */
export function breakFinisherDamageScale(tier: number): number {
  return Math.round(absorbDamageScale(tier) * ABSORB.breakFinisherMult * 100) / 100;
}

/** 비기절 자유 해방 관통 일섬(2~6단) 즉시 피해 배수 (기절 처형의 75%) */
export function freeFlashDamageScale(tier: number): number {
  return Math.round(breakFinisherDamageScale(tier) * ABSORB.freeReleaseScale * 100) / 100;
}

/** 저스트 회피 반격 일섬 피해 배수: 현재 단수 공격 배수 × tierScale (최소 minScale 보장) */
export function counterDamageScale(tier: number, minScale = 5.4, tierScale = 3.6): number {
  return Math.max(minScale, Math.round(absorbDamageScale(tier) * tierScale * 100) / 100);
}

/** 브레이크 일섬·7단 뇌광 발도의 지연 참격 추가 피해 비율: 0~3단 20%, 4~5단 25%, 6단 30%, 7단 40% */
export function delayedSeverRatio(tier: number): number {
  const t = Math.max(0, Math.floor(tier));
  if (t >= 7) return 0.40;
  if (t >= 6) return 0.30;
  if (t >= 4) return 0.25;
  return 0.20;
}

/** 첫 명중에 속성을 실어 쓴 뒤: 단수는 그대로 남고 속성만 비운다 */
export function spendElement(state: AbsorbState): AbsorbState {
  return state.charged ? { ...state, charged: false } : state;
}

/** 단수에 따른 칼질 피해 배율 (0단은 기본 칼질) */
export function absorbDamageScale(tier: number): number {
  const i = Math.max(0, Math.min(ABSORB.maxTier, Math.floor(tier)));
  return ABSORB.damageScale[i];
}

/** 안개를 실은 칼질의 칼끝이 길어지는 배율 (7단이 아니거나 속성을 이미 썼거나 다른 속성이면 1) */
export function absorbReach(state: AbsorbState | undefined): number {
  if (!state || !elementReady(state) || state.element !== 'mist') return 1;
  return ABSORB.mist.reach[Math.max(0, Math.min(ABSORB.maxTier, state.tier))];
}

/** 부식 웅덩이 안에 있는지 (바닥 타원) */
export function insidePool(dx: number, dy: number, rx: number = ABSORB.corrosion.rx, ry: number = ABSORB.corrosion.ry): boolean {
  return (dx / rx) ** 2 + (dy / ry) ** 2 <= 1;
}
