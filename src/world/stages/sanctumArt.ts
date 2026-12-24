// 8장 안쪽 성소의 소품. 유적의 원화를 되도록 다시 쓰고, 없는 것은 한 번만 그리는 캔버스 그림으로 둔다(원화가 생기면 같은 이름으로 갈아 끼운다).
import type Phaser from 'phaser';
import lanternUrl from '../../assets/chapter6/lantern-box/unlit-lantern.webp?url';
import handLanternUrl from '../../assets/maps/mist-island/objects/lantern-handheld.webp?url';
import flamesUrl from '../../assets/chapter6/lit-night/torch-flames.webp?url';
import asleepUrl from '../../assets/commanders/orwen/seated-asleep.webp?url';
import awakeUrl from '../../assets/commanders/orwen/seated-awake.webp?url';
import type { RuneStone } from '../../story/fourSockets';
import { drawOnce } from '../chapterOneArt';
import { loadStageImage } from './frostRidge';
import { RUINS_ART } from './ruinsArt';

export const SANCTUM_ART = {
  plateUp: 'sanctum-plate-up', plateDown: 'sanctum-plate-down', box: 'sanctum-box', pillar: 'sanctum-pillar', pillarCracked: 'sanctum-pillar-cracked',
  lever: 'sanctum-lever', brazier: 'sanctum-brazier', lamp: 'sanctum-lamp', flame: 'sanctum-flame', glow: 'sanctum-glow', crack: 'sanctum-crack',
  marks: 'sanctum-marks', mural: 'sanctum-mural', rune: 'sanctum-rune', socket: 'sanctum-socket',
  lantern: 'sanctum-lantern', handLantern: 'sanctum-hand-lantern', orwenAsleep: 'sanctum-orwen-asleep', orwenAwake: 'sanctum-orwen-awake', cup: 'sanctum-cup', blankDoor: 'sanctum-blank-door',
} as const;
const ART = SANCTUM_ART;

const FLAME_FRAMES = 5;
const FLAME_FRAME_MS = 120;
/** 햇빛이 들지 않는 안쪽 벽과 돌의 색 */
export const DEEP_STONE_TINT = 0xa3abb5;

const INK = '#1c2126', FACE = '#79817f', SHADE = '#4d5557', LIGHT = '#9aa29d', RUNE = '#d9c07a';
type Pen = CanvasRenderingContext2D;
const slab = (g: Pen, x: number, y: number, w: number, h: number, color: string): void => {
  g.fillStyle = color; g.fillRect(x, y, w, h);
  g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x, y, w, h);
};
const oval = (g: Pen, x: number, y: number, rx: number, ry: number, color: string, line = 3): void => {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = color; g.fill();
  if (line) { g.strokeStyle = INK; g.lineWidth = line; g.stroke(); }
};
const stroke = (g: Pen, points: readonly (readonly [number, number])[], color: string, width: number): void => {
  g.strokeStyle = color; g.lineWidth = width; g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.stroke();
};

const RUNES: Record<RuneStone, (g: Pen, x: number, y: number) => void> = {
  eye: (g, x, y) => { g.strokeStyle = RUNE; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, 13, 7, 0, 0, Math.PI * 2); g.stroke(); oval(g, x, y, 3.5, 3.5, RUNE, 0); },
  lantern: (g, x, y) => { g.strokeStyle = RUNE; g.lineWidth = 3; g.strokeRect(x - 7, y - 6, 14, 14); stroke(g, [[x - 5, y - 7], [x, y - 13], [x + 5, y - 7]], RUNE, 3); oval(g, x, y + 1, 2.5, 3.5, RUNE, 0); },
  well: (g, x, y) => { g.strokeStyle = RUNE; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y - 4, 12, 5, 0, 0, Math.PI * 2); g.stroke(); stroke(g, [[x - 12, y - 3], [x - 10, y + 9], [x + 10, y + 9], [x + 12, y - 3]], RUNE, 3); },
};
export const runeKey = (stone: RuneStone): string => `${ART.rune}-${stone}`;
export const socketKey = (index: number): string => `${ART.socket}-${index}`;

function drawPillar(g: Pen, cracked: boolean): void {
  oval(g, 55, 172, 52, 20, SHADE);
  slab(g, 12, 128, 86, 40, SHADE);
  slab(g, 20, 34, 70, 98, FACE);
  g.fillStyle = LIGHT; g.fillRect(24, 38, 16, 90);
  g.fillStyle = 'rgba(30,36,40,0.35)'; g.fillRect(70, 38, 17, 90);
  stroke(g, [[20, 70], [90, 70]], INK, 2); stroke(g, [[20, 102], [90, 102]], INK, 2);
  slab(g, 10, 12, 90, 26, LIGHT);
  if (cracked) {
    stroke(g, [[58, 14], [46, 44], [62, 66], [42, 96], [58, 128]], INK, 5);
    stroke(g, [[62, 66], [84, 78]], INK, 4); stroke(g, [[42, 96], [24, 108]], INK, 4);
  }
}

