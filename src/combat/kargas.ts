/**
 * 10장 메인 1의 보스 「잿불 뿔짐승 · 카르가스」의 규칙 (docs/story-part2.md 제10장·보스 상세 설계).
 * 이 싸움이 묻는 것은 하나다: 물러설까, 파고들까.
 *  - 뿔의 불(HornFire): 시온이 멀리 있으면 한 칸씩 커지고, 네 칸이 다 차면 다음 기술의 모양이 바뀐다(불 먹은 기술).
 *    불고리는 품 안부터 터지고, 돌진은 지나간 길에 불을 남기고, 난무는 마지막에 막을 수 없는 땅 가르기를 친다.
 *    붙어서 제대로 받아 내면 한 칸씩 꺼지고, 다 꺼지면 뿔이 식어 쓰러진다.
 *  - 불고리: 멀리 있는 땅이 모두 터진다. 품 안만 안전하다. 2페이즈에는 뒤이어 품 안이 터진다.
 *  - 엇박 난무: 탁, 탁, 쉬고, 쾅. 정밀 패링 한 번에 불이 한 칸씩 꺼진다.
 *  - 튕기는 돌진: 결계에 부딪혀 꺾인다. 차지 패링 한 번이면 멈춘다.
 *  - 불벽과 불바위: 싸움터를 불벽으로 가르고 너머에서 바위를 던진다. 되돌리면 뿔로 다시 쳐 보낸다. 칠 때마다 불이 한 칸
 *    꺼지고 바위는 빨라진다. 끝까지 받아치면 벽이 뚫리고 오래 쓰러진다.
 *  - 불타는 가장자리(2페이즈 내내): 결계 가장자리에 불이 붙어 싸움터가 좁아진다. 뿔이 식어 있는 동안에는 함께 꺼진다.
 *  - 뿔 맞대기(체력 25%, 한 번): 맞붙어 네 번 밀어붙인다. 네 번 다 막으면 뿔 하나가 부러진다.
 * Phaser를 쓰지 않는다 (tools/kargas.test.mjs).
 */
import { insideArena, type Arena } from './bossArena.ts';

export interface Spot { x: number; y: number }

/** 바닥 원근: 세로는 가로보다 짧게 보인다 */
export const SQUASH = 0.6;

