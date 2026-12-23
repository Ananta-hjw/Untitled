// 마음속 수련의 자리 (world/mindRing.ts): 어둠 속에 떠오른 둥근 터. 땅 그림을 덮고, 물결처럼 번지는 고리만 천천히 움직인다.
import { MIND_CENTER } from '../../story/mindTraining';
import { MIND_RING } from '../mindRing';
import type { StageDefinition } from './MapStage';

const VOID = 0x0a0c16, FLOOR = 0x27304a, INK = 0x8fa6d8;
const WAVES = 3, WAVE_MS = 5200;

export const MIND_RING_STAGE: StageDefinition = {
  id: 'mind-ring',
  create(ctx) {
    const { x, y } = MIND_CENTER, { rx, ry } = MIND_RING;
    const ground = ctx.scene.add.graphics().setDepth(-60);
    ground.fillStyle(VOID).fillRect(x - 3000, y - 2000, 6000, 4000);
    // 가운데로 갈수록 밝아지는 바닥
    for (let i = 0; i < 10; i++) {
      const k = 1.1 - i * 0.09;
      ground.fillStyle(FLOOR, 0.16).fillEllipse(x, y, rx * 2 * k, ry * 2 * k, 72);
    }
    ground.lineStyle(5, INK, 0.5).strokeEllipse(x, y, rx * 2 + 70, ry * 2 + 44, 72);
    ground.lineStyle(2, INK, 0.28).strokeEllipse(x, y, rx * 2 + 104, ry * 2 + 66, 72);
    const waves = Array.from({ length: WAVES }, () => ctx.scene.add.ellipse(x, y, rx * 2, ry * 2).setStrokeStyle(3, INK).setDepth(-55));
    return {
      update(now) {
        waves.forEach((wave, i) => {
          const t = (now / WAVE_MS + i / WAVES) % 1;
          wave.setScale(0.05 + t * 0.95).setAlpha(0.32 * Math.sin(Math.PI * t));
        });
      },
    };
  },
};
