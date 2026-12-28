// 8장 안쪽 성소의 소품과 불빛.
import type Phaser from 'phaser';
import lanternUrl from '../../assets/chapter6/lantern-box/unlit-lantern.webp?url';
import handLanternUrl from '../../assets/maps/mist-island/objects/lantern-handheld.webp?url';
import flamesUrl from '../../assets/chapter6/lit-night/torch-flames.webp?url';
import asleepUrl from '../../assets/commanders/orwen/seated-asleep.webp?url';
import awakeUrl from '../../assets/commanders/orwen/seated-awake.webp?url';
import settledUrl from '../../assets/commanders/orwen/seated-settled.webp?url';
import type { RuneStone } from '../../story/fourSockets';
import { drawOnce } from '../chapterOneArt';
import { loadStageImage } from './frostRidge';

export const SANCTUM_ART = {
  plateUp: 'sanctum-plate-up', plateDown: 'sanctum-plate-down', box: 'sanctum-box', pillar: 'sanctum-pillar',
  lever: 'sanctum-lever', brazier: 'sanctum-brazier', lamp: 'sanctum-lamp', flame: 'sanctum-flame', glow: 'sanctum-glow', crack: 'sanctum-crack',
  wall: 'sanctum-wall', side: 'sanctum-wall-side', cap: 'sanctum-wall-cap',
  lampLit: 'sanctum-lamp-lit', torch: 'sanctum-torch',
  doorClosed: 'sanctum-door-closed', doorOpen: 'sanctum-door-open',
  marks: 'sanctum-marks', mural: 'sanctum-mural', rune: 'sanctum-rune', socket: 'sanctum-socket',
  lantern: 'sanctum-lantern', handLantern: 'sanctum-hand-lantern', orwenAsleep: 'sanctum-orwen-asleep', orwenAwake: 'sanctum-orwen-awake', orwenSettled: 'sanctum-orwen-settled', cup: 'sanctum-cup', cupFilled: 'sanctum-cup-filled', core: 'sanctum-pillar-core', blankDoor: 'sanctum-blank-door',
} as const;
const ART = SANCTUM_ART;

const FLAME_FRAMES = 5;
const FLAME_FRAME_MS = 120;
/** 햇빛이 들지 않는 안쪽 벽과 돌의 색 */
export const DEEP_STONE_TINT = 0xa3abb5;

type Pen = CanvasRenderingContext2D;
const stroke = (g: Pen, points: readonly (readonly [number, number])[], color: string, width: number): void => {
  g.strokeStyle = color; g.lineWidth = width; g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.stroke();
};

export const runeKey = (stone: RuneStone): string => `${ART.rune}-${stone}`;
export const socketKey = (index: number): string => `${ART.socket}-${index}`;

const OBJECTS = import.meta.glob<string>('../../assets/maps/north-ruins-sanctum/objects/*.webp', {
  eager: true, query: '?url', import: 'default',
});
export function preloadSanctumArt(scene: Phaser.Scene): void {
  loadStageImage(scene, ART.lantern, lanternUrl);
  loadStageImage(scene, ART.handLantern, handLanternUrl);
  loadStageImage(scene, ART.orwenAsleep, asleepUrl);
  loadStageImage(scene, ART.orwenAwake, awakeUrl);
  loadStageImage(scene, ART.orwenSettled, settledUrl);
  if (!scene.textures.exists(ART.flame)) scene.load.spritesheet(ART.flame, flamesUrl, { frameWidth: 120, frameHeight: 112 });
  for (const [path, url] of Object.entries(OBJECTS)) {
    loadStageImage(scene, path.slice(path.lastIndexOf('/') + 1, -5), url);
  }
  drawOnce(scene, ART.crack, 40, 190, g => { stroke(g, [[20, 6], [10, 48], [26, 88], [12, 132], [22, 184]], '#090b0d', 13); stroke(g, [[20, 6], [10, 48], [26, 88], [12, 132], [22, 184]], '#2f3a42', 3); });
  drawOnce(scene, ART.marks, 190, 76, g => {
    for (let row = 0; row < 3; row++) for (let group = 0; group < (row === 2 ? 3 : 5); group++) {
      const x = 8 + group * 36, y = 6 + row * 24;
      for (let i = 0; i < 4; i++) stroke(g, [[x + i * 6, y], [x + i * 6 + 1, y + 16]], '#c9cbbd', 2.4);
      stroke(g, [[x - 3, y + 11], [x + 23, y + 5]], '#c9cbbd', 2.4);
    }
  });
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
  private isLit = false;
  private active = true;

  constructor(scene: Phaser.Scene, private readonly size: number, phaseMs: number, private readonly spread = 1.6) {
    this.elapsed = phaseMs;
    this.flame = scene.add.image(0, 0, ART.flame, 0).setOrigin(0.5, 1).setScale(size).setVisible(false);
    this.glow = scene.add.image(0, 0, ART.glow).setBlendMode('ADD').setScale(spread).setVisible(false);
  }

  set lit(lit: boolean) {
    this.isLit = lit;
    this.syncVisibility();
  }

  /** 시야 밖 방의 ADD 블렌드 글로우가 배치를 끊지 않도록 화면 밖에서는 숨긴다. */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.syncVisibility();
  }

  private syncVisibility(): void {
    const show = this.isLit && this.active;
    if (this.flame.visible !== show) this.flame.setVisible(show);
    if (this.glow.visible !== show) this.glow.setVisible(show);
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
