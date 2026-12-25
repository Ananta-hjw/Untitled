// 9장 「강과 고개를 넘어」의 강 건너기 화면 (규칙은 story/riverCrossing.ts). 강과 떠내려오는 것은 코드로 그린다.
import type Phaser from 'phaser';
import lineaSeatFrames from '../assets/characters/linea/cart-seat-frames.json';
import { DEPTH_UI } from '../config';
import { BELL_WORDS } from '../story/chapterNine';
import { CROSSING, CrossingRun, type CrossingEvent, type Drift, type DriftKind } from '../story/riverCrossing';
import { menuButton, placeMenuButton } from '../ui/menuSkin';
import { ISLAND_SHEETS } from './mistIslandArt';
import type { MiniGame, MiniGameInput } from './MiniGame';

export interface RiverCrossingHost {
  readonly scene: Phaser.Scene;
  /** 리네아가 앉은 그림 시트의 키 */
  readonly lineaSheet: string;
  splash(): void;
  pushOff(): void;
  /** 사당의 종이 울린다 */
  bell(): void;
  /** 강을 건너면 부딪힌 횟수, 도중에 그만두면 undefined */
  end(bumps: number | undefined): void;
}

/** 확인 창을 닫은 손가락이 첫 장대질이 되지 않게 기다리는 시간 */
const READY_MS = 900;
const ARRIVE_MS = 1100;
/** 조이스틱(DEPTH_UI)은 강 위에 보여야 한다 */
const WATER_DEPTH = DEPTH_UI - 6;
const UI_DEPTH = DEPTH_UI + 12;
const FONT = 'system-ui, sans-serif';
const HEIGHT = 720;
const BANK = 86;
/** 강폭 -1..1이 놓이는 가운데와 반폭 */
const LANE = { y: 395, half: 185 } as const;
const BOAT = { x: 0.27, width: 330, art: { w: 768, h: 512 }, foot: 0.757 } as const;
/** 배 그림 안에서 리네아가 앉는 자리(그림 비율)와, 앞 뱃전이 시작되는 높이 */
const SEAT = { x: 0.455, y: 0.66, height: 118, rail: 0.585 } as const;
const WAVES = 34;
const BELL_WORD_MS = 2600;

const DRIFT_LOOK: Record<DriftKind, { readonly width: number; readonly color: number; readonly dark: number }> = {
  log: { width: 128, color: 0x7b5a3a, dark: 0x4a3423 },
  branch: { width: 112, color: 0x86694a, dark: 0x54402c },
  reeds: { width: 104, color: 0x9a9c56, dark: 0x5f6636 },
};

export class RiverCrossingStage implements MiniGame {
  readonly walks = true;
  private readonly run = new CrossingRun();
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly boat: Phaser.GameObjects.Image;
  private readonly rail: Phaser.GameObjects.Image;
  private readonly linea: Phaser.GameObjects.Image;
  private readonly ui: Phaser.GameObjects.Container;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly words: { readonly text: Phaser.GameObjects.Text; readonly dx: number; readonly dy: number; readonly from: number; readonly to: number }[] = [];
  private width: number;
  private elapsed = -READY_MS;
  private tapped = false;
  private poleUntil = 0;
  private poleTo?: Drift;
  private bellAt?: number;
  private arrivedAt?: number;
  private reported = false;

