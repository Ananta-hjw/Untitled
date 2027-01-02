import sparrowDawnUrl from '../assets/chapter16/cards/start.webp?url';
import sparrowEndUrl from '../assets/chapter16/cards/end.webp?url';
import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import festivalEveUrl from '../assets/chapter1/cards/festival-eve.webp?url';
import ferryDawnUrl from '../assets/chapter2/cards/ferry-dawn.webp?url';
import snowyProcessionUrl from '../assets/chapter4/cards/snowy-procession.webp?url';
import springPromiseUrl from '../assets/chapter5/cards/spring-promise.webp?url';
import rowenNightUrl from '../assets/chapter6/cards/rowen-night.webp?url';
import rowenHomecomingUrl from '../assets/chapter6/rowen-homecoming.webp?url';
import ruinsArrivalUrl from '../assets/chapter7/cards/ruins-arrival.webp?url';
import lastLanternUrl from '../assets/chapter8/cards/last-lantern.webp?url';
import wardLanternUrl from '../assets/chapter10/cards/ward-lantern.webp?url';
import grabenDayUrl from '../assets/chapter12/cards/day.webp?url';
import grabenNightUrl from '../assets/chapter12/cards/night.webp?url';
import quarryDayUrl from '../assets/chapter13/cards/quarry-day.webp?url';
import quarryDuskUrl from '../assets/chapter13/cards/quarry-dusk.webp?url';
import gateDawnUrl from '../assets/chapter14/cards/gate-dawn.webp?url';
import windowDawnUrl from '../assets/chapter14/cards/window-dawn.webp?url';
import villageDawnUrl from '../assets/chapter15/cards/start.webp?url';
import villageReliefUrl from '../assets/chapter15/cards/end.webp?url';
import type { ChapterCardId, ChapterCardView } from '../story/chapterCards';
import { GRABEN_ILLUSTRATIONS } from '../world/grabenDetailArt';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const DEPTH = DEPTH_UI + 85;
/** 뒤에 그림을 까는 카드. 그 카드가 뜰 때 불러온다(맵마다 미리 부르면 늘 메모리를 차지한다). */
const CARD_ART: Partial<Record<ChapterCardId, { readonly key: string; readonly url: string }>> = {
  'start-1': { key: 'chapter-card-festival-eve', url: festivalEveUrl },
  'end-2': { key: 'chapter-card-ferry-dawn', url: ferryDawnUrl },
  'start-4': { key: 'chapter-card-snowy-procession', url: snowyProcessionUrl },
  'end-5': { key: 'chapter-card-spring-promise', url: springPromiseUrl },
  'start-6': { key: 'dialogue-rowen-homecoming', url: rowenHomecomingUrl },
  'end-6': { key: 'chapter-card-rowen-night', url: rowenNightUrl },
  'start-7': { key: 'chapter-card-ruins-arrival', url: ruinsArrivalUrl },
  'end-8': { key: 'chapter-card-last-lantern', url: lastLanternUrl },
  'end-10': { key: 'chapter-card-ward-lantern', url: wardLanternUrl },
  'end-11': GRABEN_ILLUSTRATIONS['graben-overlook'],
  'start-12': { key: 'chapter-card-graben-day', url: grabenDayUrl },
  'end-12': { key: 'chapter-card-graben-night', url: grabenNightUrl },
  'start-13': { key: 'chapter-card-quarry-day', url: quarryDayUrl },
  'end-13': { key: 'chapter-card-quarry-dusk', url: quarryDuskUrl },
  'start-14': { key: 'chapter-card-graben-gate-dawn', url: gateDawnUrl },
  'end-14': { key: 'chapter-card-graben-window-dawn', url: windowDawnUrl },
  'start-15': { key: 'chapter-card-sunlit-dawn', url: villageDawnUrl },
  'start-16': { key: 'chapter-card-sparrow-dawn', url: sparrowDawnUrl },
  'end-16': { key: 'chapter-card-sparrow-end', url: sparrowEndUrl },
  'end-15': { key: 'chapter-card-sunlit-relief', url: villageReliefUrl },
};

