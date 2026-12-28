import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcId } from '../world/npcs.ts';
import { hero, questStep, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import { embersDone } from './chapterTenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';

/**
 * 9장 서브 「달라진 종지기」 (docs/story-part2.md 서브 3): 물길을 살피러 나온 모르간의 부탁.
 * 0 갈대밭 늪 어귀의 마물 셋 · 1 물길을 막은 통나무 더미(story/logJam.ts) · 2 모르간. 언제든 받을 수 있고 닫히지 않는다.
 */
export const BELLRINGER_QUEST = 'changed-bellringer' as const;
export const SWAMP_MAP = 'reed-swamp' as const;
export const changedBellringerStep = (state: QuestState): number | undefined => questStep(state, BELLRINGER_QUEST);

const FOE_LEVEL = 25;
/** 늪 어귀의 물길에 자리를 잡은 마물들 */
export const JAM_FOES: ReadonlyArray<Point & { key: EnemyKey; level: number; awake: true }> = [
  { key: 'reed-stalker', x: 860, y: 700, level: FOE_LEVEL, awake: true },
  { key: 'reed-stalker', x: 1000, y: 960, level: FOE_LEVEL, awake: true },
  { key: 'reed-stalker', x: 1120, y: 780, level: FOE_LEVEL, awake: true },
];
export const jamSpawnsLeft = (state: QuestState) =>
  changedBellringerStep(state) === 0 ? JAM_FOES.slice(state[BELLRINGER_QUEST]?.count ?? 0) : [];

/** 통나무가 쌓인 자리 */
export const LOG_JAM: Point = { x: 930, y: 500 };
export const LOG_JAM_SPOT_ID = 'story-log-jam';
export const logJamActive = (state: QuestState): boolean => { const step = changedBellringerStep(state); return step === 0 || step === 1; };

const SPOTS: readonly SpotRow[] = [
  { step: 1, map: SWAMP_MAP, at: { id: LOG_JAM_SPOT_ID, x: LOG_JAM.x, y: LOG_JAM.y + 70, radius: 130, markerHeight: 202 } },
];
export const bellringerSpots = (state: QuestState, map: MapId): Interactable[] => spotsAt(SPOTS, changedBellringerStep(state), map);
export const bellringerLabels: Record<string, string> = { [LOG_JAM_SPOT_ID]: '◆ 통나무 더미' };
export const bellringerInspections: Record<string, DialogueLine[]> = {
  // 고르기 창으로 다룬다(world/stages/logJam.ts). 창을 열 수 없을 때만 이 줄을 보인다.
  [LOG_JAM_SPOT_ID]: [scene('통나무 더미', '떠내려온 나무들이 서로 얽혀 물길을 막고 있다.')],
};

/** 더미를 다 풀었을 때 */
export const JAM_CLEARED_LINES: readonly DialogueLine[] = [
  scene('통나무 더미', '검은 나무까지 빼내자 얽혀 있던 잔가지와 진흙이 한꺼번에 무너진다. 막혔던 물이 시원하게 쏟아져 내려간다.'),
  hero('(됐다. 물이 강 쪽으로 흘러.)'),
  scene('통나무 더미', '나무가 치워진 자리에 돌로 쌓은 낮은 물막이가 드러난다. 배 한 척이 겨우 지날 폭이다.'),
  hero('(사람이 만든 길이야. …누가 쓰던 거지?)'),
];

export function bellringerDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (npc !== 'morgan' || changedBellringerStep(state) !== Infinity) return undefined;
  if (embersDone(state)) return [say('morgan', '모르간', '망루는 해 지면 오르고 해 뜨면 내려오오. …삯은 없소. 안 받기로 했소.')];
  return [say('morgan', '모르간', '늪 물이 잘 빠지오. 망루에서 보면 물길이 환하지. …고맙다는 말은 한 번만 하겠소.')];
}
