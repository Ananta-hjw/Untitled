import type Phaser from 'phaser';
import { PILLAR_WARDEN_ART, WARDEN_RESONANCE_ART, registerBossEffect } from '../bossEffectArt';
import type { Arena } from '../bossArena';
import { PILLAR_WARDEN, beamAt, type Pillar, type TetherLine } from '../pillarWarden';
import { RingArt } from '../RingArt';
import { HAWK_STONE_ART } from '../cliffHawkArt';
import { ArtPool } from './paintKit';
import { bakeTexture } from '../../world/bakedTexture';
import type { Vec } from './BossSkills';
import type { WardenCast, WardenShard } from './PillarWardenSkills';

/** 그림이 보는 석주 파수꾼의 지금 */
export interface WardenView {
  body: Vec;
  height: number;
  aim: Vec;
  cast?: Readonly<WardenCast>;
  pillars: readonly Pillar[];
  shards: readonly WardenShard[];
  opened: boolean;
  arena?: Arena;
  phase: 1 | 2;
  /** 지금 울림의 예고와 돌진의 예비 동작 길이 (버티는 동안에는 짧다) */
  quakeMs: number;
  ramWindupMs: number;
}

const GROUND = -45;
const SQUASH = 0.6;
const WARN = 0xb48cff;
const SAFE = 0xffe2a0;
const RISE_MS = 160;
const LIGHT = 0xfff0b8;
const CRUMBLE_MS = 420;
const RING_MS = 520;
const TETHER_BURST_MS = 380;
const BURST_LIMIT = 8;
const RING_TEX = 'warden-ring-sprite';
/** 구운 고리 그림에서 선이 있는 자리 */
const RING_LINE = { __BASE: { inner: 0.87, outer: 0.98 } };
/** 울림이 퍼지는 고리 원화의 빈 안쪽 */
const SHOCK_FRAMES = { 'ring-start': { inner: 0.24, outer: 1.12 }, 'ring-wave': { inner: 0.36, outer: 1.12 }, 'ring-fade': { inner: 0.55, outer: 1.12 } };
const DISC_TEX = 'warden-disc-sprite';
const SHARD_SHADOW_TEX = 'warden-shard-shadow';
const BURST_MS = { crumble: CRUMBLE_MS, collision: 380, parry: 280, 'charge-parry': 430 } as const;
type Burst = keyof typeof BURST_MS;
interface Impact extends Vec { at: number; frame: Burst; bodyDepth: number }

/** 기술에 쓰는 작은 그림들. 하나씩 구울 수 있어 경고가 떠 있는 동안 미리 나눠 굽는다(registry.ts). */
export const wardenArt = (textures: Phaser.Textures.TextureManager): Array<() => void> => [
  () => bakeTexture(textures, RING_TEX, 160, 160, pen => {
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = 6;
    pen.beginPath();
    pen.arc(80, 80, 74, 0, Math.PI * 2);
    pen.stroke();
  }),
  () => bakeTexture(textures, DISC_TEX, 128, 128, pen => {
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(64, 64, 62, 0, Math.PI * 2);
    pen.fill();
  }),
  () => bakeTexture(textures, SHARD_SHADOW_TEX, 64, 26, pen => {
    pen.fillStyle = 'rgba(20, 14, 26, 0.38)';
    pen.beginPath();
    pen.ellipse(32, 13, 30, 11, 0, 0, Math.PI * 2);
    pen.fill();
  }),
];

