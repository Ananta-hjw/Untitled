/**
 * 보스의 거리 재기(발놀림): 공격 하나가 끝날 때마다 곧장 다시 붙지 않고, 보스마다 자기 방식으로 거리를 잰 뒤 다음 공격을 고른다.
 *
 *  1) 첫 걸음: 물러서기(back) — 주인공을 바라본 채 뒷걸음질로 좋아하는 거리(backTo)까지 벌린다.
 *     진흙 아가리는 가끔 진흙 속으로 가라앉아 물러난다(sink, 공격 없이 자리만 옮긴다).
 *  2) 이어지는 걸음: 옆걸음(circle) — 그 거리를 지키며 주인공 둘레를 돈다. 또는 노려보기(hold) — 멈춰 서서 숨을 고른다.
 *  3) 밀착 해소: 옆걸음·노려보기 중에 주인공이 crowd보다 가까이 붙으면 한 번 더 물러선다.
 *
 * 거리 재기는 기술이 아니라 이동이다. 공격(기술)과 겹치지 않으므로 "한 번에 기술 하나" 규칙을 그대로 지킨다.
 * 버티기 전투(하겔, 안개를 잣는 자)는 쓰지 않는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/boss-footwork.test.mjs가 직접 불러 검사한다.
 */

export type FootworkId = 'executioner' | 'swamp-maw' | 'undying-gardener' | 'lotus-mother' | 'frost-mane' | 'bram-duel' | 'ruan-duel';
export type FootworkMove = 'back' | 'sink' | 'circle' | 'hold';
type FirstMove = 'back' | 'sink';
type ThenMove = 'circle' | 'hold';

export interface FootworkProfile {
  /** 물러서서 벌릴 거리 [1페이즈, 2페이즈] */
  readonly backTo: readonly [number, number];
  /** 물러서는 빠르기(px/초) */
  readonly backSpeed: number;
  /** 물러서기가 이보다 오래 걸리면(주인공이 따라붙으면) 그만둔다 */
  readonly maxBackMs: number;
  /** 첫 걸음의 가중치 */
  readonly first: Readonly<Partial<Record<FirstMove, number>>>;
  /** 진흙 속으로 가라앉아 물러나는 빠르기와 가장 긴 시간 */
  readonly sinkSpeed?: number;
  readonly maxSinkMs?: number;
  /** 이어지는 걸음의 가중치 (비어 있으면 물러서기만 한다) */
  readonly then: Readonly<Partial<Record<ThenMove, number>>>;
  /** 이어지는 걸음의 길이 [최소, 최대] (ms) */
  readonly thenMs: readonly [number, number];
  /** 옆걸음 빠르기(px/초) */
  readonly circleSpeed: number;
  /** 옆걸음·노려보기 중 이보다 가까이 붙으면 한 번 더 물러선다 */
  readonly crowd: number;
}

/** 옆걸음이 거리를 바로잡는 세기: 이만큼(px) 어긋나면 바깥(안쪽)으로 도는 만큼 곧장 물러선다(다가선다). */
export const ORBIT_CORRECTION = 60;

