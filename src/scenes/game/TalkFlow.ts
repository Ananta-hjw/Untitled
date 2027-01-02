import type { StageChoice } from '../../world/stages/MapStage';
import type { MapId } from '../../world/maps.ts';
import type { NpcId } from '../../world/npcs.ts';
import type { SkillId } from '../../entities/skills.ts';
import type { DialogueLine } from '../../story/dialogues.ts';
import type { InspectSpot, QuestDef, QuestState, TalkResult } from '../../story/quests.ts';
import type { RestPointId } from '../../story/restPoints.ts';
import type { CampfireLine, CampfireScript, CampfireTalkId } from '../../story/campfireTalks.ts';
import type { TalkOffer } from '../../story/talkOffers.ts';
import type { TalkScene } from '../../story/talkScenes.ts';
import { talkPlan, type TalkConversation, type TalkStep, type TalkTarget } from '../../story/talkPlan.ts';
import { QUESTS } from '../../story/quests.ts';
import { FESTIVAL_GAMES, type FestivalGameId } from '../../story/festivalGames.ts';
import { MIND_PICK, mindTrainingOpen } from '../../story/mindTraining.ts';
import { PIE_GUESS_TEXT, PIE_SUSPECTS, pieHideLines, type PieSuspect } from '../../story/pumpkinPie.ts';
import type { DepartureLeftover } from '../../story/departure.ts';
import {
  HEAL_PROMPTS, JOAN_BOAT_PROMPT, FESTIVAL_HOST_PICK, festivalGamePrompt, BRAM_REMATCH_PROMPT, RUAN_DUEL_PROMPT, CART_RIDE_PROMPT, FORGE_BELLOWS_PROMPT, RIVER_CROSSING_PROMPT, KITE_PROMPT, departurePrompt, purchasePrompt, renDebtPrompt, renRemainderPrompt, restPrompt, sideQuestPrompt, campfireChoicePrompt, type ChoicePrompt,
} from '../../story/choicePrompts.ts';
import { REN_REMAINDER, renFarewellLines, type RenDebt } from '../../story/chapterThree.ts';
import { renDebtLaterLines, renDebtPaidLines, renDebtSettledLines, renDebtShortLines } from '../../story/chapterFour.ts';

/**
 * 대화 흐름(9단계, docs/refactor-plan.md): `story/talkPlan.ts`가 고른 계획을 차례로 한다.
 * 확인 창을 열고, 대화 상자를 열고, 닫히면 단계(`TalkStep`)를 하나씩 한다. Phaser는 모르고, 장면의 일은 좁은 `TalkHost`로 빌린다.
 */

/** 말을 건 사람: 줄마다 몸짓을 바꾸고, 대화가 끝나면 원래 몸짓으로 돌아온다 */
export interface TalkPerson {
  readonly currentStoryAction?: string;
  setStoryAction(action?: string): void;
  readonly def: { readonly id: string; readonly storyAction?: string };
}

/** 맵 연출에 넘기는 대화 하나 (`world/stages/MapStage.ts`의 `StageTalk`와 같은 모양) */
export interface FlowTalk<P> {
  readonly npc: NpcId;
  readonly person: P | undefined;
  readonly result: TalkResult | undefined;
}

