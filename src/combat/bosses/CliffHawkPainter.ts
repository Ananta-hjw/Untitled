import type Phaser from 'phaser';
import { createHawkStoneArt } from '../cliffHawkArt';
import { drawStone } from '../MobGroundZones';
import { CLIFF_HAWK } from '../plateauFoes';
import type { StoneCast } from './CliffHawkSkills';

const DROP_FROM = 430;

/** 벼랑 매의 그림: 돌이 떨어질 자리와 떨어지는 돌 */
export class CliffHawkPainter {
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly art?: Phaser.GameObjects.Image;
  private readonly stone: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.mark = scene.add.graphics().setDepth(-40);
    this.stone = scene.add.graphics();
    this.art = createHawkStoneArt(scene)?.setName('cliff-hawk-drop');
  }

  private markDirty = false;
  private stoneDirty = false;

  clear(): void {
    if (this.markDirty) { this.mark.clear(); this.markDirty = false; }
    if (this.stoneDirty) { this.stone.clear(); this.stoneDirty = false; }
    if (this.art?.visible) this.art.setVisible(false);
  }

  draw(cast: Readonly<StoneCast> | undefined, time: number): void {
    this.clear();
    if (cast?.step !== 'fall') return;
    this.markDirty = true;
    const { x, y } = cast.target!, { rx, ry, fallMs } = CLIFF_HAWK, p = Math.min(1, (time - cast.at) / fallMs);
    this.mark.fillStyle(0x201512, 0.16 + 0.24 * p).fillEllipse(x, y, rx * 2 * (0.4 + 0.6 * p), ry * 2 * (0.4 + 0.6 * p), 22);
    this.mark.lineStyle(3, 0xc9a2ff, 0.5 + 0.4 * p).strokeEllipse(x, y, rx * 2, ry * 2, 22);
    const top = y - DROP_FROM * (1 - p * p);
    if (this.art) this.art.setDepth(y + 1).setPosition(x, top).setVisible(true);
    else { this.stoneDirty = true; drawStone(this.stone.setDepth(y + 1), x, top); }
  }
}
