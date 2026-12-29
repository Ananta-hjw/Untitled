import type { Point } from '../world/maps.ts';
import { CART_GUARD_MARK, FROST_CART, HAGEL_ARENA, HAGEL_RISE } from '../world/blizzardPass.ts';

/**
 * 하겔의 시험 (4장 메인 3 「서리 수레」 단계 7, docs/story-chapter4.md): 쓰러뜨리는 싸움이 아니라 서리 수레를 지키는 버티기.
 *
 *  - 하겔은 쓰러뜨릴 수 없다. 칼이 닿아도 꿈쩍하지 않고, 체력 막대 대신 버티기 진행 막대(durationMs, 50초)가 찬다.
 *  - 기술은 한 번에 하나씩, 정해진 차례(HAGEL_ORDER)로 쓴다. 기술 사이에는 빙판 미끄럼 스텝으로 위·아래 레인을 빠르게 교대하며 각도를 바꾼다.
 *    - 성벽 세우기(wall): 방패를 박고 1.85초 버틴 뒤 전방 부채꼴 서리 파동을 방출한다(패링·회피 가능). 그 전에 옆이나 뒤에서 치면 자세가 풀리며 진행 막대가 찬다.
 *    - 서리 창(spikes): 방패 끝으로 수레를 향해 푸른 궤적선을 긋고 얼음 창을 쏜다(진행도에 따라 1발 → 2연사 → 3연사).
 *      시온이 경로 위에 서서 하겔을 마주 보고 패링·막기(차지 패링 포함)로 쳐내면 창이 부서지며 수레를 지킨다(정밀·차지 패링 시 진행 보너스).
 *      패링으로 막지 못하면(그냥 맞거나, 굴러 피하거나, 줄 밖에 있으면) 시온을 관통해 수레까지 피해가 들어간다.
 *    - 솟는 땅(rise): 시온과 수레 사이의 땅이 갈라지는 예고 뒤에 벽처럼 솟는다. 줄 위에 있으면 맞아 밀려난다.
 *      솟은 벽은 holdMs(3.8초) 동안 남아(끝난 기술이 땅에 남기는 것) 시온이 수레 쪽으로 넘지 못하게 하고, 바로 다음 기술은 서리 창이다.
 *    - 방패 밀치기(shove): 시작 즉시 붉은 안광과 바닥 충전선(1.25초)을 예고한 뒤 방패를 앞세우고 시온 쪽으로 밀고 들어온다. 일반 막기로는 못 막지만,
 *      차지 패링으로 정면에서 받아치면 돌진이 멈추고 수레를 지킬 수 있다(진행 보너스). 준비가 안 됐으면 옆으로 피한다.
 *      밀고 가는 길에 수레가 있으면 수레에 닿는다.
 *  - 하겔의 기술이 수레에 cartHitsToFail번 닿으면 "지키지 못했군. 다시": 시험을 처음부터 다시 건다(잔광 없음).
 *  - 진행 막대가 다 차면 하겔이 수레를 향해 큰 일격을 든다(final). 수레 앞의 표시(CART_GUARD_MARK)에 시온이 서면
 *    'guarded': 연출로 넘어간다. 그 전에 일격이 떨어지면 수레가 부서진 것으로 치고 다시 건다.
 *
 * 게임 시계(ms)로만 움직이고 Phaser를 쓰지 않는다. tools/hagel-trial.test.mjs가 검사한다.
 * 장면과 잇는 것은 scenes/game/encounters/HagelTrial.ts, 그림은 world/stages/blizzardPass.ts.
 */
