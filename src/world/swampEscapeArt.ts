// 갈대밭 늪에서 도망치는 장면의 그림 (2장 퀘스트 12, 규칙은 story/swampEscape.ts): 깊은 진흙, 딛을 풀더미,
// 진흙 밑을 쫓아오는 물결, 튀어 오르는 진흙 아가리, 시온의 등에 멘 종의 추, 마른 땅의 경계.
import Phaser from 'phaser';
import emergeUrl from '../assets/monsters/mud-maw/emerge.webp?url';
import emergeAtlas from '../assets/monsters/mud-maw/emerge-frames.json';
import clapperUrl from '../assets/chapter2/warehouse-quest/clapper.webp?url';
import tussockUrl from '../assets/chapter2/warehouse-quest/escape-tussocks.webp?url';
import { MUD_EMERGE_ART, MUD_WAVE_ART, preloadBossEffect, registerBossEffect } from '../combat/bossEffectArt';
import { DEEP_MUD, FIRM_GROUND, SWAMP_ESCAPE } from '../story/swampEscape';
import { BRONZE_ART, MUD_ART, PUDDLE_FRAMES, RIPPLE_FRAMES } from './bronzeArt';
import { ferryTexture } from './ferryVillage';
import type { SwampEscapeView } from './swampPainter';

const MAW_ART = 'swamp-maw-emerge';
const CLAPPER_ART = 'swamp-carried-clapper';
const TUSSOCK_ART = 'swamp-escape-tussocks';
const TUSSOCK_FRAMES = ['firm', 'pressed', 'sunk'] as const;
const TUSSOCK_CELL = { width: 256, height: 160 };
const PRESS_WARNING = 0.55;
/** 다 드러난 몸의 키(그림 px)와 화면에 그릴 키 */
const MAW_BODY = 344, MAW_HEIGHT = 205;
/** 튀어 올랐다가 다시 가라앉는 몸 (emerge 그림의 칸) */
const MAW_LEAP = [1, 2, 3, 3, 2, 1, 0] as const;
const BURST = ['emerge-burst', 'emerge-fall', 'emerge-splash', 'emerge-ripple'] as const;
const CHASE_WAVE = ['wave-gather', 'wave-rise', 'wave-crest', 'wave-low'] as const;
const GROUND = -46;
const WARN = 0xffb04a;

export function preloadSwampEscapeArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(MAW_ART)) scene.load.image(MAW_ART, emergeUrl);
  if (!scene.textures.exists(CLAPPER_ART)) scene.load.image(CLAPPER_ART, clapperUrl);
  if (!scene.textures.exists(TUSSOCK_ART)) scene.load.image(TUSSOCK_ART, tussockUrl);
  preloadBossEffect(scene, MUD_EMERGE_ART);
  preloadBossEffect(scene, MUD_WAVE_ART);
}

