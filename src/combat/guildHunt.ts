/**
 * 「길드 토벌」 한 판의 규칙 (story/guild.ts의 토벌들).
 *
 * 토벌마다 묻는 것이 다르다.
 *  - rush  쓸어내기: 정해진 무리를 모두 쓰러뜨린다. 빠를수록 좋다.
 *  - guard 지키기: 한가운데 짐수레를 지키며 무리를 쓰러뜨린다. 짐승이 곁에 붙어 있으면 수레를 물어뜯는다.
 *  - lure  덫으로 몰기: 재빠른 짐승은 덫에 걸려 있을 때만 칼이 닿는다.
 *  - hold  자리 버티기: 바닥의 문양 안에 서 있는 동안만 봉인이 차오른다. 적은 끝없이 온다.
 *  - alpha 우두머리 사냥: 우두머리를 쓰러뜨리면 끝난다. 졸개는 계속 모여든다.
 *  - lamps 습격의 밤: 마당의 등불 넷을 지킨다. 물어뜯긴 등불은 꺼지고, 시온이 곁에 서 있으면 다시 켜진다. 넷이 다 꺼지면 진다.
 *  - duel  홀로 맞서기: 길드 보스 「흉내 내는 자」 (combat/stepMimic.ts). 단원 없이 혼자 싸운다.
 *
 * 별은 셋이다: 승리, 한 번도 다치지 않기, 그 토벌만의 조건(feat). 시온의 체력이 1까지 떨어지면 잃는 것 없이 진다.
 * 시간은 게임 시계(ms). Phaser를 쓰지 않아 tools/guild-hunt.test.mjs가 직접 검사한다. 잇는 것은 encounters/GuildHunt.ts.
 */
import type { Point } from '../world/maps.ts';

export type HuntGoal =
  | { readonly kind: 'rush'; readonly parMs: number }
  | { readonly kind: 'guard'; readonly maxBites: number }
  | { readonly kind: 'lure'; readonly snares: readonly Point[] }
  | { readonly kind: 'hold'; readonly needMs: number; readonly maxOutMs: number }
  | { readonly kind: 'alpha'; readonly parries: number }
  | { readonly kind: 'lamps'; readonly lamps: readonly Point[]; readonly maxOut: number }
  | { readonly kind: 'duel'; readonly answers: number };
export type HuntGoalKind = HuntGoal['kind'];

/** 별 셋 (기록에는 더한 값으로 적는다) */
export const STAR = { win: 1, clean: 2, feat: 4 } as const;
export const STAR_ORDER: readonly number[] = [STAR.win, STAR.clean, STAR.feat];
export const countStars = (stars: number): number => STAR_ORDER.filter(star => stars & star).length;

export const HUNT = {
  startMs: 1400,
  /** 한 무리를 다 쓰러뜨린 뒤 다음 무리까지 */
  breathMs: 900,
  cart: { health: 6, rx: 165, ry: 84, biteMs: 2000, heroPull: 170 },
  seal: { rx: 190, ry: 104 },
  /** 자리 버티기·우두머리 사냥에서 적이 모여드는 간격과 한꺼번에 나와 있는 수 */
  callMs: { hold: 7500, alpha: 16000 },
  maxFoes: { hold: 4, alpha: 2 },
  /** 등불: 적이 곁(rx·ry)에 이만큼 붙어 있으면 꺼진다. 시온이 곁(heroRange)에 있으면 적은 시온을 먼저 노린다 */
  lamp: { rx: 130, ry: 84, snuffMs: 2400, heroPull: 150, heroRange: 92 },
  snare: { bindMs: 4200, rearmMs: 6000, radiusX: 66, radiusY: 34 },
} as const;

const inside = (at: Point, { rx, ry }: { rx: number; ry: number }): boolean => (at.x / rx) ** 2 + (at.y / ry) ** 2 <= 1;
const seconds = (ms: number): number => Math.ceil(Math.max(0, ms) / 1000);

/** 습격의 밤에 길드 시설이 돕는 만큼 (story/guild.ts의 raidHelp) */
export interface RaidHelp {
  /** 회관: 꺼진 등불을 다시 켜는 데 걸리는 시간 */
  readonly relightMs: number;
  /** 게시판: 다음 무리가 오는 쪽을 이만큼 먼저 알린다 */
  readonly omenMs: number;
  /** 대장간: 물어뜯기는 등불에 불 항아리를 던지는 간격 */
  readonly potMs: number;
}
export const NO_HELP: RaidHelp = { relightMs: 1700, omenMs: 1200, potMs: 14000 };

