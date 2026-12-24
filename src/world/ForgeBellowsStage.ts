// 8장 서브 「두 번째 벼림」의 풀무 밟기 화면 (규칙은 story/forgeBellows.ts). 누르고 있으면 밟고 떼면 쉰다.
import type Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import { BellowsRun, FORGE_CALLS, type ForgeEvent } from '../story/forgeBellows';
import { menuButton, placeMenuButton } from '../ui/menuSkin';
import type { Point } from './maps';
import type { MiniGame, MiniGameInput } from './MiniGame';

export interface ForgeBellowsHost {
  readonly scene: Phaser.Scene;
  /** 화덕의 불과 도란의 머리 (맵 좌표) */
  readonly fire: Point;
  readonly smith: Point;
  /** 도란이 망치를 내리친다 */
  hammer(): void;
  /** 불이 꺼졌다 */
  hiss(): void;
  /** 다 벼렸으면 true, 도중에 그만두면 false */
  end(done: boolean): void;
}

const READY_MS = 900;
const DONE_MS = 1100;
const HAMMER_MS = 620;
const SAY_MS = 2600;
const UI_DEPTH = DEPTH_UI + 12;
const FONT = 'system-ui, sans-serif';
const BAR = { x: -230, y: 78, w: 460, h: 20 } as const;
const SPARKS = 10;

/** 불의 세기가 보이는 빛깔: 검붉은 색 → 붉은색 → 귤색 → 흰색 */
const GLOW = [[0, 0x4a1c14], [0.35, 0xb8341c], [0.6, 0xf0702a], [0.82, 0xffc25a], [1, 0xfff4d8]] as const;

function glowColor(heat: number): number {
  const i = Math.max(1, GLOW.findIndex(([at]) => at >= heat)), [a, from] = GLOW[i - 1]!, [b, to] = GLOW[i]!, t = (heat - a) / (b - a);
  const mix = (shift: number) => Math.round(((from >> shift) & 255) + (((to >> shift) & 255) - ((from >> shift) & 255)) * t) << shift;
  return mix(16) | mix(8) | mix(0);
}

export class ForgeBellowsStage implements MiniGame {
  readonly run = new BellowsRun();
  private readonly ui: Phaser.GameObjects.Container;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly speech: Phaser.GameObjects.Text;
  private speechUntil = 0;
  private pointer?: number;
  private elapsed = -READY_MS;
  private nextHammer = 0;
  private lastHammer = -Infinity;
  private doneAt?: number;
  private reported = false;

  constructor(private readonly host: ForgeBellowsHost) {
    const { scene } = host;
    const text = (x: number, y: number, size: number, color: string) => scene.add.text(x, y, '', {
      fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color,
    }).setResolution(2);
    const panel = scene.add.graphics();
    panel.fillStyle(0x1a1410, 0.78).fillRoundedRect(-250, 0, 500, 132, 14);
    panel.lineStyle(2, 0xe8c98a, 0.7).strokeRoundedRect(-250, 0, 500, 132, 14);
    const title = text(0, 9, 20, '#f6e7c4').setOrigin(0.5, 0).setText('풀무 밟기');
    this.status = text(-230, 46, 18, '#ffe9a8');
    const labels = text(230, 47, 16, '#d9ccb0').setOrigin(1, 0).setText('위: 불빛 · 아래: 벼린 만큼');
    this.bars = scene.add.graphics();
    const hint = text(0, 580, 18, '#ffffff').setOrigin(0.5, 0).setStroke('#1a1410', 5).setAlign('center')
      .setText('누르고 있으면 밟기 · 떼면 쉬기\n불빛을 밝은 칸 안에 두세요');
    const buttons = scene.add.graphics();
    const quit = menuButton(scene, UI_DEPTH + 2, '그만두기', () => this.report(false), 19);
    placeMenuButton(buttons, quit, 0, 672, 146, 50);
    this.ui = scene.add.container(scene.scale.gameSize.width / 2, 14, [panel, title, this.status, labels, this.bars, hint, buttons, quit])
      .setScrollFactor(0).setDepth(UI_DEPTH).setName('forge-bellows-ui');
    this.glow = scene.add.graphics().setDepth(host.fire.y + 400).setName('forge-glow');
    this.speech = scene.add.text(host.smith.x, host.smith.y, '', {
      fontFamily: FONT, fontSize: '19px', color: '#3a2a18', backgroundColor: '#fff6e0', padding: { x: 12, y: 8 },
    }).setResolution(2).setOrigin(0.5, 1).setDepth(UI_DEPTH - 1).setVisible(false);
    scene.input.on('pointerdown', this.press, this);
    scene.input.on('pointerup', this.release, this);
    scene.input.on('pointerupoutside', this.release, this);
    this.say(FORGE_CALLS[0].says);
    this.draw();
  }

