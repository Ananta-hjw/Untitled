import type { MonsterStats } from './monsterTypes.ts';

/**
 * 퀘스트 12 "종의 혀"의 늪 중간 보스 "진흙 아가리" (docs/story-chapter2.md, 갈대밭 늪).
 * 늪의 잠복 마물(swamp-lurker)이 종 추의 쇠 냄새를 먹고 커진 것: 같은 그림을 크게 그리고, 기술 하나를 더 쓴다.
 * 이 적은 한 번에 기술 하나만 쓴다(물줄기를 뿜는 동안에는 파고들지 않고, 파고드는 동안에는 뿜지 않는다).
 *
 *  - 물줄기: 늪의 잠복 마물과 같다(막기·패링 가능).
 *  - 파고들기(dive): 진흙 속으로 숨어(sink) 주인공 발밑까지 헤엄쳐 오고(travel), 그 자리에 물결이 번지다가(mark)
 *    튀어 오르며(rise) 둘레를 덮친다. 막을 수 없고, 구르기 무적이나 물결 밖으로 벗어나 피한다.
 *  - 2페이즈(체력 절반 아래): 튀어 오른 자리에 발을 붙잡는 진흙 웅덩이가 남는다(조금씩 아프고 잠깐 느려진다).
 * 이 파일은 Phaser를 쓰지 않아 tools/swamp-maw.test.mjs가 직접 불러 검사한다.
 */

/** 중간 보스: 퀘스트 12의 진흙 아가리, 3장 메인 3의 시들지 않는 정원지기(combat/undyingGardener.ts) */
/** 중간 보스: 늪의 진흙 아가리(2장), 정원지기(3장), 오해의 결투의 브람(4장, combat/bramDuel.ts), 친선 대련의 루안(6장, combat/ruanDuel.ts) */
export type MidBossId = 'swamp-maw' | 'undying-gardener' | 'bram-duel' | 'frost-mane' | 'lotus-mother' | 'ruan-duel';

export const SWAMP_MAW = {
  name: '진흙 아가리',
  /** 늪의 잠복 마물의 같은 레벨 능력치에 곱하는 배율 (Lv.13 기준 체력 약 5047) */
  hpScale: 5.51,
  damageScale: 1.1,
  xpScale: 4,
  /** 화면에 그리는 키 (늪의 잠복 마물 130) */
  height: 185,
  dive: {
    /** 이만큼 떨어져 있으면 파고든다 (가까우면 물줄기를 쓴다) */
    minDistance: 170,
    /** 처음 나타난 뒤, 그리고 한 번 파고든 뒤 다시 파고들 때까지 */
    firstMs: 3200,
    cooldownMs: 6500,
    /** 진흙 속에서 헤엄치는 빠르기(px/초)와 가장 오래 헤엄치는 시간 */
    travelSpeed: 430,
    travelMs: 1500,
    /** 발밑에 닿았다고 보는 거리 */
    arriveDistance: 36,
    /** 물결 예고 시간: 이 동안 벗어나면 피한다 */
    telegraphMs: 1050,
    /** 튀어 오르며 덮치는 범위 (바닥 타원) */
    rx: 150,
    ry: 82,
    /** 튀어 오르는 피해 배율 (기본 공격 피해에 곱한다) */
    damageScale: 1.6,
    /** 튀어 오른 뒤 숨 고르기 */
    recoverMs: 900,
  },
  /** 2페이즈 진흙 웅덩이 */
  mud: {
    poolScale: 1.25,
    damageScale: 0.08,
    slowScale: 0.6,
    slowMs: 700,
  },
} as const;

/** 중간 보스의 능력치: 같은 레벨의 늪의 잠복 마물 능력치를 키운다. */
export function midBossStats(base: MonsterStats, id: MidBossId): MonsterStats {
  if (id !== 'swamp-maw') return base;
  return {
    ...base,
    name: SWAMP_MAW.name,
    hp: Math.round(base.hp * SWAMP_MAW.hpScale),
    damage: Math.round(base.damage * SWAMP_MAW.damageScale),
    xp: Math.round(base.xp * SWAMP_MAW.xpScale),
    height: SWAMP_MAW.height,
  };
}

/** 2페이즈인지: 체력이 절반 이하 */
export function mawPhase(hp: number, maxHp: number): 1 | 2 {
  return hp <= maxHp / 2 ? 2 : 1;
}

/** 지금 파고들지: 쉬는 시간이 끝났고 주인공이 멀다 */
export function wantsDive(distance: number, now: number, readyAt: number): boolean {
  return now >= readyAt && distance >= SWAMP_MAW.dive.minDistance;
}

/** 튀어 오르는 자리(cx, cy)의 범위 안에 (x, y)가 있는지 */
export function insideEmerge(cx: number, cy: number, x: number, y: number): boolean {
  const nx = (x - cx) / SWAMP_MAW.dive.rx, ny = (y - cy) / SWAMP_MAW.dive.ry;
  return nx * nx + ny * ny <= 1;
}

/** 진흙 속 헤엄을 끝낼지: 발밑에 닿았거나 헤엄칠 시간이 다 됐다 */
export function travelDone(elapsedMs: number, distance: number): boolean {
  return elapsedMs >= SWAMP_MAW.dive.travelMs || distance <= SWAMP_MAW.dive.arriveDistance;
}