export interface TalkHost<T extends TalkTarget, P extends TalkPerson> {
  readonly quests: QuestState;
  readonly map: MapId;
  readonly gold: number;
  readonly hp: number;
  readonly maxHp: number;
  /** 안개를 잣는 자가 깨어 있다 / 시아의 환영이 서 있다 */
  readonly weaverAwake: boolean;
  readonly apparition: boolean;
  /** 4장: 야영지의 브람이 재대결을 청한다 */
  readonly bramRematch: boolean;
  /** 3장에서 렌에게 남긴 지도값을 치렀는지 (REN_DEBT_KEY, 값이 없으면 undefined) */
  readonly renDebt: RenDebt | undefined;
  /** 1장 「사라지는 호박파이」에서 짐작한 범인과, 짐작을 남기기 */
  readonly pieGuess: PieSuspect | undefined;
  guessPieThief(suspect: PieSuspect): void;
  /** 확인 창이 열려 있다 */
  readonly choosing: boolean;
  /** 확인 창(`prompt`가 없으면 축제 전야). extra는 `prompt.extra`의 셋째 버튼을 눌렀을 때 */
  choose(yes: () => void, prompt?: ChoicePrompt, no?: () => void, extra?: () => void): void;
  /** 루안의 마음속 수련을 배웠는지(쉬는 곳에서도 할 수 있다)와, 도전 고르기 */
  readonly knowsMindTraining: boolean;
  openMindTraining(): void;
  /** 고르기 창(최대 여섯, 취소하면 아무것도 하지 않는다) */
  pick(options: readonly { label: string; onPick: () => void }[], title: string, hint: string, art?: string): void;
  callout(text: string): void;
  clearAttackInput(): void;
  clearHoldInputs(): void;
  /** 대화를 넘기려고 누른 공격·구르기·물약·공명 입력을 비운다 */
  clearAfterTalk(): void;
  ringBell(target: T): void;
  showApparition(target: T, lines: readonly DialogueLine[]): void;
  rest(point: RestPointId): void;
  /** 이 쉼터에서 잠들기 전에 나눌 모닥불 대화 (없으면 undefined, story/campfireTalks.ts가 고른다) */
  campfire(point: RestPointId): { readonly id: CampfireTalkId; readonly script: CampfireScript } | undefined;
  openCampfire(point: RestPointId, id: CampfireTalkId): void;
  campfireLine(line: CampfireLine): void;
  campfireChoice(): void;
  /** 모닥불 대화를 다 봤다 (고른 대답과 함께 남긴다) */
  campfireSeen(id: CampfireTalkId, answer?: string): void;
  healAtClinic(): void;
  inspect(target: T, spot: InspectSpot, lines: readonly DialogueLine[], cue?: (line?: number) => void): void;
  /** 이 자리에서 맵 연출이 놀이나 연출을 직접 시작했으면 true (world/stages/MapStage.ts의 playAt) */
  stagePlay?(spotId: string): boolean;
  /** 이 자리에서 맵 연출이 여는 고르기 창 (world/stages/MapStage.ts의 choice, 없으면 undefined) */
  stageChoice?(spotId: string): StageChoice | undefined;
  /** 말 걸기 준비(사람을 세우고 주인공을 멈추고 버튼을 숨긴다). 말을 건 사람을 돌려준다. */
  prepareTalk(target: T): P | undefined;
  dialoguePoses(talk: FlowTalk<P>): readonly (string | undefined)[] | undefined;
  dialogueCue?(talk: FlowTalk<P>): ((line?: number) => void) | undefined;
  showLines(lines: readonly DialogueLine[], onClose: () => void, onLine?: (index: number) => void): void;
  /** 지금 물약 한 모금의 회복량 (완료 보상·단계 보상 알림이 비교한다) */
  flaskHeal(): number;
  /** 퀘스트 상태를 바꾸고 단계 보상을 준 뒤, 값을 치르고, 머리 위 표시를 맞춘다 */
  commit(state: QuestState, cost: number | undefined, deferShade: boolean): void;
  stageTalked(talk: FlowTalk<P>): void;
  learnSkill(skill: SkillId): void;
  /** 단계 보상 물약 병: 커지면 알림 창을 띄우고 닫은 뒤 `then`, 아니면 바로 `then` */
  stepFlask(oldHeal: number, then?: () => void): void;
  playScene(scene: TalkScene): void;
  /** 퀘스트 완료 보상. 강화 카드를 띄웠으면 닫힌 뒤, 아니면 곧바로 next를 부른다(남은 단계). */
  rewards(def: QuestDef, oldHeal: number, next: () => void): void;
  acceptSide(def: QuestDef, state: QuestState): void;
  pay(cost: number): void;
  /** 렌의 작별: 기록을 남기고 작별 줄을 보인 뒤 렌이 떠난다 */
  renFarewell(debt: RenDebt, lines: readonly DialogueLine[]): void;
  openShop(offer: Extract<TalkOffer, { kind: 'item-shop' | 'fern-shop' | 'white-spring-shop' | 'gear-shop' }>): void;
  boardJoanBoat(): void;
  startKite(): void;
  /** 1장 축제 놀이의 최고 점수(없으면 undefined)와 시작 */
  festivalBest(id: FestivalGameId): number | undefined;
  startFestivalGame(id: FestivalGameId): void;
  /** 6장 「바람 쐬는 날」의 손수레 밀기 */
  startCartRide(): void;
  /** 8장 「두 번째 벼림」의 풀무 밟기 */
  startForgeBellows(): void;
  /** 9장 강 건너기를 시작한다 */
  startRiverCrossing(): void;
  /** 4장: 겨루기를 골랐다 (기록을 남기면 야영지의 결투가 시작된다) */
  startBramRematch(): void;
  /** 6장: 루안과의 친선 대련을 건다 */
  startRuanDuel(): void;
  /** 4장 메인 2: 렌의 외상값을 라젠에게 치렀다 (REN_DEBT_KEY에 'paid'를 남긴다) */
  settleRenDebt(): void;
  /** 1장의 때가 바뀌었다 */
  phase(festival: boolean, morning: boolean): void;
}

