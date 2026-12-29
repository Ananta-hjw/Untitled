import type Phaser from 'phaser';
import { KARGAS_EMBER_ART, LOTUS_ATTACK_ART, registerBossEffect } from './bossEffectArt';

export type SmallReturnArt = 'kargas-ember' | 'lotus-pollen';
interface SmallReturnShot {
  x: number; y: number; dx: number; dy: number;
  unbound: boolean;
  projectileArt?: SmallReturnArt;
}

const ART = {
  'kargas-ember': { key: KARGAS_EMBER_ART, frame: 'ember', height: 44, width: 44, displayHeight: 48, originX: 0.5, angle: Math.PI / 2 },
  'lotus-pollen': { key: LOTUS_ATTACK_ART, frame: 'pollen-flight', height: 54, width: 90, displayHeight: undefined, originX: 0.79, angle: 0 },
} as const;

/** 가벼운 반사탄은 날아올 때 쓰던 그림을 그대로 돌려 보낸다. */
export class BossPatternReturns {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly ready: Record<SmallReturnArt, boolean>;

  constructor(private readonly scene: Phaser.Scene) {
    this.ready = {
      'kargas-ember': registerBossEffect(scene, KARGAS_EMBER_ART),
      'lotus-pollen': registerBossEffect(scene, LOTUS_ATTACK_ART),
    };
  }

  sync(shots: readonly SmallReturnShot[]): Readonly<Record<SmallReturnArt, boolean>> {
    let used = 0;
    for (const shot of shots) {
      const kind = shot.projectileArt;
      if (!kind) continue;
      const spec = ART[kind];
      if (!this.ready[kind]) this.ready[kind] = registerBossEffect(this.scene, spec.key);
      if (!this.ready[kind]) continue;
      const { key, frame, height, width, displayHeight, originX, angle } = spec;
      const sprite = this.pool[used] ?? (this.pool[used] = this.scene.add.image(0, 0, key, frame));
      used++;
      if (sprite.texture.key !== key) sprite.setTexture(key, frame);
      sprite.setName(`${kind}-return`).setOrigin(originX, 0.5).setDepth(9001)
        .setPosition(shot.x, shot.y - height);
      if (displayHeight !== undefined) sprite.setDisplaySize(width, displayHeight);
      else sprite.setScale(width / sprite.frame.width);
      sprite.setRotation(Math.atan2(shot.dy, shot.dx) + angle).setTint(shot.unbound ? 0xffe399 : 0xffead6).setVisible(true);
    }
    for (let i = used; i < this.pool.length; i++) {
      if (this.pool[i]!.visible) this.pool[i]!.setVisible(false);
    }
    return this.ready;
  }
}