export const KARGAS = {
  name: '잿불 뿔짐승 카르가스',
  level: 28,
  firstSkillMs: 900,
  restMs: [480, 340],
  /** 쓰러져 있는 동안 받는 피해 */
  openDamageTaken: 1.25,
  horn: {
    cells: 4, start: 3,
    /** 이보다 멀리 있으면 뿔의 불이 커진다 (바닥에 편 거리) */
    farAt: 330, growMs: 2600,
    /** 네 칸이 다 찬 채로 기술을 쓰고 나서 남는 칸 */
    afterFury: 2,
    /** 다 꺼져 쓰러져 있는 시간과, 일어날 때 되살아나는 칸 */
    coldMs: 4200, rekindle: 3,
    /** 뿔 하나가 부러진 뒤 붙는 가장 많은 칸 */
    brokenCells: 2,
  },
  ring: { castMs: 420, telegraphMs: [1300, 1080], recoverMs: 900, inner: { rx: 175, ry: 105 }, damageScale: 1.6, push: 1.2,
    /** 역파동: 품 안이 뒤이어 터진다 */
    echoMs: 850, echo: { rx: 225, ry: 135 }, echoScale: 1.3 },
  flurry: {
    range: 250, strikeMs: 140, reach: 145, rx: 96, ry: 66, recoverMs: 850,
    /** 타마다의 예비 동작·피해·내딛는 거리. 탁-탁-쉬고-쾅 리듬을 유지하며 패링 여유(+150ms)를 확보한다. */
    blows: [
      [{ windupMs: 790, scale: 0.8, lunge: 135 }, { windupMs: 640, scale: 0.8, lunge: 120 }, { windupMs: 1110, scale: 1.4, lunge: 165 }],
      [{ windupMs: 750, scale: 0.8, lunge: 135 }, { windupMs: 630, scale: 0.8, lunge: 120 }, { windupMs: 630, scale: 0.8, lunge: 120 }, { windupMs: 1130, scale: 1.45, lunge: 175 }],
    ],
    /** 2페이즈 사냥꾼 분기 기준 거리: 가까우면 뿔 치받기(차지 패링), 멀면 도약 화염 찍기(보라 회피) */
    branchClose: 240,
    gore: { windupMs: 1120, scale: 1.55, lunge: 155, douse: 2, stoppedMs: 1800 },
    leap: { windupMs: 780, maxJump: 320, rx: 165, ry: 100, damageScale: 1.5, push: 1.35 },
  },
  charge: { windupMs: [1100, 950], lockMs: 260, speed: 960, legMs: 1700, bounces: [2, 3], turnMs: 510, turnLockMs: 180, rx: 96, ry: 64, reach: 70, damageScale: 1.45, recoverMs: 1050,
    /** 꺾일 때 시온 쪽으로 트는 최대 각도 (안쪽 안전각만 지키면서 시온을 직접 겨눈다) */
    homeDeg: 145, edge: 0.9,
    /** 정밀 패링에 돌진이 막혔을 때 바로 기절하지 않고 그 자리에서 날리는 패링 가능 후속 반격 1타 */
    followup: { windupMs: 650, strikeMs: 140, lunge: 85, reach: 155, rx: 100, ry: 68, scale: 1.35 },
    /** 후속 반격을 패링하지 않고 회피했을 때 3갈래로 흩뿌려지는 불똥 */
    followupEmbers: { count: 3, spreadDeg: 36, speed: 340, range: 520, rx: 30, ry: 22, damageScale: 0.65 },
    /** 차지 패링 또는 후속타 정밀 패링에 막히면 꺼지는 칸과 휘청이는 시간 */
    douse: 2, stoppedMs: 1700,
    /** 2페이즈 마지막 반사 급제동 페인트 돌진 */
    feintMs: 630, feintLockMs: 170, feintSpeedMult: 1.24, feintDouse: 3, feintStoppedMs: 2300 },
  /** 체력 60%·30% '잿불 폭풍': 중앙 도약 뒤 교대 화염 고리 + 반사 가능 불바위 3파 (2발 반사 적중 시 폭풍 붕괴) */
  storm: { at: [0.6, 0.3], leapMs: 460, waves: 3, waveMs: 1120, rockSpeed: 520, needReflects: 2, openMs: 3600, recoverMs: 1200 },
  /** 2페이즈 잿불 흡수: 불씨 3개를 흩뿌려 빨아들인다. 2개 이상 베거나 패링해 쳐내면 흡수가 역류한다 */
  siphon: { castMs: 560, waitMs: 650, holdMs: 3600, recoverMs: 650, count: 3, radius: 400, speed: 175, bodyHit: 72, cutRadius: 135,
    rx: 46, ry: 34, damageScale: 0.75, needCuts: 2, backfireMs: 3000 },
  wall: { castMs: 700, backOff: 240, away: 190, lastMs: 6000, recoverMs: 700, room: 300, gap: 34, reach: 0.94,
    throwMs: 1500, windupMs: 770, count: [1, 2], spreadDeg: 17, tickMs: 420, tickScale: 0.2,
    rock: { speed: 540, range: 1350, rx: 48, ry: 36, damageScale: 1.25 },
    /** 되돌아온 바위를 뿔로 쳐 내는 예비 동작, 칠 때마다 빨라지는 몫, 되돌아오기를 기다리는 시간 */
    volley: { swatMs: 170, faster: 0.2, waitMs: 1300 },
    /** 끝내 바위에 맞아 쓰러져 있는 시간과, 주고받은 만큼 길어지는 몫 */
    openMs: 4200, perVolleyMs: 500 },
  /** 불 먹은 난무의 마지막 한 방: 뿔이 땅에 박혀 한동안 빠지지 않는다 */
  fissure: { length: 640, halfWidth: 62, damageScale: 1.45, push: 1.2, stuckMs: 1700, burnMs: 1700 },
  /** 불 먹은 돌진이 지나간 길 */
  trail: { halfWidth: 40, lastMs: 4500, tickMs: 420, tickScale: 0.2 },
  edge: { from: 0.8, tickMs: 450, tickScale: 0.22 },
  clash: { at: 0.25, lowerMs: 900, walkSpeed: 190, chargeAfterMs: 3500, contact: 165, shoveMs: [1100, 930, 810, 1150], strikeMs: 130, lunge: 80,
    reach: 95, rx: 90, ry: 60, damageScale: 1.1, push: 2.7, recoverMs: 800, brokenMs: 6200 },
  /** 기술 사이의 걸음: 서두르지 않고 똑바로 걸어온다 */
  walkStop: 175,
} as const;
const K = KARGAS;

export type KargasSkill = 'ring' | 'flurry' | 'charge' | 'wall' | 'clash' | 'siphon' | 'storm';
export type FlurryEnd = 'normal' | 'cleave' | 'gore' | 'leap';

