// 9장 서브 「달라진 종지기」: 갈대밭 늪의 물길을 막은 통나무 더미. 규칙은 story/logJam.ts. 통나무마다 객체를 놓고 아래에 깔린 것부터 그린다.
import type Phaser from 'phaser';
import { LOG_JAM, LOG_JAM_SPOT_ID, JAM_CLEARED_LINES, changedBellringerStep, logJamActive } from '../../story/changedBellringer';
import { hero, scene as narrate } from '../../story/chapterSixParts';
import { JAM_LOGS, LogJam } from '../../story/logJam';
import type { StageChoice, StageDefinition } from './MapStage';
import { loadStageImage } from './frostRidge';

const ART = import.meta.glob<string>('../../assets/maps/reed-swamp/log-jam/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const logTexture = (id: string) => `swamp-jam-${id}`;

interface LogLook { readonly x: number; readonly y: number; readonly length: number; readonly angle: number }
const LOOKS: Record<string, LogLook> = {
  black: { x: 0, y: -8, length: 290, angle: 0.03 },
  mossy: { x: -62, y: -26, length: 210, angle: -0.5 },
  forked: { x: 58, y: -28, length: 220, angle: 0.52 },
  birch: { x: 6, y: -48, length: 230, angle: -0.12 },
  rope: { x: 40, y: -60, length: 190, angle: -0.27 },
};

function placeLog(scene: Phaser.Scene, id: string): Phaser.GameObjects.Image {
  const { x, y, length, angle } = LOOKS[id]!;
  const image = scene.add.image(LOG_JAM.x + x, LOG_JAM.y + y, logTexture(id)).setRotation(angle).setName(`jam-${id}`);
  return image.setScale(length / image.width);
}

export const LOG_JAM_STAGE: StageDefinition = {
  id: 'log-jam',
  active: logJamActive,
  preload(scene) {
    for (const [path, url] of Object.entries(ART)) {
      loadStageImage(scene, logTexture(path.slice(path.lastIndexOf('/') + 1, -5)), url);
    }
  },
  create(ctx) {
    const jam = new LogJam();
    const pictures = new Map(JAM_LOGS.map((log, i) => [log.id, placeLog(ctx.scene, log.id).setDepth(LOG_JAM.y + i * 0.01)]));
    const show = () => { for (const [id, picture] of pictures) picture.setVisible(jam.has(id)); };
    ctx.addObstacles([{ x: LOG_JAM.x, y: LOG_JAM.y - 14, rx: 140, ry: 26 }]);
    return {
      choice(spotId): StageChoice | undefined {
        if (spotId !== LOG_JAM_SPOT_ID || changedBellringerStep(ctx.quests) !== 1) return undefined;
        return {
          title: '어느 나무부터 뺄까?',
          hint: '서로 얽혀 있다. 위에 아무것도 얹히지 않은 나무부터 빼야 한다.',
          options: jam.logs.map(log => ({ label: log.name, choose: () => {
            const pull = jam.pull(log.id);
            show();
            if (pull.kind === 'pinned') return { lines: [narrate(log.name, '힘껏 당겨도 꿈쩍하지 않는다.'), hero(`(${pull.by.name}에 눌려 있어.)`)] };
            if (pull.kind === 'pulled') return { lines: [narrate(log.name, '끙, 소리와 함께 나무가 빠져나온다. 틈으로 물이 졸졸 샌다.')] };
            return { lines: JAM_CLEARED_LINES, records: 'log-jam' as const };
          } })),
        };
      },
      sync(quests) {
        if (!logJamActive(quests)) {
          ctx.setObstacles([]);
          for (const picture of pictures.values()) picture.setVisible(false);
        }
      },
      destroy() { for (const picture of pictures.values()) picture.destroy(); },
    };
  },
};
