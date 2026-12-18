import type { MonsterKind } from './monsterTypes.ts';

/**
 * 흡수: 정밀 패링으로 받아 낸 적의 힘을 칼에 담는다 (최대 7단).
 *  - 칼의 기본 공격력은 약하다: 담긴 힘이 없으면 칼질 피해가 damageScale[0](0.25배)이다.
 *  - 정밀 패링마다 한 단씩(최대 7단) 쌓이고, 막은 적의 속성이 칼에 묻는다(마지막에 막은 적의 속성).
 *    연속 패링 파훼는 한 단 더(+2단), 차지 패링은 +3단씩 찬다.
 *  - 담긴 힘은 시간 제한 없이 **피격되거나 불완전 막기(일반 막기)를 하기 전까지** 계속 유지되며,
 *    0~7단 일반 칼질(1·2·3타)이 단수만큼 세진다(0.25 / 0.3 / 0.35 / 0.4 / 0.45 / 0.5 / 0.55 / 0.6배).
 *  - 태세 붕괴(기절) 상태의 적에게 공격할 때:
 *    - **7단(최대)**이면 전용 **뇌광 발도**가 발동해 **항상 치명타 × 3배 × 3타 공격력** + 속성 폭발을 꽂는다.
 *    - **0~6단**이면 기존 **브레이크 일섬**(단수별 `1.2 / 1.5 / 2.0배`)이 발동한다.
 *    - 어느 쪽이든 기절 처형(발도·일섬)을 쓰고 나면 흡수 단수는 **전부 0단으로 초기화**된다.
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
  /** 단수별 일반 칼질 피해 배율 (0단 0.25 ~ 7단 0.6) */
  damageScale: [0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6],
  /** 7단 뇌광 발도 연출·판정 수치 */
  iaidoFlash: {
    /** 발도 자세로 깊게 웅크리며 번개를 모으는 정적 시간(ms) */
    chargeMs: 145,
    /** 돌파 직후 칼을 거두는 잔심 시간(ms) */
    recoverMs: 260,
    /** 최대·최소 관통 돌파 거리(px) */
    dashMaxDist: 440,
    dashMinDist: 230,
    /** 경로 관통 판정 반폭(px) */
    laneHalfWidth: 74,
    /** 항상 치명타의 몇 배 × 3타 공격력인지 (3배) */
    damageMult: 3,
    /** 적 몸에서 번개 참격 잔향이 늦게 터지는 지연 시간(ms) */
    severDelayMs: 165,
  },
  force: { knockbackScale: 1.7, burstRatio: 0.35 },
  frost: { chillMs: [0, 1400, 1600, 1800, 2100, 2400, 2700, 3200], speedScale: 0.45, windupScale: 1.4, burstRatio: 0.38 },
  corrosion: { poolMs: 3200, rx: 95, ry: 42, tickMs: 400, tickRatio: [0, 0.14, 0.16, 0.18, 0.21, 0.24, 0.27, 0.32], burstRatio: 0.32 },
  mist: { reach: [1, 1.15, 1.22, 1.30, 1.38, 1.46, 1.55, 1.75], burstRatio: 0.3 },
  /** 물결(3장 아우레아): 최대 단수 방출 시 전방 물살 충격파 + 보유 중 물웅덩이·물길 둔화 면역 및 미끄럼 가속 */
  water: { burstRatio: 0.45, surgeRx: 175, surgeRy: 92, puddleSpeedBonus: 1.15 },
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
    case 'snow-mole':
    case 'hagel':
      return 'frost';
    case 'corrosion-tracker':
    case 'corrosion-executioner':
    case 'ashen-moth':
    case 'ashen-hound':
      return 'corrosion';
    case 'mist-phantom':
    case 'fog-crow':
    case 'mist-weaver':
    case 'blink-fairy':
      return 'mist';
    case 'undying-gardener':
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

/** 7단 뇌광 발도가 준비되었는지 */
export function isIaidoReady(state: AbsorbState | undefined): boolean {
  return !!state && state.tier >= ABSORB.maxTier;
}

/** 7단 뇌광 발도 피해 배율: 항상 치명타 × 3배 × 3타 공격력 */
export function iaidoFlashDamageScale(thirdComboDamage: number, critDamage: number): number {
  return thirdComboDamage * ABSORB.iaidoFlash.damageMult * critDamage;
}

/** 기절 적 브레이크 일섬(0~6단) 즉시 피해 배수: 0~3단 1.2배, 4~5단 1.5배, 6단 2.0배 */
export function breakFinisherDamageScale(tier: number): number {
  const t = Math.max(0, Math.floor(tier));
  if (t >= 6) return 2.0;
  if (t >= 4) return 1.5;
  return 1.2;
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

/** 안개를 실은 칼질의 칼끝이 길어지는 배율 (3단이 아니거나 속성을 이미 썼거나 다른 속성이면 1) */
export function absorbReach(state: AbsorbState | undefined): number {
  if (!state || !elementReady(state) || state.element !== 'mist') return 1;
  return ABSORB.mist.reach[Math.max(0, Math.min(ABSORB.maxTier, state.tier))];
}

/** 부식 웅덩이 안에 있는지 (바닥 타원) */
export function insidePool(dx: number, dy: number, rx: number = ABSORB.corrosion.rx, ry: number = ABSORB.corrosion.ry): boolean {
  return (dx / rx) ** 2 + (dy / ry) ** 2 <= 1;
}