/** 석주 파수꾼의 그림: 솟는 기둥, 울림의 고리와 기둥 뒤의 안전한 그늘, 돌진할 길, 공명선, 돌파편, 열린 가슴의 빛, 무너지는 돌조각 */
export class PillarWardenPainter {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly shadeG: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly artReady: boolean;
  private readonly resonanceArt: boolean;
  private readonly tethers: ArtPool;
  private readonly effects: readonly Phaser.GameObjects.Image[];
  private readonly eruptions: readonly Phaser.GameObjects.Image[];
  private readonly shockwave?: RingArt<keyof typeof SHOCK_FRAMES>;
  /** 울림의 예고: 결계만 한 고리와 그 안으로 조여 드는 고리 */
  private readonly quakeEdge: RingArt;
  private readonly quakeWave: RingArt;
  private readonly chest: Phaser.GameObjects.Image;
  private readonly wake: Phaser.GameObjects.Image;
  private readonly stones: readonly Phaser.GameObjects.Image[];
  private readonly rings: Phaser.GameObjects.Image[] = [];
  private readonly discs: Phaser.GameObjects.Image[] = [];
  private readonly shardBodies: Phaser.GameObjects.Image[] = [];
  private readonly shardShadows: Phaser.GameObjects.Image[] = [];
  private ringsUsed = 0;
  private discsUsed = 0;
  private shadeKey = '';
  /** 기둥이 처음 보인 때 (솟아오르는 그림) */
  private readonly risen = new Map<Pillar, number>();
  private readonly settledPillars: Array<{ pillar?: Pillar; cracked?: boolean; phase?: number }> = [];
  private readonly impacts: Impact[] = [];
  private ringAt?: { x: number; y: number; at: number };
  private tetherFlash?: { lines: readonly TetherLine[]; at: number };
  private groundDirty = false;
  private airDirty = false;
  private readonly shadePts: Vec[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly wedgePts: Vec[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly ramPts: Vec[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly edgePt: Vec = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ground = scene.add.graphics().setDepth(GROUND).setName('warden-ground');
    this.shadeG = scene.add.graphics().setDepth(GROUND + 0.2).setName('warden-shade').setVisible(false);
    this.air = scene.add.graphics().setDepth(900).setName('warden-air');
    for (const bake of wardenArt(scene.textures)) bake();
    const ready = this.artReady = registerBossEffect(scene, PILLAR_WARDEN_ART);
    this.resonanceArt = registerBossEffect(scene, WARDEN_RESONANCE_ART);
    this.tethers = new ArtPool(() => scene.add.image(0, 0, WARDEN_RESONANCE_ART, 'tether-warning')
      .setName('warden-tether-art').setVisible(false));
    const piece = (name: string, frame: string) => scene.add.image(0, 0, ready ? PILLAR_WARDEN_ART : '__WHITE', ready ? frame : undefined)
      .setName(`warden-${name}`).setVisible(false);
    this.stones = Array.from({ length: Math.max(PILLAR_WARDEN.raise.max, PILLAR_WARDEN.stand.count) }, () => piece('pillar', 'pillar').setOrigin(0.5, 1));
    this.eruptions = this.stones.map(() => piece('eruption', 'eruption').setDepth(GROUND + 1).setOrigin(0.5, 0.76));
    this.effects = Array.from({ length: BURST_LIMIT }, () => piece('impact', 'collision'));
    if (ready) {
      this.shockwave = new RingArt(scene, PILLAR_WARDEN_ART, SHOCK_FRAMES);
      this.shockwave.rope.setName('warden-shockwave').setDepth(GROUND + 1);
    }
    const quakeRing = (): RingArt => {
      const ring = new RingArt(scene, RING_TEX, RING_LINE);
      ring.rope.setName('warden-quake-ring').setDepth(GROUND + 0.3).setColors(WARN);
      return ring;
    };
    this.quakeEdge = quakeRing();
    this.quakeWave = quakeRing();
    this.chest = piece('chest-light', 'chest');
    this.wake = piece('ram-wake', 'wake').setDepth(GROUND + 1);
  }

  private putRing(x: number, y: number, w: number, h: number, tint: number, alpha: number): void {
    const i = this.ringsUsed++;
    const img = this.rings[i] ?? (this.rings[i] = this.scene.add.image(0, 0, RING_TEX).setDepth(GROUND + 0.3).setName('warden-ring'));
    img.setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
    if (!img.visible) img.setVisible(true);
  }

  private putDisc(x: number, y: number, w: number, h: number, tint: number, alpha: number): void {
    const i = this.discsUsed++;
    const img = this.discs[i] ?? (this.discs[i] = this.scene.add.image(0, 0, DISC_TEX).setDepth(GROUND + 0.1).setName('warden-disc'));
    img.setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
    if (!img.visible) img.setVisible(true);
  }

  private hidePooledCues(): void {
    for (let i = this.ringsUsed; i < this.rings.length; i++) if (this.rings[i]!.visible) this.rings[i]!.setVisible(false);
    for (let i = this.discsUsed; i < this.discs.length; i++) if (this.discs[i]!.visible) this.discs[i]!.setVisible(false);
    this.ringsUsed = 0;
    this.discsUsed = 0;
  }

  /** 기둥이 무너지는 자리. */
  crumble(pillars: readonly Vec[], now: number): void {
    for (const p of pillars) this.impact('crumble', p, now, p.y + 1);
  }

  impact(frame: Burst, at: Vec, now: number, bodyDepth: number): void {
    if (this.impacts.length === BURST_LIMIT) this.impacts.shift();
    this.impacts.push({ x: at.x, y: at.y, at: now, frame, bodyDepth });
  }

  ring(at: Vec, now: number): void {
    this.ringAt = { x: at.x, y: at.y, at: now };
  }

  /** 기둥 공명선 폭발 잔광 */
  tetherBurst(lines: readonly TetherLine[], now: number): void {
    this.tetherFlash = { lines: lines.map(l => ({ from: { ...l.from }, to: { ...l.to } })), at: now };
  }

  /** 기술이 끊기거나 끝났다: 예고 그림만 지운다 (다음 draw가 기둥은 다시 그린다) */
  settle(): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    if (this.shadeG.visible) this.shadeG.setVisible(false);
    this.hidePooledCues();
    this.tethers.clear();
    this.hideQuakeRings();
    if (this.wake.visible) this.wake.setVisible(false);
    if (this.chest.visible) this.chest.setVisible(false);
  }

  private hideQuakeRings(): void {
    this.quakeEdge.hide();
    this.quakeWave.hide();
  }

  clear(): void {
    this.settle();
    this.shadeG.clear();
    this.shadeKey = '';
    this.risen.clear();
    this.settledPillars.length = 0;
    this.impacts.length = 0;
    this.ringAt = undefined;
    this.tetherFlash = undefined;
    this.shockwave?.hide();
    for (const art of [...this.stones, ...this.eruptions, ...this.effects, ...this.shardBodies, ...this.shardShadows]) {
      if (art.visible) art.setVisible(false);
    }
  }

  draw({ body, height, aim, cast, pillars, shards, opened, arena, phase, quakeMs, ramWindupMs }: WardenView, now: number): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    if (this.wake.visible) this.wake.setVisible(false);
    if (this.chest.visible) this.chest.setVisible(false);
    this.tethers.begin();
    let showShade = false;
    const elapsed = cast ? now - cast.at : 0, blink = 0.5 + 0.5 * Math.sin(now / 60);
    if ((cast?.skill === 'raise' || cast?.skill === 'stand') && cast.step === 'telegraph') {
      const teleMs = cast.skill === 'raise' && cast.chase ? PILLAR_WARDEN.raise.chaseTelegraphMs : PILLAR_WARDEN[cast.skill].telegraphMs;
      for (const p of cast.spots ?? []) this.raiseWarning(p, Math.min(1, elapsed / teleMs), blink);
    }
    const shining = cast?.skill === 'watch' && (cast.step === 'cast' || cast.step === 'turn');
    if (shining) { this.groundDirty = true; showShade = true; this.watchLight(body, pillars, arena, cast, elapsed, blink); }
    if (cast?.skill === 'quake' && cast.step === 'telegraph') {
      showShade = true;
      this.quakeWarning(body, pillars, arena, Math.min(1, elapsed / quakeMs), blink);
    } else this.hideQuakeRings();
    if (!showShade && this.shadeG.visible) this.shadeG.setVisible(false);
    if (cast?.skill === 'tether' && cast.step === 'telegraph' && cast.tethers?.length) {
      this.groundDirty = true;
      this.tetherWarning(cast.tethers, Math.min(1, elapsed / PILLAR_WARDEN.tether.telegraphMs), blink);
    }
    if (cast?.skill === 'shatter' && cast.step === 'windup' && cast.targetPillar) {
      this.groundDirty = true;
      this.shatterWarning(body, cast.targetPillar, aim, Math.min(1, elapsed / PILLAR_WARDEN.shatter.windupMs), blink);
    }
    if (cast?.skill === 'fist' && cast.step === 'windup') {
      const isLastCombo = phase === 2 && (cast.strike ?? 0) === PILLAR_WARDEN.fist.combo.length - 1;
      const wMs = phase === 2 ? PILLAR_WARDEN.fist.combo[cast.strike ?? 0]!.windupMs : PILLAR_WARDEN.fist.windupMs;
      const t = Math.min(1, elapsed / Math.max(1, wMs)), { reach, rx, ry } = PILLAR_WARDEN.fist;
      const sx = body.x + aim.x * reach, sy = body.y + aim.y * reach * 0.7;
      const scale = isLastCombo ? 2.2 : 1.65;
      const fillCol = isLastCombo ? 0xff4c3b : SAFE;
      const ringCol = isLastCombo ? 0xff705a : 0xffeaa0;
      this.putDisc(sx, sy, rx * scale * t, ry * scale * t, fillCol, (isLastCombo ? 0.14 : 0.09) + 0.2 * t);
      this.putRing(sx, sy, rx * scale, ry * scale, ringCol, (isLastCombo ? 0.55 : 0.42) + 0.4 * blink);
    }
    if (cast?.skill === 'fist' && cast.step === 'strike') {
      const sMs = phase === 2 ? PILLAR_WARDEN.fist.combo[cast.strike ?? 0]!.strikeMs : PILLAR_WARDEN.fist.strikeMs;
      const t = Math.min(1, elapsed / Math.max(1, sMs)), fade = 1 - t;
      const isLast = phase === 2 && (cast.strike ?? 0) === PILLAR_WARDEN.fist.combo.length - 1;
      const side = (cast.strike ?? 0) % 2 === 0 ? 1 : -1;
      const base = Math.atan2(aim.y, aim.x);
      const from = base - side * 0.95, to = from + side * 1.9 * Math.min(1, t / 0.55);
      const reach = PILLAR_WARDEN.fist.reach + 36, cy = body.y - height * 0.48;
      this.airDirty = true;
      const col = isLast ? 0xff4c3b : SAFE;
      for (let i = 0; i < 6; i++) {
        const a0 = from + (to - from) * (i / 6), a1 = from + (to - from) * ((i + 1) / 6);
        const x0 = body.x + Math.cos(a0) * reach, y0 = cy + Math.sin(a0) * reach * SQUASH;
        const x1 = body.x + Math.cos(a1) * reach, y1 = cy + Math.sin(a1) * reach * SQUASH;
        this.air.lineStyle(18, col, 0.52 * fade).lineBetween(x0, y0, x1, y1);
        this.air.lineStyle(5, 0xffffff, 0.88 * fade).lineBetween(x0, y0, x1, y1);
      }
      const d = Math.round(body.y) + 4;
      if (this.air.depth !== d) this.air.setDepth(d);
    }
    if (cast?.skill === 'ram' && cast.step === 'windup') {
      this.groundDirty = true;
      this.ramPath(body, aim, pillars, Math.min(1, elapsed / ramWindupMs), blink);
    }
    if (this.tetherFlash) { this.groundDirty = true; this.airDirty = true; this.drawTetherFlash(now); }
    this.tethers.end();
    this.drawShards(shards, now);
    this.hidePooledCues();
    if (this.artReady && cast?.skill === 'ram' && cast.step === 'run') {
      const angle = Math.atan2(aim.y * SQUASH, aim.x);
      this.wake.setFrame('wake').setPosition(body.x - aim.x * 135, body.y - aim.y * 85)
        .setRotation(angle).setDisplaySize(245, 99).setAlpha(0.8).setVisible(true);
    }
    if (this.artReady && (opened || shining)) {
      const pulse = 1 + 0.1 * Math.sin(now / 90);
      this.chest.setFrame('chest').setPosition(body.x + aim.x * 34, body.y - height * 0.54)
        .setDepth(body.y + 2).setDisplaySize(118 * pulse, 114 * pulse).setAlpha(0.86).setVisible(true);
    }
    if (!this.artReady) return;
    this.drawRing(now);
    this.drawPillars(pillars, now, phase);
    this.drawImpacts(now);
  }

