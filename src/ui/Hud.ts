import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';

/** 화면에 고정된 정보 표시: 체력·마나·경험치 막대, 버전 표시, 첫 조작 안내, 레벨 업 알림. */

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const BAR = { x: 44, y: 26, width: 300, height: 26 };
const MP_BAR = { x: BAR.x, y: BAR.y + BAR.height + 8, width: BAR.width, height: 14 };
const XP_BAR = { x: BAR.x, y: MP_BAR.y + MP_BAR.height + 8, width: BAR.width, height: 10 };
/** 공명 구슬: 체력 막대 오른쪽에 한 줄 */
export const ORBS = { x: BAR.x + BAR.width + 22, y: BAR.y + BAR.height / 2, radius: 10, gap: 26 };

export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly badge: Phaser.GameObjects.Text;
  private readonly mpBar: Phaser.GameObjects.Graphics;
  private readonly mpText: Phaser.GameObjects.Text;
  private readonly xpBar: Phaser.GameObjects.Graphics;
  private readonly xpText: Phaser.GameObjects.Text;
  private readonly goldText: Phaser.GameObjects.Text;
  private readonly levelUpText: Phaser.GameObjects.Text;
  private readonly callout: Phaser.GameObjects.Text;
  private readonly comboText: Phaser.GameObjects.Text;
  private readonly slowTint: Phaser.GameObjects.Rectangle;
  private hint?: Phaser.GameObjects.Text;
  private readonly orbs: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, hintText: string) {
    this.scene = scene;

    this.badge = scene.add
      .text(0, VIEW_HEIGHT - 8, `프로토타입 v${__APP_VERSION__}`, { fontFamily: FONT, fontSize: '15px', color: '#e9d7b0' })
      // 오른쪽 위는 미니맵 자리라서 화면 아래 가운데에 작게 둔다.
      .setOrigin(0.5, 1)
      .setAlpha(0.55)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI)
      .setResolution(2);

    this.hint = scene.add
      .text(0, 122, hintText, {
        fontFamily: FONT,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#1a1008',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI)
      .setResolution(2);

    this.bar = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI);
    this.hpText = scene.add
      .text(BAR.x + 10, BAR.y + BAR.height / 2, '', {
        fontFamily: FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#1a1008',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1)
      .setResolution(2);

    this.orbs = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI);
    this.mpBar = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI);
    this.mpText = scene.add
      .text(MP_BAR.x + MP_BAR.width + 12, MP_BAR.y + MP_BAR.height / 2, '', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#9fd0ff',
        stroke: '#1a1008',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1)
      .setResolution(2);

    this.xpBar = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI);
    this.xpText = scene.add
      .text(XP_BAR.x + XP_BAR.width + 12, XP_BAR.y + XP_BAR.height / 2, '', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f0d27a',
        stroke: '#1a1008',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1)
      .setResolution(2);

    this.goldText = scene.add
      .text(XP_BAR.x, XP_BAR.y + XP_BAR.height + 16, '', {
        fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1a1008', strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1)
      .setResolution(2);

    // 레벨 업 알림은 한 개를 만들어 두고 다시 쓴다.
    this.levelUpText = scene.add
      .text(0, 150, '', {
        fontFamily: FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#ffd76a',
        stroke: '#3a1a04',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 4)
      .setResolution(2)
      .setVisible(false);

    // 저스트 회피 같은 짧은 알림. 한 개를 다시 쓴다.
    this.callout = scene.add
      .text(0, 215, '', {
        fontFamily: FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#bfe9ff',
        stroke: '#0b2236',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 4)
      .setResolution(2)
      .setVisible(false);

    // 연속 히트 카운터: 골드 표시 아래 왼쪽에 작고 선명하게 띄운다.
    this.comboText = scene.add
      .text(BAR.x, XP_BAR.y + XP_BAR.height + 54, '', {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffe082',
        stroke: '#241206',
        strokeThickness: 7,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 3)
      .setResolution(2)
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

  /** 화면 위쪽에 짧은 알림을 띄웠다가 지운다. */
  showCallout(text: string, style?: { color?: string; stroke?: string; scale?: number }): void {
    const label = this.callout;
    this.scene.tweens.killTweensOf(label);
    label.setColor(style?.color ?? '#bfe9ff');
    label.setStroke(style?.stroke ?? '#0b2236', 8);
    label.setText(text).setVisible(true).setAlpha(1).setScale(style?.scale ?? 1.3);
    this.scene.tweens.chain({
      targets: label,
      tweens: [
        { scale: 1, duration: 140, ease: 'Back.easeOut' },
        { alpha: 0, duration: 350, delay: 600, onComplete: () => label.setVisible(false) },
      ],
    });
  }

  /** 연속 히트 카운터를 갱신한다. 2히트 이상부터 탄성 있게 팝인 표시한다. */
  setCombo(count: number, accent: 'normal' | 'counter' = 'normal'): void {
    const label = this.comboText;
    if (count < 2) {
      this.clearCombo();
      return;
    }
    this.scene.tweens.killTweensOf(label);
    const color = accent === 'counter' ? '#aeeeff' : count >= 10 ? '#fff2a6' : count >= 5 ? '#ffd45a' : '#ffe8b2';
    const stroke = accent === 'counter' ? '#0b263d' : count >= 10 ? '#5c1808' : '#261206';
    label.setColor(color).setStroke(stroke, 7);
    label.setText(count >= 10 ? `${count} HIT!!` : `${count} HIT!`).setVisible(true).setAlpha(1).setScale(1.38);
    this.scene.tweens.add({
      targets: label,
      scale: 1,
      duration: 130,
      ease: 'Back.easeOut',
    });
  }

  /** 히트 카운터가 끊겼을 때 부드럽게 지운다. */
  clearCombo(): void {
    const label = this.comboText;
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
    const visible = amount > 0.01;
    this.slowTint.setVisible(visible);
    if (visible) this.slowTint.setAlpha(0.16 * amount);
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

  /** 마나 막대. 보이는 값(내림한 정수)이 바뀔 때만 부른다. */
  setMp(mp: number, maxMp: number): void {
    const { x, y, width, height } = MP_BAR;
    const bar = this.mpBar;
    bar.clear();
    bar.fillStyle(0x1a1008, 0.85);
    bar.fillRoundedRect(x - 3, y - 3, width + 6, height + 6, 7);
    bar.fillStyle(0x12223a);
    bar.fillRoundedRect(x, y, width, height, 5);
    const ratio = maxMp > 0 ? mp / maxMp : 0;
    if (ratio > 0) {
      bar.fillStyle(0x3f86e0);
      bar.fillRoundedRect(x, y, Math.max(8, width * ratio), height, 5);
    }
    this.mpText.setText(`MP ${mp} / ${maxMp}`);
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
    this.xpText.setText(need > 0 ? `Lv. ${level}  ${xp} / ${need}` : `Lv. ${level}  MAX`);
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
    this.goldText.setText(`● ${gold.toLocaleString()} G`);
  }

  /**
   * herb: 약초 기운으로 늘어난 최대 체력(초록).
   * internal: 불완전 막기로 쌓인 회복 가능한 내상(체력 끝에서 이어지는 분홍-보라 구간).
   */
  setHp(hp: number, maxHp: number, herb = 0, internal = 0): void {
    const { x, y, width, height } = BAR;
    const ratio = hp / maxHp;
    const bar = this.bar;
    bar.clear();
    bar.fillStyle(0x1a1008, 0.85);
    bar.fillRoundedRect(x - 3, y - 3, width + 6, height + 6, 9);
    bar.fillStyle(0x3a1512);
    bar.fillRoundedRect(x, y, width, height, 7);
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
    const suffix = [herb > 0 ? `약초 +${herb}` : '', internal > 0 ? `내상 ${internal}` : ''].filter(Boolean).join(' · ');
    this.hpText.setText(suffix ? `HP ${hp} / ${maxHp}  ${suffix}` : `HP ${hp} / ${maxHp}`);
  }

  layout(width: number): void {
    this.badge.setX(width / 2);
    this.hint?.setX(width / 2);
    this.levelUpText.setX(width / 2);
    this.callout.setX(width / 2);
    this.slowTint.setSize(width, VIEW_HEIGHT);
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
