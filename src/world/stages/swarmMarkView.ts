// 15장 「지붕 위의 떼」에서 카이렌이 짚은 자리: 셈이 차오르는 바닥 타원과 누르는 무게 (규칙은 combat/roofSwarm.ts).
import type Phaser from 'phaser';
import { ROOF_SWARM } from '../../combat/roofSwarm';
import { GravityPress } from '../../combat/wallDescenderArt';
import type { Point } from '../maps';
import type { RescuePainter, SwarmMark } from '../rescuePainter';

const DEPTH = -44;
const { rx, ry } = ROOF_SWARM.mark;
const VIOLET = 0xb48cff, PALE = 0xe9dcff;
/** 차오르는 정도를 이만큼씩 나누어 그린다 (바뀔 때만 다시 그린다) */
const STEPS = 24;

export class SwarmMarkView implements RescuePainter {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly gravity: GravityPress;
  private drawn = '';

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(DEPTH).setName('swarm-mark').setVisible(false);
    this.gravity = new GravityPress(scene, rx * 2.3);
  }

  swarmMark(mark: SwarmMark | undefined): void {
    const { ground } = this;
    ground.setVisible(!!mark);
    if (!mark) { this.gravity.hide(); return; }
    ground.setPosition(mark.at.x, mark.at.y);
    const filled = mark.held ? STEPS : Math.floor(mark.share * STEPS), key = `${mark.held}|${filled}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const share = filled / STEPS;
    ground.clear();
    ground.fillStyle(VIOLET, mark.held ? 0.26 : 0.1).fillEllipse(0, 0, rx * 2, ry * 2, 48);
    if (!mark.held && share > 0) ground.fillStyle(VIOLET, 0.24).fillEllipse(0, 0, rx * 2 * share, ry * 2 * share, 40);
    ground.lineStyle(mark.held ? 5 : 3, mark.held ? PALE : VIOLET, 0.95).strokeEllipse(0, 0, rx * 2, ry * 2, 48);
  }

  press({ x, y }: Point, now: number, ms: number): void { this.gravity.start(x, y, DEPTH + 1, now, ms); }

  update(now: number): void { this.gravity.update(now); }

  destroy(): void {
    this.ground.destroy();
    this.gravity.destroy();
  }
}
