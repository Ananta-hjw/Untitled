// 5장 메인 1 「백합의 문」과 메인 2 「흐려진 샘」의 맵 연출 (docs/story-chapter5.md, story/chapterFive.ts).
// 갈림길 남동쪽 출구, 백합 순례길의 쫓기는 순례 수레, 하얀 샘 성읍의 화톳불과 치유원 문, 치유원 마당의 사람들과 흐려진 샘물 대야,
// 샘의 근원의 물과 뿌리·수련 소품.
import type Phaser from 'phaser';
import pilgrimCartUrl from '../../assets/maps/lily-pilgrim-road/objects/pilgrim-cart.webp?url';
import pilgrimInnUrl from '../../assets/maps/white-spring-town/objects/pilgrim-inn.webp?url';
import pilgrimOutfitterUrl from '../../assets/maps/white-spring-town/objects/pilgrim-outfitter.webp?url';
import townHallUrl from '../../assets/maps/white-spring-town/objects/town-hall.webp?url';
import townHouseAUrl from '../../assets/maps/white-spring-town/objects/town-house-a.webp?url';
import townHouseBUrl from '../../assets/maps/white-spring-town/objects/town-house-b.webp?url';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import healingArtUrl from '../../assets/chapter4/mirel/healing-effects.webp?url';
import healingAtlas from '../../assets/chapter4/mirel/healing-effects-frames.json';
import { MIREL_SUPPORT_ART, preloadBossEffect } from '../../combat/bossEffectArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  CHAPTER_FIVE_CAST, CHAPTER_FIVE_PEOPLE, chapterFiveNpcs, cloudedSpringDone, cloudedSpringStep, hospiceOpen, lilyRoadOpen,
  mirelTreating, pilgrimCartStands, springOpen,
} from '../../story/chapterFive';
import { preloadSpringSourceArt, SpringSourceArt } from '../springSourceArt';
import { FLOWER_LETTERS_QUEST, herbGardenOpen, herbGardenStep } from '../../story/chapterFiveSides';
import { HERB_ROWS, HERB_SHED_TEXTURE, OLD_LILY_LAMP_TEXTURE, WITHERED_ROWS } from '../lilyHerbGarden';
import healthyRowUrl from '../../assets/maps/lily-herb-garden/objects/row-healthy.webp?url';
import witheredRowUrl from '../../assets/maps/lily-herb-garden/objects/row-withered.webp?url';
import clearedRowUrl from '../../assets/maps/lily-herb-garden/objects/row-cleared.webp?url';
import herbShedUrl from '../../assets/maps/lily-herb-garden/objects/herb-shed.webp?url';
import oldLilyLampUrl from '../../assets/maps/lily-herb-garden/objects/old-lily-lamp.webp?url';
import { PILGRIM_CART, pilgrimCartFootprint } from '../lilyPilgrimRoad';
import { TOWN_INN_FIRE, WHITE_SPRING_TOWN } from '../whiteSpringTown';
import { preloadFerryInterior } from '../ferryVillageArt';
import { FIRE, placeFire } from './blizzardPass';
import { CLOUDED_BASIN, MIREL_TREATING, TREATED_PATIENT, WHITE_SPRING_FILES, whiteSpringTexture } from '../whiteSpringHospice';
import type { WhiteSpringPropId } from '../villageLayout';
import { loadStageImage, placeCart } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'white-spring-pilgrim-cart';
const HOSPICE_HEALING_ART = 'mirel-healing-art';
const whiteSpringUrls = import.meta.glob<string>('../../assets/chapter4/white-spring/**/*.webp', {
  eager: true, query: '?url', import: 'default',
});

/**
 * 5장 사람들을 단계에 맞춘다(맵을 다시 열지 않는다): 자리가 바뀐 사람은 다시 세우고, 없어진 사람은 치운다.
 */
