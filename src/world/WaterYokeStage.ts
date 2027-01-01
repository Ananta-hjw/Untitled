// 16장 서브 「물 한 통 반」의 화면 (규칙은 story/waterYoke.ts). 시온이 물지게를 지고 비탈을 오르고, 발밑의 고리가 겹칠 때 누른다.
import type Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import type { StageGameHost } from '../scenes/game/GameContext';
import { WaterYokeRun, type StepEvent } from '../story/waterYoke';
import { MENU_COLOR, menuButton, menuText, placeMenuButton } from '../ui/menuSkin';
import type { Point } from './maps';
import type { MiniGame, MiniGameInput } from './MiniGame';

const DEPTH = DEPTH_UI + 12;
const READY_MS = 1000;
const END_MS = 1200;
const SPLASH_MS = 420;
const WALK_SPEED = 150;
const BAR = { x: -230, y: 78, w: 460, h: 16 } as const;
const GRADES = { good: { text: '착!', color: '#a8e4ff' }, fair: { text: '찰랑', color: '#ffe9a8' }, miss: { text: '첨벙!', color: '#ff9a86' } } as const;

export class WaterYokeStage implements MiniGame {
  readonly run = new WaterYokeRun();
  private readonly ui: Phaser.GameObjects.Container;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly yoke: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly length: number;
  private elapsed = -READY_MS;
  private last?: { readonly event: StepEvent; readonly at: number };
  private doneAt?: number;
  private at: Point;

