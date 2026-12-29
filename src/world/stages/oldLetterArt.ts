// 14장의 옛 글자를 코드로 그린다 (모양은 story/oldLetters.ts의 획). 해받이 마을의 옛 돌, 종탑 거리에 편 서신, 맞추기 창 곁의 종이가 함께 쓴다.
import type Phaser from 'phaser';
import { DEPTH_UI } from '../../config';
import type { OldLetter } from '../../story/oldLetters';

/** 글자 하나를 (x, y)를 가운데로 그린다. half는 글자 반쪽의 크기, flat은 바닥에 눕힌 만큼(1이면 서 있다) */
export function drawLetter(g: Phaser.GameObjects.Graphics, letter: OldLetter, x: number, y: number, half: number, color: number, alpha = 1, flat = 1): void {
  const width = Math.max(2, half * 0.2);
  g.lineStyle(width, color, alpha).fillStyle(color, alpha);
  for (const stroke of letter.strokes) {
    const points = stroke.map(([px, py]) => ({ x: x + px * half, y: y + py * half * flat }));
    for (let i = 1; i < points.length; i++) g.lineBetween(points[i - 1]!.x, points[i - 1]!.y, points[i]!.x, points[i]!.y);
    for (const p of points) g.fillCircle(p.x, p.y, points.length > 1 ? width / 2 : width);
  }
}

const CARD = { width: 210, height: 230, left: 34, top: 150 } as const;

/** 고르기 창 왼쪽에 띄우는 종이: 지금 맞추는 글자를 크게 보인다. 창이 닫히고 게임이 다시 흐르면 치운다. */
export class LetterCard {
  private readonly paper: Phaser.GameObjects.Graphics;
  private shown?: string;

  constructor(scene: Phaser.Scene) {
    this.paper = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 63).setVisible(false).setName('old-letter-card');
  }

  show(letter: OldLetter): void {
    this.paper.setVisible(true);
    if (this.shown === letter.id) return;
    this.shown = letter.id;
    const { left, top, width, height } = CARD;
    this.paper.clear().fillStyle(0xe9dcbb, 1).fillRoundedRect(left, top, width, height, 8)
      .lineStyle(3, 0x8a6d3f, 1).strokeRoundedRect(left, top, width, height, 8);
    drawLetter(this.paper, letter, left + width / 2, top + height / 2, 62, 0xa3281f);
  }

  hide(): void { if (this.paper.visible) this.paper.setVisible(false); }
  destroy(): void { this.paper.destroy(); }
}
