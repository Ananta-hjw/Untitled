// 16장 메인 1 「겹쳐 보기」의 화면 (규칙은 story/sparrowOverlay.ts). 얇은 종이 석 장을 돌리고 뒤집어 창에 대 본다.
import type Phaser from 'phaser';
import type { StageGameHost } from '../../scenes/game/GameContext';
import { SPARROW_TABLE_TEXT } from '../../story/chapterSixteen';
import { LETTER_SENTENCE, NIGHT_DOTS, SparrowOverlay, meetingNights, type NightCell } from '../../story/sparrowOverlay';
import { MENU_COLOR } from '../../ui/menuSkin';
import { bakeTexture } from '../bakedTexture';
import { SPARROW_ART } from '../stages/chapterSixteenArt';
import { TABLE, TableGame } from './TableGame';

/** 화면에 보이는 종이의 크기와, 원화 한 장의 크기 */
const SHEET = 360;
const ART = 512;
const STACK = { x: -230, y: -38 } as const;
/** 작은 달력의 자리 (원화 좌표): 글 아래의 빈 곳 */
const CALENDAR = { x: 170, y: 398, step: 29, row: 21 } as const;
const INK = '#5b3222';
/** 장마다 원화에 그려진 대로 놓으려면 시계 방향으로 몇 번 돌리고 뒤집어야 하는지 (ink.webp는 흩어진 채로 그려져 있다) */
const PAPERS = [
  { name: '첫 장 · 「맑음. 참새 셋.」', dots: '점은 꽃이 시든 날', turns: 0, flipped: false },
  { name: '둘째 장 · 「흐림. 참새 셋.」', dots: '점은 창문 끈이 다시 묶인 날', turns: 1, flipped: false },
  { name: '셋째 장 · 「바람. 참새 셋.」', dots: '점은 반점이 번지지 않고 몸이 편했던 날', turns: 3, flipped: true },
] as const;
/** 원화에 이미 찍힌 점 하나: 달력은 코드로 찍으므로 지운다 */
const SPARE_DOT = { x: 80, y: 260, size: 24 } as const;
const REVEAL_MS = 2600;
const cellAt = (cell: NightCell): { x: number; y: number } => {
  const [col, row] = cell.split('-').map(Number) as [number, number];
  return { x: CALENDAR.x + col * CALENDAR.step, y: CALENDAR.y + row * CALENDAR.row };
};

export class SparrowTable extends TableGame {
  readonly overlay = new SparrowOverlay();
  private readonly stack: readonly Phaser.GameObjects.Image[];
  private readonly previews: readonly Phaser.GameObjects.Image[];
  private readonly glow: Phaser.GameObjects.Graphics;
  /** 종이가 지금 기운 각도 (도). 한 번 돌릴 때마다 부드럽게 따라간다 */
  private readonly angles: number[];

  constructor(host: StageGameHost, private readonly done: () => void) {
    super(host, 'sparrow-table', '얇은 종이 석 장', '둘째 장과 셋째 장을 돌리고 뒤집어, 석 장의 참새를 하나로 겹친다');
    const { scene } = host;
    for (let i = 0; i < 3; i++) bakeSheet(scene, i);
    this.angles = this.overlay.sheets.map(s => s.turn * 90);
    this.add(drawWindow(scene));
    this.stack = this.overlay.sheets.map((_, i) => this.add(scene.add.image(STACK.x, STACK.y, sheetKey(i)).setDisplaySize(SHEET, SHEET)));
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
      const at = cellAt(night), scale = SHEET / ART, x = STACK.x - SHEET / 2 + at.x * scale, y = STACK.y - SHEET / 2 + at.y * scale;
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

/** 종이 한 장: 비치는 종이에 참새와 흩어진 획을 바로 세워 옮기고, 작은 달력에 점을 찍는다. 겹쳐야만 글이 읽힌다 */
function bakeSheet(scene: Phaser.Scene, index: number): void {
  const { turns, flipped } = PAPERS[index]!;
  bakeTexture(scene.textures, sheetKey(index), ART, ART, pen => {
    pen.drawImage(uprightInk(scene, index, turns, flipped), 0, 0);
    pen.fillStyle = INK;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 7; col++) {
      const { x, y } = cellAt(`${col}-${row}`);
      pen.globalAlpha = 0.35;
      pen.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    pen.globalAlpha = 1;
    for (const night of NIGHT_DOTS[index]!) {
      const { x, y } = cellAt(night);
      pen.beginPath();
      pen.arc(x, y, 7, 0, Math.PI * 2);
      pen.fill();
    }
    // 석 장을 겹쳐도 아래 글이 비치도록 종이는 옅게 깐다.
    pen.globalCompositeOperation = 'destination-over';
    pen.globalAlpha = index ? 0.4 : 0.85;
    pen.drawImage(sourceOf(scene, 'sheetPaper'), 0, 0, ART, ART);
  });
}

const sourceOf = (scene: Phaser.Scene, id: 'sheetPaper' | 'sheetInk'): CanvasImageSource =>
  scene.textures.get(SPARROW_ART[id].key).getSourceImage() as CanvasImageSource;

function uprightInk(scene: Phaser.Scene, index: number, turns: number, flipped: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ART;
  const pen = canvas.getContext('2d')!;
  pen.translate(ART / 2, ART / 2);
  pen.rotate(turns * Math.PI / 2);
  pen.scale(flipped ? -1 : 1, 1);
  pen.drawImage(sourceOf(scene, 'sheetInk'), index * ART, 0, ART, ART, -ART / 2, -ART / 2, ART, ART);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(SPARE_DOT.x, SPARE_DOT.y, SPARE_DOT.size, SPARE_DOT.size);
  return canvas;
}
