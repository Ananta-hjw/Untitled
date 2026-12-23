// 1장 메인 「셋이서 만드는 등불」의 연출 (story/threeLanterns.ts): 북쪽 마을을 떠나는 두 사람, 개울가의 버들가지 그림.
import type Phaser from 'phaser';
import { LEAVE_FOR_STREAM_PATH, THREE_LANTERNS_QUEST, atStream, threeLanternsStep } from '../../story/threeLanterns';
import { LANTERN_FRAME_ART, preloadLanternMaterials } from '../chapterOneArt';
import type { MapStage, StageDefinition } from './MapStage';

/** 가지를 골라 나누는 개울가 대화와 마당에서 묶는 대화 동안에만 뼈대를 내려놓는다. */
function lanternFramesCue(scene: Phaser.Scene, npc: 'sia' | 'linea'): MapStage['dialogueCue'] {
  return talk => {
    const { person, result } = talk;
    if (talk.npc !== npc || !person) return;
    const matches = npc === 'sia'
      ? result?.progressed?.id === THREE_LANTERNS_QUEST && threeLanternsStep(result.state) === 6
      : result?.completed?.id === THREE_LANTERNS_QUEST;
    if (!matches) return;
    const y = person.y + 35;
    const frames = [LANTERN_FRAME_ART.dry, LANTERN_FRAME_ART.dry, LANTERN_FRAME_ART.wet]
      .map((key, i) => {
        const image = scene.add.image(person.x + (npc === 'sia' ? 66 : 58) + i * 42, y + i * 4, key)
          .setOrigin(.5, 1).setDepth(y + i * 4).setName(key);
        return image.setScale(40 / image.width);
      });
    return index => {
      if (index === undefined) for (const frame of frames) frame.destroy();
    };
  };
}

/** 북쪽 마을: 퀘스트를 받으면 시아와 리네아가 먼저 개울로 떠난다. */
export const LANTERN_MAKERS_LEAVE: StageDefinition = {
  id: 'lantern-makers-leave',
  preload(scene, quests) {
    if (threeLanternsStep(quests) === 6) preloadLanternMaterials(scene);
  },
  create: ctx => ({
    dialogueCue: lanternFramesCue(ctx.scene, 'linea'),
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
  preload: preloadLanternMaterials,
  create: ctx => ({
    dialogueCue: lanternFramesCue(ctx.scene, 'sia'),
    hint: () => '동쪽 개울가 · 등불 뼈대로 쓸 버들가지를 찾으세요',
  }),
};
