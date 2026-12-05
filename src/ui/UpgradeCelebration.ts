import type Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

export interface UpgradeRow {
  label: string;
  before: string;
  after: string;
  change?: string;
}

export interface UpgradeNotice {
  title: string;
  subject: string;
  rows: UpgradeRow[];
  note?: string;
}

const DEPTH = DEPTH_UI + 100;
const GAIN = '#c6e2b0';

export class UpgradeCelebration {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly subject: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly confirmButton: Phaser.GameObjects.Text;
  private readonly rows: Phaser.GameObjects.Text[][] = [];
  private readonly queue: Array<{ notice: UpgradeNotice; afterConfirm?: () => void }> = [];
  private notice?: UpgradeNotice;
  private afterConfirm?: () => void;
  private confirmPressed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly onClose: () => void) {
    this.shade = scene.add.rectangle(0, 0, 1, VIEW_HEIGHT, 0x0c0806, .76)
      .setOrigin(0).setDepth(DEPTH).setScrollFactor(0).setVisible(false);
    this.panel = scene.add.graphics().setDepth(DEPTH + 1).setScrollFactor(0).setVisible(false);
    this.title = this.text(34, MENU_COLOR.gold, true).setOrigin(.5);
    this.subject = this.text(21, MENU_COLOR.ink).setOrigin(.5);
    this.note = this.text(18, MENU_COLOR.muted).setOrigin(.5);
    this.confirmButton = menuButton(scene, DEPTH + 2, '확인', () => {
      if (this.confirmPressed) this.confirm();
    }, 21)
      .on('pointerdown', () => { this.confirmPressed = true; })
      .on('pointerout', () => { this.confirmPressed = false; })
      .setVisible(false).disableInteractive();
  }

  get isOpen(): boolean { return this.notice !== undefined; }

  show(notice: UpgradeNotice, afterConfirm?: () => void): void {
    if (this.notice) {
      this.queue.push({ notice, afterConfirm });
      return;
    }
    this.present(notice, afterConfirm);
  }

  private present(notice: UpgradeNotice, afterConfirm?: () => void): void {
    this.notice = notice;
    this.afterConfirm = afterConfirm;
    this.confirmPressed = false;
    this.shade.setVisible(true).setInteractive();
    this.panel.setVisible(true);
    this.title.setText(notice.title).setVisible(true);
    this.subject.setText(notice.subject).setVisible(true);
    this.note.setText(notice.note ?? '').setVisible(!!notice.note);
    notice.rows.forEach((entry, index) => {
      const row = this.rows[index] ?? (this.rows[index] = [
        this.text(20, MENU_COLOR.ink, true).setOrigin(0, .5),
        this.text(20, MENU_COLOR.muted).setOrigin(.5),
        this.text(18, MENU_COLOR.gold).setOrigin(.5),
        this.text(23, MENU_COLOR.ink, true).setOrigin(.5),
        this.text(17, GAIN, true).setOrigin(.5),
      ]);
      [entry.label, entry.before, '→', entry.after, entry.change ?? ''].forEach((value, col) => {
        row[col].setText(value).setVisible(true);
      });
    });
    for (let i = notice.rows.length; i < this.rows.length; i++) {
      this.rows[i].forEach(text => text.setVisible(false));
    }
    this.layout(this.scene.scale.gameSize.width);
    const activeRows = this.rows.slice(0, notice.rows.length).flat();
    const contents = [this.panel, this.title, this.subject, this.note, this.confirmButton, ...activeRows];
    this.scene.tweens.killTweensOf(contents);
    contents.forEach(object => object.setAlpha(.4));
    this.scene.tweens.add({ targets: contents, alpha: 1, duration: 220, ease: 'Quad.easeOut' });
  }

  confirm(): void {
    if (!this.notice) return;
    const callback = this.afterConfirm;
    this.notice = undefined;
    this.afterConfirm = undefined;
    const next = this.queue.shift();
    if (next) {
      callback?.();
      this.present(next.notice, next.afterConfirm);
      return;
    }
    this.shade.setVisible(false).disableInteractive();
    this.panel.setVisible(false);
    for (const object of [this.title, this.subject, this.note, this.confirmButton, ...this.rows.flat()]) object.setVisible(false);
    this.confirmButton.disableInteractive();
    callback?.();
    this.onClose();
  }

  layout(width: number): void {
    const notice = this.notice;
    if (!notice) return;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);

    const w = Math.min(680, width - 36);
    const x = (width - w) / 2, center = width / 2;
    const noteHeight = notice.note ? 35 : 0;
    const rowHeight = Math.min(notice.rows.length > 6 ? 38 : 50, Math.floor((VIEW_HEIGHT - 36 - 204 - noteHeight) / notice.rows.length));
    const h = 204 + notice.rows.length * rowHeight + noteHeight;
    const y = (VIEW_HEIGHT - h) / 2;
    drawMenuFrame(this.panel, x, y, w, h);
    const gold = 0xd8ae69;
    this.panel.lineStyle(1, gold, .65);
    this.panel.lineBetween(x + 38, y + 37, center - 27, y + 37);
    this.panel.lineBetween(center + 27, y + 37, x + w - 38, y + 37);
    this.panel.fillStyle(gold)
      .fillTriangle(center - 9, y + 37, center, y + 26, center + 9, y + 37)
      .fillTriangle(center - 9, y + 37, center, y + 48, center + 9, y + 37);
    this.panel.fillStyle(gold, .65).fillCircle(center - 17, y + 37, 2).fillCircle(center + 17, y + 37, 2);
    this.title.setPosition(center, y + 77);
    this.subject.setPosition(center, y + 116);
    notice.rows.forEach((_entry, i) => {
      const top = y + 143 + i * rowHeight;
      drawMenuCard(this.panel, x + 23, top, w - 46, rowHeight - 5, notice.rows.length === 1);
      const anchors = [x + 39, x + w * .49, x + w * .60, x + w * .71, x + w * .88];
      this.rows[i].forEach((text, col) => text.setPosition(anchors[col], top + (rowHeight - 5) / 2));
    });
    const footer = y + h - 32;
    this.note.setPosition(center, footer - 41);
    placeMenuButton(this.panel, this.confirmButton, center, footer, 168, 47, 'primary');
  }

  private text(size: number, color: string, bold = false): Phaser.GameObjects.Text {
    return menuText(this.scene, DEPTH + 2, '', size, color, bold).setVisible(false);
  }
}