  private drawRing(now: number): void {
    const ring = this.ringAt;
    if (!ring) {
      this.shockwave?.hide();
      return;
    }
    const t = (now - ring.at) / RING_MS;
    if (t >= 1) {
      this.ringAt = undefined;
      this.shockwave?.hide();
      return;
    }
    const size = 160 + 1340 * t;
    this.shockwave?.show(t < 0.23 ? 'ring-start' : t < 0.67 ? 'ring-wave' : 'ring-fade', ring.x, ring.y, size, size * SQUASH, 1 - t * 0.92);
  }

  private drawPillars(pillars: readonly Pillar[], now: number, phase: 1 | 2): void {
    if (this.risen.size > pillars.length) {
      for (const p of this.risen.keys()) if (!pillars.includes(p)) this.risen.delete(p);
    }
    for (let i = 0; i < this.stones.length; i++) {
      const stone = this.stones[i]!;
      const p = pillars[i];
      const burst = this.eruptions[i]!;
      if (!p) {
        if (stone.visible) stone.setVisible(false);
        if (burst.visible) burst.setVisible(false);
        if (this.settledPillars[i]) this.settledPillars[i] = {};
        continue;
      }
      if (!this.risen.has(p)) this.risen.set(p, now);
      const rise = Math.min(1, (now - this.risen.get(p)!) / RISE_MS);
      const slot = this.settledPillars[i] ?? (this.settledPillars[i] = {});
      if (rise >= 1 && slot.pillar === p && slot.cracked === p.cracked && slot.phase === phase && stone.visible) {
        if (burst.visible) burst.setVisible(false);
        continue;
      }
      stone.setFrame(p.cracked ? 'pillar-cracked' : 'pillar').setPosition(p.x, p.y + 20).setDepth(p.y)
        .setDisplaySize(116, 206 * (0.18 + 0.82 * rise)).setTint(phase === 2 ? 0xe9e2ff : 0xffffff).setVisible(true);
      if (rise < 1) {
        slot.pillar = undefined;
        burst.setPosition(p.x, p.y + 18).setDisplaySize(125 + 38 * rise, 102 + 16 * rise)
          .setAlpha(1 - rise).setVisible(true);
      } else {
        slot.pillar = p;
        slot.cracked = p.cracked;
        slot.phase = phase;
        if (burst.visible) burst.setVisible(false);
      }
    }
  }