export interface GoalText { readonly name: string; readonly how: string; readonly feat: string }

/** 게시판과 시작할 때 보이는 글 */
export function goalText(goal: HuntGoal): GoalText {
  switch (goal.kind) {
    case 'rush': return { name: '쓸어내기', how: '몰려든 무리를 모두 쓰러뜨린다', feat: `${seconds(goal.parMs)}초 안에 끝내기` };
    case 'guard': return { name: '지키기', how: '짐수레를 지킨다. 짐승이 수레에 붙어 있으면 물어뜯긴다', feat: `수레를 ${goal.maxBites}번 넘게 물리지 않기` };
    case 'lure': return { name: '덫으로 몰기', how: '불티 늑대는 덫에 걸린 동안에만 칼이 닿는다', feat: '걸린 늑대를 한 마리도 놓치지 않기' };
    case 'hold': return { name: '자리 버티기', how: '바닥의 문양 안에 서 있어야 봉인이 차오른다', feat: `문양을 ${seconds(goal.maxOutMs)}초 넘게 비우지 않기` };
    case 'lamps': return { name: '등불 지키기', how: '마당의 등불 넷을 지킨다. 꺼진 등불은 곁에 서 있으면 다시 켜진다', feat: `등불을 ${goal.maxOut}번 넘게 꺼뜨리지 않기` };
    case 'duel': return { name: '홀로 맞서기', how: '내가 한 동작을 세 번 지켜본 뒤 그대로 되돌려 친다', feat: `되돌아온 세 걸음을 모두 맞받기 ${goal.answers}번` };
    case 'alpha': return { name: '우두머리 사냥', how: '우두머리를 쓰러뜨리면 끝난다. 졸개는 계속 모여든다', feat: `공격을 ${goal.parries}번 패링하기` };
  }
}

/** 이번 프레임에 규칙이 보는 것. 자리는 모두 터 한가운데를 0으로 한 바닥 좌표 */
export interface HuntSight {
  readonly hero: Point;
  readonly hp: number;
  /** 살아 있는 적의 자리 */
  readonly foes: readonly Point[];
  /** 우두머리의 남은 체력 비율 (없거나 쓰러졌으면 0) */
  readonly leader?: number;
}

export type HuntEvent =
  | { readonly kind: 'wave'; readonly wave: number }
  | { readonly kind: 'bitten'; readonly left: number }
  /** 다음 무리가 곧 온다 */
  | { readonly kind: 'omen'; readonly wave: number }
  | { readonly kind: 'snuffed' | 'relit' | 'pot'; readonly lamp: number }
  | { readonly kind: 'over' };

export type HuntLoss = 'down' | 'cart' | 'dark';
export interface HuntResult { readonly won: boolean; readonly stars: number; readonly ms: number; readonly why?: HuntLoss }

/** 한 토벌이 묻는 것. step은 이번 프레임의 일, over는 끝났는지 */
interface Rule {
  step(ms: number, sight: HuntSight): HuntEvent[];
  readonly over: 'won' | 'cart' | 'dark' | undefined;
  readonly feat: boolean;
  readonly progress: number;
  readonly detail: string;
  parried?(): void;
  escaped?(): void;
  answered?(): void;
}

/** 무리를 차례로 부르고, 마지막 무리가 쓰러지면 이긴다 */
class WaveRule implements Rule {
  over: Rule['over'];
  protected elapsed = 0;
  private wave = -1;
  private wait = 0;
  private left = 0;
  protected readonly waves: number;
  /** 무리 사이의 틈. 먼저 알리는 토벌(omen)이면 그 틈이 시작될 때 다음 무리를 알린다 */
  private readonly breathMs: number;
  private readonly omens: boolean;
  private warned = -1;

  constructor(waves: number, omenMs?: number) {
    this.waves = waves;
    this.breathMs = omenMs ?? HUNT.breathMs;
    this.omens = omenMs !== undefined;
    if (this.omens) this.wait = this.breathMs;
  }

