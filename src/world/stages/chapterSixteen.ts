// 16장 「참새 세 마리」가 이미 있는 맵에 더하는 무대 (docs/story-part4.md). 놀이를 열고, 소품을 놓고, 안내 문구와 길을 정한다.
// 사람은 맵마다 원래 무대가 세운다(chapterSixteenNpcs를 함께 맞춘다). 새 맵 「마른 물골」은 stages/dryGully.ts.
import type Phaser from 'phaser';
import { MUD_EFFECT_ART, preloadBossEffect } from '../../combat/bossEffectArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { chapterFiveNpcs } from '../../story/chapterFive';
import { CHAPTER_FIFTEEN_FOLK } from '../../story/chapterFifteen';
import {
  LINES_TABLE_TEXT, MAP_TABLE, RAZEN_PRICE, RAZEN_PRICE_ID, RAZEN_PRICE_TEXT, ROUTE_MAP_AT, ROUTE_TABLE_TEXT, SPARROW_TABLE_TEXT, WARD_MEMORY_LINES,
  WATER_YOKE_AT, YOKE_PATH, chapterSixteenHint,
} from '../../story/chapterSixteen';
import {
  chapterSixteenStarted, gullyOpen, gullyStep, jornVisit, linesStep, patrolSupper, routeStep, sparrowStep, wardMemory, waterStep,
} from '../../story/chapterSixteenSteps';
import { STREET_CLERK_AT } from '../../story/chapterTwelve';
import { waterResult } from '../../story/waterYoke';
import { GULLY_DOOR, GULLY_ROCKS } from '../dryGully';
import { grabenProp } from '../grabenChapterArt';
import type { Interactable } from '../interactables';
import { BARRACKS_DESK } from '../graben';
import type { Point } from '../maps';
import { PATROL_FIRE } from '../plateauFoot';
import { LinesTable, preloadLinesClues } from '../tableGames/LinesTable';
import { RouteTable } from '../tableGames/RouteTable';
import { SparrowTable } from '../tableGames/SparrowTable';
import { WaterYokeStage } from '../WaterYokeStage';
import { YOKE_ART } from '../yokeCarrier';
import { placeFire, preloadFire } from './blizzardPass';
import { SPARROW_ART, loadSparrowArt, placeSparrowArt, placeWaterYoke } from './chapterSixteenArt';
import type { StageDefinition } from './MapStage';

const NO_SPOTS: readonly Interactable[] = [];

/**
 * 16장의 안내 문구. 앞 장의 무대보다 먼저 답하도록 맵 목록의 맨 앞에 넣는다(registry.ts).
 * 사람을 세우는 무대는 원래 차례를 지켜야 해서 문구만 따로 둔다.
 */
export const CHAPTER_SIXTEEN_HINTS: StageDefinition = {
  id: 'chapter-sixteen-hints',
  active: chapterSixteenStarted,
  create: ctx => ({ hint: quests => chapterSixteenHint(quests, ctx.mapId) }),
};

/** 숙소 책상 위의 편지: 펼쳐 둔 석 장이, 겹쳐 본 뒤에는 포갠 한 장이 된다 */
class DeskMemos {
  private readonly loose: readonly Phaser.GameObjects.Image[];
  private readonly overlaid: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    const { x, y } = BARRACKS_DESK, lay = (id: 'memoFirst' | 'memoSecond' | 'memoThird' | 'memoOverlaid', dx: number, angle: number, name: string) =>
      scene.add.image(x + dx, y - 118, SPARROW_ART[id].key).setDisplaySize(44, 34).setAngle(angle).setDepth(y + 2).setName(name);
    this.loose = [lay('memoFirst', -52, -7, 'desk-memo-1'), lay('memoSecond', -14, 5, 'desk-memo-2'), lay('memoThird', 24, -3, 'desk-memo-3')];
    this.overlaid = lay('memoOverlaid', -14, 3, 'desk-memo-overlaid');
  }

  show(step: number | undefined): void {
    for (const memo of this.loose) memo.setVisible(step === 1 || step === 2);
    this.overlaid.setVisible(step === 4);
  }

  destroy(): void { for (const memo of [...this.loose, this.overlaid]) memo.destroy(); }
}

/** 숙소 책상: 얇은 종이 석 장 겹쳐 보기 */
export const SPARROW_DESK_STAGE: StageDefinition = {
  id: 'sparrow-desk',
  active: chapterSixteenStarted,
  preload(scene) {
    preloadNpcs(scene, CHAPTER_FIFTEEN_FOLK.filter(n => n.id === 'kairen'));
    loadSparrowArt(scene, 'sheetPaper', 'sheetInk', 'memoFirst', 'memoSecond', 'memoThird', 'memoOverlaid');
  },
  create(ctx) {
    const memos = new DeskMemos(ctx.scene);
    memos.show(sparrowStep(ctx.quests));
    return {
      sync: quests => memos.show(sparrowStep(quests)),
      playAt(spotId) {
        if (spotId !== 'story-sparrow-overlay') return false;
        ctx.startGame(host => new SparrowTable(host, () =>
          ctx.speak(SPARROW_TABLE_TEXT.done, () => ctx.inspected('sparrow-overlay'))));
        return true;
      },
      destroy: () => memos.destroy(),
    };
  },
};

