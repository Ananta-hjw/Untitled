// 보스 연계(combat/bossMoves.ts)의 그림 보강. 공격 그림이 몇 장뿐이라 몸만 바뀌면 "팔만 쓱" 나오므로
// 짙은 먹선(ink) + 날 선 발광 궤적으로 체급감과 속도를 살린다:
//   - 앞발 할퀴기: 세 갈래 발톱 자국 + 얼음 파편
//   - 물줄기 채찍 / 백스텝 채찍: 굵은 수압 리본 + 물보라 파편
//   - 아가리 물어뜯기: 위아래 송곳니 턱 맞물림 + 진흙 파편
//   - 어깨 들이받기 / 도약 덮치기: 보스 테마 바람 줄 + 착지 방사형 균열·충격 고리
//   - 휩쓸기: 바닥 조여 드는 예고 고리 + 보스 테마(서리·물·진흙·부식 갑각 발톱) 회전 궤적
// 시간은 적의 게임 시계를 받는다(보는 것만, 판정은 bossMoves.ts).
import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import type { BossStrikeTheme } from './bossMoves';

interface ThemePalette {
  readonly ink: number;
  readonly main: number;
  readonly edge: number;
  readonly shard: number;
  readonly warn: number;
}

const PALETTES: Record<BossStrikeTheme, ThemePalette> = {
  frost: { ink: 0x0b1624, main: 0xdff4ff, edge: 0xffffff, shard: 0xaad9f5, warn: 0xffc44d },
  water: { ink: 0x091d26, main: 0x7fd4f5, edge: 0xeafaff, shard: 0xaeeaff, warn: 0xffc44d },
  mud: { ink: 0x17120a, main: 0x9c895d, edge: 0xe6d6b0, shard: 0x7a6943, warn: 0xffb84d },
  corrosion: { ink: 0x16091f, main: 0xb66fe8, edge: 0xf4dcff, shard: 0x8f4ec4, warn: 0xff9f52 },
};

const TOOTH = 0xf4ecd6;

