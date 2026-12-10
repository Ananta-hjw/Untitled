// 동쪽 개울가 (1장 사냥터): 떠날 채비를 마치기 전에는 동쪽 고갯길로 넘어가지 않는다.
import { eastPassBlockedDialogue, eastPassOpen } from '../../story/chapterTwo';
import type { StageDefinition } from './MapStage';

export const EAST_PASS_GATE: StageDefinition = {
  id: 'east-pass-gate',
  create: () => ({
    exitBlock: (exit, quests) => exit.to === 'east-pass' && !eastPassOpen(quests)
      ? '아직 고개 너머로 갈 때가 아닙니다'
      : undefined,
    // 경계선에서 한 걸음 안쪽으로 물린 뒤 시온의 독백으로 되돌려 보낸다.
    turnBack: (exit, quests, hero) => exit.to === 'east-pass' && !eastPassOpen(quests)
      ? { lines: eastPassBlockedDialogue(quests), at: { x: Math.min(hero.x, exit.zone.left - 24), y: hero.y } }
      : undefined,
    worldMapNote: () => '동쪽 고갯길은 떠날 채비를 마친 뒤 열립니다',
  }),
};
