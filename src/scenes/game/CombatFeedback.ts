import { HIT_FEEL } from '../../config.ts';
import { hitStopMs, type HitKind } from '../../combat/hitFeel.ts';
import type { CombatAudio } from '../../audio/combatAudio';
import type { CombatEffects } from '../../combat/CombatEffects';
import type { Enemy } from '../../combat/Enemy';
import type { ImpactEffects } from '../../combat/ImpactEffects';
import type { DamageNumbers } from '../../ui/DamageNumbers';
import type { Hud } from '../../ui/Hud';
import type { ProgressEffects } from '../../ui/ProgressEffects';
import type { TimeFeel } from './hero/TimeFeel';

interface Dir { readonly x: number; readonly y: number }

/** 손맛을 이루는 부품들. 장면이 다시 시작될 때마다 새로 만들어지므로 늘 지금 것을 꺼내 준다. */
export interface FeedbackParts {
  readonly impacts: ImpactEffects;
  readonly effects: CombatEffects;
  readonly audio: CombatAudio;
  readonly hud: Hud;
  readonly popups: ProgressEffects;
  readonly numbers: DamageNumbers;
  readonly feel: TimeFeel;
  /** 세기를 { x, y }로 주면 그 방향으로 한 번 밀렸다가 돌아온다 (core/SoftCameraShake.ts) */
  readonly camera: { shake(ms: number, intensity: number | Dir): unknown };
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

  /** 화면을 흔든다. toward(힘이 향한 쪽)를 주면 그쪽으로 한 번 밀렸다가 돌아오고, 없으면 낮게 울린다. */
  shake(ms: number, intensity: number, toward?: Dir): void {
    const length = toward ? Math.hypot(toward.x, toward.y) : 0;
    this.parts.camera.shake(ms, toward && length > 0
      ? { x: toward.x / length * intensity, y: toward.y / length * intensity }
      : intensity);
  }

  /** 타격 종류에 정해 둔 만큼, 타격이 향한 쪽으로 화면을 민다 */
  shakeFor(kind: keyof typeof HIT_FEEL.shake, toward: Dir): void {
    const [ms, intensity] = HIT_FEEL.shake[kind];
    if (intensity > 0) this.shake(ms, intensity, toward);
  }

  /**
   * 게임 시간을 잠깐 멈춘다. 겹치면 더 긴 쪽을 따른다.
   * 화면 전체(날아오는 투사체·적)를 얼리는 일이라 길면 끊겨 보인다. 길이는 config.ts의 HIT_FEEL이 정한다.
   */
  hitStop(kind: HitKind): void {
    this.feel.hitStop(hitStopMs(kind), GUARD_KINDS.has(kind));
  }

  /** 큰 순간의 화면 확대(실제 시간 기준). 보통 패링과 공격에는 쓰지 않는다. */
  zoom(peak: number, inMs?: number, outMs?: number): void {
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
