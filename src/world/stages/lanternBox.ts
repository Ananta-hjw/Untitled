import closedUrl from '../../assets/chapter6/lantern-box/chest-closed.webp?url';
import openUrl from '../../assets/chapter6/lantern-box/chest-open.webp?url';
import { LANTERN_BOX_ART_AT, LANTERN_BOX_CLOSE_LINE, LANTERN_BOX_OPEN_LINE, chapterSixStarted } from '../../story/chapterSix';
import { LANTERN_BOX_ILLUSTRATIONS } from '../lanternBoxArt';
import { loadStageImage } from './frostRidge';
import type { StageDefinition } from './MapStage';

const CLOSED = 'chapter6-lantern-box-closed';
const OPEN = 'chapter6-lantern-box-open';
const LANTERN = LANTERN_BOX_ILLUSTRATIONS['sia-recovered-lantern'].key;
const BOX_WIDTH = 108;
const LANTERN_WIDTH = 26;

export const LANTERN_BOX_STAGE: StageDefinition = {
  id: 'rowen-lantern-box-art',
  active: chapterSixStarted,
  preload(scene) {
    loadStageImage(scene, CLOSED, closedUrl);
    loadStageImage(scene, OPEN, openUrl);
    for (const { key, url } of Object.values(LANTERN_BOX_ILLUSTRATIONS)) loadStageImage(scene, key, url);
  },
  create(ctx) {
    const { scene } = ctx;
    const { x, y } = LANTERN_BOX_ART_AT;
    const box = scene.add.image(x, y, CLOSED).setOrigin(.5, 1).setDepth(y).setName('rowen-lantern-box');
    const lantern = scene.add.image(x - 7, y - 57, LANTERN).setOrigin(.5, 1).setDepth(y + .1)
      .setName('rowen-box-unlit-lantern').setVisible(false);
    lantern.setScale(LANTERN_WIDTH / lantern.width);
    ctx.addObstacles([{ x, y: y - 16, rx: 45, ry: 16, shape: 'rect' }]);

    const display = (open: boolean) => {
      box.setTexture(open ? OPEN : CLOSED).setScale(BOX_WIDTH / box.width);
      lantern.setVisible(open);
    };
    display(false);
    return {
      inspectionLine(spot, index) {
        if (spot === 'lantern-box') display(index >= LANTERN_BOX_OPEN_LINE && index < LANTERN_BOX_CLOSE_LINE);
      },
      sync: () => display(false),
      destroy() { lantern.destroy(); box.destroy(); },
    };
  },
};