export const HAGEL = {
  /** 시험 동안 화면에 보이는 이름. 브람이 이름을 대기 전이라 「하겔」이라 부르지 않는다. */
  name: '방패의 거인',
  level: 23,
  /** 진행 막대가 다 차는 시간 (밀도 높은 50초 공방) */
  durationMs: 50_000,
  /** 수레에 이만큼 닿으면 다시 */
  cartHitsToFail: 3,
  /** 다시 걸기 전의 틈 */
  resetMs: 2400,
  /** 시험이 시작되고 첫 기술까지 */
  openingMs: 1050,
  /** 기술 사이의 틈 (빙판 미끄럼 스텝으로 빠르게 각도를 바꾼다) */
  gapMs: 540,
  /** 빙판 미끄럼 스텝 속도 (px/초 — 거구지만 얼음 위를 매끄럽게 미끄러져 각도를 잡는다) */
  speed: 360,
  /** 기술 사이에 서는 자리: 수레에서 서쪽으로 이만큼 */
  postDistance: 430,
  /** 수레의 몸 (쐐기·밀치기가 닿는 반지름) */
  cartRadius: 110,
  /** 성벽 세우기: 1.85초 버틴 뒤 방패를 쿵 찍으며 전방 부채꼴 서리 파동 방출 (그 전에 옆·뒤를 치면 캔슬) */
  wall: { holdMs: 1850, frontHalfDeg: 65, shakenBonus: .06, waveRange: 270, waveHalfDeg: 68, waveDamage: 43, wavePush: 1.4 },
  /** 서리 창: 초반 1발 → 중반 2연사(팅-탱) → 후반 3연사(엇박) 리듬 */
  spikes: { telegraphMs: 970, followTelegraphMs: 630, thirdTelegraphMs: 770, speed: 900, width: 66, overshoot: 40, damage: 54, slowScale: .6, slowMs: 1800, holdMs: 220, parryLead: 34, parryBonus: .035 },
  rise: { telegraphMs: 920, length: 600, thickness: 64, holdMs: 3800, damage: 47, push: 1.5 },
  shove: { windupMs: 1550, distance: 560, speed: 980, reach: 88, damage: 65, push: 2.6, recoverMs: 460, chargeParryBonus: .07 },
  final: { windupMs: 9000, markRadius: 80 },
  /** 칼이 닿았을 때 "꿈쩍도 않는다"를 다시 띄우기까지 */
  glanceMs: 1400,
} as const;

export type HagelSkill = 'wall' | 'spikes' | 'rise' | 'shove';
/** 기술 차례: 솟는 땅 다음은 늘 서리 쐐기 */
export const HAGEL_ORDER: readonly HagelSkill[] = ['spikes', 'wall', 'rise', 'spikes', 'shove', 'wall', 'spikes', 'rise', 'spikes', 'shove'];

export const nextHagelSkill = (count: number): HagelSkill => HAGEL_ORDER[count % HAGEL_ORDER.length]!;

/** 땅에 그은 줄: from에서 dir(단위 벡터) 쪽으로 length */
export interface GroundLine {
  readonly from: Point;
  readonly dir: Point;
  readonly length: number;
}

/** 솟은 벽: 가운데, 따라 놓인 방향(단위 벡터), 길이와 두께 */
export interface RisenWall {
  readonly center: Point;
  readonly along: Point;
  readonly length: number;
  readonly thickness: number;
  /** 벽이 솟아 있는 마지막 때 */
  readonly until: number;
  /** 솟을 때 시온이 있던 쪽 (벽의 법선 기준 부호, +1/-1). 그쪽에 붙잡아 둔다. */
  readonly side: number;
}

export type HagelParryResult = 'perfect' | 'unbound' | 'imperfect' | 'none';

export type HagelCast =
  | { readonly skill: 'wall'; readonly at: number; readonly facing: Point }
  | { readonly skill: 'spikes'; readonly at: number; readonly line: GroundLine; readonly telegraphMs: number; readonly shotsLeft: number; readonly shotIndex: number; stop?: number; resolved?: 'hero' | 'cart' | 'none'; heroChecked?: boolean; parried?: Exclude<HagelParryResult, 'none'> }
  | { readonly skill: 'rise'; readonly at: number; readonly wall: Omit<RisenWall, 'until' | 'side'>; resolved?: boolean }
  | { readonly skill: 'shove'; readonly at: number; readonly line: GroundLine; travelled?: number; heroHit?: boolean; cartHit?: boolean; endAt?: number };