export class TalkFlow<T extends TalkTarget, P extends TalkPerson> {
  private readonly host: TalkHost<T, P>;

  constructor(host: TalkHost<T, P>) {
    this.host = host;
  }

  /** 말을 건 자리 하나. `confirmed`는 확인 창에서 '예'를 골라 다시 부른 것. */
  open(target: T, confirmed = false): void {
    const host = this.host;
    if (host.choosing) return;
    if (host.stagePlay?.(target.id)) return;
    const choice = host.stageChoice?.(target.id);
    if (choice) { this.openStageChoice(target, choice); return; }
    const plan = talkPlan(target, host.quests, {
      map: host.map, gold: host.gold, confirmed, weaverAwake: host.weaverAwake, apparition: host.apparition,
      bramRematch: host.bramRematch, renDebt: host.renDebt, pieGuess: host.pieGuess,
    });
    switch (plan.kind) {
      case 'confirm-festival':
        host.clearAttackInput();
        host.choose(() => this.open(target, true));
        return;
      case 'ring-bell': host.ringBell(target); return;
      case 'apparition': host.showApparition(target, plan.lines); return;
      case 'rest-spot': {
        const point = plan.point;
        host.clearHoldInputs();
        if (!plan.canRest) host.callout('지금은 쉴 때가 아니야');
        else this.offerRest(point);
        return;
      }
      case 'clinic-bed':
        host.clearAttackInput();
        host.healAtClinic();
        return;
      case 'pie-guess':
        host.clearHoldInputs();
        host.pick(PIE_SUSPECTS.map(({ id, label }) => ({ label, onPick: () => {
          host.guessPieThief(id);
          host.inspect(target, plan.spot, pieHideLines(id));
        } })), PIE_GUESS_TEXT.title, PIE_GUESS_TEXT.hint);
        return;
      case 'inspect': host.inspect(target, plan.spot, plan.lines); return;
      case 'purchase':
        host.prepareTalk(target);
        host.choose(() => this.open(target, true), purchasePrompt(plan.cost, plan.purchase, host.gold));
        return;
      case 'confirm-departure':
        host.prepareTalk(target);
        this.confirmDeparture(target, plan.left);
        return;
      case 'talk': this.converse(target, plan);
    }
  }

  /** 자리 없이 고르기 창만 연다 (대사 뒤에 이어 묻는 길드 단원의 이야기) */
  ask(choice: StageChoice): void { this.openStageChoice(undefined, choice); }

  /** 맵 연출의 고르기 창: 고르면 대사를 보이고, 퀘스트에 적을 일이면 살펴보기로 남긴다. */
  private openStageChoice(target: T | undefined, choice: StageChoice): void {
    const host = this.host;
    host.clearHoldInputs();
    host.pick(choice.options.map(option => ({ label: option.label, onPick: () => {
      const result = option.choose();
      if ('next' in result) { this.openStageChoice(target, result.next); return; }
      const { lines, records, cue } = result;
      if (records && target) host.inspect(target, records, lines, cue);
      else host.showLines(lines, () => {
        cue?.();
        host.clearAfterTalk();
      }, cue);
    } })), choice.title, choice.hint, choice.art);
  }

  /**
   * 4장: 행렬이 떠나기 전, 놓칠 서브·표식이 남았으면 묻는다(story/departure.ts).
   * 피오의 목검 일 맡기(브람만 의뢰하므로 여기서 받는다), 브람과 다시 겨루기, 그래도 떠나기 중에서 고르고, 취소하면 남은 일을 하러 간다.
   */
  private confirmDeparture(target: T, left: readonly DepartureLeftover[]): void {
    const host = this.host;
    const prompt = departurePrompt(left);
    const options: { label: string; onPick: () => void }[] = [];
    const sword = QUESTS.find(q => q.id === 'wooden-sword');
    if (left.includes('wooden-sword') && sword) {
      options.push({ label: prompt.sword, onPick: () => host.showLines(sword.offer, () => {
        host.acceptSide(sword, { ...host.quests, [sword.id]: { status: 'active', count: 0 } });
        host.clearAfterTalk();
      }) });
    }
    if (left.includes('crest')) options.push({ label: prompt.duel, onPick: () => host.startBramRematch() });
    // 떠나기는 맨 끝: 고르기 창의 Enter는 첫 항목을 고르므로, 남은 일이 있으면 Enter로 떠나 버리지 않게 한다.
    options.push({ label: prompt.go, onPick: () => this.open(target, true) });
    host.pick(options, prompt.title, prompt.hint);
  }

