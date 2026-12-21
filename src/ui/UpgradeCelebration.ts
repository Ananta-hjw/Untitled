import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { heroPreviewWalkTexture } from '../entities/HeroSprite';
import { MENU_COLOR, drawMenuCard, drawMenuFrame, menuButton, menuText, placeMenuButton } from './menuSkin';
import { upgradeStageTheme, type UpgradeVisual } from './upgradeTheme';

export type { UpgradeVisual };

export interface UpgradeRow {
  label: string;
  before: string;
  after: string;
  change?: string;
}

export interface UpgradeNotice {
  title: string;
  subject: string;
  rows: UpgradeRow[];
  note?: string;
  /** 물약 강화 재료 등 보상의 전용 그림 키. */
  illustration?: string;
  /** 무기·방어구 외형이 진화한 승급일 때만 넣는다(축하 카드 변신 프리뷰·광륜·불티 연출). */
  visual?: UpgradeVisual;
}

const DEPTH = DEPTH_UI + 100;
const GAIN = '#c6e2b0';
const SPARK_COUNT = 12;

export class UpgradeCelebration {
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly haloOuter: Phaser.GameObjects.Graphics;
  private readonly haloInner: Phaser.GameObjects.Graphics;
  private readonly showcaseBg: Phaser.GameObjects.Graphics;
  private readonly previewHero: Phaser.GameObjects.Image;
  private readonly previewGrip: Phaser.GameObjects.Image;
  private readonly previewBlade: Phaser.GameObjects.Image;
  private readonly rewardArt: Phaser.GameObjects.Image;
  private readonly glintBar: Phaser.GameObjects.Graphics;
  private readonly starSpark: Phaser.GameObjects.Graphics;
  private readonly flashDisc: Phaser.GameObjects.Graphics;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly sparks: Phaser.GameObjects.Graphics[] = [];
  private readonly title: Phaser.GameObjects.Text;
  private readonly subject: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly confirmButton: Phaser.GameObjects.Text;
  private readonly rows: Phaser.GameObjects.Text[][] = [];
  private readonly queue: Array<{ notice: UpgradeNotice; afterConfirm?: () => void }> = [];
  private readonly activeTimers: Phaser.Time.TimerEvent[] = [];
  private notice?: UpgradeNotice;
  private afterConfirm?: () => void;
  private confirmPressed = false;
  private previewCenterX = 0;
  private previewCenterY = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly onClose: () => void) {
    this.shade = scene.add.rectangle(0, 0, 1, VIEW_HEIGHT, 0x0c0806, .76)
      .setOrigin(0).setDepth(DEPTH).setScrollFactor(0).setVisible(false);
    this.panel = scene.add.graphics().setDepth(DEPTH + 1).setScrollFactor(0).setVisible(false);
    this.showcaseBg = scene.add.graphics().setDepth(DEPTH + 2).setScrollFactor(0).setVisible(false);
    this.haloOuter = scene.add.graphics().setDepth(DEPTH + 2).setScrollFactor(0).setVisible(false);
    this.haloInner = scene.add.graphics().setDepth(DEPTH + 2).setScrollFactor(0).setVisible(false);

    this.previewHero = scene.add.image(0, 0, '__DEFAULT').setDepth(DEPTH + 3).setScrollFactor(0).setVisible(false);
    this.previewGrip = scene.add.image(0, 0, '__DEFAULT').setDepth(DEPTH + 3).setScrollFactor(0).setVisible(false);
    this.previewBlade = scene.add.image(0, 0, '__DEFAULT').setDepth(DEPTH + 4).setScrollFactor(0).setVisible(false);

    this.rewardArt = scene.add.image(0, 0, '__DEFAULT').setDepth(DEPTH + 3).setScrollFactor(0)
      .setVisible(false).setName('upgrade-reward-art');

    this.glintBar = scene.add.graphics().setDepth(DEPTH + 5).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.starSpark = scene.add.graphics().setDepth(DEPTH + 5).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.flashDisc = scene.add.graphics().setDepth(DEPTH + 6).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.badgeText = this.text(17, MENU_COLOR.gold, true).setDepth(DEPTH + 5).setOrigin(.5);

    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks.push(
        scene.add.graphics().setDepth(DEPTH + 5).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setVisible(false),
      );
    }

    this.title = this.text(34, MENU_COLOR.gold, true).setOrigin(.5);
    this.subject = this.text(21, MENU_COLOR.ink).setOrigin(.5);
    this.note = this.text(18, MENU_COLOR.muted).setOrigin(.5);
    this.confirmButton = menuButton(scene, DEPTH + 6, '확인', () => {
      if (this.confirmPressed) this.confirm();
    }, 21)
      .on('pointerdown', () => { this.confirmPressed = true; })
      .on('pointerout', () => { this.confirmPressed = false; })
      .setVisible(false).disableInteractive();
  }

  get isOpen(): boolean { return this.notice !== undefined; }

  show(notice: UpgradeNotice, afterConfirm?: () => void): void {
    if (this.notice) {
      this.queue.push({ notice, afterConfirm });
      return;
    }
    this.present(notice, afterConfirm);
  }

  private present(notice: UpgradeNotice, afterConfirm?: () => void): void {
    this.stopShowcaseAnimations();
    this.notice = notice;
    this.afterConfirm = afterConfirm;
    this.confirmPressed = false;
    this.shade.setVisible(true).setInteractive();
    this.panel.setVisible(true);
    this.title.setText(notice.title).setVisible(true);
    this.subject.setText(notice.subject).setVisible(true);
    this.note.setText(notice.note ?? '').setVisible(!!notice.note);
    notice.rows.forEach((entry, index) => {
      const row = this.rows[index] ?? (this.rows[index] = [
        this.text(20, MENU_COLOR.ink, true).setOrigin(0, .5),
        this.text(20, MENU_COLOR.muted).setOrigin(.5),
        this.text(18, MENU_COLOR.gold).setOrigin(.5),
        this.text(23, MENU_COLOR.ink, true).setOrigin(.5),
        this.text(17, GAIN, true).setOrigin(.5),
      ]);
      [entry.label, entry.before, '→', entry.after, entry.change ?? ''].forEach((value, col) => {
        row[col].setText(value).setVisible(true);
      });
    });
    for (let i = notice.rows.length; i < this.rows.length; i++) {
      this.rows[i].forEach(text => text.setVisible(false));
    }
    this.layout(this.scene.scale.gameSize.width);
    const activeRows = this.rows.slice(0, notice.rows.length).flat();
    const contents = [this.panel, this.title, this.subject, this.note, this.confirmButton, ...activeRows];
    this.scene.tweens.killTweensOf(contents);
    contents.forEach(object => object.setAlpha(.4));
    this.scene.tweens.add({ targets: contents, alpha: 1, duration: 220, ease: 'Quad.easeOut' });
    this.title.setScale(notice.visual ? 0.86 : 0.94);
    this.scene.tweens.add({
      targets: this.title,
      scale: 1,
      duration: notice.visual ? 300 : 200,
      ease: 'Back.easeOut',
    });

    if (notice.visual) this.playShowcase(notice.visual);
  }

  private playShowcase(visual: UpgradeVisual): void {
    const theme = upgradeStageTheme(visual.stage);
    const cx = this.previewCenterX;
    const cy = this.previewCenterY;

    // 1. 회전하는 광륜(1단계 단일, 3·5단계 이중 역회전)
    this.drawHalo(this.haloOuter, 78, theme.primary, 12, 0.28);
    this.haloOuter.setPosition(cx, cy).setAlpha(0).setScale(0.65).setRotation(0).setVisible(true);
    this.scene.tweens.add({ targets: this.haloOuter, alpha: 1, scale: 1, duration: 320, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: this.haloOuter, rotation: Math.PI * 2, duration: 11000, repeat: -1 });

    if (theme.doubleRing) {
      this.drawHalo(this.haloInner, 54, theme.secondary, 8, 0.36);
      this.haloInner.setPosition(cx, cy).setAlpha(0).setScale(0.55).setRotation(0).setVisible(true);
      this.scene.tweens.add({ targets: this.haloInner, alpha: 1, scale: 1, duration: 360, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: this.haloInner, rotation: -Math.PI * 2, duration: 7600, repeat: -1 });
    }

    // 2. 무기/방어구 실물 프리뷰
    const showArmor = (visual.kind === 'armor' || visual.kind === 'both') && visual.armorAfter !== undefined;
    const showWeapon = (visual.kind === 'weapon' || visual.kind === 'both') && !!visual.weaponId && this.scene.textures.exists('hero-weapons');
    const heroX = showArmor && showWeapon ? cx - 68 : cx;
    const weaponX = showArmor && showWeapon ? cx + 76 : cx;

    if (showArmor && this.scene.textures.exists('hero-academy-walk')) {
      const beforeKey = heroPreviewWalkTexture(this.scene, visual.armorBefore ?? 0);
      const afterKey = heroPreviewWalkTexture(this.scene, visual.armorAfter!);
      const fitScale = (key: string) => {
        const fr = this.scene.textures.getFrame(key, 'walk-0');
        return fr ? Math.min(118 / fr.height, 92 / fr.width) : 0.42;
      };
      this.previewHero
        .setTexture(beforeKey, 'walk-0')
        .setOrigin(0.5, 0.5)
        .setPosition(heroX, cy + 4)
        .setScale(fitScale(beforeKey) * 0.9)
        .setAlpha(0)
        .clearTint()
        .setVisible(true);
      this.scene.tweens.add({
        targets: this.previewHero,
        alpha: 1,
        scale: fitScale(beforeKey),
        duration: 200,
        ease: 'Quad.easeOut',
      });
      // 250ms 뒤 밝은 섬광과 함께 새 방어구 외형으로 변신
      this.activeTimers.push(this.scene.time.delayedCall(250, () => {
        if (!this.notice) return;
        this.pulseFlashDisc(heroX, cy + 4, 66, theme.glow);
        this.previewHero
          .setTexture(afterKey, 'walk-0')
          .setTint(theme.glow)
          .setTintMode(Phaser.TintModes.ADD)
          .setScale(fitScale(afterKey) * 1.12);
        this.scene.tweens.add({
          targets: this.previewHero,
          scale: fitScale(afterKey),
          duration: 280,
          ease: 'Back.easeOut',
        });
        this.activeTimers.push(this.scene.time.delayedCall(150, () => {
          this.previewHero.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }));
      }));
    }

    if (showWeapon && visual.weaponId) {
      const gripName = `${visual.weaponId}-grip`;
      const bladeName = `${visual.weaponId}-blade`;
      const tex = this.scene.textures.get('hero-weapons');
      if (tex.has(bladeName) && tex.has(gripName)) {
        const bf = tex.get(bladeName);
        const wScale = Math.min(148 / Math.max(1, bf.width), 62 / Math.max(1, bf.height));
        const angle = -0.44;
        for (const [img, part] of [[this.previewGrip, gripName], [this.previewBlade, bladeName]] as const) {
          img.setTexture('hero-weapons', part)
            .setOrigin(0.32, 0.5)
            .setPosition(weaponX - 24, cy + 16)
            .setRotation(angle)
            .setScale(wScale * 0.65)
            .setAlpha(0)
            .setVisible(true);
          this.scene.tweens.add({
            targets: img,
            alpha: 1,
            scale: wScale,
            duration: 280,
            ease: 'Back.easeOut',
          });
        }
        // 칼날 위를 스쳐 지나가는 광택 스윕 + 칼끝 십자 별빛
        this.playGlintSweep(weaponX, cy, theme.glow);
        this.playStarSpark(weaponX + 46, cy - 26, theme.glow, theme.primary);
      }
    } else if (showArmor) {
      this.playStarSpark(heroX + 36, cy - 36, theme.glow, theme.primary);
    }

    // 3. 위로 흩어지는 불티 파티클
    const count = Math.min(SPARK_COUNT, visual.stage >= 5 ? 12 : visual.stage >= 3 ? 9 : 6);
    for (let i = 0; i < count; i++) {
      const sp = this.sparks[i];
      const radius = i % 2 === 0 ? 3 : 2;
      const color = i % 3 === 0 ? theme.glow : i % 2 === 0 ? theme.primary : theme.secondary;
      sp.clear().fillStyle(color, 1).fillCircle(0, 0, radius);
      const startX = cx + ((i / Math.max(1, count - 1)) - 0.5) * 260 + (i % 3 - 1) * 14;
      const startY = cy + 44 + (i % 4) * 8;
      sp.setPosition(startX, startY).setAlpha(0).setScale(0.7).setVisible(true);
      this.scene.tweens.add({
        targets: sp,
        y: startY - 76 - (i % 3) * 18,
        x: startX + (i % 2 === 0 ? 14 : -14),
        alpha: { from: 0.95, to: 0 },
        scale: { from: 1.15, to: 0.35 },
        delay: (i * 95) % 600,
        duration: 950 + (i % 3) * 220,
        ease: 'Quad.easeOut',
        repeat: -1,
      });
    }

    // 4. 외형 해금 배지
    if (visual.badge) {
      this.badgeText
        .setText(`✦  ${visual.badge}  ✦`)
        .setColor(theme.badgeHex)
        .setPosition(cx, cy + 68)
        .setAlpha(0)
        .setVisible(true);
      this.scene.tweens.add({ targets: this.badgeText, alpha: 1, delay: 160, duration: 240 });
    }
  }

  private drawHalo(g: Phaser.GameObjects.Graphics, radius: number, color: number, rays: number, alpha: number): void {
    g.clear();
    g.lineStyle(2, color, alpha * 1.4).strokeCircle(0, 0, radius * 0.72);
    g.lineStyle(1, color, alpha * 0.9).strokeCircle(0, 0, radius * 0.96);
    g.fillStyle(color, alpha * 0.65);
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2;
      const inner = radius * 0.32;
      const outer = i % 2 === 0 ? radius : radius * 0.78;
      const spread = 0.08;
      g.fillTriangle(
        Math.cos(a - spread) * inner, Math.sin(a - spread) * inner,
        Math.cos(a + spread) * inner, Math.sin(a + spread) * inner,
        Math.cos(a) * outer, Math.sin(a) * outer,
      );
    }
  }

  private pulseFlashDisc(x: number, y: number, radius: number, color: number): void {
    this.flashDisc.clear();
    this.flashDisc.fillStyle(color, 0.72).fillCircle(0, 0, radius * 0.65);
    this.flashDisc.lineStyle(4, color, 0.95).strokeCircle(0, 0, radius);
    this.flashDisc.setPosition(x, y).setScale(0.3).setAlpha(1).setVisible(true);
    this.scene.tweens.killTweensOf(this.flashDisc);
    this.scene.tweens.add({
      targets: this.flashDisc,
      scale: 1.55,
      alpha: 0,
      duration: 360,
      ease: 'Quad.easeOut',
      onComplete: () => this.flashDisc.setVisible(false),
    });
  }

  private playGlintSweep(cx: number, cy: number, color: number): void {
    this.glintBar.clear();
    this.glintBar.fillStyle(color, 0.75).fillRect(-10, -42, 20, 84);
    this.glintBar.fillStyle(0xffffff, 0.95).fillRect(-3, -42, 6, 84);
    this.glintBar.setPosition(cx - 88, cy).setRotation(0.45).setAlpha(0).setVisible(true);
    this.scene.tweens.killTweensOf(this.glintBar);
    this.scene.tweens.chain({
      targets: this.glintBar,
      tweens: [
        { x: cx - 18, alpha: 0.9, duration: 150, delay: 200, ease: 'Quad.easeOut' },
        { x: cx + 92, alpha: 0, duration: 240, ease: 'Quad.easeIn', onComplete: () => this.glintBar.setVisible(false) },
      ],
    });
  }

  private playStarSpark(x: number, y: number, coreColor: number, rayColor: number): void {
    const g = this.starSpark;
    g.clear();
    g.fillStyle(rayColor, 0.85);
    g.fillTriangle(-24, 0, 24, 0, 0, -4).fillTriangle(-24, 0, 24, 0, 0, 4);
    g.fillTriangle(0, -24, 0, 24, -4, 0).fillTriangle(0, -24, 0, 24, 4, 0);
    g.fillStyle(coreColor, 1).fillCircle(0, 0, 5);
    g.setPosition(x, y).setScale(0.2).setAlpha(0).setRotation(0).setVisible(true);
    this.scene.tweens.killTweensOf(g);
    this.scene.tweens.chain({
      targets: g,
      tweens: [
        { scale: 1.15, alpha: 1, rotation: 0.45, duration: 220, delay: 260, ease: 'Back.easeOut' },
        { scale: 0.65, alpha: 0.45, rotation: 1.0, duration: 480, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 },
      ],
    });
  }

  private stopShowcaseAnimations(): void {
    for (const t of this.activeTimers) t.remove(false);
    this.activeTimers.length = 0;
    const objects = [
      this.haloOuter, this.haloInner, this.showcaseBg,
      this.previewHero, this.previewGrip, this.previewBlade, this.rewardArt,
      this.glintBar, this.starSpark, this.flashDisc, this.badgeText,
      ...this.sparks,
    ];
    this.scene.tweens.killTweensOf(objects);
    for (const o of objects) o.setVisible(false);
    this.previewHero.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
  }

  confirm(): void {
    if (!this.notice) return;
    this.stopShowcaseAnimations();
    const callback = this.afterConfirm;
    this.notice = undefined;
    this.afterConfirm = undefined;
    const next = this.queue.shift();
    if (next) {
      callback?.();
      this.present(next.notice, next.afterConfirm);
      return;
    }
    this.shade.setVisible(false).disableInteractive();
    this.panel.setVisible(false);
    for (const object of [this.title, this.subject, this.note, this.confirmButton, ...this.rows.flat()]) object.setVisible(false);
    this.confirmButton.disableInteractive();
    callback?.();
    this.onClose();
  }

  layout(width: number): void {
    const notice = this.notice;
    if (!notice) return;
    this.shade.setSize(width, VIEW_HEIGHT);
    this.shade.input?.hitArea.setSize(width, VIEW_HEIGHT);

    const hasVisual = !!notice.visual;
    const illustration = notice.illustration && this.scene.textures.exists(notice.illustration) ? notice.illustration : undefined;
    const showcaseHeight = hasVisual ? 156 : illustration ? 118 : 0;
    const w = Math.min(680, width - 36);
    const x = (width - w) / 2, center = width / 2;
    const noteHeight = notice.note ? 32 : 0;
    const maxRowH = notice.rows.length > 5 || hasVisual ? 38 : 50;
    const rowHeight = Math.max(30, Math.min(maxRowH, Math.floor((VIEW_HEIGHT - 28 - 200 - showcaseHeight - noteHeight) / Math.max(1, notice.rows.length))));
    const h = 200 + showcaseHeight + notice.rows.length * rowHeight + noteHeight;
    const y = Math.max(14, (VIEW_HEIGHT - h) / 2);
    drawMenuFrame(this.panel, x, y, w, h);
    const gold = notice.visual ? upgradeStageTheme(notice.visual.stage).primary : 0xd8ae69;
    this.panel.lineStyle(1, gold, .75);
    this.panel.lineBetween(x + 38, y + 34, center - 27, y + 34);
    this.panel.lineBetween(center + 27, y + 34, x + w - 38, y + 34);
    this.panel.fillStyle(gold)
      .fillTriangle(center - 9, y + 34, center, y + 23, center + 9, y + 34)
      .fillTriangle(center - 9, y + 34, center, y + 45, center + 9, y + 34);
    this.panel.fillStyle(gold, .65).fillCircle(center - 17, y + 34, 2).fillCircle(center + 17, y + 34, 2);
    this.title.setPosition(center, y + 72);
    this.subject.setPosition(center, y + 109);

    if (hasVisual && notice.visual) {
      const theme = upgradeStageTheme(notice.visual.stage);
      const boxY = y + 130;
      const boxH = showcaseHeight - 10;
      this.previewCenterX = center;
      this.previewCenterY = boxY + boxH / 2 - 8;
      this.showcaseBg.clear();
      this.showcaseBg.fillStyle(0x14100d, 0.72).fillRoundedRect(x + 23, boxY, w - 46, boxH, 10);
      this.showcaseBg.lineStyle(1.5, theme.primary, 0.55).strokeRoundedRect(x + 23, boxY, w - 46, boxH, 10);
      this.showcaseBg.setVisible(true);
      this.haloOuter.setPosition(this.previewCenterX, this.previewCenterY);
      this.haloInner.setPosition(this.previewCenterX, this.previewCenterY);
      this.badgeText.setPosition(this.previewCenterX, this.previewCenterY + 68);
    } else {
      this.showcaseBg.setVisible(false);
    }

    if (illustration) {
      this.rewardArt.setTexture(illustration).setPosition(center, y + 184).setVisible(true);
      this.rewardArt.setScale(Math.min(124 / this.rewardArt.width, 98 / this.rewardArt.height));
    }

    const rowsStart = y + 136 + showcaseHeight;
    notice.rows.forEach((_entry, i) => {
      const top = rowsStart + i * rowHeight;
      drawMenuCard(this.panel, x + 23, top, w - 46, rowHeight - 5, notice.rows.length === 1);
      const anchors = [x + 39, x + w * .49, x + w * .60, x + w * .71, x + w * .88];
      this.rows[i].forEach((text, col) => text.setPosition(anchors[col], top + (rowHeight - 5) / 2));
    });
    const footer = y + h - 32;
    this.note.setPosition(center, footer - 40);
    placeMenuButton(this.panel, this.confirmButton, center, footer, 168, 47, 'primary');
  }

  private text(size: number, color: string, bold = false): Phaser.GameObjects.Text {
    return menuText(this.scene, DEPTH + 2, '', size, color, bold).setVisible(false);
  }
}
