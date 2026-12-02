import type Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';

/** 깨어남 연출 길이(ms, 그리는 시계) */
export const AWAKEN_MS = 2600;

/**
 * 쓰러진 뒤 쉼터에서 깨어날 때의 짧은 연출 (story/afterglow.ts):
 * 완전한 어둠 → 아래에서 눈물방울 같은 빛 한 점이 떠오르며 밝아짐 → 빛이 번지며 어둠이 걷히고 시온이 깨어난다.
 * 무엇인지 설명하지 않는다. 연출 동안 게임은 멈춰 있고(GameScene이 입력을 막는다) 그리는 시계로만 움직인다.
 */
export class AwakenStage {
  private readonly veil: Phaser.GameObjects.Rectangle;
  private readonly light: Phaser.GameObjects.Graphics;
  private elapsed = 0;
  private done = false;

  constructor(private readonly scene: Phaser.Scene, private readonly onFinish: () => void) {
    this.veil = scene.add.rectangle(0, 0, 1, VIEW_HEIGHT, 0x020203).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 80).setInteractive().setName('awaken-veil');
    this.light = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 81).setName('awaken-light');
    this.layout();
    this.paint();
  }

  layout(): void {
    this.veil.setSize(this.scene.scale.gameSize.width, VIEW_HEIGHT);
  }

  update(delta: number): void {
    if (this.done) return;
    this.elapsed += delta;
    this.paint();
    if (this.elapsed >= AWAKEN_MS) this.finish();
  }

  private progress(start: number, length: number): number {
    return Math.min(1, Math.max(0, (this.elapsed - start) / length));
  }

  private paint(): void {
    const width = this.scene.scale.gameSize.width;
    const t = this.elapsed;
    // 0~1500: 빛 한 점이 아래에서 떠오른다 (끝으로 갈수록 느리게)
    const rise = 1 - (1 - this.progress(250, 1250)) ** 3;
    const x = width / 2, y = VIEW_HEIGHT + 30 - rise * (VIEW_HEIGHT * 0.58);
    // 1500~2300: 빛이 번지고 어둠이 걷힌다
    const bloom = this.progress(1500, 650);
    const clear = this.progress(1650, 800);
    this.veil.setAlpha(1 - clear);
    const g = this.light.clear();
    const appear = this.progress(200, 500);
    const fade = 1 - this.progress(1900, 600);
    const alpha = appear * fade;
    if (alpha <= 0) return;
    const pulse = 1 + 0.08 * Math.sin(t / 120);
    const r = (7 + 5 * rise) * pulse;
    // 번지는 빛
    if (bloom > 0) {
      // 가장자리가 부드럽게 옅어지도록 여러 겹으로 칠한다.
      const reach = 40 + bloom * width * 0.6;
      for (let i = 6; i >= 1; i--) g.fillStyle(0xfff3cc, 0.06 * (1 - bloom) * fade).fillCircle(x, y, reach * (i / 6));
    }
    // 둘레의 부드러운 빛
    for (let i = 4; i >= 1; i--) g.fillStyle(0xffe6a0, 0.06 * alpha * (5 - i)).fillCircle(x, y, r * (1 + i * 1.2));
    // 눈물방울 모양의 빛 한 점: 아래는 둥글고 위는 뾰족하다
    g.fillStyle(0xfffbea, alpha);
    g.fillCircle(x, y, r);
    g.fillTriangle(x - r * 0.86, y - r * 0.5, x + r * 0.86, y - r * 0.5, x, y - r * 2.4);
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.veil.destroy();
    this.light.destroy();
    this.onFinish();
  }
}
