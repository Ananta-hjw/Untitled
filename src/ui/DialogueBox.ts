import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { DialogueLog, sessionDialogueLog } from '../story/dialogueLog';
import type { DialogueLine, Portrait } from '../story/dialogues';
import { GRABEN_ILLUSTRATIONS } from '../world/grabenDetailArt';
import { CHAPTER_FOURTEEN_DOCUMENTS, PORTRAITS, QUEST_ILLUSTRATIONS, preloadDialogue } from './dialogueArt';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

export { preloadDialogue };

/**
 * 화면 아래쪽 대화창.
 *
 * 왼쪽에 화자 그림, 이름표, 한 글자씩 나타나는 대사가 나온다.
 * advance()를 부르면 글자가 다 나오지 않았을 때는 한 번에 보여 주고, 다 나왔으면 다음 줄로 넘어간다.
 * 마지막 줄에서 넘기면 닫힌다. 모든 객체는 처음에 만들어 두고 다시 쓴다.
 */

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

/** 기본 글자 출력 속도 (구두점·말줄임표에서 자연스럽게 숨을 고르므로 기본은 30자/초로 경쾌하게) */
const CHARS_PER_SECOND = 30;
const CHAR_STEP_MS = 1000 / CHARS_PER_SECOND;
const OPEN_FADE_MS = 120;
const PORTRAIT_EASE_MS = 110;

/** 대사 한 줄의 글자별 등장 시각(ms): 쉼표·마침표·말줄임표에서 사람 말처럼 잠깐 숨을 고른다 */
function buildRevealSchedule(text: string): number[] {
  const times: number[] = [];
  let acc = 0;
  for (let i = 0; i < text.length; i++) {
    acc += CHAR_STEP_MS;
    times.push(acc);
    const ch = text[i]!;
    const next = text[i + 1];
    if (ch === '…') acc += 210;
    else if (ch === ',') acc += 90;
    else if (ch === '—') acc += 100;
    else if ((ch === '.' || ch === '?' || ch === '!') && next && next !== '.' && next !== '?' && next !== '!' && next !== '"' && next !== ')' && next !== '」') {
      acc += 165;
    }
  }
  return times;
}
const STORY_PANORAMA_MARGIN = 24;
const PANEL_HEIGHT = 168;
const MARGIN = 22;
const PORTRAIT_HEIGHT = 360;
const PORTRAIT_WIDTH = 220;

const LOG_PAGE_SIZE = 5;

export class DialogueBox {
  private readonly scene: Phaser.Scene;
  private readonly log: DialogueLog;
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly portrait: Phaser.GameObjects.Image;
  private readonly illustration: Phaser.GameObjects.Image;
  private readonly backdrop: Phaser.GameObjects.Image;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly nextMark: Phaser.GameObjects.Text;
  private readonly logButton: Phaser.GameObjects.Text;
  private readonly logShade: Phaser.GameObjects.Rectangle;
  private readonly logPanel: Phaser.GameObjects.Graphics;
  private readonly logTitle: Phaser.GameObjects.Text;
  private readonly logEmpty: Phaser.GameObjects.Text;
  private readonly logRows: Array<{ speaker: Phaser.GameObjects.Text; body: Phaser.GameObjects.Text }> = [];
  private readonly logPrev: Phaser.GameObjects.Text;
  private readonly logNext: Phaser.GameObjects.Text;
  private readonly logPageLabel: Phaser.GameObjects.Text;
  private readonly logClose: Phaser.GameObjects.Text;
  private logOpen = false;
  private logPage = 0;
  private logButtonBounds = { x: 0, y: 0, w: 0, h: 0 };
  private lines: readonly DialogueLine[] = [];
  private index = 0;
  private shown = 0;
  private elapsed = 0;
  private openElapsed = OPEN_FADE_MS;
  private portraitElapsed = PORTRAIT_EASE_MS;
  private lastPortrait?: Portrait;
  private hasAnyPortrait = false;
  private revealAt: number[] = [];
  private onClose?: () => void;
  private onLine?: (index: number) => void;
  private width = 0;

