// 9장 「강과 고개를 넘어」의 강 건너기 화면 (규칙은 story/riverCrossing.ts).
import type Phaser from 'phaser';
import lineaSeatFrames from '../assets/characters/linea/cart-seat-frames.json';
import { DEPTH_UI } from '../config';
import { BELL_WORDS } from '../story/chapterNine';
import { CROSSING, CrossingRun, type CrossingEvent, type Drift, type DriftKind } from '../story/riverCrossing';
import { menuButton, placeMenuButton } from '../ui/menuSkin';
import { ISLAND_SHEETS } from './mistIslandArt';
import type { MiniGame, MiniGameInput } from './MiniGame';
import { riverArt } from './riverCrossingArt';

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
const SPLASH_MS = 370;
const BELL_WORD_MS = 2600;

const DRIFT_WIDTH: Record<DriftKind, number> = { log: 128, branch: 112, reeds: 104 };

export class RiverCrossingStage implements MiniGame {
  readonly walks = true;
  private readonly run = new CrossingRun();
  private readonly water: Phaser.GameObjects.TileSprite;
  private readonly banks: readonly [Phaser.GameObjects.TileSprite, Phaser.GameObjects.TileSprite];
  private readonly nearBank: Phaser.GameObjects.Image;
  private readonly drifts: readonly Phaser.GameObjects.Image[];
  private readonly driftHighlight: Phaser.GameObjects.Graphics;
  private readonly wake: Phaser.GameObjects.Image;
  private readonly splash: Phaser.GameObjects.Image;
  private hit?: { at: number; drift: Drift };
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
    const tile = (name: string, y: number, height: number) => scene.add.tileSprite(0, y, this.width, height, riverArt(name))
      .setOrigin(0, 0).setScrollFactor(0).setDepth(WATER_DEPTH).setName(riverArt(name));
    const art = (name: string, depth: number) => scene.add.image(0, 0, riverArt(name)).setScrollFactor(0)
      .setDepth(depth).setName(riverArt(name)).setVisible(false);
    this.water = tile('water', 0, HEIGHT);
    this.banks = [tile('bank-north', 0, BANK + 43), tile('bank-south', HEIGHT - BANK - 22, BANK + 22)];
    this.nearBank = art('landing', WATER_DEPTH + 0.1).setOrigin(0, 0);
    this.drifts = this.run.drifts.map(drift => {
      const image = art(drift.kind, WATER_DEPTH + 0.2);
      return image.setScale(DRIFT_WIDTH[drift.kind] / image.width);
    });
    this.driftHighlight = scene.add.graphics().setScrollFactor(0).setDepth(WATER_DEPTH + 0.25);
    this.wake = art('wake', WATER_DEPTH + 0.5).setDisplaySize(210, 53);
    this.splash = art('splash-rise', WATER_DEPTH + 4.1).setOrigin(0.5, 0.87);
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
    for (const part of [this.water, ...this.banks]) part.setSize(width, part.height);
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
    for (const part of [this.water, ...this.banks, this.nearBank, ...this.drifts, this.driftHighlight,
      this.wake, this.splash, this.boat, this.linea, this.rail, this.front, this.ui]) part.destroy();
  }

  /** 왼쪽 절반은 조이스틱, 오른쪽 절반은 장대 */
  private press(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over.length === 0 && pointer.x > this.width / 2) this.tapped = true;
  }

  private react(event: CrossingEvent): void {
    const { host } = this;
    switch (event.kind) {
      case 'bump':
        this.hit = { at: this.elapsed, drift: event.drift };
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

  /** 물과 강둑은 다른 속도로 흐르고, 장애물의 좌표는 판정에 쓰는 값을 그대로 읽는다. */
  private drawRiver(): void {
    const { run } = this;
    this.water.tilePositionX = run.at * 0.67 + this.elapsed * 0.012;
    this.banks[0].tilePositionX = run.at * 0.45;
    this.banks[1].tilePositionX = run.at * 1.15;
    const near = this.boatX + 210 + (1 - run.progress) * CROSSING.length;
    this.nearBank.setPosition(near, 0).setVisible((this.arrivedAt !== undefined || run.progress > 0.93) && near < this.width);
    const highlight = this.driftHighlight.clear();
    const reachable = run.reachable;
    run.drifts.forEach((drift, index) => {
      const { ahead, y } = run.place(drift);
      const visible = !drift.gone && ahead <= CROSSING.view;
      const art = this.drifts[index]!.setVisible(visible);
      if (!visible) return;
      const x = this.boatX + ahead, py = this.laneY(y) + Math.sin(this.elapsed / 340 + drift.at) * 3;
      art.setPosition(x, py);
      if (drift === reachable) highlight.lineStyle(2.5, 0xffe9a8, 0.9).strokeEllipse(x, py, DRIFT_WIDTH[drift.kind] + 34, 58);
    });
  }

  /** 물보라, 장대, 종소리 고리 */
  private drawFront(x: number, y: number): void {
    const { run, elapsed } = this, g = this.front.clear();
    const bow = x + BOAT.width * 0.43;
    this.wake.setPosition(bow - 137, y + 10).setVisible(!run.quiet && !run.arrived)
      .setAlpha(0.65 + Math.sin(elapsed / 160) * 0.07);
    const hit = this.hit, since = hit ? elapsed - hit.at : SPLASH_MS;
    this.splash.setVisible(since < SPLASH_MS);
    if (hit && since < SPLASH_MS) {
      const point = run.place(hit.drift), progress = since / SPLASH_MS;
      this.splash.setTexture(riverArt(progress < 0.4 ? 'splash-rise' : 'splash-fall'))
        .setPosition(bow - 30, this.laneY(point.y) + 14).setDisplaySize(98 + 30 * progress, 62 + 18 * progress)
        .setAlpha(1 - progress * progress);
    }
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