  /** 기둥이 솟을 자리 (Graphics 타원 대신 풀링 스프라이트로 그려 테셀레이션을 없앤다) */
  private raiseWarning({ x, y }: Vec, t: number, blink: number): void {
    const { rx, ry } = PILLAR_WARDEN.raise;
    if (t > 0.02) this.putDisc(x, y, rx * 2 * t, ry * 2 * t, WARN, 0.12 + 0.22 * t);
    this.putRing(x, y, rx * 2, ry * 2, WARN, 0.5 + 0.5 * blink);
  }

  /** 울림: 결계만 한 고리는 색이 있는 띠만 그리고(RingArt), 그늘은 정적 Graphics(DrawTape 캐시)로 둔다 */
  private quakeWarning(body: Vec, pillars: readonly Pillar[], arena: Arena | undefined, t: number, blink: number): void {
    if (arena) {
      this.quakeEdge.show('__BASE', arena.x, arena.y, arena.rx * 1.94, arena.ry * 1.94, 0.22 + 0.28 * t);
      const wave = 1 - t * 0.72;
      this.quakeWave.show('__BASE', arena.x, arena.y, arena.rx * 2 * wave, arena.ry * 2 * wave, 0.3 + 0.4 * blink);
    }
    const r = 320 * (1 - t) + 90;
    this.putRing(body.x, body.y, r, r * SQUASH, WARN, 0.4 + 0.5 * blink);
    this.shade(body, pillars, t, blink);
  }

