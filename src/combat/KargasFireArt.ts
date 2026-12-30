import type Phaser from 'phaser';
import { RingArt } from './RingArt';
import { KARGAS_EMBER_ART, KARGAS_FIRE_ART, KARGAS_GROUND_ART, registerBossEffect } from './bossEffectArt';
import type { Arena } from './bossArena';
import { wallEnds, type FireWall } from './kargas';
import { bakeTexture } from '../world/bakedTexture';

export const KARGAS_ROCK_HEIGHT = 58;
const ROCK_DEPTH = 9000;
const ROCK_SHADOW_KEY = 'kargas-rock-shadow';

/** 불바위 그림자 텍스처를 미리 굽는다(kargasArt에서 경고 중 한 프레임에 굽고, 생성자에서도 보장한다). */
export function bakeKargasRockShadow(textures: Phaser.Textures.TextureManager): void {
  bakeTexture(textures, ROCK_SHADOW_KEY, 74, 28, pen => {
    pen.fillStyle = 'rgba(20, 12, 10, 0.36)';
    pen.beginPath();
    pen.ellipse(37, 14, 36, 13, 0, 0, Math.PI * 2);
    pen.fill();
  });
}
const WALL_SPACING = 70;
const WALL_RISE_MS = 180;
const WALL_FRAME_MS = 95;
const WALL_BREAK_MS = 460;

export interface RockFlight { x: number; y: number; dx: number; dy: number }

