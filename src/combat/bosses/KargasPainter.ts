import type Phaser from 'phaser';
import type { Arena } from '../bossArena';
import { KargasRockImages, KargasSkillImages, KargasWallImages, KARGAS_ROCK_HEIGHT, bakeKargasRockShadow } from '../KargasFireArt';
import { FlamePool } from '../flameArt';
import { KARGAS, fissureLine, ringOrder, wallEnds, type FireTrail, type FireWall, type HornFire } from '../kargas';
import type { MonsterSprite } from '../MonsterSprite';
import { ringStrips } from '../ringStrips';
import { bakeTexture } from '../../world/bakedTexture';
import { KARGAS_ARENA } from '../../world/pilgrimGorge';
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
const SPARK_DOTS = 7;
const EDGE_FLAMES = 16;
const EDGE_BAKE = 0.5;
const EDGE_ROW = 56;
const HORN_DOT_KEY = 'kargas-horn-dot';
const HORN_STUB_KEY = 'kargas-horn-stub';
const SPARK_DOT_KEY = 'kargas-spark-dot';
const RING_TEX_KEY = 'kargas-ring-tex';
const DISC_TEX_KEY = 'kargas-disc-tex';
const RING_TEX_SIZE = 256;

function bakeKargasEdgeRingTexture(textures: Phaser.Textures.TextureManager, arena: Arena): Phaser.Textures.Texture {
  const from = K.edge.from, mid = (1 + from) / 2, pad = 28;
  const w = Math.ceil((arena.rx + pad) * 2 * EDGE_BAKE), h = Math.ceil((arena.ry + pad) * 2 * EDGE_BAKE);
  const key = `kargas-edge-ring-${Math.round(arena.rx)}x${Math.round(arena.ry)}`;
  return bakeTexture(textures, key, w, h, pen => {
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
}

/** 뿔 불씨와 불똥·예고 고리·가장자리 불 그림. 경고가 떠 있는 동안 미리 나눠 굽는다(registry.ts). */
export const kargasArt = (textures: Phaser.Textures.TextureManager): Array<() => void> => [
  () => bakeTexture(textures, HORN_DOT_KEY, 24, 24, pen => {
    pen.fillStyle = 'rgba(255, 90, 34, 0.28)';
    pen.beginPath();
    pen.arc(12, 12, 11, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = 'rgba(255, 176, 74, 0.96)';
    pen.beginPath();
    pen.arc(12, 12, 4.8, 0, Math.PI * 2);
    pen.fill();
  }),
  () => bakeTexture(textures, HORN_STUB_KEY, 26, 16, pen => {
    pen.fillStyle = 'rgba(56, 42, 36, 0.92)';
    pen.beginPath();
    pen.ellipse(13, 8, 11, 6, 0, 0, Math.PI * 2);
    pen.fill();
    pen.strokeStyle = 'rgba(191, 160, 139, 0.9)';
    pen.lineWidth = 2.5;
    pen.beginPath();
    pen.moveTo(6, 10);
    pen.lineTo(18, 4);
    pen.stroke();
  }),
  () => bakeTexture(textures, SPARK_DOT_KEY, 16, 16, pen => {
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(8, 8, 7, 0, Math.PI * 2);
    pen.fill();
  }),
  () => bakeTexture(textures, RING_TEX_KEY, RING_TEX_SIZE, RING_TEX_SIZE, pen => {
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = 8;
    pen.beginPath();
    pen.arc(RING_TEX_SIZE / 2, RING_TEX_SIZE / 2, RING_TEX_SIZE / 2 - 6, 0, Math.PI * 2);
    pen.stroke();
  }),
  () => bakeTexture(textures, DISC_TEX_KEY, RING_TEX_SIZE, RING_TEX_SIZE, pen => {
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(RING_TEX_SIZE / 2, RING_TEX_SIZE / 2, RING_TEX_SIZE / 2 - 2, 0, Math.PI * 2);
    pen.fill();
  }),
  () => bakeKargasRockShadow(textures),
  () => { bakeKargasEdgeRingTexture(textures, KARGAS_ARENA); },
];

/** 카르가스의 그림: 두 뿔과 네 칸의 불, 불고리와 안전한 품, 돌진할 길, 불벽, 불바위, 타는 가장자리. */
export class KargasPainter {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly hornPoint: Vec = { x: 0, y: 0 };
  private readonly hornDots: Phaser.GameObjects.Image[] = [];
  private readonly hornStubs: Phaser.GameObjects.Image[] = [];
  private readonly sparkDots: Phaser.GameObjects.Image[] = [];
  private readonly rings: Phaser.GameObjects.Image[] = [];
  private readonly discs: Phaser.GameObjects.Image[] = [];
  private ringUsed = 0;
  private discUsed = 0;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly flames: FlamePool;
  private readonly wallImages: KargasWallImages;
  private readonly rockImages: KargasRockImages;
  private readonly art: KargasSkillImages;
  private readonly bursts: Array<Vec & { kind: Burst; at: number }> = [];
  private readonly sparkles: Array<Vec & { at: number }> = [];
  private readonly quadPts: Vec[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  private edgeRing?: Phaser.GameObjects.Container;
  private edgeRingKey = '';
  private cachedWall?: { wall: FireWall; arena: Arena; ends: [Vec, Vec] };
  private groundDirty = false;
  private airDirty = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ground = scene.add.graphics().setDepth(GROUND).setName('kargas-ground');
    this.air = scene.add.graphics().setName('kargas-air');
    this.flames = new FlamePool(scene);
    this.wallImages = new KargasWallImages(scene);
    this.rockImages = new KargasRockImages(scene, false);
    this.art = new KargasSkillImages(scene);
    for (const bake of kargasArt(scene.textures)) bake();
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
  settle(): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
  }

  clear(): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    for (const dot of this.hornDots) if (dot.visible) dot.setVisible(false);
    for (const stub of this.hornStubs) if (stub.visible) stub.setVisible(false);
    for (const dot of this.sparkDots) if (dot.visible) dot.setVisible(false);
    for (const r of this.rings) if (r.visible) r.setVisible(false);
    for (const d of this.discs) if (d.visible) d.setVisible(false);
    this.ringUsed = 0;
    this.discUsed = 0;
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
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    this.ringUsed = 0;
    this.discUsed = 0;
    const g = this.ground;
    const air = this.air;
    this.flames.begin();
    // 전투가 본격화되기 전(등장 직후 첫 프레임)에 가장자리 불 그림을 바로 구워 교전 중 스파이크를 막는다.
    if (view.arena && !this.edgeRing) this.ensureEdgeRing(view.arena);
    if (view.edge && view.arena) this.edge(view.arena, now);
    else if (this.edgeRing?.visible) this.edgeRing.setVisible(false);
    for (const trail of view.trails) this.trail(g, trail, now);
    if (view.cast) this.telegraph(g, view, view.cast, now);
    this.wallImages.sync(view.wall, view.arena, now);
    if (view.wall && view.arena) this.wall(g, view.wall, view.arena, now);
    for (const ember of view.embers) this.drawEmber(g, air, view.body, ember, now, view.cast?.step === 'hold' && now - view.cast.at >= K.siphon.waitMs);
    for (const rock of view.rocks) this.rock(g, air, rock);
    this.rockImages.finish();
    this.drawHorns(view, now);
    this.drawBursts(g, view, now);
    this.drawSparks(view.body.y + 6, now);
    if (this.airDirty && air.depth !== view.body.y + 6) air.setDepth(view.body.y + 6);
    for (let i = this.ringUsed; i < this.rings.length; i++) if (this.rings[i]!.visible) this.rings[i]!.setVisible(false);
    for (let i = this.discUsed; i < this.discs.length; i++) if (this.discs[i]!.visible) this.discs[i]!.setVisible(false);
    this.art.finish();
    this.flames.end();
  }

  private putRing(x: number, y: number, w: number, h: number, tint: number, alpha: number): void {
    const idx = this.ringUsed++;
    const img = this.rings[idx] ?? (this.rings[idx] = this.scene.add.image(0, 0, RING_TEX_KEY).setDepth(GROUND).setName('kargas-ring'));
    img.setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
    if (!img.visible) img.setVisible(true);
  }

  private putDisc(x: number, y: number, w: number, h: number, tint: number, alpha: number): void {
    const idx = this.discUsed++;
    const img = this.discs[idx] ?? (this.discs[idx] = this.scene.add.image(0, 0, DISC_TEX_KEY).setDepth(GROUND).setName('kargas-disc'));
    img.setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
    if (!img.visible) img.setVisible(true);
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
    const texture = bakeKargasEdgeRingTexture(scene.textures, arena);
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
        if (t > 0.02) this.putDisc(body.x, body.y, rx * 2 * t, ry * 2 * t, WARN, 0.14 + 0.24 * t);
        this.putRing(body.x, body.y, rx * 2, ry * 2, WARN, 0.9);
      } else {
        const t = cast.step === 'cast' ? 0 : Math.min(1, elapsed / whole), { rx, ry } = K.ring.inner;
        // 터질 바깥 영역: 풀링 스프라이트 링 두 겹으로 매 프레임 테셀레이션을 없앤다.
        const reach = arena ? arena.rx * 1.05 : 700;
        if (cast.step !== 'cast') {
          const sweep = rx + (reach - rx) * t;
          this.putRing(body.x, body.y, reach * 2, reach * 2 * SQUASH, HOT, 0.22 + 0.24 * t);
          this.putRing(body.x, body.y, sweep * 2, sweep * 2 * SQUASH, HOT, 0.30 + 0.28 * t);
        }
        this.putDisc(body.x, body.y, rx * 2, ry * 2, SAFE, 0.16);
        this.putRing(body.x, body.y, rx * 2, ry * 2, SAFE, 0.65 + 0.3 * Math.sin(now / 90));
      }
    }
    if (cast.skill === 'storm' && cast.step !== 'recover') {
      if (cast.step === 'cast' && arena) {
        const t = Math.min(1, elapsed / K.storm.leapMs);
        if (t > 0.02) this.putDisc(arena.x, arena.y, 260 * t, 156 * t, HOT, 0.14 + 0.2 * t);
        this.putRing(arena.x, arena.y, 260, 156, GLOW, 0.75);
      } else if (cast.step === 'telegraph') {
        const t = Math.min(1, elapsed / K.storm.waveMs), inner = cast.round % 2 === 1;
        if (inner) {
          const { rx, ry } = K.ring.echo;
          if (t > 0.02) this.putDisc(body.x, body.y, rx * 2 * t, ry * 2 * t, WARN, 0.14 + 0.24 * t);
          this.putRing(body.x, body.y, rx * 2, ry * 2, WARN, 0.9);
        } else {
          const { rx, ry } = K.ring.inner, reach = arena ? arena.rx * 1.05 : 700, sweep = rx + (reach - rx) * t;
          this.putRing(body.x, body.y, reach * 2, reach * 2 * SQUASH, HOT, 0.22 + 0.24 * t);
          this.putRing(body.x, body.y, sweep * 2, sweep * 2 * SQUASH, HOT, 0.30 + 0.28 * t);
          this.putDisc(body.x, body.y, rx * 2, ry * 2, SAFE, 0.16);
          this.putRing(body.x, body.y, rx * 2, ry * 2, SAFE, 0.65 + 0.3 * Math.sin(now / 90));
        }
      }
    }
    if (cast.cleaves && cast.step === 'windup' && arena) {
      const blows = K.flurry.blows[side]!, t = Math.min(1, elapsed / blows[blows.length - 1]!.windupMs);
      this.fissure(g, body, aim, arena, t, now);
    }
    if (cast.skill === 'flurry' && cast.step === 'windup' && cast.branch === 'gore') {
      const t = Math.min(1, elapsed / K.flurry.gore.windupMs), len = 210, wide = 72;
      this.groundDirty = true;
      const pts = this.quadPts;
      pts[0]!.x = body.x - aim.y * wide * 0.5; pts[0]!.y = body.y + aim.x * wide * 0.5 * SQUASH;
      pts[1]!.x = body.x + aim.y * wide * 0.5; pts[1]!.y = body.y - aim.x * wide * 0.5 * SQUASH;
      pts[2]!.x = body.x + aim.x * len + aim.y * wide; pts[2]!.y = body.y + aim.y * len - aim.x * wide * SQUASH;
      pts[3]!.x = body.x + aim.x * len - aim.y * wide; pts[3]!.y = body.y + aim.y * len + aim.x * wide * SQUASH;
      g.fillStyle(0xff4030, 0.16 + 0.2 * t).fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
      g.lineStyle(4, 0xff7050, 0.55 + 0.35 * Math.sin(now / 55)).lineBetween(body.x, body.y, body.x + aim.x * len, body.y + aim.y * len);
    }
    if (cast.skill === 'flurry' && cast.step === 'windup' && cast.branch === 'leap' && cast.leapTo) {
      const t = Math.min(1, elapsed / K.flurry.leap.windupMs), { rx, ry } = K.flurry.leap, to = cast.leapTo;
      if (t > 0.02) this.putDisc(to.x, to.y, rx * 2 * t, ry * 2 * t, WARN, 0.14 + 0.24 * t);
      this.putRing(to.x, to.y, rx * 2, ry * 2, WARN, 0.65 + 0.3 * Math.sin(now / 60));
    }
    if (cast.skill === 'charge' && (cast.step === 'windup' || cast.step === 'turn' || cast.step === 'feint')) {
      const feint = cast.step === 'feint', length = feint ? 680 : 560, wide = K.charge.ry * (feint ? 1.05 : 0.9);
      this.groundDirty = true;
      const pts = this.quadPts;
      pts[0]!.x = body.x - aim.y * wide; pts[0]!.y = body.y + aim.x * wide * SQUASH;
      pts[1]!.x = body.x + aim.y * wide; pts[1]!.y = body.y - aim.x * wide * SQUASH;
      pts[2]!.x = body.x + aim.x * length + aim.y * wide * 0.7; pts[2]!.y = body.y + aim.y * length - aim.x * wide * 0.7 * SQUASH;
      pts[3]!.x = body.x + aim.x * length - aim.y * wide * 0.7; pts[3]!.y = body.y + aim.y * length + aim.x * wide * 0.7 * SQUASH;
      g.fillStyle(feint ? 0xffc850 : GLOW, feint ? 0.28 + 0.14 * Math.sin(now / 45) : 0.22);
      g.fillPoints(pts as unknown as Phaser.Math.Vector2[], true);
      if (feint) this.putRing(body.x, body.y, 170, 102, GLOW, 0.7 + 0.3 * Math.sin(now / 40));
    }
    if (cast.skill === 'clash' && cast.step === 'windup') {
      const t = Math.min(1, elapsed / K.clash.shoveMs[cast.round]!), r = 150 - 70 * t;
      this.putRing(body.x + aim.x * 70, body.y + aim.y * 50, r * 2, r * 2 * SQUASH, GLOW, 0.4 + 0.5 * t);
    }
    // 불바위 투척 예고: 조준선 + 손끝 화염 바위 응축
    if (cast.skill === 'wall' && cast.step === 'hold' && cast.swatAt === undefined && cast.volleyUntil === undefined && cast.wallAt !== undefined) {
      const stood = now - cast.wallAt;
      const next = (cast.throws ?? 0) * K.wall.throwMs + K.wall.windupMs;
      const left = next - stood;
      if (next < K.wall.lastMs - 300 && left > 0 && left <= K.wall.windupMs) {
        const t = 1 - left / K.wall.windupMs;
        const blink = 0.5 + 0.5 * Math.sin(now / 45);
        this.groundDirty = true;
        this.airDirty = true;
        const sx = body.x + aim.x * 60, sy = body.y + aim.y * 40;
        const len = 560;
        g.lineStyle(5, HOT, 0.2 + 0.32 * t).lineBetween(sx, sy, sx + aim.x * len, sy + aim.y * len);
        g.lineStyle(2.5, SAFE, 0.35 + 0.5 * blink).lineBetween(sx, sy, sx + aim.x * len * t, sy + aim.y * len * t);
        const r = 8 + 18 * t;
        this.air.fillStyle(HOT, 0.4 + 0.35 * t).fillCircle(sx, sy - 64, r * 1.35);
        this.air.fillStyle(SAFE, 0.8 + 0.2 * blink).fillCircle(sx, sy - 64, r * 0.65);
      }
    }
    // 난무 타격 호 또는 돌진 패링 뒤 제자리 후속 반격 뿔 베기 궤적
    const isFollowupStrike = cast.skill === 'charge' && cast.step === 'followup-strike';
    if ((cast.skill === 'flurry' && cast.step === 'strike' && !cast.cleaves && cast.branch !== 'leap') || isFollowupStrike) {
      const strikeMs = isFollowupStrike ? K.charge.followup.strikeMs : K.flurry.strikeMs;
      const t = Math.min(1, elapsed / strikeMs);
      const fade = 1 - t;
      const swing = Math.min(1, t / 0.55);
      const side = isFollowupStrike ? 1 : (cast.round % 2 === 0 ? 1 : -1);
      const base = Math.atan2(aim.y, aim.x);
      const from = base - side * 1.05, to = from + side * 2.1 * swing;
      const reach = isFollowupStrike ? 162 : cast.branch === 'gore' ? 168 : 148;
      const cy = body.y - 68;
      this.airDirty = true;
      const col = !isFollowupStrike && cast.branch === 'gore' ? 0xff3b5c : HOT;
      const edge = !isFollowupStrike && cast.branch === 'gore' ? 0xffc6d0 : SAFE;
      for (let i = 0; i < 8; i++) {
        const a0 = from + (to - from) * (i / 8);
        const a1 = from + (to - from) * ((i + 1) / 8);
        const x0 = body.x + Math.cos(a0) * reach, y0 = cy + Math.sin(a0) * reach * SQUASH;
        const x1 = body.x + Math.cos(a1) * reach, y1 = cy + Math.sin(a1) * reach * SQUASH;
        this.air.lineStyle(18 * (0.4 + 0.6 * Math.sin((i + 0.5) / 8 * Math.PI)), col, 0.55 * fade).lineBetween(x0, y0, x1, y1);
        this.air.lineStyle(5, edge, 0.92 * fade).lineBetween(x0, y0, x1, y1);
      }
    }
  }

  /** 땅 가르기가 뻗을 줄: 금이 몸에서 끝으로 번져 간다 */
  private fissure(g: Phaser.GameObjects.Graphics, body: Vec, aim: Vec, arena: Arena, t: number, now: number): void {
    this.groundDirty = true;
    const { from, to } = fissureLine(body, aim, arena), dx = to.x - from.x, dy = (to.y - from.y) / SQUASH, length = Math.hypot(dx, dy) || 1;
    const wide = K.fissure.halfWidth, nx = -dy / length * wide, ny = dx / length * wide * SQUASH;
    const pts = this.quadPts;
    const fillBand = (reach: number) => {
      pts[0]!.x = from.x + nx; pts[0]!.y = from.y + ny;
      pts[1]!.x = from.x + (to.x - from.x) * reach + nx; pts[1]!.y = from.y + (to.y - from.y) * reach + ny;
      pts[2]!.x = from.x + (to.x - from.x) * reach - nx; pts[2]!.y = from.y + (to.y - from.y) * reach - ny;
      pts[3]!.x = from.x - nx; pts[3]!.y = from.y - ny;
      return pts as unknown as Phaser.Math.Vector2[];
    };
    const full = fillBand(1);
    g.fillStyle(WARN, 0.16).fillPoints(full, true);
    g.lineStyle(4, WARN, 0.6 + 0.3 * Math.sin(now / 70)).strokePoints(full, true, true);
    g.fillStyle(HOT, 0.3).fillPoints(fillBand(t), true);
  }

  /** 바닥에 남은 불. 꺼질 때가 가까우면 사그라든다 */
  private trail(g: Phaser.GameObjects.Graphics, { from, to, until, fissure }: FireTrail, now: number): void {
    const fade = Math.min(1, Math.max(0, (until - now) / 600)), length = Math.hypot(to.x - from.x, to.y - from.y), count = Math.min(8, Math.max(1, Math.round(length / 96)));
    if (fissure && this.art.ready) {
      const dx = to.x - from.x, dy = to.y - from.y;
      const halfWidth = K.fissure.halfWidth * SQUASH * Math.hypot(dx, dy / SQUASH) / (length || 1);
      this.art.ground(until - now > 950 ? 'fissure-hot' : 'fissure-cool',
        (from.x + to.x) / 2, (from.y + to.y) / 2, length, halfWidth * 2, fade, Math.atan2(dy, dx));
      return;
    }
    this.groundDirty = true;
    g.lineStyle(K.trail.halfWidth * 2 * 0.8, HOT, 0.22 * fade).lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(10, GLOW, 0.5 * fade).lineBetween(from.x, from.y, to.x, to.y);
    for (let i = 0; i <= count; i++) this.flames.at(from.x + (to.x - from.x) * i / count, from.y + (to.y - from.y) * i / count + 8, (58 + i % 3 * 14) * fade, now);
  }

  private wall(g: Phaser.GameObjects.Graphics, wall: FireWall, arena: Arena, now: number): void {
    if (!this.cachedWall || this.cachedWall.wall !== wall || this.cachedWall.arena !== arena) {
      this.cachedWall = { wall, arena, ends: wallEnds(wall, arena) };
    }
    const [a, b] = this.cachedWall.ends, length = Math.hypot(b.x - a.x, b.y - a.y), count = Math.max(2, Math.round(length / 42));
    this.groundDirty = true;
    g.lineStyle(46, HOT, 0.26).lineBetween(a.x, a.y, b.x, b.y).lineStyle(14, GLOW, 0.4).lineBetween(a.x, a.y, b.x, b.y);
    if (this.wallImages.available) return;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      this.flames.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 10, 118 + (i % 3) * 22, now);
    }
  }

  private rock(_g: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics, rock: FireRock): void {
    if (rock.ember) {
      this.putDisc(rock.x, rock.y, 38, 16, 0x140c0a, 0.28);
      if (this.art.ready) {
        this.art.ember('ember', rock.x, rock.y - 44, 44, 48, 1, rock.y + 5,
          Math.atan2(rock.dy, rock.dx) + Math.PI / 2);
        return;
      }
      this.airDirty = true;
      air.fillStyle(HOT, 0.72).fillCircle(rock.x, rock.y - 44, 15);
      air.fillStyle(SAFE, 0.95).fillCircle(rock.x, rock.y - 44, 7.5);
      return;
    }
    if (this.rockImages.ready) {
      this.rockImages.put(rock);
      return;
    }
    this.putDisc(rock.x, rock.y, 74, 28, 0x140c0a, 0.36);
    this.airDirty = true;
    air.fillStyle(HOT, 0.9).fillCircle(rock.x, rock.y - KARGAS_ROCK_HEIGHT, 28);
  }

  /** 잿불 흡수로 끌려오는 불씨: 카르가스 뿔로 향하는 흡입 기류선 + 베거나 패링할 수 있는 금빛 테두리 */
  private drawEmber(g: Phaser.GameObjects.Graphics, air: Phaser.GameObjects.Graphics, body: Vec, ember: SiphonEmber, now: number, pulling: boolean): void {
    const pulse = 0.78 + 0.22 * Math.sin(now / 65);
    this.groundDirty = true;
    if (this.art.ready) {
      const dx = body.x - ember.x, dy = body.y - 84 - (ember.y - 33);
      if (pulling) this.art.ember('siphon-stream', ember.x + dx / 2, ember.y - 33 + dy / 2,
        Math.hypot(dx, dy), 26, pulse * 0.82, ember.y + 1, Math.atan2(dy, dx));
      this.art.ember('ember', ember.x, ember.y - 33, 75, 81, 0.92 + pulse * 0.08, ember.y + 2);
      g.lineStyle(4, SAFE, 0.65 * pulse).strokeEllipse(ember.x, ember.y, 82, 48, 22);
      return;
    }
    g.lineStyle(12, HOT, 0.16 * pulse).lineBetween(ember.x, ember.y, body.x, body.y);
    g.lineStyle(3, GLOW, 0.5 * pulse).lineBetween(ember.x, ember.y, body.x, body.y);
    g.lineStyle(4, SAFE, 0.65 * pulse).strokeEllipse(ember.x, ember.y, 82, 48, 22);
    this.flames.at(ember.x, ember.y + 6, 76 * pulse, now, ember.y + 2);
    this.airDirty = true;
    air.fillStyle(GLOW, 0.92).fillCircle(ember.x, ember.y - 34, 15 * pulse);
    air.fillStyle(0xffffff, 0.95).fillCircle(ember.x, ember.y - 34, 7);
  }

  /** 원화의 뿔 위 불씨가 차례로 켜진다. 뿔을 잃으면 끝에 회색 파단면만 남는다. (Graphics 대신 풀링 스프라이트 사용) */
  private drawHorns({ body, sprite, fire }: KargasView, now: number): void {
    const marks = sprite?.hornMarks;
    let dotUsed = 0;
    let stubUsed = 0;
    if (sprite && marks) {
      const at = this.hornPoint;
      const depth = body.y + 2;
      const bright = 0.78 + 0.16 * Math.sin(now / 85);
      for (const [side, horn] of marks.entries()) {
        const broken = fire.broken && (marks.length === 1 || side === 1);
        for (let index = 0; index < Math.min(fire.cells, horn.length - Number(broken)); index++) {
          sprite.hornPoint(horn[index], at);
          const x = body.x + at.x, y = body.y + at.y;
          const dot = this.hornDots[dotUsed] ?? (this.hornDots[dotUsed] = this.scene.add.image(0, 0, HORN_DOT_KEY).setName('kargas-horn-dot'));
          dotUsed++;
          dot.setPosition(x, y).setAlpha(bright);
          if (dot.depth !== depth) dot.setDepth(depth);
          if (!dot.visible) dot.setVisible(true);
          if (index === fire.cells - 1) {
            this.flames.at(x, y + 6, 30 + fire.cells * (fire.full ? 13 : 6), now, body.y + 3);
          }
        }
        if (broken) {
          sprite.hornPoint(horn[horn.length - 1], at);
          const x = body.x + at.x, y = body.y + at.y;
          const stub = this.hornStubs[stubUsed] ?? (this.hornStubs[stubUsed] = this.scene.add.image(0, 0, HORN_STUB_KEY).setName('kargas-horn-stub'));
          stubUsed++;
          stub.setPosition(x, y);
          if (stub.depth !== depth) stub.setDepth(depth);
          if (!stub.visible) stub.setVisible(true);
        }
      }
    }
    for (let i = dotUsed; i < this.hornDots.length; i++) if (this.hornDots[i]!.visible) this.hornDots[i]!.setVisible(false);
    for (let i = stubUsed; i < this.hornStubs.length; i++) if (this.hornStubs[i]!.visible) this.hornStubs[i]!.setVisible(false);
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
          // 결계 밖까지 과도하게 커지는 반투명 오버드로우(최대 2960x1776)를 결계 크기에 맞춰 제한한다.
          const width = Math.min(r * 3.0, reach * 2.15);
          this.art.ground(frame, x, y, width, width * SQUASH, 1 - t * t);
          continue;
        }
        this.groundDirty = true;
        g.lineStyle(90 * fade + 10, HOT, 0.6 * fade).strokeEllipse(x, y, r * 2, r * 2 * SQUASH, 32);
        for (let i = 0; i < 16; i++) {
          const a = i / 16 * Math.PI * 2;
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
        this.groundDirty = true;
        g.fillStyle(HOT, 0.55 * fade).fillEllipse(x, y, rx * 2, ry * 2, 24);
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
        this.groundDirty = true;
        g.lineStyle(10 * fade, kind === 'cold' ? 0xd8dde6 : GLOW, 0.8 * fade).strokeEllipse(x, y, r * 2 * t, r * 2 * t * SQUASH, 28);
      }
    }
  }

  private drawSparks(depth: number, now: number): void {
    let used = 0;
    for (let s = this.sparkles.length - 1; s >= 0; s--) {
      const { x, y, at } = this.sparkles[s]!;
      const t = (now - at) / SPARK_MS;
      if (t >= 1) { this.sparkles.splice(s, 1); continue; }
      if (t < 0) continue;
      const r = 18 + 78 * t;
      const scale = (6 * (1 - t) + 1) / 7;
      const alpha = 1 - t;
      for (let i = 0; i < SPARK_DOTS; i++) {
        const a = i / SPARK_DOTS * Math.PI * 2 + 0.3;
        const dot = this.sparkDots[used] ?? (this.sparkDots[used] = this.scene.add.image(0, 0, SPARK_DOT_KEY).setName('kargas-spark'));
        used++;
        dot.setPosition(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.75 + 26 * t * t)
          .setScale(scale).setTint(i % 2 ? 0xffe08a : HOT).setAlpha(alpha);
        if (dot.depth !== depth) dot.setDepth(depth);
        if (!dot.visible) dot.setVisible(true);
      }
    }
    for (let i = used; i < this.sparkDots.length; i++) if (this.sparkDots[i]!.visible) this.sparkDots[i]!.setVisible(false);
  }

  destroy(): void {
    this.clear();
    this.ground.destroy();
    this.air.destroy();
    this.flames.destroy();
    this.wallImages.destroy();
    this.rockImages.destroy();
    this.art.destroy();
    this.edgeRing?.destroy();
    this.edgeRing = undefined;
    for (const dot of this.hornDots) dot.destroy();
    for (const stub of this.hornStubs) stub.destroy();
    for (const dot of this.sparkDots) dot.destroy();
    for (const r of this.rings) r.destroy();
    for (const d of this.discs) d.destroy();
    this.hornDots.length = 0;
    this.hornStubs.length = 0;
    this.sparkDots.length = 0;
    this.rings.length = 0;
    this.discs.length = 0;
  }
}
