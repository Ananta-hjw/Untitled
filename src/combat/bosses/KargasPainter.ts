import type Phaser from 'phaser';
import type { Arena } from '../bossArena';
import { FlamePool } from '../flameArt';
import { KARGAS, fissureLine, ringOrder, wallEnds, type FireTrail, type FireWall, type HornFire } from '../kargas';
import type { Vec } from './BossSkills';
import type { FireRock, KargasCast } from './KargasSkills';

/** 그림이 보는 카르가스의 지금 */
export interface KargasView {
  body: Vec;
  height: number;
  aim: Vec;
  facing: Vec;
  cast?: Readonly<KargasCast>;
  fire: HornFire;
  rocks: readonly FireRock[];
  trails: readonly FireTrail[];
  wall?: FireWall;
  arena?: Arena;
  /** 결계 가장자리가 타는지 */
  edge: boolean;
  opened: boolean;
  phase: 1 | 2;
}

const K = KARGAS;
const GROUND = -45;
const SQUASH = 0.6;
const HOT = 0xff5a22;
const GLOW = 0xffb04a;
const WARN = 0xb48cff;
const SAFE = 0xffe2a0;
const BURST_MS = { ring: 460, echo: 420, cold: 620, stagger: 420 } as const;
type Burst = keyof typeof BURST_MS;
const SPARK_MS = 340;
const EDGE_FLAMES = 34;
const ROCK_HEIGHT = 58;
const HORN_STEPS = 13;

