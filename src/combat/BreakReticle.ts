import Phaser from 'phaser';

/** 조준 표식을 띄울, 태세가 무너진 적 */
export interface ReticleTarget {
  /** 몸통 가운데 */
  readonly x: number;
  readonly y: number;
  /** 발 위치 (그리는 깊이) */
  readonly groundY: number;
  readonly inRange: boolean;
}

/** 태세가 무너져 기절한 적의 몸통에 그리는 맥동하는 처형 조준 표식 */
export class BreakReticle {
  private readonly mark: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.mark = scene.add.graphics().setVisible(false);
  }

  draw(time: number, targets: readonly ReticleTarget[]): void {
    const g = this.mark;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin(time / 85);
    const spin = time / 320;
    let depth = 0;
    for (const target of targets) {
      depth = Math.max(depth, target.groundY + 430);
      this.drawOne(target, pulse, spin);
    }
    if (targets.length) g.setDepth(depth);
    g.setVisible(targets.length > 0);
  }

  hide(): void {
    this.mark.clear().setVisible(false);
  }

  private drawOne({ x, y, inRange }: ReticleTarget, pulse: number, spin: number): void {
    const g = this.mark;
    const outer = (inRange ? 28 : 24) + pulse * 5;
    const color = inRange ? 0xff4c3b : 0xffbe54;
    const inner = inRange ? 0xffe48c : 0xfff0c2;
    // 바깥 맥동 고리와 안쪽에서 도는 마름모
    g.lineStyle(inRange ? 3.2 : 2.2, color, inRange ? 0.92 : 0.65).strokeCircle(x, y, outer);
    const size = inRange ? 12 + pulse * 2.5 : 9;
    const corners: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 4; i++) {
      const a = spin + (i * Math.PI) / 2;
      corners.push(new Phaser.Math.Vector2(x + Math.cos(a) * size, y + Math.sin(a) * size));
    }
    g.lineStyle(2.4, inner, 0.95).strokePoints(corners, true);
    if (!inRange) return;
    // 닿는 거리 안이면 네 방향 잠금 눈금
    g.fillStyle(color, 0.85).fillCircle(x, y, 4.2);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      g.lineStyle(2.8, inner, 0.95).beginPath()
        .moveTo(x + Math.cos(a) * (outer - 6), y + Math.sin(a) * (outer - 6))
        .lineTo(x + Math.cos(a) * (outer + 8), y + Math.sin(a) * (outer + 8))
        .strokePath();
    }
  }
}
