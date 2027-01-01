// 물안개 나루 (2장): 강 위 안개, 종소리의 밤(잠든 여관 주인과 물가의 안개 길), 밤·주물터 출구 막기, 배 타는 곳,
// 고친 여관 지붕, 나루에서만 쓰는 그림 불러오기. 여관·대장간의 종소리 연출(장면의 nightBellStage)과
// 연·도강은 대화와 연출 흐름에 묶여 있어 아직 GameScene에 있다. 종지기와 사라진 다섯의 증인 몸짓은 대화 훅으로 옮겼다.
import type Phaser from 'phaser';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import { NightBellStage, preloadNightBellRiverArt } from '../../scenes/NightBellStage';
import {
  BELL_RINGER_CAUGHT_POSES, FERRY_PEOPLE, JOAN, BELL_RINGER_LEAVE_PATH, FERRY_WITNESS_POSES, FERRY_ISLAND_BOAT, FERRY_RIVERBANK, FERRY_SLEEPWALK_PATH, ferryInnRepaired, ferryNight, ferryNightStep, foundryOpen, islandOpen,
  mistIslandStep, risingBoatStep, thatNightStep,
} from '../../story/chapterTwo';
import { FERRY_EAST_BANK_BOAT } from '../eastBank';
import { FerryScenery, FERRY_INN_REPAIRED } from '../ferryVillageArt';
import { preloadKiteStage } from '../KiteStage';
import { preloadEastBankCrossing, preloadMistIsland } from '../mistIslandArt';
import type { MapId } from '../maps';
import { preloadRiverCrossingArt } from '../riverCrossingArt';
import { overPassStep } from '../../story/chapterNine';
import type { NpcDef, NpcId } from '../npcs';
import type { MapStage, StageDefinition } from './MapStage';

/** 나루에서만 쓰는 그림: 연 날리기, 안개섬으로 노 저어 건너는 장면, 동쪽 강변으로 건너는 장면, 퀘스트 9의 밤 발자국을 따라 나오는 안개 환영 */
export const FERRY_ART: StageDefinition = {
  id: 'ferry-art',
  preload(scene, quests) {
    // 퀘스트 9의 밤에는 발자국을 따라가다 안개 환영이 나타나므로 미리 읽어 둔다.
    if (thatNightStep(quests) !== undefined) preloadMonsters(scene, [{ key: 'mist-phantom' }]);
    preloadKiteStage(scene);
    const crossing = (overPassStep(quests) ?? Infinity) < Infinity;
    if (crossing) preloadRiverCrossingArt(scene);
    if (mistIslandStep(quests) !== undefined || risingBoatStep(quests) !== undefined) preloadMistIsland(scene);
    // 다시 뜨는 배부터 강가의 첫 일을 마칠 때까지(동쪽 강변에 내리기 전에 앱을 닫았으면 처음 화면에서 이어 할 때 도강을 다시 본다),
    // 그리고 9장에서 조안이 강을 건네줄 때
    if (crossing || risingBoatStep(quests) !== undefined
      || (quests['rising-boat']?.status === 'done' && quests['white-flower-mark']?.status !== 'done')) preloadEastBankCrossing(scene);
  },
  create: () => ({}),
};

/** 섬 장면에서 쓰는 에반·모르간·조안의 연출 동작 그림(불러오기만, 놓는 것은 chapterTwoNpcs와 MistHoldout) */
function islandActionNpcs(mapId: MapId): NpcDef[] {
  if (mapId !== 'mist-island' && mapId !== 'ferry-village') return [];
  const evan = FERRY_PEOPLE.find(n => n.id === 'evan'), morgan = FERRY_PEOPLE.find(n => n.id === 'morgan');
  if (!evan || !morgan) return [];
  return [
    ...['cocoon-kneel', 'cocoon-protect', 'rope-pull-loop'].map(storyAction => ({ ...evan, storyAction })),
    { ...morgan, storyAction: 'work-loop' },
    ...['awaken', 'supported-stand', 'reunion-embrace'].map(storyAction => ({ ...JOAN, storyAction })),
  ];
}

/**
 * 나루 사람들의 걷기·이야기 동작 그림. 나루, 나루의 실내, 갈대밭 늪, 안개섬에서 불러 둔다
 * (누가 서 있는지는 장면의 chapterTwoNpcs가 고른다). 나루와 섬에서는 섬 장면의 동작도 함께.
 */
export const FERRY_PEOPLE_ART: StageDefinition = {
  id: 'ferry-people-art',
  preload: (scene, _quests, mapId) => preloadNpcs(scene, [...FERRY_PEOPLE, ...islandActionNpcs(mapId)]),
  create: ctx => ({
    dialoguePoses: ({ npc, result }) => ctx.mapId === 'ferry-village' && npc === 'joan'
      && result?.progressed?.id === 'rising-boat' && risingBoatStep(result.state) === 2
      ? ['reunion-shoulder', 'reunion-embrace', 'stand-lean', 'stand-straighten',
        'stand-address', 'reunion-smile', 'reunion-support', 'stand-settle']
      : undefined,
  }),
};

/** 강 위를 떠도는 안개 (안개를 잣는 자를 가라앉히기 전까지) */
export const FERRY_SCENERY: StageDefinition = {
  id: 'ferry-scenery',
  active: quests => quests['mist-weaver']?.status !== 'done',
  create(ctx) {
    const scenery = new FerryScenery(ctx.scene);
    return { update: now => scenery.update(now) };
  },
};

