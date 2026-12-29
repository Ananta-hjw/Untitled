import Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../config';
import type { PaintTurns } from '../core/paintTurns';
import { restyle } from './restyle';
import { sceneTurns } from './sceneTurns';
import { upgradeStageTheme, type UpgradeVisual } from './upgradeTheme';

/**
 * 성장 연출: 적을 쓰러뜨렸을 때 떠오르는 "+10 EXP"와 레벨이 오를 때 발밑에서 퍼지는 빛.
 * 모두 처음에 만들어 둔 객체를 다시 쓴다.
 */

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const POPUP_COUNT = 4;

export class ProgressEffects {
  private readonly scene: Phaser.Scene;
  private readonly popups: Phaser.GameObjects.Text[] = [];
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly outerRing: Phaser.GameObjects.Graphics;
  private readonly pillar: Phaser.GameObjects.Graphics;
  private readonly bladeStar: Phaser.GameObjects.Graphics;
  private readonly burstSparks: Phaser.GameObjects.Graphics[] = [];
  private nextPopup = 0;
  private readonly turns: PaintTurns;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.turns = sceneTurns(scene);
    for (let i = 0; i < POPUP_COUNT; i++) {
      this.popups.push(
        scene.add
          .text(0, 0, '', {
            fontFamily: FONT,
            fontSize: '24px',
            fontStyle: 'bold',
            color: '#ffd76a',
            stroke: '#1a1008',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(DEPTH_LIGHTING + 6)
          .setResolution(2)
          .setVisible(false),
      );
    }

    // 원점을 중심으로 한 고리를 한 번만 그리고, 위치와 크기만 바꿔 가며 쓴다.
    this.ring = scene.add.graphics().setDepth(DEPTH_LIGHTING + 6).setVisible(false);
    this.ring.lineStyle(6, 0xffd76a, 1).strokeEllipse(0, 0, 120, 40);
    this.ring.lineStyle(14, 0xffd76a, 0.25).strokeEllipse(0, 0, 120, 40);

    this.outerRing = scene.add.graphics().setDepth(DEPTH_LIGHTING + 6).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.pillar = scene.add.graphics().setDepth(DEPTH_LIGHTING + 5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.bladeStar = scene.add.graphics().setDepth(DEPTH_LIGHTING + 7).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    for (let i = 0; i < 24; i++) {
      this.burstSparks.push(
        scene.add.graphics().setDepth(DEPTH_LIGHTING + 7).setBlendMode(Phaser.BlendModes.ADD).setVisible(false),
      );
    }
  }

  /** 쓰러진 적 위로 얻은 경험치를 띄운다. */
  showXp(x: number, y: number, amount: number): void {
    this.showPopup(x, y, `+${amount} EXP`);
  }

  /** 떠올랐다 사라지는 짧은 글 (경험치, 골드, 주운 아이템, 태세 감소·기절) */
  showPopup(x: number, y: number, label: string, color = '#ffd76a'): void {
    const text = this.popups[this.nextPopup], key = `popup-${this.nextPopup}`;
    this.nextPopup = (this.nextPopup + 1) % POPUP_COUNT;
    this.scene.tweens.killTweensOf(text);
    text.setVisible(false);
    this.turns.put(key, () => restyle(text, label, { color }), () => this.floatUp(text, x, y));
  }

  private floatUp(text: Phaser.GameObjects.Text, x: number, y: number): void {
    text.setPosition(x, y).setAlpha(1).setScale(1.18).setVisible(true);
    this.scene.tweens.chain({
      targets: text,
      tweens: [
        { scale: 1, y: y - 10, duration: 110, ease: 'Back.easeOut' },
        { y: y - 48, alpha: 0, delay: 220, duration: 620, ease: 'Quad.easeOut', onComplete: () => text.setVisible(false) },
      ],
    });
  }

  /** 발밑에서 금색 고리가 퍼진다. */
  levelUpBurst(x: number, y: number): void {
    const ring = this.ring;
    this.scene.tweens.killTweensOf(ring);
    ring.setPosition(x, y).setScale(0.4).setAlpha(1).setVisible(true);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.2,
      alpha: 0,
      duration: 650,
      ease: 'Quad.easeOut',
      onComplete: () => ring.setVisible(false),
    });
  }

