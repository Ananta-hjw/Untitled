// 5장 메인 1 「백합의 문」과 메인 2 「흐려진 샘」의 맵 연출 (docs/story-chapter5.md, story/chapterFive.ts).
// 갈림길 남동쪽 출구, 백합 순례길의 쫓기는 순례 수레, 하얀 샘 성읍의 화톳불과 치유원 문, 치유원 마당의 사람들과 흐려진 샘물 대야,
// 샘의 근원의 연못·물길·뿌리(코드로 그린다).
// 세 맵 모두 전용 바닥 그림이 아직 없어 공용 바닥(흙길이 그려져 있다)을 색만 바꿔 쓰고, 수레는 행렬의 수레 그림을 빌린다.
import type Phaser from 'phaser';
import columnWagonUrl from '../../assets/chapter4/caravan/objects/wagon.webp?url';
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
import { SOURCE_POND, SPRING_CHANNELS, SPRING_ROOTS } from '../springSource';
import { herbGardenOpen, herbGardenStep } from '../../story/chapterFiveSides';
import { HERB_ROWS, WITHERED_ROWS } from '../lilyHerbGarden';
import { PILGRIM_CART, pilgrimCartFootprint } from '../lilyPilgrimRoad';
import { TOWN_INN_FIRE } from '../whiteSpringTown';
import { FIRE, placeFire } from './blizzardPass';
import { CLOUDED_BASIN, MIREL_TREATING, TREATED_PATIENT, WHITE_SPRING_FILES, whiteSpringTexture } from '../whiteSpringHospice';
import type { WhiteSpringPropId } from '../villageLayout';
import { loadStageImage, placeCart } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'column-wagon';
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
    loadStageImage(scene, CART, columnWagonUrl);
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