  /** 사람·표지판과의 대화: 줄을 보이고(줄마다 몸짓), 닫히면 단계를 차례로 한다. */
  private converse(target: T, plan: TalkConversation): void {
    const host = this.host;
    const person = host.prepareTalk(target);
    if (plan.short) host.callout(plan.short);
    // 대사 줄마다 바뀌는 몸짓(시아의 매듭, 종지기, 사라진 다섯의 증인)은 그 맵의 연출이 정한다.
    const talk: FlowTalk<P> | undefined = plan.npc ? { npc: plan.npc, person, result: plan.result } : undefined;
    const poses = talk ? host.dialoguePoses(talk) : undefined;
    const cue = talk && host.dialogueCue?.(talk);
    const previousPose = person?.currentStoryAction;
    host.showLines(plan.lines, () => {
      if (poses) person?.setStoryAction(previousPose);
      cue?.();
      if (person?.def.id === 'fishing-elder') person.setStoryAction(person.def.storyAction);
      this.run(target, plan.after, talk, host.flaskHeal());
    }, poses || cue ? index => {
      if (poses) person?.setStoryAction(poses[Math.min(index, poses.length - 1)]);
      cue?.(index);
    } : undefined);
  }

  /** 대화 상자가 닫힌 뒤 단계를 차례로 한다. */
  private run(target: T, steps: readonly TalkStep[], talk: FlowTalk<P> | undefined, oldHeal: number): void {
    const host = this.host;
    for (const [index, step] of steps.entries()) {
      switch (step.kind) {
        case 'side-offer':
          // 서브 퀘스트는 의뢰를 다 들은 뒤 받을지 고른다. '나중에'면 받지 않은 채 평소 대화처럼 이어 간다.
          host.choose(() => {
            host.acceptSide(step.def, step.state);
            if (step.def.id === 'second-forging') this.openOffer({ kind: 'forge-bellows' });
          }, sideQuestPrompt(step.def, step.state),
            () => this.run(target, step.later, talk, oldHeal));
          return;
        case 'commit': host.commit(step.state, step.cost, step.deferShade); break;
        case 'stage-talked': if (talk) host.stageTalked(talk); break;
        case 'learn-skill': host.learnSkill(step.skill); break;
        case 'step-flask': {
          const morning = step.morning;
          host.stepFlask(oldHeal, morning ? () => host.playScene(morning) : undefined);
          break;
        }
        case 'scene': host.playScene(step.scene); break;
        case 'callout': host.callout(step.text); break;
        // 보상이 강화 카드(물약)를 띄우면 카드를 닫은 뒤에 남은 단계(완료 장면의 장면 전환 등)를 잇는다.
        case 'rewards': host.rewards(step.def, oldHeal, () => this.run(target, steps.slice(index + 1), talk, oldHeal)); return;
        case 'ren-remainder': this.offerRenRemainder(); break;
        case 'talk-again': this.open(target); break;
        case 'offer': this.openOffer(step.offer); break;
        case 'clear-input': host.clearAfterTalk(); break;
        case 'phase': host.phase(step.festival, step.morning); break;
      }
    }
  }

  /** 대화 뒤에 이어서 여는 것(story/talkOffers.ts가 고른다) */
  private openOffer(offer: TalkOffer): void {
    const host = this.host;
    switch (offer.kind) {
      case 'item-shop': case 'fern-shop': case 'white-spring-shop': case 'gear-shop': host.openShop(offer); return;
      case 'joan-boat': host.choose(() => host.boardJoanBoat(), JOAN_BOAT_PROMPT); return;
      case 'heal': host.choose(() => host.healAtClinic(), HEAL_PROMPTS[offer.healer]); return;
      case 'kite': host.choose(() => host.startKite(), KITE_PROMPT); return;
      case 'cart-ride': host.choose(() => host.startCartRide(), CART_RIDE_PROMPT); return;
      case 'river-crossing': host.choose(() => host.startRiverCrossing(), RIVER_CROSSING_PROMPT); return;
      case 'forge-bellows': host.choose(() => host.startForgeBellows(), FORGE_BELLOWS_PROMPT); return;
      case 'festival-game': this.offerFestivalGame(offer); return;
      case 'bram-rematch': host.choose(() => host.startBramRematch(), BRAM_REMATCH_PROMPT); return;
      case 'ruan-duel': host.choose(() => host.startRuanDuel(), RUAN_DUEL_PROMPT); return;
      case 'ren-debt': this.offerRenDebt(); return;
      case 'mind-training': host.openMindTraining(); return;
      case 'rest': {
        const point = offer.point;
        if (point === 'home') return;
        this.offerRest(point);
      }
    }
  }