/**
 * 퀘스트 6 종소리의 밤 (단계 1~2). 1: 잠든 여관 주인이 여관 문 앞에서 물가로 걷고, 안개 환영 셋을 물리치기 전에는
 * 말을 걸 수 없다. 2: 물가에 닿으면 그 자리에 잠든 채 서 있고, 강 위에 안개 길이 깔린다(맵을 다시 열지 않아도).
 * 물가에서 깨우는 장면(GameScene.startRiverWake)이 이 안개 길을 풀어 낸다(fog).
 */
export const FERRY_NIGHT: StageDefinition<MapStage & { readonly fog: NightBellStage | undefined }> = {
  id: 'ferry-night',
  active: quests => ferryNightStep(quests) !== undefined,
  preload: preloadNightBellRiverArt,
  create(ctx) {
    let fog = ferryNightStep(ctx.quests) === 2 ? new NightBellStage(ctx.scene, { fogPath: true }) : undefined;
    let walking = false;
    return {
      get fog() { return fog; },
      sync(quests) {
        const step = ferryNightStep(quests);
        const sleeper = ctx.npcById('fog-innkeeper');
        // 처음 맞출 때 한 번만 걷기 시작한다. 단계 1 → 2로 넘어가도 하던 대로 물가까지 걷는다.
        if (sleeper && !walking) {
          walking = true;
          if (step === 1) sleeper.startSleepwalk(FERRY_SLEEPWALK_PATH);
          if (step === 2) sleeper.startSleepwalk([FERRY_RIVERBANK]);
        }
        if (sleeper && step === 1) ctx.setTalkable(sleeper, false);
        if (sleeper && step === 2) ctx.setTalkable(sleeper, true);
        if (step === 2 && !fog) {
          fog = new NightBellStage(ctx.scene, { fogPath: true });
          fog.layout(ctx.scene.scale.gameSize.width);
        }
      },
      update: now => fog?.update(now),
      layout: width => fog?.layout(width),
    };
  },
};

export const FERRY_GATES: StageDefinition = {
  id: 'ferry-gates',
  create: () => ({
    exitBlock(exit, quests) {
      // 2장 밤의 종소리 진행 중에는 나루를 벗어나 대낮 맵으로 이동하지 못한다.
      if (ferryNight(quests)) return '한밤중이다. 강가에서 들려오는 종소리부터 확인해야 한다';
      // 퀘스트 10(마르타의 노래)을 받기 전에는 나루 북쪽 끝 흙길로 주물터에 올라가지 않는다.
      if (exit.to === 'abandoned-foundry' && !foundryOpen(quests)) return '강 상류로 올라갈 일은 아직 없다';
      return undefined;
    },
  }),
};

/** 강가의 배 타는 곳: 섬에 건너간 뒤로 밀수선으로 안개섬을, 다시 뜨는 배를 마친 뒤로 동쪽 강변을 오간다. */
export const FERRY_BOATS: StageDefinition = {
  id: 'ferry-boats',
  create: () => ({
    spots: quests => [
      ...(islandOpen(quests) ? [FERRY_ISLAND_BOAT] : []),
      ...(quests['rising-boat']?.status === 'done' ? [FERRY_EAST_BANK_BOAT] : []),
    ],
  }),
};

/** 서브 퀘스트 "새는 지붕"을 끝내면 나루 여관을 지붕을 고친 그림으로 바꾼다(그림 크기가 같다). */
export const FERRY_INN_ROOF: StageDefinition = {
  id: 'ferry-inn-roof',
  create: ({ scene }) => ({
    sync(quests) {
      if (!ferryInnRepaired(quests) || !scene.textures.exists(FERRY_INN_REPAIRED)) return;
      const image = scene.children.getByName('village-prop-inn') as Phaser.GameObjects.Image | null;
      if (!image || image.texture.key === FERRY_INN_REPAIRED) return;
      const width = image.displayWidth;
      image.setTexture(FERRY_INN_REPAIRED).setScale(1);
      image.setScale(width / image.width);
    },
  }),
};

/** 퀘스트 8: 갈대 사이에서 종을 치다 들킨 사내는 대사 줄마다 놀라 종을 내리고 고개를 숙이고, 대화가 끝나면 모르간이 창고 쪽으로 데려간다. */
export const BELL_RINGER_STAGE: StageDefinition = {
  id: 'bell-ringer',
  create: ctx => ({
    dialoguePoses: ({ npc, result }) => npc === 'bell-ringer' && result?.progressed?.id === 'two-bells' ? BELL_RINGER_CAUGHT_POSES : undefined,
    talked: ({ npc, person, result }) => {
      if (npc === 'bell-ringer' && result?.stepDone?.npc === 'bell-ringer' && person) ctx.sendNpcAway(person, BELL_RINGER_LEAVE_PATH);
    },
  }),
};

/** 퀘스트 7 "사라진 다섯": 증인들(에반, 어부의 딸, 약초 가게 할머니)은 이야기하는 동안 줄마다 몸짓이 바뀐다. */
export const FERRY_WITNESSES: StageDefinition = {
  id: 'ferry-witnesses',
  create: () => ({
    dialoguePoses: ({ npc, result }) => result?.progressed?.id === 'missing-five' ? FERRY_WITNESS_POSES[npc as NpcId] : undefined,
  }),
};