  step(ms: number, { foes }: HuntSight): HuntEvent[] {
    this.elapsed += ms;
    this.left = foes.length;
    if (foes.length || this.over) return [];
    const coming = this.wave + 1;
    if (this.omens && coming < this.waves && this.warned < coming) {
      this.warned = coming;
      return [{ kind: 'omen', wave: coming }];
    }
    this.wait -= ms;
    // 미리 알리는 토벌은 틈이 길어서, 마지막 무리가 쓰러지면 기다리지 않고 끝낸다.
    if (this.wait > 0 && !(this.omens && coming >= this.waves)) return [];
    if (coming >= this.waves) { this.over = 'won'; return []; }
    this.wave = coming;
    this.wait = this.breathMs;
    return [{ kind: 'wave', wave: coming }];
  }

  get feat(): boolean { return true; }
  get progress(): number { return Math.min(1, Math.max(0, this.wave) / this.waves + (this.over ? 1 / this.waves : 0)); }
  protected get waveText(): string { return `${Math.max(0, this.wave) + 1}/${this.waves}무리 · 남은 적 ${this.left}`; }
  get detail(): string { return this.waveText; }
}

class RushRule extends WaveRule {
  private readonly parMs: number;
  constructor(waves: number, parMs: number) { super(waves); this.parMs = parMs; }
  override get feat(): boolean { return this.elapsed <= this.parMs; }
  override get detail(): string {
    return `${this.waveText} · ${this.feat ? `${seconds(this.parMs - this.elapsed)}초 남음` : `${Math.floor(this.elapsed / 1000)}초`}`;
  }
}

class GuardRule extends WaveRule {
  private bites = 0;
  private gnawed = 0;
  private readonly maxBites: number;
  constructor(waves: number, maxBites: number) { super(waves); this.maxBites = maxBites; }

  get health(): number { return HUNT.cart.health - this.bites; }

  override step(ms: number, sight: HuntSight): HuntEvent[] {
    const events = super.step(ms, sight);
    if (this.over) return events;
    // 시온이 가까우면 짐승은 시온을 노린다(quarry). 여럿이 붙어도 한 번에 한 입씩이고, 모두 떼어 내면 처음부터 다시 물어뜯는다.
    const { hero } = sight;
    const gnawing = sight.foes.some(foe => inside(foe, HUNT.cart) && Math.hypot(foe.x - hero.x, foe.y - hero.y) >= HUNT.cart.heroPull);
    this.gnawed = gnawing ? this.gnawed + ms : 0;
    if (this.gnawed < HUNT.cart.biteMs) return events;
    this.gnawed = 0;
    this.bites++;
    if (this.health <= 0) this.over = 'cart';
    return [...events, { kind: 'bitten', left: this.health }];
  }
  override get feat(): boolean { return this.bites <= this.maxBites; }
  override get detail(): string { return `수레 ${this.health}/${HUNT.cart.health} · ${this.waveText}`; }
}

class LampRule extends WaveRule {
  private readonly lamps: readonly Point[];
  private readonly maxOut: number;
  private readonly help: RaidHelp;
  /** 등불마다: 켜져 있으면 물어뜯긴 시간, 꺼졌으면 다시 켜 온 시간 */
  private readonly state: { lit: boolean; ms: number }[];
  private outs = 0;
  private potIn = 0;

  constructor(waves: number, lamps: readonly Point[], maxOut: number, help: RaidHelp) {
    super(waves, help.omenMs);
    this.lamps = lamps;
    this.maxOut = maxOut;
    this.help = help;
    this.state = lamps.map(() => ({ lit: true, ms: 0 }));
  }

  /** 등불마다: 켜진 등불은 1에서 물어뜯긴 만큼 줄고, 꺼진 등불은 다시 켜 온 몫(0~1)에서 1을 뺀 음수 */
  get glow(): readonly number[] {
    return this.state.map(({ lit, ms }) => lit ? 1 - ms / HUNT.lamp.snuffMs * 0.7 : ms / this.help.relightMs - 1);
  }
  get litCount(): number { return this.state.filter(lamp => lamp.lit).length; }

