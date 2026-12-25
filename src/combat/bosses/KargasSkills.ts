import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import {
  HornFire, KARGAS, beyondWall, bounceDir, echoHits, flat, hasWallRoom, hitsEdge, nextKargasSkill, onBurningEdge, ringHits, rockDirections, wallBetween,
  type FireWall, type KargasSkill,
} from '../kargas.ts';
import type { EnemyHit } from '../monsterTypes';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { KargasPainter } from './KargasPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 카르가스가 지금 쓰는 기술. open은 쓰러지거나 휘청여 열린 동안이다 */
export interface KargasCast {
  skill: KargasSkill | 'open';
  step: 'cast' | 'telegraph' | 'echo' | 'windup' | 'run' | 'turn' | 'strike' | 'hold' | 'walk' | 'recover' | 'open';
  at: number;
  /** 네 칸이 다 찬 채로 쓰는 센 기술인지 */
  fury: boolean;
  /** 난무의 몇 번째 타, 돌진의 몇 번째 꺾임, 맞대기의 몇 번째 밀기인지 (0부터) */
  round: number;
  /** 지금 타가 이미 지나갔는지 */
  landed?: boolean;
  /** 이 기술에서 정밀 패링으로 받아 낸 횟수 */
  parries: number;
  /** 일격에 내디딘 거리의 몫 */
  done?: number;
  from?: Vec;
  openMs?: number;
  /** 왜 열렸는지: 뿔이 식음, 돌진이 막힘, 바위에 맞음, 뿔이 부러짐 */
  why?: 'cold' | 'stopped' | 'rock' | 'broken';
  /** 불벽을 언제 세웠고 바위를 몇 번 던졌는지 */
  wallAt?: number;
  throws?: number;
}

/** 날아가는 불바위 */
export interface FireRock extends Vec { dx: number; dy: number; gone: number }

const K = KARGAS;
const FIRST_STEP = { ring: 'cast', flurry: 'windup', charge: 'windup', wall: 'cast', clash: 'cast' } as const;
/** 칼날이나 뿔이 지나간 것으로 치는 때 (strikeMs 안의 비율) */
const CONTACT = 0.6;

/** 잿불 뿔짐승 카르가스 (10장, 규칙은 kargas.ts): 불고리, 엇박 난무, 튕기는 돌진, 불벽과 불바위, 뿔 맞대기 */
export class KargasSkills extends SkillCaster<KargasCast> {
  readonly fire = new HornFire();
  readonly rocks: FireRock[] = [];
  /** 싸움터를 가르는 불벽 (서 있는 동안) */
  wall?: FireWall;
  /** 싸움이 벌어지는 결계 (encounters/Kargas.ts가 정한다) */
  arena?: Arena;
  private readonly painter: KargasPainter;
  private used = 0;
  private usedPhase = 1;
  private clashed = false;
  private edgeTickAt = 0;
  private wallTickAt = 0;