/** 바닥에 편 거리 */
export const flat = (a: Spot, b: Spot): number => Math.hypot(b.x - a.x, (b.y - a.y) / SQUASH);

// ---------------------------------------------------------------- 뿔의 불

export class HornFire {
  cells: number = K.horn.start;
  /** 뿔 하나가 부러졌는지 */
  broken = false;
  private heatMs = 0;

  get cap(): number { return this.broken ? K.horn.brokenCells : K.horn.cells; }
  get out(): boolean { return this.cells === 0; }
  /** 네 칸이 다 찼다: 다음 기술이 세다 (뿔이 부러진 뒤로는 다 차지 않는다) */
  get full(): boolean { return this.cells >= K.horn.cells; }

  /** 시온이 멀리 있는 동안 커진다. 한 칸 커졌으면 true */
  stoke(ms: number, distance: number): boolean {
    if (distance < K.horn.farAt || this.cells >= this.cap) { this.heatMs = 0; return false; }
    this.heatMs += ms;
    if (this.heatMs < K.horn.growMs) return false;
    this.heatMs = 0;
    this.cells++;
    return true;
  }

  /** 제대로 받아 냈다: 꺼진다. 이번에 다 꺼졌으면 true */
  douse(cells = 1): boolean {
    if (this.out) return false;
    this.cells = Math.max(0, this.cells - cells);
    this.heatMs = 0;
    return this.out;
  }

  /** 세진 기술을 쓰고 나면 불이 사그라든다 */
  spend(): void { this.cells = Math.min(this.cells, K.horn.afterFury); }
  /** 숨을 고르고 다시 붙는다 */
  rekindle(): void { this.cells = Math.min(this.cap, K.horn.rekindle); this.heatMs = 0; }
  /** 뿔 맞대기: 있는 불을 다 태운다 */
  blaze(): void { this.cells = K.horn.cells; this.heatMs = 0; }
  /** 잿불 흡수로 불씨를 먹었다: 한 칸씩 커진다 (부러진 뿔 상한을 넘지 않는다) */
  feed(cells = 1): boolean {
    if (this.cells >= this.cap) return false;
    this.cells = Math.min(this.cap, this.cells + cells);
    this.heatMs = 0;
    return true;
  }
  breakHorn(): void { this.broken = true; this.cells = 0; }
}

// ---------------------------------------------------------------- 기술 고르기

export interface KargasSituation {
  readonly now: number;
  readonly readyAt: number;
  readonly distance: number;
  readonly phase: 1 | 2;
  /** 이 페이즈에 들어 쓴 기술의 수 */
  readonly used: number;
  readonly hpRatio: number;
  readonly clashed: boolean;
  /** 시온의 뒤로 불벽을 세울 만한 땅이 남는지 */
  readonly wallRoom: boolean;
}

const ORDER: readonly (readonly KargasSkill[])[] = [
  ['flurry', 'ring', 'charge', 'flurry', 'wall'],
  ['ring', 'flurry', 'charge', 'siphon', 'wall', 'flurry'],
];

/** 다음 기술. 쉬는 중이면 undefined */
export function nextKargasSkill({ now, readyAt, distance, phase, used, hpRatio, clashed, wallRoom }: KargasSituation): KargasSkill | undefined {
  if (now < readyAt) return undefined;
  if (!clashed && hpRatio <= K.clash.at) return 'clash';
  const order = ORDER[phase - 1]!, planned = order[used % order.length]!;
  if (planned === 'wall' && !wallRoom) return 'ring';
  // 뿔이 닿지 않는 곳으로 물러나 있으면 달려든다: 도망치는 것부터 쫓는 짐승이다.
  if (planned === 'flurry' && distance > K.flurry.range) return 'charge';
  return planned;
}

// ---------------------------------------------------------------- 불고리

const insideEllipse = (at: Spot, center: Spot, { rx, ry }: { rx: number; ry: number }): boolean =>
  ((at.x - center.x) / rx) ** 2 + ((at.y - center.y) / ry) ** 2 <= 1;

/** 바깥이 터질 때 맞는지 (품 안은 안전하다) */
export const ringHits = (body: Spot, hero: Spot): boolean => !insideEllipse(hero, body, K.ring.inner);
/** 뒤이어 품 안이 터질 때 맞는지 */
export const echoHits = (body: Spot, hero: Spot): boolean => insideEllipse(hero, body, K.ring.echo);

/** 터지는 차례. 불을 먹으면 거꾸로 품 안부터 터진다 */
export function ringOrder(phase: 1 | 2, fury: boolean): readonly ('outer' | 'inner')[] {
  if (fury) return ['inner', 'outer'];
  return phase === 2 ? ['outer', 'inner'] : ['outer'];
}

