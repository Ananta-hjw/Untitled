import type Phaser from 'phaser';
import url from '../../assets/monsters/wall-climber/wall-motion.webp?url';
import frames from '../../assets/monsters/wall-climber/wall-motion-frames.json';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { preloadQuarryEffects, QUARRY_EFFECTS, registerQuarryEffects } from '../../combat/quarryEffectsArt';
import type { Point } from '../maps';
import { CLIMBER_DESCENT_MS } from '../shutterPainter';
import { SIGNAL_STAND, VILLAGE_CLIFF_FOOT } from '../sunlitVillage';

const KEY = 'wall-climber-wall-motion';
const RECOIL_MS = 440;
const REACH = 136;
const DESCENT = ['descent-0', 'descent-1', 'descent-2'] as const;
const RECOIL = ['recoil-0', 'recoil-1', 'recoil-2'] as const;
type Motion = 'descent' | 'recoil';

export function preloadClimberMotion(scene: Phaser.Scene): void {
  if (!scene.textures.exists(KEY)) scene.load.image(KEY, url);
  preloadQuarryEffects(scene);
}

interface Cue {
  readonly art: Phaser.GameObjects.Image;
  motion?: Motion;
  x: number;
  y: number;
  from: number;
  edge?: Point;
}

/** 벽과 바닥 사이의 자세는 전투 판정과 별개로 그린다. */
export class ClimberMotion {
  private readonly cues: Cue[] = [];
  private readonly dust: BossEffectBursts;

  constructor(private readonly scene: Phaser.Scene) {
    const atlas = scene.textures.get(KEY);
    for (const [key, { x, y, w, h }] of Object.entries(frames)) if (!atlas.has(key)) atlas.add(key, 0, x, y, w, h);
    registerQuarryEffects(scene);
    this.dust = new BossEffectBursts(scene, QUARRY_EFFECTS);
  }

  play(motion: Motion, at: Point, now: number, edge?: Point): void {
    const cue = this.cues.find(cue => !cue.motion) ?? this.make();
    Object.assign(cue, { motion, x: at.x, y: at.y, from: now, edge });
    this.draw(cue, now);
  }

  update(now: number): void {
    for (const cue of this.cues) if (cue.motion) this.draw(cue, now);
    this.dust.update(now);
  }

  clearDescents(): void {
    for (const cue of this.cues) if (cue.motion === 'descent') this.close(cue);
  }

  destroy(): void {
    this.dust.destroy();
    for (const cue of this.cues) cue.art.destroy();
  }

  private make(): Cue {
    const art = this.scene.add.image(0, 0, KEY, DESCENT[0]).setOrigin(0.5, 1).setName('wall-climber-motion');
    const cue = { art, x: 0, y: 0, from: 0 };
    this.cues.push(cue);
    return cue;
  }

  private draw(cue: Cue, now: number): void {
    const { art, x, y, from, motion } = cue, dropping = motion === 'descent';
    const elapsed = now - from, p = elapsed / (dropping ? CLIMBER_DESCENT_MS : RECOIL_MS);
    if (p >= 1) {
      if (dropping) this.dust.play(['quarry-chips', 'quarry-dust'], x, y + 2, y + 1, now, 310, 80, 0.5, 0.8);
      this.close(cue);
      return;
    }
    const poses = dropping ? DESCENT : RECOIL;
    if (cue.edge) {
      const shift = dropping ? (1 - p) ** 2 : p;
      art.setFrame(poses[Math.min(2, Math.floor(p * 3))]!).setScale(132 / art.frame.realWidth)
        .setPosition(x + (cue.edge.x - x) * shift,
          y + (cue.edge.y - y) * shift - (dropping ? 0 : Math.sin(p * Math.PI) * 32))
        .setDepth(y + 1).setFlipX(dropping ? cue.edge.x < x : cue.edge.x > x)
        .setAlpha(dropping ? 1 : Math.min(1, (1 - p) * 2.7)).setVisible(true);
      return;
    }
    const away = x < SIGNAL_STAND.x ? -1 : 1;
    const wallY = VILLAGE_CLIFF_FOOT - 18;
    art.setFrame(poses[Math.min(2, Math.floor(p * 3))]!).setScale(132 / art.frame.realWidth)
      .setPosition(dropping ? x + away * 35 * (1 - p) : x + away * REACH * p,
        dropping ? wallY + (y - wallY) * (1 - (1 - p) ** 2) : y - Math.sin(p * Math.PI) * 48 - p * 96)
      .setDepth(y).setFlipX(dropping ? away < 0 : away > 0)
      .setAlpha(dropping ? 1 : Math.min(1, (1 - p) * 2.7)).setVisible(true);
  }

  private close(cue: Cue): void {
    cue.motion = undefined;
    cue.art.setVisible(false);
  }
}
