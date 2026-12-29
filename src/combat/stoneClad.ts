/**
 * 13장 메인 3의 보스 「돌을 껴입는 자」의 규칙 (docs/story-part3.md 제13장). 바르덴 계열의 상급 권속.
 * 이 싸움이 묻는 것은 하나다: 박자를 따라올 수 있는가.
 *  - 기술 하나는 타(Beat) 몇 개를 정해진 박자로 잇는 악절(PHRASES)이다. 악절이 끝나면 숨을 고르는 틈이 난다.
 *  - 걸어오지 않는다. 땅속으로 파고들었다가 다음 타를 치기 좋은 자리에서 솟는다.
 *  - 금빛 타(스쳐 베기, 올려 찢기, 돌조각)는 받아친다. 악절의 칼타를 모두 정밀 패링하면 휘청인다.
 *    보랏빛 타(내리꽂기, 돌창, 쫓는 돌기둥, 떨어지는 돌)는 막을 수 없지만 걸어서도 벗어난다. 빨간 타(꼬리)는 차지 패링이나 회피.
 *  - 앞발·등·꼬리에 입은 돌은 칼과 패링에 벗겨진다. 다 벗겨지면 크게 무너지고, 그 뒤로는 맨몸이라 더 빨라진다.
 *  - 체력이 돌꽃(storm)의 문턱을 넘을 때마다 한가운데서 큰 돌을 걸치고 돌조각을 고리로 뿜는다.
 *    결이 빛나는 쪽을 파쇄 일격으로 치면 그 자리에서 끊기고 오래 무너진다. 끝까지 버티면 돌을 새로 껴입고 지친다.
 * 기술은 한 번에 하나. Phaser를 쓰지 않는다 (tools/stone-clad.test.mjs).
 */
import { insideArena, type Arena } from './bossArena.ts';

export type StonePart = 'paw' | 'back' | 'tail';
export type CladSkill = 'slash' | 'dive' | 'shards' | 'spikes' | 'chase' | 'storm';
export type BeatKind = 'dash' | 'upper' | 'tail' | 'dive' | 'throw' | 'spikes' | 'pillar' | 'wave';
/** 타 하나: 무엇을, 얼마나 겨누었다가 */
export interface Beat { readonly kind: BeatKind; readonly windupMs: number }
export interface Spot { x: number; y: number }

export const STONE_PARTS: readonly StonePart[] = ['paw', 'back', 'tail'];

/** 바닥 원근: 세로는 가로보다 짧게 보인다 */
const SQUASH = 0.6;

