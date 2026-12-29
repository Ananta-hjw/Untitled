import { feastReady } from './festivalGames.ts';
import type { MapId } from '../world/maps.ts';
import type { NpcId } from '../world/npcs.ts';
import type { SkillId } from '../entities/skills.ts';
import { DIALOGUES, type DialogueId, type DialogueLine } from './dialogues.ts';
import { QUESTS, currentObjective, talkTo, type InspectSpot, type QuestDef, type QuestObjective, type QuestState, type TalkResult } from './quests.ts';
import { INSPECTION_LINES, chapterCanTalk, chapterDialogue, chapterPhase, villageSignDialogue } from './chapterOne.ts';
import { CHAPTER_TWO_INSPECTIONS, chapterTwoDialogue } from './chapterTwo.ts';
import { gateVisitorLines } from './chapterThirteen.ts';
import { WEARER_QUEST } from './chapterThirteenSteps.ts';
import { razenGreeting } from './chapterFourteen.ts';
import { GUEST_QUEST } from './chapterFourteenSteps.ts';
import { eastBankTrailDialogue, type RenDebt } from './chapterThree.ts';
import { REST_SPOTS, canRest } from './restPoints.ts';
import type { RestPointId } from './restPoints.ts';
import { talkOffer, type OfferFlags, type TalkOffer } from './talkOffers.ts';
import { departureLeftovers, type DepartureLeftover } from './departure.ts';
import { FROST_CART_QUEST } from './frostCart.ts';
import { PIE_SPOTS, PUMPKIN_PIE_QUEST, pieRevealLines, type PieSuspect } from './pumpkinPie.ts';
import { completionScenes, stepMorningScene, talkStepScenes, type TalkScene } from './talkScenes.ts';

/**
 * 대화 하나를 "무엇을 할지"로 바꾼다(9단계, docs/refactor-plan.md).
 * 대화 상자를 열기 전에 무엇을 하는지(`TalkPlan`)와, 닫힌 뒤 차례로 할 일(`TalkStep[]`)을 돌려준다.
 * 규칙은 새로 만들지 않는다. 흩어져 있던 판단(`talkTo`, `talkOffer`, `talkStepScenes`, `completionScenes` …)을 한 줄로 엮기만 한다.
 * 장면은 이 계획을 그대로 실행한다.
 */

/** 안개섬 사당 종과 시아의 환영 자리 id (`story/fogApparition.ts`의 자리가 쓴다) */
export const SHRINE_BELL_ID = 'fog-shrine-bell';
export const SIA_APPARITION_ID = 'fog-sia-apparition';

/** 값 치르기 창의 글을 단계가 따로 정하지 않았을 때(서브 7 "약값") */
export const DEFAULT_PURCHASE: NonNullable<QuestObjective['purchase']> = { title: '약 사기', text: '기침에 듣는 약초 한 봉과 고약을 산다.', what: '약값' };

/** 말을 건 자리에서 계획이 보는 것 */
export interface TalkTarget {
  readonly id: string;
  readonly dialogue?: string;
}

export interface TalkContext {
  readonly map: MapId;
  readonly gold: number;
  /** 확인 창(축제 전야, 값 치르기, 떠나기 전 확인)에서 '예'를 골라 다시 부른 대화 */
  readonly confirmed?: boolean;
  /** 안개를 잣는 자가 깨어 있다(사당 종을 울릴 수 있다) */
  readonly weaverAwake?: boolean;
  /** 시아의 환영이 서 있다 */
  readonly apparition?: boolean;
  /** 4장: 야영지의 브람이 재대결을 청한다 */
  readonly bramRematch?: boolean;
  /** 3장에서 렌에게 남긴 지도값 (story/chapterThree.ts의 REN_DEBT_KEY) */
  readonly renDebt?: RenDebt;
  /** 1장 「사라지는 호박파이」에서 짐작한 범인 */
  readonly pieGuess?: PieSuspect;
}

