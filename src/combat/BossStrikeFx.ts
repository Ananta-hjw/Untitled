// 보스 연계(combat/bossMoves.ts)의 그림 보강. 공격 그림이 몇 장뿐이라 몸만 바뀌면 "팔만 쓱" 나오므로
// 짙은 먹선(ink) + 날 선 발광 궤적으로 체급감과 속도를 살린다:
//   - 앞발 할퀴기: 세 갈래 발톱 자국 + 얼음 파편
//   - 물줄기 채찍(정원지기): 굵은 수압 리본 + 물보라 파편
//   - 어깨 들이받기 / 도약 덮치기: 보스 테마 바람 줄 + 착지 방사형 균열·충격 고리
//   - 휩쓸기(집행자·루안): 바닥 조여 드는 예고 고리 + 몸 둘레를 도는 궤적
// 시간은 적의 게임 시계를 받는다(보는 것만, 판정은 bossMoves.ts).
import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import { BEAR_BRAM_MOTION_ART, FROST_MANE_EFFECT_ART, EXECUTIONER_ATTACK_ART, EXECUTIONER_COMBO_ART, GARDEN_WHIP_ART, registerBossEffect, type BossEffectArt } from './bossEffectArt';
import type { BossStrikeTheme } from './bossMoves';

interface ThemePalette {
  readonly ink: number;
  readonly main: number;
  readonly edge: number;
  readonly shard: number;
  readonly warn: number;
}

export interface SweepArt {
  readonly key: BossEffectArt;
  readonly frames: readonly [string, string, string];
}

const PALETTES: Record<BossStrikeTheme, ThemePalette> = {
  frost: { ink: 0x0b1624, main: 0xdff4ff, edge: 0xffffff, shard: 0xaad9f5, warn: 0xffc44d },
  water: { ink: 0x091d26, main: 0x7fd4f5, edge: 0xeafaff, shard: 0xaeeaff, warn: 0xffc44d },
  corrosion: { ink: 0x16091f, main: 0xb66fe8, edge: 0xf4dcff, shard: 0x8f4ec4, warn: 0xff9f52 },
  steel: { ink: 0x101318, main: 0xe9eef2, edge: 0xfff4c8, shard: 0xc9b48a, warn: 0xffc44d },
};

/** 궤적 전용 그림: 곰의 발톱, 정원지기의 채찍, 집행자의 휩쓸기 (강철 칼은 코드로 그린다) */
const TRAIL_ART: Partial<Record<BossStrikeTheme, BossEffectArt>> = {
  frost: FROST_MANE_EFFECT_ART,
  water: GARDEN_WHIP_ART,
  corrosion: EXECUTIONER_ATTACK_ART,
};
const CORROSION_SWEEP = ['claw-start', 'claw-sweep', 'claw-release'] as const;

const WATER_SEGMENTS = 24;

interface WaterSample {
  x: number; y: number; nx: number; ny: number; width: number;
}

