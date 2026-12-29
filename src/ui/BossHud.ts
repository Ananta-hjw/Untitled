import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { BOSS, type BossPhase } from '../combat/bossPattern';
import {
  BOSS_CARD, BOSS_FINALE, DEFAULT_BOSS_EPITHET, bossRankLabel, cardAlpha, letterboxAmount, type BossRank, type BossTitle,
} from '../combat/bossTitles';
import type { PaintTurns } from '../core/paintTurns';
import { restyle } from './restyle';
import { sceneTurns } from './sceneTurns';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
/** 화면 위쪽, 왼쪽 HUD(체력·구슬)와 오른쪽 미니맵 사이의 빈 띠에 막대를 둔다 */
const BAR_Y = 40;
const BAR_HEIGHT = 16;
const STAGGER_GAP = 4;
const STAGGER_HEIGHT = 9;
const BAR_LEFT = 505;
const BAR_RIGHT_MARGIN = 265;
/** 등장 경고가 다 나타날 때까지 */
const WARN_FADE_IN_MS = 200;
/** 이름 카드(등장·쓰러뜨림)의 이름 줄 높이: 주인공(화면 가운데)과 아래쪽 전투 버튼 사이 */
const CARD_Y = VIEW_HEIGHT * 0.67;
const CARD_TITLE_WIDTH = 536;

interface BossCardTheme { field: number; bronze: number; ink: string; weight: number }
/** 낮은 등급의 차분한 금속빛에서 사령관의 백금빛과 진홍으로 강도를 높인다. */
const THEMES: Record<BossRank | 'neutral', BossCardTheme> = {
  neutral:   { field: 0x17191a, bronze: 0x828e91, ink: '#d6e0df', weight: 1 },
  low:       { field: 0x1c1915, bronze: 0x9b865f, ink: '#e4d3b5', weight: 1 },
  mid:       { field: 0x23180e, bronze: 0xd9a65d, ink: '#ffe0a7', weight: 2 },
  high:      { field: 0x211327, bronze: 0xb18add, ink: '#efd9ff', weight: 3 },
  supreme:   { field: 0x260e17, bronze: 0xd95368, ink: '#ffc4cf', weight: 4 },
  commander: { field: 0x190b13, bronze: 0xe35962, ink: '#fff0cf', weight: 5 },
};
const cardTheme = (title?: BossTitle): BossCardTheme => THEMES[title?.rank ?? 'neutral'];

/**
 * 보스 화면 표시: 나타나기 전의 "보스 등장" 경고(붉은 띠와 깜박이는 글)와, 싸우는 동안 화면 위 가운데의 체력 막대.
 * 경고의 깜박임은 장면의 게임 시계로 움직여 일시정지·대화 중에는 멈춘다.
 */
/** 체력 막대 위의 이름 */
const barText = (name: string, level: number): string => `${name}  Lv. ${level}`;

