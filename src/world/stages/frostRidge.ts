import type Phaser from 'phaser';
import overturnedUrl from '../../assets/chapter4/caravan/objects/overturned-wagon.webp?url';
import wagonUrl from '../../assets/chapter4/caravan/objects/wagon.webp?url';
import rockfallUrl from '../../assets/maps/refugee-camp/camp-rockfall.webp?url';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import fireData from '../../assets/maps/pond-village/odel-campfire-frames.json';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_FOUR_CAST, PIO_RUN_PATH, campNight, campOccupied, campOpen, chapterFourNpcs, foodCartStands, refugeeStep, rockfallStands, stationOpen } from '../../story/chapterFour';
import { scatteredNamesStep } from '../../story/chapterFourSides';
import { CART_TRACKS, FOOD_CART, FOOD_CART_FOOTPRINT, OVERTURNED_CART } from '../frostRidgeRoad';
import { CAMP_BACK_TRACKS, CAMP_CARTS, CAMP_FIRE, PRACTICE_BARRICADE, ROCKFALL, ROCKFALL_FOOTPRINT, ROCKFALL_ROCKS, cartFootprint } from '../refugeeCamp';
import { propObstacles } from '../villageLayout';
import type { NpcDef } from '../npcs';
import { SNOW_PROPS_TEXTURE } from '../village';
import type { MapStage, StageDefinition } from './MapStage';

