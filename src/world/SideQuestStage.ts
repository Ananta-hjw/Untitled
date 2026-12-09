import Phaser from 'phaser';
import type { QuestState } from '../story/quests';
import { arinPot, outletOpen, snareStep } from '../story/chapterThreeSides';
import { ARIN_POT } from './willowVillage';
import { BACKWOOD_TRAIL, OUTLET_STREAMS, SPRING, SPRING_OUTLETS, type OutletId } from './pondBackwood';

/**
 * 연못골 뒷숲을 코드로 그린다 (3장 서브 「카야의 덫」, 그림이 오기 전까지):
 * 숲길과 그 위의 젖은 덩굴이 자국, 돌 테두리 안의 옛 샘, 물꼬 둘을 막은 물풀 뭉치, 물꼬를 튼 뒤 개울로 흘러가는 물.
 * 샘과 물꼬는 퀘스트 단계(chapterThreeSides.ts outletOpen)에 맞춰 sync()로 다시 그린다.
 */
export class BackwoodStage {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly clogs: Phaser.GameObjects.Graphics;
  private key = '';

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-89);
    this.water = scene.add.graphics().setDepth(-87);
    this.clogs = scene.add.graphics().setDepth(SPRING.y + 10);
    this.drawGround();
  }

  private drawGround(): void {
    const g = this.ground;
    const stroke = (width: number, color: number, alpha: number) => {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      g.moveTo(BACKWOOD_TRAIL[0]!.x, BACKWOOD_TRAIL[0]!.y);
      for (const p of BACKWOOD_TRAIL.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
    };
    stroke(140, 0x8c7a56, 0.45);
    stroke(100, 0xa89470, 0.5);
    // 샘을 두른 옛 돌 테두리
    g.fillStyle(0x7d7f74, 0.9).fillEllipse(SPRING.x, SPRING.y + 6, SPRING.rx * 2 + 46, SPRING.ry * 2 + 34);
    g.fillStyle(0x9a9c8e, 0.9).fillEllipse(SPRING.x, SPRING.y, SPRING.rx * 2 + 30, SPRING.ry * 2 + 22);
  }

  /** 퀘스트 단계에 맞춰 샘·물꼬·덩굴이 자국을 다시 그린다 (바뀐 것이 없으면 그대로 둔다). */
  sync(state: QuestState): void {
    const step = snareStep(state) ?? -1;
    const west = outletOpen(state, 'west');
    const east = outletOpen(state, 'east');
    const key = `${step < 9 ? 'trail' : ''}-${west}-${east}`;
    if (key === this.key) return;
    this.key = key;
    const w = this.water.clear();
    const flowing = west && east;
    // 고인 샘은 탁한 녹청색, 물꼬를 다 트면 맑게 흐른다.
    w.fillStyle(flowing ? 0x5fa6c4 : 0x3f6e5e, 0.95).fillEllipse(SPRING.x, SPRING.y, SPRING.rx * 2, SPRING.ry * 2);
    w.fillStyle(flowing ? 0x9fd4e6 : 0x5d8c6a, 0.5).fillEllipse(SPRING.x - 40, SPRING.y - 18, SPRING.rx * 1.2, SPRING.ry * 0.9);
    if (!flowing) {
      // 수면에 엉긴 물풀 덩어리
      for (const [dx, dy, r] of [[-120, 10, 34], [80, -30, 28], [150, 30, 24], [-30, 50, 30], [10, -50, 22]] as const) {
        w.fillStyle(0x2f5a34, 0.85).fillEllipse(SPRING.x + dx, SPRING.y + dy, r * 2, r);
      }
    }
    for (const id of ['west', 'east'] as OutletId[]) {
      if (!outletOpen(state, id)) continue;
      const path = OUTLET_STREAMS[id];
      for (const [width, color, alpha] of [[70, 0x4c8fae, 0.55], [40, 0x8cc7de, 0.6]] as const) {
        w.lineStyle(width, color, alpha);
        w.beginPath();
        w.moveTo(path[0]!.x, path[0]!.y);
        for (const p of path.slice(1)) w.lineTo(p.x, p.y);
        w.strokePath();
      }
    }
    // 덩굴이 자국: 숲길 위 젖은 물풀 끌린 자국 (샘을 다 틀기 전까지)
    if (step < 9) {
      w.fillStyle(0x3d6a3c, 0.55);
      for (let i = 0; i < BACKWOOD_TRAIL.length - 1; i++) {
        const a = BACKWOOD_TRAIL[i]!, b = BACKWOOD_TRAIL[i + 1]!;
        for (let t = 0.1; t < 1; t += 0.2) {
          const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
          w.fillEllipse(x - 18, y, 26, 10).fillEllipse(x + 20, y + 14, 22, 9);
        }
      }
    }
    // 물꼬를 막은 물풀 뭉치
    const c = this.clogs.clear();
    for (const id of ['west', 'east'] as OutletId[]) {
      const at = SPRING_OUTLETS[id];
      if (outletOpen(state, id)) {
        c.fillStyle(0x7d7f74, 0.9).fillRect(at.x - 34, at.y - 26, 14, 40).fillRect(at.x + 20, at.y - 26, 14, 40);
        continue;
      }
      c.fillStyle(0x2c4f2e, 0.95).fillEllipse(at.x, at.y - 10, 92, 54);
      c.fillStyle(0x4f7f44, 0.9).fillEllipse(at.x - 14, at.y - 18, 52, 30).fillEllipse(at.x + 18, at.y - 6, 44, 26);
      c.lineStyle(3, 0x6fa35c, 0.8);
      for (let i = -2; i <= 2; i++) c.lineBetween(at.x + i * 14, at.y - 30, at.x + i * 10, at.y + 12);
    }
  }
}

