import Phaser from 'phaser';
import { DEPTH_UI } from '../config';
import type { Point } from './blade';
import { guardArrowPlacement, type GuardMark, type GuardTarget, type HoldoutDirective } from './holdout';

const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
/** 가운데 지시가 떠 있는 시간 (게임 시계 ms): 나타나기, 머물기, 사라지기 */
const DIRECTIVE_IN_MS = 220;
const DIRECTIVE_MS = 3400;
const DIRECTIVE_OUT_MS = 600;
/** 가운데 지시 제목의 높이: 버티기 막대 바로 아래, 알림 글(y 215) 위 */
const DIRECTIVE_Y = 126;
/** 화면 밖의 지킬 대상은 화면 가장자리에 화살표를 붙여 그쪽을 가리킨다 (위는 지시·미니맵·퀘스트 표, 아래는 조이스틱과 버튼을 비킨다) */
const EDGE = { left: 70, right: 70, top: 115, bottom: 150 };
/** 오른쪽 위의 미니맵과 퀘스트 표 자리 (화면 px) */
const CORNER = { width: 270, height: 260 };
/** 화살표가 오르내리는 폭과 주기 */
const BOB_PX = 9;
const BOB_MS = 230;
/** 바람이 나간 뒤 바람줄기 표시가 사라지는 시간 */
const GUST_FADE_MS = 320;
/** 머리 위 화살표 색: 보통, 위태로울 때 */
const MARK_COLOR = 0xffd866;
const ALERT_COLOR = 0xff5a4a;
/** 바람줄기 색: 막아설 줄기(사람·들보를 노린다), 막을 위치 완료(초록), 피할 줄기(시온을 노린다) */
const BLOCK_COLOR = 0xffd45a;
const BLOCK_READY_COLOR = 0x5ae6a0;
const DODGE_COLOR = 0xff5a4a;

/** 본체가 모으는 돌풍의 바람줄기 (combat/MistWeaverEffects.ts의 gustLine) */
export interface GustLine {
  from: Point;
  direction: Point;
  /** 줄기의 길이와 반폭 (px): 이 안에 서 있으면 맞거나(시온 겨냥) 막아선다(사람·들보 겨냥) */
  length: number;
  halfWidth: number;
  /** 시온이 아닌 곳을 노렸는지: 그러면 막아설 자리로 금빛, 아니면 피할 자리로 붉게 그린다 */
  aimed: boolean;
  /** 모으기 시작한 뒤 흐른 시간, 바람이 나가는 때 (ms) */
  elapsed: number;
  releaseMs: number;
  /** 시온이 지금 바람줄기 안에 서 있는지 / 구르는 중인지 */
  playerInLine?: boolean;
  playerDodging?: boolean;
}

/** 보스 머리 위에 띄우는 실시간 시전 상태 */
export interface BossCastHint {
  at: Point;
  label: string;
  progress: number;
  tone: 'block' | 'dodge' | 'mist';
}

/**
 * 종 버티기에서 "지금 무엇을 해야 하는지"를 보이게 한다 (규칙은 바꾸지 않는다).
 *  - 단계가 바뀌거나 분신이 몰려올 때 화면 가운데에 크게 띄우는 지시
 *  - 지킬 대상(종을 멘 두 사람, 에반, 들보, 매듭 기둥) 머리 위의 오르내리는 화살표와 이름
 *  - 돌풍이 모일 때 땅 위의 바람줄기: 사람·들보를 노리면 막아설 금빛 띠, 시온을 노리면 피할 붉은 띠
 * 모든 움직임은 장면의 게임 시계로 한다.
 */
export class HoldoutGuide {
  private readonly panel: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly detail: Phaser.GameObjects.Text;
  private readonly arrows: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly band: Phaser.GameObjects.Graphics;
  private readonly bandLabel: Phaser.GameObjects.Text;
  private readonly castBox: Phaser.GameObjects.Graphics;
  private readonly castLabel: Phaser.GameObjects.Text;
  private directiveAt?: number;