  constructor(private readonly host: RiverCrossingHost) {
    const { scene } = host;
    this.width = scene.scale.gameSize.width;
    this.water = scene.add.graphics().setScrollFactor(0).setDepth(WATER_DEPTH);
    const sheet = scene.textures.get(ISLAND_SHEETS.eastBankRow.key);
    for (const f of ISLAND_SHEETS.eastBankRow.frames) if (!sheet.has(f.name)) sheet.add(f.name, 0, f.x, f.y, f.w, f.h);
    const first = ISLAND_SHEETS.eastBankRow.frames[0]!, scale = BOAT.width / BOAT.art.w;
    const boat = (depth: number) => scene.add.image(0, 0, ISLAND_SHEETS.eastBankRow.key, first.name)
      .setOrigin(0.5, BOAT.foot).setScale(scale).setScrollFactor(0).setDepth(depth);
    this.boat = boat(WATER_DEPTH + 1);
    // 리네아는 배 안에 앉는다: 앞 뱃전만 한 번 더 그려 치맛자락을 가린다.
    this.linea = scene.add.image(0, 0, host.lineaSheet, 'cart-seat').setScrollFactor(0).setDepth(WATER_DEPTH + 2);
    const seat = scene.textures.get(host.lineaSheet);
    for (const f of lineaSeatFrames.frames) if (!seat.has(f.name)) seat.add(f.name, 0, f.x, f.y, f.w, f.h);
    this.linea.setFrame('cart-seat').setOrigin(0.5, 1).setScale(SEAT.height / 512);
    this.rail = boat(WATER_DEPTH + 3).setCrop(0, BOAT.art.h * SEAT.rail, BOAT.art.w, BOAT.art.h * (1 - SEAT.rail));
    this.front = scene.add.graphics().setScrollFactor(0).setDepth(WATER_DEPTH + 4);

    const text = (x: number, y: number, size: number, color: string) => scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setResolution(2);
    const panel = scene.add.graphics();
    panel.fillStyle(0x10202a, 0.78).fillRoundedRect(-250, 0, 500, 84, 14).lineStyle(2, 0x9fd0d8, 0.6).strokeRoundedRect(-250, 0, 500, 84, 14);
    this.status = text(0, 10, 19, '#eaf7f8').setOrigin(0.5, 0);
    this.bar = scene.add.graphics();
    const hint = text(0, 100, 16, '#dff0f2').setOrigin(0.5, 0).setStroke('#10202a', 5).setText('위아래로 움직여 피하기 · 가까이 오면 화면 오른쪽을 눌러 장대로 밀기');
    const buttons = scene.add.graphics();
    const quit = menuButton(scene, UI_DEPTH + 2, '그만두기', () => this.report(undefined), 19);
    placeMenuButton(buttons, quit, 0, 660, 146, 50);
    this.ui = scene.add.container(this.width / 2, 14, [panel, this.status, this.bar, hint, buttons, quit]).setScrollFactor(0).setDepth(UI_DEPTH).setName('river-crossing-ui');
    scene.input.on('pointerdown', this.press, this);
    this.draw();
  }

  get progress(): number { return this.run.progress; }

  layout(width: number): void {
    this.width = width;
    this.ui.setX(width / 2);
    this.draw();
  }

  update(stepMs: number, input: MiniGameInput): void {
    this.elapsed += stepMs;
    const push = input.pressed || this.tapped;
    this.tapped = false;
    if (this.elapsed >= 0 && this.arrivedAt === undefined) {
      for (const event of this.run.step(stepMs, { steer: input.move.y, push })) this.react(event);
    }
    this.draw();
    if (this.arrivedAt !== undefined && this.elapsed - this.arrivedAt >= ARRIVE_MS) this.report(this.run.bumps);
  }

  dialogueUpdate(stepMs: number): void {
    this.elapsed += stepMs;
    this.draw();
  }

  /** 건넌 뒤 이야기하는 동안에는 판을 치운다. */
  hidePanel(): void {
    this.ui.setVisible(false);
    this.clearWords();
  }

  clearPull(): void { this.tapped = false; }

  destroy(): void {
    this.host.scene.input.off('pointerdown', this.press, this);
    this.clearWords();
    for (const part of [this.water, this.boat, this.linea, this.rail, this.front, this.ui]) part.destroy();
  }

