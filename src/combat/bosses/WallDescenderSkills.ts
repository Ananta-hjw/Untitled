import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import type { GlintKind } from '../ImpactEffects';
import {
  WALL_DECKS, WALL_DESCENDER, WALL_PHRASES, drawWallSkill, hazeOrder, hazeSpots, isPressed, isWallBeat, lampsDue, plungeHeight, runToEdge, underPlunge, wallSpot,
  type Spot, type WallBeat, type WallFall, type WallSkill,
} from '../wallDescender.ts';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';
import type { WallDescenderPainter } from './WallDescenderPainter';

const W = WALL_DESCENDER;

/** 지금 쓰는 기술. open은 무너진 동안이다 */
export interface WallCast {
  skill: WallSkill | 'open';
  /** 벽으로 뛰어오르고(climb) 타마다 겨누고(windup) 친다(strike). 벽에 남았으면 내려선 뒤(drop) 숨을 고른다 */
  step: 'climb' | 'windup' | 'strike' | 'drop' | 'recover' | 'open';
  at: number;
  beats: readonly WallBeat[];
  /** 몇 번째 타인지 (0부터) */
  round: number;
  /** 정밀 패링으로 받아 낸 앞발의 수 */
  parries: number;
  /** 되돌려 맞힌 돌의 수 */
  returned: number;
  /** 벽에 붙어 있다 */
  onWall: boolean;
  glinted?: boolean;
  landed?: boolean;
  from?: Vec;
  to?: Vec;
  /** 이 단계에서 나아간 몫 */
  done?: number;
  /** 이 단계를 시작할 때 몸이 뜬 높이 */
  fromUp?: number;
  /** 돌진의 길이 */
  run?: number;
  /** 내리꽂기의 자리가 굳은 뒤 시온이 그 안에 있었던 마지막 때 */
  threatAt?: number;
  /** 아지랑이의 세 몸, 달려드는 차례, 진짜 몸 */
  bodies?: readonly Spot[];
  order?: readonly number[];
  real?: number;
  /** 가짜가 노리는 자리 */
  mark?: Vec;
  openMs?: number;
  why?: WallFall;
  /** 이번 무너짐을 카이렌이 눌렀다 */
  pressed?: boolean;
}

/** 날아가는 돌 */
export interface WallStone extends Vec { dx: number; dy: number; gone: number; warns: boolean }

const reachable = (hero: Vec, stone: Vec): boolean => Math.abs(hero.x - stone.x) < 220 && Math.abs(hero.y - stone.y) < 170;
/** 굳은 자리에서 이 안에 벗어났어야 아슬아슬하게 피한 것이다 (ms) */
const NARROW_MS = 420;

/** 「벽을 내려온 자」 (15장, 규칙은 wallDescender.ts) */
export class WallDescenderSkills extends SkillCaster<WallCast> {
  readonly stones: WallStone[] = [];
  /** 싸움이 벌어지는 결계와, 불빛에 끌려 뛰어내릴 자리 (싸움 encounters/WallDescender.ts가 정한다) */
  arena?: Arena;
  lamp?: Vec;
  /** 벽에 붙은 발이 닿는 줄 (월드 y). 없으면 늘 같은 높이로 뜬다 */
  wallLine?: number;
  /** 카이렌이 더 눌러 줄 수 있는 횟수 */
  presses: number = W.presses;
  /** 땅에서 뜬 높이 (그림이 읽는다) */
  up = 0;
  private deck: WallSkill[] = ['claws', 'gravel'];
  private deckPhase = 1;
  private last?: WallSkill;
  private lamps = 0;
  /** 되돌린 돌이 날아가는 동안에는 벽에 붙은 몸도 맞는다 */
  private returningUntil = 0;
  /** 지금 돌이 닿는지 묻는 중이다 (패링이 몸이 아니라 돌을 받았다) */
  private flying = false;
  private readonly painter: WallDescenderPainter;