  /** 성한 기둥 뒤의 안전한 그늘: 보스·기둥 배치가 같으면 정적 Graphics를 그대로 재생(DrawTape 100% 적중)하고 투명도만 흔든다 */
  private shade(body: Vec, pillars: readonly Pillar[], t: number, blink: number): void {
    let key = `${Math.round(body.x)},${Math.round(body.y)}`;
    for (const p of pillars) if (!p.cracked) key += `|${Math.round(p.x)},${Math.round(p.y)}`;
    if (key !== this.shadeKey) {
      this.shadeKey = key;
      const g = this.shadeG.clear(), { length, halfWidth } = PILLAR_WARDEN.shelter, corners = this.shadePts;
      for (const p of pillars) {
        if (p.cracked) continue;
        const dx = p.x - body.x, dy = (p.y - body.y) / SQUASH, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const sx = -uy * halfWidth, sy = ux * halfWidth * SQUASH;
        const nearX = p.x + ux * 10, nearY = p.y + uy * 10 * SQUASH;
        const farX = p.x + ux * length, farY = p.y + uy * length * SQUASH;
        corners[0]!.x = nearX - sx; corners[0]!.y = nearY - sy;
        corners[1]!.x = farX - sx; corners[1]!.y = farY - sy;
        corners[2]!.x = farX + sx; corners[2]!.y = farY + sy;
        corners[3]!.x = nearX + sx; corners[3]!.y = nearY + sy;
        g.fillStyle(SAFE, 0.36).fillPoints(corners as unknown as Phaser.Math.Vector2[], true);
        g.lineStyle(3, SAFE, 0.9).strokePoints(corners as unknown as Phaser.Math.Vector2[], true, true);
      }
    }
    if (!this.shadeG.visible) this.shadeG.setVisible(true);
    this.shadeG.setAlpha((0.68 + 0.32 * t) * (0.76 + 0.24 * blink));
  }

