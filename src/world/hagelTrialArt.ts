import type Phaser from 'phaser';
import wagonUrl from '../assets/chapter4/hagel/frost-wagon.webp?url';
import wagonAtlas from '../assets/chapter4/hagel/frost-wagon-frames.json';
import effectsUrl from '../assets/chapter4/hagel/shield-effects.webp?url';
import effectsAtlas from '../assets/chapter4/hagel/shield-effects-frames.json';
import { HAGEL } from '../combat/hagelTrial';
import { FROST_CART } from './blizzardPass';
import type { TrialView } from './blizzardPainter';

const WAGON = 'hagel-frost-wagon';
const EFFECTS = 'hagel-shield-effects';
const WAGON_ART_WIDTH = 641; // 온전한 수레 칸에서 투명 여백을 뺀 폭
const WAGON_FADE_MS = 1400;
const SPIKE_SPACING = 100;
type CartState = 'intact' | 'cracked' | 'broken';

export function preloadHagelTrialArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(WAGON)) scene.load.image(WAGON, wagonUrl);
  if (!scene.textures.exists(EFFECTS)) scene.load.image(EFFECTS, effectsUrl);
}

export class HagelTrialArt {
  private readonly wagon: Phaser.GameObjects.Image;
  private readonly effects: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private state?: CartState;

  constructor(private readonly scene: Phaser.Scene) {
    for (const [key, atlas] of [[WAGON, wagonAtlas], [EFFECTS, effectsAtlas]] as const) {
      const texture = scene.textures.get(key);
      for (const f of atlas.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
    this.wagon = scene.add.image(FROST_CART.x, FROST_CART.y, WAGON, 'intact')
      .setName('blizzard-frost-cart').setDepth(FROST_CART.y).setScale(FROST_CART.width / WAGON_ART_WIDTH);
    this.setCart('intact');
  }

  setVisible(visible: boolean): void { this.wagon.setVisible(visible); }

  draw(now: number, view?: TrialView, crumbleAt?: number): number | undefined {
    this.used = 0;
    if (view) this.drawEffects(view);
    for (let i = this.used; i < this.effects.length; i++) this.effects[i]!.setVisible(false);

    if (crumbleAt !== undefined) {
      const fade = Math.max(0, Math.min(1, (now - crumbleAt) / WAGON_FADE_MS));
      this.setCart('broken');
      this.wagon.setVisible(fade < 1).setAlpha(1 - fade);
      return fade;
    }
    this.setCart(view?.failed ? 'broken' : view?.cartHits ? 'cracked' : 'intact');
    this.wagon.setAlpha(view?.failed ? .7 : 1);
    return undefined;
  }

  private setCart(state: CartState): void {
    if (this.state === state) return;
    const frame = wagonAtlas.frames.find(f => f.name === state)!;
    this.wagon.setFrame(state).setOrigin(frame.originX, frame.originY);
    this.state = state;
  }

  private effect(column: number, row: number, x: number, y: number, scale: number, flip = false, alpha = 1): void {
    const frame = effectsAtlas.frames[row * 4 + column]!;
    const image = this.effects[this.used] ??= this.scene.add.image(0, 0, EFFECTS).setName('hagel-shield-effect');
    this.used++;
    image.setFrame(frame.name).setPosition(x, y).setDepth(y + 2)
      .setOrigin(flip ? 1 - frame.originX : frame.originX, frame.originY)
      .setScale(scale).setAlpha(alpha).setFlipX(flip).setVisible(true);
  }

  private drawEffects(view: TrialView): void {
    const { cast, elapsed, hagel, wall, now } = view;
    if (wall) {
      const age = HAGEL.rise.holdMs - (wall.until - now);
      const row = age < 110 ? 0 : age < 240 ? 1 : 2;
      const spacing = wall.length / 5;
      for (let segment = -2; segment <= 2; segment++) {
        const offset = segment * spacing;
        this.effect(2, row, wall.center.x + wall.along.x * offset, wall.center.y + wall.along.y * offset, spacing / 270,
          segment % 2 !== 0);
      }
    }
    if (cast?.skill === 'wall') {
      const { x, y } = cast.facing;
      this.effect(0, elapsed < 120 ? 0 : elapsed < 260 ? 1 : 2, hagel.x + x * 85, hagel.y + y * 85, .43, x < 0);
    } else if (cast?.skill === 'spikes' && elapsed >= HAGEL.spikes.telegraphMs) {
      const { from, dir, length } = cast.line;
      const front = Math.min(cast.stop ?? length, HAGEL.spikes.speed * (elapsed - HAGEL.spikes.telegraphMs) / 1000);
      for (let start = 0; start < front; start += SPIKE_SPACING) {
        const end = Math.min(front, start + SPIKE_SPACING);
        const center = (start + end) / 2;
        this.effect(1, front - end > 80 ? 2 : front - end > 30 ? 1 : 0,
          from.x + dir.x * center, from.y + dir.y * center, (end - start) / 310, dir.x < 0);
      }
    } else if (cast?.skill === 'shove' && (cast.travelled ?? 0) > 0) {
      const { x, y } = cast.line.dir;
      const after = cast.endAt === undefined ? 0 : now - (cast.endAt - HAGEL.shove.recoverMs);
      const alpha = Math.max(0, 1 - after / 350);
      if (alpha > 0) this.effect(3, cast.endAt !== undefined ? 2 : elapsed - HAGEL.shove.windupMs > 75 ? 1 : 0,
        hagel.x + x * 52, hagel.y + y * 52, .48, x < 0, alpha);
    }
  }

  destroy(): void {
    this.wagon.destroy();
    for (const effect of this.effects) effect.destroy();
  }
}
