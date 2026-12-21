import { DeadEndWatch } from '../deadEnds';
import type { StageDefinition } from './MapStage';

/** 막다른 길에 들어서면 시온의 독백을 알림으로 띄운다 (world/deadEnds.ts) */
export const DEAD_END_STAGE: StageDefinition = {
  id: 'dead-ends',
  create: ctx => {
    const watch = new DeadEndWatch(ctx.mapId);
    return {
      update: () => {
        const text = watch.step(ctx.hero.x, ctx.hero.y);
        if (text) ctx.callout(text);
      },
    };
  },
};
