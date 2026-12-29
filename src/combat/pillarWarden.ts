/**
 * 8장 메인 2의 중간 보스 「잠든 성역의 석주 파수꾼」의 규칙 (docs/story-part2.md 제8장·보스 상세 설계).
 * 이 싸움이 묻는 것은 하나다: 이 기둥을 아낄까, 부술까.
 *  - 기둥 세우기: 시온이 선 자리에서 돌기둥이 솟아 남는다. 그래서 기둥 자리는 플레이어가 정한다.
 *  - 성소의 울림: 결계 전체가 울린다. 성한 기둥 뒤에 숨어 피하고, 숨겨 준 기둥에는 금이 간다. 금 간 기둥은 다음 울림에 무너진다.
 *  - 석벽 돌진: 곧장 밀고 온다. 기둥을 들이받으면 가슴이 열린다. 차지 패링으로도 멈춘다.
 *  - 돌주먹: 느리고 무거운 한 방. 정밀 패링하면 팔이 튕겨 가슴이 잠깐 열린다.
 *  - 살피는 빛(2페이즈): 가슴의 빛줄기가 등대처럼 한 바퀴 돌고, 거꾸로 한 바퀴 더 돈다. 숨겨 준 기둥은 빛이 지나가면 무너진다.
 *    한 번도 비춰지지 않으면 빛이 다해 가슴이 열린다.
 *  - 마지막 버티기(체력 20%, 한 번): 기둥 여섯을 세우고 돌진과 울림을 쉬지 않고 번갈아 쓴다. 한 번에 기둥이 하나씩 무너지고,
 *    다 무너질 때까지 시온이 서 있으면 물러난다.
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
  firstSkillMs: 980,
  restMs: [580, 420],
  /** 받는 피해 배율: 돌 몸이 닫혀 있을 때와 가슴이 열렸을 때 */
  damageTaken: { closed: 0.65, open: 1.3 },
  walkStop: 150,
  raise: { castMs: 550, telegraphMs: 850, chaseTelegraphMs: 740, chaseGapMs: 180, recoverMs: 420, rx: 92, ry: 54, damageScale: 1.1, push: 1.3, max: 4, count: [1, 2], spread: 230 },
  quake: { castMs: 350, telegraphMs: 1500, secondMs: 1000, recoverMs: 900, damageScale: 1.7, push: 1.4 },
  ram: { windupMs: 1350, lockMs: 440, speed: 900, distance: 920, reach: 60, rx: 92, ry: 58, damageScale: 1.7, recoverMs: 850,
    /** 이만큼은 달려와야 들이받은 힘으로 가슴이 열린다 */
    runUp: 130, openMs: 4200 },
  fist: { range: 235, windupMs: 1100, strikeMs: 220, reach: 150, lunge: 60, rx: 74, ry: 50, damageScale: 1.35, recoverMs: 800, openMs: 1700,
    /** 2페이즈 3연타 혼합 콤보: 좌주먹(금) → 엇박 우주먹(금) → 파쇄 내려찍기(빨강 차지 패링) */
    combo: [
      { windupMs: 890, strikeMs: 200, lunge: 55, scale: 1.0, kind: 'parry' as const },
      { windupMs: 670, strikeMs: 200, lunge: 65, scale: 1.15, kind: 'parry' as const },
      { windupMs: 1120, strikeMs: 240, lunge: 85, scale: 1.6, kind: 'charge' as const },
    ],
    comboOpenMs: 2800 },
  /** 2페이즈 금 간 기둥 후려치기: 부채꼴 돌파편 3발, 가운데 빛나는 핵심 파편을 정밀 패링으로 반사하면 즉시 가슴 개방 */
  shatter: { walkMs: 1100, reach: 170, windupMs: 910, strikeMs: 220, recoverMs: 750, spreadDeg: 24, speed: 520, coreSpeed: 560, range: 1150,
    rx: 42, ry: 30, damageScale: 1.0, coreDamageScale: 1.2, openMs: 3200, reflectWindowMs: 2800 },
  /** 2페이즈 기둥 공명선: 서 있는 기둥들 사이를 빛줄기로 이은 뒤 선 전체가 폭발 */
  tether: { castMs: 420, telegraphMs: 1250, recoverMs: 750, halfWidth: 44, damageScale: 1.35, push: 1.25 },
  watch: { castMs: 950,
    /** 한 바퀴 도는 시간과, 거꾸로 도는 더 빠른 한 바퀴 */
    turnMs: [3900, 3200], pauseMs: 450, halfDeg: 8,
    /** 발치에는 빛이 고여 있어 붙어서 돌 수 없다 (바닥에 편 거리) */
    foot: 215,
    damageScale: 1.2, push: 1.1, againMs: 900, openMs: 4400, recoverMs: 900 },
  stand: { at: 0.2, count: 6, castMs: 700, telegraphMs: 1000, recoverMs: 350,
    /** 결계 가운데에서 기둥까지 (결계의 비율) */
    ring: 0.56,
    restMs: 120, quakeCastMs: 200, quakeMs: 1300, quakePerFallenMs: 120, quakeRecoverMs: 350, ramWindupMs: 1150, ramRecoverMs: 400 },
  /** 서 있는 기둥이 사람을 막는 넓이와 돌진하는 몸에 닿는 넓이 */
  pillar: { rx: 46, ry: 24, body: { rx: 104, ry: 62 } },
  /** 기둥 뒤에서 울림이 가려지는 길이와 반폭 (바닥에 편 거리) */
  shelter: { length: 290, halfWidth: 74 },
  /** 결계 안에서 기둥이 솟을 수 있는 넓이 */
  raiseWithin: 0.86,
} as const;
const W = PILLAR_WARDEN;

