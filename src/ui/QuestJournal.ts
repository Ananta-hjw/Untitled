import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { currentObjective, reportTo, type QuestState } from '../story/quests';
import {
  activeBlocks, currentSection, doneBlocks, sectionFlaskCharges, sectionHasFinalReward, sectionLog, sectionStepRewardStates,
  sectionSummary, sectionsDone, stepsDone, type JournalBlock, type JournalSection,
} from '../story/questJournal';
import { GEAR, SLOT_INFO } from '../items/equipment';
import { ITEMS } from '../items/inventory';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';
import { npcName } from './QuestTracker';

const ROWS_PER_PAGE = 4;
const TOP = 32;
const HEIGHT = 656;
const DEPTH = DEPTH_UI + 40;
const FOOTER = TOP + 607;
const FOOTER_LINE = FOOTER - 37;

type Tab = 'active' | 'done';

interface Row {
  bg: Phaser.GameObjects.Rectangle;
  badge: Phaser.GameObjects.Text;
  title: Phaser.GameObjects.Text;
  summary: Phaser.GameObjects.Text;
  state: Phaser.GameObjects.Text;
  arrow: Phaser.GameObjects.Text;
  block?: JournalBlock;
  section?: JournalSection;
}

/**
 * 퀘스트 창: 목록(큰 단락) → 작은 단락 → 상세의 세 단계. 큰 단락은 1·2장에서는 메인 퀘스트 몇 개의 묶음
 * (story/questJournal.ts JOURNAL_ARCS), 3장부터는 큰 퀘스트 하나이고, 서브처럼 단락이 하나뿐이면 바로 상세를 연다.
 * 열려 있는 동안 게임은 멈춘다.
 */