  /** 축제 놀이: 규칙을 보이고 묻는다. 도란과 메리나는 그 앞에서 놀이와 가게 중에 고른다. */
  private offerFestivalGame({ game, shop }: Extract<TalkOffer, { kind: 'festival-game' }>): void {
    const host = this.host;
    const ask = () => host.choose(() => host.startFestivalGame(game), festivalGamePrompt(game, host.festivalBest(game)));
    if (!shop) { ask(); return; }
    host.pick([
      { label: FESTIVAL_GAMES[game].title, onPick: ask },
      { label: FESTIVAL_HOST_PICK.shop[shop.kind], onPick: () => host.openShop(shop) },
    ], '축제 놀이', FESTIVAL_HOST_PICK.hint);
  }

  /** 쉬어 가기를 묻는다. 모닥불 대화가 기다리고 있으면 불꽃 표시를 달고, 고르면 대화부터 나눈 뒤 잠든다. */
  private offerRest(point: RestPointId): void {
    const host = this.host;
    const talk = host.campfire(point), training = host.knowsMindTraining && mindTrainingOpen(host.quests);
    host.choose(() => {
      if (talk) this.campfireTalk(point, talk.id, talk.script);
      else host.rest(point);
    }, { ...restPrompt(point, host.hp, host.maxHp, !!talk), ...(training ? { extra: MIND_PICK.title } : {}) },
    undefined, () => host.openMindTraining());
  }

  /** 모닥불 대화: 앞줄 → (두 갈래 선택 → 고른 갈래) → 뒷줄, 다 보면 기록을 남기고 쉬기로 넘어간다. */
  private campfireTalk(point: RestPointId, id: CampfireTalkId, script: CampfireScript): void {
    const host = this.host;
    host.openCampfire(point, id);
    const show = (lines: readonly CampfireLine[], next: () => void) => {
      host.showLines(lines, next, index => host.campfireLine(lines[index]!));
    };
    const finish = (answer?: string) => {
      host.campfireSeen(id, answer);
      host.rest(point);
    };
    const tail = (answer?: string) => {
      if (script.tail?.length) show(script.tail, () => finish(answer));
      else finish(answer);
    };
    show(script.lines, () => {
      const choice = script.choice;
      if (!choice) { tail(); return; }
      host.campfireChoice();
      const [first, second] = choice.options;
      host.choose(() => show(first.lines, () => tail(first.answer)), campfireChoicePrompt(choice),
        () => show(second.lines, () => tail(second.answer)));
    });
  }

  /**
   * 4장 메인 2: 정체를 밝힌 라젠에게 렌의 외상값(3장에서 남긴 지도값의 반)을 치를지 묻는다.
   * 이미 치렀으면 라젠이 그 일을 기억한다고만 하고, 골드가 모자라면 묻지 않는다.
   */
  private offerRenDebt(): void {
    const host = this.host;
    const done = () => host.clearAfterTalk();
    if (host.renDebt === 'paid') { host.showLines(renDebtPaidLines(), done); return; }
    if (host.gold < REN_REMAINDER) { host.showLines(renDebtShortLines(), done); return; }
    host.choose(() => {
      host.pay(REN_REMAINDER);
      host.settleRenDebt();
      host.showLines(renDebtSettledLines(), done);
    }, renDebtPrompt(host.gold), () => host.showLines(renDebtLaterLines(), done));
  }

  /**
   * 3장 메인 2: 지도를 산 뒤, 수확제 이야기로 깎아 준 반값도 마저 치를지 묻는다(라젠 유대 "렌의 외상값"의 시작).
   * 골드가 모자라면 묻지 않고 고맙다고만 한다.
   */
  private offerRenRemainder(): void {
    const host = this.host;
    const finish = (debt: RenDebt, canPay = true) => host.renFarewell(debt, renFarewellLines(debt, canPay));
    if (host.gold < REN_REMAINDER) {
      finish('owed', false);
      return;
    }
    host.choose(() => {
      host.pay(REN_REMAINDER);
      finish('paid');
    }, renRemainderPrompt(host.gold), () => finish('owed'));
  }
}
