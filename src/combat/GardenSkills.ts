import Phaser from 'phaser';
import { DEPTH_LIGHTING, VIEW_HEIGHT } from '../config';
import type { Enemy } from './Enemy';
import { POND_PETAL_TEXTURE } from '../world/PondStage';
import waterEffectsUrl from '../assets/monsters/undying-gardener/water-effects.webp?url';
import { GARDENER, type Point } from './undyingGardener';

type Effect =
  | { kind: 'splash'; x: number; y: number; at: number; until: number }
  | { kind: 'pillar'; x: number; y: number; at: number; until: number }
  | { kind: 'drip'; x: number; y: number; at: number; until: number }
  | { kind: 'stream'; from: Point; to: Point; at: number; until: number }
  | { kind: 'petal'; from: Point; to: Point; at: number; until: number };

const MAX_EFFECTS = 24;
const WATER_TEXTURE = 'gardener-water-effects';
const WATER_FRAMES = {
  'pillar-rise': [110, 214, 290, 264],
  'pillar-peak': [572, 16, 384, 470],
  'pillar-break': [1084, 146, 384, 336],
  'rain-hit': [126, 770, 256, 156],
  'rain-spread': [554, 654, 412, 280],
  'rain-ripple': [1076, 710, 392, 222],
} as const;

export function preloadGardenWater(scene: Phaser.Scene): void {
  if (!scene.textures.exists(WATER_TEXTURE)) scene.load.image(WATER_TEXTURE, waterEffectsUrl);
}

/**
 * 시들지 않는 정원지기의 기술을 그린다 (combat/undyingGardener.ts, 게임 시계):
 * 물방울 비의 물빛 원과 떨어지는 물방울, 물기둥의 번지는 물빛과 솟구치는 기둥, 비 장막(화면을 흐리는 굵은 비와 얼굴의 꽃잎 빛),
 * 회복 시도 때 막힌 물길에서 떨어지는 진흙과 물풀, 쓰러질 때 우물 쪽으로 뻗는 마지막 물줄기와 시드는 꽃잎.
 * 그리기만 한다. 맞았는지는 Enemy가 정하고 씬(onBossHazard)이 처리한다.
 */
