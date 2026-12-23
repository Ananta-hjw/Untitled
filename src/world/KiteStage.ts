import Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import { menuButton, placeMenuButton } from '../ui/menuSkin';
import kiteUrl from '../assets/chapter2/ux/kite.webp?url';
import type { Npc } from '../entities/Npc';
import type { MiniGame, MiniGameInput } from './MiniGame';
import { KITE, gustComing, startKite, stepKite, windAt, type KiteState, type Wind } from '../story/kiteFlight';

const WIND_TEXT: Record<Wind, string> = { calm: '바람 · 잔잔함', breeze: '바람 · 산들바람', gust: '바람 · 돌풍!' };
const WIND_COLOR: Record<Wind, string> = { calm: '#c9d3da', breeze: '#bfe8c8', gust: '#ffe08a' };
/** 시작하고 나서 누름을 받기 전 (대화를 닫은 손가락이 바로 줄을 당기지 않게) */
const READY_MS = 1200;
/** 끝난 뒤 결과 글을 보여 주는 시간 */
const RESULT_MS = 1800;
const UI_DEPTH = DEPTH_UI + 12;
const KITE_TEXTURE = 'finn-flight-kite';

export function preloadKiteStage(scene: Phaser.Scene): void {
  if (!scene.textures.exists(KITE_TEXTURE)) scene.load.image(KITE_TEXTURE, kiteUrl);
}

/**
 * 서브 9 "다시 나는 연"의 연 날리기 장면 (규칙은 story/kiteFlight.ts).
 * 윗선착장 끝의 핀 손에서 강 위 하늘로 줄이 이어지고, 연은 높이에 따라 오른다.
 * 화면 위쪽에 바람·줄 팽팽함·높이와 남은 시간을 보여 준다. 시계는 장면이 직접 받은 걸음(ms)으로 간다.
 */
