// 매 프레임 적 무리의 길찾기·포위 슬롯·목표 선택·업데이트·지면 흔적 처리를 묶는다.
// 재사용 버퍼를 소유해 매 프레임 힙 할당을 피하며, Phaser 런타임에 의존하지 않는다.
import { isMidLateMob } from '../../../combat/mobPatterns.ts';

export type EnemyLoopKind = Parameters<typeof isMidLateMob>[0];
import type { Point } from '../../../world/maps.ts';

export interface EnemyLoopActor<C extends string = string> {
  readonly kind?: EnemyLoopKind;
  readonly boss: boolean;
  readonly midBoss?: string;
  readonly needsNav: boolean;
  readonly midAttack: boolean;
  readonly rooted: boolean;
  readonly character: {
    readonly alive: boolean;
    readonly knockback: { set(x: number, y: number): unknown };
    setMotion(moving: boolean): unknown;
  };
  takeSwingCue(): boolean;
  takeBossImpactCue(): C | undefined;
  takePhaseTwoCue(): boolean;
  takeSnailTrail(): Point | undefined;
  takeGravityDrop(): Point | undefined;
  takeFallenStone(): Point | undefined;
}

export interface EnemyLoopFighter extends Point {
  readonly canFight: boolean;
}

export interface EnemyLoopQuarry extends Point {
  readonly alive: boolean;
}

export interface EnemyLoopPack {
  slot: number;
  allyAttacking: boolean;
}

export interface EnemyLoopHost<E extends EnemyLoopActor<C>, F extends EnemyLoopFighter, C extends string = string> {
  readonly enemies: readonly E[];
  readonly hasNav: boolean;
  rebuildNav(): void;
  setNavTarget(x: number, y: number, radiusCells: number): void;
  readonly player: Point;
  fillFighters(out: F[]): void;
  isHeldByFlash(enemy: E): boolean;
  defenderTarget(enemy: E, fighters: readonly F[]): F | undefined;
  encounterQuarry(enemy: E): EnemyLoopQuarry | undefined;
  stepEnemy(enemy: E, time: number, dt: number, quarry: EnemyLoopQuarry | undefined, pack: EnemyLoopPack | undefined): void;
  onSwingCue(enemy: E): void;
  onBossImpactCue(enemy: E, cue: C): void;
  onPhaseTwoCue(enemy: E): void;
  onSnailTrail(at: Point, time: number): void;
  onGravityDrop(at: Point, time: number): void;
  onFallenStone(at: Point, time: number): void;
  applyKnockback(enemy: E, dt: number): void;
}

export class EnemyLoop<E extends EnemyLoopActor<C>, F extends EnemyLoopFighter, C extends string = string> {
  private readonly fightersBuf: F[] = [];
  private readonly defenderBuf = { x: 0, y: 0, alive: false };
  private readonly packBuf: EnemyLoopPack = { slot: 0, allyAttacking: false };
  private nextNavAt = 0;

  reset(): void {
    this.fightersBuf.length = 0;
    this.nextNavAt = 0;
  }

  /** 길찾기 주기만 즉시 갱신한다(진행 중인 fightersBuf는 건드리지 않는다). */
  invalidateNav(): void {
    this.nextNavAt = 0;
  }

  update(time: number, dt: number, host: EnemyLoopHost<E, F, C>): void {
    // 3·4장 일반 몬스터 무리 측면 포위 + 길찾기(실제로 NavGrid로 추격하는 적이 있을 때만 구축·갱신)
    let activeMobAttackers = 0;
    let hasNavChaser = false;
    for (const e of host.enemies) {
      if (!e.character.alive) continue;
      if (e.needsNav) hasNavChaser = true;
      if (!e.boss && !e.midBoss && isMidLateMob(e.kind) && e.midAttack) activeMobAttackers++;
    }
    if (hasNavChaser) {
      if (!host.hasNav) host.rebuildNav();
      if (time >= this.nextNavAt) {
        // 전투 반경(44셀 ≈ 1408px) 안만 국소 BFS 탐색해 매 180ms마다 전체 맵을 훑는 비용을 줄인다.
        host.setNavTarget(host.player.x, host.player.y, 44);
        this.nextNavAt = time + 180;
      }
    }
    let flankSlot = 0;
    const fighters = this.fightersBuf;
    fighters.length = 0;
    host.fillFighters(fighters);
    for (const enemy of host.enemies) {
      // 발도에 베인 적은 칼집에 칼을 꽂을 때까지 그 자리에 멈춘다.
      if (host.isHeldByFlash(enemy)) {
        enemy.character.setMotion(false);
        enemy.character.knockback.set(0, 0);
        continue;
      }
      const defender = host.defenderTarget(enemy, fighters);
      let quarry: EnemyLoopQuarry | undefined;
      if (defender) {
        this.defenderBuf.x = defender.x;
        this.defenderBuf.y = defender.y;
        this.defenderBuf.alive = defender.canFight;
        quarry = this.defenderBuf;
      } else {
        quarry = host.encounterQuarry(enemy);
      }
      let pack: EnemyLoopPack | undefined;
      if (!enemy.boss && !enemy.midBoss && isMidLateMob(enemy.kind) && enemy.character.alive) {
        this.packBuf.slot = flankSlot++;
        this.packBuf.allyAttacking = activeMobAttackers > 0 && !enemy.midAttack;
        pack = this.packBuf;
      }
      host.stepEnemy(enemy, time, dt, quarry, pack);
      if (enemy.takeSwingCue() && enemy.character.alive) host.onSwingCue(enemy);
      const impactCue = enemy.takeBossImpactCue();
      if (impactCue && enemy.character.alive) host.onBossImpactCue(enemy, impactCue);
      if (enemy.takePhaseTwoCue() && enemy.character.alive) host.onPhaseTwoCue(enemy);
      const snailTrail = enemy.takeSnailTrail();
      if (snailTrail) host.onSnailTrail(snailTrail, time);
      const gravityDrop = enemy.takeGravityDrop();
      if (gravityDrop) host.onGravityDrop(gravityDrop, time);
      const stone = enemy.takeFallenStone();
      if (stone) host.onFallenStone(stone, time);
      if (enemy.kind !== 'river-fish-hunter' && !enemy.rooted) host.applyKnockback(enemy, dt);
    }
  }
}
