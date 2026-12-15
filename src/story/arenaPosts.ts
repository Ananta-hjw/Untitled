import type { ArenaPost, CompanionId } from '../entities/companion.ts';
import type { MidBossId } from '../combat/swampMaw.ts';
import { FOOD_CART } from '../world/frostRidgeRoad.ts';
import { GARDEN_ARENA } from '../world/pondVillage.ts';

/**
 * 보스전에서 손님 동료가 지키는 자리 (Phaser를 쓰지 않아 tools/arena-posts.test.mjs가 직접 불러 검사한다).
 *
 * 결계가 서면 함께 싸우는 손님은 주인공 곁에 붙어 다니지 않고, 그 싸움에서 맡을 일이 있는 자리로 가서 지킨다.
 * - 카야(시들지 않는 정원): 정원지기가 물을 부르면 연못 기슭에서 물풀 덩굴이가 기어 나온다. 사냥꾼인 카야는 결계 서쪽
 *   물가에 자리 잡고 기어 나오는 덩굴이를 쏘아 떨군다 (보스는 원래 노리지 않는다).
 * - 브람(서리갈기 곰): 곰이 노리는 것은 행렬의 식량 수레다. 늙은 용병은 수레 앞을 막아서고, 곰이 수레로 달려들 때만 맞붙는다.
 */
export const ARENA_POSTS: Readonly<Partial<Record<CompanionId, Readonly<Partial<Record<MidBossId, ArenaPost>>>>>> = {
  kaya: {
    'undying-gardener': {
      x: GARDEN_ARENA.x - 500, y: GARDEN_ARENA.y - 130, radius: 560,
      line: '카야: 물가에서 기어 나오는 덩굴이는 내가 맡을게. 넌 정원지기만 봐!',
    },
  },
  bram: {
    'frost-mane': {
      x: FOOD_CART.x - 170, y: FOOD_CART.y + 60, radius: 300,
      line: '브람: 수레는 내가 막는다! 놈이 수레로 달려들면 내가 받아 낼 테니, 넌 놈을 몰아붙여라!',
    },
  },
};

/** 이 동료가 이 보스와 싸울 때 지킬 자리. 없으면 undefined (결계 밖으로 물러나거나 평소처럼 따라온다) */
export function arenaPost(companion: CompanionId | undefined, midBoss: MidBossId | undefined): ArenaPost | undefined {
  if (!companion || !midBoss) return undefined;
  return ARENA_POSTS[companion]?.[midBoss];
}