export class BossStrikeFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly theme: BossStrikeTheme;
  private readonly attackTrail?: Phaser.GameObjects.Image;
  private readonly frostMotion?: Phaser.GameObjects.Image;
  private readonly executionerCombo?: Phaser.GameObjects.Image;
  private readonly water = Array.from({ length: WATER_SEGMENTS + 1 },
    (): WaterSample => ({ x: 0, y: 0, nx: 0, ny: 0, width: 0 }));
  private gDirty = false;
  private groundDirty = false;
  private readonly clawPoly: Phaser.Math.Vector2[] = Array.from({ length: 26 }, () => new Phaser.Math.Vector2());
  private readonly clawInk: Phaser.Math.Vector2[] = Array.from({ length: 26 }, () => new Phaser.Math.Vector2());
  private readonly clawOuter: Phaser.Math.Vector2[] = Array.from({ length: 13 }, () => new Phaser.Math.Vector2());
  private readonly sweepPoly: Phaser.Math.Vector2[] = Array.from({ length: 58 }, () => new Phaser.Math.Vector2());
  private readonly sweepInk: Phaser.Math.Vector2[] = Array.from({ length: 58 }, () => new Phaser.Math.Vector2());
  private readonly sweepOuter: Phaser.Math.Vector2[] = Array.from({ length: 29 }, () => new Phaser.Math.Vector2());

  constructor(scene: Phaser.Scene, theme: BossStrikeTheme = 'frost', private readonly sweepArt?: SweepArt) {
    this.theme = theme;
    this.g = scene.add.graphics().setName('boss-strike-fx');
    this.ground = scene.add.graphics().setName('boss-strike-ground').setDepth(-39);
    const key = this.sweepArt?.key ?? TRAIL_ART[theme];
    if (key && registerBossEffect(scene, key)) {
      this.attackTrail = scene.add.image(0, 0, key).setName(key).setVisible(false);
    }
    if (theme === 'frost' && registerBossEffect(scene, BEAR_BRAM_MOTION_ART)) {
      this.frostMotion = scene.add.image(0, 0, BEAR_BRAM_MOTION_ART)
        .setName('frost-mane-motion').setVisible(false);
    }
    if (theme === 'corrosion' && registerBossEffect(scene, EXECUTIONER_COMBO_ART)) {
      this.executionerCombo = scene.add.image(0, 0, EXECUTIONER_COMBO_ART, 'cleave-gather')
        .setName(EXECUTIONER_COMBO_ART).setVisible(false);
    }
  }

  private get pal(): ThemePalette {
    return PALETTES[this.theme];
  }

  clear(): void {
    if (this.gDirty) { this.g.clear(); this.gDirty = false; }
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.attackTrail?.visible) this.attackTrail.setVisible(false);
    if (this.frostMotion?.visible) this.frostMotion.setVisible(false);
    if (this.executionerCombo?.visible) this.executionerCombo.setVisible(false);
  }

  destroy(): void {
    this.g.destroy();
    this.ground.destroy();
    this.attackTrail?.destroy();
    this.frostMotion?.destroy();
    this.executionerCombo?.destroy();
  }

  /**
   * 앞발 할퀴기: 짙은 먹선 위에 몸 앞을 비스듬히 긋는 날 선 발톱 세 줄 + 얼음/파편 비산.
   * t는 일격 시작(0)부터 되돌림 끝(1)까지, 앞 35%에 그어지고 나머지 동안 사라진다.
   */
  claw(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number, contact = 0.35): void {
    this.clear();
    const g = this.g.setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const swing = Math.min(1, t / 0.35);
    const fade = t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65;
    const base = Math.atan2(aim.y, aim.x);
    const cy = y - height * 0.42;
    if (this.executionerCombo) {
      const load = Math.min(1, t / contact);
      const release = Math.max(0, (t - contact) / (1 - contact));
      const art = this.executionerCombo.setFrame(load < 0.70 ? 'cleave-gather' : release < 0.18 ? 'cleave-hit' : 'cleave-release');
      this.drawExecutioner(art, x + aim.x * reach * 0.52, cy + aim.y * reach * 0.36, y,
        base + side * (load - 1) * 0.38, reach * (0.66 + 0.48 * load + 0.13 * release), (0.40 + load * 0.60) * (1 - release), side < 0);
      return;
    }
    if (this.theme === 'frost' && this.attackTrail) {
      const swingAt = Math.min(1, t / contact);
      const release = Math.max(0, (t - contact) / (1 - contact));
      const art = this.attackTrail.setFrame(swingAt < 0.66 ? 'claw-wind' : release < 0.18 ? 'claw-hit' : 'claw-fade');
      const width = reach * (0.62 + 0.34 * swingAt + 0.17 * release);
      const angle = base + side * (swingAt - 1) * 0.55;
      art.setPosition(x + Math.cos(base) * reach * 0.60, cy + Math.sin(base) * reach * 0.41)
        .setOrigin(0.5).setRotation(Math.atan2(Math.sin(angle) * VERTICAL_SPEED_RATIO, Math.cos(angle)))
        .setFlipX(false).setFlipY(side < 0).setScale(width / art.frame.width)
        .setAlpha((0.55 + 0.45 * swingAt) * (1 - release)).setDepth(y + 3).setVisible(true);
      return;
    }
    this.gDirty = true;
    const clawPoly = this.clawPoly, clawInk = this.clawInk, clawOuter = this.clawOuter;
    const steps = 12;
    for (let k = -1; k <= 1; k++) {
      const radius = reach * (0.86 + k * 0.13);
      const from = base - side * 1.12, to = from + side * 2.24 * swing;
      for (let i = 0; i <= steps; i++) {
        const a = from + (to - from) * (i / steps);
        const thick = Math.sin((i / steps) * Math.PI) * (k === 0 ? 12 : 7.5);
        const r0 = radius - thick, r1 = radius + thick * 0.42;
        const cos = Math.cos(a), sin = Math.sin(a) * VERTICAL_SPEED_RATIO;
        const rev = steps * 2 + 1 - i;
        const ox = x + cos * r1, oy = cy + sin * r1;
        clawPoly[i]!.x = ox; clawPoly[i]!.y = oy;
        clawOuter[i]!.x = ox; clawOuter[i]!.y = oy;
        clawPoly[rev]!.x = x + cos * r0; clawPoly[rev]!.y = cy + sin * r0;
        clawInk[i]!.x = x + cos * (r1 + 4); clawInk[i]!.y = cy + sin * (r1 + 4);
        clawInk[rev]!.x = x + cos * (r0 - 3); clawInk[rev]!.y = cy + sin * (r0 - 3);
      }
      g.fillStyle(p.ink, (k === 0 ? 0.56 : 0.42) * fade).fillPoints(clawInk, true);
      g.fillStyle(p.main, (k === 0 ? 0.85 : 0.64) * fade).fillPoints(clawPoly, true);
      g.lineStyle(2.2, p.edge, 0.92 * fade).strokePoints(clawOuter, false);
    }
    const scatter = Math.max(0, (t - 0.14) / 0.86);
    if (scatter > 0) {
      for (let i = 0; i < 6; i++) {
        const a = base + side * (0.25 + (i - 2.5) * 0.28);
        const r = reach * (0.85 + 0.08 * (i % 3)) + 52 * scatter;
        const sx = x + Math.cos(a) * r;
        const sy = cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + 22 * scatter * scatter;
        const sz = (4.5 - (i % 3) * 0.9) * (1 - scatter * 0.4);
        g.fillStyle(p.edge, 0.85 * fade).fillTriangle(sx, sy - sz, sx + sz * 1.4, sy + sz * 0.4, sx - sz * 0.7, sy + sz);
      }
    }
  }

  /** 타격 프레임에 물살이 정면까지 펴지고, 채찍 끝이 지나간 뒤 포말이 아래로 흩어진다. */
  whip(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, contact: number, side: 1 | -1, reach: number): void {
    this.clear();
    this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const load = Math.min(1, t / contact);
    const release = Math.max(0, (t - contact) / (1 - contact));
    const snap = load ** 2;
    const front = Math.atan2(aim.y, aim.x);
    const tipAngle = front + side * ((snap - 1) * 1.30 + (1 - (1 - release) ** 2) * 1.18);
    if (this.theme === 'water' && this.attackTrail) {
      const frame = load < 0.78 ? 'whip-load' : release < 0.22 ? 'whip-snap' : 'whip-release';
      const art = this.attackTrail.setFrame(frame);
      const width = reach * (0.40 + 0.60 * snap);
      art.setPosition(x, y - height * 0.39).setOrigin(0.025, side === 1 ? 0.83 : 0.17)
        .setFlipY(side < 0).setRotation(Math.atan2(Math.sin(tipAngle) * VERTICAL_SPEED_RATIO, Math.cos(tipAngle)))
        .setScale(width / art.frame.width).setAlpha((0.48 + 0.52 * snap) * (1 - release) ** 1.3)
        .setDepth(y + 3).setVisible(true);
      return;
    }
    this.gDirty = true;
    this.waterRibbon(x, y - height * 0.39, reach * (0.37 + 0.63 * snap), reach * VERTICAL_SPEED_RATIO * (0.37 + 0.63 * snap),
      tipAngle, side * (0.68 + 0.60 * snap), t, (0.26 + 0.74 * snap) * (1 - release) ** 1.3);
  }

  private waterRibbon(x: number, y: number, rx: number, ry: number, tip: number, arc: number, t: number, alpha: number): void {
    const g = this.g;
    for (let i = 0; i <= WATER_SEGMENTS; i++) {
      const k = i / WATER_SEGMENTS;
      const a = tip - arc * (1 - k);
      const bend = 0.052 * Math.sin(15 * k - 15 * t) * Math.sin(Math.PI * k);
      const radius = 0.28 + 0.72 * k ** 0.76 + bend;
      const cos = Math.cos(a), sin = Math.sin(a);
      const p = this.water[i]!;
      p.x = x + cos * rx * radius;
      p.y = y + sin * ry * radius - 27 * Math.sin(Math.PI * k) + 10 * t * t;
      p.nx = cos;
      p.ny = sin * ry / rx;
      p.width = 0.4 + 23 * Math.sin(Math.PI * k) ** 0.7 * (0.73 + 0.21 * Math.sin(21 * k - 17 * t));
    }
    // 짙은 수심색, 투과광, 표면 반사를 분리한다. 끊긴 포말은 물결을 따라 앞쪽으로 흐른다.
    this.waterBand(-0.9, 0.72, 0x16384a, alpha * 0.86);
    this.waterBand(-0.53, 0.58, 0x498ba3, alpha * 0.90);
    this.waterBand(0.06, 0.48, 0xa5d5e0, alpha * 0.76);
    for (let i = 2; i < WATER_SEGMENTS - 1; i += 2) {
      const p = this.water[i]!, q = this.water[i + 1]!;
      const wash = 0.4 + 0.6 * Math.sin(i * 0.84 - 15 * t) ** 2;
      g.lineStyle(0.9 + wash, 0xe5f4ef, alpha * wash * 0.78).lineBetween(
        p.x + p.nx * p.width * 0.43, p.y + p.ny * p.width * 0.43,
        q.x + q.nx * q.width * 0.3, q.y + q.ny * q.width * 0.3,
      );
    }
    for (let i = 0; i < 15; i++) {
      const p = this.water[10 + (i * 7) % 14]!;
      const drift = 4 + t * (24 + (i % 5) * 13);
      const fall = (44 + (i % 4) * 15) * t * t - (25 + (i % 3) * 13) * t;
      const px = p.x + p.nx * drift, py = p.y + p.ny * drift + fall;
      const size = (1.7 + (i % 4) * 0.8) * (1 - 0.55 * t);
      g.fillStyle(0x3e7f99, alpha * 0.6).fillEllipse(px, py + 1.2, size * 1.55, size * 2.2);
      g.fillStyle(0xd8f1ee, alpha * 0.8).fillEllipse(px - 0.4, py, size, size * 1.55);
    }
  }

  private waterBand(inner: number, outer: number, color: number, alpha: number): void {
    const g = this.g.fillStyle(color, alpha).beginPath();
    const root = this.water[0]!;
    g.moveTo(root.x + root.nx * root.width * outer, root.y + root.ny * root.width * outer);
    for (let i = 1; i <= WATER_SEGMENTS; i++) {
      const p = this.water[i]!;
      g.lineTo(p.x + p.nx * p.width * outer, p.y + p.ny * p.width * outer);
    }
    for (let i = WATER_SEGMENTS; i >= 0; i--) {
      const p = this.water[i]!;
      g.lineTo(p.x + p.nx * p.width * inner, p.y + p.ny * p.width * inner);
    }
    g.closePath().fillPath();
  }

  /** 어깨 들이받기·크게 내딛기: 달려드는 동안 몸 뒤로 흐르는 테마 바람 줄 (progress 0~1) */
  rush(x: number, y: number, height: number, aim: { x: number; y: number }, progress: number): void {
    this.clear();
    const g = this.g.setDepth(y - 1);
    if (progress <= 0 || progress >= 1) return;
    const p = this.pal;
    const nx = -aim.y, ny = aim.x;
    const fade = Math.sin(progress * Math.PI);
    if (this.frostMotion) {
      this.drawFrostMotion(this.frostMotion, progress < 0.45 ? 'frost-rush-start' : 'frost-rush-fast', x, y, aim, y - height * 0.30,
        135 + 95 * progress, fade * 0.93);
      return;
    }
    this.gDirty = true;
    for (let i = -2; i <= 2; i++) {
      const off = i * height * 0.14;
      const sx = x + nx * off - aim.x * 26, sy = y - height * 0.45 + ny * off * VERTICAL_SPEED_RATIO;
      const len = 96 + 44 * (2 - Math.abs(i));
      const ex = sx - aim.x * len, ey = sy - aim.y * len * VERTICAL_SPEED_RATIO;
      g.lineStyle(5 - Math.abs(i) * 0.8, p.ink, 0.42 * fade).lineBetween(sx, sy, ex, ey);
      g.lineStyle(2.8 - Math.abs(i) * 0.45, p.main, 0.7 * fade).lineBetween(sx, sy, ex, ey);
    }
  }

  /** 도약 덮치기 공중 구간: 몸 뒤로 흐르는 포물선 바람 줄과 바닥 착지 예고 링 */
  leapAir(x: number, y: number, height: number, aim: { x: number; y: number }, progress: number, arcHeight: number, rx: number, ry: number): void {
    this.clear();
    const ground = this.ground;
    const g = this.g.setDepth(y - 1);
    if (progress <= 0 || progress >= 1) return;
    const p = this.pal;
    const lift = Math.sin(progress * Math.PI) * arcHeight;
    const fade = Math.sin(progress * Math.PI);
    // 바닥에 좁아지는 착지 예고 링 (착지 직전 선명해진다)
    const ringScale = 1.25 - 0.25 * progress;
    this.groundDirty = true;
    ground.lineStyle(2.5, p.warn, (0.25 + 0.55 * progress)).strokeEllipse(x, y, rx * 1.45 * ringScale, ry * 1.45 * ringScale, 24);
    if (this.executionerCombo) {
      const art = this.executionerCombo.setFrame('cleave-drop');
      this.drawExecutioner(art, x + aim.x * 38, y - height * 0.42 - lift, y,
        aim.x * 0.22, 88 + 66 * progress, Math.min(1, progress * 2.5), false);
      return;
    }
    this.gDirty = true;
    const nx = -aim.y, ny = aim.x;
    for (let i = -2; i <= 2; i++) {
      const off = i * height * 0.13;
      const sx = x + nx * off, sy = y - height * 0.42 - lift + ny * off * VERTICAL_SPEED_RATIO;
      const len = 75 + 26 * (2 - Math.abs(i));
      const ex = sx - aim.x * len, ey = sy - aim.y * len * VERTICAL_SPEED_RATIO + (progress > 0.5 ? -34 : 26);
      g.lineStyle(4.5 - Math.abs(i) * 0.7, p.ink, 0.38 * fade).lineBetween(sx, sy, ex, ey);
      g.lineStyle(2.4 - Math.abs(i) * 0.4, p.main, 0.72 * fade).lineBetween(sx, sy, ex, ey);
    }
  }

  private drawFrostMotion(art: Phaser.GameObjects.Image, frame: string, x: number, y: number, aim: { x: number; y: number }, airY: number,
    width: number, alpha: number): void {
    const flip = aim.x < 0;
    const angle = Math.atan2(aim.y * VERTICAL_SPEED_RATIO, Math.abs(aim.x)) * (flip ? -1 : 1);
    art.setFrame(frame).setPosition(x - aim.x * 36, airY - aim.y * 25)
      .setOrigin(flip ? 0.16 : 0.84, 0.55).setFlipX(flip)
      .setRotation(angle).setScale(width / art.frame.width)
      .setAlpha(alpha).setDepth(y - 1).setVisible(true);
  }

  /** 도약 덮치기 착지 충격파: 방사형 지면 균열 + 충격 고리 + 파편 폭발 (t 0~1) */
  leapBurst(x: number, y: number, rx: number, ry: number, t: number): void {
    this.clear();
    const ground = this.ground;
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const fade = 1 - t;
    const spread = 0.65 + 0.55 * Math.min(1, t * 1.5);
    if (this.executionerCombo) {
      const art = this.executionerCombo.setFrame(t < 0.38 ? 'cleave-impact' : 'cleave-debris');
      this.drawExecutioner(art, x, y, y, 0, rx * (1.56 + 0.45 * t), fade, false, 0.72);
      return;
    }
    this.groundDirty = true;
    this.gDirty = true;
    // 바닥 충격파 고리와 지면 균열 방사선
    ground.fillStyle(p.main, 0.22 * fade).fillEllipse(x, y, rx * 2 * spread, ry * 2 * spread, 24);
    ground.lineStyle(7, p.ink, 0.55 * fade).strokeEllipse(x, y, rx * 2 * spread, ry * 2 * spread, 24);
    ground.lineStyle(3.2, p.edge, 0.9 * fade).strokeEllipse(x, y, rx * 2 * spread, ry * 2 * spread, 24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const r0 = 22, r1 = rx * (0.78 + (i % 2) * 0.28) * Math.min(1, t * 3.5);
      const x0 = x + Math.cos(a) * r0, y0 = y + Math.sin(a) * r0 * VERTICAL_SPEED_RATIO;
      const x1 = x + Math.cos(a) * r1, y1 = y + Math.sin(a) * r1 * VERTICAL_SPEED_RATIO;
      ground.lineStyle(4.2, p.ink, 0.68 * fade).lineBetween(x0, y0, x1, y1);
      ground.lineStyle(1.8, p.edge, 0.85 * fade).lineBetween(x0, y0, x1, y1);
    }
    // 솟아올라 흩어지는 파편
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const dist = rx * (0.35 + 0.72 * t);
      const sx = x + Math.cos(a) * dist;
      const sy = y + Math.sin(a) * dist * VERTICAL_SPEED_RATIO - Math.sin(Math.min(1, t * 1.15) * Math.PI) * (54 + (i % 3) * 18);
      const sz = (5.5 - (i % 3)) * (1 - t * 0.45);
      g.fillStyle(p.ink, 0.6 * fade).fillCircle(sx, sy, sz + 1.5);
      g.fillStyle(p.shard, 0.92 * fade).fillTriangle(sx, sy - sz, sx + sz * 1.2, sy + sz * 0.6, sx - sz, sy + sz);
    }
  }

  private drawExecutioner(art: Phaser.GameObjects.Image, x: number, y: number, depthY: number, angle: number,
    width: number, alpha: number, flip: boolean, originY = 0.5): void {
    art.setPosition(x, y).setOrigin(0.5, originY).setRotation(angle).setFlipY(flip)
      .setScale(width / art.frame.width).setAlpha(alpha).setDepth(depthY + 3).setVisible(true);
  }

  /** 휩쓸기 예고: 몸 둘레 바닥에 범위가 차오르고, 바깥 고리가 범위 끝으로 조여 든다 (p 0~1) */
  sweepTelegraph(x: number, y: number, rx: number, ry: number, p: number, time: number): void {
    this.clear();
    this.groundDirty = true;
    const g = this.ground;
    const pal = this.pal;
    const blink = 0.5 + 0.5 * Math.sin(time / 55);
    g.fillStyle(pal.warn, 0.08 + 0.16 * p).fillEllipse(x, y, rx * 2 * p, ry * 2 * p, 24);
    const shrink = 1 + 0.45 * (1 - p);
    g.lineStyle(3.2, pal.warn, 0.38 + 0.5 * blink).strokeEllipse(x, y, rx * 2 * shrink, ry * 2 * shrink, 24);
    g.lineStyle(2, pal.warn, 0.65).strokeEllipse(x, y, rx * 2, ry * 2, 24);
  }

  /**
   * 휩쓸기: 보스 테마에 맞춰 몸 둘레를 한 바퀴 그으며 충격 고리와 파편이 퍼진다 (t 0~1).
   * - corrosion(부식의 집행자): 거대한 부식 갑각 오른팔의 3줄 갈고리 횡쓸기 궤적
   * - 그 밖(루안의 칼): 먹선 테두리 + 회전 궤적과 파편 비산
   */
  sweepBurst(x: number, y: number, height: number, rx: number, ry: number, t: number, startAngle: number, contact: number): void {
    this.clear();
    const ground = this.ground;
    const g = this.g.setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const fade = 1 - t;
    const frames = this.sweepArt?.frames ?? (this.theme === 'corrosion' ? CORROSION_SWEEP : undefined);
    if (this.attackTrail && frames) {
      const turn = Math.min(1, t / contact);
      const release = Math.max(0, (t - contact) / (1 - contact));
      const frame = frames[turn < 0.72 ? 0 : release < 0.24 ? 1 : 2];
      const spread = 0.88 + 0.12 * turn + 0.12 * release;
      const art = this.attackTrail;
      if (art.frame.name !== frame) art.setFrame(frame);
      this.groundDirty = true;
      ground.lineStyle(2.1, p.edge, 0.43 * fade).strokeEllipse(x, y, rx * 2, ry * 2, 24);
      art.setPosition(x, y - height * 0.22).setOrigin(0.5)
        .setRotation(0).setFlipY(false).setFlipX(Math.cos(startAngle + Math.PI) < 0)
        .setDisplaySize(rx * 2 * spread, ry * 2 * spread)
        .setDepth(y + 3).setAlpha((0.62 + 0.38 * turn) * (1 - release) ** 1.2).setVisible(true);
      return;
    }
    this.groundDirty = true;
    this.gDirty = true;
    ground.lineStyle(8, p.ink, 0.5 * fade).strokeEllipse(x, y, rx * 2 * (0.9 + 0.24 * t), ry * 2 * (0.9 + 0.24 * t));
    ground.lineStyle(4.5, p.edge, 0.85 * fade).strokeEllipse(x, y, rx * 2 * (0.9 + 0.24 * t), ry * 2 * (0.9 + 0.24 * t));
    ground.fillStyle(p.main, 0.18 * fade).fillEllipse(x, y, rx * 2, ry * 2);

    const turn = Math.min(1, t / 0.42);
    const steps = 28, cy = y - height * 0.26;
    const bands = this.theme === 'corrosion' ? [-1, 0, 1] : [0];
    const sweepPoly = this.sweepPoly, sweepInk = this.sweepInk, sweepOuter = this.sweepOuter;
    for (const band of bands) {
      const scale = 0.92 + band * 0.085;
      const thickBase = band === 0 ? 0.17 : 0.085;
      for (let i = 0; i <= steps; i++) {
        const a = startAngle + Math.PI * 2 * turn * (i / steps);
        const thick = (0.55 + 0.45 * (i / steps)) * thickBase;
        const cos = Math.cos(a), sin = Math.sin(a);
        const rev = steps * 2 + 1 - i;
        const ox = x + cos * rx * scale, oy = cy + sin * ry * scale;
        sweepPoly[i]!.x = ox; sweepPoly[i]!.y = oy;
        sweepOuter[i]!.x = ox; sweepOuter[i]!.y = oy;
        sweepPoly[rev]!.x = x + cos * rx * (scale - thick); sweepPoly[rev]!.y = cy + sin * ry * (scale - thick);
        sweepInk[i]!.x = x + cos * rx * (scale + 0.025); sweepInk[i]!.y = cy + sin * ry * (scale + 0.025);
        sweepInk[rev]!.x = x + cos * rx * (scale - thick - 0.02); sweepInk[rev]!.y = cy + sin * ry * (scale - thick - 0.02);
      }
      g.fillStyle(p.ink, (band === 0 ? 0.55 : 0.38) * fade).fillPoints(sweepInk, true);
      g.fillStyle(p.main, (band === 0 ? 0.72 : 0.54) * fade).fillPoints(sweepPoly, true);
      g.lineStyle(band === 0 ? 2.6 : 1.6, p.edge, 0.9 * fade).strokePoints(sweepOuter, false);
    }

    // 회전 끝에서 바깥으로 튀는 테마 파편
    for (let i = 0; i < 8; i++) {
      const a = startAngle + Math.PI * 2 * turn - i * 0.36;
      const expand = 0.96 + 0.34 * t;
      const sx = x + Math.cos(a) * rx * expand;
      const sy = cy + Math.sin(a) * ry * expand + 16 * t * t;
      const sz = 4.5 - (i % 3);
      g.fillStyle(p.shard, 0.85 * fade).fillCircle(sx, sy, sz);
    }
  }
}