/** 눈을 뜬 사람 곁에서 자는 석상 / 등을 돌린 사람 뒤에서 깨어난 석상 */
function drawMural(g: Pen): void {
  for (const [left, awake] of [[6, false], [166, true]] as const) {
    slab(g, left, 6, 148, 112, awake ? '#6d7472' : '#7b827e');
    g.fillStyle = '#c4b793'; g.strokeStyle = INK;
    // 사람
    oval(g, left + 44, 42, 12, 13, '#c4b793', 2); slab(g, left + 34, 55, 21, 42, '#c4b793');
    if (!awake) { oval(g, left + 49, 41, 3, 2.4, INK, 0); stroke(g, [[left + 55, 62], [left + 72, 58]], '#c4b793', 5); }
    else stroke(g, [[left + 34, 62], [left + 18, 74]], '#c4b793', 5);
    // 석상과 창
    oval(g, left + 104, 38, 14, 14, '#9da49a', 2); slab(g, left + 90, 52, 28, 46, '#9da49a');
    stroke(g, [[left + 126, 22], [left + 126, 98]], '#9da49a', 5);
    for (const x of [left + 99, left + 109]) awake ? oval(g, x, 38, 3.4, 3.4, '#ffd36a', 0) : stroke(g, [[x - 3, 39], [x + 3, 39]], INK, 2.4);
  }
}

/** 네 홈의 그림: 유적 석판의 원화에서 같은 사람을 오려 쓴다. */
const SOCKET_CROPS: readonly { readonly tablet: number; readonly box: readonly [number, number, number, number] }[] = [
  { tablet: 0, box: [128, 96, 104, 118] }, { tablet: 1, box: [196, 214, 104, 118] }, { tablet: 1, box: [22, 92, 118, 134] }, { tablet: 2, box: [14, 74, 122, 138] },
];
/** 유적의 원화를 오려 만드는 그림. 원화를 다 불러온 뒤(장면의 create) 한 번 만든다. */
export function drawFromRuins(scene: Phaser.Scene): void {
  // 안쪽의 닫힌 문에는 표식이 없다.
  drawOnce(scene, ART.blankDoor, 300, 240, g => {
    g.drawImage(scene.textures.get(RUINS_ART.door).getSourceImage() as CanvasImageSource, 0, 0);
    g.fillStyle = '#a2997f'; g.fillRect(102, 66, 96, 134);
    g.fillStyle = 'rgba(40,40,36,0.18)'; g.fillRect(102, 66, 10, 134); g.fillRect(102, 66, 96, 8);
  });
  SOCKET_CROPS.forEach(({ tablet, box: [x, y, w, h] }, i) => drawOnce(scene, socketKey(i), 74, 104, g => {
    slab(g, 3, 3, 68, 98, SHADE);
    const source = scene.textures.get(`${RUINS_ART.tablet}-${tablet}`).getSourceImage() as CanvasImageSource;
    g.drawImage(source, x, y, w, h, 7, 7, 60, 64);
    oval(g, 37, 86, 15, 11, '#15181b', 2);
  }));
}

