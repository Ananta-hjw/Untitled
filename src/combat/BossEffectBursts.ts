import type Phaser from 'phaser';

interface Burst {
  image: Phaser.GameObjects.Image;
  frames: readonly string[];
  started: number;
  duration: number;
  width: number;
}

/** 짧은 충돌·개화 그림은 게임 시계로 진행하며, 끝난 이미지는 다음 발동에 다시 쓴다. */
export class BossEffectBursts {
  private readonly bursts: Burst[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly texture: string) {}

  play(frames: readonly string[], x: number, y: number, depth: number, now: number, duration: number, width: number,
    originX = 0.5, originY = 0.5, rotation = 0): void {
    let burst = this.bursts.find(item => !item.image.visible);
    if (!burst) {
      const image = this.scene.add.image(x, y, this.texture, frames[0]).setName(frames[0]!);
      burst = { image, frames, started: now, duration, width };
      this.bursts.push(burst);
    }
    Object.assign(burst, { frames, started: now, duration, width });
    burst.image.setName(frames[0]!).setPosition(x, y).setDepth(depth).setOrigin(originX, originY).setRotation(rotation).setVisible(true);
    this.draw(burst, 0);
  }

  update(now: number): void {
    for (const burst of this.bursts) {
      if (!burst.image.visible) continue;
      const progress = (now - burst.started) / burst.duration;
      if (progress >= 1) burst.image.setVisible(false);
      else this.draw(burst, Math.max(0, progress));
    }
  }

  clear(): void {
    for (const burst of this.bursts) burst.image.setVisible(false);
  }

  destroy(): void {
    for (const burst of this.bursts) burst.image.destroy();
    this.bursts.length = 0;
  }

  private draw({ image, frames, width }: Burst, progress: number): void {
    const frame = frames[Math.floor(progress * frames.length)]!;
    if (image.frame.name !== frame) image.setFrame(frame);
    image.setScale(width * (1 + progress * 0.20) / image.frame.width).setAlpha(1 - progress ** 1.6);
  }
}