export type WardenSkill = 'raise' | 'quake' | 'ram' | 'fist' | 'watch' | 'stand' | 'shatter' | 'tether';
export interface TetherLine { readonly from: Spot; readonly to: Spot }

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
  /** 마지막 버티기를 시작할 때가 됐는지, 이미 버티는 중인지 */
  readonly standDue?: boolean;
  readonly standing?: boolean;
}

/** 페이즈마다의 차례. 기둥이 먼저 서고, 울림·공명선·파편 후려치기·돌진이 그 기둥을 두고 다툰다. */
const ORDER: readonly (readonly WardenSkill[])[] = [
  ['raise', 'fist', 'raise', 'quake', 'ram'],
  ['raise', 'tether', 'fist', 'quake', 'shatter', 'raise', 'watch', 'ram'],
];

/** 다음 기술. 쉬는 중이면 undefined */
export function nextWardenSkill({ now, readyAt, distance, phase, pillars, recent, standDue, standing }: WardenSituation): WardenSkill | undefined {
  if (standDue) return 'stand';
  if (now < readyAt) return undefined;
  if (standing) return standBeat(pillars.length);
  const order = ORDER[phase - 1]!, planned = order[recent.length % order.length]!, intact = pillars.filter(p => !p.cracked).length;
  // 숨을 데가 없으면 울림도 빛도 쓰지 않는다. 2페이즈에는 둘 다 두 번 오므로 성한 기둥이 둘 있어야 한다.
  if ((planned === 'quake' || planned === 'watch') && intact < phase) return pillars.length < W.raise.max ? 'raise' : 'ram';
  if (planned === 'tether' && pillars.length < 2) return 'raise';
  if (planned === 'shatter' && !pillars.some(p => p.cracked)) return 'ram';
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

// ---------------------------------------------------------------- 살피는 빛

/** 도는 빛줄기: 처음 향한 각(바닥에 편 라디안)과 도는 쪽 */
export interface WatchBeam { readonly from: number; readonly turn: 1 | -1 }

/** 시온의 반대쪽에서 시작한다: 빛이 닿기까지 반 바퀴의 여유가 있다 */
export function openBeam(warden: Spot, hero: Spot): WatchBeam {
  return { from: Math.atan2((hero.y - warden.y) / SQUASH, hero.x - warden.x) + Math.PI, turn: hero.x >= warden.x ? 1 : -1 };
}

export const WATCH_MS = W.watch.turnMs[0] + W.watch.pauseMs + W.watch.turnMs[1];

/** 돌기 시작한 지 elapsed ms 뒤의 각. 되돌기 전에 잠깐 꺼져 있으면 lit이 false */
export function beamAt({ from, turn }: WatchBeam, elapsed: number): { angle: number; lit: boolean; turn: 1 | -1 } {
  const [first, second] = W.watch.turnMs, back = elapsed - first - W.watch.pauseMs, whole = Math.PI * 2;
  if (back < 0) return { angle: from + turn * whole * Math.min(1, elapsed / first), lit: elapsed <= first, turn };
  return { angle: from - turn * whole * Math.min(1, back / second), lit: back <= second, turn: turn === 1 ? -1 : 1 };
}

/** 빛이 시온을 비추는지. 발치에 고인 빛은 어느 쪽이든 비춘다 */
export function beamLights(warden: Spot, angle: number, hero: Spot): boolean {
  if (inBeamFoot(warden, hero)) return true;
  const away = Math.atan2((hero.y - warden.y) / SQUASH, hero.x - warden.x) - angle;
  return Math.abs(Math.atan2(Math.sin(away), Math.cos(away))) <= W.watch.halfDeg * Math.PI / 180;
}
export const inBeamFoot = (warden: Spot, hero: Spot): boolean => flat(warden, hero) < W.watch.foot;

// ---------------------------------------------------------------- 마지막 버티기

/** 기둥이 left개 남았을 때의 차례. 마지막 하나는 늘 울림을 막아 주고 무너진다 */
export const standBeat = (left: number): WardenSkill | undefined => left <= 0 ? undefined : left % 2 ? 'quake' : 'ram';

/** 버티는 동안의 울림 예고: 숨을 기둥이 줄수록 길어진다 */
export const standQuakeMs = (left: number): number => W.stand.quakeMs + (W.stand.count - left) * W.stand.quakePerFallenMs;

/** 버티는 동안 남아 있는 체력: 기둥이 무너질 때마다 한 몫씩 준다. 칼로는 이 아래로 깎이지 않는다 */
export const standFloor = (maxHp: number, left: number = W.stand.count): number => Math.max(1, Math.ceil(maxHp * W.stand.at * left / W.stand.count));

/** 결계에 고르게 둘러선 여섯 자리. 파수꾼의 몸과 겹치지 않게 돌려 놓는다 */
export function standSpots(arena: Arena, warden: Spot): Spot[] {
  const step = Math.PI * 2 / W.stand.count, tries = 8;
  let best: Spot[] = [], room = -1;
  for (let i = 0; i < tries; i++) {
    const spots = Array.from({ length: W.stand.count }, (_, n): Spot => {
      const a = step * (n + i / tries);
      return { x: arena.x + Math.cos(a) * arena.rx * W.stand.ring, y: arena.y + Math.sin(a) * arena.ry * W.stand.ring };
    });
    const nearest = Math.min(...spots.map(p => flat(p, warden)));
    if (nearest > room) { best = spots; room = nearest; }
  }
  return best;
}

/** 한 차례가 끝나 기둥 하나가 무너진다: 들이받히거나 시온을 숨겨 준 기둥, 없으면 시온에게서 가장 먼 기둥 */
export function standFall<P extends Spot>(hero: Spot, pillars: P[], hit?: P): P | undefined {
  const gone = hit ?? pillars.reduce<P | undefined>((far, p) => !far || flat(hero, p) > flat(hero, far) ? p : far, undefined);
  if (gone) pillars.splice(pillars.indexOf(gone), 1);
  return gone;
}

// ---------------------------------------------------------------- 기둥 공명선 & 파편 후려치기

/** 서 있는 기둥들을 외곽 순환 선분으로 잇는다 (2개면 1선, 3~4개면 다각형 변). */
export function tetherLines(pillars: readonly Spot[]): TetherLine[] {
  if (pillars.length < 2) return [];
  if (pillars.length === 2) return [{ from: pillars[0]!, to: pillars[1]! }];
  const cx = pillars.reduce((s, p) => s + p.x, 0) / pillars.length;
  const cy = pillars.reduce((s, p) => s + p.y, 0) / pillars.length;
  const ordered = [...pillars].sort((a, b) => Math.atan2((a.y - cy) / SQUASH, a.x - cx) - Math.atan2((b.y - cy) / SQUASH, b.x - cx));
  return ordered.map((from, i) => ({ from, to: ordered[(i + 1) % ordered.length]! }));
}

/** 바닥 원근을 반영한 선분까지의 최단 거리 */
export function offTether({ from, to }: TetherLine, at: Spot): number {
  const dx = to.x - from.x, dy = (to.y - from.y) / SQUASH, px = at.x - from.x, py = (at.y - from.y) / SQUASH;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - dx * t, py - dy * t);
}