  constructor(scene: Phaser.Scene, log: DialogueLog = sessionDialogueLog) {
    this.scene = scene;
    this.log = log;
    const depth = DEPTH_UI + 20;
    this.shade = scene.add.rectangle(0, 0, 10, 10, 0x000000, 0.35).setOrigin(0).setScrollFactor(0).setDepth(depth).setInteractive();
    this.backdrop = scene.add.image(0, 0, '__DEFAULT').setName('dialogue-backdrop')
      .setScrollFactor(0).setDepth(depth + 0.5).setTint(0xd3d6df);
    this.portrait = scene.add.image(0, 0, PORTRAITS['hero-neutral'].key).setOrigin(0.5, 1).setScrollFactor(0).setDepth(depth + 1);
    this.illustration = scene.add.image(0, 0, '__DEFAULT').setName('dialogue-illustration')
      .setScrollFactor(0).setDepth(depth + 1);
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(depth + 2);
    this.nameText = scene.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#1a1008',
        backgroundColor: '#e8c37a',
        padding: { x: 14, y: 5 },
        resolution: 2,
      })
      .setOrigin(0, 1)
      .setScrollFactor(0)
      .setDepth(depth + 3);
    this.bodyText = scene.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '25px',
        color: '#f5ead2',
        lineSpacing: 8,
        resolution: 2,
      })
      .setScrollFactor(0)
      .setDepth(depth + 3);
    this.nextMark = scene.add
      .text(0, 0, '▼', { fontFamily: FONT, fontSize: '20px', color: '#e8c37a', resolution: 2 })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(depth + 3);
    this.logButton = scene.add
      .text(0, 0, '기록 (H)', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e8c37a',
        backgroundColor: '#261b12',
        padding: { x: 12, y: 5 },
        resolution: 2,
      })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(depth + 4)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.logButton.setColor('#fff2cf'))
      .on('pointerout', () => this.logButton.setColor('#e8c37a'))
      .on('pointerup', () => this.toggleLog());

    const logDepth = depth + 10;
    this.logShade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x070503, 0.78)
      .setOrigin(0).setScrollFactor(0).setDepth(logDepth).setInteractive();
    this.logPanel = scene.add.graphics().setScrollFactor(0).setDepth(logDepth + 1);
    this.logTitle = menuText(scene, logDepth + 2, '대화 기록', 28, MENU_COLOR.gold, true).setOrigin(0, 0.5);
    this.logEmpty = menuText(scene, logDepth + 2, '기록된 대사가 아직 없어요.', 18, MENU_COLOR.muted).setOrigin(0.5);
    for (let i = 0; i < LOG_PAGE_SIZE; i++) {
      this.logRows.push({
        speaker: menuText(scene, logDepth + 2, '', 15, MENU_COLOR.gold, true).setOrigin(0, 0),
        body: menuText(scene, logDepth + 2, '', 14, '#f5ead2').setOrigin(0, 0).setLineSpacing(2),
      });
    }
    this.logPrev = menuButton(scene, logDepth + 2, '◀ 이전', () => this.turnLogPage(-1), 17);
    this.logNext = menuButton(scene, logDepth + 2, '다음 ▶', () => this.turnLogPage(1), 17);
    this.logPageLabel = menuText(scene, logDepth + 2, '', 16, MENU_COLOR.muted, true).setOrigin(0.5);
    this.logClose = menuButton(scene, logDepth + 2, '닫기', () => this.closeLog(), 18);
    this.setLogVisible(false);
    this.setVisible(false);
  }

  get isOpen(): boolean {
    return this.lines.length > 0;
  }

  get isLogOpen(): boolean {
    return this.logOpen;
  }

  /** 포인터가 대화 기록 버튼이나 기록 창 위에 있는지 (전역 대화 넘기기를 막기 위해) */
  isPointerOnControls(x: number, y: number): boolean {
    if (this.logOpen) return true;
    const b = this.logButtonBounds;
    return this.logButton.visible && x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6;
  }

  toggleLog(): void {
    if (!this.isOpen) return;
    if (this.logOpen) this.closeLog();
    else this.openLog();
  }

  openLog(): void {
    if (!this.isOpen) return;
    this.logOpen = true;
    this.logPage = Math.max(0, this.log.pageCount(LOG_PAGE_SIZE) - 1);
    this.setLogVisible(true);
    this.drawLogOverlay();
  }

  closeLog(): void {
    if (!this.logOpen) return;
    this.logOpen = false;
    this.setLogVisible(false);
  }

  private turnLogPage(delta: number): void {
    if (!this.logOpen) return;
    const pages = this.log.pageCount(LOG_PAGE_SIZE);
    const next = Math.max(0, Math.min(pages - 1, this.logPage + delta));
    if (next === this.logPage) return;
    this.logPage = next;
    this.drawLogOverlay();
  }

  open(lines: readonly DialogueLine[], onClose?: () => void, onLine?: (index: number) => void): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.onClose = onClose;
    this.onLine = onLine;
    this.index = 0;
    this.openElapsed = 0;
    this.lastPortrait = undefined;
    this.hasAnyPortrait = lines.some(l => !!l.portrait && this.scene.textures.exists(PORTRAITS[l.portrait].key));
    this.setVisible(true);
    this.showLine();
    this.applyEase();
  }

  /** 탭하거나 키를 눌렀을 때. */
  advance(): void {
    if (!this.isOpen || this.logOpen) return;
    const text = this.lines[this.index].text;
    if (this.shown < text.length) {
      this.shown = text.length;
      this.bodyText.setText(text);
      return;
    }
    this.index++;
    if (this.index >= this.lines.length) {
      this.close();
      return;
    }
    this.showLine();
  }

  close(): void {
    if (!this.isOpen) return;
    this.closeLog();
    this.lines = [];
    this.setVisible(false);
    const onClose = this.onClose;
    this.onClose = undefined;
    this.onLine = undefined;
    onClose?.();
  }

  /** 글자를 하나씩 보여 준다. deltaMs는 화면 갱신 간격. */
  update(deltaMs: number): void {
    if (!this.isOpen) return;
    const text = this.lines[this.index].text;
    this.elapsed += deltaMs;
    const easingOpen = this.openElapsed < OPEN_FADE_MS;
    const easingPortrait = this.portrait.visible && this.portraitElapsed < PORTRAIT_EASE_MS;
    if (easingOpen) this.openElapsed = Math.min(OPEN_FADE_MS, this.openElapsed + deltaMs);
    if (easingPortrait) this.portraitElapsed = Math.min(PORTRAIT_EASE_MS, this.portraitElapsed + deltaMs);
    if (easingOpen || easingPortrait) this.applyEase();
    if (this.shown < text.length) {
      let next = this.shown;
      while (next < text.length && (this.revealAt[next] ?? 0) <= this.elapsed) next++;
      if (next !== this.shown) {
        this.shown = next;
        this.bodyText.setText(text.slice(0, next));
      }
    }
    const done = this.shown >= text.length;
    this.nextMark.setVisible(done).setAlpha(done ? 0.55 + 0.45 * Math.abs(Math.sin(this.elapsed / 260)) : 0);
  }

  layout(width: number, height = VIEW_HEIGHT): void {
    this.width = width;
    this.shade.setSize(width, height);
    this.shade.input?.hitArea.setSize(width, height);
    this.logShade.setSize(width, height);
    this.logShade.input?.hitArea.setSize(width, height);
    if (this.isOpen) this.drawPanel();
    if (this.logOpen) this.drawLogOverlay();
  }

  private showLine(): void {
    this.onLine?.(this.index);
    const line = this.lines[this.index];
    this.log.push(line.speaker, line.text);
    this.shown = 0;
    this.elapsed = 0;
    this.revealAt = buildRevealSchedule(line.text);
    this.bodyText.setText('');
    this.nameText.setText(line.speaker);
    if (line.portrait) {
      const { key } = PORTRAITS[line.portrait];
      if (this.scene.textures.exists(key)) {
        if (this.lastPortrait !== line.portrait) {
          this.portraitElapsed = 0;
          this.lastPortrait = line.portrait;
        }
        this.portrait.setTexture(key).setVisible(true);
        this.portrait.setScale(PORTRAIT_HEIGHT / this.portrait.height);
      } else {
        this.portrait.setVisible(false);
        this.lastPortrait = undefined;
      }
    } else {
      this.portrait.setVisible(false);
      this.lastPortrait = undefined;
    }
    const art = line.illustration && QUEST_ILLUSTRATIONS[line.illustration];
    if (art && this.scene.textures.exists(art.key)) this.illustration.setTexture(art.key).setVisible(true);
    else this.illustration.setVisible(false);
    const backdrop = line.backdrop && GRABEN_ILLUSTRATIONS[line.backdrop];
    if (backdrop && this.scene.textures.exists(backdrop.key)) this.backdrop.setTexture(backdrop.key).setVisible(true);
    else this.backdrop.setVisible(false);
    this.drawPanel();
    this.applyEase();
  }

  private applyEase(): void {
    const openT = Math.min(1, this.openElapsed / OPEN_FADE_MS);
    const panelAlpha = 0.25 + 0.75 * openT;
    this.panel.setAlpha(panelAlpha);
    this.nameText.setAlpha(panelAlpha);
    this.bodyText.setAlpha(panelAlpha);
    this.logButton.setAlpha(panelAlpha);
    this.shade.setAlpha(openT);
    if (this.portrait.visible) {
      const pT = Math.min(1, this.portraitElapsed / PORTRAIT_EASE_MS);
      const ease = 1 - (1 - pT) ** 2;
      const baseX = MARGIN + PORTRAIT_WIDTH / 2 + 10;
      this.portrait.setPosition(baseX - (1 - ease) * 12, VIEW_HEIGHT - MARGIN + 6).setAlpha(panelAlpha * (0.35 + 0.65 * ease));
    }
  }

  private drawPanel(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const illustration = this.lines[this.index]?.illustration;
    const panorama = illustration?.startsWith('chapter16-') || illustration === 'rowen-homecoming' || illustration === 'graben-overlook' || illustration === 'graben-tower-view';
    // 대화 안에 초상화 화자가 있으면 초상화 없는 화자·지문 줄에서도 창 폭을 고정해 좌우 220px 튐을 없앤다.
    const reservePortrait = this.portrait.visible || (this.hasAnyPortrait && !panorama);
    const left = MARGIN + (reservePortrait ? PORTRAIT_WIDTH : 0);
    const right = width - MARGIN;
    const top = VIEW_HEIGHT - MARGIN - PANEL_HEIGHT;
    if (this.backdrop.visible) {
      this.backdrop.setPosition(width / 2, 0).setOrigin(0.5, 0)
        .setScale(Math.max(width / this.backdrop.width, VIEW_HEIGHT / this.backdrop.height));
    }

    const g = this.panel;
    g.clear();
    g.fillStyle(0x140c06, 0.9);
    g.fillRoundedRect(left, top, right - left, PANEL_HEIGHT, 14);
    g.lineStyle(3, 0xe8c37a, 0.85);
    g.strokeRoundedRect(left, top, right - left, PANEL_HEIGHT, 14);

    this.portrait.setPosition(MARGIN + PORTRAIT_WIDTH / 2 + 10, VIEW_HEIGHT - MARGIN + 6);
    if (this.illustration.visible) {
      const illustration = this.lines[this.index].illustration;
      const largeDocument = illustration === 'ren-road-map-open' || illustration === 'linea-symptom-journal' || illustration === 'ancient-letter-copy' || illustration?.startsWith('ruins-tablet-') || illustration === 'graben-rules'
        || illustration === 'graben-roster' || illustration === 'graben-notes' || illustration === 'stone-clad-claw-marks'
        || illustration === 'chapter15-stamped-order' || illustration === 'chapter15-signed-rules'
        || (illustration !== undefined && Object.hasOwn(CHAPTER_FOURTEEN_DOCUMENTS, illustration));
      const rulesBoard = illustration === 'graben-rules';
      const panorama = illustration?.startsWith('chapter16-') || illustration === 'rowen-homecoming' || illustration === 'graben-overlook' || illustration === 'graben-tower-view';
      const gap = panorama ? STORY_PANORAMA_MARGIN : 32;
      const hasGrabenPortrait = illustration?.startsWith('graben-') && this.portrait.visible;
      const artLeft = hasGrabenPortrait ? Math.max(left, MARGIN + PORTRAIT_WIDTH + 24) : left;
      const availableWidth = Math.max(80, right - artLeft - gap);
      const maxWidth = panorama ? availableWidth : Math.min(availableWidth, rulesBoard ? 620 : largeDocument ? 540 : 245);
      const maxHeight = panorama ? top - 2 * gap : rulesBoard ? 400 : largeDocument ? 300 : 236;
      this.illustration.setPosition((artLeft + right) / 2, top - gap - maxHeight / 2)
        .setScale(Math.min(maxWidth / this.illustration.width, maxHeight / this.illustration.height));
    }
    this.nameText.setPosition(left + 22, top + 6);
    this.logButton.setPosition(right - 14, top + 4);
    this.logButtonBounds = {
      x: this.logButton.x - this.logButton.width,
      y: this.logButton.y - this.logButton.height,
      w: this.logButton.width,
      h: this.logButton.height,
    };
    const bodyWrap = right - left - 70;
    if (this.bodyText.style.wordWrapWidth !== bodyWrap) this.bodyText.setWordWrapWidth(bodyWrap, true);
    this.bodyText.setPosition(left + 28, top + 30);
    this.nextMark.setPosition(right - 18, top + PANEL_HEIGHT - 12);
  }

  private drawLogOverlay(): void {
    const width = this.width || this.scene.scale.gameSize.width;
    const panelW = Math.min(width - 64, 880);
    const panelH = 620;
    const x = (width - panelW) / 2;
    const y = (VIEW_HEIGHT - panelH) / 2;
    const right = x + panelW;
    const g = this.logPanel;
    drawMenuFrame(g, x, y, panelW, panelH);
    g.lineStyle(1, 0x574737).lineBetween(x + 24, y + 66, right - 24, y + 66);
    this.logTitle.setPosition(x + 28, y + 36);

    const pages = this.log.pageCount(LOG_PAGE_SIZE);
    const slice = this.log.pageSlice(this.logPage, LOG_PAGE_SIZE);
    this.logEmpty.setPosition(x + panelW / 2, y + panelH / 2 - 20).setVisible(slice.length === 0);

    const rowTop = y + 76;
    const rowH = 88;
    const rowGap = 6;
    const innerW = panelW - 48;
    this.logRows.forEach((row, i) => {
      const entry = slice[i];
      if (!entry) {
        row.speaker.setVisible(false);
        row.body.setVisible(false);
        return;
      }
      const ry = rowTop + i * (rowH + rowGap);
      drawMenuCard(g, x + 24, ry, innerW, rowH);
      row.speaker.setText(entry.speaker).setPosition(x + 38, ry + 6).setVisible(true);
      row.body.style.wordWrapWidth = innerW - 28;
      row.body.style.wordWrapUseAdvanced = true;
      row.body.setText(entry.text).setPosition(x + 38, ry + 25).setVisible(true);
    });

    const footerY = y + panelH - 36;
    const cx = x + panelW / 2;
    const hasPrev = this.logPage > 0;
    const hasNext = this.logPage + 1 < pages;
    placeMenuButton(g, this.logPrev, cx - 102, footerY, 102, 44, hasPrev ? 'quiet' : 'disabled');
    this.logPageLabel.setText(`${this.logPage + 1} / ${pages}`).setPosition(cx, footerY);
    placeMenuButton(g, this.logNext, cx + 102, footerY, 102, 44, hasNext ? 'quiet' : 'disabled');
    placeMenuButton(g, this.logClose, right - 88, footerY, 128, 44, 'primary');
  }

  private setLogVisible(visible: boolean): void {
    for (const o of [this.logShade, this.logPanel, this.logTitle, this.logEmpty, this.logPrev, this.logNext, this.logPageLabel, this.logClose]) {
      o.setVisible(visible);
    }
    for (const row of this.logRows) {
      row.speaker.setVisible(visible);
      row.body.setVisible(visible);
    }
  }

  private setVisible(visible: boolean): void {
    for (const object of [this.shade, this.panel, this.nameText, this.bodyText, this.nextMark, this.logButton]) object.setVisible(visible);
    if (!visible) {
      this.portrait.setVisible(false);
      this.illustration.setVisible(false);
      this.backdrop.setVisible(false);
      this.closeLog();
    }
  }
}