export class BossHud {
  private readonly scene: Phaser.Scene;
  private readonly turns: PaintTurns;
  private readonly warnBands: Phaser.GameObjects.Graphics;
  private readonly warnTitle: Phaser.GameObjects.Text;
  private readonly warnName: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly barName: Phaser.GameObjects.Text;
  private readonly damageLabel: Phaser.GameObjects.Text;
  private readonly staggerLabel: Phaser.GameObjects.Text;
  private hpGhostRatio = 1;
  private hpGhostTween?: Phaser.Tweens.Tween;
  private recentDamage = 0;
  private damageFadeTimer?: Phaser.Time.TimerEvent;
  /** 결정타·쓰러뜨림 때 위아래로 밀려드는 검은 띠 (전투 버튼 아래에 그린다) */
  private readonly letterbox: Phaser.GameObjects.Graphics;
  /** 이름 카드의 장식선과 결정타의 참격선 */
  private readonly cardLines: Phaser.GameObjects.Graphics;
  private readonly cardRank: Phaser.GameObjects.Text;
  private readonly cardTop: Phaser.GameObjects.Text;
  private readonly cardName: Phaser.GameObjects.Text;
  private readonly cardLine: Phaser.GameObjects.Text;
  /** 지금 떠 있는 이름 카드 (등장 또는 쓰러뜨림), 시작 시각은 게임 시계 */
  private card?: { kind: 'title' | 'finale'; start: number; theme: BossCardTheme };
  private width = 0;
  private warnStart?: number;
  private warningTheme = THEMES.neutral;
  /** 경고가 끝나기 전에 미리 그려 둘 이름 카드의 글자 */
  private upcoming: Array<() => void> = [];
  private holdout?: { progress: number; label: string; detail: string; markers?: readonly number[] };
  private shown?: {
    name: string; hp: number; maxHp: number; phase: BossPhase;
    stagger: number; maxStagger: number; stunned: boolean; stunRatio: number;
    regenerating: boolean; regenPulse: number;
  };

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.turns = sceneTurns(scene);
    this.warnBands = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 40);
    this.warnTitle = scene.add.text(0, VIEW_HEIGHT / 2 - 34, '보스 등장', {
      fontFamily: FONT, fontSize: '31px', fontStyle: 'bold', color: '#ffe6cf',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 41).setResolution(2);
    this.warnName = scene.add.text(0, VIEW_HEIGHT / 2 + 38, '', {
      fontFamily: FONT, fontSize: '18px', color: '#ece1d0',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 41).setResolution(2);
    this.bar = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 20);
    this.barName = scene.add.text(0, BAR_Y - 6, '', {
      fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffd9cf', stroke: '#1a0505', strokeThickness: 5,
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH_UI + 21).setResolution(2);
    this.damageLabel = scene.add.text(0, BAR_Y - 6, '', {
      fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffeaa6', stroke: '#1c0c04', strokeThickness: 5,
    }).setOrigin(1, 1).setScrollFactor(0).setDepth(DEPTH_UI + 22).setResolution(2).setVisible(false);
    this.staggerLabel = scene.add.text(0, BAR_Y + BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT + 3, '', {
      fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#f5d87a', stroke: '#1a1004', strokeThickness: 4,
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(DEPTH_UI + 21).setResolution(2);
    this.letterbox = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI - 2).setVisible(false);
    this.cardLines = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 30).setVisible(false);
    this.cardRank = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '17px', fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 31).setResolution(2).setVisible(false);
    this.cardTop = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '19px', color: '#d7cdbf',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 31).setResolution(2).setVisible(false);
    this.cardName = scene.add.text(0, CARD_Y, '', {
      fontFamily: FONT, fontSize: '43px', fontStyle: 'bold', color: '#fff4e6', stroke: '#140e11', strokeThickness: 2,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 31).setResolution(2).setVisible(false);
    this.cardLine = scene.add.text(0, CARD_Y + 50, '', {
      fontFamily: FONT, fontSize: '19px', color: '#d7cdbf',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 31).setResolution(2).setVisible(false);
    this.hideWarning();
    this.hideBar();
    this.layout(scene.scale.gameSize.width);
  }

  /** 이름 카드가 떠 있다 (화면 테스트가 읽는다) */
  get cinematic(): 'title' | 'finale' | undefined {
    return this.card?.kind;
  }

  /** 이름 카드의 글자들. 이미 같은 글자면 다시 그리지 않는다. */
  private titleTexts(name: string, title: BossTitle): Array<() => void> {
    return [
      () => restyle(this.cardRank, bossRankLabel(title), { color: cardTheme(title).ink }),
      () => restyle(this.cardTop, title.epithet, { color: '#dfd4c6' }),
      () => restyle(this.cardName, name),
    ];
  }

  /** 등급과 개체 구분, 이름, 칭호 순서로 표시한다. */
  showTitleCard(name: string, title: BossTitle, now: number): void {
    const theme = cardTheme(title);
    this.card = { kind: 'title', start: now, theme };
    for (const write of this.titleTexts(name, title)) write();
    this.cardLine.setText('');
    this.update(now);
  }

  /** 보스를 쓰러뜨렸다: 위아래 띠가 들어오고 「격파」와 이름, 그 아래 칭호를 띄운다. */
  showFinale(name: string, title: BossTitle, now: number): void {
    const theme = cardTheme(title);
    this.card = { kind: 'finale', start: now, theme };
    this.cardRank.setText('');
    this.cardTop.setText('격 파').setColor(theme.ink);
    this.cardName.setText(name);
    this.cardLine.setText(title.epithet);
    this.update(now);
  }

  /** 매 프레임 (게임 시계): 이름 카드를 그리고, 끝나면 거둔다. 일시정지 중에는 멈춰 있다. */
  update(now: number): void {
    if (!this.card && !this.letterbox.visible && !this.cardLines.visible) return;
    const w = this.width;
    this.cardLines.clear();
    const box = this.letterbox.clear();
    let bars = 0;
    let barRatio = 0;
    let drew = false;

    const card = this.card;
    if (card) {
      const finale = card.kind === 'finale';
      const total = finale ? BOSS_FINALE.ms : BOSS_CARD.titleMs;
      const t = now - card.start;
      if (t >= total) this.hideCard();
      else {
        const alpha = finale
          ? cardAlpha(t, total, BOSS_FINALE.fadeInMs, BOSS_FINALE.fadeOutMs)
          : cardAlpha(t, total, BOSS_CARD.fadeInMs, BOSS_CARD.fadeOutMs);
        if (finale) {
          bars = letterboxAmount(t, total, BOSS_FINALE.slideMs);
          barRatio = BOSS_FINALE.barRatio;
        }
        const rise = (1 - Math.min(1, t / (finale ? BOSS_FINALE.fadeInMs : BOSS_CARD.fadeInMs))) ** 3 * 15;
        this.drawNameCard(card.theme, finale, CARD_Y + rise, alpha);
        drew = true;
      }
    }

    if (bars > 0) {
      const h = VIEW_HEIGHT * barRatio * bars;
      box.fillStyle(0x050304, 0.92).fillRect(0, 0, w, h).fillRect(0, VIEW_HEIGHT - h, w, h);
    }
    this.letterbox.setVisible(bars > 0);
    this.cardLines.setVisible(drew);
  }

  private drawNameCard(theme: BossCardTheme, finale: boolean, y: number, alpha: number): void {
    const x = this.width / 2;
    const w = Math.min(CARD_TITLE_WIDTH + 12 * theme.weight, this.width - 48);
    const hasRank = !finale && this.cardRank.text !== '';
    const hasKicker = hasRank || finale;
    const top = y - (hasKicker ? 65 : 46);
    const bottom = y + 68;
    this.drawPlaque(this.cardLines, x, top, w, bottom - top, theme, alpha);
    this.cardRank.setVisible(hasRank).setPosition(x, y - 38).setAlpha(alpha);
    this.cardTop.setVisible(true).setPosition(x, y + (finale ? -38 : 43)).setAlpha(alpha);
    this.cardName.setVisible(true).setPosition(x, y).setAlpha(alpha);
    this.cardLine.setVisible(finale).setPosition(x, y + 43).setAlpha(alpha);
    for (const text of [this.cardName, this.cardTop, this.cardLine]) {
      text.setScale(Math.min(1, (w - 54) / Math.max(1, text.width)));
    }
    this.cardLines.lineStyle(1, theme.bronze, 0.58 * alpha).lineBetween(x - 56, y + 27, x + 56, y + 27);
  }

  private drawPlaque(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, theme: BossCardTheme, alpha: number): void {
    const l = x - w / 2, r = x + w / 2, b = y + h, corner = 12;
    g.beginPath();
    g.moveTo(l + corner, y);
    g.lineTo(r - corner, y);
    g.lineTo(r, y + corner);
    g.lineTo(r, b - corner);
    g.lineTo(r - corner, b);
    g.lineTo(l + corner, b);
    g.lineTo(l, b - corner);
    g.lineTo(l, y + corner);
    g.closePath();
    g.fillStyle(theme.field, .96 * alpha).fillPath();
    g.lineStyle(1, theme.bronze, (.4 + .09 * theme.weight) * alpha).strokePath();
    // 등급이 높을수록 위쪽 금속선이 길고 두꺼워진다.
    const inlay = 34 + 15 * theme.weight;
    g.lineStyle(1 + theme.weight / 2, theme.bronze, .91 * alpha).lineBetween(x - inlay, y, x + inlay, y);
    g.lineStyle(1, 0xffe3b9, .12 * alpha).lineBetween(l + 19, b - 5, r - 19, b - 5);
  }

  /** 이름 카드와 위아래 띠를 모두 거둔다 (장면을 떠날 때) */
  hideCinematic(): void {
    this.hideCard();
    this.cardLines.clear().setVisible(false);
    this.letterbox.clear().setVisible(false);
  }

  private hideCard(): void {
    this.card = undefined;
    this.cardRank.setVisible(false);
    this.cardTop.setVisible(false);
    this.cardName.setVisible(false);
    this.cardLine.setVisible(false);
  }

  get warning(): boolean { return this.warnStart !== undefined; }
  get barVisible(): boolean { return !!(this.shown || this.holdout); }

  layout(width: number): void {
    this.width = width;
    this.warnTitle.setX(width / 2);
    this.warnName.setX(width / 2);
    if (this.holdout) this.drawHoldout();
    else this.drawBar();
  }

  showWarning(name: string, now: number, subtitle = DEFAULT_BOSS_EPITHET, title?: BossTitle): void {
    this.warnStart = now;
    this.warningTheme = cardTheme(title);
    // 보스가 나타나는 프레임은 할 일이 몰리므로, 이름 카드의 글자는 경고가 떠 있는 동안 한 프레임에 하나씩 미리 그린다.
    this.upcoming = title && !this.card ? this.titleTexts(name, title) : [];
    this.turns.put('boss-warning',
      () => restyle(this.warnTitle, this.warnTitle.text, { color: this.warningTheme.ink }),
      () => restyle(this.warnName, `${name} — ${subtitle}`));
    this.warnBands.setVisible(true);
    this.warnTitle.setVisible(true);
    this.warnName.setVisible(true);
    this.updateWarning(now);
  }

  /** 곧 띄울 체력 막대의 이름도 경고 동안 미리 그려 둔다 */
  readyBar(name: string, level: number): void {
    if (!this.shown) this.upcoming.push(() => restyle(this.barName, barText(name, level)));
  }

  hideWarning(): void {
    this.warnStart = undefined;
    this.warnBands.clear().setVisible(false);
    this.warnTitle.setVisible(false);
    this.warnName.setVisible(false);
  }

  /** 화면을 살짝 어둡게 하고 경고 제목과 만남 안내를 짧게 보여 준다. */
  updateWarning(now: number): void {
    if (this.warnStart === undefined) return;
    const t = now - this.warnStart;
    const alpha = cardAlpha(t, BOSS.warningMs, WARN_FADE_IN_MS, 300);
    const w = this.width, cy = VIEW_HEIGHT / 2;
    const panelWidth = Math.min(640, w - 48);
    const g = this.warnBands.clear();
    g.fillStyle(0x0c080c, .26 * alpha).fillRect(0, 0, w, VIEW_HEIGHT);
    this.drawPlaque(g, w / 2, cy - 61, panelWidth, 122, this.warningTheme, alpha);
    this.warnTitle.setY(cy - 18).setAlpha(alpha);
    this.warnName.setY(cy + 25).setAlpha(alpha).setScale(Math.min(1, (panelWidth - 50) / Math.max(1, this.warnName.width)));
    if (t >= WARN_FADE_IN_MS) this.upcoming.shift()?.();
  }

  showBar(name: string, level: number, hp: number, maxHp: number, stagger = 0, maxStagger = 0): void {
    this.holdout = undefined;
    this.hpGhostTween?.stop();
    this.damageFadeTimer?.remove();
    this.hpGhostRatio = Phaser.Math.Clamp(hp / Math.max(1, maxHp), 0, 1);
    this.recentDamage = 0;
    this.turns.drop('boss-damage');
    this.damageLabel.setVisible(false).setText('');
    this.shown = {
      name: barText(name, level), hp, maxHp, phase: 1,
      stagger, maxStagger, stunned: false, stunRatio: 0, regenerating: false, regenPulse: 0,
    };
    restyle(this.barName.setVisible(true), this.shown.name);
    this.bar.setVisible(true);
    this.staggerLabel.setVisible(maxStagger > 0);
    this.drawBar();
  }

  /** 바뀌었을 때만 다시 그린다. 체력이 줄면 피해 잔상 게이지와 누적 피해(-NNN)를 체력바에 함께 표시한다. */
  setHp(hp: number, maxHp: number, phase: BossPhase): void {
    const s = this.shown;
    if (!s || (s.hp === hp && s.maxHp === maxHp && s.phase === phase)) return;
    const prevHp = s.hp;
    const prevRatio = Phaser.Math.Clamp(prevHp / Math.max(1, s.maxHp), 0, 1);
    s.hp = hp; s.maxHp = maxHp; s.phase = phase;
    const nextRatio = Phaser.Math.Clamp(hp / Math.max(1, maxHp), 0, 1);

    if (hp < prevHp) {
      const lost = Math.round(prevHp - hp);
      this.hpGhostRatio = Math.max(this.hpGhostRatio, prevRatio);
      this.recentDamage += lost;
      const total = `-${this.recentDamage}`;
      this.turns.put('boss-damage', () => restyle(this.damageLabel, total), () => {
        this.scene.tweens.killTweensOf(this.damageLabel);
        this.damageLabel.setAlpha(1).setVisible(true).setScale(1.22);
        this.scene.tweens.add({ targets: this.damageLabel, scale: 1, duration: 150, ease: 'Back.easeOut' });
      });
      this.hpGhostTween?.stop();
      const proxy = { ghost: this.hpGhostRatio };
      let lastDrawnGhost = this.hpGhostRatio;
      this.hpGhostTween = this.scene.tweens.add({
        targets: proxy,
        ghost: nextRatio,
        delay: 380,
        duration: 520,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          this.hpGhostRatio = proxy.ghost;
          if (Math.abs(proxy.ghost - lastDrawnGhost) >= 0.008) {
            lastDrawnGhost = proxy.ghost;
            this.drawBar();
          }
        },
        onComplete: () => {
          this.hpGhostRatio = nextRatio;
          this.drawBar();
        },
      });
      this.damageFadeTimer?.remove();
      this.damageFadeTimer = this.scene.time.delayedCall(1150, () => {
        this.scene.tweens.add({
          targets: this.damageLabel,
          alpha: 0,
          duration: 240,
          onComplete: () => {
            this.recentDamage = 0;
            this.damageLabel.setVisible(false).setAlpha(1);
          },
        });
      });
    } else if (hp > prevHp || nextRatio >= this.hpGhostRatio) {
      this.hpGhostTween?.stop();
      this.hpGhostRatio = nextRatio;
    }
    this.drawBar();
  }

  /** 노란색 게이지(기절 게이지) 갱신. 값이 바뀔 때만 다시 그린다. */
  setStagger(current: number, max: number, stunned: boolean, stunRatio: number, regenerating: boolean, now: number): void {
    const s = this.shown;
    if (!s) return;
    const qRatio = stunned ? Math.round(Phaser.Math.Clamp(stunRatio, 0, 1) * 30) / 30 : 0;
    const qPulse = regenerating ? Math.round((0.5 + 0.5 * Math.sin(now / 180)) * 4) / 4 : 0;
    if (s.stagger === current && s.maxStagger === max && s.stunned === stunned
      && s.stunRatio === qRatio && s.regenerating === regenerating && s.regenPulse === qPulse) {
      return;
    }
    s.stagger = current;
    s.maxStagger = max;
    s.stunned = stunned;
    s.stunRatio = qRatio;
    s.regenerating = regenerating;
    s.regenPulse = qPulse;
    this.drawBar();
  }

  /**
   * 버티기 막대 (퀘스트 14): 지금 하는 일과 종 설치 진행(0~1),
   * 아래에 버팀 수(고치·들보)를 적는다. 값이 바뀔 때만 다시 그린다.
   */
  setHoldout(progress: number, label: string, detail: string, markers?: readonly number[]): void {
    const quantized = Math.round(progress * 400) / 400;
    const old = this.holdout;
    if (old?.progress === quantized && old.label === label && old.detail === detail && old.markers === markers) return;
    this.holdout = { progress: quantized, label, detail, markers };
    this.shown = undefined;
    this.drawHoldout();
  }

  private drawHoldout(): void {
    const { progress, label, detail, markers } = this.holdout!;
    const safeLeft = BAR_LEFT, safeRight = this.width - BAR_RIGHT_MARGIN;
    const centeredMax = Math.min(this.width / 2 - safeLeft, safeRight - this.width / 2) * 2;
    const w = centeredMax >= 240 ? Math.min(420, centeredMax) : Math.max(160, safeRight - safeLeft);
    const left = centeredMax >= 240 ? (this.width - w) / 2 : safeLeft;
    const y = BAR_Y;
    if (this.barName.text !== label) this.barName.setText(label);
    this.barName.setVisible(true).setPosition(left + w / 2, y - 6);
    this.turns.drop('boss-stagger');
    if (this.staggerLabel.style.color !== '#e8dcff') this.staggerLabel.setColor('#e8dcff');
    if (this.staggerLabel.text !== detail) this.staggerLabel.setText(detail);
    this.staggerLabel.setVisible(true).setOrigin(0.5, 0).setPosition(left + w / 2, y + BAR_HEIGHT + 6);
    const g = this.bar.setVisible(true).clear();
    g.fillStyle(0x0b0812, 0.85).fillRoundedRect(left - 4, y - 4, w + 8, BAR_HEIGHT + 8, 6);
    g.fillStyle(0x221a33, 1).fillRect(left, y, w, BAR_HEIGHT);
    const ratio = Phaser.Math.Clamp(progress, 0, 1);
    g.fillStyle(0xe8c15a, 1).fillRect(left, y, w * ratio, BAR_HEIGHT);
    g.fillStyle(0xffffff, 0.2).fillRect(left, y, w * ratio, BAR_HEIGHT * 0.4);
    if (markers?.length) {
      g.fillStyle(0xf5ecff, 0.85);
      for (const m of markers) g.fillRect(left + w * m - 1, y - 3, 2, BAR_HEIGHT + 6);
    }
    g.lineStyle(1, 0xcdb8ff, 0.8).strokeRect(left, y, w, BAR_HEIGHT);
  }

  hideBar(): void {
    this.holdout = undefined;
    this.hpGhostTween?.stop();
    this.damageFadeTimer?.remove();
    this.recentDamage = 0;
    this.hpGhostRatio = 1;
    this.barName.setY(BAR_Y - 6);
    this.staggerLabel.setOrigin(1, 0).setY(BAR_Y + BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT + 3);
    this.shown = undefined;
    this.bar.clear().setVisible(false);
    this.barName.setVisible(false);
    this.turns.drop('boss-damage');
    this.turns.drop('boss-stagger');
    this.damageLabel.setVisible(false);
    this.staggerLabel.setVisible(false);
  }

  private drawBar(): void {
    const s = this.shown;
    if (!s) return;
    const left = BAR_LEFT, w = Math.max(160, this.width - BAR_RIGHT_MARGIN - left);
    this.barName.setPosition(left + w / 2, BAR_Y - 6);
    this.damageLabel.setPosition(left + w, BAR_Y - 6);
    this.staggerLabel.setOrigin(1, 0).setY(BAR_Y + BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT + 3);
    const hasStagger = s.maxStagger > 0;
    const totalHeight = hasStagger ? BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT : BAR_HEIGHT;
    const g = this.bar.clear();
    g.fillStyle(0x0d0606, 0.85).fillRoundedRect(left - 4, BAR_Y - 4, w + 8, totalHeight + 8, 6);
    g.fillStyle(0x3a1414, 1).fillRect(left, BAR_Y, w, BAR_HEIGHT);
    const ratio = Phaser.Math.Clamp(s.hp / s.maxHp, 0, 1);
    // 방금 깎아 낸 보스 체력 잔상(Delayed Ghost Bar): 밝은 금백색 덩어리로 남아 콤보 피해량을 직관적으로 보여 준다.
    if (this.hpGhostRatio > ratio + 0.002) {
      const ghostW = w * Phaser.Math.Clamp(this.hpGhostRatio, 0, 1);
      g.fillStyle(0xffe094, 0.95).fillRect(left, BAR_Y, ghostW, BAR_HEIGHT);
      g.fillStyle(0xfffaf0, 0.55).fillRect(left, BAR_Y, ghostW, BAR_HEIGHT * 0.42);
    }
    g.fillStyle(s.phase === 1 ? 0xd2382a : 0x8e2bb0, 1).fillRect(left, BAR_Y, w * ratio, BAR_HEIGHT);
    g.fillStyle(0xffffff, 0.18).fillRect(left, BAR_Y, w * ratio, BAR_HEIGHT * 0.4);
    // 2페이즈로 넘어가는 자리
    if (s.phase === 1) g.fillStyle(0xffe0a0, 0.9).fillRect(left + w * BOSS.phaseTwoAt - 1, BAR_Y - 3, 3, BAR_HEIGHT + 6);
    g.lineStyle(1, 0xffb4a4, 0.8).strokeRect(left, BAR_Y, w, BAR_HEIGHT);

    this.staggerLabel.setVisible(hasStagger);
    if (!hasStagger) return;

    const sy = BAR_Y + BAR_HEIGHT + STAGGER_GAP;
    g.fillStyle(0x2a1f08, 1).fillRect(left, sy, w, STAGGER_HEIGHT);
    const staggerRatio = s.stunned ? s.stunRatio : Phaser.Math.Clamp(s.stagger / s.maxStagger, 0, 1);
    if (staggerRatio > 0) {
      const fillColor = s.stunned ? 0xfff099 : 0xf4c430;
      g.fillStyle(fillColor, 1).fillRect(left, sy, w * staggerRatio, STAGGER_HEIGHT);
      g.fillStyle(0xffffff, s.stunned ? 0.42 : 0.26).fillRect(left, sy, w * staggerRatio, STAGGER_HEIGHT * 0.42);
      if (s.regenerating) {
        g.fillStyle(0xfff5c2, 0.15 + 0.25 * s.regenPulse).fillRect(left, sy, w * staggerRatio, STAGGER_HEIGHT);
      }
    }
    if (!s.stunned && s.maxStagger <= 25) {
      g.lineStyle(1, 0x1a1004, 0.55);
      for (let i = 1; i < s.maxStagger; i++) {
        const tx = left + (w * i) / s.maxStagger;
        g.lineBetween(tx, sy, tx, sy + STAGGER_HEIGHT);
      }
    }
    g.lineStyle(1, s.stunned ? 0xfff4b8 : 0xf5d678, s.stunned ? 0.95 : 0.78).strokeRect(left, sy, w, STAGGER_HEIGHT);
    this.staggerLabel.setX(left + w);
    const nextStaggerText = s.stunned ? '기절!' : `${s.stagger} / ${s.maxStagger}`;
    const nextStaggerColor = s.stunned ? '#fff099' : s.regenerating ? '#ffe899' : '#f5d87a';
    this.turns.put('boss-stagger', () => restyle(this.staggerLabel, nextStaggerText, { color: nextStaggerColor }));
  }
}
