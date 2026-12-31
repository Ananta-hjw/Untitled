// 16장 「참새 세 마리」가 이미 있는 맵에 더하는 무대 (docs/story-part4.md). 놀이를 열고, 소품을 놓고, 안내 문구와 길을 정한다.
// 사람은 맵마다 원래 무대가 세운다(chapterSixteenNpcs를 함께 맞춘다). 새 맵 「마른 물골」은 stages/dryGully.ts.
import type Phaser from 'phaser';
import { preloadNpcs } from '../../entities/Npc';
import { chapterFiveNpcs } from '../../story/chapterFive';
import { CHAPTER_FIFTEEN_FOLK } from '../../story/chapterFifteen';
import {
  LINES_TABLE_TEXT, MAP_TABLE, RAZEN_PRICE, RAZEN_PRICE_ID, RAZEN_PRICE_TEXT, ROUTE_MAP_AT, ROUTE_TABLE_TEXT, SPARROW_TABLE_TEXT, WARD_MEMORY_LINES,
  WATER_YOKE_AT, YOKE_PATH, chapterSixteenHint,
} from '../../story/chapterSixteen';
import {
  chapterSixteenStarted, gullyOpen, gullyStep, jornVisit, linesStep, patrolSupper, routeStep, sparrowStep, wardMemory, waterStep,
} from '../../story/chapterSixteenSteps';
import { waterResult } from '../../story/waterYoke';
import { GULLY_DOOR, GULLY_ROCKS } from '../dryGully';
import { grabenProp } from '../grabenChapterArt';
import type { Interactable } from '../interactables';
import { PATROL_FIRE } from '../plateauFoot';
import { LinesTable } from '../tableGames/LinesTable';
import { RouteTable } from '../tableGames/RouteTable';
import { SparrowTable } from '../tableGames/SparrowTable';
import { WaterYokeStage } from '../WaterYokeStage';
import { placeFire, preloadFire } from './blizzardPass';
import { placeMapPaper, placeWaterYoke } from './chapterSixteenArt';
import type { StageDefinition } from './MapStage';
import { preloadQuarryArt } from './quarryArt';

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

/** 숙소 책상: 얇은 종이 석 장 겹쳐 보기 */
export const SPARROW_DESK_STAGE: StageDefinition = {
  id: 'sparrow-desk',
  active: chapterSixteenStarted,
  preload: scene => preloadNpcs(scene, CHAPTER_FIFTEEN_FOLK.filter(n => n.id === 'kairen')),
  create: ctx => ({
    playAt(spotId) {
      if (spotId !== 'story-sparrow-overlay') return false;
      ctx.startGame(host => new SparrowTable(host, () =>
        ctx.speak(SPARROW_TABLE_TEXT.done, () => ctx.inspected('sparrow-overlay'))));
      return true;
    },
  }),
};

/** 하얀 샘 병실의 며칠 전. 시온이 본 일이 아니라서 그동안 시온은 보이지 않는다 */
export const WARD_MEMORY_STAGE: StageDefinition = {
  id: 'ward-memory',
  active: wardMemory,
  preload: (scene, quests, mapId) => preloadNpcs(scene, chapterFiveNpcs(quests, mapId) ?? []),
  create(ctx) {
    let told = false;
    return {
      update() {
        if (told || !wardMemory(ctx.quests)) return;
        told = true;
        ctx.setHeroVisible(false);
        ctx.speak(WARD_MEMORY_LINES, () => ctx.inspected('ward-memory'));
      },
    };
  },
};

/** 종탑 거리: 라젠의 소식 값과, 청사 곁에 편 거리 지도 */
export const STREET_ERRANDS_STAGE: StageDefinition = {
  id: 'street-errands',
  active: chapterSixteenStarted,
  create(ctx) {
    const map = placeMapPaper(ctx.scene, { x: ROUTE_MAP_AT.x, y: ROUTE_MAP_AT.y - 8 }, 104, -57, 'street-route-map');
    const sync = () => {
      map.setVisible(routeStep(ctx.quests) === 0);
      // 값을 정하는 동안에는 말을 거는 대신 고르기 창으로 흥정한다.
      const razen = ctx.npcById('razen');
      if (razen) ctx.setTalkable(razen, linesStep(ctx.quests) !== 1);
    };
    map.setVisible(routeStep(ctx.quests) === 0);
    return {
      sync,
      choice: spotId => spotId !== RAZEN_PRICE_ID ? undefined : {
        title: RAZEN_PRICE_TEXT.title, hint: RAZEN_PRICE_TEXT.hint,
        options: [
          { label: RAZEN_PRICE_TEXT.pay, choose: () => ctx.spend(RAZEN_PRICE) ? { lines: RAZEN_PRICE_TEXT.paid, records: 'razen-price' as const } : { lines: RAZEN_PRICE_TEXT.short } },
          { label: RAZEN_PRICE_TEXT.tell, choose: () => ({ lines: RAZEN_PRICE_TEXT.told, records: 'razen-price' as const }) },
        ],
      },
      playAt(spotId) {
        if (spotId !== 'story-faster-route') return false;
        ctx.startGame(host => new RouteTable(host, () =>
          ctx.speak(ROUTE_TABLE_TEXT.done, () => ctx.inspected('faster-route'))));
        return true;
      },
      destroy: () => map.destroy(),
    };
  },
};

/** 해받이 마을: 거울 밭 옆 탁자에 편 지도 */
export const MAP_TABLE_STAGE: StageDefinition = {
  id: 'map-table',
  active: jornVisit,
  create(ctx) {
    const parts = [
      grabenProp(ctx.scene, 'camp', 'roster-table', MAP_TABLE.x, MAP_TABLE.y, 150, 'map-table'),
      placeMapPaper(ctx.scene, { x: MAP_TABLE.x, y: MAP_TABLE.y - 74 }, 84, MAP_TABLE.y + 1, 'map-table-paper'),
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

/** 벽 밑 길: 순찰조의 저녁과, 열린 돌 더미 */
export const GULLY_ROCKS_STAGE: StageDefinition = {
  id: 'gully-rocks',
  active: quests => gullyStep(quests) !== undefined,
  preload(scene) {
    preloadQuarryArt(scene);
    preloadFire(scene);
  },
  create(ctx) {
    const { scene } = ctx;
    const wall: Phaser.GameObjects.Image = scene.add.image(GULLY_ROCKS.x, GULLY_ROCKS.y + 34, 'gorge-mine-wall-closed').setOrigin(0.5, 1).setDepth(GULLY_ROCKS.y + 30).setName('gully-rocks');
    const fire = placeFire(scene, PATROL_FIRE, 'night-patrol-fire');
    const door: readonly Interactable[] = [GULLY_DOOR];
    const show = () => {
      wall.setTexture(gullyOpen(ctx.quests) ? 'gorge-mine-wall-open' : 'gorge-mine-wall-closed');
      wall.setScale(230 / wall.width);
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
        }));
        return true;
      },
      destroy: () => yoke.destroy(),
    };
  },
};
