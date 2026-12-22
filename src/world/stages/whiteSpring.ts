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
import healingHerbUrl from '../../assets/chapter5/white-spring/healing-herb.webp?url';
import healingArtUrl from '../../assets/chapter4/mirel/healing-effects.webp?url';
import healingAtlas from '../../assets/chapter4/mirel/healing-effects-frames.json';
import mirelStumbleUrl from '../../assets/characters/mirel/courtyard-stumble.webp?url';
import mirelStumbleAtlas from '../../assets/characters/mirel/courtyard-stumble-frames.json';
import { MIREL_SUPPORT_ART, preloadBossEffect } from '../../combat/bossEffectArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  CHAPTER_FIVE_CAST, CHAPTER_FIVE_PEOPLE, MIREL, chapterFiveNpcs, cloudedSpringStep, hospiceOpen, lilyRoadOpen,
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
import { TOWN_INN_FIRE, WHITE_SPRING_HALL_MAP, WHITE_SPRING_INN_MAP } from '../whiteSpringTown';
import { FIRE, placeFire } from './blizzardPass';
import { COURTYARD_BED_WIDTH, MIREL_TREATING, TEMPORARY_COURTYARD_BEDS, TREATED_PATIENT, WHITE_SPRING_FILES, whiteSpringTexture } from '../whiteSpringHospice';
import type { WhiteSpringPropId } from '../villageLayout';
import { loadStageImage, placeCart } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'white-spring-pilgrim-cart';
const HOSPICE_STUMBLE_ART = 'mirel-courtyard-stumble';
const HOSPICE_GLOW_FADE_MS = 440;
const HOSPICE_STUMBLE_FIRST_LINE = 2;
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

