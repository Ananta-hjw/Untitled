import Phaser from 'phaser';
import { DEPTH_UI } from '../../config';
import type { Character } from '../../entities/Character';
import type { Npc } from '../../entities/Npc';
import { FESTIVAL_GAMES, FESTIVAL_PLACES, MEDAL_NAME, medalFor, type FestivalGameId } from '../../story/festivalGames';
import { menuButton, placeMenuButton } from '../../ui/menuSkin';
import type { MiniGame, MiniGameInput } from '../MiniGame';

/** 놀이 화면이 장면에서 빌리는 것 */
export interface FestivalGameHost {
  readonly scene: Phaser.Scene;
  readonly hero: Character;
  readonly npc: Npc;
  readonly best: number | undefined;
  walkable(x: number, y: number): boolean;
  /** 시온을 (x, y) 방향으로 걷게 하고 그림도 넘긴다 */
  walkHero(move: { readonly x: number; readonly y: number }, speed: number, stepMs: number): void;
  /** 사람 한 명의 걸음을 넘긴다 */
  walkNpc(npc: Npc, stepMs: number): void;
  sound(cue: 'swing' | 'hit' | 'perfect' | 'clang' | 'bell' | 'catch'): void;
  /** 끝났다. 도중에 그만두면 undefined */
  end(result: { readonly score: number; readonly won: boolean } | undefined): void;
}

/** 시작 전에 준비하는 시간 (선택 창을 닫은 손가락이 첫 동작이 되지 않게) */
const READY_MS = 1300;
const RESULT_MS = 1700;
const UI_DEPTH = DEPTH_UI + 12;
const FONT = 'system-ui, sans-serif';

/**
 * 축제 놀이 셋이 함께 쓰는 틀: 준비 → 놀이 → 결과, 점수판과 남은 시간, 등급 눈금, 그만두기, 누르기 받기.
 * 놀이마다 다른 것은 begin/play/draw와 점수뿐이다. 규칙은 story/의 순수 모듈에 있다.
 */
export abstract class FestivalGameStage implements MiniGame {
  readonly walks: boolean = false;
  protected readonly scene: Phaser.Scene;
  /** 놀이를 시작한 뒤의 시간. 준비하는 동안에는 0 이하 */
  protected elapsed = -READY_MS;
  private endedAt?: number;
  private reported = false;
  private queued = false;
  private readonly ui: Phaser.GameObjects.Container;
  private readonly scoreText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly banner: Phaser.GameObjects.Text;
  private readonly quitButton: Phaser.GameObjects.Text;
  private readonly owned: Phaser.GameObjects.GameObject[] = [];
  private readonly shouts: { text: Phaser.GameObjects.Text; bornAt: number }[] = [];
  private clock = 0;

  constructor(protected readonly host: FestivalGameHost, private readonly id: FestivalGameId, hint: string) {
    const scene = this.scene = host.scene;
    const text = (x: number, y: number, size: number, color: string, bold = false) => scene.add.text(x, y, '', {
      fontFamily: FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : 'normal', color,
    }).setResolution(2);
    const panel = scene.add.graphics();
    panel.fillStyle(0x1a1410, 0.78).fillRoundedRect(-250, 0, 500, 104, 14);
    panel.lineStyle(2, 0xe8c98a, 0.7).strokeRoundedRect(-250, 0, 500, 104, 14);
    const title = text(0, 9, 20, '#f6e7c4', true).setOrigin(0.5, 0).setText(FESTIVAL_GAMES[id].title);
    this.scoreText = text(-232, 38, 20, '#ffe9a8', true);
    this.timeText = text(232, 40, 18, '#f6e7c4').setOrigin(1, 0);
    this.bar = scene.add.graphics();
    this.hint = text(0, 588, 18, '#ffffff').setOrigin(0.5, 0).setStroke('#1a1410', 5).setAlign('center').setText(hint);
    this.banner = text(0, 236, 34, '#ffe9a8', true).setOrigin(0.5).setStroke('#2a1a08', 8).setAlign('center').setText('준비…');
    const buttons = scene.add.graphics();
    this.quitButton = menuButton(scene, UI_DEPTH + 2, '그만두기', () => this.cancel(), 19);
    placeMenuButton(buttons, this.quitButton, 0, 650, 146, 50);
    this.ui = scene.add.container(scene.scale.gameSize.width / 2, 14,
      [panel, title, this.scoreText, this.timeText, this.bar, this.hint, this.banner, buttons, this.quitButton])
      .setScrollFactor(0).setDepth(UI_DEPTH).setName('festival-game-ui');
    scene.input.on('pointerdown', this.onPointer, this);
    const camera = FESTIVAL_PLACES[id].camera;
    scene.cameras.main.stopFollow();
    scene.cameras.main.pan(camera.x, camera.y, 600, 'Sine.easeInOut');
  }