export type HagelEvent =
  | { readonly kind: 'skill'; readonly skill: HagelSkill }
  /** 서리 창이 시온과 만났다 (parried !== 'none'이면 패링·막기로 부숴 수레를 지켰고, 'none'이면 관통해 수레까지 향한다) */
  | { readonly kind: 'spike-hero'; readonly hit: boolean; readonly parried: HagelParryResult; readonly at: Point }
  /** 성벽 세우기 마무리 전방 서리 파동 (패링·회피 가능) */
  | { readonly kind: 'wall-wave'; readonly hit: boolean; readonly parried: HagelParryResult; readonly push: Point }
  | { readonly kind: 'rise'; readonly heroHit: boolean; readonly push: Point }
  | { readonly kind: 'shove-hero'; readonly hit: boolean; readonly parried?: boolean; readonly push: Point }
  | { readonly kind: 'cart-hit'; readonly count: number; readonly by: HagelSkill | 'final' }
  | { readonly kind: 'shaken' }
  | { readonly kind: 'fail' }
  | { readonly kind: 'restart' }
  | { readonly kind: 'final' }
  | { readonly kind: 'guarded' };

export type HagelPhase = 'fight' | 'final' | 'failed' | 'guarded';

const length = (x: number, y: number) => Math.hypot(x, y);
const unit = (x: number, y: number): Point => {
  const l = length(x, y) || 1;
  return { x: x / l, y: y / l };
};

/** 점이 줄에서 얼마나 나아간 자리이고(along) 줄에서 얼마나 떨어졌는지(off) */
export function lineCoords(line: GroundLine, p: Point): { along: number; off: number } {
  const dx = p.x - line.from.x, dy = p.y - line.from.y;
  return { along: dx * line.dir.x + dy * line.dir.y, off: Math.abs(dx * line.dir.y - dy * line.dir.x) };
}

/** 벽에 대한 점의 자리: 벽을 따라(along), 벽의 법선 쪽 부호 있는 거리(normal) */
export function wallCoords(wall: Pick<RisenWall, 'center' | 'along'>, p: Point): { along: number; normal: number } {
  const dx = p.x - wall.center.x, dy = p.y - wall.center.y;
  return { along: dx * wall.along.x + dy * wall.along.y, normal: -dx * wall.along.y + dy * wall.along.x };
}

/** 벽 위(두께 안)에 있는지 */
export function onWall(wall: Pick<RisenWall, 'center' | 'along' | 'length' | 'thickness'>, p: Point): boolean {
  const c = wallCoords(wall, p);
  return Math.abs(c.along) <= wall.length / 2 && Math.abs(c.normal) <= wall.thickness / 2;
}

/**
 * 솟은 벽이 시온을 처음 있던 쪽에 붙잡아 둔다. 벽의 끝을 돌아가는 것은 된다.
 * 넘어갔거나 벽 안에 들어왔으면 벽 바깥면(side 쪽)으로 되돌린 자리를, 아니면 undefined.
 */
export function keepWallSide(wall: RisenWall, p: Point): Point | undefined {
  const c = wallCoords(wall, p);
  if (Math.abs(c.along) > wall.length / 2) return undefined;
  const edge = wall.thickness / 2 + 2;
  if (c.normal * wall.side >= edge) return undefined;
  const normal = wall.side * edge;
  return {
    x: wall.center.x + wall.along.x * c.along - wall.along.y * normal,
    y: wall.center.y + wall.along.y * c.along + wall.along.x * normal,
  };
}

/** 시온과 수레 사이에 솟을 벽: 둘 사이의 가운데에, 둘을 잇는 줄에 직각으로 */
export function riseBetween(hero: Point, cart: Point): Omit<RisenWall, 'until' | 'side'> {
  const toCart = unit(cart.x - hero.x, cart.y - hero.y);
  const gap = length(cart.x - hero.x, cart.y - hero.y);
  // 수레에 너무 붙어 있으면 수레를 가르지 않게 수레에서 조금 떨어뜨린다.
  const t = Math.max(0, Math.min(gap - HAGEL.cartRadius - HAGEL.rise.thickness, gap / 2));
  return {
    center: { x: hero.x + toCart.x * t, y: hero.y + toCart.y * t },
    along: { x: -toCart.y, y: toCart.x },
    length: HAGEL.rise.length,
    thickness: HAGEL.rise.thickness,
  };
}