/** 리네아의 침상 위쪽 창틀 */
const WARD_FLOWER_AT: Point = { x: 588, y: 296 };

/** 하얀 샘 병실의 며칠 전. 시온이 본 일이 아니라서 그동안 시온은 보이지 않는다 */
export const WARD_MEMORY_STAGE: StageDefinition = {
  id: 'ward-memory',
  active: wardMemory,
  preload(scene, quests, mapId) {
    preloadNpcs(scene, chapterFiveNpcs(quests, mapId) ?? []);
    loadSparrowArt(scene, 'windowFlower', 'journalFound', 'journalOpen');
  },
  create(ctx) {
    let told = false;
    const flower = placeSparrowArt(ctx.scene, 'windowFlower', WARD_FLOWER_AT, 28, WARD_FLOWER_AT.y, 'ward-window-flower');
    return {
      destroy: () => flower.destroy(),
      update() {
        if (told || !wardMemory(ctx.quests)) return;
        told = true;
        ctx.setHeroVisible(false);
        ctx.speak(WARD_MEMORY_LINES, () => ctx.inspected('ward-memory'));
      },
    };
  },
};

const CLERK_RUN = { from: -210, ms: 720, frameMs: 105, height: 128 } as const;

/** 편지를 들고 뛰어오는 서기관: 첫 마디 동안만 선 그림을 대신한다 */
class RunningClerk {
  private readonly sprite: Phaser.GameObjects.Image;
  private elapsed: number | undefined;
  private lastFrameIdx = -1;

  constructor(private readonly ctx: StageContext) {
    this.sprite = ctx.scene.add.image(0, 0, SPARROW_ART.clerkRunFirst.key).setOrigin(0.5, 1).setVisible(false).setName('running-clerk');
  }

  line(index?: number): void { if (index === 0) this.elapsed = 0; else this.stop(); }

  run(ms: number): void {
    if (this.elapsed === undefined) return;
    this.elapsed += ms;
    const t = Math.min(1, this.elapsed / CLERK_RUN.ms), { x, y } = STREET_CLERK_AT;
    if (t === 1) { this.stop(); return; }
    this.ctx.npcById('graben-clerk')?.setVisible(false);
    const idx = Math.floor(this.elapsed / CLERK_RUN.frameMs) % 2;
    this.sprite.setPosition(x + CLERK_RUN.from * (1 - t), y).setDepth(y + 1).setVisible(true);
    if (idx !== this.lastFrameIdx) {
      this.lastFrameIdx = idx;
      const frame = idx ? SPARROW_ART.clerkRunSecond : SPARROW_ART.clerkRunFirst;
      this.sprite.setTexture(frame.key).setScale(CLERK_RUN.height / this.sprite.height);
    }
  }

  destroy(): void { this.stop(); this.sprite.destroy(); }

  private stop(): void {
    if (this.elapsed === undefined) return;
    this.elapsed = undefined;
    this.lastFrameIdx = -1;
    this.sprite.setVisible(false);
    this.ctx.npcById('graben-clerk')?.setVisible(true);
  }
}

/** 종탑 거리: 라젠의 소식 값과, 청사 곁에 편 거리 지도 */
export const STREET_ERRANDS_STAGE: StageDefinition = {
  id: 'street-errands',
  active: chapterSixteenStarted,
  preload: scene => loadSparrowArt(scene, 'traceMap', 'deliveryMap', 'clerkRunFirst', 'clerkRunSecond'),
  create(ctx) {
    const map = placeSparrowArt(ctx.scene, 'traceMap', { x: ROUTE_MAP_AT.x, y: ROUTE_MAP_AT.y + 20 }, 112, -57, 'street-route-map');
    const clerk = new RunningClerk(ctx);
    const sync = () => {
      map.setVisible(routeStep(ctx.quests) === 0);
      // 값을 정하는 동안에는 말을 거는 대신 고르기 창으로 흥정한다.
      const razen = ctx.npcById('razen');
      if (razen) ctx.setTalkable(razen, linesStep(ctx.quests) !== 1);
    };
    map.setVisible(routeStep(ctx.quests) === 0);
    return {
      sync,
      choice: spotId => {
        if (spotId !== RAZEN_PRICE_ID) return undefined;
        const tellOption = { label: RAZEN_PRICE_TEXT.tell, choose: () => ({ lines: RAZEN_PRICE_TEXT.told, records: 'razen-price' as const }) };
        return {
          title: RAZEN_PRICE_TEXT.title, hint: RAZEN_PRICE_TEXT.hint,
          options: [
            {
              label: RAZEN_PRICE_TEXT.pay,
              choose: () => ctx.spend(RAZEN_PRICE)
                ? { lines: RAZEN_PRICE_TEXT.paid, records: 'razen-price' as const }
                : { next: { title: RAZEN_PRICE_TEXT.title, hint: RAZEN_PRICE_TEXT.short[0]?.text ?? RAZEN_PRICE_TEXT.hint, options: [tellOption] } },
            },
            tellOption,
          ],
        };
      },
      playAt(spotId) {
        if (spotId !== 'story-faster-route') return false;
        ctx.startGame(host => new RouteTable(host, () =>
          ctx.speak(ROUTE_TABLE_TEXT.done, () => ctx.inspected('faster-route'))));
        return true;
      },
      dialogueCue: ({ npc }) => npc === 'graben-clerk' && sparrowStep(ctx.quests) === 0 ? line => clerk.line(line) : undefined,
      dialogueUpdate: ms => clerk.run(ms),
      destroy: () => { map.destroy(); clerk.destroy(); },
    };
  },
};

