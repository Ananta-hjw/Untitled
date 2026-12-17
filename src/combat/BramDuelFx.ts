// 브람 결투의 검기·받아치기·어깨 밀치기. 표시 시점은 공격의 게임 시계를 따른다.
import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import { BEAR_BRAM_MOTION_ART, BRAM_CATCH_ART, BRAM_SLASH_ART, registerBossEffect } from './bossEffectArt';

const INK = 0x101318;
const BLADE = 0xe9eef2;
const EDGE = 0xfff4c8;
const CATCH_DURATION_MS = 190;

export class BramDuelFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly slashArt?: Phaser.GameObjects.Image;
  private readonly shoveArt?: Phaser.GameObjects.Image;
  private readonly stanceArt?: Phaser.GameObjects.Image;
  private readonly catchArt?: Phaser.GameObjects.Image;
  private caughtAt = -Infinity;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setName('bram-duel-fx');
    if (registerBossEffect(scene, BRAM_SLASH_ART)) {
      this.slashArt = scene.add.image(0, 0, BRAM_SLASH_ART).setName('bram-duel-slash').setVisible(false);
    }
    if (registerBossEffect(scene, BEAR_BRAM_MOTION_ART)) {
      this.shoveArt = scene.add.image(0, 0, BEAR_BRAM_MOTION_ART).setName('bram-duel-shove').setVisible(false);
    }
    if (registerBossEffect(scene, BRAM_CATCH_ART)) {
      this.stanceArt = scene.add.image(0, 0, BRAM_CATCH_ART, 'blade-glint').setName('bram-duel-glint').setVisible(false);
      this.catchArt = scene.add.image(0, 0, BRAM_CATCH_ART, 'blade-catch').setName('bram-duel-catch').setVisible(false);
    }
  }

  clear(): void {
    this.g.clear();
    this.slashArt?.setVisible(false);
    this.shoveArt?.setVisible(false);
    this.stanceArt?.setVisible(false);
  }

  cancelCatch(): void {
    this.caughtAt = -Infinity;
    this.catchArt?.setVisible(false);
  }

  destroy(): void {
    this.g.destroy();
    this.slashArt?.destroy();
    this.shoveArt?.destroy();
    this.stanceArt?.destroy();
    this.catchArt?.destroy();
  }

  /**
   * 반달 칼빛: 짙은 흑철 먹선 위에 날카로운 강철 반달 호와 불꽃 파편.
   * t는 0(예비 동작이 끝난 순간)부터 1(되돌림 끝)까지, 앞 40%는 휘두르기, 뒤는 사라짐.
   */
  slash(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number): void {
    this.clear();
    const g = this.g.setDepth(y + 2);
    if (t < 0 || t >= 1) return;
    const swing = Math.min(1, t / 0.36);
    const fade = t < 0.36 ? 1 : 1 - (t - 0.36) / 0.64;
    const base = Math.atan2(aim.y, aim.x);
    const from = base - side * 1.28, to = from + side * 2.56 * swing;
    const cy = y - height * 0.45;
    if (this.slashArt) {
      const art = this.slashArt.setFrame(side === 1 ? 'slash-1' : 'slash-2');
      const angle = base + side * (swing - 1) * 0.4;
      const width = reach * (0.72 + 0.32 * swing);
      art.setPosition(x + aim.x * reach * 0.49, cy + aim.y * reach * 0.30)
        .setRotation(Math.atan2(Math.sin(angle) * VERTICAL_SPEED_RATIO, Math.cos(angle)))
        .setScale(width / art.frame.width).setAlpha(0.8 * fade).setTint(0xded5bc).setDepth(y + 2).setVisible(true);
      return;
    }
    const steps = 14;
    const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
    const inkOut: Phaser.Math.Vector2[] = [], inkIn: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = from + (to - from) * (i / steps);
      const thick = Math.sin((i / steps) * Math.PI);
      const r0 = reach * 0.56, r1 = reach * (0.76 + 0.26 * thick);
      const cos = Math.cos(a), sin = Math.sin(a) * VERTICAL_SPEED_RATIO;
      outer.push(new Phaser.Math.Vector2(x + cos * r1, cy + sin * r1));
      inner.push(new Phaser.Math.Vector2(x + cos * r0, cy + sin * r0));
      inkOut.push(new Phaser.Math.Vector2(x + cos * (r1 + 4), cy + sin * (r1 + 4)));
      inkIn.push(new Phaser.Math.Vector2(x + cos * (r0 - 3), cy + sin * (r0 - 3)));
    }
    g.fillStyle(INK, 0.55 * fade).fillPoints([...inkOut, ...inkIn.reverse()], true);
    g.fillStyle(BLADE, 0.62 * fade).fillPoints([...outer, ...inner.reverse()], true);
    g.lineStyle(2.8, EDGE, 0.95 * fade).strokePoints(outer, false);
    const spark = Math.max(0, (t - 0.12) / 0.88);
    if (spark > 0) {
      for (let i = 0; i < 4; i++) {
        const a = to - side * i * 0.22;
        const r = reach * (0.95 + 0.28 * spark);
        const sx = x + Math.cos(a) * r, sy = cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO;
        g.lineStyle(2, EDGE, 0.85 * fade).lineBetween(sx, sy, sx + Math.cos(a) * 14, sy + Math.sin(a) * 14 * VERTICAL_SPEED_RATIO);
      }
    }
  }

  /** 받아치기: 브람의 방어 자세 위 칼날 끝이 번뜩인다. caught면 막아 낸 순간의 불꽃과 호광 */
  stance(x: number, y: number, height: number, facing: { x: number; y: number }, time: number, caught: boolean): void {
    this.clear();
    const g = this.g.setDepth(y + 2);
    const bx = x + facing.x * 34, by = y - height * 0.2 + facing.y * 10;
    const top = by - height * 0.72;
    const pulse = 0.55 + 0.45 * Math.sin(time / 70);
    const tipX = bx + facing.x * 6, r = caught ? 22 : 9 + 5 * pulse;
    if (this.stanceArt) {
      const art = this.stanceArt;
      art.setPosition(tipX, top).setScale((22 + 8 * pulse) / art.frame.height)
        .setAlpha(0.44 + 0.44 * pulse).setDepth(y + 2).setVisible(!caught);
      return;
    }
    if (caught) {
      g.lineStyle(3, EDGE, 0.85).strokeCircle(tipX, top, 24);
    }
    g.fillStyle(EDGE, caught ? 1 : 0.65 + 0.35 * pulse);
    g.fillPoints([
      new Phaser.Math.Vector2(tipX, top - r), new Phaser.Math.Vector2(tipX + r * 0.3, top),
      new Phaser.Math.Vector2(tipX, top + r), new Phaser.Math.Vector2(tipX - r * 0.3, top),
    ], true);
    g.fillPoints([
      new Phaser.Math.Vector2(tipX - r, top), new Phaser.Math.Vector2(tipX, top - r * 0.3),
      new Phaser.Math.Vector2(tipX + r, top), new Phaser.Math.Vector2(tipX, top + r * 0.3),
    ], true);
  }

  bladeCaught(x: number, y: number, height: number, facing: { x: number; y: number }, now: number): void {
    if (!this.catchArt) return;
    this.caughtAt = now;
    this.catchArt.setPosition(x + facing.x * 40, y - height * 0.92 + facing.y * 10).setDepth(y + 4);
    this.updateCatch(now);
  }

  updateCatch(now: number): void {
    const art = this.catchArt;
    if (!art) return;
    const t = (now - this.caughtAt) / CATCH_DURATION_MS;
    if (t >= 1 || t < 0) {
      art.setVisible(false);
      return;
    }
    art.setFrame(t < 0.38 ? 'blade-catch' : 'blade-sparks')
      .setScale((53 + 29 * t) / art.frame.width).setAlpha(1 - t * t).setVisible(true);
  }

  /** 어깨 밀치기: 예비 동작 동안 어깨 앞에 붉은 경고 고리가 조여 들고(막을 수 없다), 밀고 들어올 때 바람 줄이 뒤로 흐른다 */
  shove(x: number, y: number, height: number, aim: { x: number; y: number }, windup: number, rushing: boolean): void {
    this.clear();
    const g = this.g.setDepth(y + 2);
    const sx = x + aim.x * 30, sy = y - height * 0.6 + aim.y * 8;
    if (this.shoveArt && (rushing || windup >= 0.60)) {
      const art = this.shoveArt.setFrame(!rushing ? 'shove-load' : windup < 0.67 ? 'shove-drive' : 'shove-release');
      const width = rushing ? 92 + 36 * windup : 64;
      const flip = aim.x < 0;
      art.setPosition(x - aim.x * 23, y - aim.y * 15).setOrigin(flip ? 0.23 : 0.77, 0.82)
        .setFlipX(flip).setRotation(Math.atan2(aim.y * VERTICAL_SPEED_RATIO, Math.abs(aim.x)) * (flip ? -0.5 : 0.5))
        .setScale(width / art.frame.width).setAlpha(rushing ? 0.85 - 0.47 * windup : 0.38)
        .setDepth(y - 1).setVisible(true);
      if (rushing) return;
    }
    if (!rushing) {
      const outer = 34 - 14 * windup;
      g.fillStyle(0xff4d4d, 0.1 + 0.16 * windup).fillCircle(sx, sy, 14 + 8 * windup);
      g.lineStyle(2.5, 0xff6b5a, 0.45 + 0.45 * windup).strokeCircle(sx, sy, outer);
      return;
    }
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * 22;
      const px = x - aim.y * off, py = y - height * (0.35 + i * 0.12) + aim.x * off * 0.3;
      g.lineStyle(3, 0xf2e6d0, 0.6).lineBetween(px - aim.x * 70, py - aim.y * 30, px - aim.x * 20, py - aim.y * 8);
    }
  }
}