/** 대화 상자가 닫힌 뒤 차례로 할 일 */
export type TalkStep =
  /** 서브 퀘스트 의뢰를 받을지 묻는다. 여기서 목록이 끝난다. '나중에'를 고르면 `later`를 한다. */
  | { readonly kind: 'side-offer'; readonly def: QuestDef; readonly state: QuestState; readonly later: readonly TalkStep[] }
  /** 퀘스트 상태를 바꾸고 단계 보상을 준다. `cost`가 있으면 그만큼 골드를 낸다. */
  | { readonly kind: 'commit'; readonly state: QuestState; readonly cost?: number; readonly deferShade: boolean }
  /** 맵 연출에 대화가 끝났다고 알린다(사람 옮기기). */
  | { readonly kind: 'stage-talked' }
  | { readonly kind: 'learn-skill'; readonly skill: SkillId }
  /** 단계 보상으로 물약 병이 커지면 알림 창을 띄우고, 닫은 뒤 `morning`을 한다. */
  | { readonly kind: 'step-flask'; readonly morning?: TalkScene }
  | { readonly kind: 'scene'; readonly scene: TalkScene }
  | { readonly kind: 'callout'; readonly text: string }
  /** 완료 보상: 경험치, 골드·물건·장비·승급·강화, 기술, 물약 병 */
  | { readonly kind: 'rewards'; readonly def: QuestDef }
  /** 3장 메인 2: 지도를 산 뒤 나머지 지도값을 치를지 묻는다. */
  | { readonly kind: 'ren-remainder' }
  /** 같은 사람에게 바로 다시 말을 건다(렌의 지도값 이야기 → 값 치르기). */
  | { readonly kind: 'talk-again' }
  | { readonly kind: 'offer'; readonly offer: TalkOffer }
  /** 대화를 넘기려고 누른 키가 닫힌 뒤 공격·구르기로 이어지지 않게 비운다. */
  | { readonly kind: 'clear-input' }
  /** 1장의 때가 바뀌었다: 잔치가 열리면(`festival`) 수확제 연출을 남기고 광장으로, 습격이 끝나면(`morning`) 아침으로. */
  | { readonly kind: 'phase'; readonly festival: boolean; readonly morning: boolean };

export interface TalkConversation {
  readonly kind: 'talk';
  /** 사람이면 그 id */
  readonly npc?: NpcId;
  /** 퀘스트가 한 말(없으면 평소 대화) */
  readonly result?: TalkResult;
  readonly lines: readonly DialogueLine[];
  /** 값이 모자라 단계를 넘기지 못했을 때 먼저 띄우는 알림 */
  readonly short?: string;
  readonly after: readonly TalkStep[];
}

export type TalkPlan =
  /** 축제 전야: 로제타에게 잔치를 열지 먼저 묻는다(예를 고르면 `confirmed`로 다시) */
  | { readonly kind: 'confirm-festival' }
  | { readonly kind: 'ring-bell' }
  | { readonly kind: 'apparition'; readonly lines: readonly DialogueLine[] }
  /** 사람 없이 쉬는 자리(시온의 집 침대, 하얀 샘 갈림길 쉼터) */
  | { readonly kind: 'rest-spot'; readonly point: RestPointId; readonly canRest: boolean }
  | { readonly kind: 'clinic-bed' }
  | { readonly kind: 'inspect'; readonly spot: InspectSpot; readonly lines: readonly DialogueLine[] }
  /** 1장 「사라지는 호박파이」: 통 뒤에 숨기 전에 범인을 짐작한다 */
  | { readonly kind: 'pie-guess'; readonly spot: InspectSpot }
  /** 값을 치를지 묻는다(예를 고르면 `confirmed`로 다시) */
  | { readonly kind: 'purchase'; readonly cost: number; readonly purchase: NonNullable<QuestObjective['purchase']> }
  /** 4장: 행렬이 떠나면 놓치는 서브·표식이 남았다. 떠날지 묻는다(떠나면 `confirmed`로 다시) */
  | { readonly kind: 'confirm-departure'; readonly left: readonly DepartureLeftover[] }
  | TalkConversation;

const dialogueLines = (id: string | undefined): readonly DialogueLine[] =>
  id && id in DIALOGUES ? DIALOGUES[id as DialogueId] : [];

/** 이 대화로 퀘스트가 넘어간 뒤 밤 그늘을 늦게 칠지(곧 연출·아침으로 넘어가 그늘이 바뀐다) */
function defersShade(result: TalkResult, before: QuestState): boolean {
  return result.stepDone?.cutscene === 'night-bell'
    || result.completed?.id === 'night-bell'
    || result.completed?.id === 'two-bells' || !!result.stepDone?.morning
    || (chapterPhase(before) === 'raid' && chapterPhase(result.state) === 'aftermath');
}

