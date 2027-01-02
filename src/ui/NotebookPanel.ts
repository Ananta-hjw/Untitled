import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import portraitData from '../assets/ui/notebook/portraits.json';
import portraitUrl from '../assets/ui/notebook/portraits.webp?url';
import {
  NOTEBOOK, entryState, nextNotebookMilestone, notebookTotals, regionDone,
  type EntryState, type NotebookEntry, type NotebookRegion, type NotebookSave,
} from '../story/monsterNotebook';
import type { QuestState } from '../story/quests';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

const PORTRAITS = 'notebook-portraits';
const DEPTH = DEPTH_UI + 40;
const TOP = 32;
const HEIGHT = 656;
const FOOTER = TOP + 607;
const COLUMNS = 3;
/** 한 쪽에 놓는 칸 수: 한 지역의 마물은 이보다 많지 않다 (tools/monster-notebook.test.mjs) */
const SLOTS = 9;
const CARD = { w: 156, h: 146, gap: 10, art: 92 } as const;
const RANK_LABEL = { normal: '일반', elite: '정예', boss: '보스' } as const;

interface Card {
  readonly hit: Phaser.GameObjects.Rectangle;
  readonly art: Phaser.GameObjects.Image;
  readonly unknown: Phaser.GameObjects.Text;
  readonly name: Phaser.GameObjects.Text;
  readonly count: Phaser.GameObjects.Text;
}

