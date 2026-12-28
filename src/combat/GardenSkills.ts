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
 * 앞마당에 고인 물과 일렁임, 진짜 물에 뜬 흰 꽃잎, 가짜 물에서 솟구치는 기둥, 채찍이 뻗을 줄, 물방울 비의 물빛 원과 떨어지는 물방울, 비 장막(화면을 흐리는 굵은 비와 얼굴의 꽃잎 빛),
 * 회복 시도 때 막힌 물길에서 떨어지는 진흙과 물풀, 쓰러질 때 우물 쪽으로 뻗는 마지막 물줄기와 시드는 꽃잎.
 * 그리기만 한다. 맞았는지는 Enemy가 정하고 씬(onBossHazard)이 처리한다.
 */
export class GardenSkills {
  private readonly staticPools: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly veil: Phaser.GameObjects.Rectangle;
  private effects: Effect[] = [];
  private petal?: Phaser.GameObjects.Image;
  private pondPetal?: Phaser.GameObjects.Image;
  private pondPetalLookedUp = false;
  private poolsKey = '';
  private groundDirty = false;
  private airDirty = false;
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
    this.staticPools = scene.add.graphics().setDepth(-43.5);
    this.ground = scene.add.graphics().setDepth(-43);
    this.air = scene.add.graphics().setDepth(8800);
    this.veil = scene.add.rectangle(0, 0, scene.scale.gameSize.width, VIEW_HEIGHT, 0x1c3448, 0.34)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_LIGHTING + 2).setVisible(false);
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

  /** 가짜 물마다 물기둥이 솟구친다 */
  spouts(centers: readonly Point[], now: number): void {
    for (const { x, y } of centers) this.push({ kind: 'pillar', x, y, at: now, until: now + 520 });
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
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    if (this.veil.visible) this.veil.setVisible(false);
    this.activeWaterSprites = 0;
    this.activeDetails = 0;
    this.hideTransientArt();
    const skills = gardener?.character.alive ? gardener.skillsOf('undying-gardener') : undefined;
    const cast = skills?.casting;
    if (skills) this.drawPools(skills.pools, cast, now, this.ground);
    else if (this.poolsKey) { this.staticPools.clear(); this.poolsKey = ''; }
    if (skills && cast && gardener) this.drawCast(cast, skills.lashAim, gardener, now, this.ground, this.air);
    if (gardener && skills && now < skills.downpourUntil) this.drawDownpour(gardener, skills.downpourUntil - now, now, this.air);
    let hasPetalEffect = false;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (now >= this.effects[i]!.until) this.effects.splice(i, 1);
    }
    for (const e of this.effects) {
      if (e.kind === 'petal') hasPetalEffect = true;
      this.groundDirty = true;
      this.drawEffect(e, now, this.ground);
    }
    for (let i = this.activeWaterSprites; i < this.waterSprites.length; i++) if (this.waterSprites[i]?.visible) this.waterSprites[i]!.setVisible(false);
    for (let i = this.activeDetails; i < this.details.length; i++) if (this.details[i]!.visible) this.details[i]!.setVisible(false);
    if (!this.pondPetalLookedUp || (this.pondPetal && !this.pondPetal.scene)) {
      this.pondPetal = this.scene.children.getByName(POND_PETAL_TEXTURE) as Phaser.GameObjects.Image | undefined;
      this.pondPetalLookedUp = true;
    }
    if (this.pondPetal) {
      const targetAlpha = hasPetalEffect ? 0 : 1;
      if (this.pondPetal.alpha !== targetAlpha) this.pondPetal.setAlpha(targetAlpha);
    }
  }

  private drawCast(cast: Readonly<GardenCast>, aim: Point, gardener: Enemy, now: number,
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
        this.groundDirty = true;
        ground.fillStyle(0x3f9fd0, 0.14 + 0.22 * t).fillEllipse(d.x, d.y, R.rx * 2, R.ry * 2, 22);
        ground.fillStyle(0x9fe2ff, 0.3).fillEllipse(d.x, d.y, R.rx * 2 * t, R.ry * 2 * t, 20);
        ground.lineStyle(3, 0xe0f7ff, 0.78).strokeEllipse(d.x, d.y, R.rx * 2, R.ry * 2, 22);
        // 마지막 순간에 물방울이 떨어진다.
        const fall = (local - (R.telegraphMs - 240)) / 240;
        if (fall > 0) {
          const progress = Math.min(1, fall);
          const y = d.y - 420 * (1 - progress);
          if (this.hasDetails) {
            const frame = FALL_FRAMES[Math.min(2, Math.floor(progress * 3))]!;
            this.showDetail(frame, d.x, y, 25 + 47 * progress, 0.95, 8801);
          } else {
            this.airDirty = true;
            air.fillStyle(0xd8f4ff, 0.95).fillEllipse(d.x, y - 12, 14, 26, 16);
          }
        }
      }
      return;
    }
    if (cast.skill === 'whip' && cast.step === 'cast') {
      this.groundDirty = true;
      this.drawLash(c, aim, Math.min(1, elapsed / GARDENER.whip.windupMs[gardener.phase - 1]!), ground);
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
      } else {
        this.groundDirty = true;
        ground.lineStyle(3, 0x8fd0c8, 0.6 * (1 - pulse)).strokeEllipse(c.x, c.y, width, 60 + 50 * pulse, 22);
      }
    }
  }

  /** 앞마당에 고인 물: 정적 웅덩이는 한 번만 그려 DrawTape 캐시에 태우고, 숨었을 때 일렁임만 동적 레이어에 그린다 */
  private drawPools(pools: readonly Point[], cast: Readonly<GardenCast> | undefined, now: number, ground: Phaser.GameObjects.Graphics): void {
    const { rx, ry } = GARDENER.pool;
    let key = '';
    for (const p of pools) key += `${p.x},${p.y};`;
    if (key !== this.poolsKey) {
      this.poolsKey = key;
      const sg = this.staticPools.clear();
      for (const p of pools) {
        sg.fillStyle(0x23485a, 0.30).fillEllipse(p.x, p.y, rx * 2, ry * 2, 24);
        sg.fillStyle(0x5fa9c4, 0.26).fillEllipse(p.x, p.y + 3, rx * 1.72, ry * 1.62, 24);
        sg.lineStyle(2, 0xd4f2fa, 0.22).strokeEllipse(p.x, p.y, rx * 2, ry * 2, 24);
      }
    }
    const ripples = cast?.step === 'ripple' ? cast.ripples : undefined;
    if (!ripples || !cast) return;
    this.groundDirty = true;
    const elapsed = now - cast.at;
    this.drawRipple(ripples.real, elapsed, ground);
    for (const [i, p] of ripples.decoys.entries()) {
      this.drawRipple(p, elapsed + 190 * (i + 1), ground);
      const swell = Math.min(1, elapsed / GARDENER.melt.rippleMs[1]);
      const { rx: sx, ry: sy } = GARDENER.spout;
      ground.fillStyle(0x3f9fd0, 0.10 + 0.24 * swell).fillEllipse(p.x, p.y, sx * 2 * swell, sy * 2 * swell, 22);
      ground.lineStyle(3, 0xbfeaff, 0.28 + 0.4 * swell).strokeEllipse(p.x, p.y, sx * 2, sy * 2, 22);
    }
    this.drawPetal(ripples.real, now, Math.min(1, elapsed / 260));
  }

  private drawRipple(p: Point, elapsed: number, ground: Phaser.GameObjects.Graphics): void {
    for (let i = 0; i < 2; i++) {
      const t = (elapsed / 900 + i / 2) % 1;
      ground.lineStyle(3, 0xeafaff, 0.7 * (1 - t)).strokeEllipse(p.x, p.y, GARDENER.pool.rx * 2 * t, GARDENER.pool.ry * 2 * t, 22);
    }
  }

  /** 진짜 물에 뜬 흰 꽃잎: 흔들리며 물 위로 흰빛을 올린다 */
  private drawPetal(p: Point, now: number, alpha: number): void {
    this.airDirty = true;
    const bob = Math.sin(now / 260), glow = 0.8 + 0.2 * Math.sin(now / 150);
    for (let i = 3; i > 0; i--) this.air.fillStyle(0xfffdf2, 0.13 * alpha * glow).fillEllipse(p.x, p.y - 4, 44 * i, 24 * i, 20);
    this.air.fillStyle(0xfffdf2, 0.16 * alpha * glow).fillTriangle(p.x - 26, p.y - 4, p.x + 26, p.y - 4, p.x, p.y - 150);
    this.showPetal(p.x + bob * 7, p.y - 12 + bob * 2, bob * 0.2, 44)?.setAlpha(alpha);
  }

  private showPetal(x: number, y: number, rotation: number, width: number): Phaser.GameObjects.Image | undefined {
    if (!this.scene.textures.exists(POND_PETAL_TEXTURE)) return undefined;
    this.petal ??= this.scene.add.image(x, y, POND_PETAL_TEXTURE).setDepth(8800).setName('gardener-falling-petal');
    return this.petal.setPosition(x, y).setScale(width / 128).setRotation(rotation).setAlpha(1).setVisible(true);
  }

  /** 채찍이 뻗을 줄: 물기가 몸에서 겨눈 쪽으로 번져 나간다 */
  private drawLash(from: Point, aim: Point, t: number, ground: Phaser.GameObjects.Graphics): void {
    const { reach, radiusY } = GARDENER.whip;
    const w = radiusY * 0.8, nx = -aim.y, ny = aim.x;
    const wedge = (length: number): void => {
      const x = from.x + aim.x * length, y = from.y + aim.y * length;
      ground.fillTriangle(from.x, from.y, x + nx * w, y + ny * w, x - nx * w, y - ny * w);
    };
    ground.fillStyle(0x4aa6c8, 0.16);
    wedge(reach);
    ground.fillStyle(0xbdeaff, 0.28);
    wedge(reach * t);
  }

  /** 비 장막: 굵은 비가 화면을 흐리고, 몸이 흐려진 정원지기의 얼굴 물방울 속 꽃잎만 빛난다 */
  private drawDownpour(gardener: Enemy, left: number, now: number, air: Phaser.GameObjects.Graphics): void {
    const fadeIn = Math.min(1, (GARDENER.downpour.durationMs - left) / 500);
    const fadeOut = Math.min(1, left / 600);
    const a = Math.min(fadeIn, fadeOut);
    const width = this.scene.scale.gameSize.width;
    if (this.veil.width !== width) this.veil.setSize(width, VIEW_HEIGHT);
    this.veil.setAlpha(a).setVisible(true);
    if (this.rain) {
      if (this.rain.width !== width) this.rain.setSize(width, VIEW_HEIGHT);
      this.rain.tilePositionX = now * 0.22;
      this.rain.tilePositionY = -now * 0.96;
      this.rain.setAlpha(0.74 * a).setVisible(true);
    }
    // 물에 숨은 동안에는 꽃잎이 진짜 물 위에 떠 있다(drawPools).
    if (gardener.skillsOf('undying-gardener')?.hidden) return;
    const c = gardener.character;
    const headY = c.y - (gardener.stats.height ?? 290) * 0.82;
    const glow = 0.75 + 0.25 * Math.sin(now / 160);
    if (this.focus) {
      const phase = Math.floor(now / 180) % 4;
      this.focus.setFrame(PETAL_FRAMES[phase === 3 ? 1 : phase]!).setPosition(c.x, headY)
        .setScale(58 / this.focus.frame.width).setAlpha(a * glow).setVisible(true);
    } else {
      this.airDirty = true;
      air.fillStyle(0xffffff, 0.18 * a * glow).fillCircle(c.x, headY, 36);
      air.fillStyle(0xffffff, 0.5 * a * glow).fillCircle(c.x, headY, 16);
      air.fillStyle(0xfffdf2, 0.95 * a).fillEllipse(c.x, headY, 14, 8, 16);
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
        this.showWater(frame, e.x, e.y + GARDENER.spout.ry * .55, GARDENER.spout.rx * (t < .22 ? 1.2 : 2), fade);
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
        this.showPetal(x, y, Math.sin(t * Math.PI * 4) * .7 * (1 - t), 18);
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
    for (const sprite of this.waterSprites) if (sprite.visible) sprite.setVisible(false);
    for (const image of this.details) if (image.visible) image.setVisible(false);
    this.hideTransientArt();
    this.staticPools.clear();
    this.poolsKey = '';
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    if (this.veil.visible) this.veil.setVisible(false);
  }

  destroy(): void {
    this.staticPools.destroy();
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
