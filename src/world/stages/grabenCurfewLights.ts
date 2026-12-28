import type Phaser from 'phaser';
import { CURFEW_LIGHTS } from '../grabenDetailArt';
import { STREET_LANTERN, STREET_OTHER_LAMPS } from '../grabenStreet';

// The office window stays on: it is one of the unchanged inspection spots.
const WINDOWS = [
  { x: 580, y: 524, width: 53 },
  { x: 1950, y: 496, width: 66 },
  { x: 341, y: 1326, width: 66 },
  { x: 1970, y: 1298, width: 66 },
];
const SHUTTER_STEP_MS = 310;
const SHUTTER_FADE_MS = 245;

export class GrabenCurfewLights {
  private readonly windows: Phaser.GameObjects.Image[];
  private readonly lamps: readonly (readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image])[];
  private elapsed?: number;

  constructor(scene: Phaser.Scene) {
    const light = (name: string, frame: number, x: number, y: number, width: number, depth: number) => {
      const image = scene.add.image(x, y, CURFEW_LIGHTS, frame).setName(name)
        .setDepth(depth).setBlendMode('ADD').setVisible(false);
      return image.setScale(width / image.width);
    };
    this.windows = WINDOWS.map(({ x, y, width }, i) => light(`curfew-window-${i}`, 2, x, y, width, y + 130));
    this.lamps = [STREET_LANTERN, ...STREET_OTHER_LAMPS].map(({ x, y }, i) => [
      light(`curfew-lamp-glow-${i}`, 0, x, y - 81, 101, y + 2),
      light(`curfew-lamp-pool-${i}`, 1, x, y - 4, 168, -85),
    ] as const);
  }

  sync(dusk: boolean, night: boolean): void {
    if (!dusk) this.elapsed = undefined;
    this.windows.forEach((window, i) => {
      window.setVisible(dusk || (night && i === 0)).setFrame(2).setAlpha(i === 0 ? .64 : .59);
    });
    this.lamps.forEach(([glow, pool], i) => {
      const lit = (dusk || night) && !(night && i === 0);
      glow.setVisible(lit).setAlpha(.68);
      pool.setVisible(lit).setAlpha(.48);
    });
  }

  begin(): void { this.elapsed = 0; }

  advance(deltaMs: number): void {
    if (this.elapsed === undefined) return;
    this.elapsed += deltaMs;
    for (let i = 1; i < this.windows.length; i++) {
      const ratio = Math.max(0, Math.min(1, (this.elapsed - i * SHUTTER_STEP_MS) / SHUTTER_FADE_MS));
      const window = this.windows[i];
      if (!window.visible) continue;
      if (ratio > .55 && window.frame.name !== '3') window.setFrame(3);
      window.setAlpha(.59 * (1 - ratio)).setVisible(ratio < 1);
    }
  }

  destroy(): void {
    for (const image of [...this.windows, ...this.lamps.flat()]) image.destroy();
  }
}
