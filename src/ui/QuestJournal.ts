import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { currentObjective, reportTo, type QuestState } from '../story/quests';
import { QUEST_JOURNAL, activeJournal, doneJournal, journalLog, type JournalItem } from '../story/questJournal';
import { npcName } from './QuestTracker';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
/** 목록 한 쪽의 줄 수. 더 많으면 ◀ ▶로 넘긴다. */
const ROWS_PER_PAGE = 4;
const PANEL_TOP = 40, PANEL_HEIGHT = 640;
/** 상세 화면: 지금 할 일이 시작하는 높이와, 지난 이야기가 끝나야 하는 높이(보상 줄 위) */
const NOW_TOP = 118, LOG_BOTTOM = 500;

type Tab = 'active' | 'done';

interface Row {
  bg: Phaser.GameObjects.Rectangle;
  badge: Phaser.GameObjects.Text;
  title: Phaser.GameObjects.Text;
  summary: Phaser.GameObjects.Text;
  state: Phaser.GameObjects.Text;
  item?: JournalItem;
}

/**
 * 퀘스트 창. 진행 중·완료 탭에 퀘스트를 메인/서브 표시와 한 줄 요약으로 늘어놓고,
 * 하나를 누르면 지금 할 일과 지금까지의 이야기(대화 요약, story/questJournal.ts)를 보여 준다.
 * 열린 동안 게임은 멈춘다(GameScene.menuOpen).
 */