export const STONE_CLAD = {
  name: '돌을 껴입는 자',
  level: 31,
  firstSkillMs: 900,
  /** 악절이 끝난 뒤 숨을 고르는 틈(반격할 때)과, 그 뒤 다음 악절까지 */
  recoverMs: [860, 720],
  restMs: [340, 260],
  walkStop: 190,
  /** 맨몸이 되면 겨누는 시간이 이만큼으로 줄되 minWindupMs보다 짧아지지는 않는다 */
  bareHaste: 0.88,
  minWindupMs: 330,
  /** 몸이 보는 쪽에서 옆으로 벌어진 각도: front 안이면 앞, rear 밖이면 뒤 (도) */
  sides: { front: 58, rear: 122 },
  /** 받는 피해 배율: 돌이 있는 쪽, 벗겨진 쪽, 큰 돌을 걸친 동안, 무너진 동안 */
  damageTaken: { stone: 0.65, bare: 1, mantle: 0.3, open: 1.35 },
  /** 돌 하나의 단단함과 깎는 양 */
  plate: { hp: 5, blade: 1, pierce: 2, parry: 2 },
  /** 땅속으로 파고들어 옮겨 가기. 이만큼 가까우면 그냥 그 자리에서 친다 */
  burrow: { sinkMs: 190, runMs: 270, riseMs: 170, skipWithin: 120, stalkSpeed: 230 },
  dash: { stand: 340, distance: 580, strikeMs: 240, reach: 40, rx: 88, ry: 58, damageScale: 0.64, lockMs: 130 },
  upper: { stand: 170, strikeMs: 210, closeSpeed: 560, stopAt: 118, lunge: 60, reach: 95, rx: 104, ry: 70, damageScale: 0.7, rocks: [3, 5] },
  tail: { stand: 170, strikeMs: 240, closeSpeed: 480, stopAt: 130, rx: 215, ry: 130, damageScale: 1, push: 1.4 },
  /** 내리꽂기: 뛰어올라(leapMs) 그림자가 쫓다가, 마지막 lockMs 동안 자리가 굳는다 */
  dive: { leapMs: 230, lockMs: 440, fallMs: 130, strikeMs: 160, followSpeed: 255, rx: 126, ry: 74, damageScale: 0.88, push: 1.3 },
  /** 돌조각: 던질 때마다 새로 겨눈다. returns개를 받아쳐 맞히면 휘청인다 */
  shard: { stand: 430, strikeMs: 60, speed: 640, range: 1000, rx: 40, ry: 32, damageScale: 0.4, returns: 2 },
  /** 엇갈린 돌창: 싸움터를 띠로 나누어 하나 건너 하나씩 솟는다. 시온이 선 띠부터 솟고, 다음에는 비었던 띠가 솟는다 */
  spikes: { bandX: 132, bandY: 96, strikeMs: 240, damageScale: 0.6, push: 0.9 },
  /** 쫓는 돌기둥(솟는 돌)과 올려 찢기가 흩뿌린 돌(떨어지는 돌) */
  rock: { telegraphMs: 580, gapMs: 60, rx: 84, ry: 50, damageScale: 0.5, push: 0.9, scatter: [150, 270] },
  storm: { at: [0.75, 0.5, 0.25], shards: [10, 12], speed: 300, from: 70, strikeMs: 40, damageScale: 0.36, range: 780 },
  mantle: { hp: 16, reflect: 3, shatter: 4 },
  openMs: { bare: 3400, shatter: 5200, worn: 3800, tail: 2000, parried: 1500, stopped: 1200, returned: 1500, spent: 1300 },
} as const;

const beat = (kind: BeatKind, windupMs: number): Beat => ({ kind, windupMs });
const same = (kind: BeatKind, ...windups: number[]): Beat[] => windups.map(ms => beat(kind, ms));

/** 악절: 페이즈마다 고를 수 있는 박자표들. 패링 타(+150ms)·차지 패링 타(+300ms) 여유를 반영한다 */
export const PHRASES: Readonly<Record<CladSkill, readonly [readonly (readonly Beat[])[], readonly (readonly Beat[])[]]>> = {
  slash: [
    [[beat('dash', 750), beat('upper', 610)]],
    [
      [beat('dash', 690), beat('dash', 570), beat('upper', 630)],
      [beat('dash', 690), beat('upper', 570), beat('tail', 1060)],
    ],
  ],
  dive: [
    [[beat('dive', 1180), beat('dash', 670)]],
    [[beat('dive', 1080), beat('dive', 940), beat('dash', 630)]],
  ],
  shards: [
    [same('throw', 630, 450, 450)],
    [[...same('throw', 590, 420, 420), beat('dash', 710)]],
  ],
  spikes: [
    [same('spikes', 900, 720)],
    [same('spikes', 820, 640, 640)],
  ],
  // 1페이즈에는 쓰지 않는다 (CLAD_DECKS)
  chase: [
    [[...same('pillar', 420, 340, 340), beat('upper', 670)]],
    [[...same('pillar', 420, 320, 320, 320, 320), beat('upper', 650)]],
  ],
  storm: [
    [[beat('wave', 960), ...same('wave', 780, 780, 780, 780)]],
    [[beat('wave', 900), ...same('wave', 740, 740, 740, 740, 740)]],
  ],
};

/** 페이즈마다 섞어 쓰는 기술. 한 벌을 다 쓰면 다시 섞는다 */
export const CLAD_DECKS: readonly [readonly CladSkill[], readonly CladSkill[]] = [
  ['slash', 'dive', 'shards', 'spikes'],
  ['slash', 'dive', 'shards', 'spikes', 'chase'],
];

