import type Phaser from 'phaser';
import { drawOnce } from './chapterOneArt';

/** 1장 서브 「사라지는 호박파이」의 소품 (전용 그림이 생기기 전까지 쓰는 코드 그림) */
export const PIE_ART = { plate: 'pie-plate-empty', pie: 'pie-pumpkin', barrel: 'pie-barrel' } as const;

type Ctx = CanvasRenderingContext2D;

function oval(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, line = 0): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (!line) return;
  g.lineWidth = line;
  g.strokeStyle = '#2a190d';
  g.stroke();
}

/** 살짝 위에서 내려다본 접시 */
function dish(g: Ctx): void {
  oval(g, 64, 40, 58, 25, '#cfc3a8', 4);
  oval(g, 64, 36, 56, 23, '#efe6cf');
  oval(g, 64, 38, 40, 15, '#ddd1b4');
}

function plate(g: Ctx): void {
  dish(g);
  // 부스러기와, 접시 가장자리 밑으로 삐져나온 동전 둘
  for (const [x, y, r] of [[48, 36, 4], [60, 42, 3], [74, 35, 5], [82, 41, 3], [66, 31, 3]] as const) oval(g, x, y, r, r * 0.7, '#c77a2c');
  for (const [x, y] of [[104, 58], [90, 63]] as const) {
    oval(g, x, y, 11, 7, '#b57a1c', 3);
    oval(g, x, y - 2, 8, 4.5, '#ffd75e');
  }
}

function pie(g: Ctx): void {
  dish(g);
  oval(g, 64, 32, 48, 21, '#9a5a20', 4);
  // 물결치는 껍질 가장자리
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    oval(g, 64 + Math.cos(a) * 45, 29 + Math.sin(a) * 18, 7, 5, i % 2 ? '#d99a48' : '#e8b468');
  }
  oval(g, 64, 28, 39, 14, '#d9701c');
  oval(g, 54, 25, 18, 5, '#f0954a');
  // 김이 빠지는 칼집
  g.lineWidth = 3;
  g.strokeStyle = '#8f430c';
  for (const dx of [-14, 0, 14]) {
    g.beginPath();
    g.moveTo(64 + dx, 24);
    g.lineTo(64 + dx * 1.2, 33);
    g.stroke();
  }
}

function barrel(g: Ctx): void {
  const side = (x: number) => 14 * Math.sin(Math.PI * x);
  g.beginPath();
  g.moveTo(22, 30);
  for (let i = 0; i <= 12; i++) g.lineTo(22 - side(i / 12), 30 + 118 * i / 12);
  g.ellipse(80, 148, 58, 20, 0, Math.PI, 0, true);
  for (let i = 12; i >= 0; i--) g.lineTo(138 + side(i / 12), 30 + 118 * i / 12);
  g.closePath();
  const wood = g.createLinearGradient(8, 0, 152, 0);
  for (const [t, c] of [[0, '#5b3417'], [0.3, '#b0733a'], [0.55, '#94592a'], [1, '#48270f']] as const) wood.addColorStop(t, c);
  g.fillStyle = wood;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#2a190d';
  g.stroke();
  // 널빤지 이음새
  g.lineWidth = 2;
  for (const t of [-0.66, -0.33, 0, 0.33, 0.66]) {
    g.beginPath();
    for (let i = 0; i <= 12; i++) {
      const y = 38 + 122 * i / 12 - Math.abs(t) * 8;
      g.lineTo(80 + t * (58 + side(i / 12)), y);
    }
    g.stroke();
  }
  // 쇠테
  for (const y of [58, 122]) {
    g.beginPath();
    g.ellipse(80, y, 58 + side((y - 30) / 118), 18, 0, 0.04, Math.PI - 0.04);
    g.lineWidth = 11;
    g.strokeStyle = '#2b2a2c';
    g.stroke();
    g.lineWidth = 6;
    g.strokeStyle = '#77716b';
    g.stroke();
  }
  oval(g, 80, 30, 58, 18, '#7a4a22', 5);
  oval(g, 80, 30, 48, 13, '#a56c38', 2);
  g.beginPath();
  g.moveTo(34, 30);
  g.lineTo(126, 30);
  g.stroke();
}

export function drawPieArt(scene: Phaser.Scene): void {
  drawOnce(scene, PIE_ART.plate, 128, 76, plate);
  drawOnce(scene, PIE_ART.pie, 128, 76, pie);
  drawOnce(scene, PIE_ART.barrel, 160, 176, barrel);
}
