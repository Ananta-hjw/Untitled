import type { ArenaPost, CompanionId } from '../entities/companion.ts';
import type { MidBossId } from '../combat/midBoss.ts';
import { GARDEN_ARENA } from '../world/pondVillage.ts';
import { LOTUS_ARENA } from '../world/springSource.ts';

/**
 * 보스전에서 손님 동료가 지키는 자리 (Phaser를 쓰지 않아 tools/arena-posts.test.mjs가 직접 불러 검사한다).
 *
 * 결계가 서면 함께 싸우는 손님은 주인공 곁에 붙어 다니지 않고, 그 싸움에서 맡을 일이 있는 자리로 가서 지킨다.
 * - 카야(시들지 않는 정원): 정원지기가 물을 부르면 연못 기슭에서 물풀 덩굴이가 기어 나온다. 사냥꾼인 카야는 결계 서쪽
 *   물가에 자리 잡고 기어 나오는 덩굴이를 쏘아 떨군다 (보스는 원래 노리지 않는다).
 * - 미렐(거듭 피어나는 수련 어미): 치지 않는 치유사는 결계 남서쪽 연못가에 물러서서, 시온에게만 정화와 생명의 장막을 건다.
 */
export const ARENA_POSTS: Readonly<Partial<Record<CompanionId, Readonly<Partial<Record<MidBossId, ArenaPost>>>>>> = {
  kaya: {
    'undying-gardener': {
      x: GARDEN_ARENA.x - 500, y: GARDEN_ARENA.y - 130, radius: 560,
      line: '카야: 물가에서 기어 나오는 덩굴이는 내가 맡을게. 넌 흰 꽃잎이 뜬 물만 봐, 거기가 진짜야!',
    },
  },
  mirel: {
    'lotus-mother': {
      x: LOTUS_ARENA.x - 300, y: LOTUS_ARENA.y + 230, radius: 400,
      line: '미렐: 저는 여기서 당신만 볼게요. 둘레의 봉오리를 모두 베면 꽃이 열려요!',
    },
  },
};

/** 이 동료가 이 보스와 싸울 때 지킬 자리. 없으면 undefined (결계 밖으로 물러나거나 평소처럼 따라온다) */
export function arenaPost(companion: CompanionId | undefined, midBoss: MidBossId | undefined): ArenaPost | undefined {
  if (!companion || !midBoss) return undefined;
  return ARENA_POSTS[companion]?.[midBoss];
}