/** 하얀 샘 성읍: 순례자 여관 앞 화톳불(쉬어 가는 자리), 문지기가 증표를 보기 전에는 치유원으로 오르지 않는다 */
export const WHITE_SPRING_TOWN_STAGE: StageDefinition = {
  id: 'white-spring-town',
  preload(scene) {
    loadStageImage(scene, FIRE, fireUrl);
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

/**
 * 샘의 근원: 연못(흐린 물, 맑아진 뒤에는 맑은 물), 연못 한가운데의 수련 꽃, 물길 셋과 물길마다 박힌 검은 뿌리.
 * 뿌리는 살펴본(베어 낸) 뒤 그루터기만 남는다. 미렐(샘가에 무릎을 꿇은 단계 8)과 손님 미렐의 그림을 불러 둔다.
 */
export const SPRING_SOURCE_STAGE: StageDefinition = {
  id: 'spring-source',
  preload(scene) {
    preloadCast(scene);
    preloadBossEffect(scene, MIREL_SUPPORT_ART);
  },
  create(ctx) {
    const { scene } = ctx;
    const water = scene.add.graphics().setDepth(-60).setName('spring-source-water');
    const roots = scene.add.graphics().setDepth(-55).setName('spring-source-roots');
    const flower = scene.add.graphics().setDepth(SOURCE_POND.y).setName('spring-source-lotus');
    let drawn: string | undefined;
    const draw = (now: number) => {
      const step = cloudedSpringStep(ctx.quests);
      const clear = step === Infinity;
      const key = `${clear}:${step}`;
      if (key !== drawn) {
        drawn = key;
        drawStatic(water, roots, clear, step ?? -1);
      }
      // 연못 한가운데의 수련 꽃: 어미가 쓰러지기 전까지 숨 쉬듯 열렸다 닫힌다.
      flower.clear();
      if ((step ?? 0) <= 7) {
        const open = .5 + .5 * Math.sin(now / 900);
        const { x, y } = SOURCE_POND;
        flower.fillStyle(0x3f6b3a, .9).fillEllipse(x, y + 6, 170, 52);
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          const r = 26 + 18 * open;
          flower.fillStyle(i % 2 ? 0xf6d2e2 : 0xffe4ee, .95)
            .fillEllipse(x + Math.cos(a) * r, y - 18 + Math.sin(a) * r * .45, 46, 24);
        }
        flower.fillStyle(0xf2c24e, 1).fillCircle(x, y - 20, 12 + 3 * open);
      }
      // 흐린 물 위에 흩날리는 금빛 꽃가루 (맑아진 뒤에는 반짝이는 물빛)
      const { x, y, rx, ry } = SOURCE_POND;
      for (let i = 0; i < 9; i++) {
        const t = ((now / 2600) + i / 9) % 1, a = i * 2.39;
        const px = x + Math.cos(a) * rx * .7 * (0.4 + t * .6), py = y + Math.sin(a) * ry * .7 * (0.4 + t * .6) - t * 30;
        flower.fillStyle(clear ? 0xffffff : 0xf0cf62, (1 - t) * (clear ? .6 : .7)).fillCircle(px, py, clear ? 3 : 2.5);
      }
    };
    return {
      sync: () => { syncChapterFivePeople(ctx); drawn = undefined; },
      update: now => draw(now),
      destroy: () => { water.destroy(); roots.destroy(); flower.destroy(); },
    } satisfies MapStage;
  },
};

/** 연못과 물길(바닥), 물길의 뿌리: step은 「흐려진 샘」의 단계(뿌리 i는 단계 4+i를 지나면 그루터기만 남는다) */
function drawStatic(water: Phaser.GameObjects.Graphics, roots: Phaser.GameObjects.Graphics, clear: boolean, step: number): void {
  const { x, y, rx, ry } = SOURCE_POND;
  water.clear();
  const tone = clear ? 0x7fc7e3 : 0xa8b3a0, deep = clear ? 0x4f9fc6 : 0x7f8a78;
  for (const channel of SPRING_CHANNELS) {
    water.lineStyle(46, 0x8d8a73, .55);
    for (let i = 1; i < channel.length; i++) water.lineBetween(channel[i - 1]!.x, channel[i - 1]!.y, channel[i]!.x, channel[i]!.y);
    water.lineStyle(32, tone, .85);
    for (let i = 1; i < channel.length; i++) water.lineBetween(channel[i - 1]!.x, channel[i - 1]!.y, channel[i]!.x, channel[i]!.y);
  }
  water.fillStyle(0x6f6a55, .6).fillEllipse(x, y + 8, rx * 2 + 46, ry * 2 + 30);
  water.fillStyle(tone, 1).fillEllipse(x, y, rx * 2, ry * 2);
  water.fillStyle(deep, .7).fillEllipse(x, y + 6, rx * 1.3, ry * 1.2);
  // 수련 잎
  for (const [dx, dy] of [[-230, -30], [210, 40], [-120, 90], [150, -80], [260, -20]] as const) {
    water.fillStyle(0x4e7f45, .9).fillEllipse(x + dx, y + dy, 58, 20);
  }
  roots.clear();
  SPRING_ROOTS.forEach((p, i) => {
    const cut = step > 4 + i;
    if (cut) {
      roots.fillStyle(0x2b241c, .7).fillEllipse(p.x, p.y, 40, 14);
      return;
    }
    // 물길 바닥을 따라 연못 쪽으로 뻗은 검은 뿌리
    const channel = SPRING_CHANNELS[i]!;
    roots.lineStyle(10, 0x1f1a14, .85);
    const from = channel[channel.length - 2]!;
    roots.lineBetween(from.x, from.y, p.x, p.y);
    roots.fillStyle(0x1f1a14, .9).fillEllipse(p.x, p.y, 70, 26);
    roots.fillStyle(0x3a2f24, 1).fillEllipse(p.x, p.y - 6, 46, 16);
  });
}

/**
 * 백합 약초밭 (5장 서브 2): 약초 이랑을 코드로 그린다. 아래쪽 두 이랑의 동쪽 절반은 시든 이랑을 살펴보기 전까지 누렇게 시들어 있고,
 * 살펴본(뿌리털을 걷어 낸) 뒤에는 맨흙에 새싹만 돋는다. 옛 돌등은 치유원의 백합 부조 그림을 빌려 여기서 불러 둔다.
 */
export const HERB_GARDEN_STAGE: StageDefinition = {
  id: 'lily-herb-garden',
  preload(scene) {
    const id: WhiteSpringPropId = 'white-spring-lily-relief';
    loadStageImage(scene, whiteSpringTexture(id), whiteSpringUrls[`../../assets/chapter4/white-spring/${WHITE_SPRING_FILES[id]}.webp`]!);
  },
  create(ctx) {
    const rows = ctx.scene.add.graphics().setDepth(-58).setName('herb-garden-rows');
    let drawn: string | undefined;
    const draw = () => {
      const step = herbGardenStep(ctx.quests);
      // 단계 1(시든 이랑)을 지나면 뿌리털을 걷어 낸 자리다.
      const cleared = step !== undefined && step > 1;
      const key = String(cleared);
      if (key === drawn) return;
      drawn = key;
      drawHerbRows(rows, cleared);
    };
    draw();
    return {
      sync: () => draw(),
      destroy: () => { rows.destroy(); },
    } satisfies MapStage;
  },
};

/** 약초 이랑: 흙두둑 위에 포기마다 둥근 잎을 얹는다. `cleared`면 시든 절반이 맨흙과 새싹이다 */
function drawHerbRows(g: Phaser.GameObjects.Graphics, cleared: boolean): void {
  const { left, width, top, gap, count, height } = HERB_ROWS;
  g.clear();
  for (let r = 0; r < count; r++) {
    const y = top + r * gap;
    g.fillStyle(0x6f5a3c, .55).fillRoundedRect(left, y - height / 2, width, height, height / 2);
    g.fillStyle(0x8a7250, .5).fillRoundedRect(left + 6, y - height / 2 + 4, width - 12, height * .45, height / 4);
    const withered = WITHERED_ROWS.includes(r);
    for (let x = left + 40; x < left + width - 20; x += 56) {
      const half = withered && x > left + width / 2;
      const wobble = ((x * 13 + r * 7) % 9) - 4;
      if (half && cleared) {
        g.fillStyle(0x7fae5a, .9).fillCircle(x + wobble, y - 6, 5);
        continue;
      }
      const leaf = half ? 0xb6a160 : r % 2 ? 0x4f8a45 : 0x5d9a4f;
      const dark = half ? 0x8c7a45 : 0x3c6d36;
      g.fillStyle(dark, .9).fillEllipse(x + wobble, y - 4, 40, 22);
      g.fillStyle(leaf, 1).fillEllipse(x + wobble - 4, y - 10, 30, 18);
      if (!half && r % 3 === 0) g.fillStyle(0xf3f1e6, 1).fillCircle(x + wobble + 8, y - 16, 4);
    }
  }
}
