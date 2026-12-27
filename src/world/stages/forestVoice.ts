// 1장 메인 「숲에서 들린 소리」의 연출 (story/forestVoice.ts): 들판과 숲의 흔적, 나무 속에서 나오는 릭, 불러낼 권속의 그림.
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import { FIELD_TRACKERS, OAK_HUNTERS, RICK, forestVoiceStep, rickNpcs } from '../../story/forestVoice';
import { preloadForestTraces } from '../chapterOneArt';
import type { StageDefinition } from './MapStage';

/** 남쪽 들판과 서쪽 숲길: 흔적 그림, 권속, 다 막아 내면 나무에서 나오는 릭 */
export const FOREST_VOICE_STAGE: StageDefinition = {
  id: 'forest-voice',
  active: quests => forestVoiceStep(quests) !== undefined,
  preload(scene, _quests, mapId) {
    preloadForestTraces(scene, mapId === 'south-field');
    if (mapId === 'west-forest') preloadNpcs(scene, [{ ...RICK, storyAction: 'oak-hide' }]);
    preloadMonsters(scene, mapId === 'south-field' ? FIELD_TRACKERS.map(() => ({ key: 'corrosion-tracker' as const })) : OAK_HUNTERS);
  },
  create: ctx => ({
    sync(quests) {
      if (ctx.previewing || ctx.npcById(RICK.id)) return;
      for (const def of rickNpcs(quests, ctx.mapId)) ctx.addNpc(def);
    },
    hint: quests => {
      const step = forestVoiceStep(quests) ?? 0;
      if (ctx.mapId === 'south-field') return step === 1 || step === 2 ? '남쪽 들판 · 습격 다음 날 아침, 릭의 흔적을 찾으세요' : undefined;
      return step >= 3 && step <= 5 ? '서쪽 숲길 · 끌린 자국이 숲 안쪽으로 이어집니다' : undefined;
    },
  }),
};

/** 로웬 광장: 테온에게 데려다준 릭이 남문 안쪽 자기 자리로 걸어간다. */
export const RICK_RETURNS: StageDefinition = {
  id: 'rick-returns',
  active: quests => (forestVoiceStep(quests) ?? Infinity) <= 7,
  preload: scene => preloadNpcs(scene, [{ ...RICK, storyAction: 'return-walk' }]),
  create: ctx => ({
    sync(quests) {
      const [def] = rickNpcs(quests, ctx.mapId), npc = ctx.npcById(RICK.id);
      if (!def || !npc || (npc.def.x === def.x && npc.def.y === def.y)) return;
      const { x, y } = npc;
      ctx.removeNpc(npc);
      const moved = ctx.addNpc(def);
      moved.placeAt(x, y);
      moved.setStoryAction('return-walk');
      moved.walkTo([{ x: def.x, y: def.y }]);
    },
  }),
};
