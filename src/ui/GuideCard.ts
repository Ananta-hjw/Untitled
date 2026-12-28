import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { LESSONS, type FightGuide, type Lesson } from '../story/tutorial';
import { MENU_COLOR, drawMenuFrame, menuText } from './menuSkin';

/** 창이 뜬 뒤 이 시간(실제 ms)이 지나기 전의 누름은 받지 않는다: 버튼을 누르던 손이 바로 넘기지 않게 한다. */
export const GUIDE_MIN_SHOW_MS = 700;

/**
 * 초반 전투 가이드의 시스템 안내 창(story/tutorial.ts). 수련 연습이 시작될 때 한 번 떠서 조작법을 쪽마다 알려 준다.
 * 화면을 새로 누를 때만(창이 뜬 뒤 GUIDE_MIN_SHOW_MS가 지나 누르고 뗀 손) 다음 쪽으로 넘어가고, 마지막 쪽에서 닫힌다.
 * 키보드는 Enter·E로 넘긴다. 열려 있는 동안 게임은 멈춘다. 연습하는 동안에는 해당 버튼 둘레에 고리가 반짝인다.
 */
export class GuideCard {
  private readonly scene: Phaser.Scene;
  private readonly blocker: Phaser.GameObjects.Zone;
  private readonly shade: Phaser.GameObjects.Graphics;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly badge: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly page: Phaser.GameObjects.Text;
  private readonly body: Phaser.GameObjects.Text;
  private readonly okButton: Phaser.GameObjects.Text;
  private readonly ring: Phaser.GameObjects.Graphics;
  private onClose?: () => void;
  private lesson?: Lesson | FightGuide;
  private pageIndex = 0;
  private openedAt = 0;
  /** 창이 뜬 뒤에 새로 누른 손인지 */
  private armed = false;
  private width = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.blocker = scene.add.zone(0, 0, 10, VIEW_HEIGHT).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 60).setInteractive();
    this.blocker.on('pointerdown', () => { this.armed = this.ready(); });
    this.blocker.on('pointerup', () => { if (this.armed) this.next(); this.armed = false; });
    this.shade = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 60);
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 61);
    this.badge = menuText(scene, DEPTH_UI + 62, '', 18, '#241a13', true);
    this.title = menuText(scene, DEPTH_UI + 62, '', 34, MENU_COLOR.ink, true);
    this.page = menuText(scene, DEPTH_UI + 62, '', 20, MENU_COLOR.muted, true).setOrigin(1, 0);
    this.body = menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.ink).setLineSpacing(12);
    this.okButton = menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.gold, true).setOrigin(0.5, 0).setAlign('center');
    // 버튼 강조 고리는 메뉴보다 아래, 버튼보다 위에 그린다.
    this.ring = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 30);
    this.hide();
  }

  get isOpen(): boolean { return this.onClose !== undefined; }
  get pageCount(): number { return this.lesson?.pages.length ?? 0; }
  get currentPage(): number { return this.pageIndex; }

  /** 수련 안내(전투 가이드 n/5) 또는 특별한 싸움의 안내(띠 글을 스스로 가진다)를 띄운다. */
  open(lesson: Lesson | FightGuide, onClose: () => void): void {
    this.onClose = onClose;
    this.lesson = lesson;
    this.pageIndex = 0;
    this.openedAt = this.scene.time.now;
    this.armed = false;
    if ('badge' in lesson) this.badge.setText(lesson.badge);
    else {
      const index = LESSONS.findIndex((l) => l.id === lesson.id) + 1;
      this.badge.setText(`전투 가이드 ${index}/${LESSONS.length} · ${lesson.teacher}에게 배우기`);
    }
    this.title.setText(lesson.title);
    for (const o of this.objects()) o.setVisible(true);
    this.showPage();
  }

  /** 키보드(Enter·E)로 넘길 때: 창이 막 뜬 직후가 아니면 다음 쪽으로 */
  confirm(): void {
    if (this.ready()) this.next();
  }

  /** 다음 쪽으로 넘기고, 마지막 쪽이면 닫는다. */
  next(): void {
    if (!this.lesson) return;
    if (this.pageIndex < this.lesson.pages.length - 1) {
      this.pageIndex++;
      this.openedAt = this.scene.time.now;
      this.showPage();
      return;
    }
    this.close();
  }

  close(): void {
    const callback = this.onClose;
    if (!callback) return;
    this.hide();
    callback();
  }

  /** 막 뜬 직후의 누름은 무시하고, 그 뒤로는 "화면을 누르면" 안내를 깜박인다. realMs: 실제 시간 */
  update(realMs: number): void {
    if (!this.isOpen) return;
    const ready = this.ready();
    this.okButton.setVisible(ready).setAlpha(0.55 + 0.45 * (0.5 + 0.5 * Math.sin(realMs / 260)));
  }

  layout(width: number): void {
    this.width = width;
    this.blocker.setSize(width, VIEW_HEIGHT);
    this.blocker.input?.hitArea.setSize(width, VIEW_HEIGHT);
    this.shade.clear().fillStyle(0x080604, 0.65).fillRect(0, 0, width, VIEW_HEIGHT);
    if (!this.isOpen) return;
    const w = Math.min(900, width - 80), left = (width - w) / 2;
    this.body.setWordWrapWidth(w - 80);
    const height = Math.max(400, 174 + this.body.height + 90);
    const top = Math.max(24, (VIEW_HEIGHT - height) / 2);
    const g = this.panel;
    drawMenuFrame(g, left, top, w, height);
    const badgeX = left + 36, badgeY = top + 26;
    const badgeW = this.badge.width + 24, badgeH = 30;
    g.fillStyle(0xe4be79).fillRoundedRect(badgeX, badgeY, badgeW, badgeH, 7);
    g.lineStyle(1, 0xf3d69e).strokeRoundedRect(badgeX, badgeY, badgeW, badgeH, 7);
    this.badge.setPosition(badgeX + 12, badgeY + 4);
    this.page.setPosition(left + w - 36, top + 30);
    this.title.setPosition(left + 36, top + 68);
    g.lineStyle(1, 0x574737).lineBetween(left + 36, top + 124, left + w - 36, top + 124);
    this.body.setPosition(left + 40, top + 146);
    this.okButton.setPosition(left + w / 2, top + height - 56);
  }

  private ringDirty = false;

  /** 연습 중인 버튼 둘레에 반짝이는 고리. 없으면 지운다. realMs: 실제 시간(깜박임용) */
  highlight(target: { x: number; y: number; radius: number } | undefined, realMs: number): void {
    if (!target) {
      if (this.ringDirty) { this.ring.clear(); this.ringDirty = false; }
      return;
    }
    this.ringDirty = true;
    const g = this.ring.clear();
    const pulse = 0.5 + 0.5 * Math.sin(realMs / 160);
    g.lineStyle(6, 0xffe08a, 0.45 + 0.5 * pulse).strokeCircle(target.x, target.y, target.radius + 8 + pulse * 6);
    g.lineStyle(2, 0xffffff, 0.6 * pulse).strokeCircle(target.x, target.y, target.radius + 18 + pulse * 10);
  }

  private ready(): boolean {
    return this.isOpen && this.scene.time.now - this.openedAt >= GUIDE_MIN_SHOW_MS;
  }

  private showPage(): void {
    const lesson = this.lesson;
    if (!lesson) return;
    const last = this.pageIndex >= lesson.pages.length - 1;
    this.page.setText(lesson.pages.length > 1 ? `${this.pageIndex + 1} / ${lesson.pages.length}` : '');
    this.body.setText(lesson.pages[this.pageIndex].map((l) => `• ${l}`).join('\n'));
    this.okButton.setText(last ? '화면을 누르면 닫힙니다' : '화면을 누르면 다음 쪽으로 ▸').setVisible(false);
    this.armed = false;
    this.layout(this.width || this.scene.scale.gameSize.width);
  }

  private objects(): Phaser.GameObjects.Components.Visible[] {
    return [this.blocker, this.shade, this.panel, this.badge, this.title, this.page, this.body, this.okButton];
  }

  private hide(): void {
    this.onClose = undefined;
    this.lesson = undefined;
    for (const o of this.objects()) o.setVisible(false);
  }
}