function syncChapterFivePeople(ctx: StageContext): void {
  if (ctx.previewing) return;
  const defs = chapterFiveNpcs(ctx.quests, ctx.mapId) ?? [];
  for (const npc of [...ctx.npcs]) {
    const id = npc.def.id;
    if (!CHAPTER_FIVE_PEOPLE.has(id) || ctx.isLeaving(npc)) continue;
    const def = defs.find(d => d.id === id);
    if (def && def.x === npc.def.x && def.y === npc.def.y && def.storyAction === npc.def.storyAction) continue;
    ctx.removeNpc(npc);
  }
  for (const def of defs) if (!ctx.npcById(def.id)) ctx.addNpc(def);
}

const preloadCast = (scene: Phaser.Scene) => preloadNpcs(scene, [...CHAPTER_FIVE_CAST]);

/** 하얀 샘 갈림길: 이정표를 살펴보기 전에는 남동쪽 하얀 샘 길로 나서지 않는다 */
export const FORK_LILY_GATE: StageDefinition = {
  id: 'fork-lily-gate',
  create: () => ({
    exitBlock: (exit, quests) => exit.to === 'lily-pilgrim-road' && !lilyRoadOpen(quests)
      ? '남동쪽 이정표부터 살펴보자'
      : undefined,
  }),
};

/** 백합 순례길: 권속에게 쫓기는 순례 수레(단계 1~2), 수레의 사제 */
export const LILY_ROAD_STAGE: StageDefinition = {
  id: 'lily-pilgrim-road',
  preload(scene) {
    loadStageImage(scene, CART, pilgrimCartUrl);
    preloadCast(scene);
  },
  create(ctx) {
    const { scene } = ctx;
    const cart = placeCart(scene, CART, PILGRIM_CART, 'pilgrim-cart');
    let cartBlocked: boolean | undefined;
    const syncCart = () => {
      const present = pilgrimCartStands(ctx.quests);
      cart?.setVisible(present);
      if (cartBlocked !== present) {
        cartBlocked = present;
        ctx.setObstacles(present ? [pilgrimCartFootprint(PILGRIM_CART)] : []);
      }
    };
    syncCart();
    return {
      sync: () => { syncChapterFivePeople(ctx); syncCart(); },
      destroy: () => { cart?.destroy(); },
    } satisfies MapStage;
  },
};

/** 하얀 샘 성읍: 순례자 여관 앞 화톳불, 대장장이의 노천 모루(나루 실내 소품 그림), 문지기가 증표를 보기 전에는 치유원으로 오르지 않는다 */
export const WHITE_SPRING_TOWN_STAGE: StageDefinition = {
  id: 'white-spring-town',
  preload(scene) {
    loadStageImage(scene, FIRE, fireUrl);
    loadStageImage(scene, 'white-spring-pilgrim-inn', pilgrimInnUrl);
    loadStageImage(scene, 'white-spring-pilgrim-outfitter', pilgrimOutfitterUrl);
    loadStageImage(scene, 'white-spring-town-hall', townHallUrl);
    loadStageImage(scene, 'white-spring-town-house-a', townHouseAUrl);
    loadStageImage(scene, 'white-spring-town-house-b', townHouseBUrl);
    preloadFerryInterior(scene, WHITE_SPRING_TOWN.props.filter(p => p.texture?.startsWith('ferry-interior-')));
    preloadCast(scene);
  },
  create(ctx) {
    const fire = placeFire(ctx.scene, TOWN_INN_FIRE, 'white-spring-inn-fire');
    return {
      sync: () => syncChapterFivePeople(ctx),
      exitBlock: (exit, quests) => {
        if (exit.to === 'white-spring-hospice' && !hospiceOpen(quests)) return '치유원 문은 외부인에게 닫혀 있다';
        // 서브 2 「백합 수도회의 약초밭」을 받기 전에는 동문 밖 수도회 밭에 갈 일이 없다.
        if (exit.to === 'lily-herb-garden' && !herbGardenOpen(quests)) return '동문 밖은 수도회의 약초밭이다. 함부로 들어가지 말자';
        return undefined;
      },
      destroy: () => { fire?.destroy(); },
    } satisfies MapStage;
  },
};

