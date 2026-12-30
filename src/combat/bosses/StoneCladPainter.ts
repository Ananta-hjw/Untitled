import type Phaser from 'phaser';
import type { Character } from '../../entities/Character';
import type { Arena } from '../bossArena';
import { BossEffectBursts } from '../BossEffectBursts';
import { QUARRY_EFFECTS } from '../quarryEffectsArt';
import { CLAD_ARMOR, CLAD_CRASH, CLAD_EFFECT, CLAD_MOTION, registerStoneClad, type CladMotionFrame, type RockFrame } from '../stoneCladArt';
import { STONE_CLAD, STONE_PARTS, spikeSpots, type SpikeRows, type StoneArmor, type StonePart } from '../stoneClad';
import type { Vec } from './BossSkills';
import type { CladCast, CladRock, CladShard } from './StoneCladSkills';
import { bakeTexture } from '../../world/bakedTexture';

/** 그림이 보는 보스의 지금 */
export interface CladView {
  body: Character;
  height: number;
  aim: Vec;
  cast?: Readonly<CladCast>;
  armor: StoneArmor;
  rocks: readonly CladRock[];
  shards: readonly CladShard[];
  arena?: Arena;
  opened: boolean;
}

const GROUND = -45;
const WARN = 0xb48cff;
const RED = 0xff705a;
const GOLD = 0xffdf8a;
const GRAIN = 0x9fe6ff;
const ICE = 0xcfeeff;
const SHADOW = 0x15121c;
/** 껴입은 돌은 얼음이 배어 푸르스름하다 */
const WORN_TINT = 0xb9cede;
const SQUASH = 0.6;
/** 떨어지는 돌이 보이기 시작하는 높이와 시간, 뛰어오르는 높이 */
const DROP_FROM = 520;
const FALL_MS = 300;
const LEAP_HEIGHT = 460;
const BURSTS = 16;
/** 솟은 돌은 이만에 다 자라고, 그 뒤 가라앉는다 */
const GROW_MS = 90;
const SPIKE_MS = 420;
const DUST_EVERY_MS = 60;

/** 돌이 붙은 자리: 몸이 보는 방향으로 forward, 위로 up (몸 높이의 비율), 그림 너비 */
const PLACES: Readonly<Record<StonePart, { forward: number; up: number; width: number }>> = {
  paw: { forward: 62, up: 0.16, width: 112 },
  back: { forward: -4, up: 0.6, width: 146 },
  tail: { forward: -84, up: 0.26, width: 116 },
};

/** 잠깐 터지는 그림: 앞뒤 두 장, 너비, 길이. lands면 땅에 붙어 선다 */
const BURST_ART = {
  crumble: { frames: ['crumble', 'crumble-fade'], size: 190, ms: 420, lands: false },
  crack: { frames: ['frost-shards', 'frost-shards'], size: 96, ms: 200, lands: false },
  ring: { frames: ['ice-wrap', 'ice-lock'], size: 330, ms: 420, lands: false },
  impact: { frames: ['rain-impact', 'rain-dust'], size: 192, ms: 320, lands: true },
  erupt: { frames: ['rain-impact', 'rain-dust'], size: 230, ms: 340, lands: true },
  bloom: { frames: ['ice-lock', 'ice-wrap'], size: 300, ms: 300, lands: false },
  dust: { frames: ['rain-dust', 'rain-dust'], size: 120, ms: 300, lands: true },
} as const;
export type CladBurst = keyof typeof BURST_ART;
interface Burst extends Vec { at: number; kind: CladBurst }

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const CLAD_RING_KEY = 'clad-ring-tex';
const CLAD_DISC_KEY = 'clad-disc-tex';
const CLAD_TEX_SIZE = 160;

/** 돌을 껴입는 자의 예고 고리·그림자 원반 텍스처. 경고 중 미리 나눠 굽는다(registry.ts). */
export const stoneCladArt = (textures: Phaser.Textures.TextureManager): Array<() => void> => [
  () => bakeTexture(textures, CLAD_RING_KEY, CLAD_TEX_SIZE, CLAD_TEX_SIZE, pen => {
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = 7;
    pen.beginPath();
    pen.arc(CLAD_TEX_SIZE / 2, CLAD_TEX_SIZE / 2, CLAD_TEX_SIZE / 2 - 5, 0, Math.PI * 2);
    pen.stroke();
  }),
  () => bakeTexture(textures, CLAD_DISC_KEY, CLAD_TEX_SIZE, CLAD_TEX_SIZE, pen => {
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(CLAD_TEX_SIZE / 2, CLAD_TEX_SIZE / 2, CLAD_TEX_SIZE / 2 - 2, 0, Math.PI * 2);
    pen.fill();
  }),
];

