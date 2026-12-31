// 1장 서브 「사라지는 호박파이」의 연출 (story/pumpkinPie.ts): 여관 부엌의 접시와 통, 광장의 뒤쫓기, 습격 뒤 루안 곁의 파이.
import { Npc, preloadNpcs } from '../../entities/Npc';
import {
  HOODED_FIGURE, PIE_BARREL, PIE_BESIDE_RUAN, PIE_CAUGHT_LINES, PIE_CHASE_PATH, PIE_CHASE_START, PIE_HIDEOUT, PIE_PLATE, PIE_UNMASK_LINE,
  pieBesideRuan, pieChase, pumpkinPieStep,
} from '../../story/pumpkinPie';
import { preloadStealthArt } from '../bronzeArt';
import { mapObstacles } from '../maps';
import { NPCS } from '../npcs';
import { PIE_ART, preloadPieArt } from '../pieArt';
import { Sneaker } from '../stealth';
import { StealthStage } from '../StealthStage';
import type { MapStage, StageDefinition } from './MapStage';

/** 여관 부엌: 창가 선반의 빈 접시와 숨을 수 있는 큰 통 */
export const PIE_KITCHEN: StageDefinition = {
  id: 'pie-kitchen',
  active: quests => quests['watch-report']?.status === 'done' && quests['festival-eve']?.status !== 'done',
  preload: scene => preloadPieArt(scene, ['plate', 'pie', 'barrel']),
  create(ctx) {
    const barrel = ctx.scene.add.image(PIE_BARREL.x, PIE_BARREL.y + 16, PIE_ART.barrel).setOrigin(0.5, 1).setDepth(PIE_BARREL.y);
    barrel.setScale(104 / barrel.width);
    ctx.addObstacles([PIE_BARREL]);
    const plate = ctx.scene.add.image(PIE_PLATE.x, PIE_PLATE.y, PIE_ART.plate).setDepth(PIE_PLATE.y + 20);
    return {
      // 접시는 부탁을 받은 뒤에 비고, 그 전과 다 해결한 뒤에는 파이가 식고 있다.
      sync(quests) {
        plate.setTexture(pumpkinPieStep(quests) === undefined ? PIE_ART.pie : PIE_ART.plate);
        plate.setScale(74 / plate.width);
      },
    };
  },
};

/** 광장: 두건 쓴 사람이 걷다가 뒤를 돌아본다. 수련장 뒤에 닿으면 말을 걸 수 있고, 대화 중에 두건을 벗는다. */
export const PIE_CHASE: StageDefinition = {
  id: 'pie-chase',
  active: pieChase,
  preload(scene) {
    preloadStealthArt(scene);
    preloadNpcs(scene, [HOODED_FIGURE, ...NPCS.filter(n => n.id === 'ruan')]);
  },
  create(ctx) {
    const sneaker = new Sneaker(PIE_CHASE_PATH);
    let view: StealthStage | undefined = new StealthStage(ctx.scene, [{ post: sneaker, body: new Npc(ctx.scene, { ...HOODED_FIGURE, x: sneaker.x, y: sneaker.y }) }], mapObstacles(ctx.map));
    let thief: Npc | undefined;
    const stop = () => { view?.destroy(); view = undefined; };
    const stage: MapStage = {
      get stealth() {
        return view && { view, caught: () => ({ lines: PIE_CAUGHT_LINES, to: { map: 'village' as const, at: { ...PIE_CHASE_START } } }) };
      },
      hint: () => '두건 쓴 사람 · 돌아볼 때 물러나거나 숨으세요',
      update() {
        if (!view || view.caught || !sneaker.arrived) return;
        stop();
        thief = ctx.addNpc(HOODED_FIGURE);
        thief.setQuestMarker('target');
        ctx.callout('두건 쓴 사람이 수련장 뒤에 멈춰 섰다');
      },
      dialogueCue(talk) {
        if (talk.npc !== HOODED_FIGURE.id || !talk.result) return undefined;
        return line => {
          if (line !== PIE_UNMASK_LINE || !thief?.visible) return;
          thief.setVisible(false);
          const ruan = ctx.addNpc({ ...NPCS.find(n => n.id === 'ruan')!, x: PIE_HIDEOUT.x, y: PIE_HIDEOUT.y });
          ruan.talkedTo(ctx.now, ctx.hero);
        };
      },
      talked(talk) {
        if (talk.npc !== HOODED_FIGURE.id || !thief) return;
        ctx.removeNpc(thief);
        thief = undefined;
      },
      destroy: stop,
    };
    return stage;
  },
};

/** 습격 뒤의 광장: 다친 루안 곁에 놓인 파이 */
export const PIE_BESIDE_RUAN_STAGE: StageDefinition = {
  id: 'pie-beside-ruan',
  active: quests => pieBesideRuan(quests),
  preload: scene => preloadPieArt(scene, ['pie']),
  create(ctx) {
    const pie = ctx.scene.add.image(PIE_BESIDE_RUAN.x, PIE_BESIDE_RUAN.y, PIE_ART.pie).setDepth(PIE_BESIDE_RUAN.y - 12);
    pie.setScale(64 / pie.width);
    return {};
  },
};
