import type Phaser from 'phaser';
import { PILLAR_WARDEN_ART, registerBossEffect } from '../bossEffectArt';
import type { Arena } from '../bossArena';
import { PILLAR_WARDEN, beamAt, type Pillar, type TetherLine } from '../pillarWarden';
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
const BURST_MS = { crumble: CRUMBLE_MS, collision: 380, parry: 280, 'charge-parry': 430 } as const;
type Burst = keyof typeof BURST_MS;
interface Impact extends Vec { at: number; frame: Burst; bodyDepth: number }

/** 석주 파수꾼의 그림: 솟는 기둥, 울림의 고리와 기둥 뒤의 안전한 그늘, 돌진할 길, 공명선, 돌파편, 열린 가슴의 빛, 무너지는 돌조각 */
export class PillarWardenPainter {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly artReady: boolean;
  private readonly effects: readonly Phaser.GameObjects.Image[];
  private readonly eruptions: readonly Phaser.GameObjects.Image[];
  private readonly shockwave: Phaser.GameObjects.Image;
  private readonly chest: Phaser.GameObjects.Image;
  private readonly wake: Phaser.GameObjects.Image;
  private readonly stones: readonly Phaser.GameObjects.Image[];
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
    this.ground = scene.add.graphics().setDepth(GROUND).setName('warden-ground');
    this.air = scene.add.graphics().setDepth(900).setName('warden-air');
    const ready = this.artReady = registerBossEffect(scene, PILLAR_WARDEN_ART);
    const piece = (name: string, frame: string) => scene.add.image(0, 0, ready ? PILLAR_WARDEN_ART : '__WHITE', ready ? frame : undefined)
      .setName(`warden-${name}`).setVisible(false);
    this.stones = Array.from({ length: Math.max(PILLAR_WARDEN.raise.max, PILLAR_WARDEN.stand.count) }, () => piece('pillar', 'pillar').setOrigin(0.5, 1));
    this.eruptions = this.stones.map(() => piece('eruption', 'eruption').setDepth(GROUND + 1).setOrigin(0.5, 0.76));
    this.effects = Array.from({ length: BURST_LIMIT }, () => piece('impact', 'collision'));
    this.shockwave = piece('shockwave', 'ring-start').setDepth(GROUND + 1);
    this.chest = piece('chest-light', 'chest');
    this.wake = piece('ram-wake', 'wake').setDepth(GROUND + 1);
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
    if (this.wake.visible) this.wake.setVisible(false);
    if (this.chest.visible) this.chest.setVisible(false);
  }

  clear(): void {
    this.settle();
    this.risen.clear();
    this.settledPillars.length = 0;
    this.impacts.length = 0;
    this.ringAt = undefined;
    this.tetherFlash = undefined;
    this.shockwave.setVisible(false);
    for (const art of [...this.stones, ...this.eruptions, ...this.effects]) art.setVisible(false);
  }

  draw({ body, height, aim, cast, pillars, shards, opened, arena, phase, quakeMs, ramWindupMs }: WardenView, now: number): void {
    this.settle();
    const elapsed = cast ? now - cast.at : 0, blink = 0.5 + 0.5 * Math.sin(now / 60);
    if ((cast?.skill === 'raise' || cast?.skill === 'stand') && cast.step === 'telegraph') {
      this.groundDirty = true;
      for (const p of cast.spots ?? []) this.raiseWarning(p, Math.min(1, elapsed / PILLAR_WARDEN[cast.skill].telegraphMs), blink);
    }
    const shining = cast?.skill === 'watch' && (cast.step === 'cast' || cast.step === 'turn');
    if (shining) { this.groundDirty = true; this.watchLight(body, pillars, arena, cast, elapsed, blink); }
    if (cast?.skill === 'quake' && cast.step === 'telegraph') {
      this.groundDirty = true;
      this.quakeWarning(body, pillars, arena, Math.min(1, elapsed / quakeMs), blink);
    }
    if (cast?.skill === 'tether' && cast.step === 'telegraph' && cast.tethers?.length) {
      this.groundDirty = true;
      this.tetherWarning(cast.tethers, Math.min(1, elapsed / PILLAR_WARDEN.tether.telegraphMs), blink);
    }
    if (cast?.skill === 'shatter' && cast.step === 'windup' && cast.targetPillar) {
      this.groundDirty = true;
      this.shatterWarning(cast.targetPillar, aim, Math.min(1, elapsed / PILLAR_WARDEN.shatter.windupMs), blink);
    }
    if (cast?.skill === 'fist' && phase === 2 && cast.step === 'windup' && (cast.strike ?? 0) === PILLAR_WARDEN.fist.combo.length - 1) {
      this.groundDirty = true;
      const t = Math.min(1, elapsed / PILLAR_WARDEN.fist.combo[2]!.windupMs), { reach, rx, ry } = PILLAR_WARDEN.fist;
      const sx = body.x + aim.x * reach, sy = body.y + aim.y * reach * 0.7;
      this.ground.fillStyle(0xff4c3b, 0.14 + 0.22 * t).fillEllipse(sx, sy, rx * 2.2 * t, ry * 2.2 * t);
      this.ground.lineStyle(4, 0xff705a, 0.55 + 0.4 * blink).strokeEllipse(sx, sy, rx * 2.2, ry * 2.2, 28);
    }
    if (cast?.skill === 'ram' && cast.step === 'windup') {
      this.groundDirty = true;
      this.ramPath(body, aim, pillars, Math.min(1, elapsed / ramWindupMs), blink);
    }
    if (this.tetherFlash) { this.groundDirty = true; this.airDirty = true; this.drawTetherFlash(now); }
    if (shards.length) { this.groundDirty = true; this.airDirty = true; this.drawShards(shards, now); }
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
      if (this.shockwave.visible) this.shockwave.setVisible(false);
      return;
    }
    const t = (now - ring.at) / RING_MS;
    if (t >= 1) {
      this.ringAt = undefined;
      if (this.shockwave.visible) this.shockwave.setVisible(false);
      return;
    }
    const size = 160 + 1340 * t;
    this.shockwave.setFrame(t < 0.23 ? 'ring-start' : t < 0.67 ? 'ring-wave' : 'ring-fade')
      .setPosition(ring.x, ring.y).setDisplaySize(size, size * SQUASH).setAlpha(1 - t * 0.92).setVisible(true);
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

  /** 기둥이 솟을 자리 */
  private raiseWarning({ x, y }: Vec, t: number, blink: number): void {
    const { rx, ry } = PILLAR_WARDEN.raise, g = this.ground;
    g.fillStyle(WARN, 0.12 + 0.22 * t).fillEllipse(x, y, rx * 2 * t, ry * 2 * t);
    g.lineStyle(4, WARN, 0.5 + 0.5 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 울림: 결계 테두리 경고선과 안쪽으로 모이는 파동 링으로 전체 오버드로우를 피하고, 성한 기둥 뒤 노란 그늘을 강조한다 */
  private quakeWarning(body: Vec, pillars: readonly Pillar[], arena: Arena | undefined, t: number, blink: number): void {
    const g = this.ground;
    if (arena) {
      g.lineStyle(18, WARN, 0.14 + 0.24 * t).strokeEllipse(arena.x, arena.y, arena.rx * 1.94, arena.ry * 1.94, 36);
      const wave = 1 - t * 0.72;
      g.lineStyle(5, WARN, 0.3 + 0.4 * blink).strokeEllipse(arena.x, arena.y, arena.rx * 2 * wave, arena.ry * 2 * wave, 36);
    }
    g.lineStyle(5, WARN, 0.4 + 0.5 * blink).strokeEllipse(body.x, body.y, 320 * (1 - t) + 90, (320 * (1 - t) + 90) * SQUASH, 28);
    this.shade(body, pillars, t, blink);
  }

  /** 성한 기둥 뒤의 안전한 그늘 */
  private shade(body: Vec, pillars: readonly Pillar[], t: number, blink: number): void {
    const g = this.ground, { length, halfWidth } = PILLAR_WARDEN.shelter, corners = this.shadePts;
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
      g.fillStyle(SAFE, 0.24 + 0.14 * t).fillPoints(corners as unknown as Phaser.Math.Vector2[], true);
      g.lineStyle(3, SAFE, 0.6 + 0.3 * blink).strokePoints(corners as unknown as Phaser.Math.Vector2[], true, true);
    }
  }

  /** 살피는 빛: 발치에 고인 빛, 도는 빛줄기, 곧 쓸고 갈 예고선, 성한 기둥의 그늘 */
  private watchLight(body: Vec, pillars: readonly Pillar[], arena: Arena | undefined, cast: Readonly<WardenCast>, elapsed: number, blink: number): void {
    const g = this.ground, { foot, castMs, halfDeg } = PILLAR_WARDEN.watch, t = cast.step === 'cast' ? Math.min(1, elapsed / castMs) : 1;
    g.fillStyle(LIGHT, 0.1 + 0.2 * t).fillEllipse(body.x, body.y, foot * 2 * t, foot * 2 * SQUASH * t);
    g.lineStyle(4, WARN, 0.5 + 0.4 * blink).strokeEllipse(body.x, body.y, foot * 2, foot * 2 * SQUASH, 28);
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
      if (ahead > 0 && ahead < distance && aside < PILLAR_WARDEN.pillar.body.ry) g.lineStyle(5, SAFE, 0.5 + 0.5 * blink).strokeEllipse(p.x, p.y, 130, 74, 24);
    }
  }

  /** 기둥 공명선 예고: 기둥 사이를 잇는 보라·금빛 띠가 점점 굵어지며 터질 준비를 한다 */
  private tetherWarning(lines: readonly TetherLine[], t: number, blink: number): void {
    const g = this.ground, half = PILLAR_WARDEN.tether.halfWidth;
    for (const { from, to } of lines) {
      g.lineStyle(half * 2 * (0.45 + 0.55 * t), WARN, 0.14 + 0.2 * t).lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(6 + 8 * t, LIGHT, 0.45 + 0.45 * blink).lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(4, WARN, 0.5 + 0.4 * blink).strokeEllipse(from.x, from.y, 118, 66);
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
      this.air.lineBetween(from.x, from.y - 36, to.x, to.y - 36);
    }
  }

  /** 금 간 기둥 후려치기 예고: 기둥 강조 + 부채꼴 3줄 (가운데 핵심 파편은 금빛) */
  private shatterWarning(pillar: Pillar, aim: Vec, t: number, blink: number): void {
    const g = this.ground, base = Math.atan2(aim.y, aim.x), spread = PILLAR_WARDEN.shatter.spreadDeg * Math.PI / 180;
    g.lineStyle(5, SAFE, 0.5 + 0.5 * blink).strokeEllipse(pillar.x, pillar.y, 132, 76);
    for (const offset of [-1, 0, 1]) {
      const a = base + offset * spread, len = 460 * (0.4 + 0.6 * t);
      const col = offset === 0 ? SAFE : WARN;
      g.lineStyle(offset === 0 ? 8 : 5, col, (offset === 0 ? 0.55 : 0.32) + 0.25 * blink)
        .lineBetween(pillar.x, pillar.y, pillar.x + Math.cos(a) * len, pillar.y + Math.sin(a) * len);
    }
  }

  /** 날아가는 돌파편: 일반 파편은 어두운 암석, 가운데 핵심 파편은 금빛 후광과 꼬리 */
  private drawShards(shards: readonly WardenShard[], now: number): void {
    if (!shards.length) return;
    const g = this.ground, air = this.air, pulse = 0.8 + 0.2 * Math.sin(now / 55);
    for (const s of shards) {
      g.fillStyle(0x140e1a, 0.38).fillEllipse(s.x, s.y, s.core ? 62 : 48, s.core ? 24 : 18);
      const vy = s.y - 46, tx = s.x - s.dx * 42, ty = vy - s.dy * 42;
      if (s.core) {
        air.lineStyle(18, SAFE, 0.35 * pulse).lineBetween(tx, ty, s.x, vy);
        air.lineStyle(7, 0xffffff, 0.85).lineBetween(tx * 0.5 + s.x * 0.5, ty * 0.5 + vy * 0.5, s.x, vy);
        air.fillStyle(SAFE, 0.95).fillCircle(s.x, vy, 20 * pulse);
        air.fillStyle(0xffffff, 0.95).fillCircle(s.x, vy, 10);
      } else {
        air.lineStyle(10, 0x8e86a8, 0.35).lineBetween(tx, ty, s.x, vy);
        air.fillStyle(0x5c576e, 0.95).fillCircle(s.x, vy, 15);
        air.lineStyle(3, 0xc8c0df, 0.8).strokeCircle(s.x, vy, 15);
      }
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
}
