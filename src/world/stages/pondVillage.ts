// 연못골 (3장 메인 3 「시들지 않는 정원」): 순례자 길에서 이어진 흙길, 연못·물길·수문·덩굴(PondStage),
// 단계마다 바뀌는 사람들, 뒷숲으로 가는 출구 막기, 정원지기의 기술 그림(GardenSkills).
// 정원지기 싸움(깨어나기, 덩굴이 부르기, 비 장막, 무너짐)은 scenes/game/encounters/UndyingGardener.ts가 GARDEN_SKILLS의 그림을 빌려 쓰고,
// 주인공이 맞는 기술 판정은 GameScene의 onGardenHazard가 맡는다.
import { GardenSkills } from '../../combat/GardenSkills';
import { companionNpcDef } from '../../entities/companion';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { ENOK_LEAVE_PATH, POND_ART, chapterThreeNpcs, kayaFightsAlong } from '../../story/chapterThree';
import { KAYA_TO_BACKWOOD, backwoodOpen, kayaPondSpot } from '../../story/chapterThreeSides';
import { PondStage, drawPilgrimPath } from '../PondStage';
import type { MapStage, StageDefinition } from './MapStage';

/** 에녹 일행 (풀려난 아침에 남동쪽 갈림길로 떠난다) */
const PARTY = ['enok', 'pilgrim-a', 'pilgrim-b'];
/** 덩굴에 묶여 있는 사람들 (PondStage가 몸에 덩굴을 그린다) */
const BOUND = new Set(['odel', ...PARTY, 'pond-villager-a', 'pond-villager-b', 'pond-villager-c', 'pond-villager-d']);
const POND_PEOPLE = new Set<string>(POND_ART.map(d => d.id));

export const POND_STAGE: StageDefinition = {
  id: 'pond',
  // 단계마다 바뀌는 사람들과 함께 싸우는 카야(동료 그림)
  preload: scene => preloadNpcs(scene, [...POND_ART, companionNpcDef('kaya', { x: 0, y: 0 })]),
  create(ctx) {
    drawPilgrimPath(ctx.scene, 'pond-village');
    const pond = new PondStage(ctx.scene);
    return {
      sync: () => syncPondPeople(ctx, pond),
      update: now => pond.update(now),
      // 서브 「카야의 덫」을 받기 전에는 연못골 북쪽 숲길로 뒷숲에 들어가지 않는다.
      exitBlock: (exit, quests) => exit.to === 'pond-backwood' && !backwoodOpen(quests)
        ? '숲 안쪽으로 들어갈 일은 아직 없다'
        : undefined,
    };
  },
};

/** 정원지기의 기술 그림 (예고 원·물기둥·비 장막·무너짐). 싸움 판정은 장면이 하고 그림만 여기서 그린다. */
export const GARDEN_SKILLS: StageDefinition<MapStage & { readonly skills: GardenSkills }> = {
  id: 'garden-skills',
  create: ctx => ({ skills: new GardenSkills(ctx.scene) }),
};

/**
 * 연못골 사람들을 단계에 맞춘다(맵을 다시 열지 않는다). 풀려난 아침에 에녹과 이야기를 마치면 에녹 일행은 남동쪽 갈림길로
 * 걸어가 떠나고, 답장을 맡긴 뒤에는 갈림길에 순례자가 쉬고 있다. 덩굴과 수문은 PondStage가 다시 그린다.
 */
function syncPondPeople(ctx: StageContext, pond: PondStage): void {
  if (ctx.previewing) return;
  const { quests, mapId } = ctx;
  const defs = chapterThreeNpcs(quests, mapId) ?? [];
  for (const npc of [...ctx.npcs]) {
    const id = npc.def.id;
    if (!POND_PEOPLE.has(id) || ctx.isLeaving(npc)) continue;
    const def = defs.find(d => d.id === id);
    if (def && def.x === npc.def.x && def.y === npc.def.y) continue;
    // 카야는 함께 싸우는 동안 동료로 바뀐다(GameScene.syncGuestCompanion).
    if (id === 'kaya' && kayaFightsAlong(quests, mapId)) continue;
    // 서브 「카야의 덫」: 샘터로 가기로 한 카야는 북쪽 숲길로 먼저 걸어간다(뒷숲에서 함께 싸운다).
    if (!def && id === 'kaya' && kayaPondSpot(quests) === null) {
      ctx.sendNpcAway(npc, KAYA_TO_BACKWOOD.map(p => ({ ...p })), .95);
      continue;
    }
    if (!def && PARTY.includes(id)) {
      const i = PARTY.indexOf(id);
      ctx.sendNpcAway(npc, ENOK_LEAVE_PATH.map(p => ({ x: p.x + (i - 1) * 50, y: p.y + Math.abs(i - 1) * 30 })), .85);
      continue;
    }
    ctx.removeNpc(npc);
  }
  for (const def of defs) {
    if (ctx.npcById(def.id)) continue;
    if (def.id === 'kaya' && kayaFightsAlong(quests, mapId)) continue;
    ctx.addNpc(def);
  }
  pond.sync(quests, ctx.npcs.filter(n => BOUND.has(n.def.id) && !ctx.isLeaving(n))
    .map(n => ({ x: n.x, y: n.y, height: n.def.height })));
}
