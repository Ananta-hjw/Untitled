/**
 * 13장 메인 3의 보스 「돌을 껴입는 자」의 규칙 (docs/story-part3.md 제13장). 바르덴 계열의 중급 네임드. 말이 없다.
 * 이 싸움이 묻는 것은 하나다: 무엇부터 벗길까.
 *  - 몸의 세 곳에 돌을 얼음으로 붙여 입었다: 앞은 앞발(paw), 옆은 등(back), 뒤는 꼬리(tail). 돌이 있는 쪽은 칼이 거의 들지 않는다.
 *    친 쪽의 돌이 조금씩 갈라져 벗겨진다. 벗겨진 쪽은 온 피해를 받는다. 셋을 다 벗기면 크게 무너진다.
 *  - 앞발 후려치기(paw, 금빛): 정밀 패링하면 앞발의 돌이 크게 갈라진다. 이미 벗겨졌으면 잠깐 무너진다.
 *  - 꼬리 후려치기(tail, 빨강): 옆이나 뒤에 붙으면 쓴다. 차지 패링으로 세우면 꼬리의 돌이 부서진다.
 *  - 돌비(rain, 보라): 돌이 떨어질 자리마다 그늘이 진다. 떨어진 돌 몇 개는 바닥에 남는다.
 *  - 돌 입기(wear): 바닥에 남은 돌로 가서 벗겨진 곳에 다시 붙인다. 그 돌을 먼저 깨면 못 입고 헛디딘다.
 *    바닥에 돌이 없으면 땅에서 뜯어낸다(tear, 긴 틈).
 *  - 2페이즈: 큰 돌을 통째로 걸친다(mantle). 기술을 쓰고 숨을 고를 때 한쪽에서 결이 빛난다(pant).
 *    그쪽에서 파쇄 일격으로 치면 한꺼번에 벗겨져 오래 무너진다. 칼로도 오래 치면 벗겨진다. 얼마 뒤 다시 걸친다.
 * 기술은 한 번에 하나. Phaser를 쓰지 않는다 (tools/stone-clad.test.mjs).
 */
import { insideArena, type Arena } from './bossArena.ts';

export type StonePart = 'paw' | 'back' | 'tail';
export type CladSkill = 'paw' | 'tail' | 'rain' | 'wear' | 'tear' | 'mantle';
export interface Spot { x: number; y: number }

export const STONE_PARTS: readonly StonePart[] = ['paw', 'back', 'tail'];

/** 바닥 원근: 세로는 가로보다 짧게 보인다 */
const SQUASH = 0.6;

export const STONE_CLAD = {
  name: '돌을 껴입는 자',
  level: 31,
  firstSkillMs: 1200,
  restMs: [850, 650],
  walkStop: 165,
  /** 몸을 돌리는 빠르기 (라디안/초): 느려서 옆과 뒤로 돌 수 있다 */
  turnRate: 1.15,
  /** 옆으로 치는 각도: 이 안이면 앞, rear 밖이면 뒤 (도) */
  sides: { front: 58, rear: 122 },
  /** 받는 피해 배율: 돌이 있는 쪽, 벗겨진 쪽, 큰 돌을 걸친 동안, 무너진 동안 */
  damageTaken: { stone: 0.35, bare: 1, mantle: 0.25, open: 1.35 },
  /** 돌 하나의 단단함과 깎는 양 */
  plate: { hp: 6, blade: 1, pierce: 2, parry: 3 },
  paw: { range: 250, windupMs: [1010, 870], strikeMs: 200, lunge: 90, reach: 105, rx: 96, ry: 62, damageScale: 1.25, recoverMs: 760, openMs: 1500 },
  tail: { range: 235, windupMs: 1350, strikeMs: 260, rx: 215, ry: 130, damageScale: 1.55, push: 1.4, recoverMs: 900, openMs: 2200 },
  rain: { castMs: 520, telegraphMs: 1050, gapMs: 170, recoverMs: 620, rx: 92, ry: 54, damageScale: 1.15, push: 1.1, count: [3, 5], spread: 215, leave: 2 },
  /** 바닥에 남은 돌: 칼로 이만큼 가까이에서 치면 깨진다 */
  ground: { max: 3, cutRadius: 118, lifeMs: 15000 },
  wear: { speed: 175, reach: 95, castMs: 1250, giveUpMs: 4200, recoverMs: 420, stumbleMs: 1700 },
  tear: { castMs: 2300, recoverMs: 420 },
  openMs: { bare: 4200, shatter: 6000, worn: 4400 },
  mantle: { castMs: 1500, hp: 18, againMs: 8500, firstMs: 500, /** 숨을 고르며 결이 드러나는 시간 */ pantMs: 2900 },
} as const;

const DEGREES = 180 / Math.PI;

/** (dx, dy)가 몸이 보는 방향 aim에서 어느 쪽인지. 앞은 앞발, 옆은 등, 뒤는 꼬리 */
export function sideOf(aim: Spot, dx: number, dy: number): StonePart {
  const ay = aim.y / SQUASH, y = dy / SQUASH;
  const length = Math.hypot(aim.x, ay) * Math.hypot(dx, y);
  if (!length) return 'paw';
  const angle = Math.acos(Math.max(-1, Math.min(1, (aim.x * dx + ay * y) / length))) * DEGREES;
  return angle <= STONE_CLAD.sides.front ? 'paw' : angle >= STONE_CLAD.sides.rear ? 'tail' : 'back';
}

