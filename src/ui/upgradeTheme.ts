import type { WeaponId } from '../entities/weaponPose.ts';

export type UpgradeVisualKind = 'weapon' | 'armor' | 'both';

export interface UpgradeVisual {
  kind: UpgradeVisualKind;
  /** 외형 진화 단계 (1: 철·청동, 3: 중급 진화, 5: 최종 진화) */
  stage: number;
  weaponId?: WeaponId;
  armorBefore?: number;
  armorAfter?: number;
  badge?: string;
}

export interface UpgradeStageTheme {
  /** 주 장식·광륜 색 */
  primary: number;
  /** 보조 광채·이중 링 색 */
  secondary: number;
  /** 섬광 코어 색 */
  glow: number;
  /** 텍스트 배지 색 */
  badgeHex: string;
  /** 필드 변신 시 튀어 오르는 불티 개수 */
  sparkCount: number;
  /** 이중 광륜(3·5단계) 여부 */
  doubleRing: boolean;
  /** 필드 변신 카메라 줌 피크 */
  zoomPeak: number;
}

/**
 * 장비 외형 진화 단계(1·3·5단계)별 시각 연출 테마.
 * - 1단계: 은빛·청동빛(철/청동 단조)
 * - 3단계: 선명한 금빛·청빛 이중 광륜
 * - 5단계: 백금·황금 이중 광륜 + 별빛 파티클 강화
 */
export function upgradeStageTheme(stage: number): UpgradeStageTheme {
  if (stage >= 5) {
    return {
      primary: 0xfff0ba,
      secondary: 0xf4c44e,
      glow: 0xffffff,
      badgeHex: '#fff4cf',
      sparkCount: 30,
      doubleRing: true,
      zoomPeak: 1.06,
    };
  }
  if (stage >= 3) {
    return {
      primary: 0xf4c852,
      secondary: 0x6ec2ff,
      glow: 0xfff2be,
      badgeHex: '#ffe285',
      sparkCount: 22,
      doubleRing: true,
      zoomPeak: 1.05,
    };
  }
  return {
    primary: 0xd9b372,
    secondary: 0xa4c4de,
    glow: 0xffe8bf,
    badgeHex: '#f1d69c',
    sparkCount: 16,
    doubleRing: false,
    zoomPeak: 1.042,
  };
}
