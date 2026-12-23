import Phaser from 'phaser';
import { GARDEN_CURRENT_ART, GARDEN_DETAILS_ART, GARDEN_FOCUS_ART, GARDEN_RAIN_ART, preloadGardenCurrent, registerBossEffect } from './bossEffectArt';
import { DEPTH_LIGHTING, VIEW_HEIGHT } from '../config';
import type { GardenCast } from './bosses/UndyingGardenerSkills';
import type { Enemy } from './Enemy';
import { POND_PETAL_TEXTURE } from '../world/PondStage';
import waterEffectsUrl from '../assets/monsters/undying-gardener/water-effects.webp?url';
import { GARDENER, type Point } from './undyingGardener';

type Effect =
  | { kind: 'splash'; x: number; y: number; at: number; until: number }
  | { kind: 'whip-impact'; x: number; groundY: number; dx: number; at: number; until: number }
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

const PETAL_FRAMES = ['petal-dim', 'petal-glow', 'petal-drift'] as const;
const RIPPLE_FRAMES = ['ripple-gather', 'ripple-open', 'ripple-fade'] as const;
const FALL_FRAMES = ['drop-gather', 'drop-fall', 'drop-trail'] as const;
const MUD_FRAMES = ['mud-clump', 'mud-drip', 'mud-release'] as const;
type DetailFrame = typeof FALL_FRAMES[number] | typeof MUD_FRAMES[number];

