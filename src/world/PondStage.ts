import Phaser from 'phaser';
import type { QuestState } from '../story/quests';
import { gardenStep, pondBound, pondFlooded, sluiceClosed } from '../story/chapterThree';
import { WHITE_FLOWER_STAFF_TEXTURE } from './riverRoad';
import { PILGRIM_PATH } from './pilgrimRoad';
import {
  CHANNELS, CHANNEL_ORDER, POND, POND_FIRE, POND_SHRINE, SOUTHEAST_FORK, STATION_WELL, WILTED_FLOWER, type ChannelId,
} from './pondVillage';

/** 넘친 우물물이 고인 골목 (장식: 밟아도 느려지지 않는다) */
const FLOOD_POOLS: ReadonlyArray<{ x: number; y: number; rx: number; ry: number }> = [
  { x: 640, y: 1650, rx: 150, ry: 48 }, { x: 1080, y: 1560, rx: 120, ry: 40 }, { x: 1620, y: 1460, rx: 170, ry: 52 },
  { x: 2240, y: 1520, rx: 140, ry: 46 }, { x: 2700, y: 1720, rx: 160, ry: 50 }, { x: 960, y: 1820, rx: 110, ry: 36 },
  { x: 1900, y: 1760, rx: 130, ry: 42 }, { x: 2460, y: 1160, rx: 100, ry: 34 },
];

/** 덩굴에 묶인 사람 (발 위치와 키) */
export interface BoundPerson { x: number; y: number; height: number }

/**
 * 연못골을 코드로 그린다 (그림이 오기 전까지, docs/story-chapter3.md "3장 맵 구성"):
 * 연못과 연꽃잎, 연못으로 드는 물길 셋과 수문(내렸는지는 퀘스트 단계), 연못 사당, 넘친 물이 고인 골목과 그 둘레의 꽃,
 * 묶인 사람들을 감은 덩굴(팽팽함·느슨함), 우물가의 시든 흰 꽃과 떨어진 꽃잎, 우물에 기댄 흰 꽃 지팡이, 오델의 모닥불.
 * 바닥 그림은 걸을 수 있는지와 상관없다(연못·사당만 맵의 장애물이 막는다).
 */
