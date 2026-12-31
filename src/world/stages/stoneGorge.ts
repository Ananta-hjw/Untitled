// 13장 「받침돌 하나」의 바위 협곡: 무너진 갱도의 돌 더미(두드림), 석공의 일터(결 읽기, 돌탑), 옛 갱도의 금 간 벽, 웅크린 돌 언덕과 쓰러진 놈.
// 퍼즐 화면은 stoneKnockView.ts·stoneGrainView.ts·stoneTowerView.ts, 싸움은 encounters/HillStirs.ts·StoneClad.ts.
import type Phaser from 'phaser';
import { CLAD_STORY, preloadStoneClad, registerStoneClad, standFallenClad } from '../../combat/stoneCladArt';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_THIRTEEN_FOLK, GORGE_DUSK_AT, STONE_TOWER_ID, chapterThirteenNpcs } from '../../story/chapterThirteen';
import {
  chapterThirteenDone, gorgeDusk, keystoneStep, knockStep, mineOpen, stoneCladFallen, towerStep, wearerStep,
} from '../../story/chapterThirteenSteps';
import type { QuestState } from '../../story/quests';
import type { HillPainter } from '../hillPainter';
import type { Interactable } from '../interactables';
import type { MapExit } from '../maps';
import type { Obstacle } from '../obstacles';
import { FALLEN_AT, HILL, MINE_DOOR, MINE_WALL } from '../stoneGorge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { QUARRY_PROPS, preloadQuarryArt, registerQuarryArt } from './quarryArt';
import { preloadGorgeCliffs } from './pilgrimGorge';
import { GRAIN_OBSTACLES, StoneGrainView } from './stoneGrainView';
import { preloadStoneKnockArt, StoneKnockView } from './stoneKnockView';
import { StoneTowerView } from './stoneTowerView';
import { syncPeople } from './syncPeople';

const WALL = { closed: 'gorge-mine-wall-closed', open: 'gorge-mine-wall-open', width: 250 } as const;
const MEAL_AT = { x: GORGE_DUSK_AT.x + 337, y: GORGE_DUSK_AT.y - 147 };
const MEAL_OBSTACLE: Obstacle = { ...MEAL_AT, rx: 37, ry: 20 };
const HILL_OBSTACLE: Obstacle = { x: HILL.x, y: HILL.y - 26, rx: 190, ry: 58 };
const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_THIRTEEN_FOLK.map(n => n.id));

export const STONE_GORGE_STAGE: StageDefinition<MapStage & HillPainter> = {
  id: 'stone-gorge',
  preload(scene, quests) {
    preloadStoneClad(scene);
    preloadQuarryArt(scene);
    // 돌 속의 두드림(단계 2)을 이미 마쳤다면 1MB짜리 울림 아틀라스는 불러오지 않는다.
    if ((knockStep(quests) ?? 0) <= 2) preloadStoneKnockArt(scene);
    preloadMonsters(scene, [{ key: 'stone-clad' }]);
    preloadGorgeCliffs(scene);
    preloadNpcs(scene, CHAPTER_THIRTEEN_FOLK);
  },
  create: ctx => new StoneGorge(ctx),
};