export class GardenSkills {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly veil: Phaser.GameObjects.Graphics;
  private effects: Effect[] = [];
  private petal?: Phaser.GameObjects.Image;
  private readonly waterSprites: Phaser.GameObjects.Image[] = [];
  private activeWaterSprites = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-43);
    this.air = scene.add.graphics().setDepth(8800);
    this.veil = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING + 2);
    const texture = scene.textures.get(WATER_TEXTURE);
    for (const [name, [x, y, w, h]] of Object.entries(WATER_FRAMES)) {
      if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
    }
  }

  private push(effect: Effect): void {
    if (this.effects.length >= MAX_EFFECTS) this.effects.shift();
    this.effects.push(effect);
  }

  /** 물방울이 떨어져 튄다 */
  splash(drops: readonly Point[], now: number): void {
    for (const d of drops) this.push({ kind: 'splash', x: d.x, y: d.y, at: now, until: now + 380 });
  }

  /** 물기둥이 솟구친다 */
  pillar(center: Point, now: number): void {
    this.push({ kind: 'pillar', x: center.x, y: center.y, at: now, until: now + 520 });
  }

  /** 회복 시도: 막아 둔 물길 어귀마다 물 대신 진흙과 물풀이 몇 가닥 흘러내린다 */
  failedHeal(mouths: readonly Point[], now: number): void {
    for (const m of mouths) this.push({ kind: 'drip', x: m.x, y: m.y, at: now, until: now + GARDENER.heal.channelMs });
  }

  /** 쓰러질 때: 마지막 물줄기를 우물 쪽으로 뻗다가 흩어지고, 얼굴의 꽃잎이 시들며 우물가로 떨어진다 */
  collapse(body: Point, height: number, well: Point, flower: Point, now: number): void {
    this.push({ kind: 'stream', from: { x: body.x, y: body.y - height * 0.45 }, to: well, at: now, until: now + 900 });
    this.push({ kind: 'petal', from: { x: body.x, y: body.y - height * 0.82 }, to: { x: flower.x + 34, y: flower.y + 6 }, at: now + 300, until: now + 2100 });
  }

  update(now: number, gardener: Enemy | undefined): void {
    const ground = this.ground.clear();
    const air = this.air.clear();
    this.veil.clear();
    this.activeWaterSprites = 0;
    this.petal?.setVisible(false);
    const cast = gardener?.character.alive ? gardener.gardenCast : undefined;
    if (cast && gardener) this.drawCast(cast, gardener, now, ground, air);
    if (gardener?.character.alive && now < gardener.downpourUntil) this.drawDownpour(gardener, now, air);
    this.effects = this.effects.filter(e => now < e.until);
    for (const e of this.effects) this.drawEffect(e, now, ground, air);
    for (let i = this.activeWaterSprites; i < this.waterSprites.length; i++) this.waterSprites[i]?.setVisible(false);
    (this.scene.children.getByName(POND_PETAL_TEXTURE) as Phaser.GameObjects.Image | undefined)?.setAlpha(
      this.effects.some(e => e.kind === 'petal') ? 0 : 1,
    );
  }

  private drawCast(cast: NonNullable<Enemy['gardenCast']>, gardener: Enemy, now: number,
    ground: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics): void {
    const c = gardener.character;
    const elapsed = now - cast.at;
    if (cast.skill === 'rain') {
      const R = GARDENER.rain;
      if (cast.step === 'cast') {
        // 연못 물을 하늘로 쏘아 올린다.
        const t = Math.min(1, elapsed / R.castMs);
        air.lineStyle(5, 0xbfeaff, 0.7);
        for (let i = -1; i <= 1; i++) air.lineBetween(c.x + i * 22, c.y - 120, c.x + i * 30, c.y - 120 - 260 * t);
        return;
      }
      if (cast.step !== 'telegraph' || !cast.drops) return;
      const t = Math.min(1, elapsed / R.telegraphMs);
      for (const d of cast.drops) {
        ground.fillStyle(0x3f9fd0, 0.14 + 0.2 * t).fillEllipse(d.x, d.y, R.rx * 2, R.ry * 2);
        ground.fillStyle(0x9fe2ff, 0.28).fillEllipse(d.x, d.y, R.rx * 2 * t, R.ry * 2 * t);
        ground.lineStyle(3, 0xe0f7ff, 0.75).strokeEllipse(d.x, d.y, R.rx * 2, R.ry * 2);
        // 마지막 순간에 물방울이 떨어진다.
        const fall = (elapsed - (R.telegraphMs - 260)) / 260;
        if (fall > 0) {
          const y = d.y - 420 * (1 - Math.min(1, fall));
          air.fillStyle(0xd8f4ff, 0.95).fillEllipse(d.x, y - 12, 14, 26);
        }
      }
      return;
    }
    if (cast.skill === 'pillar' && cast.step === 'telegraph' && cast.center) {
      const P = GARDENER.pillar;
      const t = Math.min(1, elapsed / P.telegraphMs);
      const { x, y } = cast.center;
      ground.fillStyle(0x2f86c0, 0.16 + 0.24 * t).fillEllipse(x, y, P.rx * 2, P.ry * 2);
      ground.fillStyle(0xa6e6ff, 0.3).fillEllipse(x, y, P.rx * 2 * t, P.ry * 2 * t);
      ground.lineStyle(4, 0xffffff, 0.55 + 0.35 * Math.sin(now / 60)).strokeEllipse(x, y, P.rx * 2, P.ry * 2);
      // 물이 땅 밑에서 밀려오는 줄 (몸 → 범위)
      ground.lineStyle(6, 0x7fd0f0, 0.45).lineBetween(c.x, c.y, x, y);
      return;
    }
    if (cast.skill === 'downpour' && cast.step === 'cast') {
      const t = Math.min(1, elapsed / GARDENER.downpour.castMs);
      air.fillStyle(0x6fb6d8, 0.25 * t).fillEllipse(c.x, c.y - 330, 360 * t, 90 * t);
      return;
    }
    if (cast.skill === 'heal' && cast.step === 'channel') {
      // 연못 물을 부르는 손짓: 발밑의 물이 모였다가 흩어진다(체력은 차지 않는다).
      const pulse = (elapsed % 700) / 700;
      ground.lineStyle(3, 0x8fd0c8, 0.6 * (1 - pulse)).strokeEllipse(c.x, c.y, 160 + 140 * pulse, 60 + 50 * pulse);
    }
  }

  /** 비 장막: 굵은 비가 화면을 흐리고, 몸이 흐려진 정원지기의 얼굴 물방울 속 꽃잎만 빛난다 */
  private drawDownpour(gardener: Enemy, now: number, air: Phaser.GameObjects.Graphics): void {
    const left = gardener.downpourUntil - now;
    const fadeIn = Math.min(1, (GARDENER.downpour.durationMs - left) / 500);
    const fadeOut = Math.min(1, left / 600);
    const a = Math.min(fadeIn, fadeOut);
    const width = this.scene.scale.gameSize.width;
    const v = this.veil;
    v.fillStyle(0x1c3448, 0.34 * a).fillRect(0, 0, width, VIEW_HEIGHT);
    v.lineStyle(2, 0xcfe9f6, 0.45 * a);
    // 비 줄기: 정해진 자리를 시간에 따라 아래로 흘려보낸다(매 프레임 새로 만들지 않는다).
    for (let i = 0; i < 70; i++) {
      const x = (i * 137.5 + (now * 0.12)) % (width + 80) - 40;
      const y = (i * 61.3 + now * 1.3) % (VIEW_HEIGHT + 120) - 60;
      v.lineBetween(x, y, x - 10, y + 34);
    }
    const c = gardener.character;
    const headY = c.y - (gardener.stats.height ?? 290) * 0.82;
    const glow = 0.75 + 0.25 * Math.sin(now / 160);
    air.fillStyle(0xffffff, 0.18 * a * glow).fillCircle(c.x, headY, 36);
    air.fillStyle(0xffffff, 0.5 * a * glow).fillCircle(c.x, headY, 16);
    air.fillStyle(0xfffdf2, 0.95 * a).fillEllipse(c.x, headY, 14, 8);
  }

  private drawEffect(e: Effect, now: number, ground: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics): void {
    const t = Math.max(0, Math.min(1, (now - e.at) / (e.until - e.at)));
    if (now < e.at) return;
    switch (e.kind) {
      case 'splash': {
        const frame = t < .26 ? 'rain-hit' : t < .58 ? 'rain-spread' : 'rain-ripple';
        this.showWater(frame, e.x, e.y + GARDENER.rain.ry * .55, GARDENER.rain.rx * (1.1 + t), 1 - t * t);
        return;
      }
      case 'pillar': {
        const frame = t < .22 ? 'pillar-rise' : t < .62 ? 'pillar-peak' : 'pillar-break';
        const fade = 1 - Math.max(0, (t - .62) / .38);
        this.showWater(frame, e.x, e.y + GARDENER.pillar.ry * .55, GARDENER.pillar.rx * (t < .22 ? 1.2 : 2), fade);
        return;
      }
      case 'drip': {
        // 물길 어귀에서 진흙 덩이와 물풀 가닥이 몇 번 떨어진다.
        for (let i = 0; i < 3; i++) {
          const phase = ((now - e.at) / 650 + i / 3) % 1;
          const x = e.x + (i - 1) * 22;
          ground.fillStyle(0x6a5232, 0.85 * (1 - phase)).fillEllipse(x, e.y + phase * 26, 14, 10);
          ground.lineStyle(2, 0x4f7a3a, 0.8 * (1 - phase)).lineBetween(x + 6, e.y - 10 + phase * 20, x + 10, e.y + 12 + phase * 26);
        }
        return;
      }
      case 'stream': {
        // 물줄기가 우물 쪽으로 뻗다가(앞 절반) 흩어진다(뒤 절반).
        const reach = Math.min(1, t * 2);
        const scatter = Math.max(0, t * 2 - 1);
        const ex = e.from.x + (e.to.x - e.from.x) * reach, ey = e.from.y + (e.to.y - e.from.y) * reach - Math.sin(Math.PI * reach) * 60;
        air.lineStyle(10 * (1 - scatter), 0x8fd8f0, 0.8 * (1 - scatter)).lineBetween(e.from.x, e.from.y, ex, ey);
        for (let i = 0; i < 6; i++) {
          const k = i / 6;
          air.fillStyle(0xd8f4ff, 0.9 * (1 - scatter)).fillCircle(e.from.x + (ex - e.from.x) * k + Math.cos(i * 2.1) * 30 * scatter,
            e.from.y + (ey - e.from.y) * k + Math.sin(i * 1.7) * 24 * scatter + 40 * scatter, 4);
        }
        return;
      }
      case 'petal': {
        // 꽃잎이 흔들리며 내려앉는다. 내려앉을수록 흰빛이 바랜다(이제야 시든다).
        const x = e.from.x + (e.to.x - e.from.x) * t + Math.sin(t * Math.PI * 4) * 26 * (1 - t);
        const y = e.from.y + (e.to.y - e.from.y) * t;
        if (!this.scene.textures.exists(POND_PETAL_TEXTURE)) return;
        this.petal ??= this.scene.add.image(x, y, POND_PETAL_TEXTURE).setScale(18 / 128).setDepth(8800).setName('gardener-falling-petal');
        this.petal.setPosition(x, y).setRotation(Math.sin(t * Math.PI * 4) * .7 * (1 - t)).setVisible(true);
        return;
      }
    }
  }

  private showWater(frame: keyof typeof WATER_FRAMES, x: number, y: number, width: number, alpha: number): void {
    const index = this.activeWaterSprites++;
    const image = this.waterSprites[index] ??= this.scene.add.image(x, y, WATER_TEXTURE, frame)
      .setOrigin(.5, .97).setDepth(8800).setName('gardener-water-impact');
    image.setFrame(frame).setPosition(x, y).setScale(width / image.frame.width).setAlpha(alpha).setVisible(true);
  }

  clear(): void {
    this.effects = [];
    for (const sprite of this.waterSprites) sprite.setVisible(false);
    this.petal?.setVisible(false);
    this.ground.clear();
    this.air.clear();
    this.veil.clear();
  }

  destroy(): void {
    this.ground.destroy();
    this.air.destroy();
    this.veil.destroy();
    this.petal?.destroy();
    for (const sprite of this.waterSprites) sprite.destroy();
  }
}
