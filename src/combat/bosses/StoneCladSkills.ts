import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import type { HazardKind } from '../Enemy';
import { stepAimTracking } from '../enemyTracking.ts';
import {
  STONE_CLAD, StoneArmor, flat, grainSide, nextCladSkill, rainSpots, sideOf, underRock, type CladSkill, type Spot, type StonePart,
} from '../stoneClad.ts';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';
import type { StoneCladPainter } from './StoneCladPainter';

const S = STONE_CLAD;

/** 지금 쓰는 기술. open은 무너진 동안, pant는 큰 돌을 걸친 채 숨을 고르며 결이 드러난 동안이다 */
export interface CladCast {
  skill: CladSkill | 'open' | 'pant';
  step: 'windup' | 'strike' | 'recover' | 'cast' | 'telegraph' | 'walk' | 'open' | 'pant';
  at: number;
  /** 내디딘 거리와, 이번에 쳤는지 */
  ran?: number;
  landed?: boolean;
  /** 돌비가 떨어질 자리와, 떨어진 개수 */
  spots?: readonly Vec[];
  fallen?: number;
  /** 입으러 가는 돌 */
  stone?: GroundStone;
  openMs?: number;
  /** 왜 무너졌는지 */
  why?: 'bare' | 'shatter' | 'worn' | 'parry' | 'tail' | 'missed';
}

/** 바닥에 남은 돌: 껴입으러 오기 전에 칼로 깰 수 있다 */
export interface GroundStone extends Spot { until: number }

/** 「돌을 껴입는 자」 (13장, 규칙은 stoneClad.ts) */
export class StoneCladSkills extends SkillCaster<CladCast> {
  readonly armor = new StoneArmor();
  readonly stones: GroundStone[] = [];
  /** 싸움이 벌어지는 결계 (싸움 encounters/StoneClad.ts가 정한다) */
  arena?: Arena;
  /** 주인공이 선 쪽 */
  private heroSide: StonePart = 'paw';
  private mantleReadyAt = Infinity;
  private risingUntil = 0;
  private readonly used: CladSkill[] = [];
  /** 아직 장면에 알리지 않은 일 (칼이 닿는 순간은 기술의 차례가 아니라 다음 프레임에 알린다) */
  private readonly news: HazardKind[] = [];
  private readonly painter: StoneCladPainter;

