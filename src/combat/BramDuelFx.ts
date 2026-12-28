// 브람 결투의 자세와 검기 (루안의 대련도 slash를 쓴다). 표시 시점은 공격의 게임 시계를 따른다.
import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import { BRAM_DUEL, type BramStance } from './bramDuel';
import { BRAM_CATCH_ART, BRAM_SLASH_ART, RUAN_SWEEP_ART, STEEL_SWEEP_FRAMES, registerBossEffect } from './bossEffectArt';

const INK = 0x101318;
const BLADE = 0xe9eef2;
const EDGE = 0xfff4c8;
const CATCH_DURATION_MS = 190;
const SWEEP_SEGMENTS = 30;

export class BramDuelFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly slashArt?: Phaser.GameObjects.Image;
  private readonly sweepArt?: Phaser.GameObjects.Image;
  private readonly stanceArt?: Phaser.GameObjects.Image;
  private readonly catchArt?: Phaser.GameObjects.Image;
  private caughtAt = -Infinity;
  private gDirty = false;
  private groundDirty = false;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setName('bram-duel-fx');
    this.ground = scene.add.graphics().setName('bram-duel-ground').setDepth(-39);
    if (registerBossEffect(scene, BRAM_SLASH_ART)) {
      this.slashArt = scene.add.image(0, 0, BRAM_SLASH_ART).setName('bram-duel-slash').setVisible(false);
    }
    if (registerBossEffect(scene, RUAN_SWEEP_ART)) {
      this.sweepArt = scene.add.image(0, 0, RUAN_SWEEP_ART).setName('bram-duel-sweep').setVisible(false);
    }
    if (registerBossEffect(scene, BRAM_CATCH_ART)) {
      this.stanceArt = scene.add.image(0, 0, BRAM_CATCH_ART, 'blade-glint').setName('bram-duel-glint').setVisible(false);
      this.catchArt = scene.add.image(0, 0, BRAM_CATCH_ART, 'blade-catch').setName('bram-duel-catch').setVisible(false);
    }
  }

  clear(): void {
    if (this.gDirty) { this.g.clear(); this.gDirty = false; }
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.slashArt?.visible) this.slashArt.setVisible(false);
    if (this.sweepArt?.visible) this.sweepArt.setVisible(false);
    if (this.stanceArt?.visible) this.stanceArt.setVisible(false);
  }

  cancelCatch(): void {
    this.caughtAt = -Infinity;
    this.catchArt?.setVisible(false);
  }

  destroy(): void {
    this.g.destroy();
    this.ground.destroy();
    this.slashArt?.destroy();
    this.sweepArt?.destroy();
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
      const frame = side === 1 ? 'slash-1' : 'slash-2';
      if (this.slashArt.frame.name !== frame) this.slashArt.setFrame(frame);
      const angle = base + side * (swing - 1) * 0.4;
      const width = reach * (0.72 + 0.32 * swing);
      this.slashArt.setPosition(x + aim.x * reach * 0.49, cy + aim.y * reach * 0.30)
        .setRotation(Math.atan2(Math.sin(angle) * VERTICAL_SPEED_RATIO, Math.cos(angle)))
        .setScale(width / this.slashArt.frame.width).setAlpha(0.8 * fade).setTint(0xded5bc);
      if (this.slashArt.depth !== y + 2) this.slashArt.setDepth(y + 2);
      if (!this.slashArt.visible) this.slashArt.setVisible(true);
      return;
    }
    this.gDirty = true;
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

  /**
   * 자세를 읽게 하는 그림. 치켜든 칼은 칼끝에 금빛이 맺히고, 눕힌 칼은 벨 범위가 발밑에 번지고,
   * 내린 칼끝은 발치에 흰 줄을 그은 채 고요하다. settled는 자세가 잡힌 정도, held는 버틴 정도 (0~1)
   */
  stance(stance: BramStance, x: number, y: number, height: number, facing: { x: number; y: number }, time: number, settled: number, held: number): void {
    this.clear();
    if (stance === 'level') {
      this.groundDirty = true;
      const { rx, ry } = BRAM_DUEL.level;
      this.ground.fillStyle(0x8d5fd0, 0.10 * settled + 0.12 * held).fillEllipse(x, y, rx * 2, ry * 2, 24);
      this.ground.fillStyle(0xc9a6ff, 0.20).fillEllipse(x, y, rx * 2 * held, ry * 2 * held, 24);
      this.ground.lineStyle(3, 0xd9c2ff, 0.65 * settled).strokeEllipse(x, y, rx * 2, ry * 2, 24);
      return;
    }
    if (stance === 'lowered') {
      this.groundDirty = true;
      this.gDirty = true;
      const g = this.g;
      if (g.depth !== y + 2) g.setDepth(y + 2);
      const tx = x + facing.x * 46, ty = y + facing.y * 24;
      const breath = 0.5 + 0.5 * Math.sin(time / 240);
      this.ground.lineStyle(2.5, BLADE, (0.35 + 0.3 * breath) * settled)
        .strokeEllipse(tx, ty, 70 + 26 * breath, 34 + 12 * breath, 22);
      g.lineStyle(2, EDGE, 0.8 * settled).lineBetween(tx - 9, ty, tx + 9, ty).lineBetween(tx, ty - 9, tx, ty + 9);
      return;
    }
    const top = y - height * 1.02, tipX = x - facing.x * 26;
    const pulse = 0.55 + 0.45 * Math.sin(time / 70);
    if (this.stanceArt) {
      this.stanceArt.setPosition(tipX, top).setScale((26 + 20 * held + 6 * pulse) / this.stanceArt.frame.height)
        .setAlpha(settled * (0.4 + 0.6 * held));
      if (this.stanceArt.depth !== y + 2) this.stanceArt.setDepth(y + 2);
      if (!this.stanceArt.visible) this.stanceArt.setVisible(true);
    } else {
      this.gDirty = true;
      if (this.g.depth !== y + 2) this.g.setDepth(y + 2);
      this.g.fillStyle(EDGE, settled * (0.4 + 0.6 * held)).fillCircle(tipX, top, 6 + 8 * held);
    }
  }

  /** 눕힌 칼이 몸 둘레를 한 바퀴 돈다. t는 휘두르기 시작(0)부터 칼빛이 사라질 때(1)까지 */
  sweep(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, strikeEnd: number, rx: number, ry: number): void {
    this.clear();
    if (t < 0 || t >= 1) return;
    const swing = Math.min(1, t / strikeEnd);
    const release = Math.max(0, (t - strikeEnd) / (1 - strikeEnd));
    const fade = 1 - release;
    if (this.sweepArt) {
      const frame = STEEL_SWEEP_FRAMES[swing < 0.72 ? 0 : release < 0.24 ? 1 : 2];
      const spread = 0.88 + 0.12 * swing + 0.08 * release;
      if (this.sweepArt.frame.name !== frame) this.sweepArt.setFrame(frame);
      this.sweepArt.setPosition(x, y - height * 0.22)
        .setDisplaySize(rx * 2 * spread, ry * 2 * spread)
        .setFlipX(aim.x > 0).setAlpha((0.62 + 0.38 * swing) * fade ** 1.2);
      if (this.sweepArt.depth !== y + 2) this.sweepArt.setDepth(y + 2);
      if (!this.sweepArt.visible) this.sweepArt.setVisible(true);
      return;
    }
    this.gDirty = true;
    const g = this.g;
    if (g.depth !== y + 2) g.setDepth(y + 2);
    const from = Math.atan2(aim.y, aim.x) - Math.PI * 0.9;
    const cy = y - height * 0.3;
    // 칼끝에서 멀어질수록 가늘고 옅어지는 꼬리
    for (let i = 0; i < SWEEP_SEGMENTS; i++) {
      const k = i / SWEEP_SEGMENTS, a0 = from + swing * Math.PI * 2 * k, a1 = from + swing * Math.PI * 2 * (k + 1 / SWEEP_SEGMENTS);
      const ax = x + Math.cos(a0) * rx * 0.94, ay = cy + Math.sin(a0) * ry * 0.94;
      const bx = x + Math.cos(a1) * rx * 0.94, by = cy + Math.sin(a1) * ry * 0.94;
      g.lineStyle(4 + 20 * k, INK, 0.34 * fade * k).lineBetween(ax, ay, bx, by);
      g.lineStyle(2 + 12 * k, BLADE, 0.75 * fade * k).lineBetween(ax, ay, bx, by);
      g.lineStyle(1 + 3 * k, EDGE, 0.95 * fade * k).lineBetween(ax, ay, bx, by);
    }
  }

  bladeCaught(x: number, y: number, height: number, facing: { x: number; y: number }, now: number): void {
    this.bladeCaughtAt(x + facing.x * 40, y - height * 0.92 + facing.y * 10, y + 4, now);
  }

  bladeCaughtAt(x: number, y: number, depth: number, now: number): void {
    if (!this.catchArt) return;
    this.caughtAt = now;
    this.catchArt.setPosition(x, y).setDepth(depth);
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
}
