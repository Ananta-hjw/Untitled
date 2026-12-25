// 9장 메인 1 「강과 고개를 넘어」: 페른의 수레가 쉬는 고개 쉼터의 저녁(찻물 고르기)과 나루의 낮.
import type Phaser from 'phaser';
import { RIGHT_JAR, TEA_JARS } from '../../story/careSteps';
import {
  FERN_CART_AT_FERRY, FERN_CART_AT_PASS, LINEA_AT_FERRY, LINEA_BY_PASS_FIRE, TEA_LINES, TEA_SPOT_ID, TEA_TABLE, crossingReady, fernAtFerry, fernAtPass, overPassStep,
} from '../../story/chapterNine';
import { hero, say } from '../../story/chapterSixParts';
import type { StageChoice, StageDefinition } from './MapStage';
import { fernCartFootprint, placeFernCart, placeSeat, preloadFernCart } from './whiteCartArt';

const CART_WIDTH = 230;
/** 단지 뚜껑의 빛깔 (TEA_JARS의 차례) */
const LIDS = [0xeef0e4, 0x9a6fb8, 0xb5432e] as const;

/** 도르가 낮은 탁자에 늘어놓은 단지 셋 */
function drawJars(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setPosition(TEA_TABLE.x, TEA_TABLE.y).setDepth(TEA_TABLE.y).setName('dor-tea-jars');
  g.fillStyle(0x1c1a16, 0.3).fillEllipse(0, 2, 170, 26);
  g.fillStyle(0x5f4630, 1).fillRect(-68, -26, 10, 26).fillRect(58, -26, 10, 26);
  g.fillStyle(0x8f6d4a, 1).fillRoundedRect(-78, -38, 156, 16, 5);
  LIDS.forEach((lid, i) => {
    const x = (i - 1) * 46;
    g.fillStyle(0x6e5546, 1).fillEllipse(x, -56, 36, 40).fillStyle(0x8a6c58, 1).fillEllipse(x - 5, -60, 18, 26);
    g.fillStyle(lid, 1).fillEllipse(x, -76, 28, 11).fillCircle(x, -82, 4);
  });
  return g;
}

export const PASS_EVENING_STAGE: StageDefinition = {
  id: 'pass-evening',
  active: fernAtPass,
  preload: preloadFernCart,
  create(ctx) {
    const parts = [placeFernCart(ctx.scene, FERN_CART_AT_PASS, CART_WIDTH), placeSeat(ctx.scene, LINEA_BY_PASS_FIRE), drawJars(ctx.scene)];
    ctx.addObstacles([fernCartFootprint(FERN_CART_AT_PASS), { x: TEA_TABLE.x, y: TEA_TABLE.y - 14, rx: 80, ry: 18, shape: 'rect' }]);
    return {
      hint: () => '고개의 쉼터 · 해 질 녘 · 도르의 모닥불 곁에서 쉬어 가세요',
      choice(spotId): StageChoice | undefined {
        if (spotId !== TEA_SPOT_ID || overPassStep(ctx.quests) !== 8) return undefined;
        return {
          title: '어느 단지를 달일까?',
          hint: '붉은 뿌리는 손끝을 덥히고, 흰 잎은 기침을 재우고, 보라 꽃은 잠이 오게 한다.',
          options: TEA_JARS.map(jar => ({ label: jar.label, choose: () => jar.id === RIGHT_JAR
            ? { lines: TEA_LINES, records: 'dor-tea' as const }
            : { lines: [hero(jar.wrong), say('dor', '도르', '아가씨가 뭐라고 했는지 다시 떠올려 보게. 아니면 한 번 더 물어보든가.')] } })),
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
