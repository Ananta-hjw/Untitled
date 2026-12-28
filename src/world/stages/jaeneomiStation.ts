import type Phaser from 'phaser';
import apothecaryExterior from '../../assets/chapter4/main2/apothecary/exterior.webp?url';
import stationCounter from '../../assets/maps/white-spring-town/interiors/objects/reception-counter.webp?url';
import stationRegister from '../../assets/maps/white-spring-town/interiors/objects/guest-register.webp?url';
import stationMailShelf from '../../assets/chapter4/main2/station-office/mail-shelf.webp?url';
import stationMailSatchel from '../../assets/chapter4/main2/station-office/mail-satchel.webp?url';
import tavernExterior from '../../assets/chapter4/main2/post-village/objects/tavern.webp?url';
import stationExterior from '../../assets/chapter4/main2/post-village/objects/station.webp?url';
import stableExterior from '../../assets/chapter4/main2/post-village/objects/stable.webp?url';
import cottageExterior from '../../assets/chapter4/main2/post-village/objects/cottage.webp?url';
import moleMound from '../../assets/chapter4/main2/monsters/snowdrift-mole/mound-small.webp?url';
import razenDie from '../../assets/chapter4/razen/relic-die.webp?url';
import wagonUrl from '../../assets/chapter4/caravan/objects/wagon.webp?url';
import type { NpcDef } from '../npcs';
import { preloadNpcs } from '../../entities/Npc';
import {
  backroomOpen, razenRevealed, CHAPTER_FOUR_CAST, STATION_FAMILIES, STATION_WALKERS, columnAtStation, familySpot, messageBoxThere, postOpen, stationCartAt,
} from '../../story/chapterFour';
import { GOAT_SLOPE, scatteredNamesStep } from '../../story/chapterFourSides';
import { columnLeftStation } from '../../story/frostCart';
import { APOTHECARY_BED_SPOT, APOTHECARY_KEEPER_SPOT, APOTHECARY_TREATMENT_SPOT, BACKROOM_DOOR, STATION_CART_WIDTH, STATION_FURNITURE, type StationRoomId } from '../jaeneomiStation';
import { MESSAGE_BOX, POST_BREACH, POST_COURT, POST_WALLS } from '../messengerPost';
import { loadStageImage, placeCart, syncChapterFourPeople } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

export const STATION_OFFICE_STAGE: StageDefinition = {
  id: 'jaeneomi-station-office',
  preload(scene) {
    loadStageImage(scene, 'station-reception-counter', stationCounter);
    loadStageImage(scene, 'station-guest-register', stationRegister);
    loadStageImage(scene, 'station-mail-shelf', stationMailShelf);
    loadStageImage(scene, 'station-mail-satchel', stationMailSatchel);
  },
  create() { return {}; },
};

const CART = 'column-wagon';
const tavernProps = import.meta.glob<string>('../../assets/chapter4/main2/tavern/objects/*.webp', { eager: true, query: '?url', import: 'default' });
const postProps = import.meta.glob<string>('../../assets/chapter4/main2/messenger-outpost/objects/*.webp', { eager: true, query: '?url', import: 'default' });

function preloadProps(scene: Phaser.Scene, area: 'tavern' | 'messenger-outpost', urls: Record<string, string>): void {
  for (const [path, url] of Object.entries(urls)) {
    const name = path.split('/').at(-1)!.slice(0, -5);
    loadStageImage(scene, `${area}-${name}`, url);
  }
}

/** 자리로 걸어가는 빠르기 (수레를 끌고 가니 조금 느리다) */
const WALK_SPEED = .8;
const TREATMENT_DURATION_MS = 1400;
const RETURN_FROM_BED = [{ x: 540, y: 605 }, { x: 540, y: 495 }, APOTHECARY_KEEPER_SPOT];
const TREATMENT_WALK_SPEED = 1.45;