/** 하얀 샘 성읍: 순례자 여관 앞 화톳불, 문지기가 증표를 보기 전에는 치유원으로 오르지 않는다 */
export const WHITE_SPRING_TOWN_STAGE: StageDefinition = {
  id: 'white-spring-town',
  preload(scene) {
    loadStageImage(scene, FIRE, fireUrl);
    loadStageImage(scene, 'white-spring-pilgrim-inn', pilgrimInnUrl);
    loadStageImage(scene, 'white-spring-pilgrim-outfitter', pilgrimOutfitterUrl);
    loadStageImage(scene, 'white-spring-town-hall', townHallUrl);
    loadStageImage(scene, 'white-spring-town-house-a', townHouseAUrl);
    loadStageImage(scene, 'white-spring-town-house-b', townHouseBUrl);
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

const townInteriorUrls = import.meta.glob<string>('../../assets/maps/white-spring-town/interiors/objects/*.webp', {
  eager: true, query: '?url', import: 'default',
});

function preloadTownFurniture(scene: Phaser.Scene, map: typeof WHITE_SPRING_INN_MAP): void {
  for (const prop of map.props) {
    const texture = prop.texture;
    if (!texture?.startsWith('white-spring-')) continue;
    const file = texture.slice('white-spring-'.length);
    loadStageImage(scene, texture, townInteriorUrls[`../../assets/maps/white-spring-town/interiors/objects/${file}.webp`]!);
  }
}

export const WHITE_SPRING_INN_STAGE: StageDefinition = {
  id: 'white-spring-inn',
  preload(scene) {
    preloadTownFurniture(scene, WHITE_SPRING_INN_MAP);
    preloadCast(scene);
  },
  create: ctx => ({ sync: () => syncChapterFivePeople(ctx) }) satisfies MapStage,
};

export const WHITE_SPRING_HALL_STAGE: StageDefinition = {
  id: 'white-spring-town-hall',
  preload: scene => preloadTownFurniture(scene, WHITE_SPRING_HALL_MAP),
  create: () => ({}),
};

const HOSPICE_STORY_ART = {
  'white-spring-healing-herb': healingHerbUrl,
};

/** 치유원 마당: 치유원 건물과 마당 침상(맵 소품, 여기서 불러 둔다), 사람들, 미렐의 손끝에 번지는 흰 빛 */
export const WHITE_SPRING_HOSPICE_STAGE: StageDefinition = {
  id: 'white-spring-hospice',
  preload(scene) {
    loadStageImage(scene, HOSPICE_HEALING_ART, healingArtUrl);
    loadStageImage(scene, HOSPICE_STUMBLE_ART, mirelStumbleUrl);
    for (const [key, url] of Object.entries(HOSPICE_STORY_ART)) loadStageImage(scene, key, url);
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
    const stumbleTexture = ctx.scene.textures.get(HOSPICE_STUMBLE_ART);
    for (const frame of mirelStumbleAtlas.frames) {
      if (!stumbleTexture.has(frame.name)) stumbleTexture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
    }
    const stumble = ctx.scene.add.image(MIREL_TREATING.x - 35, MIREL_TREATING.y,
      HOSPICE_STUMBLE_ART, mirelStumbleAtlas.frames[0]!.name)
      .setScale(MIREL.height / mirelStumbleAtlas.bodyHeight).setFlipX(true)
      .setDepth(MIREL_TREATING.y).setName(HOSPICE_STUMBLE_ART).setVisible(false);
    const pairedActors = ['mirel', 'lily-abbess'] as const;
    let glowAlphaAtFall = 0;
    let fadeElapsed = 0;
    const endStumble = () => {
      if (!stumble.visible) return;
      stumble.setVisible(false);
      for (const id of pairedActors) ctx.npcById(id)?.setVisible(true);
    };

    // 환자가 몰린 날에만 쓰는 임시 침상과 충돌 범위.
    const temporaryBeds = TEMPORARY_COURTYARD_BEDS.map((at, index) => placeCart(ctx.scene, 'white-spring-bed',
      { ...at, width: COURTYARD_BED_WIDTH }, `hospice-courtyard-bed-${index}`));
    const syncProps = () => {
      const treating = mirelTreating(ctx.quests);
      for (const bed of temporaryBeds) bed?.setVisible(treating);
      ctx.setObstacles(treating ? TEMPORARY_COURTYARD_BEDS.map(at => ({ ...at, rx: 86, ry: 34 })) : []);
    };
    syncProps();
    return {
      sync: () => {
        if (!mirelTreating(ctx.quests)) endStumble();
        syncChapterFivePeople(ctx);
        syncProps();
      },
      inspectionLine(spot, index) {
        if (spot !== 'hospice-healing' || index < HOSPICE_STUMBLE_FIRST_LINE) return;
        if (!stumble.visible) {
          for (const id of pairedActors) ctx.npcById(id)?.setVisible(false);
          glowAlphaAtFall = glow.alpha;
          fadeElapsed = 0;
        }
        const frameIndex = Math.min(index - HOSPICE_STUMBLE_FIRST_LINE, mirelStumbleAtlas.frames.length - 1);
        const frame = mirelStumbleAtlas.frames[frameIndex]!;
        stumble.setFrame(frame.name).setOrigin(1 - frame.originX, frame.originY).setVisible(true);
      },
      dialogueUpdate(elapsedMs) {
        if (!stumble.visible || !glow.visible) return;
        fadeElapsed += elapsedMs;
        const opacity = Math.max(0, 1 - fadeElapsed / HOSPICE_GLOW_FADE_MS);
        glow.setAlpha(glowAlphaAtFall * opacity).setVisible(opacity > 0);
      },
      dialoguePoses({ npc, result }) {
        // 연못골 편지를 만나는 줄에서 손을 멈추고, 대화가 끝나면 기본 자세로 돌아간다.
        if (npc !== 'mirel' || result?.progressed?.id !== FLOWER_LETTERS_QUEST || result.state[FLOWER_LETTERS_QUEST]?.step !== 1) return;
        return [undefined, 'letters-open', 'letters-open', 'letters-turn', 'letters-pause'];
      },
      exitBlock: (exit, quests) => exit.to === 'spring-source' && !springOpen(quests)
        ? '치유원 뒤편 샘의 근원… 지금은 오를 일이 없다'
        : undefined,
      update(now) {
        if (stumble.visible) return;
        glow.setVisible(mirelTreating(ctx.quests));
        if (glow.visible) glow.setFrame(healingAtlas.frames[Math.floor(now / 360) % healingAtlas.frames.length]!.name)
          .setAlpha(0.74 + 0.23 * Math.sin(now / 380));
      },
      destroy: () => { stumble.destroy(); glow.destroy(); temporaryBeds.forEach(bed => bed?.destroy()); },
    } satisfies MapStage;
  },
};

/** 샘의 근원: 뿌리 조사·수련 어미·샘 복구 단계에 맞춰 전용 소품과 물을 바꾼다. */
export const SPRING_SOURCE_STAGE: StageDefinition = {
  id: 'spring-source',
  preload(scene) {
    preloadNpcs(scene, [...CHAPTER_FIVE_CAST, { ...MIREL, storyAction: 'combat-exhaustion' }]);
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
