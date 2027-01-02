/**
 * 아군 전투 AI(수비대·동료·길드 단원)가 함께 쓰는 적 타겟 버퍼 채우기 (순수 모듈, Phaser 없음).
 * 매 프레임 `.map()`으로 배열·객체를 새로 만들지 않고 기존 슬롯 객체를 재사용한다.
 */
export interface CombatTargetSlot {
  id: number;
  x: number;
  y: number;
  alive: boolean;
  attacking: boolean;
}

export interface TargetableEnemy {
  readonly character: { readonly x: number; readonly y: number; readonly alive: boolean };
  readonly state: string;
  readonly untouchable: boolean;
  readonly boss: boolean;
  readonly midBoss?: string | boolean;
}

export const PACIFIST_STAY_DISTANCE = 300;

/**
 * enemies에서 아군 AI용 타겟 버퍼 out을 할당 없이 채운다.
 * aliveFilter를 주면 살아 있는 적에 한해 추가 참여 조건을 결정한다.
 */
export function fillEnemyTargets<E extends TargetableEnemy>(
  out: CombatTargetSlot[],
  enemies: readonly E[],
  aliveFilter?: (enemy: E, x: number, y: number, baseAlive: boolean) => boolean,
): boolean {
  out.length = enemies.length;
  let hasAlive = false;
  for (let id = 0; id < enemies.length; id++) {
    const e = enemies[id];
    const ec = e.character;
    const baseAlive = ec.alive && e.state !== 'dead' && !e.untouchable;
    const alive = aliveFilter ? aliveFilter(e, ec.x, ec.y, baseAlive) : baseAlive;
    const attacking = e.state === 'windup';
    let entry = out[id];
    if (!entry) {
      entry = { id, x: ec.x, y: ec.y, alive, attacking };
      out[id] = entry;
    } else {
      entry.id = id;
      entry.x = ec.x;
      entry.y = ec.y;
      entry.alive = alive;
      entry.attacking = attacking;
    }
    if (alive) hasAlive = true;
  }
  return hasAlive;
}

/** 타겟 버퍼 안에 (x, y)에서 radius 이내의 살아 있는 적이 있는지 할당 없이 검사한다. */
export function hasAliveWithin(targets: readonly CombatTargetSlot[], x: number, y: number, radius: number): boolean {
  const r2 = radius * radius;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t.alive) continue;
    const dx = t.x - x;
    const dy = t.y - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