export function preloadGardenWater(scene: Phaser.Scene): void {
  if (!scene.textures.exists(WATER_TEXTURE)) scene.load.image(WATER_TEXTURE, waterEffectsUrl);
  preloadGardenCurrent(scene);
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
  private readonly current?: Phaser.GameObjects.Image;
  private readonly rain?: Phaser.GameObjects.TileSprite;
  private readonly waterSprites: Phaser.GameObjects.Image[] = [];
  private activeWaterSprites = 0;
  private readonly focus?: Phaser.GameObjects.Image;
  private readonly channelRipple?: Phaser.GameObjects.Image;
  private readonly hasDetails: boolean;
  private readonly details: Phaser.GameObjects.Image[] = [];
  private activeDetails = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-43);
    this.air = scene.add.graphics().setDepth(8800);
    this.veil = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING + 2);
    if (registerBossEffect(scene, GARDEN_CURRENT_ART)) {
      this.current = scene.add.image(0, 0, GARDEN_CURRENT_ART, 'cast-gather')
        .setDepth(8799).setName('gardener-current-art').setVisible(false);
    }
    if (scene.textures.exists(GARDEN_RAIN_ART)) {
      this.rain = scene.add.tileSprite(0, 0, scene.scale.gameSize.width, VIEW_HEIGHT, GARDEN_RAIN_ART)
        .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_LIGHTING + 3).setName('gardener-rain-art').setVisible(false);
    }
    if (registerBossEffect(scene, GARDEN_FOCUS_ART)) {
      this.focus = scene.add.image(0, 0, GARDEN_FOCUS_ART, PETAL_FRAMES[0])
        .setDepth(8801).setName('gardener-rain-petal').setVisible(false);
      this.channelRipple = scene.add.image(0, 0, GARDEN_FOCUS_ART, RIPPLE_FRAMES[0])
        .setDepth(-42).setName('gardener-channel-ripple').setVisible(false);
    }
    this.hasDetails = registerBossEffect(scene, GARDEN_DETAILS_ART);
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

  /** 채찍을 맞은 자리에 물보라가 터진 뒤 흘러내린다. */
  whipImpact(x: number, groundY: number, dx: number, now: number): void {
    this.push({ kind: 'whip-impact', x, groundY, dx, at: now, until: now + 270 });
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
    this.activeDetails = 0;
    this.hideTransientArt();
    const skills = gardener?.character.alive ? gardener.skillsOf('undying-gardener') : undefined;
    const cast = skills?.casting;
    if (cast && gardener) this.drawCast(cast, gardener, now, ground, air);
    if (gardener && skills && now < skills.downpourUntil) this.drawDownpour(gardener, skills.downpourUntil - now, now, air);
    this.effects = this.effects.filter(e => now < e.until);
    for (const e of this.effects) this.drawEffect(e, now, ground);
    for (let i = this.activeWaterSprites; i < this.waterSprites.length; i++) this.waterSprites[i]?.setVisible(false);
    for (let i = this.activeDetails; i < this.details.length; i++) this.details[i]!.setVisible(false);
    (this.scene.children.getByName(POND_PETAL_TEXTURE) as Phaser.GameObjects.Image | undefined)?.setAlpha(
      this.effects.some(e => e.kind === 'petal') ? 0 : 1,
    );
  }

  private drawCast(cast: Readonly<GardenCast>, gardener: Enemy, now: number,
    ground: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics): void {
    const c = gardener.character;
    const elapsed = now - cast.at;
    if (cast.skill === 'rain') {
      const R = GARDENER.rain;
      if (cast.step === 'cast') {
        const t = Math.min(1, elapsed / R.castMs);
        this.drawWaterCast(c.x, c.y - 108, t);
        return;
      }
      if (cast.step !== 'telegraph' || !cast.drops) return;
      for (let i = 0; i < cast.drops.length; i++) {
        const d = cast.drops[i]!;
        const local = elapsed - i * R.staggerMs;
        if (local < 0 || local >= R.telegraphMs) continue;
        const t = Math.min(1, local / R.telegraphMs);
        ground.fillStyle(0x3f9fd0, 0.14 + 0.22 * t).fillEllipse(d.x, d.y, R.rx * 2, R.ry * 2);
        ground.fillStyle(0x9fe2ff, 0.3).fillEllipse(d.x, d.y, R.rx * 2 * t, R.ry * 2 * t);
        ground.lineStyle(3, 0xe0f7ff, 0.78).strokeEllipse(d.x, d.y, R.rx * 2, R.ry * 2);
        // 마지막 순간에 물방울이 떨어진다.
        const fall = (local - (R.telegraphMs - 240)) / 240;
        if (fall > 0) {
          const progress = Math.min(1, fall);
          const y = d.y - 420 * (1 - progress);
          if (this.hasDetails) {
            const frame = FALL_FRAMES[Math.min(2, Math.floor(progress * 3))]!;
            this.showDetail(frame, d.x, y, 25 + 47 * progress, 0.95, 8801);
          } else {
            air.fillStyle(0xd8f4ff, 0.95).fillEllipse(d.x, y - 12, 14, 26);
          }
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
      this.drawWaterCast(c.x, c.y - 96, t);
      return;
    }
    if (cast.skill === 'heal' && cast.step === 'channel') {
      // 연못 물을 부르는 손짓: 발밑의 물이 모였다가 흩어진다(체력은 차지 않는다).
      const pulse = (elapsed % 700) / 700;
      const width = 160 + 140 * pulse;
      if (this.channelRipple) {
        this.channelRipple.setFrame(RIPPLE_FRAMES[Math.floor(pulse * RIPPLE_FRAMES.length)]!)
          .setPosition(c.x, c.y).setDisplaySize(width, width * .38)
          .setAlpha(.78 * (1 - pulse)).setVisible(true);
      } else ground.lineStyle(3, 0x8fd0c8, 0.6 * (1 - pulse)).strokeEllipse(c.x, c.y, width, 60 + 50 * pulse);
    }
  }

  /** 비 장막: 굵은 비가 화면을 흐리고, 몸이 흐려진 정원지기의 얼굴 물방울 속 꽃잎만 빛난다 */
  private drawDownpour(gardener: Enemy, left: number, now: number, air: Phaser.GameObjects.Graphics): void {
    const fadeIn = Math.min(1, (GARDENER.downpour.durationMs - left) / 500);
    const fadeOut = Math.min(1, left / 600);
    const a = Math.min(fadeIn, fadeOut);
    const width = this.scene.scale.gameSize.width;
    const v = this.veil;
    v.fillStyle(0x1c3448, 0.34 * a).fillRect(0, 0, width, VIEW_HEIGHT);
    if (this.rain) {
      if (this.rain.width !== width) this.rain.setSize(width, VIEW_HEIGHT);
      this.rain.tilePositionX = now * 0.22;
      this.rain.tilePositionY = -now * 0.96;
      this.rain.setAlpha(0.74 * a).setVisible(true);
    }
    const c = gardener.character;
    const headY = c.y - (gardener.stats.height ?? 290) * 0.82;
    const glow = 0.75 + 0.25 * Math.sin(now / 160);
    if (this.focus) {
      const phase = Math.floor(now / 180) % 4;
      this.focus.setFrame(PETAL_FRAMES[phase === 3 ? 1 : phase]!).setPosition(c.x, headY)
        .setScale(58 / this.focus.frame.width).setAlpha(a * glow).setVisible(true);
    } else {
      air.fillStyle(0xffffff, 0.18 * a * glow).fillCircle(c.x, headY, 36);
      air.fillStyle(0xffffff, 0.5 * a * glow).fillCircle(c.x, headY, 16);
      air.fillStyle(0xfffdf2, 0.95 * a).fillEllipse(c.x, headY, 14, 8);
    }
  }

  private drawEffect(e: Effect, now: number, ground: Phaser.GameObjects.Graphics): void {
    const t = Math.max(0, Math.min(1, (now - e.at) / (e.until - e.at)));
    if (now < e.at) return;
    switch (e.kind) {
      case 'splash': {
        const frame = t < .26 ? 'rain-hit' : t < .58 ? 'rain-spread' : 'rain-ripple';
        this.showWater(frame, e.x, e.y + GARDENER.rain.ry * .55, GARDENER.rain.rx * (1.1 + t), 1 - t * t);
        return;
      }
      case 'whip-impact': {
        const frame = t < 0.23 ? 'rain-hit' : t < 0.66 ? 'rain-spread' : 'rain-ripple';
        const height = 51 * (1 - t) ** 1.35;
        this.showWater(frame, e.x + e.dx * (8 + 25 * t), e.groundY - height,
          92 + 60 * t, 0.88 * (1 - t * t), e.dx < 0);
        return;
      }
      case 'pillar': {
        const frame = t < .22 ? 'pillar-rise' : t < .62 ? 'pillar-peak' : 'pillar-break';
        const fade = 1 - Math.max(0, (t - .62) / .38);
        this.showWater(frame, e.x, e.y + GARDENER.pillar.ry * .55, GARDENER.pillar.rx * (t < .22 ? 1.2 : 2), fade);
        return;
      }
      case 'drip': {
        if (this.hasDetails) {
          const phase = ((now - e.at) % 650) / 650;
          const frame = MUD_FRAMES[Math.floor(phase * 3)]!;
          this.showDetail(frame, e.x, e.y + 28 * phase, 33 + 24 * phase,
            (1 - 0.7 * phase ** 2) * Math.min(1, (1 - t) * 5), e.y + 1, 0.10);
          return;
        }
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
        const art = this.current;
        if (!art) return;
        const reach = Math.min(1, t * 2.6);
        const dx = (e.to.x - e.from.x) * reach;
        const dy = (e.to.y - e.from.y) * reach;
        const width = Math.hypot(dx, dy);
        if (width < 1) return;
        art.setFrame(t < 0.26 ? 'stream-gather' : t < 0.65 ? 'stream-peak' : 'stream-break')
          .setOrigin(0, 0.5).setPosition(e.from.x, e.from.y).setRotation(Math.atan2(dy, dx))
          .setDisplaySize(width, 26 + 44 * Math.sin(Math.PI * t)).setAlpha(Math.min(1, (1 - t) * 2.5)).setVisible(true);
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

  private drawWaterCast(x: number, y: number, t: number): void {
    const art = this.current;
    if (!art) return;
    const height = 74 + 225 * (1 - (1 - t) ** 2);
    art.setFrame(t < 0.3 ? 'cast-gather' : t < 0.76 ? 'cast-peak' : 'cast-break')
      .setRotation(0).setOrigin(0.5, 0.98).setPosition(x, y)
      .setDisplaySize(height * art.frame.width / art.frame.height, height).setAlpha(0.65 + t * 0.3).setVisible(true);
  }

  private hideTransientArt(): void {
    this.petal?.setVisible(false);
    this.current?.setVisible(false);
    this.rain?.setVisible(false);
    this.focus?.setVisible(false);
    this.channelRipple?.setVisible(false);
  }

  private showWater(frame: keyof typeof WATER_FRAMES, x: number, y: number, width: number, alpha: number, flip = false): void {
    const index = this.activeWaterSprites++;
    const image = this.waterSprites[index] ??= this.scene.add.image(x, y, WATER_TEXTURE, frame)
      .setOrigin(.5, .97).setDepth(8800).setName('gardener-water-impact');
    image.setFrame(frame).setPosition(x, y).setScale(width / image.frame.width).setFlipX(flip).setAlpha(alpha).setVisible(true);
  }

  private showDetail(frame: DetailFrame, x: number, y: number, height: number, alpha: number, depth: number, originY = 0.97): void {
    const index = this.activeDetails++;
    const image = this.details[index] ??= this.scene.add.image(0, 0, GARDEN_DETAILS_ART).setName('gardener-detail');
    image.setFrame(frame).setPosition(x, y).setOrigin(0.5, originY).setDepth(depth)
      .setScale(height / image.frame.height).setAlpha(alpha).setVisible(true);
  }

  clear(): void {
    this.effects = [];
    for (const sprite of this.waterSprites) sprite.setVisible(false);
    for (const image of this.details) image.setVisible(false);
    this.hideTransientArt();
    this.ground.clear();
    this.air.clear();
    this.veil.clear();
  }

  destroy(): void {
    this.ground.destroy();
    this.air.destroy();
    this.veil.destroy();
    this.petal?.destroy();
    this.current?.destroy();
    this.rain?.destroy();
    this.focus?.destroy();
    this.channelRipple?.destroy();
    for (const sprite of this.waterSprites) sprite.destroy();
    for (const image of this.details) image.destroy();
  }
}
