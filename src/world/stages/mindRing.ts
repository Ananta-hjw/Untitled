// 마음속 수련의 자리 (world/mindRing.ts): 바닥 원화 위로 물결처럼 번지는 고리가 천천히 움직인다.
import { MIND_CENTER } from '../../story/mindTraining';
import { MIND_RING } from '../mindRing';
import type { StageDefinition } from './MapStage';

const VOID = 0x050915, INK = 0x8fa6d8;
const WAVES = 3, WAVE_MS = 5200;

export const MIND_RING_STAGE: StageDefinition = {
  id: 'mind-ring',
  create(ctx) {
    const { x, y } = MIND_CENTER, { rx, ry } = MIND_RING;
    ctx.scene.add.rectangle(x, y, 6000, 4000, VOID).setDepth(-101);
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