/** 카르가스의 그림: 두 뿔과 네 칸의 불, 불고리와 안전한 품, 돌진할 길, 불벽, 불바위, 타는 가장자리. 전용 원화 전까지 코드로 그린다 */
export class KargasPainter {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly horns: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly flames: FlamePool;
  private bursts: Array<Vec & { kind: Burst; at: number }> = [];
  private readonly sparkles: Array<Vec & { at: number }> = [];

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(GROUND).setName('kargas-ground');
    this.horns = scene.add.graphics().setName('kargas-horns');
    this.air = scene.add.graphics().setName('kargas-air');
    this.flames = new FlamePool(scene);
  }

  burst(kind: Burst, at: Vec, now: number): void {
    this.bursts.push({ x: at.x, y: at.y, kind, at: now });
  }

  sparks(at: Vec, now: number): void {
    if (this.sparkles.length >= 6) this.sparkles.shift();
    this.sparkles.push({ x: at.x, y: at.y, at: now });
  }

  /** 기술이 끊기거나 끝났다: 예고만 지운다 (다음 draw가 뿔과 가장자리는 다시 그린다) */
  settle(): void { this.ground.clear(); }

  clear(): void {
    this.ground.clear();
    this.horns.clear();
    this.air.clear();
    this.flames.clear();
    this.bursts = [];
    this.sparkles.length = 0;
  }

  draw(view: KargasView, now: number): void {
    const g = this.ground.clear(), air = this.air.clear().setDepth(view.body.y + 6);
    this.flames.begin();
    if (view.edge && view.arena) this.edge(g, view.arena, now);
    for (const trail of view.trails) this.trail(g, trail, now);
    if (view.cast) this.telegraph(g, view, view.cast, now);
    if (view.wall && view.arena) this.wall(g, view.wall, view.arena, now);
    for (const rock of view.rocks) this.rock(g, air, rock, now);
    this.drawHorns(view, now);
    this.drawBursts(g, view, now);
    this.drawSparks(air, now);
    this.flames.end();
  }

  /** 결계 가장자리의 불: 안쪽 경계가 어디까지 탔는지 보인다 */
  private edge(g: Phaser.GameObjects.Graphics, arena: Arena, now: number): void {
    const from = K.edge.from, beat = 0.5 + 0.5 * Math.sin(now / 210);
    const mid = (1 + from) / 2, width = arena.ry * (1 - from);
    g.lineStyle(width, HOT, 0.2 + 0.05 * beat).strokeEllipse(arena.x, arena.y, arena.rx * 2 * mid, arena.ry * 2 * mid, 64);
    g.lineStyle(4, GLOW, 0.6 + 0.25 * beat).strokeEllipse(arena.x, arena.y, arena.rx * 2 * from, arena.ry * 2 * from, 64);
    for (let i = 0; i < EDGE_FLAMES; i++) {
      const a = i / EDGE_FLAMES * Math.PI * 2, reach = mid + (i % 3 - 1) * 0.05;
      this.flames.at(arena.x + Math.cos(a) * arena.rx * reach, arena.y + Math.sin(a) * arena.ry * reach + 8, 66 + i % 4 * 13, now);
    }
  }

  private telegraph(g: Phaser.GameObjects.Graphics, { body, aim, phase, arena }: KargasView, cast: Readonly<KargasCast>, now: number): void {
    const elapsed = now - cast.at, side = phase === 2 ? 1 : 0;
    if (cast.skill === 'ring') {
      const whole = cast.step === 'echo' ? K.ring.echoMs : K.ring.telegraphMs[side]!, inner = ringOrder(phase, cast.fury)[cast.round] === 'inner';
      if (cast.step === 'recover') return;
      if (inner) {
        const t = cast.step === 'cast' ? 0 : Math.min(1, elapsed / whole), { rx, ry } = K.ring.echo;
        g.fillStyle(WARN, 0.14 + 0.24 * t).fillEllipse(body.x, body.y, rx * 2 * t, ry * 2 * t);
        g.lineStyle(4, WARN, 0.9).strokeEllipse(body.x, body.y, rx * 2, ry * 2);
      } else {
        const t = cast.step === 'cast' ? 0 : Math.min(1, elapsed / whole), { rx, ry } = K.ring.inner;
        // 터질 땅은 바깥 전부: 품 둘레에 굵은 띠를 겹쳐 바깥으로 번져 가게 한다.
        const reach = arena ? arena.rx * 1.1 : 700;
        for (let i = 0; i < 5; i++) {
          const at = rx + (reach - rx) * (i + 0.5) / 5;
          if (cast.step !== 'cast' && t * 5 >= i) g.lineStyle((reach - rx) / 5 * SQUASH, HOT, 0.13 + 0.12 * t).strokeEllipse(body.x, body.y, at * 2, at * 2 * SQUASH, 64);
        }
        g.fillStyle(SAFE, 0.16).fillEllipse(body.x, body.y, rx * 2, ry * 2);
        g.lineStyle(5, SAFE, 0.65 + 0.3 * Math.sin(now / 90)).strokeEllipse(body.x, body.y, rx * 2, ry * 2, 48);
      }
    }
    if (cast.cleaves && cast.step === 'windup' && arena) {
      const blows = K.flurry.blows[side]!, t = Math.min(1, elapsed / blows[blows.length - 1]!.windupMs);
      this.fissure(g, body, aim, arena, t, now);
    }
    if (cast.skill === 'charge' && (cast.step === 'windup' || cast.step === 'turn')) {
      const length = 560, wide = K.charge.ry * 0.9;
      g.fillStyle(0xff4030, 0.2);
      g.fillPoints([
        { x: body.x - aim.y * wide, y: body.y + aim.x * wide * SQUASH }, { x: body.x + aim.y * wide, y: body.y - aim.x * wide * SQUASH },
        { x: body.x + aim.x * length + aim.y * wide * 0.7, y: body.y + aim.y * length - aim.x * wide * 0.7 * SQUASH },
        { x: body.x + aim.x * length - aim.y * wide * 0.7, y: body.y + aim.y * length + aim.x * wide * 0.7 * SQUASH },
      ] as Phaser.Math.Vector2[], true);
    }
    if (cast.skill === 'clash' && cast.step === 'windup') {
      const t = Math.min(1, elapsed / K.clash.shoveMs[cast.round]!), r = 150 - 70 * t;
      g.lineStyle(6, GLOW, 0.4 + 0.5 * t).strokeEllipse(body.x + aim.x * 70, body.y + aim.y * 50, r * 2, r * 2 * SQUASH);
    }
  }

  /** 땅 가르기가 뻗을 줄: 금이 몸에서 끝으로 번져 간다 */
  private fissure(g: Phaser.GameObjects.Graphics, body: Vec, aim: Vec, arena: Arena, t: number, now: number): void {
    const { from, to } = fissureLine(body, aim, arena), dx = to.x - from.x, dy = (to.y - from.y) / SQUASH, length = Math.hypot(dx, dy) || 1;
    const wide = K.fissure.halfWidth, nx = -dy / length * wide, ny = dx / length * wide * SQUASH;
    const band = (reach: number) => [
      { x: from.x + nx, y: from.y + ny }, { x: from.x + (to.x - from.x) * reach + nx, y: from.y + (to.y - from.y) * reach + ny },
      { x: from.x + (to.x - from.x) * reach - nx, y: from.y + (to.y - from.y) * reach - ny }, { x: from.x - nx, y: from.y - ny },
    ] as Phaser.Math.Vector2[];
    g.fillStyle(WARN, 0.16).fillPoints(band(1), true);
    g.lineStyle(4, WARN, 0.6 + 0.3 * Math.sin(now / 70)).strokePoints(band(1), true, true);
    g.fillStyle(HOT, 0.3).fillPoints(band(t), true);
  }

  /** 바닥에 남은 불. 꺼질 때가 가까우면 사그라든다 */
  private trail(g: Phaser.GameObjects.Graphics, { from, to, until }: FireTrail, now: number): void {
    const fade = Math.min(1, Math.max(0, (until - now) / 600)), length = Math.hypot(to.x - from.x, to.y - from.y), count = Math.max(1, Math.round(length / 78));
    g.lineStyle(K.trail.halfWidth * 2 * 0.8, HOT, 0.22 * fade).lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(10, GLOW, 0.5 * fade).lineBetween(from.x, from.y, to.x, to.y);
    for (let i = 0; i <= count; i++) this.flames.at(from.x + (to.x - from.x) * i / count, from.y + (to.y - from.y) * i / count + 8, (58 + i % 3 * 14) * fade, now);
  }

  private wall(g: Phaser.GameObjects.Graphics, wall: FireWall, arena: Arena, now: number): void {
    const [a, b] = wallEnds(wall, arena), length = Math.hypot(b.x - a.x, b.y - a.y), count = Math.max(2, Math.round(length / 42));
    g.lineStyle(46, HOT, 0.26).lineBetween(a.x, a.y, b.x, b.y).lineStyle(14, GLOW, 0.4).lineBetween(a.x, a.y, b.x, b.y);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      this.flames.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 10, 118 + (i % 3) * 22, now);
    }
  }

  private rock(g: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics, rock: FireRock, now: number): void {
    const y = rock.y - ROCK_HEIGHT, spin = now / 90;
    g.fillStyle(0x140c0a, 0.36).fillEllipse(rock.x, rock.y, 74, 28);
    for (let i = 1; i <= 4; i++) air.fillStyle(i < 3 ? GLOW : HOT, 0.42 - i * 0.08).fillCircle(rock.x - rock.dx * i * 21, y - rock.dy * i * 21, 27 - i * 4);
    air.fillStyle(0x3a2622, 1).fillCircle(rock.x, y, 28).fillStyle(0x5e3b30, 1).fillCircle(rock.x - 6, y - 7, 19);
    for (let i = 0; i < 3; i++) air.fillStyle(GLOW, 0.95).fillCircle(rock.x + Math.cos(spin + i * 2.1) * 15, y + Math.sin(spin + i * 2.1) * 15, 5);
  }

  /** 두 뿔: 네 칸이 뿌리에서 끝으로 차오른다. 다 꺼지면 검게 식는다 */
  private drawHorns({ body, height, facing, cast, fire, opened }: KargasView, now: number): void {
    const g = this.horns.clear();
    const back = facing.y < -0.3, low = opened || cast?.skill === 'clash' || cast?.skill === 'charge';
    const side = Math.abs(facing.x), hx = body.x + facing.x * height * 0.25, hy = body.y - height * (low ? 0.54 : 0.66) + facing.y * height * 0.05;
    // 등을 보일 때는 뿔이 머리 뒤에 숨는다.
    g.setDepth(body.y + (back ? -1 : 2));
    const size = height * 0.3;
    for (const sign of [-1, 1] as const) {
      const snapped = fire.broken && sign === 1, whole = snapped ? 0.42 : 1;
      const rootX = hx + sign * height * (0.1 - side * 0.025), reach = size * (0.62 - side * 0.2);
      // 바깥으로 벌어졌다가 안으로 휘어 올라가는 뿔
      const at = (t: number) => ({ x: rootX + sign * reach * Math.sin(t * 2.3) + facing.x * size * 0.2 * t, y: hy - size * t * 1.02, r: height * (0.034 * (1 - t) + 0.007) });
      for (const outline of [3.5, 0]) {
        for (let i = 0; i <= HORN_STEPS; i++) {
          const t = i / HORN_STEPS * whole, { x, y, r } = at(t), lit = t * K.horn.cells < fire.cells;
          g.fillStyle(outline ? 0x120c0c : lit ? HOT : 0x4a3e3e, 1).fillCircle(x, y, r + outline);
          if (!outline && lit) g.fillStyle(0xffe08a, 0.7 + 0.25 * Math.sin(now / 80 + i)).fillCircle(x, y, r * 0.5);
        }
      }
      const tip = at(whole);
      if (snapped) g.fillStyle(0xb09a8c, 1).fillCircle(tip.x, tip.y, tip.r);
      if (fire.cells > 0 && !back) this.flames.at(tip.x, tip.y + 10, 30 + fire.cells * (fire.full ? 15 : 9), now, body.y + 3);
    }
  }

  private drawBursts(g: Phaser.GameObjects.Graphics, { arena }: KargasView, now: number): void {
    this.bursts = this.bursts.filter(b => now - b.at < BURST_MS[b.kind]);
    for (const { kind, x, y, at } of this.bursts) {
      const t = (now - at) / BURST_MS[kind], fade = 1 - t;
      if (kind === 'ring') {
        const from = K.ring.inner.rx, reach = arena ? arena.rx * 1.1 : 700, r = from + (reach - from) * t;
        g.lineStyle(90 * fade + 10, HOT, 0.6 * fade).strokeEllipse(x, y, r * 2, r * 2 * SQUASH, 64);
        for (let i = 0; i < 18; i++) {
          const a = i / 18 * Math.PI * 2;
          this.flames.at(x + Math.cos(a) * r, y + Math.sin(a) * r * SQUASH, 130 * fade, now);
        }
      } else if (kind === 'echo') {
        const { rx, ry } = K.ring.echo;
        g.fillStyle(HOT, 0.55 * fade).fillEllipse(x, y, rx * 2, ry * 2);
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.8 : 0.4;
          this.flames.at(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, 150 * fade, now);
        }
      } else {
        const r = kind === 'cold' ? 260 : 170;
        g.lineStyle(10 * fade, kind === 'cold' ? 0xd8dde6 : GLOW, 0.8 * fade).strokeEllipse(x, y, r * 2 * t, r * 2 * t * SQUASH, 48);
      }
    }
  }

  private drawSparks(air: Phaser.GameObjects.Graphics, now: number): void {
    for (const { x, y, at } of this.sparkles) {
      const t = (now - at) / SPARK_MS;
      if (t < 0 || t >= 1) continue;
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + 0.3, r = 18 + 78 * t;
        air.fillStyle(i % 2 ? 0xffe08a : HOT, 1 - t).fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.75 + 26 * t * t, 6 * (1 - t) + 1);
      }
    }
  }
}
