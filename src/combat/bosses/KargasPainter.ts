import type Phaser from 'phaser';
import type { Arena } from '../bossArena';
import { KargasRockImages, KargasSkillImages, KargasWallImages, KARGAS_ROCK_HEIGHT } from '../KargasFireArt';
import { FlamePool } from '../flameArt';
import { KARGAS, fissureLine, ringOrder, wallEnds, type FireTrail, type FireWall, type HornFire } from '../kargas';
import type { MonsterSprite } from '../MonsterSprite';
import { ringStrips } from '../ringStrips';
import { bakeTexture } from '../../world/bakedTexture';
import type { Vec } from './BossSkills';
import type { FireRock, KargasCast, SiphonEmber } from './KargasSkills';

/** 그림이 보는 카르가스의 지금 */
export interface KargasView {
  body: Vec;
  sprite?: MonsterSprite;
  aim: Vec;
  cast?: Readonly<KargasCast>;
  fire: HornFire;
  rocks: readonly FireRock[];
  embers: readonly SiphonEmber[];
  trails: readonly FireTrail[];
  wall?: FireWall;
  arena?: Arena;
  /** 결계 가장자리가 타는지 */
  edge: boolean;
  phase: 1 | 2;
}

const K = KARGAS;
const GROUND = -45;
const SQUASH = 0.6;
const HOT = 0xff5a22;
const GLOW = 0xffb04a;
const WARN = 0xb48cff;
const SAFE = 0xffe2a0;
const BURST_MS = { ring: 460, echo: 420, leap: 480, backfire: 650, 'ember-cut': 280, cold: 620, stagger: 420 } as const;
type Burst = keyof typeof BURST_MS;
const SPARK_MS = 340;
const EDGE_FLAMES = 18;
const EDGE_BAKE = 0.5;
/** 보스가 나타난 뒤 가장자리 불 그림을 구울 때까지 (장면이 한창 몰리는 순간을 피한다) */
const EDGE_BAKE_DELAY_MS = 700;
const EDGE_ROW = 32;

