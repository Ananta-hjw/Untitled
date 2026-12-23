import type Phaser from 'phaser';
import { BEAR_OUTER_ART, registerBossEffect } from '../bossEffectArt';
import { FROST_MANE, cartStop } from '../frostMane';
import { BEAR_GROUND } from '../MonsterSprite';
import type { Vec } from './BossSkills';
import type { BearCast } from './FrostManeSkills';

const OUTER_BURST_FRAMES = ['outer-hit', 'outer-spread', 'outer-shards', 'outer-fade'] as const;
const WARN = 0xffb04a;

/** 서리갈기 곰의 바닥 그림: 내려찍기의 갈라짐과 바깥 고리, 수레로 달릴 길 */
export class FrostManePainter {
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Image;
  private readonly outer?: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    this.mark = scene.add.graphics().setDepth(-40);
    this.ground = scene.add.image(0, 0, BEAR_GROUND.slam).setDepth(-41).setVisible(false).setName('bear-ground-effect');
    if (registerBossEffect(scene, BEAR_OUTER_ART)) {
      this.outer = scene.add.image(0, 0, BEAR_OUTER_ART, 'outer-warn').setDepth(-41).setVisible(false).setName(BEAR_OUTER_ART);
    }
  }

  clear(): void {
    this.mark.clear();
    this.ground.setVisible(false);
    this.outer?.setVisible(false);
  }

  draw(cast: Readonly<BearCast> | undefined, body: Vec, aim: Vec, cart: Vec | undefined, time: number): void {
    this.clear();
    if (!cast) return;
    const elapsed = time - cast.at;
    const blink = 0.5 + 0.5 * Math.sin(time / 60);
    if (cast.step === 'telegraph' && cast.center) this.crackWarning(cast.center, elapsed, blink);
    else if (cast.step === 'burst' && cast.center) this.crack(cast.center, elapsed, blink);
    else if (cast.step === 'windup' && cart) this.cartPath(body, aim, cartStop(body, cart), elapsed, blink);
  }

  /** 내려찍기 예고: 갈라질 땅 */
  private crackWarning({ x, y }: Vec, elapsed: number, blink: number): void {
    const { rx, ry, telegraphMs } = FROST_MANE.slam;
    const t = Math.min(1, elapsed / telegraphMs);
    this.ground.setTexture(BEAR_GROUND.slam).setRotation(0).setPosition(x, y)
      .setDisplaySize(rx * 2, ry * 2).setAlpha(.25 + .6 * t).setVisible(true);
    this.mark.lineStyle(4, WARN, 0.5 + 0.5 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 안쪽이 터져 스러지고, 바깥 고리가 차올랐다가 터진다 */
  private crack({ x, y }: Vec, elapsed: number, blink: number): void {
    const g = this.mark;
    const { rx, ry, outerDelayMs, outerInnerRx, outerInnerRy, outerRx, outerRy } = FROST_MANE.slam;
    const t = Math.min(1, elapsed / 320);
    this.ground.setTexture(BEAR_GROUND.slam).setRotation(0).setPosition(x, y)
      .setDisplaySize(rx * 2, ry * 2).setAlpha(1 - t).setVisible(t < 1);
    if (t < 1) {
      g.lineStyle(6, 0xeaf6ff, 0.8 * (1 - t)).strokeEllipse(x, y, rx * 2 * (1 + 0.25 * t), ry * 2 * (1 + 0.25 * t));
    }
    if (elapsed < outerDelayMs) {
      const p = elapsed / outerDelayMs;
      this.outer?.setFrame(p < 0.52 ? 'outer-warn' : 'outer-charge').setPosition(x, y)
        .setDisplaySize(outerRx * 2, outerRy * 2).setAlpha(0.30 + 0.55 * p).setVisible(true);
      g.lineStyle(4, 0x9fe6ff, 0.45 + 0.45 * blink).strokeEllipse(x, y, outerRx * 2, outerRy * 2);
      g.lineStyle(2.5, 0xdff6ff, 0.35 + 0.4 * p).strokeEllipse(x, y, outerInnerRx * 2, outerInnerRy * 2);
      return;
    }
    const p = Math.min(1, (elapsed - outerDelayMs) / 280);
    if (this.outer && p < 1) {
      this.outer.setFrame(OUTER_BURST_FRAMES[Math.floor(p * 4)]!).setPosition(x, y)
        .setDisplaySize(outerRx * 2 * (1 + 0.09 * p), outerRy * 2 * (1 + 0.09 * p))
        .setAlpha(1 - p ** 1.5).setVisible(true);
    } else if (!this.outer) {
      const grown = 0.4 + 0.6 * p;
      g.lineStyle(12, 0xbfe8ff, 0.78 * (1 - p))
        .strokeEllipse(x, y, (outerInnerRx + (outerRx - outerInnerRx) * grown) * 2, (outerInnerRy + (outerRy - outerInnerRy) * grown) * 2);
    }
    g.lineStyle(4, 0xffffff, 0.9 * (1 - p)).strokeEllipse(x, y, outerRx * 2 * (1 + 0.1 * p), outerRy * 2 * (1 + 0.1 * p));
  }

  /** 수레 돌진 예고: 몸에서 수레 앞까지의 길 */
  private cartPath(body: Vec, aim: Vec, stop: Vec, elapsed: number, blink: number): void {
    const g = this.mark;
    const t = Math.min(1, elapsed / FROST_MANE.cart.windupMs);
    const half = FROST_MANE.cart.ry * 1.4;
    const nx = -aim.y * half, ny = aim.x * half;
    const dx = stop.x - body.x, dy = stop.y - body.y;
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      this.ground.setTexture(BEAR_GROUND.cart).setPosition(body.x + dx / 2, body.y + dy / 2)
        .setRotation(Math.atan2(dy, dx)).setDisplaySize(length, half * 2).setAlpha(.25 + .6 * t).setVisible(true);
    }
    g.fillStyle(0xff9a5a, 0.12 + 0.16 * t);
    g.beginPath();
    g.moveTo(body.x + nx, body.y + ny);
    g.lineTo(stop.x + nx, stop.y + ny);
    g.lineTo(stop.x - nx, stop.y - ny);
    g.lineTo(body.x - nx, body.y - ny);
    g.closePath();
    g.fillPath();
    g.lineStyle(3, WARN, 0.4 + 0.5 * blink);
    g.lineBetween(body.x, body.y, stop.x, stop.y);
  }
}
