// 안개섬 (2장 퀘스트 13~15): 고치·종·도르래 밧줄·등불·사당 등잔과 긴 그림자(IslandStage), 고치 몸통 장애물.
// 버티기(MistHoldout)와 조사 연출은 아직 GameScene에 있어 ISLAND_STAGE로 IslandStage를 빌려 쓴다.
// 매 프레임 갱신도 버티기의 그림자 몸통이 필요해 아직 장면이 부른다.
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadMistWeaverClones } from '../../combat/MistWeaverClones';
import { preloadMistWeaverEffects } from '../../combat/MistWeaverEffects';
import { cocoonsOnIsland, holdoutActive } from '../../story/chapterTwo';
import { preloadFogEncounter } from '../../story/fogApparition';
import { IslandStage, preloadIslandStage } from '../IslandStage';
import { COCOON_BODIES } from '../mistIsland';
import type { MapStage, StageDefinition } from './MapStage';

export const ISLAND_STAGE: StageDefinition<MapStage & { readonly island: IslandStage }> = {
  id: 'island',
  preload(scene, quests) {
    preloadIslandStage(scene);
    // 퀘스트 14의 버티기: 안개를 잣는 자, 그 기술과 분신, 안개 환영
    if (holdoutActive(quests, 'mist-island')) {
      preloadMistWeaverEffects(scene);
      preloadMistWeaverClones(scene);
      preloadFogEncounter(scene);
      preloadMonsters(scene, [{ key: 'mist-weaver' }]);
    }
  },
  create(ctx) {
    const island = new IslandStage(ctx.scene, ctx.quests);
    if (cocoonsOnIsland(ctx.quests)) ctx.addObstacles(COCOON_BODIES);
    return { island, sync: quests => island.sync(quests) };
  },
};
