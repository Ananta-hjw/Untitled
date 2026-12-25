// 9장 메인 1 「강과 고개를 넘어」: 페른의 수레가 쉬는 고개 쉼터의 저녁(찻물 고르기)과 나루의 낮.
import type Phaser from 'phaser';
import { RIGHT_JAR, TEA_JARS } from '../../story/careSteps';
import {
  FERN_CART_AT_FERRY, FERN_CART_AT_PASS, LINEA_AT_FERRY, LINEA_BY_PASS_FIRE, TEA_LINES, TEA_SPOT_ID, TEA_TABLE, crossingReady, fernAtFerry, fernAtPass, overPassStep,
} from '../../story/chapterNine';
import { hero, say } from '../../story/chapterSixParts';
import type { StageChoice, StageDefinition } from './MapStage';
import { loadStageImage } from './frostRidge';
import { fernCartFootprint, placeFernCart, placeSeat, preloadFernCart } from './whiteCartArt';

const CART_WIDTH = 230;
const TEA_ART = import.meta.glob<string>('../../assets/maps/east-pass/dor-tea/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const teaTexture = (id: string): string => `dor-tea-${id}`;
const TABLE_WIDTH = 170;
const JAR_WIDTH = 40;
const JAR_Y = TEA_TABLE.y - 52;

/** 낮은 탁자와 단지는 접지 위치와 그림을 따로 둔다. */
function placeTea(scene: Phaser.Scene) {
  const { x, y } = TEA_TABLE;
  const place = (id: string, atX: number, atY: number, width: number, depth: number) => {
    const key = teaTexture(id);
    const image = scene.add.image(atX, atY, key).setOrigin(0.5, 1).setDepth(depth).setName(key);
    return image.setScale(width / image.width);
  };
  const table = place('table', x, y, TABLE_WIDTH, y);
  const jars = TEA_JARS.map((jar, i) => place(jar.id, x + (i - 1) * 46, JAR_Y, JAR_WIDTH, y + 1));
  return { table, jars };
}

export const PASS_EVENING_STAGE: StageDefinition = {
  id: 'pass-evening',
  active: fernAtPass,
  preload(scene) {
    preloadFernCart(scene);
    for (const [path, url] of Object.entries(TEA_ART)) {
      loadStageImage(scene, teaTexture(path.slice(path.lastIndexOf('/') + 1, -5)), url);
    }
  },
  create(ctx) {
    const { table, jars } = placeTea(ctx.scene);
    const parts = [placeFernCart(ctx.scene, FERN_CART_AT_PASS, CART_WIDTH), placeSeat(ctx.scene, LINEA_BY_PASS_FIRE), table, ...jars];
    ctx.addObstacles([fernCartFootprint(FERN_CART_AT_PASS), { x: TEA_TABLE.x, y: TEA_TABLE.y - 14, rx: 80, ry: 18, shape: 'rect' }]);
    return {
      hint: () => '고개의 쉼터 · 해 질 녘 · 도르의 모닥불 곁에서 쉬어 가세요',
      choice(spotId): StageChoice | undefined {
        if (spotId !== TEA_SPOT_ID || overPassStep(ctx.quests) !== 8) return undefined;
        return {
          title: '어느 단지를 달일까?',
          hint: '붉은 뿌리는 손끝을 덥히고, 흰 잎은 기침을 재우고, 보라 꽃은 잠이 오게 한다.',
          options: TEA_JARS.map((jar, i) => ({
            label: jar.label,
            choose: () => {
              const cue = (line?: number) => { jars[i]!.setY(line === undefined ? JAR_Y : JAR_Y - 6); };
              return jar.id === RIGHT_JAR
                ? { lines: TEA_LINES, records: 'dor-tea' as const, cue }
                : { lines: [hero(jar.wrong), say('dor', '도르', '아가씨가 뭐라고 했는지 다시 떠올려 보게. 아니면 한 번 더 물어보든가.')], cue };
            },
          })),
        };
      },
      destroy() { for (const part of parts) part.destroy(); },
    };
  },
};

export const FERN_CART_AT_FERRY_STAGE: StageDefinition = {
  id: 'fern-cart-at-ferry',
  active: fernAtFerry,
  preload: preloadFernCart,
  create(ctx) {
    const cart = placeFernCart(ctx.scene, FERN_CART_AT_FERRY, CART_WIDTH);
    const seat = placeSeat(ctx.scene, LINEA_AT_FERRY);
    ctx.addObstacles([fernCartFootprint(FERN_CART_AT_FERRY)]);
    return {
      sync(quests) { seat.setVisible((overPassStep(quests) ?? 0) <= 12); },
      hint: quests => crossingReady(quests) ? '물안개 나루 · 배터의 조안에게 말하면 강을 건넌다' : undefined,
      destroy() { cart.destroy(); seat.destroy(); },
    };
  },
};
