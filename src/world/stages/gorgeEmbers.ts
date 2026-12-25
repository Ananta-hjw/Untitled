// 10장 메인 1 「협곡의 잿불」의 순례 협곡: 번지는 불과 마른 풀밭(불길 끊기 퍼즐), 연기, 탄 순례 수레, 발 묶인 순례자, 서브의 짐.
// 퍼즐 규칙은 story/fireBreak.ts, 보스는 scenes/game/encounters/Kargas.ts. 풀밭과 짐은 임시로 코드로 그리고, 불꽃은 combat/flameArt.ts의 그림을 쓴다.
import type Phaser from 'phaser';
import { FlamePool, preloadFlames } from '../../combat/flameArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  BURNT_CART, CHAPTER_TEN_FOLK, FIRE_BREAK_ID, FIRE_FIELD_AT, FIRE_LINE_X, gorgePilgrims,
} from '../../story/chapterTen';
import { brushBurning, embersDone, embersStep, kargasActive, kargasFallen, luggageStep } from '../../story/chapterTenSteps';
import { FIELD_ROWS, FireBreak, HOLDING_CUTS } from '../../story/fireBreak';
import { hero, scene as narrate } from '../../story/chapterSixParts';
import { LUGGAGE, bagLies } from '../../story/lostLuggage';
import { PuzzleHint } from '../../story/puzzleHint';
import type { QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { drawBag } from './luggageArt';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';
import { WAGON, placeWagon, preloadWagon, wagonFootprint } from './whiteCartArt';

const CUT_SPOT_ID = 'gorge-dry-grass';
const CUT_LABEL = { button: '베기', marker: '▼ 마른 풀' };
/** 불이 닿거나 다시 시작할 때 물러서는 자리 (풀밭 동쪽, 수레 쪽) */
const BACK_OFF: Point = { x: 2030, y: 740 };
/** 협곡을 가로지른 불길이 선 자리들 */
const FIRE_LINE: readonly Point[] = Array.from({ length: 20 }, (_, i) => ({ x: FIRE_LINE_X + [-24, 26, 2][i % 3]!, y: 300 + i * 50 }));
/** 불이 번지는 풀밭 밖으로 돌아가지 못하게 막는다 */
const FIRE_LINE_WALL: Obstacle = { x: FIRE_LINE_X, y: 768, rx: 46, ry: 500, shape: 'rect' };
/** 연기가 피는 자리 (순례자 둘이 숨은 북쪽 벽 아래) */
const SMOKE: readonly Point[] = [{ x: 1420, y: 420 }, { x: 1560, y: 500 }, { x: 1700, y: 430 }, { x: 1830, y: 510 }, { x: 1640, y: 600 }];
const NO_SPOTS: readonly Interactable[] = [];
const PILGRIMS: ReadonlySet<string> = new Set(CHAPTER_TEN_FOLK.map(n => n.id));

const cellCenter = (col: number, row: number): Point => ({
  x: FIRE_FIELD_AT.left + (col + 0.5) * FIRE_FIELD_AT.width, y: FIRE_FIELD_AT.top + (row + 0.5) * FIRE_FIELD_AT.height,
});

/** 풀밭: 칸의 모습, 다음에 옮겨붙을 칸의 깜박임, 불꽃. 퍼즐의 진행도 여기서 한다. */
class GrassField {
  readonly puzzle = new FireBreak();
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly blades: Phaser.GameObjects.Graphics[] = [];
  private readonly warn: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-66).setName('fire-field');
    this.warn = scene.add.graphics().setDepth(-62);
    // 풀은 줄마다 따로 그려, 시온이 풀 사이에 선 것처럼 앞뒤가 가려진다.
    for (let row = 0; row < FIELD_ROWS; row++) this.blades.push(scene.add.graphics().setDepth(cellCenter(0, row).y + FIRE_FIELD_AT.height * 0.4));
    this.draw();
  }

  /** 이미 끊어 낸 풀밭으로 만든다 */
  settle(): void { for (const { col, row } of HOLDING_CUTS) this.puzzle.cut(col, row); this.draw(); this.ground.setAlpha(0.45); }

  /** 시온이 선 칸 */
  cellAt(at: Point): { col: number; row: number } | undefined {
    const col = Math.floor((at.x - FIRE_FIELD_AT.left) / FIRE_FIELD_AT.width), row = Math.floor((at.y - FIRE_FIELD_AT.top) / FIRE_FIELD_AT.height);
    return this.puzzle.at(col, row) ? { col, row } : undefined;
  }

  draw(): void {
    const g = this.ground.clear(), { width: w, height: h } = FIRE_FIELD_AT;
    for (const row of this.blades) row.clear();
    this.puzzle.each((col, row, cell) => {
      const { x, y } = cellCenter(col, row);
      if (cell === 'stone') { g.fillStyle(0x7d7364, 0.55).fillEllipse(x, y, w * 1.02, h * 1.02).fillStyle(0xa09582, 0.6).fillEllipse(x - 12, y - 8, w * 0.6, h * 0.5); return; }
      if (cell === 'cut') { g.fillStyle(0x6a5334, 0.5).fillEllipse(x, y, w * 1.08, h * 1.08); this.stubble(g, x, y); return; }
      if (cell === 'fire') {
        // 이웃 칸과 겹치는 그을음 얼룩: 타일처럼 각져 보이지 않게
        g.fillStyle(0x1b1512, 0.3).fillEllipse(x, y, w * 1.4, h * 1.45).fillStyle(0x1b1512, 0.42).fillEllipse(x + (col % 2 ? 8 : -9), y + (row % 2 ? 5 : -4), w * 1.02, h);
        return;
      }
      g.fillStyle(0x9a8442, 0.3).fillEllipse(x, y, w * 1.12, h * 1.12);
      this.grass(this.blades[row]!, x, y, col * 7 + row * 3);
    });
  }

  /** 다음에 옮겨붙을 칸이 붉게 깜박이고, 시온이 벨 칸에 테두리가 선다 */
  mark(now: number, target: { col: number; row: number } | undefined): void {
    const g = this.warn.clear(), { width: w, height: h } = FIRE_FIELD_AT, pulse = 0.24 + 0.16 * Math.sin(now / 190);
    for (const { col, row } of this.puzzle.next()) {
      const { x, y } = cellCenter(col, row);
      g.fillStyle(0xff6a2a, pulse).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 14);
    }
    if (!target) return;
    const { x, y } = cellCenter(target.col, target.row);
    g.lineStyle(4, 0xfff3cf, 0.85).strokeRoundedRect(x - w / 2 + 5, y - h / 2 + 5, w - 10, h - 10, 12);
  }
  unmark(): void { this.warn.clear(); }

  burn(flames: FlamePool, now: number): void {
    this.puzzle.each((col, row, cell) => {
      if (cell !== 'fire') return;
      const { x, y } = cellCenter(col, row);
      flames.at(x - 24, y + 14, 58, now);
      flames.at(x + 22, y + 26, 72, now);
    });
  }

  private grass(g: Phaser.GameObjects.Graphics, x: number, y: number, seed: number): void {
    for (let i = 0; i < 9; i++) {
      const bx = x - 42 + (i * 10.5) + ((seed + i * 5) % 7) - 3, by = y + 30 - ((seed + i * 3) % 5) * 9, lean = ((seed + i) % 5) - 2, tall = 30 + ((seed * 3 + i * 7) % 14);
      g.fillStyle(i % 3 ? 0xc2a657 : 0xa3873f, 0.95).fillTriangle(bx - 4, by, bx + 4, by, bx + lean * 4, by - tall);
    }
  }

  private stubble(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const bx = x - 36 + i * 10, by = y - 14 + (i * 13) % 34;
      g.lineStyle(3, 0xb49a57, 0.8).lineBetween(bx, by, bx + 2, by - 7);
    }
  }

  destroy(): void { for (const part of [this.ground, this.warn, ...this.blades]) part.destroy(); }
}

