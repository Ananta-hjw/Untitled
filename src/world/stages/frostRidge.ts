// 4장 메인 1 「행렬의 뒤」의 맵 연출 (docs/story-chapter4.md): 서릿재 고갯길과 피난민 야영지.
// 수레(뒤집힌 수레, 식량 수레, 야영지 수레 셋)는 페른의 수레 그림을, 모닥불은 연못골 모닥불 그림을 빌린다.
// 나무 바리케이드는 아직 그림이 없어 코드로 그린다. 동쪽 길의 바위 더미는 무너진 아침부터 치우기 전까지만 그리고 막는다. 사람들은 단계마다 chapterFourNpcs가 고르고 여기서 맞춘다.
import type Phaser from 'phaser';
import fernCartDamagedUrl from '../../assets/village/rowen/fern-cart-damaged.webp?url';
import fernCartRepairedUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import fireData from '../../assets/maps/pond-village/odel-campfire-frames.json';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_FOUR_CAST, PIO_RUN_PATH, campOccupied, campOpen, chapterFourNpcs, foodCartStands, refugeeStep, rockfallStands, stationOpen } from '../../story/chapterFour';
import { FOOD_CART, FOOD_CART_FOOTPRINT, OVERTURNED_CART } from '../frostRidgeRoad';
import { CAMP_CARTS, CAMP_FIRE, PRACTICE_BARRICADE, ROCKFALL_FOOTPRINT, ROCKFALL_ROCKS, cartFootprint } from '../refugeeCamp';
import { propObstacles } from '../villageLayout';
import type { NpcDef } from '../npcs';
import type { MapStage, StageDefinition } from './MapStage';

const CART_DAMAGED = 'fern-cart-damaged';
const CART_REPAIRED = 'fern-cart-repaired';
const CAMP_FIRE_TEXTURE = 'pond-campfire';
/** 피오가 늑대를 피해 달아나는 길 (수레 → 고개 위 동쪽, 행렬 쪽) */
const CHAPTER_FOUR_PEOPLE = new Set<string>(CHAPTER_FOUR_CAST.map(d => d.id));

function loadOnce(scene: Phaser.Scene, key: string, url: string): void {
  if (!scene.textures.exists(key)) scene.load.image(key, url);
}

/** 수레 그림 하나를 발 위치에 맞춰 놓는다 (그림이 없으면 건너뛴다) */
function placeCart(scene: Phaser.Scene, key: string, cart: { x: number; y: number; width: number; flip?: boolean }, name: string): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(key)) return undefined;
  const image = scene.add.image(cart.x, cart.y, key).setOrigin(.5, 1).setDepth(cart.y).setName(name).setFlipX(!!cart.flip);
  return image.setScale(cart.width / image.width);
}

/**
 * 4장 사람들을 단계에 맞춘다(맵을 다시 열지 않는다). 수레 밑의 피오는 말을 마치면 고개 위로 달아난다.
 * 그 밖에는 자리가 바뀐 사람은 다시 세우고, 없어진 사람은 치운다.
 */
export function syncChapterFourPeople(ctx: StageContext, walkTo?: (def: NpcDef) => number | undefined): void {
  if (ctx.previewing) return;
  const defs = chapterFourNpcs(ctx.quests, ctx.mapId) ?? [];
  for (const npc of [...ctx.npcs]) {
    const id = npc.def.id;
    if (!CHAPTER_FOUR_PEOPLE.has(id) || ctx.isLeaving(npc)) continue;
    const def = defs.find(d => d.id === id);
    if (def && def.x === npc.def.x && def.y === npc.def.y) continue;
    if (!def && id === 'pio' && ctx.mapId === 'frost-ridge-road' && refugeeStep(ctx.quests) === 3) {
      ctx.sendNpcAway(npc, PIO_RUN_PATH.map(p => ({ ...p })), 1.2);
      continue;
    }
    // 자리를 옮기는 사람은 새 자리까지 걸어간 뒤 다시 선다(다시 세우는 것은 그 맵 연출의 update가 한다).
    const speed = def && walkTo?.(def);
    if (def && speed) {
      ctx.sendNpcAway(npc, [{ x: def.x, y: def.y }], speed);
      continue;
    }
    ctx.removeNpc(npc);
  }
  for (const def of defs) if (!ctx.npcById(def.id)) ctx.addNpc(def);
}

/** 서릿재 고갯길: 뒤집힌 수레와 식량 수레, 단계마다 바뀌는 사람들 */
export { loadOnce as loadStageImage, placeCart };