  constructor(body: BossBody, painter: KargasPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number { return K.restMs[this.phaseIndex]; }

  override get grip(): SkillGrip {
    return this.cast?.step === 'open' || this.cast?.step === 'recover' ? OPEN_GRIP : CAST_GRIP;
  }

  /** 쓰러져 열려 있다 */
  get opened(): boolean { return this.cast?.step === 'open' || this.body.stunned; }
  get damageTakenScale(): number { return this.opened ? K.openDamageTaken : 1; }
  /** 결계 가장자리가 타고 있는지: 2페이즈 내내, 뿔이 식어 있는 동안만 꺼진다 */
  get edgeBurning(): boolean { return this.body.phase === 2 && !this.fire.out; }

  start(time: number): void {
    this.readyAt = time + K.firstSkillMs;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { arena, body } = this;
    if (!opponent.alive || !arena) return false;
    if (body.phase !== this.usedPhase) { this.usedPhase = body.phase; this.used = 0; }
    const { character: c } = body;
    const skill = nextKargasSkill({ now: time, readyAt: this.readyAt, distance: flat(c, opponent), phase: body.phase, used: this.used,
      hpRatio: c.hp / c.maxHp, clashed: this.clashed, wallRoom: hasWallRoom(c, opponent, arena) });
    if (!skill) return false;
    this.used++;
    if (skill === 'clash') { this.clashed = true; this.fire.blaze(); }
    const { dx, dy } = this.toward(opponent);
    this.begin({ skill, step: FIRST_STEP[skill], at: time, fury: skill !== 'clash' && this.fire.full, round: 0, parries: 0 }, dx, dy);
    return true;
  }

  /** 기술 사이: 서두르지 않고 똑바로 걸어온다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this, { character: c, stats, sprite } = body, { dx, dy } = this.toward(opponent);
    if (!opponent.alive || flat(c, opponent) <= K.walkStop
      || !body.stepToward(opponent.x, opponent.y, stats.speed * body.speedScale(time) * dt, area, opponent)) {
      c.setMotion(false, dx);
      sprite?.setMovement(dx, dy);
    }
    return true;
  }

  /** 뿔의 불과, 기술이 바닥에 남긴 불: 기술을 쓰지 않는 동안에도 돌아간다 */
  linger(turn: SkillTurn): void {
    const { time, dt, player, signal } = turn, { arena, body, cast } = this;
    if (!arena || !player.alive) return;
    // 불벽에 막혀 있거나 맞붙은 동안은 멀어진 것이 시온의 뜻이 아니다.
    if (cast?.skill !== 'wall' && cast?.skill !== 'clash' && !this.opened && this.fire.stoke(dt * 1000, flat(body.character, player))) signal('horn-lit');
    if (this.edgeBurning && time >= this.edgeTickAt && onBurningEdge(arena, player)) {
      this.edgeTickAt = time + K.edge.tickMs;
      signal('edge-fire', true);
    }
    if (this.wall && time >= this.wallTickAt && beyondWall(this.wall, player) <= K.wall.gap + 6) {
      this.wallTickAt = time + K.wall.tickMs;
      signal('fire-wall', true);
    }
    this.flyRocks(turn);
  }

  /** 정밀 패링: 불이 한 칸 꺼진다. 다 꺼지면 쓰러진다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || !cast || (cast.skill !== 'flurry' && cast.skill !== 'charge' && cast.skill !== 'clash')) return false;
    cast.parries++;
    const out = this.fire.douse();
    this.painter.sparks(this.headAt(), time);
    if (cast.skill === 'clash') {
      // 네 번을 다 받아 내야 뿔이 부러진다. 마지막 한 번이 아니면 계속 밀어붙인다.
      if (cast.parries < K.clash.shoveMs.length) return false;
      this.breakHorn(time);
      return true;
    }
    if (!out) return false;
    this.fall(time, 'cold', K.horn.coldMs);
    return true;
  }

  /** 돌진이 차지 패링에 막혔다: 멈춰 서서 휘청인다 */
  unbound(time: number): boolean {
    if (this.cast?.skill !== 'charge' || this.cast.step !== 'run') return false;
    this.painter.sparks(this.headAt(), time);
    if (this.fire.douse(K.charge.douse)) this.fall(time, 'cold', K.horn.coldMs);
    else this.fall(time, 'stopped', K.charge.stoppedMs);
    return true;
  }

  /** 되돌린 바위에 맞았다: 벽이 뚫리고 크게 휘청인다 */
  reflected(time: number): boolean {
    if (this.cast?.skill !== 'wall' || !this.wall) return false;
    this.painter.sparks(this.headAt(), time);
    if (this.fire.douse()) this.fall(time, 'cold', K.horn.coldMs);
    else this.fall(time, 'rock', K.wall.brokenMs);
    return true;
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, height: body.stats.height, aim: body.aim, facing: body.facing, cast: this.cast, fire: this.fire, rocks: this.rocks,
      wall: this.wall, arena: this.arena, edge: this.edgeBurning, opened: this.opened, phase: body.phase }, time);
  }

  override cancel(time: number): void {
    // 기절로 쓰러진 틈에 끊기면 그대로 일어나지 않는다: 불부터 다시 붙인다.
    if (this.cast?.step === 'open' && this.fire.out) this.fire.rekindle();
    super.cancel(time);
  }

  override clear(): void {
    super.clear();
    this.dropFlames();
    this.painter.clear();
  }

  protected override dropped(): void {
    super.dropped();
    this.dropFlames();
    this.painter.settle();
  }

  protected run(cast: KargasCast, turn: SkillTurn): void {
    const elapsed = turn.time - cast.at;
    this.body.character.setMotion(cast.step === 'run' || cast.step === 'walk', this.body.aim.x);
    if (cast.step === 'open') return this.lieOpen(cast, turn, elapsed);
    if (cast.step === 'recover') {
      if (elapsed >= this.recoverMs(cast)) this.settleDown(cast, turn.time);
      return;
    }
    switch (cast.skill) {
      case 'ring': return this.ring(cast, turn, elapsed);
      case 'flurry': return this.flurry(cast, turn, elapsed);
      case 'charge': return this.charge(cast, turn, elapsed);
      case 'wall': return this.fireWall(cast, turn, elapsed);
      case 'clash': return this.clash(cast, turn, elapsed);
    }
  }

  /** 불고리: 품 안만 남기고 터진다. 2페이즈에는 한 박자 뒤 품 안이 터진다 */
  private ring(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, player } = turn, { character: c } = this.body, R = K.ring, { dirX, dirY } = this.toward(player);
    if (cast.step === 'cast') {
      if (elapsed >= R.castMs) this.next(cast, 'telegraph', time);
      return;
    }
    if (cast.step === 'telegraph') {
      const left = R.telegraphMs[this.phaseIndex] - elapsed;
      this.dodgeGlint(turn, left);
      if (left > 0) return;
      this.painter.burst('ring', c, time);
      if (this.body.phase === 2) this.again(cast, 'echo', time, 0);
      else this.next(cast, 'recover', time);
      turn.blow('fire-ring', player.alive && ringHits(c, player), dirX, dirY);
      return;
    }
    this.dodgeGlint(turn, R.echoMs - elapsed);
    if (elapsed < R.echoMs) return;
    this.painter.burst('echo', c, time);
    this.next(cast, 'recover', time);
    turn.blow('fire-echo', player.alive && echoHits(c, player), dirX, dirY);
  }

  /** 엇박 난무: 마지막 한 방 앞에서 한 박자 쉰다 */
  private flurry(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time } = turn, { body } = this, { character: c, aim } = body, F = K.flurry, blows = F.blows[this.phaseIndex], blow = blows[cast.round]!;
    if (cast.step === 'windup') {
      if (elapsed < blow.windupMs * 0.8) this.trackAim(turn);
      this.parryGlint(turn, blow.windupMs + F.strikeMs * CONTACT - elapsed, 'parry');
      if (elapsed < blow.windupMs) return;
      this.next(cast, 'strike', time, { landed: false, done: 0, from: { x: c.x, y: c.y } });
      body.cueSwing();
      return;
    }
    const t = Math.min(1, elapsed / F.strikeMs);
    this.stepIn(cast, turn, t, blow.lunge);
    if (!cast.landed && t >= CONTACT) {
      cast.landed = true;
      turn.strike(this.horns(cast.from!, F, blow.scale * this.fury(cast), aim));
    }
    if (this.cast !== cast || cast.step !== 'strike' || t < 1) return;
    if (cast.round + 1 < blows.length) this.again(cast, 'windup', time, cast.round + 1);
    else this.next(cast, 'recover', time);
  }

  /** 튕기는 돌진: 결계에 부딪힐 때마다 꺾여 다시 달려온다 */
  private charge(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area, opponent } = turn, { body } = this, { character: c, aim, sprite } = body, C = K.charge;
    if (cast.step === 'windup' || cast.step === 'turn') {
      const whole = cast.step === 'windup' ? C.windupMs[this.phaseIndex] : C.turnMs;
      if (cast.step === 'windup' && elapsed < whole - C.lockMs) this.trackAim(turn);
      this.parryGlint(turn, whole - elapsed, 'charge');
      if (elapsed < whole) return;
      this.next(cast, 'run', time, { landed: false });
      body.cueSwing();
      return;
    }
    const from = { x: c.x, y: c.y }, step = C.speed * dt;
    const moved = step > 0 && body.shift(aim.x * step, aim.y * step, area), gone = Math.hypot(c.x - from.x, c.y - from.y);
    sprite?.setMovement(aim.x, aim.y);
    body.ghost(time);
    if (!cast.landed && turn.strike({ fromX: from.x, fromY: from.y, toX: c.x + aim.x * C.reach, toY: c.y + aim.y * C.reach * 0.7,
      radiusX: C.rx, radiusY: C.ry, dx: aim.x, dy: aim.y, damageScale: C.damageScale * this.fury(cast), melee: true })) cast.landed = true;
    // 받아쳐져 멈췄으면 이미 다른 단계다.
    if (this.cast !== cast || cast.step !== 'run') return;
    const stopped = step > 0 && (!moved || gone < step * 0.4), edge = !!this.arena && hitsEdge(c, aim, this.arena);
    if (!stopped && !edge && elapsed < C.legMs) return;
    if (cast.round >= C.bounces[this.phaseIndex] || !this.arena) {
      this.next(cast, 'recover', time);
      return;
    }
    turn.signal('bounce', false, aim.x, aim.y);
    this.painter.sparks({ x: c.x + aim.x * 60, y: c.y - 40 }, time);
    const next = bounceDir(c, aim, this.arena, opponent);
    this.aimAt(next.x, next.y);
    sprite?.setMovement(next.x, next.y);
    this.again(cast, 'turn', time, cast.round + 1);
  }

  /** 불벽과 불바위: 벽 너머에서 바위를 던진다. 벽은 정한 때까지 선다 */
  private fireWall(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area, opponent, player } = turn, { body } = this, { character: c } = body, W = K.wall;
    if (cast.step === 'cast') {
      const { dirX, dirY } = this.toward(opponent), step = (W.backOff / W.castMs) * dt * 1000;
      if (step > 0) body.shift(-dirX * step, -dirY * step, area);
      this.trackAim(turn);
      if (elapsed < W.castMs) return;
      this.wall = wallBetween(c, player);
      this.next(cast, 'hold', time, { wallAt: time, throws: 0 });
      turn.signal('wall-up');
      return;
    }
    this.trackAim(turn);
    const stood = time - cast.wallAt!, next = cast.throws! * W.throwMs + W.windupMs;
    if (next < W.lastMs - 300) {
      this.parryGlint(turn, next - stood, 'parry');
      if (stood >= next) {
        const directions = rockDirections(c, player, body.phase);
        for (const d of directions) this.rocks.push({ x: c.x + d.x * 60, y: c.y + d.y * 40, dx: d.x, dy: d.y, gone: 0 });
        body.cueSwing();
        this.again(cast, 'hold', time, cast.round);
        cast.throws!++;
      }
    }
    if (stood >= W.lastMs) this.next(cast, 'recover', time);
  }

  /** 뿔 맞대기: 걸어와 맞붙고 네 번 밀어붙인다 */
  private clash(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area, player } = turn, { body } = this, { character: c, aim } = body, C = K.clash;
    if (cast.step === 'cast') {
      this.trackAim(turn);
      if (elapsed >= C.lowerMs) this.next(cast, 'walk', time);
      return;
    }
    if (cast.step === 'walk') {
      this.trackAim(turn);
      const pace = C.walkSpeed * (elapsed > C.chargeAfterMs ? 2.6 : 1) * dt;
      if (player.alive && flat(c, player) > C.contact) body.stepToward(player.x, player.y, pace, area, player);
      else this.again(cast, 'windup', time, 0);
      return;
    }
    if (cast.step === 'windup') {
      const whole = C.shoveMs[cast.round]!;
      this.trackAim(turn);
      // 물러서도 놓아주지 않는다: 맞닿을 때까지 따라붙는다.
      if (flat(c, player) > C.contact) body.stepToward(player.x, player.y, C.walkSpeed * 2 * dt, area, player);
      this.parryGlint(turn, whole + C.strikeMs * CONTACT - elapsed, 'parry');
      if (elapsed < whole) return;
      this.next(cast, 'strike', time, { landed: false, done: 0, from: { x: c.x, y: c.y } });
      body.cueSwing();
      return;
    }
    const t = Math.min(1, elapsed / C.strikeMs);
    this.stepIn(cast, turn, t, C.lunge);
    if (!cast.landed && t >= CONTACT) {
      cast.landed = true;
      turn.strike({ ...this.horns(cast.from!, C, C.damageScale, aim), push: C.push });
    }
    if (this.cast !== cast || cast.step !== 'strike' || t < 1) return;
    if (cast.round + 1 < C.shoveMs.length) this.again(cast, 'windup', time, cast.round + 1);
    else this.next(cast, 'recover', time);
  }

  private lieOpen(cast: KargasCast, { time }: SkillTurn, elapsed: number): void {
    if (elapsed < cast.openMs!) return;
    if (this.fire.out) this.fire.rekindle();
    this.finish(time, 200);
  }

  /** 바위는 벽 너머 시온에게 곧장 날아온다. 받아 내면 그대로 되돌아간다 */
  private flyRocks(turn: SkillTurn): void {
    const { rocks } = this, { speed, range, rx, ry, damageScale } = K.wall.rock, step = speed * turn.dt;
    for (let i = rocks.length - 1; i >= 0; i--) {
      const rock = rocks[i]!, from = { x: rock.x, y: rock.y };
      rock.x += rock.dx * step;
      rock.y += rock.dy * step;
      rock.gone += step;
      const hit = turn.strike({ fromX: from.x, fromY: from.y, toX: rock.x, toY: rock.y, radiusX: rx, radiusY: ry, dx: rock.dx, dy: rock.dy, damageScale });
      // 이 바위가 되돌아가는 중에 벽이 무너져 목록이 비었을 수 있다.
      if ((hit || rock.gone >= range) && rocks[i] === rock) {
        if (!hit) this.painter.sparks(rock, turn.time);
        rocks.splice(i, 1);
      }
    }
  }

  /** 쓰러진다. 하던 기술의 불은 모두 걷힌다 */
  private fall(time: number, why: KargasCast['why'], openMs: number): void {
    const { cast } = this;
    if (!cast) return;
    this.dropFlames();
    this.painter.settle();
    this.body.sprite?.endStrike();
    this.next(cast, 'open', time, { why, openMs });
    this.painter.burst(why === 'cold' || why === 'broken' ? 'cold' : 'stagger', this.body.character, time);
  }

  private breakHorn(time: number): void {
    this.fire.breakHorn();
    this.fall(time, 'broken', K.clash.brokenMs);
  }

  private settleDown(cast: KargasCast, time: number): void {
    if (cast.fury) this.fire.spend();
    this.finish(time, 80);
  }

  private dropFlames(): void {
    this.wall = undefined;
    this.rocks.length = 0;
  }

  /** 예고 안광을 새로 띄울 수 있게 다음 타를 시작한다 */
  private again(cast: KargasCast, step: KargasCast['step'], time: number, round: number): void {
    this.open(cast);
    this.next(cast, step, time, { round, landed: false });
  }

  private stepIn(cast: KargasCast, turn: SkillTurn, t: number, lunge: number): void {
    const { body } = this, { aim, character: c } = body, step = lunge * (t - (cast.done ?? 0));
    cast.done = t;
    // 품에 든 상대를 지나쳐 버리지 않게 코앞에서 멈춘다.
    if (step > 0 && flat(c, turn.opponent) > 90) body.shift(aim.x * step, aim.y * step, turn.area);
  }

  private horns(from: Vec, { reach, rx, ry }: { reach: number; rx: number; ry: number }, damageScale: number, aim: Vec): EnemyHit {
    const { character: c } = this.body;
    return { fromX: from.x, fromY: from.y, toX: c.x + aim.x * reach, toY: c.y + aim.y * reach * 0.7, radiusX: rx, radiusY: ry, dx: aim.x, dy: aim.y, damageScale, melee: true };
  }

  private fury(cast: KargasCast): number { return cast.fury ? K.horn.furyScale : 1; }

  private recoverMs(cast: KargasCast): number {
    return cast.skill === 'open' ? 0 : K[cast.skill].recoverMs;
  }

  private get phaseIndex(): 0 | 1 { return this.body.phase === 2 ? 1 : 0; }

  private headAt(): Vec {
    const { character: c, facing, stats } = this.body;
    return { x: c.x + facing.x * stats.height * 0.38, y: c.y - stats.height * 0.62 + facing.y * 18 };
  }

  private parryGlint(turn: SkillTurn, leftMs: number, kind: 'parry' | 'charge'): void {
    if (leftMs > BLOCK.bossGlintLeadMs) return;
    const { x, y } = this.headAt();
    this.glintOnce(turn, x, y, kind, Math.max(0, leftMs));
  }

  private dodgeGlint(turn: SkillTurn, leftMs: number): void {
    if (leftMs > BLOCK.unblockableGlintLeadMs) return;
    const { x, y } = this.headAt();
    this.glintOnce(turn, x, y, 'dodge', Math.max(0, leftMs));
  }

  /** 임시 그림(곰)의 자세. 전용 원화가 오면 여기만 바꾼다 */
  private showBodyPose(now: number): void {
    const { sprite } = this.body, { cast } = this;
    if (!sprite) return;
    if (this.opened) return sprite.showPose('bear-slam', 3);
    if (!cast || cast.step === 'walk') return sprite.endPose();
    const early = now - cast.at < 220;
    switch (cast.skill) {
      case 'ring': return sprite.showPose('bear-roar', cast.step === 'cast' ? 0 : cast.step === 'telegraph' ? 1 : cast.step === 'recover' ? 3 : 2);
      case 'flurry':
      case 'clash': return sprite.showPose('bear-claw', cast.step === 'strike' ? 2 : cast.step === 'recover' ? 3 : early ? 0 : 1);
      case 'charge': return sprite.showPose('bear-charge', cast.step === 'run' ? 1 + Math.floor((now - cast.at) / 120) % 2 : cast.step === 'recover' ? 3 : 0);
      case 'wall': return sprite.showPose('bear-roar', cast.step === 'cast' ? 0 : early ? 2 : 1);
    }
  }
}
