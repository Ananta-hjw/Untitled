// 10장 메인 1 「협곡의 잿불」의 순례 협곡: 번지는 불과 마른 풀밭(불길 끊기 퍼즐), 연기, 탄 순례 수레, 발 묶인 순례자, 서브의 짐.
// 퍼즐 규칙은 story/fireBreak.ts, 보스는 scenes/game/encounters/Kargas.ts. 퍼즐·연기·탄 수레·짐 모두 전용 원화를 쓴다.
import type Phaser from 'phaser';
import { FlamePool, preloadFlames } from '../../combat/flameArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  BURNT_CART, CHAPTER_TEN_FOLK, FIRE_BREAK_ID, FIRE_FIELD_AT, FIRE_LINE_X, gorgePilgrims,
} from '../../story/chapterTen';
import { brushBurning, embersDone, embersStep, kargasActive, kargasFallen, luggageStep } from '../../story/chapterTenSteps';
import { FIELD_COLS, FireBreak, HOLDING_CUTS, type FieldCell } from '../../story/fireBreak';
import { hero, say, scene as narrate } from '../../story/chapterSixParts';
import { LUGGAGE, bagLies } from '../../story/lostLuggage';
import { PuzzleHint } from '../../story/puzzleHint';
import type { QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { drawBag, preloadLuggageArt } from './luggageArt';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';
import { wagonFootprint } from './whiteCartArt';
import { embersArtKey, GorgeRescueSmoke, placeBurntCart, preloadEmbersArt } from './gorgeEmbersArt';

const CUT_SPOT_ID = 'gorge-dry-grass';
const CUT_LABEL = { button: '베기', marker: '▼ 마른 풀' };
/** 불이 닿거나 다시 시작할 때 물러서는 자리 (풀밭 동쪽, 수레 쪽) */
const BACK_OFF: Point = { x: 2030, y: 740 };
/** 협곡을 가로지른 불길이 선 자리들 */
const FIRE_LINE: readonly Point[] = Array.from({ length: 20 }, (_, i) => ({ x: FIRE_LINE_X + [-24, 26, 2][i % 3]!, y: 300 + i * 50 }));
/** 불이 번지는 풀밭 밖으로 돌아가지 못하게 막는다 */
const FIRE_LINE_WALL: Obstacle = { x: FIRE_LINE_X, y: 768, rx: 46, ry: 500, shape: 'rect' };
const NO_SPOTS: readonly Interactable[] = [];
const PILGRIMS: ReadonlySet<string> = new Set(CHAPTER_TEN_FOLK.map(n => n.id));

const cellCenter = (col: number, row: number): Point => ({
  x: FIRE_FIELD_AT.left + (col + 0.5) * FIRE_FIELD_AT.width, y: FIRE_FIELD_AT.top + (row + 0.5) * FIRE_FIELD_AT.height,
});

const FIELD_LOOK: Record<FieldCell, { art: string; width: number; height: number; lift: number }> = {
  grass: { art: 'grass', width: 106, height: 80, lift: -12 },
  stone: { art: 'stone', width: 116, height: 75, lift: 0 },
  fire: { art: 'scorch', width: 108, height: 76, lift: 0 },
  cut: { art: 'cut', width: 107, height: 72, lift: 0 },
};
const FIELD_DEPTH = -66;

/** 상태가 바뀔 때 같은 칸의 그림만 바꾼다. 붉은 예고와 선택 테두리는 풀잎 위에 그린다. */
class GrassField {
  readonly puzzle = new FireBreak();
  private readonly cells: Phaser.GameObjects.Image[] = [];
  private readonly warn: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.warn = scene.add.graphics().setDepth(FIELD_DEPTH + 4).setName('fire-field-warning');
    this.puzzle.each((col, row) => {
      const { x, y } = cellCenter(col, row);
      this.cells.push(scene.add.image(x, y, embersArtKey('grass')).setName(`fire-field-${col}-${row}`));
    });
    this.draw();
  }

  /** 이미 끊어 낸 풀밭으로 만든다 */
  settle(): void {
    for (const { col, row } of HOLDING_CUTS) this.puzzle.cut(col, row);
    this.draw();
  }

  /** 시온이 선 칸 */
  cellAt(at: Point): { col: number; row: number } | undefined {
    const col = Math.floor((at.x - FIRE_FIELD_AT.left) / FIRE_FIELD_AT.width), row = Math.floor((at.y - FIRE_FIELD_AT.top) / FIRE_FIELD_AT.height);
    return this.puzzle.at(col, row) ? { col, row } : undefined;
  }

  draw(): void {
    this.puzzle.each((col, row, cell) => {
      const image = this.cells[row * FIELD_COLS + col]!;
      const { x, y } = cellCenter(col, row);
      const { art, width, height, lift } = FIELD_LOOK[cell];
      const alternate = cell === 'grass' && (col + row) % 2 === 1;
      image.setTexture(embersArtKey(alternate ? 'grass-alt' : art))
        .setPosition(x, y + lift).setDisplaySize(width, height)
        .setDepth(cell === 'grass' ? FIELD_DEPTH + 1 : FIELD_DEPTH);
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

  destroy(): void {
    this.warn.destroy();
    for (const image of this.cells) image.destroy();
  }
}

const obstacles = (quests: QuestState): Obstacle[] => [wagonFootprint(BURNT_CART), ...(brushBurning(quests) ? [FIRE_LINE_WALL] : [])];

export const GORGE_EMBERS_STAGE: StageDefinition = {
  id: 'gorge-embers',
  active: quests => embersStep(quests) !== undefined,
  preload(scene) {
    preloadFlames(scene);
    preloadEmbersArt(scene);
    preloadLuggageArt(scene);
    preloadNpcs(scene, CHAPTER_TEN_FOLK);
  },
  create: ctx => new GorgeEmbers(ctx),
};

class GorgeEmbers implements MapStage {
  private readonly field: GrassField;
  private readonly flames: FlamePool;
  private readonly smoke: GorgeRescueSmoke;
  private readonly brush: readonly Phaser.GameObjects.Image[];
  private readonly cart: Phaser.GameObjects.Image;
  private readonly bags: readonly Phaser.GameObjects.Container[];
  private readonly nudge = new PuzzleHint();
  /** 시온이 선 풀 칸 (매 프레임 자리만 바꾼다) */
  private readonly cutSpot: Interactable = { id: CUT_SPOT_ID, x: 0, y: 0, radius: 90, markerHeight: 130, act: CUT_LABEL };
  private readonly cutSpots: readonly Interactable[] = [this.cutSpot];
  private target?: { col: number; row: number };

  constructor(private readonly ctx: StageContext) {
    const { scene, quests } = ctx;
    this.field = new GrassField(scene);
    this.flames = new FlamePool(scene);
    this.smoke = new GorgeRescueSmoke(scene);
    this.cart = placeBurntCart(scene, BURNT_CART);
    this.brush = FIRE_LINE.filter((_, i) => i % 2 === 0).map(({ x, y }, i) =>
      scene.add.image(x, y, embersArtKey('brush')).setOrigin(0.5, 0.85).setDisplaySize(116, 80)
        .setName(`gorge-ember-brush-${i + 1}`).setDepth(y - 1).setFlipX(i % 2 !== 0),
    );
    this.bags = LUGGAGE.map((bag, i) => drawBag(scene, i, bag.at));
    if (!brushBurning(quests)) this.field.settle();
    this.show(quests);
  }

  sync(quests: QuestState): void {
    this.show(quests);
    syncPeople(this.ctx, gorgePilgrims(quests, this.ctx.mapId), id => PILGRIMS.has(id));
  }

  private smokeSuppressed = false;

  update(now: number, dt: number): void {
    const { ctx, field, flames } = this, quests = ctx.quests;
    // 카르가스 결계 안에서는 결계 우측과 겹치는 대형 반투명 연기 5장을 숨겨 오버드로우를 줄인다.
    const hideSmoke = kargasActive(quests) && ctx.hero.x < 1760;
    if (hideSmoke !== this.smokeSuppressed) {
      this.smokeSuppressed = hideSmoke;
      this.smoke.setActive(!kargasFallen(quests) && !hideSmoke);
    }
    this.smoke.update(now);
    flames.begin();
    if (brushBurning(quests)) {
      if (!field.puzzle.held) {
        for (const at of FIRE_LINE) flames.at(at.x, at.y, 128, now);
        field.burn(flames, now);
      }
      this.play(now, dt);
    } else if (kargasActive(quests) && ctx.hero.x < 1900) {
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
      this.show(ctx.quests);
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
    this.smoke.destroy();
    for (const part of [this.cart, ...this.brush, ...this.bags]) part.destroy();
  }

  private show(quests: QuestState): void {
    this.ctx.setObstacles(obstacles(quests));
    this.smokeSuppressed = kargasActive(quests) && this.ctx.hero.x < 1760;
    this.smoke.setActive(!kargasFallen(quests) && !this.smokeSuppressed);
    for (const tuft of this.brush) tuft.setVisible(brushBurning(quests) && !this.field.puzzle.held);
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
      say('lily-priest', '순례 사제', '(수레 쪽에서) 젊은이! 불을 따라가지 말고 앞질러 가시오. 돌바닥과 돌바닥 사이만 막으면 되오!'),
    ]);
  }

  private startOver(lines: Parameters<StageContext['speak']>[0]): void {
    this.reset();
    this.ctx.speak(lines);
  }
  private reset(): void {
    this.field.puzzle.reset();
    this.field.draw();
    this.show(this.ctx.quests);
    this.target = undefined;
    this.ctx.placeHero(BACK_OFF);
  }
}