export const FOOTWORK: Readonly<Record<FootworkId, FootworkProfile>> = {
  // 부식의 집행자: 연속 돌진 뒤 돌진 거리까지 물러나 옆으로 돌다가 다시 돌진한다.
  // 2페이즈에는 산탄 거리(BOSS.shot.minDistance 380)보다 멀리 물러나, 물러선 자리에서 부식 산탄을 쏜다.
  executioner: {
    backTo: [340, 420], backSpeed: 260, maxBackMs: 1100,
    first: { back: 1 },
    then: { circle: 1 }, thenMs: [600, 1000], circleSpeed: 170, crowd: 150,
  },
  // 진흙 아가리: 물줄기 뒤 진흙 위를 미끄러지듯 빠지거나, 진흙 속으로 가라앉아 자리를 옮긴 뒤 잠깐 노려본다.
  'swamp-maw': {
    backTo: [280, 300], backSpeed: 200, maxBackMs: 1100,
    first: { back: 0.6, sink: 0.4 }, sinkSpeed: 320, maxSinkMs: 1500,
    then: { hold: 1 }, thenMs: [450, 750], circleSpeed: 0, crowd: 120,
  },
  // 시들지 않는 정원지기: 시전형이라 중간 거리를 좋아한다. 채찍을 휘두른 뒤 한 걸음 물러나 비를 부를 자리를 잡는다.
  'undying-gardener': {
    backTo: [300, 320], backSpeed: 150, maxBackMs: 900,
    first: { back: 1 },
    then: { circle: 0.5, hold: 0.5 }, thenMs: [500, 800], circleSpeed: 110, crowd: 140,
  },
  // 거듭 피어나는 수련 어미: 연못에 뿌리를 내린 꽃이라 멀리 물러나지 않는다. 연못 가장자리를 따라 천천히 돌며 꽃가루를 쏠 틈을 잰다.
  'lotus-mother': {
    backTo: [280, 300], backSpeed: 140, maxBackMs: 800,
    first: { back: 1 },
    then: { circle: 0.7, hold: 0.3 }, thenMs: [600, 900], circleSpeed: 100, crowd: 140,
  },
  // 서리갈기 곰: 무거운 맹수. 몇 걸음 물러나 좌우로 어슬렁거리며 노려보다가 덤빈다(빠르게 춤추지 않는다).
  'frost-mane': {
    backTo: [250, 270], backSpeed: 120, maxBackMs: 900,
    first: { back: 1 },
    then: { circle: 0.7, hold: 0.3 }, thenMs: [900, 1400], circleSpeed: 85, crowd: 130,
  },
  // 브람: 연속 공격 뒤 한 발 물러나 간격을 잰다. 옆으로 도는 발놀림은 원래의 결투 발놀림(bramDuel.ts)이 맡는다.
  'bram-duel': {
    backTo: [210, 220], backSpeed: 330, maxBackMs: 450,
    first: { back: 1 },
    then: {}, thenMs: [0, 0], circleSpeed: 0, crowd: 0,
  },
  // 루안: 다리가 성치 않아 한 걸음만 물러나 칼을 겨눈 채 기다린다. 이 동안 정면의 칼은 흘려 낸다(ruanDuel.ts).
  'ruan-duel': {
    backTo: [190, 190], backSpeed: 150, maxBackMs: 500,
    first: { back: 1 },
    then: { hold: 0.7, circle: 0.3 }, thenMs: [450, 800], circleSpeed: 70, crowd: 0,
  },
};

/** 이 적이 거리 재기를 하는지와 그 방식 */
export function footworkId(kind: string | undefined, boss: boolean, midBoss?: string): FootworkId | undefined {
  if (boss && kind === 'corrosion-executioner') return 'executioner';
  if (midBoss === 'swamp-maw' || midBoss === 'undying-gardener' || midBoss === 'lotus-mother' || midBoss === 'frost-mane' || midBoss === 'bram-duel' || midBoss === 'ruan-duel') return midBoss;
  return undefined;
}

export interface Footwork {
  readonly id: FootworkId;
  readonly move: FootworkMove;
  /** 이 걸음을 시작한 시각 */
  readonly at: number;
  /** 옆걸음 방향 (1이면 시계 방향) */
  readonly side: 1 | -1;
  /** 이번에 벌릴 거리 */
  readonly backTo: number;
  /** 물러서기 다음 걸음 (없으면 물러서기로 끝난다) */
  readonly then: ThenMove | null;
  readonly thenMs: number;
  /** 밀착 해소로 이미 한 번 더 물러섰는지 */
  readonly crowdUsed: boolean;
}

/** 가중치 중 하나를 고른다 (r은 0 이상 1 미만). 가중치가 없으면 undefined */
export function pickWeighted<T extends string>(weights: Readonly<Partial<Record<T, number>>>, r: number): T | undefined {
  const entries = (Object.entries(weights) as [T, number][]).filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  if (total <= 0) return undefined;
  let left = r * total;
  for (const [move, w] of entries) {
    if (left < w) return move;
    left -= w;
  }
  return entries[entries.length - 1]![0];
}

/** 공격 하나가 끝났을 때 이번 거리 재기를 정한다. */
export function startFootwork(id: FootworkId, phase: 1 | 2, now: number, rand: () => number = Math.random): Footwork {
  const p = FOOTWORK[id];
  const move = pickWeighted(p.first, rand()) ?? 'back';
  const then = pickWeighted(p.then, rand()) ?? null;
  const [lo, hi] = p.thenMs;
  const thenMs = then ? lo + (hi - lo) * rand() : 0;
  const side: 1 | -1 = rand() < 0.5 ? 1 : -1;
  return { id, move, at: now, side, backTo: p.backTo[phase - 1], then, thenMs, crowdUsed: false };
}