/** 대화 뒤 그 사람에게 이어지는 일(렌의 값 치르기, 상점·쉬기·치료 …). `result`가 없으면 평소 대화. */
export function afterTalkSteps(target: TalkTarget, quests: QuestState, map: MapId, result: TalkResult | undefined, flags: OfferFlags = {}): TalkStep[] {
  if (target.id === 'npc-ren' && result?.progressed?.id === 'river-end-promise' && result.stepDone) {
    return [result.stepDone.cost ? { kind: 'ren-remainder' } : { kind: 'talk-again' }];
  }
  const offer = talkOffer(target.id, map, quests, result, flags);
  return offer ? [{ kind: 'offer', offer }] : [];
}

/** 대화 상자가 닫힌 뒤 할 일. `quests`는 대화 전 상태. */
export function talkSteps(target: TalkTarget, npc: NpcId | undefined, result: TalkResult | undefined, cost: number | undefined,
  quests: QuestState, map: MapId, flags: OfferFlags = {}): TalkStep[] {
  // 서브 퀘스트는 의뢰를 다 들은 뒤 받을지 고른다. '나중에'면 받지 않은 채 평소 대화처럼 이어 간다.
  if (result?.accepted && !result.accepted.main) {
    return [{ kind: 'side-offer', def: result.accepted, state: result.state, later: afterTalkSteps(target, quests, map, undefined, flags) }];
  }
  const steps: TalkStep[] = [];
  const after = result?.state ?? quests;
  if (result) steps.push({ kind: 'commit', state: result.state, ...(cost ? { cost } : {}), deferShade: defersShade(result, quests) });
  if (npc) steps.push({ kind: 'stage-talked' });
  const step = result?.stepDone;
  if (step?.rewardSkill) steps.push({ kind: 'learn-skill', skill: step.rewardSkill });
  const morning = stepMorningScene(result);
  if (step?.rewardFlaskCharges) steps.push({ kind: 'step-flask', ...(morning ? { morning } : {}) });
  else if (morning) steps.push({ kind: 'scene', scene: morning });
  for (const scene of talkStepScenes(result, after, map)) steps.push({ kind: 'scene', scene });
  if (result?.completed) {
    steps.push({ kind: 'callout', text: `퀘스트 완료: ${result.completed.title}${result.next ? ` → ${result.next.title}` : ''}` });
    steps.push({ kind: 'rewards', def: result.completed });
    for (const scene of completionScenes(result.completed, result.next)) steps.push({ kind: 'scene', scene });
  } else if (result?.accepted) {
    steps.push({ kind: 'callout', text: `새 퀘스트: ${result.accepted.title}` });
  } else if (result?.progressed) {
    const p = after[result.progressed.id]!;
    steps.push({ kind: 'callout', text: `${result.progressed.title}: ${p.status === 'ready' ? '보고하러 가기' : currentObjective(result.progressed, p, after).label}` });
  }
  steps.push(...afterTalkSteps(target, after, map, result, flags));
  steps.push({ kind: 'clear-input' });
  const before = chapterPhase(quests), next = chapterPhase(after);
  if (before !== next) steps.push({ kind: 'phase', festival: next === 'raid', morning: before === 'raid' && next === 'aftermath' });
  return steps;
}

/** 로제타와 이야기하는 단계가 있는 첫날 의뢰 */
const ROSETTA_DAY_SUBS = ['teon-lunch', PUMPKIN_PIE_QUEST] as const;

function talksToRosetta(id: typeof ROSETTA_DAY_SUBS[number], quests: QuestState): boolean {
  return quests[id]?.status === 'active' && currentObjective(QUESTS.find(q => q.id === id)!, quests[id], quests).npc === 'rosetta';
}