export class QuestJournal {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly subHeading: Phaser.GameObjects.Text;
  private readonly activeTab: Phaser.GameObjects.Text;
  private readonly doneTab: Phaser.GameObjects.Text;
  private readonly prevButton: Phaser.GameObjects.Text;
  private readonly nextButton: Phaser.GameObjects.Text;
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly empty: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  private readonly backButton: Phaser.GameObjects.Text;
  private readonly rows: Row[] = [];
  private readonly detailBadge: Phaser.GameObjects.Text;
  private readonly detailTitle: Phaser.GameObjects.Text;
  private readonly detailPeople: Phaser.GameObjects.Text;
  private readonly objectiveLabel: Phaser.GameObjects.Text;
  private readonly detailNow: Phaser.GameObjects.Text;
  private readonly storyLabel: Phaser.GameObjects.Text;
  private readonly detailLog: Phaser.GameObjects.Text;
  private readonly detailReward: Phaser.GameObjects.Text;
  private readonly tabPage: Record<Tab, number> = { active: 0, done: 0 };
  private open = false;
  private tab: Tab = 'active';
  private active: JournalBlock[] = [];
  private quests: QuestState = {};
  private done: JournalBlock[] = [];
  /** 작은 단락 목록을 보고 있는 큰 단락 */
  private block?: JournalBlock;
  private blockPage = 0;
  private detail?: JournalSection;
  private logPages: string[][] = [];
  private logPage = 0;
  private width = 0;
  private swipeStart?: { id: number; x: number; y: number };
  private nextWheelAt = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly onClose: () => void) {
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x0b0806, .76)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this.heading = this.text('퀘스트', 32, MENU_COLOR.ink, true).setOrigin(0, .5);
    this.subHeading = this.text('', 19, MENU_COLOR.muted).setOrigin(0, .5);
    this.activeTab = this.button('진행 중', () => this.switchTab('active'));
    this.doneTab = this.button('완료', () => this.switchTab('done'));
    this.prevButton = this.button('이전', () => this.turnPage(-1));
    this.nextButton = this.button('다음', () => this.turnPage(1));
    this.pageLabel = this.text('', 17, MENU_COLOR.muted).setOrigin(.5);
    this.empty = this.text('', 23, MENU_COLOR.muted).setOrigin(.5);
    this.closeButton = this.button('닫기', () => this.close());
    this.backButton = this.button('뒤로', () => this.back());
    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const row: Row = {
        bg: scene.add.rectangle(0, 0, 10, 10, 0xffffff, .001).setOrigin(0).setScrollFactor(0).setDepth(DEPTH + 2)
          .setInteractive({ useHandCursor: true }),
        badge: this.text('', 16, MENU_COLOR.gold, true).setOrigin(.5),
        title: this.text('', 24, MENU_COLOR.ink, true).setOrigin(0, .5),
        state: this.text('', 16, MENU_COLOR.muted, true).setOrigin(1, .5),
        summary: this.text('', 20, MENU_COLOR.muted).setLineSpacing(2),
        arrow: this.text('›', 28, MENU_COLOR.gold).setOrigin(.5),
      };
      row.bg.on('pointerup', (pointer?: Phaser.Input.Pointer) => {
        if (!this.open || this.detail || (pointer && this.dragged(pointer))) return;
        if (row.section) this.showDetail(row.section);
        else if (row.block) this.showBlock(row.block);
      });
      this.rows.push(row);
    }
    this.detailBadge = this.text('', 16, MENU_COLOR.gold, true).setOrigin(.5);
    this.detailTitle = this.text('', 30, MENU_COLOR.ink, true).setOrigin(0, .5);
    this.detailPeople = this.text('', 19, MENU_COLOR.muted).setOrigin(0, .5);
    this.objectiveLabel = this.text('', 17, MENU_COLOR.gold, true);
    this.detailNow = this.text('', 23, MENU_COLOR.ink, true).setLineSpacing(4);
    this.storyLabel = this.text('지난 이야기', 19, MENU_COLOR.gold, true);
    this.detailLog = this.text('', 21, MENU_COLOR.ink).setLineSpacing(8);
    this.detailReward = this.text('', 17, MENU_COLOR.muted).setLineSpacing(3);

    scene.input.on('pointerdown', this.beginSwipe, this);
    scene.input.on('pointerup', this.endSwipe, this);
    scene.input.on('pointerupoutside', this.endSwipe, this);
    scene.input.on('wheel', this.onWheel, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.off('pointerdown', this.beginSwipe, this);
      scene.input.off('pointerup', this.endSwipe, this);
      scene.input.off('pointerupoutside', this.endSwipe, this);
      scene.input.off('wheel', this.onWheel, this);
    });
    this.setVisible(false);
  }

  get isOpen(): boolean { return this.open; }
  get inDetail(): boolean { return this.open && !!this.detail; }
  /** 작은 단락 목록을 보고 있는지 */
  get inBlock(): boolean { return this.open && !!this.block && !this.detail; }

  show(state: QuestState): void {
    this.quests = state;
    this.active = activeBlocks(state);
    this.done = doneBlocks(state);
    this.open = true;
    this.block = undefined;
    this.detail = undefined;
    this.tabPage.active = this.tabPage.done = 0;
    this.nextWheelAt = 0;
    this.tab = this.active.length || !this.done.length ? 'active' : 'done';
    this.setVisible(true);
    this.place();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.block = undefined;
    this.detail = undefined;
    this.swipeStart = undefined;
    this.setVisible(false);
    this.onClose();
  }

  /** Esc·뒤로: 상세 → 작은 단락(거쳐 왔으면) → 목록 → 닫기 */
  back(): void {
    if (this.detail) this.detail = undefined;
    else if (this.block) this.block = undefined;
    else { this.close(); return; }
    this.place();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.open) this.place(true);
  }

  private get items(): JournalBlock[] { return this.tab === 'active' ? this.active : this.done; }
  private get pages(): number {
    const count = this.block ? this.block.sections.length : this.items.length;
    return Math.max(1, Math.ceil(count / ROWS_PER_PAGE));
  }

  /** 큰 단락을 고르면 작은 단락 목록을 연다. 단락이 하나뿐(서브)이면 바로 상세. */
  private showBlock(block: JournalBlock): void {
    if (block.direct) { this.showDetail(block.sections[0]!); return; }
    this.block = block;
    // 진행 중이면 지금 하고 있는 단락이 보이는 쪽부터, 완료한 큰 단락은 1쪽부터
    this.blockPage = block.status === 'done'
      ? 0
      : Math.floor(block.sections.indexOf(currentSection(block)) / ROWS_PER_PAGE);
    this.place();
  }

  private showDetail(section: JournalSection): void {
    this.detail = section;
    this.logPage = 0;
    this.place(true);
  }

  private switchTab(tab: Tab): void {
    if (!this.open || this.detail || this.block || this.tab === tab) return;
    this.tab = tab;
    this.place();
  }

  private turnPage(by: number): void {
    if (!this.open) return;
    if (this.detail) {
      const next = Phaser.Math.Clamp(this.logPage + by, 0, this.logPages.length - 1);
      if (next === this.logPage) return;
      this.logPage = next;
    } else if (this.block) {
      const next = Phaser.Math.Clamp(this.blockPage + by, 0, this.pages - 1);
      if (next === this.blockPage) return;
      this.blockPage = next;
    } else {
      const next = Phaser.Math.Clamp(this.tabPage[this.tab] + by, 0, this.pages - 1);
      if (next === this.tabPage[this.tab]) return;
      this.tabPage[this.tab] = next;
    }
    this.place();
  }

  private beginSwipe(pointer: Phaser.Input.Pointer): void {
    if (this.open && this.inReadingArea(pointer)) this.swipeStart = { id: pointer.id, x: pointer.x, y: pointer.y };
  }

  private dragged(pointer: Phaser.Input.Pointer): boolean {
    const start = this.swipeStart;
    return !!start && pointer.id === start.id && Math.hypot(pointer.x - start.x, pointer.y - start.y) > 22;
  }

  private endSwipe(pointer: Phaser.Input.Pointer): void {
    const start = this.swipeStart;
    if (!start || pointer.id !== start.id) return;
    this.swipeStart = undefined;
    const dx = pointer.x - start.x, dy = pointer.y - start.y;
    if (this.open && Math.abs(dx) >= 72 && Math.abs(dx) > Math.abs(dy) * 1.4) this.turnPage(dx < 0 ? 1 : -1);
  }

  private onWheel(pointer: Phaser.Input.Pointer, _over: unknown[], _dx: number, dy: number): void {
    if (!this.open || !this.inReadingArea(pointer) || Math.abs(dy) < 10 || performance.now() < this.nextWheelAt) return;
    this.nextWheelAt = performance.now() + 180;
    this.turnPage(Math.sign(dy));
  }

  private inReadingArea(pointer: Phaser.Input.Pointer): boolean {
    const { left, panelWidth } = this.frame();
    return pointer.x >= left && pointer.x <= left + panelWidth && pointer.y >= TOP + 139 && pointer.y < FOOTER - 31;
  }

  private frame(): { left: number; panelWidth: number } {
    const width = this.width || this.scene.scale.gameSize.width;
    const panelWidth = Math.min(1080, width - 32);
    return { left: (width - panelWidth) / 2, panelWidth };
  }

  private place(reflow = false): void {
    const { left, panelWidth } = this.frame();
    const right = left + panelWidth;
    const g = this.panel;
    drawMenuFrame(g, left, TOP, panelWidth, HEIGHT);
    g.lineStyle(1, 0x544333).lineBetween(left + 22, FOOTER - 37, right - 22, FOOTER - 37);
    placeMenuButton(g, this.closeButton, right - 76, FOOTER, 112, 54, 'primary');
    if (this.detail) this.placeDetail(left, panelWidth, this.detail, reflow);
    else if (this.block) this.placeBlock(left, panelWidth, this.block);
    else this.placeList(left, panelWidth);
    const page = this.detail ? this.logPage : this.block ? this.blockPage : this.tabPage[this.tab];
    const pages = this.detail ? this.logPages.length : this.pages;
    this.placePagination(left + panelWidth / 2, page, pages);
  }

  private placePagination(center: number, page: number, pages: number): void {
    this.pageLabel.setVisible(pages > 1).setText(`${page + 1} / ${pages}`).setPosition(center, FOOTER);
    if (pages > 1) {
      placeMenuButton(this.panel, this.prevButton, center - 93, FOOTER, 104, 54, page > 0 ? 'quiet' : 'disabled');
      placeMenuButton(this.panel, this.nextButton, center + 93, FOOTER, 104, 54, page + 1 < pages ? 'quiet' : 'disabled');
    } else {
      this.prevButton.setVisible(false).disableInteractive();
      this.nextButton.setVisible(false).disableInteractive();
    }
  }

  private placeList(left: number, width: number): void {
    this.heading.setFontSize(32).setText('퀘스트').setPosition(left + 26, TOP + 42).setVisible(true);
    this.subHeading.setVisible(false);
    for (const [button, tab, label, count, x] of [
      [this.activeTab, 'active', '진행 중', this.active.length, left + 109],
      [this.doneTab, 'done', '완료', this.done.length, left + 288],
    ] as const) {
      button.setText(`${label} ${count}`);
      placeMenuButton(this.panel, button, x, TOP + 102, 170, 53, this.tab === tab ? 'selected' : 'quiet');
    }
    const page = this.tabPage[this.tab];
    const shown = this.items.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
    this.empty.setText(this.tab === 'active' ? '진행 중인 퀘스트가 없어요.' : '아직 끝낸 퀘스트가 없어요.')
      .setPosition(left + width / 2, TOP + 321).setVisible(shown.length === 0);
    this.rows.forEach((row, index) => {
      const block = shown[index];
      row.block = block;
      row.section = undefined;
      if (!block) { this.setRowVisible(row, false); return; }
      const current = currentSection(block);
      const summary = block.status === 'done' ? block.summary : this.objective(current, false);
      // 서브처럼 단락이 하나뿐이면 그 퀘스트의 진행을, 아니면 끝낸 단락 수를 보여 준다
      const state = block.direct || block.status !== 'active' ? this.stateText(current)
        : `진행 중 ${sectionsDone(block)}/${block.total}`;
      this.placeRow(row, index, left, width, block.main ? '메인' : '서브', block.main, block.title, state, block.status, summary);
    });
    this.hideDetail();
  }

  /** 큰 단락 안의 작은 단락 목록 */
  private placeBlock(left: number, width: number, block: JournalBlock): void {
    this.fitTitle(this.heading, block.title, 32, width - 200).setPosition(left + 26, TOP + 42).setVisible(true);
    this.activeTab.setVisible(false).disableInteractive();
    this.doneTab.setVisible(false).disableInteractive();
    this.empty.setVisible(false);
    const chapter = block.chapter ? `${block.chapter}장 · ` : '';
    this.subHeading.setText(`${chapter}${block.main ? '메인' : '서브'}  ·  끝낸 단락 ${sectionsDone(block)} / ${block.total}`)
      .setPosition(left + 28, TOP + 102).setVisible(true);
    const shown = block.sections.slice(this.blockPage * ROWS_PER_PAGE, (this.blockPage + 1) * ROWS_PER_PAGE);
    this.rows.forEach((row, index) => {
      const section = shown[index];
      row.block = undefined;
      row.section = section;
      if (!section) { this.setRowVisible(row, false); return; }
      const number = this.blockPage * ROWS_PER_PAGE + index + 1;
      const summary = section.status === 'done' ? sectionSummary(section) : this.objective(section, false);
      this.placeRow(row, index, left, width, `${number}`, block.main, section.title, this.stateText(section), section.status, summary);
    });
    this.hideDetail();
    placeMenuButton(this.panel, this.backButton, left + 76, FOOTER, 112, 54);
  }

  private placeRow(
    row: Row, index: number, left: number, width: number,
    badge: string, main: boolean, title: string, state: string, status: JournalSection['status'], summary: string,
  ): void {
    this.setRowVisible(row, true);
    const x = left + 20, y = TOP + 143 + index * 99, w = width - 40;
    drawMenuCard(this.panel, x, y, w, 91, status === 'ready');
    row.bg.setPosition(x, y).setSize(w, 91).setInteractive({ useHandCursor: true });
    row.bg.input?.hitArea.setSize(w, 91);
    this.placeBadge(row.badge, main, x + 42, y + 24, badge);
    this.fitTitle(row.title, title, 24, w - 246).setPosition(x + 84, y + 24);
    row.state.setText(state).setPosition(x + w - 50, y + 24)
      .setColor(status === 'ready' ? MENU_COLOR.gold : status === 'done' ? '#b7c6a3' : MENU_COLOR.muted);
    row.summary.setFontSize(19).setText(summary).setWordWrapWidth(w - 72, true).setPosition(x + 18, y + 45)
      .setColor(status === 'done' ? MENU_COLOR.muted : MENU_COLOR.ink);
    if (row.summary.height > 44) row.summary.setFontSize(17);
    row.arrow.setPosition(x + w - 24, y + 52);
  }

  private placeDetail(left: number, width: number, section: JournalSection, reflow: boolean): void {
    const { quest, progress } = section;
    this.heading.setVisible(false);
    this.subHeading.setVisible(false);
    this.activeTab.setVisible(false).disableInteractive();
    this.doneTab.setVisible(false).disableInteractive();
    this.empty.setVisible(false);
    for (const row of this.rows) this.setRowVisible(row, false);

    const x = left + 36;
    const giver = npcName(quest.giver), report = npcName(reportTo(quest));
    this.placeBadge(this.detailBadge, !!quest.main, x + 23, TOP + 46);
    this.fitTitle(this.detailTitle, section.title, 30, width - 145).setPosition(x + 62, TOP + 46).setVisible(true);
    this.detailPeople.setText(giver === report ? `의뢰 · ${giver}` : `의뢰 · ${giver}    보고 · ${report}`)
      .setPosition(x, TOP + 88).setVisible(true);
    const cardTop = TOP + 116;
    const objective = currentObjective(quest, progress, this.quests);
    const counted = section.status === 'active' && objective.need > 1;
    const [from, to] = section.range;
    const steps = to - from;
    const label = section.status === 'done' ? (section.whole ? '완료한 퀘스트' : '끝낸 단락')
      : section.status === 'ready' ? '보고할 차례' : '지금 할 일';
    const status = section.status === 'active' && steps > 1 ? `${label}  ·  ${stepsDone(quest, progress) - from + 1}/${steps}단계` : label;
    this.objectiveLabel.setText(status).setPosition(x, cardTop + 13).setVisible(true);
    this.detailNow.setText(section.status === 'done' ? sectionSummary(section) : this.objective(section, true))
      .setWordWrapWidth(width - 72, true).setPosition(x, cardTop + 40).setVisible(true);
    const cardBottom = this.detailNow.y + this.detailNow.height + (counted ? 27 : 14);
    drawMenuCard(this.panel, left + 20, cardTop, width - 40, cardBottom - cardTop, section.status !== 'done');
    if (counted) {
      const barWidth = width - 72, y = cardBottom - 16;
      const fill = Phaser.Math.Clamp(progress.count / objective.need, 0, 1);
      this.panel.fillStyle(0x16120f).fillRoundedRect(x, y, barWidth, 5, 2);
      if (fill > 0) this.panel.fillStyle(0xe2b669).fillRoundedRect(x, y, barWidth * fill, 5, 2);
    }
    const stepStates = sectionStepRewardStates(section);
    const formatStepEntry = ({ reward, flaskCharges }: typeof stepStates[number]): string[] => [
      ...(reward?.xp ? [`경험치 ${reward.xp}`] : []),
      ...(reward?.gold ? [`${reward.gold} G`] : []),
      ...(flaskCharges ? [`물약 병 최대 횟수 +${flaskCharges}`] : []),
      ...(reward?.items ?? []).map(({ id, count }) => `${ITEMS[id].name} ×${count}`),
      ...(reward?.gear ?? []).map(id => GEAR[id].name),
    ];
    const claimedMiddle = stepStates.filter(entry => entry.claimed).flatMap(formatStepEntry);
    const pendingMiddle = stepStates.filter(entry => !entry.claimed).flatMap(formatStepEntry);
    const lines: string[] = [];
    if (claimedMiddle.length) lines.push(`받은 중간 보상  ·  ${claimedMiddle.join('  ·  ')}`);
    if (pendingMiddle.length) lines.push(`중간 보상  ·  ${pendingMiddle.join('  ·  ')}`);
    const hasMiddle = claimedMiddle.length > 0 || pendingMiddle.length > 0;
    if (sectionHasFinalReward(section)) {
      const flaskCharges = (quest.rewardFlask?.charges ?? 0)
        + (section.whole ? sectionFlaskCharges(section) : 0);
      const rewards = [
        ...(quest.rewardXp ? [`경험치 ${quest.rewardXp}`] : []),
        ...(quest.rewardGold ? [`${quest.rewardGold} G`] : []),
        ...(quest.rewardPromote ?? []).map(({ slot }) => `${SLOT_INFO[slot].name} 승급`),
        ...(quest.rewardEnhance ?? []).map(({ slot, levels }) => `${SLOT_INFO[slot].name} 강화 +${levels}`),
        ...(quest.rewardSkill ? ['기술 습득'] : []),
        ...(quest.rewardFlask?.refill ? ['물약 병 채우기'] : []),
        ...(flaskCharges ? [`물약 병 최대 횟수 +${flaskCharges}`] : []),
        ...(quest.rewardFlask?.heal ? [`물약 회복량 +${quest.rewardFlask.heal}`] : []),
        ...(quest.rewardItems ?? []).map(({ id, count }) => `${ITEMS[id].name} ×${count}`),
        ...(quest.rewardGear ?? []).map(id => GEAR[id].name),
      ];
      const final = hasMiddle ? '완료 보상' : '보상';
      if (rewards.length) lines.push(`${progress.status === 'done' ? `받은 ${final}` : final}  ·  ${rewards.join('  ·  ')}`);
    }
    const rewardText = lines.join('\n');
    this.detailReward.setWordWrapWidth(width - 72, true).setText(rewardText).setVisible(!!rewardText);
    const rewardY = rewardText ? FOOTER_LINE - 12 - this.detailReward.height : FOOTER_LINE - 12;
    this.detailReward.setPosition(x, rewardY);
    const storyLimit = rewardText ? rewardY - 12 : FOOTER_LINE - 14;

    this.storyLabel.setPosition(x, cardBottom + 19).setVisible(true);
    this.detailLog.setWordWrapWidth(width - 72, true).setPosition(x, cardBottom + 52).setVisible(true);
    const rawLog = sectionLog(section);
    if (reflow) {
      const formatted = rawLog.length ? rawLog.map(line => `• ${line}`) : ['아직 기록된 이야기가 없어요.'];
      this.logPages = this.paginate(formatted, Math.max(40, storyLimit - this.detailLog.y));
      this.logPage = Math.min(this.logPage, this.logPages.length - 1);
    }
    this.detailLog.setColor(rawLog.length ? MENU_COLOR.ink : MENU_COLOR.muted)
      .setText(this.logPages[this.logPage] ?? []);
    placeMenuButton(this.panel, this.backButton, left + 76, FOOTER, 112, 54);
  }

  private paginate(lines: string[], height: number): string[][] {
    const pages: string[][] = [];
    let current: string[] = [];
    for (const line of lines) {
      this.detailLog.setText([...current, line]);
      if (current.length && this.detailLog.height > height) {
        pages.push(current);
        current = [line];
      } else current.push(line);
    }
    pages.push(current);
    return pages;
  }

  private objective(section: JournalSection, includeCount: boolean): string {
    const { quest, progress } = section;
    if (section.status === 'ready') return `${npcName(reportTo(quest))}에게 보고하기`;
    const objective = currentObjective(quest, progress, this.quests);
    const count = includeCount && objective.need > 1 ? `  ${progress.count}/${objective.need}` : '';
    return `${objective.label}${count}`;
  }

  private stateText(section: JournalSection): string {
    const { quest, progress } = section;
    if (section.status === 'done') return '완료';
    if (section.status === 'ready') return '보고 가능';
    const { need } = currentObjective(quest, progress, this.quests);
    return need > 1 ? `진행 중 ${progress.count}/${need}` : '진행 중';
  }

  private placeBadge(badge: Phaser.GameObjects.Text, main: boolean, x: number, y: number, label = main ? '메인' : '서브'): void {
    this.panel.fillStyle(main ? 0x4b3825 : 0x333a2c).fillRoundedRect(x - 26, y - 13, 52, 26, 5);
    badge.setText(label).setColor(main ? MENU_COLOR.gold : '#d0ddba').setPosition(x, y).setVisible(true);
  }

  private fitTitle(title: Phaser.GameObjects.Text, content: string, size: number, available: number): Phaser.GameObjects.Text {
    title.setFontSize(size).setText(content);
    if (title.width > available) title.setFontSize(Math.max(14, Math.floor(size * available / title.width)));
    return title;
  }

  private setRowVisible(row: Row, visible: boolean): void {
    for (const o of [row.bg, row.badge, row.title, row.summary, row.state, row.arrow]) o.setVisible(visible);
    if (!visible) row.bg.disableInteractive();
  }

  private hideDetail(): void {
    for (const o of [this.detailBadge, this.detailTitle, this.detailPeople, this.objectiveLabel,
      this.detailNow, this.storyLabel, this.detailLog, this.detailReward, this.backButton]) o.setVisible(false);
    this.backButton.disableInteractive();
  }

  private setVisible(visible: boolean): void {
    for (const o of [this.shade, this.panel, this.closeButton]) o.setVisible(visible);
    if (visible) { this.shade.setInteractive(); return; }
    this.shade.disableInteractive();
    for (const button of [this.activeTab, this.doneTab, this.prevButton, this.nextButton, this.closeButton]) {
      button.setVisible(false).disableInteractive();
    }
    for (const o of [this.heading, this.subHeading, this.empty, this.pageLabel]) o.setVisible(false);
    for (const row of this.rows) this.setRowVisible(row, false);
    this.hideDetail();
  }

  private text(content: string, size: number, color: string, bold = false) {
    return menuText(this.scene, DEPTH + 3, content, size, color, bold);
  }

  private button(label: string, onTap: () => void) {
    return menuButton(this.scene, DEPTH + 3, label, onTap, 20);
  }
}
