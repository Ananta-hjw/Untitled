import { poseOnRoad, roadLength, type CartPose } from '../story/cartRide.ts';
import type { Point } from '../world/maps.ts';
import type { EnemyKey } from './monsterTypes.ts';

/**
 * 하얀 수레 호위 (9장 메인 2 「순례자 아랫길」). 사제가 끄는 수레가 순례 협곡의 아랫길을 따라 승강대까지 간다.
 *  - 고른 길: 시온이 곁(near)에 있으면 수레가 저절로 나아간다. 멀어지면 기다린다.
 *  - 비탈: 시온이 수레 뒤(pushSpot)에 붙어 밀어야 오른다.
 *  - 적이 곁(halt)에 있으면 멈춘다. 적은 수레를 해치지 않으므로 실패가 없다(시온이 쓰러지면 처음부터).
 * 무리는 수레가 나아간 몫만큼 나온다. Phaser를 쓰지 않아 tools/white-cart.test.mjs가 직접 불러 검사한다.
 */
export const ESCORT = {
  speed: 92,
  pushSpeed: 60,
  near: 430,
  halt: 250,
  /** 수레 뒤로 이만큼 떨어진 자리에서 이 안에 있으면 민다 */
  pushBack: 92,
  pushReach: 95,
  /** 주인공이 이보다 가까우면 적은 수레 대신 주인공을 노린다 */
  tauntRadius: 260,
} as const;

export interface EscortSlope { readonly from: number; readonly to: number }
export interface EscortFoe { readonly key: EnemyKey; readonly x: number; readonly y: number }
/** 수레가 길의 from(0~1)만큼 오면 나오는 무리 */
export interface EscortWave { readonly from: number; readonly foes: readonly EscortFoe[]; readonly call?: string }
export interface EscortRoute {
  readonly path: readonly Point[];
  /** 비탈 [처음, 끝] (길 전체를 1로 본 몫) */
  readonly slopes: readonly EscortSlope[];
  readonly waves: readonly EscortWave[];
}

export type WagonState = 'rolling' | 'pushed' | 'stuck' | 'waiting' | 'halted' | 'arrived';

export class WagonEscortRun {
  progress = 0;
  state: WagonState = 'waiting';
  private readonly route: EscortRoute;
  private readonly length: number;
  private nextWave = 0;

  constructor(route: EscortRoute) {
    this.route = route;
    this.length = roadLength(route.path);
  }

  get done(): boolean { return this.progress >= 1; }
  get wagon(): CartPose { return poseOnRoad(this.route.path, this.progress * this.length); }
  get onSlope(): boolean { return this.route.slopes.some(slope => this.progress >= slope.from && this.progress < slope.to); }

  /** 비탈에서 시온이 서서 미는 자리 */
  get pushSpot(): Point {
    const { x, y, dx, dy } = this.wagon;
    return { x: x - dx * ESCORT.pushBack, y: y - dy * ESCORT.pushBack };
  }

  /** 이번 틱에 나올 무리들. `foes`는 살아 있는 적의 자리. */
  step(stepMs: number, hero: Point, foes: Iterable<Point>): readonly EscortWave[] {
    if (this.done) { this.state = 'arrived'; return []; }
    const due: EscortWave[] = [];
    const waves = this.route.waves;
    while (this.nextWave < waves.length && waves[this.nextWave]!.from <= this.progress) due.push(waves[this.nextWave++]!);
    this.state = due.length ? 'halted' : this.stateFor(hero, foes);
    const speed = this.state === 'rolling' ? ESCORT.speed : this.state === 'pushed' ? ESCORT.pushSpeed : 0;
    this.progress = Math.min(1, this.progress + (speed * stepMs) / 1000 / this.length);
    if (this.done) this.state = 'arrived';
    return due;
  }

  private stateFor(hero: Point, foes: Iterable<Point>): WagonState {
    const at = this.wagon;
    for (const foe of foes) if (Math.hypot(foe.x - at.x, foe.y - at.y) <= ESCORT.halt) return 'halted';
    if (this.onSlope) {
      const spot = this.pushSpot;
      return Math.hypot(hero.x - spot.x, hero.y - spot.y) <= ESCORT.pushReach ? 'pushed' : 'stuck';
    }
    return Math.hypot(hero.x - at.x, hero.y - at.y) <= ESCORT.near ? 'rolling' : 'waiting';
  }
}
