import type Phaser from 'phaser';
import type { Arena } from '../bossArena';
import { PILLAR_WARDEN, type Pillar } from '../pillarWarden';
import type { Vec } from './BossSkills';
import type { WardenCast } from './PillarWardenSkills';

/** 기둥 그림의 텍스처 (성소의 연출 world/stages/sanctumArt.ts가 불러 둔다) */
export const WARDEN_PILLAR_ART = { whole: 'sanctum-pillar', cracked: 'sanctum-pillar-cracked' } as const;

/** 그림이 보는 석주 파수꾼의 지금 */
export interface WardenView {
  body: Vec;
  height: number;
  aim: Vec;
  cast?: Readonly<WardenCast>;
  pillars: readonly Pillar[];
  opened: boolean;
  arena?: Arena;
  phase: 1 | 2;
}

const GROUND = -45;
const SQUASH = 0.6;
const WARN = 0xb48cff;
const SAFE = 0xffe2a0;
const PILLAR_SCALE = 1.05;
const RISE_MS = 160;
const CRUMBLE_MS = 420;
const RING_MS = 520;
const SHARDS = 7;

/** 석주 파수꾼의 그림: 솟는 기둥, 울림의 고리와 기둥 뒤의 안전한 그늘, 돌진할 길, 열린 가슴의 빛, 무너지는 돌조각 */
export class PillarWardenPainter {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly stones: readonly Phaser.GameObjects.Image[];
  /** 기둥이 처음 보인 때 (솟아오르는 그림) */
  private readonly risen = new Map<Pillar, number>();
  private readonly falls: { x: number; y: number; at: number }[] = [];
  private ringAt?: { x: number; y: number; at: number };

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(GROUND).setName('warden-ground');
    this.air = scene.add.graphics().setName('warden-air');
    const key = scene.textures.exists(WARDEN_PILLAR_ART.whole) ? WARDEN_PILLAR_ART.whole : '__WHITE';
    this.stones = Array.from({ length: PILLAR_WARDEN.raise.max }, () => scene.add.image(0, 0, key).setOrigin(0.5, 1).setVisible(false).setName('warden-pillar'));
  }

  /** 기둥이 무너진다 */
  crumble(pillars: readonly Vec[], now: number): void {
    for (const { x, y } of pillars) this.falls.push({ x, y, at: now });
  }

  ring(at: Vec, now: number): void {
    this.ringAt = { x: at.x, y: at.y, at: now };
  }

  /** 기술이 끊기거나 끝났다: 예고 그림만 지운다 (다음 draw가 기둥은 다시 그린다) */
  settle(): void {
    this.ground.clear();
    this.air.clear();
  }

  clear(): void {
    this.settle();
    this.risen.clear();
    this.falls.length = 0;
    this.ringAt = undefined;
    for (const stone of this.stones) stone.setVisible(false);
  }

  draw({ body, height, aim, cast, pillars, opened, arena, phase }: WardenView, now: number): void {
    const g = this.ground.clear(), elapsed = cast ? now - cast.at : 0, blink = 0.5 + 0.5 * Math.sin(now / 60);
    this.air.clear().setDepth(body.y + 2);
    if (cast?.skill === 'raise' && cast.step === 'telegraph') {
      for (const p of cast.spots ?? []) this.raiseWarning(p, Math.min(1, elapsed / PILLAR_WARDEN.raise.telegraphMs), blink);
    }
    if (cast?.skill === 'quake' && cast.step === 'telegraph') {
      const whole = cast.strike ? PILLAR_WARDEN.quake.secondMs : PILLAR_WARDEN.quake.telegraphMs;
      this.quakeWarning(body, pillars, arena, Math.min(1, elapsed / whole), blink);
    }
    if (cast?.skill === 'ram' && cast.step === 'windup') this.ramPath(body, aim, pillars, Math.min(1, elapsed / PILLAR_WARDEN.ram.windupMs), blink);
    if (opened) this.openChest(body, height, now);
    if (this.ringAt) {
      const t = (now - this.ringAt.at) / RING_MS;
      if (t >= 1) this.ringAt = undefined;
      else g.lineStyle(16 * (1 - t) + 3, 0xd9ccff, 0.8 * (1 - t)).strokeEllipse(this.ringAt.x, this.ringAt.y, 1500 * t, 1500 * t * SQUASH);
    }
    this.drawPillars(pillars, now, phase);
    this.drawFalls(now);
  }

  private drawPillars(pillars: readonly Pillar[], now: number, phase: 1 | 2): void {
    for (const p of this.risen.keys()) if (!pillars.includes(p)) this.risen.delete(p);
    this.stones.forEach((stone, i) => {
      const p = pillars[i];
      stone.setVisible(!!p);
      if (!p) return;
      if (!this.risen.has(p)) this.risen.set(p, now);
      const rise = Math.min(1, (now - this.risen.get(p)!) / RISE_MS);
      if (stone.texture.key !== '__WHITE') stone.setTexture(p.cracked ? WARDEN_PILLAR_ART.cracked : WARDEN_PILLAR_ART.whole);
      stone.setPosition(p.x, p.y + 20).setDepth(p.y).setScale(PILLAR_SCALE, PILLAR_SCALE * (0.2 + 0.8 * rise)).setTint(p.cracked ? 0xb9a9a0 : phase === 2 ? 0xe9e2ff : 0xffffff);
    });
  }

  /** 기둥이 솟을 자리 */
  private raiseWarning({ x, y }: Vec, t: number, blink: number): void {
    const { rx, ry } = PILLAR_WARDEN.raise, g = this.ground;
    g.fillStyle(WARN, 0.12 + 0.22 * t).fillEllipse(x, y, rx * 2 * t, ry * 2 * t);
    g.lineStyle(4, WARN, 0.5 + 0.5 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 울림: 결계 전체가 물들고, 성한 기둥 뒤에만 노란 그늘이 남는다 */
  private quakeWarning(body: Vec, pillars: readonly Pillar[], arena: Arena | undefined, t: number, blink: number): void {
    const g = this.ground;
    if (arena) g.fillStyle(WARN, 0.06 + 0.16 * t).fillEllipse(arena.x, arena.y, arena.rx * 2, arena.ry * 2);
    g.lineStyle(5, WARN, 0.4 + 0.5 * blink).strokeEllipse(body.x, body.y, 320 * (1 - t) + 90, (320 * (1 - t) + 90) * SQUASH);
    const { length, halfWidth } = PILLAR_WARDEN.shelter;
    for (const p of pillars) {
      if (p.cracked) continue;
      const dx = p.x - body.x, dy = (p.y - body.y) / SQUASH, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const at = (along: number, aside: number): Vec => ({ x: p.x + ux * along - uy * aside, y: p.y + (uy * along + ux * aside) * SQUASH });
      const corners = [at(10, -halfWidth), at(length, -halfWidth), at(length, halfWidth), at(10, halfWidth)] as const;
      g.fillStyle(SAFE, 0.24 + 0.14 * t).fillPoints(corners as unknown as Phaser.Math.Vector2[], true);
      g.lineStyle(3, SAFE, 0.6 + 0.3 * blink).strokePoints(corners as unknown as Phaser.Math.Vector2[], true, true);
    }
  }

  /** 돌진할 길. 길 위의 기둥에는 노란 고리가 뜬다 (들이받게 할 수 있다) */
  private ramPath(body: Vec, aim: Vec, pillars: readonly Pillar[], t: number, blink: number): void {
    const { distance, ry } = PILLAR_WARDEN.ram, g = this.ground, nx = -aim.y * ry, ny = aim.x * ry;
    const end = { x: body.x + aim.x * distance, y: body.y + aim.y * distance };
    g.fillStyle(0xff5a4a, 0.1 + 0.16 * t).fillPoints([
      { x: body.x + nx, y: body.y + ny }, { x: end.x + nx, y: end.y + ny }, { x: end.x - nx, y: end.y - ny }, { x: body.x - nx, y: body.y - ny },
    ] as Phaser.Math.Vector2[], true);
    g.lineStyle(3, 0xff7a5a, 0.4 + 0.5 * blink).lineBetween(body.x, body.y, end.x, end.y);
    for (const p of pillars) {
      const ahead = (p.x - body.x) * aim.x + (p.y - body.y) * aim.y, aside = Math.abs((p.x - body.x) * -aim.y + (p.y - body.y) * aim.x);
      if (ahead > 0 && ahead < distance && aside < PILLAR_WARDEN.pillar.body.ry) g.lineStyle(5, SAFE, 0.5 + 0.5 * blink).strokeEllipse(p.x, p.y, 130, 74);
    }
  }

  /** 열린 가슴에서 새어 나오는 빛 */
  private openChest(body: Vec, height: number, now: number): void {
    const y = body.y - height * 0.5, pulse = 1 + 0.12 * Math.sin(now / 90);
    this.air.fillStyle(0xffb84a, 0.22).fillCircle(body.x, y, 58 * pulse);
    this.air.fillStyle(0xffd98a, 0.45).fillCircle(body.x, y, 34 * pulse);
    this.air.fillStyle(0xfff6d8, 0.9).fillCircle(body.x, y, 15 * pulse);
  }

  private drawFalls(now: number): void {
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i]!, t = (now - f.at) / CRUMBLE_MS;
      if (t >= 1) { this.falls.splice(i, 1); continue; }
      for (let n = 0; n < SHARDS; n++) {
        const angle = n * 2.4, size = (20 - n * 1.4) * (1 - t * 0.6);
        this.air.fillStyle(n % 2 ? 0x79817f : 0x9aa29d, 1 - t)
          .fillRect(f.x + Math.cos(angle) * (24 + 90 * t) - size / 2, f.y - 130 + n * 18 + 150 * t * t + Math.sin(angle) * 20 * t, size, size);
      }
    }
  }
}