  constructor(private readonly scene: Phaser.Scene) {
    this.panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 14).setName('holdout-directive-panel');
    this.title = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: '#fff1c8', stroke: '#140d22', strokeThickness: 8,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH_UI + 15).setResolution(2).setName('holdout-directive-title');
    this.detail = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '21px', fontStyle: 'bold', color: '#e8dcff', stroke: '#140d22', strokeThickness: 6, align: 'center',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH_UI + 15).setResolution(2).setName('holdout-directive-detail');
    this.arrows = scene.add.graphics().setDepth(5020).setName('holdout-guard-arrows');
    this.band = scene.add.graphics().setDepth(-38).setName('holdout-gust-band');
    this.bandLabel = this.worldLabel('#fff1b0').setName('holdout-gust-label');
    this.castBox = scene.add.graphics().setDepth(5018).setName('holdout-cast-box');
    this.castLabel = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#fff3d2', stroke: '#140d22', strokeThickness: 5,
    }).setOrigin(0.5, 1).setDepth(5019).setResolution(2).setName('holdout-cast-label');
    this.hide();
  }

  /** 화면 가운데에 크게 띄운다 (앞의 지시를 바로 바꾼다). */
  announce(directive: HoldoutDirective, now: number): void {
    this.directiveAt = now;
    this.title.setText(directive.title);
    this.detail.setText(directive.detail);
  }

  /** 지금 띄운 가운데 지시의 제목 (없으면 undefined) */
  get directive(): string | undefined {
    return this.directiveAt === undefined ? undefined : this.title.text;
  }

  update(now: number, marks: readonly GuardMark[], where: (target: GuardTarget) => { at: Point; height: number } | undefined,
    gust: GustLine | undefined, bossCast?: BossCastHint): void {
    this.drawDirective(now);
    this.drawMarks(now, marks, where);
    this.drawGust(gust);
    this.drawBossCast(bossCast);
  }

  hide(): void {
    this.hideDirective();
    this.arrows.clear();
    for (const label of this.labels) label.setVisible(false);
    this.band.clear();
    this.bandLabel.setVisible(false);
    this.castBox.clear();
    this.castLabel.setVisible(false);
  }

  destroy(): void {
    for (const o of [this.panel, this.title, this.detail, this.arrows, this.band, this.bandLabel, this.castBox, this.castLabel, ...this.labels]) o.destroy();
  }

  private panelKey = '';
  private arrowsDirty = false;
  private bandDirty = false;
  private castDirty = false;
  private readonly quadBuf = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];

  private drawDirective(now: number): void {
    const start = this.directiveAt;
    const t = start === undefined ? Infinity : now - start;
    if (t >= DIRECTIVE_MS) {
      if (start !== undefined) this.hideDirective();
      return;
    }
    const alpha = Math.min(1, t / DIRECTIVE_IN_MS, (DIRECTIVE_MS - t) / DIRECTIVE_OUT_MS);
    const width = this.scene.scale.gameSize.width;
    const y = DIRECTIVE_Y;
    const wrapW = Math.min(820, width - 80);
    this.title.setVisible(true).setPosition(width / 2, y).setAlpha(alpha).setScale(1 + 0.08 * Math.max(0, 1 - t / DIRECTIVE_IN_MS));
    if (this.detail.style.wordWrapWidth !== wrapW) this.detail.setWordWrapWidth(wrapW);
    this.detail.setVisible(true).setPosition(width / 2, y + 26).setAlpha(alpha);
    const w = Math.min(Math.max(this.title.width, this.detail.width) + 70, width - 40);
    const h = 30 + this.title.height / 2 + this.detail.height + 22;
    const key = `${Math.round(width)}|${Math.round(w)}|${Math.round(h)}`;
    if (key !== this.panelKey) {
      this.panelKey = key;
      this.panel.clear()
        .fillStyle(0x140d22, 0.62).fillRoundedRect(width / 2 - w / 2, y - this.title.height / 2 - 12, w, h, 14)
        .lineStyle(2, 0xcdb8ff, 0.7).strokeRoundedRect(width / 2 - w / 2, y - this.title.height / 2 - 12, w, h, 14);
    }
    this.panel.setAlpha(alpha).setVisible(true);
  }

  private hideDirective(): void {
    this.directiveAt = undefined;
    this.panelKey = '';
    this.panel.clear().setVisible(false);
    this.title.setVisible(false);
    this.detail.setVisible(false);
  }

  private drawMarks(now: number, marks: readonly GuardMark[], where: (target: GuardTarget) => { at: Point; height: number } | undefined): void {
    if (!marks.length) {
      if (this.arrowsDirty) { this.arrows.clear(); this.arrowsDirty = false; }
      for (const label of this.labels) if (label.visible) label.setVisible(false);
      return;
    }
    this.arrowsDirty = true;
    const g = this.arrows.clear();
    const bob = Math.sin(now / BOB_MS) * BOB_PX;
    const blink = 0.5 + 0.5 * Math.sin(now / 90);
    marks.forEach((mark, i) => {
      const spot = where(mark.target);
      const label = this.labels[i] ?? (this.labels[i] = this.worldLabel('#ffe9a8').setName('holdout-guard-label'));
      if (!spot) {
        label.setVisible(false);
        return;
      }
      const color = mark.alert ? ALERT_COLOR : MARK_COLOR;
      const alpha = mark.alert ? 0.55 + 0.45 * blink : 0.95;
      const view = this.scene.cameras.main.worldView;
      const screen = { left: view.x, top: view.y, right: view.right, bottom: view.bottom };
      const room = { left: view.x + EDGE.left, top: view.y + EDGE.top, right: view.right - EDGE.right, bottom: view.bottom - EDGE.bottom };
      const place = guardArrowPlacement({ x: spot.at.x, y: spot.at.y - spot.height }, spot.at, screen, room,
        { left: view.right - CORNER.width, bottom: view.y + CORNER.height });
      // 머리 위면 아래(대상)를 가리키며 오르내리고, 가장자리면 대상 쪽으로 오르내린다.
      const inside = place.kind === 'over';
      const angle = place.angle;
      const at = { x: place.at.x + Math.cos(angle) * bob, y: place.at.y + Math.sin(angle) * bob };
      const point = (along: number, side: number) => ({
        x: at.x + Math.cos(angle) * along - Math.sin(angle) * side, y: at.y + Math.sin(angle) * along + Math.cos(angle) * side,
      });
      const arrow = (size: number, back: number) => [point(back, 0), point(back - size * 1.3, size), point(back - size * 1.3, -size)];
      const [o0, o1, o2] = arrow(21, 3), [i0, i1, i2] = arrow(16, 0);
      g.fillStyle(0x140d22, 0.75 * alpha).fillTriangle(o0.x, o0.y, o1.x, o1.y, o2.x, o2.y);
      g.fillStyle(color, alpha).fillTriangle(i0.x, i0.y, i1.x, i1.y, i2.x, i2.y);
      // 머리 위 글이 화면 위 막대에 닿으면 화살표 옆(화면 가운데 쪽)에 적는다.
      const beside = inside && at.y - 34 - 24 < view.y + EDGE.top;
      const side = at.x > view.centerX ? -1 : 1;
      const labelAt = beside ? { x: at.x + side * 26, y: at.y - 14 } : inside ? { x: at.x, y: at.y - 34 } : point(-48, 0);
      const labelColor = mark.alert ? '#ffb3a8' : '#ffe9a8';
      if (label.text !== mark.label) label.setText(mark.label);
      if (label.style.color !== labelColor) label.setColor(labelColor);
      label.setVisible(true).setOrigin(beside ? (side < 0 ? 1 : 0) : 0.5, inside && !beside ? 1 : 0.5).setPosition(labelAt.x, labelAt.y).setAlpha(alpha);
    });
    for (let i = marks.length; i < this.labels.length; i++) this.labels[i].setVisible(false);
  }

  /** 모으는 동안 차오르는 띠, 바람이 나간 뒤에는 옅어지며 사라진다. 금빛 띠는 시온이 안에 서면 초록빛으로 바뀌어 막을 준비 완료를 알린다. */
  private drawGust(gust: GustLine | undefined): void {
    if (!gust) {
      if (this.bandDirty) { this.band.clear(); this.bandDirty = false; }
      if (this.bandLabel.visible) this.bandLabel.setVisible(false);
      return;
    }
    this.bandDirty = true;
    const g = this.band.clear();
    const after = gust.elapsed - gust.releaseMs;
    const progress = Math.max(0, Math.min(1, gust.elapsed / Math.max(1, gust.releaseMs)));
    const alpha = after <= 0 ? 0.62 + 0.38 * Math.sin(gust.elapsed / 95) ** 2 : Math.max(0, 1 - after / GUST_FADE_MS);
    const { from, direction: d, length, halfWidth: hw } = gust;
    const nx = -d.y, ny = d.x;
    const start = 36;
    const pts = this.quadBuf;
    const setQuad = (toAlong: number) => {
      pts[0]!.x = from.x + d.x * start + nx * hw; pts[0]!.y = from.y + d.y * start + ny * hw;
      pts[1]!.x = from.x + d.x * toAlong + nx * hw; pts[1]!.y = from.y + d.y * toAlong + ny * hw;
      pts[2]!.x = from.x + d.x * toAlong - nx * hw; pts[2]!.y = from.y + d.y * toAlong - ny * hw;
      pts[3]!.x = from.x + d.x * start - nx * hw; pts[3]!.y = from.y + d.y * start - ny * hw;
      return pts as unknown as Phaser.Math.Vector2[];
    };
    const blockingReady = gust.aimed && !!gust.playerInLine && !gust.playerDodging;
    const color = blockingReady ? BLOCK_READY_COLOR : gust.aimed ? BLOCK_COLOR : DODGE_COLOR;
    const rim = blockingReady ? 0xc8ffdf : gust.aimed ? 0xfff1b0 : 0xffc2b8;
    // 바탕 띠
    const fullQuad = setQuad(length);
    g.fillStyle(color, 0.24 * alpha).fillPoints(fullQuad, true);
    g.lineStyle(9, 0x1d1408, 0.45 * alpha).strokePoints(fullQuad, true);
    g.lineStyle(4, rim, 0.95 * alpha).strokePoints(fullQuad, true);
    // 발사까지 차오르는 진행 띠 (시전자에서 목표 쪽으로 차오른다)
    if (after <= 0) {
      g.fillStyle(color, 0.34 * alpha).fillPoints(setQuad(start + (length - start) * progress), true);
    }
    // 바람이 흐르는 쪽을 가리키는 화살 무늬
    g.lineStyle(5, blockingReady ? 0xe6fff0 : gust.aimed ? 0xfff6d0 : 0xffd6cf, 0.88 * alpha);
    const shift = (gust.elapsed * 0.42) % 70;
    const sideHw = hw * 0.55;
    for (let along = start + 20 + shift; along < length - 10; along += 70) {
      const tx = from.x + d.x * (along + 18), ty = from.y + d.y * (along + 18);
      const bx = from.x + d.x * (along - 6), by = from.y + d.y * (along - 6);
      g.lineBetween(bx + nx * sideHw, by + ny * sideHw, tx, ty)
        .lineBetween(bx - nx * sideHw, by - ny * sideHw, tx, ty);
    }
    if (after <= 0) {
      const midAlong = start + (length - start) * 0.44;
      const mx = from.x + d.x * midAlong, my = from.y + d.y * midAlong;
      const label = gust.aimed
        ? blockingReady
          ? '✓ 막을 위치 OK! 그대로 서 계세요'
          : gust.playerInLine && gust.playerDodging
            ? '구르지 말고 서서 막으세요!'
            : '★ 여기 안으로 서서 몸으로 막기!'
        : '옆으로 피하기!';
      const textColor = blockingReady ? '#b8ffd6' : gust.aimed ? '#fff1b0' : '#ffc2b8';
      if (this.bandLabel.style.color !== textColor) this.bandLabel.setColor(textColor);
      if (this.bandLabel.text !== label) this.bandLabel.setText(label);
      this.bandLabel.setVisible(true).setPosition(mx, my - 18).setAlpha(Math.max(0.85, alpha));
    } else if (this.bandLabel.visible) this.bandLabel.setVisible(false);
  }

  /** 보스 머리 위에 현재 시전 중인 기술과 대처법, 시전 진행 막대를 표시한다. */
  private drawBossCast(cast: BossCastHint | undefined): void {
    if (!cast) {
      if (this.castDirty) { this.castBox.clear(); this.castDirty = false; }
      if (this.castLabel.visible) this.castLabel.setVisible(false);
      return;
    }
    this.castDirty = true;
    const g = this.castBox.clear();
    const x = cast.at.x, y = cast.at.y - 235;
    const accent = cast.tone === 'block' ? 0xffd45a : cast.tone === 'dodge' ? 0xff6b5a : 0xc5a8ff;
    const textColor = cast.tone === 'block' ? '#fff0b8' : cast.tone === 'dodge' ? '#ffd0c8' : '#efe3ff';
    if (this.castLabel.style.color !== textColor) this.castLabel.setColor(textColor);
    if (this.castLabel.text !== cast.label) this.castLabel.setText(cast.label);
    this.castLabel.setVisible(true).setPosition(x, y - 10);
    const w = Math.max(210, Math.ceil(this.castLabel.width + 28));
    const h = 42;
    g.fillStyle(0x140d22, 0.86).fillRoundedRect(x - w / 2, y - h + 6, w, h, 9);
    g.lineStyle(1.5, accent, 0.92).strokeRoundedRect(x - w / 2, y - h + 6, w, h, 9);
    // 하단 시전 진행 막대
    const barW = w - 24, barX = x - barW / 2, barY = y - 3;
    g.fillStyle(0x2a1f3d, 0.95).fillRoundedRect(barX, barY, barW, 5, 2.5);
    g.fillStyle(accent, 0.95).fillRoundedRect(barX, barY, Math.max(4, barW * Math.max(0, Math.min(1, cast.progress))), 5, 2.5);
  }

  private worldLabel(color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color, stroke: '#140d22', strokeThickness: 5,
    }).setOrigin(0.5, 1).setDepth(5021).setResolution(2).setVisible(false);
  }
}
