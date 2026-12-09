// 순례자 길 (3장 메인 3): 그림이 오기 전까지 코드로 그린 흙길.
import { drawPilgrimPath } from '../PondStage';
import type { StageDefinition } from './MapStage';

export const PILGRIM_PATH: StageDefinition = {
  id: 'pilgrim-path',
  create(ctx) {
    drawPilgrimPath(ctx.scene, 'pilgrim-road');
    return {};
  },
};