  protected abstract get score(): number;
  protected abstract get leftMs(): number;
  protected abstract get over(): boolean;
  /** 시아보다 많이 잡았는지처럼 등급과 따로 갈리는 승부. 없으면 이긴 것으로 본다. */
  protected get won(): boolean { return true; }
  /** 놀이 한 걸음. pressed는 화면이나 공격 키를 새로 눌렀는지 */
  protected abstract play(stepMs: number, input: MiniGameInput): void;
  /** 놀이가 막 끝났을 때 (결과를 보이기 전) */
  protected ended(): void {}
  /** 준비·놀이·결과·대화 내내 부른다. clock은 화면이 열린 뒤의 시간 */
  protected abstract draw(stepMs: number, clock: number): void;

  get playing(): boolean { return this.elapsed >= 0 && this.endedAt === undefined; }

  layout(width: number): void { this.ui.setX(width / 2); }

  update(stepMs: number, input: MiniGameInput): void {
    this.elapsed += stepMs;
    const pressed = input.pressed || this.queued;
    this.queued = false;
    if (this.playing) {
      this.banner.setVisible(false);
      this.play(stepMs, { ...input, pressed });
      if (this.over) this.finish();
    }
    this.render(stepMs);
    if (this.endedAt !== undefined && this.elapsed - this.endedAt >= RESULT_MS) this.report({ score: this.score, won: this.won });
  }

  dialogueUpdate(stepMs: number): void { this.render(stepMs); }

  /** 결과 대사를 하는 동안에는 판을 치우고 그림만 남긴다. */
  hidePanel(): void { this.ui.setVisible(false); }

  clearPull(): void { this.queued = false; }

  cancel(): void { this.report(undefined); }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onPointer, this);
    for (const object of this.owned) object.destroy();
    for (const { text } of this.shouts) text.destroy();
    this.ui.destroy();
  }

  /** 놀이가 끝나면 함께 치울 그림 */
  protected own<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.owned.push(object);
    return object;
  }

  /** 맞힌 자리 위로 짧게 떠오르는 글 */
  protected shout(x: number, y: number, text: string, color = '#ffe9a8', size = 26): void {
    const label = this.scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#2a1a08', strokeThickness: 6 })
      .setOrigin(0.5).setDepth(UI_DEPTH - 1);
    this.shouts.push({ text: label, bornAt: this.clock });
  }

  private onPointer(_pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    // 그만두기 같은 버튼 위에서 누른 것은 놀이의 손이 아니다.
    if (this.playing && over.length === 0) this.queued = true;
  }

  private finish(): void {
    this.endedAt = this.elapsed;
    this.ended();
    this.quitButton.disableInteractive();
    const { title, unit } = FESTIVAL_GAMES[this.id];
    this.banner.setText(`${title} 끝!\n${this.score}${unit} · ${MEDAL_NAME[medalFor(this.id, this.score)]}`).setVisible(true);
    this.host.sound('bell');
  }

  private report(result: { score: number; won: boolean } | undefined): void {
    if (this.reported) return;
    this.reported = true;
    this.host.end(result);
  }

  private render(stepMs: number): void {
    this.clock += stepMs;
    this.draw(stepMs, this.clock);
    for (let i = this.shouts.length - 1; i >= 0; i--) {
      const { text, bornAt } = this.shouts[i]!, age = (this.clock - bornAt) / 900;
      text.setAlpha(Math.min(1, 2.4 * (1 - age))).setY(text.y - stepMs * 0.045);
      if (age < 1) continue;
      text.destroy();
      this.shouts.splice(i, 1);
    }
    const { unit, grades } = FESTIVAL_GAMES[this.id];
    const best = this.host.best === undefined ? '' : `  (최고 ${this.host.best})`;
    setText(this.scoreText, `${this.scoreLabel ?? `${this.score}${unit}`}${best}`);
    setText(this.timeText, `${Math.ceil(this.leftMs / 1000)}초${this.sideNote ? ` · ${this.sideNote}` : ''}`);
    const full = grades[2] * 1.1, x0 = -232, w = 464;
    const b = this.bar.clear().fillStyle(0x3a2f26, 1).fillRoundedRect(x0, 74, w, 14, 7);
    b.fillStyle(0xf0b04a, 1).fillRoundedRect(x0, 74, Math.max(14, w * Math.min(1, this.score / full)), 14, 7);
    // 동·은·금 눈금
    grades.forEach((need, i) => b.fillStyle([0xc08050, 0xd6dfe6, 0xffe066][i]!, 1).fillRect(x0 + w * need / full - 2, 70, 4, 22));
  }

  /** 점수 칸의 글을 바꿀 때 (시아와 겨루는 반딧불이) */
  protected get scoreLabel(): string | undefined { return undefined; }
  /** 남은 시간 옆에 덧붙이는 글 (남은 콩주머니) */
  protected get sideNote(): string | undefined { return undefined; }
}

function setText(text: Phaser.GameObjects.Text, value: string): void {
  if (text.text !== value) text.setText(value);
}