const CART_DAMAGED = 'column-overturned-wagon';
const CART_REPAIRED = 'column-wagon';
const CAMP_FIRE_TEXTURE = 'pond-campfire';
const CAMP_ROCKFALL_TEXTURE = 'camp-rockfall';
const props = import.meta.glob<string>('../../assets/chapter4/caravan/objects/*.webp', {
  eager: true, query: '?url', import: 'default',
});
function preloadColumnProps(scene: Phaser.Scene, names: readonly string[]): void {
  for (const name of names) loadOnce(scene, `column-${name}`, props[`../../assets/chapter4/caravan/objects/${name}.webp`]!);
}
function track(scene: Phaser.Scene, name: string, at: { x: number; y: number }, width: number) {
  return placeCart(scene, `column-${name}`, { ...at, width }, name)?.setOrigin(.5).setDepth(-90);
}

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
export function syncChapterFourPeople(ctx: StageContext, walkTo?: (def: NpcDef) => { speed: number; action?: string } | undefined): void {
  if (ctx.previewing) return;
  const defs = chapterFourNpcs(ctx.quests, ctx.mapId) ?? [];
  for (const npc of [...ctx.npcs]) {
    const id = npc.def.id;
    if (!CHAPTER_FOUR_PEOPLE.has(id) || ctx.isLeaving(npc)) continue;
    const def = defs.find(d => d.id === id);
    if (def && def.x === npc.def.x && def.y === npc.def.y) {
      if (def.storyAction || npc.currentStoryAction?.endsWith('-shelter') || npc.currentStoryAction === 'pio-wary') {
        if (def.storyAction !== npc.currentStoryAction) npc.setStoryAction(def.storyAction);
      }
      continue;
    }
    if (!def && id === 'pio' && ctx.mapId === 'frost-ridge-road' && refugeeStep(ctx.quests) === 3) {
      ctx.sendNpcAway(npc, PIO_RUN_PATH.map(p => ({ ...p })), 1.2);
      continue;
    }
    // 자리를 옮기는 사람은 새 자리까지 걸어간 뒤 다시 선다(다시 세우는 것은 그 맵 연출의 update가 한다).
    const walk = def && walkTo?.(def);
    if (def && walk) {
      const keepAction = !!walk.action && npc.setStoryAction(walk.action);
      ctx.sendNpcAway(npc, [{ x: def.x, y: def.y }], walk.speed, keepAction);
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
    loadOnce(scene, CART_DAMAGED, overturnedUrl);
    preloadColumnProps(scene, ['convoy-wheel-tracks', 'spare-cartwheel', 'saddlebag']);
    loadOnce(scene, CART_REPAIRED, wagonUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = [
      placeCart(ctx.scene, CART_DAMAGED, OVERTURNED_CART, 'ridge-overturned-cart'),
      track(ctx.scene, 'convoy-wheel-tracks', CART_TRACKS, 480),
      placeCart(ctx.scene, 'column-spare-cartwheel', { x: OVERTURNED_CART.x + 151, y: OVERTURNED_CART.y - 13, width: 75 }, 'ridge-cartwheel'),
      placeCart(ctx.scene, 'column-saddlebag', { x: OVERTURNED_CART.x - 125, y: OVERTURNED_CART.y + 5, width: 66 }, 'ridge-saddlebag'),
    ];
    if (foodCartStands(ctx.quests)) {
      objects.push(placeCart(ctx.scene, CART_REPAIRED, { ...FOOD_CART, flip: true }, 'ridge-food-cart'));
      ctx.addObstacles([{ ...FOOD_CART_FOOTPRINT }]);
    }
    const ravine = ctx.scene.children.getByName('village-prop-blocked-ravine') as Phaser.GameObjects.Image | null;
    const syncRavine = () => {
      // 노인이 빠져나온 뒤에는 쓰러진 소나무 대신 눈 덮인 바위만 남는다(이 맵이 불러 두는 소품 시트).
      if (ravine?.texture.key === 'side-blocked-ravine' && (scatteredNamesStep(ctx.quests) ?? 0) > 2) {
        const width = ravine.displayWidth;
        ravine.setTexture(SNOW_PROPS_TEXTURE, 'boulders').setScale(width / ravine.width);
      }
    };
    syncRavine();
    return {
      sync: () => { syncChapterFourPeople(ctx); syncRavine(); },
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
    loadOnce(scene, CART_REPAIRED, wagonUrl);
    loadOnce(scene, CAMP_FIRE_TEXTURE, fireUrl);
    loadOnce(scene, CAMP_ROCKFALL_TEXTURE, rockfallUrl);
    preloadColumnProps(scene, ['handcart-wheel-track', 'barricade-intact', 'barricade-cracked', 'barricade-collapsed', 'bundles', 'tent', 'water-cask']);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const { scene } = ctx;
    const occupied = campOccupied(ctx.quests);
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = occupied
      ? CAMP_CARTS.map((cart, i) => placeCart(scene, CART_REPAIRED, cart, `camp-cart-${i}`))
      : [];
    if (occupied) {
      ctx.addObstacles(CAMP_CARTS.map(cartFootprint));
      objects.push(
        track(scene, 'handcart-wheel-track', CAMP_BACK_TRACKS, 300),
        placeCart(scene, 'column-tent', { x: CAMP_CARTS[0]!.x - 30, y: CAMP_CARTS[0]!.y - 65, width: 218 }, 'camp-tent'),
        placeCart(scene, 'column-bundles', { x: CAMP_CARTS[1]!.x - 100, y: CAMP_CARTS[1]!.y + 18, width: 86 }, 'camp-bundles'),
        placeCart(scene, 'column-water-cask', { x: CAMP_CARTS[2]!.x + 82, y: CAMP_CARTS[2]!.y - 15, width: 66 }, 'camp-water-cask'),
      );
    }
    if (scene.textures.exists(CAMP_FIRE_TEXTURE)) {
      const texture = scene.textures.get(CAMP_FIRE_TEXTURE);
      for (const f of fireData.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
      const fire = fireData.frames[occupied ? 1 : 0]!;
      const image = scene.add.image(CAMP_FIRE.x, CAMP_FIRE.y, CAMP_FIRE_TEXTURE, fire.name).setOrigin(fire.originX, fire.originY)
        .setDepth(CAMP_FIRE.y).setScale(.36).setName('camp-fire');
      if (occupied) {
        scene.tweens.add({ targets: image, scaleX: .378, scaleY: .344, alpha: .92, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      }
      objects.push(image);
    }
    // 동쪽 길을 막은 바위 더미: 밤새 무너진 뒤(단계 11)부터 치우기 전까지 그리고 막는다(치우면 맵을 다시 열어 없앤다).
    if (rockfallStands(ctx.quests)) {
      objects.push(placeCart(scene, CAMP_ROCKFALL_TEXTURE, { x: ROCKFALL.x, y: ROCKFALL.y + 100, width: 470 }, 'camp-rockfall'));
      ctx.addObstacles([...propObstacles(ROCKFALL_ROCKS), { ...ROCKFALL_FOOTPRINT }]);
    }
    const barricade = placeCart(scene, 'column-barricade-intact', { ...PRACTICE_BARRICADE, width: 269 }, 'camp-barricade');
    objects.push(barricade);
    const syncBarricade = () => barricade?.setVisible(campOccupied(ctx.quests) && (refugeeStep(ctx.quests) ?? 0) <= 12);
    syncBarricade();
    return {
      sync: () => { syncChapterFourPeople(ctx); syncBarricade(); },
      inspectionLine(spot, index) {
        if (spot !== 'practice-barricade' || !barricade) return;
        barricade.setTexture(`column-barricade-${index < 2 ? 'intact' : index === 2 ? 'cracked' : 'collapsed'}`);
        barricade.setScale(269 / barricade.width);
      },
      dialoguePoses({ npc, result }) {
        if (npc === 'bram' && result?.progressed?.id === 'station-informant' && result.state['station-informant']?.step === 1) {
          return ['bram-halt', 'bram-forward', 'bram-relax'];
        }
        if (npc !== 'deserter-a' || result?.progressed?.id !== 'refugee-column') return;
        ctx.npcById('deserter-b')?.setStoryAction('surrender');
        ctx.npcById('deserter-c')?.setStoryAction('surrender');
        return ['surrender'];
      },
      // 4장 메인 1~2: 야간 모닥불(campNight) 중에는 서쪽 길로 나가지 않고, 행렬 출발 전에는 동쪽 역참으로 가지 않는다.
      exitBlock: (exit, quests) => exit.to === 'frost-ridge-road' && campNight(quests)
        ? '어두워져 산길로 내려갈 수 없다 · 야영지 사람들과 밤을 보내자'
        : exit.to === 'jaeneomi-station' && !stationOpen(quests)
          ? '행렬이 떠날 채비를 마치면 함께 고개를 넘는다'
          : undefined,
      destroy: () => { for (const o of objects) o?.destroy(); },
    } satisfies MapStage;
  },
};
