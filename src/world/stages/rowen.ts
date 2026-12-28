import { FORGE_BELLOWS_ART, preloadBossEffect } from '../../combat/bossEffectArt';
// 로웬 마을 (1장, 2장 시작): 습격 중 광장 출구 막기와 입장 문구, 북쪽 골목의 단서 그림, 남쪽 들판의 조사 물건 그림과
// 나방 안내, 남문 안쪽 페른의 수레, 시온의 집 침대와 치유소 침대, 시아의 매듭 몸짓,
// 6장의 고친 여관 지붕·남문 기둥, 「등불 상자와 첫 빛」의 드나드는 사람. 축제와 습격 무리·수비병은 오프닝 감독·보스전과 엮여 있어 아직 GameScene에 있다.
import brokenLanternUrl from '../../assets/village/alley-clues/broken-lantern.webp?url';
import siaRibbonUrl from '../../assets/village/alley-clues/sia-hair-ribbon.webp?url';
import fernCartDamagedUrl from '../../assets/village/rowen/fern-cart-damaged.webp?url';
import fernCartRepairedUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import innRepairedRoofUrl from '../../assets/chapter6/rowen-recovery/inn-repaired-roof.png?url';
import gateRepairedPostsUrl from '../../assets/chapter6/rowen-recovery/south-gate-repaired-posts.png?url';
import type Phaser from 'phaser';
import { SIA_KNOT_SPOT, chapterNpcs, chapterPhase, hasDuskMoths } from '../../story/chapterOne';
import { SERENA_AT_WELL, SERENA_HOME_PATH, chapterSixStarted, lanternBoxStep } from '../../story/chapterSix';
import { FERN_CART, FERN_CART_FOOTPRINT, fernCartState, fernCartVisible, fernMothHunt } from '../../story/chapterTwo';
import { CLINIC_BED_SPOT, HOME_BED_SPOT } from '../../story/restPoints';
import { preloadChapterOneSpotArt } from '../chapterOneArt';
import { MAPS } from '../maps';
import { NPCS } from '../npcs';
import { BUILDINGS, type BuildingFrame } from '../villageLayout';
import type { StageDefinition } from './MapStage';

/** 습격 중 광장에서는 바깥 사냥터로 나가지 못한다. 마을 북쪽(집들)으로는 갈 수 있다. */
export const RAID_GATE: StageDefinition = {
  id: 'raid-gate',
  create: () => ({
    exitBlock: (exit, quests) => chapterPhase(quests) === 'raid' && exit.to !== 'village-north'
      ? '습격을 막은 뒤 이동할 수 있습니다'
      : undefined,
    hint: quests => chapterPhase(quests) === 'raid' ? '마을 습격 · 권속을 저지하고 주민들의 안전을 확인하세요' : undefined,
  }),
};

/**
 * 습격 중 마을 북쪽: 입장 문구와 골목의 단서 그림(깨진 등불, 시아의 머리끈).
 * 조사 자리는 GameScene.refreshQuests가 놓는다.
 */
export const RAID_NORTH: StageDefinition = {
  id: 'raid-north',
  active: quests => chapterPhase(quests) === 'raid',
  preload(scene) {
    if (!scene.textures.exists('alley-broken-lantern')) scene.load.image('alley-broken-lantern', brokenLanternUrl);
    if (!scene.textures.exists('alley-sia-ribbon')) scene.load.image('alley-sia-ribbon', siaRibbonUrl);
  },
  create: () => ({
    hint: () => '습격당한 마을 북쪽 · 길을 막은 권속을 물리치고 시아와 리네아를 찾으세요',
  }),
};

/** 남쪽 들판: 조사 물건 그림(들꽃·석판 조각 등, world/chapterOneArt.ts)과 잿빛 나방이 나올 때의 입장 문구 */
export const SOUTH_FIELD_STORY: StageDefinition = {
  id: 'south-field-story',
  preload: scene => preloadChapterOneSpotArt(scene),
  create: () => ({
    hint: quests => fernMothHunt(quests) ? '남쪽 들판 · 습격 뒤 남은 잿빛 나방이 날아다닙니다'
      : hasDuskMoths(quests) ? '해 질 무렵의 남쪽 들판 · 처음 보는 잿빛 나방이 날아다닙니다'
      : undefined,
  }),
};

/** 2장부터 남문 안쪽에 선 페른의 수레. "행상인의 짐"으로 덮개를 갈면 그 자리에서 고친 수레 그림으로 바꾼다. */
export const FERN_CART_STAGE: StageDefinition = {
  id: 'fern-cart',
  active: (quests, mapId) => fernCartVisible(quests, mapId),
  preload(scene) {
    scene.load.image('fern-cart-damaged', fernCartDamagedUrl);
    scene.load.image('fern-cart-repaired', fernCartRepairedUrl);
  },
  create(ctx) {
    const { scene } = ctx;
    const key = `fern-cart-${fernCartState(ctx.quests)}`;
    if (scene.textures.exists(key)) {
      const image = scene.add.image(FERN_CART.x, FERN_CART.y, key).setOrigin(0.5, 1).setDepth(FERN_CART.y).setName('fern-cart');
      image.setScale(FERN_CART.width / image.width);
    }
    ctx.addObstacles([{ ...FERN_CART_FOOTPRINT }]);
    return {
      sync(quests) {
        const image = scene.children.getByName('fern-cart') as Phaser.GameObjects.Image | null;
        const next = `fern-cart-${fernCartState(quests)}`;
        if (!image || image.texture.key === next || !scene.textures.exists(next)) return;
        image.setTexture(next).setScale(1);
        image.setScale(FERN_CART.width / image.width);
      },
    };
  },
};

