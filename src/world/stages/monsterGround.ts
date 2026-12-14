import type Phaser from 'phaser';
import type { Enemy } from '../../combat/Enemy';
import { MONSTER_GROUND, MonsterGround } from '../../combat/monsterGround';
import type { StageDefinition } from './MapStage';
import slimeUrl from '../../assets/effects/monster-ground/spring-snail-slime.webp?url';
import impactUrl from '../../assets/effects/monster-ground/drifting-weight-impact.webp?url';

const GROUND_TEXTURES = {
  snailTrail: { key: 'snail-trail-art', url: slimeUrl },
  heavyGround: { key: 'heavy-ground-art', url: impactUrl },
};
type GroundKind = keyof typeof GROUND_TEXTURES;

class MonsterGroundStage {
  private readonly ground = new MonsterGround();
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly decals: Record<GroundKind, Phaser.GameObjects.Image[]> = { snailTrail: [], heavyGround: [] };

  constructor(private readonly scene: Phaser.Scene) {
    this.art = scene.add.graphics().setDepth(-46).setName('monster-ground-effects');
  }

  afterEnemies(now: number, enemies: readonly Enemy[]): void {
    for (const enemy of enemies) {
      const { x, y, alive } = enemy.character;
      if (enemy.kind === 'spring-snail') {
        if (alive) this.ground.sampleSnail(enemy, x, y, now);
        else this.ground.forgetSnail(enemy);
      } else if (enemy.kind === 'drifting-weight') {
        const landing = enemy.takeLanding();
        if (landing) this.ground.addHeavyGround(landing.x, landing.y, now);
      }
    }
    this.draw(now);
  }

  groundSpeedScale(x: number, y: number, now: number): number { return this.ground.speedScale(x, y, now); }
  groundDodgeScale(x: number, y: number, now: number): number { return this.ground.dodgeScale(x, y, now); }

  private drawDecals(kind: GroundKind, now: number) {
    const patches = this.ground.active(kind, now);
    const { rx, ry } = MONSTER_GROUND[kind];
    const pool = this.decals[kind];
    const { key } = GROUND_TEXTURES[kind];
    patches.forEach((patch, i) => {
      const decal = pool[i] ?? (pool[i] = this.scene.add.image(0, 0, key)
        .setDepth(-47).setName(key).setDisplaySize(rx * 2, ry * 2));
      decal.setPosition(patch.x, patch.y).setAlpha(Math.min(1, (patch.until - now) / 650) * .85).setVisible(true);
    });
    for (let i = patches.length; i < pool.length; i++) pool[i]!.setVisible(false);
    return patches;
  }

  private draw(now: number): void {
    const g = this.art.clear();
    const trail = MONSTER_GROUND.snailTrail;
    for (const p of this.drawDecals('snailTrail', now)) {
      const fade = Math.min(1, (p.until - now) / 650);
      g.lineStyle(1, 0xb4f2ea, 0.3 * fade).strokeEllipse(p.x, p.y, trail.rx * 2, trail.ry * 2);
    }
    const heavy = MONSTER_GROUND.heavyGround;
    for (const p of this.drawDecals('heavyGround', now)) {
      const fade = Math.min(1, (p.until - now) / 650);
      const pulse = Math.min(1, (now - p.born) / 360);
      g.lineStyle(2, 0xc1adf3, 0.5 * fade).strokeEllipse(p.x, p.y, heavy.rx * 2, heavy.ry * 2);
      g.lineStyle(2, 0xd8caff, 0.48 * fade * (1 - pulse))
        .strokeEllipse(p.x, p.y, heavy.rx * (0.65 + 1.35 * pulse), heavy.ry * (0.65 + 1.35 * pulse));
    }
  }

  destroy(): void {
    this.art.destroy();
    for (const pool of Object.values(this.decals)) for (const decal of pool) decal.destroy();
  }
}

export const MONSTER_GROUND_STAGE: StageDefinition = {
  id: 'monster-ground',
  preload(scene) {
    for (const { key, url } of Object.values(GROUND_TEXTURES)) {
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
  },
  create: ({ scene }) => new MonsterGroundStage(scene),
};
