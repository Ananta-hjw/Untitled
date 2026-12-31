import { hitPitchRatio, isHitComboActive, nextHitCombo, type HitComboState } from '../../../combat/attackFeel.ts';
import {
  addStyleAction, createStyleRank, hurtStyleRank, stepStyleRank, styleDamageScale, stylePitchSteps, styleRankOf,
  styleResonanceBonusParts, styleSnapshot, type StyleAction, type StyleRank, type StyleRankSnapshot, type StyleRankState,
} from '../../../combat/styleRank.ts';

/** 콤보 수와 스타일 랭크를 보여 주는 곳 (ui/Hud.ts) */
export interface StyleDisplay {
  setCombo(count: number, accent: 'normal' | 'counter'): void;
  clearCombo(): void;
  setStyleRank(snapshot: StyleRankSnapshot | undefined, rankedUp?: boolean): void;
}

const NO_COMBO: HitComboState = { count: 0, lastAt: -Infinity };

/**
 * 연속 명중 수와 전투 스타일 랭크(D → S). 싸움에서 한 일을 받아 적고, 그 결과로 피해 배율·소리 높이·처치 보너스를 알려 준다.
 * 규칙(점수, 감쇠)은 combat/styleRank.ts와 combat/attackFeel.ts에 있다. Phaser를 모른다.
 */
export class StyleMeter {
  private combo: HitComboState = NO_COMBO;
  private state: StyleRankState = createStyleRank();
  private readonly display: () => StyleDisplay;
  /** 보스전 결산 추적기 등 외부 관찰자 콜백 */
  onEvent?: (kind: StyleAction | 'hurt', rank: StyleRank | undefined) => void;

  // HUD는 이 객체보다 나중에 만들어지므로 쓸 때 꺼낸다.
  constructor(display: () => StyleDisplay) {
    this.display = display;
  }

  get comboCount(): number { return this.combo.count; }
  get score(): number { return this.state.score; }
  get rank(): StyleRank | undefined { return styleRankOf(this.state.score); }
  /** 스타일 랭크가 칼의 피해에 곱하는 배율 */
  get damageScale(): number { return styleDamageScale(this.rank); }
  /** 스타일 랭크가 높을 때 더 얻는 공명 조각 */
  get bonusResonanceParts(): number { return styleResonanceBonusParts(this.rank); }

  /** 콤보와 랭크가 높을수록 휘두르는 소리와 맞는 소리가 높아진다 */
  pitch(stage: number): number {
    return hitPitchRatio(stage, this.combo.count, stylePitchSteps(this.rank));
  }

  /** 명중: 연속 명중 수를 늘린다 */
  hit(now: number, add = 1, accent: 'normal' | 'counter' = 'normal'): void {
    this.combo = nextHitCombo(this.combo, now, add);
    this.display().setCombo(this.combo.count, accent);
  }

  /** 멋진 행동을 랭크에 더한다 */
  record(now: number, action: StyleAction, multiplier = 1): void {
    const result = addStyleAction(this.state, action, now, multiplier);
    this.state = result.state;
    this.display().setStyleRank(styleSnapshot(this.state), result.rankedUp);
    this.onEvent?.(action, this.rank);
  }

  /** 정통으로 맞음: 콤보가 끊기고 랭크가 떨어진다 */
  hurt(heavy: boolean): void {
    this.breakCombo();
    this.state = hurtStyleRank(this.state, heavy);
    this.display().setStyleRank(styleSnapshot(this.state), false);
    this.onEvent?.('hurt', this.rank);
  }

  /** 쓰러짐: 모두 처음으로 */
  clear(): void {
    this.breakCombo();
    this.state = createStyleRank();
    this.display().setStyleRank(undefined);
  }

  /** 프레임마다: 오래 잇지 못한 콤보를 끊고, 랭크 점수를 서서히 줄인다 */
  update(now: number, dtSec: number): void {
    if (this.combo.count > 0 && !isHitComboActive(this.combo, now)) this.breakCombo();
    if (this.state.score <= 0) return;
    const before = this.state.score;
    this.state = stepStyleRank(this.state, now, dtSec);
    if (this.state.score !== before) this.display().setStyleRank(styleSnapshot(this.state), false);
  }

  private breakCombo(): void {
    if (this.combo.count === 0) return;
    this.combo = NO_COMBO;
    this.display().clearCombo();
  }
}