  /** 살피는 빛: 발치에 고인 빛, 도는 빛줄기, 곧 쓸고 갈 예고선, 성한 기둥의 그늘 */
  private watchLight(body: Vec, pillars: readonly Pillar[], arena: Arena | undefined, cast: Readonly<WardenCast>, elapsed: number, blink: number): void {
    const g = this.ground, { foot, castMs, halfDeg } = PILLAR_WARDEN.watch, t = cast.step === 'cast' ? Math.min(1, elapsed / castMs) : 1;
    if (t > 0.02) this.putDisc(body.x, body.y, foot * 2 * t, foot * 2 * SQUASH * t, LIGHT, 0.1 + 0.2 * t);
    this.putRing(body.x, body.y, foot * 2, foot * 2 * SQUASH, WARN, 0.5 + 0.4 * blink);
    this.shade(body, pillars, t, blink);
    if (!cast.beam) return;
    const { angle, lit, turn } = beamAt(cast.beam, elapsed), half = halfDeg * Math.PI / 180, reach = arena ? arena.rx * 2 : 1400;
    const fillWedge = (from: number, to: number): Phaser.Math.Vector2[] => {
      const pts = this.wedgePts;
      pts[0]!.x = body.x; pts[0]!.y = body.y;
      for (let i = 0; i <= 2; i++) {
        this.edgeInto(body, from + (to - from) * i / 2, reach, arena, pts[i + 1]!);
      }
      return pts as Phaser.Math.Vector2[];
    };
    if (!lit) {
      g.fillStyle(WARN, 0.12 + 0.14 * blink).fillPoints(fillWedge(angle, angle + turn * half * 3.5), true);
      return;
    }
    const lead = this.edgeInto(body, angle + turn * half * 3.2, reach, arena, this.edgePt);
    g.lineStyle(4, WARN, 0.42 + 0.28 * blink).lineBetween(body.x, body.y, lead.x, lead.y);
    g.fillStyle(LIGHT, 0.36 + 0.08 * blink).fillPoints(fillWedge(angle - half, angle + half), true);
    const core = this.edgeInto(body, angle, reach, arena, this.edgePt);
    g.lineStyle(8, 0xffffff, 0.62).lineBetween(body.x, body.y, core.x, core.y);
  }

  /** 몸에서 angle(바닥에 편 각) 쪽으로 결계 가장자리까지 */
  private edgeInto(body: Vec, angle: number, reach: number, arena: Arena | undefined, out: Vec): Vec {
    const dx = Math.cos(angle), dy = Math.sin(angle) * SQUASH;
    let far = reach;
    if (arena) {
      const px = (body.x - arena.x) / arena.rx, py = (body.y - arena.y) / arena.ry, qx = dx / arena.rx, qy = dy / arena.ry;
      const a = qx * qx + qy * qy, b = px * qx + py * qy, c = px * px + py * py - 1, root = b * b - a * c;
      if (root > 0) far = Math.max(0, (-b + Math.sqrt(root)) / a);
    }
    out.x = body.x + dx * far;
    out.y = body.y + dy * far;
    return out;
  }