const obstacles = (quests: QuestState): Obstacle[] => [wagonFootprint(BURNT_CART), ...(brushBurning(quests) ? [FIRE_LINE_WALL] : [])];

function smokeAt(g: Phaser.GameObjects.Graphics, now: number): void {
  g.clear();
  SMOKE.forEach((at, i) => {
    const drift = Math.sin(now / 2100 + i * 1.9) * 38;
    g.fillStyle(0x6e645f, 0.17).fillEllipse(at.x + drift, at.y - 40, 330, 128).fillStyle(0xa3978c, 0.13).fillEllipse(at.x - drift, at.y - 76, 230, 92);
  });
}

export const GORGE_EMBERS_STAGE: StageDefinition = {
  id: 'gorge-embers',
  active: quests => embersStep(quests) !== undefined,
  preload(scene) {
    preloadFlames(scene);
    preloadWagon(scene);
    preloadNpcs(scene, CHAPTER_TEN_FOLK);
  },
  create: ctx => new GorgeEmbers(ctx),
};

class GorgeEmbers implements MapStage {
  private readonly field: GrassField;
  private readonly flames: FlamePool;
  private readonly smoke: Phaser.GameObjects.Graphics;
  private readonly cart: Phaser.GameObjects.Image;
  private readonly bags: readonly Phaser.GameObjects.Graphics[];
  private readonly nudge = new PuzzleHint();
  /** 시온이 선 풀 칸 (매 프레임 자리만 바꾼다) */
  private readonly cutSpot: Interactable = { id: CUT_SPOT_ID, x: 0, y: 0, radius: 90, markerHeight: 130, act: CUT_LABEL };
  private readonly cutSpots: readonly Interactable[] = [this.cutSpot];
  private target?: { col: number; row: number };