const ARENA = HAGEL_ARENA;
/** 결계 안으로 (가장자리에서 margin만큼 안쪽) */
function clampToArena(p: Point, margin = 60): Point {
  const dx = p.x - ARENA.x, dy = p.y - ARENA.y;
  const rx = ARENA.rx - margin, ry = ARENA.ry - margin;
  const k = (dx / rx) ** 2 + (dy / ry) ** 2;
  if (k <= 1) return { x: p.x, y: p.y };
  const s = 1 / Math.sqrt(k);
  return { x: ARENA.x + dx * s, y: ARENA.y + dy * s };
}

/** 하겔이 기술 사이에 서는 자리: 빙판 스텝으로 위·중앙·아래 각도를 번갈아 잡는다 */
export function hagelPost(hero: Point, cart: Point = FROST_CART, step = 0): Point {
  const offsets = [0, -165, 165, -110, 125] as const;
  const lane = offsets[Math.abs(step) % offsets.length]!;
  const y = cart.y + Math.max(-185, Math.min(185, lane !== 0 ? lane : (hero.y - cart.y) * .55));
  return clampToArena({ x: cart.x - HAGEL.postDistance, y });
}

/** 진행도에 따른 서리 창 연사 수: 초반 1발 → 중반(35%+) 2연사 → 후반(72%+) 3연사 */
export function hagelSpikeBurstCount(progress: number): number {
  return progress >= 0.72 ? 3 : progress >= 0.35 ? 2 : 1;
}

/** 마지막 일격을 드는 자리: 수레 바로 서쪽 */
export const HAGEL_FINAL_AT: Point = { x: CART_GUARD_MARK.x - 150, y: CART_GUARD_MARK.y };

/** 하겔의 시험 한 판. 시험이 시작될 때 만든다. */
export class HagelTrialRun {
  hagel: Point;
  facing: Point = { x: 1, y: 0 };
  /** 0~1 */
  progress = 0;
  cartHits = 0;
  phase: HagelPhase = 'fight';
  phaseAt: number;
  cast?: HagelCast;
  /** 쓴 기술의 수 (차례) */
  count = 0;
  /** 다음 기술을 쓸 수 있는 때 */
  readyAt: number;
  /** 솟아 남아 있는 벽 */
  wall?: RisenWall;
  /** 걷는 중인지 (그림) */
  walking = false;
  private glanceAt = -Infinity;
  readonly cart: Point;

  constructor(now: number, cart: Point = FROST_CART, start: Point = HAGEL_RISE) {
    this.cart = { x: cart.x, y: cart.y };
    this.hagel = { x: start.x, y: start.y };
    this.phaseAt = now;
    this.readyAt = now + HAGEL.openingMs;
  }

  /** 한 걸음. dt는 초. tryParry는 서리 창·방패 파동(일반/차지 패링)·방패 밀치기(차지 패링 전용) 판정 결과를 돌려준다. */
  step(
    now: number,
    dt: number,
    hero: Point,
    dodging: boolean,
    tryParry?: (line: GroundLine, chargeOnly?: boolean, attack?: 'spikes' | 'wall-wave' | 'shove') => HagelParryResult,
  ): HagelEvent[] {
    const events: HagelEvent[] = [];
    if (this.wall && now > this.wall.until) this.wall = undefined;
    this.walking = false;
    if (this.phase === 'guarded') return events;
    if (this.phase === 'failed') {
      if (now - this.phaseAt >= HAGEL.resetMs) {
        this.reset(now);
        events.push({ kind: 'restart' });
      }
      return events;
    }
    if (this.phase === 'final') {
      this.walkTo(HAGEL_FINAL_AT, dt);
      this.face(this.cart);
      if (length(hero.x - CART_GUARD_MARK.x, hero.y - CART_GUARD_MARK.y) <= HAGEL.final.markRadius) {
        this.setPhase('guarded', now);
        events.push({ kind: 'guarded' });
      } else if (now - this.phaseAt >= HAGEL.final.windupMs) {
        this.cartHits = HAGEL.cartHitsToFail;
        events.push({ kind: 'cart-hit', count: this.cartHits, by: 'final' }, ...this.failNow(now));
      }
      return events;
    }
    // 싸우는 동안: 진행 막대가 차고, 기술 하나를 끝까지 쓰고, 틈에는 자리로 걷는다.
    this.progress = Math.min(1, this.progress + dt * 1000 / HAGEL.durationMs);
    if (this.cast) this.runCast(now, dt, hero, dodging, tryParry, events);
    else if (this.progress >= 1) {
      this.setPhase('final', now);
      events.push({ kind: 'final' });
    } else if (now >= this.readyAt) {
      this.begin(now, hero, events);
    } else {
      this.walkTo(hagelPost(hero, this.cart, this.count), dt);
      this.face(hero);
    }
    return events;
  }