export class KiteStage implements MiniGame {
  private state: KiteState = startKite();
  private elapsed = 0;
  private endedAt?: number;
  private readonly world: Phaser.GameObjects.Graphics;
  private readonly kiteArt: Phaser.GameObjects.Image;
  private readonly pullButton: Phaser.GameObjects.Text;
  private readonly quitButton: Phaser.GameObjects.Text;
  private readonly ui: Phaser.GameObjects.Container;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly windText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly banner: Phaser.GameObjects.Text;
  private pose = '';
  private pullPointer?: number;
  private closed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly finn: Npc,
    private readonly onEnd: (result: 'success' | 'timeout' | 'cancel') => void) {
    this.world = scene.add.graphics().setDepth(5000).setName('kite-flight');
    this.kiteArt = scene.add.image(0, 0, KITE_TEXTURE).setDepth(5001).setName('finn-flight-kite');
    const { width } = scene.scale.gameSize;
    const panel = scene.add.graphics();
    panel.fillStyle(0x10141c, 0.72).fillRoundedRect(-250, 0, 500, 118, 14);
    panel.lineStyle(2, 0xe8c98a, 0.7).strokeRoundedRect(-250, 0, 500, 118, 14);
    const title = scene.add.text(0, 10, '다시 나는 연', { fontFamily: 'system-ui, sans-serif', fontSize: '20px', fontStyle: 'bold', color: '#f6e7c4' }).setOrigin(0.5, 0);
    this.windText = scene.add.text(-232, 42, '', { fontFamily: 'system-ui, sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#ffffff' });
    this.timeText = scene.add.text(232, 42, '', { fontFamily: 'system-ui, sans-serif', fontSize: '17px', color: '#f6e7c4' }).setOrigin(1, 0);
    const tensionLabel = scene.add.text(-232, 72, '줄', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#f6e7c4' });
    const heightLabel = scene.add.text(-232, 94, '높이', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#f6e7c4' });
    this.bars = scene.add.graphics();
    // 안내 글은 연과 겹치지 않게 화면 아래쪽(전투 버튼은 숨어 있다)에 둔다.
    this.hint = scene.add.text(0, 552, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '17px', color: '#ffffff', stroke: '#10141c', strokeThickness: 5, align: 'center',
    }).setOrigin(0.5, 0);
    this.banner = scene.add.text(0, 230, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '30px', fontStyle: 'bold', color: '#ffe9a8', stroke: '#2a1a08', strokeThickness: 7,
    }).setOrigin(0.5).setVisible(false);
    this.ui = scene.add.container(width / 2, 14, [panel, title, this.windText, this.timeText, tensionLabel, heightLabel, this.bars, this.hint, this.banner])
      .setScrollFactor(0).setDepth(UI_DEPTH).setName('kite-flight-ui');
    const buttons = scene.add.graphics().setScrollFactor(0).setDepth(UI_DEPTH + 1);
    this.pullButton = menuButton(scene, UI_DEPTH + 2, '줄 당기기', () => undefined);
    this.quitButton = menuButton(scene, UI_DEPTH + 2, '그만두기', () => this.cancel());
    this.ui.add([buttons, this.pullButton, this.quitButton]);
    placeMenuButton(buttons, this.pullButton, -88, 645, 154, 54, 'primary');
    placeMenuButton(buttons, this.quitButton, 88, 645, 146, 54);
    this.pullButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.state.result && this.elapsed >= READY_MS) this.pullPointer = pointer.id;
    });
    scene.input.on('pointerup', this.release, this);
    scene.input.on('pointerupoutside', this.release, this);
    this.setPose('kite-feed');
    // 핀과 강 위 하늘이 함께 보이게 카메라를 옮긴다(끝나면 장면이 다시 시온을 따라가게 한다).
    const cam = scene.cameras.main;
    cam.stopFollow();
    cam.pan(finn.x + 230, finn.y - 210, 700, 'Sine.easeInOut');
  }

  get result(): KiteState['result'] { return this.state.result; }
  /** 지금의 연 상태와 바람 (브라우저 확인용) */
  get kite(): KiteState { return this.state; }

  /** 화면 크기가 바뀌면 판을 가운데로 */
  layout(width: number): void {
    this.ui.setX(width / 2);
  }

  /** stepMs만큼 흐른다. 끝나고 결과를 보여 준 뒤 onEnd를 부르면 true */
  update(stepMs: number, input: MiniGameInput): boolean {
    const pulling = input.held || this.pullPointer !== undefined;
    this.elapsed += stepMs;
    const ready = this.elapsed >= READY_MS;
    if (ready && !this.state.result) this.state = stepKite(this.state, stepMs, pulling);
    const s = this.state;
    if (s.result && this.endedAt === undefined) {
      this.endedAt = this.elapsed;
      this.banner.setText(s.result === 'success' ? '연이 높이 떠올랐다!' : '바람이 잦아들었다…').setVisible(true);
      this.clearPull();
      this.pullButton.disableInteractive();
      this.quitButton.disableInteractive();
      this.setPose(s.result === 'success' ? 'kite-hold' : 'kite-ready');
    } else if (!s.result) {
      this.setPose(!ready ? 'kite-feed' : pulling ? 'kite-pull' : s.height > 0.75 ? 'kite-hold' : 'kite-feed');
    }
    this.draw(pulling && ready && !s.result);
    if (this.endedAt !== undefined && this.elapsed - this.endedAt >= RESULT_MS) {
      this.closed = true;
      this.onEnd(s.result!);
      return true;
    }
    return false;
  }

  private setPose(name: string): void {
    if (name === this.pose) return;
    this.pose = name;
    this.finn.setStoryAction(name);
  }

  private draw(pulling: boolean): void {
    const s = this.state, t = s.t;
    const wind = windAt(t).wind;
    // 높이 막대·팽팽함·남은 시간
    const b = this.bars.clear();
    const x0 = -180, w = 412;
    b.fillStyle(0x2a3038, 1).fillRoundedRect(x0, 74, w, 14, 7).fillRoundedRect(x0, 96, w, 14, 7);
    const tensionColor = s.tension > 0.8 ? 0xff6a50 : s.tension > 0.55 ? 0xffc04a : 0x8fd18a;
    b.fillStyle(tensionColor, 1).fillRoundedRect(x0, 74, Math.max(14, w * s.tension), 14, 7);
    b.fillStyle(0xf0a84a, 1).fillRoundedRect(x0, 96, Math.max(14, w * s.height), 14, 7);
    b.lineStyle(2, 0xffffff, 0.8).lineBetween(x0 + w - 1, 92, x0 + w - 1, 114);
    const warn = gustComing(t);
    const nextWindText = warn ? '바람 · 돌풍이 온다!' : WIND_TEXT[wind];
    const nextWindColor = warn ? '#ffcf6a' : WIND_COLOR[wind];
    if (this.windText.style.color !== nextWindColor) this.windText.setColor(nextWindColor);
    if (this.windText.text !== nextWindText) this.windText.setText(nextWindText);
    const nextTime = `${Math.max(0, Math.ceil((KITE.durationMs - t) / 1000))}초`;
    if (this.timeText.text !== nextTime) this.timeText.setText(nextTime);
    const nextHint = s.result ? '' : this.elapsed < READY_MS ? '핀: “형, 얼레 같이 잡아! 바람 기다려…”'
      : '바람이 불 때 줄 당기기를 누르고, 줄이 빨개지면 놓으세요.';
    if (this.hint.text !== nextHint) this.hint.setText(nextHint);
    const nextPull = pulling ? '줄 당기는 중' : '줄 당기기';
    if (this.pullButton.text !== nextPull) this.pullButton.setText(nextPull);

    // 강 위 하늘의 연: 핀의 손에서 오른쪽 위로, 높이에 따라 멀고 높이 뜬다.
    const g = this.world.clear();
    const hand = { x: this.finn.x + 18, y: this.finn.y - 75 };
    const h = s.height;
    const dipping = s.dipAt !== undefined && t - s.dipAt < 500;
    const sway = Math.sin(t / 260) * (8 + 10 * KITE.strength[wind]) + (dipping ? Math.sin(t / 40) * 14 : 0);
    const kite = { x: hand.x + 150 + 260 * h + sway, y: hand.y - 72 - 242 * h + Math.cos(t / 330) * 6 };
    // 바람결: 돌풍과 그 직전에는 강 위로 흰 바람 줄이 흐른다.
    const gusty = wind === 'gust' || warn;
    const streaks = wind === 'calm' && !warn ? 0 : gusty ? 7 : 3;
    for (let i = 0; i < streaks; i++) {
      const phase = ((t / (gusty ? 3 : 6)) + i * 137) % 520;
      const sx = hand.x - 40 + phase, sy = kite.y + 40 + (i * 53) % 260 - 120;
      g.lineStyle(2, 0xffffff, (gusty ? 0.5 : 0.28) * Math.sin((phase / 520) * Math.PI)).lineBetween(sx, sy, sx + (gusty ? 70 : 40), sy - 4);
    }
    // 줄: 팽팽할수록 곧고, 풀려 있으면 늘어진다. 너무 팽팽하면 붉어진다.
    const sag = (1 - s.tension) * 70;
    const mid = { x: (hand.x + kite.x) / 2, y: (hand.y + kite.y) / 2 + sag };
    g.lineStyle(2, s.tension > 0.8 ? 0xff7a60 : 0xf3ecdc, 0.9);
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(hand.x, hand.y), new Phaser.Math.Vector2(mid.x, mid.y),
      new Phaser.Math.Vector2(kite.x, kite.y + 16));
    g.strokePoints(curve.getPoints(16));
    // 빨간 마름모 연과 꼬리
    const size = 26 - 6 * h;
    const tilt = (dipping ? 0.6 : 0.15) * Math.sin(t / 120) + (pulling ? -0.12 : 0.05);
    const rot = (dx: number, dy: number) => ({ x: kite.x + dx * Math.cos(tilt) - dy * Math.sin(tilt), y: kite.y + dx * Math.sin(tilt) + dy * Math.cos(tilt) });
    const bottom = rot(0, size);
    const scale = size * 2 / this.kiteArt.height;
    this.kiteArt.setPosition(kite.x, kite.y).setRotation(tilt).setScale(scale);
    let tail = bottom;
    for (let i = 1; i <= 5; i++) {
      const next = { x: bottom.x - i * 9 - 4 * Math.sin(t / 150 + i), y: bottom.y + i * 13 + 5 * Math.sin(t / 110 + i * 1.3) };
      g.lineStyle(2, 0xf4d9a0, 0.9).lineBetween(tail.x, tail.y, next.x, next.y);
      g.fillStyle(i % 2 ? 0xffd24a : 0xd8342c, 1).fillTriangle(next.x - 5, next.y - 3, next.x + 5, next.y - 3, next.x, next.y + 5);
      tail = next;
    }
  }

  clearPull(): void { this.pullPointer = undefined; }

  cancel(): void {
    if (this.closed || this.state.result) return;
    this.closed = true;
    this.onEnd('cancel');
  }

  private release(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.pullPointer) this.clearPull();
  }

  destroy(): void {
    this.scene.input.off('pointerup', this.release, this);
    this.scene.input.off('pointerupoutside', this.release, this);
    this.kiteArt.destroy();
    this.world.destroy();
    this.ui.destroy();
  }
}