  /** 왼쪽 절반은 조이스틱, 오른쪽 절반은 장대 */
  private press(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over.length === 0 && pointer.x > this.width / 2) this.tapped = true;
  }

  private react(event: CrossingEvent): void {
    const { host } = this;
    switch (event.kind) {
      case 'bump':
        host.splash();
        this.say(['으앗, 쿵!', '치마 젖었어!', '나 안 놀랐어!'][(this.run.bumps - 1) % 3]!, -10, -128);
        return;
      case 'push':
        host.pushOff();
        this.poleUntil = this.elapsed + 320;
        this.poleTo = event.drift;
        return;
      case 'miss':
        this.poleUntil = this.elapsed + 200;
        this.poleTo = undefined;
        return;
      case 'bell':
        host.bell();
        this.bellAt = this.elapsed;
        this.say(BELL_WORDS.joan, -100, -140, 300, 300 + BELL_WORD_MS);
        this.say(BELL_WORDS.linea, 10, -140, 3200, 3200 + BELL_WORD_MS);
        return;
      case 'arrive':
        this.arrivedAt = this.elapsed;
    }
  }

  // ---------------------------------------------------------------- 그리기

  private get boatX(): number { return this.width * BOAT.x + (this.arrivedAt === undefined ? 0 : Math.min(1, (this.elapsed - this.arrivedAt) / ARRIVE_MS) * 60); }
  private laneY(y: number): number { return LANE.y + y * LANE.half; }

  private draw(): void {
    const { run, elapsed } = this, x = this.boatX;
    this.drawRiver();
    const shake = run.shaking ? Math.sin(elapsed / 38) * 5 : 0, y = this.laneY(run.y) + Math.sin(elapsed / 520) * 3 + shake;
    const sheet = ISLAND_SHEETS.eastBankRow, resting = run.quiet || run.arrived;
    const frame = sheet.frames[resting ? 0 : Math.floor(Math.max(0, elapsed) * sheet.fps / 1000) % sheet.frames.length]!.name;
    const tilt = shake * 0.004;
    for (const image of [this.boat, this.rail]) image.setPosition(x, y).setRotation(tilt).setFrame(frame, false, false);
    const scale = BOAT.width / BOAT.art.w;
    this.linea.setFrame(run.shaking ? 'cart-seat-brace' : 'cart-seat', false, false)
      .setPosition(x + (SEAT.x - 0.5) * BOAT.art.w * scale, y + (SEAT.y - BOAT.foot) * BOAT.art.h * scale);
    this.drawFront(x, y);
    this.drawBar();
    for (let i = this.words.length - 1; i >= 0; i--) {
      const word = this.words[i]!;
      word.text.setPosition(x + word.dx, y + word.dy).setVisible(elapsed >= word.from);
      if (elapsed < word.to) continue;
      word.text.destroy();
      this.words.splice(i, 1);
    }
  }

  /** 강물, 물결, 양쪽 기슭, 떠내려오는 것 */
  private drawRiver(): void {
    const { run, width } = this, g = this.water.clear();
    g.fillStyle(0x4e8590, 1).fillRect(0, 0, width, HEIGHT);
    g.fillStyle(0x5c97a0, 1).fillRect(0, LANE.y - 90, width, 200);
    g.fillStyle(0x6aa6ad, 0.55).fillRect(0, LANE.y - 20, width, 90);
    for (let i = 0; i < WAVES; i++) {
      const speed = 0.7 + (i % 4) * 0.14, wx = width + 80 - ((run.at * speed + i * 173 + Math.max(0, this.elapsed) * 0.012) % (width + 160));
      const wy = BANK + 36 + (i * 97) % (HEIGHT - BANK * 2 - 60), length = 34 + (i * 29) % 58;
      g.fillStyle(0xd6eef0, run.quiet ? 0.14 : 0.26).fillEllipse(wx, wy, length, 3.5);
    }
    for (const top of [true, false]) this.drawBank(g, top);
    for (const drift of run.drifts) {
      if (drift.gone) continue;
      const { ahead, y } = run.place(drift);
      if (ahead > CROSSING.view) continue;
      this.drawDrift(g, drift, this.boatX + ahead, this.laneY(y));
    }
    if (this.arrivedAt !== undefined || run.progress > 0.93) {
      // 건너편 기슭이 다가온다.
      const near = this.boatX + 210 + (1 - run.progress) * CROSSING.length;
      g.fillStyle(0xb9a678, 1).fillRect(near, 0, width - near + 10, HEIGHT);
      g.fillStyle(0x7f9a5c, 1).fillRect(near + 70, 0, width - near, HEIGHT);
    }
  }

  private drawBank(g: Phaser.GameObjects.Graphics, top: boolean): void {
    const { width, run } = this, edge = top ? BANK : HEIGHT - BANK + 26;
    g.fillStyle(0x6f8a50, 1).fillRect(0, top ? 0 : edge, width, top ? BANK : HEIGHT - edge);
    g.fillStyle(0x3f6a70, 0.6).fillRect(0, top ? edge : edge - 8, width, 8);
    for (let i = 0; i < 16; i++) {
      const x = width + 60 - ((run.at * (top ? 0.45 : 1.15) + i * 109) % (width + 120)), size = 13 + (i * 7) % 12;
      g.fillStyle(i % 3 ? 0x86a062 : 0xa3a363, 1).fillEllipse(x, edge + (top ? -4 : 6), size * 3, size);
    }
  }

  private drawDrift(g: Phaser.GameObjects.Graphics, drift: Drift, x: number, y: number): void {
    const look = DRIFT_LOOK[drift.kind], half = look.width / 2, bob = Math.sin(this.elapsed / 340 + drift.at) * 3;
    const near = drift === this.run.reachable;
    if (near) g.lineStyle(3, 0xffe9a8, 0.9).strokeEllipse(x, y + bob, look.width + 34, 58);
    g.fillStyle(0x2c545c, 0.4).fillEllipse(x, y + 12, look.width + 16, 22);
    if (drift.kind === 'reeds') {
      for (let i = 0; i < 9; i++) g.lineStyle(5, i % 2 ? look.color : look.dark, 1).lineBetween(x - half + i * 11, y + bob + 8 - (i % 3) * 5, x - half + 28 + i * 9, y + bob - 12 + (i % 4) * 6);
      return;
    }
    g.fillStyle(look.dark, 1).fillRoundedRect(x - half, y - 11 + bob, look.width, 27, 12);
    g.fillStyle(look.color, 1).fillRoundedRect(x - half, y - 14 + bob, look.width, 21, 10);
    g.fillStyle(0xd8b98a, 1).fillEllipse(x - half + 8, y - 3 + bob, 14, 21);
    g.lineStyle(2, look.dark, 0.7).lineBetween(x - half + 26, y - 6 + bob, x + half - 18, y - 4 + bob);
    if (drift.kind === 'branch') {
      g.lineStyle(7, look.color, 1).lineBetween(x - 6, y - 8 + bob, x + 20, y - 40 + bob).lineBetween(x + 24, y - 2 + bob, x + 52, y + 26 + bob);
      g.fillStyle(0x7f9a5c, 1).fillEllipse(x + 24, y - 42 + bob, 24, 14);
    }
  }

  /** 물보라, 장대, 종소리 고리 */
  private drawFront(x: number, y: number): void {
    const { run, elapsed } = this, g = this.front.clear();
    const bow = x + BOAT.width * 0.43;
    if (!run.quiet && !run.arrived) g.fillStyle(0xe6f6f6, 0.55).fillEllipse(bow + 8, y + 6, 44, 9).fillEllipse(bow - 60, y + 18, 90, 7);
    if (run.shaking) for (let i = 0; i < 7; i++) g.fillStyle(0xffffff, 0.75).fillCircle(bow + Math.cos(i * 1.1) * 44, y - 14 - Math.abs(Math.sin(elapsed / 90 + i)) * 42, 5);
    if (elapsed < this.poleUntil) {
      const spot = this.poleTo && run.place(this.poleTo), hand = { x: x + BOAT.width * 0.24, y: y - 74 };
      const tip = spot ? { x: x + spot.ahead - 30, y: this.laneY(spot.y) } : { x: hand.x + 190, y: y + 10 };
      g.lineStyle(9, 0x3a2a1a, 1).lineBetween(hand.x - 40, hand.y - 18, tip.x, tip.y).lineStyle(5, 0xc79a5e, 1).lineBetween(hand.x - 40, hand.y - 18, tip.x, tip.y);
    }
    if (this.bellAt === undefined) return;
    const age = elapsed - this.bellAt;
    for (let i = 0; i < 3; i++) {
      const t = ((age - i * 1300) % 3900) / 3900;
      if (!run.quiet || age < i * 1300) continue;
      g.lineStyle(3, 0xffedb8, 0.55 * (1 - t)).strokeEllipse(this.width * 0.62, BANK + 60, 120 + t * 900, 40 + t * 330);
    }
  }

  private drawBar(): void {
    const { run } = this, b = this.bar.clear();
    b.fillStyle(0x24414a, 1).fillRoundedRect(-230, 48, 460, 14, 7).fillStyle(0x9fd8d2, 1).fillRoundedRect(-230, 48, Math.max(14, 460 * run.progress), 14, 7);
    const status = run.arrived ? '동쪽 강변에 닿았다!' : run.shaking ? '쿵! 배가 흔들린다' : run.quiet ? '강 한가운데 · 종소리가 들린다' : run.reachable ? '지금! 장대로 밀 수 있다' : `부딪힌 횟수 ${run.bumps}`;
    if (this.status.text !== status) this.status.setText(status);
  }

  private say(line: string, dx: number, dy: number, delayMs = 0, untilMs = 1300): void {
    const text = this.host.scene.add.text(0, 0, line, {
      fontFamily: FONT, fontSize: '19px', color: '#24343a', backgroundColor: '#f4fbf6', padding: { x: 12, y: 8 },
    }).setResolution(2).setOrigin(0.5, 1).setScrollFactor(0).setDepth(UI_DEPTH - 1).setVisible(false);
    this.words.push({ text, dx, dy, from: this.elapsed + delayMs, to: this.elapsed + untilMs });
  }

  private clearWords(): void {
    for (const { text } of this.words.splice(0)) text.destroy();
  }

  private report(bumps: number | undefined): void {
    if (this.reported) return;
    this.reported = true;
    this.host.end(bumps);
  }
}