/** 공명선에 닿은 가장 가까운 선분 (안전하면 undefined) */
export function tetherHit(lines: readonly TetherLine[], at: Spot): TetherLine | undefined {
  let hit: TetherLine | undefined;
  let best: number = W.tether.halfWidth;
  for (const line of lines) {
    const dist = offTether(line, at);
    if (dist <= best) { best = dist; hit = line; }
  }
  return hit;
}

/** 선분에서 바깥쪽(시온이 있는 쪽)으로 밀어내는 단위 벡터 */
export function asideTether({ from, to }: TetherLine, at: Spot): Spot {
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const side = (at.x - from.x) * -uy + (at.y - from.y) * ux < 0 ? -1 : 1;
  return { x: -uy * side, y: ux * side };
}

/** 파수꾼에게 가장 가까운 금 간 기둥 */
export function crackedPillarNear<P extends Pillar>(warden: Spot, pillars: readonly P[]): P | undefined {
  let best: P | undefined;
  for (const p of pillars) {
    if (!p.cracked) continue;
    if (!best || flat(warden, p) < flat(warden, best)) best = p;
  }
  return best;
}

/** 부서진 기둥에서 시온 쪽으로 퍼지는 돌파편 3발 (가운데가 정밀 패링 반사용 핵심 파편) */
export function shardDirections(from: Spot, hero: Spot): readonly { dx: number; dy: number; core: boolean }[] {
  const base = Math.atan2(hero.y - from.y, hero.x - from.x), spread = W.shatter.spreadDeg * Math.PI / 180;
  return [-1, 0, 1].map(offset => ({
    dx: Math.cos(base + offset * spread),
    dy: Math.sin(base + offset * spread),
    core: offset === 0,
  }));
}
