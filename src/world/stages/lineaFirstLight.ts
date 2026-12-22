import Phaser from 'phaser';
import poseUrl from '../../assets/chapter6/linea-first-light/bedside.webp?url';
import poseAtlas from '../../assets/chapter6/linea-first-light/bedside-frames.json';
import lightUrl from '../../assets/chapter6/linea-first-light/fingertip-light.webp?url';
import { LANTERN_BOX_QUEST, lanternBoxStep } from '../../story/chapterSix';
import { loadStageImage } from './frostRidge';
import type { StageDefinition } from './MapStage';

const POSE = 'linea-first-light-pose';
const LIGHT = 'linea-first-light-glow';
const LIGHT_CELL = 256;
const LIGHT_FRAMES = 4;
const LIGHT_FRAME_MS = 115;
const LIGHT_SIZE = 66;
const LIGHT_OPACITY = .65;
/** 6장 메인 2 단계 1의 대사 줄. */
const FALTER_LINE = 11;
const CATCH_LINE = 13;
const SETTLE_LINE = 14;
const LIGHT_DELAY_MS = 900;
const POSE_BY_NAME = new Map(poseAtlas.frames.map(frame => [frame.name, frame]));

export const LINEA_FIRST_LIGHT_STAGE: StageDefinition = {
  id: 'linea-first-light',
  active: quests => lanternBoxStep(quests) === 1,
  preload(scene) {
    loadStageImage(scene, POSE, poseUrl);
    loadStageImage(scene, LIGHT, lightUrl);
  },
  create(ctx) {
    const { scene } = ctx;
    const poseTexture = scene.textures.get(POSE);
    for (const frame of poseAtlas.frames) {
      if (!poseTexture.has(frame.name)) poseTexture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
    }
    const lightTexture = scene.textures.get(LIGHT);
    for (let i = 0; i < LIGHT_FRAMES; i++) {
      const name = String(i);
      if (!lightTexture.has(name)) lightTexture.add(name, 0, i % 2 * LIGHT_CELL, Math.floor(i / 2) * LIGHT_CELL, LIGHT_CELL, LIGHT_CELL);
    }
    const pose = scene.add.image(0, 0, POSE).setName(POSE).setVisible(false);
    const light = scene.add.image(0, 0, LIGHT, '0').setName(LIGHT).setBlendMode(Phaser.BlendModes.ADD)
      .setDisplaySize(LIGHT_SIZE, LIGHT_SIZE).setVisible(false);
    let elapsed: number | undefined;

    function stopLight(): void {
      elapsed = undefined;
      light.setVisible(false);
    }

    return {
      dialogueCue({ npc, person, result }) {
        if (npc !== 'linea' || !person || result?.progressed?.id !== LANTERN_BOX_QUEST || result.state[LANTERN_BOX_QUEST]?.step !== 2) return;
        const scale = person.def.height / poseAtlas.bodyHeight;
        const depth = person.depth + 1;
        return index => {
          if (index === undefined) {
            pose.setVisible(false);
            stopLight();
            person.setVisible(true);
            ctx.setHeroVisible(true);
            return;
          }
          const name = index < FALTER_LINE ? 'journal' : index < CATCH_LINE ? 'falter' : index < SETTLE_LINE ? 'catch' : 'settled';
          const frame = POSE_BY_NAME.get(name);
          if (!frame) return;
          person.setVisible(false);
          ctx.setHeroVisible(false);
          pose.setFrame(frame.name).setOrigin(frame.anchorX / frame.w, frame.anchorY / frame.h)
            .setPosition(person.x, person.y).setScale(scale).setDepth(depth).setVisible(true);
          stopLight();
          if (index === CATCH_LINE && frame.handX !== undefined && frame.handY !== undefined) {
            elapsed = -LIGHT_DELAY_MS;
            light.setPosition(person.x + (frame.handX - frame.anchorX) * scale, person.y + (frame.handY - frame.anchorY) * scale)
              .setDepth(depth + 1).setFrame('0').setAlpha(LIGHT_OPACITY);
          }
        };
      },
      dialogueUpdate(deltaMs) {
        if (elapsed === undefined) return;
        elapsed += deltaMs;
        if (elapsed < 0) return;
        const frame = Math.floor(elapsed / LIGHT_FRAME_MS);
        if (frame >= LIGHT_FRAMES) stopLight();
        else light.setFrame(String(frame)).setAlpha(LIGHT_OPACITY * (1 - elapsed / (LIGHT_FRAME_MS * LIGHT_FRAMES))).setVisible(true);
      },
      destroy() {
        pose.destroy();
        light.destroy();
      },
    };
  },
};
