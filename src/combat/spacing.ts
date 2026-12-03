/**
 * 몸 간격: 공격하며 앞으로 내딛는 걸음(주인공의 공격 전진, 적의 추격·예비 동작 중 따라붙기·근접 전진 스텝)이
 * 상대의 몸과 겹치지 않도록, 상대 둘레의 바닥 타원 안으로는 더 파고들지 않게 걸음을 줄인다.
 *  - 이미 안에 있으면 빠져나가는 걸음은 막지 않는다(더 가까워지는 걸음만 줄인다).
 *  - 돌진(정예·보스·까마귀)은 상대를 치고 지나가는 기술이라 쓰지 않는다.
 * 몸이 겹치면 적의 조준이 위아래로 돌아 패링 방향이 틀어졌다(BLOCK.overlapGuard는 그래도 겹쳤을 때의 안전장치).
 * Phaser를 쓰지 않아 tools/spacing.test.mjs가 직접 검사한다.
 */

/** 상대 둘레에서 더 다가가지 않는 바닥 타원 반지름 (가로·세로 px) */
export const BODY_SPACING = { x: 62, y: 40 } as const;

interface Point { x: number; y: number }

/** 상대까지의 타원 거리 (1 미만이면 몸 간격 안) */
export function spacingNorm(dx: number, dy: number, spacing: { x: number; y: number } = BODY_SPACING): number {
  return Math.hypot(dx / spacing.x, dy / spacing.y);
}

/** from에서 (moveX, moveY)만큼 걸으면 상대의 몸 간격 안으로 더 파고드는지 */
export function stepIntoSpacing(from: Point, moveX: number, moveY: number, target: Point, spacing = BODY_SPACING): boolean {
  const after = spacingNorm(from.x + moveX - target.x, from.y + moveY - target.y, spacing);
  if (after >= 1) return false;
  return after < spacingNorm(from.x - target.x, from.y - target.y, spacing) - 1e-9;
}

/**
 * 걸음을 몸 간격에 닿는 데까지만 줄인 비율 (0~1). 파고들지 않으면 1.
 * 한 프레임의 걸음이 커도(느린 프레임) 상대를 뚫고 지나가지 않도록 선분과 타원의 첫 교점으로 자른다.
 * 이미 간격 안에 있으면 더 가까워지는 걸음은 0, 멀어지는 걸음은 그대로. 여러 상대면 가장 작은 비율.
 */
export function spacingStepScale(from: Point, moveX: number, moveY: number, targets: readonly Point[], spacing = BODY_SPACING): number {
  let scale = 1;
  for (const target of targets) {
    const px = (from.x - target.x) / spacing.x, py = (from.y - target.y) / spacing.y;
    const dx = moveX / spacing.x, dy = moveY / spacing.y;
    const a = dx * dx + dy * dy;
    if (a <= 1e-12) continue;
    const b = px * dx + py * dy, c = px * px + py * py - 1;
    if (c < 0) {
      // 이미 안: 더 가까워지는 걸음(b < 0)만 막는다.
      if (b < 0) scale = 0;
      continue;
    }
    const disc = b * b - a * c;
    if (b >= 0 || disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t < scale) scale = Math.max(0, t);
  }
  return scale;
}
