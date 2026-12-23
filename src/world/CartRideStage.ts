// 6장 「바람 쐬는 날」의 손수레 밀기 화면 (규칙은 story/cartRide.ts). 누르고 있으면 밀고 떼면 늦춘다.
import type Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import type { Npc } from '../entities/Npc';
import { CART, CartRun, type CartEvent } from '../story/cartRide';
import { CART_ROAD, GREETINGS } from '../story/lineaOuting';
import { menuButton, placeMenuButton } from '../ui/menuSkin';
import type { HandcartArt } from './cartArt';
import type { MiniGame, MiniGameInput } from './MiniGame';

export interface CartRideHost {
  readonly scene: Phaser.Scene;
  readonly cart: HandcartArt;
  readonly linea: Npc;
  /** 길가에서 인사하는 사람들 (GREETINGS와 차례가 같다) */
  readonly greeters: readonly Npc[];
  /** 시온을 그 자리로 옮기며 걷는 그림을 넘긴다 */
  strideHero(x: number, y: number, speed: number, stepMs: number): void;
  jolt(): void;
  greet(): void;
  /** 우물에 닿으면 덜컹한 횟수, 도중에 그만두면 undefined */
  end(jolts: number | undefined): void;
}

/** 확인 창을 닫은 손가락이 첫 밀기가 되지 않게 기다리는 시간 */
const READY_MS = 900;
const ARRIVE_MS = 900;
const UI_DEPTH = DEPTH_UI + 12;
const FONT = 'system-ui, sans-serif';
/** 수레 가운데에서 미는 사람까지의 거리 */
const BEHIND = { x: 128, y: 74 } as const;
const BAR = { x: -230, y: 78, w: 460, h: 14 } as const;

export class CartRideStage implements MiniGame {
  private readonly run = new CartRun(CART_ROAD);
  private readonly ui: Phaser.GameObjects.Container;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly bubbles: { readonly text: Phaser.GameObjects.Text; readonly over: Npc; readonly from: number }[] = [];
  private pointer?: number;
  private elapsed = -READY_MS;
  private arrivedAt?: number;
  private reported = false;
  /** 길이 꺾일 때 미는 사람이 휙 돌아가지 않게 천천히 따라가는 방향 */
  private readonly heading = { x: 1, y: 0 };

  constructor(private readonly host: CartRideHost) {
    const { scene } = host;
    const text = (x: number, y: number, size: number, color: string) => scene.add.text(x, y, '', {
      fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color,
    }).setResolution(2);
    const panel = scene.add.graphics();
    panel.fillStyle(0x1a1410, 0.78).fillRoundedRect(-250, 0, 500, 126, 14);
    panel.lineStyle(2, 0xe8c98a, 0.7).strokeRoundedRect(-250, 0, 500, 126, 14);
    const title = text(0, 9, 20, '#f6e7c4').setOrigin(0.5, 0).setText('손수레 밀기');
    this.status = text(-230, 44, 18, '#ffe9a8');
    const labels = text(230, 44, 16, '#d9ccb0').setOrigin(1, 0).setText('위: 우물까지 · 아래: 흔들림');
    this.bars = scene.add.graphics();
    this.hint = text(0, 564, 18, '#ffffff').setOrigin(0.5, 0).setStroke('#1a1410', 5).setAlign('center')
      .setText('누르고 있으면 밀기 · 떼면 천천히\n자갈길에서는 살살 밀어 주세요');
    const buttons = scene.add.graphics();
    const quit = menuButton(scene, UI_DEPTH + 2, '그만두기', () => this.report(undefined), 19);
    placeMenuButton(buttons, quit, 0, 660, 146, 50);
    this.ui = scene.add.container(scene.scale.gameSize.width / 2, 14, [panel, title, this.status, labels, this.bars, this.hint, buttons, quit])
      .setScrollFactor(0).setDepth(UI_DEPTH).setName('cart-ride-ui');
    scene.input.on('pointerdown', this.press, this);
    scene.input.on('pointerup', this.release, this);
    scene.input.on('pointerupoutside', this.release, this);
    this.follow(0);
    scene.cameras.main.startFollow(host.linea, true, 0.12, 0.12, 0, 70);
  }

  get progress(): number { return this.run.at / this.run.length; }

  layout(width: number): void { this.ui.setX(width / 2); }

  update(stepMs: number, input: MiniGameInput): void {
    this.elapsed += stepMs;
    if (this.elapsed >= 0 && this.arrivedAt === undefined) {
      for (const event of this.run.step(stepMs, input.held || this.pointer !== undefined)) this.react(event);
    }
    this.follow(stepMs);
    this.draw();
    if (this.arrivedAt !== undefined && this.elapsed - this.arrivedAt >= ARRIVE_MS) this.report(this.run.jolts);
  }