/** 필요한 만큼만 만들어 돌려쓰는 그림들: begin … next … end */
class ArtPool {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly make: () => Phaser.GameObjects.Image;
  private used = 0;

  constructor(make: () => Phaser.GameObjects.Image) { this.make = make; }

  begin(): void { this.used = 0; }
  next(): Phaser.GameObjects.Image {
    const art = this.images[this.used] ?? this.make();
    this.images[this.used++] = art;
    if (!art.visible) art.setVisible(true);
    return art;
  }
  end(): void {
    for (let i = this.used; i < this.images.length && this.images[i]!.visible; i++) this.images[i]!.setVisible(false);
  }
  clear(): void { this.begin(); this.end(); }
  destroy(): void {
    for (const art of this.images) art.destroy();
    this.images.length = 0;
    this.used = 0;
  }
}

/** 돌을 껴입는 자의 그림: 몸짓(파고들기·뛰어오르기), 몸에 붙은 돌, 베기 궤적, 떨어지고 솟고 나는 돌, 예고 */
export class StoneCladPainter {
  /** 앞발과 꼬리가 긁어 올리는 돌가루 */
  private readonly gravel: BossEffectBursts;
  private readonly crashArt: BossEffectBursts;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly grain: readonly Phaser.GameObjects.Image[];
  private readonly plates: Readonly<Record<StonePart, Phaser.GameObjects.Image>>;
  private readonly mantle: Phaser.GameObjects.Image;
  private readonly rockArt: ArtPool;
  private readonly shardArt: ArtPool;
  private readonly spikeArt: ArtPool;
  private readonly ringArt: ArtPool;
  private readonly discArt: ArtPool;
  private readonly pieces: readonly Phaser.GameObjects.Image[];
  private readonly bursts: Burst[] = [];
  private readonly cut: Phaser.GameObjects.Image;
  private readonly burrowArt: Phaser.GameObjects.Image;
  /** 방금 솟은 돌들 */
  private readonly risen: { x: number; y: number; at: number; frame: CladMotionFrame }[] = [];
  private spikesOf = 0;
  private dustAt = 0;
  private posed = false;
  private dirty = false;

  constructor(scene: Phaser.Scene) {
    registerStoneClad(scene);
    for (const bake of stoneCladArt(scene.textures)) bake();
    this.crashArt = new BossEffectBursts(scene, CLAD_CRASH);
    this.gravel = new BossEffectBursts(scene, QUARRY_EFFECTS);
    this.ground = scene.add.graphics().setDepth(GROUND).setName('clad-ground');
    this.air = scene.add.graphics().setName('clad-air');
    const rock = (name: string, frame: RockFrame) => scene.add.image(0, 0, CLAD_ARMOR, frame).setName(`clad-${name}`).setVisible(false);
    const plate = (part: StonePart) => rock(part, part).setOrigin(0.5, 0.6).setTint(WORN_TINT);
    this.plates = { paw: plate('paw'), back: plate('back'), tail: plate('tail') };
    this.mantle = rock('mantle', 'mantle').setOrigin(0.5, 0.86).setTint(WORN_TINT);
    this.rockArt = new ArtPool(() => rock('falling', 'falling').setOrigin(0.5, 0.86));
    this.shardArt = new ArtPool(() => rock('shard', 'falling').setTint(WORN_TINT));
    const motion = (name: string, frame: CladMotionFrame) => scene.add.image(0, 0, CLAD_MOTION, frame).setName(name).setVisible(false);
    this.spikeArt = new ArtPool(() => motion('clad-rising-stone', 'spike').setOrigin(0.5, 0.94));
    this.ringArt = new ArtPool(() => scene.add.image(0, 0, CLAD_RING_KEY).setDepth(GROUND).setName('clad-ring').setVisible(false));
    this.discArt = new ArtPool(() => scene.add.image(0, 0, CLAD_DISC_KEY).setDepth(GROUND).setName('clad-disc').setVisible(false));
    this.cut = motion('clad-cut', 'dash');
    this.burrowArt = motion('clad-burrow-trail', 'burrow');
    const effect = (frame: string, name: string) => scene.add.image(0, 0, CLAD_EFFECT, frame).setName(name).setVisible(false);
    this.pieces = Array.from({ length: BURSTS }, () => effect('crumble', 'clad-burst'));
    this.grain = Array.from({ length: 2 }, () => effect('grain', 'clad-grain'));
  }

