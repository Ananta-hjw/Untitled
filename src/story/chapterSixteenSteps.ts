import { chapterFifteenDone } from './chapterFifteenSteps.ts';
import { questStep } from './chapterSixParts.ts';
import type { QuestState } from './quests.ts';

export const sparrowStep = (quests: QuestState) => questStep(quests, 'three-sparrows');
export const traceStep = (quests: QuestState) => questStep(quests, 'three-traces');
export const gullyStep = (quests: QuestState) => questStep(quests, 'blocked-gully');

export const chapterSixteenArtPreview = () => import.meta.env.DEV && new URLSearchParams(location.search).has('chapter16-art');
export const chapterSixteenArtActive = (quests: QuestState) => chapterFifteenDone(quests) || chapterSixteenArtPreview();

/** 네 흔적 중 같은 떼의 흔적 세 개를 골라 각 방향을 맞춘다. */
export const GULLY_TRACES = [
  { name: '벽 밑 길의 발자국', clue: '발자국 네 줄이 나란하다. 벽 앞에서 뚝 끊긴다.', direction: 0 },
  { name: '바위 협곡의 발톱 자국', clue: '삭은 발톱 넷이 나란히 북서쪽으로 스쳤다.', direction: 3 },
  { name: '요른의 신호 공책', clue: '셋째 거울에서 보면 줄이 남동쪽 같은 바위 뒤로 사라진다.', direction: 1 },
  { name: '휜 거울 테의 자국', clue: '자국이 굵고 깊다. 나란한 줄이 없다.', direction: null },
] as const;

export function tracesMeet(directions: readonly (number | null)[]): boolean {
  return directions.length === GULLY_TRACES.length && GULLY_TRACES.every((trace, index) => directions[index] === trace.direction);
}
