import type Phaser from 'phaser';
import { KARGAS_EMBER_ART, KARGAS_FIRE_ART, KARGAS_GROUND_ART, registerBossEffect } from './bossEffectArt';
import type { Arena } from './bossArena';
import { wallEnds, type FireWall } from './kargas';

export const KARGAS_ROCK_HEIGHT = 58;
const ROCK_DEPTH = 9000;
const WALL_SPACING = 70;
const WALL_RISE_MS = 180;
const WALL_FRAME_MS = 95;
const WALL_BREAK_MS = 460;

export interface RockFlight { x: number; y: number; dx: number; dy: number }

/** 붉은 불바위와 패링으로 돌아가는 청백색 불바위의 중심은 같은 자리에 놓는다. */
export class KargasRockImages {
  readonly ready: boolean;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly reflected: boolean) {
    this.ready = registerBossEffect(scene, KARGAS_FIRE_ART);
  }

  put({ x, y, dx, dy }: RockFlight): void {
    if (!this.ready) return;
    const index = this.used++;
    const frame = this.reflected ? 'rock-return' : 'rock-out';
    const image = this.images[index] ?? (this.images[index] = this.scene.add.image(0, 0, KARGAS_FIRE_ART, frame)
      .setName(`kargas-${frame}`).setOrigin(0.72, 0.48).setDepth(ROCK_DEPTH + Number(this.reflected)));
    image.setPosition(x, y - KARGAS_ROCK_HEIGHT).setRotation(Math.atan2(dy, dx))
      .setScale(this.reflected ? 0.61 : 0.49, 0.48).setVisible(true);
  }

  finish(): void {
    for (let i = this.used; i < this.images.length; i++) this.images[i].setVisible(false);
    this.used = 0;
  }
}

/** 바닥의 벽 양끝에 맞춰 불기둥을 이어 놓는다. 뚫릴 때만 불길 자리에 짧은 파열이 남는다. */
export class KargasWallImages {
  private readonly ready: boolean;
  private readonly segments: Phaser.GameObjects.Image[] = [];
  private current?: FireWall;
  private arena?: Arena;
  private from = { x: 0, y: 0 };
  private to = { x: 0, y: 0 };
  private count = 0;
  private raisedAt = 0;
  private broken?: { x: number; y: number; at: number };
  private impact?: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene) {
    this.ready = registerBossEffect(scene, KARGAS_FIRE_ART);
  }

  get available(): boolean { return this.ready; }

  breakAt(wall: FireWall, at: number): void {
    this.broken = { x: wall.x, y: wall.y, at };
  }

  sync(wall: FireWall | undefined, arena: Arena | undefined, now: number): void {
    if (!this.ready) return;
    if (wall !== this.current || arena !== this.arena) {
      this.current = wall;
      this.arena = arena;
      this.raisedAt = now;
      this.count = 0;
      if (wall && arena) {
        [this.from, this.to] = wallEnds(wall, arena);
        const length = Math.hypot(this.to.x - this.from.x, this.to.y - this.from.y);
        this.count = Math.max(1, Math.ceil(length / WALL_SPACING));
      }
    }

    const age = Math.max(0, now - this.raisedAt);
    const rise = Math.min(1, age / WALL_RISE_MS);
    for (let i = 0; i < this.count; i++) {
      const t = (i + 0.5) / this.count;
      const x = this.from.x + (this.to.x - this.from.x) * t;
      const y = this.from.y + (this.to.y - this.from.y) * t;
      const image = this.segments[i] ?? (this.segments[i] = this.scene.add.image(0, 0, KARGAS_FIRE_ART, 'wall-0')
        .setName('kargas-wall-fire').setOrigin(0.5, 0.82));
      image.setFrame(`wall-${(Math.floor(age / WALL_FRAME_MS) + i * 3) % 4}`)
        .setPosition(x, y).setDepth(y + 1)
        .setScale(0.33, (0.21 + rise * 0.27) * (i % 3 === 1 ? 1.12 : 1))
        .setAlpha(0.65 + rise * 0.35).setVisible(true);
    }
    for (let i = this.count; i < this.segments.length; i++) this.segments[i].setVisible(false);
    this.drawBreak(now);
  }

  clear(): void {
    this.current = undefined;
    this.arena = undefined;
    this.count = 0;
    this.broken = undefined;
    this.impact?.setVisible(false);
    for (const image of this.segments) image.setVisible(false);
  }

  private drawBreak(now: number): void {
    const broken = this.broken;
    if (!broken) return;
    const t = Math.max(0, (now - broken.at) / WALL_BREAK_MS);
    if (t >= 1) {
      this.broken = undefined;
      this.impact?.setVisible(false);
      return;
    }
    const image = this.impact ?? (this.impact = this.scene.add.image(0, 0, KARGAS_FIRE_ART, 'wall-break')
      .setName('kargas-wall-break'));
    image.setPosition(broken.x, broken.y - 52).setDepth(ROCK_DEPTH)
      .setScale(0.38 + t * 0.54).setAlpha(1 - t * t).setVisible(true);
  }
}

type GroundFrame = 'ring-0' | 'ring-1' | 'ring-2' | 'echo-0' | 'echo-1' | 'leap' | 'fissure-hot' | 'fissure-cool';
type EmberFrame = 'ember' | 'siphon-stream' | 'ember-cut' | 'siphon-backfire';

/** 판정 위치에 붙는 원화를 재사용한다. 남은 슬롯은 프레임 끝이나 전투 종료 때 모두 숨긴다. */
export class KargasSkillImages {
  readonly ready: boolean;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(private readonly scene: Phaser.Scene) {
    const ground = registerBossEffect(scene, KARGAS_GROUND_ART);
    const ember = registerBossEffect(scene, KARGAS_EMBER_ART);
    this.ready = ground && ember;
  }

  ground(frame: GroundFrame, x: number, y: number, width: number, height: number, alpha: number, rotation = 0): void {
    this.put(KARGAS_GROUND_ART, frame, x, y, width, height, alpha, -46, rotation);
  }

  ember(frame: EmberFrame, x: number, y: number, width: number, height: number, alpha: number, depth: number, rotation = 0): void {
    this.put(KARGAS_EMBER_ART, frame, x, y, width, height, alpha, depth, rotation);
  }

  finish(): void {
    for (let i = this.used; i < this.images.length; i++) this.images[i]!.setVisible(false);
    this.used = 0;
  }

  private put(key: string, frame: string, x: number, y: number, width: number, height: number, alpha: number, depth: number, rotation: number): void {
    if (!this.ready) return;
    const index = this.used++;
    const image = this.images[index] ?? (this.images[index] = this.scene.add.image(0, 0, key, frame).setName(`kargas-fx-${frame}`));
    if (image.texture.key !== key || image.frame.name !== frame) {
      image.setTexture(key, frame).setName(`kargas-fx-${frame}`);
    }
    image.setPosition(x, y).setDisplaySize(width, height).setRotation(rotation).setAlpha(alpha).setDepth(depth);
    if (!image.visible) image.setVisible(true);
  }
}
