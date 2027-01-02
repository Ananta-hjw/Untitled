import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import type { StyleRankSnapshot } from '../combat/styleRank';
import type { PaintTurns } from '../core/paintTurns';
import { restyle } from './restyle';
import { sceneTurns } from './sceneTurns';

/** 화면에 고정된 정보 표시: 체력·경험치 막대, 버전 표시, 첫 조작 안내, 레벨 업 알림. */

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const BAR = { x: 44, y: 26, width: 300, height: 26 };
const XP_BAR = { x: BAR.x, y: BAR.y + BAR.height + 8, width: BAR.width, height: 10 };
/** 공명 구슬: 체력 막대 오른쪽에 한 줄 */
export const ORBS = { x: BAR.x + BAR.width + 22, y: BAR.y + BAR.height / 2, radius: 10, gap: 26 };
/** 검기 흡수 뱃지: 좌상단 골드 오른쪽에 배치(보스 체력 막대 BAR_LEFT=505와 겹치지 않음) */
const ABSORB_BADGE = { x: 168, y: XP_BAR.y + XP_BAR.height + 16 };
/** 동료 미니 상태 뱃지: 좌상단 스타일 뱃지·좁은 화면 연격 카운터 아래 */
const COMPANION_BADGE = { x: BAR.x, y: XP_BAR.y + XP_BAR.height + 114, width: 224, height: 34 };

export interface HudCompanionInfo {
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly downed: boolean;
  readonly recoverSec: number;
  readonly skill?: { readonly label: string; readonly ready: boolean; readonly cooldownSec: number };
}

export interface ParryFeedbackInfo {
  title: string;
  accent: number;
  titleColor: string;
  absorb?: { name: string; tier: number; maxTier: number; color: number; textColor: string; elementReady?: boolean };
  chips?: Array<{ label: string; color: string }>;
  heavy?: boolean;
}

export interface HudAbsorbInfo {
  name: string;
  tier: number;
  maxTier: number;
  color: number;
  textColor: string;
  damageScale: number;
  elementReady: boolean;
}

export interface CalloutStyle {
  color?: string;
  stroke?: string;
  scale?: number;
}

const CALLOUT_Y = 212;
const CALLOUT_MAX_QUEUE = 3;
/** 이보다 긴 안내(두 줄)는 화면 크기에 가깝게 그린다. 두 배로 그리면 그 프레임이 늦어 화면이 툭 끊긴다. */
const LONG_CALLOUT = 26;
const LONG_RESOLUTION = 1.25;

/** 배너 아랫줄: 흡수 단수와 태세 감소·내상 회복 같은 정보를 한 줄로 */
function parrySubText({ absorb, chips }: ParryFeedbackInfo): string {
  const parts: string[] = [];
  if (absorb && absorb.tier > 0) {
    const { name, tier, maxTier } = absorb;
    parts.push(tier >= maxTier ? `${name} ${tier}/${maxTier} · 발도 가능!` : `${name} ${'◆'.repeat(tier)}${'◇'.repeat(maxTier - tier)} (${tier}/${maxTier})`);
  }
  for (const chip of chips ?? []) parts.push(chip.label);
  return parts.join('  ·  ');
}

