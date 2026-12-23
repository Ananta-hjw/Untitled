import Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../../config';
import { FIREFLY_AREA } from '../../story/festivalGames';
import { FIREFLIES, FireflyRun, type Firefly } from '../../story/fireflyCatch';
import { NPC_WALK_SPEED } from '../npcs';
import type { MiniGameInput } from '../MiniGame';
import { GAME_ART } from './art';
import { FestivalGameStage, type FestivalGameHost } from './FestivalGameStage';

/** 바닥에서 떠 있는 높이 */
const HOVER = 40;
/** 놓아줄 때 손에서 날아오르는 수와 오르는 높이 */
const RELEASED = 14;
const RISE = 230;

interface Released { readonly image: Phaser.GameObjects.Image; readonly x: number; readonly y: number; readonly phase: number }

/** 반딧불이 잡기: 어두워진 풀밭을 걸어 다니며 시아와 겨룬다. 끝나면 함께 놓아준다. */
export class FireflyStage extends FestivalGameStage {
  override readonly walks: boolean = true;
  private readonly run: FireflyRun;
  private readonly lights: Phaser.GameObjects.Image[];
  private readonly night: Phaser.GameObjects.Graphics;
  private chasing?: Firefly;
  private released: Released[] = [];
  private releasedAt = 0;
  private hiddenAt?: number;
  private clock2 = 0;

  constructor(host: FestivalGameHost) {
    super(host, 'fireflies', '빛나는 반딧불이에게 걸어가세요');
    this.run = new FireflyRun(FIREFLY_AREA, p => host.walkable(p.x, p.y));
    // 화면에 고정하지 않고 풀밭 둘레를 넉넉히 덮는다(카메라가 이 풀밭에 머문다).
    this.night = this.own(this.scene.add.graphics().setDepth(DEPTH_LIGHTING + 1));
    this.night.fillStyle(0x0c1230, 0.3).fillRect(FIREFLY_AREA.x - 1700, FIREFLY_AREA.y - 900, 3400, 1800);
    this.lights = this.run.flies.map(() => this.light());
  }

  private light(): Phaser.GameObjects.Image {
    return this.own(this.scene.add.image(0, 0, GAME_ART.glow).setDepth(DEPTH_LIGHTING + 2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0));
  }

  protected get score(): number { return this.run.caught.hero; }
  protected get leftMs(): number { return this.run.leftMs; }
  protected get over(): boolean { return this.run.over; }
  protected override get won(): boolean { return this.run.won; }
  protected override get scoreLabel(): string { return `시온 ${this.run.caught.hero} : ${this.run.caught.sia} 시아`; }

  protected play(stepMs: number, input: MiniGameInput): void {
    const { hero, npc } = this.host;
    this.host.walkHero(input.move, FIREFLIES.heroSpeed, stepMs);
    for (const { by, at } of this.run.step(stepMs, hero, npc)) {
      if (by === 'hero') this.host.sound('catch');
      this.shout(at.x, at.y - 70, by === 'hero' ? '+1' : '잡았다!', by === 'hero' ? '#f2ffb0' : '#ffc7d8', by === 'hero' ? 28 : 22);
    }
    const target = this.run.siaTarget;
    if (target !== this.chasing) {
      this.chasing = target;
      npc.walkTo(target ? [{ x: target.x, y: target.y }] : [], FIREFLIES.siaSpeed / NPC_WALK_SPEED);
    }
    this.host.walkNpc(npc, stepMs);
  }

  /** 시아가 시온 곁으로 온다 (함께 놓아주려고) */
  protected override ended(): void {
    const { hero, npc } = this.host;
    const side = [Math.sign(npc.x - hero.x) || 1, Math.sign(hero.x - npc.x) || -1].find(s => this.host.walkable(hero.x + s * 96, hero.y)) ?? 1;
    npc.walkTo([{ x: hero.x + side * 96, y: hero.y }], FIREFLIES.siaSpeed / NPC_WALK_SPEED);
  }

  /** 모은 반딧불이를 두 사람 사이에서 놓아준다. */
  release(): void {
    const { hero, npc } = this.host;
    npc.placeAt(npc.x, npc.y);
    npc.faceTowards(hero.x, hero.y);
    this.releasedAt = this.clock2;
    const x = (hero.x + npc.x) / 2, y = (hero.y + npc.y) / 2 - 70;
    this.released = Array.from({ length: RELEASED }, (_, i) => ({
      image: this.light(), x: x + Math.cos(i * 2.4) * (30 + i * 13), y: y - (i % 5) * 26, phase: i * 1.7,
    }));
  }

  /** 반딧불이가 풀숲으로 낮게 내려가 숨는다. 꺼지지 않고 풀 사이에서 희미하게 빛난다. */
  hide(): void { this.hiddenAt = this.clock2; }

  protected draw(stepMs: number, clock: number): void {
    this.clock2 = clock;
    if (!this.playing) {
      this.host.walkHero({ x: 0, y: 0 }, 0, stepMs);
      this.host.walkNpc(this.host.npc, stepMs);
    }
    const low = this.hiddenAt === undefined ? 0 : Phaser.Math.Easing.Sine.InOut(Math.min(1, (clock - this.hiddenAt) / 1600));
    this.run.flies.forEach((fly, i) => {
      const image = this.lights[i]!, goal = (fly.lit ? 1 : 0.1) * (1 - 0.6 * low);
      image.setAlpha(image.alpha + (goal - image.alpha) * Math.min(1, stepMs / 130))
        .setPosition(fly.x + Math.sin(clock / 420 + i) * 9, fly.y - HOVER * (1 - 0.8 * low) + Math.cos(clock / 310 + i * 2) * 6)
        .setScale(0.62 + 0.06 * Math.sin(clock / 170 + i));
    });
    const up = Math.min(1, (clock - this.releasedAt) / 2600);
    for (const { image, x, y, phase } of this.released) {
      const height = RISE * Phaser.Math.Easing.Sine.Out(up) * (1 - low);
      image.setPosition(x + Math.sin(clock / 700 + phase) * 34 * up, y - height + low * 78)
        .setAlpha((0.75 + 0.25 * Math.sin(clock / 260 + phase)) * Math.min(1, up * 5) * (1 - 0.62 * low)).setScale(0.5 - 0.16 * low);
    }
  }
}
