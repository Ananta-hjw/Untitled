import type { Point } from '../world/maps.ts';
import { AVALANCHE_CART_START, AVALANCHE_ZONES } from '../world/blizzardPass.ts';
import type { AvalancheZone } from '../world/blizzardPass.ts';

/**
 * 4장 메인 3 「서리 수레」 단계 1의 눈사태 길 (docs/story-chapter4.md): 행렬의 앞 수레를 바위 그늘로 이끈다.
 *
 *  - 수레는 시온을 따라온다(followGap보다 멀면 cartSpeed로 다가온다). 걸을 수 없는 땅으로는 가지 않는다.
 *  - 시온이나 수레가 다음 눈사태 자리의 trigger(쏟아지는 자리 왼쪽 triggerAhead)를 넘으면 예고가 뜬다:
 *    북쪽 비탈의 눈이 일어나고, 쏟아질 자리가 warningMs 동안 차오른다.
 *  - 예고가 끝나면 눈더미가 쏟아진다. 그때 수레가 바위 그늘(shelter) 안이면 그 자리를 넘긴다(세 번이면 끝).
 *    그늘 밖이면 수레가 눈에 묻힌다: 사람들이 파내어 그 자리 앞(restartX)에 다시 세우고, 다시 예고를 기다린다.
 *  - 쏟아지는 자리 안의 시온은 구르는 중(무적)이 아니면 맞는다. 막을 수 없다(바닥에 깔리는 공격).
 *
 * 게임 시계(ms)로만 움직이고 Phaser를 쓰지 않는다. tools/avalanche-road.test.mjs가 검사한다.
 * 그림은 world/stages/blizzardPass.ts, 장면과 잇는 것은 scenes/game/encounters/AvalancheRoad.ts.
 */
export const AVALANCHE = {
  /** 수레가 시온과 두는 거리 (이보다 가까우면 서 있다) */
  followGap: 100,
  /** 수레가 다가오는 빠르기 (px/초) */
  cartSpeed: 280,
  /** 쏟아지는 자리의 가운데에서 이만큼 왼쪽을 넘으면 예고가 뜬다 */
  triggerAhead: 170,
  /** 예고 (눈이 일어나 쏟아질 자리가 차오르는 시간) */
  warningMs: 3600,
  /** 눈더미가 비탈을 타고 내려오는 시간 (이 끝에 맞는지 정한다) */
  fallMs: 520,
  /** 묻힌 수레를 파내는 동안 (수레가 움직이지 않는다) */
  digMs: 1600,
  /** 쏟아진 눈더미가 길에 남았다가 녹아 사라지는 시간 (그림만) */
  pileMs: 2600,
  /** 묻힌 뒤 수레를 다시 세우는 자리: 쏟아지는 자리 가운데에서 이만큼 왼쪽 */
  restartBack: 460,
  /** 시온이 맞을 때의 피해와 밀려남, 눈에 파묻혀 느려지는 정도 */
  damage: 34,
  push: 1.6,
  slowScale: .7,
  slowMs: 1400,
} as const;

export type AvalanchePhase = 'lead' | 'warning' | 'falling' | 'dig' | 'done';

/** 한 걸음의 결과. 장면이 소리·흔들림·알림·피해를 정한다. */
export type AvalancheEvent =
  | { readonly kind: 'warn'; readonly zone: number }
  | { readonly kind: 'fall'; readonly zone: number }
  /** 눈더미가 길에 닿았다: 수레가 그늘에 있었는지, 시온이 맞았는지 */
  | { readonly kind: 'land'; readonly zone: number; readonly cartSafe: boolean; readonly heroHit: boolean }
  /** 파낸 수레가 다시 섰다 */
  | { readonly kind: 'dug'; readonly zone: number }
  /** 세 자리를 다 넘었다 */
  | { readonly kind: 'done' };

const inside = (e: { x: number; y: number; rx: number; ry: number }, x: number, y: number): boolean =>
  ((x - e.x) / e.rx) ** 2 + ((y - e.y) / e.ry) ** 2 <= 1;

export const insideFall = (zone: AvalancheZone, x: number, y: number): boolean => inside(zone.fall, x, y);
export const insideShelter = (zone: AvalancheZone, x: number, y: number): boolean => inside(zone.shelter, x, y);

