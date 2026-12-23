// 6장 메인 3 「바람 쐬는 날」의 연출 (story/lineaOuting.ts): 도란의 손수레와 자갈길, 해 질 녘 방의 세레나.
import type Phaser from 'phaser';
import { preloadNpcs } from '../../entities/Npc';
import { CART_AT_WELL, CART_ROAD, GREETINGS, cartParkedAt, greeterDef, lineaIsOut } from '../../story/lineaOuting';
import { poseOnRoad } from '../../story/cartRide';
import { HandcartArt, preloadHandcart } from '../cartArt';
import type { MapStage, StageDefinition } from './MapStage';

/** 손수레가 선 동안 시온이 지나가지 못하는 넓이 */
const CART_FOOTPRINT = { rx: 62, ry: 24 } as const;
/** 땅에 붙은 그림의 깊이 (사람과 소품보다 늘 아래) */
const GROUND_DEPTH = -40;

export interface HandcartStage extends MapStage {
  readonly cart: HandcartArt | undefined;
}

/** 길 위에 흩어진 자갈. 놀이의 규칙(CART_ROAD.rough)과 같은 구간에만 깐다. */
function drawGravel(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(GROUND_DEPTH);
  for (const [from, to] of CART_ROAD.rough) {
    // 자리마다 늘 같은 자갈이 놓이도록 거리로 흩는다.
    for (let at = from, i = 0; at <= to; at += 5, i++) {
      const pose = poseOnRoad(CART_ROAD.path, at), spread = Math.sin(at * 12.9898) * 46, size = 4 + (i * 7) % 5;
      const x = pose.x - pose.dy * spread, y = pose.y + pose.dx * spread * 0.6;
      g.fillStyle(0x3d3227, 0.35).fillEllipse(x + 1, y + 2, size * 2.3, size * 1.4);
      g.fillStyle([0x9c9284, 0xb5aa98, 0x867c70][i % 3]!, 1).fillEllipse(x, y, size * 2, size * 1.25);
    }
  }
  return g;
}

export const LINEA_OUTING_STAGE: StageDefinition<HandcartStage> = {
  id: 'linea-outing',
  active: lineaIsOut,
  preload(scene) {
    preloadHandcart(scene);
    preloadNpcs(scene, GREETINGS.map(greeterDef));
  },
  create(ctx) {
    let cart: HandcartArt | undefined, gravel: Phaser.GameObjects.Graphics | undefined;
    const clear = () => {
      cart?.destroy();
      gravel?.destroy();
      cart = gravel = undefined;
    };
    return {
      get cart() { return cart; },
      sync(quests) {
        const at = cartParkedAt(quests), linea = ctx.npcById('linea');
        if (!at || !linea) { clear(); return; }
        gravel ??= drawGravel(ctx.scene);
        cart ??= new HandcartArt(ctx.scene, at.x, at.y);
        cart.place(at.x, at.y, at === CART_AT_WELL ? -1 : 1, 0, 0);
        cart.seat(linea, at.x, at.y);
        ctx.setObstacles([{ x: at.x, y: at.y - 8, ...CART_FOOTPRINT }]);
      },
      hint: () => '마을 북쪽 · 리네아가 손수레에 타고 있습니다',
      destroy: clear,
    };
  },
};
