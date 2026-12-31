import type Phaser from 'phaser';
import { IRIS_AT_DOOR } from '../../story/chapterFifteen';
import { CURFEW_LIGHTS } from '../grabenDetailArt';
import { CELLAR_FRONT } from '../sunlitVillage';
import { PLATEAU_PROPS } from './plateauProps';

const SIGNAL_PERIOD_MS = 270;
const LIT_MS = 130;
const PULSES = 3;

/** 전투 시계를 멈춘 조사 대사 동안 거울빛을 세 번 보낸다. */
export class CellarSignalView {
  private readonly beam: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private elapsed?: number;

  constructor(scene: Phaser.Scene) {
    const from = { x: IRIS_AT_DOOR.x - 25, y: IRIS_AT_DOOR.y - 86 };
    const to = { x: CELLAR_FRONT.x, y: CELLAR_FRONT.y - 64 };
    const dx = to.x - from.x, dy = to.y - from.y;
    this.beam = scene.add.image(from.x, from.y, PLATEAU_PROPS.key, 'ray').setOrigin(0, 0.5)
      .setDisplaySize(Math.hypot(dx, dy), 21).setRotation(Math.atan2(dy, dx))
      .setTint(0xffe1a0).setBlendMode('ADD').setDepth(IRIS_AT_DOOR.y + 3).setName('cellar-signal-beam').setVisible(false);
    this.glow = scene.add.image(to.x, to.y, CURFEW_LIGHTS, 0).setDisplaySize(88, 66)
      .setTint(0xffe9a8).setBlendMode('ADD').setDepth(IRIS_AT_DOOR.y + 4).setName('cellar-signal-glow').setVisible(false);
  }

  start(): void {
    this.elapsed = 0;
    this.advance(0);
  }

  advance(ms: number): void {
    if (this.elapsed === undefined) return;
    this.elapsed += ms;
    if (this.elapsed >= SIGNAL_PERIOD_MS * PULSES) return this.hide();
    const beat = this.elapsed % SIGNAL_PERIOD_MS;
    const alpha = Math.max(0, 1 - beat / LIT_MS);
    this.beam.setVisible(alpha > 0).setAlpha(alpha * 0.72);
    this.glow.setVisible(alpha > 0).setAlpha(alpha * 0.86);
  }

  hide(): void {
    this.elapsed = undefined;
    this.beam.setVisible(false);
    this.glow.setVisible(false);
  }

  destroy(): void {
    this.beam.destroy();
    this.glow.destroy();
  }
}
