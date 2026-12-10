// 모르간의 창고 (2장 퀘스트 11): 낮에 일꾼 둘이 고개를 돌려 가며 지킨다(숨어들기, world/StealthStage.ts).
// 붙잡혔을 때의 외침과 문 밖으로 내쫓기는 대화·이동과 엮여 있어, 매 프레임의 판정은 아직
// GameScene.updateStealth가 이 연출의 stealth를 받아(StageHost.get) 부른다.
import { preloadNpcs } from '../../entities/Npc';
import { WAREHOUSE_SENTRIES, WAREHOUSE_WORKERS, warehouseStealth } from '../../story/chapterTwo';
import { mapObstacles } from '../maps';
import type { NpcId } from '../npcs';
import { StealthStage } from '../StealthStage';
import type { MapStage, StageDefinition } from './MapStage';

/** 일꾼 그림은 숨어들기가 끝난 뒤에도 창고에서 쓸 수 있게 늘 읽어 둔다. */
export const WAREHOUSE_WORKER_ART: StageDefinition = {
  id: 'warehouse-worker-art',
  preload: scene => preloadNpcs(scene, WAREHOUSE_WORKERS.map((look, i) => ({ ...look, id: `guard-warehouse-${i}` as NpcId, x: 0, y: 0 }))),
  create: () => ({}),
};

export const WAREHOUSE_STEALTH: StageDefinition<MapStage & { readonly stealth: StealthStage }> = {
  id: 'warehouse-stealth',
  active: (quests, mapId) => warehouseStealth(quests, mapId),
  create(ctx) {
    const stealth = new StealthStage(ctx.scene, WAREHOUSE_SENTRIES, WAREHOUSE_WORKERS, mapObstacles(ctx.map));
    // 일꾼이 선 자리는 지나갈 수 없다.
    ctx.addObstacles(WAREHOUSE_SENTRIES.map(s => ({ x: s.x, y: s.y, rx: 32, ry: 20 })));
    return { stealth };
  },
};
