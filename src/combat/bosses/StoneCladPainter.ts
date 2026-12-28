import type Phaser from 'phaser';
import { BossEffectBursts } from '../BossEffectBursts';
import { QUARRY_EFFECTS } from '../quarryEffectsArt';
import { CLAD_ARMOR, CLAD_EFFECT, registerStoneClad, type RockFrame } from '../stoneCladArt';
import { STONE_CLAD, STONE_PARTS, type StoneArmor, type StonePart } from '../stoneClad';
import type { Vec } from './BossSkills';
import type { CladCast, GroundStone } from './StoneCladSkills';

/** 그림이 보는 보스의 지금 */
export interface CladView {
  body: Vec;
  height: number;
  aim: Vec;
  cast?: Readonly<CladCast>;
  armor: StoneArmor;
  stones: readonly GroundStone[];
  opened: boolean;
}

const GROUND = -45;
const WARN = 0xb48cff;
const RED = 0xff705a;
const GRAIN = 0x9fe6ff;
const ICE = 0xcfeeff;
/** 껴입은 돌은 얼음이 배어 푸르스름하다 */
const WORN_TINT = 0xb9cede;
const DROP_FROM = 520;
const FALL_MS = 420;
const BURSTS = 8;
const CRUMBLE_MS = 420;
const CRACK_MS = 200;
const RING_MS = 360;

/** 돌이 붙은 자리: 몸이 보는 방향으로 forward, 위로 up (몸 높이의 비율), 그림 너비 */
const PLACES: Readonly<Record<StonePart, { forward: number; up: number; width: number }>> = {
  paw: { forward: 62, up: 0.16, width: 112 },
  back: { forward: -4, up: 0.6, width: 146 },
  tail: { forward: -84, up: 0.26, width: 116 },
};

interface Burst extends Vec { at: number; kind: 'crumble' | 'crack' | 'ring' | 'impact' }

/** 돌을 껴입는 자의 그림: 몸에 붙은 돌 셋과 큰 돌, 드러난 결, 떨어지는 돌과 바닥에 남은 돌, 꼬리가 휩쓸 자리 */
export class StoneCladPainter {
  private readonly gravel: BossEffectBursts;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly grain: readonly Phaser.GameObjects.Image[];
  private readonly wrapping: Phaser.GameObjects.Image;
  private readonly plates: Readonly<Record<StonePart, Phaser.GameObjects.Image>>;
  private readonly mantle: Phaser.GameObjects.Image;
  private readonly lying: readonly Phaser.GameObjects.Image[];
  private readonly falling: readonly Phaser.GameObjects.Image[];
  private readonly pieces: readonly Phaser.GameObjects.Image[];
  private readonly bursts: Burst[] = [];
  private dirty = false;

  constructor(scene: Phaser.Scene) {
    registerStoneClad(scene);
    this.gravel = new BossEffectBursts(scene, QUARRY_EFFECTS);
    this.ground = scene.add.graphics().setDepth(GROUND).setName('clad-ground');
    const rock = (name: string, frame: RockFrame) => scene.add.image(0, 0, CLAD_ARMOR, frame).setName(`clad-${name}`).setVisible(false);
    const plate = (part: StonePart) => rock(part, part).setOrigin(0.5, 0.6).setTint(WORN_TINT);
    this.plates = { paw: plate('paw'), back: plate('back'), tail: plate('tail') };
    this.mantle = rock('mantle', 'mantle').setOrigin(0.5, 0.86).setTint(WORN_TINT);
    this.lying = Array.from({ length: STONE_CLAD.ground.max }, () => rock('lying', 'lying').setOrigin(0.5, 0.86));
    this.falling = Array.from({ length: Math.max(...STONE_CLAD.rain.count) }, () => rock('falling', 'falling').setOrigin(0.5, 0.86));
    const effect = (frame: string, name: string) => scene.add.image(0, 0, CLAD_EFFECT, frame).setName(name).setVisible(false);
    this.pieces = Array.from({ length: BURSTS }, () => effect('crumble', 'clad-burst'));
    this.grain = Array.from({ length: 2 }, () => effect('grain', 'clad-grain'));
    this.wrapping = effect('ice-wrap', 'clad-ice-wrap');
  }

  partAt(part: StonePart, body: Vec, aim: Vec, height: number): Vec {
    const { forward, up } = PLACES[part];
    return { x: body.x + aim.x * forward, y: body.y + aim.y * forward * 0.6 - height * up };
  }

  crumble(at: Vec, now: number): void { this.burst('crumble', at, now); }
  impact(at: Vec, now: number): void { this.burst('impact', at, now); }
  crack(at: Vec, now: number): void { this.burst('crack', at, now); }
  ring(at: Vec, now: number): void { this.burst('ring', at, now); }