  /**
   * 칼이 하겔에게 닿았다. 'shaken'(성벽 세우기를 옆이나 뒤에서 쳤다: 자세가 풀리고 진행 막대가 조금 찬다),
   * 'blocked'(성벽을 앞에서 쳤다), 'glance'(평소: 꿈쩍도 않는다, 알림은 가끔), 'quiet'(알림 없이 넘긴다).
   */
  bladeContact(now: number, hero: Point): 'shaken' | 'blocked' | 'glance' | 'quiet' {
    const cast = this.cast;
    if (cast?.skill === 'wall' && this.phase === 'fight') {
      const to = unit(hero.x - this.hagel.x, hero.y - this.hagel.y);
      const cos = to.x * cast.facing.x + to.y * cast.facing.y;
      if (cos >= Math.cos(HAGEL.wall.frontHalfDeg * Math.PI / 180)) return 'blocked';
      this.progress = Math.min(1, this.progress + HAGEL.wall.shakenBonus);
      this.endCast(now);
      return 'shaken';
    }
    if (now - this.glanceAt < HAGEL.glanceMs) return 'quiet';
    this.glanceAt = now;
    return 'glance';
  }

  /** 지금 쓰는 기술이 얼마나 흘렀는지 (ms) */
  castElapsed(now: number): number {
    return this.cast ? now - this.cast.at : 0;
  }

  private begin(now: number, hero: Point, events: HagelEvent[]): void {
    const skill = nextHagelSkill(this.count++);
    events.push({ kind: 'skill', skill });
    if (skill === 'wall') {
      this.face(hero);
      this.cast = { skill, at: now, facing: { ...this.facing } };
    } else if (skill === 'spikes') {
      this.face(this.cart);
      const dir = unit(this.cart.x - this.hagel.x, this.cart.y - this.hagel.y);
      const reach = length(this.cart.x - this.hagel.x, this.cart.y - this.hagel.y) + HAGEL.spikes.overshoot;
      const total = hagelSpikeBurstCount(this.progress);
      this.cast = { skill, at: now, line: { from: { ...this.hagel }, dir, length: reach }, telegraphMs: HAGEL.spikes.telegraphMs, shotsLeft: total - 1, shotIndex: 0 };
    } else if (skill === 'rise') {
      this.face(hero);
      this.cast = { skill, at: now, wall: riseBetween(hero, this.cart) };
    } else {
      this.face(hero);
      const dir = unit(hero.x - this.hagel.x, hero.y - this.hagel.y);
      this.cast = { skill, at: now, line: { from: { ...this.hagel }, dir, length: HAGEL.shove.distance } };
    }
  }

