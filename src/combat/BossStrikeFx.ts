// 보스 연계(combat/bossMoves.ts)의 그림 보강. 공격 그림이 몇 장뿐이라 몸만 바뀌면 "팔만 쓱" 나오므로
// 코드로 궤적을 그린다: 앞발 할퀴기의 세 갈래 발톱 자국, 물줄기 채찍의 굵은 물줄기, 아가리가 맞물리는 턱, 어깨 들이받기의 바람 줄,
// 휩쓸기의 바닥 예고(조여 드는 고리)와 터지는 고리. 시간은 적의 게임 시계를 받는다(보는 것만, 판정은 bossMoves.ts).
import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';

const CLAW = 0xeaf6ff;
const CLAW_EDGE = 0xbfe4ff;
const WARN = 0xffc44d;
const WATER = 0x8fd8ff;
const MUD = 0x8a7a52;
const TOOTH = 0xf4ecd6;
const WATER_EDGE = 0xe6f8ff;

export class BossStrikeFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setName('boss-strike-fx');
    this.ground = scene.add.graphics().setName('boss-strike-ground').setDepth(-39);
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
   * 앞발 할퀴기: 몸 앞을 비스듬히 긋는 발톱 세 줄. t는 일격 시작(0)부터 되돌림 끝(1)까지,
   * 앞 35%에 그어지고 나머지 동안 사라진다. side는 긋는 방향(연타마다 번갈아).
   */
  claw(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number): void {
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const swing = Math.min(1, t / 0.35);
    const fade = t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65;
    const base = Math.atan2(aim.y, aim.x);
    const cy = y - height * 0.42;
    for (let k = -1; k <= 1; k++) {
      const radius = reach * (0.86 + k * 0.13);
      const from = base - side * 1.05, to = from + side * 2.1 * swing;
      const steps = 12;
      const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = from + (to - from) * (i / steps);
        const thick = Math.sin((i / steps) * Math.PI) * (k === 0 ? 11 : 7);
        const r0 = radius - thick, r1 = radius + thick * 0.4;
        outer.push(new Phaser.Math.Vector2(x + Math.cos(a) * r1, cy + Math.sin(a) * r1 * VERTICAL_SPEED_RATIO));
        inner.push(new Phaser.Math.Vector2(x + Math.cos(a) * r0, cy + Math.sin(a) * r0 * VERTICAL_SPEED_RATIO));
      }
      g.fillStyle(CLAW, (k === 0 ? 0.75 : 0.55) * fade).fillPoints([...outer, ...inner.reverse()], true);
      g.lineStyle(2, CLAW_EDGE, 0.8 * fade).strokePoints(outer, false);
    }
  }

  /**
   * 물줄기 채찍: 몸 앞을 크게 긋는 굵은 물줄기 하나와 끝에서 튀는 물방울.
   * t는 일격 시작(0)부터 되돌림 끝(1)까지, 앞 30%에 그어지며 끝이 가늘어지고 나머지 동안 흩어진다.
   */
  whip(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number): void {
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const swing = Math.min(1, t / 0.3);
    const fade = t < 0.3 ? 1 : 1 - (t - 0.3) / 0.7;
    const base = Math.atan2(aim.y, aim.x);
    const cy = y - height * 0.38;
    const from = base - side * 1.2, to = from + side * 2.4 * swing;
    const steps = 16;
    const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const a = from + (to - from) * k;
      // 손잡이 쪽은 가늘고, 휘두른 끝으로 갈수록 굵어졌다가 끝에서 다시 가늘어진다.
      const thick = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 15 + 3;
      const r = reach * (0.55 + 0.45 * k);
      outer.push(new Phaser.Math.Vector2(x + Math.cos(a) * (r + thick * 0.5), cy + Math.sin(a) * (r + thick * 0.5) * VERTICAL_SPEED_RATIO));
      inner.push(new Phaser.Math.Vector2(x + Math.cos(a) * (r - thick), cy + Math.sin(a) * (r - thick) * VERTICAL_SPEED_RATIO));
    }
    g.fillStyle(WATER, 0.62 * fade).fillPoints([...outer, ...inner.reverse()], true);
    g.lineStyle(2, WATER_EDGE, 0.9 * fade).strokePoints(outer, false);
    // 끝에서 튀는 물방울: 그어진 끝을 따라 바깥으로 흩어진다.
    const scatter = Math.max(0, (t - 0.15) / 0.85);
    for (let i = 0; i < 6; i++) {
      const a = to - side * i * 0.18;
      const r = reach * (1 + 0.03 * (i % 3)) + 60 * scatter * (1 + (i % 3) * 0.4);
      g.fillStyle(WATER_EDGE, 0.8 * fade)
        .fillCircle(x + Math.cos(a) * r, cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + 30 * scatter * scatter, 4 - (i % 3));
    }
  }

  /**
   * 아가리 물어뜯기: 위아래 턱이 앞에서 맞물리는 두 호와 이빨, 튀는 진흙.
   * t는 일격 시작(0)부터 되돌림 끝(1)까지, 앞 25%에 닫히고 나머지 동안 흩어진다.
   */
  bite(x: number, y: number, height: number, aim: { x: number; y: number }, t: number): void {
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const close = Math.min(1, t / 0.25);
    const fade = t < 0.25 ? 1 : 1 - (t - 0.25) / 0.75;
    const base = Math.atan2(aim.y, aim.x);
    const cx = x + aim.x * 95, cy = y - height * 0.3 + aim.y * 95 * VERTICAL_SPEED_RATIO;
    const open = 0.9 * (1 - close) + 0.12;
    for (const jaw of [-1, 1]) {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = base + jaw * (open + 0.9 * (i / 10 - 0.5));
        const r = 58;
        pts.push(new Phaser.Math.Vector2(cx - aim.x * 30 + Math.cos(a) * r, cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + jaw * 18 * (1 - close)));
      }
      g.lineStyle(7, MUD, 0.75 * fade).strokePoints(pts, false);
      g.lineStyle(2, TOOTH, 0.9 * fade).strokePoints(pts, false);
      for (let i = 2; i <= 8; i += 2) {
        const p = pts[i];
        g.fillStyle(TOOTH, 0.9 * fade).fillTriangle(p.x - 4, p.y, p.x + 4, p.y, p.x, p.y - jaw * 11);
      }
    }
    const splash = Math.max(0, (t - 0.2) / 0.8);
    for (let i = 0; i < 6; i++) {
      const a = base + (i - 2.5) * 0.45;
      const r = 40 + 70 * splash;
      g.fillStyle(MUD, 0.7 * fade).fillCircle(cx + Math.cos(a) * r, cy + Math.sin(a) * r * VERTICAL_SPEED_RATIO + 40 * splash * splash, 5 - (i % 3));
    }
  }

  /** 어깨 들이받기: 달려드는 동안 몸 뒤로 흐르는 바람 줄 (progress 0~1) */
  rush(x: number, y: number, height: number, aim: { x: number; y: number }, progress: number): void {
    const g = this.g.clear().setDepth(y - 1);
    if (progress <= 0 || progress >= 1) return;
    const nx = -aim.y, ny = aim.x;
    const fade = Math.sin(progress * Math.PI);
    for (let i = -2; i <= 2; i++) {
      const off = i * height * 0.14;
      const sx = x + nx * off - aim.x * 30, sy = y - height * 0.45 + ny * off * VERTICAL_SPEED_RATIO;
      const len = 90 + 40 * (2 - Math.abs(i));
      g.lineStyle(3 - Math.abs(i) * 0.6, CLAW, 0.55 * fade)
        .lineBetween(sx, sy, sx - aim.x * len, sy - aim.y * len * VERTICAL_SPEED_RATIO);
    }
  }

  /** 휩쓸기 예고: 몸 둘레 바닥에 범위가 차오르고, 바깥 고리가 범위 끝으로 조여 든다 (p 0~1) */
  sweepTelegraph(x: number, y: number, rx: number, ry: number, p: number, time: number): void {
    this.g.clear();
    const g = this.ground.clear();
    const blink = 0.5 + 0.5 * Math.sin(time / 55);
    g.fillStyle(WARN, 0.08 + 0.16 * p).fillEllipse(x, y, rx * 2 * p, ry * 2 * p);
    const shrink = 1 + 0.45 * (1 - p);
    g.lineStyle(3, WARN, 0.35 + 0.5 * blink).strokeEllipse(x, y, rx * 2 * shrink, ry * 2 * shrink);
    g.lineStyle(2, WARN, 0.6).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 휩쓸기: 앞발이 몸 둘레를 한 바퀴 그으며 고리가 퍼진다 (t 0~1) */
  sweepBurst(x: number, y: number, height: number, rx: number, ry: number, t: number, startAngle: number): void {
    const ground = this.ground.clear();
    const g = this.g.clear().setDepth(y + 3);
    if (t < 0 || t >= 1) return;
    const fade = 1 - t;
    ground.lineStyle(6, 0xffffff, 0.8 * fade).strokeEllipse(x, y, rx * 2 * (0.9 + 0.25 * t), ry * 2 * (0.9 + 0.25 * t));
    ground.fillStyle(CLAW, 0.18 * fade).fillEllipse(x, y, rx * 2, ry * 2);
    const turn = Math.min(1, t / 0.45);
    const steps = 28, cy = y - height * 0.25;
    const outer: Phaser.Math.Vector2[] = [], inner: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = startAngle + Math.PI * 2 * turn * (i / steps);
      const thick = 0.55 + 0.45 * (i / steps);
      outer.push(new Phaser.Math.Vector2(x + Math.cos(a) * rx * 0.92, cy + Math.sin(a) * ry * 0.92));
      inner.push(new Phaser.Math.Vector2(x + Math.cos(a) * rx * (0.92 - 0.16 * thick), cy + Math.sin(a) * ry * (0.92 - 0.16 * thick)));
    }
    g.fillStyle(CLAW, 0.6 * fade).fillPoints([...outer, ...inner.reverse()], true);
    g.lineStyle(2.5, CLAW_EDGE, 0.85 * fade).strokePoints(outer, false);
  }
}
