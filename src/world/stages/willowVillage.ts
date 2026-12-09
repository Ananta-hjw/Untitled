// 버들목 (3장): 도나의 집 앞 아린의 화분(서브 「아린의 화분」), 순례자 길로 나서는 출구 막기.
import { pilgrimRoadOpen } from '../../story/chapterThree';
import { ArinPotStage } from '../SideQuestStage';
import type { StageDefinition } from './MapStage';

export const ARIN_POT_STAGE: StageDefinition = {
  id: 'arin-pot',
  create(ctx) {
    const pot = new ArinPotStage(ctx.scene);
    return { sync: quests => pot.sync(quests) };
  },
};

/** 3장 메인 3을 받기 전에는 버들목 남동쪽 흙길로 순례자 길에 나서지 않는다. */
export const PILGRIM_ROAD_GATE: StageDefinition = {
  id: 'pilgrim-road-gate',
  create: () => ({
    exitBlock: (exit, quests) => exit.to === 'pilgrim-road' && !pilgrimRoadOpen(quests)
      ? '남동쪽 순례자 길로 떠날 때가 아직 아니다'
      : undefined,
  }),
};