/** 몸으로 치는 타: 정밀 패링을 세고, 받아 내면 돌이 갈라진다 */
export const isBodyBlow = (kind: BeatKind): boolean => kind === 'dash' || kind === 'upper' || kind === 'tail';
/** 땅속에 숨은 채로 하는 타 */
export const isBuried = (kind: BeatKind): boolean => kind === 'spikes' || kind === 'pillar';

/** 겨누는 시간: 돌을 다 벗은 맨몸이면 짧아진다. 뛰어올랐다 내리꽂는 시간과 돌꽃의 박자는 그대로다 */
export function windupOf({ kind, windupMs }: Beat, bare: boolean): number {
  if (!bare || !(isBodyBlow(kind) || kind === 'throw')) return windupMs;
  return Math.min(windupMs, Math.max(STONE_CLAD.minWindupMs, windupMs * STONE_CLAD.bareHaste));
}

/** 스쳐 베기가 때의 몫 t(0~1)까지 나아간 거리의 몫. 튀어 나가며 느려진다 */
export const dashShare = (t: number): number => 1 - (1 - t) ** 2;

/** 스쳐 베기가 뛰쳐나간 뒤 distance만큼 떨어진 상대에게 닿기까지의 시간 */
export function dashContactMs(distance: number): number {
  const { reach, rx, distance: run, strikeMs } = STONE_CLAD.dash;
  const share = Math.max(0, Math.min(1, (distance - reach - rx) / run));
  return strikeMs * (1 - Math.sqrt(1 - share));
}

/** 다음 기술을 뽑는다. 남은 패(deck)를 고치며, 비면 새로 섞되 방금 쓴 기술(last)이 곧바로 또 나오지 않게 한다 */
export function drawCladSkill(deck: CladSkill[], pool: readonly CladSkill[], last: CladSkill | undefined, roll: () => number): CladSkill {
  if (!deck.length) {
    deck.push(...pool);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(roll() * (i + 1)));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    if (deck.length > 1 && deck[deck.length - 1] === last) deck.unshift(deck.pop()!);
  }
  return deck.pop()!;
}

/** 체력 비율이 넘어선 돌꽃의 문턱 수 */
export const stormsDue = (hpRatio: number): number => STONE_CLAD.storm.at.filter(at => hpRatio <= at).length;

const DEGREES = 180 / Math.PI;

/** (dx, dy)가 몸이 보는 방향 aim에서 어느 쪽인지. 앞은 앞발, 옆은 등, 뒤는 꼬리 */
export function sideOf(aim: Spot, dx: number, dy: number): StonePart {
  const ay = aim.y / SQUASH, y = dy / SQUASH;
  const length = Math.hypot(aim.x, ay) * Math.hypot(dx, y);
  if (!length) return 'paw';
  const angle = Math.acos(Math.max(-1, Math.min(1, (aim.x * dx + ay * y) / length))) * DEGREES;
  return angle <= STONE_CLAD.sides.front ? 'paw' : angle >= STONE_CLAD.sides.rear ? 'tail' : 'back';
}

/** 껴입은 돌: 세 곳의 작은 돌과, 돌꽃 때 통째로 걸치는 큰 돌 */
export class StoneArmor {
  private readonly plates: Record<StonePart, number> = { paw: STONE_CLAD.plate.hp, back: STONE_CLAD.plate.hp, tail: STONE_CLAD.plate.hp };
  private shell = 0;
  /** 큰 돌에서 결이 드러난 쪽 */
  grain?: StonePart;

  get mantled(): boolean { return this.shell > 0; }
  get mantleLeft(): number { return this.shell / STONE_CLAD.mantle.hp; }
  has(part: StonePart): boolean { return this.plates[part] > 0; }
  /** 남은 단단함의 비율 (0이면 벗겨졌다) */
  left(part: StonePart): number { return this.plates[part] / STONE_CLAD.plate.hp; }
  get missing(): StonePart[] { return STONE_PARTS.filter(part => !this.has(part)); }
  get bare(): boolean { return !this.mantled && this.missing.length === STONE_PARTS.length; }

