import Phaser from 'phaser';
import { VIEW_HEIGHT } from '../config';
import backgroundUrl from '../assets/title/background.webp';
import { bgmPlayer } from '../audio/bgm';
import { browserRawStorage, browserSlotStorage, browserStorage, loadProgress } from '../entities/saveData';
import {
  SAVE_SLOTS, exportGameSaveJson, getActiveSlot, importGameSaveJson, setActiveSlot, type SaveSlot,
} from '../save/SaveStore';
import { exportTextFile } from '../save/exportFile';
import { BorrowedSave, adoptSharedBorrow } from '../story/borrowedSave';
import { practiceStorage } from '../story/bossPractice';
import { PROLOGUE_SAVE_KEY, shouldPlayPrologue } from '../story/prologue';
import { allSlotSummaries, clearProgressSave, titleSaveSummary, type SlotSummaryEntry, type TitleSaveSummary } from '../story/titleSummary';
import { PauseMenu } from '../ui/PauseMenu';
import { audioScale, loadSettings, saveSettings } from '../ui/settingsData';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
export const TITLE_FADE_MS = 900;

/** 시온의 뒷모습과 에르다인의 풍경. 진행 저장이 있으면 이어하기/새 게임으로 나누어 보여 준다. */
export class TitleScene extends Phaser.Scene {
  private background!: Phaser.GameObjects.Image;
  private decoration!: Phaser.GameObjects.Graphics;
  private title!: Phaser.GameObjects.Text;
  private subtitle!: Phaser.GameObjects.Text;
  private chapter!: Phaser.GameObjects.Text;
  private tagline!: Phaser.GameObjects.Text;
  private saveBadge!: Phaser.GameObjects.Text;
  private startButton!: Phaser.GameObjects.Text;
  private newGameButton!: Phaser.GameObjects.Text;
  private settingsButton!: Phaser.GameObjects.Text;
  private prologueLink!: Phaser.GameObjects.Text;
  private version!: Phaser.GameObjects.Text;
  private slotHeader!: Phaser.GameObjects.Text;
  private slotCards: Array<{
    slot: SaveSlot;
    hit: Phaser.GameObjects.Zone;
    title: Phaser.GameObjects.Text;
    tag: Phaser.GameObjects.Text;
    detail: Phaser.GameObjects.Text;
  }> = [];
  private exportButton!: Phaser.GameObjects.Text;
  private importButton!: Phaser.GameObjects.Text;
  private slotToast!: Phaser.GameObjects.Text;
  private activeSlot: SaveSlot = 0;
  private slotSummaries: SlotSummaryEntry[] = [];
  private slotRect = { x: 0, y: 0, w: 340, h: 374 };
  private hoveredSlot: SaveSlot | null = null;
  private hoveredBackup: '' | 'export' | 'import' = '';
  private menu!: PauseMenu;
  private confirmShade!: Phaser.GameObjects.Rectangle;
  private confirmBox!: Phaser.GameObjects.Graphics;
  private confirmTitle!: Phaser.GameObjects.Text;
  private confirmDesc!: Phaser.GameObjects.Text;
  private confirmYes!: Phaser.GameObjects.Text;
  private confirmNo!: Phaser.GameObjects.Text;
  private confirmOpen = false;
  private saveSummary: TitleSaveSummary | null = null;
  private starting = false;
  private hovered = '';

  constructor() { super('title'); }

  preload(): void {
    if (!this.textures.exists('title-background')) this.load.image('title-background', backgroundUrl);
  }

