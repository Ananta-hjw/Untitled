// 손맛의 시간 (docs/refactor-plan.md 12단계 ④): 타격 히트스톱, 저스트 회피 슬로모션, 패링·처치 뒤 여운 슬로우아웃,
// 카메라 줌 펀치. 모두 실제 시간(ms)으로 줄고, 장면은 매 프레임 advance()가 돌려주는 배율로 게임 시계를 움직인다.
// Phaser 없이 Node 테스트로 확인한다(tools/time-feel.test.mjs). 장면이 resetState()에서 새로 만든다.
import { BLOCK, HERO_HURT_FEEL, JUST_DODGE } from '../../../config.ts';
import { gameTimeScale, hurtZoom } from '../../../combat/hitFeel.ts';
import { slowMotionScale } from '../../../combat/justDodge.ts';
import { parryZoom } from '../../../combat/parry.ts';

export class TimeFeel {
  /** 남은 히트스톱(ms). 0보다 크면 게임 시간이 멈춘다. */
  hitStopLeft = 0;
  /** 지금 히트스톱이 패링·막기에서 비롯됐는지(연속 막기 입력 때 바로 풀 수 있다) */
  hitStopIsParry = false;
  /** 남은 저스트 회피 슬로모션(ms) */
  slowMotionLeft = 0;
  /** 정밀 패링·차지 패링·마지막 처치 뒤 짧은 여운 슬로우아웃(ms) */
  slowOutLeft = 0;
  private slowOutScale = BLOCK.slowOutScale;
  private slowOutMs = BLOCK.slowOutMs;
  /** 카메라 줌 펀치: 시작 뒤 흐른 시간(ms, 비활성 -1)과 세기·들고 나는 시간 */
  private zoomElapsed = -1;
  private zoomPeak = 1;
  private zoomInMs = BLOCK.zoomInMs;
  private zoomOutMs = BLOCK.zoomOutMs;

  /** 히트스톱을 건다. 남은 것보다 길 때만 바꾼다(가장 긴 것이 이긴다). */
  hitStop(ms: number, isParry = false): void {
    if (ms < this.hitStopLeft) return;
    this.hitStopLeft = ms;
    this.hitStopIsParry = isParry;
  }

  /** 패링 히트스톱이 남아 있으면 바로 푼다(연속 패링 입력). 풀었으면 true. */
  releaseParryStop(): boolean {
    if (this.hitStopLeft <= 0 || !this.hitStopIsParry) return false;
    this.hitStopLeft = 0;
    this.hitStopIsParry = false;
    return true;
  }

  /** 공격·패링 히트스톱 중에 새 막기 입력이 들어오면 히트스톱과 잔여 슬로우아웃을 즉시 풀어 딜레이 없이 패링으로 전환한다. */
  releaseForParry(): boolean {
    const had = this.hitStopLeft > 0 || this.slowOutLeft > 0;
    if (!had) return false;
    this.hitStopLeft = 0;
    this.hitStopIsParry = false;
    this.slowOutLeft = 0;
    return true;
  }

  /** 히트스톱의 패링 표시만 지운다(쓰러짐 등) */
  clearParryStop(): void { this.hitStopIsParry = false; }

  /** 저스트 회피 슬로모션 */
  slowMotion(ms = JUST_DODGE.slowMs): void { this.slowMotionLeft = ms; }

  /** 저스트 회피 슬로모션의 지금 배율(1이면 보통 속도). HUD의 느린 화면 표시에 쓴다. */
  slowMotionScale(): number {
    return slowMotionScale(this.slowMotionLeft, JUST_DODGE.slowScale, JUST_DODGE.rampMs);
  }

  /** 히트스톱이 풀린 뒤 느리게 흐르는 여운 */
  slowOut(scale: number, durationMs: number): void {
    this.slowOutScale = scale;
    this.slowOutMs = durationMs;
    this.slowOutLeft = durationMs;
  }

  /**
   * 실제 시간 step(ms)만큼 흘린다. 이번 프레임의 게임 시간 배율을 돌려준다(0이면 멈춤).
   * 슬로우아웃은 히트스톱이 풀린 다음 프레임부터 줄어 여운을 남긴다.
   */
  advance(step: number): number {
    const wasHitStop = this.hitStopLeft > 0;
    const scale = gameTimeScale(this.hitStopLeft, this.slowMotionLeft, this.slowOutLeft, this.slowOutScale, this.slowOutMs);
    this.slowMotionLeft = Math.max(0, this.slowMotionLeft - step);
    this.hitStopLeft = Math.max(0, this.hitStopLeft - step);
    if (this.hitStopLeft === 0) this.hitStopIsParry = false;
    if (!wasHitStop) this.slowOutLeft = Math.max(0, this.slowOutLeft - step);
    return scale;
  }

  /** 카메라 줌 펀치. 더 강한 줌이 진행 중이면 약한 줌으로 덮어쓰지 않는다. */
  zoom(peak: number, inMs = BLOCK.zoomInMs, outMs = BLOCK.zoomOutMs): void {
    if (peak <= 1) return;
    if (this.zoomElapsed >= 0 && this.zoomPeak > 1 && peak < this.zoomPeak) return;
    this.zoomElapsed = 0;
    this.zoomPeak = peak;
    this.zoomInMs = inMs;
    this.zoomOutMs = outMs;
  }

  /** 시온 피격 시 카메라 역줌 펀치(peak < 1). 더 큰 변위의 줌이 진행 중이면 덮어쓰지 않는다. */
  hurtZoom(peak: number, inMs = HERO_HURT_FEEL.zoomInMs, outMs = HERO_HURT_FEEL.zoomOutMs): void {
    if (peak >= 1 || peak <= 0) return;
    if (this.zoomElapsed >= 0 && Math.abs(peak - 1) < Math.abs(this.zoomPeak - 1)) return;
    this.zoomElapsed = 0;
    this.zoomPeak = peak;
    this.zoomInMs = inMs;
    this.zoomOutMs = outMs;
  }

  /** 줌 펀치를 step(ms)만큼 흘리고 카메라에 줄 배율을 돌려준다. 진행 중인 줌이 없으면 undefined, 끝나면 1. */
  stepZoom(step: number): number | undefined {
    if (this.zoomElapsed < 0) return undefined;
    this.zoomElapsed += step;
    if (this.zoomElapsed >= this.zoomInMs + this.zoomOutMs) {
      this.clearZoom();
      return 1;
    }
    return this.zoomPeak < 1
      ? hurtZoom(this.zoomElapsed, this.zoomPeak, this.zoomInMs, this.zoomOutMs)
      : parryZoom(this.zoomElapsed, this.zoomPeak, this.zoomInMs, this.zoomOutMs);
  }

  clearZoom(): void {
    this.zoomElapsed = -1;
    this.zoomPeak = 1;
  }
}
