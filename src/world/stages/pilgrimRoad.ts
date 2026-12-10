// 순례자 길 (3장 메인 3): 바닥 원화가 없는 경우에만 임시 흙길을 코드로 그린다.
import { mapArtKey } from '../mapArt';
import { drawPilgrimPath } from '../PondStage';
import type { StageDefinition } from './MapStage';

export const PILGRIM_PATH: StageDefinition = {
  id: 'pilgrim-path',
  create(ctx) {
    if (!ctx.scene.textures.exists(mapArtKey('pilgrim-road'))) drawPilgrimPath(ctx.scene, 'pilgrim-road');
    return {};
  },
};
