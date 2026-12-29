import { FESTIVAL_GAMES, gradeText, type FestivalGameId } from './festivalGames.ts';
import { ITEMS } from '../items/inventory.ts';
import { GEAR, SLOT_INFO } from '../items/equipment.ts';
import { currentObjective, type QuestDef, type QuestObjective, type QuestState } from './quests.ts';
import { REST_OFFER_TEXT, type Healer } from './talkOffers.ts';
import type { RestPointId } from './restPoints.ts';
import { REN_REMAINDER } from './chapterThree.ts';
import type { DepartureLeftover } from './departure.ts';
import type { CampfireChoice } from './campfireTalks.ts';

/**
 * 대화 뒤에 여는 확인 창의 글(9단계, docs/refactor-plan.md). `ui/StoryChoice.ts`의 `ChoicePrompt`와 같은 모양이다.
 * 장면은 고른 글로 창을 열기만 한다.
 */
export interface ChoicePrompt {
  readonly title?: string;
  readonly text: string;
  readonly yes: string;
  readonly no: string;
  readonly summary?: string;
  readonly hint?: string;
  /** 셋째 버튼의 글 (쉬는 곳의 마음속 수련) */
  readonly extra?: string;
  readonly presentation?: 'campfire';
}

const restSummary = (hp: number, maxHp: number, place: string): string =>
  `체력 회복  ·  ${hp} / ${maxHp} → ${maxHp} / ${maxHp}  ·  물약 병 가득\n다음 시작 위치  ·  ${place}`;

/** 쉬어 가기: 시온의 집 침대, 여관, 쉼터, 모닥불 */
export function restPrompt(point: RestPointId, hp: number, maxHp: number, campfire = false): ChoicePrompt {
  const prompt: ChoicePrompt = point === 'home' ? {
    title: '시온의 집에서 쉬어 가기',
    text: '익숙한 내 침대에서 잠시 쉬어 갈까?',
    summary: restSummary(hp, maxHp, '시온의 집'),
    hint: '휴식은 무료이며 퀘스트 진행과 시간대는 바뀌지 않습니다.',
    yes: '쉬어 가기', no: '돌아가기',
  } : (() => {
    const text = REST_OFFER_TEXT[point];
    return { title: text.title, text: text.text, summary: restSummary(hp, maxHp, text.place), hint: text.hint, yes: text.yes, no: '돌아가기' };
  })();
  // 모닥불 대화(story/campfireTalks.ts)가 기다리고 있으면 불꽃 표시와 한 줄 안내를 붙인다.
  if (!campfire) return prompt;
  return { ...prompt, yes: `${prompt.yes} ${CAMPFIRE_MARK}`, hint: `${CAMPFIRE_MARK} ${CAMPFIRE_HINT}\n${prompt.hint ?? ''}`.trimEnd() };
}

/** 쉬어 가기 버튼에 붙는 불꽃 표시와 안내 */
export const CAMPFIRE_MARK = '🔥';
export const CAMPFIRE_HINT = '잠들기 전에 나눌 이야기가 있습니다.';

/** 모닥불 대화 속 두 갈래 선택 */
export function campfireChoicePrompt(choice: CampfireChoice): ChoicePrompt {
  return { title: choice.title, text: choice.text, yes: choice.options[0].label, no: choice.options[1].label, presentation: 'campfire' };
}

/** 값 치르기(서브 7 약값, 3장 메인 2 렌의 지도) */
export function purchasePrompt(cost: number, purchase: NonNullable<QuestObjective['purchase']>, gold: number): ChoicePrompt {
  return {
    title: purchase.title, text: purchase.text,
    summary: `${purchase.what}  ·  ${cost}골드 (가진 골드 ${gold})`,
    yes: '사기', no: '그만두기',
  };
}

/** 서브 퀘스트 의뢰를 받을지: 첫 할 일과 보상 */
export function sideQuestPrompt(def: QuestDef, accepted: QuestState): ChoicePrompt {
  const first = currentObjective(def, accepted[def.id]);
  const steps = def.steps?.length ?? 1;
  const rewards = [
    `경험치 ${def.rewardXp}`,
    def.rewardGold ? `${def.rewardGold} G` : '',
    ...(def.rewardItems ?? []).map(i => `${ITEMS[i.id].name}${i.count > 1 ? ` ×${i.count}` : ''}`),
    ...(def.rewardGear ?? []).map(id => GEAR[id].name),
    ...(def.rewardPromote ?? []).map(p => `${SLOT_INFO[p.slot].name} ${p.targetRank}단계 승급`),
    ...(def.rewardEnhance ?? []).map(e => `${SLOT_INFO[e.slot].name} 무료 강화 +${e.levels}`),
    def.rewardFlask?.heal ? `한 모금 회복량 +${def.rewardFlask.heal} HP` : '',
    def.rewardFlask?.charges ? `물약 최대 사용 횟수 +${def.rewardFlask.charges}회` : '',
    def.rewardFlask?.refill ? '물약 병 채우기' : '',
  ].filter(Boolean);
  return {
    title: `서브 퀘스트 · ${def.title}`,
    text: '부탁을 들어줄까요?',
    summary: `할 일  ·  ${first.label}${steps > 1 ? ` (외 ${steps - 1}단계)` : ''}\n보상  ·  ${rewards.join(', ')}`,
    hint: '나중에 받으려면 다시 말을 걸면 됩니다.',
    yes: '수락', no: '나중에',
  };
}

