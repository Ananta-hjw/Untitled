// 전투 사건(보스·중간 보스·습격 무리·버티기)의 공통 흐름 (docs/refactor-plan.md 8단계).
// 대기 → (다가가면) 경고 → 싸움 → 끝. 장면과 Phaser 없이 Node 테스트로 확인한다(tools/encounter-flow.test.mjs).
import type { Point } from '../world/maps.ts';

/** 보스가 기다리는 자리에 이만큼(px) 다가가면 경고를 띄운다 */
export const APPROACH_RADIUS = 460;

export function withinApproach(hero: Point, at: Point, radius = APPROACH_RADIUS): boolean {
  return Math.hypot(hero.x - at.x, hero.y - at.y) <= radius;
}

/** 보스가 나올 차례가 되었을 때 무엇을 할지 */
export type BossEntry =
  /** 그대로 둔다(다가오기를 이미 기다리는 중이고, 장면을 새로 만드는 중이다) */
  | 'hold'
  /** 다가오기를 기다린다: 결계에 바로 가두지 않는다 */
  | 'await'
  /** 지금 경고를 띄운다 */
  | 'warn';

export interface BossEntryInput {
  /** 퀘스트가 움직여서(true) 부르는지, 장면을 만들면서(false) 부르는지 */
  readonly announce: boolean;
  /** 이미 다가오기를 기다리는 중인지 */
  readonly awaiting: boolean;
  /** 패배·재진입·재접속처럼 밖에서 이 맵에 들어왔는지 */
  readonly arrived: boolean;
  /** 주인공에서 보스 자리까지 거리 */
  readonly distance: number;
}

/**
 * 밖에서 들어와 장면을 만드는 중이면 보스 자리에서 멀 때 곧바로 결계에 가두지 않고 기다린다.
 * 싸움 도중에 퀘스트가 움직여 차례가 온 보스는 곧바로 경고한다.
 */
export function bossEntry({ announce, awaiting, arrived, distance }: BossEntryInput): BossEntry {
  if (awaiting && !announce) return 'hold';
  if (!announce && arrived && distance > APPROACH_RADIUS) return 'await';
  return 'warn';
}