/** 말을 건 자리 하나의 계획 */
export function talkPlan(target: TalkTarget, quests: QuestState, context: TalkContext): TalkPlan {
  const rosettaFestival = target.id === 'npc-rosetta' && feastReady(quests);
  // 축제 전야 중 로제타에게 볼일이 남은 첫날 의뢰(도시락, 호박파이)가 있으면 묻지 않고 그 이야기부터 한다.
  const pendingSub = rosettaFestival ? ROSETTA_DAY_SUBS.find(id => talksToRosetta(id, quests)) : undefined;
  if (!context.confirmed && !pendingSub && rosettaFestival) return { kind: 'confirm-festival' };
  if (target.id === SHRINE_BELL_ID && context.weaverAwake) return { kind: 'ring-bell' };
  if (target.id === SIA_APPARITION_ID && context.apparition) return { kind: 'apparition', lines: DIALOGUES['fog-sia-illusion'] };
  const restSpot = REST_SPOTS[target.id];
  if (restSpot) return { kind: 'rest-spot', point: restSpot, canRest: canRest(quests) };
  // 치유소 침대(로웬)와 약방 침대(재너미 역참): id가 heal-로 시작하는 자리 (world/interactionButton.ts의 치료받기)
  if (target.id.startsWith('heal-')) return { kind: 'clinic-bed' };
  if (target.id === PIE_SPOTS['pie-barrel'].id && !context.confirmed) return { kind: 'pie-guess', spot: 'pie-barrel' };
  if (target.id.startsWith('story-')) {
    return { kind: 'inspect', spot: target.id.slice('story-'.length) as InspectSpot,
      lines: INSPECTION_LINES[target.id] ?? CHAPTER_TWO_INSPECTIONS[target.id] ?? [] };
  }
  // 마을 사람이면 퀘스트 대화를 먼저 본다.
  const npc = target.id.startsWith('npc-') ? target.id.slice(4) as NpcId : undefined;
  let result = npc && chapterCanTalk(npc, quests) ? talkTo(npc, quests, context.map) : undefined;
  if (pendingSub) {
    const sub = talkTo('rosetta', { [pendingSub]: quests[pendingSub] });
    if (sub) result = { ...sub, state: { ...quests, [pendingSub]: sub.state[pendingSub] } };
  }
  // 4장 서리 수레: 브람과 출발하면 역참의 서브와 재대결을 놓친다. 남은 게 있으면 먼저 묻는다.
  if (!context.confirmed && npc === 'bram' && result?.progressed?.id === FROST_CART_QUEST) {
    const left = departureLeftovers(quests, !!context.bramRematch);
    if (left.length) return { kind: 'confirm-departure', left };
  }
  // 서브 7 "약값", 3장 메인 2 렌의 지도: 사려면 골드를 낸다. 모자라면 단계가 넘어가지 않고 평소 대사를 한다.
  const cost = result?.stepDone?.cost;
  let short: string | undefined;
  if (cost) {
    const purchase = result?.stepDone?.purchase ?? DEFAULT_PURCHASE;
    if (context.gold < cost) {
      short = `골드가 모자란다 (${purchase.what} ${cost}골드)`;
      result = undefined;
    } else if (!context.confirmed) {
      return { kind: 'purchase', cost, purchase };
    }
  }
  const signLines = target.id === 'village-sign' ? villageSignDialogue(quests)
    : target.id === 'east-bank-trail' ? eastBankTrailDialogue(quests) : undefined;
  const lines = result?.stepDone?.npc === 'hooded-figure' ? pieRevealLines(context.pieGuess)
    : result?.lines.length ? result.completed?.id === WEARER_QUEST
      ? [...result.lines.slice(0, result.completed.done.length), ...gateVisitorLines(context.renDebt), ...result.lines.slice(result.completed.done.length)]
      : result.progressed?.id === GUEST_QUEST && npc === 'razen' && (quests[GUEST_QUEST]?.step ?? 0) === 0 ? [...razenGreeting(context.renDebt), ...result.lines] : result.lines
    : signLines ?? ((npc && (chapterTwoDialogue(npc, quests) ?? chapterDialogue(npc, quests))) || dialogueLines(target.dialogue));
  return {
    kind: 'talk', ...(npc ? { npc } : {}), ...(result ? { result } : {}), lines, ...(short ? { short } : {}),
    after: talkSteps(target, npc, result, result ? cost : undefined, quests, context.map, { bramRematch: context.bramRematch, renDebt: context.renDebt }),
  };
}