  sweep(kind: 'paw' | 'tail', body: Vec, aim: Vec, now: number): void {
    const paw = kind === 'paw', direction = Math.atan2(aim.y * .65, aim.x);
    const x = body.x + aim.x * (paw ? 84 : -40), y = body.y + aim.y * (paw ? 54 : -26);
    const width = paw ? 172 : 324, rotation = paw ? direction + .35 : Math.sin(direction) * .24;
    this.gravel.play([paw ? 'paw-gravel' : 'tail-gravel', 'quarry-dust'], x, y, body.y + 5, now, 340, width, paw ? .27 : .5, .77, rotation);
  }

  /** 기술이 끊기거나 끝났다: 예고 그림만 지운다 */
  settle(): void {
    if (this.dirty) {
      this.ground.clear();
      this.dirty = false;
    }
    for (const art of [...this.falling, ...this.grain, this.wrapping]) if (art.visible) art.setVisible(false);
  }

  clear(): void {
    this.settle();
    this.gravel.clear();
    this.bursts.length = 0;
    for (const art of [...Object.values(this.plates), this.mantle, ...this.lying, ...this.pieces]) art.setVisible(false);
  }

  draw(view: CladView, now: number): void {
    this.settle();
    this.drawArmor(view, now);
    this.drawLying(view.stones, now);
    this.drawBursts(now);
    this.gravel.update(now);
    const { cast, body } = view;
    if (!cast) return;
    const elapsed = now - cast.at, blink = 0.5 + 0.5 * Math.sin(now / 60);
    if (cast.skill === 'rain' && cast.step === 'telegraph') this.drawRain(cast, elapsed, blink);
    if (cast.skill === 'tail' && cast.step === 'windup') this.drawSweep(body, Math.min(1, elapsed / STONE_CLAD.tail.windupMs), blink);
    if (cast.stone && view.stones.includes(cast.stone)) {
      this.drawAim(cast.stone, blink);
      if (cast.skill === 'wear' && cast.step !== 'walk') this.drawWrap(cast.stone, elapsed, blink, 150);
    }
    if ((cast.skill === 'mantle' || cast.skill === 'tear') && cast.step === 'cast') this.drawWrap({ x: body.x, y: body.y - view.height * .35 }, elapsed, blink, view.height * 1.55);
  }

  /** 몸에 붙은 돌: 갈라질수록 작아지고 떨린다. 몸보다 앞이면 앞에, 뒤면 뒤에 그린다 */
  private drawArmor({ body, height, aim, armor, cast }: CladView, now: number): void {
    for (const part of STONE_PARTS) {
      const art = this.plates[part], left = armor.mantled ? 0 : armor.left(part);
      art.setVisible(left > 0);
      if (left <= 0) continue;
      const at = this.partAt(part, body, aim, height), { width, forward } = PLACES[part];
      const loose = left < 0.5 ? Math.sin(now / 45) * 2.4 : 0;
      art.setPosition(at.x + loose, at.y).setScale((width / art.width) * (0.72 + 0.28 * left))
        .setFlipX(aim.x < 0).setDepth(body.y + (part === 'back' ? 1 : Math.sign(aim.y * forward || 1)));
    }
    this.mantle.setVisible(armor.mantled);
    if (armor.mantled) {
      const breath = cast?.skill === 'pant' ? 1 + 0.02 * Math.sin(now / 130) : 1;
      this.mantle.setPosition(body.x - aim.x * 10, body.y - height * 0.2).setDepth(body.y + 1).setFlipX(aim.x < 0)
        .setScale((height * 1.45 / this.mantle.width) * (0.9 + 0.1 * armor.mantleLeft) * breath);
    }
    if (armor.grain) this.drawGrain(armor.grain, body, aim, height, now);
  }

  /** 드러난 결: 그쪽 땅에 부채꼴, 돌 위에 빛나는 금 */
  private drawGrain(side: StonePart, body: Vec, aim: Vec, height: number, now: number): void {
    this.dirty = true;
    const glow = 0.55 + 0.45 * Math.sin(now / 110), facing = Math.atan2(aim.y / 0.6, aim.x);
    const { front, rear } = STONE_CLAD.sides, rad = Math.PI / 180;
    const arcs = side === 'paw' ? [[-front, front]] : side === 'tail' ? [[rear, 360 - rear]] : [[front, rear], [-rear, -front]];
    for (const [index, [from, to]] of arcs.entries()) {
      const g = this.ground, points = 14;
      g.fillStyle(GRAIN, 0.16 + 0.16 * glow).beginPath().moveTo(body.x, body.y);
      for (let i = 0; i <= points; i++) {
        const angle = facing + (from! + ((to! - from!) * i) / points) * rad;
        g.lineTo(body.x + Math.cos(angle) * 215, body.y + Math.sin(angle) * 215 * 0.6);
      }
      g.closePath().fillPath();
      const middle = facing + ((from! + to!) / 2) * rad;
      const x = body.x + Math.cos(middle) * 74, y = body.y + Math.sin(middle) * 44 - height * 0.42;
      const art = this.grain[index]!;
      art.setVisible(true).setPosition(x, y).setDepth(body.y + 3)
        .setScale(126 / art.height).setAlpha(0.65 + 0.35 * glow);
    }
  }