/** 해받이 마을: 거울 밭 옆 탁자에 편 지도 */
export const MAP_TABLE_STAGE: StageDefinition = {
  id: 'map-table',
  active: jornVisit,
  preload(scene) {
    loadSparrowArt(scene, 'traceMap', 'notebook');
    preloadLinesClues(scene);
  },
  create(ctx) {
    const parts = [
      grabenProp(ctx.scene, 'camp', 'roster-table', MAP_TABLE.x, MAP_TABLE.y, 150, 'map-table'),
      placeSparrowArt(ctx.scene, 'traceMap', { x: MAP_TABLE.x, y: MAP_TABLE.y - 50 }, 96, MAP_TABLE.y + 1, 'map-table-paper'),
    ];
    ctx.setObstacles([{ x: MAP_TABLE.x, y: MAP_TABLE.y - 14, rx: 58, ry: 20 }]);
    let opened = false;
    const play = () => ctx.startGame(host => new LinesTable(host, () =>
      ctx.speak(LINES_TABLE_TEXT.done, () => ctx.inspected('three-lines'))));
    return {
      playAt(spotId) {
        if (spotId !== 'story-three-lines') return false;
        if (opened) play();
        else ctx.speak(LINES_TABLE_TEXT.opening, play);
        opened = true;
        return true;
      },
      exitBlock: (_exit, quests) => !jornVisit(quests) ? undefined : linesStep(quests) === 2 ? '벽 밑의 밤길이다. 오늘은 마을에서 자고 가자' : '지도부터 맞춰 보자. 거울 밭 옆 탁자다',
      destroy: () => { for (const part of parts) part.destroy(); },
    };
  },
};

const GULLY_ROCKS_WIDTH = 270;

/** 벽 밑 길: 순찰조의 저녁과, 열린 돌 더미 */
export const GULLY_ROCKS_STAGE: StageDefinition = {
  id: 'gully-rocks',
  active: quests => gullyStep(quests) !== undefined,
  preload(scene) {
    loadSparrowArt(scene, 'entranceClosed', 'entranceOpen');
    preloadFire(scene);
  },
  create(ctx) {
    const { scene } = ctx;
    const wall = placeSparrowArt(scene, 'entranceClosed', { x: GULLY_ROCKS.x, y: GULLY_ROCKS.y + 34 }, GULLY_ROCKS_WIDTH, GULLY_ROCKS.y + 30, 'gully-rocks');
    const fire = placeFire(scene, PATROL_FIRE, 'night-patrol-fire');
    const door: readonly Interactable[] = [GULLY_DOOR];
    const show = () => {
      wall.setTexture(SPARROW_ART[gullyOpen(ctx.quests) ? 'entranceOpen' : 'entranceClosed'].key);
      wall.setScale(GULLY_ROCKS_WIDTH / wall.width);
      fire?.setVisible(patrolSupper(ctx.quests));
    };
    show();
    return {
      sync: show,
      get liveSpots() { return gullyOpen(ctx.quests) ? door : NO_SPOTS; },
      exitBlock: (_exit, quests) => patrolSupper(quests) ? '밤 순찰조다. 이리스와 벽 밑에 있어야 한다' : undefined,
      destroy: () => { wall.destroy(); fire?.destroy(); },
    };
  },
};

/** 성벽 밖 야영지: 비탈 아래 물지게 */
export const WATER_YOKE_STAGE: StageDefinition = {
  id: 'water-yoke',
  active: chapterSixteenStarted,
  preload(scene) {
    loadSparrowArt(scene, ...YOKE_ART);
    preloadBossEffect(scene, MUD_EFFECT_ART);
  },
  create(ctx) {
    const yoke = placeWaterYoke(ctx.scene, { x: WATER_YOKE_AT.x, y: WATER_YOKE_AT.y - 34 });
    const show = () => { yoke.setVisible(waterStep(ctx.quests) === 0); };
    show();
    return {
      sync: show,
      playAt(spotId) {
        if (spotId !== 'story-water-yoke') return false;
        yoke.setVisible(false);
        ctx.startGame(host => new WaterYokeStage(host, YOKE_PATH, pails => {
          const { gold, line } = waterResult(pails);
          ctx.callout(gold ? `${line} · 골드 +${gold}` : line);
          if (gold) ctx.grantBounty(0, gold);
          ctx.inspected('water-yoke');
        }, { armorStage: ctx.heroArmorStage, show: visible => ctx.setHeroVisible(visible) }));
        return true;
      },
      destroy: () => yoke.destroy(),
    };
  },
};
