// 갈대밭 늪 (2장): 퀘스트 12 종의 혀의 중간 보스 진흙 아가리 그림. 싸움 자체는 encounters/SwampMaw.ts.
import { preloadMonsterArt } from '../../combat/MonsterSprite';
import { swampMawActive } from '../../story/chapterTwo';
import type { StageDefinition } from './MapStage';

/** 진흙 아가리가 깨어날 차례(퀘스트 12 단계 3)에만 그 그림을 불러 둔다. */
export const SWAMP_MAW_ART: StageDefinition = {
  id: 'swamp-maw-art',
  preload(scene, quests, mapId) {
    if (swampMawActive(quests, mapId)) preloadMonsterArt(scene, 'mud-maw');
  },
  create: () => ({}),
};