  partAt(part: StonePart, body: Vec, aim: Vec, height: number): Vec {
    const { forward, up } = PLACES[part];
    return { x: body.x + aim.x * forward, y: body.y + aim.y * forward * SQUASH - height * up };
  }

  crumble(at: Vec, now: number): void { this.burst('crumble', at, now); }
  crack(at: Vec, now: number): void { this.burst('crack', at, now); }
  burst(kind: CladBurst, { x, y }: Vec, at: number): void {
    if (this.bursts.length === BURSTS) this.bursts.shift();
    this.bursts.push({ x, y, at, kind });
  }

  crash({ x, y }: Vec, now: number): void {
    this.crashArt.play(['crash-fissure', 'crash-wave', 'crash-dust'], x, y, GROUND + 2, now, 480, STONE_CLAD.dive.rx * 2, 0.5, 0.56);
  }

  /** 앞발이나 꼬리가 땅을 긁어 돌가루가 튄다 */
  scrape(kind: 'paw' | 'tail', body: Vec, aim: Vec, now: number): void {
    const paw = kind === 'paw', direction = Math.atan2(aim.y * .65, aim.x);
    const x = body.x + aim.x * (paw ? 84 : -40), y = body.y + aim.y * (paw ? 54 : -26);
    const width = paw ? 172 : 324, rotation = paw ? direction + .35 : Math.sin(direction) * .24;
    this.gravel.play([paw ? 'paw-gravel' : 'tail-gravel', 'quarry-dust'], x, y, body.y + 5, now, 340, width, paw ? .27 : .5, .77, rotation);
  }

  /** 돌 하나가 땅에서 솟는다 */
  rise({ x, y }: Vec, at: number): void {
    this.risen.push({ x, y, at, frame: 'pillar' });
    this.burst('impact', { x, y }, at);
  }

  /** 기술이 끊기거나 끝났다: 예고 그림만 지운다 */
  settle(): void {
    if (this.cut.visible) this.cut.setVisible(false);
    if (this.burrowArt.visible) this.burrowArt.setVisible(false);
    if (this.dirty) {
      this.ground.clear();
      this.air.clear();
      this.dirty = false;
    }
    for (const art of this.grain) if (art.visible) art.setVisible(false);
  }

  /** 몸을 땅 위의 제 모습으로 되돌린다 */
  stand(body: Character): void {
    if (!this.posed) return;
    this.posed = false;
    body.sprite.setPosition(0, 0).setScale(1).setAlpha(1);
  }

  clear(): void {
    this.settle();
    this.gravel.clear();
    this.crashArt.clear();
    this.bursts.length = 0;
    this.risen.length = 0;
    for (const pool of [this.rockArt, this.shardArt, this.spikeArt, this.ringArt, this.discArt]) pool.clear();
    for (const art of [...Object.values(this.plates), this.mantle, ...this.pieces]) art.setVisible(false);
  }

  private putRing(x: number, y: number, w: number, h: number, tint: number, alpha: number): void {
    this.ringArt.next().setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
  }

  private putDisc(x: number, y: number, w: number, h: number, tint: number, alpha: number): void {
    this.discArt.next().setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
  }

  draw(view: CladView, now: number): void {
    this.settle();
    this.ringArt.begin();
    this.discArt.begin();
    const { cast, body } = view, blink = 0.5 + 0.5 * Math.sin(now / 60);
    const lift = this.poseBody(body, cast, now);
    this.drawArmor(view, lift, now);
    this.drawRocks(view.rocks, now, blink);
    this.drawShards(view.shards, now);
    if (cast) this.drawCast(view, cast, now, blink);
    this.ringArt.end();
    this.discArt.end();
    this.drawRisen(now);
    this.drawBursts(now);
    this.gravel.update(now);
    this.crashArt.update(now);
  }

  // ---------------------------------------------------------------- 몸짓