  constructor(body: BossBody, painter: WallDescenderPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number { return W.restMs[this.phaseIndex]; }
  private get phaseIndex(): 0 | 1 { return this.body.phase === 2 ? 1 : 0; }

  override get grip(): SkillGrip {
    const step = this.cast?.step;
    return step === 'open' || step === 'recover' ? OPEN_GRIP : CAST_GRIP;
  }

  get opened(): boolean { return this.cast?.step === 'open' || this.body.stunned; }
  /** 신호대의 불이 켜져 있는지: 절벽 위로 달아난 놈을 부르는 동안 */
  get lampLit(): boolean {
    const { cast } = this;
    if (cast?.skill !== 'lamp') return cast?.why === 'dazzled';
    return cast.step === 'windup' ? this.clock - cast.at >= W.lamp.litMs : cast.step !== 'climb';
  }
  /** 벽에 붙어 있는 동안 올려다볼 머리 쪽 */
  get perch(): Vec | undefined {
    const { cast } = this, { x, y } = this.body.character;
    return cast?.onWall && cast.beats[cast.round]?.kind !== 'plunge' && cast.skill !== 'lamp' ? { x, y: y - this.up - W.wall.look } : undefined;
  }
  /** 땅의 y에 선 몸이 벽에 붙으면 뜨는 높이 */
  readonly wallUp = (y: number): number => this.wallLine === undefined ? W.wall.up : Math.max(W.wall.up * 0.6, y - this.wallLine);

  get untouchable(): boolean { return this.up > 40 && this.clock >= this.returningUntil; }
  get damageTakenScale(): number { return this.opened ? W.damageTaken.open : W.damageTaken.ground; }
  /** 마지막으로 본 시각 (untouchable은 시각을 받지 않는다) */
  private clock = 0;
  /** 등장 착지 자세 유지 기한 */
  private entryUntil = 0;

  start(time: number): void {
    this.clock = time;
    this.readyAt = time + W.firstSkillMs;
    this.entryUntil = time + 420;
    this.body.sprite?.showPose('descender-fall', 0);
  }

  choose(turn: SkillTurn): boolean {
    const { time, opponent } = turn, { body } = this, { character: c } = body;
    if (!opponent.alive || time < this.readyAt) return false;
    if (body.phase !== this.deckPhase) { this.deckPhase = body.phase; this.deck = []; }
    const due = lampsDue(c.hp / c.maxHp);
    let skill: WallSkill;
    if (due > this.lamps) {
      this.lamps = due;
      skill = 'lamp';
    } else skill = this.last = drawWallSkill(this.deck, WALL_DECKS[this.phaseIndex], this.last, Math.random);
    const tables = WALL_PHRASES[skill][this.phaseIndex], beats = tables[Math.min(tables.length - 1, Math.floor(Math.random() * tables.length))]!;
    const { dx, dy } = this.toward(opponent);
    this.begin({ skill, step: 'windup', at: time, beats, round: 0, parries: 0, returned: 0, onWall: false }, dx, dy);
    if (isWallBeat(beats[0]!.kind)) this.climb(this.cast!, turn);
    else this.aim(this.cast!, turn, 0);
    return true;
  }

  /** 기술 사이의 짧은 틈: 상대를 노려보며 다가선다. 보통 공격은 하지 않는다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this, { character: c, stats, sprite } = body, { dx, dy } = this.toward(opponent);
    this.aimAt(dx, dy);
    if (!opponent.alive || Math.hypot(dx, dy / 0.6) <= W.walkStop
      || !body.stepToward(opponent.x, opponent.y, stats.speed * body.speedScale(time) * dt, area, opponent)) {
      c.setMotion(false, dx);
      sprite?.setMovement(dx, dy);
    }
    return true;
  }

  /** 앞발을 정밀 패링했다. 모두 받아 내면 휘청인다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || !cast || this.flying || cast.step !== 'strike' || cast.beats[cast.round]!.kind !== 'claw') return false;
    if (++cast.parries < cast.beats.length) return false;
    this.fall(time, 'parried');
    return true;
  }

  /** 차지 패링으로 세웠다: 벽을 박찬 돌진은 그 자리에 묶인다. 돌을 쳐 낸 것은 몸을 세우지 못한다 */
  unbound(time: number): boolean {
    const { cast } = this;
    if (this.flying) return true;
    if (!cast || cast.step !== 'strike' && cast.step !== 'windup') return false;
    const { kind } = cast.beats[cast.round]!;
    if (kind === 'claw') this.fall(time, 'parried');
    else if ((kind === 'rush' || kind === 'haze') && cast.step === 'strike') {
      this.up = 0;
      this.fall(time, 'stopped');
    }
    return true;
  }

  /** 받아친 돌은 곧장 저에게 돌아온다 */
  shotParried(time: number): Vec {
    this.returningUntil = time + W.gravel.returnMs;
    return this.body.character;
  }

  reflected(time: number): boolean {
    const { cast } = this;
    if (this.opened) return false;
    this.painter.burst('stone', { x: this.body.character.x, y: this.body.character.y - this.up }, time);
    this.body.character.flash(0xffeaa8);
    if (!cast || ++cast.returned < W.gravel.returns) return false;
    this.fall(time, 'returned');
    return true;
  }

  /** 내리꽂히는 순간 굴러서 비켜 갔다 (싸움이 회피를 보고 부른다). 아슬아슬했으면 땅에 처박힌다 */
  evaded(time: number): boolean {
    const { cast } = this;
    if (!cast || cast.step !== 'strike' || cast.beats[cast.round]!.kind !== 'plunge' || time - (cast.threatAt ?? -Infinity) > NARROW_MS) return false;
    this.fall(time, 'buried');
    return true;
  }

  linger(turn: SkillTurn): void {
    this.clock = turn.time;
    this.flyStones(turn);
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, height: body.stats.height, aim: body.aim, cast: this.cast, up: this.up, stones: this.stones,
      arena: this.arena, wallUp: this.wallUp, opened: this.opened }, time);
  }

  override clear(): void {
    super.clear();
    this.up = 0;
    this.body.sprite?.endPose();
    this.stones.length = 0;
    this.painter.clear();
  }

  override cancel(time: number): void {
    super.cancel(time);
    this.stones.length = 0;
  }

  protected override dropped(): void {
    super.dropped();
    this.up = 0;
    this.body.sprite?.endPose();
    this.painter.settle();
  }

  protected run(cast: WallCast, turn: SkillTurn): void {
    const elapsed = turn.time - cast.at;
    this.body.character.setMotion(false, this.body.aim.x);
    switch (cast.step) {
      case 'open':
        this.up = (cast.fromUp ?? 0) * Math.max(0, 1 - (elapsed / 240) ** 2);
        if (elapsed >= cast.openMs!) this.finish(turn.time, 140);
        return;
      case 'recover': if (elapsed >= W.recoverMs[this.phaseIndex]) this.finish(turn.time, 60); return;
      case 'climb': return this.climbing(cast, turn, elapsed);
      case 'drop': return this.dropping(cast, turn, elapsed);
      case 'windup': return this.windup(cast, turn, elapsed);
      case 'strike': return this.strike(cast, turn, elapsed);
    }
  }

  // ---------------------------------------------------------------- 타와 타를 잇기

  /** 벽으로 뛰어오른다. 아지랑이면 진짜 몸이 붙을 자리로 간다 */
  private climb(cast: WallCast, turn: SkillTurn): void {
    const { character: c } = this.body, { opponent } = turn, arena = this.arena;
    let to: Vec = arena ? wallSpot(arena, opponent.x) : { x: c.x, y: c.y };
    if (cast.skill === 'haze' && arena) {
      const { order, real } = hazeOrder(Math.random), bodies = hazeSpots(arena, opponent.x);
      Object.assign(cast, { bodies, order, real });
      to = bodies[real]!;
    }
    this.painter.burst('dust', c, turn.time);
    this.next(cast, 'climb', turn.time, { from: { x: c.x, y: c.y }, to, fromUp: this.up, onWall: true });
  }

  private climbing(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    const t = Math.min(1, elapsed / W.wall.climbMs), eased = t * t * (3 - 2 * t);
    this.leapTo(cast, eased);
    this.up = cast.fromUp! + (this.wallUp(cast.to!.y) - cast.fromUp!) * eased + 110 * Math.sin(Math.PI * t);
    if (t < 1) return;
    this.painter.burst('stone', { x: this.body.character.x, y: this.body.character.y - this.up }, turn.time);
    this.aim(cast, turn, cast.round);
  }

  /** from에서 to로 뛰어넘는다 (공중이라 장애물에 걸리지 않는다) */
  private leapTo({ from, to }: WallCast, share: number): void {
    this.body.character.placeAt(from!.x + (to!.x - from!.x) * share, from!.y + (to!.y - from!.y) * share);
  }

  /** 이번 타를 겨누기 시작한다 */
  private aim(cast: WallCast, turn: SkillTurn, round: number): void {
    cast.round = round;
    this.look(turn.opponent);
    this.next(cast, 'windup', turn.time, { glinted: false, landed: false, done: 0, fromUp: this.up, threatAt: undefined });
  }

  /** 타를 마쳤다 */
  private advance(cast: WallCast, turn: SkillTurn): void {
    if (this.cast !== cast || cast.step !== 'strike') return;
    const realRan = cast.skill === 'haze' && cast.order![cast.round] === cast.real;
    if (!realRan && cast.round + 1 < cast.beats.length) return this.aim(cast, turn, cast.round + 1);
    if (!cast.onWall) return this.next(cast, 'recover', turn.time);
    const { x, y } = this.body.character;
    this.next(cast, 'drop', turn.time, { from: { x, y }, to: this.footing({ x, y: y + W.wall.stand }, turn), fromUp: this.up });
  }

  private dropping(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    const t = Math.min(1, elapsed / W.wall.dropMs);
    this.leapTo(cast, t);
    this.up = cast.fromUp! * (1 - t * t);
    if (t < 1) return;
    cast.onWall = false;
    this.painter.burst('dust', this.body.character, turn.time);
    this.next(cast, 'recover', turn.time);
  }

  // ---------------------------------------------------------------- 겨누기

  private windup(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    const { opponent } = turn, { kind, windupMs } = cast.beats[cast.round]!, { character: c } = this.body;
    switch (kind) {
      case 'claw':
        this.closeIn(turn, elapsed < windupMs * 0.74);
        this.glint(cast, turn, windupMs + W.claw.strikeMs / 2 - elapsed, 'parry');
        break;
      case 'rush':
        if (cast.onWall && elapsed < windupMs - W.rush.lockMs) this.crawl(turn);
        if (elapsed < windupMs - W.rush.lockMs) this.look(opponent);
        this.glint(cast, turn, windupMs + this.contactMs(c, opponent) - elapsed, 'charge');
        break;
      case 'haze':
        if (cast.order![cast.round] === cast.real) {
          if (elapsed < windupMs - W.rush.lockMs) this.look(opponent);
          this.glint(cast, turn, windupMs + this.contactMs(c, opponent) - elapsed, 'charge');
        } else if (elapsed < windupMs - W.rush.lockMs || !cast.mark) cast.mark = { x: opponent.x, y: opponent.y };
        break;
      case 'plunge': this.hover(cast, turn, elapsed, windupMs, opponent); break;
      case 'lamp': this.lure(cast, turn, elapsed, windupMs); break;
      case 'gravel':
        this.crawl(turn);
        this.look(opponent);
        break;
    }
    if (elapsed < windupMs) return;
    this.launch(cast, turn, kind);
  }

  private launch(cast: WallCast, turn: SkillTurn, kind: WallBeat['kind']): void {
    const { x, y } = this.body.character, dash = kind === 'rush' || kind === 'haze';
    const run = dash ? this.arena ? Math.max(180, runToEdge(this.arena, { x, y }, this.body.aim)) : 700 : 0;
    this.next(cast, 'strike', turn.time, { landed: false, done: 0, from: { x, y }, fromUp: this.up, run });
    if (kind !== 'plunge' && kind !== 'lamp') this.body.cueSwing();
    // 돌 뿌리기처럼 치는 순간이 하나뿐인 타는 곧바로 친다.
    this.strike(cast, turn, 0);
  }

  private contactMs(from: Vec, foe: Vec): number {
    return Math.max(0, Math.hypot(foe.x - from.x, foe.y - from.y) - W.rush.rx) / W.rush.speed * 1000;
  }

  /** 벽을 타고 시온의 위로 기어간다 */
  private crawl({ dt, opponent, time }: SkillTurn): void {
    if (!this.arena) return;
    const { character: c } = this.body, gap = opponent.x - c.x, step = Math.min(Math.abs(gap), W.wall.crawlSpeed * this.body.speedScale(time) * dt);
    if (step < 0.5) return;
    const at = wallSpot(this.arena, c.x + Math.sign(gap) * step);
    c.placeAt(at.x, at.y);
    this.up = this.wallUp(at.y);
  }

  /** 겨누는 동안 빠르게 미끄러져 코앞까지 파고든다 */
  private closeIn(turn: SkillTurn, tracking: boolean): void {
    if (!tracking) return;
    const { opponent, dt, area, time } = turn, { body } = this, { character: c } = body;
    this.look(opponent);
    const away = Math.hypot(opponent.x - c.x, (opponent.y - c.y) / 0.6), step = Math.min(W.claw.closeSpeed * body.speedScale(time) * dt, away - W.claw.stopAt);
    if (step <= 0) return;
    body.shift(body.aim.x * step, body.aim.y * step, area);
    if (step > 3) body.ghost(time);
  }

  /** 튀어 올라 그림자로 쫓다가 마지막에 자리를 굳힌다 */
  private hover(cast: WallCast, turn: SkillTurn, elapsed: number, windupMs: number, foe: Vec): void {
    const P = W.plunge, { character: c } = this.body, left = windupMs - elapsed;
    this.up = plungeHeight(cast.fromUp!, elapsed, windupMs);
    if (elapsed > P.hopMs * 0.5 && left > P.lockMs) {
      // 벽에서 막 뛴 첫 타는 멀리 있는 시온까지 한 번에 건너뛰고, 그 뒤로는 걸음보다 느리게 쫓는다.
      const { dx, dy } = this.toward(foe), away = Math.hypot(dx, dy);
      const speed = Math.max(P.followSpeed, cast.onWall ? (away - 60) / Math.max(0.05, (left - P.lockMs) / 1000) : 0);
      const step = Math.min(away, speed * turn.dt);
      if (away > 1) c.placeAt(c.x + (dx / away) * step, c.y + (dy / away) * step);
      this.look(foe);
    }
    if (left > P.lockMs) return;
    if (cast.onWall) {
      cast.onWall = false;
      const at = this.footing(c, turn);
      c.placeAt(at.x, at.y);
    }
    if (underPlunge(c, turn.player)) cast.threatAt = turn.time;
    this.glint(cast, turn, left, 'dodge', { x: c.x, y: c.y - 40 });
  }

  /** 절벽 위로 달아났다가, 신호대에 불이 켜지면 불빛으로 뛰어내린다 */
  private lure(cast: WallCast, turn: SkillTurn, elapsed: number, windupMs: number): void {
    const { character: c } = this.body, { up, lockMs, fallMs } = W.plunge, left = windupMs - elapsed;
    this.up = left > fallMs ? cast.fromUp! + (up - cast.fromUp!) * Math.min(1, elapsed / 420) : plungeHeight(up, elapsed, windupMs);
    if (left > lockMs) return;
    if (cast.onWall) {
      cast.onWall = false;
      const at = this.footing(this.lamp ?? c, turn);
      c.placeAt(at.x, at.y);
    }
    this.glint(cast, turn, left, 'dodge', { x: c.x, y: c.y - 40 });
  }

  // ---------------------------------------------------------------- 치기

  private strike(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    switch (cast.beats[cast.round]!.kind) {
      case 'claw': return this.claw(cast, turn, elapsed);
      case 'rush': return this.rush(cast, turn, elapsed);
      case 'haze': return cast.order![cast.round] === cast.real ? this.rush(cast, turn, elapsed) : this.feint(cast, turn, elapsed);
      case 'plunge': return this.crash(cast, turn, elapsed);
      case 'lamp': return this.crash(cast, turn, elapsed);
      case 'gravel':
        if (!cast.landed) { cast.landed = true; this.throwStone(turn); }
        if (elapsed >= (cast.round + 1 < cast.beats.length ? W.gravel.strikeMs : W.gravel.lingerMs)) this.advance(cast, turn);
    }
  }

  private claw(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    const { time, area } = turn, { body } = this, { character: c, aim } = body, C = W.claw;
    const t = Math.min(1, elapsed / C.strikeMs), step = (t - cast.done!) * C.lunge;
    cast.done = t;
    if (step > 0) body.shift(aim.x * step, aim.y * step, area);
    if (!cast.landed && t >= 0.5) {
      cast.landed = true;
      this.painter.claw(c, aim, cast.round, time);
      turn.strike({ fromX: c.x, fromY: c.y, toX: c.x + aim.x * C.reach, toY: c.y + aim.y * C.reach * 0.7,
        radiusX: C.rx, radiusY: C.ry, dx: aim.x, dy: aim.y, damageScale: C.damageScale, melee: true });
    }
    if (t >= 1) this.advance(cast, turn);
  }

  /** 벽을 박차고 결계 끝까지 가로지른다. 맞든 막히든 멈추지 않고, 차지 패링만이 세운다 */
  private rush(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    const { time } = turn, { body } = this, { character: c, aim } = body, R = W.rush;
    const before = { x: c.x, y: c.y }, share = Math.min(1, (elapsed * R.speed) / 1000 / cast.run!);
    cast.onWall = false;
    c.placeAt(cast.from!.x + aim.x * cast.run! * share, cast.from!.y + aim.y * cast.run! * share);
    this.up = cast.fromUp! * Math.max(0, 1 - share / R.descendShare);
    body.ghost(time);
    if (!cast.landed && turn.strike({ fromX: before.x, fromY: before.y, toX: c.x, toY: c.y, radiusX: R.rx, radiusY: R.ry, dx: aim.x, dy: aim.y,
      damageScale: R.damageScale, push: R.push, melee: true, chargeOnly: true })) cast.landed = true;
    if (share < 1 || this.cast !== cast || cast.step !== 'strike') return;
    this.up = 0;
    const at = this.footing(c, turn);
    c.placeAt(at.x, at.y);
    this.painter.burst('stone', c, time);
    this.advance(cast, turn);
  }

  /** 아지랑이의 가짜가 달려 나가 흩어진다. 맞지 않는다 */
  private feint(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    if (elapsed >= W.haze.fakeMs) this.advance(cast, turn);
  }

  /** 굳은 자리에 떨어진다. 불빛에 끌려 떨어졌으면 눈이 부셔 비틀거린다 */
  private crash(cast: WallCast, turn: SkillTurn, elapsed: number): void {
    const { character: c } = this.body, { player, time } = turn;
    this.up = 0;
    if (!cast.landed) {
      cast.landed = true;
      this.painter.crash(c, time);
      const { dirX, dirY } = this.toward(player);
      turn.blow('wall-plunge', player.alive && underPlunge(c, player), dirX, dirY);
      if (this.cast !== cast || cast.step !== 'strike') return;
    }
    if (elapsed < W.plunge.strikeMs) return;
    if (cast.skill === 'lamp') this.fall(time, 'dazzled');
    else this.advance(cast, turn);
  }

  private throwStone({ opponent }: SkillTurn): void {
    const { character: c } = this.body, x = c.x, y = c.y + 30, dx = opponent.x - x, dy = opponent.y - y, length = Math.hypot(dx, dy) || 1;
    this.stones.push({ x, y, dx: dx / length, dy: dy / length, gone: 0, warns: true });
  }

  private flyStones(turn: SkillTurn): void {
    const { stones } = this, { player } = turn, G = W.gravel;
    for (let i = stones.length - 1; i >= 0; i--) {
      const stone = stones[i];
      if (!stone) continue;
      const { x, y } = stone, step = G.speed * turn.dt;
      stone.x += stone.dx * step;
      stone.y += stone.dy * step;
      stone.gone += step;
      if (stone.warns) this.warnOf(stone, turn);
      let hit = false;
      if (reachable(player, stone)) {
        this.flying = true;
        hit = turn.strike({ fromX: x, fromY: y, toX: stone.x, toY: stone.y, radiusX: G.rx, radiusY: G.ry, dx: stone.dx, dy: stone.dy, damageScale: G.damageScale });
        this.flying = false;
      }
      if ((hit || stone.gone >= G.range) && stones[i] === stone) stones.splice(i, 1);
    }
  }

  /** 날아오는 돌이 닿기 직전의 안광 */
  private warnOf(stone: WallStone, turn: SkillTurn): void {
    const { player } = turn, ahead = (player.x - stone.x) * stone.dx + (player.y - stone.y) * stone.dy - W.gravel.rx;
    const left = (ahead / W.gravel.speed) * 1000;
    if (left > BLOCK.bossGlintLeadMs) return;
    stone.warns = false;
    if (left > 0) turn.glint(stone.x, stone.y - 54, 'parry', left);
  }

  /** 무너진다. 벽이나 하늘에 있었으면 떨어지고, 카이렌에게 남은 몫이 있으면 눌러 준다 */
  private fall(time: number, why: WallFall): void {
    const { cast, body } = this, pressed = isPressed(why) && this.presses > 0;
    if (pressed) this.presses--;
    const open = { skill: 'open', why, pressed, openMs: W.openMs[why] + (pressed ? W.pressMs : 0), fromUp: this.up, onWall: false } as const;
    this.painter.settle();
    this.stones.length = 0;
    if (pressed) this.painter.press(body.character, time, open.openMs);
    if (cast) this.next(cast, 'open', time, open);
    else this.begin({ ...open, step: 'open', at: time, beats: [], round: 0, parries: 0, returned: 0 }, body.aim.x, body.aim.y);
    body.character.flash(0xfff0c8);
  }

  // ---------------------------------------------------------------- 몸

  /** 발을 디딜 수 있는 자리: 막혔으면 결계 한가운데 쪽으로 조금씩 옮긴다 */
  private footing({ x, y }: Vec, { area }: SkillTurn): Vec {
    const middle = this.arena ?? this.body.character;
    const dx = middle.x - x, dy = middle.y - y, away = Math.hypot(dx, dy) || 1;
    for (let step = 0; step < Math.min(360, away); step += 12) {
      const at = { x: x + (dx / away) * step, y: y + (dy / away) * step };
      if (area.contains(at.x, at.y)) return at;
    }
    return { x, y };
  }

  private look(at: Vec): void {
    const { dx, dy } = this.toward(at);
    if (!dx && !dy) return;
    this.aimAt(dx, dy);
    this.body.sprite?.setMovement(dx, dy);
  }

  /** 타마다 한 번, 닿기 직전의 안광 */
  private glint(cast: WallCast, turn: SkillTurn, left: number, kind: GlintKind, at?: Vec): void {
    const lead = kind === 'parry' ? BLOCK.bossGlintLeadMs : BLOCK.unblockableGlintLeadMs;
    if (cast.glinted || left > lead) return;
    cast.glinted = true;
    const { character: c, aim, stats } = this.body;
    turn.glint(at?.x ?? c.x + aim.x * 55, at?.y ?? c.y - this.up - stats.height * 0.45, kind, Math.max(0, left));
  }

  private showBodyPose(time: number): void {
    const { cast, body: { sprite } } = this;
    if (!sprite) return;
    if (this.entryUntil > 0 && time >= this.entryUntil) {
      this.entryUntil = 0;
      sprite.endPose();
    }
    if (this.opened) { sprite.showPose('descender-fallen', 0); return; }
    if (!cast) {
      if (this.entryUntil === 0) sprite.endPose();
      return;
    }
    const elapsed = time - cast.at, kind = cast.beats[cast.round]?.kind;
    if (cast.step === 'recover') {
      if (elapsed >= 120) sprite.endPose();
      else sprite.showPose('descender-lunge', 2);
    } else if (cast.step === 'climb' || cast.step === 'drop') sprite.showPose('descender-lunge', 1);
    else if (kind === 'claw') sprite.showPose('descender-claw', cast.step === 'windup' ? 0 : elapsed < W.claw.strikeMs * 0.8 ? 1 : 2);
    else if (kind === 'rush' || kind === 'haze') sprite.showPose('descender-lunge', cast.step === 'windup' ? 0 : 1);
    else if (kind === 'gravel') sprite.showPose('descender-claw', cast.step === 'windup' ? 0 : 1);
    else sprite.showPose(cast.step === 'strike' ? 'descender-lunge' : 'descender-fall', cast.step === 'strike' ? 2 : 0);
  }

  destroy(): void {
    this.clear();
    this.painter.destroy();
  }
}
