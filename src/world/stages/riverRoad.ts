// 강가 길 (3장 메인 1): 순례자 일행의 등장, 에녹의 지팡이 회수, 일행의 출발을 맵을 다시 열지 않고 맞춘다.
// 지팡이를 문 까치(syncPilgrimStaffCarriers)는 적이라 아직 GameScene에 있다.
import { preloadNpcs } from '../../entities/Npc';
import { RIVER_ROAD_PILGRIM_ART, WHITE_FLOWER_QUEST, chapterThreeNpcs } from '../../story/chapterThree';
import type { StageDefinition } from './MapStage';

const PILGRIM_IDS: ReadonlySet<string> = new Set(['enok', 'pilgrim-a', 'pilgrim-b']);

export const RIVER_ROAD_PILGRIMS: StageDefinition = {
  id: 'river-road-pilgrims',
  // 지팡이가 있는 에녹과 없는 에녹을 모두 읽어 두어 단계가 바뀌어도 바로 바꿔 세운다.
  preload: scene => preloadNpcs(scene, RIVER_ROAD_PILGRIM_ART),
  create: ctx => ({
    dialoguePoses: talk => talk.npc === 'enok' && talk.result?.progressed?.id === WHITE_FLOWER_QUEST
      ? ['receive-staff', 'bow-with-staff', 'rise-with-staff'] : undefined,
    sync(quests) {
      if (ctx.previewing) return;
      const defs = chapterThreeNpcs(quests, ctx.mapId) ?? [];
      for (const npc of [...ctx.npcs]) {
        if (!PILGRIM_IDS.has(npc.def.id)) continue;
        const def = defs.find(d => d.id === npc.def.id);
        if (def && def.visualSkin === npc.def.visualSkin) continue;
        ctx.removeNpc(npc);
      }
      for (const def of defs) if (!ctx.npcById(def.id)) ctx.addNpc(def);
    },
  }),
};