/** 카드 연출의 시간(ms, 그리는 시계) */
export const CHAPTER_CARD_TIMING = {
  /** 화면이 가라앉는 시간 */
  veilMs: 650,
  /** 장 번호·제목이 떠오르는 때 */
  titleAt: 450,
  /** 해설 첫 줄이 뜨는 때와, 다음 줄까지의 간격 */
  lineAt: 1300,
  lineGapMs: 850,
  /** 정리 줄 사이의 간격 */
  rowGapMs: 380,
  fadeMs: 520,
  /** 이 시간 전에는 눌러도 넘어가지 않는다(카드를 열던 손가락이 바로 넘기지 않게) */
  minShowMs: 1400,
  /** 모두 뜬 뒤 저절로 넘어가기까지 */
  holdMs: 3200,
  /** 끝 카드는 정리를 읽을 시간을 더 준다 */
  endHoldMs: 6500,
  outMs: 420,
  /** 레터박스 막대 높이 */
  barH: 64,
} as const;

/**
 * 장 시작 카드와 장 끝 정리 화면 (story/chapterCards.ts):
 * 시작은 검은 화면에 장 번호·제목·해설 두 줄, 끝은 레터박스와 어둡게 가라앉은 화면에 닫는 해설과 정리 줄.
 * 받은 카드를 차례로 틀고, 누르거나(또는 Enter·Space·E·Esc) 기다리면 넘어간다.
 * 그동안 게임은 멈춰 있고(GameScene이 입력을 막는다) 그리는 시계로만 움직인다.
 */