/** 마물 수첩 창: 지역마다 한 쪽. 왼쪽에서 마물을 고르면 오른쪽에 그림, 약점, 시온의 메모가 보인다. 열려 있는 동안 게임은 멈춘다. */
export class NotebookPanel {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly region: Phaser.GameObjects.Text;
  private readonly progress: Phaser.GameObjects.Text;
  private readonly prevButton: Phaser.GameObjects.Text;
  private readonly nextButton: Phaser.GameObjects.Text;
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly milestoneLabel: Phaser.GameObjects.Text;
  private readonly closeButton: Phaser.GameObjects.Text;
  private readonly cards: readonly Card[];
  private readonly art: Phaser.GameObjects.Image;
  private readonly unknown: Phaser.GameObjects.Text;
  private readonly name: Phaser.GameObjects.Text;
  private readonly home: Phaser.GameObjects.Text;
  private readonly tipLabel: Phaser.GameObjects.Text;
  private readonly tip: Phaser.GameObjects.Text;
  private readonly noteLabel: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private save?: NotebookSave;
  private quests: QuestState = {};
  private page = 0;
  private picked = 0;
  private width = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly onClose: () => void) {
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x0b0806, .76)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    const text = (size: number, color?: string, bold = false) => menuText(scene, DEPTH + 2, '', size, color, bold);
    const button = (label: string, tap: () => void) => menuButton(scene, DEPTH + 2, label, tap);
    const picture = () => scene.add.image(0, 0, '__DEFAULT').setOrigin(.5, 1).setScrollFactor(0).setDepth(DEPTH + 2);
    this.heading = text(32, MENU_COLOR.ink, true).setOrigin(0, .5).setText('마물 수첩');
    this.region = text(24, MENU_COLOR.gold, true).setOrigin(0, .5);
    this.progress = text(18, MENU_COLOR.muted).setOrigin(1, .5);
    this.prevButton = button('이전', () => this.turn(-1));
    this.nextButton = button('다음', () => this.turn(1));
    this.pageLabel = text(17, MENU_COLOR.muted).setOrigin(.5);
    this.milestoneLabel = text(15, MENU_COLOR.gold).setOrigin(0, .5);
    this.closeButton = button('닫기', () => this.close());
    this.cards = Array.from({ length: SLOTS }, (_, index) => ({
      hit: scene.add.rectangle(0, 0, CARD.w, CARD.h, 0xffffff, .001).setOrigin(0).setScrollFactor(0).setDepth(DEPTH + 3)
        .setInteractive({ useHandCursor: true }).on('pointerup', () => this.pick(index)),
      art: picture(),
      unknown: text(40, MENU_COLOR.faint, true).setOrigin(.5).setText('?'),
      name: text(16, MENU_COLOR.ink, true).setOrigin(.5),
      count: text(14, MENU_COLOR.muted).setOrigin(1, 0),
    }));
    this.art = picture();
    this.unknown = text(84, MENU_COLOR.faint, true).setOrigin(.5).setText('?');
    this.name = text(27, MENU_COLOR.ink, true).setOrigin(.5);
    this.home = text(17, MENU_COLOR.muted).setOrigin(.5);
    this.tipLabel = text(17, MENU_COLOR.gold, true).setText('약점');
    this.tip = text(20).setLineSpacing(6);
    this.noteLabel = text(17, MENU_COLOR.gold, true).setText('시온의 메모');
    this.note = text(20, MENU_COLOR.muted).setLineSpacing(6);
    this.setVisible(false);
  }

  get isOpen(): boolean { return this.save !== undefined; }

  open(save: NotebookSave, quests: QuestState): void {
    this.save = save;
    this.quests = quests;
    this.picked = this.firstKnown();
    this.loadPortraits();
    this.setVisible(true);
    this.place();
  }

  close(): void {
    if (!this.isOpen) return;
    this.save = undefined;
    this.setVisible(false);
    this.onClose();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (this.isOpen) this.place();
  }

  /** 다음(1)·이전(-1) 지역 */
  turn(by: number): void {
    const next = Phaser.Math.Clamp(this.page + by, 0, NOTEBOOK.length - 1);
    if (!this.isOpen || next === this.page) return;
    this.page = next;
    this.picked = this.firstKnown();
    this.place();
  }

  pick(index: number): void {
    if (!this.isOpen || index >= this.shown.entries.length) return;
    this.picked = index;
    this.place();
  }

  private get shown(): NotebookRegion { return NOTEBOOK[this.page]!; }

  private stateOf(entry: NotebookEntry): EntryState { return entryState(entry, this.save!, this.quests); }

  private firstKnown(): number {
    return Math.max(0, this.shown.entries.findIndex(entry => this.stateOf(entry) !== 'unseen'));
  }

  /** 초상 모음은 수첩을 처음 펼 때 읽는다 (맵마다 들고 다니지 않는다) */
  private loadPortraits(): void {
    const { load, textures } = this.scene;
    if (textures.exists(PORTRAITS)) return;
    load.image(PORTRAITS, portraitUrl);
    load.once(Phaser.Loader.Events.COMPLETE, () => { if (this.isOpen) this.place(); });
    load.start();
  }

  private showPortrait(image: Phaser.GameObjects.Image, entry: NotebookEntry, x: number, y: number, size: number): void {
    const { textures } = this.scene;
    const index = portraitData.names.indexOf(entry.id);
    if (index < 0 || !textures.exists(PORTRAITS)) { image.setVisible(false); return; }
    const { cell, columns } = portraitData;
    const texture = textures.get(PORTRAITS);
    if (!texture.has(entry.id)) texture.add(entry.id, 0, index % columns * cell, Math.floor(index / columns) * cell, cell, cell);
    image.setTexture(PORTRAITS, entry.id).setDisplaySize(size, size).setPosition(x, y).setVisible(true);
  }

  private place(): void {
    const save = this.save;
    if (!save) return;
    const width = this.width || this.scene.scale.gameSize.width;
    const panelWidth = Math.min(1080, width - 32), left = (width - panelWidth) / 2, right = left + panelWidth;
    const region = this.shown, full = region.entries.filter(entry => this.stateOf(entry) === 'full').length;
    drawMenuFrame(this.panel, left, TOP, panelWidth, HEIGHT);
    this.panel.lineStyle(1, 0x544333).lineBetween(left + 22, TOP + 78, right - 22, TOP + 78).lineBetween(left + 22, FOOTER - 37, right - 22, FOOTER - 37);
    this.heading.setPosition(left + 26, TOP + 42);
    this.region.setText(region.title).setPosition(left + 196, TOP + 44);
    this.progress.setText(regionDone(region, save, this.quests)
      ? '이 쪽을 다 채웠다' : `적은 마물 ${full} / ${region.entries.length}  ·  다 채우면 ${region.gold} G`).setPosition(right - 26, TOP + 44);
    this.cards.forEach((card, index) => this.placeCard(card, index, left + 24, TOP + 92));
    const detailLeft = left + 24 + COLUMNS * (CARD.w + CARD.gap) + 12;
    this.placeDetail(region.entries[this.picked]!, detailLeft, TOP + 92, right - 24 - detailLeft);
    this.placeFooter(left, (left + right) / 2, right);
  }

  private placeCard(card: Card, index: number, left: number, top: number): void {
    const entry = this.shown.entries[index];
    for (const object of [card.hit, card.art, card.unknown, card.name, card.count]) object.setVisible(!!entry);
    if (!entry) return;
    const x = left + index % COLUMNS * (CARD.w + CARD.gap), y = top + Math.floor(index / COLUMNS) * (CARD.h + CARD.gap);
    const state = this.stateOf(entry), known = state !== 'unseen';
    drawMenuCard(this.panel, x, y, CARD.w, CARD.h, index === this.picked);
    card.hit.setPosition(x, y);
    card.unknown.setPosition(x + CARD.w / 2, y + 62).setVisible(!known);
    if (known) this.showPortrait(card.art, entry, x + CARD.w / 2, y + 10 + CARD.art, CARD.art);
    else card.art.setVisible(false);
    this.fit(card.name.setText(known ? entry.name : '아직 못 본 마물').setColor(known ? MENU_COLOR.ink : MENU_COLOR.faint), 16, CARD.w - 14)
      .setPosition(x + CARD.w / 2, y + CARD.h - 20);
    card.count.setText(this.countText(entry)).setPosition(x + CARD.w - 9, y + 8).setVisible(state === 'met');
  }

  private placeDetail(entry: NotebookEntry, left: number, top: number, width: number): void {
    const state = this.stateOf(entry), known = state !== 'unseen', center = left + width / 2, inner = left + 22;
    drawMenuCard(this.panel, left, top, width, 3 * CARD.h + 2 * CARD.gap);
    this.unknown.setPosition(center, top + 100).setVisible(!known);
    if (known) this.showPortrait(this.art, entry, center, top + 176, 164);
    else this.art.setVisible(false);
    this.fit(this.name.setText(known ? entry.name : '아직 못 본 마물'), 27, width - 40).setPosition(center, top + 200);
    this.fit(this.home.setText(known ? `${RANK_LABEL[entry.rank]}  ·  ${entry.home}` : '이 지역 어딘가에 있다'), 17, width - 40).setPosition(center, top + 230);
    const written = state === 'full';
    this.tipLabel.setPosition(inner, top + 256).setVisible(known);
    this.tip.setText(written ? entry.tip : `${this.countText(entry)} 쓰러뜨리면 알게 된다.`).setColor(written ? MENU_COLOR.ink : MENU_COLOR.faint)
      .setWordWrapWidth(width - 44, true).setPosition(inner, top + 280).setVisible(known);
    const noteTop = this.tip.y + this.tip.height + 14;
    this.noteLabel.setPosition(inner, noteTop).setVisible(written);
    this.note.setText(entry.note).setWordWrapWidth(width - 44, true).setPosition(inner, noteTop + 24).setVisible(written);
  }

  private placeFooter(left: number, center: number, right: number): void {
    placeMenuButton(this.panel, this.closeButton, right - 76, FOOTER, 112, 54, 'primary');
    this.pageLabel.setText(`${this.page + 1} / ${NOTEBOOK.length}`).setPosition(center, FOOTER);
    placeMenuButton(this.panel, this.prevButton, center - 93, FOOTER, 104, 54, this.page > 0 ? 'quiet' : 'disabled');
    placeMenuButton(this.panel, this.nextButton, center + 93, FOOTER, 104, 54, this.page + 1 < NOTEBOOK.length ? 'quiet' : 'disabled');
    if (this.save) {
      const { full, total } = notebookTotals(this.save, this.quests);
      const next = nextNotebookMilestone(this.save);
      const msg = next
        ? `전체 ${full}/${total}종 · 다음 ${next.count}종 (${next.summary}${next.count > total ? ', 추후 지역 포함' : ''})`
        : `전체 ${full}/${total}종 · 누적 보상 모두 달성`;
      this.fit(this.milestoneLabel.setText(msg), 15, Math.max(180, center - 154 - (left + 26)))
        .setPosition(left + 26, FOOTER);
    }
  }

  private countText(entry: NotebookEntry): string {
    return `${this.save?.kills[entry.id] ?? 0} / ${entry.need}`;
  }

  /** 칸을 넘는 글자는 줄인다 */
  private fit(label: Phaser.GameObjects.Text, size: number, room: number): Phaser.GameObjects.Text {
    label.setFontSize(size);
    if (label.width > room) label.setFontSize(Math.floor(size * room / label.width));
    return label;
  }

  private setVisible(visible: boolean): void {
    for (const object of [
      this.shade, this.panel, this.heading, this.region, this.progress, this.prevButton, this.nextButton, this.pageLabel, this.milestoneLabel, this.closeButton,
      this.art, this.unknown, this.name, this.home, this.tipLabel, this.tip, this.noteLabel, this.note,
      ...this.cards.flatMap(card => [card.hit, card.art, card.unknown, card.name, card.count]),
    ]) object.setVisible(visible);
  }
}