  /** 돌진할 길. 길 위의 기둥에는 노란 고리가 뜬다 (들이받게 할 수 있다) */
  private ramPath(body: Vec, aim: Vec, pillars: readonly Pillar[], t: number, blink: number): void {
    const { distance, ry } = PILLAR_WARDEN.ram, g = this.ground, nx = -aim.y * ry, ny = aim.x * ry;
    const ex = body.x + aim.x * distance, ey = body.y + aim.y * distance, pts = this.ramPts;
    pts[0]!.x = body.x + nx; pts[0]!.y = body.y + ny;
    pts[1]!.x = ex + nx; pts[1]!.y = ey + ny;
    pts[2]!.x = ex - nx; pts[2]!.y = ey - ny;
    pts[3]!.x = body.x - nx; pts[3]!.y = body.y - ny;
    g.fillStyle(0xff5a4a, 0.1 + 0.16 * t).fillPoints(pts as Phaser.Math.Vector2[], true);
    g.lineStyle(3, 0xff7a5a, 0.4 + 0.5 * blink).lineBetween(body.x, body.y, ex, ey);
    for (const p of pillars) {
      const ahead = (p.x - body.x) * aim.x + (p.y - body.y) * aim.y, aside = Math.abs((p.x - body.x) * -aim.y + (p.y - body.y) * aim.x);
      if (ahead > 0 && ahead < distance && aside < PILLAR_WARDEN.pillar.body.ry) this.putRing(p.x, p.y, 130, 74, SAFE, 0.5 + 0.5 * blink);
    }
  }

  /** 기둥 공명선 예고: 기둥 사이를 잇는 보라·금빛 띠가 점점 굵어지며 터질 준비를 한다 */
  private tetherWarning(lines: readonly TetherLine[], t: number, blink: number): void {
    const g = this.ground, half = PILLAR_WARDEN.tether.halfWidth;
    for (const { from, to } of lines) {
      g.lineStyle(half * 2 * (0.45 + 0.55 * t), WARN, 0.14 + 0.2 * t).lineBetween(from.x, from.y, to.x, to.y);
      if (this.resonanceArt) this.tetherArt(from, to, 'tether-warning', half * (1.1 + 0.7 * t), 0.5 + 0.38 * blink);
      else g.lineStyle(6 + 8 * t, LIGHT, 0.45 + 0.45 * blink).lineBetween(from.x, from.y, to.x, to.y);
      this.putRing(from.x, from.y, 118, 66, WARN, 0.5 + 0.4 * blink);
    }
  }

  /** 공명선 폭발 섬광 */
  private drawTetherFlash(now: number): void {
    const flash = this.tetherFlash;
    if (!flash) return;
    const t = (now - flash.at) / TETHER_BURST_MS;
    if (t >= 1) { this.tetherFlash = undefined; return; }
    const fade = 1 - t, w = PILLAR_WARDEN.tether.halfWidth * 2 * (0.7 + 0.5 * t);
    this.ground.lineStyle(w, WARN, 0.55 * fade);
    this.air.lineStyle(18 * fade + 4, 0xffffff, 0.9 * fade);
    for (const { from, to } of flash.lines) {
      this.ground.lineBetween(from.x, from.y, to.x, to.y);
      if (this.resonanceArt) this.tetherArt(from, to, 'tether-burst', w * 1.65, fade, 16);
      else this.air.lineBetween(from.x, from.y - 36, to.x, to.y - 36);
    }
  }

  private tetherArt(from: Vec, to: Vec, frame: 'tether-warning' | 'tether-burst', height: number, alpha: number, lift = 0): void {
    const dx = to.x - from.x, dy = to.y - from.y;
    const art = this.tethers.next();
    if (art.frame.name !== frame) art.setFrame(frame);
    art.setPosition((from.x + to.x) / 2, (from.y + to.y) / 2 - lift)
      .setRotation(Math.atan2(dy, dx)).setDisplaySize(Math.hypot(dx, dy), height)
      .setAlpha(alpha).setDepth(GROUND + (lift ? 1 : 0.4));
  }

  /** 금 간 기둥 후려치기 예고: 원거리 공명선 + 기둥 강조 + 부채꼴 3줄 (가운데 핵심 파편은 금빛, 실제 사거리까지 길게 표시) */
  private shatterWarning(body: Vec, pillar: Pillar, aim: Vec, t: number, blink: number): void {
    const g = this.ground, base = Math.atan2(aim.y, aim.x), spread = PILLAR_WARDEN.shatter.spreadDeg * Math.PI / 180;
    if (Math.hypot(pillar.x - body.x, pillar.y - body.y) > 90) {
      g.lineStyle(12 * (0.5 + 0.5 * t), WARN, 0.24 + 0.22 * blink).lineBetween(body.x, body.y, pillar.x, pillar.y);
      g.lineStyle(4, SAFE, 0.55 + 0.35 * blink).lineBetween(body.x, body.y, pillar.x, pillar.y);
    }
    this.putRing(pillar.x, pillar.y, 132, 76, SAFE, 0.5 + 0.5 * blink);
    for (const offset of [-1, 0, 1]) {
      const a = base + offset * spread, len = 760 * (0.45 + 0.55 * t);
      const col = offset === 0 ? SAFE : WARN;
      g.lineStyle(offset === 0 ? 8 : 5, col, (offset === 0 ? 0.58 : 0.34) + 0.25 * blink)
        .lineBetween(pillar.x, pillar.y, pillar.x + Math.cos(a) * len, pillar.y + Math.sin(a) * len);
    }
  }

