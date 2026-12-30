import Phaser from 'phaser';
import { CameraKicks } from './cameraKick';

/**
 * 카메라의 흔들림을 이어지는 움직임(core/cameraKick.ts)으로 바꾼 것. camera.shake()는 그대로 부르면 된다.
 * 세기를 수 하나로 주면 방향 없이 울리고, { x, y }로 주면 그 방향으로 한 번 밀렸다가 돌아온다.
 * 화면에 고정된 표시(체력, 단추)는 흔들지 않는다.
 */
class SoftCameraShake extends Phaser.Cameras.Scene2D.Effects.Shake {
  declare isRunning: boolean;
  private readonly kicks = new CameraKicks();
  /** 그리는 동안만 카메라 자리에서 빼 둔 만큼 */
  private readonly lent = { x: 0, y: 0 };
  private readonly shift = { x: 0, y: 0 };
  private readonly onPostRender = (): void => { this.giveBack(); };

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera);
    camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.onPostRender);
  }

  override start(duration = 100, intensity: number | Phaser.Math.Vector2 = 0.05): Phaser.Cameras.Scene2D.Camera {
    const { width } = this.camera;
    if (typeof intensity === 'number') this.kicks.rumble(duration, intensity * width);
    else this.kicks.push(duration, intensity, Math.hypot(intensity.x, intensity.y) * width);
    this.isRunning = true;
    return this.camera;
  }

  override update(_time: number, delta: number): void {
    this.giveBack();
    if (!this.isRunning) return;
    const { x, y } = this.kicks.step(Math.min(delta, 50));
    this.shift.x = x;
    this.shift.y = y;
    this.isRunning = this.kicks.running;
  }

  /** 화면 전체를 옮기고, 고정된 표시는 카메라 자리로 자기 위치를 잡으므로 그만큼 되돌려 제자리에 둔다. */
  override preRender(): void {
    this.giveBack();
    const { camera, lent, shift } = this;
    if (!shift.x && !shift.y) return;
    (camera as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix.translate(shift.x, shift.y);
    camera.scrollX -= lent.x = shift.x;
    camera.scrollY -= lent.y = shift.y;
  }

  override reset(): void {
    this.giveBack();
    this.kicks.clear();
    this.shift.x = 0;
    this.shift.y = 0;
    this.isRunning = false;
  }

  override destroy(): void {
    this.giveBack();
    this.camera?.off(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.onPostRender);
    super.destroy();
  }

  private giveBack(): void {
    const { camera, lent } = this;
    camera.scrollX += lent.x;
    camera.scrollY += lent.y;
    lent.x = 0;
    lent.y = 0;
  }
}

/** 이 카메라의 흔들림을 부드러운 것으로 바꾼다 (장면이 만들어질 때마다 한 번) */
export function softenShake(camera: Phaser.Cameras.Scene2D.Camera): void {
  camera.shakeEffect = new SoftCameraShake(camera);
}
