import Phaser from 'phaser';
import wagonUrl from '../assets/chapter4/hagel/frost-wagon.webp?url';
import wagonAtlas from '../assets/chapter4/hagel/frost-wagon-frames.json';
import effectsUrl from '../assets/chapter4/hagel/shield-effects.webp?url';
import effectsAtlas from '../assets/chapter4/hagel/shield-effects-frames.json';
import spearUrl from '../assets/chapter4/hagel/frost-spear.webp?url';
import spearFrames from '../assets/chapter4/hagel/frost-spear-frames.json';
import finalFrostUrl from '../assets/chapter4/hagel/final-frost.webp?url';
import finalFrostFrames from '../assets/chapter4/hagel/final-frost-frames.json';
import { HAGEL } from '../combat/hagelTrial';
import { HAGEL_WAVE_ART, preloadBossEffect, registerBossEffect } from '../combat/bossEffectArt';
import { FROST_CART } from './blizzardPass';
import type { TrialView } from './blizzardPainter';

const WAGON = 'hagel-frost-wagon';
const EFFECTS = 'hagel-shield-effects';
const SPEAR = 'hagel-frost-spear';
const FINAL_FROST = 'hagel-final-frost';
const PRESSURE_FRAMES = ['pressure-light', 'pressure-build', 'pressure-peak'] as const;
const BREAK_FRAMES = ['break-rise', 'break-spread', 'break-fade'] as const;
const WAGON_ART_WIDTH = 641; // 온전한 수레 칸에서 투명 여백을 뺀 폭
const WAGON_FADE_MS = 1400;
const SPEAR_HEIGHT = 58;
const SHIELD_WAVE_MS = 430;
const SHIELD_RELEASE_FRAMES = ['shield-burst', 'shield-spread', 'shield-shards', 'shield-fade'] as const;
type CartState = 'intact' | 'cracked' | 'broken';

export function preloadHagelTrialArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(WAGON)) scene.load.image(WAGON, wagonUrl);
  if (!scene.textures.exists(EFFECTS)) scene.load.image(EFFECTS, effectsUrl);
  if (!scene.textures.exists(SPEAR)) scene.load.image(SPEAR, spearUrl);
  if (!scene.textures.exists(FINAL_FROST)) scene.load.image(FINAL_FROST, finalFrostUrl);
  preloadBossEffect(scene, HAGEL_WAVE_ART);
}

export class HagelTrialArt {
  private readonly wagon: Phaser.GameObjects.Image;
  private readonly effects: Phaser.GameObjects.Image[] = [];
  private readonly spear: Phaser.GameObjects.Image;
  private readonly finalFrost: Phaser.GameObjects.Image;
  private readonly shieldWave?: Phaser.GameObjects.Image;
  private used = 0;
  private state?: CartState;