  layout(width: number): void { this.ui.setX(width / 2); }

  update(stepMs: number, input: MiniGameInput): void {
    this.elapsed += stepMs;
    if (this.elapsed >= 0 && this.doneAt === undefined) {
      for (const event of this.run.step(stepMs, input.held || this.pointer !== undefined)) this.react(event);
      if (this.run.inBand && this.elapsed >= this.nextHammer) {
        this.nextHammer = this.elapsed + HAMMER_MS;
        this.lastHammer = this.elapsed;
        this.host.hammer();
      }
    }
    this.draw();
    if (this.doneAt !== undefined && this.elapsed - this.doneAt >= DONE_MS) this.report(true);
  }

  clearPull(): void { this.pointer = undefined; }

  destroy(): void {
    const { input } = this.host.scene;
    input.off('pointerdown', this.press, this);
    input.off('pointerup', this.release, this);
    input.off('pointerupoutside', this.release, this);
    this.glow.destroy();
    this.speech.destroy();
    this.ui.destroy();
  }

  private press(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over.length === 0) this.pointer = pointer.id;
  }

  private release(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.pointer) this.pointer = undefined;
  }

  private react(event: ForgeEvent): void {
    if (event.kind === 'call') this.say(FORGE_CALLS[event.index]!.says);
    else if (event.kind === 'out') {
      this.host.hiss();
      this.say('꺼졌잖냐! …다시. 처음부터.');
    } else {
      this.doneAt = this.elapsed;
      this.say('…됐다. 그만 밟아.');
    }
  }

  private say(line: string): void {
    this.speech.setText(line).setVisible(true);
    this.speechUntil = this.elapsed + SAY_MS;
  }

  private draw(): void {
    const { run } = this, { x, y, w, h } = BAR, b = this.bars.clear(), color = glowColor(run.heat), { from, to } = run.wanted;
    b.fillStyle(0x3a2f26, 1).fillRoundedRect(x, y, w, h, 7).fillRoundedRect(x, y + 30, w, 10, 5);
    b.fillStyle(0xffe9a8, 0.28).fillRect(x + w * from, y, w * (to - from), h);
    b.fillStyle(color, 1).fillRoundedRect(x, y + 4, Math.max(12, w * run.heat), h - 8, 6);
    b.lineStyle(2, 0xffe9a8, 0.95).strokeRect(x + w * from, y - 2, w * (to - from), h + 4);
    if (run.progress > 0) b.fillStyle(0x8fc48a, 1).fillRoundedRect(x, y + 30, Math.max(10, w * run.progress), 10, 5);
    const status = run.done ? '다 벼렸다!' : run.inBand ? '좋다, 그대로' : run.heat < from ? '불이 약하다' : '너무 세다';
    if (this.status.text !== status) this.status.setText(status);
    this.speech.setVisible(this.elapsed < this.speechUntil);
    this.drawFire(color);
  }

  private drawFire(color: number): void {
    const { fire } = this.host, { heat } = this.run, flicker = 1 + 0.05 * Math.sin(this.elapsed / 70), g = this.glow.clear();
    g.fillStyle(color, 0.1 + 0.12 * heat).fillCircle(fire.x, fire.y, (90 + 90 * heat) * flicker);
    g.fillStyle(color, 0.3 + 0.3 * heat).fillCircle(fire.x, fire.y, (34 + 34 * heat) * flicker);
    g.fillStyle(0xfff4d8, 0.75 * heat).fillCircle(fire.x, fire.y, 26 * heat * flicker);
    // 망치질에 튀는 불똥
    const t = (this.elapsed - this.lastHammer) / 420;
    if (t < 0 || t >= 1) return;
    for (let i = 0; i < SPARKS; i++) {
      const angle = -Math.PI * (0.1 + 0.8 * i / (SPARKS - 1)), far = 30 + 80 * t * (0.6 + (i % 3) * 0.25);
      g.fillStyle(0xffd98a, 1 - t).fillCircle(fire.x + Math.cos(angle) * far, fire.y + Math.sin(angle) * far + 70 * t * t, 3.4 * (1 - t) + 1);
    }
  }

  private report(done: boolean): void {
    if (this.reported) return;
    this.reported = true;
    this.host.end(done);
  }
}
