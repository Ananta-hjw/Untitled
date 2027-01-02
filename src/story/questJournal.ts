import {
  QUESTS, completedSteps, isSubPaused, questSections, sectionRange,
  type QuestDef, type QuestId, type QuestProgress, type QuestState, type QuestStatus, type StepReward,
} from './quests.ts';
import { QUEST_JOURNAL, type JournalEntry } from './questJournalData.ts';

export { QUEST_JOURNAL, type JournalEntry };

/**
 * 퀘스트 창(ui/QuestJournal.ts)에 보여 줄 글.
 * - summary: 목록에 나오는 한 줄 요약.
 * - log: 지금까지 있었던 일을 대화에서 줄여 적은 것. log[0]은 받을 때, log[k]는 k번째 목표를 마쳤을 때다.
 *   그래서 길이는 목표 수(steps가 없으면 1) + 1이다. 아직 하지 않은 목표의 글은 보이지 않는다(미리 알려 주지 않게).
 * - outcome: 퀘스트를 끝냈을 때(보고까지 마친 뒤) 들은 이야기.
 * - sections: 작은 단락(QuestDef.sections)이 있는 큰 퀘스트만, 단락마다 끝낸 뒤 보여 줄 한 줄 요약.
 * Phaser를 쓰지 않아 tools/quest-journal.test.mjs가 직접 불러 검사한다.
 */

/** 퀘스트의 목표 수 (steps가 없으면 1) */
export function stepCount(def: QuestDef): number {
  return def.steps?.length ?? 1;
}

/** 지금까지 마친 목표 수. 목표를 다 채웠으면(보고 전·후 모두) 목표 수와 같다. */
export function stepsDone(def: QuestDef, progress: QuestProgress): number {
  if (progress.status !== 'active') return stepCount(def);
  return Math.min(stepCount(def) - 1, progress.step ?? 0);
}

/** 상세 화면에 보여 줄 지금까지의 이야기 (아직 하지 않은 목표의 글은 빼고) */
export function journalLog(def: QuestDef, progress: QuestProgress, entry: JournalEntry = QUEST_JOURNAL[def.id]): string[] {
  const lines = entry.log.slice(0, stepsDone(def, progress) + 1);
  return progress.status === 'done' ? [...lines, entry.outcome] : lines;
}

// ---------------------------------------------------------------- 큰 단락 · 작은 단락

/**
 * 1·2장의 메인 퀘스트를 일지에서 묶는 큰 단락. 퀘스트 데이터는 그대로 두고 일지에서만 묶는다:
 * 큰 단락을 누르면 그 안의 퀘스트가 작은 단락으로, 작은 단락을 누르면 상세가 나온다.
 * 3장부터는 퀘스트 하나가 큰 단락이고 그 안의 QuestDef.sections가 작은 단락이다(여기 넣지 않는다).
 */
export interface JournalArc {
  id: string;
  chapter: number;
  title: string;
  /** 큰 단락을 끝낸 뒤 목록에 보여 줄 한 줄 요약 */
  summary: string;
  quests: QuestId[];
}

export const JOURNAL_ARCS: JournalArc[] = [
  {
    id: 'ch1-training', chapter: 1, title: '마지막 수련',
    summary: '축제를 앞두고 루안 스승님에게 싸우는 법의 기본을 다시 익혔다.',
    quests: ['ruan-training', 'ruan-dodge', 'ruan-parry', 'ruan-field', 'eila-potion', 'vernel-resonance', 'ruan-forest'],
  },
  {
    id: 'ch1-festival', chapter: 1, title: '수확제 전날',
    summary: '수확제를 앞둔 마을의 일손을 돕고, 들판에 나타난 잿빛 나방의 흔적을 쫓았다.',
    quests: ['watch-report', 'festival-supplies', 'sia-knot', 'three-lanterns', 'harvest-help', 'evening-patrol', 'moth-trail', 'festival-eve'],
  },
  {
    id: 'ch1-raid', chapter: 1, title: '꺼져 가는 등불',
    summary: '수확제 밤 마을을 덮친 권속을 막아 냈지만, 시아는 돌아오지 않았다.',
    quests: ['village-raid', 'missing-sia', 'forest-voice', 'sealed-letter', 'first-sword'],
  },
  {
    id: 'ch2-departure', chapter: 2, title: '동쪽으로',
    summary: '시아의 흔적을 좇아 로웬을 떠나 동쪽 고갯길을 넘었다.',
    quests: ['fern-cart', 'farewell', 'mountain-pass', 'pass-shelter'],
  },
  {
    id: 'ch2-ferry', chapter: 2, title: '멈춘 나루',
    summary: '배가 멈춘 물안개 나루에서 밤마다 울리는 종소리와 사라진 사람들을 쫓았다.',
    quests: ['still-ferry', 'night-bell', 'missing-five', 'two-bells', 'that-night'],
  },
  {
    id: 'ch2-bell', chapter: 2, title: '종의 노래',
    summary: '마르타의 노래를 따라 사라진 종을 되찾고, 안개섬에 갇힌 사람들을 깨워 다시 배를 띄웠다.',
    quests: ['marta-song', 'missing-bronze', 'bell-tongue', 'mist-island', 'mist-weaver', 'rising-boat'],
  },
];