/** 3장 메인 2: 렌이 깎아 준 나머지 지도값 */
export function renRemainderPrompt(gold: number): ChoicePrompt {
  return {
    title: '나머지 지도값',
    text: '렌은 수확제 이야기 하나로 지도값을 반으로 깎아 주었다.',
    summary: `깎아 준 ${REN_REMAINDER}골드도 마저 치를까?  ·  가진 골드 ${gold}`,
    yes: '마저 치르기', no: '고맙다고 하기',
  };
}

/** 4장 메인 2: 정체를 밝힌 라젠에게 3장의 렌에게 남긴 지도값을 치를지 (라젠 유대 "렌의 외상값") */
export function renDebtPrompt(gold: number): ChoicePrompt {
  return {
    title: '렌의 외상값',
    text: '버들목에서 렌이 깎아 준 지도값의 반이 아직 남아 있다.',
    summary: `남은 ${REN_REMAINDER}골드를 라젠에게 치를까?  ·  가진 골드 ${gold}`,
    yes: '치르기', no: '나중에',
  };
}

export const JOAN_BOAT_PROMPT: ChoicePrompt = {
  title: '조안의 배',
  text: '조안이 노를 쥐고 강 건너 동쪽 강변을 가리킨다.',
  summary: '동쪽 강변으로 건너간다',
  yes: '배 타기', no: '나중에',
};

/** 치료가 해 주는 것 (GameScene.healAtClinic: 체력·둔화·물약 병·약초 기운) */
const HEAL_SUMMARY = '체력 모두 회복 · 둔화 해제 · 물약 병 가득\n약초 기운: 처음 맞을 때까지 최대 체력 +10%';

export const EILA_HEAL_PROMPT: ChoicePrompt = {
  title: '에일라의 치료',
  text: '어디 다친 데는 없니? 잠깐 앉아 봐, 상처도 보고 물약 병도 채워 줄게.',
  summary: HEAL_SUMMARY,
  yes: '치료받기', no: '괜찮아요',
};

export const HERBALIST_HEAL_PROMPT: ChoicePrompt = {
  title: '약초 가게의 치료',
  text: '강바람에 몸이 많이 상했구먼. 따뜻한 약초 달인 물 한 잔 마시고 물약 병도 채워 가게.',
  summary: HEAL_SUMMARY,
  yes: '치료받기', no: '괜찮아요',
};

export const MAGDA_HEAL_PROMPT: ChoicePrompt = {
  title: '마그다의 치료',
  text: '어디 봐요. 언 데부터 녹이고, 베인 데는 싸매 줄 테니.',
  summary: HEAL_SUMMARY,
  yes: '치료받기', no: '괜찮아요',
};

export const ABBESS_HEAL_PROMPT: ChoicePrompt = {
  title: '치유원의 약초 치료',
  text: '미렐 손이 모자라도 약초와 붕대는 넉넉해요. 상처를 씻고 물약 병도 채워 가세요.',
  summary: HEAL_SUMMARY,
  yes: '치료받기', no: '괜찮아요',
};

export const GRABEN_MEDIC_HEAL_PROMPT: ChoicePrompt = {
  title: '기사단 의무실 치료',
  text: '고생 많으셨습니다. 잠깐 앉으시면 상처 소독하고 물약 병도 가득 채워 드리겠습니다.',
  summary: HEAL_SUMMARY,
  yes: '치료받기', no: '괜찮아요',
};

export const HEAL_PROMPTS: Readonly<Record<Healer, ChoicePrompt>> = {
  eila: EILA_HEAL_PROMPT, herbalist: HERBALIST_HEAL_PROMPT, magda: MAGDA_HEAL_PROMPT, abbess: ABBESS_HEAL_PROMPT, graben: GRABEN_MEDIC_HEAL_PROMPT,
};

/** 1장 축제 전야의 놀이: 규칙과 등급, 최고 기록을 보이고 시작할지 묻는다. */
export function festivalGamePrompt(id: FestivalGameId, best: number | undefined): ChoicePrompt {
  const { title, rules } = FESTIVAL_GAMES[id];
  return { title, text: gradeText(id, best), summary: rules, yes: '시작!', no: '나중에', hint: '몇 번이든 할 수 있고, 등급이 오르면 상금을 받습니다.' };
}