export class SwampEscapeArt {
  private readonly mud: Phaser.GameObjects.Image[];
  private readonly pool: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly reeds: Phaser.GameObjects.Image[][];
  private readonly tussocks: Phaser.GameObjects.Image[];
  private readonly sunkRipples: Phaser.GameObjects.Image[];
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly ripple: Phaser.GameObjects.Image;
  private readonly wave?: Phaser.GameObjects.Image;
  private waveStartedAt?: number;
  private previousMaw = { x: 0, y: 0 };
  private readonly splash: Phaser.GameObjects.Image;
  private readonly maw: Phaser.GameObjects.Image;
  private readonly clapper: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    const maw = scene.textures.get(MAW_ART);
    for (const f of emergeAtlas.frames) if (!maw.has(f.name)) maw.add(f.name, 0, f.x, f.y, f.w, f.h);
    registerBossEffect(scene, MUD_EMERGE_ART);
    // 가장자리는 웅덩이 그림의 결을 그대로 쓰고, 겹친 안쪽은 한 가지 진흙빛으로 덮어 띠 하나로 보이게 한다.
    this.mud = DEEP_MUD.map((p, i) => scene.add.image(p.x, p.y, BRONZE_ART.puddle, PUDDLE_FRAMES[1])
      .setDepth(GROUND - 4).setFlipX(i % 2 === 1).setVisible(false).setName('swamp-deep-mud')
      .setScale(p.rx * 2.1 / MUD_ART.puddle.w, p.ry * 2.1 / MUD_ART.puddle.h));
    this.pool = scene.add.graphics().setDepth(GROUND - 3).setVisible(false).setName('swamp-deep-mud-pool');
    this.fillPool();
    this.ground = scene.add.graphics().setDepth(GROUND + 1).setName('swamp-firm-ground');
    const tussock = scene.textures.get(TUSSOCK_ART);
    const { width, height } = TUSSOCK_CELL;
    TUSSOCK_FRAMES.forEach((frame, i) => {
      if (!tussock.has(frame)) tussock.add(frame, 0, i * width, 0, width, height);
    });
    this.tussocks = FIRM_GROUND.map(p => scene.add.image(p.x, p.y, TUSSOCK_ART, 'firm')
      .setDisplaySize(p.rx * 2.2, p.ry * 3).setDepth(GROUND - 1).setVisible(false).setName('swamp-tussock'));
    this.sunkRipples = FIRM_GROUND.map(p => scene.add.image(p.x, p.y, BRONZE_ART.ripple, RIPPLE_FRAMES[1])
      .setTint(0xbbaa79).setDepth(GROUND).setVisible(false).setName('swamp-tussock-ripple'));
    this.reeds = FIRM_GROUND.map(p => [-1, 1].map(side => scene.add.image(p.x + side * p.rx * 0.62, p.y - p.ry * 0.3, ferryTexture('reeds'))
      .setOrigin(0.5, 0.96).setDisplaySize(58, 74).setFlipX(side > 0).setDepth(p.y - p.ry * 0.3).setVisible(false).setName('swamp-firm-reeds')));
    this.mark = scene.add.graphics().setDepth(GROUND + 2).setName('swamp-maw-mark');
    this.ripple = scene.add.image(0, 0, BRONZE_ART.ripple, RIPPLE_FRAMES[0]).setDepth(GROUND + 1).setVisible(false).setName('swamp-maw-ripple');
    if (registerBossEffect(scene, MUD_WAVE_ART)) {
      this.wave = scene.add.image(0, 0, MUD_WAVE_ART, CHASE_WAVE[0]).setDepth(GROUND + 1)
        .setOrigin(0.5, 0.82).setVisible(false).setName('swamp-maw-chase-wave');
    }
    this.splash = scene.add.image(0, 0, MUD_EMERGE_ART, 'emerge-swell').setOrigin(0.5, 0.84).setVisible(false).setName('swamp-maw-splash');
    const { originX, originY } = emergeAtlas.frames[0]!;
    this.maw = scene.add.image(0, 0, MAW_ART, emergeAtlas.frames[0]!.name).setOrigin(originX, originY)
      .setScale(MAW_HEIGHT / MAW_BODY).setVisible(false).setName('swamp-maw');
    this.clapper = scene.add.image(0, 0, CLAPPER_ART).setDisplaySize(80, 88).setVisible(false).setName('swamp-clapper')
      .setData({ x: 0, y: 0, side: 0, away: false });
  }

  draw(view: SwampEscapeView | undefined): void {
    this.mark.clear();
    this.ground.clear();
    for (const part of [this.ripple, this.splash, this.maw]) part.setVisible(false);
    this.wave?.setVisible(false);
    if (view?.maw?.phase !== 'swim') this.waveStartedAt = undefined;
    const chased = view?.maw !== undefined;
    for (const image of this.mud) image.setVisible(chased);
    for (const reeds of this.reeds) for (const image of reeds) image.setVisible(chased);
    for (const image of this.tussocks) image.setVisible(chased);
    if (!chased) for (const image of this.sunkRipples) image.setVisible(false);
    this.pool.setVisible(chased);
    this.clapper.setVisible(!!view?.carrier);
    if (view?.carrier) this.carry(view.carrier);
    if (!view?.maw) return;
    this.drawGround(view);
    this.drawMaw(view.maw, view.now);
    this.previousMaw.x = view.maw.at.x;
    this.previousMaw.y = view.maw.at.y;
  }

  /** 등에 멘 추: 걸어가는 쪽의 반대편에 매달리고, 위로 걸을 때만 몸 앞에 그려진다 */
  private carry({ x, y }: { x: number; y: number }): void {
    const dx = x - this.clapper.getData('x'), dy = y - this.clapper.getData('y');
    if (Math.hypot(dx, dy) > 0.5) this.clapper.setData({ side: Math.abs(dx) > 0.4 ? Math.sign(dx) : 0, away: dy < -Math.abs(dx) * 0.5 });
    const side: number = this.clapper.getData('side'), away: boolean = this.clapper.getData('away');
    this.clapper.setData({ x, y }).setPosition(x - side * 34, y - 78).setDepth(away ? y + 1 : y - 1).setRotation(side >= 0 ? -0.6 : 0.6);
  }

  /** 깊은 진흙의 안쪽: 짙은 진흙빛과, 군데군데 번들거리는 물결 */
  private fillPool(): void {
    const g = this.pool;
    g.fillStyle(0x463922, 1);
    for (const p of DEEP_MUD) g.fillEllipse(p.x, p.y, p.rx * 1.74, p.ry * 1.72);
    DEEP_MUD.forEach((p, i) => {
      const x = p.x + Math.sin(i * 2.4) * p.rx * 0.45, y = p.y + Math.cos(i * 1.7) * p.ry * 0.3;
      g.lineStyle(2, 0x6d5a3b, 0.55).beginPath().arc(x, y, 20 + i % 3 * 7, 0.2, 1.9).strokePath();
      g.lineStyle(1.5, 0x8d7850, 0.4).beginPath().arc(x + 5, y - 3, 11 + i % 2 * 5, 3.4, 5).strokePath();
      g.fillStyle(0x7d6846, 0.5).fillEllipse(x - 24, y + 10, 9, 5);
    });
  }

  /** 딛을 풀더미: 눌릴수록 낮아지고 물이 차오른다. 서쪽 끝에는 마른 땅의 경계 */
  private drawGround({ now, ground }: SwampEscapeView): void {
    const g = this.ground;
    FIRM_GROUND.forEach((p, i) => {
      const load = ground[i] ?? 0, sunk = load >= 1;
      const pressed = load >= PRESS_WARNING;
      const x = p.x + (pressed && !sunk ? Math.sin(now / 38) * 2.4 : 0);
      this.reeds[i]!.forEach(image => image.setY(p.y - p.ry * 0.3 + 26 * load).setAlpha(sunk ? 0.25 : 1));
      this.tussocks[i]!.setX(x).setFrame(sunk ? 'sunk' : pressed ? 'pressed' : 'firm');
      const ripple = this.sunkRipples[i]!.setVisible(sunk);
      if (sunk) {
        const t = (now / 900 + i * 0.25) % 1;
        const size = 0.55 + 0.5 * t;
        ripple.setDisplaySize(p.rx * 2 * size, p.ry * 2 * size).setAlpha(0.64 * (1 - t));
        return;
      }
      if (load > 0) g.lineStyle(3, pressed ? 0xff9a4a : 0xd9c98a, 0.35 + 0.5 * load).strokeEllipse(x, p.y + 2, p.rx * 2.02, p.ry * 2.04);
    });
    const { dryX } = SWAMP_ESCAPE;
    for (let y = 500; y < 1300; y += 54) {
      const pulse = 0.35 + 0.25 * Math.sin(now / 260 - y / 90);
      g.fillStyle(0xffe7a8, pulse).fillTriangle(dryX + 26, y - 12, dryX + 26, y + 12, dryX + 4, y);
    }
  }

  private drawMaw({ at, phase, progress }: NonNullable<SwampEscapeView['maw']>, now: number): void {
    const { rx, ry } = SWAMP_ESCAPE.maw;
    switch (phase) {
      case 'swim':
        if (this.wave) {
          this.showChaseWave(at.x, at.y, now);
          break;
        }
        // Use the existing ripple when the wave texture could not be loaded.
      case 'lurk':
        this.showRipple(at.x, at.y, 0, 0.62 + 0.06 * Math.sin(now / 90));
        break;
      case 'mark': {
        const g = this.mark;
        g.fillStyle(0x1f170b, 0.3).fillEllipse(at.x, at.y, rx * 2, ry * 2);
        g.fillStyle(0x7a5426, 0.34).fillEllipse(at.x, at.y, rx * 2 * progress, ry * 2 * progress);
        g.lineStyle(4, WARN, 0.55 + 0.4 * Math.sin(now / 55)).strokeEllipse(at.x, at.y, rx * 2, ry * 2);
        this.splash.setFrame(progress < 0.8 ? 'emerge-swell' : 'emerge-break').setPosition(at.x, at.y).setDepth(GROUND + 3)
          .setScale(rx * (1.9 + 0.36 * progress) / this.splash.frame.width).setAlpha(0.5 + 0.5 * progress).setVisible(true);
        break;
      }
      case 'rise': {
        const frame = MAW_LEAP[Math.min(MAW_LEAP.length - 1, Math.floor(progress * MAW_LEAP.length))]!;
        this.maw.setFrame(emergeAtlas.frames[frame]!.name).setPosition(at.x, at.y + 12 - Math.sin(progress * Math.PI) * 34)
          .setDepth(at.y).setVisible(true);
        this.splash.setFrame(BURST[Math.min(3, Math.floor(progress * 4))]!).setPosition(at.x, at.y).setDepth(at.y + 2)
          .setScale(rx * (2.3 + 0.3 * progress) / this.splash.frame.width).setAlpha(1 - progress ** 2).setVisible(true);
        break;
      }
      case 'rest':
        this.showRipple(at.x, at.y, 1, 0.8 - 0.3 * progress);
        break;
    }
  }

  private showChaseWave(x: number, y: number, now: number): void {
    const wave = this.wave!;
    if (this.waveStartedAt === undefined) {
      this.waveStartedAt = now;
      wave.setFlipX(false).setRotation(0);
    }
    const dx = x - this.previousMaw.x, dy = y - this.previousMaw.y;
    if (Math.abs(dx) > 0.35) wave.setFlipX(dx < 0);
    if (Math.hypot(dx, dy) > 0.35) {
      wave.setRotation(Math.atan2(dy, Math.abs(dx)) * (wave.flipX ? -0.22 : 0.22));
    }
    const frame = CHASE_WAVE[Math.floor((now - this.waveStartedAt) / 85) % CHASE_WAVE.length]!;
    wave.setFrame(frame).setPosition(x, y).setScale(SWAMP_ESCAPE.maw.rx * 2.25 / 376).setVisible(true);
  }

  private showRipple(x: number, y: number, frame: number, size: number): void {
    const { rx, ry } = SWAMP_ESCAPE.maw;
    this.ripple.setVisible(true).setPosition(x, y).setFrame(RIPPLE_FRAMES[frame])
      .setScale(rx * 2 * size / MUD_ART.ripple.w, ry * 2 * size / MUD_ART.ripple.h);
  }
}