  /**
   * 필드 위 시온의 무기·방어구 외형 진화 변신 연출:
   * - 방어구(또는 동시 진화): 발밑 마법진 고리(3·5단계 이중 광륜) + 수직 빛기둥 + 상승 불티
   * - 무기: 검 위치에서 회전하는 십자 별빛 섬광 + 불꽃 흩어짐
   */
  gearTransformBurst(x: number, y: number, visual: UpgradeVisual, blade?: { x: number; y: number }): void {
    const theme = upgradeStageTheme(visual.stage);
    const showArmor = visual.kind === 'armor' || visual.kind === 'both';
    const showWeapon = visual.kind === 'weapon' || visual.kind === 'both';

    // 발밑 광륜 고리
    this.outerRing.clear();
    this.outerRing.lineStyle(5, theme.primary, 0.95).strokeEllipse(0, 0, 136, 48);
    this.outerRing.lineStyle(14, theme.secondary, 0.35).strokeEllipse(0, 0, 152, 54);
    this.outerRing.setPosition(x, y).setScale(0.35).setAlpha(1).setVisible(true);
    this.scene.tweens.killTweensOf(this.outerRing);
    this.scene.tweens.add({
      targets: this.outerRing,
      scale: theme.doubleRing ? 2.6 : 2.15,
      alpha: 0,
      duration: 720,
      ease: 'Quad.easeOut',
      onComplete: () => this.outerRing.setVisible(false),
    });

    if (showArmor || theme.doubleRing) {
      this.levelUpBurst(x, y);
    }

    // 방어구 외형 해금 시 시온 몸을 감싸 솟아오르는 수직 빛기둥
    if (showArmor) {
      const p = this.pillar;
      p.clear();
      p.fillStyle(theme.secondary, 0.24).fillRect(-44, -230, 88, 232);
      p.fillStyle(theme.primary, 0.36).fillRect(-26, -248, 52, 250);
      p.fillStyle(theme.glow, 0.55).fillRect(-10, -260, 20, 260);
      p.setPosition(x, y + 6).setScale(1.15, 0.2).setAlpha(0.95).setVisible(true);
      this.scene.tweens.killTweensOf(p);
      this.scene.tweens.chain({
        targets: p,
        tweens: [
          { scaleX: 1, scaleY: 1, alpha: 0.95, duration: 190, ease: 'Cubic.easeOut' },
          { scaleX: 0.25, scaleY: 1.15, alpha: 0, duration: 480, ease: 'Quad.easeIn', onComplete: () => p.setVisible(false) },
        ],
      });
    }

    // 무기 외형 변경 시 검 위치(또는 몸통 옆)에서 십자 별빛 섬광
    if (showWeapon) {
      const bx = blade?.x ?? (x + 28);
      const by = blade?.y ?? (y - 84);
      const s = this.bladeStar;
      s.clear();
      s.fillStyle(theme.primary, 0.88);
      s.fillTriangle(-44, 0, 44, 0, 0, -6).fillTriangle(-44, 0, 44, 0, 0, 6);
      s.fillTriangle(0, -44, 0, 44, -6, 0).fillTriangle(0, -44, 0, 44, 6, 0);
      s.lineStyle(3, theme.secondary, 0.85).strokeCircle(0, 0, 22);
      s.fillStyle(theme.glow, 1).fillCircle(0, 0, 9);
      s.setPosition(bx, by).setScale(0.2).setAlpha(1).setRotation(0).setVisible(true);
      this.scene.tweens.killTweensOf(s);
      this.scene.tweens.chain({
        targets: s,
        tweens: [
          { scale: theme.doubleRing ? 1.35 : 1.1, rotation: 0.4, duration: 170, ease: 'Back.easeOut' },
          { scale: 0.15, alpha: 0, rotation: 1.15, duration: 420, ease: 'Quad.easeIn', onComplete: () => s.setVisible(false) },
        ],
      });
    }

    // 상승 불티 파티클(1·3·5단계에 따라 수량·화려함 증가)
    const count = Math.min(this.burstSparks.length, theme.sparkCount);
    const originX = showWeapon && !showArmor ? (blade?.x ?? x + 22) : x;
    const originY = showWeapon && !showArmor ? (blade?.y ?? y - 80) : y - 16;
    for (let i = 0; i < count; i++) {
      const sp = this.burstSparks[i];
      this.scene.tweens.killTweensOf(sp);
      const color = i % 3 === 0 ? theme.glow : i % 2 === 0 ? theme.primary : theme.secondary;
      const rad = i % 3 === 0 ? 4 : 2.8;
      sp.clear().fillStyle(color, 1).fillCircle(0, 0, rad);
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.25;
      const spread = showArmor ? 26 + (i % 4) * 14 : 18 + (i % 3) * 14;
      const sx = originX + Math.cos(angle) * spread * 0.45;
      const sy = originY + Math.sin(angle) * spread * 0.25;
      const tx = originX + Math.cos(angle) * (spread * 1.65);
      const ty = showArmor ? sy - 110 - (i % 5) * 28 : sy + Math.sin(angle) * spread * 1.4 - 44;
      sp.setPosition(sx, sy).setScale(1.1).setAlpha(1).setVisible(true);
      this.scene.tweens.add({
        targets: sp,
        x: tx,
        y: ty,
        alpha: 0,
        scale: 0.25,
        delay: (i % 4) * 35,
        duration: 540 + (i % 4) * 120,
        ease: 'Quad.easeOut',
        onComplete: () => sp.setVisible(false),
      });
    }

    if (visual.badge) {
      this.showPopup(x, y - 188, `✦ ${visual.badge}`, theme.badgeHex);
    }
  }
}
