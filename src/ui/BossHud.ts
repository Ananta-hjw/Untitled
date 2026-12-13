import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { BOSS, type BossPhase } from '../combat/bossPattern';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
/** 화면 위쪽, 왼쪽 HUD(체력·구슬)와 오른쪽 미니맵 사이의 빈 띠에 막대를 둔다 */
const BAR_Y = 40;
const BAR_HEIGHT = 16;
const STAGGER_GAP = 4;
const STAGGER_HEIGHT = 9;
const BAR_LEFT = 505;
const BAR_RIGHT_MARGIN = 265;

/**
 * 보스 화면 표시: 나타나기 전의 "보스 등장" 경고(붉은 띠와 깜박이는 글)와, 싸우는 동안 화면 위 가운데의 체력 막대.
 * 경고의 깜박임은 장면의 게임 시계로 움직여 일시정지·대화 중에는 멈춘다.
 */
export class BossHud {
  private readonly warnBands: Phaser.GameObjects.Graphics;
  private readonly warnTitle: Phaser.GameObjects.Text;
  private readonly warnName: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly barName: Phaser.GameObjects.Text;
  private readonly staggerLabel: Phaser.GameObjects.Text;
  private width = 0;
  private warnStart?: number;
  private holdout?: { progress: number; label: string; detail: string };
  private shown?: {
    name: string; hp: number; maxHp: number; phase: BossPhase;
    stagger: number; maxStagger: number; stunned: boolean; stunRatio: number;
    regenerating: boolean; regenPulse: number;
  };