  /** 날아가는 돌파편: Graphics 대신 미리 구운 스프라이트로 그려 매 프레임 테셀레이션을 없앤다 */
  private drawShards(shards: readonly WardenShard[], now: number): void {
    const pulse = 0.88 + 0.12 * Math.sin(now / 55);
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i]!;
      const shadow = this.shardShadows[i] ?? (this.shardShadows[i] = this.scene.add.image(0, 0, SHARD_SHADOW_TEX).setDepth(GROUND + 0.1).setName('warden-shard-shadow'));
      shadow.setPosition(s.x, s.y).setScale(s.core ? 1 : 0.78);
      if (!shadow.visible) shadow.setVisible(true);
      const core = s.core && this.resonanceArt;
      const key = core ? WARDEN_RESONANCE_ART : HAWK_STONE_ART.key;
      const frame = core ? (pulse >= 0.94 ? 'core-pulse' : 'core-travel') : '__BASE';
      const body = this.shardBodies[i] ?? (this.shardBodies[i] = this.scene.add.image(0, 0, key, frame)
        .setOrigin(0.5).setDepth(900).setName('warden-shard'));
      if (body.texture.key !== key || body.frame.name !== frame) body.setTexture(key, frame);
      body.setOrigin(core ? 0.66 : 0.5, 0.5).setTint(core ? 0xffffff : 0xcdc7d9);
      const width = core ? 102 * pulse : 59;
      body.setPosition(s.x, s.y - 46).setRotation(Math.atan2(s.dy, s.dx))
        .setDisplaySize(width, width * body.frame.realHeight / body.frame.realWidth);
      if (!body.visible) body.setVisible(true);
    }
    for (let i = shards.length; i < this.shardBodies.length; i++) {
      if (this.shardBodies[i]!.visible) this.shardBodies[i]!.setVisible(false);
    }
    for (let i = shards.length; i < this.shardShadows.length; i++) {
      if (this.shardShadows[i]!.visible) this.shardShadows[i]!.setVisible(false);
    }
  }

  private drawImpacts(now: number): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const impact = this.impacts[i]!;
      if (now - impact.at >= BURST_MS[impact.frame]) this.impacts.splice(i, 1);
    }
    for (let i = 0; i < this.effects.length; i++) {
      const art = this.effects[i]!;
      const impact = this.impacts[i];
      if (!impact) {
        if (art.visible) art.setVisible(false);
        continue;
      }
      const t = (now - impact.at) / BURST_MS[impact.frame];
      const size = impact.frame === 'crumble' ? 160 : impact.frame === 'charge-parry' ? 132 : 112;
      art.setFrame(impact.frame).setPosition(impact.x, impact.y - (impact.frame === 'crumble' ? 78 - 35 * t : 0))
        .setDepth(impact.bodyDepth).setDisplaySize(size * (0.85 + 0.6 * t), size * (0.72 + 0.5 * t))
        .setAlpha(1 - t).setVisible(true);
    }
  }

  destroy(): void {
    this.clear();
    this.ground.destroy();
    this.shadeG.destroy();
    this.air.destroy();
    this.shockwave?.destroy();
    this.quakeEdge.destroy();
    this.quakeWave.destroy();
    this.chest.destroy();
    this.wake.destroy();
    this.tethers.destroy();
    for (const o of [...this.stones, ...this.eruptions, ...this.effects, ...this.rings, ...this.discs, ...this.shardBodies, ...this.shardShadows]) {
      o.destroy();
    }
    this.rings.length = 0;
    this.discs.length = 0;
    this.shardBodies.length = 0;
    this.shardShadows.length = 0;
  }
}
