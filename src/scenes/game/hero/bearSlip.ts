import type { Enemy } from '../../../combat/Enemy';
import type { StaggerHitResult } from '../../../combat/stagger';
import type { CombatFeedback } from '../CombatFeedback';

/** 서리갈기 곰의 큰 돌진(도약 덮치기·수레 돌진)을 받아 내거나 흘렸을 때 더 깎이는 노란 게이지 */
const BEAR_SLIP_STAGGER = 2;

/** 곰이 얼음에 미끄러지거나 무거운 돌진이 빗나가 균형을 잃는다: 정밀 패링과 저스트 회피가 함께 쓴다. */
export function slipBear(enemy: Enemy, now: number, feedback: CombatFeedback): StaggerHitResult {
  const c = enemy.character;
  const slip = enemy.applyStaggerAmount(now, BEAR_SLIP_STAGGER);
  feedback.impacts.dust(c.x, c.y, 12, now, 130);
  if (enemy.kind === 'pillar-warden') {
    feedback.audio.playHeavyImpact(false);
    feedback.popupOver(enemy, 60, slip.broke ? '자세 붕괴!' : '균형 무너짐!', '#ffe0a0');
  } else {
    feedback.audio.playFrostCrack();
    feedback.popupOver(enemy, 60, slip.broke ? '자세 붕괴!' : '균형 무너짐!', '#9fe6ff');
  }
  return slip;
}