  scale(side: StonePart): number {
    const { damageTaken } = STONE_CLAD;
    if (this.mantled) return damageTaken.mantle;
    return this.has(side) ? damageTaken.stone : damageTaken.bare;
  }

  /** 친 쪽의 돌. 그쪽이 이미 맨몸이면 남은 돌 가운데 하나가 대신 갈라진다 */
  worn(side: StonePart): StonePart | undefined {
    return this.has(side) ? side : STONE_PARTS.find(part => this.has(part));
  }

  /** side 쪽을 amount만큼 깎는다. 돌이 막 벗겨졌으면 그 이름 */
  chip(side: StonePart, amount: number): StonePart | 'mantle' | undefined {
    if (this.mantled) {
      this.shell = Math.max(0, this.shell - amount);
      if (this.mantled) return undefined;
      this.grain = undefined;
      return 'mantle';
    }
    const part = this.worn(side);
    if (!part) return undefined;
    this.plates[part] = Math.max(0, this.plates[part] - amount);
    return this.has(part) ? undefined : part;
  }

  /** 파쇄 일격: 돌 하나를 한 번에 깬다. 큰 돌은 결이 드러난 쪽에서 쳐야 통째로 벗겨지고, 아니면 칼 몇 번만큼만 갈라진다 */
  shatter(side: StonePart): StonePart | 'mantle' | undefined {
    if (!this.mantled) return this.chip(side, STONE_CLAD.plate.hp);
    return this.chip(side, this.grain === side ? STONE_CLAD.mantle.hp : STONE_CLAD.mantle.shatter);
  }

  /** 큰 돌을 통째로 걸친다. 작은 돌은 떨어져 나간다 */
  putMantle(): void {
    for (const part of STONE_PARTS) this.plates[part] = 0;
    this.shell = STONE_CLAD.mantle.hp;
  }

  /** 돌꽃을 끝까지 마쳤다: 큰 돌을 털어 내고 작은 돌 셋을 새로 입는다 */
  redress(): void {
    this.shell = 0;
    this.grain = undefined;
    for (const part of STONE_PARTS) this.plates[part] = STONE_CLAD.plate.hp;
  }
}

/** 두 자리의 바닥 거리 */
export const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, (a.y - b.y) / SQUASH);

const insideOval = (center: Spot, at: Spot, rx: number, ry: number) => ((at.x - center.x) / rx) ** 2 + ((at.y - center.y) / ry) ** 2 <= 1;
export const underDive = (center: Spot, at: Spot): boolean => insideOval(center, at, STONE_CLAD.dive.rx, STONE_CLAD.dive.ry);
export const underRock = (center: Spot, at: Spot): boolean => insideOval(center, at, STONE_CLAD.rock.rx, STONE_CLAD.rock.ry);

/** 결계 안으로 당긴 자리 */
export function heldInArena(arena: Arena, at: Spot, within = 0.9): Spot {
  const nx = (at.x - arena.x) / arena.rx, ny = (at.y - arena.y) / arena.ry, r = Math.hypot(nx, ny);
  return r <= within ? { x: at.x, y: at.y } : { x: arena.x + (nx / r) * within * arena.rx, y: arena.y + (ny / r) * within * arena.ry };
}

/** 타를 치기 좋은 자리: 상대의 왼쪽이나 오른쪽으로 stand만큼. 한쪽이 결계 밖이면 넓은 쪽, 둘 다 되면 roll로 고른다 */
export function standBeside(foe: Spot, stand: number, arena: Arena | undefined, roll: number): Spot {
  const side = (sign: number): Spot => ({ x: foe.x + sign * stand, y: foe.y });
  if (!arena) return side(roll < 0.5 ? -1 : 1);
  const open = (at: Spot) => insideArena(arena, at.x, at.y, 0.9), left = open(side(-1)), right = open(side(1));
  const sign = left === right ? (left ? (roll < 0.5 ? -1 : 1) : (foe.x > arena.x ? -1 : 1)) : left ? -1 : 1;
  return heldInArena(arena, side(sign));
}