const ARC_OF = new Map<QuestId, JournalArc>(JOURNAL_ARCS.flatMap(arc => arc.quests.map(id => [id, arc] as const)));

/** 작은 단락 하나: 1·2장은 퀘스트 하나 전체, 3장부터는 큰 퀘스트의 단계 범위 */
export interface JournalSection {
  quest: QuestDef;
  progress: QuestProgress;
  /** questSections(quest)에서의 번호 */
  index: number;
  title: string;
  /** 이 단락의 단계 [처음, 끝) */
  range: readonly [number, number];
  /** 퀘스트 전체가 이 단락 하나인지 (1·2장, 서브) */
  whole: boolean;
  status: QuestStatus;
  /** 이 퀘스트의 일지 글 */
  entry: JournalEntry;
}

/** 큰 단락 하나 (목록의 한 줄) */
export interface JournalBlock {
  id: string;
  title: string;
  main: boolean;
  chapter?: number;
  /** 지금까지 시작한 작은 단락 (이야기 순서) */
  sections: JournalSection[];
  /** 작은 단락 전체 수 */
  total: number;
  status: QuestStatus;
  /** 큰 단락을 끝낸 뒤의 한 줄 요약 */
  summary: string;
  /** 작은 단락이 하나뿐(서브)이라 누르면 바로 상세를 연다 */
  direct: boolean;
}

function sectionStatus(quest: QuestDef, progress: QuestProgress, range: readonly [number, number]): QuestStatus {
  if (progress.status === 'done') return 'done';
  // 보고만 남았으면 마지막 단락은 아직 끝나지 않았다(보고할 차례)
  if (progress.status === 'ready' && range[1] === stepCount(quest)) return 'ready';
  return completedSteps(quest, progress) >= range[1] ? 'done' : 'active';
}

/** 이 퀘스트에서 지금까지 시작한 작은 단락들 */
export function questJournalSections(quest: QuestDef, progress: QuestProgress, entry: JournalEntry = QUEST_JOURNAL[quest.id]): JournalSection[] {
  const sections = questSections(quest);
  const whole = !quest.sections;
  const done = completedSteps(quest, progress);
  const result: JournalSection[] = [];
  sections.forEach((section, index) => {
    const range = sectionRange(quest, index);
    if (index > 0 && done < range[0]) return;
    result.push({ quest, progress, index, title: section.title, range, whole, status: sectionStatus(quest, progress, range), entry });
  });
  return result;
}

function blockStatus(sections: JournalSection[], finished: boolean): QuestStatus {
  if (finished) return 'done';
  return sections.some(s => s.status === 'ready') ? 'ready' : 'active';
}

/** 받은 퀘스트를 큰 단락으로 묶는다 (이야기 순서). 습격의 밤 동안 멈춘 서브 의뢰는 뺀다. */
export function journalBlocks(
  state: QuestState,
  quests: readonly QuestDef[] = QUESTS,
  arcs: readonly JournalArc[] = JOURNAL_ARCS,
  journal: Readonly<Record<string, JournalEntry>> = QUEST_JOURNAL,
): JournalBlock[] {
  const arcOf = arcs === JOURNAL_ARCS ? ARC_OF : new Map(arcs.flatMap(arc => arc.quests.map(id => [id, arc] as const)));
  const byId = new Map(quests.map(q => [q.id, q]));
  const blocks: JournalBlock[] = [];
  const seenArcs = new Set<string>();
  for (const quest of quests) {
    const progress = state[quest.id];
    if (!progress || (progress.status !== 'done' && isSubPaused(quest, state))) continue;
    const arc = arcOf.get(quest.id);
    if (arc) {
      if (seenArcs.has(arc.id)) continue;
      seenArcs.add(arc.id);
      const sections = arc.quests.flatMap(id => {
        const def = byId.get(id), p = state[id];
        return def && p ? questJournalSections(def, p, journal[id]) : [];
      });
      const last = arc.quests[arc.quests.length - 1]!;
      blocks.push({
        id: arc.id, title: arc.title, main: true, chapter: arc.chapter, sections, total: arc.quests.length,
        status: blockStatus(sections, state[last]?.status === 'done'), summary: arc.summary, direct: false,
      });
      continue;
    }
    const entry = journal[quest.id]!;
    const sections = questJournalSections(quest, progress, entry);
    blocks.push({
      id: quest.id, title: quest.title, main: !!quest.main, sections, total: questSections(quest).length,
      status: blockStatus(sections, progress.status === 'done'), summary: entry.summary,
      direct: !quest.sections,
    });
  }
  return blocks;
}

