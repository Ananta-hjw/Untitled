import { HOSPICE_WARD } from '../world/hospiceRooms.ts';
import type { MapId, Point } from '../world/maps.ts';
import { wardMemory } from './chapterSixteenSteps.ts';
import { LINEA_BED, type WhiteSpringCast } from './chapterTen.ts';
import type { QuestState } from './quests.ts';

/**
 * 16장 메인 1의 병실 (docs/story-part4.md): 며칠 전, 창틀의 꽃 곁에 선 미렐과 편지를 가지러 온 사제.
 * 하얀 샘 사람의 자리는 chapterFive.ts가 정하므로, 16장의 대사 전체를 끌어오지 않게 자리만 떼어 둔다.
 */
const MIREL_BY_WINDOW: Point = { x: LINEA_BED.x + 150, y: LINEA_BED.y + 60 };
const PRIEST_FOR_LETTER: Point = { x: LINEA_BED.x + 300, y: LINEA_BED.y + 130 };

export function memoryCast(state: QuestState, map: MapId): WhiteSpringCast | undefined {
  if (map !== HOSPICE_WARD || !wardMemory(state)) return undefined;
  return { away: ['lily-abbess'], stand: [{ id: 'mirel', at: MIREL_BY_WINDOW, facing: 'left' }, { id: 'lily-priest', at: PRIEST_FOR_LETTER, facing: 'left' }], extra: [] };
}