// ---------------------------------------------------------------- 바닥에 남는 불

/** 타는 길: until이 지나면 꺼진다 */
export interface FireTrail { from: Spot; to: Spot; until: number; fissure?: true }

/** 길의 가운데 줄에서 떨어진 거리 (바닥에 편 거리) */
export function offTrail({ from, to }: Pick<FireTrail, 'from' | 'to'>, at: Spot): number {
  const dx = to.x - from.x, dy = (to.y - from.y) / SQUASH, px = at.x - from.x, py = (at.y - from.y) / SQUASH;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - dx * t, py - dy * t);
}

/** 땅 가르기가 뻗는 줄: 겨눈 쪽으로 곧장, 결계 끝에서 멈춘다 */
export function fissureLine(body: Spot, aim: Spot, arena: Arena): { from: Spot; to: Spot } {
  const n = unit({ x: aim.x, y: aim.y / SQUASH }), to = { x: body.x, y: body.y };
  for (let far = 0; far < K.fissure.length && insideArena(arena, to.x, to.y, 0.98); far += 20) {
    to.x += n.x * 20;
    to.y += n.y * 20 * SQUASH;
  }
  return { from: { x: body.x, y: body.y }, to };
}

/** 줄에서 가까운 옆으로 밀어낼 방향 */
export function asideOf({ from, to }: Pick<FireTrail, 'from' | 'to'>, at: Spot): Spot {
  const d = unit({ x: to.x - from.x, y: to.y - from.y }), side = (at.x - from.x) * -d.y + (at.y - from.y) * d.x < 0 ? -1 : 1;
  return { x: -d.y * side, y: d.x * side };
}

// ---------------------------------------------------------------- 튕기는 돌진

/** 결계에 부딪혀 꺾인 방향: 시온 쪽으로 직접 겨누되, 테두리를 스치지 않게 늘 결계 안쪽을 본다. */
export function bounceDir(at: Spot, dir: Spot, arena: Arena, hero: Spot): Spot {
  const n = unit({ x: (at.x - arena.x) / arena.rx ** 2, y: (at.y - arena.y) / arena.ry ** 2 });
  const into = dir.x * n.x + dir.y * n.y;
  const mirrored = into > 0 ? { x: dir.x - 2 * into * n.x, y: dir.y - 2 * into * n.y } : { ...dir };
  const hdx = hero.x - at.x, hdy = hero.y - at.y;
  const hasHero = Math.hypot(hdx, hdy) > 12;
  const wanted = hasHero ? Math.atan2(hdy, hdx) : Math.atan2(mirrored.y, mirrored.x);
  const from = Math.atan2(mirrored.y, mirrored.x), most = K.charge.homeDeg * Math.PI / 180;
  const turn = Math.max(-most, Math.min(most, wrap(wanted - from)));
  const next = { x: Math.cos(from + turn), y: Math.sin(from + turn) };
  // 테두리를 스치듯 튀면 다시 바로 부딪힌다: 안쪽으로 더 튼다.
  const out = next.x * n.x + next.y * n.y;
  return out > -0.25 ? unit({ x: next.x - (out + 0.45) * n.x, y: next.y - (out + 0.45) * n.y }) : next;
}

/** 이 자리에서 이 방향으로는 더 달릴 수 없는지 (결계 가장자리에서 바깥을 본다) */
export function hitsEdge(at: Spot, dir: Spot, arena: Arena): boolean {
  return !insideArena(arena, at.x, at.y, K.charge.edge)
    && (at.x - arena.x) / arena.rx ** 2 * dir.x + (at.y - arena.y) / arena.ry ** 2 * dir.y > 0;
}

// ---------------------------------------------------------------- 불벽

/** 싸움터를 가르는 불벽: 지나는 점과, 카르가스 쪽에서 시온 쪽을 보는 방향(바닥에 편 단위 벡터) */
export interface FireWall extends Spot { nx: number; ny: number }

export function wallBetween(body: Spot, hero: Spot): FireWall {
  const n = unit({ x: hero.x - body.x, y: (hero.y - body.y) / SQUASH });
  return { x: body.x + n.x * K.wall.away, y: body.y + n.y * K.wall.away * SQUASH, nx: n.x, ny: n.y };
}

/** 벽에서 시온 쪽으로 떨어진 거리 (바닥에 편 거리, 너머면 음수) */
export const beyondWall = (wall: FireWall, at: Spot): number => (at.x - wall.x) * wall.nx + (at.y - wall.y) / SQUASH * wall.ny;

