import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import type { HazardKind } from '../Enemy';
import type { GlintKind } from '../ImpactEffects';
import {
  CLAD_DECKS, PHRASES, STONE_CLAD, StoneArmor, dashContactMs, drawCladSkill, dashShare, flat, grainSide, isBodyBlow, isBuried, onSpikes, otherRows,
  scatterRocks, sideOf, spikeRows, standBeside, stormDirections, stormsDue, underDive, underRock, windupOf,
  type Beat, type BeatKind, type CladSkill, type SpikeRows, type StonePart,
} from '../stoneClad.ts';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';
import type { StoneCladPainter } from './StoneCladPainter';

const S = STONE_CLAD;

/** 왜 무너졌는지: 다 벗겨짐, 파쇄, 큰 돌이 닳음, 꼬리를 세움, 악절을 다 받아 냄, 칼타를 차지 패링으로 세움, 돌조각을 되돌림, 돌꽃을 마치고 지침 */
export type OpenWhy = keyof typeof S.openMs;

/** 지금 쓰는 악절. open은 무너진 동안이다 */
export interface CladCast {
  skill: CladSkill | 'open';
  /** 땅속으로 가라앉아(sink) 달리고(run) 솟는다(rise). 타마다 겨누고(windup) 친다(strike) */
  step: 'sink' | 'run' | 'rise' | 'windup' | 'strike' | 'recover' | 'open';
  at: number;
  beats: readonly Beat[];
  /** 몇 번째 타인지 (0부터) */
  round: number;
  /** 이번 타를 겨누는 시간 (맨몸이면 짧다) */
  windupMs: number;
  /** 정밀 패링으로 받아 낸 칼타의 수 */
  parries: number;
  /** 땅속에 숨어 있다 */
  hidden?: boolean;
  /** 솟은 뒤 칠 타가 없으면 바로 숨을 고른다 */
  ends?: boolean;
  glinted?: boolean;
  landed?: boolean;
  from?: Vec;
  to?: Vec;
  /** 일격에 내디딘 거리의 몫 */
  done?: number;
  rows?: SpikeRows;
  openMs?: number;
  why?: OpenWhy;
}

/** 떨어지거나(fall) 땅에서 솟는(rise) 돌. 악절이 끝나도 정한 때에 닿는다 */
export interface CladRock extends Vec { kind: 'fall' | 'rise'; from: number; landsAt: number }
/** 날아가는 돌조각 */
export interface CladShard extends Vec { dx: number; dy: number; speed: number; gone: number; range: number; scale: number;
  /** 겨누어 던져서, 닿기 직전에 안광으로 알려야 한다 (돌꽃의 고리는 알리지 않는다) */
  warns?: boolean }

/** 이보다 먼 돌조각은 닿을 수 없으니 묻지 않는다 (돌꽃은 돌조각이 수십 개다) */
const reachable = (hero: Vec, shard: Vec): boolean => Math.abs(hero.x - shard.x) < 220 && Math.abs(hero.y - shard.y) < 170;

/** 「돌을 껴입는 자」 (13장, 규칙은 stoneClad.ts) */
export class StoneCladSkills extends SkillCaster<CladCast> {
  readonly armor = new StoneArmor();
  readonly rocks: CladRock[] = [];
  readonly shards: CladShard[] = [];
  /** 싸움이 벌어지는 결계 (싸움 encounters/StoneClad.ts가 정한다) */
  arena?: Arena;
  /** 쓸 기술을 줄인다 (메인 1의 짧은 싸움). 없으면 페이즈의 기술을 모두 쓴다 */
  repertoire?: readonly CladSkill[];
  /** 주인공이 선 쪽 */
  private heroSide: StonePart = 'paw';
  private risingUntil = 0;
  private deck: CladSkill[] = ['slash'];
  private deckPhase = 1;
  private last?: CladSkill;
  private storms = 0;
  /** 이번 악절에서 되돌아와 맞은 돌조각 */
  private returned = 0;
  /** 지금 돌조각이 닿는지 묻는 중이다 (패링이 몸이 아니라 돌조각을 받았다) */
  private flying = false;
  /** 아직 장면에 알리지 않은 일 (칼이 닿는 순간은 기술의 차례가 아니라 다음 프레임에 알린다) */
  private readonly news: HazardKind[] = [];
  private readonly painter: StoneCladPainter;

