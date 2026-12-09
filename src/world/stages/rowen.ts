// 로웬 마을 (1장, 2장 시작): 습격 중 광장 출구 막기, 북쪽 골목의 단서 그림, 남쪽 들판의 조사 물건 그림,
// 남문 안쪽 페른의 수레. 축제와 습격 무리·수비병은 오프닝 감독·보스전과 엮여 있어 아직 GameScene에 있다.
import brokenLanternUrl from '../../assets/village/alley-clues/broken-lantern.webp?url';
import siaRibbonUrl from '../../assets/village/alley-clues/sia-hair-ribbon.webp?url';
import fernCartDamagedUrl from '../../assets/village/rowen/fern-cart-damaged.webp?url';
import fernCartRepairedUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import type Phaser from 'phaser';
import { chapterPhase } from '../../story/chapterOne';
import { FERN_CART, FERN_CART_FOOTPRINT, fernCartState, fernCartVisible } from '../../story/chapterTwo';
import { preloadChapterOneSpotArt } from '../chapterOneArt';
import type { StageDefinition } from './MapStage';

/** 습격 중 광장에서는 바깥 사냥터로 나가지 못한다. 마을 북쪽(집들)으로는 갈 수 있다. */
export const RAID_GATE: StageDefinition = {
  id: 'raid-gate',
  create: () => ({
    exitBlock: (exit, quests) => chapterPhase(quests) === 'raid' && exit.to !== 'village-north'
      ? '습격을 막은 뒤 이동할 수 있습니다'
      : undefined,
  }),
};

/** 습격 중 북쪽 골목의 단서: 깨진 등불과 시아의 머리끈 (조사 자리는 GameScene.refreshQuests가 놓는다) */
export const ALLEY_CLUE_ART: StageDefinition = {
  id: 'alley-clue-art',
  active: quests => chapterPhase(quests) === 'raid',
  preload(scene) {
    if (!scene.textures.exists('alley-broken-lantern')) scene.load.image('alley-broken-lantern', brokenLanternUrl);
    if (!scene.textures.exists('alley-sia-ribbon')) scene.load.image('alley-sia-ribbon', siaRibbonUrl);
  },
  create: () => ({}),
};

/** 남쪽 들판의 조사 물건 그림 (들꽃·석판 조각 등, world/chapterOneArt.ts) */
export const FIELD_SPOT_ART: StageDefinition = {
  id: 'field-spot-art',
  preload: scene => preloadChapterOneSpotArt(scene),
  create: () => ({}),
};

/** 2장부터 남문 안쪽에 선 페른의 수레. "행상인의 짐"으로 덮개를 갈면 그 자리에서 고친 수레 그림으로 바꾼다. */
export const FERN_CART_STAGE: StageDefinition = {
  id: 'fern-cart',
  active: (quests, mapId) => fernCartVisible(quests, mapId),
  preload(scene) {
    scene.load.image('fern-cart-damaged', fernCartDamagedUrl);
    scene.load.image('fern-cart-repaired', fernCartRepairedUrl);
  },
  create(ctx) {
    const { scene } = ctx;
    const key = `fern-cart-${fernCartState(ctx.quests)}`;
    if (scene.textures.exists(key)) {
      const image = scene.add.image(FERN_CART.x, FERN_CART.y, key).setOrigin(0.5, 1).setDepth(FERN_CART.y).setName('fern-cart');
      image.setScale(FERN_CART.width / image.width);
    }
    ctx.addObstacles([{ ...FERN_CART_FOOTPRINT }]);
    return {
      sync(quests) {
        const image = scene.children.getByName('fern-cart') as Phaser.GameObjects.Image | null;
        const next = `fern-cart-${fernCartState(quests)}`;
        if (!image || image.texture.key === next || !scene.textures.exists(next)) return;
        image.setTexture(next).setScale(1);
        image.setScale(FERN_CART.width / image.width);
      },
    };
  },
};