  constructor(scene: Phaser.Scene) {
    this.warnBands = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 40);
    this.warnTitle = scene.add.text(0, VIEW_HEIGHT / 2 - 34, '보스 등장', {
      fontFamily: FONT, fontSize: '58px', fontStyle: 'bold', color: '#ffe6cf', stroke: '#2c0b09', strokeThickness: 9,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 41).setResolution(2);
    this.warnName = scene.add.text(0, VIEW_HEIGHT / 2 + 38, '', {
      fontFamily: FONT, fontSize: '27px', fontStyle: 'bold', color: '#f0cb85', stroke: '#1c0c08', strokeThickness: 6,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 41).setResolution(2);
    this.bar = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 20);
    this.barName = scene.add.text(0, BAR_Y - 6, '', {
      fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffd9cf', stroke: '#1a0505', strokeThickness: 5,
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH_UI + 21).setResolution(2);
    this.staggerLabel = scene.add.text(0, BAR_Y + BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT + 3, '', {
      fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#f5d87a', stroke: '#1a1004', strokeThickness: 4,
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(DEPTH_UI + 21).setResolution(2);
    this.hideWarning();
    this.hideBar();
    this.layout(scene.scale.gameSize.width);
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

  showWarning(name: string, now: number, subtitle = '습격 무리의 우두머리'): void {
    this.warnStart = now;
    this.warnName.setText(`${name} — ${subtitle}`);
    this.warnBands.setVisible(true);
    this.warnTitle.setVisible(true);
    this.warnName.setVisible(true);
    this.updateWarning(now);
  }

  hideWarning(): void {
    this.warnStart = undefined;
    this.warnBands.clear().setVisible(false);
    this.warnTitle.setVisible(false);
    this.warnName.setVisible(false);
  }

  /** 경고: 붉은 띠가 맥박치고 글이 깜박인다. 끝나기 직전에 흐려진다. */
  updateWarning(now: number): void {
    if (this.warnStart === undefined) return;
    const t = now - this.warnStart;
    const fade = Math.min(1, t / 200, (BOSS.warningMs - t) / 300);
    const pulse = 0.5 + 0.5 * Math.sin(t / 120);
    const w = this.width, cy = VIEW_HEIGHT / 2, band = 92;
    const g = this.warnBands.clear();
    g.fillStyle(0x180504, 0.42 * fade).fillRect(0, 0, w, VIEW_HEIGHT);
    g.fillStyle(0x1a0b09, 0.9 * fade).fillRect(0, cy - band, w, band * 2);
    // 위·아래 금빛+진홍 이중 테두리
    g.lineStyle(3, 0xb8382c, (0.65 + 0.35 * pulse) * fade);
    g.lineBetween(0, cy - band, w, cy - band).lineBetween(0, cy + band, w, cy + band);
    g.lineStyle(1, 0xe0b66c, 0.72 * fade);
    g.lineBetween(0, cy - band + 6, w, cy - band + 6).lineBetween(0, cy + band - 6, w, cy + band - 6);
    // 제목 양옆 장식선과 마름모 노드
    const wingInner = Math.max(140, this.warnTitle.width / 2 + 26);
    const wingOuter = Math.min(w / 2 - 32, wingInner + 96);
    if (wingOuter > wingInner) {
      g.lineStyle(2, 0xe0b66c, (0.55 + 0.35 * pulse) * fade);
      g.lineBetween(w / 2 - wingInner, cy - 34, w / 2 - wingOuter, cy - 34);
      g.lineBetween(w / 2 + wingInner, cy - 34, w / 2 + wingOuter, cy - 34);
      for (const sx of [-1, 1]) {
        const dx = w / 2 + sx * wingInner;
        g.fillStyle(0xe8c474, fade).fillPoints([
          new Phaser.Math.Vector2(dx, cy - 40),
          new Phaser.Math.Vector2(dx + 6, cy - 34),
          new Phaser.Math.Vector2(dx, cy - 28),
          new Phaser.Math.Vector2(dx - 6, cy - 34),
        ], true);
      }
    }
    this.warnTitle.setAlpha((0.72 + 0.28 * pulse) * fade).setScale(1 + 0.025 * pulse);
    this.warnName.setAlpha(fade);
  }

  showBar(name: string, level: number, hp: number, maxHp: number, stagger = 0, maxStagger = 0): void {
    this.holdout = undefined;
    this.shown = {
      name: `${name}  Lv. ${level}`, hp, maxHp, phase: 1,
      stagger, maxStagger, stunned: false, stunRatio: 0, regenerating: false, regenPulse: 0,
    };
    this.barName.setVisible(true).setText(this.shown.name);
    this.bar.setVisible(true);
    this.staggerLabel.setColor('#f5d87a').setVisible(maxStagger > 0);
    this.drawBar();
  }

  /** 바뀌었을 때만 다시 그린다. */
  setHp(hp: number, maxHp: number, phase: BossPhase): void {
    const s = this.shown;
    if (!s || (s.hp === hp && s.maxHp === maxHp && s.phase === phase)) return;
    s.hp = hp; s.maxHp = maxHp; s.phase = phase;
    this.drawBar();
  }

  /** 노란색 게이지(기절 게이지) 갱신. 값이 바뀔 때만 다시 그린다. */
  setStagger(current: number, max: number, stunned: boolean, stunRatio: number, regenerating: boolean, now: number): void {
    const s = this.shown;
    if (!s) return;
    const qRatio = stunned ? Math.round(Phaser.Math.Clamp(stunRatio, 0, 1) * 50) / 50 : 0;
    const qPulse = regenerating ? Math.round((0.5 + 0.5 * Math.sin(now / 180)) * 10) / 10 : 0;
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
  setHoldout(progress: number, label: string, detail: string): void {
    const quantized = Math.round(progress * 400) / 400;
    const old = this.holdout;
    if (old?.progress === quantized && old.label === label && old.detail === detail) return;
    this.holdout = { progress: quantized, label, detail };
    this.shown = undefined;
    this.drawHoldout();
  }

  private drawHoldout(): void {
    const { progress, label, detail } = this.holdout!;
    const safeLeft = BAR_LEFT, safeRight = this.width - BAR_RIGHT_MARGIN;
    const centeredMax = Math.min(this.width / 2 - safeLeft, safeRight - this.width / 2) * 2;
    const w = centeredMax >= 240 ? Math.min(420, centeredMax) : Math.max(160, safeRight - safeLeft);
    const left = centeredMax >= 240 ? (this.width - w) / 2 : safeLeft;
    const y = BAR_Y;
    this.barName.setVisible(true).setText(label).setPosition(left + w / 2, y - 6);
    this.staggerLabel.setVisible(true).setOrigin(0.5, 0).setPosition(left + w / 2, y + BAR_HEIGHT + 6).setText(detail).setColor('#e8dcff');
    const g = this.bar.setVisible(true).clear();
    g.fillStyle(0x0b0812, 0.85).fillRoundedRect(left - 4, y - 4, w + 8, BAR_HEIGHT + 8, 6);
    g.fillStyle(0x221a33, 1).fillRect(left, y, w, BAR_HEIGHT);
    const ratio = Phaser.Math.Clamp(progress, 0, 1);
    g.fillStyle(0xe8c15a, 1).fillRect(left, y, w * ratio, BAR_HEIGHT);
    g.fillStyle(0xffffff, 0.2).fillRect(left, y, w * ratio, BAR_HEIGHT * 0.4);
    // 나르기 · 들어 올리기 · 매듭의 경계
    g.fillStyle(0xf5ecff, 0.85).fillRect(left + w * 0.25 - 1, y - 3, 2, BAR_HEIGHT + 6).fillRect(left + w * 0.5 - 1, y - 3, 2, BAR_HEIGHT + 6);
    g.lineStyle(1, 0xcdb8ff, 0.8).strokeRect(left, y, w, BAR_HEIGHT);
  }

  hideBar(): void {
    this.holdout = undefined;
    this.barName.setY(BAR_Y - 6);
    this.staggerLabel.setOrigin(1, 0).setY(BAR_Y + BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT + 3);
    this.shown = undefined;
    this.bar.clear().setVisible(false);
    this.barName.setVisible(false);
    this.staggerLabel.setVisible(false);
  }

  private drawBar(): void {
    const s = this.shown;
    if (!s) return;
    const left = BAR_LEFT, w = Math.max(160, this.width - BAR_RIGHT_MARGIN - left);
    this.barName.setPosition(left + w / 2, BAR_Y - 6);
    this.staggerLabel.setOrigin(1, 0).setY(BAR_Y + BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT + 3);
    const hasStagger = s.maxStagger > 0;
    const totalHeight = hasStagger ? BAR_HEIGHT + STAGGER_GAP + STAGGER_HEIGHT : BAR_HEIGHT;
    const g = this.bar.clear();
    g.fillStyle(0x0d0606, 0.85).fillRoundedRect(left - 4, BAR_Y - 4, w + 8, totalHeight + 8, 6);
    g.fillStyle(0x3a1414, 1).fillRect(left, BAR_Y, w, BAR_HEIGHT);
    const ratio = Phaser.Math.Clamp(s.hp / s.maxHp, 0, 1);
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
    this.staggerLabel.setText(s.stunned ? '기절!' : `${s.stagger} / ${s.maxStagger}`);
    this.staggerLabel.setColor(s.stunned ? '#fff099' : s.regenerating ? '#ffe899' : '#f5d87a');
  }
}
