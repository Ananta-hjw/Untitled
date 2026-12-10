// 버들목 (3장): 도나의 집 앞 아린의 화분(서브 「아린의 화분」), 순례자 길로 나서는 출구 막기와 전체 지도의 안내.
import { WHITE_FLOWER_QUEST, pilgrimRoadOpen, renMapBought } from '../../story/chapterThree';
import { ArinPotStage } from '../SideQuestStage';
import type { StageDefinition } from './MapStage';

export const ARIN_SCAR_STAGE: StageDefinition = {
  id: 'arin-scar',
  create: () => ({
    dialoguePoses: talk => talk.npc === 'arin' && talk.result?.progressed?.id === WHITE_FLOWER_QUEST
      ? ['lift-hand', 'show-scar'] : undefined,
  }),
};

export const ARIN_POT_STAGE: StageDefinition = {
  id: 'arin-pot',
  create(ctx) {
    const pot = new ArinPotStage(ctx.scene);
    return { sync: quests => pot.sync(quests) };
  },
};

/**
 * 3장 메인 3을 받기 전에는 버들목 남동쪽 흙길로 순례자 길에 나서지 않는다.
 * 메인 2에서 렌의 큰 길 지도를 산 뒤로는 전체 지도에 그 길(순례자 길 · 연못골)이 계획된 길로 보인다.
 */
export const PILGRIM_ROAD_GATE: StageDefinition = {
  id: 'pilgrim-road-gate',
  create: () => ({
    exitBlock: (exit, quests) => exit.to === 'pilgrim-road' && !pilgrimRoadOpen(quests)
      ? '남동쪽 순례자 길로 떠날 때가 아직 아니다'
      : undefined,
    worldMapNote: () => '순례자 길은 강 끝의 약속을 마친 뒤 열립니다',
    plannedRoad: quests => renMapBought(quests) && !pilgrimRoadOpen(quests)
      ? { at: { x: 3420, y: 2700 }, label: '연못골 · 하얀 샘 (렌의 지도)' }
      : undefined,
  }),
};