  constructor(private readonly ctx: StageContext) {
    const { scene, quests } = ctx;
    this.field = new GrassField(scene);
    this.flames = new FlamePool(scene);
    this.smoke = scene.add.graphics().setDepth(900).setName('gorge-smoke');
    this.cart = placeWagon(scene, BURNT_CART, WAGON).setName('burnt-cart').setTint(0x4a3c36).setRotation(-0.09);
    this.bags = LUGGAGE.map((bag, i) => drawBag(scene, i, bag.at));
    if (!brushBurning(quests)) this.field.settle();
    this.show(quests);
  }

  sync(quests: QuestState): void {
    this.show(quests);
    syncPeople(this.ctx, gorgePilgrims(quests, this.ctx.mapId), id => PILGRIMS.has(id));
  }

  update(now: number, dt: number): void {
    const { ctx, field, flames } = this, quests = ctx.quests;
    if (this.smoke.visible) smokeAt(this.smoke, now);
    flames.begin();
    if (brushBurning(quests)) {
      if (!field.puzzle.held) {
        for (const at of FIRE_LINE) flames.at(at.x, at.y, 128, now);
        field.burn(flames, now);
      }
      this.play(now, dt);
    } else if (kargasActive(quests)) {
      // 카르가스가 막고 선 터의 가장자리에 남은 불씨
      for (let i = 0; i < 6; i++) flames.at(420 + i * 215, i % 2 ? 392 : 1206, 46, now);
    }
    flames.end();
  }

  get liveSpots(): readonly Interactable[] { return this.target ? this.cutSpots : NO_SPOTS; }

  use(spotId: string): void {
    const { ctx, field, target } = this;
    if (spotId !== CUT_SPOT_ID || !target) return;
    const result = field.puzzle.cut(target.col, target.row);
    if (result === 'nothing') return;
    field.draw();
    if (result === 'cut') { ctx.callout(`풀을 베었다. 남은 낫질 ${field.puzzle.left}`); return; }
    if (result === 'held') {
      field.unmark();
      this.target = undefined;
      ctx.callout('불길이 끊겼다! 풀밭 앞에서 살펴보자');
      return;
    }
    this.nudge.miss();
    this.startOver([
      narrate('마른 풀밭', result === 'reached' ? '불이 풀밭을 다 건너왔다. 수레 앞에서 겨우 밟아 껐다.' : '벨 틈이 없다. 불이 너무 가까워졌다.'),
      hero('(다시. 바람이 도로 불을 밀어냈어. 처음부터 하자.)'),
    ]);
  }

