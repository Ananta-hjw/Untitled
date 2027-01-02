import Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import { currentObjective, reportTo, trackedQuests, type QuestState } from '../story/quests';
import { NPCS } from '../world/npcs';
import { CHAPTER_TWO_CAST, FOG_INNKEEPER, SUPPORTING_CAST } from '../world/chapterTwoNpcs';
import { CHAPTER_END_NOTE, FERN, FISHING_ELDER } from '../story/chapterTwo';
import { CHAPTER_THREE_CAST } from '../story/chapterThree';
import { CHAPTER_FOUR_CAST } from '../story/chapterFour';
import { CHAPTER_FIVE_CAST } from '../story/chapterFive';
import { CHAPTER_TEN_FOLK } from '../story/chapterTen';
import { CHAPTER_ELEVEN_FOLK } from '../story/chapterEleven';
import { CHAPTER_TWELVE_FOLK } from '../story/chapterTwelve';
import { CHAPTER_THIRTEEN_FOLK } from '../story/chapterThirteen';
import { CHAPTER_FOURTEEN_FOLK } from '../story/chapterFourteen';
import { chapterSixteenDone } from '../story/chapterSixteenSteps';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
// 보고할 사람의 이름: 1장 마을 사람, 2장 인물(페른, 도르, 나루 사람들), 3장 인물(버들목 사람들), 4장 인물(브람과 행렬)
const NAMES: Record<string, string> = Object.fromEntries([...NPCS, FERN, FISHING_ELDER, ...CHAPTER_TWO_CAST, FOG_INNKEEPER, ...SUPPORTING_CAST, ...CHAPTER_THREE_CAST, ...CHAPTER_FOUR_CAST, ...CHAPTER_FIVE_CAST, ...CHAPTER_TEN_FOLK, ...CHAPTER_ELEVEN_FOLK, ...CHAPTER_TWELVE_FOLK, ...CHAPTER_THIRTEEN_FOLK, ...CHAPTER_FOURTEEN_FOLK].map((n) => [n.id, n.name]));
/** 퀘스트에 나오는 사람의 이름 (퀘스트 창도 쓴다) */
export function npcName(id: string): string { return NAMES[id] ?? id; }
/** 한 번에 보여 주는 퀘스트 수 (화면을 가리지 않게) */
const MAX_LINES = 3;

/**
 * 미니맵 아래의 퀘스트 목록. 진행 중이면 "제목 3/5", 목표를 채웠으면 "누구에게 보고"를 보여 준다.
 * 퀘스트 상태가 바뀔 때만 글을 다시 쓴다. 누르면 퀘스트 창(ui/QuestJournal.ts)이 열린다.
 * 진행 중인 퀘스트가 없어도 머리글은 남아, 완료한 퀘스트를 볼 수 있다.
 */
export class QuestTracker {
  private readonly text: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, onTap: () => void) {
    this.text = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#f5ead2', align: 'right',
      stroke: '#1a1008', strokeThickness: 4, lineSpacing: 6,
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(DEPTH_UI + 5).setResolution(2)
      .setInteractive({ useHandCursor: true }).on('pointerup', onTap);
  }

  refresh(state: QuestState): void {
    const tracked = trackedQuests(state);
    // 마지막 장을 마치고 진행할 메인 퀘스트가 없으면, 이야기가 끝난 것이 아니라 다음 장이 준비 중임을 알린다.
    const chapterEnd = chapterSixteenDone(state) && !tracked.some(t => t.quest.main);
    const lines = tracked.slice(0, chapterEnd ? MAX_LINES - 1 : MAX_LINES).map(({ quest, progress }) => {
      const tag = quest.main ? '◆ ' : '◇ ';
      if (progress.status === 'ready') return `${tag}${quest.title} · ${npcName(reportTo(quest))}에게 보고`;
      const objective = currentObjective(quest, progress, state);
      return `${tag}${quest.title} · ${objective.label} ${progress.count}/${objective.need}`;
    });
    this.text.setText(['퀘스트 ▸', ...(chapterEnd ? [CHAPTER_END_NOTE] : []), ...lines]);
  }

  setVisible(visible: boolean): void {
    this.text.setVisible(visible);
  }

  layout(right: number, top: number): void {
    this.text.setPosition(right, top);
  }
}
