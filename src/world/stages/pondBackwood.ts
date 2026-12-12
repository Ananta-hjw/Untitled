// 연못골 뒷숲 (3장 서브 「카야의 덫」): 샘터와 물꼬, 함께 싸우는 카야의 그림.
// 샘터 버티기(updateSpringHoldout)와 덫은 연못골과 함께 3단계에서 옮긴다.
import { preloadKayaEffects } from '../../scenes/game/systems/AllySystem';
import { companionNpcDef } from '../../entities/companion';
import { preloadNpcs } from '../../entities/Npc';
import { BackwoodStage, preloadBackwoodSpring } from '../SideQuestStage';
import type { StageDefinition } from './MapStage';

export const BACKWOOD_STAGE: StageDefinition = {
  id: 'backwood',
  preload(scene) {
    preloadKayaEffects(scene);
    preloadBackwoodSpring(scene);
    preloadNpcs(scene, [companionNpcDef('kaya', { x: 0, y: 0 })]);
  },
  create(ctx) {
    const stage = new BackwoodStage(ctx.scene);
    return { sync: quests => stage.sync(quests) };
  },
};
