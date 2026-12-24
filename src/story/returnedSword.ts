// 6장 서브 「돌아온 제자의 검」: 루안과의 1:1 친선 대련 (docs/story-part2.md 제6장 서브).
// Phaser를 쓰지 않는다(tools/returned-sword.test.mjs). 싸움 규칙은 combat/ruanDuel.ts, 진행은 scenes/game/encounters/RuanDuel.ts.
import type { DuelOutcome } from '../combat/bramDuel.ts';
import type { MapId, Point } from '../world/maps.ts';
import { questStep, hero, say, scene } from './chapterSixParts.ts';
import { litNight } from './litNight.ts';
import type { DialogueLine } from './dialogues.ts';
import type { OpeningStep } from './opening.ts';
import type { QuestState } from './quests.ts';

export const RETURNED_SWORD_QUEST = 'returned-sword';
/** 이 단계에서 루안에게 말을 걸면 대련을 시작할지 묻는다 */
export const RUAN_DUEL_STEP = 1;

/** 루안이 수련장에서 대련을 기다리는지 (짐승이 내려오는 밤에는 겨루지 않는다) */
export const ruanDuelReady = (state: QuestState, map: MapId): boolean =>
  map === 'village' && questStep(state, RETURNED_SWORD_QUEST) === RUAN_DUEL_STEP && !litNight(state);

const ruan = (text: string): DialogueLine => say('ruan', '루안', text);

/** 대련이 끝난 자리의 짧은 대본. 지면 언제든 다시 걸 수 있다. */
export function ruanDuelEndSteps(outcome: DuelOutcome, ruanAt: Point, home: Point): OpeningStep[] {
  return [
    { type: 'place', id: 'ruan', at: ruanAt },
    { type: 'face', id: 'ruan' },
    { type: 'caption', text: '칼끝이 멈췄다', ms: 1200 },
    { type: 'wait', ms: 500 },
    { type: 'say', lines: outcome === 'won' ? [
      scene('로웬 수련장', '루안의 수련검이 손을 떠나 흙바닥을 두 번 구른다.'),
      ruan('…허.'),
      ruan('마지막 칼을 기다렸구나. 서두르지 않고.'),
      hero('스승님이 늘 반 박자 늦게 치시잖아요. 칼끝부터 내리시고.'),
      ruan('그걸 보고 있었단 말이지. 삼 년을 가르쳐도 모르는 놈이 태반인데.'),
    ] : [
      scene('로웬 수련장', '루안의 수련검이 시온의 어깨 앞에서 딱 멈춘다.'),
      ruan('급하다. 정면으로 오는 칼은 전부 흘려보낼 수 있다고 했을 텐데.'),
      ruan('내가 휘두를 때를 봐라. 다 받아 내고 나면 틈은 저절로 생긴다.'),
      hero('…한 번 더 부탁드려요.'),
      ruan('숨부터 골라라. 나는 어디 안 간다.'),
    ] },
    { type: 'npc', id: 'ruan', path: [{ x: home.x, y: home.y }], wait: true },
  ];
}

/** 이 서브가 도는 동안의 루안·도란의 평소 말 */
export function returnedSwordDialogue(person: string, state: QuestState): DialogueLine[] | undefined {
  const step = questStep(state, RETURNED_SWORD_QUEST);
  if (person === 'ruan' && step === RUAN_DUEL_STEP) {
    return [litNight(state) ? ruan('대련은 오늘 밤이 지나고 하자.') : ruan('날 없는 칼이라고 얕보지 마라. 맞으면 아프다.')];
  }
  if (person === 'doran' && step === RUAN_DUEL_STEP) {
    return [say('doran', '도란', '날은 없어도 쇠는 쇠다. 영감 다리 쪽은 치지 마라. 뭐, 닿지도 않겠지만.')];
  }
  return undefined;
}

/** 손목끈을 받은 뒤 루안의 평소 말. 그 뒤의 이야기(불 켜진 밤, 유적)에서 새로 할 말이 생기면 그쪽이 먼저다. */
export function mentorCordDialogue(person: string, state: QuestState): DialogueLine[] | undefined {
  if (person !== 'ruan' || questStep(state, RETURNED_SWORD_QUEST) !== Infinity || litNight(state)) return undefined;
  return [ruan('손목끈은 풀지 마라. 칼을 놓칠 것 같을 때 한 번은 붙잡아 줄 거다.')];
}
