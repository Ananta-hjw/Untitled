import Phaser from 'phaser';
import { DEPTH_UI, VIEW_HEIGHT } from '../config';
import { attackLanePolygon, comboReach, guardFanPolygon, spinCleavePolygon, type Point } from '../combat/attackRange';
import type { Facing } from '../entities/heroFrames';
import type { RangeHint } from '../story/tutorial';
import { GUIDE_MIN_SHOW_MS } from './GuideCard';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const FACINGS: Facing[] = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
/** 막기 부채꼴을 그릴 반지름 (지면 거리). 막기에는 거리 제한이 없으므로 보기 좋은 크기로만 그린다. */
const GUARD_RADIUS = 230;
const ATTACK_COLOR = 0xffc94a;
/** 범위 안쪽 채움: 흙길(황갈색)과 풀밭 어디서나 밝게 떠 보이도록 흰빛으로 칠한다 */
const ATTACK_FILL = 0xfffbea;
const GUARD_COLOR = 0x8fe3ff;
const BLIND_COLOR = 0xff5a48;
const OUTLINE = 0x2a1a08;
/** 공격 범위 보기에서 한 방향을 보여 주는 시간 (실제 ms) */
const ROTATE_MS = 900;

/**
 * 전투 가이드의 범위 보기(story/tutorial.ts RANGE_HINTS, combat/attackRange.ts).
 *  - 보기(open): 게임이 멈춘 채 주인공 발밑에 공격 범위(1·2타 띠와 3타 회전 베기)나 막기 부채꼴을 밝게 그리고, 아래에 설명을 띄운다.
 *    창이 뜬 뒤 GUIDE_MIN_SHOW_MS가 지나 화면을 새로 눌러야만(키보드는 Enter·E) 닫힌다.
 *  - 연습(practice): 그 수련을 하는 동안 같은 범위를 땅 위에 옅게 그려 둔다.
 */