/** 껴입은 돌: 세 곳의 작은 돌과, 2페이즈에 통째로 걸치는 큰 돌 */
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

  /** side 쪽을 amount만큼 깎는다. 돌이 막 벗겨졌으면 그 이름 */
  chip(side: StonePart, amount: number): StonePart | 'mantle' | undefined {
    if (this.mantled) {
      this.shell = Math.max(0, this.shell - amount);
      if (this.mantled) return undefined;
      this.grain = undefined;
      return 'mantle';
    }
    if (!this.has(side)) return undefined;
    this.plates[side] = Math.max(0, this.plates[side] - amount);
    return this.has(side) ? undefined : side;
  }

  /** 파쇄 일격: 그쪽 돌을 한 번에 깬다. 큰 돌은 결이 드러난 쪽에서 쳐야 통째로 벗겨지고, 아니면 칼 몇 번만큼만 갈라진다 */
  shatter(side: StonePart): StonePart | 'mantle' | undefined {
    if (!this.mantled) return this.chip(side, STONE_CLAD.plate.hp);
    return this.chip(side, this.grain === side ? STONE_CLAD.mantle.hp : STONE_CLAD.plate.parry);
  }

  /** 벗겨진 곳 하나에 돌을 다시 붙인다. 앞에 선 상대를 막을 앞발부터 */
  wear(): StonePart | undefined {
    const part = this.missing[0];
    if (part) this.plates[part] = STONE_CLAD.plate.hp;
    return part;
  }

  /** 큰 돌을 통째로 걸친다. 작은 돌은 떨어져 나간다 */
  putMantle(): void {
    for (const part of STONE_PARTS) this.plates[part] = 0;
    this.shell = STONE_CLAD.mantle.hp;
  }
}

export interface CladChoice {
  now: number;
  readyAt: number;
  distance: number;
  /** 상대가 선 쪽 */
  side: StonePart;
  phase: 1 | 2;
  armor: Pick<StoneArmor, 'mantled' | 'missing'>;
  /** 바닥에 남은 돌의 수 */
  stones: number;
  mantleReadyAt: number;
  recent: readonly CladSkill[];
}

/** 다음 기술. 쉴 차례거나 다가가야 하면 없음 */
export function nextCladSkill(s: CladChoice): CladSkill | undefined {
  if (s.now < s.readyAt) return undefined;
  const last = s.recent.at(-1), { armor } = s;
  if (s.phase === 2 && !armor.mantled && s.now >= s.mantleReadyAt) return 'mantle';
  if (s.phase === 1 && armor.missing.length && last !== 'wear' && last !== 'tear') {
    if (s.stones) return 'wear';
    // 돌비로 돌을 부르고, 그 돌까지 다 깨졌으면 땅에서 뜯어낸다.
    if (armor.missing.length > 1 && s.recent.slice(-2).includes('rain')) return 'tear';
  }
  if (s.side !== 'paw' && s.distance <= STONE_CLAD.tail.range && last !== 'tail') return 'tail';
  if (last !== 'rain' && (last === 'paw' || s.distance > STONE_CLAD.paw.range)) return 'rain';
  if (s.distance <= STONE_CLAD.paw.range) return s.side === 'paw' ? 'paw' : last === 'tail' ? 'rain' : undefined;
  return undefined;
}

/** 돌비가 떨어질 자리: 첫 돌은 상대가 선 자리, 나머지는 둘레. roll은 0 이상 1 미만 */
export function rainSpots(at: Spot, phase: 1 | 2, arena: Arena, roll: () => number): Spot[] {
  const { count, spread } = STONE_CLAD.rain, total = count[phase - 1]!;
  const turn = roll() * Math.PI * 2;
  const spots: Spot[] = [{ x: at.x, y: at.y }];
  for (let i = 1; i < total; i++) {
    const angle = turn + (Math.PI * 2 * (i - 1)) / (total - 1);
    spots.push({ x: at.x + Math.cos(angle) * spread, y: at.y + Math.sin(angle) * spread * SQUASH });
  }
  return spots.filter(p => insideArena(arena, p.x, p.y, 0.92));
}

export function underRock(center: Spot, x: number, y: number): boolean {
  return ((x - center.x) / STONE_CLAD.rain.rx) ** 2 + ((y - center.y) / STONE_CLAD.rain.ry) ** 2 <= 1;
}

/** 두 자리의 바닥 거리 */
export const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, (a.y - b.y) / SQUASH);

/** 숨을 고를 때 결이 드러날 쪽: 상대가 선 쪽은 피해서 돌아가게 한다 */
export function grainSide(heroSide: StonePart, roll: number): StonePart {
  const others = STONE_PARTS.filter(part => part !== heroSide);
  return others[Math.min(others.length - 1, Math.floor(roll * others.length))]!;
}
