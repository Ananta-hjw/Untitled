import { insideEllipse } from './bossPattern.ts';

/**
 * 보스전 결계 (Phaser를 쓰지 않아 tools/boss-arena.test.mjs가 직접 불러 검사한다).
 *
 * "보스 등장" 경고가 뜨면 바닥에 보라·자홍빛 부식 결계 고리가 번지고, 보스가 나타나는 순간 닫혀 그 밖으로는 나갈 수 없다.
 * 고리 중심은 주인공 가까이의 완전히 트인 곳(집 벽·나무 밑동·출구·가림 영역이 없는 자리)을 최우선으로 고르고,
 * 주인공이 고리 안쪽에 드는 자리를 먼저, 그런 곳이 없으면 가장 가까운 트인 곳을 골라 경고 동안 안쪽으로 밀어 넣는다.
 * 보스는 고리 안에서 주인공의 반대편에 내려앉는다. 보스를 쓰러뜨리면 결계가 걷히고 물러났던 병사들이 돌아온다.
 */
export const ARENA = {
  /** 고리의 가로·세로 반지름 (바닥 원근이라 세로가 짧다. 보스가 물러서고 돌며 거리를 재도록 처음 560×310보다 30% 넓다) */
  rx: 728,
  ry: 403,
  /** 완전히 트인 자리가 없을 때 차선으로 허용하는 열린 바닥 몫 */
  minOpen: 0.9,
  /** 주인공이 이만큼(반지름 비율) 안쪽에 있어야 "고리 안"으로 친다 (테두리에 붙어 시작하지 않게) */
  heroInner: 0.8,
  /** 밖에서 밀려 들어오는 주인공은 이만큼 안쪽까지 들어온다 */
  pushInner: 0.6,
  /** 경고 동안 안개가 주인공을 안쪽으로 미는 빠르기 (px/s) */
  pushSpeed: 390,
  /** 맵이 좁아 제 크기로 트인 자리가 없을 때 차례로 줄여 볼 크기 (마지막은 예전 560×310) */
  fitScales: [1, 0.9, 0.8, 560 / 728],
  /** 후보 중심을 찍는 간격 */
  gridStep: 40,
  /** 보스가 내려앉는 자리: 중심에서 주인공 반대쪽으로 반지름의 이만큼 */
  bossOffset: 0.55,
  /** 결계가 걷히는 시간 */
  fadeOutMs: 900,
} as const;

export interface Arena { x: number; y: number; rx: number; ry: number }
interface Point { x: number; y: number }
interface Box { left: number; top: number; right: number; bottom: number }

/** 고리 안(scale: 반지름 비율)인지 */
export function insideArena(arena: Arena, x: number, y: number, scale = 1): boolean {
  return insideEllipse(x - arena.x, y - arena.y, arena.rx * scale, arena.ry * scale);
}

/** 고리 안 바닥을 테두리 32점 + 44px 균일 격자로 짚어 작은 덤불·건물 모서리까지 빠짐없이 감지한다.
 *  막힌 후보가 빨리 걸러지도록 테두리 점을 앞에 둔다. */
export function arenaSamples(rx: number, ry: number): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    points.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
  }
  const step = 44;
  for (let dy = -ry; dy <= ry; dy += step) {
    for (let dx = -rx; dx <= rx; dx += step) {
      if ((dx / rx) ** 2 + (dy / ry) ** 2 <= 1) points.push({ x: dx, y: dy });
    }
  }
  return points;
}

const SAMPLE_CACHE = new Map<string, Point[]>();
function cachedSamples(rx: number, ry: number): Point[] {
  const key = `${rx}:${ry}`;
  let samples = SAMPLE_CACHE.get(key);
  if (!samples) {
    samples = arenaSamples(rx, ry);
    SAMPLE_CACHE.set(key, samples);
  }
  return samples;
}

/** 중심이 (x, y)인 고리 안 바닥에서 열린(걸을 수 있고 가려지지 않는) 곳의 몫 */
export function arenaOpenness(x: number, y: number, open: (x: number, y: number) => boolean,
  rx: number = ARENA.rx, ry: number = ARENA.ry): number {
  const samples = cachedSamples(rx, ry);
  let ok = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (open(x + s.x, y + s.y)) ok++;
  }
  return ok / samples.length;
}

/**
 * 결계 중심을 고른다.
 * 1) 고리 전체가 100% 열려 있는(건물 벽·나무·출구와 겹치지 않는) 후보를 최우선으로 고른다.
 * 2) 그 안에서 주인공이 heroInner 안쪽에 드는 가장 가까운 자리, 없으면 가장 가까운 100% 열린 자리.
 *    맵이 좁아 제 크기로는 그런 자리가 없으면 고리를 fitScales 차례로 줄여 다시 찾는다 (주인공이 드는 자리를 먼저).
 * 3) 어느 크기로도 100% 열린 자리가 없을 때만 제 크기의 minOpen 이상 후보(inner → nearest)로 내린다.
 */
export function chooseArena(hero: Point, bounds: Box, open: (x: number, y: number) => boolean): Arena {
  let cleanNearest: Arena | undefined;
  let full: ArenaSearch | undefined;
  for (let i = 0; i < ARENA.fitScales.length; i++) {
    const scale = ARENA.fitScales[i]!;
    const found = searchArena(hero, bounds, open, ARENA.rx * scale, ARENA.ry * scale, i === 0);
    if (found.cleanInner) return found.cleanInner;
    if (!cleanNearest && found.cleanNearest) cleanNearest = found.cleanNearest;
    if (i === 0) full = found;
  }
  if (cleanNearest) return cleanNearest;
  return full?.inner ?? full?.nearest ?? { x: hero.x, y: hero.y, rx: ARENA.rx, ry: ARENA.ry };
}

