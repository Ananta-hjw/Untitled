// 6장 메인 3 「바람 쐬는 날」의 연출 (story/lineaOuting.ts): 도란의 손수레와 자갈길, 해 질 녘 방의 세레나.
import type Phaser from 'phaser';
import gravelUrl from '../../assets/chapter6/linea-outing/road-gravel.webp?url';
import { preloadNpcs } from '../../entities/Npc';
import { CART_AT_WELL, CART_ROAD, GREETINGS, cartParkedAt, greeterDef, lineaIsOut } from '../../story/lineaOuting';
import { poseOnRoad } from '../../story/cartRide';
import { HandcartArt, preloadHandcart } from '../cartArt';
import type { MapStage, StageDefinition } from './MapStage';

/** 손수레가 선 동안 시온이 지나가지 못하는 넓이 */
const CART_FOOTPRINT = { rx: 62, ry: 24 } as const;
/** 땅에 붙은 그림의 깊이 (사람과 소품보다 늘 아래) */
const GROUND_DEPTH = -40;
const GRAVEL = 'outing-road-gravel';
const GRAVEL_CELL = { frameWidth: 112, frameHeight: 72 };
const GRAVEL_VARIANTS = 6;
const PATCHES_PER_STRETCH = 3;

export interface HandcartStage extends MapStage {
  readonly cart: HandcartArt | undefined;
}

/** 길 위에 흩어진 자갈. 놀이의 규칙(CART_ROAD.rough)과 같은 구간에만 깐다. */
function placeGravel(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const patches = scene.add.container(0, 0).setDepth(GROUND_DEPTH).setName(GRAVEL);
  CART_ROAD.rough.forEach(([from, to], stretch) => {
    const span = (to - from) / PATCHES_PER_STRETCH;
    for (let i = 0; i < PATCHES_PER_STRETCH; i++) {
      const { x, y, dx, dy } = poseOnRoad(CART_ROAD.path, from + (i + .5) * span);
      const spread = (i - 1) * (stretch % 2 ? -8 : 8);
      const variant = (stretch * PATCHES_PER_STRETCH + i) % GRAVEL_VARIANTS;
      const patch = scene.add.image(x - dy * spread, y + dx * spread, GRAVEL, variant)
        .setRotation(Math.atan2(dy, dx)).setFlipX(stretch % 2 !== 0);
      patches.add(patch);
    }
  });
  return patches;
}

export const LINEA_OUTING_STAGE: StageDefinition<HandcartStage> = {
  id: 'linea-outing',
  active: lineaIsOut,
  preload(scene) {
    preloadHandcart(scene);
    if (!scene.textures.exists(GRAVEL)) scene.load.spritesheet(GRAVEL, gravelUrl, GRAVEL_CELL);
    preloadNpcs(scene, GREETINGS.map(greeterDef));
  },
  create(ctx) {
    let cart: HandcartArt | undefined, gravel: Phaser.GameObjects.Container | undefined;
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
        gravel ??= placeGravel(ctx.scene);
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