  choice(spotId: string): StageChoice | undefined {
    if (spotId !== FIRE_BREAK_ID || this.field.puzzle.held) return undefined;
    return {
      title: '마른 풀밭', hint: `남은 낫질 ${this.field.puzzle.left} · 붉게 깜박이는 칸으로 불이 옮겨붙는다`,
      options: [
        { label: '불길 살펴보기', choose: () => ({ lines: [
          hero('(풀밭에 들어가서 선 자리의 풀을 베자. 한 번 벨 때마다 불도 한 칸씩 온다.)'),
          hero('(바위가 있는 데는 불이 못 건너. 거기에 이어서 틈만 막으면 돼.)'),
        ] }) },
        { label: '처음부터 다시', choose: () => { this.reset(); return { lines: [hero('(처음부터. 어디가 뚫렸는지는 봤어.)')] }; } },
      ],
    };
  }

  hint(quests: QuestState): string | undefined {
    const step = embersStep(quests);
    if (step === undefined) return undefined;
    if (step < 2) return '순례 협곡 · 불이 수레 쪽으로 번져 온다';
    if (step === 5) return '순례 협곡 · 서쪽 너른 터에서 무언가 숨을 쉰다';
    if (step < Infinity) return '순례 협곡 · 연기가 걷히지 않는다';
    return luggageStep(quests) !== undefined && luggageStep(quests)! < 3 ? '순례 협곡 · 어딘가에 짐이 흩어져 있다' : '순례 협곡 윗길 · 서쪽 끝이 하얀 샘 성읍이다';
  }

  destroy(): void {
    this.field.destroy();
    this.flames.destroy();
    for (const part of [this.smoke, this.cart, ...this.bags]) part.destroy();
  }

  private show(quests: QuestState): void {
    this.ctx.setObstacles(obstacles(quests));
    this.smoke.setVisible(!kargasFallen(quests));
    this.bags.forEach((bag, i) => bag.setVisible(bagLies(quests, i)));
    if (!brushBurning(quests)) { this.target = undefined; this.field.unmark(); }
    if (embersDone(quests)) this.cart.setAlpha(0.96);
  }

  /** 퍼즐 단계의 한 프레임: 벨 칸 고르기, 불에 닿으면 물러서기, 헤매면 귀띔 */
  private play(now: number, dt: number): void {
    const { ctx, field } = this;
    this.target = undefined;
    if (field.puzzle.held || embersStep(ctx.quests) !== 1) { if (!field.puzzle.held) field.mark(now, undefined); return; }
    const cell = field.cellAt(ctx.hero), kind = cell && field.puzzle.at(cell.col, cell.row);
    if (kind === 'fire') {
      ctx.placeHero(BACK_OFF);
      ctx.callout('앗, 뜨거워! 불이 붙은 칸은 지나갈 수 없다');
    } else if (cell && kind === 'grass') {
      this.target = cell;
      Object.assign(this.cutSpot, cellCenter(cell.col, cell.row));
    }
    field.mark(now, this.target);
    if (this.nudge.due(dt * 1000)) ctx.speak([
      narrate('순례 사제', '(수레 쪽에서) 젊은이! 불을 따라가지 말고 앞질러 가시오. 돌바닥과 돌바닥 사이만 막으면 되오!'),
    ]);
  }

  private startOver(lines: Parameters<StageContext['speak']>[0]): void {
    this.reset();
    this.ctx.speak(lines);
  }
  private reset(): void {
    this.field.puzzle.reset();
    this.field.draw();
    this.target = undefined;
    this.ctx.placeHero(BACK_OFF);
  }
}

