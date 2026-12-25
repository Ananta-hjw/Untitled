// 10장 메인 2 「하얀 병실」: 성읍 서문에 닿은 하얀 수레, 치유원 마당의 리네아, 병실의 사람과 창가 자리 꾸미기, 서브 「주인 잃은 짐」의 주인 찾아 주기.
// 이야기는 story/chapterTen.ts, 고르기 규칙은 story/matchPuzzle.ts, 물건과 말은 story/windowSeat.ts·lostLuggage.ts. 소품은 전용 원화를 쓴다.
import type Phaser from 'phaser';
import seatLanternUrl from '../../assets/maps/white-spring-hospice/objects/seat-lantern.png?url';
import seatBottleUrl from '../../assets/maps/white-spring-hospice/objects/seat-bottle.png?url';
import seatPaperUrl from '../../assets/maps/white-spring-hospice/objects/seat-paper.png?url';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_FIVE_CAST, CHAPTER_FIVE_PEOPLE, chapterFiveNpcs } from '../../story/chapterFive';
import {
  CHAPTER_TEN_CAST, LINEA_AT_TOWN_GATE, LINEA_IN_YARD, TOWN_TO_GORGE, WAGON_AT_TOWN_GATE, WINDOW_SEAT_ID,
} from '../../story/chapterTen';
import { embersDone, gorgeRoadOpen, luggageStep, wardStep } from '../../story/chapterTenSteps';
import { say } from '../../story/chapterSixParts';
import { LUGGAGE, LUGGAGE_OWNERS, LUGGAGE_REFUSALS, LUGGAGE_RETURN, LUGGAGE_RETURN_ID, type Luggage, type LuggageOwner } from '../../story/lostLuggage';
import { MatchPuzzle } from '../../story/matchPuzzle';
import type { QuestState } from '../../story/quests';
import { SEAT_DONE, SEAT_ITEMS, SEAT_PLACES, SEAT_WRONG, type SeatItem, type SeatPlace } from '../../story/windowSeat';
import { loadStageImage, placeCart } from './frostRidge';
import { drawBag, preloadLuggageArt } from './luggageArt';
import type { StageChoice, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';
import { placeSeat, placeWagon, preloadSeat, preloadWagon, wagonFootprint } from './whiteCartArt';

/** 성읍 서문: 막 닿은 수레와 짐 꾸러미에 앉은 리네아, 협곡으로 돌아가는 길, 여관 앞에 내려놓은 짐 셋 */
export const WHITE_CART_ARRIVES: StageDefinition = {
  id: 'white-cart-arrives',
  active: embersDone,
  preload(scene) {
    preloadWagon(scene);
    preloadLuggageArt(scene);
  },
  create(ctx) {
    const wagon = placeWagon(ctx.scene, WAGON_AT_TOWN_GATE, 'white-wagon'), seat = placeSeat(ctx.scene, LINEA_AT_TOWN_GATE);
    const puzzle = new MatchPuzzle<LuggageOwner, Luggage>(LUGGAGE, LUGGAGE_OWNERS.map(o => o.id));
    const bags = LUGGAGE.map((_, i) => drawBag(ctx.scene, i, { x: LUGGAGE_RETURN.x - 90 + i * 90, y: LUGGAGE_RETURN.y - 36 }));
    const sync = () => {
      const arriving = wardStep(ctx.quests) === 0;
      wagon.setVisible(arriving);
      seat.setVisible(arriving);
      bags.forEach((bag, i) => bag.setVisible(luggageStep(ctx.quests) === 3 && !puzzle.settled.includes(LUGGAGE[i]!)));
      ctx.setObstacles(arriving ? [wagonFootprint(WAGON_AT_TOWN_GATE)] : []);
    };
    sync();
    return {
      sync,
      spots: quests => gorgeRoadOpen(quests) ? [TOWN_TO_GORGE] : [],
      choice: spotId => spotId === LUGGAGE_RETURN_ID ? ownerChoice(puzzle, sync) : undefined,
      destroy: () => { for (const part of [wagon, seat, ...bags]) part.destroy(); },
    };
  },
};

function ownerChoice(puzzle: MatchPuzzle<LuggageOwner, Luggage>, changed: () => void): StageChoice | undefined {
  const bag = puzzle.current;
  if (!bag) return undefined;
  return {
    title: `${bag.name}, 누구의 짐일까?`,
    hint: bag.inside,
    options: LUGGAGE_OWNERS.filter(owner => puzzle.open.includes(owner.id)).map(owner => ({ label: owner.label, choose: () => {
      if (!puzzle.place(owner.id)) return { lines: [LUGGAGE_REFUSALS[owner.id]] };
      changed();
      return { lines: bag.returned, records: puzzle.done ? 'luggage-return' as const : undefined };
    } })),
  };
}

/** 치유원 마당: 검사 담당 수사 앞에서 리네아가 앉는 자리 */
export const LINEA_IN_YARD_STAGE: StageDefinition = {
  id: 'linea-in-yard',
  active: embersDone,
  preload: preloadSeat,
  create(ctx) {
    const seat = placeSeat(ctx.scene, LINEA_IN_YARD);
    const sync = () => { seat.setVisible(wardStep(ctx.quests) === 1); };
    sync();
    return { sync, destroy: () => seat.destroy() };
  },
};

const WARD_SEAT_ART = {
  lantern: { key: 'ward-seat-lantern', url: seatLanternUrl },
  bottle: { key: 'ward-seat-bottle', url: seatBottleUrl },
  paper: { key: 'ward-seat-paper', url: seatPaperUrl },
} as const;

type WardProp = Phaser.GameObjects.Image | Phaser.GameObjects.Container;

/** 창가 자리에 놓인 물건: 맞은편 벽의 등불, 머리맡 탁자의 물병과 컵, 창틀의 종이 (일기장은 베개 밑이라 보이지 않는다) */
const SEAT_DRAWINGS: Partial<Record<string, (scene: Phaser.Scene) => WardProp>> = {
  lantern: scene => {
    const glow = scene.add.graphics();
    glow.fillStyle(0xffd98a, 0.16).fillCircle(-4, 24, 56).fillStyle(0xffe7b0, 0.22).fillCircle(-4, 24, 32);
    const children: Phaser.GameObjects.GameObject[] = [glow];
    if (scene.textures.exists(WARD_SEAT_ART.lantern.key)) {
      children.push(scene.add.image(0, 18, WARD_SEAT_ART.lantern.key).setOrigin(0.5, 0.5).setDisplaySize(46, 86));
    }
    return scene.add.container(1352, 330, children).setDepth(332).setName('seat-lantern');
  },
  bottle: scene => scene.add.image(670, 464, WARD_SEAT_ART.bottle.key)
    .setOrigin(0.5, 1).setDisplaySize(34, 50).setDepth(505).setName('seat-bottle'),
  paper: scene => scene.add.image(544, 284, WARD_SEAT_ART.paper.key)
    .setOrigin(0.5, 1).setDisplaySize(42, 52).setDepth(284).setName('seat-paper'),
};

const BEDSIDE_TABLE = 'white-spring-bedside-table';
const TABLE_AT = { x: 676, y: 498, width: 62 } as const;

/** 병실: 원장·미렐·리네아를 단계에 맞춰 세우고, 창가의 침상 둘레에 물건을 놓는다 */
export const LINEA_WARD_STAGE: StageDefinition = {
  id: 'linea-ward',
  active: quests => wardStep(quests) !== undefined,
  preload(scene) {
    preloadNpcs(scene, [...CHAPTER_FIVE_CAST.filter(n => n.id === 'mirel' || n.id === 'lily-abbess'), ...CHAPTER_TEN_CAST.filter(n => n.id === 'linea')]);
    for (const { key, url } of Object.values(WARD_SEAT_ART)) loadStageImage(scene, key, url);
  },
  create(ctx) {
    const puzzle = new MatchPuzzle<SeatPlace, SeatItem>(SEAT_ITEMS, SEAT_PLACES.map(p => p.id));
    if ((wardStep(ctx.quests) ?? 0) > 6) puzzle.settle();
    const things = Object.entries(SEAT_DRAWINGS).map(([id, draw]) => ({ id, image: draw!(ctx.scene) }));
    const table = placeCart(ctx.scene, BEDSIDE_TABLE, TABLE_AT, 'linea-bedside-table');
    ctx.setObstacles([{ x: TABLE_AT.x, y: TABLE_AT.y - 8, rx: 30, ry: 14 }]);
    const show = () => { for (const { id, image } of things) image.setVisible(puzzle.settled.some(item => item.id === id)); };
    show();
    return {
      sync: () => { syncWhiteSpringPeople(ctx); show(); },
      choice: spotId => spotId === WINDOW_SEAT_ID ? seatChoice(puzzle, show) : undefined,
      hint: (quests: QuestState) => wardStep(quests) === 2 || wardStep(quests) === 3 ? '치유원 병실 · 기도실 문틈으로 흰 빛이 샌다' : undefined,
      destroy: () => { table?.destroy(); for (const { image } of things) image.destroy(); },
    };
  },
};

function seatChoice(puzzle: MatchPuzzle<SeatPlace, SeatItem>, changed: () => void): StageChoice | undefined {
  const item = puzzle.current;
  if (!item) return undefined;
  return {
    title: item.ask,
    hint: `리네아: ${item.wish}`,
    // 자리가 하나씩 차도 네 곳을 그대로 보여 준다. 찬 자리를 고르면 리네아가 말해 준다.
    options: SEAT_PLACES.map(place => ({ label: place.label, choose: () => {
      if (!puzzle.place(place.id)) return { lines: [say('linea', '리네아', item.wrong[place.id] ?? SEAT_WRONG)] };
      changed();
      return puzzle.done ? { lines: [...item.fits, ...SEAT_DONE], records: 'window-seat' as const } : { lines: item.fits };
    } })),
  };
}

/** 하얀 샘의 사람들을 단계에 맞춘다 */
export function syncWhiteSpringPeople(ctx: StageContext): void {
  syncPeople(ctx, chapterFiveNpcs(ctx.quests, ctx.mapId) ?? [], id => CHAPTER_FIVE_PEOPLE.has(id));
}