export interface FootworkFrame {
  now: number;
  /** 주인공까지의 거리 (이번 걸음을 옮긴 뒤) */
  distance: number;
  /** 벽이나 결계에 막혀 거의 움직이지 못했는지 */
  blocked: boolean;
}

/** 이번 프레임 뒤의 거리 재기. 끝났으면 null (다시 쫓아가 다음 공격을 고른다). */
export function nextFootwork(fw: Footwork, frame: FootworkFrame): Footwork | null {
  const p = FOOTWORK[fw.id];
  const elapsed = frame.now - fw.at;
  if (fw.move === 'back' || fw.move === 'sink') {
    const limit = fw.move === 'sink' ? p.maxSinkMs ?? p.maxBackMs : p.maxBackMs;
    if (frame.distance < fw.backTo && elapsed < limit && !frame.blocked) return fw;
    if (!fw.then || fw.crowdUsed) return null;
    return { ...fw, move: fw.then, at: frame.now };
  }
  if (elapsed >= fw.thenMs) return null;
  // 밀착 해소: 주인공이 바짝 붙으면 한 번 더 물러선다 (그 뒤에는 거리 재기를 마친다).
  if (!fw.crowdUsed && frame.distance < p.crowd) return { ...fw, move: 'back', at: frame.now, crowdUsed: true };
  // 옆걸음이 막히면 반대쪽으로 돈다.
  if (fw.move === 'circle' && frame.blocked) return { ...fw, side: fw.side === 1 ? -1 : 1 };
  return fw;
}

/** 이 걸음의 빠르기(px/초). 노려보기는 0 */
export function footworkSpeed(fw: Footwork): number {
  const p = FOOTWORK[fw.id];
  if (fw.move === 'back') return p.backSpeed;
  if (fw.move === 'sink') return p.sinkSpeed ?? p.backSpeed;
  if (fw.move === 'circle') return p.circleSpeed;
  return 0;
}

/**
 * 이번 프레임에 옮길 걸음(dx, dy). step은 이번에 갈 수 있는 거리(빠르기 × dt).
 * 물러서기·가라앉기는 주인공에게서 곧장 멀어지고, 옆걸음은 주인공 둘레의 접선 방향으로 걸으며 backTo 거리를 지킨다.
 */
export function footworkStep(fw: Footwork, self: { x: number; y: number }, hero: { x: number; y: number }, step: number): { x: number; y: number } {
  if (step <= 0 || fw.move === 'hold') return { x: 0, y: 0 };
  const ax = self.x - hero.x, ay = self.y - hero.y;
  const len = Math.hypot(ax, ay);
  // 겹쳐 서 있으면 아무 쪽이 아니라 옆걸음 방향 쪽으로 물러선다.
  if (len < 1) return { x: fw.side * step, y: 0 };
  const rx = ax / len, ry = ay / len;
  if (fw.move !== 'circle') return { x: rx * step, y: ry * step };
  // 접선(side 1이면 시계 방향)에 거리 바로잡기를 더한다.
  const correct = Math.max(-1, Math.min(1, (fw.backTo - len) / ORBIT_CORRECTION));
  const vx = -ry * fw.side + rx * correct, vy = rx * fw.side + ry * correct;
  const v = Math.hypot(vx, vy) || 1;
  return { x: (vx / v) * step, y: (vy / v) * step };
}

/**
 * 걸음이 벽·결계에 막혔을 때 차례로 틀어 볼 각도(라디안). 처음은 그대로, 그다음 좌우로 조금씩 더 튼다.
 * ±1.2(약 69°)까지만 틀어 원래 방향 성분이 남게 한다: 물러서기는 막혀도 결계를 따라 미끄러지며 계속 멀어진다.
 */
export const SLIDE_TURNS: readonly number[] = [0, 0.6, -0.6, 1.2, -1.2];

/** 벡터 (x, y)를 turn(라디안)만큼 돌린다 */
export function turnVector(x: number, y: number, turn: number): { x: number; y: number } {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}