/**
 * 도나의 집 앞에 놓인 아린의 화분 (3장 서브 「아린의 화분」): 꽃을 심은 뒤부터 보이고,
 * 물을 준 그날 밤까지는 흰 꽃이 고개를 숙이고 있다가 아침부터 고개를 든다.
 */
export class ArinPotStage {
  private readonly g: Phaser.GameObjects.Graphics;
  private shown: ReturnType<typeof arinPot> | 'none' = 'none';

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(ARIN_POT.y);
  }

  sync(state: QuestState): void {
    const pot = arinPot(state);
    if (pot === this.shown) return;
    this.shown = pot;
    const g = this.g.clear();
    if (!pot) return;
    const { x, y } = ARIN_POT;
    g.fillStyle(0x000000, 0.2).fillEllipse(x, y, 56, 16);
    // 이 빠진 질그릇 화분
    g.fillStyle(0xa65a35, 1);
    g.beginPath();
    g.moveTo(x - 24, y - 40); g.lineTo(x + 24, y - 40); g.lineTo(x + 17, y); g.lineTo(x - 17, y);
    g.closePath();
    g.fillPath();
    g.fillStyle(0xc27449, 1).fillRect(x - 28, y - 48, 56, 10);
    g.fillStyle(0x5a3a24, 1).fillTriangle(x + 12, y - 48, x + 22, y - 48, x + 18, y - 40);
    // 줄기와 흰 꽃 (고개 숙임: 꽃이 옆으로 휘어 아래를 본다)
    const upright = pot === 'upright';
    const head = upright ? { x, y: y - 96 } : { x: x + 22, y: y - 70 };
    g.lineStyle(4, 0x4f8a47, 1);
    g.beginPath();
    g.moveTo(x, y - 48);
    if (upright) g.lineTo(head.x, head.y);
    else { g.lineTo(x + 6, y - 80); g.lineTo(head.x, head.y); }
    g.strokePath();
    g.fillStyle(0x6fae5a, 1).fillEllipse(x - 10, y - 66, 18, 8).fillEllipse(x + 10, y - 60, 16, 7);
    for (let a = 0; a < 5; a++) {
      const ang = (a * Math.PI * 2) / 5 - Math.PI / 2 + (upright ? 0 : 0.6);
      g.fillStyle(0xffffff, 1).fillCircle(head.x + Math.cos(ang) * 8, head.y + Math.sin(ang) * (upright ? 8 : 6), 6.5);
    }
    g.fillStyle(0xf0c24a, 1).fillCircle(head.x, head.y, 4);
  }
}