  constructor(body: BossBody, painter: StoneCladPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number { return S.restMs[this.phaseIndex]; }
  private get phaseIndex(): 0 | 1 { return this.body.phase === 2 ? 1 : 0; }

  override get grip(): SkillGrip {
    const step = this.cast?.step;
    return step === 'open' || step === 'recover' ? OPEN_GRIP : CAST_GRIP;
  }

  /** 무너져 있다 */
  get opened(): boolean { return this.cast?.step === 'open' || this.body.stunned; }
  /** 땅속이나 하늘에 있어 칼이 닿지 않는다 */
  get untouchable(): boolean { return !!this.cast?.hidden || this.airborne; }
  get damageTakenScale(): number {
    return this.opened ? S.damageTaken.open : this.armor.scale(this.heroSide);
  }
  /** 내리꽂기로 떠 있는 동안: 뛰어올라 반쯤 지난 뒤부터 떨어지기 직전까지 */
  private airborne = false;

  start(time: number): void {
    this.readyAt = time + S.firstSkillMs;
    this.risingUntil = time + 520;
    this.body.sprite?.showPose('clad-rise', 0);
  }

  choose(turn: SkillTurn): boolean {
    const { time, opponent } = turn, { body } = this, { character: c } = body;
    if (!opponent.alive || time < this.readyAt) return false;
    const due = stormsDue(c.hp / c.maxHp), pool = this.repertoire ?? CLAD_DECKS[this.phaseIndex];
    if (body.phase !== this.deckPhase) { this.deckPhase = body.phase; this.deck = []; }
    let skill: CladSkill;
    if (!this.repertoire && due > this.storms) {
      this.storms = due;
      skill = 'storm';
    } else skill = this.last = drawCladSkill(this.deck, pool, this.last, Math.random);
    const tables = PHRASES[skill][this.phaseIndex], beats = tables[Math.min(tables.length - 1, Math.floor(Math.random() * tables.length))]!;
    const { dx, dy } = this.toward(opponent);
    this.returned = 0;
    this.begin({ skill, step: 'windup', at: time, beats, round: 0, windupMs: 0, parries: 0 }, dx, dy);
    this.enterBeat(this.cast!, turn, 0);
    return true;
  }

  /** 기술 사이의 짧은 틈: 상대를 노려보며 다가선다. 보통 공격은 하지 않는다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this, { character: c, stats, sprite } = body, { dx, dy } = this.toward(opponent);
    this.aimAt(dx, dy);
    if (!opponent.alive || flat(c, opponent) <= S.walkStop
      || !body.stepToward(opponent.x, opponent.y, stats.speed * body.speedScale(time) * dt, area, opponent)) {
      c.setMotion(false, dx);
      sprite?.setMovement(dx, dy);
    }
    return true;
  }

  /** 칼이 닿았다: 돌이 갈라진다. 칼을 막지는 않는다 (돌이 있으면 피해가 덜 든다) */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean {
    this.faceHero(heroX, heroY);
    this.chip(time, piercing ? S.plate.pierce : S.plate.blade);
    return false;
  }

  /** 파쇄 일격에 맞았다 */
  shattered(time: number): void {
    if (this.untouchable) return;
    this.painter.crack(this.partAt(this.heroSide), time);
    this.settle(this.armor.shatter(this.heroSide), time, true);
  }

  /** 칼타를 정밀 패링했다: 돌이 갈라진다. 악절의 칼타를 모두 받아 내면 휘청인다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || !cast || this.flying || cast.step !== 'strike' || !isBodyBlow(cast.beats[cast.round]!.kind)) return false;
    cast.parries++;
    this.chip(time, S.plate.parry);
    if (this.opened) return true;
    const blows = cast.beats.filter(beat => isBodyBlow(beat.kind)).length;
    if (blows < 2 || cast.parries < blows) return false;
    this.fall(time, 'parried');
    return true;
  }

  /** 차지 패링으로 세웠다: 꼬리는 돌이 부서지며 크게, 다른 칼타는 짧게 휘청인다. 돌조각을 쳐 낸 것은 몸을 세우지 못한다 */
  unbound(time: number): boolean {
    const { cast } = this;
    if (this.flying) return true;
    if (!cast || (cast.step !== 'strike' && cast.step !== 'windup')) return false;
    const { kind } = cast.beats[cast.round]!;
    if (!isBodyBlow(kind)) return cast.skill === 'storm';
    this.settle(this.armor.chip(kind === 'tail' ? 'tail' : this.heroSide, kind === 'tail' ? S.plate.hp : S.plate.parry), time, false);
    if (!this.opened) this.fall(time, kind === 'tail' ? 'tail' : 'stopped');
    return true;
  }

  /** 받아친 돌조각은 곧장 저에게 돌아온다 */
  shotParried(): Vec { return this.body.character; }

  /** 되돌아온 돌조각에 맞았다: 돌이 갈라지고, 잇달아 맞으면 휘청인다 */
  reflected(time: number): boolean {
    if (this.opened) return false;
    this.painter.burst('impact', this.body.character, time);
    this.body.character.flash(0xffeaa8);
    this.chip(time, this.armor.mantled ? S.mantle.reflect : S.plate.parry);
    if (this.opened) return true;
    if (this.armor.mantled || ++this.returned < S.shard.returns) return false;
    this.fall(time, 'returned');
    return true;
  }

  linger(turn: SkillTurn): void {
    const { player } = turn;
    this.faceHero(player.x, player.y);
    this.landRocks(turn);
    this.flyShards(turn);
    for (const kind of this.news.splice(0)) turn.signal(kind);
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, height: body.stats.height, aim: body.aim, cast: this.cast, armor: this.armor,
      rocks: this.rocks, shards: this.shards, arena: this.arena, opened: this.opened }, time);
  }

  override clear(): void {
    super.clear();
    this.stand();
    this.body.sprite?.endPose();
    this.rocks.length = 0;
    this.shards.length = 0;
    this.painter.clear();
  }

  /** 돌꽃을 피우다 기절했다: 큰 돌은 흘러내리고 돌조각도 사라진다 */
  override cancel(time: number): void {
    const held = !!this.cast && this.armor.mantled;
    super.cancel(time);
    if (!held) return;
    this.armor.chip(this.heroSide, S.mantle.hp);
    this.shards.length = 0;
    this.painter.crumble(this.body.character, time);
    this.news.push('mantle-off');
  }

  protected override dropped(): void {
    super.dropped();
    this.stand();
    this.painter.settle();
  }

  protected run(cast: CladCast, turn: SkillTurn): void {
    const { time } = turn, elapsed = time - cast.at;
    this.body.character.setMotion(false, this.body.aim.x);
    switch (cast.step) {
      case 'open': if (elapsed >= cast.openMs!) this.finish(time, 120); return;
      case 'recover': if (elapsed >= S.recoverMs[this.phaseIndex]) this.finish(time, 60); return;
      case 'sink': return this.sink(cast, turn, elapsed);
      case 'run': return this.burrow(cast, turn, elapsed);
      case 'rise': return this.rise(cast, turn, elapsed);
      case 'windup': return this.windup(cast, turn, elapsed);
      case 'strike': return this.strike(cast, turn, elapsed);
    }
  }

  // ---------------------------------------------------------------- 악절: 타와 타를 잇기

  /** 다음 타로: 땅속에서 할 타면 가라앉고, 설 자리가 멀면 파고들어 옮겨 가고, 아니면 바로 겨눈다 */
  private enterBeat(cast: CladCast, turn: SkillTurn, round: number): void {
    const { time, opponent } = turn, beat = cast.beats[round]!, buried = isBuried(beat.kind);
    cast.round = round;
    if (buried ? !cast.hidden : cast.hidden) {
      this.next(cast, buried ? 'sink' : 'run', time, buried ? undefined : this.path(beat.kind, opponent));
      return;
    }
    if (!buried && round === 0) {
      const to = this.placeFor(beat.kind, opponent);
      if (to && flat(this.body.character, to) > S.burrow.skipWithin) { this.next(cast, 'sink', time); return; }
    }
    this.aim(cast, turn);
  }

  /** 이번 타를 겨누기 시작한다 */
  private aim(cast: CladCast, turn: SkillTurn): void {
    const { time, opponent } = turn, { beats, round, rows } = cast, beat = beats[round]!;
    if (beat.kind !== 'wave' || round === 0) {
      this.look(opponent);
      this.faceHero(opponent.x, opponent.y);
    }
    this.next(cast, 'windup', time, { windupMs: windupOf(beat, this.armor.bare), glinted: false, landed: false, done: 0 });
    if (beat.kind === 'spikes') cast.rows = round === 1 && rows ? otherRows(rows) : spikeRows(opponent, round === 2 ? 'y' : 'x');
    if (beat.kind === 'wave' && round === 0) this.putMantle(time);
  }

  /** 타를 마쳤다 */
  private advance(cast: CladCast, turn: SkillTurn): void {
    if (this.cast !== cast || cast.step !== 'strike') return;
    if (cast.round + 1 < cast.beats.length) return this.enterBeat(cast, turn, cast.round + 1);
    if (cast.skill === 'storm') return this.endStorm(turn.time);
    if (cast.hidden) {
      cast.ends = true;
      this.next(cast, 'run', turn.time, this.path('upper', turn.opponent));
      return;
    }
    this.next(cast, 'recover', turn.time);
  }

  /** 이 타를 치기 좋은 자리. 없으면 선 자리에서 친다 */
  private placeFor(kind: BeatKind, foe: Vec): Vec | undefined {
    if (kind === 'wave') return this.arena && { x: this.arena.x, y: this.arena.y };
    const stand = kind === 'dash' ? S.dash.stand : kind === 'throw' ? S.shard.stand : kind === 'upper' || kind === 'tail' ? S.upper.stand : 0;
    return stand ? standBeside(foe, stand, this.arena, Math.random()) : undefined;
  }

  private path(kind: BeatKind, foe: Vec): Pick<CladCast, 'from' | 'to' | 'done'> {
    const { x, y } = this.body.character;
    return { from: { x, y }, to: this.placeFor(kind, foe) ?? { x, y }, done: 0 };
  }

  private sink(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    if (elapsed < S.burrow.sinkMs) return;
    const { kind } = cast.beats[cast.round]!;
    this.hide(cast, true);
    if (isBuried(kind)) this.aim(cast, turn);
    else this.next(cast, 'run', turn.time, this.path(kind, turn.opponent));
  }

  private burrow(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const t = Math.min(1, elapsed / S.burrow.runMs), eased = t * t * (3 - 2 * t);
    this.slide(cast, turn, eased);
    if (t < 1) return;
    this.look(turn.opponent);
    this.hide(cast, false);
    this.painter.burst('erupt', this.body.character, turn.time);
    this.next(cast, 'rise', turn.time);
  }

  private rise(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    if (elapsed < S.burrow.riseMs) return;
    if (cast.ends) this.next(cast, 'recover', turn.time);
    else this.aim(cast, turn);
  }

  /** from에서 to로 가는 길의 share만큼 간 자리로 옮긴다 */
  private slide(cast: CladCast, turn: SkillTurn, share: number): void {
    const step = share - (cast.done ?? 0);
    cast.done = share;
    if (step > 0) this.body.shift((cast.to!.x - cast.from!.x) * step, (cast.to!.y - cast.from!.y) * step, turn.area);
  }

  // ---------------------------------------------------------------- 겨누기

  private windup(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { opponent } = turn, { kind } = cast.beats[cast.round]!, { windupMs } = cast;
    switch (kind) {
      case 'dash':
        if (elapsed < windupMs - S.dash.lockMs) this.look(opponent);
        this.glint(cast, turn, windupMs + dashContactMs(flat(this.body.character, opponent)) - elapsed, 'parry');
        break;
      case 'upper':
        this.closeIn(turn, elapsed < windupMs * 0.72, S.upper);
        this.glint(cast, turn, windupMs + S.upper.strikeMs / 2 - elapsed, 'parry');
        break;
      case 'tail':
        this.closeIn(turn, elapsed < windupMs * 0.6, S.tail);
        this.glint(cast, turn, windupMs + S.tail.strikeMs / 2 - elapsed, 'charge');
        break;
      case 'dive': this.hover(cast, turn, elapsed); break;
      case 'throw':
        // 안광은 던질 때가 아니라 돌조각이 닿기 직전에 뜬다 (warnOfShard)
        this.look(opponent);
        break;
      case 'spikes': this.glint(cast, turn, windupMs - elapsed, 'dodge', opponent); break;
      case 'pillar': this.stalk(turn); break;
      default: break;
    }
    if (elapsed < windupMs) return;
    const { x, y } = this.body.character;
    this.next(cast, 'strike', turn.time, { landed: false, done: 0, from: { x, y } });
    if (isBodyBlow(kind) || kind === 'throw') this.body.cueSwing();
    // 돌창·돌조각처럼 치는 순간이 하나뿐인 타는 곧바로 친다.
    this.strike(cast, turn, 0);
  }

  /** 겨누는 동안 빠르게 미끄러져 코앞까지 파고든다 */
  private closeIn(turn: SkillTurn, tracking: boolean, { closeSpeed, stopAt }: { readonly closeSpeed: number; readonly stopAt: number }): void {
    if (!tracking) return;
    const { opponent, dt, area, time } = turn, { body } = this, { character: c } = body;
    this.look(opponent);
    const step = Math.min(closeSpeed * body.speedScale(time) * dt, flat(c, opponent) - stopAt);
    if (step <= 0) return;
    body.shift(body.aim.x * step, body.aim.y * step, area);
    if (step > 3) body.ghost(time);
  }

  /** 땅속에서 상대의 발밑을 뒤쫓는다 (흙이 솟은 자국이 따라온다) */
  private stalk({ opponent, dt, area }: SkillTurn): void {
    const { dirX, dirY, dx, dy } = this.toward(opponent), step = Math.min(S.burrow.stalkSpeed * dt, Math.hypot(dx, dy) - 60);
    if (step > 0) this.body.shift(dirX * step, dirY * step, area);
  }

  /** 뛰어올라 그림자로 쫓다가 마지막에 자리를 굳힌다. 그림자는 시온의 걸음보다 느리다 */
  private hover(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const D = S.dive, { opponent, dt, area } = turn, { body } = this, { character: c } = body, left = cast.windupMs - elapsed;
    this.airborne = elapsed > D.leapMs * 0.55 && left > D.fallMs * 0.4;
    if (elapsed > D.leapMs && left > D.lockMs) {
      const { dx, dy } = this.toward(opponent), away = Math.hypot(dx, dy), step = Math.min(away, D.followSpeed * dt);
      if (away > 1) body.shift((dx / away) * step, (dy / away) * step * 0.7, area);
      this.look(opponent);
    }
    if (left <= D.lockMs) this.glint(cast, turn, left, 'dodge', { x: c.x, y: c.y - 40 });
  }

  // ---------------------------------------------------------------- 치기

  private strike(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { kind } = cast.beats[cast.round]!;
    switch (kind) {
      case 'dash': return this.dash(cast, turn, elapsed);
      case 'upper': return this.upper(cast, turn, elapsed);
      case 'tail': return this.tail(cast, turn, elapsed);
      case 'dive': return this.crash(cast, turn, elapsed);
      case 'throw': return this.once(cast, turn, elapsed, S.shard.strikeMs, () => this.throwShard(turn));
      case 'spikes': return this.once(cast, turn, elapsed, S.spikes.strikeMs, () => this.spikes(cast.rows!, turn));
      case 'pillar': return this.once(cast, turn, elapsed, 0, () => this.dropRocks('rise', [turn.opponent], turn.time));
      case 'wave': return this.once(cast, turn, elapsed, S.storm.strikeMs, () => this.bloom(cast.round, turn));
    }
  }

  /** 치는 순간이 하나뿐인 타 */
  private once(cast: CladCast, turn: SkillTurn, elapsed: number, ms: number, hit: () => void): void {
    if (!cast.landed) {
      cast.landed = true;
      hit();
    }
    if (elapsed >= ms) this.advance(cast, turn);
  }

  /** 스쳐 베기: 시온을 꿰뚫고 지나간다. 막혀도 멈추지 않는다 */
  private dash(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { time, area } = turn, { body } = this, { character: c, aim } = body, D = S.dash;
    const t = Math.min(1, elapsed / D.strikeMs), share = dashShare(t), step = (share - cast.done!) * D.distance;
    const from = { x: c.x, y: c.y };
    if (!cast.done && share > 0) this.painter.scrape('paw', c, aim, time);
    cast.done = share;
    if (step > 0) body.shift(aim.x * step, aim.y * step, area);
    body.ghost(time);
    if (!cast.landed && turn.strike({ fromX: from.x, fromY: from.y, toX: c.x + aim.x * D.reach, toY: c.y + aim.y * D.reach * 0.7,
      radiusX: D.rx, radiusY: D.ry, dx: aim.x, dy: aim.y, damageScale: D.damageScale, melee: true })) cast.landed = true;
    if (t >= 1) this.advance(cast, turn);
  }

  /** 올려 찢기: 앞발을 쳐올리며 돌을 흩뿌린다. 돌은 숨을 고르는 동안 떨어진다 */
  private upper(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { time, area, opponent } = turn, { body } = this, { character: c, aim } = body, U = S.upper;
    const t = Math.min(1, elapsed / U.strikeMs), step = (t - cast.done!) * U.lunge;
    cast.done = t;
    if (step > 0) body.shift(aim.x * step, aim.y * step, area);
    if (!cast.landed && t >= 0.5) {
      cast.landed = true;
      this.painter.scrape('paw', c, aim, time);
      this.dropRocks('fall', scatterRocks(opponent, body.phase, this.arena, Math.random), time);
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x + aim.x * U.reach, toY: c.y + aim.y * U.reach * 0.7,
        radiusX: U.rx, radiusY: U.ry, dx: aim.x, dy: aim.y, damageScale: U.damageScale, melee: true });
    }
    if (t >= 1) this.advance(cast, turn);
  }

  /** 꼬리 휩쓸기: 몸 둘레 전부. 차지 패링이나 회피로만 막는다 */
  private tail(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { character: c } = this.body, T = S.tail;
    if (!cast.landed && elapsed >= T.strikeMs / 2) {
      cast.landed = true;
      this.painter.scrape('tail', c, this.body.aim, turn.time);
      const { dirX, dirY } = this.toward(turn.opponent);
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x, toY: c.y, radiusX: T.rx, radiusY: T.ry, dx: dirX, dy: dirY,
        damageScale: T.damageScale, push: T.push, melee: true, chargeOnly: true });
    }
    if (elapsed >= T.strikeMs) this.advance(cast, turn);
  }

  /** 내리꽂기: 굳은 자리에 떨어진다 */
  private crash(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { character: c } = this.body;
    this.once(cast, turn, elapsed, S.dive.strikeMs, () => {
      this.airborne = false;
      this.painter.crash(c, turn.time);
      this.blow(turn, 'rock-crash', c, underDive(c, turn.player));
    });
  }

  private spikes(rows: SpikeRows, turn: SkillTurn): void {
    const { player } = turn, middle = rows.from + (Math.floor((player[rows.axis] - rows.from) / rows.width) + 0.5) * rows.width;
    this.blow(turn, 'stone-spikes', rows.axis === 'x' ? { x: middle, y: player.y } : { x: player.x, y: middle }, onSpikes(rows, player));
  }

  private throwShard({ opponent }: SkillTurn): void {
    const { body: { character: c, aim } } = this, H = S.shard, x = c.x + aim.x * 70, y = c.y + aim.y * 42;
    const dx = opponent.x - x, dy = opponent.y - y, length = Math.hypot(dx, dy) || 1;
    this.shards.push({ x, y, dx: dx / length, dy: dy / length, speed: H.speed, gone: 0, range: H.range, scale: H.damageScale, warns: true });
  }

  /** 돌꽃의 고리 하나 */
  private bloom(wave: number, turn: SkillTurn): void {
    const { character: c } = this.body, M = S.storm, { dx, dy } = this.toward(turn.opponent);
    for (const dir of stormDirections(this.body.phase, wave, dx, dy)) {
      this.shards.push({ x: c.x + dir.x * M.from, y: c.y + dir.y * M.from, dx: dir.x, dy: dir.y, speed: M.speed, gone: 0, range: M.range, scale: M.damageScale });
    }
    this.painter.burst('bloom', c, turn.time);
    this.news.push('bloom');
  }

  // ---------------------------------------------------------------- 돌: 떨어지고, 날고, 입고 벗기

  private dropRocks(kind: CladRock['kind'], spots: readonly Vec[], time: number): void {
    const { telegraphMs, gapMs } = S.rock;
    spots.forEach(({ x, y }, i) => this.rocks.push({ x, y, kind, from: time, landsAt: time + telegraphMs + i * gapMs }));
  }

  private landRocks(turn: SkillTurn): void {
    const { rocks } = this, { time, player } = turn;
    for (let i = rocks.length - 1; i >= 0; i--) {
      const rock = rocks[i]!;
      if (time < rock.landsAt) continue;
      rocks.splice(i, 1);
      if (rock.kind === 'fall') this.painter.burst('impact', rock, time);
      else this.painter.rise(rock, time);
      this.blow(turn, rock.kind === 'fall' ? 'rock-rain' : 'stone-spikes', rock, underRock(rock, player));
    }
  }

  private flyShards(turn: SkillTurn): void {
    const { shards } = this, { player } = turn, { rx, ry } = S.shard;
    for (let i = shards.length - 1; i >= 0; i--) {
      const shard = shards[i];
      // 되돌아온 돌조각이 큰 돌을 깨면 남은 돌조각이 한꺼번에 사라진다.
      if (!shard) continue;
      const { x, y } = shard, step = shard.speed * turn.dt;
      shard.x += shard.dx * step;
      shard.y += shard.dy * step;
      shard.gone += step;
      if (shard.warns) this.warnOfShard(shard, turn);
      if (!reachable(player, shard)) {
        if (shard.gone >= shard.range) shards.splice(i, 1);
        continue;
      }
      this.flying = true;
      const hit = turn.strike({ fromX: x, fromY: y, toX: shard.x, toY: shard.y, radiusX: rx, radiusY: ry, dx: shard.dx, dy: shard.dy, damageScale: shard.scale });
      this.flying = false;
      if ((hit || shard.gone >= shard.range) && shards[i] === shard) shards.splice(i, 1);
    }
  }

  /** 날아오는 돌조각이 닿기 직전의 안광 */
  private warnOfShard(shard: CladShard, turn: SkillTurn): void {
    const { player } = turn, ahead = (player.x - shard.x) * shard.dx + (player.y - shard.y) * shard.dy - S.shard.rx;
    const left = (ahead / shard.speed) * 1000;
    if (left > BLOCK.bossGlintLeadMs) return;
    shard.warns = false;
    if (left > 0) turn.glint(shard.x, shard.y - 54, 'parry', left);
  }

  private blow(turn: SkillTurn, kind: HazardKind, from: Vec, hit: boolean): void {
    const { player } = turn, dx = player.x - from.x, dy = player.y - from.y, length = Math.hypot(dx, dy) || 1;
    turn.blow(kind, player.alive && hit, dx / length, dy / length);
  }

  private putMantle(time: number): void {
    this.armor.putMantle();
    this.armor.grain = grainSide(this.heroSide, Math.random());
    this.painter.burst('ring', this.body.character, time);
    this.news.push('mantle-on', 'grain-shown');
  }

  /** 돌꽃을 끝까지 피웠다: 돌을 새로 입고 잠시 지친다 */
  private endStorm(time: number): void {
    this.armor.redress();
    this.painter.crumble(this.body.character, time);
    this.news.push('plates-on');
    this.fall(time, 'spent');
  }

  private chip(time: number, amount: number): void {
    const part = this.armor.mantled ? this.heroSide : this.armor.worn(this.heroSide);
    if (part) this.painter.crack(this.partAt(part), time);
    this.settle(this.armor.chip(this.heroSide, amount), time, false);
  }

  /** 돌이 벗겨졌으면 부서지는 그림과 알림, 다 벗겨졌으면 무너진다 */
  private settle(off: StonePart | 'mantle' | undefined, time: number, shattered: boolean): void {
    if (!off) return;
    this.painter.crumble(off === 'mantle' ? this.body.character : this.partAt(off), time);
    this.news.push(off === 'mantle' ? 'mantle-off' : `${off}-off`);
    if (off === 'mantle') this.fall(time, shattered ? 'shatter' : 'worn');
    else if (this.armor.bare) this.fall(time, 'bare');
  }

  private fall(time: number, why: OpenWhy): void {
    const { cast, body } = this, open = { skill: 'open', openMs: S.openMs[why], why } as const;
    this.stand();
    this.painter.settle();
    // 반격할 틈에 남은 돌이 떨어지지 않게, 하던 공격은 그 자리에서 부서진다.
    for (const rock of this.rocks) this.painter.crumble(rock, time);
    this.rocks.length = 0;
    this.shards.length = 0;
    if (cast) this.next(cast, 'open', time, open);
    else this.begin({ ...open, step: 'open', at: time, beats: [], round: 0, windupMs: 0, parries: 0 }, body.aim.x, body.aim.y);
    body.character.flash(0xfff0c8);
  }

  // ---------------------------------------------------------------- 몸

  /** 땅속에 숨거나 나온다 */
  private hide(cast: CladCast, hidden: boolean): void {
    cast.hidden = hidden;
    this.body.character.setConcealed(hidden);
  }

  /** 숨거나 떠 있던 몸을 땅 위로 되돌린다 */
  private stand(): void {
    const { cast } = this;
    this.airborne = false;
    if (cast) cast.hidden = false;
    this.body.character.setConcealed(false);
    this.painter.stand(this.body.character);
  }

  private look(at: Vec): void {
    const { dx, dy } = this.toward(at);
    if (!dx && !dy) return;
    this.aimAt(dx, dy);
    this.body.sprite?.setMovement(dx, dy);
  }

  private faceHero(x: number, y: number): void {
    const { character: c, aim } = this.body;
    this.heroSide = sideOf(aim, x - c.x, y - c.y);
  }

  /** 타마다 한 번, 닿기 직전의 안광 */
  private glint(cast: CladCast, turn: SkillTurn, left: number, kind: GlintKind, at?: Vec): void {
    // 빨간 안광은 보고 나서 차지 패링을 모을 틈까지 준다.
    const lead = kind === 'parry' ? BLOCK.bossGlintLeadMs : BLOCK.unblockableGlintLeadMs;
    if (cast.glinted || left > lead) return;
    cast.glinted = true;
    const { character: c, aim, stats } = this.body;
    turn.glint(at?.x ?? c.x + aim.x * 55, at?.y ?? c.y - stats.height * 0.55, kind, Math.max(0, left));
  }

  /** 돌이 붙은 자리 (바닥 좌표에서 위로 올린 그림 자리) */
  private partAt(part: StonePart): Vec {
    return this.painter.partAt(part, this.body.character, this.body.aim, this.body.stats.height);
  }

  private showBodyPose(time: number): void {
    const { cast, body: { sprite } } = this;
    if (!sprite) return;
    if (this.risingUntil > 0 && time >= this.risingUntil) {
      this.risingUntil = 0;
      sprite.endPose();
    }
    if (this.opened) return sprite.showPose('clad-exhausted', 0);
    if (!cast) {
      if (this.risingUntil === 0) sprite.endPose();
      return;
    }
    if (cast.step === 'recover') return time - cast.at >= 85 ? sprite.endPose() : undefined;
    const { kind } = cast.beats[cast.round]!, sheet = kind === 'tail' || kind === 'throw' ? 'clad-tail' : 'clad-paw';
    if (cast.step === 'windup') sprite.showPose(sheet, kind === 'dive' ? 1 : 0);
    else if (cast.step === 'strike') sprite.showPose(sheet, kind === 'wave' ? 0 : 1);
    else sprite.showPose('clad-paw', 0);
  }

  destroy(): void {
    this.clear();
    this.painter.destroy();
  }
}
