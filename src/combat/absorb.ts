import type { MonsterKind } from './monsterTypes.ts';

/**
 * 흡수: 정밀 패링으로 받아 낸 적의 힘을 칼에 담는다.
 *  - 칼의 기본 공격력은 약하다: 담긴 힘이 없으면 칼질 피해가 damageScale[0](0.4배)이다.
 *  - 정밀 패링마다 한 단씩(최대 maxTier) 쌓이고, 막은 적의 속성이 칼에 묻는다(마지막에 막은 적의 속성).
 *    연속 패링 파훼는 한 단 더, 차지 패링은 단번에 가득 찬다.
 *  - 담긴 힘은 시간 제한 없이 **피격되거나 불완전 막기(일반 막기)를 하기 전까지** 계속 유지되며,
 *    그동안의 일반 칼질(1·2·3타)이 단수만큼 세진다(0.65 / 1 / 1.5배).
 *  - 속성은 3단일 때만, 정밀 패링 뒤 맨 첫 명중 한 번에만 실린다(charged, elementReady). 다시 정밀 패링하면 또 실린다.
 * 속성별로 첫 명중의 효과가 다르다:
 *  - 기운(force): 피해와 밀어내기만 커진다.
 *  - 서리(frost): 맞은 적이 잠깐 얼어 느려지고 공격도 굼떠진다.
 *  - 부식(corrosion): 맞은 자리에 시온 편 부식 웅덩이가 남아 그 위의 적을 갉는다.
 *  - 안개(mist): 칼끝이 안개로 길어져 더 멀리 닿는다.
 * Phaser를 쓰지 않아 tools/absorb.test.mjs가 직접 검사한다.
 */
export type AbsorbElement = 'force' | 'frost' | 'corrosion' | 'mist' | 'water';

export const ABSORB = {
  maxTier: 3,
  /** 단수별 칼질 피해 배율 (0단: 기본 0.4배, 1단 0.65배, 2단 1배, 3단 1.5배; 회피 일섬은 3배) */
  damageScale: [0.4, 0.65, 1, 1.5],
  force: { knockbackScale: 1.7, burstRatio: 0.35 },
  frost: { chillMs: [0, 1600, 2200, 2800], speedScale: 0.45, windupScale: 1.4, burstRatio: 0.38 },
  corrosion: { poolMs: 3200, rx: 95, ry: 42, tickMs: 400, tickRatio: [0, 0.16, 0.22, 0.28], burstRatio: 0.32 },
  mist: { reach: [1, 1.35, 1.5, 1.7], burstRatio: 0.3 },
  /** 물결(3장 아우레아): 3단 방출 시 전방 물살 충격파 + 보유 중 물웅덩이·물길 둔화 면역 및 미끄럼 가속 */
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

/** 다음 명중에 속성이 실리는지: 3단(maxTier)이고 정밀 패링 뒤 아직 속성을 쓰지 않았다 */
export function elementReady(state: AbsorbState | undefined): boolean {
  return !!state && state.charged && state.tier >= ABSORB.maxTier;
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
