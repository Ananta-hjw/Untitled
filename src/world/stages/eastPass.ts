// 동쪽 고갯길 (2장): 도르의 모닥불·숯가마 연기·쉼터 지붕 비침, 나루로 내려가는 출구 막기.
import { ferryOpen } from '../../story/chapterTwo';
import { EastPassScenery } from '../eastPassArt';
import type { StageDefinition } from './MapStage';

export const EAST_PASS_SCENERY: StageDefinition = {
  id: 'east-pass-scenery',
  create(ctx) {
    const scenery = new EastPassScenery(ctx.scene);
    return {
      update: now => scenery.update(now, ctx.hero),
      // 고갯길 쉼터 일정(pass-shelter) 완료 전에는 물안개 나루로 조기 진입할 수 없다.
      exitBlock: (exit, quests) => exit.to === 'ferry-village' && !ferryOpen(quests)
        ? '먼저 고갯길 일정을 마쳐야 나루로 내려갈 수 있습니다'
        : undefined,
    };
  },
};
