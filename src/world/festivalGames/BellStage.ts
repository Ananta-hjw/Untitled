import type Phaser from 'phaser';
import { DEPTH_UI } from '../../config';
import { BELLS, BellRun, aimAt, type Bag, type TargetKind } from '../../story/bellToss';
import type { MiniGameInput } from '../MiniGame';
import { GAME_ART } from './art';
import { bellPoint, type BellFrame } from './bellFrame';
import { FestivalGameStage, type FestivalGameHost } from './FestivalGameStage';

const SHOUTS: Readonly<Record<TargetKind | 'air', readonly [string, string]>> = {
  big: ['딸랑! +1', '#ffd9a0'], small: ['딸랑! +2', '#dcefff'], gold: ['금방울! +3', '#ffe066'], lantern: ['앗, 등불! −1', '#ff9a8a'], air: ['휙…', '#c9d3da'],
};
/** 빗나간 주머니가 떨어지는 시간 */
const DROP_MS = 420;

/** 방울 맞히기: 저절로 움직이는 과녁이 방울에 겹칠 때 콩주머니를 던진다. */
export class BellStage extends FestivalGameStage {
  private readonly run = new BellRun();
  private readonly aim: Phaser.GameObjects.Graphics;
  private readonly bags: Phaser.GameObjects.Image[];

  constructor(host: FestivalGameHost, private readonly frame: BellFrame) {
    super(host, 'bells', '과녁이 방울에 겹칠 때 화면을 누르세요 · 등불은 맞히지 마세요!');
    this.aim = this.own(this.scene.add.graphics().setDepth(DEPTH_UI - 2));
    this.bags = Array.from({ length: BELLS.bags }, () => this.own(this.scene.add.image(0, 0, GAME_ART.bag).setDepth(host.hero.y - 1).setVisible(false)));
    host.hero.sprite.setFlipX(false);
  }

  protected get score(): number { return this.run.score; }
  protected get leftMs(): number { return this.run.leftMs; }
  protected get over(): boolean { return this.run.over; }
  protected override get sideNote(): string { return `콩주머니 ${this.run.left}`; }

  protected play(stepMs: number, input: MiniGameInput): void {
    for (const bag of this.run.step(stepMs)) this.land(bag);
    if (input.pressed && this.run.toss()) this.host.sound('swing');
  }

  private land(bag: Bag): void {
    const p = bellPoint(bag), hit = bag.hit!;
    if (bag.target !== undefined) this.frame.ring(bag.target, this.run.t);
    this.host.sound(hit === 'air' ? 'swing' : hit === 'lantern' ? 'clang' : 'bell');
    this.shout(p.x, p.y - 46, ...SHOUTS[hit]);
  }

  protected draw(stepMs: number): void {
    this.host.walkHero({ x: 0, y: 0 }, 0, stepMs);
    const t = this.run.t;
    this.frame.update(t);
    const g = this.aim.clear();
    if (this.playing && this.run.left > 0) {
      const p = bellPoint(aimAt(t));
      g.lineStyle(6, 0x2a1a08, 0.8).strokeCircle(p.x, p.y, 17).lineStyle(3, 0xffffff, 1).strokeCircle(p.x, p.y, 17);
      g.fillStyle(0xff6a50, 1).fillCircle(p.x, p.y, 4);
    }
    const from = { x: this.host.hero.x + 18, y: this.host.hero.y - 86 };
    this.bags.forEach((image, i) => {
      const bag = this.run.bags[i];
      const fly = bag ? (t - bag.from) / BELLS.flyMs : -1, fall = bag ? (t - bag.from - BELLS.flyMs) / DROP_MS : -1;
      image.setVisible(fly >= 0 && fall < 1);
      if (!bag || !image.visible) return;
      const to = bellPoint(bag), p = Math.min(1, fly);
      image.setPosition(from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p - Math.sin(p * Math.PI) * 46 + Math.max(0, fall) ** 2 * 130)
        .setScale(1.15 - 0.45 * p).setRotation(fly * 4).setAlpha(1 - Math.max(0, fall));
    });
  }
}