/** 진행 중 탭: 메인 먼저, 이야기 순서대로 */
export function activeBlocks(state: QuestState): JournalBlock[] {
  return journalBlocks(state).filter(b => b.status !== 'done').sort((a, b) => Number(b.main) - Number(a.main));
}

/** 완료 탭: 메인 먼저, 각자 최근(이야기 뒤쪽) 것부터 */
export function doneBlocks(state: QuestState): JournalBlock[] {
  return journalBlocks(state).filter(b => b.status === 'done').reverse().sort((a, b) => Number(b.main) - Number(a.main));
}

/** 큰 단락에서 지금 하고 있는 작은 단락 (끝난 큰 단락이면 마지막 것) */
export function currentSection(block: JournalBlock): JournalSection {
  return block.sections.find(s => s.status !== 'done') ?? block.sections[block.sections.length - 1]!;
}

/** 끝낸 작은 단락 수 */
export function sectionsDone(block: JournalBlock): number {
  return block.sections.filter(s => s.status === 'done').length;
}

/** 작은 단락을 끝낸 뒤 목록에 보여 줄 한 줄 요약 */
export function sectionSummary(section: JournalSection): string {
  const { entry } = section;
  return section.whole ? entry.summary : entry.sections?.[section.index] ?? entry.summary;
}

/**
 * 작은 단락의 지난 이야기. log[0]은 첫 단락, log[k](k번째 목표를 마침)는 그 목표가 든 단락에 속한다.
 * 아직 하지 않은 목표의 글은 빼고, 퀘스트를 끝냈으면 마지막 단락 끝에 outcome을 붙인다.
 */
export function sectionLog(section: JournalSection): string[] {
  const { quest, progress, range, entry } = section;
  const visible = stepsDone(quest, progress);
  const lines: string[] = [];
  for (let k = 0; k <= visible; k++) {
    const step = k === 0 ? 0 : k - 1;
    if (step >= range[0] && step < range[1] && entry.log[k]) lines.push(entry.log[k]!);
  }
  const last = range[1] === stepCount(quest);
  return progress.status === 'done' && last ? [...lines, entry.outcome] : lines;
}

/** 이 단락을 마치며 받는 중간 보상 (단계의 reward) */
export function sectionStepRewards(section: JournalSection): StepReward[] {
  const steps = section.quest.steps ?? [];
  return steps.slice(section.range[0], section.range[1]).flatMap(step => step.reward ? [step.reward] : []);
}

/** 이 단락 안의 단계 보상(중간 보상·물약 횟수 증가)과 실제 수령 여부(해당 단계 완료 즉시 지급) */
export function sectionStepRewardStates(section: JournalSection): Array<{
  reward?: StepReward;
  flaskCharges: number;
  claimed: boolean;
}> {
  const steps = section.quest.steps ?? [];
  const done = completedSteps(section.quest, section.progress);
  const [from, to] = section.range;
  const list: Array<{ reward?: StepReward; flaskCharges: number; claimed: boolean }> = [];
  for (let i = from; i < to; i++) {
    const step = steps[i];
    if (!step) continue;
    const flaskCharges = !section.whole ? (step.rewardFlaskCharges ?? 0) : 0;
    if (step.reward || flaskCharges) list.push({ reward: step.reward, flaskCharges, claimed: done > i });
  }
  return list;
}

/** 이 단락 안의 단계에 붙은 물약 병 최대 횟수 증가 합계 */
export function sectionFlaskCharges(section: JournalSection): number {
  const steps = section.quest.steps ?? [];
  const [from, to] = section.range;
  let total = 0;
  for (let i = from; i < to; i++) total += steps[i]?.rewardFlaskCharges ?? 0;
  return total;
}

/** 이 단락이 퀘스트의 마지막 단락이라 끝 보상(퀘스트의 reward*)을 함께 보여 주는지 */
export function sectionHasFinalReward(section: JournalSection): boolean {
  return section.range[1] === stepCount(section.quest);
}
