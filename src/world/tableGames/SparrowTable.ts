// 16장 메인 1 「겹쳐 보기」의 화면 (규칙은 story/sparrowOverlay.ts). 얇은 종이 석 장을 돌리고 뒤집어 창에 대 본다.
import type Phaser from 'phaser';
import type { StageGameHost } from '../../scenes/game/GameContext';
import { SPARROW_TABLE_TEXT } from '../../story/chapterSixteen';
import { LETTER_SENTENCE, NIGHT_DOTS, SparrowOverlay, meetingNights, type NightCell } from '../../story/sparrowOverlay';
import { MENU_COLOR } from '../../ui/menuSkin';
import { bakeTexture } from '../bakedTexture';
import { TABLE, TableGame } from './TableGame';

const SHEET = 360;
const STACK = { x: -230, y: -38 } as const;
/** 종이 위의 자리: 참새, 두 줄로 쓴 글, 작은 달력 */
const SPARROW = { x: 84, y: 62 } as const;
const CALENDAR = { x: 196, y: 268, step: 20 } as const;
const PAPERS = [
  { ink: '#8a4632', name: '첫 장 · 「맑음. 참새 셋.」', dots: '점은 꽃이 시든 날', hex: 0x8a4632 },
  { ink: '#3f5a86', name: '둘째 장 · 「흐림. 참새 셋.」', dots: '점은 창문 끈이 다시 묶인 날', hex: 0x3f5a86 },
  { ink: '#4c6b3c', name: '셋째 장 · 「비. 참새 셋.」', dots: '점은 하나도 안 아팠던 날', hex: 0x4c6b3c },
] as const;
const REVEAL_MS = 2600;
const cellAt = (cell: NightCell): { x: number; y: number } => {
  const [col, row] = cell.split('-').map(Number) as [number, number];
  return { x: CALENDAR.x + col * CALENDAR.step, y: CALENDAR.y + row * 16 };
};

export class SparrowTable extends TableGame {
  readonly overlay = new SparrowOverlay();
  private readonly stack: readonly Phaser.GameObjects.Image[];
  private readonly previews: readonly Phaser.GameObjects.Image[];
  private readonly glow: Phaser.GameObjects.Graphics;
  /** 종이가 지금 기운 각도 (도). 한 번 돌릴 때마다 부드럽게 따라간다 */
  private readonly angles: number[];

  constructor(host: StageGameHost, private readonly done: () => void) {
    super(host, 'sparrow-table', '얇은 종이 석 장', '둘째 장과 셋째 장을 돌리고 뒤집어, 참새 셋을 한 마리로 겹친다');
    const { scene } = host;
    for (let i = 0; i < 3; i++) bakeSheet(scene, i);
    this.angles = this.overlay.sheets.map(s => s.turn * 90);
    this.add(drawWindow(scene));
    this.stack = this.overlay.sheets.map((_, i) => this.add(scene.add.image(STACK.x, STACK.y, sheetKey(i)).setAlpha(i ? 0.72 : 1)));
    this.previews = this.overlay.sheets.map((_, i) =>
      this.add(scene.add.image(70, -205 + i * 146, sheetKey(i)).setDisplaySize(124, 124)));
    this.glow = this.add(scene.add.graphics());
    PAPERS.forEach(({ name, dots }, i) => {
      const y = -246 + i * 146;
      this.text(148, y, name, 18, MENU_COLOR.gold, true).setOrigin(0, 0.5);
      this.text(148, y + 26, dots, 16, MENU_COLOR.muted).setOrigin(0, 0.5);
      if (i === 0) this.text(148, y + 66, '이 장에 맞춘다', 17, MENU_COLOR.faint).setOrigin(0, 0.5);
      else {
        const sheet = i as 1 | 2;
        this.button('돌리기', 206, y + 72, 116, 46, () => { this.overlay.turn(sheet); });
        this.button('뒤집기', 334, y + 72, 116, 46, () => { this.overlay.flip(sheet); this.angles[i] = this.overlay.sheets[i]!.turn * 90; this.follow(0); });
      }
    });
    this.button('창에 대 보기', 0, TABLE.height / 2 - 40, 220, 50, () => this.hold(), true);
    this.follow(0);
  }

  protected override animate(stepMs: number): void { this.follow(stepMs); }

  private hold(): void {
    if (!this.overlay.hold()) {
      this.host.cue('bad');
      this.note(this.overlay.hinting ? SPARROW_TABLE_TEXT.hint : SPARROW_TABLE_TEXT.miss);
      return;
    }
    this.note(`「${LETTER_SENTENCE}」`);
    this.reveal();
    this.solve(REVEAL_MS, this.done);
  }