export function preloadSanctumArt(scene: Phaser.Scene): void {
  loadStageImage(scene, ART.lantern, lanternUrl);
  loadStageImage(scene, ART.handLantern, handLanternUrl);
  loadStageImage(scene, ART.orwenAsleep, asleepUrl);
  loadStageImage(scene, ART.orwenAwake, awakeUrl);
  if (!scene.textures.exists(ART.flame)) scene.load.spritesheet(ART.flame, flamesUrl, { frameWidth: 120, frameHeight: 112 });
  drawOnce(scene, ART.plateUp, 148, 92, g => { oval(g, 74, 52, 68, 36, SHADE); oval(g, 74, 42, 66, 34, LIGHT); oval(g, 74, 42, 46, 22, FACE, 2); oval(g, 74, 42, 10, 5, RUNE, 0); });
  drawOnce(scene, ART.plateDown, 148, 92, g => { oval(g, 74, 52, 68, 36, SHADE); oval(g, 74, 53, 62, 31, FACE, 2); oval(g, 74, 53, 44, 20, SHADE, 2); oval(g, 74, 53, 12, 6, '#ffe9a0', 0); });
  drawOnce(scene, ART.box, 96, 104, g => {
    slab(g, 6, 40, 84, 58, FACE); slab(g, 6, 8, 84, 36, LIGHT);
    stroke(g, [[18, 52], [78, 52], [78, 88], [18, 88], [18, 52]], SHADE, 4); RUNES.eye(g, 48, 70);
  });
  drawOnce(scene, ART.pillar, 110, 196, g => drawPillar(g, false));
  drawOnce(scene, ART.pillarCracked, 110, 196, g => drawPillar(g, true));
  drawOnce(scene, ART.lever, 60, 96, g => { slab(g, 12, 58, 36, 34, SHADE); stroke(g, [[30, 62], [44, 18]], '#6b4a2c', 8); oval(g, 45, 16, 8, 8, '#a5793f', 2); });
  drawOnce(scene, ART.brazier, 104, 92, g => {
    stroke(g, [[30, 50], [16, 88]], '#3b3430', 7); stroke(g, [[74, 50], [88, 88]], '#3b3430', 7); stroke(g, [[52, 54], [52, 90]], '#3b3430', 7);
    oval(g, 52, 40, 44, 20, '#5a4c42'); oval(g, 52, 34, 40, 15, '#2a1c16', 2); oval(g, 52, 35, 28, 9, '#b8461e', 0);
  });
  drawOnce(scene, ART.lamp, 84, 124, g => {
    oval(g, 42, 110, 34, 12, SHADE); slab(g, 32, 62, 20, 46, FACE); slab(g, 14, 28, 56, 36, FACE); slab(g, 26, 36, 32, 22, '#14171a');
    g.beginPath(); g.moveTo(6, 30); g.lineTo(42, 4); g.lineTo(78, 30); g.closePath(); g.fillStyle = LIGHT; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  });
  drawOnce(scene, ART.crack, 40, 190, g => { stroke(g, [[20, 6], [10, 48], [26, 88], [12, 132], [22, 184]], '#090b0d', 13); stroke(g, [[20, 6], [10, 48], [26, 88], [12, 132], [22, 184]], '#2f3a42', 3); });
  drawOnce(scene, ART.marks, 190, 76, g => {
    for (let row = 0; row < 3; row++) for (let group = 0; group < (row === 2 ? 3 : 5); group++) {
      const x = 8 + group * 36, y = 6 + row * 24;
      for (let i = 0; i < 4; i++) stroke(g, [[x + i * 6, y], [x + i * 6 + 1, y + 16]], '#c9cbbd', 2.4);
      stroke(g, [[x - 3, y + 11], [x + 23, y + 5]], '#c9cbbd', 2.4);
    }
  });
  drawOnce(scene, ART.mural, 320, 124, drawMural);
  for (const stone of Object.keys(RUNES) as RuneStone[]) drawOnce(scene, runeKey(stone), 44, 38, g => { oval(g, 22, 20, 19, 15, LIGHT); RUNES[stone](g, 22, 19); });
  drawOnce(scene, ART.cup, 26, 26, g => { slab(g, 6, 7, 14, 16, '#7f8789'); oval(g, 13, 7, 7, 3, '#8fd0e8', 2); });
  drawOnce(scene, ART.glow, 256, 256, g => {
    const light = g.createRadialGradient(128, 128, 6, 128, 128, 126);
    light.addColorStop(0, 'rgba(255,200,120,0.7)');
    light.addColorStop(0.45, 'rgba(255,155,70,0.24)');
    light.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = light; g.fillRect(0, 0, 256, 256);
  });
}

/** 흔들리는 불꽃과 둘레의 빛 하나 (석등, 화로, 들고 다니는 횃불). 받은 걸음(ms)으로 흔들린다. */
export class SanctumFlame {
  private readonly flame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private elapsed: number;

  constructor(scene: Phaser.Scene, private readonly size: number, phaseMs: number, private readonly spread = 1.6) {
    this.elapsed = phaseMs;
    this.flame = scene.add.image(0, 0, ART.flame, 0).setOrigin(0.5, 1).setScale(size).setVisible(false);
    this.glow = scene.add.image(0, 0, ART.glow).setBlendMode('ADD').setScale(spread).setVisible(false);
  }

  set lit(lit: boolean) {
    this.flame.setVisible(lit);
    this.glow.setVisible(lit);
  }

  place(x: number, y: number, depth: number): this {
    this.flame.setPosition(x, y).setDepth(depth);
    this.glow.setPosition(x, y - 18 * this.size).setDepth(depth + 1);
    return this;
  }

  /** lean: 바람에 눕는 정도 (-1~1) */
  update(ms: number, lean = 0): void {
    if (!this.flame.visible) return;
    this.elapsed += ms;
    const frame = Math.floor(this.elapsed / FLAME_FRAME_MS) % FLAME_FRAMES;
    if (Number(this.flame.frame.name) !== frame) this.flame.setFrame(frame);
    this.flame.setRotation(lean * 0.7).setScale(this.size, this.size * (1 - Math.abs(lean) * 0.4));
    this.glow.setScale(this.spread + Math.sin(this.elapsed / 160) * 0.05).setAlpha(0.8 - Math.abs(lean) * 0.4);
  }

  destroy(): void {
    this.flame.destroy();
    this.glow.destroy();
  }
}
