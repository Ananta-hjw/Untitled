import { BLOCK, HIT_FEEL } from '../../config.ts';
import { hitStopMs, type HitKind } from '../../combat/hitFeel.ts';
import type { CombatAudio } from '../../audio/combatAudio';
import type { CombatEffects } from '../../combat/CombatEffects';
import type { Enemy } from '../../combat/Enemy';
import type { ImpactEffects } from '../../combat/ImpactEffects';
import type { DamageNumbers } from '../../ui/DamageNumbers';
import type { Hud } from '../../ui/Hud';
import type { ProgressEffects } from '../../ui/ProgressEffects';
import type { TimeFeel } from './hero/TimeFeel';

/** 손맛을 이루는 부품들. 장면이 다시 시작될 때마다 새로 만들어지므로 늘 지금 것을 꺼내 준다. */
export interface FeedbackParts {
  readonly impacts: ImpactEffects;
  readonly effects: CombatEffects;
  readonly audio: CombatAudio;
  readonly hud: Hud;
  readonly popups: ProgressEffects;
  readonly numbers: DamageNumbers;
  readonly feel: TimeFeel;
  readonly camera: { shake(ms: number, intensity: number): unknown };
}

/** 막기에서 나온 타격 정지는 새로 막기를 누르면 바로 풀린다 (hero/TimeFeel.ts) */
const GUARD_KINDS: ReadonlySet<HitKind> = new Set<HitKind>(['parry', 'parryHeavy', 'chainBreak', 'unbound', 'imperfectGuard']);

/**
 * 싸움에서 보이고 들리고 느껴지는 것의 창구: 효과, 소리, 피해 숫자, 화면 흔들림·확대·타격 정지.
 * 전투를 맡은 객체들은 장면 대신 이것 하나를 받는다. 규칙은 정하지 않는다.
 */
export class CombatFeedback {
  private readonly parts: FeedbackParts;

  constructor(parts: FeedbackParts) {
    this.parts = parts;
  }

  get impacts(): ImpactEffects { return this.parts.impacts; }
  get effects(): CombatEffects { return this.parts.effects; }
  get audio(): CombatAudio { return this.parts.audio; }
  get hud(): Hud { return this.parts.hud; }
  get popups(): ProgressEffects { return this.parts.popups; }
  get feel(): TimeFeel { return this.parts.feel; }

  shake(ms: number, intensity: number): void {
    this.parts.camera.shake(ms, intensity);
  }

  /** 타격 종류에 정해 둔 만큼 화면을 흔든다 */
  shakeFor(kind: keyof typeof HIT_FEEL.shake): void {
    const [ms, intensity] = HIT_FEEL.shake[kind];
    this.shake(ms, intensity);
  }

  /**
   * 게임 시간을 잠깐 멈춘다. 겹치면 더 긴 쪽을 따른다.
   * 평타·일반 치명타(normal/crit)는 화면 전체(날아오는 투사체·적)를 얼리면 끊김처럼 느껴지므로
   * 적 플래시·찌그러짐·반동·흔들림으로만 손맛을 주고, 3타 마무리·처치·패링·피격 등 큰 순간에만 전체 정지를 건다.
   */
  hitStop(kind: HitKind): void {
    if (kind === 'normal' || kind === 'crit') return;
    this.feel.hitStop(hitStopMs(kind), GUARD_KINDS.has(kind));
  }

  /** 카메라 줌 펀치(실제 시간 기준). 더 강한 줌이 진행 중이면 약한 줌으로 덮어쓰지 않는다. */
  zoom(peak: number, inMs: number = BLOCK.zoomInMs, outMs: number = BLOCK.zoomOutMs): void {
    this.feel.zoom(peak, inMs, outMs);
  }

  damage(x: number, y: number, amount: number, color: string, size = 34, dirX = 0): void {
    this.parts.numbers.show(x, y, amount, Number.parseInt(color.slice(1), 16), size, dirX);
  }

  popup(x: number, y: number, text: string, color: string): void {
    this.popups.showPopup(x, y, text, color);
  }

  /** 적의 머리 위(lift px)에 글자를 띄운다 */
  popupOver(enemy: Enemy, lift: number, text: string, color: string): void {
    this.popup(enemy.character.x, enemy.character.y - (enemy.stats.height + lift), text, color);
  }
}