export class RangeGuide {
  private readonly scene: Phaser.Scene;
  /** 땅 위 (월드 좌표, 사람보다 아래) */
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly blocker: Phaser.GameObjects.Zone;
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly body: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private onClose?: () => void;
  private openedAt = 0;
  private armed = false;
  private width = 0;
  private shape?: RangeHint['shape'];
  private at = { x: 0, y: 0 };
  private facing: Facing = 'right';
  /** 보기를 열 때 바라보던 방향 */
  private lookFacing: Facing = 'right';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ground = scene.add.graphics().setDepth(-42);
    this.blocker = scene.add.zone(0, 0, 10, VIEW_HEIGHT).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI + 60).setInteractive();
    this.blocker.on('pointerdown', () => { this.armed = this.ready(); });
    this.blocker.on('pointerup', () => { if (this.armed) this.close(); this.armed = false; });
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 61);
    this.title = this.label(28, '#f7ebd0');
    this.body = this.label(21, '#e3ece5').setLineSpacing(8).setStyle({ fontStyle: 'normal' });
    this.hint = this.label(21, '#dfc18a').setOrigin(0.5, 0);
    this.hide();
  }

  get isOpen(): boolean { return this.onClose !== undefined; }

  open(hint: RangeHint, x: number, y: number, facing: Facing, onClose: () => void): void {
    this.onClose = onClose;
    this.shape = hint.shape;
    this.at = { x, y };
    this.facing = facing;
    this.lookFacing = facing;
    this.openedAt = this.scene.time.now;
    this.armed = false;
    this.title.setText(hint.title);
    this.body.setText(hint.lines.map((l) => `• ${l}`).join('\n'));
    this.hint.setText('화면을 누르면 계속합니다');
    for (const o of this.uiObjects()) o.setVisible(true);
    this.hint.setVisible(false);
    this.layout(this.width || this.scene.scale.gameSize.width);
    this.draw(1, 0);
  }

  /** 키보드(Enter·E)로 닫을 때: 막 뜬 직후가 아니면 닫는다 */
  confirm(): void {
    if (this.ready()) this.close();
  }

  close(): void {
    const callback = this.onClose;
    if (!callback) return;
    this.hide();
    callback();
  }

  /** 보기 창이 열린 동안 매 프레임: 범위가 천천히 숨 쉬고, 넘길 수 있게 되면 안내를 깜박인다. realMs: 실제 시간 */
  update(realMs: number): void {
    if (!this.isOpen) return;
    const pulse = 0.5 + 0.5 * Math.sin(realMs / 300);
    // 공격 범위는 바라보는 방향부터 여덟 방향을 하나씩 돌아가며 보여 준다(겹쳐 그리면 알아보기 어렵다).
    if (this.shape === 'attack') {
      const start = FACINGS.indexOf(this.lookFacing);
      this.facing = FACINGS[(start + Math.floor((realMs - this.openedAt) / ROTATE_MS)) % FACINGS.length];
    }
    this.draw(1, pulse);
    this.hint.setVisible(this.ready()).setAlpha(0.55 + 0.45 * pulse);
  }

  /** 연습하는 동안 땅 위에 옅게 그린다. shape가 없으면 지운다. strength: 막 누른 순간 밝아지는 정도(0~1) */
  practice(shape: RangeHint['shape'] | undefined, x: number, y: number, facing: Facing, strength: number): void {
    if (this.isOpen) return;
    if (!shape) {
      if (this.shape !== undefined) { this.ground.clear(); this.shape = undefined; }
      return;
    }
    this.shape = shape;
    this.at = { x, y };
    this.facing = facing;
    this.draw(0.38 + 0.5 * strength, 0, false);
  }

  layout(width: number): void {
    this.width = width;
    this.blocker.setSize(width, VIEW_HEIGHT);
    this.blocker.input?.hitArea.setSize(width, VIEW_HEIGHT);
    // 주인공은 화면 가운데보다 조금 아래에 서고 처음에는 아래(앞)를 보므로, 설명은 맨 위에 둔다 (범위 그림을 가리지 않게).
    const w = Math.min(980, width - 60), left = (width - w) / 2;
    this.body.setWordWrapWidth(w - 64);
    const height = 70 + this.body.height + 46;
    const top = 12;
    this.panel.clear().fillStyle(0x10271f, 0.94).fillRoundedRect(left, top, w, height, 16)
      .lineStyle(2, 0xdfc18a, 0.9).strokeRoundedRect(left, top, w, height, 16);
    this.title.setPosition(left + 30, top + 16);
    this.body.setPosition(left + 32, top + 62);
    this.hint.setPosition(left + w / 2, top + height - 36);
  }

  private draw(strength: number, pulse: number, all = true): void {
    const g = this.ground.clear();
    const { x, y } = this.at;
    if (this.shape === 'attack') {
      this.lane(g, x, y, this.facing, strength * (0.85 + 0.15 * pulse));
    } else if (this.shape === 'parry') {
      if (all) {
        // 막지 못하는 쪽(옆과 등 뒤)을 붉게 깐 뒤, 막는 쪽 부채꼴을 밝게 덮는다.
        const around = guardFanPolygon(this.facing, GUARD_RADIUS, 360).slice(1);
        g.fillStyle(BLIND_COLOR, 0.3 * strength);
        this.fill(g, x, y, around);
        g.lineStyle(2, BLIND_COLOR, 0.8 * strength);
        this.stroke(g, x, y, around);
      }
      const fan = guardFanPolygon(this.facing, GUARD_RADIUS);
      g.fillStyle(GUARD_COLOR, (0.4 + 0.12 * pulse) * strength);
      this.fill(g, x, y, fan);
      g.lineStyle(6, OUTLINE, 0.35 * strength);
      this.stroke(g, x, y, fan);
      g.lineStyle(3, GUARD_COLOR, strength);
      this.stroke(g, x, y, fan);
    }
  }

  private lane(g: Phaser.GameObjects.Graphics, x: number, y: number, facing: Facing, alpha: number): void {
    // 옅은 둥근 범위: 3타 회전 베기, 진한 띠: 1·2타
    const outer = spinCleavePolygon(facing);
    g.fillStyle(ATTACK_FILL, 0.26 * alpha);
    this.fill(g, x, y, outer);
    g.lineStyle(5, OUTLINE, 0.3 * alpha);
    this.stroke(g, x, y, outer);
    g.lineStyle(2, ATTACK_COLOR, 0.7 * alpha);
    this.stroke(g, x, y, outer);
    const inner = attackLanePolygon(facing, 0, comboReach(facing));
    g.fillStyle(ATTACK_FILL, 0.55 * alpha);
    this.fill(g, x, y, inner);
    g.lineStyle(6, OUTLINE, 0.35 * alpha);
    this.stroke(g, x, y, inner);
    g.lineStyle(3, ATTACK_COLOR, alpha);
    this.stroke(g, x, y, inner);
  }

  private fill(g: Phaser.GameObjects.Graphics, x: number, y: number, points: Point[]): void {
    g.fillPoints(points.map((p) => new Phaser.Math.Vector2(x + p.x, y + p.y)), true);
  }

  private stroke(g: Phaser.GameObjects.Graphics, x: number, y: number, points: Point[]): void {
    g.strokePoints(points.map((p) => new Phaser.Math.Vector2(x + p.x, y + p.y)), true);
  }

  private ready(): boolean {
    return this.isOpen && this.scene.time.now - this.openedAt >= GUIDE_MIN_SHOW_MS;
  }

  private uiObjects(): Phaser.GameObjects.Components.Visible[] {
    return [this.blocker, this.panel, this.title, this.body, this.hint];
  }

  private hide(): void {
    this.onClose = undefined;
    this.ground.clear();
    this.shape = undefined;
    for (const o of this.uiObjects()) o.setVisible(false);
  }

  private label(size: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold' })
      .setScrollFactor(0).setDepth(DEPTH_UI + 62).setResolution(2);
  }
}

