import Phaser from 'phaser';
import { WATER_PUDDLE, insidePuddle } from './monsterTypes';

interface Puddle { x: number; y: number; born: number; until: number; scale: number }

/**
 * 얕은 물웅덩이 (combat/monsterTypes.ts의 WATER_PUDDLE): 물풀 덩굴이가 철퍼덕 떨어진 자리, 정원지기의 비 장막이 적신 땅.
 * 밟고 있는 동안 걸음이 조금 느려지고(아프지 않다), lifeMs(게임 시계) 뒤 마른다.
 * 그래픽 하나에 모두 그리고, 최대 max개를 넘으면 가장 오래된 것을 지운다(타격마다 객체를 만들지 않는다).
 */
export class WaterPuddles {
  private readonly g: Phaser.GameObjects.Graphics;
  private puddles: Puddle[] = [];

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(-47);
  }

  /** (x, y)에 웅덩이를 하나 남긴다. scale은 크기(비 장막의 젖은 땅은 조금 크다). */
  add(x: number, y: number, now: number, scale = 1, lifeMs: number = WATER_PUDDLE.lifeMs): void {
    if (this.puddles.length >= WATER_PUDDLE.max) this.puddles.shift();
    this.puddles.push({ x, y, born: now, until: now + lifeMs, scale });
  }

  /** (x, y)가 아직 마르지 않은 웅덩이 안인지 */
  slows(x: number, y: number, now: number): boolean {
    return this.puddles.some(p => now < p.until && insidePuddle(p.x, p.y, x, y, p.scale));
  }

  /** 마른 웅덩이를 지우고 남은 것을 그린다 (번질 때 커지고, 마를 때 옅어진다). */
  update(now: number): void {
    const g = this.g;
    g.clear();
    if (!this.puddles.length) return;
    this.puddles = this.puddles.filter(p => now < p.until);
    for (const p of this.puddles) {
      const grow = Math.min(1, (now - p.born) / 220);
      const fade = Math.min(1, (p.until - now) / 900);
      const rx = WATER_PUDDLE.rx * p.scale * (0.6 + 0.4 * grow), ry = WATER_PUDDLE.ry * p.scale * (0.6 + 0.4 * grow);
      g.fillStyle(0x2f6f86, 0.42 * fade).fillEllipse(p.x, p.y, rx * 2, ry * 2);
      g.fillStyle(0x9fd8ea, 0.32 * fade).fillEllipse(p.x - rx * 0.18, p.y - ry * 0.2, rx * 1.1, ry * 0.8);
      g.lineStyle(2, 0xd8f4ff, 0.5 * fade).strokeEllipse(p.x, p.y, rx * 2, ry * 2);
      // 물결 하나가 천천히 번진다.
      const ripple = ((now - p.born) % 1400) / 1400;
      g.lineStyle(1.5, 0xe8fbff, 0.4 * fade * (1 - ripple)).strokeEllipse(p.x, p.y, rx * 2 * ripple, ry * 2 * ripple);
    }
  }

  clear(): void {
    this.puddles = [];
    this.g.clear();
  }

  destroy(): void {
    this.puddles = [];
    this.g.destroy();
  }
}