  private runCast(now: number, dt: number, hero: Point, dodging: boolean, tryParry: ((line: GroundLine, chargeOnly?: boolean, attack?: 'spikes' | 'wall-wave' | 'shove') => HagelParryResult) | undefined, events: HagelEvent[]): void {
    const cast = this.cast!;
    const elapsed = now - cast.at;
    if (cast.skill === 'wall') {
      if (elapsed >= HAGEL.wall.holdMs) {
        // 성벽 마무리: 방패를 쿵 찍으며 전방 부채꼴 서리 파동 방출 (패링·회피로 파훼 가능)
        const W = HAGEL.wall;
        const dx = hero.x - this.hagel.x, dy = hero.y - this.hagel.y;
        const dist = length(dx, dy);
        const dir = dist > 1 ? { x: dx / dist, y: dy / dist } : { ...cast.facing };
        const inCone = dist <= W.waveRange && (dir.x * cast.facing.x + dir.y * cast.facing.y) >= Math.cos(W.waveHalfDeg * Math.PI / 180);
        let parried: HagelParryResult = 'none';
        if (inCone && !dodging && tryParry) {
          parried = tryParry({ from: { ...this.hagel }, dir, length: W.waveRange }, false, 'wall-wave');
        }
        events.push({ kind: 'wall-wave', hit: inCone && !dodging && parried === 'none', parried, push: dir });
        this.endCast(now);
      }
      return;
    }
    if (cast.skill === 'spikes') {
      const s = HAGEL.spikes;
      const telegraph = cast.telegraphMs;
      if (cast.resolved) {
        if (elapsed >= telegraph + (cast.stop ?? cast.line.length) / s.speed * 1000 + s.holdMs) {
          if (cast.shotsLeft > 0) {
            // 연사 다음 발: 같은 자리에서 짧은 리듬 간격으로 즉시 다음 서리 창 장전
            const dir = unit(this.cart.x - this.hagel.x, this.cart.y - this.hagel.y);
            const reach = length(this.cart.x - this.hagel.x, this.cart.y - this.hagel.y) + s.overshoot;
            const nextIndex = cast.shotIndex + 1;
            const nextTelegraph = nextIndex >= 2 ? s.thirdTelegraphMs : s.followTelegraphMs;
            this.cast = { skill: 'spikes', at: now, line: { from: { ...this.hagel }, dir, length: reach }, telegraphMs: nextTelegraph, shotsLeft: cast.shotsLeft - 1, shotIndex: nextIndex };
          } else {
            this.endCast(now);
          }
        }
        return;
      }
      if (elapsed < telegraph) return;
      const front = (elapsed - telegraph) / 1000 * s.speed;
      const prevFront = Math.max(0, front - dt * s.speed);
      const h = lineCoords(cast.line, hero);
      const c = lineCoords(cast.line, this.cart);
      const heroOn = h.off <= s.width && h.along > 0 && h.along < c.along;
      // 창이 이미 시온을 지나쳐 간 뒤 줄 안으로 걸어 들어온 경우는 맞거나 뒤로 되돌아가지 않게 통과 구간으로 제한한다.
      if (heroOn && !cast.heroChecked && front >= h.along - s.parryLead && prevFront <= h.along + 48) {
        cast.heroChecked = true;
        const parried: HagelParryResult = !dodging && tryParry ? tryParry(cast.line, false, 'spikes') : 'none';
        if (parried !== 'none') {
          cast.stop = h.along;
          cast.resolved = 'hero';
          cast.parried = parried;
          if (parried === 'perfect' || parried === 'unbound') {
            this.progress = Math.min(1, this.progress + s.parryBonus);
          }
          events.push({ kind: 'spike-hero', hit: false, parried, at: { x: hero.x, y: hero.y } });
          return;
        }
        // 패링으로 막지 못하면(맞거나 회피로 흘려보내면) 서리 창은 멈추지 않고 수레까지 그대로 날아간다.
        if (!dodging) {
          events.push({ kind: 'spike-hero', hit: true, parried: 'none', at: { x: hero.x, y: hero.y } });
        }
      }
      if (front >= c.along - HAGEL.cartRadius * .5) {
        cast.stop = Math.min(cast.line.length, c.along);
        cast.resolved = 'cart';
        events.push(...this.hitCart('spikes', now));
      } else if (front >= cast.line.length) {
        cast.stop = cast.line.length;
        cast.resolved = 'none';
      }
      return;
    }
    if (cast.skill === 'rise') {
      const r = HAGEL.rise;
      if (!cast.resolved && elapsed >= r.telegraphMs) {
        cast.resolved = true;
        const c = wallCoords(cast.wall, hero);
        const cartSide = Math.sign(wallCoords(cast.wall, this.cart).normal) || 1;
        // 시온이 있던 쪽 (수레 쪽 반대가 기본: 벽에 걸쳐 있으면 수레에서 먼 쪽으로 밀어낸다)
        const heroOn = onWall(cast.wall, hero);
        const side = heroOn || Math.abs(c.normal) < 1 ? -cartSide : Math.sign(c.normal);
        this.wall = { ...cast.wall, until: now + r.holdMs, side };
        const push = { x: -cast.wall.along.y * side, y: cast.wall.along.x * side };
        events.push({ kind: 'rise', heroHit: heroOn && !dodging, push });
        this.endCast(now);
      }
      return;
    }
    // 방패 밀치기
    const sh = HAGEL.shove;
    if (cast.endAt !== undefined) {
      if (now >= cast.endAt) this.endCast(now);
      return;
    }
    if (elapsed < sh.windupMs) {
      return;
    }
    const before = cast.travelled ?? 0;
    const travelled = Math.min(cast.line.length, before + sh.speed * dt);
    const next = clampToArena({ x: cast.line.from.x + cast.line.dir.x * travelled, y: cast.line.from.y + cast.line.dir.y * travelled }, 40);
    const stuck = length(next.x - this.hagel.x, next.y - this.hagel.y) < 1 && travelled > before;
    this.hagel = next;
    this.walking = true;
    cast.travelled = travelled;
    if (!cast.heroHit && length(hero.x - this.hagel.x, hero.y - this.hagel.y) <= sh.reach) {
      cast.heroHit = true;
      const chargeParried = !dodging && tryParry?.(cast.line, true, 'shove') === 'unbound';
      if (chargeParried) {
        this.progress = Math.min(1, this.progress + sh.chargeParryBonus);
        cast.cartHit = true;
        cast.endAt = now + sh.recoverMs;
        events.push({ kind: 'shove-hero', hit: false, parried: true, push: { ...cast.line.dir } });
        return;
      }
      events.push({ kind: 'shove-hero', hit: !dodging, parried: false, push: { ...cast.line.dir } });
    }
    if (!cast.cartHit && length(this.cart.x - this.hagel.x, this.cart.y - this.hagel.y) <= HAGEL.cartRadius) {
      cast.cartHit = true;
      events.push(...this.hitCart('shove', now));
      cast.endAt = now + sh.recoverMs;
      return;
    }
    if (travelled >= cast.line.length || stuck) cast.endAt = now + sh.recoverMs;
  }

