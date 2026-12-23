import type Phaser from 'phaser';

/** 축제 놀이의 물건 그림. 전용 그림이 생기기 전까지 코드로 한 번만 그린다(같은 이름의 텍스처가 있으면 그것을 쓴다). */
export const GAME_ART = {
  pumpkin: 'festival-pumpkin', pumpkinLeft: 'festival-pumpkin-left', pumpkinRight: 'festival-pumpkin-right',
  pot: 'festival-pot', bag: 'festival-bean-bag',
  bellBig: 'festival-bell-big', bellSmall: 'festival-bell-small', bellGold: 'festival-bell-gold',
  glow: 'festival-firefly-glow',
} as const;

type Draw = (g: CanvasRenderingContext2D) => void;
const INK = '#2c1a10';

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h)!;
  draw(texture.context);
  texture.refresh();
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, line = 0): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (!line) return;
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.stroke();
}

const pumpkin: Draw = g => {
  g.lineWidth = 9; g.strokeStyle = INK; g.lineCap = 'round';
  g.beginPath(); g.moveTo(64, 34); g.quadraticCurveTo(62, 16, 76, 12); g.stroke();
  g.lineWidth = 5; g.strokeStyle = '#6d8a3a'; g.stroke();
  ellipse(g, 34, 74, 26, 34, '#d9691f', 4);
  ellipse(g, 94, 74, 26, 34, '#c95a18', 4);
  ellipse(g, 64, 74, 30, 40, '#ef8a2e', 4);
  g.globalAlpha = 0.45;
  ellipse(g, 54, 56, 8, 14, '#ffd08a');
  g.globalAlpha = 1;
};

/** 호박을 세로로 가른 반쪽: 잘린 면에 노란 속과 씨 */
const half = (side: -1 | 1): Draw => g => {
  g.save();
  g.beginPath(); g.rect(side < 0 ? 0 : 64, 0, 64, 128); g.clip();
  pumpkin(g);
  g.restore();
  ellipse(g, 64 + side * 7, 74, 11, 37, '#ffd27a', 3);
  for (let i = -2; i <= 2; i++) ellipse(g, 64 + side * 7, 74 + i * 12, 3, 4.5, '#fff3cf');
};

const pot: Draw = g => {
  g.lineWidth = 8; g.strokeStyle = INK;
  g.beginPath(); g.arc(22, 66, 12, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(106, 66, 12, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(24, 48); g.lineTo(104, 48); g.quadraticCurveTo(104, 106, 64, 108); g.quadraticCurveTo(24, 106, 24, 48);
  g.fillStyle = '#5d6a78'; g.fill(); g.lineWidth = 4; g.stroke();
  ellipse(g, 64, 48, 42, 10, '#8b9aa8', 4);
  ellipse(g, 64, 36, 7, 6, '#d5b06a', 3);
  g.globalAlpha = 0.5; ellipse(g, 44, 76, 6, 18, '#c3d0dc'); g.globalAlpha = 1;
};

const bell = (body: string, light: string): Draw => g => {
  ellipse(g, 32, 50, 7, 8, '#6b4a22', 3);
  g.beginPath(); g.moveTo(8, 48); g.quadraticCurveTo(15, 40, 16, 26); g.quadraticCurveTo(18, 8, 32, 8);
  g.quadraticCurveTo(46, 8, 48, 26); g.quadraticCurveTo(49, 40, 56, 48); g.closePath();
  g.fillStyle = body; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
  g.globalAlpha = 0.8; ellipse(g, 24, 28, 4, 11, light); g.globalAlpha = 1;
};

const bag: Draw = g => {
  g.beginPath(); g.moveTo(8, 14); g.quadraticCurveTo(24, 6, 40, 14); g.quadraticCurveTo(46, 28, 38, 40);
  g.quadraticCurveTo(24, 46, 10, 40); g.quadraticCurveTo(2, 28, 8, 14);
  g.fillStyle = '#c9573f'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
  g.setLineDash([4, 4]); g.lineWidth = 2; g.strokeStyle = '#f6d9a8';
  g.beginPath(); g.moveTo(12, 26); g.lineTo(37, 26); g.stroke(); g.setLineDash([]);
};

const glow: Draw = g => {
  const light = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [stop, color] of [[0, 'rgba(255,255,236,1)'], [0.1, 'rgba(244,255,168,.95)'], [0.3, 'rgba(206,240,96,.42)'], [1, 'rgba(160,220,60,0)']] as const) {
    light.addColorStop(stop, color);
  }
  g.fillStyle = light;
  g.fillRect(0, 0, 96, 96);
};

export function drawFestivalGameArt(scene: Phaser.Scene): void {
  canvas(scene, GAME_ART.pumpkin, 128, 128, pumpkin);
  canvas(scene, GAME_ART.pumpkinLeft, 128, 128, half(-1));
  canvas(scene, GAME_ART.pumpkinRight, 128, 128, half(1));
  canvas(scene, GAME_ART.pot, 128, 128, pot);
  canvas(scene, GAME_ART.bag, 48, 48, bag);
  canvas(scene, GAME_ART.bellBig, 64, 64, bell('#c98f3c', '#ffe2a0'));
  canvas(scene, GAME_ART.bellSmall, 64, 64, bell('#9fb4c4', '#f2fbff'));
  canvas(scene, GAME_ART.bellGold, 64, 64, bell('#ffcf3a', '#fffbe0'));
  canvas(scene, GAME_ART.glow, 96, 96, glow);
}