export class QuestJournal {
  private readonly scene: Phaser.Scene;
  private readonly onClose: () => void;
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly activeTab: Phaser.GameObjects.Text;
  private readonly doneTab: Phaser.GameObjects.Text;
  private readonly prevButton: Phaser.GameObjects.Text;
  private readonly nextButton: Phaser.GameObjects.Text;
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly empty: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  private readonly backButton: Phaser.GameObjects.Text;
  private readonly rows: Row[] = [];
  // 상세 화면
  private readonly detailBadge: Phaser.GameObjects.Text;
  private readonly detailTitle: Phaser.GameObjects.Text;
  private readonly detailPeople: Phaser.GameObjects.Text;
  private readonly detailNow: Phaser.GameObjects.Text;
  private readonly detailLog: Phaser.GameObjects.Text;
  private readonly detailReward: Phaser.GameObjects.Text;
  private open = false;
  private tab: Tab = 'active';
  private page = 0;
  private pages = 1;
  private state: QuestState = {};
  private items: JournalItem[] = [];
  private detail?: JournalItem;
  /** 상세 화면의 지난 이야기 쪽들 (한 쪽에 들어가는 만큼씩) */
  private logPages: string[][] = [];
  private logPage = 0;
  private width = 0;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    this.scene = scene;
    this.onClose = onClose;
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x06130f, 0.74)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 40).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 41);
    this.heading = this.text('퀘스트', 32, '#fff0cf').setOrigin(0, 0.5);
    this.activeTab = this.button('진행 중', 200, () => this.switchTab('active'));
    this.doneTab = this.button('완료', 200, () => this.switchTab('done'));
    this.prevButton = this.button('◀', 84, () => this.turnPage(-1));
    this.nextButton = this.button('▶', 84, () => this.turnPage(1));
    this.pageLabel = this.text('', 20, '#c4d3c9').setOrigin(0.5);
    this.empty = this.text('', 24, '#c3d2c8').setOrigin(0.5).setAlign('center').setLineSpacing(14);
    this.closeButton = this.button('닫기', 170, () => this.close());
    this.backButton = this.button('◀ 목록', 190, () => this.showList());
    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const row: Row = {
        bg: scene.add.rectangle(0, 0, 10, 92, 0x1c362b, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 41)
          .setInteractive({ useHandCursor: true }),
        badge: this.text('', 17, '#1a302a').setOrigin(0.5).setFixedSize(62, 30).setAlign('center').setPadding(0, 5, 0, 0),
        title: this.text('', 24, '#f7ecd2').setOrigin(0, 0.5),
        summary: this.text('', 19, '#c4d3c9').setOrigin(0, 0.5),
        state: this.text('', 18, '#e9d49a').setOrigin(1, 0.5),
      };
      row.bg.on('pointerup', () => { if (row.item) this.showDetail(row.item); });
      this.rows.push(row);
    }
    this.detailBadge = this.text('', 17, '#1a302a').setOrigin(0.5).setFixedSize(62, 30).setAlign('center').setPadding(0, 5, 0, 0);
    this.detailTitle = this.text('', 30, '#fff0cf').setOrigin(0, 0.5);
    this.detailPeople = this.text('', 19, '#aebfb2').setOrigin(0, 0.5);
    this.detailNow = this.text('', 21, '#efd18e').setOrigin(0, 0).setLineSpacing(6);
    this.detailLog = this.text('', 20, '#e6e0cc').setOrigin(0, 0).setLineSpacing(8);
    this.detailReward = this.text('', 18, '#aebfb2').setOrigin(0, 0.5);
    this.setVisible(false);
  }

  get isOpen(): boolean { return this.open; }
  get inDetail(): boolean { return this.open && !!this.detail; }

  show(state: QuestState): void {
    this.state = state;
    this.open = true;
    this.detail = undefined;
    this.page = 0;
    // 진행 중인 퀘스트가 없으면 완료 탭부터 보인다.
    this.tab = activeJournal(state).length || !doneJournal(state).length ? 'active' : 'done';
    this.showList();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.detail = undefined;
    this.setVisible(false);
    this.onClose();
  }

  /** Esc·뒤로: 상세 화면이면 목록으로, 목록이면 닫는다. */
  back(): void {
    if (this.detail) this.showList();
    else this.close();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (!this.open) return;
    if (this.detail) this.showDetail(this.detail, true);
    else this.showList();
  }

  private showList(): void {
    if (!this.open) return;
    this.detail = undefined;
    this.items = this.tab === 'active' ? activeJournal(this.state) : doneJournal(this.state);
    this.pages = Math.max(1, Math.ceil(this.items.length / ROWS_PER_PAGE));
    this.page = Math.min(this.page, this.pages - 1);
    this.setVisible(true);
    this.place();
  }

  /** keepPage: 화면 크기만 바뀌었을 때 보던 쪽을 유지한다 */
  private showDetail(item: JournalItem, keepPage = false): void {
    if (!this.open) return;
    this.detail = item;
    const { panelWidth } = this.frame();
    this.detailNow.setText(`${this.stateText(item, false)}\n${QUEST_JOURNAL[item.quest.id].summary}`).setWordWrapWidth(panelWidth - 80, true);
    this.detailLog.setWordWrapWidth(panelWidth - 80, true);
    this.logPages = this.paginate(journalLog(item.quest, item.progress).map(line => `· ${line}`), LOG_BOTTOM - this.logTop());
    this.logPage = keepPage ? Math.min(this.logPage, this.logPages.length - 1) : 0;
    this.setVisible(true);
    this.place();
  }

  /** 지난 이야기가 시작하는 높이 (패널 위에서부터) */
  private logTop(): number { return NOW_TOP + this.detailNow.height + 18; }

  /** 지난 이야기를 height에 들어가는 만큼씩 나눈다(줄 바꿈을 실제로 재서). */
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
    if (current.length || !pages.length) pages.push(current);
    return pages;
  }

  private switchTab(tab: Tab): void {
    if (!this.open || this.detail || tab === this.tab) return;
    this.tab = tab;
    this.page = 0;
    this.showList();
  }

  private turnPage(by: number): void {
    if (!this.open) return;
    if (this.detail) {
      const page = Math.max(0, Math.min(this.logPages.length - 1, this.logPage + by));
      if (page === this.logPage) return;
      this.logPage = page;
    } else {
      const page = Math.max(0, Math.min(this.pages - 1, this.page + by));
      if (page === this.page) return;
      this.page = page;
    }
    this.place();
  }

  private frame(): { left: number; panelWidth: number; width: number } {
    const width = this.width || this.scene.scale.gameSize.width;
    const panelWidth = Math.min(1000, width - 64);
    return { left: (width - panelWidth) / 2, panelWidth, width };
  }

  private place(): void {
    const { left, panelWidth, width } = this.frame();
    const top = PANEL_TOP;
    const g = this.panel.clear();
    g.fillStyle(0x10271f, 0.99).fillRoundedRect(left, top, panelWidth, PANEL_HEIGHT, 18);
    g.lineStyle(1, 0xcbb17c, 0.95).strokeRoundedRect(left, top, panelWidth, PANEL_HEIGHT, 18);
    g.lineStyle(1, 0x6b8064, 0.5).lineBetween(left + 32, top + 543, left + panelWidth - 32, top + 543);
    this.closeButton.setPosition(left + panelWidth - 117, top + 588);
    if (this.detail) this.placeDetail(left, panelWidth);
    else this.placeList(left, panelWidth, width);
  }

  private placeList(left: number, panelWidth: number, width: number): void {
    const top = PANEL_TOP;
    const active = activeJournal(this.state).length, done = doneJournal(this.state).length;
    this.heading.setPosition(left + 32, top + 46);
    this.activeTab.setText(`진행 중 ${active}`).setPosition(left + 132, top + 120);
    this.doneTab.setText(`완료 ${done}`).setPosition(left + 344, top + 120);
    for (const [button, selected] of [[this.activeTab, this.tab === 'active'], [this.doneTab, this.tab === 'done']] as const) {
      button.setBackgroundColor(selected ? '#dfc18a' : '#294337').setColor(selected ? '#1a302a' : '#e4dfc8');
    }
    const paged = this.pages > 1;
    this.prevButton.setVisible(paged).setPosition(left + panelWidth - 206, top + 120).setAlpha(this.page > 0 ? 1 : 0.4);
    this.nextButton.setVisible(paged).setPosition(left + panelWidth - 66, top + 120).setAlpha(this.page < this.pages - 1 ? 1 : 0.4);
    this.pageLabel.setVisible(paged).setText(`${this.page + 1} / ${this.pages}`).setPosition(left + panelWidth - 136, top + 120);
    const shown = this.items.slice(this.page * ROWS_PER_PAGE, (this.page + 1) * ROWS_PER_PAGE);
    this.empty.setText(this.tab === 'active' ? '진행 중인 퀘스트가 없어요.' : '아직 끝낸 퀘스트가 없어요.')
      .setPosition(width / 2, top + 340).setVisible(shown.length === 0);
    this.rows.forEach((row, i) => {
      const item = shown[i];
      row.item = item;
      for (const o of [row.bg, row.badge, row.title, row.summary, row.state]) o.setVisible(!!item);
      if (!item) { row.bg.disableInteractive(); return; }
      row.bg.setInteractive({ useHandCursor: true });
      const y = top + 178 + i * 90;
      row.bg.setPosition(left + 20, y).setSize(panelWidth - 40, 82);
      row.bg.input?.hitArea.setSize(panelWidth - 40, 82);
      this.setBadge(row.badge, !!item.quest.main).setPosition(left + 70, y + 26);
      row.title.setText(item.quest.title).setPosition(left + 116, y + 26);
      row.summary.setText(QUEST_JOURNAL[item.quest.id].summary).setPosition(left + 44, y + 60);
      row.state.setText(this.stateText(item, true)).setPosition(left + panelWidth - 44, y + 26);
    });
    for (const o of [this.backButton, this.detailBadge, this.detailTitle, this.detailPeople, this.detailNow, this.detailLog, this.detailReward]) o.setVisible(false);
  }

  private placeDetail(left: number, panelWidth: number): void {
    const top = PANEL_TOP;
    const item = this.detail!;
    const quest = item.quest;
    for (const o of [this.heading, this.activeTab, this.doneTab, this.empty, ...this.rows.flatMap(r => [r.bg, r.badge, r.title, r.summary, r.state])]) o.setVisible(false);
    for (const row of this.rows) row.bg.disableInteractive();
    this.setBadge(this.detailBadge, !!quest.main).setPosition(left + 70, top + 46);
    this.detailTitle.setText(quest.title).setPosition(left + 116, top + 46);
    const giver = npcName(quest.giver), report = npcName(reportTo(quest));
    this.detailPeople.setText(giver === report ? `의뢰: ${giver}` : `의뢰: ${giver} · 보고: ${report}`).setPosition(left + 36, top + 92);
    this.detailNow.setPosition(left + 36, top + NOW_TOP);
    this.detailLog.setText(this.logPages[this.logPage] ?? []).setPosition(left + 36, top + this.logTop());
    const rewards = [
      `경험치 ${quest.rewardXp}`,
      ...(quest.rewardGold ? [`${quest.rewardGold} G`] : []),
      ...(quest.rewardPromote ? ['무기 승급'] : []),
      ...(quest.rewardEnhance ? ['무료 강화 +1'] : []),
    ];
    this.detailReward.setText(`보상: ${rewards.join(' · ')}${quest.rewardItems?.length || quest.rewardGear?.length ? ' · 물품' : ''}`)
      .setPosition(left + 36, top + 520);
    const paged = this.logPages.length > 1;
    this.prevButton.setVisible(paged).setPosition(left + panelWidth - 206, top + 46).setAlpha(this.logPage > 0 ? 1 : 0.4);
    this.nextButton.setVisible(paged).setPosition(left + panelWidth - 66, top + 46).setAlpha(this.logPage < this.logPages.length - 1 ? 1 : 0.4);
    this.pageLabel.setVisible(paged).setText(`${this.logPage + 1} / ${this.logPages.length}`).setPosition(left + panelWidth - 136, top + 46);
    this.backButton.setVisible(true).setPosition(left + 127, top + 588);
  }

  /** 목록(짧게)·상세(문장)에 쓰는 지금 상태 */
  private stateText(item: JournalItem, short: boolean): string {
    const { quest, progress } = item;
    if (progress.status === 'done') return short ? '완료' : '완료한 퀘스트';
    if (progress.status === 'ready') return short ? `${npcName(reportTo(quest))}에게 보고` : `지금 할 일: ${npcName(reportTo(quest))}에게 보고하기`;
    const objective = currentObjective(quest, progress);
    const count = objective.need > 1 ? ` ${progress.count}/${objective.need}` : '';
    return short ? `진행 중${count}` : `지금 할 일: ${objective.label}${count}`;
  }

  private setBadge(badge: Phaser.GameObjects.Text, main: boolean): Phaser.GameObjects.Text {
    return badge.setText(main ? '메인' : '서브').setBackgroundColor(main ? '#e3c27a' : '#8fc49a').setVisible(true);
  }

  private setVisible(visible: boolean): void {
    for (const o of [this.shade, this.panel, this.closeButton]) o.setVisible(visible);
    for (const o of [this.heading, this.activeTab, this.doneTab]) o.setVisible(visible && !this.detail);
    if (!visible) {
      for (const o of [this.prevButton, this.nextButton, this.pageLabel, this.empty, this.backButton, this.detailBadge, this.detailTitle,
        this.detailPeople, this.detailNow, this.detailLog, this.detailReward]) o.setVisible(false);
      for (const row of this.rows) {
        for (const o of [row.bg, row.badge, row.title, row.summary, row.state]) o.setVisible(false);
        row.bg.disableInteractive();
      }
    } else if (this.detail) {
      for (const o of [this.detailBadge, this.detailTitle, this.detailPeople, this.detailNow, this.detailLog, this.detailReward]) o.setVisible(true);
    }
  }

  private text(content: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(0, 0, content, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color })
      .setScrollFactor(0).setDepth(DEPTH_UI + 42).setResolution(2);
  }

  private button(label: string, width: number, onTap: () => void): Phaser.GameObjects.Text {
    return this.text(label, 23, '#1a302a').setOrigin(0.5).setFixedSize(width, 76).setAlign('center')
      .setPadding(0, 23, 0, 0).setBackgroundColor('#dfc18a').setInteractive({ useHandCursor: true })
      .on('pointerup', onTap);
  }
}