  private hitCart(by: HagelSkill, now: number): HagelEvent[] {
    this.cartHits++;
    const events: HagelEvent[] = [{ kind: 'cart-hit', count: this.cartHits, by }];
    if (this.cartHits >= HAGEL.cartHitsToFail) events.push(...this.failNow(now));
    return events;
  }

  private failNow(now: number): HagelEvent[] {
    this.cast = undefined;
    this.wall = undefined;
    this.setPhase('failed', now);
    return [{ kind: 'fail' }];
  }

  private reset(now: number): void {
    this.progress = 0;
    this.cartHits = 0;
    this.count = 0;
    this.cast = undefined;
    this.wall = undefined;
    this.setPhase('fight', now);
    this.readyAt = now + HAGEL.openingMs;
  }

  private endCast(now: number): void {
    this.cast = undefined;
    this.readyAt = now + HAGEL.gapMs;
  }

  private setPhase(phase: HagelPhase, now: number): void {
    this.phase = phase;
    this.phaseAt = now;
  }

  private face(p: Point): void {
    const d = unit(p.x - this.hagel.x, p.y - this.hagel.y);
    if (d.x || d.y) this.facing = d;
  }

  private walkTo(target: Point, dt: number): void {
    const dx = target.x - this.hagel.x, dy = target.y - this.hagel.y;
    const d = length(dx, dy);
    if (d < 6) return;
    const move = Math.min(d, HAGEL.speed * dt);
    this.hagel = { x: this.hagel.x + dx / d * move, y: this.hagel.y + dy / d * move };
    this.walking = true;
  }
}
