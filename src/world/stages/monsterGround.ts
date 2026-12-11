import type Phaser from 'phaser';
import type { Enemy } from '../../combat/Enemy';
import { MONSTER_GROUND, MonsterGround } from '../../combat/monsterGround';
import type { StageDefinition } from './MapStage';

class MonsterGroundStage {
  private readonly ground = new MonsterGround();
  private readonly art: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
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

  private draw(now: number): void {
    const g = this.art.clear();
    const trail = MONSTER_GROUND.snailTrail;
    for (const p of this.ground.active('snailTrail', now)) {
      const fade = Math.min(1, (p.until - now) / 650);
      g.fillStyle(0x277c87, 0.42 * fade).fillEllipse(p.x, p.y, trail.rx * 2, trail.ry * 2);
      g.lineStyle(2, 0xb4f2ea, 0.58 * fade).lineBetween(p.x - 13, p.y - 4, p.x + 9, p.y - 4);
    }
    const heavy = MONSTER_GROUND.heavyGround;
    for (const p of this.ground.active('heavyGround', now)) {
      const fade = Math.min(1, (p.until - now) / 650);
      const pulse = Math.min(1, (now - p.born) / 360);
      g.fillStyle(0x292544, 0.42 * fade).fillEllipse(p.x, p.y, heavy.rx * 2, heavy.ry * 2);
      g.lineStyle(3, 0xc1adf3, 0.65 * fade).strokeEllipse(p.x, p.y, heavy.rx * 2, heavy.ry * 2);
      g.lineStyle(2, 0xd8caff, 0.48 * fade * (1 - pulse))
        .strokeEllipse(p.x, p.y, heavy.rx * (0.65 + 1.35 * pulse), heavy.ry * (0.65 + 1.35 * pulse));
      g.lineStyle(2, 0x9a89c4, 0.65 * fade);
      g.lineBetween(p.x - 32, p.y - 13, p.x - 8, p.y + 1)
        .lineBetween(p.x - 8, p.y + 1, p.x + 8, p.y - 3)
        .lineBetween(p.x + 8, p.y - 3, p.x + 29, p.y + 15);
    }
  }

  destroy(): void { this.art.destroy(); }
}

export const MONSTER_GROUND_STAGE: StageDefinition = {
  id: 'monster-ground',
  create: ({ scene }) => new MonsterGroundStage(scene),
};
