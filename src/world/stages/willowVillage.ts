// 버들목 (3장): 도나의 집 앞 아린의 화분(서브 「아린의 화분」), 순례자 길로 나서는 출구 막기와 전체 지도의 안내.
import { WHITE_FLOWER_QUEST, pilgrimRoadOpen, renMapBought } from '../../story/chapterThree';
import joanRowUrl from '../../assets/maps/willow-village/quest-art/joan-solo-row.webp?url';
import joanRowData from '../../assets/maps/willow-village/quest-art/joan-solo-row-frames.json';
import { ARIN_QUEST, arinStep } from '../../story/chapterThreeSides';
import { ArinPotStage, preloadArinPot } from '../SideQuestStage';
import { WILLOW_STORE_PROPS } from '../willowVillage';
import type { StageDefinition } from './MapStage';

const STORE_ART = import.meta.glob<string>('../../assets/maps/willow-village/interiors/store/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export const WILLOW_STORE_STAGE: StageDefinition = {
  id: 'willow-store-interior',
  preload(scene) {
    for (const { texture, frame } of WILLOW_STORE_PROPS) {
      if (texture && !scene.textures.exists(texture)) {
        scene.load.image(texture, STORE_ART[`../../assets/maps/willow-village/interiors/store/${frame}.webp`]!);
      }
    }
  },
  create: () => ({}),
};

export const JOAN_SOLO_ROW = { key: 'willow-joan-solo-row', url: joanRowUrl, ...joanRowData };

export const WILLOW_DOCK_STORY: StageDefinition = {
  id: 'willow-dock-story',
  preload(scene) {
    if (!scene.textures.exists(JOAN_SOLO_ROW.key)) scene.load.image(JOAN_SOLO_ROW.key, JOAN_SOLO_ROW.url);
  },
  create(ctx) {
    if (ctx.scene.textures.exists(JOAN_SOLO_ROW.key)) {
      const texture = ctx.scene.textures.get(JOAN_SOLO_ROW.key);
      for (const f of JOAN_SOLO_ROW.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
    return {
      update() {
        const joan = ctx.npcById('joan');
        if (!ctx.previewing && joan && !joan.walking && !joan.currentStoryAction) joan.setStoryAction('lower-pole');
      },
      dialoguePoses: ({ npc, result }) => npc === 'ren' && result?.progressed?.id === 'river-end-promise' && result.stepDone
        ? result.stepDone.cost ? ['map-partly-rolled', 'map-open'] : ['map-partly-rolled']
        : undefined,
    };
  },
};

export const ARIN_SCAR_STAGE: StageDefinition = {
  id: 'arin-scar',
  create: () => ({
    dialoguePoses: talk => talk.npc === 'arin' && talk.result?.progressed?.id === WHITE_FLOWER_QUEST
      ? ['lift-hand', 'show-scar'] : undefined,
  }),
};

export const ARIN_POT_STAGE: StageDefinition = {
  id: 'arin-pot',
  preload: preloadArinPot,
  create(ctx) {
    const pot = new ArinPotStage(ctx.scene);
    return {
      sync: quests => pot.sync(quests),
      dialoguePoses: ({ npc, result }) => npc === 'arin' && result?.progressed?.id === ARIN_QUEST
        && arinStep(result.state) === 14
        ? ['drawings-held', 'drawings-open', 'drawings-offer', 'drawings-hold']
        : undefined,
    };
  },
};

/**
 * 3장 메인 3을 받기 전에는 버들목 남동쪽 흙길로 순례자 길에 나서지 않는다.
 * 메인 2에서 렌의 큰 길 지도를 산 뒤로는 전체 지도에 그 길(순례자 길 · 연못골)이 계획된 길로 보인다.
 */
export const PILGRIM_ROAD_GATE: StageDefinition = {
  id: 'pilgrim-road-gate',
  create: () => ({
    exitBlock: (exit, quests) => exit.to === 'pilgrim-road' && !pilgrimRoadOpen(quests)
      ? '남동쪽 순례자 길로 떠날 때가 아직 아니다'
      : undefined,
    worldMapNote: () => '순례자 길은 강 끝의 약속을 마친 뒤 열립니다',
    plannedRoad: quests => renMapBought(quests) && !pilgrimRoadOpen(quests)
      ? { at: { x: 3420, y: 2700 }, label: '연못골 · 하얀 샘 (렌의 지도)' }
      : undefined,
  }),
};