  create(): void {
    this.starting = false;
    this.hovered = '';
    this.hoveredSlot = null;
    this.hoveredBackup = '';
    this.confirmOpen = false;
    this.slotCards = [];
    const raw = browserRawStorage();
    this.activeSlot = getActiveSlot(raw);
    // 보스 연습·마음 수련 도중 앱을 닫았다가 돌아온 경우, 모든 슬롯의 요약을 읽기 전에 본편 저장부터 복구한다.
    // 먼저 현재 활성 슬롯의 예전 공용 키(PRACTICE_KEY)를 자기 칸으로 옮긴 뒤, 전 슬롯의 미복구 백업을 되돌린다.
    adoptSharedBorrow(browserSlotStorage(this.activeSlot));
    for (const slot of SAVE_SLOTS) {
      new BorrowedSave(practiceStorage(browserSlotStorage(slot))).end();
    }
    const storage = browserStorage();
    const initialSettings = loadSettings(storage);
    bgmPlayer.setVolume(audioScale(initialSettings.bgmVolume));
    bgmPlayer.play('title');
    this.input.once('pointerdown', () => bgmPlayer.unlock());
    this.input.keyboard?.once('keydown', () => bgmPlayer.unlock());

    this.slotSummaries = allSlotSummaries(raw);
    this.saveSummary = this.slotSummaries[this.activeSlot]?.summary ?? titleSaveSummary(storage);
    const hasSave = this.saveSummary !== null;

    this.background = this.add.image(0, 0, 'title-background').setOrigin(0.5);
    this.decoration = this.add.graphics();
    this.chapter = this.text('에르다인 · 첫 번째 이야기', 18, '#dfc48b');
    this.title = this.text('로웬의 하루', 64, '#fff5dc').setFontFamily('Georgia, "Noto Serif KR", serif');
    this.subtitle = this.text('빛과 허무가 깨어나는 곳', 23, '#eadbbf');
    this.tagline = this.text('저 너머, 시온의 이야기가 시작됩니다.', 18, '#c7d4cd');
    this.saveBadge = this.text(this.saveSummary?.summaryText ?? '', 14, '#ecd7a6').setVisible(hasSave);

    this.startButton = this.button(hasSave ? '이어하기' : '시작하기', () => this.start(), true);
    this.newGameButton = this.button('새 게임', () => this.openNewGameConfirm(), false);
    this.newGameButton.setVisible(hasSave);
    this.settingsButton = this.button('설정', () => this.menu.openSettings(), false);
    this.prologueLink = this.text('세계관 프롤로그 다시 보기 ▸', 16, '#d9c598')
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.prologueLink.setColor('#fff0c8'))
      .on('pointerout', () => this.prologueLink.setColor('#d9c598'))
      .on('pointerup', () => this.openPrologue());
    this.version = this.text(`프로토타입 v${__APP_VERSION__}`, 14, '#b9c8be');