/** 그림을 불러 둘 사람들 (역참의 실내 맵에서도 쓴다) */
export const STATION_PEOPLE: StageDefinition = {
  id: 'station-people',
  preload(scene) {
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
    preloadProps(scene, 'tavern', tavernProps);
    loadStageImage(scene, 'razen-relic-die', razenDie);
  },
  create(ctx) {
    const { scene } = ctx;
    const room = ctx.mapId as StationRoomId;
    const objects = (STATION_FURNITURE[room] ?? []).map(p => placeCart(scene, `tavern-${p.name}`, p, `tavern-${p.name}`));
    const door = room === 'in-jaeneomi-tavern'
      ? placeCart(scene, 'tavern-backroom-door-closed', { ...BACKROOM_DOOR, width: 252 }, 'tavern-backroom-door') : undefined;
    const die = room === 'in-jaeneomi-backroom'
      ? placeCart(scene, 'razen-relic-die', { x: 801, y: 498, width: 38 }, 'razen-relic-die')?.setDepth(556) : undefined;
    const sync = () => {
      syncChapterFourPeople(ctx);
      if (door) {
        door.setTexture(backroomOpen(ctx.quests) ? 'tavern-backroom-door-open' : 'tavern-backroom-door-closed');
        door.setScale(252 / door.width);
      }
      die?.setVisible(razenRevealed(ctx.quests));
    };
    sync();
    return {
      sync,
      dialoguePoses: ({ npc, result }) => npc === 'razen' && result?.progressed?.id === 'station-informant' && result.state['station-informant']?.step === 8
        ? [undefined, undefined, undefined, undefined, undefined, 'die-reach', 'die-draw', 'die-palm', 'die-show', 'die-show'] : undefined,
      destroy: () => { for (const object of [...objects, door, die]) object?.destroy(); },
    } satisfies MapStage;
  },
};

/** 재너미 약방(4장의 치료소) 침대 발치: 치료받기 (로웬 치유소 침대와 같다. 저장하지 않음) */
export const APOTHECARY_BED: StageDefinition = {
  id: 'apothecary-bed',
  create(ctx) {
    let treatmentUntil: number | undefined;
    let returning = false;
    return {
      spots: () => [{ ...APOTHECARY_BED_SPOT }],
      clinicTreated() {
        const magda = ctx.npcById('magda');
        if (!magda?.setStoryAction('tend-patient')) return;
        const bed = APOTHECARY_BED_SPOT;
        if (Math.hypot(ctx.hero.x - bed.x, ctx.hero.y - bed.y) <= bed.radius) {
          magda.placeAt(APOTHECARY_TREATMENT_SPOT.x, APOTHECARY_TREATMENT_SPOT.y);
        }
        returning = false;
        treatmentUntil = ctx.now + TREATMENT_DURATION_MS;
      },
      update(now) {
        if (treatmentUntil === undefined && !returning) return;
        const magda = ctx.npcById('magda');
        if (returning && !magda?.walking) {
          returning = false;
          magda?.release();
        }
        if (treatmentUntil === undefined || now < treatmentUntil) return;
        treatmentUntil = undefined;
        if (!magda || magda.currentStoryAction !== 'tend-patient') return;
        magda.setStoryAction();
        if (magda.x !== APOTHECARY_KEEPER_SPOT.x || magda.y !== APOTHECARY_KEEPER_SPOT.y) {
          magda.walkTo(RETURN_FROM_BED, TREATMENT_WALK_SPEED);
          returning = true;
        }
      },
    };
  },
};

