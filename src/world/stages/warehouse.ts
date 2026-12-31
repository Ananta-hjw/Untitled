// 모르간의 창고 (2장 퀘스트 11): 낮에 일꾼 둘이 고개를 돌려 가며 지킨다(숨어들기, world/StealthStage.ts).
// 붙잡히면 일꾼의 외침 뒤 창고 문 밖으로 쫓겨난다(StealthWatch.caught, 장면의 updateStealth가 진행한다).
import { Npc, preloadNpcs } from '../../entities/Npc';
import { WAREHOUSE_CAUGHT_LINES, WAREHOUSE_SENTRIES, WAREHOUSE_WORKERS, warehouseStealth } from '../../story/chapterTwo';
import { isMapId, mapObstacles } from '../maps';
import type { NpcId } from '../npcs';
import { standingPost } from '../stealth';
import { StealthStage } from '../StealthStage';
import type { StageDefinition } from './MapStage';

/** 일꾼 그림은 숨어들기가 끝난 뒤에도 창고에서 쓸 수 있게 늘 읽어 둔다. */
export const WAREHOUSE_WORKER_ART: StageDefinition = {
  id: 'warehouse-worker-art',
  preload: scene => preloadNpcs(scene, WAREHOUSE_WORKERS.map((look, i) => ({ ...look, id: `guard-warehouse-${i}` as NpcId, x: 0, y: 0 }))),
  create: () => ({}),
};

export const WAREHOUSE_STEALTH: StageDefinition = {
  id: 'warehouse-stealth',
  active: (quests, mapId) => warehouseStealth(quests, mapId),
  create(ctx) {
    const guards = WAREHOUSE_SENTRIES.map((sentry, i) => ({
      post: standingPost(sentry),
      body: new Npc(ctx.scene, { ...WAREHOUSE_WORKERS[i % WAREHOUSE_WORKERS.length]!, id: sentry.id as NpcId, x: sentry.x, y: sentry.y, facing: sentry.turns[0]!.facing }),
    }));
    const view = new StealthStage(ctx.scene, guards, mapObstacles(ctx.map));
    // 일꾼이 선 자리는 지나갈 수 없다.
    ctx.addObstacles(WAREHOUSE_SENTRIES.map(s => ({ x: s.x, y: s.y, rx: 32, ry: 20 })));
    return {
      stealth: {
        view,
        caught() {
          const exit = ctx.map.interactables.find(spot => spot.enter)?.enter;
          return { lines: WAREHOUSE_CAUGHT_LINES, ...(exit && isMapId(exit.to) ? { to: { map: exit.to, at: exit.at } } : {}) };
        },
      },
    };
  },
};
