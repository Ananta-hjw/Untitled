// 9장 서브 「달라진 종지기」: 갈대밭 늪의 물길을 막은 통나무 더미. 규칙은 story/logJam.ts. 그림은 코드로 그린다(위에 얹힌 나무일수록 나중에).
import type Phaser from 'phaser';
import { LOG_JAM, LOG_JAM_SPOT_ID, JAM_CLEARED_LINES, changedBellringerStep, logJamActive } from '../../story/changedBellringer';
import { hero, scene as narrate } from '../../story/chapterSixParts';
import { JAM_LOGS, LogJam } from '../../story/logJam';
import type { StageChoice, StageDefinition } from './MapStage';

interface LogLook { readonly x: number; readonly y: number; readonly length: number; readonly angle: number; readonly color: number; readonly dark: number }
const LOOKS: Record<string, LogLook> = {
  black: { x: 0, y: -8, length: 290, angle: 0.03, color: 0x3f3830, dark: 0x201c18 },
  mossy: { x: -62, y: -26, length: 210, angle: -0.5, color: 0x6b7a42, dark: 0x3d4626 },
  forked: { x: 58, y: -28, length: 220, angle: 0.52, color: 0x7b5a3a, dark: 0x4a3423 },
  birch: { x: 6, y: -48, length: 230, angle: -0.12, color: 0xd9d4c4, dark: 0x8d877a },
  rope: { x: 34, y: -66, length: 190, angle: 0.3, color: 0x9a7348, dark: 0x5c4229 },
};
const THICK = 26;

function drawLog(scene: Phaser.Scene, id: string): Phaser.GameObjects.Graphics {
  const { x, y, length, angle, color, dark } = LOOKS[id]!, half = length / 2;
  const g = scene.add.graphics().setPosition(LOG_JAM.x + x, LOG_JAM.y + y).setRotation(angle).setName(`jam-${id}`);
  g.fillStyle(dark, 1).fillRoundedRect(-half, -THICK / 2 + 4, length, THICK, 12);
  g.fillStyle(color, 1).fillRoundedRect(-half, -THICK / 2, length, THICK - 5, 11);
  g.fillStyle(0xd8b98a, 1).fillEllipse(half - 7, -2, 15, THICK - 6).lineStyle(2, dark, 0.8).strokeEllipse(half - 7, -2, 8, 11);
  g.lineStyle(2, dark, 0.55).lineBetween(-half + 22, -3, half - 34, -5);
  if (id === 'birch') for (let i = -3; i <= 3; i++) g.fillStyle(0x4a463e, 0.8).fillRect(i * 28, -9 + (i & 1) * 7, 13, 3);
  if (id === 'mossy') for (let i = -2; i <= 2; i++) g.fillStyle(0x93a955, 0.9).fillEllipse(i * 36, -10, 32, 9);
  if (id === 'forked') g.lineStyle(13, color, 1).lineBetween(half - 60, 0, half - 14, -40);
  if (id === 'rope') for (let i = -2; i <= 2; i++) g.lineStyle(5, 0xe2c992, 1).lineBetween(i * 11 - 4, -14, i * 11 + 4, 13);
  return g;
}

export const LOG_JAM_STAGE: StageDefinition = {
  id: 'log-jam',
  active: logJamActive,
  create(ctx) {
    const jam = new LogJam();
    const pictures = new Map(JAM_LOGS.map((log, i) => [log.id, drawLog(ctx.scene, log.id).setDepth(LOG_JAM.y + i * 0.01)]));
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
      sync(quests) { if (!logJamActive(quests)) ctx.setObstacles([]); },
      destroy() { for (const picture of pictures.values()) picture.destroy(); },
    };
  },
};