/** 올려 찢기가 흩뿌린 돌이 떨어질 자리: 상대 둘레에 고르게, 첫 돌은 상대가 선 자리 */
export function scatterRocks(at: Spot, phase: 1 | 2, arena: Arena | undefined, roll: () => number): Spot[] {
  const total = STONE_CLAD.upper.rocks[phase - 1]!, [near, far] = STONE_CLAD.rock.scatter, turn = roll() * Math.PI * 2;
  const spots: Spot[] = [{ x: at.x, y: at.y }];
  for (let i = 1; i < total; i++) {
    const angle = turn + (Math.PI * 2 * (i - 1)) / (total - 1), away = near + (far - near) * roll();
    spots.push({ x: at.x + Math.cos(angle) * away, y: at.y + Math.sin(angle) * away * SQUASH });
  }
  return arena ? spots.filter(p => insideArena(arena, p.x, p.y, 0.95)) : spots;
}

/** 돌창이 솟는 띠: 축(x면 세로줄, y면 가로줄)을 따라 폭 width의 띠를 세워, 번호의 홀짝이 parity인 띠가 솟는다 */
export interface SpikeRows { readonly axis: 'x' | 'y'; readonly from: number; readonly width: number; readonly parity: 0 | 1 }

/** 시온이 선 띠의 한가운데가 at에 오도록 띠를 나눈다 (첫 돌창은 늘 시온의 발밑이다) */
export function spikeRows(at: Spot, axis: SpikeRows['axis']): SpikeRows {
  const width = axis === 'x' ? STONE_CLAD.spikes.bandX : STONE_CLAD.spikes.bandY;
  return { axis, from: at[axis] - width / 2, width, parity: 0 };
}
export const otherRows = (rows: SpikeRows): SpikeRows => ({ ...rows, parity: rows.parity ? 0 : 1 });
const mod2 = (n: number) => ((n % 2) + 2) % 2;
export const onSpikes = (rows: SpikeRows, at: Spot): boolean => mod2(Math.floor((at[rows.axis] - rows.from) / rows.width)) === rows.parity;

/** 결계 안에서 돌창이 그려질 자리들 (띠마다 step 간격) */
export function spikeSpots(rows: SpikeRows, arena: Arena, step = 92): Spot[] {
  const spots: Spot[] = [], along = rows.axis === 'x' ? 'y' : 'x';
  const center = arena[rows.axis], half = rows.axis === 'x' ? arena.rx : arena.ry, long = along === 'x' ? arena.rx : arena.ry;
  const gap = along === 'y' ? step * 0.85 : step;
  const first = Math.floor((center - half - rows.from) / rows.width), last = Math.ceil((center + half - rows.from) / rows.width);
  for (let band = first; band <= last; band++) {
    if (mod2(band) !== rows.parity) continue;
    const middle = rows.from + (band + 0.5) * rows.width;
    for (let d = -long + gap / 2; d < long; d += gap) {
      const at = { [rows.axis]: middle, [along]: arena[along] + d } as unknown as Spot;
      if (insideArena(arena, at.x, at.y, 0.97)) spots.push(at);
    }
  }
  return spots;
}

/** 돌꽃의 고리 하나: 짝수 고리는 상대에게 곧장 하나가 날아가고, 홀수 고리는 상대가 틈에 선다 */
export function stormDirections(phase: 1 | 2, wave: number, towardX: number, towardY: number): Spot[] {
  const total = STONE_CLAD.storm.shards[phase - 1]!, gap = (Math.PI * 2) / total;
  const facing = Math.atan2(towardY / SQUASH, towardX) + (wave % 2 ? gap / 2 : 0);
  return Array.from({ length: total }, (_, i) => ({ x: Math.cos(facing + gap * i), y: Math.sin(facing + gap * i) * SQUASH }));
}

/** 돌꽃을 피우며 결이 드러날 쪽: 상대가 선 쪽은 피해서 돌아가게 한다 */
export function grainSide(heroSide: StonePart, roll: number): StonePart {
  const others = STONE_PARTS.filter(part => part !== heroSide);
  return others[Math.min(others.length - 1, Math.floor(roll * others.length))]!;
}
