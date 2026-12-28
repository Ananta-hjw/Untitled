import type Phaser from 'phaser';
import { BossEffectBursts } from '../BossEffectBursts';
import { PLATEAU_IMPACT_ART, ROLLER_CRASH_FRAMES, registerBossEffect } from '../bossEffectArt';
import { ASH_ROLLER } from '../plateauFoes';
import type { Vec } from './BossSkills';
import type { RollCast } from './AshRollerSkills';

const CRASH_MS = 420;

/** 잿돌 구르미의 바닥 그림: 구를 길, 부딪힌 자리의 돌가루, 뒤집혀 있는 동안의 어지러운 별 */
export class AshRollerPainter {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly over: Phaser.GameObjects.Graphics;
  private readonly impacts?: BossEffectBursts;
  private crashed?: Vec & { at: number };

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-40);
    this.over = scene.add.graphics();
    if (registerBossEffect(scene, PLATEAU_IMPACT_ART)) this.impacts = new BossEffectBursts(scene, PLATEAU_IMPACT_ART);
  }

  private groundDirty = false;
  private overDirty = false;

  clear(): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.overDirty) { this.over.clear(); this.overDirty = false; }
    this.impacts?.clear();
    this.crashed = undefined;
  }

  crash(x: number, y: number, at: number): void {
    if (this.impacts) this.impacts.play(ROLLER_CRASH_FRAMES, x, y - 10, y + 3, at, CRASH_MS, 158, 0.5, 0.83);
    else this.crashed = { x, y, at };
  }

  draw(cast: Readonly<RollCast> | undefined, body: Vec, aim: Vec, time: number): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.overDirty) { this.over.clear(); this.overDirty = false; }
    this.impacts?.update(time);
    this.dust(time);
    if (cast?.step === 'curl') { this.groundDirty = true; this.path(body, aim, (time - cast.at) / ASH_ROLLER.roll.windupMs); }
    else if (cast?.step === 'belly') { this.overDirty = true; this.stars(body, time); }
  }

  private path(from: Vec, aim: Vec, p: number): void {
    const { distance, ry } = ASH_ROLLER.roll, reach = distance * Math.min(1, p * 1.4);
    const side = { x: -aim.y * ry, y: aim.x * ry * 0.62 };
    const to = { x: from.x + aim.x * reach, y: from.y + aim.y * reach };
    this.ground.fillStyle(0xffb04a, 0.1 + 0.14 * p).beginPath().moveTo(from.x + side.x, from.y + side.y)
      .lineTo(to.x + side.x, to.y + side.y).lineTo(to.x - side.x, to.y - side.y).lineTo(from.x - side.x, from.y - side.y).closePath().fillPath();
  }

  private stars(at: Vec, time: number): void {
    this.over.setDepth(at.y + 2);
    for (let i = 0; i < 3; i++) {
      const turn = time / 260 + i * Math.PI * 2 / 3;
      this.over.fillStyle(0xffe79a, 0.9).fillCircle(at.x + Math.cos(turn) * 42, at.y - 118 + Math.sin(turn) * 12, 5);
    }
  }

  private dust(time: number): void {
    const { crashed } = this;
    if (!crashed) return;
    const p = (time - crashed.at) / CRASH_MS;
    if (p >= 1) { this.crashed = undefined; return; }
    this.overDirty = true;
    this.over.setDepth(crashed.y + 3).fillStyle(0xcdbba0, 0.75 * (1 - p));
    for (let i = 0; i < 8; i++) {
      const turn = i * Math.PI / 4 + 0.3, reach = 18 + 74 * p;
      this.over.fillCircle(crashed.x + Math.cos(turn) * reach, crashed.y - 24 + Math.sin(turn) * reach * 0.6 - 26 * p, 9 * (1 - p * 0.6));
    }
  }
}
