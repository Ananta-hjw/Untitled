import type { Facing } from '../../../entities/heroFrames';
import type { SaveStorage } from '../../../entities/saveData';
import type { QuestState } from '../../../story/quests';
import {
  GUIDE_SAVE_KEY, activeLesson, fightGuideToShow, lessonToShow, parseSeenLessons, practiceRange, rangeHintToShow, serializeSeenLessons,
  type FightGuideId, type GuideButton, type GuideId,
} from '../../../story/tutorial.ts';
import type { GuideCard } from '../../../ui/GuideCard';
import type { RangeGuide } from '../../../ui/RangeGuide';

/** 물약 수련을 시작할 때 체력이 가득이면 이만큼으로 줄인다 (에일라가 상처를 봐 주는 장면) */
const PRACTICE_HP_RATIO = 0.7;

/** 반짝일 수 있는 버튼 */
export interface GuidedButton {
  readonly visible: boolean;
  readonly center: { readonly x: number; readonly y: number };
  readonly size: number;
}

export interface CombatGuideHost {
  readonly quests: QuestState;
  readonly storage: Pick<SaveStorage, 'getItem' | 'setItem'> | undefined;
  readonly card: GuideCard | undefined;
  readonly range: RangeGuide | undefined;
  readonly hero: { x: number; y: number; hp: number; maxHp: number; alive: boolean } | undefined;
  /** 다른 창이나 연출, 맵 이동이 없어 안내를 띄우거나 버튼을 반짝여도 되는지 */
  readonly quiet: boolean;
  /** 다른 창이 열려 있는지 */
  readonly menuOpen: boolean;
  readonly look: Facing;
  /** 휘두르는 중이면 그 방향 */
  readonly swinging: Facing | undefined;
  readonly blocking: boolean;
  readonly flaskEmpty: boolean;
  button(id: GuideButton): GuidedButton | undefined;
  refillFlask(): void;
  refreshHud(): void;
  fillResonance(): void;
  /** 누르고 있던 입력을 비운다 */
  clearInput(): void;
  /** 안내를 닫고 게임으로 돌아간다 */
  resume(): void;
}

/**
 * 초반 전투 가이드를 때맞춰 보여 준다: 안내 창과 땅 위의 범위 그림을 한 번씩 띄우고, 연습하는 동안 버튼을 반짝인다.
 * 무엇을 언제 보여 줄지는 순수한 story/tutorial.ts가 정한다. 본 안내는 기기에 적어 다시 띄우지 않는다.
 */
export class CombatGuide {
  private seen: Set<GuideId>;
  /** 연습할 수 있는 상태로 한 번 맞춰 준 수련 */
  private readonly prepared = new Set<GuideId>();
  private readonly host: CombatGuideHost;

  constructor(host: CombatGuideHost) {
    this.host = host;
    this.seen = this.loadSeen();
  }

  /** 저장을 밖에서 바꾼 뒤 본 안내를 다시 읽는다 (화면 테스트) */
  reload(): void {
    this.seen = this.loadSeen();
  }

  /** 수련이 막 시작됐고 본 적 없는 안내가 있으면 띄운다. 띄웠으면 true (게임이 멈춘다) */
  showIfNew(): boolean {
    const { quests, card, range, hero, quiet, look, resume } = this.host;
    if (!card || !hero?.alive || !quiet) return false;
    this.prepare();
    const lesson = lessonToShow(quests, this.seen);
    if (lesson) {
      this.begin(lesson.id);
      card.open(lesson, resume);
      return true;
    }
    // 공격 수련은 안내 창 없이, 막기 수련은 안내 창 뒤에 범위를 땅 위에 그려 보여 준다.
    const hint = rangeHintToShow(quests, this.seen);
    if (!hint || !range) return false;
    this.begin(hint.id);
    range.open(hint, hero.x, hero.y, look, resume);
    return true;
  }

  /** 특별한 싸움이 시작되기 직전, 본 적 없는 안내 창을 한 번 띄운다. 띄웠으면 true */
  showFight(id: FightGuideId): boolean {
    const { card, menuOpen, resume } = this.host;
    if (!card || menuOpen) return false;
    const guide = fightGuideToShow(id, this.seen);
    if (!guide) return false;
    this.begin(id);
    card.open(guide, resume);
    return true;
  }

  /** 연습 중인 기술의 버튼을 반짝이고, 칼이 닿거나 막을 수 있는 범위를 땅 위에 그린다. */
  highlight(clock: number): void {
    const { quests, card, range, hero, quiet, look, swinging, blocking } = this.host;
    const lesson = hero && quiet ? activeLesson(quests) : undefined;
    const practice = hero?.alive && quiet ? practiceRange(quests) : undefined;
    // 이야기 중에 배우고 따로 연습 단계가 없는 기술(차지 패링)은 반짝이지 않는다. 공격 수련은 안내 창이 없어도 반짝인다.
    const pulsing = lesson && lesson.pulse !== false ? lesson.button : !lesson && practice === 'attack' ? 'attack' : undefined;
    const button = pulsing && this.host.button(pulsing);
    card?.highlight(button?.visible ? { ...button.center, radius: button.size } : undefined, clock);
    if (!range || !hero) return;
    const active = (practice === 'attack' && !!swinging) || (practice === 'parry' && blocking);
    range.practice(practice, hero.x, hero.y, swinging ?? look, active ? 1 : 0);
  }

  /** 안내를 이미 본 뒤 앱을 다시 켰더라도, 물약과 공명을 바로 연습할 수 있는 상태로 맞춘다. */
  prepare(): void {
    const { quests, hero, flaskEmpty, refillFlask, refreshHud, fillResonance } = this.host;
    const id = activeLesson(quests)?.id;
    if (!hero?.alive || !id || this.prepared.has(id)) return;
    this.prepared.add(id);
    if (id === 'potion') {
      if (flaskEmpty) refillFlask();
      if (hero.hp >= hero.maxHp) {
        hero.hp = Math.max(1, Math.round(hero.maxHp * PRACTICE_HP_RATIO));
        refreshHud();
      }
    }
    if (id === 'resonance') fillResonance();
  }

  private begin(id: GuideId): void {
    const { storage, clearInput } = this.host;
    this.seen.add(id);
    try { storage?.setItem(GUIDE_SAVE_KEY, serializeSeenLessons(this.seen)); } catch { /* 저장소가 막히면 다음에 다시 본다 */ }
    clearInput();
  }

  private loadSeen(): Set<GuideId> {
    try { return parseSeenLessons(this.host.storage?.getItem(GUIDE_SAVE_KEY) ?? null); } catch { return new Set(); }
  }
}