  override step(ms: number, sight: HuntSight): HuntEvent[] {
    const events = super.step(ms, sight);
    if (this.over) return events;
    const { hero, foes } = sight, { snuffMs, heroPull, heroRange } = HUNT.lamp;
    this.potIn -= ms;
    this.state.forEach((lamp, i) => {
      const at = this.lamps[i]!, near = (p: Point) => ({ x: p.x - at.x, y: p.y - at.y });
      if (!lamp.lit) {
        const { x, y } = near(hero);
        lamp.ms = Math.hypot(x, y / 0.7) <= heroRange ? lamp.ms + ms : 0;
        if (lamp.ms >= this.help.relightMs) { lamp.lit = true; lamp.ms = 0; events.push({ kind: 'relit', lamp: i }); }
        return;
      }
      const gnawed = foes.some(foe => inside(near(foe), HUNT.lamp) && Math.hypot(foe.x - hero.x, foe.y - hero.y) >= heroPull);
      lamp.ms = gnawed ? lamp.ms + ms : Math.max(0, lamp.ms - ms * 2);
      if (gnawed && this.potIn <= 0 && lamp.ms > snuffMs * 0.4) {
        this.potIn = this.help.potMs;
        lamp.ms = 0;
        events.push({ kind: 'pot', lamp: i });
      } else if (lamp.ms >= snuffMs) {
        lamp.lit = false;
        lamp.ms = 0;
        this.outs++;
        events.push({ kind: 'snuffed', lamp: i });
      }
    });
    if (!this.litCount) this.over = 'dark';
    return events;
  }
  override get feat(): boolean { return this.outs <= this.maxOut; }
  override get detail(): string { return `등불 ${this.litCount}/${this.lamps.length} · ${this.waveText}`; }
}

class LureRule extends WaveRule {
  private escapes = 0;
  escaped(): void { this.escapes++; }
  override get feat(): boolean { return this.escapes === 0; }
}

/** 적이 간격을 두고 계속 모여드는 토벌 */
class CallRule implements Rule {
  over: Rule['over'];
  private wave = -1;
  private wait = 0;
  private readonly waves: number;
  private readonly callMs: number;
  private readonly maxFoes: number;

  constructor(waves: number, callMs: number, maxFoes: number) { this.waves = waves; this.callMs = callMs; this.maxFoes = maxFoes; }

  /** 첫 무리는 한 번만 오고, 그다음부터는 나머지 무리가 돌아가며 온다 */
  step(ms: number, { foes }: HuntSight): HuntEvent[] {
    this.wait -= ms;
    if (this.wait > 0 || foes.length >= this.maxFoes) return [];
    this.wait = this.callMs;
    this.wave++;
    return [{ kind: 'wave', wave: this.wave === 0 ? 0 : 1 + (this.wave - 1) % Math.max(1, this.waves - 1) }];
  }
  get feat(): boolean { return true; }
  get progress(): number { return 0; }
  get detail(): string { return ''; }
}

class HoldRule extends CallRule {
  /** 시온이 문양 안에 있는지 (그림도 읽는다) */
  inside = false;
  private held = 0;
  private out = 0;
  private readonly needMs: number;
  private readonly maxOutMs: number;
  constructor(waves: number, needMs: number, maxOutMs: number) {
    super(waves, HUNT.callMs.hold, HUNT.maxFoes.hold);
    this.needMs = needMs;
    this.maxOutMs = maxOutMs;
  }

  override step(ms: number, sight: HuntSight): HuntEvent[] {
    this.inside = inside(sight.hero, HUNT.seal);
    if (this.inside) this.held = Math.min(this.needMs, this.held + ms);
    // 처음 문양에 들어서기 전의 시간은 비운 것으로 세지 않는다.
    else if (this.held) this.out += ms;
    if (this.held >= this.needMs) { this.over = 'won'; return []; }
    return super.step(ms, sight);
  }
  override get feat(): boolean { return this.out <= this.maxOutMs; }
  override get progress(): number { return this.held / this.needMs; }
  override get detail(): string { return this.inside ? `${seconds(this.needMs - this.held)}초 더 버티자` : '문양 안으로 들어가자'; }
}

class AlphaRule extends CallRule {
  private parries = 0;
  /** 우두머리의 남은 체력 (아직 나오지 않았으면 undefined) */
  private leader?: number;
  private readonly need: number;
  constructor(waves: number, need: number) { super(waves, HUNT.callMs.alpha, HUNT.maxFoes.alpha); this.need = need; }