  /** 파고들기는 땅으로 납작하게, 내리꽂기는 하늘로. 돌려주는 값은 몸이 뜬 높이 (땅속이면 undefined) */
  private poseBody(body: Character, cast: Readonly<CladCast> | undefined, now: number): number | undefined {
    if (!cast) { this.stand(body); return 0; }
    const elapsed = now - cast.at, { burrow, dive } = STONE_CLAD, kind = cast.beats[cast.round]?.kind;
    let up = 0, sx = 1, sy = 1, alpha = 1, posed = true;
    if (cast.hidden) alpha = 0;
    else if (cast.step === 'sink') {
      const p = clamp(elapsed / burrow.sinkMs) ** 2;
      sx = 1 + 0.25 * p; sy = 1 - 0.95 * p; alpha = 1 - p ** 3;
    } else if (cast.step === 'rise') {
      const p = clamp(elapsed / burrow.riseMs), pop = Math.sin(Math.PI * p);
      sx = 0.8 + 0.2 * p - 0.06 * pop; sy = 0.2 + 0.8 * p + 0.2 * pop;
    } else if (kind === 'dive' && cast.step === 'windup') {
      const left = cast.windupMs - elapsed, rising = clamp(elapsed / dive.leapMs), falling = clamp(1 - left / dive.fallMs);
      up = LEAP_HEIGHT * (falling > 0 ? 1 - falling * falling : 1 - (1 - rising) ** 2);
      alpha = falling > 0 ? 1 : 1 - rising ** 3;
      sx = 0.86; sy = 1.14;
    } else if (kind === 'dive' && cast.step === 'strike') {
      const p = clamp(elapsed / dive.strikeMs);
      sx = 1.24 - 0.24 * p; sy = 0.72 + 0.28 * p;
    } else if (cast.step === 'windup') {
      const p = clamp(elapsed / 160);
      sx = 1 + 0.07 * p; sy = 1 - 0.08 * p;
    } else posed = false;
    if (!posed) { this.stand(body); return 0; }
    this.posed = true;
    body.sprite.setPosition(0, -up).setScale(sx, sy).setAlpha(alpha);
    return alpha > 0.35 ? up : undefined;
  }

  /** 몸에 붙은 돌: 갈라질수록 작아지고 떨린다. 몸보다 앞이면 앞에, 뒤면 뒤에 그린다 */
  private drawArmor({ body, height, aim, armor, cast }: CladView, lift: number | undefined, now: number): void {
    for (const part of STONE_PARTS) {
      const art = this.plates[part], left = armor.mantled || lift === undefined ? 0 : armor.left(part);
      art.setVisible(left > 0);
      if (left <= 0) continue;
      const at = this.partAt(part, body, aim, height), { width, forward } = PLACES[part];
      const loose = left < 0.5 ? Math.sin(now / 45) * 2.4 : 0, squeeze = body.sprite.scaleY;
      art.setPosition(at.x + loose, body.y + (at.y - body.y) * squeeze - lift!).setScale((width / art.width) * (0.72 + 0.28 * left))
        .setFlipX(aim.x < 0).setDepth(body.y + (part === 'back' ? 1 : Math.sign(aim.y * forward || 1)));
    }
    this.mantle.setVisible(armor.mantled);
    if (armor.mantled) {
      // 돌조각을 뿜기 직전에 돌 전체가 부푼다.
      const swell = cast?.step === 'windup' ? 0.07 * clamp((now - cast.at) / cast.windupMs) ** 3 : 0;
      this.mantle.setPosition(body.x - aim.x * 10, body.y - height * 0.2).setDepth(body.y + 1).setFlipX(aim.x < 0)
        .setScale((height * 1.45 / this.mantle.width) * (0.9 + 0.1 * armor.mantleLeft + swell));
    }
    if (armor.grain) this.drawGrain(armor.grain, body, aim, height, now);
  }