export const FROST_RIDGE_STAGE: StageDefinition = {
  id: 'frost-ridge',
  preload(scene) {
    loadOnce(scene, CART_DAMAGED, fernCartDamagedUrl);
    loadOnce(scene, CART_REPAIRED, fernCartRepairedUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = [
      placeCart(ctx.scene, CART_DAMAGED, OVERTURNED_CART, 'ridge-overturned-cart'),
    ];
    if (foodCartStands(ctx.quests)) {
      objects.push(placeCart(ctx.scene, CART_REPAIRED, { ...FOOD_CART, flip: true }, 'ridge-food-cart'));
      ctx.addObstacles([{ ...FOOD_CART_FOOTPRINT }]);
    }
    return {
      sync: () => syncChapterFourPeople(ctx),
      // 서리갈기 곰을 쓰러뜨리기 전에는 행렬의 야영지로 미리 넘어가지 않는다.
      exitBlock: (exit, quests) => exit.to === 'refugee-camp' && !campOpen(quests)
        ? '아직 고갯길 앞을 가로막은 일을 해결해야 한다'
        : undefined,
      destroy: () => { for (const o of objects) o?.destroy(); },
    } satisfies MapStage;
  },
};

/** 피난민 야영지: 모닥불과 둘러선 수레 셋, 늑대를 막는 나무 바리케이드(풀어 지렛대로 쓴 뒤 치운다), 단계마다 바뀌는 사람들 */
export const REFUGEE_CAMP_STAGE: StageDefinition = {
  id: 'refugee-camp',
  preload(scene) {
    loadOnce(scene, CART_REPAIRED, fernCartRepairedUrl);
    loadOnce(scene, CAMP_FIRE_TEXTURE, fireUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const { scene } = ctx;
    const occupied = campOccupied(ctx.quests);
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = occupied
      ? CAMP_CARTS.map((cart, i) => placeCart(scene, CART_REPAIRED, cart, `camp-cart-${i}`))
      : [];
    if (occupied) ctx.addObstacles(CAMP_CARTS.map(cartFootprint));
    if (scene.textures.exists(CAMP_FIRE_TEXTURE)) {
      const texture = scene.textures.get(CAMP_FIRE_TEXTURE);
      for (const f of fireData.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
      const fire = fireData.frames[occupied ? 1 : 0]!;
      objects.push(scene.add.image(CAMP_FIRE.x, CAMP_FIRE.y, CAMP_FIRE_TEXTURE, fire.name).setOrigin(fire.originX, fire.originY)
        .setDepth(CAMP_FIRE.y).setScale(.36).setName('camp-fire'));
    }
    // 동쪽 길을 막은 바위 더미: 밤새 무너진 뒤(단계 11)부터 치우기 전까지 그리고 막는다(치우면 맵을 다시 열어 없앤다).
    if (rockfallStands(ctx.quests)) {
      for (const rock of ROCKFALL_ROCKS) {
        const image = scene.add.image(rock.x, rock.y, 'village-props', rock.frame).setOrigin(.5, 1).setDepth(rock.y).setName(`camp-rockfall-${rock.frame}`);
        objects.push(image.setScale(rock.width / image.width));
      }
      ctx.addObstacles([...propObstacles(ROCKFALL_ROCKS), { ...ROCKFALL_FOOTPRINT }]);
    }
    const barricade = drawBarricade(scene);
    objects.push(barricade);
    const syncBarricade = () => barricade.setVisible(campOccupied(ctx.quests) && (refugeeStep(ctx.quests) ?? 0) <= 12);
    syncBarricade();
    return {
      sync: () => { syncChapterFourPeople(ctx); syncBarricade(); },
      // 4장 메인 2: 행렬과 함께 떠나기 전(브람과 첫 대화 전)에는 동쪽 길로 재너미 역참에 가지 않는다.
      exitBlock: (exit, quests) => exit.to === 'jaeneomi-station' && !stationOpen(quests)
        ? '행렬이 떠날 채비를 마치면 함께 고개를 넘는다'
        : undefined,
      destroy: () => { for (const o of objects) o?.destroy(); },
    } satisfies MapStage;
  },
};

/** 통나무를 엮어 세운 바리케이드 (그림이 생기기 전까지 코드로 그린다) */
function drawBarricade(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const { x, y } = PRACTICE_BARRICADE;
  const g = scene.add.graphics().setDepth(y).setName('camp-barricade');
  g.fillStyle(0x000000, .18).fillEllipse(x, y, 230, 40);
  for (let i = 0; i < 5; i++) {
    const lx = x - 100 + i * 50;
    g.fillStyle(0x6d4a2e, 1).fillRoundedRect(lx - 16, y - 150 + (i % 2) * 14, 32, 150 - (i % 2) * 14, 8);
    g.fillStyle(0x8a6240, 1).fillEllipse(lx, y - 150 + (i % 2) * 14, 32, 14);
  }
  g.fillStyle(0x5a3b24, 1).fillRoundedRect(x - 130, y - 110, 260, 22, 8).fillRoundedRect(x - 130, y - 56, 260, 22, 8);
  return g;
}