/** 붉은 불바위와 패링으로 돌아가는 청백색 불바위의 중심은 같은 자리에 놓는다. */
export class KargasRockImages {
  readonly ready: boolean;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly shadows: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly reflected: boolean) {
    this.ready = registerBossEffect(scene, KARGAS_FIRE_ART);
    if (this.ready && !reflected) bakeKargasRockShadow(scene.textures);
  }

  put({ x, y, dx, dy }: RockFlight): void {
    if (!this.ready) return;
    const index = this.used++;
    const frame = this.reflected ? 'rock-return' : 'rock-out';
    const image = this.images[index] ?? (this.images[index] = this.scene.add.image(0, 0, KARGAS_FIRE_ART, frame)
      .setName(`kargas-${frame}`).setOrigin(0.72, 0.48).setDepth(ROCK_DEPTH + Number(this.reflected))
      .setScale(this.reflected ? 0.61 : 0.49, 0.48));
    image.setPosition(x, y - KARGAS_ROCK_HEIGHT).setRotation(Math.atan2(dy, dx));
    if (!image.visible) image.setVisible(true);
    if (!this.reflected) {
      const shadow = this.shadows[index] ?? (this.shadows[index] = this.scene.add.image(0, 0, ROCK_SHADOW_KEY)
        .setDepth(-46).setName('kargas-rock-shadow'));
      shadow.setPosition(x, y);
      if (!shadow.visible) shadow.setVisible(true);
    }
  }

  finish(): void {
    for (let i = this.used; i < this.images.length; i++) {
      if (this.images[i]!.visible) this.images[i]!.setVisible(false);
    }
    for (let i = this.used; i < this.shadows.length; i++) {
      if (this.shadows[i]!.visible) this.shadows[i]!.setVisible(false);
    }
    this.used = 0;
  }

  destroy(): void {
    for (const image of this.images) image.destroy();
    for (const shadow of this.shadows) shadow.destroy();
    this.images.length = 0;
    this.shadows.length = 0;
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

  private wallSettled = false;

  sync(wall: FireWall | undefined, arena: Arena | undefined, now: number): void {
    if (!this.ready) return;
    let changed = false;
    if (wall !== this.current || arena !== this.arena) {
      changed = true;
      this.wallSettled = false;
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
    const frameStep = Math.floor(age / WALL_FRAME_MS);
    const updateLayout = changed || !this.wallSettled;
    for (let i = 0; i < this.count; i++) {
      let image = this.segments[i];
      const created = !image;
      if (!image) {
        image = this.segments[i] = this.scene.add.image(0, 0, KARGAS_FIRE_ART, 'wall-0')
          .setName('kargas-wall-fire').setOrigin(0.5, 0.82);
      }
      const frame = `wall-${(frameStep + i * 3) % 4}`;
      if (image.frame.name !== frame) image.setFrame(frame);
      if (created || updateLayout || !image.visible) {
        const t = (i + 0.5) / this.count;
        const x = this.from.x + (this.to.x - this.from.x) * t;
        const y = this.from.y + (this.to.y - this.from.y) * t;
        const depth = y + 1;
        image.setPosition(x, y);
        if (image.depth !== depth) image.setDepth(depth);
        image.setScale(0.33, (0.21 + rise * 0.27) * (i % 3 === 1 ? 1.12 : 1))
          .setAlpha(0.65 + rise * 0.35);
        if (!image.visible) image.setVisible(true);
      }
    }
    if (rise >= 1) this.wallSettled = true;
    for (let i = this.count; i < this.segments.length; i++) {
      if (this.segments[i]!.visible) this.segments[i]!.setVisible(false);
    }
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

  destroy(): void {
    this.clear();
    for (const image of this.segments) image.destroy();
    this.segments.length = 0;
    this.impact?.destroy();
    this.impact = undefined;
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

const GROUND_DEPTH = -46;
/** 불고리가 퍼지는 원화 셋의 빈 안쪽 */
const BLAST_RINGS = { 'ring-0': { inner: 0.6, outer: 1.08 }, 'ring-1': { inner: 0.48, outer: 1.2 }, 'ring-2': { inner: 0.55, outer: 1.08 } };
type BlastFrame = keyof typeof BLAST_RINGS;
type GroundFrame = 'echo-0' | 'echo-1' | 'leap' | 'fissure-hot' | 'fissure-cool';
type EmberFrame = 'ember' | 'siphon-stream' | 'ember-cut' | 'siphon-backfire';

/** 판정 위치에 붙는 원화를 재사용한다. 남은 슬롯은 프레임 끝이나 전투 종료 때 모두 숨긴다. */
export class KargasSkillImages {
  readonly ready: boolean;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly blasts: RingArt<BlastFrame>[] = [];
  private used = 0;
  private blastsUsed = 0;

  constructor(private readonly scene: Phaser.Scene) {
    const ground = registerBossEffect(scene, KARGAS_GROUND_ART);
    const ember = registerBossEffect(scene, KARGAS_EMBER_ART);
    this.ready = ground && ember;
  }

  ground(frame: GroundFrame, x: number, y: number, width: number, height: number, alpha: number, rotation = 0): void {
    this.put(KARGAS_GROUND_ART, frame, x, y, width, height, alpha, GROUND_DEPTH, rotation);
  }

  /** 결계만큼 퍼지는 불고리. 화면보다 커지므로 빈 가운데는 그리지 않는다. */
  blast(frame: BlastFrame, x: number, y: number, width: number, height: number, alpha: number): void {
    if (!this.ready) return;
    const index = this.blastsUsed++;
    let ring = this.blasts[index];
    if (!ring) {
      ring = this.blasts[index] = new RingArt(this.scene, KARGAS_GROUND_ART, BLAST_RINGS);
      ring.rope.setDepth(GROUND_DEPTH);
    }
    ring.show(frame, x, y, width, height, alpha);
    ring.rope.setName(`kargas-fx-${frame}`);
  }

  ember(frame: EmberFrame, x: number, y: number, width: number, height: number, alpha: number, depth: number, rotation = 0): void {
    this.put(KARGAS_EMBER_ART, frame, x, y, width, height, alpha, depth, rotation);
  }

  finish(): void {
    for (let i = this.used; i < this.images.length; i++) {
      if (this.images[i]!.visible) this.images[i]!.setVisible(false);
    }
    for (let i = this.blastsUsed; i < this.blasts.length; i++) this.blasts[i]!.hide();
    this.used = this.blastsUsed = 0;
  }

  destroy(): void {
    for (const image of this.images) image.destroy();
    for (const ring of this.blasts) ring.destroy();
    this.images.length = this.blasts.length = 0;
    this.used = this.blastsUsed = 0;
  }

  private put(key: string, frame: string, x: number, y: number, width: number, height: number, alpha: number, depth: number, rotation: number): void {
    if (!this.ready) return;
    const index = this.used++;
    const image = this.images[index] ?? (this.images[index] = this.scene.add.image(0, 0, key, frame).setName(`kargas-fx-${frame}`));
    if (image.texture.key !== key || image.frame.name !== frame) {
      image.setTexture(key, frame).setName(`kargas-fx-${frame}`);
    }
    image.setPosition(x, y).setDisplaySize(width, height).setRotation(rotation).setAlpha(alpha);
    if (image.depth !== depth) image.setDepth(depth);
    if (!image.visible) image.setVisible(true);
  }
}