export class ChapterCardStage {
  private readonly veil: Phaser.GameObjects.Rectangle;
  private art?: Phaser.GameObjects.Image;
  private loadingArt?: { readonly event: string; readonly listener: () => void };
  /** 그림이 깔린 때(카드 시계). 여기서부터 떠오른다 */
  private artFrom = 0;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly rule: Phaser.GameObjects.Graphics;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly lines: Phaser.GameObjects.Text[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly values: Phaser.GameObjects.Text[] = [];
  private readonly hint: Phaser.GameObjects.Text;
  private index = 0;
  private elapsed = 0;
  /** 카드를 거두는 중이면 지난 시간 */
  private leaving?: number;
  /** 지금 카드가 시작할 때의 막과 막대 */
  private veilFrom = 0;
  private barsFrom = 0;
  private bar = 0;
  private done = false;
  private readonly onKey = (event: KeyboardEvent) => {
    if (['Enter', 'Space', 'KeyE', 'Escape'].includes(event.code)) this.press();
  };

  constructor(private readonly scene: Phaser.Scene, private readonly cards: readonly ChapterCardView[], private readonly onFinish: () => void) {
    const text = (size: number, color: string, bold = false) => scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : 'normal', color, align: 'center',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH + 2).setAlpha(0).setResolution(2);
    this.veil = scene.add.rectangle(0, 0, 1, VIEW_HEIGHT, 0x040507, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTH)
      .setAlpha(0).setInteractive().setName('chapter-card-veil');
    this.veil.on('pointerdown', () => this.press());
    this.bars = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this.rule = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 2);
    this.heading = text(22, '#d9b36a', true);
    this.title = text(46, '#f6e7c4', true).setStroke('#0c1218', 5);
    this.hint = text(16, '#8f9a93');
    scene.input.keyboard?.on('keydown', this.onKey);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.veil.setSize(scene.scale.gameSize.width, VIEW_HEIGHT);
    this.show();
  }

  /** 지금 화면에 뜬 카드 (브라우저 테스트가 읽는다) */
  get current(): ChapterCardView | undefined {
    return this.done ? undefined : this.cards[this.index];
  }

  layout(): void {
    this.veil.setSize(this.scene.scale.gameSize.width, VIEW_HEIGHT);
    this.paint();
  }

  update(delta: number): void {
    if (this.done) return;
    if (this.leaving !== undefined) {
      this.leaving += delta;
      if (this.leaving >= CHAPTER_CARD_TIMING.outMs) this.next();
    } else {
      this.elapsed += delta;
      if (this.elapsed >= this.endAt()) this.leave();
    }
    if (!this.done) this.paint();
  }

  /** 누르기: 일찍 넘어간다 */
  press(): void {
    if (this.done || this.leaving !== undefined || this.elapsed < CHAPTER_CARD_TIMING.minShowMs) return;
    this.leave();
  }

  private get card(): ChapterCardView {
    return this.cards[this.index];
  }

  /** 모든 줄이 다 뜨는 때 */
  private shownAt(): number {
    const t = CHAPTER_CARD_TIMING, card = this.card;
    const lines = t.lineAt + (card.lines.length - 1) * t.lineGapMs + t.fadeMs;
    return card.recap.length ? this.rowAt(card.recap.length - 1) + t.fadeMs : lines;
  }

  private rowAt(row: number): number {
    const t = CHAPTER_CARD_TIMING;
    return t.lineAt + this.card.lines.length * t.lineGapMs + row * t.rowGapMs;
  }

  private endAt(): number {
    const t = CHAPTER_CARD_TIMING;
    return this.shownAt() + (this.card.kind === 'end' ? t.endHoldMs : t.holdMs);
  }

  private leave(): void {
    this.leaving = 0;
  }

  private next(): void {
    this.leaving = undefined;
    if (this.index + 1 >= this.cards.length) {
      this.finish();
      return;
    }
    this.index++;
    this.show();
  }

  /** 지금 카드의 글을 넣는다 */
  private show(): void {
    const card = this.card;
    this.elapsed = 0;
    this.veilFrom = this.veil.alpha;
    this.barsFrom = this.bar;
    this.showArt(card);
    this.heading.setText(card.heading);
    this.title.setText(card.title);
    const scene = this.scene;
    const make = (list: Phaser.GameObjects.Text[], count: number, size: number, color: string, origin: number) => {
      while (list.length < count) {
        list.push(scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color })
          .setOrigin(origin, 0.5).setScrollFactor(0).setDepth(DEPTH + 2).setAlpha(0).setResolution(2));
      }
      list.forEach((object, i) => object.setVisible(i < count));
    };
    make(this.lines, card.lines.length, 24, '#dfe6dd', 0.5);
    make(this.labels, card.recap.length, 19, '#b8a57e', 1);
    make(this.values, card.recap.length, 21, '#f1ead8', 0);
    card.lines.forEach((line, i) => this.lines[i].setText(line));
    card.recap.forEach((row, i) => { this.labels[i].setText(row.label); this.values[i].setText(row.value); });
    this.hint.setText(card.kind === 'end' && this.index + 1 >= this.cards.length
      ? '화면을 누르면 계속합니다' : '화면을 누르면 넘어갑니다');
    this.paint();
  }

  /** 카드 뒤의 그림: 있으면 바로 깔고, 없으면 불러온 뒤 천천히 떠오르게 한다 */
  private showArt(card: ChapterCardView): void {
    this.art?.destroy();
    this.art = undefined;
    const source = CARD_ART[card.id];
    if (!source) return;
    const { scene } = this, { key, url } = source;
    this.clearArtLoad();
    const place = () => {
      this.loadingArt = undefined;
      if (this.done || this.card !== card) return;
      this.artFrom = this.elapsed;
      this.art = scene.add.image(0, 0, key).setName('chapter-card-art').setScrollFactor(0).setDepth(DEPTH + 0.5).setAlpha(0);
    };
    if (scene.textures.exists(key)) return place();
    const event = `filecomplete-image-${key}`;
    this.loadingArt = { event, listener: place };
    scene.load.once(event, place);
    scene.load.image(key, url).start();
  }

  private clearArtLoad(): void {
    if (!this.loadingArt) return;
    this.scene.load.off(this.loadingArt.event, this.loadingArt.listener);
    this.loadingArt = undefined;
  }

  private fade(at: number): number {
    return Phaser.Math.Clamp((this.elapsed - at) / CHAPTER_CARD_TIMING.fadeMs, 0, 1);
  }

  private paint(): void {
    const t = CHAPTER_CARD_TIMING, card = this.card, width = this.scene.scale.gameSize.width, h = VIEW_HEIGHT;
    const last = this.index + 1 >= this.cards.length;
    const out = this.leaving === undefined ? 1 : 1 - this.leaving / t.outMs;
    const veilIn = Phaser.Math.Clamp(this.elapsed / t.veilMs, 0, 1);
    const veilTarget = card.kind === 'start' ? 1 : 0.92;
    // 마지막 카드를 거두면 막도 걷힌다. 다음 카드가 있으면 막은 그대로 이어진다.
    const veil = (this.veilFrom + (veilTarget - this.veilFrom) * veilIn) * (last ? out : 1);
    this.veil.setAlpha(veil);
    if (this.art) {
      const scale = Math.max(width / this.art.width, h / this.art.height);
      this.art.setPosition(width / 2, h / 2).setScale(scale).setAlpha(0.34 * Phaser.Math.Clamp((this.elapsed - this.artFrom) / t.veilMs, 0, 1) * out);
    }
    const barTarget = card.kind === 'end' ? 1 : 0;
    this.bar = (this.barsFrom + (barTarget - this.barsFrom) * veilIn) * (last ? out : 1);
    const barH = t.barH * this.bar;
    this.bars.clear();
    if (barH > 0.5) this.bars.fillStyle(0x000000, 1).fillRect(0, 0, width, barH).fillRect(0, h - barH, width, barH);

    const end = card.kind === 'end', cx = width / 2;
    // 끝 카드는 정리 줄이 들어갈 자리만큼 제목을 위로 올린다.
    const top = end ? h * 0.2 + Math.max(0, 4 - card.recap.length) * 14 : h * 0.34;
    const titleIn = this.fade(t.titleAt) * out;
    this.heading.setPosition(cx, top).setAlpha(titleIn);
    this.title.setPosition(cx, top + 54).setAlpha(titleIn);
    const ruleW = Math.min(360, width * 0.4) * titleIn;
    this.rule.clear().lineStyle(2, 0xc9a35a, 0.9 * titleIn).lineBetween(cx - ruleW / 2, top + 94, cx + ruleW / 2, top + 94);
    card.lines.forEach((_, i) => {
      this.lines[i].setPosition(cx, top + 132 + i * 40).setAlpha(this.fade(t.lineAt + i * t.lineGapMs) * out)
        .setFontSize(end ? 22 : 24).setColor(end ? '#cfd8cf' : '#dfe6dd');
    });
    const rowsTop = top + 132 + card.lines.length * 40 + 22;
    card.recap.forEach((_, i) => {
      const a = this.fade(this.rowAt(i)) * out, y = rowsTop + i * 38, slide = (1 - this.fade(this.rowAt(i))) * 16;
      this.labels[i].setPosition(cx - 18 - slide, y).setAlpha(a);
      this.values[i].setPosition(cx + 18 + slide, y).setAlpha(a);
    });
    const hintIn = Phaser.Math.Clamp((this.elapsed - this.shownAt()) / t.fadeMs, 0, 1) * out;
    this.hint.setPosition(cx, h - Math.max(barH, 0) - 34).setAlpha(0.85 * hintIn);
  }

  private finish(): void {
    if (this.done) return;
    this.destroy();
    this.onFinish();
  }

  private destroy(): void {
    if (this.done) return;
    this.done = true;
    this.clearArtLoad();
    this.scene.input.keyboard?.off('keydown', this.onKey);
    this.art?.destroy();
    for (const object of [this.veil, this.bars, this.rule, this.heading, this.title, this.hint, ...this.lines, ...this.labels, ...this.values]) object.destroy();
  }
}