export class BossStrikeFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly theme: BossStrikeTheme;

  constructor(scene: Phaser.Scene, theme: BossStrikeTheme = 'frost') {
    this.theme = theme;
    this.g = scene.add.graphics().setName('boss-strike-fx');
    this.ground = scene.add.graphics().setName('boss-strike-ground').setDepth(-39);
  }

  private get pal(): ThemePalette {
    return PALETTES[this.theme];
  }

  clear(): void {
    this.g.clear();
    this.ground.clear();
  }

  destroy(): void {
    this.g.destroy();
    this.ground.destroy();
  }

  /**
   * 앞발 할퀴기: 짙은 먹선 위에 몸 앞을 비스듬히 긋는 날 선 발톱 세 줄 + 얼음/파편 비산.
   * t는 일격 시작(0)부터 되돌림 끝(1)까지, 앞 35%에 그어지고 나머지 동안 사라진다.
   */
  claw(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number): void {
    this.ground.clear();
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const swing = Math.min(1, t / 0.35);
    const fade = t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65;
    const base = Math.atan2(aim.y, aim.x);
    const cy = y - height * 0.42;
    for (let k = -1; k <= 1; k++) {
      const radius = reach * (0.86 + k * 0.13);
      const from = base - side * 1.12, to = from + side * 2.24 * swing;
      const steps = 12;
      const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
      const inkOut: Phaser.Math.Vector2[] = [], inkIn: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = from + (to - from) * (i / steps);
        const thick = Math.sin((i / steps) * Math.PI) * (k === 0 ? 12 : 7.5);
        const r0 = radius - thick, r1 = radius + thick * 0.42;
        const cos = Math.cos(a), sin = Math.sin(a) * VERTICAL_SPEED_RATIO;
        outer.push(new Phaser.Math.Vector2(x + cos * r1, cy + sin * r1));
        inner.push(new Phaser.Math.Vector2(x + cos * r0, cy + sin * r0));
        inkOut.push(new Phaser.Math.Vector2(x + cos * (r1 + 4), cy + sin * (r1 + 4)));
        inkIn.push(new Phaser.Math.Vector2(x + cos * (r0 - 3), cy + sin * (r0 - 3)));
      }
      g.fillStyle(p.ink, (k === 0 ? 0.56 : 0.42) * fade).fillPoints([...inkOut, ...inkIn.reverse()], true);
      g.fillStyle(p.main, (k === 0 ? 0.85 : 0.64) * fade).fillPoints([...outer, ...inner.reverse()], true);
      g.lineStyle(2.2, p.edge, 0.92 * fade).strokePoints(outer, false);
    }
    const scatter = Math.max(0, (t - 0.14) / 0.86);
    if (scatter > 0) {
      for (let i = 0; i < 6; i++) {
        const a = base + side * (0.25 + (i - 2.5) * 0.28);
        const r = reach * (0.85 + 0.08 * (i % 3)) + 52 * scatter;
        const sx = x + Math.cos(a) * r;
        const sy = cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + 22 * scatter * scatter;
        const sz = (4.5 - (i % 3) * 0.9) * (1 - scatter * 0.4);
        g.fillStyle(p.edge, 0.85 * fade).fillTriangle(sx, sy - sz, sx + sz * 1.4, sy + sz * 0.4, sx - sz * 0.7, sy + sz);
      }
    }
  }

  /**
   * 물줄기 채찍 (전진·백스텝 공용): 짙은 심해 먹선 위에 몸 앞을 크게 긋는 수압 리본과 튀는 물방울.
   */
  whip(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number): void {
    this.ground.clear();
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const swing = Math.min(1, t / 0.3);
    const fade = t < 0.3 ? 1 : 1 - (t - 0.3) / 0.7;
    const base = Math.atan2(aim.y, aim.x);
    const cy = y - height * 0.38;
    const from = base - side * 1.24, to = from + side * 2.48 * swing;
    const steps = 16;
    const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
    const inkOut: Phaser.Math.Vector2[] = [], inkIn: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const a = from + (to - from) * k;
      const thick = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 15 + 3;
      const r = reach * (0.52 + 0.48 * k);
      const cos = Math.cos(a), sin = Math.sin(a) * VERTICAL_SPEED_RATIO;
      outer.push(new Phaser.Math.Vector2(x + cos * (r + thick * 0.5), cy + sin * (r + thick * 0.5)));
      inner.push(new Phaser.Math.Vector2(x + cos * (r - thick), cy + sin * (r - thick)));
      inkOut.push(new Phaser.Math.Vector2(x + cos * (r + thick * 0.5 + 4), cy + sin * (r + thick * 0.5 + 4)));
      inkIn.push(new Phaser.Math.Vector2(x + cos * (r - thick - 3), cy + sin * (r - thick - 3)));
    }
    g.fillStyle(p.ink, 0.52 * fade).fillPoints([...inkOut, ...inkIn.reverse()], true);
    g.fillStyle(p.main, 0.72 * fade).fillPoints([...outer, ...inner.reverse()], true);
    g.lineStyle(2.4, p.edge, 0.95 * fade).strokePoints(outer, false);
    const scatter = Math.max(0, (t - 0.14) / 0.86);
    for (let i = 0; i < 8; i++) {
      const a = to - side * i * 0.16;
      const r = reach * (0.96 + 0.04 * (i % 3)) + 68 * scatter * (1 + (i % 3) * 0.35);
      g.fillStyle(p.edge, 0.85 * fade)
        .fillCircle(x + Math.cos(a) * r, cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + 30 * scatter * scatter, 4.2 - (i % 3));
    }
  }

  /**
   * 아가리 물어뜯기: 짙은 먹선 윤곽 + 위아래 턱이 앞에서 맞물리는 두 호와 송곳니, 튀는 진흙.
   */
  bite(x: number, y: number, height: number, aim: { x: number; y: number }, t: number): void {
    this.ground.clear();
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const close = Math.min(1, t / 0.25);
    const fade = t < 0.25 ? 1 : 1 - (t - 0.25) / 0.75;
    const base = Math.atan2(aim.y, aim.x);
    const cx = x + aim.x * 95, cy = y - height * 0.3 + aim.y * 95 * VERTICAL_SPEED_RATIO;
    const open = 0.9 * (1 - close) + 0.12;
    for (const jaw of [-1, 1]) {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = base + jaw * (open + 0.9 * (i / 10 - 0.5));
        const r = 60;
        pts.push(new Phaser.Math.Vector2(cx - aim.x * 30 + Math.cos(a) * r, cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + jaw * 18 * (1 - close)));
      }
      g.lineStyle(11, p.ink, 0.65 * fade).strokePoints(pts, false);
      g.lineStyle(7, p.main, 0.82 * fade).strokePoints(pts, false);
      g.lineStyle(2, TOOTH, 0.95 * fade).strokePoints(pts, false);
      for (let i = 2; i <= 8; i += 2) {
        const pt = pts[i];
        g.fillStyle(p.ink, 0.7 * fade).fillTriangle(pt.x - 5.5, pt.y, pt.x + 5.5, pt.y, pt.x, pt.y - jaw * 13);
        g.fillStyle(TOOTH, 0.95 * fade).fillTriangle(pt.x - 4, pt.y, pt.x + 4, pt.y, pt.x, pt.y - jaw * 11);
      }
    }
    const splash = Math.max(0, (t - 0.18) / 0.82);
    for (let i = 0; i < 7; i++) {
      const a = base + (i - 3) * 0.4;
      const r = 42 + 76 * splash;
      g.fillStyle(p.shard, 0.78 * fade).fillCircle(cx + Math.cos(a) * r, cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + 40 * splash * splash, 5.2 - (i % 3));
    }
  }

  /** 어깨 들이받기·물살 돌진: 달려드는 동안 몸 뒤로 흐르는 테마 바람 줄 (progress 0~1) */
  rush(x: number, y: number, height: number, aim: { x: number; y: number }, progress: number): void {
    this.ground.clear();
    const g = this.g.clear().setDepth(y - 1);
    if (progress <= 0 || progress >= 1) return;
    const p = this.pal;
    const nx = -aim.y, ny = aim.x;
    const fade = Math.sin(progress * Math.PI);
    for (let i = -2; i <= 2; i++) {
      const off = i * height * 0.14;
      const sx = x + nx * off - aim.x * 26, sy = y - height * 0.45 + ny * off * VERTICAL_SPEED_RATIO;
      const len = 96 + 44 * (2 - Math.abs(i));
      const ex = sx - aim.x * len, ey = sy - aim.y * len * VERTICAL_SPEED_RATIO;
      g.lineStyle(5 - Math.abs(i) * 0.8, p.ink, 0.42 * fade).lineBetween(sx, sy, ex, ey);
      g.lineStyle(2.8 - Math.abs(i) * 0.45, p.main, 0.7 * fade).lineBetween(sx, sy, ex, ey);
    }
  }

  /** 도약 덮치기 공중 구간: 몸 뒤로 흐르는 포물선 바람 줄과 바닥 착지 예고 링 */
  leapAir(x: number, y: number, height: number, aim: { x: number; y: number }, progress: number, arcHeight: number, rx: number, ry: number): void {
    const ground = this.ground.clear();
    const g = this.g.clear().setDepth(y - 1);
    if (progress <= 0 || progress >= 1) return;
    const p = this.pal;
    const lift = Math.sin(progress * Math.PI) * arcHeight;
    const fade = Math.sin(progress * Math.PI);
    // 바닥에 좁아지는 착지 예고 링 (착지 직전 선명해진다)
    const ringScale = 1.25 - 0.25 * progress;
    ground.lineStyle(2.5, p.warn, (0.25 + 0.55 * progress)).strokeEllipse(x, y, rx * 1.45 * ringScale, ry * 1.45 * ringScale);
    const nx = -aim.y, ny = aim.x;
    for (let i = -2; i <= 2; i++) {
      const off = i * height * 0.13;
      const sx = x + nx * off, sy = y - height * 0.42 - lift + ny * off * VERTICAL_SPEED_RATIO;
      const len = 75 + 26 * (2 - Math.abs(i));
      const ex = sx - aim.x * len, ey = sy - aim.y * len * VERTICAL_SPEED_RATIO + (progress > 0.5 ? -34 : 26);
      g.lineStyle(4.5 - Math.abs(i) * 0.7, p.ink, 0.38 * fade).lineBetween(sx, sy, ex, ey);
      g.lineStyle(2.4 - Math.abs(i) * 0.4, p.main, 0.72 * fade).lineBetween(sx, sy, ex, ey);
    }
  }

  /** 도약 덮치기 착지 충격파: 방사형 지면 균열 + 충격 고리 + 파편 폭발 (t 0~1) */
  leapBurst(x: number, y: number, rx: number, ry: number, t: number): void {
    const ground = this.ground.clear();
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const fade = 1 - t;
    const spread = 0.65 + 0.55 * Math.min(1, t * 1.5);
    // 바닥 충격파 고리와 지면 균열 방사선
    ground.fillStyle(p.main, 0.22 * fade).fillEllipse(x, y, rx * 2 * spread, ry * 2 * spread);
    ground.lineStyle(7, p.ink, 0.55 * fade).strokeEllipse(x, y, rx * 2 * spread, ry * 2 * spread);
    ground.lineStyle(3.2, p.edge, 0.9 * fade).strokeEllipse(x, y, rx * 2 * spread, ry * 2 * spread);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const r0 = 22, r1 = rx * (0.78 + (i % 2) * 0.28) * Math.min(1, t * 3.5);
      const x0 = x + Math.cos(a) * r0, y0 = y + Math.sin(a) * r0 * VERTICAL_SPEED_RATIO;
      const x1 = x + Math.cos(a) * r1, y1 = y + Math.sin(a) * r1 * VERTICAL_SPEED_RATIO;
      ground.lineStyle(4.2, p.ink, 0.68 * fade).lineBetween(x0, y0, x1, y1);
      ground.lineStyle(1.8, p.edge, 0.85 * fade).lineBetween(x0, y0, x1, y1);
    }
    // 솟아올라 흩어지는 파편
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const dist = rx * (0.35 + 0.72 * t);
      const sx = x + Math.cos(a) * dist;
      const sy = y + Math.sin(a) * dist * VERTICAL_SPEED_RATIO - Math.sin(Math.min(1, t * 1.15) * Math.PI) * (54 + (i % 3) * 18);
      const sz = (5.5 - (i % 3)) * (1 - t * 0.45);
      g.fillStyle(p.ink, 0.6 * fade).fillCircle(sx, sy, sz + 1.5);
      g.fillStyle(p.shard, 0.92 * fade).fillTriangle(sx, sy - sz, sx + sz * 1.2, sy + sz * 0.6, sx - sz, sy + sz);
    }
  }

  /** 휩쓸기 예고: 몸 둘레 바닥에 범위가 차오르고, 바깥 고리가 범위 끝으로 조여 든다 (p 0~1) */
  sweepTelegraph(x: number, y: number, rx: number, ry: number, p: number, time: number): void {
    this.g.clear();
    const g = this.ground.clear();
    const pal = this.pal;
    const blink = 0.5 + 0.5 * Math.sin(time / 55);
    g.fillStyle(pal.warn, 0.08 + 0.16 * p).fillEllipse(x, y, rx * 2 * p, ry * 2 * p);
    const shrink = 1 + 0.45 * (1 - p);
    g.lineStyle(3.2, pal.warn, 0.38 + 0.5 * blink).strokeEllipse(x, y, rx * 2 * shrink, ry * 2 * shrink);
    g.lineStyle(2, pal.warn, 0.65).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /**
   * 휩쓸기: 보스 테마에 맞춰 몸 둘레를 한 바퀴 그으며 충격 고리와 파편이 퍼진다 (t 0~1).
   * - corrosion(부식의 집행자): 거대한 부식 갑각 오른팔의 3줄 갈고리 횡쓸기 궤적
   * - frost/water/mud: 먹선 테두리 + 보스 고유 색감 회전 궤적과 파편 비산
   */
  sweepBurst(x: number, y: number, height: number, rx: number, ry: number, t: number, startAngle: number): void {
    const ground = this.ground.clear();
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const p = this.pal;
    const fade = 1 - t;
    ground.lineStyle(8, p.ink, 0.5 * fade).strokeEllipse(x, y, rx * 2 * (0.9 + 0.24 * t), ry * 2 * (0.9 + 0.24 * t));
    ground.lineStyle(4.5, p.edge, 0.85 * fade).strokeEllipse(x, y, rx * 2 * (0.9 + 0.24 * t), ry * 2 * (0.9 + 0.24 * t));
    ground.fillStyle(p.main, 0.18 * fade).fillEllipse(x, y, rx * 2, ry * 2);

    const turn = Math.min(1, t / 0.42);
    const steps = 28, cy = y - height * 0.26;
    const bands = this.theme === 'corrosion' || this.theme === 'frost' ? [-1, 0, 1] : [0];
    for (const band of bands) {
      const scale = 0.92 + band * 0.085;
      const thickBase = band === 0 ? 0.17 : 0.085;
      const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
      const inkOut: Phaser.Math.Vector2[] = [], inkIn: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = startAngle + Math.PI * 2 * turn * (i / steps);
        const thick = (0.55 + 0.45 * (i / steps)) * thickBase;
        const cos = Math.cos(a), sin = Math.sin(a);
        outer.push(new Phaser.Math.Vector2(x + cos * rx * scale, cy + sin * ry * scale));
        inner.push(new Phaser.Math.Vector2(x + cos * rx * (scale - thick), cy + sin * ry * (scale - thick)));
        inkOut.push(new Phaser.Math.Vector2(x + cos * rx * (scale + 0.025), cy + sin * ry * (scale + 0.025)));
        inkIn.push(new Phaser.Math.Vector2(x + cos * rx * (scale - thick - 0.02), cy + sin * ry * (scale - thick - 0.02)));
      }
      g.fillStyle(p.ink, (band === 0 ? 0.55 : 0.38) * fade).fillPoints([...inkOut, ...inkIn.reverse()], true);
      g.fillStyle(p.main, (band === 0 ? 0.72 : 0.54) * fade).fillPoints([...outer, ...inner.reverse()], true);
      g.lineStyle(band === 0 ? 2.6 : 1.6, p.edge, 0.9 * fade).strokePoints(outer, false);
    }

    // 회전 끝에서 바깥으로 튀는 테마 파편(얼음/물방울/진흙/부식 파편)
    for (let i = 0; i < 8; i++) {
      const a = startAngle + Math.PI * 2 * turn - i * 0.36;
      const expand = 0.96 + 0.34 * t;
      const sx = x + Math.cos(a) * rx * expand;
      const sy = cy + Math.sin(a) * ry * expand + 16 * t * t;
      const sz = 4.5 - (i % 3);
      g.fillStyle(p.shard, 0.85 * fade).fillCircle(sx, sy, sz);
    }
  }
}