  /** 도착한 뒤 리네아가 말하는 동안에는 판을 치운다. */
  hidePanel(): void {
    this.ui.setVisible(false);
    this.clearBubbles();
  }

  clearPull(): void { this.pointer = undefined; }

  destroy(): void {
    const { input } = this.host.scene;
    input.off('pointerdown', this.press, this);
    input.off('pointerup', this.release, this);
    input.off('pointerupoutside', this.release, this);
    this.clearBubbles();
    this.ui.destroy();
  }

  private press(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over.length === 0) this.pointer = pointer.id;
  }

  private release(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.pointer) this.pointer = undefined;
  }

  private react(event: CartEvent): void {
    const { host } = this;
    if (event.kind === 'jolt') {
      host.jolt();
      this.bubble(host.linea, ['으앗!', '엉덩이 떴어!', '천천히, 천천히!'][(this.run.jolts - 1) % 3]!);
    } else if (event.kind === 'greet') {
      const greeting = GREETINGS[event.stop]!, npc = host.greeters[event.stop]!;
      host.greet();
      npc.faceTowards(host.linea.x, host.linea.y);
      this.clearBubbles();
      this.bubble(npc, greeting.says);
      this.bubble(host.linea, greeting.linea, 1100);
    } else {
      this.arrivedAt = this.elapsed;
    }
  }

  private follow(stepMs: number): void {
    const { run, host, heading } = this, { x, y, dx, dy } = run.pose, ease = stepMs ? 1 - Math.exp(-stepMs / 160) : 1;
    heading.x += (dx - heading.x) * ease;
    heading.y += (dy - heading.y) * ease;
    // 덜컹하는 순간 통통 튀고, 자갈길에서는 잘게 떤다.
    const wobble = run.jolting ? Math.abs(Math.sin(this.elapsed / 70)) * 9 : run.speed > 0 ? Math.abs(Math.sin(run.at / 7)) * run.shake * 5 : 0;
    host.cart.place(x, y, dx, dy, run.at, wobble);
    host.linea.placeAt(x, y - wobble);
    host.linea.setDepth(y);
    host.strideHero(x - heading.x * BEHIND.x, y - heading.y * BEHIND.y + 2, CART.maxSpeed, stepMs || 16);
  }

  private draw(): void {
    const { run } = this, { x, y, w, h } = BAR, b = this.bars.clear();
    b.fillStyle(0x3a2f26, 1).fillRoundedRect(x, y, w, h, 7).fillRoundedRect(x, y + 24, w, h, 7);
    b.fillStyle(0x8fc48a, 1).fillRoundedRect(x, y, Math.max(h, w * this.progress), h, 7);
    // 자갈 구간과 인사하는 자리
    for (const [from, to] of CART_ROAD.rough) b.fillStyle(0xb5aa98, 0.75).fillRect(x + w * from / run.length, y + 4, w * (to - from) / run.length, h - 8);
    for (const stop of CART_ROAD.stops) b.fillStyle(0xffe9a8, 1).fillCircle(x + w * stop / run.length, y + h / 2, 5);
    if (run.shake > 0) b.fillStyle(run.shake > 0.65 ? 0xff6a50 : 0xf0b04a, 1).fillRoundedRect(x, y + 24, Math.max(h, w * run.shake), h, 7);
    const status = run.arrived ? '우물에 닿았다!' : run.jolting ? '덜컹!' : run.greetingStop !== undefined ? '인사하는 중'
      : run.onRough ? '자갈길 · 천천히!' : `덜컹 ${run.jolts}번`;
    if (this.status.text !== status) this.status.setText(status);
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const { text, over, from } = this.bubbles[i]!, age = this.elapsed - from;
      text.setPosition(over.x, over.y - 178).setVisible(age >= 0);
      if (age < CART.greetMs - 200) continue;
      text.destroy();
      this.bubbles.splice(i, 1);
    }
  }

  private bubble(over: Npc, line: string, delayMs = 0): void {
    const text = this.host.scene.add.text(over.x, over.y - 178, line, {
      fontFamily: FONT, fontSize: '19px', color: '#3a2a18', backgroundColor: '#fff6e0', padding: { x: 12, y: 8 }, align: 'center', wordWrap: { width: 300 },
    }).setResolution(2).setOrigin(0.5, 1).setDepth(UI_DEPTH - 1).setVisible(delayMs === 0);
    this.bubbles.push({ text, over, from: this.elapsed + delayMs });
  }

  private clearBubbles(): void {
    for (const { text } of this.bubbles.splice(0)) text.destroy();
  }

  private report(jolts: number | undefined): void {
    if (this.reported) return;
    this.reported = true;
    this.host.end(jolts);
  }
}