  constructor(private readonly host: StageGameHost, private readonly path: readonly Point[], private readonly done: (pails: number) => void) {
    const { scene } = host;
    this.at = path[0]!;
    this.length = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y), 0);
    const panel = scene.add.graphics();
    panel.fillStyle(0x1a1410, 0.78).fillRoundedRect(-250, 0, 500, 132, 14).lineStyle(2, 0xe8c98a, 0.7).strokeRoundedRect(-250, 0, 500, 132, 14);
    const title = menuText(scene, DEPTH, '물 한 통 반', 20, MENU_COLOR.gold, true).setOrigin(0.5, 0).setPosition(0, 9);
    this.status = menuText(scene, DEPTH, '', 18, '#ffe9a8', true).setPosition(-230, 46);
    const labels = menuText(scene, DEPTH, '위: 남은 물 · 아래: 비탈', 16, MENU_COLOR.muted).setOrigin(1, 0).setPosition(230, 47);
    this.bars = scene.add.graphics();
    const hint = menuText(scene, DEPTH, '발밑의 두 고리가 겹칠 때 화면을 누르세요\n걸음이 고르면 물도 얌전해집니다', 18, '#ffffff', true)
      .setOrigin(0.5, 0).setAlign('center').setStroke('#1a1410', 5).setPosition(0, 584);
    const skin = scene.add.graphics();
    const quit = menuButton(scene, DEPTH, '그만두기', () => this.quit(), 19);
    placeMenuButton(skin, quit, 0, 672, 146, 50);
    this.ui = scene.add.container(scene.scale.gameSize.width / 2, 14, [panel, title, this.status, labels, this.bars, hint, skin, quit])
      .setScrollFactor(0).setDepth(DEPTH).setName('water-yoke-ui');
    this.rings = scene.add.graphics().setDepth(-40).setName('water-yoke-rings');
    this.yoke = scene.add.graphics().setName('water-yoke');
    scene.input.on('pointerdown', this.press, this);
    this.host.strideHero(this.at.x, this.at.y, WALK_SPEED, 16);
    this.draw();
  }

  layout(width: number): void { this.ui.setX(width / 2); }
  clearPull(): void {}

  update(stepMs: number, input: MiniGameInput): void {
    this.elapsed += stepMs;
    if (input.pressed) this.beat();
    if (this.elapsed >= 0 && this.doneAt === undefined) {
      for (const event of this.run.step(stepMs)) this.land(event);
      if (this.run.done) this.doneAt = this.elapsed;
    }
    this.at = this.along(this.run.progress);
    this.host.strideHero(this.at.x, this.at.y, WALK_SPEED, stepMs);
    this.draw();
    if (this.doneAt !== undefined && this.elapsed - this.doneAt >= END_MS) this.host.finish(() => this.done(this.run.pails));
  }

  destroy(): void {
    this.host.scene.input.off('pointerdown', this.press, this);
    for (const part of [this.ui, this.rings, this.yoke]) part.destroy();
  }

  /** 다 올라온 뒤에는 그만둘 수 없다: 마무리를 보여 주는 동안 눌러도 지고 온 물이 그대로 남는다 */
  private quit(): void { if (this.doneAt === undefined) this.host.finish(); }

  private press(_pointer: Phaser.Input.Pointer, over: readonly Phaser.GameObjects.GameObject[]): void {
    if (!over.length) this.beat();
  }

  private beat(): void { if (this.elapsed >= 0) this.run.press(); }

  private land(event: StepEvent): void {
    this.last = { event, at: this.elapsed };
    this.host.cue(event.grade === 'miss' ? 'bad' : 'tap');
  }

  private along(share: number): Point {
    let left = share * this.length;
    for (let i = 1; i < this.path.length; i++) {
      const a = this.path[i - 1]!, b = this.path[i]!, size = Math.hypot(b.x - a.x, b.y - a.y);
      if (left <= size) return { x: a.x + (b.x - a.x) * left / size, y: a.y + (b.y - a.y) * left / size };
      left -= size;
    }
    return this.path[this.path.length - 1]!;
  }

  private draw(): void {
    const { run, last } = this, since = last ? this.elapsed - last.at : Infinity;
    const { x, y, w, h } = BAR, b = this.bars.clear();
    b.fillStyle(0x3a2f26).fillRoundedRect(x, y, w, h, 7).fillRoundedRect(x, y + 25, w, h - 4, 6);
    b.fillStyle(0x6fc0ea).fillRoundedRect(x, y, Math.max(h, w * run.pails / 2), h, 7);
    b.lineStyle(2, 0xffe9a8, 0.9).lineBetween(x + w * 0.75, y - 3, x + w * 0.75, y + h + 3);
    if (run.progress > 0.02) b.fillStyle(0x8fc48a).fillRoundedRect(x, y + 25, w * run.progress, h - 4, 6);
    const status = this.elapsed < 0 ? '물통 둘을 졌다. 하나, 둘…' : run.done ? '다 올라왔다!' : last && since < 380 ? GRADES[last.event.grade].text : `${run.pails.toFixed(1)}통`;
    if (this.status.text !== status) this.status.setText(status).setColor(last && since < 380 ? GRADES[last.event.grade].color : '#ffe9a8');
    this.drawRings(since);
    this.drawYoke(since);
  }

  /** 안쪽 고리는 그대로 있고, 바깥 고리가 줄어들어 발이 닿는 순간 겹친다 */
  private drawRings(since: number): void {
    const g = this.rings.clear(), { x, y } = this.at, { run, last } = this;
    if (run.done) return;
    const flash = last && since < 160 ? { good: 0xa8e4ff, fair: 0xffe9a8, miss: 0xff8a70 }[last.event.grade] : 0xf6e7c4;
    const scale = 1 + 1.7 * Math.max(0, 1 - run.phase);
    g.lineStyle(5, flash, 0.95).strokeEllipse(x, y, 84, 42, 28);
    g.lineStyle(4, 0xffd36a, 0.35 + 0.6 * run.phase).strokeEllipse(x, y, 84 * scale, 42 * scale, 32);
  }

  /** 어깨에 멘 막대와, 흔들림만큼 기우는 물통 둘 */
  private drawYoke(since: number): void {
    const g = this.yoke.clear(), { x, y } = this.at, { run } = this;
    this.yoke.setDepth(y + 2);
    const bob = Math.abs(Math.sin(run.phase * Math.PI)) * 4, top = y - 92 - bob, full = run.pails / 2;
    g.lineStyle(6, 0x7a5630).lineBetween(x - 68, top + 5, x, top).lineBetween(x, top, x + 68, top + 5);
    for (const side of [-1, 1]) {
      const tilt = Math.sin(this.elapsed / 120 + side) * run.swing * 20, px = x + side * 68 + tilt, py = top + 46;
      g.lineStyle(2, 0xc9b28a).lineBetween(x + side * 68, top + 5, px - 13, py).lineBetween(x + side * 68, top + 5, px + 13, py);
      g.fillStyle(0x8a6238).fillRect(px - 15, py, 30, 26).fillStyle(0x5f4022).fillRect(px - 15, py + 17, 30, 3);
      if (full > 0.05) g.fillStyle(0x6fc0ea).fillEllipse(px, py + 2 + (1 - full) * 14, 26, 8, 14);
      if (this.last && this.last.event.spilled > 0 && since < SPLASH_MS) {
        const t = since / SPLASH_MS;
        g.fillStyle(0x9ad8f6, 1 - t);
        for (let i = 0; i < 4; i++) g.fillCircle(px + side * (8 + i * 9) * t * 2, py - 14 * Math.sin(t * Math.PI) + 40 * t * t + i * 3, 4 - i * 0.6);
      }
    }
  }
}

