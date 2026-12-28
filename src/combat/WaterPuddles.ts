import type Phaser from 'phaser';
import { WATER_PUDDLE, insidePuddle } from './monsterTypes';
import { bakeTexture } from '../world/bakedTexture';

interface Puddle { x: number; y: number; born: number; until: number; scale: number }

const PUDDLE_TEX = 'water-puddle-base';
const RIPPLE_TEX = 'water-puddle-ripple';

/**
 * 얕은 물웅덩이 (combat/monsterTypes.ts의 WATER_PUDDLE): 물풀 덩굴이가 철퍼덕 떨어진 자리, 정원지기의 비 장막이 적신 땅.
 * 밟고 있는 동안 걸음이 조금 느려지고(아프지 않다), lifeMs(게임 시계) 뒤 마른다.
 * 매 프레임 타원 테셀레이션 대신 사전 베이킹한 풀링 스프라이트로 그려 부하를 없앤다.
 */
export class WaterPuddles {
  private readonly scene: Phaser.Scene;
  private readonly bases: Phaser.GameObjects.Image[] = [];
  private readonly ripples: Phaser.GameObjects.Image[] = [];
  private readonly puddles: Puddle[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    bakeTexture(scene.textures, PUDDLE_TEX, 180, 90, pen => {
      pen.fillStyle = 'rgba(47, 111, 134, 0.44)';
      pen.beginPath();
      pen.ellipse(90, 45, 86, 41, 0, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = 'rgba(159, 216, 234, 0.34)';
      pen.beginPath();
      pen.ellipse(74, 36, 48, 22, 0, 0, Math.PI * 2);
      pen.fill();
      pen.strokeStyle = 'rgba(216, 244, 255, 0.52)';
      pen.lineWidth = 2.5;
      pen.beginPath();
      pen.ellipse(90, 45, 86, 41, 0, 0, Math.PI * 2);
      pen.stroke();
    });
    bakeTexture(scene.textures, RIPPLE_TEX, 180, 90, pen => {
      pen.strokeStyle = 'rgba(232, 251, 255, 0.65)';
      pen.lineWidth = 2;
      pen.beginPath();
      pen.ellipse(90, 45, 86, 41, 0, 0, Math.PI * 2);
      pen.stroke();
    });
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
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      if (now >= this.puddles[i]!.until) this.puddles.splice(i, 1);
    }
    for (let i = 0; i < this.puddles.length; i++) {
      const p = this.puddles[i]!;
      const grow = Math.min(1, (now - p.born) / 220);
      const fade = Math.min(1, (p.until - now) / 900);
      const rx = WATER_PUDDLE.rx * p.scale * (0.6 + 0.4 * grow), ry = WATER_PUDDLE.ry * p.scale * (0.6 + 0.4 * grow);
      const base = this.bases[i] ?? (this.bases[i] = this.scene.add.image(0, 0, PUDDLE_TEX).setDepth(-47));
      base.setPosition(p.x, p.y).setDisplaySize(rx * 2, ry * 2).setAlpha(fade);
      if (!base.visible) base.setVisible(true);
      const rippleT = ((now - p.born) % 1400) / 1400;
      const rip = this.ripples[i] ?? (this.ripples[i] = this.scene.add.image(0, 0, RIPPLE_TEX).setDepth(-46.8));
      rip.setPosition(p.x, p.y).setDisplaySize(rx * 2 * rippleT, ry * 2 * rippleT).setAlpha(0.62 * fade * (1 - rippleT));
      if (!rip.visible) rip.setVisible(true);
    }
    for (let i = this.puddles.length; i < this.bases.length; i++) {
      if (this.bases[i]!.visible) this.bases[i]!.setVisible(false);
      if (this.ripples[i]?.visible) this.ripples[i]!.setVisible(false);
    }
  }

  clear(): void {
    this.puddles.length = 0;
    for (const img of this.bases) if (img.visible) img.setVisible(false);
    for (const img of this.ripples) if (img.visible) img.setVisible(false);
  }

  destroy(): void {
    this.puddles.length = 0;
    for (const img of this.bases) img.destroy();
    for (const img of this.ripples) img.destroy();
    this.bases.length = 0;
    this.ripples.length = 0;
  }
}
