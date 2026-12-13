import { canStartQuest, type QuestState } from './quests.ts';
import { frostCartStep } from './frostCart.ts';

/**
 * 4장 메인 3 「서리 수레」 단계 0: 재너미 역참의 브람에게 "가자"고 하면 행렬이 눈보라 고개로 떠나고,
 * 그 뒤로는 역참의 서브 둘(`closesAt`)과 결투에서 놓친 표식(재대결은 야영지·역참에서만)을 다시 얻을 수 없다.
 * 떠나기 전에 그중 남은 것을 알려 묻는다 (story/talkPlan.ts의 `confirm-departure`).
 *
 * 받아 둔 서브는 묻지 않는다: 끝날 때까지 브람이 `waitWhile`로 출발을 미룬다.
 */
export type DepartureLeftover = 'wooden-sword' | 'scattered-names' | 'crest';

/** `rematch`: 첫 결투에서 지고 표식을 아직 받지 못해 재대결을 청할 수 있다 (combat/bramDuel.ts의 rematchOffered) */
export function departureLeftovers(state: QuestState, rematch: boolean): DepartureLeftover[] {
  if (frostCartStep(state) !== 0) return [];
  const left: DepartureLeftover[] = [];
  if (canStartQuest('wooden-sword', state)) left.push('wooden-sword');
  if (canStartQuest('scattered-names', state)) left.push('scattered-names');
  if (rematch) left.push('crest');
  return left;
}