/** 카르가스의 그림: 두 뿔과 네 칸의 불, 불고리와 안전한 품, 돌진할 길, 불벽, 불바위, 타는 가장자리. */
export class KargasPainter {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly horns: Phaser.GameObjects.Graphics;
  private readonly hornPoint: Vec = { x: 0, y: 0 };
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly flames: FlamePool;
  private readonly wallImages: KargasWallImages;
  private readonly rockImages: KargasRockImages;
  private readonly art: KargasSkillImages;
  private readonly bursts: Array<Vec & { kind: Burst; at: number }> = [];
  private readonly sparkles: Array<Vec & { at: number }> = [];
  private edgeRing?: Phaser.GameObjects.Container;
  private edgeRingKey = '';
  private edgeBakeAt?: number;
  private cachedWall?: { wall: FireWall; arena: Arena; ends: [Vec, Vec] };
  private airDirty = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ground = scene.add.graphics().setDepth(GROUND).setName('kargas-ground');
    this.horns = scene.add.graphics().setName('kargas-horns');
    this.air = scene.add.graphics().setName('kargas-air');
    this.flames = new FlamePool(scene);
    this.wallImages = new KargasWallImages(scene);
    this.rockImages = new KargasRockImages(scene, false);
    this.art = new KargasSkillImages(scene);
  }

  burst(kind: Burst, at: Vec, now: number): void {
    this.bursts.push({ x: at.x, y: at.y, kind, at: now });
  }

  sparks(at: Vec, now: number): void {
    if (this.sparkles.length >= 6) this.sparkles.shift();
    this.sparkles.push({ x: at.x, y: at.y, at: now });
  }

  breakWall(wall: FireWall, now: number): void { this.wallImages.breakAt(wall, now); }

  /** 기술이 끊기거나 끝났다: 예고만 지운다 (다음 draw가 뿔과 가장자리는 다시 그린다) */
  settle(): void { this.ground.clear(); }

  clear(): void {
    this.ground.clear();
    this.horns.clear();
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    this.edgeRing?.setVisible(false);
    this.cachedWall = undefined;
    this.flames.clear();
    this.wallImages.clear();
    this.rockImages.finish();
    this.art.finish();
    this.bursts.length = 0;
    this.sparkles.length = 0;
  }

  draw(view: KargasView, now: number): void {
    const g = this.ground.clear();
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    const air = this.air.setDepth(view.body.y + 6);
    this.flames.begin();
    // 2페이즈로 넘어가는 순간 멈칫하지 않게 가장자리 불 그림을 미리 굽는다. 할 일이 많은 등장 순간은 피한다.
    this.edgeBakeAt ??= now + EDGE_BAKE_DELAY_MS;
    if (view.arena && now >= this.edgeBakeAt) this.ensureEdgeRing(view.arena);
    if (view.edge && view.arena) this.edge(view.arena, now);
    else this.edgeRing?.setVisible(false);
    for (const trail of view.trails) this.trail(g, trail, now);
    if (view.cast) this.telegraph(g, view, view.cast, now);
    this.wallImages.sync(view.wall, view.arena, now);
    if (view.wall && view.arena) this.wall(g, view.wall, view.arena, now);
    for (const ember of view.embers) this.drawEmber(g, air, view.body, ember, now, view.cast?.step === 'hold' && now - view.cast.at >= K.siphon.waitMs);
    for (const rock of view.rocks) this.rock(g, air, rock);
    this.rockImages.finish();
    this.drawHorns(view, now);
    this.drawBursts(g, view, now);
    if (this.sparkles.length > 0) this.drawSparks(air, now);
    this.art.finish();
    this.flames.end();
  }

  /** 결계 가장자리의 불: 색이 있는 테두리 띠만 한 번 구워 알파만 바꾸고, 불꽃 수도 경량화한다 */
  private edge(arena: Arena, now: number): void {
    const from = K.edge.from, beat = 0.5 + 0.5 * Math.sin(now / 210);
    const mid = (1 + from) / 2;
    this.ensureEdgeRing(arena);
    this.edgeRing?.setPosition(arena.x, arena.y).setAlpha(0.76 + 0.24 * beat).setVisible(true);
    for (let i = 0; i < EDGE_FLAMES; i++) {
      const a = i / EDGE_FLAMES * Math.PI * 2, reach = mid + (i % 3 - 1) * 0.05;
      this.flames.at(arena.x + Math.cos(a) * arena.rx * reach, arena.y + Math.sin(a) * arena.ry * reach + 8, 72 + i % 4 * 12, now);
    }
  }

  private ensureEdgeRing(arena: Arena): void {
    const size = `${Math.round(arena.rx)}x${Math.round(arena.ry)}`;
    if (this.edgeRing && this.edgeRingKey === size) return;
    this.edgeRing?.destroy();
    this.edgeRingKey = size;
    const { scene } = this, from = K.edge.from, mid = (1 + from) / 2;
    const pad = 28;
    const w = Math.ceil((arena.rx + pad) * 2 * EDGE_BAKE), h = Math.ceil((arena.ry + pad) * 2 * EDGE_BAKE);
    const key = `kargas-edge-ring-${size}`;
    const texture = bakeTexture(scene.textures, key, w, h, pen => {
      const ellipse = (scale: number, width: number, color: string): void => {
        pen.strokeStyle = color;
        pen.lineWidth = width * EDGE_BAKE;
        pen.beginPath();
        pen.ellipse(w / 2, h / 2, arena.rx * scale * EDGE_BAKE, arena.ry * scale * EDGE_BAKE, 0, 0, Math.PI * 2);
        pen.stroke();
      };
      ellipse(mid, arena.ry * (1 - from), 'rgba(255, 90, 34, 0.25)');
      ellipse(from, 4, 'rgba(255, 176, 74, 0.8)');
    });
    const band = {
      inRx: Math.max(0, arena.rx * from - 10) * EDGE_BAKE,
      inRy: Math.max(0, arena.ry * from - 10) * EDGE_BAKE,
      outRx: (arena.rx + 16) * EDGE_BAKE,
      outRy: (arena.ry + 16) * EDGE_BAKE,
    };
    this.edgeRing = scene.add.container(0, 0, ringStrips(w, h, band, EDGE_ROW).map(({ x, y, width, height }, i) => {
      const frame = `strip-${i}`;
      if (!texture.has(frame)) texture.add(frame, 0, x, y, width, height);
      return scene.add.image((x - w / 2) / EDGE_BAKE, (y - h / 2) / EDGE_BAKE, key, frame).setOrigin(0).setScale(1 / EDGE_BAKE);
    })).setDepth(GROUND).setName('kargas-edge-ring');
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
        // 터질 바깥 영역: 5겹 오버드로우 대신 바깥 경계 링과 번져 나가는 파동 링 두 겹으로 명확하게 보인다.
        const reach = arena ? arena.rx * 1.05 : 700;
        if (cast.step !== 'cast') {
          const sweep = rx + (reach - rx) * t;
          g.lineStyle(22, HOT, 0.16 + 0.2 * t).strokeEllipse(body.x, body.y, reach * 2, reach * 2 * SQUASH, 36);
          g.lineStyle(28, HOT, 0.22 + 0.24 * t).strokeEllipse(body.x, body.y, sweep * 2, sweep * 2 * SQUASH, 36);
        }
        g.fillStyle(SAFE, 0.16).fillEllipse(body.x, body.y, rx * 2, ry * 2);
        g.lineStyle(5, SAFE, 0.65 + 0.3 * Math.sin(now / 90)).strokeEllipse(body.x, body.y, rx * 2, ry * 2, 32);
      }
    }
    if (cast.cleaves && cast.step === 'windup' && arena) {
      const blows = K.flurry.blows[side]!, t = Math.min(1, elapsed / blows[blows.length - 1]!.windupMs);
      this.fissure(g, body, aim, arena, t, now);
    }
    if (cast.skill === 'flurry' && cast.step === 'windup' && cast.branch === 'gore') {
      const t = Math.min(1, elapsed / K.flurry.gore.windupMs), len = 210, wide = 72;
      g.fillStyle(0xff4030, 0.16 + 0.2 * t).fillPoints([
        { x: body.x - aim.y * wide * 0.5, y: body.y + aim.x * wide * 0.5 * SQUASH },
        { x: body.x + aim.y * wide * 0.5, y: body.y - aim.x * wide * 0.5 * SQUASH },
        { x: body.x + aim.x * len + aim.y * wide, y: body.y + aim.y * len - aim.x * wide * SQUASH },
        { x: body.x + aim.x * len - aim.y * wide, y: body.y + aim.y * len + aim.x * wide * SQUASH },
      ] as Phaser.Math.Vector2[], true);
      g.lineStyle(4, 0xff7050, 0.55 + 0.35 * Math.sin(now / 55)).lineBetween(body.x, body.y, body.x + aim.x * len, body.y + aim.y * len);
    }
    if (cast.skill === 'flurry' && cast.step === 'windup' && cast.branch === 'leap' && cast.leapTo) {
      const t = Math.min(1, elapsed / K.flurry.leap.windupMs), { rx, ry } = K.flurry.leap, to = cast.leapTo;
      g.fillStyle(WARN, 0.14 + 0.24 * t).fillEllipse(to.x, to.y, rx * 2 * t, ry * 2 * t);
      g.lineStyle(4, WARN, 0.65 + 0.3 * Math.sin(now / 60)).strokeEllipse(to.x, to.y, rx * 2, ry * 2);
    }
    if (cast.skill === 'charge' && (cast.step === 'windup' || cast.step === 'turn' || cast.step === 'feint')) {
      const feint = cast.step === 'feint', length = feint ? 680 : 560, wide = K.charge.ry * (feint ? 1.05 : 0.9);
      g.fillStyle(feint ? 0xff2820 : 0xff4030, feint ? 0.26 + 0.14 * Math.sin(now / 45) : 0.2);
      g.fillPoints([
        { x: body.x - aim.y * wide, y: body.y + aim.x * wide * SQUASH }, { x: body.x + aim.y * wide, y: body.y - aim.x * wide * SQUASH },
        { x: body.x + aim.x * length + aim.y * wide * 0.7, y: body.y + aim.y * length - aim.x * wide * 0.7 * SQUASH },
        { x: body.x + aim.x * length - aim.y * wide * 0.7, y: body.y + aim.y * length + aim.x * wide * 0.7 * SQUASH },
      ] as Phaser.Math.Vector2[], true);
      if (feint) g.lineStyle(5, GLOW, 0.7 + 0.3 * Math.sin(now / 40)).strokeEllipse(body.x, body.y, 170, 102);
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
  private trail(g: Phaser.GameObjects.Graphics, { from, to, until, fissure }: FireTrail, now: number): void {
    const fade = Math.min(1, Math.max(0, (until - now) / 600)), length = Math.hypot(to.x - from.x, to.y - from.y), count = Math.max(1, Math.round(length / 78));
    if (fissure && this.art.ready) {
      const dx = to.x - from.x, dy = to.y - from.y;
      const halfWidth = K.fissure.halfWidth * SQUASH * Math.hypot(dx, dy / SQUASH) / (length || 1);
      this.art.ground(until - now > 950 ? 'fissure-hot' : 'fissure-cool',
        (from.x + to.x) / 2, (from.y + to.y) / 2, length, halfWidth * 2, fade, Math.atan2(dy, dx));
      return;
    }
    g.lineStyle(K.trail.halfWidth * 2 * 0.8, HOT, 0.22 * fade).lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(10, GLOW, 0.5 * fade).lineBetween(from.x, from.y, to.x, to.y);
    for (let i = 0; i <= count; i++) this.flames.at(from.x + (to.x - from.x) * i / count, from.y + (to.y - from.y) * i / count + 8, (58 + i % 3 * 14) * fade, now);
  }

  private wall(g: Phaser.GameObjects.Graphics, wall: FireWall, arena: Arena, now: number): void {
    if (!this.cachedWall || this.cachedWall.wall !== wall || this.cachedWall.arena !== arena) {
      this.cachedWall = { wall, arena, ends: wallEnds(wall, arena) };
    }
    const [a, b] = this.cachedWall.ends, length = Math.hypot(b.x - a.x, b.y - a.y), count = Math.max(2, Math.round(length / 42));
    g.lineStyle(46, HOT, 0.26).lineBetween(a.x, a.y, b.x, b.y).lineStyle(14, GLOW, 0.4).lineBetween(a.x, a.y, b.x, b.y);
    if (this.wallImages.available) return;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      this.flames.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 10, 118 + (i % 3) * 22, now);
    }
  }

  private rock(g: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics, rock: FireRock): void {
    g.fillStyle(0x140c0a, 0.36).fillEllipse(rock.x, rock.y, 74, 28);
    if (this.rockImages.ready) this.rockImages.put(rock);
    else { this.airDirty = true; air.fillStyle(HOT, 0.9).fillCircle(rock.x, rock.y - KARGAS_ROCK_HEIGHT, 28); }
  }

  /** 잿불 흡수로 끌려오는 불씨: 카르가스 뿔로 향하는 흡입 기류선 + 베거나 패링할 수 있는 금빛 테두리 */
  private drawEmber(g: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics, body: Vec, ember: SiphonEmber, now: number, pulling: boolean): void {
    const pulse = 0.78 + 0.22 * Math.sin(now / 65);
    if (this.art.ready) {
      const dx = body.x - ember.x, dy = body.y - 84 - (ember.y - 33);
      if (pulling) this.art.ember('siphon-stream', ember.x + dx / 2, ember.y - 33 + dy / 2,
        Math.hypot(dx, dy), 26, pulse * 0.82, ember.y + 1, Math.atan2(dy, dx));
      this.art.ember('ember', ember.x, ember.y - 33, 75, 81, 0.92 + pulse * 0.08, ember.y + 2);
      g.lineStyle(4, SAFE, 0.65 * pulse).strokeEllipse(ember.x, ember.y, 82, 48);
      return;
    }
    g.lineStyle(12, HOT, 0.16 * pulse).lineBetween(ember.x, ember.y, body.x, body.y);
    g.lineStyle(3, GLOW, 0.5 * pulse).lineBetween(ember.x, ember.y, body.x, body.y);
    g.lineStyle(4, SAFE, 0.65 * pulse).strokeEllipse(ember.x, ember.y, 82, 48);
    this.flames.at(ember.x, ember.y + 6, 76 * pulse, now, ember.y + 2);
    this.airDirty = true;
    air.fillStyle(GLOW, 0.92).fillCircle(ember.x, ember.y - 34, 15 * pulse);
    air.fillStyle(0xffffff, 0.95).fillCircle(ember.x, ember.y - 34, 7);
  }

  /** 원화의 뿔 위 불씨가 차례로 켜진다. 뿔을 잃으면 끝에 회색 파단면만 남는다. */
  private drawHorns({ body, sprite, fire }: KargasView, now: number): void {
    const g = this.horns.clear().setDepth(body.y + 2);
    const marks = sprite?.hornMarks;
    if (!sprite || !marks) return;
    const at = this.hornPoint;
    const bright = 0.78 + 0.16 * Math.sin(now / 85);
    for (const [side, horn] of marks.entries()) {
      const broken = fire.broken && (marks.length === 1 || side === 1);
      for (let index = 0; index < Math.min(fire.cells, horn.length - Number(broken)); index++) {
        sprite.hornPoint(horn[index], at);
        const x = body.x + at.x, y = body.y + at.y;
        g.fillStyle(HOT, 0.25).fillCircle(x, y, 10).fillStyle(GLOW, bright).fillCircle(x, y, 4.5);
        if (index === fire.cells - 1) {
          this.flames.at(x, y + 6, 30 + fire.cells * (fire.full ? 13 : 6), now, body.y + 3);
        }
      }
      if (broken) {
        sprite.hornPoint(horn[horn.length - 1], at);
        const x = body.x + at.x, y = body.y + at.y;
        g.fillStyle(0x382a24, 0.92).fillEllipse(x, y, 22, 12);
        g.lineStyle(2.5, 0xbfa08b, 0.9).lineBetween(x - 7, y + 2, x + 5, y - 4);
      }
    }
  }

  private drawBursts(g: Phaser.GameObjects.Graphics, { arena }: KargasView, now: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      if (now - this.bursts[i]!.at >= BURST_MS[this.bursts[i]!.kind]) this.bursts.splice(i, 1);
    }
    for (const { kind, x, y, at } of this.bursts) {
      const t = (now - at) / BURST_MS[kind], fade = 1 - t;
      if (kind === 'ring') {
        const from = K.ring.inner.rx, reach = arena ? arena.rx * 1.1 : 700, r = from + (reach - from) * t;
        if (this.art.ready) {
          const frame = t < 0.26 ? 'ring-0' : t < 0.7 ? 'ring-1' : 'ring-2';
          this.art.ground(frame, x, y, r * 3.7, r * 3.7 * SQUASH, 1 - t * t);
          continue;
        }
        g.lineStyle(90 * fade + 10, HOT, 0.6 * fade).strokeEllipse(x, y, r * 2, r * 2 * SQUASH, 64);
        for (let i = 0; i < 18; i++) {
          const a = i / 18 * Math.PI * 2;
          this.flames.at(x + Math.cos(a) * r, y + Math.sin(a) * r * SQUASH, 130 * fade, now);
        }
      } else if (kind === 'echo' || kind === 'leap') {
        const { rx, ry } = kind === 'leap' ? K.flurry.leap : K.ring.echo;
        if (this.art.ready) {
          const frame = kind === 'leap' && t < 0.65 ? 'leap' : t < 0.48 ? 'echo-0' : 'echo-1';
          const spread = 0.55 + 0.45 * Math.min(1, t * 3);
          this.art.ground(frame, x, y, rx * 2 * spread, ry * 2 * spread, 1 - t * t);
          continue;
        }
        g.fillStyle(HOT, 0.55 * fade).fillEllipse(x, y, rx * 2, ry * 2);
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.8 : 0.4;
          this.flames.at(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, 150 * fade, now);
        }
      } else if (this.art.ready && (kind === 'backfire' || kind === 'ember-cut')) {
        const large = kind === 'backfire';
        const width = (large ? 340 : 105) * (0.48 + 0.52 * t);
        this.art.ember(large ? 'siphon-backfire' : 'ember-cut', x, y - (large ? 94 : 33),
          width, width * 0.76, 1 - t * t, y + 7);
      } else {
        const r = kind === 'cold' ? 260 : 170;
        g.lineStyle(10 * fade, kind === 'cold' ? 0xd8dde6 : GLOW, 0.8 * fade).strokeEllipse(x, y, r * 2 * t, r * 2 * t * SQUASH, 48);
      }
    }
  }

  private drawSparks(air: Phaser.GameObjects.Graphics, now: number): void {
    for (let s = this.sparkles.length - 1; s >= 0; s--) {
      const { x, y, at } = this.sparkles[s]!;
      const t = (now - at) / SPARK_MS;
      if (t >= 1) { this.sparkles.splice(s, 1); continue; }
      if (t < 0) continue;
      this.airDirty = true;
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + 0.3, r = 18 + 78 * t;
        air.fillStyle(i % 2 ? 0xffe08a : HOT, 1 - t).fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.75 + 26 * t * t, 6 * (1 - t) + 1);
      }
    }
  }
}
