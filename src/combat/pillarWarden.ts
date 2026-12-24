/**
 * 8장 메인 2의 중간 보스 「잠든 성역의 석주 파수꾼」의 규칙 (docs/story-part2.md 제8장·보스 상세 설계).
 * 이 싸움이 묻는 것은 하나다: 이 기둥을 아낄까, 부술까.
 *  - 기둥 세우기: 시온이 선 자리에서 돌기둥이 솟아 남는다. 그래서 기둥 자리는 플레이어가 정한다.
 *  - 성소의 울림: 결계 전체가 울린다. 성한 기둥 뒤에 숨어 피하고, 숨겨 준 기둥에는 금이 간다. 금 간 기둥은 다음 울림에 무너진다.
 *  - 석벽 돌진: 곧장 밀고 온다. 기둥을 들이받으면 가슴이 열린다. 차지 패링으로도 멈춘다.
 *  - 돌주먹: 느리고 무거운 한 방. 정밀 패링하면 팔이 튕겨 가슴이 잠깐 열린다.
 * 닫힌 돌 몸은 칼을 덜 받고, 가슴이 열린 동안에는 크게 다친다. 체력이 바닥나도 부서지지 않고 무릎을 꿇는다.
 * Phaser를 쓰지 않는다 (tools/pillar-warden.test.mjs).
 */
import { insideArena, type Arena } from './bossArena.ts';

export interface Spot { x: number; y: number }
export interface Pillar extends Spot {
  /** 울림을 한 번 막아 금이 갔다. 다음 울림은 막지 못하지만 돌진으로 들이받게 할 수는 있다 */
  cracked: boolean;
}

/** 바닥 원근: 세로는 가로보다 짧게 보인다 */
const SQUASH = 0.6;

export const PILLAR_WARDEN = {
  name: '잠든 성역의 석주 파수꾼',
  level: 26,
  firstSkillMs: 1300,
  restMs: [900, 650],
  /** 받는 피해 배율: 돌 몸이 닫혀 있을 때와 가슴이 열렸을 때 */
  damageTaken: { closed: 0.65, open: 1.3 },
  walkStop: 150,
  raise: { castMs: 550, telegraphMs: 850, recoverMs: 450, rx: 92, ry: 54, damageScale: 1.1, push: 1.3, max: 4, count: [1, 2], spread: 230 },
  quake: { castMs: 350, telegraphMs: 1500, secondMs: 1000, recoverMs: 900, damageScale: 1.7, push: 1.4 },
  ram: { windupMs: 950, lockMs: 260, speed: 900, distance: 920, reach: 60, rx: 92, ry: 58, damageScale: 1.7, recoverMs: 850,
    /** 이만큼은 달려와야 들이받은 힘으로 가슴이 열린다 */
    runUp: 130, openMs: 4200 },
  fist: { range: 235, windupMs: 950, strikeMs: 220, reach: 150, lunge: 60, rx: 74, ry: 50, damageScale: 1.35, recoverMs: 800, openMs: 1700 },
  /** 서 있는 기둥이 사람을 막는 넓이와 돌진하는 몸에 닿는 넓이 */
  pillar: { rx: 46, ry: 24, body: { rx: 104, ry: 62 } },
  /** 기둥 뒤에서 울림이 가려지는 길이와 반폭 (바닥에 편 거리) */
  shelter: { length: 290, halfWidth: 74 },
  /** 결계 안에서 기둥이 솟을 수 있는 넓이 */
  raiseWithin: 0.86,
} as const;
const W = PILLAR_WARDEN;

export type WardenSkill = 'raise' | 'quake' | 'ram' | 'fist';

/** 기둥이 솟을 자리: 시온의 발밑, 2페이즈에는 그 옆에 하나 더. 결계 안쪽으로 당기고 이미 선 기둥과 겹치면 비켜 세운다. */
export function pillarSpots(hero: Spot, warden: Spot, pillars: readonly Spot[], phase: 1 | 2, arena: Arena): Spot[] {
  const count = Math.min(W.raise.count[phase - 1]!, W.raise.max - pillars.length);
  const dx = hero.x - warden.x, dy = (hero.y - warden.y) / SQUASH, distance = Math.hypot(dx, dy) || 1;
  const side = { x: -dy / distance, y: dx / distance }, taken = [...pillars], spots: Spot[] = [];
  for (let i = 0; i < count; i++) {
    const wanted = i === 0 ? hero : { x: hero.x + side.x * W.raise.spread, y: hero.y + side.y * W.raise.spread * SQUASH };
    const spot = clearSpot(clampInto(arena, wanted), taken, arena);
    if (!spot) continue;
    spots.push(spot);
    taken.push(spot);
  }
  return spots;
}

function clampInto(arena: Arena, { x, y }: Spot): Spot {
  const nx = (x - arena.x) / arena.rx, ny = (y - arena.y) / arena.ry, r = Math.hypot(nx, ny);
  if (r <= W.raiseWithin) return { x, y };
  const scale = W.raiseWithin / r;
  return { x: arena.x + nx * scale * arena.rx, y: arena.y + ny * scale * arena.ry };
}

/** 기둥끼리 겹치지 않는 가장 가까운 자리 */
function clearSpot(at: Spot, taken: readonly Spot[], arena: Arena): Spot | undefined {
  const apart = W.pillar.rx * 3;
  const free = (p: Spot) => taken.every(t => flat(t, p) >= apart);
  if (free(at)) return at;
  for (let turn = 0; turn < 8; turn++) {
    const angle = turn * Math.PI / 4;
    const to = { x: at.x + Math.cos(angle) * apart, y: at.y + Math.sin(angle) * apart * SQUASH };
    if (insideArena(arena, to.x, to.y, W.raiseWithin) && free(to)) return to;
  }
  return undefined;
}

