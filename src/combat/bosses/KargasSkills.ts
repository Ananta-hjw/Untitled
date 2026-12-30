import { BLOCK } from '../../config.ts';
import type { Arena } from '../bossArena.ts';
import {
  HornFire, KARGAS, asideOf, beyondWall, bounceDir, echoHits, fissureLine, flat, flurryBranch, hasWallRoom, hitsEdge, insideLeap,
  nextKargasSkill, offTrail, onBurningEdge, ringHits, ringOrder, rockDirections, siphonSpots, volleyOpenMs, volleySpeed, wallBetween,
  type FireTrail, type FireWall, type KargasSkill,
} from '../kargas.ts';
import type { EnemyHit } from '../monsterTypes';
import { CAST_GRIP, OPEN_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { KargasPainter } from './KargasPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 카르가스가 지금 쓰는 기술. open은 쓰러지거나 휘청여 열린 동안이다 */
export interface KargasCast {
  skill: KargasSkill | 'open';
  step: 'cast' | 'telegraph' | 'echo' | 'windup' | 'run' | 'turn' | 'feint' | 'followup-windup' | 'followup-strike' | 'strike' | 'hold' | 'walk' | 'recover' | 'open';
  at: number;
  /** 네 칸이 다 찬 채로 쓰는 불 먹은 기술인지 */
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
  /** 왜 열렸는지: 뿔이 식음, 돌진이 막힘, 바위에 맞음, 뿔이 부러짐, 잿불 흡수 역류 */
  why?: 'cold' | 'stopped' | 'rock' | 'broken' | 'siphon';
  /** 불벽을 언제 세웠고 바위를 몇 번 던졌는지 */
  wallAt?: number;
  throws?: number;
  /** 되돌아온 바위를 쳐 낸 횟수, 지금 쳐 내기 시작한 때, 쳐 보낸 바위가 닿을 때와 주고받기가 끝난 것으로 치는 때 */
  volleys?: number;
  swatAt?: number;
  arriveAt?: number;
  volleyUntil?: number;
  /** 난무의 마지막이 땅 가르기인지 (마지막 예비 동작에서 정해진다) */
  cleaves?: boolean;
  /** 2페이즈 난무 마지막 타 분기: 근접 치받기(gore) vs 원거리 도약 찍기(leap) */
  branch?: 'gore' | 'leap';
  /** 도약 화염 찍기가 내려앉을 자리 */
  leapTo?: Vec;
  /** 2페이즈 마지막 반사 급제동 페인트 돌진인지 */
  feinted?: boolean;
  /** 잿불 흡수에서 시온이 쳐낸 불씨 수 */
  intercepted?: number;
  /** 잿불 폭풍 중 이번 파동의 불바위를 던졌는지, 반사 적중 횟수 */
  rockThrown?: boolean;
  reflected?: number;
}

/** 날아가는 불바위 (ember가 true면 후속 베기에서 흩어지는 가벼운 불똥) */
export interface FireRock extends Vec { dx: number; dy: number; gone: number; speed: number; ember?: boolean }
/** 잿불 흡수로 끌려오는 불씨 */
export interface SiphonEmber extends Vec { from: Vec }

const K = KARGAS;
const FIRST_STEP = { ring: 'cast', flurry: 'windup', charge: 'windup', wall: 'cast', clash: 'cast', siphon: 'cast', storm: 'cast' } as const;
/** 칼날이나 뿔이 지나간 것으로 치는 때 (strikeMs 안의 비율) */
const CONTACT = 0.6;

/** 잿불 뿔짐승 카르가스 (10장, 규칙은 kargas.ts): 불고리, 엇박 난무, 튕기는 돌진, 불벽과 불바위, 뿔 맞대기 */
export class KargasSkills extends SkillCaster<KargasCast> {
  readonly fire = new HornFire();
  readonly rocks: FireRock[] = [];
  /** 잿불 흡수로 떠 있는 불씨들 */
  readonly embers: SiphonEmber[] = [];
  /** 돌진이 지나간 길과 갈라진 땅의 불. 기술이 끝나도 잠시 남는다 */
  readonly trails: FireTrail[] = [];
  /** 싸움터를 가르는 불벽 (서 있는 동안) */
  wall?: FireWall;
  /** 싸움이 벌어지는 결계 (encounters/Kargas.ts가 정한다) */
  arena?: Arena;
  private readonly painter: KargasPainter;
  private used = 0;
  private usedPhase = 1;
  private clashed = false;
  /** 60%·30% 잿불 폭풍 문턱 준비/사용 여부 */
  private readonly stormArmed = [false, false];
  private readonly stormCrossed = [false, false];
  private edgeTickAt = 0;
  private wallTickAt = 0;
  private trailTickAt = 0;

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
    const { hp, maxHp } = this.body.character;
    if (maxHp > 0) this.armStorms(hp / maxHp);
  }

  private armStorms(hpRatio: number): void {
    K.storm.at.forEach((th, i) => { if (hpRatio > th) this.stormArmed[i] = true; });
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { arena, body } = this;
    if (!opponent.alive || !arena) return false;
    if (body.phase !== this.usedPhase) { this.usedPhase = body.phase; this.used = 0; }
    const { character: c } = body;
    const hpRatio = c.maxHp > 0 ? c.hp / c.maxHp : 1;
    this.armStorms(hpRatio);
    if (time < this.readyAt) return false;
    // 체력 25% 뿔 맞대기가 최우선. 그다음으로 60%·30% 문턱을 넘었을 때 잿불 폭풍을 발동한다.
    const clashDue = !this.clashed && hpRatio <= K.clash.at;
    if (!clashDue) {
      const stormIdx = K.storm.at.findIndex((th, i) => this.stormArmed[i] && !this.stormCrossed[i] && hpRatio <= th);
      if (stormIdx >= 0) {
        for (let i = 0; i <= stormIdx; i++) this.stormCrossed[i] = true;
        const { dx, dy } = this.toward(opponent);
        this.begin({ skill: 'storm', step: 'cast', at: time, fury: false, round: 0, parries: 0, from: { x: c.x, y: c.y }, done: 0, reflected: 0 }, dx, dy);
        return true;
      }
    }
    const skill = nextKargasSkill({ now: time, readyAt: this.readyAt, distance: flat(c, opponent), phase: body.phase, used: this.used,
      hpRatio, clashed: this.clashed, wallRoom: hasWallRoom(c, opponent, arena) });
    if (!skill) return false;
    this.used++;
    if (skill === 'clash') { this.clashed = true; this.fire.blaze(); }
    const { dx, dy } = this.toward(opponent);
    this.begin({ skill, step: FIRST_STEP[skill], at: time, fury: skill !== 'clash' && this.fire.full, round: 0, parries: 0 }, dx, dy);
    return true;
  }

  /** 기술 사이: 멀리 있으면 불꽃 잔상을 남기며 빠르게 파고든다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    const { body } = this, { character: c, stats, sprite } = body, { dx, dy } = this.toward(opponent);
    const dist = flat(c, opponent);
    const surge = dist > 260 ? 1.55 : 1.15;
    if (!opponent.alive || dist <= K.walkStop
      || !body.stepToward(opponent.x, opponent.y, stats.speed * surge * body.speedScale(time) * dt, area, opponent)) {
      c.setMotion(false, dx);
      sprite?.setMovement(dx, dy);
    } else if (dist > 260) {
      body.ghost(time);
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
    this.burnTrails(turn);
    this.flyRocks(turn);
  }

  /** 정밀 패링: 불이 한 칸 꺼진다. 다 꺼지면 쓰러진다. 잿불 흡수 중 불씨를 패링하면 요격으로 센다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (!perfect || !cast) return false;
    if (cast.skill === 'siphon' && cast.step === 'hold') {
      cast.intercepted = (cast.intercepted ?? 0) + 1;
      this.painter.sparks(this.headAt(), time);
      return false;
    }
    if (cast.skill === 'charge' && cast.step === 'run') {
      // 일반 정밀 패링으로 돌진을 막으면 곧장 기절하지 않고 그 자리에서 패링 가능한 후속 반격 1타를 이어 간다.
      this.painter.sparks(this.headAt(), time);
      this.fire.douse();
      // 돌진이 안광을 이미 썼으니 again으로 다시 열어 후속타의 안광도 띄운다.
      this.again(cast, 'followup-windup', time, cast.round);
      return false;
    }
    if (cast.skill === 'charge' && cast.step === 'followup-strike') {
      // 돌진 뒤 이어진 후속 반격까지 정밀 패링으로 받아 내면 비로소 멈춰 서며 크게 열린다.
      this.painter.sparks(this.headAt(), time);
      if (this.fire.douse()) this.fall(time, 'cold', K.horn.coldMs);
      else this.fall(time, 'stopped', K.charge.stoppedMs);
      return true;
    }
    if (cast.skill !== 'flurry' && cast.skill !== 'clash') return false;
    if (cast.skill === 'flurry' && cast.branch === 'gore') return false;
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

  /**
   * 차지 패링 대응:
   * - 돌진(특히 2페이즈 페인트 돌진)을 막아 세우면 휘청이며 불이 크게 꺼진다.
   * - 2페이즈 난무의 근접 치받기(gore)를 차지 패링하면 불 2칸 소거 + 휘청.
   * - 1회성 뿔 맞대기 도중이면 기술을 끊지 않고 한 번 받아 낸 것으로 센다.
   */
  unbound(time: number): boolean {
    const { cast } = this;
    if (!cast) return false;
    if (cast.skill === 'clash') {
      if (cast.step === 'strike') this.parried(time, true);
      return true;
    }
    if (cast.skill === 'siphon' && cast.step === 'hold') {
      cast.intercepted = (cast.intercepted ?? 0) + 1;
      return true;
    }
    if (cast.skill === 'flurry' && cast.branch === 'gore' && (cast.step === 'windup' || cast.step === 'strike')) {
      this.painter.sparks(this.headAt(), time);
      if (this.fire.douse(K.flurry.gore.douse)) this.fall(time, 'cold', K.horn.coldMs);
      else this.fall(time, 'stopped', K.flurry.gore.stoppedMs);
      return true;
    }
    if (cast.skill === 'charge' && (cast.step === 'followup-windup' || cast.step === 'followup-strike')) {
      this.painter.sparks(this.headAt(), time);
      if (this.fire.douse(K.charge.douse)) this.fall(time, 'cold', K.horn.coldMs);
      else this.fall(time, 'stopped', K.charge.stoppedMs);
      return true;
    }
    if (cast.skill !== 'charge' || cast.step !== 'run') return false;
    this.painter.sparks(this.headAt(), time);
    const douse = cast.feinted ? K.charge.feintDouse : K.charge.douse;
    const stoppedMs = cast.feinted ? K.charge.feintStoppedMs : K.charge.stoppedMs;
    if (this.fire.douse(douse)) this.fall(time, 'cold', K.horn.coldMs);
    else this.fall(time, 'stopped', stoppedMs);
    return true;
  }

  /** 되돌아온 바위를 뿔로 다시 쳐 낸다: 불이 한 칸 꺼진다. 마지막 한 칸으로는 쳐 내지 못한다 */
  swatShot(time: number): boolean {
    const { cast } = this;
    if (cast?.skill !== 'wall' || cast.step !== 'hold' || !this.wall) return false;
    if (this.fire.cells <= 1) return false;
    if (cast.swatAt !== undefined) {
      // 2페이즈 2발 동시 반사: 첫 바위를 되치는 동안 두 번째 바위가 닿아도 불을 한 칸 더 끄고, 다 꺼지면 그대로 돌파한다.
      if (this.body.phase >= 2) {
        this.fire.douse();
        this.painter.sparks(this.headAt(), time);
        return !this.fire.out;
      }
      return true;
    }
    this.fire.douse();
    this.rocks.length = 0;
    cast.volleys = (cast.volleys ?? 0) + 1;
    cast.swatAt = time;
    this.painter.sparks(this.headAt(), time);
    return true;
  }

  /** 되돌린 바위에 맞았다: 불벽 중에는 벽이 뚫리고 쓰러지며, 잿불 폭풍 중에는 2발 적중 시 폭풍이 깨지고 쓰러진다 */
  reflected(time: number): boolean {
    const { cast } = this;
    if (cast?.skill === 'storm') {
      this.painter.sparks(this.headAt(), time);
      this.fire.douse(1);
      cast.reflected = (cast.reflected ?? 0) + 1;
      if (cast.reflected >= K.storm.needReflects) this.fall(time, 'rock', K.storm.openMs);
      return true;
    }
    if (cast?.skill !== 'wall' || !this.wall) return false;
    this.painter.sparks(this.headAt(), time);
    this.fire.douse();
    this.painter.breakWall(this.wall, time);
    this.fall(time, 'rock', volleyOpenMs(cast.volleys ?? 0));
    return true;
  }

  draw(time: number): void {
    const { body } = this;
    this.showBodyPose(time);
    this.painter.draw({ body: body.character, sprite: body.sprite, aim: body.aim, cast: this.cast, fire: this.fire, rocks: this.rocks, embers: this.embers, trails: this.trails,
      wall: this.wall, arena: this.arena, edge: this.edgeBurning, phase: body.phase }, time);
  }

  override cancel(time: number): void {
    // 기절로 쓰러진 틈에 끊기면 그대로 일어나지 않는다: 불부터 다시 붙인다.
    if (this.cast?.step === 'open' && this.fire.out) this.fire.rekindle();
    super.cancel(time);
  }

  override clear(): void {
    super.clear();
    this.dropFlames();
    this.trails.length = 0;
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
      case 'siphon': return this.siphon(cast, turn, elapsed);
      case 'storm': return this.storm(cast, turn, elapsed);
    }
  }

  /** 불고리: 품 안만 남기고 터진다. 2페이즈에는 한 박자 뒤 품 안이 터진다. 불을 먹으면 차례가 뒤집힌다 */
  private ring(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, player } = turn, { character: c } = this.body, R = K.ring;
    if (cast.step === 'cast') {
      if (elapsed >= R.castMs) this.next(cast, 'telegraph', time);
      return;
    }
    const left = (cast.step === 'telegraph' ? R.telegraphMs[this.phaseIndex] : R.echoMs) - elapsed;
    this.dodgeGlint(turn, left);
    if (left > 0) return;
    const order = ringOrder(this.body.phase, cast.fury), outer = order[cast.round] === 'outer', { dirX, dirY } = this.toward(player);
    this.painter.burst(outer ? 'ring' : 'echo', c, time);
    if (cast.round + 1 < order.length) this.again(cast, 'echo', time, cast.round + 1);
    else this.next(cast, 'recover', time);
    turn.blow(outer ? 'fire-ring' : 'fire-echo', player.alive && (outer ? ringHits : echoHits)(c, player), dirX, dirY);
  }

  /** 엇박 난무: 마지막 한 방 앞에서 한 박자 쉰다. 불이 가득하면 땅 가르기, 2페이즈 보통 난무는 거리에 따라 뿔 치받기(빨강) vs 도약 찍기(보라)로 분기 */
  private flurry(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, opponent, player, area } = turn, { body } = this, { character: c, aim } = body, F = K.flurry, blows = F.blows[this.phaseIndex], blow = blows[cast.round]!;
    const isLast = cast.round === blows.length - 1;
    if (cast.step === 'windup') {
      if (isLast && cast.cleaves === undefined && cast.branch === undefined) {
        const end = flurryBranch(body.phase, cast.fury, this.fire.full, flat(c, opponent));
        cast.cleaves = end === 'cleave';
        if (end === 'gore' || end === 'leap') cast.branch = end;
      }
      const windupMs = cast.branch === 'gore' ? F.gore.windupMs : cast.branch === 'leap' ? F.leap.windupMs : blow.windupMs;
      if (elapsed < windupMs * (cast.cleaves ? 0.55 : cast.branch === 'leap' ? 0.65 : 0.72)) {
        this.trackAim(turn);
        // 패링 밀침이나 뒷걸음 뒤에도 리듬 연타가 헛치지 않게 준비 동작 초반에 사거리 안으로 한 걸음 좁힌다.
        if (!cast.cleaves && cast.branch !== 'leap' && opponent.alive && flat(c, opponent) > 150) {
          body.stepToward(opponent.x, opponent.y, body.stats.speed * 1.15 * body.speedScale(time) * turn.dt, area, opponent);
        }
        if (cast.branch === 'leap') {
          const dx = opponent.x - c.x, dy = opponent.y - c.y, d = Math.hypot(dx, dy) || 1, jump = Math.min(d, F.leap.maxJump);
          let lx = c.x + dx / d * jump, ly = c.y + dy / d * jump;
          if (this.arena) {
            const nx = (lx - this.arena.x) / this.arena.rx, ny = (ly - this.arena.y) / this.arena.ry, r = Math.hypot(nx, ny);
            if (r > 0.94) { lx = this.arena.x + nx / r * 0.94 * this.arena.rx; ly = this.arena.y + ny / r * 0.94 * this.arena.ry; }
          }
          cast.leapTo = { x: lx, y: ly };
        }
      }
      const left = windupMs + F.strikeMs * CONTACT - elapsed;
      if (cast.cleaves || cast.branch === 'leap') this.dodgeGlint(turn, left);
      else if (cast.branch === 'gore') this.parryGlint(turn, left, 'charge');
      else this.parryGlint(turn, left, 'parry');
      // 카르가스 난무 준비 자세: 몸을 뒤로 당기고 웅크려 다음 박자의 폭발력을 예고한다.
      if (body.sprite) {
        const p = Math.min(1, elapsed / Math.max(1, windupMs));
        const coil = 1 - (1 - p) ** 2;
        const tremble = p > 0.72 ? Math.sin(time / 22) * 3 : 0;
        body.sprite.setPosition?.(-aim.x * 18 * coil + tremble, 6 * coil);
        body.sprite.setScale?.(1 + 0.08 * coil, 1 - 0.1 * coil);
      }
      if (elapsed < windupMs) return;
      this.next(cast, 'strike', time, { landed: false, done: 0, from: { x: c.x, y: c.y } });
      body.cueSwing();
      return;
    }
    const t = Math.min(1, elapsed / F.strikeMs);
    if (cast.branch === 'leap' && cast.leapTo) {
      // 치는 때에 맞춰 표시한 자리에 포물선 도약 후 내려앉는다.
      const landed = Math.min(1, t / CONTACT), step = landed - (cast.done ?? 0);
      const dx = cast.leapTo.x - cast.from!.x, dy = cast.leapTo.y - cast.from!.y;
      cast.done = landed;
      if (step > 0) body.shift(dx * step, dy * step, area);
      const lift = Math.sin(landed * Math.PI) * 112;
      body.sprite?.setPosition?.(0, -lift);
      body.sprite?.setScale?.(0.94 + 0.16 * (1 - Math.sin(landed * Math.PI)), 1.08 - 0.14 * (1 - Math.sin(landed * Math.PI)));
      body.ghost(time);
    } else {
      const lunge = cast.branch === 'gore' ? F.gore.lunge : blow.lunge;
      this.stepIn(cast, turn, t, lunge);
      const snap = Math.sin(Math.min(1, t / CONTACT) * Math.PI);
      body.sprite?.setPosition?.(aim.x * 22 * snap, aim.y * 8 * snap);
      body.sprite?.setScale?.(1 + 0.1 * snap, 1 - 0.08 * snap);
    }
    if (!cast.landed && t >= CONTACT) {
      cast.landed = true;
      if (cast.cleaves) this.cleave(turn);
      else if (cast.branch === 'leap') {
        const { dirX, dirY } = this.toward(player);
        this.painter.burst('leap', cast.leapTo!, time);
        turn.blow('fire-leap', player.alive && insideLeap(cast.leapTo!, player), dirX, dirY);
      } else {
        const scale = cast.branch === 'gore' ? F.gore.scale : blow.scale;
        turn.strike({ ...this.horns(cast.from!, F, scale, aim), chargeOnly: cast.branch === 'gore' });
      }
    }
    if (this.cast !== cast || cast.step !== 'strike' || t < 1) return;
    body.sprite?.setPosition?.(0, 0);
    body.sprite?.setScale?.(1);
    if (cast.round + 1 < blows.length) this.again(cast, 'windup', time, cast.round + 1);
    else this.next(cast, 'recover', time);
  }

  /** 땅 가르기: 겨눈 줄이 한꺼번에 터지고, 갈라진 자리가 잠시 탄다 */
  private cleave(turn: SkillTurn): void {
    const { time, player } = turn, line = fissureLine(this.body.character, this.body.aim, this.arena!), away = asideOf(line, player);
    this.trails.push({ ...line, until: time + K.fissure.burnMs, fissure: true });
    turn.blow('fissure', player.alive && offTrail(line, player) <= K.fissure.halfWidth, away.x, away.y);
  }

  /** 튕기는 돌진: 결계에 부딪힐 때마다 꺾여 다시 달려온다. 2페이즈 마지막 반사 때는 급제동 페인트 후 직선 돌진한다 */
  private charge(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, area, opponent } = turn, { body } = this, { character: c, aim, sprite } = body, C = K.charge;
    if (cast.step === 'followup-windup') {
      const F = C.followup;
      if (elapsed < F.windupMs * 0.65) this.trackAim(turn);
      const left = F.windupMs + F.strikeMs * CONTACT - elapsed;
      this.parryGlint(turn, left, 'parry');
      if (sprite) {
        const p = Math.min(1, elapsed / Math.max(1, F.windupMs));
        const coil = 1 - (1 - p) ** 2;
        const tremble = p > 0.72 ? Math.sin(time / 22) * 3 : 0;
        sprite.setPosition?.(-aim.x * 18 * coil + tremble, 6 * coil);
        sprite.setScale?.(1 + 0.08 * coil, 1 - 0.1 * coil);
      }
      if (elapsed < F.windupMs) return;
      this.next(cast, 'followup-strike', time, { landed: false, done: 0, from: { x: c.x, y: c.y } });
      body.cueSwing();
      return;
    }
    if (cast.step === 'followup-strike') {
      const F = C.followup, t = Math.min(1, elapsed / F.strikeMs);
      this.stepIn(cast, turn, t, F.lunge);
      const snap = Math.sin(Math.min(1, t / CONTACT) * Math.PI);
      sprite?.setPosition?.(aim.x * 22 * snap, aim.y * 8 * snap);
      sprite?.setScale?.(1 + 0.1 * snap, 1 - 0.08 * snap);
      if (!cast.landed && t >= CONTACT) {
        cast.landed = true;
        turn.strike(this.horns(cast.from!, F, F.scale, aim));
        // 후속 반격이 패링에 막히지 않았으면 3갈래 산개 불똥을 흩뿌려 회피 뒤에도 화염 춤의 여운을 남긴다.
        if (this.cast === cast && cast.step === 'followup-strike') {
          const E = C.followupEmbers, base = Math.atan2(aim.y, aim.x), spread = E.spreadDeg * Math.PI / 180;
          for (const offset of [-1, 0, 1]) {
            const a = base + offset * spread, ex = Math.cos(a), ey = Math.sin(a);
            this.rocks.push({ x: c.x + ex * 56, y: c.y + ey * 38, dx: ex, dy: ey, gone: 0, speed: E.speed, ember: true });
          }
          this.painter.sparks(this.headAt(), time);
        }
      }
      if (this.cast !== cast || cast.step !== 'followup-strike' || t < 1) return;
      sprite?.setPosition?.(0, 0);
      sprite?.setScale?.(1);
      if (this.fire.out) this.fall(time, 'cold', K.horn.coldMs);
      else this.next(cast, 'recover', time);
      return;
    }
    if (cast.step === 'windup' || cast.step === 'turn' || cast.step === 'feint') {
      const whole = cast.step === 'windup' ? C.windupMs[this.phaseIndex] : cast.step === 'feint' ? C.feintMs : C.turnMs;
      if (cast.step === 'windup' && elapsed < whole - C.lockMs) this.trackAim(turn);
      if (cast.step === 'turn' && elapsed < whole - C.turnLockMs) {
        const prevX = aim.x, prevY = aim.y;
        this.trackAim(turn);
        if (this.arena && hitsEdge(c, aim, this.arena)) this.aimAt(prevX, prevY);
      }
      if (cast.step === 'feint' && elapsed < whole - C.feintLockMs) {
        const prevX = aim.x, prevY = aim.y;
        this.trackAim(turn);
        if (this.arena && hitsEdge(c, aim, this.arena)) this.aimAt(prevX, prevY);
      }
      const chargeSpeed = cast.step === 'feint' ? C.speed * C.feintSpeedMult : C.speed;
      const travelMs = Math.max(0, flat(c, opponent) - (C.reach + C.rx)) / chargeSpeed * 1000;
      this.parryGlint(turn, whole - elapsed + travelMs, 'parry');
      if (elapsed < whole) return;
      const feinted = cast.step === 'feint';
      this.next(cast, 'run', time, { landed: false, feinted });
      if (cast.fury) this.trails.push({ from: { x: c.x, y: c.y }, to: { x: c.x, y: c.y }, until: time + K.trail.lastMs });
      body.cueSwing();
      return;
    }
    const from = { x: c.x, y: c.y }, speed = cast.feinted ? C.speed * C.feintSpeedMult : C.speed, step = speed * dt;
    const moved = step > 0 && body.shift(aim.x * step, aim.y * step, area), gone = Math.hypot(c.x - from.x, c.y - from.y);
    sprite?.setMovement(aim.x, aim.y);
    body.ghost(time);
    const trail = cast.fury ? this.trails.at(-1) : undefined;
    if (trail) Object.assign(trail, { to: { x: c.x, y: c.y }, until: time + K.trail.lastMs });
    if (!cast.landed) {
      const travelMs = Math.max(0, flat(c, opponent) - (C.reach + C.rx)) / speed * 1000;
      this.parryGlint(turn, travelMs, 'parry');
    }
    if (!cast.landed && turn.strike({ fromX: from.x, fromY: from.y, toX: c.x + aim.x * C.reach, toY: c.y + aim.y * C.reach * 0.7,
      radiusX: C.rx, radiusY: C.ry, dx: aim.x, dy: aim.y, damageScale: C.damageScale, melee: true })) cast.landed = true;
    // 받아쳐져 멈췄으면 이미 다른 단계다.
    if (this.cast !== cast || cast.step !== 'run') return;
    const stopped = step > 0 && (!moved || gone < step * 0.4), edge = elapsed >= 90 && !!this.arena && hitsEdge(c, aim, this.arena);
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
    const nextRound = cast.round + 1;
    if (body.phase === 2 && nextRound === C.bounces[1]) {
      turn.signal('feint-brake', false, next.x, next.y);
      this.again(cast, 'feint', time, nextRound);
    } else {
      this.again(cast, 'turn', time, nextRound);
    }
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
    if (this.volleying(cast, turn)) return;
    const stood = time - cast.wallAt!, next = cast.throws! * W.throwMs + W.windupMs;
    if (next < W.lastMs - 300) {
      const left = next - stood;
      const dist = Math.hypot(player.x - c.x, player.y - c.y);
      const flightMs = Math.max(0, dist - 60 - W.rock.rx) / W.rock.speed * 1000;
      if (left <= BLOCK.bossGlintLeadMs) {
        const { x, y } = this.headAt();
        this.glintOnce(turn, x, y, 'parry', Math.max(0, left) + flightMs);
      }
      if (stood >= next) {
        const directions = rockDirections(c, player, body.phase);
        for (const d of directions) this.rocks.push({ x: c.x + d.x * 60, y: c.y + d.y * 40, dx: d.x, dy: d.y, gone: 0, speed: W.rock.speed });
        body.cueSwing();
        this.again(cast, 'hold', time, cast.round);
        cast.throws!++;
      }
    }
    if (stood >= W.lastMs) this.next(cast, 'recover', time);
  }

  /** 바위를 주고받는 동안: 되돌아온 바위를 쳐 보내고, 다시 받아칠 때까지 벽의 시간도 멈춘다. 주고받는 중이면 true */
  private volleying(cast: KargasCast, turn: SkillTurn): boolean {
    const { time, dt, player } = turn, { character: c } = this.body, V = K.wall.volley;
    if (cast.swatAt !== undefined) {
      cast.wallAt! += dt * 1000;
      if (time - cast.swatAt < V.swatMs) return true;
      const { dx, dy, dirX, dirY } = this.toward(player), speed = volleySpeed(cast.volleys!), rock = { x: c.x + dirX * 60, y: c.y + dirY * 40 };
      this.rocks.push({ ...rock, dx: dirX, dy: dirY, gone: 0, speed });
      this.body.cueSwing();
      // 다음 안광을 띄울 수 있게 다시 연다.
      this.again(cast, 'hold', time, cast.round);
      Object.assign(cast, { swatAt: undefined, arriveAt: time + Math.max(0, Math.hypot(dx, dy) - 60 - K.wall.rock.rx) / speed * 1000, volleyUntil: Infinity });
      turn.signal('volley');
      return true;
    }
    if (cast.volleyUntil === undefined) return false;
    cast.wallAt! += dt * 1000;
    if (this.rocks.length > 0) {
      this.parryGlint(turn, cast.arriveAt! - time, 'parry');
      return true;
    }
    // 바위가 닿았다: 되돌아오고 있을지 모르니 잠깐 기다렸다가, 오지 않으면 다시 던진다.
    if (cast.volleyUntil === Infinity) cast.volleyUntil = time + V.waitMs;
    if (time < cast.volleyUntil) return true;
    cast.volleyUntil = undefined;
    return false;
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

  /** 2페이즈 잿불 흡수: 불씨 3개를 흩뿌린 뒤 뿔로 빨아들인다. 2개 이상 베거나 패링해 쳐내면 흡수가 역류해 크게 휘청인다 */
  private siphon(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, dt, player } = turn, { character: c } = this.body, S = K.siphon;
    if (cast.step === 'cast') {
      this.trackAim(turn);
      if (elapsed < S.castMs || !this.arena) return;
      this.embers.length = 0;
      for (const spot of siphonSpots(c, player, this.arena)) this.embers.push({ x: spot.x, y: spot.y, from: { ...spot } });
      this.body.cueSwing();
      this.next(cast, 'hold', time, { intercepted: 0 });
      return;
    }
    this.trackAim(turn);
    const pulling = elapsed >= S.waitMs;
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const ember = this.embers[i]!, prev = { x: ember.x, y: ember.y };
      const dx = c.x - ember.x, dy = c.y - ember.y, dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist, uy = dy / dist;
      if (pulling) {
        const step = S.speed * dt;
        ember.x += ux * step;
        ember.y += uy * step;
      }
      // 칼질로 불씨를 직접 베어 요격
      if (player.alive && player.isAttacking && flat(ember, player) <= S.cutRadius) {
        this.embers.splice(i, 1);
        cast.intercepted = (cast.intercepted ?? 0) + 1;
        this.painter.burst('ember-cut', ember, time);
        turn.signal('ember-cut');
        continue;
      }
      // 날아오는 불씨를 패링하거나 맞음 (melee: true로 정밀/차지 패링이 parried/unbound를 직접 호출해 intercepted를 올린다)
      if (pulling) {
        const before = cast.intercepted;
        const hit = turn.strike({ fromX: prev.x, fromY: prev.y, toX: ember.x, toY: ember.y, radiusX: S.rx, radiusY: S.ry, dx: ux, dy: uy, damageScale: S.damageScale, melee: true, remoteParry: true });
        if (hit && this.embers[i] === ember) {
          this.embers.splice(i, 1);
          if (cast.intercepted !== before) this.painter.burst('ember-cut', ember, time);
          else this.painter.sparks(ember, time);
          continue;
        }
      }
      // 카르가스 뿔에 흡수됨 → 뿔의 불 +1칸
      if (flat(ember, c) <= S.bodyHit) {
        this.embers.splice(i, 1);
        this.fire.feed(1);
        this.painter.sparks(this.headAt(), time);
        turn.signal('ember-fed');
      }
    }
    if (this.cast !== cast || cast.step !== 'hold') return;
    if (this.embers.length > 0 && elapsed < S.holdMs) return;
    this.embers.length = 0;
    if ((cast.intercepted ?? 0) >= S.needCuts) {
      this.fire.douse(1);
      this.fall(time, 'siphon', S.backfireMs);
    } else {
      this.next(cast, 'recover', time);
    }
  }

  /** 60%·30% 잿불 폭풍: 결계 한가운데로 도약한 뒤 교대 화염 고리와 반사 가능 불바위를 3파 전개한다 */
  private storm(cast: KargasCast, turn: SkillTurn, elapsed: number): void {
    const { time, area, player, opponent } = turn, { body, arena } = this, { character: c } = body, M = K.storm;
    if (!arena) { this.finish(time, 120); return; }
    if (cast.step === 'cast') {
      const t = Math.min(1, elapsed / M.leapMs), step = t - (cast.done ?? 0);
      cast.done = t;
      if (step > 0) body.shift((arena.x - cast.from!.x) * step, (arena.y - cast.from!.y) * step, area);
      const lift = Math.sin(t * Math.PI) * 110;
      body.sprite?.setPosition?.(0, -lift);
      body.ghost(time);
      if (t < 1) return;
      body.sprite?.setPosition?.(0, 0);
      this.painter.burst('leap', c, time);
      this.open(cast);
      this.next(cast, 'telegraph', time, { round: 0, rockThrown: false });
      return;
    }
    this.trackAim(turn);
    const outer = cast.round % 2 === 0;
    const throwAt = M.waveMs * 0.44;
    if (!cast.rockThrown && elapsed >= throwAt) {
      cast.rockThrown = true;
      const { dirX, dirY, dx, dy } = this.toward(opponent);
      const rx = c.x + dirX * 60, ry = c.y + dirY * 40;
      this.rocks.push({ x: rx, y: ry, dx: dirX, dy: dirY, gone: 0, speed: M.rockSpeed });
      const flightMs = Math.max(0, Math.hypot(dx, dy) - 60 - K.wall.rock.rx) / M.rockSpeed * 1000;
      const { x, y } = this.headAt();
      turn.glint(x, y, 'parry', flightMs);
      body.cueSwing();
    }
    if (elapsed < M.waveMs) return;
    const { dirX, dirY } = this.toward(player);
    this.painter.burst(outer ? 'ring' : 'echo', c, time);
    const hit = player.alive && (outer ? ringHits : echoHits)(c, player);
    if (cast.round + 1 < M.waves) {
      this.again(cast, 'telegraph', time, cast.round + 1);
      cast.rockThrown = false;
    } else {
      this.next(cast, 'recover', time);
    }
    turn.blow(outer ? 'fire-ring' : 'fire-echo', hit, dirX, dirY);
  }

  private lieOpen(cast: KargasCast, { time }: SkillTurn, elapsed: number): void {
    if (elapsed < cast.openMs!) return;
    if (this.fire.out) this.fire.rekindle();
    this.finish(time, 200);
  }

  /** 바위(또는 산개 불똥)는 시온에게 날아간다. 받아 내면 그대로 되돌아간다 */
  private flyRocks(turn: SkillTurn): void {
    const { rocks } = this, R = K.wall.rock, E = K.charge.followupEmbers;
    for (let i = rocks.length - 1; i >= 0; i--) {
      const rock = rocks[i]!, from = { x: rock.x, y: rock.y }, step = rock.speed * turn.dt;
      const spec = rock.ember ? E : R;
      rock.x += rock.dx * step;
      rock.y += rock.dy * step;
      rock.gone += step;
      const hit = turn.strike({ fromX: from.x, fromY: from.y, toX: rock.x, toY: rock.y, radiusX: spec.rx, radiusY: spec.ry, dx: rock.dx, dy: rock.dy, damageScale: spec.damageScale,
        projectileArt: rock.ember ? 'kargas-ember' : undefined });
      // 이 바위가 되돌아가는 중에 벽이 무너져 목록이 비었을 수 있다.
      if ((hit || rock.gone >= spec.range) && rocks[i] === rock) {
        if (!hit) this.painter.sparks(rock, turn.time);
        rocks.splice(i, 1);
      }
    }
  }

  /** 바닥에 남은 불: 밟으면 조금씩 데고, 때가 지나면 꺼진다 */
  private burnTrails({ time, player, signal }: SkillTurn): void {
    const { trails } = this;
    for (let i = trails.length - 1; i >= 0; i--) if (time >= trails[i]!.until) trails.splice(i, 1);
    if (time < this.trailTickAt || !trails.some(t => offTrail(t, player) <= K.trail.halfWidth)) return;
    this.trailTickAt = time + K.trail.tickMs;
    signal('fire-trail', true);
  }

  /** 쓰러진다. 하던 기술의 불은 바닥에 남은 것까지 모두 걷힌다 */
  private fall(time: number, why: KargasCast['why'], openMs: number): void {
    const { cast } = this;
    if (!cast) return;
    this.dropFlames();
    this.trails.length = 0;
    this.painter.settle();
    this.body.sprite?.endStrike();
    this.next(cast, 'open', time, { why, openMs });
    const effect = why === 'siphon' ? 'backfire' : why === 'cold' || why === 'broken' ? 'cold' : 'stagger';
    this.painter.burst(effect, this.body.character, time);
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
    this.embers.length = 0;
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

  private recoverMs(cast: KargasCast): number {
    if (cast.cleaves) return K.fissure.stuckMs;
    return cast.skill === 'open' ? 0 : K[cast.skill].recoverMs;
  }

  private get phaseIndex(): 0 | 1 { return this.body.phase === 2 ? 1 : 0; }

  private headAt(): Vec {
    const { character: c, facing, stats } = this.body;
    return { x: c.x + facing.x * stats.height * 0.38, y: c.y - stats.height * 0.62 + facing.y * 18 };
  }

  private parryGlint(turn: SkillTurn, leftMs: number, kind: 'parry' | 'charge'): void {
    const lead = kind === 'charge' ? BLOCK.unblockableGlintLeadMs : BLOCK.bossGlintLeadMs;
    if (leftMs > lead) return;
    const { x, y } = this.headAt();
    this.glintOnce(turn, x, y, kind, Math.max(0, leftMs));
  }

  private dodgeGlint(turn: SkillTurn, leftMs: number): void {
    if (leftMs > BLOCK.unblockableGlintLeadMs) return;
    const { x, y } = this.headAt();
    this.glintOnce(turn, x, y, 'dodge', Math.max(0, leftMs));
  }

  showDefeat(): void {
    this.body.sprite?.showPose(this.fire.broken ? 'kargas-broken' : 'kargas-fallen', 0);
  }

  /** 판정 시각에 맞춰 뿔과 앞발을 내민다. */
  private showBodyPose(now: number): void {
    const { sprite } = this.body, { cast } = this;
    if (!sprite) return;
    if (this.opened || this.body.stunned) {
      sprite.setPosition?.(0, 0);
      sprite.setScale?.(1);
      return this.showDefeat();
    }
    if (!cast || cast.step === 'walk') {
      sprite.setPosition?.(0, 0);
      sprite.setScale?.(1);
      return sprite.endPose();
    }
    if ((cast.skill !== 'flurry' && !(cast.skill === 'storm' && cast.step === 'cast') && !(cast.skill === 'charge' && (cast.step === 'followup-windup' || cast.step === 'followup-strike'))) || cast.step === 'recover') {
      sprite.setPosition?.(0, 0);
      sprite.setScale?.(1);
    }
    const early = now - cast.at < 220;
    switch (cast.skill) {
      case 'ring': return sprite.showPose('kargas-roar', cast.step === 'cast' ? 0 : cast.step === 'telegraph' ? 1 : cast.step === 'recover' ? 3 : 2);
      case 'storm': {
        const elapsed = now - cast.at;
        if (cast.step === 'cast') return sprite.showPose('kargas-storm', elapsed < K.storm.leapMs * 0.26 ? 0 : 1);
        if (cast.step === 'telegraph') {
          const thrownFor = elapsed - K.storm.waveMs * 0.44;
          if (cast.round === 0 && elapsed < 170) return sprite.showPose('kargas-storm', 2);
          if (cast.rockThrown && thrownFor < 220) return sprite.showPose('kargas-storm', 3);
        }
        return sprite.showPose('kargas-roar', cast.step === 'recover' ? 3 : 2);
      }
      case 'flurry': {
        const blows = K.flurry.blows[this.phaseIndex];
        const blow = blows[cast.round];
        const wMs = cast.branch === 'gore' ? K.flurry.gore.windupMs : cast.branch === 'leap' ? K.flurry.leap.windupMs : (blow?.windupMs ?? 500);
        const prep0 = now - cast.at < wMs * 0.45;
        const motion = cast.cleaves || cast.round === blows.length - 1 ? 'kargas-horn' : 'kargas-claw';
        return sprite.showPose(motion, cast.step === 'strike' ? 2 : cast.step === 'recover' ? 3 : prep0 ? 0 : 1);
      }
      case 'clash': return sprite.showPose('kargas-clash', cast.step === 'strike' ? 2 : cast.step === 'recover' ? 3 : early ? 0 : 1);
      case 'charge': {
        if (cast.step === 'followup-windup') {
          const prep0 = now - cast.at < K.charge.followup.windupMs * 0.45;
          return sprite.showPose('kargas-horn', prep0 ? 0 : 1);
        }
        if (cast.step === 'followup-strike') return sprite.showPose('kargas-horn', 2);
        return sprite.showPose('kargas-charge', cast.step === 'run' ? 1 + Math.floor((now - cast.at) / 120) % 2 : cast.step === 'recover' ? 3 : 0);
      }
      case 'wall': return cast.swatAt !== undefined
        ? sprite.showPose('kargas-horn', 2)
        : sprite.showPose('kargas-roar', cast.step === 'cast' ? 0 : early ? 2 : 1);
      case 'siphon': return sprite.showPose('kargas-roar', cast.step === 'cast' ? 0 : cast.step === 'recover' ? 3 : 1);
    }
  }

  destroy(): void {
    this.clear();
    this.painter.destroy();
  }
}