  constructor(private readonly scene: Phaser.Scene) {
    for (const [key, atlas] of [[WAGON, wagonAtlas], [EFFECTS, effectsAtlas]] as const) {
      const texture = scene.textures.get(key);
      for (const f of atlas.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
    this.wagon = scene.add.image(FROST_CART.x, FROST_CART.y, WAGON, 'intact')
      .setName('blizzard-frost-cart').setDepth(FROST_CART.y).setScale(FROST_CART.width / WAGON_ART_WIDTH);
    const spearTexture = scene.textures.get(SPEAR);
    for (const [name, frame] of Object.entries(spearFrames)) {
      if (!spearTexture.has(name)) spearTexture.add(name, 0, frame.x, frame.y, frame.w, frame.h);
    }
    this.spear = scene.add.image(0, 0, SPEAR, 'gather').setName(SPEAR).setVisible(false);
    if (registerBossEffect(scene, HAGEL_WAVE_ART)) {
      this.shieldWave = scene.add.image(0, 0, HAGEL_WAVE_ART, 'shield-gather')
        .setName(HAGEL_WAVE_ART).setOrigin(0.08, 0.5).setVisible(false);
    }
    const frostTexture = scene.textures.get(FINAL_FROST);
    for (const [name, { x, y, w, h }] of Object.entries(finalFrostFrames)) {
      if (!frostTexture.has(name)) frostTexture.add(name, 0, x, y, w, h);
    }
    this.finalFrost = scene.add.image(FROST_CART.x, FROST_CART.y, FINAL_FROST, PRESSURE_FRAMES[0])
      .setName(FINAL_FROST).setVisible(false);
    this.setCart('intact');
  }

  setVisible(visible: boolean): void { this.wagon.setVisible(visible); }

  draw(now: number, view?: TrialView, crumbleAt?: number): void {
    this.used = 0;
    this.spear.setVisible(false);
    this.shieldWave?.setVisible(false);
    this.finalFrost.setVisible(false);
    if (view) this.drawEffects(view);
    for (let i = this.used; i < this.effects.length; i++) this.effects[i]!.setVisible(false);

    if (crumbleAt !== undefined) {
      const fade = Math.max(0, Math.min(1, (now - crumbleAt) / WAGON_FADE_MS));
      this.setCart('broken');
      this.wagon.setVisible(fade < 1).setAlpha(1 - fade);
      if (fade < 1) {
        this.finalFrost.setFrame(BREAK_FRAMES[Math.floor(fade * BREAK_FRAMES.length)]!)
          .setPosition(FROST_CART.x, FROST_CART.y - 65 - fade * 38).setDepth(FROST_CART.y + 2)
          .setDisplaySize(300 + fade * 180, 126 + fade * 45).setAlpha(1 - fade).setVisible(true);
      }
      return;
    }
    this.setCart(view?.failed ? 'broken' : view?.cartHits ? 'cracked' : 'intact');
    this.wagon.setAlpha(view?.failed ? .7 : 1);
    if (view?.final !== undefined) {
      const charge = Phaser.Math.Clamp(view.final, 0, 1);
      this.finalFrost.setFrame(PRESSURE_FRAMES[Math.min(PRESSURE_FRAMES.length - 1, Math.floor(charge * PRESSURE_FRAMES.length))]!)
        .setPosition(FROST_CART.x, FROST_CART.y).setDepth(-31)
        .setDisplaySize(300 + charge * 120, 110 + charge * 40).setAlpha(.44 + charge * .44).setVisible(true);
    }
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
    const ox = flip ? 1 - frame.originX : frame.originX;
    if (image.frame.name !== frame.name || image.originX !== ox || image.originY !== frame.originY) {
      image.setFrame(frame.name).setOrigin(ox, frame.originY);
    }
    if (image.x !== x || image.y !== y) image.setPosition(x, y);
    if (image.depth !== y + 2) image.setDepth(y + 2);
    if (image.scaleX !== scale || image.scaleY !== scale) image.setScale(scale);
    if (image.alpha !== alpha) image.setAlpha(alpha);
    if (image.flipX !== flip) image.setFlipX(flip);
    if (!image.visible) image.setVisible(true);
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
    } else if (cast?.skill === 'spikes') {
      this.drawFrostSpear(cast, elapsed);
    } else if (cast?.skill === 'shove' && (cast.travelled ?? 0) > 0) {
      const { x, y } = cast.line.dir;
      const after = cast.endAt === undefined ? 0 : now - (cast.endAt - HAGEL.shove.recoverMs);
      const alpha = Math.max(0, 1 - after / 350);
      if (alpha > 0) this.effect(3, cast.endAt !== undefined ? 2 : elapsed - HAGEL.shove.windupMs > 75 ? 1 : 0,
        hagel.x + x * 52, hagel.y + y * 52, .48, x < 0, alpha);
    }
    this.drawShieldWave(view);
  }

  private drawShieldWave({ cast, elapsed, hagel, wallWave, now }: TrialView): void {
    const art = this.shieldWave;
    if (!art) return;
    const release = wallWave ? (now - wallWave.at) / SHIELD_WAVE_MS : 1;
    if (wallWave && release >= 0 && release < 1) {
      const { origin, facing } = wallWave;
      const width = HAGEL.wall.waveRange * (0.98 + release * 0.15);
      art.setFrame(SHIELD_RELEASE_FRAMES[Math.floor(release * 4)]!).setPosition(origin.x, origin.y)
        .setDepth(origin.y + 2).setRotation(Math.atan2(facing.y, facing.x))
        .setDisplaySize(width, width * 0.94).setAlpha(1 - release ** 1.4).setVisible(true);
    } else if (cast?.skill === 'wall' && elapsed >= HAGEL.wall.holdMs * 0.55) {
      const t = Phaser.Math.Clamp((elapsed / HAGEL.wall.holdMs - 0.55) / 0.45, 0, 1);
      const { x, y } = cast.facing;
      const width = 68 + 86 * t;
      art.setFrame(t < 0.73 ? 'shield-gather' : 'shield-launch').setPosition(hagel.x + x * 40, hagel.y + y * 40)
        .setDepth(hagel.y + 2).setRotation(Math.atan2(y, x))
        .setScale(width / art.frame.width).setAlpha(0.26 + 0.64 * t).setVisible(true);
    }
  }

  /** 창끝을 기존 비행 경로에 붙인다. 패링은 공중에서, 수레 충돌은 지면에도 얼음이 남는다. */
  private drawFrostSpear(cast: Extract<NonNullable<TrialView['cast']>, { skill: 'spikes' }>, elapsed: number): void {
    const { from, dir, length } = cast.line;
    const { speed, holdMs } = HAGEL.spikes;
    const telegraphMs = cast.telegraphMs;
    const angle = Math.atan2(dir.y, dir.x);
    if (elapsed < telegraphMs) {
      const t = Phaser.Math.Clamp(elapsed / telegraphMs, 0, 1);
      const reach = 64 + 24 * t;
      const y = from.y + dir.y * reach;
      this.spearFrame(t < 0.48 ? 'gather' : 'formed', from.x + dir.x * reach, y - SPEAR_HEIGHT,
        y + 12, angle, 66 + 58 * t, 0.42 + 0.58 * t);
      return;
    }

    const flightMs = elapsed - telegraphMs;
    if (!cast.resolved) {
      const front = Math.min(length, speed * flightMs / 1000);
      const y = from.y + dir.y * front;
      this.spearFrame('flight', from.x + dir.x * front, y - SPEAR_HEIGHT, y + 12, angle, 168, 1);
      return;
    }

    const stop = cast.stop ?? length;
    const t = Phaser.Math.Clamp((flightMs - stop / speed * 1000) / holdMs, 0, 1);
    if (t >= 1) return;
    const x = from.x + dir.x * stop;
    const y = from.y + dir.y * stop;
    const parried = cast.resolved === 'hero';
    const frame = t < 0.44 ? (parried ? 'parry' : 'collision') : 'shards';
    this.spearFrame(frame, x + dir.x * t * 23, y - SPEAR_HEIGHT + 28 * t * t,
      y + 12, parried ? angle * 0.25 : 0, 115 + 92 * t, 1 - t * t);

    if (cast.resolved === 'cart') {
      // 이전 솟는 가시는 낮게 깔아 수레 밑의 착탄 잔해로 쓴다.
      const row = t < 0.18 ? 0 : t < 0.36 ? 1 : 2;
      this.effect(1, row, x, y, 0.30, dir.x < 0, 0.66 * (1 - t));
    }
  }

  private spearFrame(frame: keyof typeof spearFrames, x: number, y: number, depth: number,
    rotation: number, width: number, alpha: number): void {
    const { originX, originY, w } = spearFrames[frame];
    this.spear.setFrame(frame).setOrigin(originX, originY).setPosition(x, y).setDepth(depth)
      .setRotation(rotation).setScale(width / w).setAlpha(alpha).setVisible(true);
  }

  destroy(): void {
    this.wagon.destroy();
    this.spear.destroy();
    this.shieldWave?.destroy();
    this.finalFrost.destroy();
    for (const effect of this.effects) effect.destroy();
  }
}