  /** 돌린 종이가 제 각도로 돌아가는 동안을 그린다. angles는 앞서 보인 각도이고, 목표는 규칙이 안다 */
  private follow(stepMs: number): void {
    const ease = stepMs ? 1 - Math.exp(-stepMs / 70) : 0;
    this.overlay.sheets.forEach(({ turn, flipped }, i) => {
      const target = turn * 90, from = this.angles[i]!;
      let left = ((target - from) % 360 + 360) % 360;
      if (left > 180) left -= 360;
      this.angles[i] = Math.abs(left) < 0.5 ? target : from + left * ease;
      for (const image of [this.stack[i]!, this.previews[i]!]) image.setAngle(this.angles[i]!).setFlipX(flipped);
    });
  }

  /** 햇빛이 비친다: 글자가 이어지고, 석 장의 점이 만나는 밤에 고리가 진다 */
  private reveal(): void {
    const g = this.glow.clear();
    g.fillStyle(0xfff0b8, 0.24).fillRoundedRect(STACK.x - SHEET / 2, STACK.y - SHEET / 2, SHEET, SHEET, 8);
    for (const night of meetingNights()) {
      const at = cellAt(night), x = STACK.x - SHEET / 2 + at.x, y = STACK.y - SHEET / 2 + at.y;
      g.lineStyle(3, 0xd8331f, 1).strokeCircle(x, y, 10);
    }
  }
}

const sheetKey = (i: number): string => `sparrow-sheet-${i + 1}`;

/** 창틀과 햇빛 */
function drawWindow(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics(), { x, y } = STACK, r = SHEET / 2 + 24;
  g.fillStyle(0x5a4028).fillRoundedRect(x - r, y - r, r * 2, r * 2, 10);
  g.fillStyle(0xf3dfa6).fillRect(x - r + 12, y - r + 12, r * 2 - 24, r * 2 - 24);
  return g;
}

/** 종이 한 장. 문장의 획을 잘게 나눠 석 장에 흩어 놓아, 겹쳐야만 읽힌다 */
function bakeSheet(scene: Phaser.Scene, index: number): void {
  const { ink } = PAPERS[index]!;
  bakeTexture(scene.textures, sheetKey(index), SHEET, SHEET, pen => {
    pen.fillStyle = 'rgba(255, 250, 232, 0.5)';
    pen.fillRect(6, 6, SHEET - 12, SHEET - 12);
    pen.strokeStyle = 'rgba(120, 96, 62, 0.65)';
    pen.lineWidth = 2;
    pen.strokeRect(6, 6, SHEET - 12, SHEET - 12);
    pen.drawImage(strokesOf(index, ink), 0, 0);
    drawSparrow(pen, ink);
    pen.fillStyle = ink;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 7; col++) {
      const { x, y } = cellAt(`${col}-${row}`);
      pen.globalAlpha = 0.28;
      pen.fillRect(x - 1, y - 1, 2, 2);
    }
    pen.globalAlpha = 1;
    for (const night of NIGHT_DOTS[index]!) {
      const { x, y } = cellAt(night);
      pen.beginPath();
      pen.arc(x, y, 5, 0, Math.PI * 2);
      pen.fill();
    }
  });
}

/** 문장의 글자 가운데 이 장의 몫만 남긴 그림 */
function strokesOf(index: number, ink: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = ink;
  pen.font = 'bold 88px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  LETTER_SENTENCE.split(' ').forEach((word, line) => pen.fillText(word, SHEET / 2 + 6, 136 + line * 86));
  const tile = 13;
  for (let row = 0; row * tile < SHEET; row++) for (let col = 0; col * tile < SHEET; col++) {
    if ((col * 7 + row * 11 + col * row) % 3 !== index) pen.clearRect(col * tile, row * tile, tile, tile);
  }
  return canvas;
}

/** 고개를 오른쪽으로 돌린 참새 */
function drawSparrow(pen: CanvasRenderingContext2D, ink: string): void {
  const { x, y } = SPARROW;
  pen.strokeStyle = pen.fillStyle = ink;
  pen.lineWidth = 3;
  pen.beginPath();
  pen.ellipse(x, y, 27, 18, 0.12, 0, Math.PI * 2);
  pen.moveTo(x + 37, y - 14);
  pen.arc(x + 25, y - 14, 12, 0, Math.PI * 2);
  pen.moveTo(x - 25, y - 2);
  pen.lineTo(x - 50, y - 12);
  pen.lineTo(x - 24, y + 8);
  pen.moveTo(x - 4, y + 18);
  pen.lineTo(x - 6, y + 30);
  pen.moveTo(x + 7, y + 17);
  pen.lineTo(x + 7, y + 30);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(x + 36, y - 18);
  pen.lineTo(x + 50, y - 13);
  pen.lineTo(x + 36, y - 9);
  pen.fill();
  pen.beginPath();
  pen.arc(x + 28, y - 17, 2.4, 0, Math.PI * 2);
  pen.fill();
}
