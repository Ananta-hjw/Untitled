import type Phaser from 'phaser';
import { BELL_POLES } from '../../story/festivalGames';
import { BELL_TARGETS, targetAt, targetVisible, type TargetKind } from '../../story/bellToss';
import { FESTIVAL_TEXTURE } from '../../scenes/FestivalStage';
import { GAME_ART } from './art';

const HEIGHT = 168;
const MIDDLE = { x: (BELL_POLES[0].x + BELL_POLES[1].x) / 2, y: BELL_POLES[0].y };
const SIZE: Readonly<Record<TargetKind, number>> = { big: 54, small: 36, gold: 34, lantern: 26 };
const TEXTURE: Readonly<Record<Exclude<TargetKind, 'lantern'>, string>> = { big: GAME_ART.bellBig, small: GAME_ART.bellSmall, gold: GAME_ART.bellGold };

/** 놀이 좌표(story/bellToss.ts)를 광장의 자리로 */
export function bellPoint(p: { x: number; y: number }): { x: number; y: number } {
  return { x: MIDDLE.x + p.x, y: MIDDLE.y + p.y };
}

/** 두 장대 사이 줄에 매단 방울과 등불. 놀이를 하지 않을 때도 광장에 서서 흔들린다. */
export class BellFrame {
  private readonly rope: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[];
  /** 방금 맞아서 크게 흔들리는 것: 번호 → 맞은 시각 */
  private readonly rungAt = new Map<number, number>();

  constructor(scene: Phaser.Scene) {
    const depth = MIDDLE.y - 1;
    for (const pole of BELL_POLES) {
      const image = scene.add.image(pole.x, pole.y, FESTIVAL_TEXTURE, 'festival-pole').setOrigin(0.5, 1).setDepth(pole.y);
      image.setScale((HEIGHT + 22) / image.height);
    }
    this.rope = scene.add.graphics().setDepth(depth);
    this.images = BELL_TARGETS.map(({ kind }) => {
      const image = kind === 'lantern' ? scene.add.image(0, 0, FESTIVAL_TEXTURE, 'hanging-lantern') : scene.add.image(0, 0, TEXTURE[kind]);
      return image.setScale(SIZE[kind] / image.width).setDepth(depth + 0.5);
    });
  }

  ring(index: number, t: number): void { this.rungAt.set(index, t); }

  update(t: number, showGold = true): void {
    const g = this.rope.clear();
    const ropeY = (x: number) => MIDDLE.y - HEIGHT + 14 * (1 - (x / 180) ** 2);
    g.lineStyle(3, 0x3a2616, 1).beginPath().moveTo(BELL_POLES[0].x, ropeY(-180));
    for (let i = 1; i <= 16; i++) g.lineTo(BELL_POLES[0].x + 360 * i / 16, ropeY(-180 + 360 * i / 16));
    g.strokePath();
    BELL_TARGETS.forEach((target, i) => {
      const image = this.images[i]!, visible = target.kind === 'gold' ? showGold && targetVisible(target, t) : true;
      image.setVisible(visible);
      if (!visible) return;
      const p = bellPoint(targetAt(target, t)), age = (t - (this.rungAt.get(i) ?? -Infinity)) / 700;
      const ring = age >= 0 && age < 1 ? Math.sin(age * 26) * (1 - age) * 0.6 : 0;
      image.setPosition(p.x, p.y).setRotation((p.x - bellPoint(target).x) / 60 + ring);
      g.lineStyle(2, 0x3a2616, 1).lineBetween(MIDDLE.x + target.x, ropeY(target.x), p.x, p.y - image.displayHeight * 0.4);
    });
  }
}