/** 순례자 여관 안: 카운터 뒤의 여관 안주인 (가구와 바닥은 맵이 빌린 나루 여관 그림) */
export const WHITE_SPRING_INN_STAGE: StageDefinition = {
  id: 'white-spring-inn',
  preload: preloadCast,
  create: ctx => ({ sync: () => syncChapterFivePeople(ctx) }) satisfies MapStage,
};

/** 흐려진(또는 맑아진) 샘물 대야: 돌 테두리 안의 물 */
function drawBasin(g: Phaser.GameObjects.Graphics, clear: boolean): void {
  const { x, y } = CLOUDED_BASIN;
  g.clear();
  g.fillStyle(0x000000, .18).fillEllipse(x, y + 6, 104, 34);
  g.fillStyle(0x9a958a, 1).fillEllipse(x, y - 8, 96, 40);
  g.fillStyle(0xc9c3b4, 1).fillEllipse(x, y - 12, 88, 32);
  g.fillStyle(clear ? 0x9fd8ef : 0xc7c9bd, 1).fillEllipse(x, y - 13, 70, 22);
  if (!clear) {
    // 뿌연 물에 떠 있는 금빛 꽃가루와 바닥의 검은 뿌리털
    g.fillStyle(0xe6c35a, .8).fillCircle(x - 14, y - 16, 2.5).fillCircle(x + 9, y - 11, 2).fillCircle(x + 20, y - 17, 2);
    g.lineStyle(1.5, 0x2c2a26, .55).lineBetween(x - 20, y - 9, x - 4, y - 13).lineBetween(x - 4, y - 13, x + 8, y - 8);
  } else {
    g.fillStyle(0xffffff, .7).fillEllipse(x - 12, y - 16, 18, 4);
  }
}

/** 치유원 마당: 치유원 건물과 마당 침상(맵 소품, 여기서 불러 둔다), 사람들, 미렐의 손끝에 번지는 흰 빛 */
export const WHITE_SPRING_HOSPICE_STAGE: StageDefinition = {
  id: 'white-spring-hospice',
  preload(scene) {
    loadStageImage(scene, HOSPICE_HEALING_ART, healingArtUrl);
    for (const [id, file] of Object.entries(WHITE_SPRING_FILES) as Array<[WhiteSpringPropId, string]>) {
      loadStageImage(scene, whiteSpringTexture(id), whiteSpringUrls[`../../assets/chapter4/white-spring/${file}.webp`]!);
    }
    preloadCast(scene);
  },
  create(ctx) {
    const texture = ctx.scene.textures.get(HOSPICE_HEALING_ART);
    const scale = texture.getSourceImage().width / 1254;
    for (const f of healingAtlas.frames) {
      if (!texture.has(f.name)) texture.add(f.name, 0, f.x * scale, f.y * scale, f.w * scale, f.h * scale);
    }
    const glow = ctx.scene.add.image((TREATED_PATIENT.x * 2 + MIREL_TREATING.x) / 3, TREATED_PATIENT.y - 65,
      HOSPICE_HEALING_ART, 'heal-0').setDisplaySize(130, 130).setDepth(TREATED_PATIENT.y + 2).setName('mirel-healing-glow');
    // 약초실 앞 샘물 대야 (메인 2부터): 맑아지기 전에는 뿌옇다.
    const basin = ctx.scene.add.graphics().setDepth(CLOUDED_BASIN.y).setName('clouded-basin');
    let basinState: 'none' | 'clouded' | 'clear' | undefined;
    const syncBasin = () => {
      const state = cloudedSpringStep(ctx.quests) === undefined ? 'none' : cloudedSpringDone(ctx.quests) ? 'clear' : 'clouded';
      if (state === basinState) return;
      basinState = state;
      if (state === 'none') basin.clear();
      else drawBasin(basin, state === 'clear');
      ctx.setObstacles(state === 'none' ? [] : [{ x: CLOUDED_BASIN.x, y: CLOUDED_BASIN.y - 8, rx: 48, ry: 20 }]);
    };
    syncBasin();
    return {
      sync: () => { syncChapterFivePeople(ctx); syncBasin(); },
      dialoguePoses({ npc, result }) {
        // 연못골 편지를 만나는 줄에서 손을 멈추고, 대화가 끝나면 기본 자세로 돌아간다.
        if (npc !== 'mirel' || result?.progressed?.id !== FLOWER_LETTERS_QUEST || result.state[FLOWER_LETTERS_QUEST]?.step !== 1) return;
        return [undefined, 'letters-open', 'letters-open', 'letters-turn', 'letters-pause'];
      },
      exitBlock: (exit, quests) => exit.to === 'spring-source' && !springOpen(quests)
        ? '치유원 뒤편 샘의 근원… 지금은 오를 일이 없다'
        : undefined,
      update(now) {
        glow.setVisible(mirelTreating(ctx.quests));
        if (glow.visible) glow.setFrame(healingAtlas.frames[Math.floor(now / 360) % healingAtlas.frames.length]!.name)
          .setAlpha(0.74 + 0.23 * Math.sin(now / 380));
      },
      destroy: () => { glow.destroy(); basin.destroy(); },
    } satisfies MapStage;
  },
};