const flat = (a: Spot, b: Spot): number => Math.hypot(b.x - a.x, (b.y - a.y) / SQUASH);

export const insideRaise = (center: Spot, { x, y }: Spot): boolean => ((x - center.x) / W.raise.rx) ** 2 + ((y - center.y) / W.raise.ry) ** 2 <= 1;

/** 파수꾼 쪽에서 보아 시온을 가려 주는 성한 기둥 (없으면 undefined) */
export function shelterFor<P extends Pillar>(warden: Spot, hero: Spot, pillars: readonly P[]): P | undefined {
  let best: P | undefined;
  for (const pillar of pillars) {
    if (pillar.cracked) continue;
    const reach = flat(warden, pillar) || 1;
    const ux = (pillar.x - warden.x) / reach, uy = (pillar.y - warden.y) / SQUASH / reach;
    const hx = hero.x - pillar.x, hy = (hero.y - pillar.y) / SQUASH;
    const behind = hx * ux + hy * uy, aside = Math.abs(hx * uy - hy * ux);
    if (behind <= 0 || behind > W.shelter.length || aside > W.shelter.halfWidth) continue;
    if (!best || flat(hero, pillar) < flat(hero, best)) best = pillar;
  }
  return best;
}

/** 돌진하는 몸이 들이받은 기둥 */
export const rammedPillar = <P extends Spot>(body: Spot, pillars: readonly P[]): P | undefined =>
  pillars.find(p => ((body.x - p.x) / W.pillar.body.rx) ** 2 + ((body.y - p.y) / W.pillar.body.ry) ** 2 <= 1);

/** 기둥 안에 든 사람을 밀어낼 자리. 겹치지 않으면 undefined */
export function pushedOut(at: Spot, pillars: readonly Spot[]): Spot | undefined {
  const { rx, ry } = W.pillar;
  for (const p of pillars) {
    const nx = (at.x - p.x) / rx, ny = (at.y - p.y) / ry, r = Math.hypot(nx, ny);
    if (r >= 1) continue;
    return r < 1e-6 ? { x: p.x, y: p.y + ry } : { x: p.x + nx / r * rx, y: p.y + ny / r * ry };
  }
  return undefined;
}

/** 걸어갈 때 앞을 막은 기둥을 돌아갈 자리. 막지 않으면 goal 그대로 */
export function aroundPillars(from: Spot, goal: Spot, pillars: readonly Spot[]): Spot {
  const dx = goal.x - from.x, dy = goal.y - from.y, distance = Math.hypot(dx, dy) || 1, ux = dx / distance, uy = dy / distance;
  const clear = W.pillar.body.rx + 14;
  for (const p of pillars) {
    const ahead = (p.x - from.x) * ux + (p.y - from.y) * uy, aside = (p.x - from.x) * -uy + (p.y - from.y) * ux;
    if (ahead <= 0 || ahead > Math.min(distance, clear * 2) || Math.abs(aside) >= clear) continue;
    const side = aside > 0 ? -1 : 1;
    return { x: p.x + -uy * side * clear * 1.2, y: p.y + ux * side * clear * 1.2 };
  }
  return goal;
}

export interface WardenSituation {
  readonly now: number;
  readonly readyAt: number;
  readonly distance: number;
  readonly phase: 1 | 2;
  readonly pillars: readonly Pillar[];
  /** 앞서 쓴 기술 (오래된 것부터) */
  readonly recent: readonly WardenSkill[];
}

/** 페이즈마다의 차례. 기둥이 먼저 서고, 울림과 돌진이 그 기둥을 두고 다툰다. */
const ORDER: readonly (readonly WardenSkill[])[] = [
  ['raise', 'fist', 'raise', 'quake', 'ram'],
  ['raise', 'quake', 'fist', 'raise', 'ram'],
];

/** 다음 기술. 쉬는 중이면 undefined */
export function nextWardenSkill({ now, readyAt, distance, phase, pillars, recent }: WardenSituation): WardenSkill | undefined {
  if (now < readyAt) return undefined;
  const order = ORDER[phase - 1]!, planned = order[recent.length % order.length]!, intact = pillars.filter(p => !p.cracked).length;
  // 숨을 데가 없는 울림은 쓰지 않는다. 2페이즈의 두 번 이어지는 울림에는 성한 기둥이 둘 있어야 한다.
  if (planned === 'quake' && intact < phase) return pillars.length < W.raise.max ? 'raise' : 'ram';
  if (planned === 'raise' && pillars.length >= W.raise.max) return 'ram';
  // 주먹이 닿지 않는 거리에서는 들이받는다. 받을 기둥이 없어도 달려든다.
  if (planned === 'fist' && distance > W.fist.range) return 'ram';
  return planned;
}

/** 울림 한 번: 숨겨 준 기둥에 금이 가고, 이미 금이 가 있던 기둥은 무너진다. 시온이 가려졌으면 true */
export function ringOut(warden: Spot, hero: Spot, pillars: Pillar[]): { sheltered: boolean; fallen: Pillar[] } {
  const cover = shelterFor(warden, hero, pillars), fallen = pillars.filter(p => p.cracked);
  for (const p of fallen) pillars.splice(pillars.indexOf(p), 1);
  if (cover) cover.cracked = true;
  return { sheltered: !!cover, fallen };
}