/** 6장의 복구된 광장: 건물 그림과 같은 크기의 투명 조각(고친 자리만 그려져 있다) */
const RECOVERY_PATCHES: readonly { readonly building: BuildingFrame; readonly key: string; readonly url: string }[] = [
  { building: 'inn', key: 'rowen-inn-repaired-roof', url: innRepairedRoofUrl },
  { building: 'south-gate', key: 'rowen-gate-repaired-posts', url: gateRepairedPostsUrl },
];

/** 6장부터 광장의 여관 지붕에 새 기와를, 남문에 새 나무 기둥을 건물 그림 위에 같은 자리·같은 배율로 겹친다. */
export const ROWEN_RECOVERY: StageDefinition = {
  id: 'rowen-recovery',
  active: chapterSixStarted,
  preload(scene) {
    for (const { key, url } of RECOVERY_PATCHES) if (!scene.textures.exists(key)) scene.load.image(key, url);
  },
  create({ scene }) {
    for (const { building, key } of RECOVERY_PATCHES) {
      const at = BUILDINGS.find(b => b.frame === building)!;
      const image = scene.add.image(at.x, at.y, key).setOrigin(.5, 1).setDepth(at.y).setName(key);
      image.setScale(at.width / image.width);
    }
    return {};
  },
};

/** 시온의 집 침대 앞: 쉬기 (쉬는 자리로 저장) */
export const HOME_BED: StageDefinition = {
  id: 'home-bed',
  create: () => ({ spots: () => [{ ...HOME_BED_SPOT }] }),
};

/** 치유소 침대 옆: 치료받기 (저장하지 않음) */
export const CLINIC_BED: StageDefinition = {
  id: 'clinic-bed',
  create: () => ({ spots: () => [{ ...CLINIC_BED_SPOT }] }),
};

/**
 * 1장 "시아의 매듭": 시아가 매듭을 짓는 동안 대사 줄마다 끈을 잡고, 감고, 묶는다. 대화가 끝나면 시아를 놓아준다.
 * 그 전 퀘스트를 끝내 이 퀘스트를 받으면 시아는 리네아의 집 앞 매듭 자리로 간다.
 */
export const SIA_KNOT: StageDefinition = {
  id: 'sia-knot',
  create: ctx => ({
    dialoguePoses: ({ npc, result }) => npc === 'sia' && result?.progressed?.id === 'sia-knot'
      ? ['take-cord', 'first-wrap', 'second-wrap', 'finish-knot'] : undefined,
    talked: ({ npc, person, result }) => {
      if (npc === 'sia' && result?.progressed?.id === 'sia-knot') person?.release();
      if (result?.next?.id === 'sia-knot') ctx.npcById('sia')?.placeAt(SIA_KNOT_SPOT.x, SIA_KNOT_SPOT.y);
    },
  }),
};

/** 6장 메인 2에서 세레나와 에일라가 단계에 맞춰 방으로 드나든다. */
export const LANTERN_BOX_PEOPLE: StageDefinition = {
  id: 'lantern-box-people',
  active: quests => (lanternBoxStep(quests) ?? Infinity) < Infinity,
  create(ctx) {
    const room = MAPS[ctx.mapId].spawn;
    let placed = false;
    return {
      sync(quests) {
        // 처음 부를 때는 맵이 사람을 이미 세워 둔 뒤다. 그 뒤 단계가 바뀔 때만 드나든다.
        if (ctx.previewing || !placed) { placed = true; return; }
        const defs = chapterNpcs(MAPS[ctx.mapId].npcs, quests, ctx.mapId);
        for (const npc of [...ctx.npcs]) {
          if (npc.def.id.startsWith('guard') || ctx.isLeaving(npc) || defs.some(d => d.id === npc.def.id)) continue;
          ctx.sendNpcAway(npc, [{ x: room.x, y: room.y }]);
        }
        for (const def of defs) {
          if (ctx.npcById(def.id)) continue;
          const npc = ctx.addNpc(def);
          npc.placeAt(room.x, room.y);
          npc.walkTo([{ x: def.x, y: def.y }]);
        }
      },
    };
  },
};

/** 6장 「등불 상자와 첫 빛」: 시온이 첫 우물을 살펴보는 동안 세레나가 다가와 말을 걸고, 말을 마치면 먼저 집으로 들어간다. */
export const FIRST_WELL_STAGE: StageDefinition = {
  id: 'first-well',
  active: quests => (lanternBoxStep(quests) ?? Infinity) <= 3,
  create: ctx => ({
    inspectionLine(spot, index) {
      if (spot !== 'first-well' || index !== 1 || ctx.npcById('serena')) return;
      const serena = NPCS.find(n => n.id === 'serena')!;
      ctx.addNpc({ ...serena, area: 'village-north', ...SERENA_AT_WELL, wander: undefined, facing: 'right' });
    },
    sync(quests) {
      const serena = ctx.npcById('serena');
      if (lanternBoxStep(quests) === 4 && serena && !ctx.isLeaving(serena)) {
        ctx.sendNpcAway(serena, SERENA_HOME_PATH.map(p => ({ ...p })));
      }
    },
  }),
};

/** 의뢰를 받고 바로 시작할 수 있어 대장간에 들어올 때 미리 읽는다. */
export const FORGE_BELLOWS_STAGE_ART: StageDefinition = {
  id: 'forge-bellows-art',
  preload: scene => preloadBossEffect(scene, FORGE_BELLOWS_ART),
  create: () => ({}),
};
