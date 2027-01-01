import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';

/** 확인 대화창. 휴식 효과와 다음 시작 위치를 본 뒤 선택한다. 게임 시간은 멈춘다. */
import type { ChoicePrompt } from '../story/choicePrompts';
export type { ChoicePrompt };
const FESTIVAL: ChoicePrompt = {
  title: '축제 전야',
  text: '축제 전야를 시작할까요?\n잔치가 끝나면 밤으로 넘어갑니다.\n남은 마을 의뢰와 탐색은 먼저 마쳐도 좋습니다.',
  yes: '잔치 시작', no: '더 둘러보기',
  hint: '준비가 끝났다면 잔치에 참여하세요.',
};

/** 고르기 창의 한 항목 */
export interface ChoiceOption { label: string; onPick: () => void }
const MAX_OPTIONS = 6;
/** 긴 문장 선택지를 넉넉한 높이로 쌓을 수 있는 줄 수 */
const WIDE_ROWS_ROOMY = 5;

export class StoryChoice {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly art: Phaser.GameObjects.Image;
  private readonly title: Phaser.GameObjects.Text;
  private readonly text: Phaser.GameObjects.Text;
  private readonly summary: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly yes: Phaser.GameObjects.Text;
  private readonly no: Phaser.GameObjects.Text;
  /** 셋째 버튼 (prompt.extra가 있을 때만) */
  private readonly extra: Phaser.GameObjects.Text;
  private extraCallback?: () => void;
  /** 여러 사람 가운데 대화할 사람을 고르는 버튼들(pick) */
  private readonly options: Phaser.GameObjects.Text[] = [];
  private picks: ChoiceOption[] = [];
  private readonly scene: Phaser.Scene;
  private callback?: () => void;
  private cancelCallback?: () => void;
  private width = 0;
  private hasSummary = false;
  private campfire = false;

