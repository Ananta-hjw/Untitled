// 물안개 나루 (2장): 강 위 안개, 밤·주물터 출구 막기, 고친 여관 지붕, 나루에서만 쓰는 그림 불러오기.
// 밤의 종소리 연출(NightBellStage)은 여관·대장간 장면과 같이 쓰고, 숨어들기·종지기·연·도강은
// 대화와 퀘스트 흐름에 묶여 있어 아직 GameScene에 있다.
import type Phaser from 'phaser';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { ferryInnRepaired, ferryNight, foundryOpen, mistIslandStep, risingBoatStep, thatNightStep } from '../../story/chapterTwo';
import { FerryScenery, FERRY_INN_REPAIRED } from '../ferryVillageArt';
import { preloadKiteStage } from '../KiteStage';
import { preloadMistIsland } from '../mistIslandArt';
import type { StageDefinition } from './MapStage';

/** 나루에서만 쓰는 그림: 연 날리기, 안개섬으로 노 저어 건너는 장면, 퀘스트 9의 밤 발자국을 따라 나오는 안개 환영 */
export const FERRY_ART: StageDefinition = {
  id: 'ferry-art',
  preload(scene, quests) {
    // 퀘스트 9의 밤에는 발자국을 따라가다 안개 환영이 나타나므로 미리 읽어 둔다.
    if (thatNightStep(quests) !== undefined) preloadMonsters(scene, [{ key: 'mist-phantom' }]);
    preloadKiteStage(scene);
    if (mistIslandStep(quests) !== undefined || risingBoatStep(quests) !== undefined) preloadMistIsland(scene);
  },
  create: () => ({}),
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