  parried(): void { this.parries++; }
  override step(ms: number, sight: HuntSight): HuntEvent[] {
    if (sight.leader) this.leader = sight.leader;
    else if (this.leader) { this.over = 'won'; this.leader = 0; return []; }
    return super.step(ms, sight);
  }
  override get feat(): boolean { return this.parries >= this.need; }
  override get progress(): number { return 1 - (this.leader ?? 1); }
  override get detail(): string { return `패링 ${Math.min(this.parries, this.need)}/${this.need}`; }
}

/** 길드 보스와의 한 판: 쓰러뜨리면 끝난다 */
class DuelRule implements Rule {
  over: Rule['over'];
  private answers = 0;
  private seen = false;
  private readonly need: number;
  constructor(need: number) { this.need = need; }

  answered(): void { this.answers++; }
  step(_ms: number, { leader }: HuntSight): HuntEvent[] {
    if (leader) this.seen = true;
    else if (this.seen) this.over = 'won';
    return [];
  }
  get feat(): boolean { return this.answers >= this.need; }
  get progress(): number { return 0; }
  get detail(): string { return ''; }
}

function ruleFor(goal: HuntGoal, waves: number, help: RaidHelp): Rule {
  switch (goal.kind) {
    case 'rush': return new RushRule(waves, goal.parMs);
    case 'guard': return new GuardRule(waves, goal.maxBites);
    case 'lure': return new LureRule(waves);
    case 'hold': return new HoldRule(waves, goal.needMs, goal.maxOutMs);
    case 'lamps': return new LampRule(waves, goal.lamps, goal.maxOut, help);
    case 'duel': return new DuelRule(goal.answers);
    case 'alpha': return new AlphaRule(waves, goal.parries);
  }
}

export class GuildHuntRun {
  readonly goal: HuntGoal;
  result?: HuntResult;
  private readonly rule: Rule;
  private ms = 0;
  private wait: number = HUNT.startMs;
  private hp = 0;
  private hurt = false;

  constructor(goal: HuntGoal, waves: number, help: RaidHelp = NO_HELP) {
    this.goal = goal;
    this.rule = ruleFor(goal, waves, help);
  }

  get progress(): number { return this.rule.progress; }
  get detail(): string { return this.rule.detail; }
  /** 짐수레의 남은 튼튼함 (지키기가 아니면 undefined) */
  get cart(): number | undefined { return this.rule instanceof GuardRule ? this.rule.health : undefined; }
  /** 시온이 문양 안에 있는지 (자리 버티기가 아니면 undefined) */
  get onSeal(): boolean | undefined { return this.rule instanceof HoldRule ? this.rule.inside : undefined; }
  /** 등불마다의 밝기 (1 환함 … 0 꺼짐, 음수는 다시 켜는 중). 습격의 밤이 아니면 undefined */
  get lamps(): readonly number[] | undefined { return this.rule instanceof LampRule ? this.rule.glow : undefined; }

  /** 패링에 성공했다 */
  parried(): void { this.rule.parried?.(); }
  /** 덫에 걸린 적이 쓰러지지 않고 풀려났다 */
  escaped(): void { this.rule.escaped?.(); }

  /** 길드 보스가 되돌려 친 세 걸음을 모두 맞받았다 */
  answered(): void { this.rule.answered?.(); }

  step(ms: number, sight: HuntSight): HuntEvent[] {
    if (this.result) return [];
    if (sight.hp < this.hp) this.hurt = true;
    this.hp = sight.hp;
    if (sight.hp <= 1) return this.finish('down');
    if (this.wait > 0) { this.wait -= ms; return []; }
    this.ms += ms;
    const events = this.rule.step(ms, sight);
    return this.rule.over ? [...events, ...this.finish(this.rule.over)] : events;
  }

  private finish(how: 'won' | HuntLoss): HuntEvent[] {
    const won = how === 'won';
    this.result = {
      won,
      stars: won ? STAR.win | (this.hurt ? 0 : STAR.clean) | (this.rule.feat ? STAR.feat : 0) : 0,
      ms: Math.round(this.ms),
      ...(won ? {} : { why: how as HuntLoss }),
    };
    return [{ kind: 'over' }];
  }
}