  /** 드러난 결: 그쪽 땅에 부채꼴, 돌 위에 빛나는 금 */
  private drawGrain(side: StonePart, body: Vec, aim: Vec, height: number, now: number): void {
    this.dirty = true;
    const glow = 0.55 + 0.45 * Math.sin(now / 110), facing = Math.atan2(aim.y / SQUASH, aim.x);
    const { front, rear } = STONE_CLAD.sides, rad = Math.PI / 180;
    const arcs = side === 'paw' ? [[-front, front]] : side === 'tail' ? [[rear, 360 - rear]] : [[front, rear], [-rear, -front]];
    for (const [index, [from, to]] of arcs.entries()) {
      const g = this.ground, points = 14;
      g.fillStyle(GRAIN, 0.16 + 0.16 * glow).beginPath().moveTo(body.x, body.y);
      for (let i = 0; i <= points; i++) {
        const angle = facing + (from! + ((to! - from!) * i) / points) * rad;
        g.lineTo(body.x + Math.cos(angle) * 215, body.y + Math.sin(angle) * 215 * SQUASH);
      }
      g.closePath().fillPath();
      const middle = facing + ((from! + to!) / 2) * rad;
      const x = body.x + Math.cos(middle) * 74, y = body.y + Math.sin(middle) * 44 - height * 0.42;
      const art = this.grain[index]!;
      art.setVisible(true).setPosition(x, y).setDepth(body.y + 3)
        .setScale(126 / art.height).setAlpha(0.65 + 0.35 * glow);
    }
  }

  // ---------------------------------------------------------------- 기술의 예고와 궤적

  private drawCast({ body, aim, height, arena }: CladView, cast: Readonly<CladCast>, now: number, blink: number): void {
    const elapsed = now - cast.at, kind = cast.beats[cast.round]?.kind;
    if (cast.step === 'run' || (cast.hidden && cast.step === 'windup')) this.trail(body, aim, cast, now);
    if (cast.step === 'windup') {
      const p = clamp(elapsed / cast.windupMs);
      if (kind === 'dash') this.lane(body, aim, p);
      else if (kind === 'tail') this.sweep(body, p, blink);
      else if (kind === 'dive') this.landing(body, elapsed, cast.windupMs, blink);
      else if (kind === 'spikes' && arena) this.bands(cast.rows!, arena, p, blink);
    }
    if (cast.step !== 'strike') return;
    if (kind === 'spikes' && this.spikesOf !== cast.at && arena) {
      this.spikesOf = cast.at;
      for (const { x, y } of spikeSpots(cast.rows!, arena)) this.risen.push({ x, y, at: cast.at, frame: 'spike' });
    }
    this.air.setDepth(body.y + 4);
    if (kind === 'dash') this.streak(cast.from!, body, height, clamp(elapsed / STONE_CLAD.dash.strikeMs));
    else if (kind === 'upper') this.crescent(body, aim, height, clamp(elapsed / STONE_CLAD.upper.strikeMs));
    else if (kind === 'tail') this.whirl(body, clamp(elapsed / STONE_CLAD.tail.strikeMs));
  }

  /** 땅속을 달린다: 흙이 솟은 자국과 먼지 */
  private trail({ x, y }: Vec, aim: Vec, cast: Readonly<CladCast>, now: number): void {
    const running = cast.step === 'run', { from, to } = cast;
    const dx = running && from && to ? to.x - from.x : aim.x;
    const dy = running && from && to ? to.y - from.y : aim.y;
    const angle = Math.atan2(dy, dx), shake = Math.sin(now / 28) * 3;
    const art = this.burrowArt;
    art.setVisible(true).setPosition(x + shake, y).setDepth(GROUND + 1)
      .setRotation(angle).setScale((running ? 154 : 120) / art.width, 42 / art.height).setAlpha(0.86);
    if (now - this.dustAt < (running ? DUST_EVERY_MS : DUST_EVERY_MS * 4)) return;
    this.dustAt = now;
    this.burst('dust', { x, y: y + 6 }, now);
  }

  /** 스쳐 베기가 지나갈 길: 금빛 띠가 끝까지 차오르면 친다 */
  private lane({ x, y }: Vec, aim: Vec, p: number): void {
    this.dirty = true;
    const { distance, ry } = STONE_CLAD.dash, nx = -aim.y, ny = aim.x;
    const strip = (length: number, half: number) => {
      this.ground.beginPath().moveTo(x + nx * half, y + ny * half);
      this.ground.lineTo(x + aim.x * length + nx * half * 0.3, y + aim.y * length + ny * half * 0.3);
      this.ground.lineTo(x + aim.x * length - nx * half * 0.3, y + aim.y * length - ny * half * 0.3);
      this.ground.lineTo(x - nx * half, y - ny * half).closePath().fillPath();
    };
    this.ground.fillStyle(GOLD, 0.1);
    strip(distance, ry * 0.8);
    this.ground.fillStyle(GOLD, 0.2);
    strip(distance * p, ry * 0.6);
  }