/** 샘의 근원: 뿌리 조사·수련 어미·샘 복구 단계에 맞춰 전용 소품과 물을 바꾼다. */
export const SPRING_SOURCE_STAGE: StageDefinition = {
  id: 'spring-source',
  preload(scene) {
    preloadCast(scene);
    preloadBossEffect(scene, MIREL_SUPPORT_ART);
    preloadSpringSourceArt(scene);
  },
  create(ctx) {
    const art = new SpringSourceArt(ctx.scene);
    art.sync(cloudedSpringStep(ctx.quests));
    art.update(0);
    return {
      sync(quests) {
        syncChapterFivePeople(ctx);
        art.sync(cloudedSpringStep(quests));
      },
      update: now => art.update(now),
      destroy: () => art.destroy(),
    } satisfies MapStage;
  },
};

const HERB_GARDEN_ART = {
  'herb-row-healthy': healthyRowUrl,
  'herb-row-withered': witheredRowUrl,
  'herb-row-cleared': clearedRowUrl,
  [HERB_SHED_TEXTURE]: herbShedUrl,
  [OLD_LILY_LAMP_TEXTURE]: oldLilyLampUrl,
};

/** 백합 약초밭: 조사로 뿌리털을 걷어 낸 두 이랑의 오른쪽만 새싹 그림으로 바꾼다. */
export const HERB_GARDEN_STAGE: StageDefinition = {
  id: 'lily-herb-garden',
  preload(scene) {
    for (const [key, url] of Object.entries(HERB_GARDEN_ART)) loadStageImage(scene, key, url);
  },
  create(ctx) {
    const { left, width, top, gap, count } = HERB_ROWS;
    const half = width / 2;
    const farRows: Phaser.GameObjects.Image[] = [];
    const rows = Array.from({ length: count }, (_, row) => {
      const y = top + gap * row;
      const affected = WITHERED_ROWS.includes(row);
      const near = ctx.scene.add.image(left, y, 'herb-row-healthy').setOrigin(0, .5)
        .setDepth(-58).setName(`herb-garden-row-${row}-west`);
      const far = ctx.scene.add.image(left + half, y, affected ? 'herb-row-withered' : 'herb-row-healthy')
        .setOrigin(0, .5).setDepth(-58).setName(`herb-garden-row-${row}-east`);
      if (affected) farRows.push(far);
      else far.setFlipX(true);
      if (row % 2) near.setFlipX(true);
      return [near, far];
    });

    let lastTexture: string | undefined;
    const sync = (quests: StageContext['quests']) => {
      const step = herbGardenStep(quests);
      const texture = step !== undefined && step > 1 ? 'herb-row-cleared' : 'herb-row-withered';
      if (lastTexture === texture) return;
      lastTexture = texture;
      for (const row of farRows) row.setTexture(texture);
    };
    sync(ctx.quests);
    return { sync, destroy: () => { for (const row of rows.flat()) row.destroy(); } } satisfies MapStage;
  },
};