/** 눈사태 길 한 번. 맵에 들어올 때마다 새로 만든다(맵을 나갔다 오면 처음 자리부터). */
export class AvalancheRun {
  cart: Point = { ...AVALANCHE_CART_START };
  /** 지금 넘어야 할 자리 (0~2, 다 넘으면 3) */
  zone = 0;
  phase: AvalanchePhase = 'lead';
  /** 지금 단계가 시작된 때 (게임 시계) */
  phaseAt = 0;
  /** 그늘 안에서 넘긴 자리마다 눈더미가 쌓인 때 (그림: 녹아 사라진다) */
  readonly piles: { zone: number; at: number }[] = [];
  readonly zones: readonly AvalancheZone[];

  constructor(zones: readonly AvalancheZone[] = AVALANCHE_ZONES) {
    this.zones = zones;
  }

  get current(): AvalancheZone | undefined { return this.zones[this.zone]; }

  /** 예고가 얼마나 찼는지 (0~1, 예고가 아니면 0) */
  warning(now: number): number {
    return this.phase === 'warning' ? Math.min(1, (now - this.phaseAt) / AVALANCHE.warningMs) : 0;
  }

  /** 눈더미가 얼마나 내려왔는지 (0~1, 내려오는 중이 아니면 0) */
  falling(now: number): number {
    return this.phase === 'falling' ? Math.min(1, (now - this.phaseAt) / AVALANCHE.fallMs) : 0;
  }

  /**
   * 한 걸음. dt는 초. hero는 시온의 발, dodging은 구르는 중(무적)인지, walkable은 수레가 설 수 있는 땅인지.
   */
  step(now: number, dt: number, hero: Point, dodging: boolean, walkable: (x: number, y: number) => boolean): AvalancheEvent[] {
    const events: AvalancheEvent[] = [];
    for (let i = this.piles.length - 1; i >= 0; i--) if (now - this.piles[i]!.at > AVALANCHE.pileMs) this.piles.splice(i, 1);
    const zone = this.current;
    if (this.phase === 'done' || !zone) return events;
    if (this.phase === 'dig') {
      if (now - this.phaseAt >= AVALANCHE.digMs) {
        this.cart = { x: zone.fall.x - AVALANCHE.restartBack, y: AVALANCHE_CART_START.y };
        this.setPhase('lead', now);
        events.push({ kind: 'dug', zone: this.zone });
      }
      return events;
    }
    this.follow(dt, hero, walkable);
    if (this.phase === 'lead') {
      const trigger = zone.fall.x - AVALANCHE.triggerAhead;
      if (Math.max(hero.x, this.cart.x) >= trigger) {
        this.setPhase('warning', now);
        events.push({ kind: 'warn', zone: this.zone });
      }
    } else if (this.phase === 'warning' && now - this.phaseAt >= AVALANCHE.warningMs) {
      this.setPhase('falling', now);
      events.push({ kind: 'fall', zone: this.zone });
    } else if (this.phase === 'falling' && now - this.phaseAt >= AVALANCHE.fallMs) {
      const cartSafe = insideShelter(zone, this.cart.x, this.cart.y);
      const heroHit = !dodging && insideFall(zone, hero.x, hero.y);
      events.push({ kind: 'land', zone: this.zone, cartSafe, heroHit });
      this.piles.push({ zone: this.zone, at: now });
      if (cartSafe) {
        this.zone++;
        if (this.zone >= this.zones.length) {
          this.setPhase('done', now);
          events.push({ kind: 'done' });
        } else this.setPhase('lead', now);
      } else this.setPhase('dig', now);
    }
    return events;
  }

  /** 수레가 묻혀 파내는 중인지 */
  get buried(): boolean { return this.phase === 'dig'; }

  private setPhase(phase: AvalanchePhase, now: number): void {
    this.phase = phase;
    this.phaseAt = now;
  }

  /** 수레가 시온을 따라온다: followGap보다 멀면 그 거리까지 다가간다. 막힌 땅이면 서 있는다. */
  private follow(dt: number, hero: Point, walkable: (x: number, y: number) => boolean): void {
    const dx = hero.x - this.cart.x, dy = hero.y - this.cart.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= AVALANCHE.followGap) return;
    const move = Math.min(distance - AVALANCHE.followGap, AVALANCHE.cartSpeed * dt);
    const x = this.cart.x + dx / distance * move, y = this.cart.y + dy / distance * move;
    if (walkable(x, y)) this.cart = { x, y };
    else if (walkable(x, this.cart.y)) this.cart = { x, y: this.cart.y };
    else if (walkable(this.cart.x, y)) this.cart = { x: this.cart.x, y };
  }
}