  private sweep({ x, y }: Vec, p: number, blink: number): void {
    const { rx, ry } = STONE_CLAD.tail;
    if (p > 0.02) this.putDisc(x, y, rx * 2 * p, ry * 2 * p, RED, 0.08 + 0.18 * p);
    this.putRing(x, y, rx * 2, ry * 2, RED, 0.5 + 0.4 * blink);
  }

  /** 내리꽂힐 자리: 쫓는 동안은 옅은 그림자, 굳으면 테가 짙어진다 */
  private landing({ x, y }: Vec, elapsed: number, windupMs: number, blink: number): void {
    const { leapMs, lockMs, rx, ry } = STONE_CLAD.dive;
    if (elapsed < leapMs * 0.6) return;
    const left = windupMs - elapsed, locked = left <= lockMs, p = locked ? 1 - left / lockMs : 0;
    this.putDisc(x, y, rx * 2 * (0.55 + 0.45 * p), ry * 2 * (0.55 + 0.45 * p), SHADOW, 0.2 + 0.3 * p);
    this.putRing(x, y, rx * 2, ry * 2, WARN, locked ? 0.6 + 0.4 * blink : 0.45);
  }

  /** 돌창이 솟을 띠 (결계 모양으로 잘라 그린다) */
  private bands({ axis, from, width, parity }: SpikeRows, arena: Arena, p: number, blink: number): void {
    this.dirty = true;
    const g = this.ground, across = axis === 'x', center = arena[axis], half = (across ? arena.rx : arena.ry) * 0.97, long = (across ? arena.ry : arena.rx) * 0.97;
    const middle = across ? arena.y : arena.x, point = (a: number, b: number, first: boolean) => {
      const x = across ? a : b, y = across ? b : a;
      if (first) g.moveTo(x, y); else g.lineTo(x, y);
    };
    g.fillStyle(WARN, 0.1 + 0.22 * p + 0.06 * blink);
    const last = Math.ceil((center + half - from) / width);
    for (let band = Math.floor((center - half - from) / width); band <= last; band++) {
      if (Math.abs(band) % 2 !== parity) continue;
      const a0 = Math.max(center - half, from + band * width), a1 = Math.min(center + half, from + (band + 1) * width);
      if (a1 <= a0) continue;
      g.beginPath();
      for (let side = 1; side >= -1; side -= 2) {
        for (let i = 0; i <= 4; i++) {
          const a = side > 0 ? a0 + ((a1 - a0) * i) / 4 : a1 - ((a1 - a0) * i) / 4;
          point(a, middle + side * long * Math.sqrt(Math.max(0, 1 - ((a - center) / half) ** 2)), side > 0 && i === 0);
        }
      }
      g.closePath().fillPath();
    }
  }

  /** 검기의 길이는 이번 타에 실제로 지나온 거리에 맞춘다. */
  private streak(from: Vec, to: Vec, height: number, p: number): void {
    const dx = to.x - from.x, dy = to.y - from.y;
    const art = this.cut.setFrame('dash');
    art.setVisible(true).setPosition((from.x + to.x) / 2, (from.y + to.y) / 2 - height * 0.36)
      .setDepth(to.y + 4).setRotation(Math.atan2(dy, dx)).setFlipX(false)
      .setScale((Math.hypot(dx, dy) + 120) / art.width, (47 + 28 * p) / art.height).setAlpha(1 - p ** 3);
  }

  private crescent(body: Vec, aim: Vec, height: number, p: number): void {
    const art = this.cut.setFrame('upper');
    const scale = (140 + 125 * p) / art.height;
    art.setVisible(true).setPosition(body.x + aim.x * 78, body.y + aim.y * 42 - height * (0.29 + p * 0.24))
      .setDepth(body.y + 4).setRotation(0).setFlipX(aim.x < 0).setScale(scale).setAlpha(1 - p ** 3);
  }

  private whirl(body: Vec, p: number): void {
    const art = this.cut.setFrame('tail'), { rx, ry } = STONE_CLAD.tail;
    const reach = 0.52 + 0.48 * p;
    art.setVisible(true).setPosition(body.x, body.y - 26).setDepth(body.y + 4)
      .setRotation(0).setFlipX(false).setScale(rx * 2 * reach / art.width, ry * 2 * reach / art.height)
      .setAlpha(1 - p ** 3);
  }

  // ---------------------------------------------------------------- 돌