  constructor(scene: Phaser.Scene, private readonly onClose: () => void) {
    this.scene = scene;
    this.shade = scene.add.rectangle(0, 0, 10, VIEW_HEIGHT, 0x080604, 0.72).setOrigin(0).setScrollFactor(0)
      .setDepth(DEPTH_UI + 60).setInteractive();
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 61);
    this.art = scene.add.image(0, 0, '__DEFAULT').setScrollFactor(0).setDepth(DEPTH_UI + 62)
      .setName('story-choice-art').setVisible(false);
    this.title = menuText(scene, DEPTH_UI + 62, '', 34, MENU_COLOR.gold, true);
    this.text = menuText(scene, DEPTH_UI + 62, '', 23, MENU_COLOR.ink).setLineSpacing(12);
    this.summary = menuText(scene, DEPTH_UI + 62, '', 22, MENU_COLOR.gold, true).setLineSpacing(18);
    this.hint = menuText(scene, DEPTH_UI + 62, '', 18, MENU_COLOR.muted);
    this.yes = menuButton(scene, DEPTH_UI + 62, '', () => this.accept(), 24);
    this.no = menuButton(scene, DEPTH_UI + 62, '', () => this.cancel(), 24);
    this.extra = menuButton(scene, DEPTH_UI + 62, '', () => this.acceptExtra(), 22);
    for (let i = 0; i < MAX_OPTIONS; i++) this.options.push(menuButton(scene, DEPTH_UI + 62, '', () => this.choose(i), 23));
    this.hide();
  }

  get isOpen(): boolean { return this.callback !== undefined; }

  /** onCancel: 아니오(취소·Esc·뒤로 가기)를 골랐을 때, onExtra: 셋째 버튼(prompt.extra)을 골랐을 때 */
  open(callback: () => void, prompt: ChoicePrompt = FESTIVAL, onCancel?: () => void, onExtra?: () => void): void {
    this.callback = callback;
    this.cancelCallback = onCancel;
    this.extraCallback = prompt.extra ? onExtra : undefined;
    this.hasSummary = !!prompt.summary;
    this.campfire = prompt.presentation === 'campfire';
    this.title.setText(prompt.title ?? '확인');
    this.text.setText(prompt.text);
    this.summary.setText(prompt.summary ?? '');
    this.hint.setText(prompt.hint ?? '선택 후 계속 진행합니다.');
    this.yes.setText(prompt.yes);
    this.extra.setText(prompt.extra ?? '');
    this.no.setText(prompt.no);
    this.picks = [];
    this.art.setVisible(false);
    for (const object of this.objects()) object.setVisible(true);
    this.summary.setVisible(this.hasSummary);
    this.extra.setVisible(!!this.extraCallback);
    this.hint.setVisible(!this.campfire);
    for (const button of this.options) button.setVisible(false);
    this.layout(this.width || this.scene.scale.gameSize.width);
  }

  /**
   * 여러 사람이 한자리에 모여 있을 때 대화할 사람을 고른다(가까운 순서, 최대 6명).
   * Enter는 첫 번째(가장 가까운) 사람, 취소·Esc·뒤로 가기는 닫기.
   */
  pick(options: readonly ChoiceOption[], title = '누구와 이야기할까요?', hint = '가까이 있는 사람이 여럿이에요. 이야기할 사람을 고르세요.', art?: string): void {
    this.picks = options.slice(0, MAX_OPTIONS);
    if (this.picks.length === 0) return;
    this.callback = this.picks[0].onPick;
    this.cancelCallback = undefined;
    this.extraCallback = undefined;
    this.hasSummary = false;
    this.campfire = false;
    this.title.setText(title);
    this.text.setText('');
    this.hint.setText(hint);
    this.no.setText('취소');
    const illustrated = !!art && this.scene.textures.exists(art) && !this.picks.some(p => p.label.length > 18);
    this.art.setVisible(illustrated);
    if (illustrated) this.art.setTexture(art);
    for (const object of this.objects()) object.setVisible(true);
    this.summary.setVisible(false);
    this.yes.setVisible(false);
    this.extra.setVisible(false);
    this.options.forEach((button, i) => button.setText(this.picks[i]?.label ?? '').setVisible(i < this.picks.length));
    this.layout(this.width || this.scene.scale.gameSize.width);
  }

  /** 고르기 창에서 몇 번째 사람을 골랐는지 */
  choose(index: number): void {
    const option = this.picks[index];
    if (!option || !this.isOpen) return;
    this.hide();
    option.onPick();
    if (!this.isOpen) this.onClose();
  }

  accept(): void {
    this.cancelCallback = undefined;
    const callback = this.callback;
    if (!callback) return;
    this.hide();
    this.onClose();
    callback();
  }

  /** 셋째 버튼을 골랐다 */
  acceptExtra(): void {
    const callback = this.extraCallback;
    if (!callback || !this.isOpen) return;
    this.cancelCallback = undefined;
    this.hide();
    this.onClose();
    callback();
  }

  cancel(): void {
    if (!this.isOpen) return;
    const onCancel = this.cancelCallback;
    this.cancelCallback = undefined;
    this.hide();
    this.onClose();
    onCancel?.();
  }

  layout(width: number): void {
    this.width = width;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);
    if (!this.isOpen) return;
    this.shade.setFillStyle(0x080604, this.campfire ? 0.17 : 0.72);
    if (this.campfire) {
      this.layoutCampfire(width);
      return;
    }
    this.title.setFontSize(34);
    this.text.setFontSize(23);
    const w = Math.min(860, width - 80), left = (width - w) / 2, top = 88, height = 544;
    const g = this.panel;
    drawMenuFrame(g, left, top, w, height);
    g.lineStyle(1, 0x574737).lineBetween(left + 36, top + 98, left + w - 36, top + 98);
    this.title.setPosition(left + 36, top + 34);
    this.text.setPosition(left + 36, top + 124).setWordWrapWidth(w - 72);
    if (this.hasSummary) {
      drawMenuCard(g, left + 28, top + 206, w - 56, 148, false);
      this.summary.setPosition(left + 48, top + 228).setWordWrapWidth(w - 96);
    }
    const wideList = this.picks.some(p => p.label.length > 18);
    // 짧은 이름 여섯은 두 칸씩 세 줄이라 안내 글을 취소 버튼 위로 올려 둔다.
    const illustrated = this.art.visible;
    const hintY = illustrated ? 405 : wideList && this.picks.length > WIDE_ROWS_ROOMY ? 428 : this.picks.length > 4 ? 414 : 382;
    this.hint.setPosition(left + 36, top + hintY).setWordWrapWidth(w - 72);
    if (illustrated) this.art.setPosition(left + w / 2, top + 165)
      .setScale(Math.min((w - 80) / this.art.width, 124 / this.art.height));
    const buttonWidth = (w - 88) / 2;
    if (this.picks.length > 0) {
      if (wideList) {
        // 긴 문장 선택지(예: 그라벤 성벽 조항)는 한 열 전체 폭으로 쌓아 글자가 잘리지 않게 한다.
        const fullWidth = w - 72, count = this.picks.length;
        // 여섯 줄이면 안내 글과 취소 버튼을 덮지 않게 줄을 낮춘다.
        const btnH = count <= 4 ? 64 : count <= WIDE_ROWS_ROOMY ? 52 : 46, gap = count <= WIDE_ROWS_ROOMY ? 8 : 6, fontSize = count <= 4 ? 19 : 17;
        const firstCy = top + 110 + btnH / 2;
        this.options.forEach((button, i) => {
          if (i >= count) { button.setVisible(false); return; }
          const cy = firstCy + i * (btnH + gap);
          button.setFontSize(fontSize).setWordWrapWidth(fullWidth - 28);
          placeMenuButton(g, button, left + w / 2, cy, fullWidth, btnH, 'primary');
          const lines = button.getWrappedText().length;
          const padTop = Math.max(4, Math.floor((btnH - lines * fontSize * 1.3) / 2));
          button.setPadding(14, padTop, 14, 0);
        });
        this.yes.setVisible(false);
        placeMenuButton(g, this.no, left + w / 2, top + 482, Math.min(300, buttonWidth), 58, 'quiet');
      } else {
        // 고르기: 두 칸으로 이름 버튼을 놓는다. 다섯부터는 세 줄이라 조금 위에서 시작한다.
        const first = illustrated ? 257 : this.picks.length > 4 ? 152 : 180;
        const rowStep = illustrated ? 51 : 92;
        this.options.forEach((button, i) => {
          if (i >= this.picks.length) { button.setVisible(false); return; }
          const cx = left + 36 + buttonWidth / 2 + (i % 2) * (16 + buttonWidth);
          const cy = top + first + Math.floor(i / 2) * rowStep;
          button.setFontSize(23).setWordWrapWidth(0);
          placeMenuButton(g, button, cx, cy, buttonWidth, illustrated ? 43 : 74, 'primary');
        });
        this.yes.setVisible(false);
        placeMenuButton(g, this.no, left + w / 2, top + 474, Math.min(300, buttonWidth), 66, 'quiet');
      }
    } else {
      for (const button of this.options) button.setVisible(false);
      const row = this.extraCallback ? [this.no, this.extra, this.yes] : [this.no, this.yes];
      const each = (w - 72 - 16 * (row.length - 1)) / row.length;
      row.forEach((button, i) =>
        placeMenuButton(g, button, left + 36 + each / 2 + i * (each + 16), top + 474, each, 72, button === this.yes ? 'primary' : 'quiet'));
    }
  }

  /** 질문을 화면 아래에 두어 선택하는 동안에도 불가의 인물을 가리지 않는다. */
  private layoutCampfire(width: number): void {
    const w = Math.min(760, width - 48), left = (width - w) / 2, top = VIEW_HEIGHT - 199;
    drawMenuFrame(this.panel, left, top, w, 175);
    this.title.setFontSize(24).setPosition(left + 27, top + 20);
    this.text.setFontSize(20).setWordWrapWidth(w - 54).setPosition(left + 27, top + 56);
    const buttonWidth = (w - 66) / 2;
    placeMenuButton(this.panel, this.yes, left + 26 + buttonWidth / 2, top + 125, buttonWidth, 56, 'primary');
    placeMenuButton(this.panel, this.no, left + 40 + buttonWidth * 1.5, top + 125, buttonWidth, 56, 'primary');
  }

  private objects(): Phaser.GameObjects.Components.Visible[] {
    return [this.shade, this.panel, this.title, this.text, this.summary, this.hint, this.yes, this.no, this.extra];
  }

  private hide(): void {
    this.callback = undefined;
    this.extraCallback = undefined;
    this.picks = [];
    this.art.setVisible(false);
    for (const object of [...this.objects(), ...this.options]) object.setVisible(false);
  }
}