  private drawLying(stones: readonly GroundStone[], now: number): void {
    this.lying.forEach((art, i) => {
      const stone = stones[i];
      art.setVisible(!!stone);
      if (stone) art.setPosition(stone.x, stone.y).setDepth(stone.y).setScale(92 / art.width).setAlpha(stone.until - now < 1500 ? 0.55 + 0.45 * Math.sin(now / 80) : 1);
    });
  }

  private drawRain(cast: Readonly<CladCast>, elapsed: number, blink: number): void {
    this.dirty = true;
    const { rx, ry, telegraphMs, gapMs } = STONE_CLAD.rain;
    for (let i = cast.fallen!; i < cast.spots!.length; i++) {
      const { x, y } = cast.spots![i]!, landsAt = telegraphMs + i * gapMs, p = Math.min(1, elapsed / landsAt);
      this.ground.fillStyle(0x15121c, 0.14 + 0.26 * p).fillEllipse(x, y, rx * 2 * (0.4 + 0.6 * p), ry * 2 * (0.4 + 0.6 * p));
      this.ground.lineStyle(4, WARN, 0.5 + 0.4 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
      const left = landsAt - elapsed, stone = this.falling[i]!;
      if (left > FALL_MS) continue;
      const drop = Math.max(0, left / FALL_MS);
      stone.setPosition(x, y - DROP_FROM * drop * drop).setDepth(y + 1).setScale(118 / stone.width).setVisible(true);
    }
  }

  private drawSweep({ x, y }: Vec, p: number, blink: number): void {
    this.dirty = true;
    const { rx, ry } = STONE_CLAD.tail;
    this.ground.fillStyle(RED, 0.08 + 0.18 * p).fillEllipse(x, y, rx * 2 * p, ry * 2 * p);
    this.ground.lineStyle(4, RED, 0.5 + 0.4 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 껴입으러 가는 돌: 깨야 할 돌임을 알린다 */
  private drawAim({ x, y }: Vec, blink: number): void {
    this.dirty = true;
    this.ground.lineStyle(4, ICE, 0.55 + 0.45 * blink).strokeEllipse(x, y, 128, 74);
  }

  private burst(kind: Burst['kind'], { x, y }: Vec, at: number): void {
    if (this.bursts.length === BURSTS) this.bursts.shift();
    this.bursts.push({ x, y, at, kind });
  }

  private drawBursts(now: number): void {
    const last = { crumble: CRUMBLE_MS, crack: CRACK_MS, ring: RING_MS, impact: 320 };
    const styles = {
      crumble: { frames: ['crumble', 'crumble-fade'], size: 190 },
      crack: { frames: ['frost-shards', 'frost-shards'], size: 96 },
      ring: { frames: ['ice-wrap', 'ice-lock'], size: 170 },
      impact: { frames: ['rain-impact', 'rain-dust'], size: 192 },
    };
    for (let i = this.bursts.length - 1; i >= 0; i--) if (now - this.bursts[i]!.at >= last[this.bursts[i]!.kind]) this.bursts.splice(i, 1);
    this.pieces.forEach((art, i) => {
      const burst = this.bursts[i];
      art.setVisible(!!burst);
      if (!burst) return;
      const p = (now - burst.at) / last[burst.kind], { frames, size } = styles[burst.kind];
      const lands = burst.kind === 'impact';
      art.setFrame(frames[p < .43 ? 0 : 1]!).setPosition(burst.x, burst.y).setDepth(burst.y + 190)
        .setOrigin(0.5, lands ? .86 : .5).setScale((size / art.width) * (0.83 + 0.25 * p)).setAlpha(1 - p * p);
    });
  }

  private drawWrap(at: Vec, elapsed: number, blink: number, width: number): void {
    const art = this.wrapping.setVisible(true).setFrame(elapsed < 430 ? 'ice-wrap' : 'ice-lock');
    art.setPosition(at.x, at.y).setDepth(at.y + 170).setScale(width / art.width).setAlpha(.55 + .25 * blink);
  }
}
