import type Phaser from 'phaser';
import { DEPTH_UI } from '../../config';
import { HeroSprite } from '../../entities/HeroSprite';
import { strikePoseStart } from '../../entities/heroFrames';
import { PumpkinRun, type Thrown } from '../../story/pumpkinSlash';
import type { MiniGameInput } from '../MiniGame';
import { GAME_ART } from './art';
import { FestivalGameStage, type FestivalGameHost } from './FestivalGameStage';

/** 호박이 베이는 자리 (시온의 발에서) */
const STRIKE = { x: -92, y: -78 };
/** 도란의 손 높이와 날아가는 높이 */
const HAND = { x: 40, y: -92 };
const ARC = 150;
const SIZE = 62;
/** 갈라지거나 놓친 뒤 굴러떨어지는 시간 */
const FALL_MS = 620;

interface Piece { readonly item: Thrown; readonly whole: Phaser.GameObjects.Image; readonly halves: readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image] }

/** 호박 베기: 도란이 왼쪽에서 던지고, 고리가 조여드는 순간에 맞춰 벤다. */
export class PumpkinStage extends FestivalGameStage {
  private readonly run = new PumpkinRun();
  private readonly pieces: Piece[];
  private readonly ring: Phaser.GameObjects.Graphics;
  private swings = 0;

  constructor(host: FestivalGameHost) {
    super(host, 'pumpkin', '고리가 딱 맞을 때 화면을 누르세요 · 냄비는 베지 마세요!');
    const image = (key: string) => this.own(this.scene.add.image(0, 0, key).setDisplaySize(SIZE, SIZE).setVisible(false));
    this.pieces = this.run.thrown.map(item => ({
      item, whole: image(item.kind === 'pot' ? GAME_ART.pot : GAME_ART.pumpkin),
      halves: [image(GAME_ART.pumpkinLeft), image(GAME_ART.pumpkinRight)],
    }));
    this.ring = this.own(this.scene.add.graphics().setDepth(DEPTH_UI - 2));
  }

  protected get score(): number { return this.run.score; }
  protected get leftMs(): number { return this.run.leftMs; }
  protected get over(): boolean { return this.run.over; }

  private get strike(): { x: number; y: number } { return { x: this.host.hero.x + STRIKE.x, y: this.host.hero.y + STRIKE.y }; }

  protected play(stepMs: number, input: MiniGameInput): void {
    this.run.step(stepMs);
    const result = input.pressed ? this.run.slash() : undefined;
    if (!result) return;
    this.swing();
    const { x, y } = this.strike;
    switch (result) {
      case 'perfect': this.host.sound('perfect'); this.shout(x, y - 60, '딱! +3', '#ffe066', 30); break;
      case 'loose': this.host.sound('hit'); this.shout(x, y - 60, '+1', '#ffd0a0'); break;
      case 'pot': this.host.sound('clang'); this.shout(this.host.npc.x, this.host.npc.y - 190, '야! 그거 로제타 거다!', '#ffb0a0', 22); this.shout(x, y - 60, '−2', '#ff9a8a'); break;
      case 'whiff': this.host.sound('swing');
    }
  }

  /** 누른 순간 칼이 나가 있도록 베는 자세부터 보인다. */
  private swing(): void {
    const { hero } = this.host, sprite = hero.sprite;
    if (!(sprite instanceof HeroSprite)) return;
    const stage = this.swings++ % 2;
    hero.endAttack();
    sprite.setAttackFacing('left');
    hero.playAttack(stage + 1);
    sprite.advance(strikePoseStart(stage, 'left'));
  }

  protected draw(stepMs: number): void {
    const { hero, npc } = this.host;
    if (hero.sprite instanceof HeroSprite) hero.sprite.advance(stepMs);
    const t = this.run.t, { x, y } = this.strike;
    const from = { x: npc.x + HAND.x, y: npc.y + HAND.y };
    const ring = this.ring.clear();
    for (const { item, whole, halves } of this.pieces) {
      const p = 1 - (item.at - t) / item.flightMs;
      const cut = item.result === 'perfect' || item.result === 'loose';
      const after = item.resolvedAt === undefined || item.result === 'missed' ? -1 : (t - item.resolvedAt) / FALL_MS;
      // 놓친 것은 시온 곁을 지나 바닥으로 떨어진다.
      const flying = after < 0 && p >= 0 && p < 1.55;
      whole.setVisible(flying || (item.result === 'pot' && after < 1));
      halves.forEach(h => h.setVisible(cut && after >= 0 && after < 1));
      if (flying) {
        whole.setPosition(from.x + (x - from.x) * p, from.y + (y - from.y) * p - Math.sin(Math.min(1, p) * Math.PI) * ARC + Math.max(0, p - 1) ** 2 * 420)
          .setRotation(p * 5).setAlpha(Math.min(1, (1.55 - p) * 4)).setDepth(hero.y + (p > 1 ? 2 : -1));
        if (!item.result && p > 0.25 && p <= 1) this.drawRing(ring, x, y, 1 - p, item.kind === 'pot');
      } else if (after >= 0 && after < 1) {
        const drop = after * after * 150, alpha = 1 - after ** 3;
        whole.setPosition(x - after * 90, y - after * 40 + drop).setRotation(-after * 6).setAlpha(alpha);
        halves[0].setPosition(x - 12 - after * 70, y - after * 60 + drop).setRotation(-after * 2.4).setAlpha(alpha).setDepth(hero.y + 2);
        halves[1].setPosition(x + 12 + after * 46, y - after * 30 + drop).setRotation(after * 2).setAlpha(alpha).setDepth(hero.y + 2);
      }
    }
  }

  /** 닿을 때 가운데 고리에 포개지는 고리. 냄비는 붉다. */
  private drawRing(g: Phaser.GameObjects.Graphics, x: number, y: number, left: number, pot: boolean): void {
    const near = 1 - Math.min(1, left / 0.75);
    g.lineStyle(4, pot ? 0xff6a50 : 0xffffff, 0.35 + 0.5 * near).strokeCircle(x, y, 36);
    g.lineStyle(3, pot ? 0xff8a70 : 0xffe066, 0.3 + 0.7 * near).strokeCircle(x, y, 36 + left * 120);
  }
}