export class PondStage {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly flood: Phaser.GameObjects.Graphics;
  private readonly shrine: Phaser.GameObjects.Graphics;
  private readonly flower: Phaser.GameObjects.Graphics;
  private readonly fire: Phaser.GameObjects.Graphics;
  private readonly sluices = new Map<ChannelId, Phaser.GameObjects.Graphics>();
  private vines: Phaser.GameObjects.Graphics[] = [];
  private staves: Phaser.GameObjects.Image[] = [];
  private fireLit = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-89);
    this.flood = scene.add.graphics().setDepth(-86);
    this.shrine = scene.add.graphics().setDepth(POND_SHRINE.y);
    this.flower = scene.add.graphics().setDepth(WILTED_FLOWER.y);
    this.fire = scene.add.graphics().setDepth(POND_FIRE.y);
    for (const id of CHANNEL_ORDER) this.sluices.set(id, scene.add.graphics().setDepth(CHANNELS[id].sluice.y));
    this.drawGround();
    this.drawShrine();
  }

  /** 퀘스트 단계에 따라 바뀌는 것(수문, 고인 물, 덩굴, 꽃잎, 지팡이, 모닥불)을 다시 그린다. */
  sync(state: QuestState, bound: readonly BoundPerson[]): void {
    const step = gardenStep(state) ?? -1;
    for (const id of CHANNEL_ORDER) this.drawSluice(id, sluiceClosed(state, id));
    this.drawFlood(pondFlooded(state));
    this.drawVines(pondBound(state), bound);
    this.drawFlower(step >= 12 && step <= 13);
    this.placeStaves(step <= 14);
    this.fireLit = step >= 14;
  }

  /** 모닥불 일렁임 (게임 시계) */
  update(now: number): void {
    const g = this.fire.clear();
    const { x, y } = POND_FIRE;
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      g.fillStyle(0x6f675c, 1).fillEllipse(x + Math.cos(a) * 34, y + Math.sin(a) * 13, 20, 12);
    }
    g.fillStyle(0x3a2c22, 1).fillEllipse(x, y, 46, 16);
    if (!this.fireLit) return;
    const flicker = 0.85 + 0.15 * Math.sin(now / 90) + 0.08 * Math.sin(now / 37);
    g.fillStyle(0xffb347, 0.16).fillEllipse(x, y - 10, 180 * flicker, 70 * flicker);
    g.fillStyle(0xff7a1a, 0.95).fillTriangle(x - 22, y, x + 22, y, x + 4 * Math.sin(now / 70), y - 70 * flicker);
    g.fillStyle(0xffd36b, 1).fillTriangle(x - 11, y, x + 11, y, x + 3 * Math.sin(now / 55), y - 44 * flicker);
  }

  private drawGround(): void {
    const g = this.ground;
    // 물길: 둑(흙) → 물 → 밝은 물결
    for (const id of CHANNEL_ORDER) {
      const path = CHANNELS[id].path;
      const stroke = (width: number, color: number, alpha: number) => {
        g.lineStyle(width, color, alpha);
        g.beginPath();
        g.moveTo(path[0]!.x, path[0]!.y);
        for (const p of path.slice(1)) g.lineTo(p.x, p.y);
        g.strokePath();
      };
      stroke(96, 0x7a6a4a, 0.55);
      stroke(70, 0x4f9fc4, 0.95);
      stroke(26, 0x8fd0ea, 0.55);
    }
    // 연못: 기슭 → 물 → 얕은 물빛, 연꽃잎과 흰 꽃
    const { x, y, rx, ry } = POND;
    g.fillStyle(0x7a6a4a, 0.6).fillEllipse(x, y, rx * 2 + 40, ry * 2 + 26);
    g.fillStyle(0x3f8fb8, 1).fillEllipse(x, y, rx * 2, ry * 2);
    g.fillStyle(0x6fbedc, 0.7).fillEllipse(x - 30, y - 16, rx * 1.4, ry * 1.2);
    const pads = [[-210, 30], [-120, -70], [60, 80], [170, -40], [240, 50], [-40, 20], [120, 10], [-260, -20]];
    for (const [dx, dy] of pads) {
      g.fillStyle(0x4f9a4a, 0.95).fillEllipse(x + dx!, y + dy!, 46, 22);
      g.fillStyle(0xf7f3e6, 1).fillCircle(x + dx! + 6, y + dy! - 4, 5);
    }
    g.lineStyle(2, 0xd9f2ff, 0.5);
    for (let i = 0; i < 5; i++) g.strokeEllipse(x + (i - 2) * 90, y + ((i * 37) % 60) - 30, 60, 14);
  }

  /** 연못 사당: 돌 단, 기둥 둘, 지붕 (그림 아래 가운데가 POND_SHRINE) */
  private drawShrine(): void {
    const g = this.shrine;
    const { x, y } = POND_SHRINE;
    g.fillStyle(0x8a8478, 1).fillRect(x - 120, y - 30, 240, 34);
    g.fillStyle(0xa39d90, 1).fillRect(x - 108, y - 44, 216, 16);
    g.fillStyle(0x6b5a44, 1).fillRect(x - 86, y - 150, 18, 108).fillRect(x + 68, y - 150, 18, 108);
    g.fillStyle(0x5a6e4a, 1).fillTriangle(x - 130, y - 146, x + 130, y - 146, x, y - 214);
    g.fillStyle(0x47583a, 1).fillRect(x - 130, y - 152, 260, 12);
    g.fillStyle(0xe8e4d6, 1).fillCircle(x, y - 100, 16);
    g.fillStyle(0xf7f3e6, 1).fillCircle(x - 5, y - 104, 5).fillCircle(x + 6, y - 102, 5).fillCircle(x, y - 94, 5);
  }

  /** 수문: 기둥 둘과 가름대. 내리면 물길을 가로막는 널판이 내려와 아래쪽 물이 탁해진다. */
  private drawSluice(id: ChannelId, closed: boolean): void {
    const g = this.sluices.get(id)!.clear();
    const { x, y } = CHANNELS[id].sluice;
    const across = id === 'north';
    const half = 46;
    const ax = across ? half : 0, ay = across ? 0 : half * 0.5;
    g.fillStyle(0x5a4632, 1);
    if (across) g.fillRect(x - half - 8, y - 70, 14, 74).fillRect(x + half - 6, y - 70, 14, 74);
    else g.fillRect(x - 7, y - half * 0.5 - 70, 14, 74).fillRect(x - 7, y + half * 0.5 - 70, 14, 74);
    g.fillStyle(0x6f5a40, 1).fillRect(x - Math.max(ax, 14) - 8, y - 82 - ay, Math.max(ax, 14) * 2 + 16, 12);
    if (closed) {
      g.fillStyle(0x8a6e4c, 1).fillRect(x - Math.max(ax, 10) - 2, y - 52 - ay * 0.5, Math.max(ax, 10) * 2 + 4, 52 + ay);
      g.lineStyle(2, 0x5a4632, 1).lineBetween(x - Math.max(ax, 10), y - 30, x + Math.max(ax, 10), y - 30);
      // 막힌 물길 아래쪽(연못 쪽)은 물이 빠져 진흙이 드러난다.
      const path = CHANNELS[id].path, end = path[path.length - 1]!;
      g.fillStyle(0x6a5232, 0.5).fillEllipse((x + end.x) / 2, (y + end.y) / 2, across ? 40 : 120, across ? 120 : 30);
    } else {
      g.fillStyle(0x8a6e4c, 1).fillRect(x - Math.max(ax, 10) - 2, y - 80 - ay * 0.5, Math.max(ax, 10) * 2 + 4, 16);
    }
  }

  private drawFlood(flooded: boolean): void {
    const g = this.flood.clear();
    if (!flooded) return;
    for (const p of FLOOD_POOLS) {
      g.fillStyle(0x4f9fc4, 0.45).fillEllipse(p.x, p.y, p.rx * 2, p.ry * 2);
      g.lineStyle(2, 0xd9f2ff, 0.5).strokeEllipse(p.x, p.y, p.rx * 2, p.ry * 2);
      // 물이 닿은 자리마다 핀 꽃
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + p.x;
        const fx = p.x + Math.cos(a) * (p.rx + 18), fy = p.y + Math.sin(a) * (p.ry + 10);
        g.fillStyle(0x5f9a4a, 1).fillCircle(fx, fy + 3, 6);
        g.fillStyle(i % 3 === 0 ? 0xf2a8c8 : i % 3 === 1 ? 0xffffff : 0xf6e08a, 1).fillCircle(fx, fy, 5);
      }
    }
  }

  /** 덩굴: 팽팽할 때는 발에서 가슴까지 감아 올라 꽃이 피어 있고, 느슨할 때는 처져 있고 꽃이 시들어 있다. */
  private drawVines(state: 'tight' | 'loose' | undefined, bound: readonly BoundPerson[]): void {
    for (const v of this.vines) v.destroy();
    this.vines = [];
    if (!state) return;
    for (const p of bound) {
      const g = this.scene.add.graphics().setDepth(p.y + 1);
      const top = state === 'tight' ? p.height * 0.62 : p.height * 0.34;
      const color = state === 'tight' ? 0x3f7f3a : 0x6f7a46;
      g.lineStyle(5, color, 0.95);
      const turns = state === 'tight' ? 4 : 2;
      for (let i = 0; i < turns; i++) {
        const y = p.y - 6 - (top / turns) * i;
        g.strokeEllipse(p.x, y, 54 - i * 4, 14);
      }
      // 땅에서 뻗어 나온 줄기
      g.lineStyle(4, color, 0.9).lineBetween(p.x - 40, p.y + 6, p.x - 18, p.y - 10).lineBetween(p.x + 42, p.y + 4, p.x + 20, p.y - 12);
      const petals = state === 'tight' ? [0xffffff, 0xf2a8c8, 0xf6e08a] : [0xcfc4a0, 0xbfae88, 0xcfc4a0];
      for (let i = 0; i < 3; i++) {
        g.fillStyle(petals[i]!, 1).fillCircle(p.x - 22 + i * 22, p.y - 14 - (top / turns) * (i % turns), state === 'tight' ? 6 : 4);
      }
      this.vines.push(g);
    }
  }

  /** 우물가의 시든 흰 꽃. 정원지기가 쓰러진 뒤에는 그 곁에 시든 꽃잎 한 장이 떨어져 있다(오델이 아침에 주워 든다). */
  private drawFlower(petal: boolean): void {
    const g = this.flower.clear();
    const { x, y } = WILTED_FLOWER;
    g.lineStyle(3, 0x7a8a4a, 1).beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 4, y - 26);
    g.lineTo(x + 14, y - 30);
    g.strokePath();
    g.fillStyle(0xd8d0b0, 1).fillEllipse(x + 18, y - 26, 12, 8).fillEllipse(x + 12, y - 22, 10, 7);
    if (petal) g.fillStyle(0xd6caa0, 1).fillEllipse(x + 34, y + 6, 14, 7);
  }

  /** 에녹 일행의 흰 꽃 지팡이 셋 (우물에 기대어 있다가, 일행이 떠날 때 함께 사라진다) */
  private placeStaves(show: boolean): void {
    if (!show) {
      for (const s of this.staves) s.destroy();
      this.staves = [];
      return;
    }
    if (this.staves.length || !this.scene.textures.exists(WHITE_FLOWER_STAFF_TEXTURE)) return;
    // 지팡이 그림은 가로로 누운 512×69(왼쪽 끝이 꽃)라, 오른쪽 끝(발)을 기준점으로 세워 우물 쪽으로 기울인다.
    [-1, 0, 1].forEach((i) => {
      const staff = this.scene.add.image(STATION_WELL.x + 70 + i * 16, STATION_WELL.y - 4, WHITE_FLOWER_STAFF_TEXTURE)
        .setOrigin(1, 0.5).setAngle(78 + i * 5).setDepth(STATION_WELL.y + 2);
      staff.setScale(130 / staff.width);
      this.staves.push(staff);
    });
  }

  destroy(): void {
    for (const v of this.vines) v.destroy();
    for (const s of this.staves) s.destroy();
    for (const g of this.sluices.values()) g.destroy();
    this.ground.destroy();
    this.flood.destroy();
    this.shrine.destroy();
    this.flower.destroy();
    this.fire.destroy();
  }
}

/** 순례자 길의 흙길 (버들목 → 연못골)과, 연못골 남동쪽 끝의 갈림길로 이어지는 길 */
export function drawPilgrimPath(scene: Phaser.Scene, map: 'pilgrim-road' | 'pond-village'): void {
  const g = scene.add.graphics().setDepth(-89);
  const path = map === 'pilgrim-road' ? PILGRIM_PATH
    : [{ x: 0, y: 1540 }, { x: 700, y: 1560 }, { x: 1300, y: 1700 }, { x: 2500, y: 2060 }, { x: SOUTHEAST_FORK.x + 260, y: SOUTHEAST_FORK.y + 40 }];
  const stroke = (width: number, color: number, alpha: number) => {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(path[0]!.x, path[0]!.y);
    for (const p of path.slice(1)) g.lineTo(p.x, p.y);
    g.strokePath();
  };
  stroke(150, 0x9a8460, 0.5);
  stroke(110, 0xb89f74, 0.55);
}
