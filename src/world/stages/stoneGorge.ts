// 13장 「받침돌 하나」의 바위 협곡: 무너진 갱도의 돌 더미(두드림), 석공의 일터(결 읽기, 돌탑), 옛 갱도의 금 간 벽, 웅크린 돌 언덕과 쓰러진 놈.
// 퍼즐 화면은 stoneKnockView.ts·stoneGrainView.ts·stoneTowerView.ts, 싸움은 encounters/HillStirs.ts·StoneClad.ts.
import type Phaser from 'phaser';
import rockfallUrl from '../../assets/maps/refugee-camp/camp-rockfall.webp?url';
import wallClosedUrl from '../../assets/maps/cracked-walls/east-pass-cracked-wall-closed.webp?url';
import wallOpenUrl from '../../assets/maps/cracked-walls/east-pass-cracked-wall-open.webp?url';
import { PLATEAU_PROPS, preloadStoneClad, registerRocks, standFallenClad } from '../../combat/stoneCladArt';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_THIRTEEN_FOLK, STONE_TOWER_ID, chapterThirteenNpcs } from '../../story/chapterThirteen';
import {
  chapterThirteenDone, keystoneStep, knockStep, mineOpen, stoneCladFallen, towerStep, wearerStep,
} from '../../story/chapterThirteenSteps';
import type { QuestState } from '../../story/quests';
import type { HillPainter } from '../hillPainter';
import type { Interactable } from '../interactables';
import type { MapExit } from '../maps';
import type { Obstacle } from '../obstacles';
import { FALLEN_AT, HILL, MINE_DOOR, MINE_WALL } from '../stoneGorge';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { preloadGorgeCliffs } from './pilgrimGorge';
import { GRAIN_OBSTACLES, StoneGrainView } from './stoneGrainView';
import { StoneKnockView } from './stoneKnockView';
import { StoneTowerView } from './stoneTowerView';
import { syncPeople } from './syncPeople';

const WALL = { closed: 'gorge-mine-wall-closed', open: 'gorge-mine-wall-open', width: 250 } as const;
/** 언덕을 이루는 돌: 언덕 자리에서 잰 자리와 너비 */
const HILL_ROCKS = [
  { dx: -96, dy: -26, width: 250 }, { dx: 104, dy: -22, width: 262 }, { dx: 2, dy: -92, width: 292 }, { dx: 0, dy: 0, width: 356 }, { dx: -132, dy: 14, width: 150 },
] as const;
const HILL_OBSTACLE: Obstacle = { x: HILL.x, y: HILL.y - 26, rx: 190, ry: 58 };
const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_THIRTEEN_FOLK.map(n => n.id));

export const STONE_GORGE_STAGE: StageDefinition<MapStage & HillPainter> = {
  id: 'stone-gorge',
  preload(scene) {
    preloadStoneClad(scene);
    preloadMonsters(scene, [{ key: 'stone-clad' }]);
    preloadGorgeCliffs(scene);
    loadStageImage(scene, 'camp-rockfall', rockfallUrl);
    loadStageImage(scene, WALL.closed, wallClosedUrl);
    loadStageImage(scene, WALL.open, wallOpenUrl);
    preloadNpcs(scene, CHAPTER_THIRTEEN_FOLK);
  },
  create: ctx => new StoneGorge(ctx),
};

class StoneGorge implements MapStage, HillPainter {
  readonly knock: StoneKnockView;
  readonly grain: StoneGrainView;
  readonly tower: StoneTowerView;
  private readonly wall: Phaser.GameObjects.Image;
  private readonly hill: readonly { readonly art: Phaser.GameObjects.Image; readonly scale: number }[];
  private readonly fallen: readonly Phaser.GameObjects.Image[];
  private hillUp = false;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    registerRocks(scene);
    this.knock = new StoneKnockView(ctx, () => knockStep(ctx.quests) === 2);
    this.grain = new StoneGrainView(ctx, () => keystoneStep(ctx.quests) === 1);
    this.tower = new StoneTowerView(scene);
    this.wall = scene.add.image(MINE_WALL.x, MINE_WALL.y, WALL.closed).setOrigin(0.5, 1).setDepth(MINE_WALL.y - 60).setName('gorge-mine-wall');
    this.hill = HILL_ROCKS.map(({ dx, dy, width }) => {
      const art = scene.add.image(HILL.x + dx, HILL.y + dy, PLATEAU_PROPS.key, 'boulder').setOrigin(0.5, 1).setDepth(HILL.y + dy).setTint(0xc4ccd4).setFlipX(dx > 0).setName('gorge-hill');
      return { art, scale: width / art.width };
    });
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
    for (const { art, scale } of this.hill) if (art.visible) art.setScale(scale, scale * breath);
  }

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

  hillRises(up: boolean): void {
    this.hillUp = up;
    this.showHill(this.ctx.quests);
  }

  destroy(): void {
    this.knock.destroy();
    this.grain.destroy();
    this.tower.destroy();
    for (const art of [this.wall, ...this.hill.map(h => h.art), ...this.fallen]) art.destroy();
  }

  private show(quests: QuestState): void {
    if ((knockStep(quests) ?? 0) > 2) this.knock.settle();
    if ((keystoneStep(quests) ?? 0) > 1) this.grain.settle();
    if ((towerStep(quests) ?? 0) > 0) this.tower.settle();
    this.wall.setTexture(mineOpen(quests) ? WALL.open : WALL.closed);
    this.wall.setScale(WALL.width / this.wall.width);
    for (const art of this.fallen) art.setVisible(stoneCladFallen(quests));
    this.showHill(quests);
  }

  private showHill(quests: QuestState): void {
    const lies = !this.hillUp && (wearerStep(quests) ?? 0) <= 3;
    for (const { art } of this.hill) art.setVisible(lies);
    this.ctx.setObstacles([...GRAIN_OBSTACLES, ...(lies ? [HILL_OBSTACLE] : [])]);
  }
}
