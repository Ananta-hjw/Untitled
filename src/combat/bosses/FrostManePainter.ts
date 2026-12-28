import type Phaser from 'phaser';
import { FROST_MANE, cartStop } from '../frostMane';
import { BEAR_GROUND } from '../MonsterSprite';
import type { Vec } from './BossSkills';
import type { BearCast } from './FrostManeSkills';

const WARN = 0xffb04a;

/** 서리갈기 곰의 바닥 그림: 내려찍기의 갈라짐, 수레로 달릴 길 */
export class FrostManePainter {
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Image;
  private dirty = false;

  constructor(scene: Phaser.Scene) {
    this.mark = scene.add.graphics().setDepth(-40);
    this.ground = scene.add.image(0, 0, BEAR_GROUND.slam).setDepth(-41).setVisible(false).setName('bear-ground-effect');
  }

  clear(): void {
    if (this.dirty) { this.mark.clear(); this.dirty = false; }
    if (this.ground.visible) this.ground.setVisible(false);
  }

  draw(cast: Readonly<BearCast> | undefined, body: Vec, aim: Vec, cart: Vec | undefined, time: number): void {
    this.clear();
    if (!cast) return;
    const elapsed = time - cast.at;
    const blink = 0.5 + 0.5 * Math.sin(time / 60);
    if (cast.step === 'telegraph' && cast.center) this.crackWarning(cast.center, elapsed, blink);
    else if (cast.step === 'burst' && cast.center) this.crack(cast.center, elapsed);
    else if (cast.step === 'windup' && cart) this.cartPath(body, aim, cartStop(body, cart), elapsed, blink);
  }

  private setGroundTex(key: string): Phaser.GameObjects.Image {
    if (this.ground.texture.key !== key) this.ground.setTexture(key);
    return this.ground;
  }

  /** 내려찍기 예고: 갈라질 땅 */
  private crackWarning({ x, y }: Vec, elapsed: number, blink: number): void {
    this.dirty = true;
    const { rx, ry, telegraphMs } = FROST_MANE.slam;
    const t = Math.min(1, elapsed / telegraphMs);
    this.setGroundTex(BEAR_GROUND.slam).setRotation(0).setPosition(x, y)
      .setDisplaySize(rx * 2, ry * 2).setAlpha(.25 + .6 * t).setVisible(true);
    this.mark.lineStyle(4, WARN, 0.5 + 0.5 * blink).strokeEllipse(x, y, rx * 2, ry * 2, 24);
  }

  /** 갈라진 땅이 터져 스러진다 */
  private crack({ x, y }: Vec, elapsed: number): void {
    const { rx, ry } = FROST_MANE.slam;
    const t = Math.min(1, elapsed / 320);
    if (t >= 1) return;
    this.dirty = true;
    this.setGroundTex(BEAR_GROUND.slam).setRotation(0).setPosition(x, y)
      .setDisplaySize(rx * 2, ry * 2).setAlpha(1 - t).setVisible(true);
    this.mark.lineStyle(6, 0xeaf6ff, 0.8 * (1 - t)).strokeEllipse(x, y, rx * 2 * (1 + 0.25 * t), ry * 2 * (1 + 0.25 * t), 24);
  }

  /** 수레 돌진 예고: 몸에서 수레 앞까지의 길 */
  private cartPath(body: Vec, aim: Vec, stop: Vec, elapsed: number, blink: number): void {
    this.dirty = true;
    const g = this.mark;
    const t = Math.min(1, elapsed / FROST_MANE.cart.windupMs);
    const half = FROST_MANE.cart.ry * 1.4;
    const nx = -aim.y * half, ny = aim.x * half;
    const dx = stop.x - body.x, dy = stop.y - body.y;
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      this.setGroundTex(BEAR_GROUND.cart).setPosition(body.x + dx / 2, body.y + dy / 2)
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