    // 우측 저장 슬롯(3칸) & JSON 백업 패널
    this.slotHeader = this.text('저장 슬롯', 17, '#e8c98a').setFontStyle('bold');
    for (const slot of SAVE_SLOTS) {
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => { this.hoveredSlot = slot; this.draw(); })
        .on('pointerout', () => { if (this.hoveredSlot === slot) this.hoveredSlot = null; this.draw(); })
        .on('pointerup', () => this.selectSlot(slot));
      const title = this.text(`슬롯 ${slot + 1}`, 17, '#fff2d2').setFontStyle('bold');
      const tag = this.text('', 13, '#e8c37a').setFontStyle('bold').setOrigin(1, 0);
      const detail = this.text('', 14, '#c7d4cd');
      this.slotCards.push({ slot, hit, title, tag, detail });
    }
    this.exportButton = this.backupButton('백업 내보내기', 'export', () => this.exportCurrentSlot());
    this.importButton = this.backupButton('백업 불러오기', 'import', () => this.importIntoCurrentSlot());
    this.slotToast = this.text('', 13, '#ecd7a6').setOrigin(0.5, 0).setAlign('center');
    this.syncSlotUi();

    // 새 게임 초기화 확인 창
    this.confirmShade = this.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x05090b, 0.72)
      .setOrigin(0).setDepth(30).setInteractive().setVisible(false);
    this.confirmBox = this.add.graphics().setDepth(31).setVisible(false);
    this.confirmTitle = this.text('처음부터 다시 시작할까요?', 26, '#fff2d2').setFontStyle('bold').setOrigin(0.5).setDepth(32).setVisible(false);
    this.confirmDesc = this.text('진행 중인 저장 기록이 초기화됩니다.\n(조작 · 소리 설정은 그대로 유지됩니다)', 16, '#d2cbb8')
      .setAlign('center').setLineSpacing(6).setOrigin(0.5).setDepth(32).setVisible(false);
    this.confirmYes = this.confirmBtn('새로 시작', '#fff0e6', () => this.startNewGame());
    this.confirmNo = this.confirmBtn('취소', '#f1e2c3', () => this.closeNewGameConfirm());

    this.menu = new PauseMenu(this, {
      settings: initialSettings, onResume: () => undefined,
      onSettingsChange: settings => {
        saveSettings(storage, settings);
        bgmPlayer.setVolume(audioScale(settings.bgmVolume));
      },
      canExit: false, onExit: () => undefined, onCharacter: () => false,
    });
    this.input.keyboard?.on('keydown-ENTER', () => { if (!this.menu.isOpen && !this.confirmOpen) this.start(); });
    this.input.keyboard?.on('keydown-SPACE', () => { if (!this.menu.isOpen && !this.confirmOpen) this.start(); });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.confirmOpen) this.closeNewGameConfirm();
      else this.menu.back();
    });
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this));
    this.cameras.main.fadeIn(500, 0, 0, 0);
  }

  private openNewGameConfirm(): void {
    if (this.starting || this.menu.isOpen) return;
    this.confirmDesc.setText(`슬롯 ${this.activeSlot + 1}의 진행 기록이 초기화됩니다.\n(다른 슬롯과 조작 · 소리 설정은 유지됩니다)`);
    this.confirmOpen = true;
    this.setConfirmVisible(true);
    this.drawConfirm();
  }

  private selectSlot(slot: SaveSlot): void {
    if (this.starting || this.menu.isOpen || this.confirmOpen || slot === this.activeSlot) return;
    const raw = browserRawStorage();
    if (!setActiveSlot(raw, slot)) {
      this.showSlotToast(`슬롯 ${slot + 1}을 선택하지 못했어요. 저장소를 확인해 주세요.`, true);
      return;
    }
    this.activeSlot = slot;
    new BorrowedSave(practiceStorage(browserSlotStorage(slot))).end();
    this.refreshSlots();
    this.showSlotToast(`슬롯 ${slot + 1} 선택됨`, false);
  }

  private refreshSlots(): void {
    const raw = browserRawStorage();
    this.slotSummaries = allSlotSummaries(raw);
    this.saveSummary = this.slotSummaries[this.activeSlot]?.summary ?? null;
    this.syncSlotUi();
    this.layout();
  }

  private syncSlotUi(): void {
    const hasSave = this.saveSummary !== null;
    const startH = hasSave ? 78 : 84;
    const subH = hasSave ? 72 : 84;
    this.startButton.setText(hasSave ? '이어하기' : '시작하기')
      .setFixedSize(300, startH).setPadding(26, Math.round((startH - 32) / 2), 0, 0);
    this.newGameButton.setVisible(hasSave)
      .setFixedSize(300, subH).setPadding(26, Math.round((subH - 32) / 2), 0, 0);
    this.settingsButton.setFixedSize(300, subH).setPadding(26, Math.round((subH - 32) / 2), 0, 0);
    this.saveBadge.setText(hasSave ? `슬롯 ${this.activeSlot + 1} · ${this.saveSummary!.summaryText}` : '').setVisible(hasSave);
    for (const card of this.slotCards) {
      const summary = this.slotSummaries[card.slot]?.summary ?? null;
      const selected = card.slot === this.activeSlot;
      card.title.setColor(selected ? '#ffe8b3' : '#e5dcc8');
      card.tag.setText(selected ? '선택됨' : '').setVisible(selected);
      card.detail.setText(summary ? summary.summaryText : '비어 있음')
        .setColor(summary ? (selected ? '#f1e4c6' : '#c7d4cd') : '#8d9b95');
    }
  }

  private showSlotToast(message: string, isError: boolean): void {
    // 파일 창에 다녀오는 사이에 게임을 시작했으면 알릴 화면이 없다.
    if (!this.slotToast.active) return;
    this.slotToast.setText(message).setColor(isError ? '#f2a294' : '#e8d29c').setVisible(!!message);
  }

  private exportCurrentSlot(): void {
    if (this.starting || this.menu.isOpen || this.confirmOpen) return;
    const store = browserSlotStorage(this.activeSlot);
    const json = exportGameSaveJson(store);
    if (!json) {
      this.showSlotToast(`슬롯 ${this.activeSlot + 1}에 내보낼 기록이 없어요.`, true);
      return;
    }
    const slot = this.activeSlot + 1;
    exportTextFile(`lowen-save-slot${slot}.json`, json).then(
      saved => this.showSlotToast(saved ? `슬롯 ${slot} 백업 파일(.json)을 저장했어요.` : '백업을 저장하지 않았어요.', false),
      () => this.showSlotToast('백업 파일을 저장하지 못했어요.', true),
    );
  }

  private importIntoCurrentSlot(): void {
    if (this.starting || this.menu.isOpen || this.confirmOpen) return;
    const targetSlot = this.activeSlot;
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = () => {
        if (this.starting || this.confirmOpen || this.menu.isOpen || !this.scene.isActive() || !this.slotToast.active) return;
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (this.starting || this.confirmOpen || this.menu.isOpen || !this.scene.isActive() || !this.slotToast.active) return;
          const text = typeof reader.result === 'string' ? reader.result : '';
          const store = browserSlotStorage(targetSlot);
          const restored = new BorrowedSave(practiceStorage(store)).end();
          const result = importGameSaveJson(store, text);
          if (!result.ok) {
            if (restored) this.refreshSlots();
            this.showSlotToast(result.error, true);
            return;
          }
          this.refreshSlots();
          this.showSlotToast(`슬롯 ${targetSlot + 1}에 백업을 불러왔어요.`, false);
        };
        reader.onerror = () => {
          if (this.starting || this.confirmOpen || this.menu.isOpen || !this.scene.isActive() || !this.slotToast.active) return;
          this.showSlotToast('백업 파일을 읽지 못했어요.', true);
        };
        reader.readAsText(file, 'utf-8');
      };
      input.click();
    } catch {
      this.showSlotToast('이 환경에서는 파일 선택을 열 수 없어요.', true);
    }
  }

  private closeNewGameConfirm(): void {
    this.confirmOpen = false;
    this.setConfirmVisible(false);
  }

  private setConfirmVisible(v: boolean): void {
    for (const o of [this.confirmShade, this.confirmBox, this.confirmTitle, this.confirmDesc, this.confirmYes, this.confirmNo]) {
      o.setVisible(v);
    }
  }

  private startNewGame(): void {
    if (this.starting) return;
    this.closeNewGameConfirm();
    clearProgressSave(browserStorage());
    this.start();
  }

  private start(): void {
    if (this.starting || this.menu.isOpen || this.confirmOpen) return;
    this.starting = true;
    this.startButton.disableInteractive();
    this.newGameButton.disableInteractive();
    this.settingsButton.disableInteractive();
    this.prologueLink.disableInteractive();
    for (const card of this.slotCards) card.hit.disableInteractive();
    this.exportButton.disableInteractive();
    this.importButton.disableInteractive();
    const storage = browserStorage();
    const hasProgress = loadProgress(storage) !== null;
    let seen = false;
    try { seen = storage?.getItem(PROLOGUE_SAVE_KEY) === 'seen'; } catch { seen = false; }
    const playPrologue = shouldPlayPrologue({ hasProgress, seen });
    const camera = this.cameras.main;
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (playPrologue) this.scene.start('prologue', { next: 'game' });
      else this.scene.start('game', { fromTitle: true });
    });
    camera.fadeOut(TITLE_FADE_MS, 0, 0, 0);
  }

  private openPrologue(): void {
    if (this.starting || this.menu.isOpen || this.confirmOpen) return;
    this.starting = true;
    this.startButton.disableInteractive();
    this.newGameButton.disableInteractive();
    this.settingsButton.disableInteractive();
    this.prologueLink.disableInteractive();
    for (const card of this.slotCards) card.hit.disableInteractive();
    this.exportButton.disableInteractive();
    this.importButton.disableInteractive();
    const camera = this.cameras.main;
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('prologue', { next: 'title' }));
    camera.fadeOut(500, 0, 0, 0);
  }

  private layout(): void {
    const width = this.scale.gameSize.width;
    const scale = Math.max(width / this.background.width, VIEW_HEIGHT / this.background.height);
    this.background.setPosition(width / 2, VIEW_HEIGHT / 2).setScale(scale);
    const left = Math.max(64, width * 0.075);
    const hasSave = this.saveSummary !== null;
    this.chapter.setPosition(left, hasSave ? 124 : 161);
    this.title.setPosition(left - 3, hasSave ? 164 : 204);
    this.subtitle.setPosition(left, hasSave ? 250 : 296);
    this.tagline.setPosition(left, hasSave ? 292 : 341);
    if (hasSave) {
      this.saveBadge.setPosition(left + 4, 336);
      this.startButton.setPosition(left, 372);
      this.newGameButton.setPosition(left, 464);
      this.settingsButton.setPosition(left, 550);
      this.prologueLink.setPosition(left + 4, 636);
    } else {
      this.startButton.setPosition(left, 430);
      this.settingsButton.setPosition(left, 530);
      this.prologueLink.setPosition(left + 4, 632);
    }
    this.version.setPosition(left, VIEW_HEIGHT - 38);

    // 우측 저장 슬롯(3칸) & JSON 백업 배치
    const showSlots = width >= 720;
    const slotW = Math.min(352, Math.max(270, width - (left + 324) - 48));
    const slotH = 386;
    const slotX = width - slotW - Math.max(40, width * 0.055);
    const slotY = 250;
    this.slotRect = { x: slotX, y: slotY, w: slotW, h: slotH };
    this.slotHeader.setPosition(slotX + 18, slotY + 18).setVisible(showSlots);
    const cardW = slotW - 36;
    const cardH = 82;
    this.slotCards.forEach((card, i) => {
      const cx = slotX + 18;
      const cy = slotY + 52 + i * (cardH + 10);
      card.hit.setPosition(cx, cy).setSize(cardW, cardH).setVisible(showSlots);
      card.hit.input?.hitArea.setSize(cardW, cardH);
      card.title.setPosition(cx + 14, cy + 12).setVisible(showSlots);
      card.tag.setPosition(cx + cardW - 14, cy + 14).setVisible(showSlots && card.slot === this.activeSlot);
      card.detail.style.wordWrapWidth = cardW - 28;
      card.detail.style.wordWrapUseAdvanced = true;
      card.detail.setLineSpacing(2).setPosition(cx + 14, cy + 38).setVisible(showSlots);
    });
    const backupW = Math.floor((cardW - 10) / 2);
    const backupY = slotY + 330;
    this.exportButton.setPosition(slotX + 18, backupY).setFixedSize(backupW, 40).setVisible(showSlots);
    this.importButton.setPosition(slotX + 18 + backupW + 10, backupY).setFixedSize(backupW, 40).setVisible(showSlots);
    if (this.slotToast.style.wordWrapWidth !== slotW) this.slotToast.setWordWrapWidth(slotW, true);
    this.slotToast.setPosition(slotX + slotW / 2, slotY + slotH + 10)
      .setVisible(showSlots && !!this.slotToast.text);

    this.draw();
    if (this.confirmOpen) this.drawConfirm();
    this.menu.layout(width);
  }

  private draw(): void {
    const g = this.decoration, width = this.scale.gameSize.width;
    const hasSave = this.saveSummary !== null;
    g.clear();
    const end = Math.min(width * 0.67, 820);
    g.fillGradientStyle(0x061a20, 0x061a20, 0x061a20, 0x061a20, 0.88, 0, 0.88, 0);
    g.fillRect(0, 0, end, VIEW_HEIGHT);
    g.fillGradientStyle(0x081a20, 0x081a20, 0x081a20, 0x081a20, 0, 0, 0.45, 0.45);
    g.fillRect(0, VIEW_HEIGHT - 130, width, 130);
    const x = this.chapter.x;
    g.lineStyle(1, 0xdcc18b, 0.7).lineBetween(x, this.chapter.y - 24, x + 72, this.chapter.y - 24);
    const buttons: Array<[Phaser.GameObjects.Text, boolean, number]> = hasSave
      ? [[this.startButton, true, 78], [this.newGameButton, false, 72], [this.settingsButton, false, 72]]
      : [[this.startButton, true, 84], [this.settingsButton, false, 84]];
    for (const [button, primary, h] of buttons) {
      const hot = this.hovered === button.text;
      g.fillStyle(primary ? (hot ? 0xf4dfae : 0xe0c18a) : (hot ? 0x294442 : 0x132e31), primary ? 1 : 0.92);
      g.fillRoundedRect(button.x, button.y, 300, h, 8);
      g.lineStyle(1, primary ? 0xffeac0 : 0x9f9b7b, hot ? 1 : 0.75);
      g.strokeRoundedRect(button.x, button.y, 300, h, 8);
      const midY = button.y + h / 2;
      g.lineStyle(2, primary ? 0x283630 : 0xd7c79f, 0.9);
      g.lineBetween(button.x + 256, midY, button.x + 274, midY);
      g.lineBetween(button.x + 268, midY - 6, button.x + 274, midY);
      g.lineBetween(button.x + 268, midY + 6, button.x + 274, midY);
    }

    if (width >= 720) {
      const { x: sx, y: sy, w: sw, h: sh } = this.slotRect;
      g.fillStyle(0x0b1a1f, 0.84).fillRoundedRect(sx, sy, sw, sh, 12);
      g.lineStyle(1, 0x9f9b7b, 0.65).strokeRoundedRect(sx, sy, sw, sh, 12);
      g.lineStyle(1, 0xdcc18b, 0.35).lineBetween(sx + 18, sy + 44, sx + sw - 18, sy + 44);
      const cardW = sw - 36;
      const cardH = 82;
      this.slotCards.forEach((card, i) => {
        const cx = sx + 18;
        const cy = sy + 52 + i * (cardH + 10);
        const selected = card.slot === this.activeSlot;
        const hot = this.hoveredSlot === card.slot;
        g.fillStyle(selected ? 0x1e3638 : hot ? 0x182d30 : 0x102226, 0.94).fillRoundedRect(cx, cy, cardW, cardH, 8);
        g.lineStyle(selected ? 2 : 1, selected ? 0xe8c37a : hot ? 0xbdb18e : 0x4c6466, selected ? 0.95 : 0.7)
          .strokeRoundedRect(cx, cy, cardW, cardH, 8);
      });
      const backupW = Math.floor((cardW - 10) / 2);
      const backupY = sy + 330;
      const drawBackupBtn = (bx: number, kind: 'export' | 'import') => {
        const hot = this.hoveredBackup === kind;
        g.fillStyle(hot ? 0x294442 : 0x152c30, 0.94).fillRoundedRect(bx, backupY, backupW, 40, 7);
        g.lineStyle(1, hot ? 0xe8c37a : 0x7e8e88, 0.8).strokeRoundedRect(bx, backupY, backupW, 40, 7);
      };
      drawBackupBtn(sx + 18, 'export');
      drawBackupBtn(sx + 18 + backupW + 10, 'import');
    }
  }

  private drawConfirm(): void {
    const width = this.scale.gameSize.width;
    this.confirmShade.setSize(width, VIEW_HEIGHT);
    const bw = 480, bh = 236, bx = (width - bw) / 2, by = (VIEW_HEIGHT - bh) / 2;
    const g = this.confirmBox.clear();
    g.fillStyle(0x162224, 0.98).fillRoundedRect(bx, by, bw, bh, 12);
    g.lineStyle(2, 0xd9ba84, 0.9).strokeRoundedRect(bx, by, bw, bh, 12);
    this.confirmTitle.setPosition(width / 2, by + 54);
    this.confirmDesc.setPosition(width / 2, by + 114);
    const btnY = by + 186;
    g.fillStyle(0x8e392d, 1).fillRoundedRect(width / 2 - 178, btnY - 24, 160, 48, 8);
    g.lineStyle(1, 0xf2a796, 0.85).strokeRoundedRect(width / 2 - 178, btnY - 24, 160, 48, 8);
    this.confirmYes.setPosition(width / 2 - 98, btnY);
    g.fillStyle(0x25383a, 1).fillRoundedRect(width / 2 + 18, btnY - 24, 160, 48, 8);
    g.lineStyle(1, 0x9f9b7b, 0.85).strokeRoundedRect(width / 2 + 18, btnY - 24, 160, 48, 8);
    this.confirmNo.setPosition(width / 2 + 98, btnY);
  }

  private text(content: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add.text(0, 0, content, { fontFamily: FONT, fontSize: `${size}px`, color, resolution: 2 });
  }

  private confirmBtn(label: string, color: string, onTap: () => void): Phaser.GameObjects.Text {
    return this.text(label, 19, color).setFontStyle('bold').setOrigin(0.5).setDepth(32)
      .setFixedSize(160, 48).setAlign('center').setPadding(0, 12, 0, 0)
      .setInteractive({ useHandCursor: true }).on('pointerup', onTap).setVisible(false);
  }

  private backupButton(label: string, kind: 'export' | 'import', onTap: () => void): Phaser.GameObjects.Text {
    return this.text(label, 15, '#e8dcc2').setFontStyle('bold').setAlign('center').setPadding(0, 10, 0, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => { this.hoveredBackup = kind; this.draw(); })
      .on('pointerout', () => { if (this.hoveredBackup === kind) this.hoveredBackup = ''; this.draw(); })
      .on('pointerup', () => { if (!this.menu.isOpen && !this.confirmOpen && !this.starting) onTap(); });
  }

  private button(label: string, onTap: () => void, primary: boolean): Phaser.GameObjects.Text {
    const h = this.saveSummary ? (primary ? 78 : 72) : 84;
    const padTop = Math.round((h - 32) / 2);
    const button = this.text(label, 25, primary ? '#20312e' : '#f1e2c3')
      .setFontStyle('bold').setFixedSize(300, h).setPadding(26, padTop, 0, 0)
      .setInteractive({ useHandCursor: true });
    button.on('pointerover', () => { this.hovered = button.text; this.draw(); });
    button.on('pointerout', () => { this.hovered = ''; this.draw(); });
    button.on('pointerdown', () => { if (!this.menu?.isOpen && !this.confirmOpen) { this.hovered = button.text; this.draw(); } });
    button.on('pointerup', () => { this.hovered = ''; this.draw(); if (!this.menu.isOpen && !this.confirmOpen && !this.starting) onTap(); });
    return button;
  }
}