class StoneGorge implements MapStage, HillPainter {
  readonly knock: StoneKnockView;
  readonly grain: StoneGrainView;
  readonly tower: StoneTowerView;
  private readonly wall: Phaser.GameObjects.Image;
  private readonly meal: Phaser.GameObjects.Image;
  private readonly hill: Phaser.GameObjects.Image;
  private readonly hillScale: number;
  private readonly fallen: readonly Phaser.GameObjects.Image[];
  private hillUp = false;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    registerStoneClad(scene);
    registerQuarryArt(scene);
    this.knock = new StoneKnockView(ctx, () => knockStep(ctx.quests) === 2);
    this.grain = new StoneGrainView(ctx, () => keystoneStep(ctx.quests) === 1);
    this.tower = new StoneTowerView(scene);
    this.wall = scene.add.image(MINE_WALL.x, MINE_WALL.y, WALL.closed).setOrigin(0.5, 1).setDepth(MINE_WALL.y - 60).setName('gorge-mine-wall');
    this.meal = scene.add.image(MEAL_AT.x, MEAL_AT.y, QUARRY_PROPS, 'supper')
      .setOrigin(.5, .91).setDepth(MEAL_AT.y).setName('gorge-masons-supper');
    this.meal.setScale(110 / this.meal.width);
    this.hill = scene.add.image(HILL.x, HILL.y, CLAD_STORY, 'dormant').setOrigin(.5, .98).setDepth(HILL.y).setName('gorge-hill');
    this.hillScale = 414 / this.hill.width;
    this.hill.setScale(this.hillScale);
    this.fallen = standFallenClad(scene, FALLEN_AT);
    this.show(ctx.quests);
  }

  sync(quests: QuestState): void {
    this.show(quests);
    syncPeople(this.ctx, chapterThirteenNpcs(quests, this.ctx.mapId), id => FOLK_IDS.has(id));
  }

  update(now: number, dt: number): void {
    const ms = dt * 1000;
    this.knock.update(ms);
    this.grain.update(ms);
    // 자세히 보면 숨을 쉰다.
    const breath = 1 + 0.012 * Math.sin(now / 900);
    if (this.hill.visible) this.hill.setScale(this.hillScale, this.hillScale * breath);
  }

  dialogueUpdate(ms: number): void { this.grain.advanceEffects(ms); }

  get liveSpots(): readonly Interactable[] {
    const knocks = this.knock.liveSpots;
    return knocks.length ? knocks : this.grain.liveSpots;
  }

  use(spotId: string): void {
    this.knock.use(spotId);
    this.grain.use(spotId);
  }

  choice(spotId: string): StageChoice | undefined { return spotId === STONE_TOWER_ID ? this.tower.choice() : undefined; }

  spots(quests: QuestState): readonly Interactable[] { return mineOpen(quests) ? [MINE_DOOR] : []; }

  exitBlock(_exit: MapExit, quests: QuestState): string | undefined {
    return (knockStep(quests) ?? 0) < 6 ? '갇힌 사람들을 두고 갈 수는 없어' : undefined;
  }

  hint(quests: QuestState): string | undefined {
    const knock = knockStep(quests), keystone = keystoneStep(quests), wearer = wearerStep(quests);
    if (chapterThirteenDone(quests)) return '바위 협곡 · 석공들이 다시 돌을 뜬다';
    if (wearer === 3) return '바위 협곡 · 돌을 껴입은 짐승이 빈터에서 몸을 일으켰다';
    if (wearer === 5) return '바위 협곡 · 국 끓이는 냄새가 난다';
    if (wearer !== undefined) return '바위 협곡 · 석공들이 모두 나왔다';
    if (keystone === 5) return '바위 협곡 · 금 간 벽을 파쇄 일격으로 친다';
    if (keystone !== undefined) return '바위 협곡 · 돌 언덕은 다시 웅크렸다';
    return knock === 1 ? '바위 협곡 · 석공이 옛 갱도 앞에서 기다린다' : '바위 협곡 · 어디선가 돌 두드리는 소리가 난다';
  }

  hillWakes(): void {
    this.hill.setFrame('rise');
  }

  hillRises(up: boolean): void {
    this.hillUp = up;
    if (!up) this.hill.setFrame('dormant');
    this.showHill(this.ctx.quests);
  }

  destroy(): void {
    this.knock.destroy();
    this.grain.destroy();
    this.tower.destroy();
    for (const art of [this.wall, this.meal, this.hill, ...this.fallen]) art.destroy();
  }

  private show(quests: QuestState): void {
    const knock = knockStep(quests) ?? 0;
    if (knock > 2) this.knock.settle();
    this.knock.showSupplies(knock === 4);
    if ((keystoneStep(quests) ?? 0) > 1) this.grain.settle();
    if ((towerStep(quests) ?? 0) > 0) this.tower.settle();
    this.wall.setTexture(mineOpen(quests) ? WALL.open : WALL.closed);
    this.meal.setVisible(gorgeDusk(quests));
    this.wall.setScale(WALL.width / this.wall.width);
    for (const art of this.fallen) art.setVisible(stoneCladFallen(quests));
    this.showHill(quests);
  }

  private showHill(quests: QuestState): void {
    const lies = !this.hillUp && (wearerStep(quests) ?? 0) <= 3;
    this.hill.setVisible(lies);
    this.ctx.setObstacles([...GRAIN_OBSTACLES, ...(lies ? [HILL_OBSTACLE] : []), ...(gorgeDusk(quests) ? [MEAL_OBSTACLE] : [])]);
  }
}