/** 벽에 닿았으면 물러날 자리. 닿지 않았으면 undefined */
export function heldByWall(wall: FireWall, at: Spot): Spot | undefined {
  const past = K.wall.gap - beyondWall(wall, at);
  return past <= 0 ? undefined : { x: at.x + wall.nx * past, y: at.y + wall.ny * past * SQUASH };
}

/** 벽이 결계 안에서 뻗은 두 끝 */
export function wallEnds(wall: FireWall, arena: Arena): [Spot, Spot] {
  const along = { x: -wall.ny, y: wall.nx * SQUASH };
  const end = (sign: 1 | -1): Spot => {
    let reach = 0;
    while (reach < 1600 && insideArena(arena, wall.x + along.x * sign * (reach + 20), wall.y + along.y * sign * (reach + 20), K.wall.reach)) reach += 20;
    return { x: wall.x + along.x * sign * reach, y: wall.y + along.y * sign * reach };
  };
  return [end(-1), end(1)];
}

/** 벽을 세우고도 시온이 움직일 땅이 남는지 */
export function hasWallRoom(body: Spot, hero: Spot, arena: Arena): boolean {
  const wall = wallBetween(body, hero);
  return insideArena(arena, wall.x + wall.nx * K.wall.room, wall.y + wall.ny * K.wall.room * SQUASH);
}

/** 바위를 던지는 방향들: 시온 쪽 하나, 2페이즈에는 양옆으로 둘 */
export function rockDirections(from: Spot, hero: Spot, phase: 1 | 2): Spot[] {
  const base = Math.atan2(hero.y - from.y, hero.x - from.x), count = K.wall.count[phase - 1]!, spread = K.wall.spreadDeg * Math.PI / 180;
  // 둘을 던질 때 하나는 곧장 온다: 받아 낼 바위가 늘 하나는 있다.
  return Array.from({ length: count }, (_, i) => ({ x: Math.cos(base + spread * i), y: Math.sin(base + spread * i) }));
}

/** 뿔로 쳐 보낸 바위의 빠르기: 주고받을수록 빨라진다 */
export const volleySpeed = (volleys: number): number => K.wall.rock.speed * (1 + K.wall.volley.faster * volleys);
/** 끝까지 받아쳤을 때 쓰러져 있는 시간 */
export const volleyOpenMs = (volleys: number): number => K.wall.openMs + K.wall.perVolleyMs * volleys;

// ---------------------------------------------------------------- 불타는 가장자리

export const onBurningEdge = (arena: Arena, at: Spot): boolean => !insideArena(arena, at.x, at.y, K.edge.from);

// ---------------------------------------------------------------- 사냥꾼 분기 & 잿불 흡수

/** 난무 마지막 타의 분기: 불이 가득하면 땅 가르기, 2페이즈 보통 난무는 시온 거리 따라 치받기(빨강) vs 도약 찍기(보라) */
export function flurryBranch(phase: 1 | 2, fury: boolean, fullFire: boolean, distance: number): FlurryEnd {
  if (fury && fullFire) return 'cleave';
  if (phase === 2) return distance <= K.flurry.branchClose ? 'gore' : 'leap';
  return 'normal';
}

/** 도약 화염 찍기의 착지 범위 안인지 */
export const insideLeap = (center: Spot, at: Spot): boolean => insideEllipse(at, center, K.flurry.leap);

/** 잿불 흡수 불씨 3개의 착지 자리: 시온 쪽 반원에 부채꼴로 흩어 결계 안에 놓는다 */
export function siphonSpots(body: Spot, hero: Spot, arena: Arena): Spot[] {
  const base = Math.atan2((hero.y - body.y) / SQUASH, hero.x - body.x);
  const spread = 75 * Math.PI / 180, r = K.siphon.radius;
  return [-1, 0, 1].map(offset => {
    const a = base + offset * spread;
    const raw = { x: body.x + Math.cos(a) * r, y: body.y + Math.sin(a) * r * SQUASH };
    const nx = (raw.x - arena.x) / arena.rx, ny = (raw.y - arena.y) / arena.ry, len = Math.hypot(nx, ny);
    if (len <= 0.78) return raw;
    const s = 0.78 / len;
    return { x: arena.x + nx * s * arena.rx, y: arena.y + ny * s * arena.ry };
  });
}

function unit({ x, y }: Spot): Spot {
  const length = Math.hypot(x, y);
  return length < 1e-9 ? { x: 1, y: 0 } : { x: x / length, y: y / length };
}
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