/** 도란과 메리나는 놀이판에서도 하던 일을 받아 준다. */
export const FESTIVAL_HOST_PICK = {
  hint: '축제 놀이를 하거나, 볼일을 볼 수 있어요.',
  shop: { 'gear-shop': '장비 손보기', 'item-shop': '물건 사고팔기' },
} as const;

export const KITE_PROMPT: ChoicePrompt = {
  title: '다시 나는 연',
  text: '핀이 얼레를 내밀며 강 위 하늘을 가리킨다.',
  summary: '줄 당기기 버튼을 누르고 있으면 당기고, 떼면 풀어요.\n바람이 불 때 당기면 연이 오르고, 줄이 너무 팽팽하면 떨어져요.\n45초 안에 끝까지 띄우면 성공이에요.',
  yes: '연 띄우기', no: '나중에',
};

/** 6장 「바람 쐬는 날」의 손수레 밀기 */
export const CART_RIDE_PROMPT: ChoicePrompt = {
  title: '손수레 밀기',
  text: '리네아가 담요를 덮고 일지를 무릎에 올린다.',
  summary: '누르고 있으면 밀고, 떼면 천천히 멈춰요.\n자갈길에서 빨리 밀면 수레가 흔들리고, 흔들림이 가득 차면 덜컹해요.\n실패는 없어요. 우물까지 천천히 가요.',
  yes: '밀기', no: '나중에',
};

/** 9장 「강과 고개를 넘어」의 강 건너기 */
export const RIVER_CROSSING_PROMPT: ChoicePrompt = {
  title: '조안의 배로 강 건너기',
  text: '조안이 노를 잡고, 리네아가 가운데 자리에 앉는다. 뱃머리에는 긴 장대가 놓여 있다.',
  summary: '위아래로 움직여 떠내려오는 것을 피해요.\n가까이 온 것은 장대로 밀어낼 수 있어요 (화면 오른쪽을 누르거나 공격 키).\n부딪히면 흔들릴 뿐 실패는 없어요.',
  yes: '건너기', no: '나중에',
};

/** 8장 서브 「두 번째 벼림」: 풀무 밟기 */
export const FORGE_BELLOWS_PROMPT: ChoicePrompt = {
  title: '풀무 밟기',
  text: '도란이 집게로 따뜻한 심을 화덕에 넣는다.',
  summary: '누르고 있으면 불이 세지고, 떼면 사그라들어요.\n도란이 부르는 빛깔에 불빛을 맞추고 있으면 칼이 벼려져요.\n불을 꺼뜨리면 처음부터예요. 몇 번이고 다시 할 수 있어요.',
  yes: '밟기', no: '나중에',
};

/** 4장: 고갯길 결투에서 진 뒤 야영지의 브람이 청하는 재대결 */
export const BRAM_REMATCH_PROMPT: ChoicePrompt = {
  title: '브람과 겨루기',
  text: '그날은 내가 먼저 칼을 뽑았지. 제대로 한번 겨뤄 볼 테냐?',
  summary: '한쪽 체력이 20%가 되면 끝나는 겨루기 · 쓰러지지 않는다\n이기면 브람이 무언가를 건넬지도 모른다',
  yes: '겨루기', no: '나중에',
};

/** 6장 서브 「돌아온 제자의 검」: 루안과의 친선 대련 */
export const RUAN_DUEL_PROMPT: ChoicePrompt = {
  title: '루안과 겨루기',
  text: '날 없는 쇠칼로 한 번. 정면으로만 오면 전부 흘려보내겠다.',
  summary: '한쪽 체력이 20%가 되면 끝나는 겨루기 · 쓰러지지 않는다\n루안이 휘두를 때나 거둔 뒤, 끝까지 패링한 뒤가 틈이다 · 일섬은 흘리지 못한다',
  yes: '겨루기', no: '나중에',
};

/** 떠나기 전 확인 (4장 서리 수레 단계 0, story/departure.ts): 고르기 창의 제목·안내와 항목 이름 */
export interface DeparturePrompt {
  readonly title: string;
  readonly hint: string;
  readonly go: string;
  readonly sword: string;
  readonly duel: string;
}

const LEFTOVER_NAME: Readonly<Record<DepartureLeftover, string>> = {
  'wooden-sword': '「목검 하나」(브람)',
  'scattered-names': '「흩어진 이름」(헛간 처마 밑의 오르사)',
  crest: '브람과의 재대결(나중에 야영지에서도 가능)',
};

export function departurePrompt(left: readonly DepartureLeftover[]): DeparturePrompt {
  const onlyCrest = left.length === 1 && left[0] === 'crest';
  return {
    title: '행렬이 떠나기 전에',
    hint: onlyCrest
      ? `지금 해 두고 떠날 수 있어요: ${LEFTOVER_NAME.crest}`
      : `떠나면 다시 할 수 없어요: ${left.map(id => LEFTOVER_NAME[id]).join(' · ')}`,
    go: '그래도 떠난다',
    sword: '피오의 목검 일 맡기',
    duel: '브람과 다시 겨루기',
  };
}
