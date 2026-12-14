import Phaser from 'phaser';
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
const SPEAR_HEIGHT = 58;
type CartState = 'intact' | 'cracked' | 'broken';

export function preloadHagelTrialArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(WAGON)) scene.load.image(WAGON, wagonUrl);
  if (!scene.textures.exists(EFFECTS)) scene.load.image(EFFECTS, effectsUrl);
}

export class HagelTrialArt {
  private readonly wagon: Phaser.GameObjects.Image;
  private readonly effects: Phaser.GameObjects.Image[] = [];
  private readonly spear: Phaser.GameObjects.Graphics;
  private used = 0;
  private state?: CartState;

  constructor(private readonly scene: Phaser.Scene) {
    for (const [key, atlas] of [[WAGON, wagonAtlas], [EFFECTS, effectsAtlas]] as const) {
      const texture = scene.textures.get(key);
      for (const f of atlas.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
    this.wagon = scene.add.image(FROST_CART.x, FROST_CART.y, WAGON, 'intact')
      .setName('blizzard-frost-cart').setDepth(FROST_CART.y).setScale(FROST_CART.width / WAGON_ART_WIDTH);
    this.spear = scene.add.graphics().setName('hagel-frost-spear').setVisible(false);
    this.setCart('intact');
  }

  setVisible(visible: boolean): void { this.wagon.setVisible(visible); }

  draw(now: number, view?: TrialView, crumbleAt?: number): number | undefined {
    this.used = 0;
    this.spear.clear().setVisible(false);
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
    } else if (cast?.skill === 'spikes') {
      this.drawFrostSpear(cast, elapsed, now);
    } else if (cast?.skill === 'shove' && (cast.travelled ?? 0) > 0) {
      const { x, y } = cast.line.dir;
      const after = cast.endAt === undefined ? 0 : now - (cast.endAt - HAGEL.shove.recoverMs);
      const alpha = Math.max(0, 1 - after / 350);
      if (alpha > 0) this.effect(3, cast.endAt !== undefined ? 2 : elapsed - HAGEL.shove.windupMs > 75 ? 1 : 0,
        hagel.x + x * 52, hagel.y + y * 52, .48, x < 0, alpha);
    }
  }

  /**
   * 패링 가능한 공중 투척 「서리 창」:
   *  - 예고 중: 하겔 방패 앞 공중에서 서리 창이 응축되며 흰-황금 테두리로 반짝인다.
   *  - 비행 중: 가슴 높이(y - 58)로 날아가는 거대한 결정 얼음 창 + 바람 꼬리 + 서리 파편.
   *  - 패링 파쇄 / 수레 충돌 뒤: 부딪힌 자리에서 얼음 조각이 사방으로 흩어진다.
   */
  private drawFrostSpear(cast: Extract<NonNullable<TrialView['cast']>, { skill: 'spikes' }>, elapsed: number, now: number): void {
    const g = this.spear.clear().setVisible(true);
    const { from, dir, length } = cast.line;
    const px = -dir.y;
    const py = dir.x;
    const s = HAGEL.spikes;

    if (elapsed < s.telegraphMs) {
      const t = Math.max(0, Math.min(1, elapsed / s.telegraphMs));
      const scale = 0.42 + 0.62 * t;
      const gx = from.x + dir.x * 64;
      const gy = from.y + dir.y * 64;
      const cy = gy - SPEAR_HEIGHT;
      g.setDepth(gy + 12);
      // 응축되는 얼음 창 외곽 후광
      g.fillStyle(0x6ad4ff, 0.22 + 0.24 * t).fillCircle(gx, cy, 24 * scale);
      if (t > 0.55) {
        const ringT = (t - 0.55) / 0.45;
        g.lineStyle(3, 0xfff0b0, 0.85 * (1 - ringT * 0.3)).strokeCircle(gx, cy, 42 * (1 - ringT * 0.58));
      }
      this.paintSpearShape(g, gx + dir.x * 26 * scale, cy + dir.y * 26 * scale, dir.x, dir.y, px, py, scale, 0.72 + 0.28 * t);
      return;
    }

    const flightMs = elapsed - s.telegraphMs;
    const rawFront = s.speed * flightMs / 1000;
    if (cast.resolved) {
      const stopDist = cast.stop ?? length;
      const hitAtMs = stopDist / s.speed * 1000;
      const shatterT = Math.max(0, Math.min(1, (flightMs - hitAtMs) / s.holdMs));
      const hx = from.x + dir.x * stopDist;
      const hy = from.y + dir.y * stopDist;
      const cy = hy - SPEAR_HEIGHT;
      const fade = 1 - shatterT;
      g.setDepth(hy + 12);
      // 패링으로 쳐냈을 때는 금청빛 파쇄 고리와 얼음 파편이 사방으로 튄다.
      const parried = cast.resolved === 'hero';
      g.lineStyle(4 * fade, parried ? 0xffe88c : 0x8ce4ff, 0.9 * fade).strokeCircle(hx, cy, 18 + shatterT * (parried ? 68 : 48));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + (parried ? 0.35 : 0.1);
        const dist = (14 + (i % 3) * 14) + shatterT * (parried ? 86 : 62);
        const sx = hx + Math.cos(a) * dist;
        const sy = cy + Math.sin(a) * dist * 0.65 + shatterT * shatterT * 28;
        const r = (6 + (i % 2) * 3) * fade;
        g.fillStyle(i % 2 === 0 ? 0xe8fbff : 0x62caff, 0.92 * fade).fillPoints([
          new Phaser.Math.Vector2(sx, sy - r),
          new Phaser.Math.Vector2(sx + r * 0.65, sy),
          new Phaser.Math.Vector2(sx, sy + r),
          new Phaser.Math.Vector2(sx - r * 0.65, sy),
        ], true);
      }
      return;
    }

    const front = Math.min(length, rawFront);
    const gx = from.x + dir.x * front;
    const gy = from.y + dir.y * front;
    const tipY = gy - SPEAR_HEIGHT;
    g.setDepth(gy + 12);

    // 비행 바람 꼬리 + 서리 파편
    const tailLen = Math.min(front, 165);
    const tailX = gx - dir.x * tailLen;
    const tailY = tipY - dir.y * tailLen;
    g.lineStyle(18, 0x3da8f5, 0.22).lineBetween(tailX, tailY, gx - dir.x * 16, tipY - dir.y * 16);
    g.lineStyle(7, 0xbef2ff, 0.56).lineBetween(tailX + dir.x * 30, tailY + dir.y * 30, gx - dir.x * 10, tipY - dir.y * 10);
    for (let i = 0; i < 4; i++) {
      const lag = 38 + i * 28;
      if (lag > front) continue;
      const sway = Math.sin(now / 60 + i * 1.9) * 11;
      const fx = gx - dir.x * lag + px * sway;
      const fy = tipY - dir.y * lag + py * sway * 0.6;
      g.fillStyle(i % 2 === 0 ? 0xffffff : 0x8ee6ff, 0.78 - i * 0.14).fillCircle(fx, fy, 4 - i * 0.5);
    }
    this.paintSpearShape(g, gx, tipY, dir.x, dir.y, px, py, 1.08, 1);
  }