/** 재너미 역참: 행렬의 수레 셋, 수레를 자리로 이끄는 사람들, 초소 언덕으로 오르는 북쪽 길 막기 */
export const STATION_STAGE: StageDefinition = {
  id: 'jaeneomi-station',
  preload(scene) {
    loadStageImage(scene, CART, wagonUrl);
    loadStageImage(scene, 'jaeneomi-tavern-building', tavernExterior);
    loadStageImage(scene, 'jaeneomi-apothecary', apothecaryExterior);
    loadStageImage(scene, 'jaeneomi-station-building', stationExterior);
    loadStageImage(scene, 'jaeneomi-stable-building', stableExterior);
    loadStageImage(scene, 'jaeneomi-cottage-building', cottageExterior);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const tracks = placeCart(ctx.scene, 'side-goat-tracks', { ...GOAT_SLOPE, width: 135 }, 'station-goat-tracks')
      ?.setOrigin(.5).setDepth(-90).setVisible(scatteredNamesStep(ctx.quests) === 6);
    const carts = STATION_FAMILIES.map((_, i) =>
      placeCart(ctx.scene, CART, { ...stationCartAt(ctx.quests, i), width: STATION_CART_WIDTH, flip: i === 1 }, `station-cart-${i}`));
    const walks = (def: NpcDef) => STATION_WALKERS.has(def.id)
      ? { speed: WALK_SPEED, action: def.id === 'toma' ? 'pull-cart' : undefined } : undefined;
    let defsShown = false;
    const placeCarts = () => {
      const shown = columnAtStation(ctx.quests) && !columnLeftStation(ctx.quests);
      STATION_FAMILIES.forEach((id, i) => {
        const cart = carts[i];
        if (!cart) return;
        const npc = ctx.npcById(id);
        const spot = familySpot(ctx.quests, i);
        const at = stationCartAt(ctx.quests, i);
        // 사람이 걸어가는 동안은 수레가 사람 뒤를 따라간다(사람과 수레의 간격은 처음과 끝이 같다).
        const px = npc && ctx.isLeaving(npc) ? npc.x - (spot.x - at.x) : at.x;
        const py = npc && ctx.isLeaving(npc) ? npc.y - (spot.y - at.y) : at.y;
        // 메인 3: 행렬이 눈보라 고개로 떠나면 수레도 없다.
        if (cart.x !== px || cart.y !== py) cart.setPosition(px, py);
        if (cart.depth !== py) cart.setDepth(py);
        if (cart.visible !== shown) cart.setVisible(shown);
      });
    };
    const sync = () => {
      syncChapterFourPeople(ctx, walks);
      defsShown = true;
      tracks?.setVisible(scatteredNamesStep(ctx.quests) === 6);
      placeCarts();
    };
    return {
      sync,
      update() {
        if (!defsShown || ctx.previewing || !columnAtStation(ctx.quests) || columnLeftStation(ctx.quests)) return;
        placeCarts();
        // 새 자리까지 걸어간 사람은 그 자리에 다시 선다.
        if (STATION_FAMILIES.some(id => !ctx.npcById(id)) || !ctx.npcById('pio')) syncChapterFourPeople(ctx, walks);
      },
      exitBlock: (exit, quests) => exit.to === 'messenger-post' && !postOpen(quests)
        ? '전령 초소 언덕에 오를 일은 아직 없다'
        // 메인 3: 행렬과 함께 떠나기 전(브람과 첫 대화 전)에는 눈보라 고개로 가지 않는다.
        : exit.to === 'blizzard-pass' && !columnLeftStation(quests)
          ? '눈보라 고개는 행렬과 함께 넘는다'
          : undefined,
      destroy: () => { tracks?.destroy(); for (const c of carts) c?.destroy(); },
    } satisfies MapStage;
  },
};

/** 전령 초소 언덕: 기존 담과 동쪽 틈 위에 원화를 놓는다. */
export const POST_STAGE: StageDefinition = {
  id: 'messenger-post',
  preload(scene) {
    preloadProps(scene, 'messenger-outpost', postProps);
    loadStageImage(scene, 'post-mole-mound', moleMound);
  },
  create(ctx) {
    const { scene } = ctx;
    const place = (name: string, x: number, y: number, width: number, id = name) =>
      placeCart(scene, `messenger-outpost-${name}`, { x, y, width }, `post-${id}`);
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = [];
    POST_WALLS.forEach((wall, i) => {
      if (wall.rx >= wall.ry) {
        const count = Math.ceil(wall.rx * 2 / 240);
        const width = wall.rx * 2 / count;
        for (let j = 0; j < count; j += 1) {
          const x = wall.x - wall.rx + (j + .5) * width;
          objects.push(place('low-broken-wall', x, wall.y + wall.ry, width + 9, `wall-${i}-${j}`)?.setFlipX(j % 2 === 1));
        }
      } else {
        const count = Math.ceil(wall.ry * 2 / 70);
        for (let j = 0; j < count; j += 1) {
          const y = wall.y - wall.ry + (j + 1) * wall.ry * 2 / count;
          objects.push(place('low-broken-wall', wall.x, y, 86, `wall-${i}-${j}`)?.setFlipX(j % 2 === 1));
        }
      }
    });
    objects.push(
      place('entrance-open', POST_BREACH.x - 8, POST_BREACH.top + 54, 123),
      place('ruined-watch-post', POST_COURT.left + 73, POST_COURT.top + 42, 151),
      place('stone-debris', POST_BREACH.x + 100, POST_BREACH.bottom + 102, 105),
    );
    for (const [dx, dy] of [[70, 30], [200, 120], [-60, 230], [330, 260]] as const) {
      objects.push(placeCart(scene, 'post-mole-mound', { x: POST_BREACH.x + dx, y: POST_BREACH.bottom + dy, width: 87 }, 'post-mole-hole')?.setDepth(-40));
    }
    const box = place('dispatch-box', MESSAGE_BOX.x, MESSAGE_BOX.y, 112, 'message-box');
    objects.push(box);
    const sync = () => box?.setVisible(messageBoxThere(ctx.quests));
    sync();
    return {
      sync,
      destroy: () => { for (const object of objects) object?.destroy(); },
    } satisfies MapStage;
  },
};