  constructor(body: BossBody, painter: StoneCladPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number { return S.restMs[this.body.phase - 1]!; }

  override get grip(): SkillGrip {
    const step = this.cast?.step;
    return step === 'open' || step === 'pant' || step === 'recover' ? OPEN_GRIP : CAST_GRIP;
  }

  /** 무너져 있다 */
  get opened(): boolean { return this.cast?.step === 'open' || this.body.stunned; }

  get damageTakenScale(): number {
    return this.opened ? S.damageTaken.open : this.armor.scale(this.heroSide);
  }

  start(time: number): void {
    this.readyAt = time + S.firstSkillMs;
    this.risingUntil = time + 520;
    this.body.sprite?.showPose('clad-rise', 0);
  }

  choose({ time, opponent }: SkillTurn): boolean {
    if (!opponent.alive) return false;
    const { dx, dy } = this.toward(opponent), { phase } = this.body;
    if (phase === 2 && this.mantleReadyAt === Infinity) this.mantleReadyAt = time + S.mantle.firstMs;
    const skill = nextCladSkill({ now: time, readyAt: this.readyAt, distance: Math.hypot(dx, dy), side: sideOf(this.body.aim, dx, dy), phase,
      armor: this.armor, stones: this.stones.length, mantleReadyAt: this.mantleReadyAt, recent: this.used });
    if (!skill) return false;
    this.used.push(skill);
    if (this.used.length > 4) this.used.shift();
    const { aim } = this.body;
    // 몸은 천천히 돈다: 기술을 시작해도 보던 쪽을 그대로 본다.
    this.begin({ skill, step: skill === 'paw' || skill === 'tail' ? 'windup' : skill === 'wear' ? 'walk' : 'cast', at: time, ran: 0 }, aim.x, aim.y);
    return true;
  }

  /** 기술 사이: 몸을 천천히 돌리며 다가온다. 보통 공격은 하지 않는다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this, { character: c, stats, aim, sprite } = body;
    const { dx, dy } = this.toward(opponent);
    this.turn(opponent, dt, 1);
    const walking = opponent.alive && Math.hypot(dx, dy) > S.walkStop && sideOf(aim, dx, dy) === 'paw';
    c.setMotion(walking, aim.x);
    if (walking) {
      const step = stats.speed * body.speedScale(time) * dt;
      if (!body.shift(aim.x * step, aim.y * step, area)) body.stepToward(opponent.x, opponent.y, step, area, opponent);
      sprite?.setMovement(aim.x, aim.y);
    }
    return true;
  }

  /** 칼이 닿았다: 그쪽 돌이 갈라진다. 칼을 막지는 않는다 (돌이 있으면 피해가 거의 들지 않는다) */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean {
    const { character: c, aim } = this.body;
    this.heroSide = sideOf(aim, heroX - c.x, heroY - c.y);
    this.chip(time, piercing ? S.plate.pierce : S.plate.blade);
    return false;
  }

  /** 파쇄 일격에 맞았다 */
  shattered(time: number): void {
    this.painter.crack(this.partAt(this.heroSide), time);
    this.settle(this.armor.shatter(this.heroSide), time, true);
  }

  /** 앞발을 정밀 패링했다: 앞발의 돌이 크게 갈라지고, 이미 맨발이면 무너진다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || cast?.skill !== 'paw' || cast.step !== 'strike') return false;
    if (!this.armor.mantled && !this.armor.has('paw')) {
      this.fall(time, S.paw.openMs, 'parry');
      return true;
    }
    this.painter.crack(this.partAt('paw'), time);
    this.settle(this.armor.chip('paw', S.plate.parry), time, false);
    return false;
  }

  /** 꼬리를 차지 패링으로 세웠다: 꼬리의 돌이 부서지고 넘어진다 */
  unbound(time: number): boolean {
    if (this.cast?.skill !== 'tail' || (this.cast.step !== 'strike' && this.cast.step !== 'windup')) return false;
    const off = this.armor.chip('tail', this.armor.mantled ? S.plate.parry : S.plate.hp);
    this.settle(off, time, false);
    if (!this.opened) this.fall(time, S.tail.openMs, 'tail');
    return true;
  }

  linger(turn: SkillTurn): void {
    const { time, player } = turn, { character: c, aim } = this.body;
    this.heroSide = sideOf(aim, player.x - c.x, player.y - c.y);
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const stone = this.stones[i]!;
      const cut = player.alive && player.isAttacking && flat(stone, player) <= S.ground.cutRadius;
      if (!cut && time < stone.until) continue;
      this.stones.splice(i, 1);
      this.painter.crumble(stone, time);
      if (cut) this.news.push('stone-cut');
    }
    for (const kind of this.news.splice(0)) turn.signal(kind);
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, height: body.stats.height, aim: body.aim, cast: this.cast, armor: this.armor, stones: this.stones, opened: this.opened }, time);
  }

  override clear(): void {
    super.clear();
    this.body.sprite?.endPose();
    this.stones.length = 0;
    this.painter.clear();
  }

  override cancel(time: number): void {
    super.cancel(time);
    this.armor.grain = undefined;
  }

  protected override dropped(): void {
    super.dropped();
    this.painter.settle();
  }

  protected run(cast: CladCast, turn: SkillTurn): void {
    const { time } = turn, elapsed = time - cast.at;
    this.body.character.setMotion(cast.step === 'walk', this.body.aim.x);
    switch (cast.skill) {
      case 'open': if (elapsed >= cast.openMs!) this.finish(time, 180); return;
      case 'pant': return this.pant(turn, elapsed);
      case 'paw': return this.paw(cast, turn, elapsed);
      case 'tail': return this.tail(cast, turn, elapsed);
      case 'rain': return this.rain(cast, turn, elapsed);
      case 'wear': return this.wear(cast, turn, elapsed);
      case 'tear': return this.tear(cast, turn, elapsed);
      case 'mantle': return this.mantle(cast, turn, elapsed);
    }
  }

  /** 앞발 후려치기: 겨누는 동안만 돌고, 치기 직전에 방향이 굳는다 */
  private paw(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { time, area, opponent, dt } = turn, { body } = this, { character: c, aim } = body, P = S.paw;
    const windupMs = P.windupMs[body.phase - 1]!;
    if (cast.step === 'windup') {
      if (elapsed < windupMs * 0.7) this.turn(opponent, dt, 1.9);
      const left = windupMs + P.strikeMs / 2 - elapsed;
      if (left <= BLOCK.bossGlintLeadMs) this.glintOnce(turn, c.x + aim.x * 55, c.y - body.stats.height * 0.6, 'parry', Math.max(0, left));
      if (elapsed < windupMs) return;
      this.next(cast, 'strike', time, { ran: 0, landed: false });
      body.cueSwing();
      return;
    }
    if (cast.step === 'recover') return this.rest(turn, elapsed, P.recoverMs);
    const t = Math.min(1, elapsed / P.strikeMs), step = P.lunge * t - cast.ran!;
    if (step > 0) {
      body.shift(aim.x * step, aim.y * step, area);
      cast.ran = P.lunge * t;
    }
    if (!cast.landed && t >= 0.5) {
      cast.landed = true;
      this.painter.sweep('paw', c, aim, time);
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x + aim.x * P.reach, toY: c.y + aim.y * P.reach * 0.7,
        radiusX: P.rx, radiusY: P.ry, dx: aim.x, dy: aim.y, damageScale: P.damageScale, melee: true });
    }
    if (this.cast === cast && cast.step === 'strike' && t >= 1) this.next(cast, 'recover', time);
  }

  /** 꼬리 후려치기: 옆과 뒤에 붙은 상대까지 몸 둘레를 휩쓴다. 차지 패링이나 회피로만 막는다 */
  private tail(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { time, opponent } = turn, { body } = this, { character: c, aim } = body, T = S.tail;
    if (cast.step === 'windup') {
      const left = T.windupMs + T.strikeMs / 2 - elapsed;
      if (left <= BLOCK.bossGlintLeadMs) this.glintOnce(turn, c.x - aim.x * 60, c.y - body.stats.height * 0.55, 'charge', Math.max(0, left));
      if (elapsed < T.windupMs) return;
      this.next(cast, 'strike', time, { landed: false });
      body.cueSwing();
      return;
    }
    if (cast.step === 'recover') return this.rest(turn, elapsed, T.recoverMs);
    if (!cast.landed && elapsed >= T.strikeMs / 2) {
      cast.landed = true;
      this.painter.sweep('tail', c, aim, time);
      const { dirX, dirY } = this.toward(opponent);
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x, toY: c.y, radiusX: T.rx, radiusY: T.ry, dx: dirX, dy: dirY,
        damageScale: T.damageScale, push: T.push, melee: true, chargeOnly: true });
    }
    if (this.cast === cast && cast.step === 'strike' && elapsed >= T.strikeMs) this.next(cast, 'recover', time);
  }

  /** 돌비: 자리가 굳은 뒤 하나씩 떨어진다. 마지막 몇 개는 깨지지 않고 바닥에 남는다 */
  private rain(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { time, opponent, player, dt } = turn, { body } = this, R = S.rain;
    if (cast.step === 'cast') {
      this.turn(opponent, dt, 1);
      if (elapsed < R.castMs) return;
      const spots = this.arena ? rainSpots(opponent, body.phase, this.arena, Math.random) : [{ x: opponent.x, y: opponent.y }];
      this.next(cast, 'telegraph', time, { spots, fallen: 0 });
      return;
    }
    if (cast.step === 'recover') return this.rest(turn, elapsed, R.recoverMs);
    const spots = cast.spots!, fallen = cast.fallen!;
    const landsAt = R.telegraphMs + fallen * R.gapMs, spot = spots[fallen];
    if (fallen === 0 && elapsed >= R.telegraphMs - BLOCK.unblockableGlintLeadMs) {
      this.glintOnce(turn, body.character.x, body.character.y - body.stats.height * 0.9, 'dodge', R.telegraphMs - elapsed);
    }
    if (!spot) { this.next(cast, 'recover', time); return; }
    if (elapsed < landsAt) return;
    cast.fallen = fallen + 1;
    const dx = player.x - spot.x, dy = player.y - spot.y, length = Math.hypot(dx, dy) || 1;
    turn.blow('rock-rain', player.alive && underRock(spot, player.x, player.y), dx / length, dy / length);
    this.painter.impact(spot, time);
    if (body.phase === 1 && spots.length - fallen <= R.leave) this.leave(spot, time);
  }

  private leave(spot: Vec, time: number): void {
    if (this.stones.length >= S.ground.max) this.stones.shift();
    this.stones.push({ x: spot.x, y: spot.y, until: time + S.ground.lifeMs });
  }

  /** 돌 입기: 가장 가까운 돌로 가서 벗겨진 곳에 붙인다. 가는 동안이나 붙이는 동안 그 돌이 깨지면 헛디딘다 */
  private wear(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area } = turn, { body } = this, { character: c, aim } = body, W = S.wear;
    if (cast.step === 'recover') return this.rest(turn, elapsed, W.recoverMs);
    cast.stone ??= [...this.stones].sort((a, b) => flat(a, c) - flat(b, c))[0];
    const { stone } = cast;
    if (!stone || !this.stones.includes(stone)) return this.fall(time, W.stumbleMs, 'missed');
    // 노린 돌은 붙일 때까지 저절로 부서지지 않는다.
    stone.until = Math.max(stone.until, time + 400);
    if (cast.step === 'walk') {
      this.turn(stone, dt, 3);
      if (flat(stone, c) <= W.reach) { this.next(cast, 'cast', time); return; }
      if (elapsed >= W.giveUpMs) { this.finish(time, 160); return; }
      body.stepToward(stone.x, stone.y, W.speed * body.speedScale(time) * dt, area);
      body.sprite?.setMovement(aim.x, aim.y);
      return;
    }
    if (elapsed < W.castMs) return;
    this.stones.splice(this.stones.indexOf(stone), 1);
    this.putOn(cast, time);
  }

  /** 땅에서 돌을 뜯어낸다: 오래 걸리는 틈 */
  private tear(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    if (cast.step === 'recover') return this.rest(turn, elapsed, S.tear.recoverMs);
    if (elapsed >= S.tear.castMs) this.putOn(cast, turn.time);
  }

  private putOn(cast: CladCast, time: number): void {
    const part = this.armor.wear();
    if (part) this.painter.ring(this.partAt(part), time);
    this.news.push('stone-worn');
    this.next(cast, 'recover', time);
  }

  /** 큰 돌을 통째로 걸친다 */
  private mantle(cast: CladCast, turn: SkillTurn, elapsed: number): void {
    if (cast.step === 'recover') return this.rest(turn, elapsed, S.wear.recoverMs);
    if (elapsed < S.mantle.castMs) return;
    this.armor.putMantle();
    this.painter.ring(this.body.character, turn.time);
    this.news.push('mantle-on');
    this.next(cast, 'recover', turn.time);
  }

  /** 기술을 마친 뒤의 숨 고르기. 큰 돌을 걸쳤으면 결이 드러난다 */
  private rest({ time }: SkillTurn, elapsed: number, ms: number): void {
    if (elapsed < ms) return;
    if (!this.armor.mantled) { this.finish(time, 80); return; }
    this.armor.grain = grainSide(this.heroSide, Math.random());
    this.news.push('grain-shown');
    this.next(this.cast!, 'pant', time, { skill: 'pant' });
  }

  private pant({ time }: SkillTurn, elapsed: number): void {
    if (elapsed < S.mantle.pantMs) return;
    this.armor.grain = undefined;
    this.finish(time, 80);
  }

  private chip(time: number, amount: number): void {
    if (this.armor.mantled || this.armor.has(this.heroSide)) this.painter.crack(this.partAt(this.heroSide), time);
    this.settle(this.armor.chip(this.heroSide, amount), time, false);
  }

  /** 막 벗겨진 돌의 뒤처리: 알리고, 다 벗겨졌으면 무너진다 */
  private settle(off: StonePart | 'mantle' | undefined, time: number, shattered: boolean): void {
    if (!off) return;
    this.painter.crumble(off === 'mantle' ? this.body.character : this.partAt(off), time);
    this.news.push(off === 'mantle' ? 'mantle-off' : `${off}-off`);
    if (off === 'mantle') {
      const openMs = shattered ? S.openMs.shatter : S.openMs.worn;
      this.mantleReadyAt = time + openMs + S.mantle.againMs;
      this.fall(time, openMs, shattered ? 'shatter' : 'worn');
    } else if (this.armor.bare) this.fall(time, S.openMs.bare, 'bare');
  }

  private fall(time: number, openMs: number, why: CladCast['why']): void {
    const { cast, body } = this;
    this.painter.settle();
    if (cast) this.next(cast, 'open', time, { skill: 'open', openMs, why });
    else this.begin({ skill: 'open', step: 'open', at: time, openMs, why }, body.aim.x, body.aim.y);
    body.character.flash(0xfff0c8);
  }

  /** 몸을 상대 쪽으로 천천히 돌린다 */
  private turn(at: Vec, dt: number, rate: number): void {
    const { aim, character: c, sprite } = this.body;
    if (dt <= 0) return;
    const next = stepAimTracking(aim, at.x - c.x, at.y - c.y, dt, S.turnRate * rate);
    aim.x = next.x;
    aim.y = next.y;
    sprite?.setMovement(aim.x, aim.y);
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
    if (!cast) return;
    if (cast.skill === 'paw' || cast.skill === 'tail') {
      if (cast.step === 'recover' && time - cast.at >= 85) sprite.endPose();
      else sprite.showPose(`clad-${cast.skill}`, cast.step === 'windup' ? 0 : 1);
    } else if (cast.skill === 'open' || cast.skill === 'pant') sprite.showPose('clad-exhausted', 0);
    else if (cast.step === 'walk' || cast.step === 'recover') sprite.endPose();
    else sprite.showPose('clad-paw', 0);
  }
}
