// 갈대밭 늪 (2장): 퀘스트 12 「종의 혀」에서 종의 추를 메고 진흙 아가리를 피해 달아나는 장면의 그림.
// 진행은 encounters/SwampEscape.ts, 규칙은 story/swampEscape.ts.
import { swampHushed } from '../../story/chapterTwo';
import { SwampEscapeArt, preloadSwampEscapeArt } from '../swampEscapeArt';
import type { SwampPainter } from '../swampPainter';
import type { MapStage, StageDefinition } from './MapStage';

/** 늪에 들어설 때(단계 2)부터 그림을 불러 둔다: 추를 메는 순간 맵을 다시 열지 않고 바로 시작한다. */
export const SWAMP_ESCAPE_STAGE: StageDefinition<MapStage & SwampPainter> = {
  id: 'swamp-escape-art',
  active: swampHushed,
  preload: preloadSwampEscapeArt,
  create: ({ scene }) => {
    const art = new SwampEscapeArt(scene);
    return {
      escape: view => art.draw(view),
      hint: () => '갈대밭 늪 · 다른 마물이 모두 숨었다. 진흙이 숨을 쉰다',
    };
  },
};