interface ArenaSearch { cleanInner?: Arena; cleanNearest?: Arena; inner?: Arena; nearest?: Arena }

function searchArena(
  hero: Point,
  bounds: Box,
  open: (x: number, y: number) => boolean,
  rx: number,
  ry: number,
  keepFallback: boolean,
): ArenaSearch {
  const { gridStep } = ARENA;
  const minX = bounds.right - bounds.left >= rx * 2 ? bounds.left + rx : bounds.left + rx * 0.5;
  const maxX = bounds.right - bounds.left >= rx * 2 ? bounds.right - rx : bounds.right - rx * 0.5;
  const minY = bounds.bottom - bounds.top >= ry * 2 ? bounds.top + ry : bounds.top + ry * 0.5;
  const maxY = bounds.bottom - bounds.top >= ry * 2 ? bounds.bottom - ry : bounds.bottom - ry * 0.5;
  const samples = cachedSamples(rx, ry);
  const total = samples.length;
  const fallbackMaxBlocked = Math.floor(total * (1 - ARENA.minOpen) + 1e-9);

  // 주인공과 가까운 격자점부터 확인하면 첫 100% 열린 자리를 찾는 즉시 종료할 수 있다.
  const candidates: Array<{ x: number; y: number; d: number }> = [];
  for (let y = minY; y <= maxY; y += gridStep) {
    for (let x = minX; x <= maxX; x += gridStep) {
      const d = Math.hypot((hero.x - x) / rx, (hero.y - y) / ry);
      candidates.push({ x, y, d });
    }
  }
  candidates.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);

  let inner: Arena | undefined;
  let nearest: Arena | undefined;

  for (let c = 0; c < candidates.length; c++) {
    const { x, y, d } = candidates[c]!;
    if (!open(x, y)) continue;
    const needFallback = keepFallback && (!nearest || (!inner && d <= ARENA.heroInner));
    const maxBlocked = needFallback ? fallbackMaxBlocked : 0;
    let blocked = 0;
    for (let i = 0; i < total; i++) {
      const s = samples[i]!;
      if (!open(x + s.x, y + s.y)) {
        blocked++;
        if (blocked > maxBlocked) break;
      }
    }
    if (blocked === 0) {
      const clean: Arena = { x, y, rx, ry };
      return d <= ARENA.heroInner
        ? { cleanInner: clean, cleanNearest: clean, inner: inner ?? clean, nearest: nearest ?? clean }
        : { cleanNearest: clean, inner, nearest: nearest ?? clean };
    }
    if (needFallback && blocked <= fallbackMaxBlocked) {
      const hit: Arena = { x, y, rx, ry };
      if (!nearest) nearest = hit;
      if (d <= ARENA.heroInner && !inner) inner = hit;
    }
  }
  return { inner, nearest };
}

/** 고리 밖(또는 테두리 가까이)의 주인공을 중심 쪽으로 distance만큼 민다. pushInner 안쪽이면 그대로. */
export function pushTowardArena(arena: Arena, x: number, y: number, distance: number): Point {
  if (insideArena(arena, x, y, ARENA.pushInner)) return { x, y };
  const dx = arena.x - x, dy = arena.y - y, length = Math.hypot(dx, dy) || 1;
  const step = Math.min(distance, length);
  return { x: x + (dx / length) * step, y: y + (dy / length) * step };
}

/** 닫힐 때 밖에 있던 주인공을 세우는 깊이 (테두리에 붙지 않게) */
const ENTRY_DEPTH = 0.75;

/**
 * 결계가 닫힐 때 아직 밖에 있으면 세울 자리: 주인공에서 중심으로 가는 선 위에서 고리 안쪽의 첫 열린 곳.
 * 그런 곳이 없으면 중심.
 */
export function entryPoint(arena: Arena, x: number, y: number, open: (x: number, y: number) => boolean): Point {
  if (insideArena(arena, x, y) && open(x, y)) return { x, y };
  for (let t = 0; t <= 1; t += 0.05) {
    const px = x + (arena.x - x) * t, py = y + (arena.y - y) * t;
    if (insideArena(arena, px, py, ENTRY_DEPTH) && open(px, py)) return { x: px, y: py };
  }
  return { x: arena.x, y: arena.y };
}

/** 보스가 내려앉는 자리: 고리 안에서 주인공 반대편. 막혀 있으면 조금씩 중심 쪽으로 당긴다. */
export function bossLanding(arena: Arena, hero: Point, open: (x: number, y: number) => boolean): Point {
  let dx = arena.x - hero.x, dy = (arena.y - hero.y) * (arena.rx / arena.ry);
  const length = Math.hypot(dx, dy);
  if (length < 1) { dx = 1; dy = 0; } else { dx /= length; dy /= length; }
  for (let k = ARENA.bossOffset; k >= 0; k -= 0.05) {
    const x = arena.x + dx * arena.rx * k, y = arena.y + dy * arena.ry * k;
    if (open(x, y)) return { x, y };
  }
  return { x: arena.x, y: arena.y };
}
