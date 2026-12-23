// 1장 메인 「셋이서 만드는 등불」의 연출 (story/threeLanterns.ts): 북쪽 마을을 떠나는 두 사람, 개울가의 버들가지 그림.
import { LEAVE_FOR_STREAM_PATH, THREE_LANTERNS_QUEST, atStream } from '../../story/threeLanterns';
import { drawWillowTwigs } from '../chapterOneArt';
import type { StageDefinition } from './MapStage';

/** 북쪽 마을: 퀘스트를 받으면 시아와 리네아가 먼저 개울로 떠난다. */
export const LANTERN_MAKERS_LEAVE: StageDefinition = {
  id: 'lantern-makers-leave',
  create: ctx => ({
    talked({ result }) {
      if (result?.next?.id !== THREE_LANTERNS_QUEST) return;
      (['sia', 'linea'] as const).forEach((id, i) => {
        const person = ctx.npcById(id);
        if (person) ctx.sendNpcAway(person, LEAVE_FOR_STREAM_PATH.map(p => ({ x: p.x + i * 50, y: p.y })), 1.5);
      });
    },
  }),
};

/** 동쪽 개울가: 버들가지 그림과 입장 문구 */
export const LANTERN_TWIGS: StageDefinition = {
  id: 'lantern-twigs',
  active: atStream,
  preload: scene => drawWillowTwigs(scene),
  create: () => ({ hint: () => '동쪽 개울가 · 등불 뼈대로 쓸 버들가지를 찾으세요' }),
};