export class Hud {
  private readonly scene: Phaser.Scene;
  /** 전투 중에 바뀌는 글자는 여기에 넣어 한 프레임에 하나씩 그린다 */
  private readonly turns: PaintTurns;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly hpText: Phaser.GameObjects.Text;
  private hpInitialized = false;
  private hpState = { hp: 1, maxHp: 1, herb: 0, internal: 0 };
  private hpGhostRatio = 1;
  private hpShakeX = 0;
  private hpFlashAlpha = 0;
  private hpGhostTween?: Phaser.Tweens.Tween;
  private hpShakeTween?: Phaser.Tweens.Tween;
  private hpFlashTween?: Phaser.Tweens.Tween;
  private hpBarQueued = false;
  private lastStyleFillW = -1;
  private lastSlowAmount = -1;
  private readonly badge: Phaser.GameObjects.Text;
  private readonly xpBar: Phaser.GameObjects.Graphics;
  private readonly xpText: Phaser.GameObjects.Text;
  private readonly goldText: Phaser.GameObjects.Text;
  private readonly levelUpText: Phaser.GameObjects.Text;
  private readonly calloutBox: Phaser.GameObjects.Container;
  private readonly calloutBg: Phaser.GameObjects.Graphics;
  private readonly callout: Phaser.GameObjects.Text;
  private readonly calloutQueue: Array<{ text: string; style?: CalloutStyle }> = [];
  private calloutActive?: string;
  private viewWidth = 1280;
  private readonly parryBanner: Phaser.GameObjects.Container;
  private readonly parryBg: Phaser.GameObjects.Graphics;
  private readonly parryTitle: Phaser.GameObjects.Text;
  private readonly parrySub: Phaser.GameObjects.Text;
  private readonly absorbBadge: Phaser.GameObjects.Container;
  private readonly absorbBg: Phaser.GameObjects.Graphics;
  private readonly absorbLabel: Phaser.GameObjects.Text;
  private readonly companionBox: Phaser.GameObjects.Container;
  private readonly companionBg: Phaser.GameObjects.Graphics;
  private readonly companionName: Phaser.GameObjects.Text;
  private readonly companionSkill: Phaser.GameObjects.Text;
  private lastCompanionKey = '';
  private lastCompanionName = '';
  private calloutWithCompanion = false;
  private readonly polyPts: [Phaser.Math.Vector2, Phaser.Math.Vector2, Phaser.Math.Vector2, Phaser.Math.Vector2] = [
    new Phaser.Math.Vector2(), new Phaser.Math.Vector2(), new Phaser.Math.Vector2(), new Phaser.Math.Vector2(),
  ];
  private readonly comboText: Phaser.GameObjects.Text;
  private readonly styleBox: Phaser.GameObjects.Container;
  private readonly styleBg: Phaser.GameObjects.Graphics;
  private readonly styleLetter: Phaser.GameObjects.Text;
  private readonly styleLabel: Phaser.GameObjects.Text;
  private readonly styleBar: Phaser.GameObjects.Graphics;
  private styleBoxWidth = 118;
  private lastStyleRank?: string;
  private readonly slowTint: Phaser.GameObjects.Rectangle;
  private hint?: Phaser.GameObjects.Text;
  private readonly orbs: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, hintText: string) {
    this.scene = scene;
    this.turns = sceneTurns(scene);

    this.badge = scene.add
      .text(0, VIEW_HEIGHT - 8, `프로토타입 v${__APP_VERSION__}`, { fontFamily: FONT, fontSize: '15px', color: '#e9d7b0', resolution: 2 })
      // 오른쪽 위는 미니맵 자리라서 화면 아래 가운데에 작게 둔다.
      .setOrigin(0.5, 1)
      .setAlpha(0.55)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI);

    this.hint = scene.add
      .text(0, 122, hintText, {
        fontFamily: FONT,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#1a1008',
        strokeThickness: 5,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI);

    this.bar = this.gauge();
    this.hpText = scene.add
      .text(BAR.x + 10, BAR.y + BAR.height / 2, '', {
        fontFamily: FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#1a1008',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1);

    this.orbs = this.gauge();
    this.xpBar = this.gauge();
    this.xpText = scene.add
      .text(XP_BAR.x + XP_BAR.width + 12, XP_BAR.y + XP_BAR.height / 2, '', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f0d27a',
        stroke: '#1a1008',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1);

    this.goldText = scene.add
      .text(XP_BAR.x, XP_BAR.y + XP_BAR.height + 16, '', {
        fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1a1008', strokeThickness: 4, resolution: 2,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1);

    this.companionBg = scene.add.graphics();
    this.companionName = scene.add.text(10, 10, '', {
      fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#f5ead2', stroke: '#120d08', strokeThickness: 3, resolution: 2,
    }).setOrigin(0, 0.5);
    this.companionSkill = scene.add.text(COMPANION_BADGE.width - 10, 10, '', {
      fontFamily: FONT, fontSize: '12px', fontStyle: 'bold', color: '#9ee8c4', stroke: '#120d08', strokeThickness: 3, resolution: 2,
    }).setOrigin(1, 0.5);
    this.companionBox = scene.add.container(COMPANION_BADGE.x, COMPANION_BADGE.y, [
      this.companionBg, this.companionName, this.companionSkill,
    ]).setScrollFactor(0).setDepth(DEPTH_UI + 1).setVisible(false);

    // 레벨 업 알림은 한 개를 만들어 두고 다시 쓴다.
    this.levelUpText = scene.add
      .text(0, 150, '', {
        fontFamily: FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#ffd76a',
        stroke: '#3a1a04',
        strokeThickness: 8,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 4)
      .setVisible(false);

    // 저스트 회피·퀘스트·전투 알림: 다크 리본 배경 + 자동 줄바꿈 + 대기열로 겹침을 방지한다.
    this.calloutBg = scene.add.graphics();
    this.callout = scene.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f6eddd',
        stroke: '#160f09',
        strokeThickness: 5,
        align: 'center',
        lineSpacing: 6,
        resolution: 2,
      })
      .setOrigin(0.5);
    this.calloutBox = scene.add
      .container(0, CALLOUT_Y, [this.calloutBg, this.callout])
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 22)
      .setVisible(false);

    // 정밀 패링·막기 전용 세련된 피드백 배너(화면 상단 중앙, 깔끔한 다크 글라스 카드 + 하단 정보 칩)
    this.parryBg = scene.add.graphics();
    this.parryTitle = scene.add.text(0, -11, '', {
      fontFamily: FONT,
      fontSize: '23px',
      fontStyle: 'bold',
      color: '#eefaff',
      stroke: '#07131f',
      strokeThickness: 4,
      resolution: 2,
    }).setOrigin(0.5);
    this.parrySub = scene.add.text(0, 14, '', {
      fontFamily: FONT,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#d9ecff',
      stroke: '#07101a',
      strokeThickness: 3,
      resolution: 2,
    }).setOrigin(0.5);
    this.parryBanner = scene.add.container(0, 126, [this.parryBg, this.parryTitle, this.parrySub])
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 25)
      .setVisible(false);

    // 좌상단 공명 구슬 옆 상시 '검기 흡수(Absorb)' 미니 뱃지
    this.absorbBg = scene.add.graphics();
    this.absorbLabel = scene.add.text(10, 0, '', {
      fontFamily: FONT,
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#eef6ff',
      stroke: '#09101a',
      strokeThickness: 3,
      resolution: 2,
    }).setOrigin(0, 0.5);
    this.absorbBadge = scene.add.container(ABSORB_BADGE.x, ABSORB_BADGE.y, [this.absorbBg, this.absorbLabel])
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1)
      .setVisible(false);

    // 전투 스타일 랭크(D → S) 뱃지 + 게이지: 골드 표시 아래 왼쪽에 배치한다.
    const styleY = XP_BAR.y + XP_BAR.height + 58;
    this.styleBg = scene.add.graphics();
    this.styleBar = scene.add.graphics();
    this.styleLetter = scene.add
      .text(24, -3, 'D', {
        fontFamily: 'Georgia, "Noto Serif KR", "Batang", serif',
        fontSize: '32px',
        fontStyle: 'italic bold',
        color: '#e6c878',
        stroke: '#0a0d14',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0.5);
    this.styleLabel = scene.add
      .text(48, -6, '', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e8e2d4',
        stroke: '#0a0d14',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0, 0.5);
    this.styleBox = scene.add
      .container(BAR.x, styleY, [this.styleBg, this.styleBar, this.styleLetter, this.styleLabel])
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 3)
      .setVisible(false);

    // 연속 히트 카운터: 느낌표 없는 날카로운 세리프 표기.
    this.comboText = scene.add
      .text(BAR.x, styleY - 4, '', {
        fontFamily: 'Georgia, "Noto Serif KR", "Batang", serif',
        fontSize: '26px',
        fontStyle: 'italic bold',
        color: '#e6e2d6',
        stroke: '#090b12',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 3)
      .setVisible(false);

    // 느린 화면일 때 화면 전체에 옅은 푸른 빛을 덮는다.
    this.slowTint = scene.add
      .rectangle(0, 0, 10, VIEW_HEIGHT, 0x3a7bd5, 1)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI - 1)
      .setAlpha(0)
      .setVisible(false);
  }

  /** 늘 떠 있는 막대와 구슬. 모서리가 반지름 10px 안팎이라 2px 간격이면 충분하고, 점이 줄어 매 프레임 비용이 준다. */
  private gauge(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI);
    g.pathDetailThreshold = 2;
    return g;
  }

  /**
   * 화면 위쪽에 짧은 알림을 띄웠다가 지운다.
   * 이미 알림이 떠 있으면 최대 3건까지 대기열에 쌓아 차례로 보여 주며, 연속 중복 문구는 생략한다.
   * 강조 배율(scale >= 1.3)의 즉시 전투 알림은 바로 전환한다.
   */
  showCallout(text: string, style?: CalloutStyle): void {
    const clean = text.trim();
    if (!clean) return;
    const urgent = (style?.scale ?? 1) >= 1.3;
    if (!urgent) {
      if (this.calloutActive === clean || this.calloutQueue.at(-1)?.text === clean) return;
      if (this.calloutActive !== undefined) {
        if (this.calloutQueue.length >= CALLOUT_MAX_QUEUE) this.calloutQueue.shift();
        this.calloutQueue.push({ text: clean, style });
        return;
      }
    }
    this.playCallout(clean, style);
  }

  /** 떠 있거나 기다리는 알림을 모두 거둔다 (놀이가 화면을 차지할 때 그 위로 떠오르지 않게) */
  clearCallouts(): void {
    this.scene.tweens.killTweensOf(this.calloutBox);
    this.turns.drop('callout');
    this.calloutQueue.length = 0;
    this.calloutActive = undefined;
    this.calloutBox.setVisible(false);
  }

  /** 글자를 제 차례에 그린 뒤 띄운다. 보스 등장처럼 할 일이 몰린 프레임에 긴 글자까지 그리지 않는다. */
  private playCallout(text: string, style?: CalloutStyle): void {
    this.calloutActive = text;
    this.scene.tweens.killTweensOf(this.calloutBox);
    this.calloutBox.setVisible(false);
    this.turns.put('callout', () => this.writeCallout(text, style), () => this.openCallout(text, style));
  }

  private writeCallout(text: string, style?: CalloutStyle): boolean {
    const label = this.callout;
    this.calloutWithCompanion = this.companionBox.visible;
    const baseWrap = Math.max(260, Math.min(760, this.viewWidth - 120));
    const maxWrap = this.calloutWithCompanion && this.viewWidth >= 1120
      ? Math.max(260, Math.min(baseWrap, this.viewWidth - 636))
      : baseWrap;
    const nextColor = style?.color ?? '#f6eddd';
    const nextStroke = style?.stroke ?? '#160f09';
    // setWordWrapWidth는 글자를 한 번 더 그리므로 값만 바꾸고, 그리기는 restyle이 한 번에 한다.
    label.style.wordWrapWidth = maxWrap;
    label.style.wordWrapUseAdvanced = true;
    return restyle(label, text, {
      color: nextColor, stroke: nextStroke, strokeThickness: 5, resolution: text.length > LONG_CALLOUT ? LONG_RESOLUTION : 2,
    });
  }

  private openCallout(text: string, style?: CalloutStyle): void {
    const box = this.calloutBox;
    const label = this.callout;

    const w = Math.max(180, Math.ceil(label.width + 52));
    const h = Math.max(46, Math.ceil(label.height + 22));
    const accent = (style?.scale ?? 1) >= 1.3 ? 0xe8c474 : 0x9d774b;
    const g = this.calloutBg.clear();
    g.fillStyle(0x16120f, 0.86).fillRoundedRect(-w / 2, -h / 2, w, h, 11);
    g.lineStyle(1.5, accent, 0.88).strokeRoundedRect(-w / 2, -h / 2, w, h, 11);
    for (const sx of [-1, 1]) {
      const dx = sx * (w / 2 + 3);
      g.fillStyle(accent, 0.92).fillPoints(this.diamondPts(dx, 0, 4, 4), true);
    }

    const calloutY = this.calloutWithCompanion && this.viewWidth < 1120 ? CALLOUT_Y + 44 : CALLOUT_Y;
    const popScale = Math.min(1.22, style?.scale ?? 1.08);
    const holdMs = this.calloutQueue.length > 0 ? 780 : text.length >= 26 ? 1450 : 1050;
    box.setPosition(this.viewWidth / 2, calloutY + 6).setVisible(true).setAlpha(0).setScale(popScale);
    this.scene.tweens.chain({
      targets: box,
      tweens: [
        { y: calloutY, alpha: 1, scale: 1, duration: 140, ease: 'Back.easeOut' },
        {
          y: calloutY - 6, alpha: 0, duration: 260, delay: holdMs, ease: 'Quad.easeIn',
          onComplete: () => {
            const next = this.calloutQueue.shift();
            if (next) {
              this.playCallout(next.text, next.style);
              return;
            }
            this.calloutActive = undefined;
            box.setVisible(false);
          },
        },
      ],
    });
  }

  /**
   * 정밀 패링·연타 파훼·차지 패링 전용 세련된 피드백 배너.
   * 메인 판정 제목과 흡수 단수·태세 감소·내상 회복 같은 핵심 정보를 한 카드 안에 정리해 가독성을 높인다.
   */
  showParryFeedback(info: ParryFeedbackInfo): void {
    const subText = parrySubText(info);
    this.turns.put('parry',
      () => restyle(this.parryTitle, info.title, { color: info.titleColor, fontSize: info.heavy ? '25px' : '22px' }),
      () => !!subText && restyle(this.parrySub, subText, { color: info.absorb?.textColor ?? info.chips?.[0]?.color ?? '#d9ecff' }),
      () => this.openParryBanner(info, !!subText));
  }

  /** 글자가 다 그려진 뒤: 글자 너비에 맞춰 명판을 그리고 배너를 띄운다. */
  private openParryBanner(info: ParryFeedbackInfo, hasSub: boolean): void {
    const banner = this.parryBanner;
    const g = this.parryBg;
    const heavy = !!info.heavy;
    this.scene.tweens.killTweensOf(banner);
    this.parrySub.setVisible(hasSub);
    this.parryTitle.setY(hasSub ? -11 : 0);
    this.parrySub.setY(14);

    const titleW = this.parryTitle.width;
    const subW = hasSub ? this.parrySub.width : 0;
    const w = Math.max(heavy ? 228 : 184, Math.ceil(Math.max(titleW, subW) + 56));
    const h = hasSub ? 58 : 40;
    const cut = 8;

    g.clear();
    // 모서리가 비스듬히 깎인 다크 석판 명판(보스 명판과 통일된 각진 실루엣)
    const drawChamfer = (x: number, y: number, bw: number, bh: number, c: number) => {
      g.beginPath();
      g.moveTo(x + c, y);
      g.lineTo(x + bw - c, y);
      g.lineTo(x + bw, y + c);
      g.lineTo(x + bw, y + bh - c);
      g.lineTo(x + bw - c, y + bh);
      g.lineTo(x + c, y + bh);
      g.lineTo(x, y + bh - c);
      g.lineTo(x, y + c);
      g.closePath();
    };
    drawChamfer(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, cut + 2);
    g.fillStyle(info.accent, heavy ? 0.14 : 0.08).fillPath();
    drawChamfer(-w / 2, -h / 2, w, h, cut);
    g.fillStyle(0x090c14, 0.92).fillPath();
    drawChamfer(-w / 2, -h / 2, w, h, cut);
    g.lineStyle(heavy ? 1.8 : 1.3, info.accent, heavy ? 0.94 : 0.78).strokePath();
    // 상단 금속 강조선
    g.lineStyle(1.5, info.accent, 0.85).lineBetween(-w / 4, -h / 2, w / 4, -h / 2);
    // 본문과 하단 정보 칩 사이 얇은 구분선
    if (hasSub) {
      g.lineStyle(1, info.accent, 0.28).beginPath();
      g.moveTo(-w / 2 + 18, 2);
      g.lineTo(w / 2 - 18, 2);
      g.strokePath();
    }
    // 좌우 공명 날개 장식(다이아몬드 노드 + 가는 수평선)
    const wing = heavy ? 28 : 18;
    g.lineStyle(1.5, info.accent, 0.72);
    g.beginPath();
    g.moveTo(-w / 2 - 6, 0); g.lineTo(-w / 2 - 6 - wing, 0);
    g.moveTo(w / 2 + 6, 0); g.lineTo(w / 2 + 6 + wing, 0);
    g.strokePath();
    for (const sx of [-1, 1]) {
      const dx = sx * (w / 2 + 4);
      g.fillStyle(info.accent, 0.95).fillPoints(this.diamondPts(dx, 0, 4, 4), true);
    }

    const baseY = 126;
    banner.setPosition(this.scene.scale.gameSize.width / 2, baseY + 8)
      .setAlpha(0)
      .setScale(0.92, 1.06)
      .setVisible(true);
    this.scene.tweens.chain({
      targets: banner,
      tweens: [
        { y: baseY, alpha: 1, scaleX: 1, scaleY: 1, duration: 115, ease: 'Cubic.easeOut' },
        { y: baseY - 6, alpha: 0, delay: heavy ? 980 : 760, duration: 240, ease: 'Quad.easeIn', onComplete: () => banner.setVisible(false) },
      ],
    });
  }

  /** 좌상단 골드 아래에 함께 싸우는 동료의 체력과 대표 기술 준비 상태를 작게 표시한다. */
  setCompanion(info?: HudCompanionInfo): void {
    if (!info) {
      this.turns.drop('companion');
      if (this.companionBox.visible) this.companionBox.setVisible(false);
      this.lastCompanionKey = '';
      return;
    }
    const ratio = info.maxHp > 0 ? Math.max(0, Math.min(1, info.hp / info.maxHp)) : 0;
    const hpStep = Math.round(ratio * 40);
    const skillLabel = info.downed ? '' : (info.skill?.label ?? '');
    const skillCd = info.downed ? info.recoverSec : (info.skill ? (info.skill.ready ? -1 : info.skill.cooldownSec) : -2);
    const key = `${info.name}|${hpStep}|${info.downed ? 1 : 0}|${skillLabel}|${skillCd}`;
    if (key === this.lastCompanionKey && this.companionBox.visible) return;
    this.lastCompanionKey = key;
    const skillText = info.downed
      ? `회복 ${info.recoverSec}초`
      : info.skill
        ? (info.skill.ready ? `${info.skill.label} 준비` : `${info.skill.label} ${info.skill.cooldownSec}초`)
        : '함께 전투';

    const w = COMPANION_BADGE.width;
    const h = COMPANION_BADGE.height;
    const g = this.companionBg.clear();
    g.fillStyle(0x120e0b, 0.78).fillRoundedRect(0, 0, w, h, 7);
    g.lineStyle(1, info.downed ? 0x6b645c : (info.skill?.ready ? 0x8ad8b4 : 0x6d5d4a), 0.85).strokeRoundedRect(0, 0, w, h, 7);
    // 하단 미니 체력 막대
    const bx = 10, by = h - 10, bw = w - 20, bh = 5;
    g.fillStyle(0x28211b, 0.95).fillRoundedRect(bx, by, bw, bh, 3);
    if (ratio > 0) {
      g.fillStyle(info.downed ? 0x6d655e : ratio > 0.35 ? 0x5fb87a : 0xd9843b, 1).fillRoundedRect(bx, by, Math.max(4, bw * ratio), bh, 3);
    }
    const nameKey = `${info.name}|${info.downed ? 1 : 0}`;
    if (nameKey !== this.lastCompanionName) {
      this.lastCompanionName = nameKey;
      restyle(this.companionName, info.name, { color: info.downed ? '#a39a8e' : '#f5ead2' });
    }
    const skillColor = info.downed ? '#e8a27a' : info.skill?.ready ? '#9ee8c4' : '#c4bba8';
    this.turns.put('companion', () => restyle(this.companionSkill, skillText, { color: skillColor }));
    this.companionBox.setVisible(true);
  }

  /** 좌상단 공명 구슬 옆에 현재 검에 담긴 흡수 단계·속성을 상시 미니 뱃지로 표시한다. */
  setAbsorb(info?: HudAbsorbInfo): void {
    const badge = this.absorbBadge;
    if (!info || info.tier <= 0) {
      this.turns.drop('absorb');
      if (badge.visible) {
        this.scene.tweens.killTweensOf(badge);
        this.scene.tweens.add({
          targets: badge,
          alpha: 0,
          duration: 180,
          onComplete: () => badge.setVisible(false),
        });
      }
      return;
    }

    const full = info.tier >= info.maxTier;
    const mult = `${info.damageScale.toFixed(info.damageScale % 1 === 0 ? 0 : 2).replace(/0$/, '')}×`;
    this.turns.put('absorb',
      () => restyle(this.absorbLabel, `${info.name} · ${mult}${full ? ' 발도' : ''}`, { color: full ? '#fff28c' : info.textColor }),
      () => this.drawAbsorb(info));
  }

  private drawAbsorb(info: HudAbsorbInfo): void {
    const badge = this.absorbBadge;
    const full = info.tier >= info.maxTier;
    const step = info.maxTier > 4 ? 11 : 14;
    const pipsW = info.maxTier * step + 4;
    const textX = 10 + pipsW + 4;
    this.absorbLabel.setX(textX);
    const w = Math.ceil(textX + this.absorbLabel.width + 12);
    const h = 26;

    const g = this.absorbBg.clear();
    const borderColor = full ? 0xffdf4a : info.color;
    g.fillStyle(0x0a111d, full ? 0.94 : 0.86).fillRoundedRect(0, -h / 2, w, h, 8);
    g.lineStyle(full ? 2 : 1.3, borderColor, full ? 1 : 0.78).strokeRoundedRect(0, -h / 2, w, h, 8);
    // 단수 다이아몬드 핍 (최대 7단까지 깔끔히 정렬)
    const r = info.maxTier > 4 ? 4 : 5;
    for (let i = 0; i < info.maxTier; i++) {
      const cx = 13 + i * step;
      const pts = this.diamondPts(cx, 0, r, r);
      if (i < info.tier) {
        g.fillStyle(full ? 0xffe45e : info.color, 1).fillPoints(pts, true);
        g.fillStyle(0xffffff, 0.6).fillCircle(cx, -1, 1.3);
      } else {
        g.lineStyle(1.2, 0x62738c, 0.8).strokePoints(pts, true);
      }
    }

    this.positionAbsorbBadge();
    this.scene.tweens.killTweensOf(badge);
    badge.setVisible(true).setAlpha(1).setScale(1.1);
    this.scene.tweens.add({ targets: badge, scale: 1, duration: 120, ease: 'Back.easeOut' });
  }

  private positionAbsorbBadge(): void {
    const minX = ABSORB_BADGE.x;
    const nextX = Math.max(minX, Math.ceil(this.goldText.x + this.goldText.width + 14));
    this.absorbBadge.setX(nextX);
  }

  private positionCombo(): void {
    const baseY = XP_BAR.y + XP_BAR.height + 54;
    if (!this.styleBox.visible) {
      this.comboText.setPosition(BAR.x, baseY);
      return;
    }
    // 4:3 등 좁은 화면(<1100px)에서는 패링 배너(중앙 y=126)와 겹치지 않게 스타일 뱃지 아래에 쌓는다.
    if (this.viewWidth < 1100) {
      this.comboText.setPosition(BAR.x + 2, baseY + 42);
      return;
    }
    this.comboText.setPosition(BAR.x + this.styleBoxWidth + 12, baseY);
  }

  /** 연속 히트 카운터를 갱신한다. 느낌표 없이 날카롭게 스냅 표시한다. */
  setCombo(count: number, accent: 'normal' | 'counter' = 'normal'): void {
    const label = this.comboText;
    if (count < 2) {
      this.clearCombo();
      return;
    }
    const color = accent === 'counter' ? '#bde6ff' : count >= 10 ? '#e86a58' : count >= 5 ? '#e6c26e' : '#e6e2d6';
    this.turns.put('combo', () => restyle(label, `${count} 연격`, { color, stroke: '#090b12', strokeThickness: 4 }), () => {
      this.scene.tweens.killTweensOf(label);
      this.positionCombo();
      label.setVisible(true).setAlpha(1).setScale(1.18);
      this.scene.tweens.add({ targets: label, scale: 1, duration: 95, ease: 'Expo.easeOut' });
    });
  }

  /**
   * 전투 스타일 랭크(D → C → B → A → S) 뱃지와 잔여 게이지를 갱신한다.
   * 랭크가 오르는 순간 탄성 팝인 연출로 기세를 강조한다.
   */
  setStyleRank(snapshot: StyleRankSnapshot | undefined, rankedUp = false): void {
    const box = this.styleBox;
    if (!snapshot) {
      if (this.lastStyleRank !== undefined) {
        this.lastStyleRank = undefined;
        this.turns.drop('style');
        this.scene.tweens.killTweensOf(box);
        this.scene.tweens.add({
          targets: box,
          alpha: 0,
          duration: 200,
          onComplete: () => {
            box.setVisible(false);
            if (this.comboText.visible) this.positionCombo();
          },
        });
      }
      return;
    }
    const { rank, meta } = snapshot;
    if (this.lastStyleRank !== rank) {
      this.lastStyleRank = rank;
      const perk = rank === 'S' ? '절정 · 화력↑' : rank === 'A' ? '압도 · 공명+' : meta.label;
      this.turns.put('style',
        () => restyle(this.styleLetter, rank, { color: meta.color, stroke: '#0a0d14', strokeThickness: 4 }),
        () => restyle(this.styleLabel, perk, { color: meta.color }),
        () => {
          this.drawStyleFrame(snapshot);
          this.lastStyleFillW = -1;
          this.drawStyleGauge(snapshot);
          this.showStyleBox();
          this.popStyleBox(rankedUp);
        });
      return;
    }
    this.drawStyleGauge(snapshot);
    // 새 등급의 글자를 그리는 중이면 다 그린 뒤에 나타난다.
    if (!this.turns.has('style')) this.showStyleBox();
  }

  private showStyleBox(): void {
    const box = this.styleBox, wasHidden = !box.visible;
    if (!wasHidden && box.alpha >= 1) return;
    this.scene.tweens.killTweensOf(box);
    box.setVisible(true).setAlpha(1);
    if (wasHidden && this.comboText.visible) this.positionCombo();
  }

  private popStyleBox(rankedUp: boolean): void {
    const box = this.styleBox;
    if (this.comboText.visible) this.positionCombo();
    this.scene.tweens.killTweensOf(box);
    box.setScale(rankedUp ? 1.2 : 1.06);
    this.scene.tweens.add({ targets: box, scale: 1, duration: 115, ease: 'Expo.easeOut' });
  }

  /** 하단 스타일 게이지(각진 직선 막대). 너비나 등급이 바뀔 때만 다시 그린다. */
  private drawStyleGauge({ meta, progress }: StyleRankSnapshot): void {
    const barX = 48, barY = 9, barH = 4;
    const barW = Math.max(60, this.styleBoxWidth - 60);
    const fillW = Math.max(2, Math.round(barW * Math.max(0, Math.min(1, progress))));
    if (fillW === this.lastStyleFillW) return;
    this.lastStyleFillW = fillW;
    const bg = this.styleBar.clear();
    bg.fillStyle(0x161c28, 0.92).fillRect(barX, barY, barW, barH);
    bg.fillStyle(meta.accent, 0.96).fillRect(barX, barY, fillW, barH);
  }

  /** 등급 글자 너비에 맞춘 명판 */
  private drawStyleFrame({ rank, meta }: StyleRankSnapshot): void {
    const w = Math.max(118, Math.ceil(48 + this.styleLabel.width + 14));
    this.styleBoxWidth = w;
    const h = 42;
    const cut = 7;
    const g = this.styleBg.clear();
    const drawBevel = (x: number, y: number, bw: number, bh: number, c: number) => {
      g.beginPath();
      g.moveTo(x + c, y);
      g.lineTo(x + bw - c, y);
      g.lineTo(x + bw, y + c);
      g.lineTo(x + bw, y + bh - c);
      g.lineTo(x + bw - c, y + bh);
      g.lineTo(x + c, y + bh);
      g.lineTo(x, y + bh - c);
      g.lineTo(x, y + c);
      g.closePath();
    };
    // 외부 은은한 글로우(A·S 랭크 강조)
    if (rank === 'A' || rank === 'S') {
      drawBevel(-3, -h / 2 - 3, w + 6, h + 6, cut + 2);
      g.fillStyle(meta.accent, rank === 'S' ? 0.20 : 0.12).fillPath();
    }
    drawBevel(0, -h / 2, w, h, cut);
    g.fillStyle(0x090c14, 0.90).fillPath();
    drawBevel(0, -h / 2, w, h, cut);
    g.lineStyle(rank === 'S' ? 1.8 : 1.3, meta.accent, rank === 'S' ? 0.96 : 0.78).strokePath();
    // 왼쪽 랭크 마름모 문양(원 대신 각진 다이아몬드)
    const emblem = this.diamondPts(24, -4, 14, 14);
    g.fillStyle(meta.accent, 0.18).fillPoints(emblem, true);
    g.lineStyle(1, meta.accent, 0.55).strokePoints(emblem, true);
  }

  /** 재사용 버퍼로 마름모 4점을 채운다(매 호출 Vector2 할당 방지). */
  private diamondPts(cx: number, cy: number, rx: number, ry: number): Phaser.Math.Vector2[] {
    const p = this.polyPts;
    p[0].x = cx; p[0].y = cy - ry;
    p[1].x = cx + rx; p[1].y = cy;
    p[2].x = cx; p[2].y = cy + ry;
    p[3].x = cx - rx; p[3].y = cy;
    return p;
  }

  /** 히트 카운터가 끊겼을 때 부드럽게 지운다. */
  clearCombo(): void {
    const label = this.comboText;
    this.turns.drop('combo');
    if (!label.visible) return;
    this.scene.tweens.killTweensOf(label);
    this.scene.tweens.add({
      targets: label,
      alpha: 0,
      duration: 220,
      onComplete: () => label.setVisible(false),
    });
  }

  /** 패링으로 공명 조각이 구슬에 도달했을 때 해당 구슬 테두리가 번쩍인다. */
  pulseOrb(index: number): void {
    const { x, y, radius, gap } = ORBS;
    const cx = x + index * gap;
    const ring = this.scene.add.circle(cx, y, radius, 0xffe482, 0.75)
      .setStrokeStyle(3, 0xffffff, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 3);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.15,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  /** amount: 0이면 꺼짐, 1이면 가장 진한 느린 화면 효과 */
  setSlowMotion(amount: number): void {
    const q = amount > 0.01 ? Math.round(amount * 100) / 100 : 0;
    if (q === this.lastSlowAmount) return;
    this.lastSlowAmount = q;
    const visible = q > 0;
    this.slowTint.setVisible(visible);
    if (visible) this.slowTint.setAlpha(0.16 * q);
  }

  /**
   * 공명 구슬. fill은 구슬마다 찬 정도(0~1)이고, 찬 만큼 위에서부터 시계 방향으로 금빛이 채워진다.
   * 공명 중(active)에는 테두리가 밝게 빛난다. 값이 바뀔 때만 부른다.
   */
  /** cracked: 잔광을 되찾기 전(story/afterglow.ts) — 구슬마다 금이 가 있고 차지 않는다 */
  setOrbs(fill: number[], active: boolean, cracked = false): void {
    const g = this.orbs.clear();
    const { x, y, radius, gap } = ORBS;
    fill.forEach((amount, i) => {
      const cx = x + i * gap;
      g.fillStyle(0x1a1008, 0.85).fillCircle(cx, y, radius + 3);
      g.fillStyle(cracked ? 0x1c1a1f : 0x2c2416).fillCircle(cx, y, radius);
      if (cracked) {
        // 금: 가운데에서 갈라진 선 세 줄 (구슬마다 조금씩 다르게)
        const turn = i * 1.3;
        g.lineStyle(2, 0x8d8796, 0.95);
        g.beginPath().moveTo(cx - radius * 0.7 * Math.cos(turn), y - radius * 0.7 * Math.sin(turn));
        g.lineTo(cx + radius * 0.1, y - radius * 0.15);
        g.lineTo(cx + radius * 0.75 * Math.cos(turn + 0.9), y + radius * 0.75 * Math.sin(turn + 0.9));
        g.strokePath();
        g.beginPath().moveTo(cx + radius * 0.1, y - radius * 0.15);
        g.lineTo(cx - radius * 0.55 * Math.sin(turn), y + radius * 0.7 * Math.cos(turn));
        g.strokePath();
        g.lineStyle(2, 0x5e5866, 1).strokeCircle(cx, y, radius);
        return;
      }
      if (amount >= 1) {
        g.fillStyle(active ? 0xfff0a8 : 0xf2c14e).fillCircle(cx, y, radius);
      } else if (amount > 0) {
        g.fillStyle(0xf2c14e).beginPath().moveTo(cx, y);
        g.arc(cx, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * amount, false);
        g.closePath().fillPath();
      }
      g.lineStyle(2, active ? 0xffffff : 0x8a6a2a, 1).strokeCircle(cx, y, radius);
    });
  }

  /** 경험치가 바뀔 때만 부른다. need가 0이면 최고 레벨이다. */
  setXp(level: number, xp: number, need: number): void {
    const { x, y, width, height } = XP_BAR;
    const bar = this.xpBar;
    bar.clear();
    bar.fillStyle(0x1a1008, 0.85);
    bar.fillRoundedRect(x - 3, y - 3, width + 6, height + 6, 6);
    bar.fillStyle(0x2b2410);
    bar.fillRoundedRect(x, y, width, height, 4);
    const ratio = need > 0 ? xp / need : 1;
    if (ratio > 0) {
      bar.fillStyle(0xe8b93c);
      bar.fillRoundedRect(x, y, Math.max(8, width * ratio), height, 4);
    }
    this.turns.put('xp', () => restyle(this.xpText, need > 0 ? `Lv. ${level}  ${xp} / ${need}` : `Lv. ${level}  MAX`));
  }

  /** 화면 위쪽에 "레벨 업!"을 잠깐 띄운다. */
  showLevelUp(level: number): void {
    const text = this.levelUpText;
    this.scene.tweens.killTweensOf(text);
    text.setText(`레벨 업!  Lv. ${level}`).setVisible(true).setAlpha(0).setScale(0.6);
    this.scene.tweens.chain({
      targets: text,
      tweens: [
        { alpha: 1, scale: 1.08, duration: 180, ease: 'Back.easeOut' },
        { scale: 1, duration: 120 },
        { alpha: 0, duration: 400, delay: 1100, onComplete: () => text.setVisible(false) },
      ],
    });
  }

  /** 체력이 바뀔 때만 부른다. */
  setGold(gold: number): void {
    this.turns.put('gold', () => restyle(this.goldText, `● ${gold.toLocaleString()} G`), () => this.positionAbsorbBadge());
  }

  /**
   * herb: 약초 기운으로 늘어난 최대 체력(초록).
   * internal: 불완전 막기로 쌓인 회복 가능한 내상(체력 끝에서 이어지는 분홍-보라 구간).
   */
  setHp(hp: number, maxHp: number, herb = 0, internal = 0): void {
    const safeMax = Math.max(1, maxHp);
    const ratio = Phaser.Math.Clamp(hp / safeMax, 0, 1);
    const prev = this.hpState;
    const prevRatio = Phaser.Math.Clamp(prev.hp / Math.max(1, prev.maxHp), 0, 1);
    const lost = this.hpInitialized && hp < prev.hp;
    const dropRatio = lost ? Math.max(0, prevRatio - ratio) : 0;
    this.hpState = { hp, maxHp: safeMax, herb, internal };

    if (!this.hpInitialized) {
      this.hpInitialized = true;
      this.hpGhostRatio = ratio;
    } else if (lost) {
      this.hpGhostRatio = Math.max(this.hpGhostRatio, prevRatio);
      this.hpGhostTween?.stop();
      const proxy = { ghost: this.hpGhostRatio };
      this.hpGhostTween = this.scene.tweens.add({
        targets: proxy,
        ghost: ratio,
        delay: 120,
        duration: 360,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          this.hpGhostRatio = proxy.ghost;
          this.queueHpBarRender();
        },
        onComplete: () => {
          this.hpGhostRatio = ratio;
          this.queueHpBarRender();
        },
      });
      // 불완전 막기(내상 증가)가 아닌 직접 피격으로 체력이 깎이면 체력바 흔들림 + 붉은 테두리 번쩍임을 준다.
      if (internal <= prev.internal && dropRatio > 0.005) {
        const heavy = dropRatio >= 0.15;
        const amp = heavy ? 8 : 5;
        this.hpShakeTween?.stop();
        const shakeProxy = { t: 0 };
        this.hpShakeTween = this.scene.tweens.add({
          targets: shakeProxy,
          t: 1,
          duration: heavy ? 220 : 170,
          onUpdate: () => {
            const p = shakeProxy.t;
            this.hpShakeX = Math.round(Math.sin(p * Math.PI * 5) * amp * (1 - p));
            this.queueHpBarRender();
          },
          onComplete: () => {
            this.hpShakeX = 0;
            this.queueHpBarRender();
          },
        });
        this.hpFlashTween?.stop();
        const flashProxy = { a: heavy ? 1 : 0.78 };
        this.hpFlashAlpha = flashProxy.a;
        this.hpFlashTween = this.scene.tweens.add({
          targets: flashProxy,
          a: 0,
          duration: heavy ? 260 : 190,
          ease: 'Quad.easeOut',
          onUpdate: () => {
            this.hpFlashAlpha = flashProxy.a;
            this.queueHpBarRender();
          },
          onComplete: () => {
            this.hpFlashAlpha = 0;
            this.queueHpBarRender();
          },
        });
      }
    } else if (hp > prev.hp || ratio >= this.hpGhostRatio) {
      this.hpGhostTween?.stop();
      this.hpGhostRatio = ratio;
    }

    this.renderHpBar();
    const suffix = [herb > 0 ? `약초 +${herb}` : '', internal > 0 ? `내상 ${internal}` : ''].filter(Boolean).join(' · ');
    const nextHpText = suffix ? `HP ${hp} / ${maxHp}  ${suffix}` : `HP ${hp} / ${maxHp}`;
    this.turns.put('hp', () => restyle(this.hpText, nextHpText));
  }

  /** 동시에 도는 체력바 트윈(잔상·흔들림·번쩍임)을 한 프레임에 한 번만 그리도록 모은다. */
  private queueHpBarRender(): void {
    if (this.hpBarQueued) return;
    this.hpBarQueued = true;
    this.scene.events.once(Phaser.Scenes.Events.POST_UPDATE, () => {
      this.hpBarQueued = false;
      this.renderHpBar();
    });
  }

  private renderHpBar(): void {
    const { hp, maxHp, herb, internal } = this.hpState;
    const { y, width, height } = BAR;
    const x = BAR.x + this.hpShakeX;
    const ratio = Phaser.Math.Clamp(hp / maxHp, 0, 1);
    const bar = this.bar;
    bar.clear();
    bar.fillStyle(0x1a1008, 0.85);
    bar.fillRoundedRect(x - 3, y - 3, width + 6, height + 6, 9);
    bar.fillStyle(0x3a1512);
    bar.fillRoundedRect(x, y, width, height, 7);
    // 피격 잔상 게이지(Delayed Ghost Bar): 방금 잃은 체력이 흰-주황빛으로 잠깐 남았다가 따라 줄어든다.
    if (this.hpGhostRatio > ratio + 0.002) {
      const ghostW = Math.max(14, width * Phaser.Math.Clamp(this.hpGhostRatio, 0, 1));
      bar.fillStyle(0xffd796, 0.92);
      bar.fillRoundedRect(x, y, ghostW, height, 7);
      bar.fillStyle(0xfff7e2, 0.55);
      bar.fillRoundedRect(x, y, ghostW, Math.round(height * 0.34), { tl: 7, tr: 7, bl: 0, br: 0 });
    }
    // 회복 가능한 내상(나인솔즈 내상 바): 현재 체력 바로 뒤에 연보라-장밋빛으로 표시한다.
    if (internal > 0 && hp < maxHp) {
      const cap = Math.min(maxHp, hp + internal);
      const internalW = Math.max(14, width * (cap / maxHp));
      bar.fillStyle(0xb95aa8);
      bar.fillRoundedRect(x, y, internalW, height, 7);
      bar.fillStyle(0xf5a8e6, 0.5);
      bar.fillRoundedRect(x, y, internalW, Math.round(height * 0.34), { tl: 7, tr: 7, bl: 0, br: 0 });
    }
    if (ratio > 0) {
      const filled = Math.max(14, width * ratio);
      const base = (maxHp - herb) / maxHp * width;
      if (herb > 0 && filled > base) {
        bar.fillStyle(0x5fae5a);
        bar.fillRoundedRect(x, y, filled, height, 7);
        bar.fillStyle(0xc8443a);
        bar.fillRoundedRect(x, y, base, height, { tl: 7, bl: 7, tr: 0, br: 0 });
      } else {
        bar.fillStyle(ratio > 0.3 ? 0xc8443a : 0xe07a2e);
        bar.fillRoundedRect(x, y, filled, height, 7);
      }
    }
    if (this.hpFlashAlpha > 0.01) {
      bar.lineStyle(2.5, 0xff6e5e, this.hpFlashAlpha);
      bar.strokeRoundedRect(x - 3, y - 3, width + 6, height + 6, 9);
    }
    this.hpText.setX(x + 10);
  }

  layout(width: number): void {
    this.viewWidth = width;
    this.badge.setX(width / 2);
    this.hint?.setX(width / 2);
    this.levelUpText.setX(width / 2);
    this.calloutBox.setX(width / 2);
    this.parryBanner.setX(width / 2);
    this.slowTint.setSize(width, VIEW_HEIGHT);
    if (this.comboText.visible) this.positionCombo();
  }

  /** 안내 문구를 바꿔 다시 띄운다(오프닝이 끝난 뒤 첫 목적지 안내). */
  setHint(text: string): void {
    if (this.hint) this.scene.tweens.killTweensOf(this.hint);
    this.hint ??= this.scene.add.text(0, 122, '', {
      fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#f5ead2', stroke: '#1a1008', strokeThickness: 5,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI).setResolution(2);
    this.hint.setText(text).setAlpha(1).setVisible(true).setX(this.scene.scale.gameSize.width / 2);
  }

  /** 플레이어가 처음 조작하면 안내 문구를 지운다. */
  dismissHint(): void {
    const hint = this.hint;
    if (!hint) return;
    this.hint = undefined;
    this.scene.tweens.add({ targets: hint, alpha: 0, duration: 500, onComplete: () => hint.destroy() });
  }

  /** 화면 가운데에 큰 글씨를 띄운다. 돌려받은 객체를 destroy()하면 사라진다. */
  showBanner(text: string, width: number, height: number): Phaser.GameObjects.Text {
    const banner = this.scene.add
      .text(width / 2, height / 2 - 40, text, {
        fontFamily: FONT,
        fontSize: '54px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#1a1008',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 5)
      .setResolution(2)
      .setAlpha(0);
    this.scene.tweens.add({ targets: banner, alpha: 1, duration: 300 });
    return banner;
  }
}
