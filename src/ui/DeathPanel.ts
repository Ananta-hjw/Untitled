import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import type { DeathReport } from '../combat/damageLog';
import { MENU_COLOR, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

/** 표에 보이는 줄 수 (deathReport의 maxRows와 같다) */
export const DEATH_ROWS = 5;
const ROW_HEIGHT = 38;

/**
 * 시온이 쓰러졌을 때 보여 주는 창: 마지막 일격, 누구에게 몇 번 얼마나 맞았는지, 다시 시작할 곳.
 * 확인(또는 Enter·Space·Esc·뒤로 가기)을 누르면 닫히고 장면이 마지막으로 쉰 곳으로 옮긴다.
 * 열려 있는 동안 게임 시간은 멈춘다(GameScene.menuOpen).
 */
export class DeathPanel {
  private readonly scene: Phaser.Scene;
  private readonly shade: Phaser.GameObjects.Graphics;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly killer: Phaser.GameObjects.Text;
  private readonly header: Phaser.GameObjects.Text[];
  private readonly rows: Phaser.GameObjects.Text[][];
  private readonly total: Phaser.GameObjects.Text[];
  private readonly destination: Phaser.GameObjects.Text;
  /** 쓰러진 자리에 남은 것 (잔광, story/afterglow.ts) */
  private readonly note: Phaser.GameObjects.Text;
  private readonly confirmButton: Phaser.GameObjects.Text;
  private readonly blocker: Phaser.GameObjects.Zone;
  private onConfirm?: () => void;
  private width = 0;
  private shownRows = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // 뒤의 버튼이 눌리지 않게 화면 전체를 막는다.
    this.blocker = scene.add.zone(0, 0, 10, VIEW_HEIGHT).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 60).setInteractive();
    this.shade = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 60);
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 61);
    this.title = menuText(scene, DEPTH_UI + 62, '쓰러졌습니다', 36, MENU_COLOR.danger, true);
    this.killer = menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.gold, true);
    this.header = [
      menuText(scene, DEPTH_UI + 62, '상대', 19, MENU_COLOR.muted, true),
      menuText(scene, DEPTH_UI + 62, '맞은 횟수', 19, MENU_COLOR.muted, true).setOrigin(1, 0),
      menuText(scene, DEPTH_UI + 62, '받은 피해', 19, MENU_COLOR.muted, true).setOrigin(1, 0),
    ];
    this.rows = Array.from({ length: DEATH_ROWS }, () => [
      menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.ink, true),
      menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.muted, true).setOrigin(1, 0),
      menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.danger, true).setOrigin(1, 0),
    ]);
    this.total = [
      menuText(scene, DEPTH_UI + 62, '합계', 23, MENU_COLOR.gold, true),
      menuText(scene, DEPTH_UI + 62, '', 23, MENU_COLOR.gold, true).setOrigin(1, 0),
      menuText(scene, DEPTH_UI + 62, '', 23, MENU_COLOR.danger, true).setOrigin(1, 0),
    ];
    this.destination = menuText(scene, DEPTH_UI + 62, '', 20, MENU_COLOR.muted).setLineSpacing(8);
    this.note = menuText(scene, DEPTH_UI + 62, '', 19, MENU_COLOR.gold).setLineSpacing(6);
    this.confirmButton = menuButton(scene, DEPTH_UI + 62, '확인', () => this.confirm(), 25);
    this.hide();
  }

  get isOpen(): boolean { return this.onConfirm !== undefined; }

  /** destination: 다시 시작할 곳 (예: "마지막으로 쉰 곳(여관)"), note: 쓰러진 자리에 남은 것 */
  open(report: DeathReport, destination: string, onConfirm: () => void, note = ''): void {
    this.onConfirm = onConfirm;
    const k = report.killer;
    this.killer.setText(k ? `마지막 일격 · ${k.name} ${k.level < 0 ? '???' : `Lv. ${k.level}`} · 피해 ${k.damage}` : '마지막 일격 · 알 수 없음');
    this.shownRows = Math.min(DEATH_ROWS, report.rows.length);
    report.rows.slice(0, DEATH_ROWS).forEach((row, i) => {
      const [name, hits, damage] = this.rows[i];
      name.setText(row.level > 0 ? `${row.name}  Lv. ${row.level}` : row.level < 0 ? `${row.name}  ???` : row.name);
      hits.setText(`${row.hits}회`);
      damage.setText(`${row.damage}`);
    });
    this.total[1].setText(`${report.rows.reduce((n, r) => n + r.hits, 0)}회`);
    this.total[2].setText(`${report.total}`);
    this.destination.setText(`확인을 누르면 ${destination}에서 다시 시작합니다.\n체력은 모두 회복됩니다.`);
    this.note.setText(note);
    for (const object of this.objects()) object.setVisible(true);
    this.rows.forEach((row, i) => row.forEach((t) => t.setVisible(i < this.shownRows)));
    this.layout(this.width || this.scene.scale.gameSize.width);
  }

  /** 확인: 창을 닫고 다시 시작한다. */
  confirm(): void {
    const callback = this.onConfirm;
    if (!callback) return;
    this.hide();
    callback();
  }

  layout(width: number): void {
    this.width = width;
    this.blocker.setSize(width, VIEW_HEIGHT);
    this.blocker.input?.hitArea.setSize(width, VIEW_HEIGHT);
    this.shade.clear().fillStyle(0x0a0505, 0.74).fillRect(0, 0, width, VIEW_HEIGHT);
    if (!this.isOpen) return;
    const w = Math.min(820, width - 80), left = (width - w) / 2, top = 24, height = 672;
    const g = this.panel;
    drawMenuFrame(g, left, top, w, height);
    g.lineStyle(1, 0x995348, 0.7).strokeRoundedRect(left + 5, top + 5, w - 10, height - 10, 12);
    this.title.setPosition(left + 36, top + 28);
    this.killer.setPosition(left + 36, top + 84);
    g.lineStyle(1, 0x574737).lineBetween(left + 36, top + 126, left + w - 36, top + 126);
    const colHits = left + w - 220, colDamage = left + w - 40;
    const place = (cells: Phaser.GameObjects.Text[], y: number) => {
      cells[0].setPosition(left + 40, y);
      cells[1].setPosition(colHits, y);
      cells[2].setPosition(colDamage, y);
    };
    place(this.header, top + 140);
    this.rows.forEach((row, i) => {
      const y = top + 178 + i * ROW_HEIGHT;
      if (i < this.shownRows && i % 2 === 0) g.fillStyle(0x261f1b).fillRoundedRect(left + 28, y - 7, w - 56, ROW_HEIGHT, 6);
      place(row, y);
    });
    const totalY = top + 178 + Math.max(1, this.shownRows) * ROW_HEIGHT + 10;
    g.lineStyle(1, 0x574737).lineBetween(left + 36, totalY - 6, left + w - 36, totalY - 6);
    place(this.total, totalY + 4);
    this.note.setPosition(left + 36, top + 418).setWordWrapWidth(w - 72);
    this.destination.setPosition(left + 36, top + 512).setWordWrapWidth(w - 72);
    placeMenuButton(g, this.confirmButton, left + w / 2, top + height - 54, 280, 62, 'primary');
  }

  private objects(): Phaser.GameObjects.Components.Visible[] {
    return [this.blocker, this.shade, this.panel, this.title, this.killer, ...this.header, ...this.rows.flat(), ...this.total, this.note, this.destination, this.confirmButton];
  }

  private hide(): void {
    this.onConfirm = undefined;
    for (const object of this.objects()) object.setVisible(false);
  }
}