  private drawRocks(rocks: readonly CladRock[], now: number, blink: number): void {
    const { rockArt } = this, { rx, ry } = STONE_CLAD.rock;
    rockArt.begin();
    for (const { x, y, kind, from, landsAt } of rocks) {
      const p = clamp((now - from) / (landsAt - from)), left = landsAt - now;
      this.putDisc(x, y, rx * 2 * (0.4 + 0.6 * p), ry * 2 * (0.4 + 0.6 * p), SHADOW, 0.14 + 0.28 * p);
      this.putRing(x, y, rx * 2, ry * 2, WARN, 0.5 + 0.4 * blink);
      if (kind !== 'fall' || left > FALL_MS) continue;
      const drop = Math.max(0, left / FALL_MS), stone = rockArt.next();
      stone.setPosition(x, y - DROP_FROM * drop * drop).setDepth(y + 1).setScale(108 / stone.width);
    }
    rockArt.end();
  }

  private drawShards(shards: readonly CladShard[], now: number): void {
    const { shardArt } = this;
    shardArt.begin();
    for (const { x, y, dx, dy, gone, range } of shards) {
      this.dirty = true;
      const fade = clamp((range - gone) / 90), art = shardArt.next();
      art.setPosition(x, y - 54).setDepth(y).setScale(46 / art.width).setRotation(Math.atan2(dy, dx) - Math.PI / 2 + Math.sin(now / 50 + gone) * 0.06).setAlpha(fade);
      this.putDisc(x, y, 40, 18, SHADOW, 0.3 * fade);
      this.putDisc(x, y, 62, 30, ICE, 0.16 * fade);
      this.air.lineStyle(9, GRAIN, 0.3 * fade).lineBetween(x - dx * 62, y - 54 - dy * 62, x, y - 54);
    }
    if (shards.length) this.air.setDepth(shards[0]!.y - 1);
    shardArt.end();
  }

  /** 솟았다가 가라앉는 돌들 */
  private drawRisen(now: number): void {
    const { spikeArt, risen } = this;
    // 솟은 차례대로 쌓이고 머무는 시간이 같으니, 오래된 것은 늘 앞에 있다.
    let gone = 0;
    while (gone < risen.length && now - risen[gone]!.at >= SPIKE_MS) gone++;
    if (gone) risen.splice(0, gone);
    spikeArt.begin();
    for (const [i, { x, y, at, frame }] of risen.entries()) {
      const elapsed = now - at, grown = elapsed < GROW_MS ? elapsed / GROW_MS : 1 - clamp((elapsed - GROW_MS * 2) / (SPIKE_MS - GROW_MS * 2)) ** 2;
      const art = spikeArt.next().setFrame(frame), scale = (frame === 'pillar' ? 126 : 82 + (i % 3) * 9) / art.width;
      art.setPosition(x, y + 8).setDepth(y).setFlipX(i % 2 === 0).setScale(scale, scale * Math.max(0.02, grown)).setAlpha(0.4 + 0.6 * grown);
    }
    spikeArt.end();
  }

  private drawBursts(now: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) if (now - this.bursts[i]!.at >= BURST_ART[this.bursts[i]!.kind].ms) this.bursts.splice(i, 1);
    this.pieces.forEach((art, i) => {
      const burst = this.bursts[i];
      if (art.visible !== !!burst) art.setVisible(!!burst);
      if (!burst) return;
      const { frames, size, ms, lands } = BURST_ART[burst.kind], p = (now - burst.at) / ms;
      art.setFrame(frames[p < 0.43 ? 0 : 1]!).setPosition(burst.x, burst.y).setDepth(burst.y + (lands ? 12 : 190))
        .setOrigin(0.5, lands ? 0.86 : 0.5).setScale((size / art.width) * (0.83 + 0.25 * p)).setAlpha(1 - p * p);
    });
  }

  destroy(): void {
    this.clear();
    this.gravel.destroy();
    this.crashArt.destroy();
    this.ground.destroy();
    this.air.destroy();
    this.mantle.destroy();
    this.cut.destroy();
    this.burrowArt.destroy();
    for (const p of Object.values(this.plates)) p.destroy();
    for (const o of this.pieces) o.destroy();
    for (const o of this.grain) o.destroy();
    this.rockArt.destroy();
    this.shardArt.destroy();
    this.spikeArt.destroy();
    this.ringArt.destroy();
    this.discArt.destroy();
  }
}
