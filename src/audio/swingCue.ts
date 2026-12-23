/** 칼 휘두르는 음원에서 바람이 가장 강해지는 지점 (1·2·3타) */
const SWING_PEAK_MS = [75, 115, 49];

/** 바람 소리의 가장 센 곳이 타격 자세(strikeAt)에 들리도록, 음원을 먼저 재생할 시각 */
export function swingCueAt(stage: number, strikeAt: number): number {
  return Math.max(8, strikeAt - SWING_PEAK_MS[stage]);
}