  private paintSpearShape(
    g: Phaser.GameObjects.Graphics,
    tipX: number,
    tipY: number,
    dx: number,
    dy: number,
    px: number,
    py: number,
    scale: number,
    alpha: number,
  ): void {
    const len = 112 * scale;
    const mid = 34 * scale;
    const halfW = 16 * scale;
    const backX = tipX - dx * len;
    const backY = tipY - dy * len;
    const shX = tipX - dx * mid;
    const shY = tipY - dy * mid;
    // 외곽 푸른 광채
    g.fillStyle(0x46b8ff, 0.34 * alpha).fillPoints([
      new Phaser.Math.Vector2(tipX + dx * 10 * scale, tipY + dy * 10 * scale),
      new Phaser.Math.Vector2(shX + px * halfW * 1.4, shY + py * halfW * 1.4),
      new Phaser.Math.Vector2(backX - dx * 10 * scale, backY - dy * 10 * scale),
      new Phaser.Math.Vector2(shX - px * halfW * 1.4, shY - py * halfW * 1.4),
    ], true);
    // 본체 윗면(밝은 빙청) + 아랫면(깊은 사파이어)
    g.fillStyle(0xbef4ff, 0.96 * alpha).fillPoints([
      new Phaser.Math.Vector2(tipX, tipY),
      new Phaser.Math.Vector2(shX + px * halfW, shY + py * halfW),
      new Phaser.Math.Vector2(backX, backY),
    ], true);
    g.fillStyle(0x3b9ae8, 0.94 * alpha).fillPoints([
      new Phaser.Math.Vector2(tipX, tipY),
      new Phaser.Math.Vector2(shX - px * halfW, shY - py * halfW),
      new Phaser.Math.Vector2(backX, backY),
    ], true);
    // 날카로운 백색 중앙 능선과 창끝 섬광
    g.lineStyle(3 * scale, 0xffffff, 0.98 * alpha).lineBetween(backX + dx * 16 * scale, backY + dy * 16 * scale, tipX, tipY);
    g.fillStyle(0xffffff, 0.95 * alpha).fillCircle(tipX - dx * 4 * scale, tipY - dy * 4 * scale, 4.5 * scale);
  }

  destroy(): void {
    this.wagon.destroy();
    this.spear.destroy();
    for (const effect of this.effects) effect.destroy();
  }
}
