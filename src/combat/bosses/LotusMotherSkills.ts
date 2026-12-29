import { BLOCK } from '../../config.ts';
import { fanDirections } from '../bossPattern.ts';
import { LOTUS, flatPolar, insideVine, nextLotusSkill, openRing, ringPasses, type LotusSkill, type PetalRing } from '../lotusMother.ts';
import type { BossBody, SkillTurn, Vec } from './BossSkills.ts';
import type { LotusBloom, LotusPainter } from './LotusPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 수련 어미가 지금 쓰는 기술 */
export interface LotusCast {
  skill: LotusSkill;
  step: 'cast' | 'telegraph' | 'burst' | 'recover' | 'spread';
  at: number;
  /** 덩굴이 겨눈 방향 (바닥에 편 각도) */
  aim?: number;
  /** 덩굴을 몇 번째 내리치는지 (0부터) */
  strike?: number;
  ring?: PetalRing;
  /** 고리가 상대를 지나갔는지 (한 번만 본다) */
  passed?: boolean;
  /** 2페이즈 꽃가루 2연발 중 몇 번째 발사인지 (0부터) */
  shot?: number;
  /** 개화 폭풍 파동 번호 (0부터) */
  wave?: number;
}

/** 거듭 피어나는 수련 어미 (5장, 규칙은 lotusMother.ts): 뿌리내린 채 봉오리를 맺고, 봉오리를 다 잃으면 꽃이 열린다 */
export class LotusMotherSkills extends SkillCaster<LotusCast> {
  /** 한 걸음도 움직이지 않고 밀리지도 않는다 */
  readonly rooted = true;
  /** 둘레에 살아 있는 봉오리 자리 (싸움 encounters/LotusMother.ts가 알려 준다) */
  buds: readonly Vec[] = [];
  private readonly painter: LotusPainter;
  private last?: LotusSkill;
  /** 봉오리를 맺은 때. 다 베이거나 거두면 undefined */
  private plantedAt?: number;
  private harvests = 0;
  /** 체력 50% 개화 폭풍을 준비했는지 / 이미 썼는지 */
  private bloomArmed = false;
  private bloomed = false;
  /** 꽃가루 화살이 날아갈 방향들 */
  private fan: Vec[] = [];

  constructor(body: BossBody, painter: LotusPainter) {
    super(body);
    this.painter = painter;
  }

  protected get restMs(): number {
    return LOTUS.restMs[this.phaseIndex];
  }

  /** 꽃잎을 오므려 칼이 들지 않는지. 열린 동안과 기절해 늘어진 동안에는 벌어져 있다 */
  get closed(): boolean {
    return this.cast?.skill !== 'open' && !this.body.stunned;
  }

  /** 봉오리를 맺어 둔 차례인지 */
  get planted(): boolean {
    return this.plantedAt !== undefined;
  }

  start(time: number): void {
    this.readyAt = time + LOTUS.firstSkillMs;
    const { hp, maxHp } = this.body.character;
    if (maxHp > 0 && hp / maxHp > LOTUS.bloom.at) this.bloomArmed = true;
  }

  /** 봉오리가 여문 정도 (0~1, 거둘 수 있을 때만 자란다) */
  ripeness(time: number): number {
    if (this.plantedAt === undefined || this.body.phase < 2 || this.harvests >= LOTUS.harvest.times) return 0;
    return Math.min(1, (time - this.plantedAt) / LOTUS.harvest.ripenMs);
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { character: c, hazards } = this.body;
    const hpRatio = c.maxHp > 0 ? c.hp / c.maxHp : 1;
    if (hpRatio > LOTUS.bloom.at) this.bloomArmed = true;
    const { dx, dy } = this.toward(opponent);
    if (time >= this.readyAt && !this.bloomed && this.bloomArmed && this.body.phase === 2 && this.planted && hpRatio <= LOTUS.bloom.at) {
      this.bloomed = true;
      this.begin({ skill: 'bloom', step: 'cast', at: time, wave: 0 }, dx, dy);
      this.playBloom('rebloom-gather', c.x, c.y, time);
      return true;
    }
    const skill = nextLotusSkill({ now: time, readyAt: this.readyAt, distance: Math.hypot(dx, dy),
      planted: this.planted, ripe: this.ripeness(time) >= 1, last: this.last });
    if (!skill) return false;
    this.last = skill;
    this.begin({ skill, step: 'cast', at: time, strike: 0, shot: 0 }, dx, dy);
    if (skill === 'pollen') {
      const { aim } = this.body;
      this.fan = fanDirections(aim.x, aim.y, LOTUS.pollen.count, LOTUS.pollen.spreadDeg);
      hazards?.showAim(c.x, c.y, this.fan, time, time + LOTUS.pollen.windupMs);
    }
    return true;
  }

  /** 뿌리를 내려 다가가지 않는다: 기술 사이에는 제자리에서 상대를 본다 */
  approach({ opponent }: SkillTurn): boolean {
    this.body.character.setMotion(false, this.toward(opponent).dx);
    return true;
  }

  /** 마지막 봉오리가 베였다: 하던 기술이 끊기고 꽃이 열린다 (싸움이 부른다) */
  blossom(time: number): void {
    this.plantedAt = undefined;
    this.body.dropAttack();
    this.body.hazards?.clearAim();
    this.painter.clearWhirls?.();
    this.open({ skill: 'open', step: 'cast', at: time });
  }

  /** 개화 폭풍 중 반사된 꽃가루 화살이 어미에게 적중하면 폭풍이 끊기고 꽃이 활짝 열린다 */
  reflected(time: number): boolean {
    if (this.cast?.skill !== 'bloom') return false;
    const { character: c } = this.body;
    this.body.dropAttack();
    this.body.hazards?.clearAim();
    this.playBloom('rebloom-open', c.x, c.y, time);
    this.open({ skill: 'open', step: 'cast', at: time });
    return true;
  }

  /** 거둔 봉오리로 체력을 되찾는다 (싸움이 부른다) */
  regain(amount: number): void {
    if (this.body.character.alive && amount > 0) this.body.regain(amount);
  }

  /** 봉오리가 거둬지는 그림. 그림이 없으면 false */
  playBloom(bloom: LotusBloom, x: number, y: number, now: number): boolean {
    return this.body.character.alive && this.painter.play(bloom, x, y, now);
  }

  draw(time: number): void {
    this.painter.draw({ body: this.body.character, cast: this.cast, closed: this.closed, buds: this.buds,
      ripeness: this.ripeness(time), phase: this.body.phase }, time);
  }

  override clear(): void {
    super.clear();
    this.painter.clear();
  }

  protected override dropped(): void {
    super.dropped();
    this.body.hazards?.clearAim();
    this.painter.clearWhirls?.();
  }

  protected run(cast: LotusCast, turn: SkillTurn): void {
    this.body.character.setMotion(false, this.toward(turn.opponent).dx);
    switch (cast.skill) {
      case 'buds': return this.plantBuds(cast, turn);
      case 'open': return this.lieOpen(cast, turn);
      case 'vine': return this.slamVine(cast, turn);
      case 'ring': return this.spreadRing(cast, turn);
      case 'pollen': return this.shootPollen(cast, turn);
      case 'harvest': return this.harvest(cast, turn);
      case 'bloom': return this.bloomStorm(cast, turn);
    }
  }

  /** 봉오리 맺기: 맺는 것은 싸움이 한다 */
  private plantBuds(cast: LotusCast, { time, signal }: SkillTurn): void {
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      if (elapsed < LOTUS.buds.castMs) return;
      this.next(cast, 'recover', time);
      this.plantedAt = time;
      signal('buds');
    } else if (elapsed >= LOTUS.buds.recoverMs) this.finish(time, 100);
  }

  /** 꽃이 열린 동안에는 아무것도 하지 못한다 */
  private lieOpen(cast: LotusCast, { time }: SkillTurn): void {
    const { sprite } = this.body;
    const elapsed = time - cast.at, whole = LOTUS.open.ms[this.phaseIndex];
    sprite?.showPose('lotus-rebloom', elapsed < LOTUS.open.unfoldMs || elapsed > whole - LOTUS.open.unfoldMs ? 1 : 2);
    if (elapsed >= whole) this.finish(time, 100);
  }

  /** 덩굴 내리치기: 시전 동안만 따라 돌고, 부채꼴이 번지기 시작하면 방향이 굳는다 */
  private slamVine(cast: LotusCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c } = this.body;
    const V = LOTUS.vine, strike = cast.strike ?? 0;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      cast.aim = flatPolar(c, opponent.x, opponent.y).angle;
      if (strike === 0 && elapsed < V.castMs) return;
      this.next(cast, 'telegraph', time);
      this.warn(turn, V.telegraphMs[strike === 0 ? 0 : 1]);
    } else if (cast.step === 'telegraph') {
      if (elapsed < V.telegraphMs[strike === 0 ? 0 : 1]) return;
      this.next(cast, 'burst', time);
      const { dirX, dirY } = this.toward(opponent);
      turn.blow('vine', opponent.alive && insideVine(c, cast.aim!, opponent.x, opponent.y), dirX, dirY);
    } else if (cast.step === 'burst') {
      if (elapsed < V.burstMs) return;
      if (strike + 1 < V.strikes[this.phaseIndex]) this.next(cast, 'cast', time, { strike: strike + 1 });
      else this.next(cast, 'recover', time);
    } else if (elapsed >= V.recoverMs) this.finish(time, 100);
  }

  /** 꽃잎 고리: 틈을 먼저 보여 주고, 고리가 결계 끝까지 퍼질 때까지 다른 기술을 쓰지 않는다 */
  private spreadRing(cast: LotusCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c } = this.body;
    const R = LOTUS.ring;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      if (elapsed < R.castMs) return;
      this.next(cast, 'telegraph', time, { passed: false,
        ring: openRing(c, flatPolar(c, opponent.x, opponent.y).angle, this.body.phase, Math.random) });
      this.warn(turn, R.telegraphMs);
    } else if (cast.step === 'telegraph') {
      if (elapsed >= R.telegraphMs) this.next(cast, 'spread', time);
    } else {
      const pass = cast.passed ? undefined : ringPasses(cast.ring!, elapsed, opponent.x, opponent.y);
      if (pass) {
        cast.passed = true;
        const { dirX, dirY } = this.toward(opponent);
        turn.blow('petals', opponent.alive && pass === 'hit', dirX, dirY);
      }
      if (elapsed / 1000 * R.speed >= R.reach) this.finish(time, R.recoverMs);
    }
  }

  /** 꽃가루 화살: 막을 수 있는 원거리 공격이라 금빛 안광으로 패링을 알린다. 2페이즈에는 2연발 뒤 회전 꽃잎 고리로 연계한다 */
  private shootPollen(cast: LotusCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, hazards } = this.body;
    const P = LOTUS.pollen;
    const elapsed = time - cast.at;
    const shot = cast.shot ?? 0;
    const windupMs = shot === 0 ? P.windupMs : P.secondWindupMs;
    if (cast.step === 'cast') {
      const left = windupMs - elapsed;
      if (left <= BLOCK.bossGlintLeadMs) {
        const dist = Math.hypot(opponent.x - c.x, opponent.y - c.y);
        const flightMs = Math.max(0, dist - 36) / P.speed * 1000;
        this.glintOnce(turn, c.x, this.headY, 'parry', Math.max(0, left) + flightMs);
      }
      if (left > 0) return;
      turn.struck();
      hazards?.fire(c.x, c.y, this.fan);
      if (this.body.phase === 2 && shot === 0 && opponent.alive) {
        this.trackAim(turn);
        this.fan = fanDirections(this.body.aim.x, this.body.aim.y, P.count, P.spreadDeg);
        hazards?.showAim(c.x, c.y, this.fan, time, time + P.secondWindupMs);
        this.open(cast);
        this.next(cast, 'cast', time, { shot: 1 });
        return;
      }
      if (this.body.phase === 2 && shot === 1 && opponent.alive) {
        // 2페이즈 2연발 직후 회전 꽃잎 고리로 매끄럽게 이어져 패링→이동 리듬을 만든다.
        cast.skill = 'ring';
        this.open(cast);
        this.next(cast, 'telegraph', time, {
          passed: false,
          ring: openRing(c, flatPolar(c, opponent.x, opponent.y).angle, 2, Math.random),
        });
        this.warn(turn, LOTUS.ring.telegraphMs);
        return;
      }
      this.next(cast, 'recover', time);
    } else if (elapsed >= P.recoverMs) this.finish(time, 100);
  }

  /** 2페이즈 체력 50% 개화 폭풍: 3파 회전 꽃잎 고리 + 1·3파 반사 가능 꽃가루 화살. 화살을 반사해 맞히면 폭풍이 끊기고 꽃이 열린다 */
  private bloomStorm(cast: LotusCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, hazards } = this.body;
    const B = LOTUS.bloom, R = LOTUS.ring, P = LOTUS.pollen;
    const elapsed = time - cast.at;
    const wave = cast.wave ?? 0;
    const firesPollen = wave === 0 || wave === 2;
    if (cast.step === 'cast') {
      if (elapsed < B.castMs) return;
      this.startBloomWave(cast, turn, 0);
      return;
    }
    if (cast.step === 'telegraph') {
      const left = B.telegraphMs - elapsed;
      if (firesPollen && left <= BLOCK.bossGlintLeadMs) {
        const dist = Math.hypot(opponent.x - c.x, opponent.y - c.y);
        const flightMs = Math.max(0, dist - 36) / P.speed * 1000;
        this.glintOnce(turn, c.x, this.headY, 'parry', Math.max(0, left) + flightMs);
      }
      if (left > 0) return;
      this.next(cast, 'spread', time);
      const { x, y } = c;
      this.painter.whirl('spread', x, y, time);
      if (firesPollen) {
        turn.struck();
        hazards?.fire(c.x, c.y, this.fan);
      }
      return;
    }
    if (cast.step === 'spread') {
      const pass = cast.passed ? undefined : ringPasses(cast.ring!, elapsed, opponent.x, opponent.y);
      if (pass) {
        cast.passed = true;
        const { dirX, dirY } = this.toward(opponent);
        turn.blow('petals', opponent.alive && pass === 'hit', dirX, dirY);
      }
      const dist = elapsed / 1000 * R.speed;
      const limit = wave + 1 < B.waves ? B.waveAdvanceDist : R.reach;
      if (dist >= limit) {
        if (wave + 1 < B.waves) this.startBloomWave(cast, turn, wave + 1);
        else this.next(cast, 'recover', time, { ring: undefined });
      }
      return;
    }
    if (elapsed >= B.recoverMs) this.finish(time, 100);
  }

  private startBloomWave(cast: LotusCast, turn: SkillTurn, wave: number): void {
    const { time, opponent } = turn;
    const { character: c, hazards } = this.body;
    const B = LOTUS.bloom, P = LOTUS.pollen;
    this.open(cast);
    this.next(cast, 'telegraph', time, {
      wave,
      passed: false,
      ring: openRing(c, flatPolar(c, opponent.x, opponent.y).angle, 2, Math.random),
    });
    this.painter.whirl('gather', c.x, c.y, time);
    if (wave === 0 || wave === 2) {
      this.trackAim(turn);
      this.fan = fanDirections(this.body.aim.x, this.body.aim.y, P.count, P.spreadDeg);
      hazards?.showAim(c.x, c.y, this.fan, time, time + B.telegraphMs);
    } else {
      this.warn(turn, B.telegraphMs);
    }
  }

  /** 거두기: 끝까지 남은 봉오리를 거둬 되찾는다 (거두고 되찾는 것은 싸움이 한다). 다 베이면 blossom이 끊는다 */
  private harvest(cast: LotusCast, { time, signal }: SkillTurn): void {
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      if (elapsed < LOTUS.harvest.channelMs) return;
      this.next(cast, 'recover', time);
      this.harvests++;
      this.plantedAt = undefined;
      signal('harvest');
      this.playBloom('rebloom-open', this.body.character.x, this.body.character.y, time);
    } else if (elapsed >= LOTUS.harvest.recoverMs) this.finish(time, 100);
  }

  /** 바닥 공격의 보라색 안광: 회피나 빈 자리로 빠져서만 피한다 */
  private warn(turn: SkillTurn, telegraphMs: number): void {
    turn.glint(this.body.character.x, this.headY, 'dodge', Math.min(telegraphMs, BLOCK.unblockableGlintLeadMs));
  }

  private get phaseIndex(): 0 | 1 {
    return this.body.phase === 2 ? 1 : 0;
  }

  private get headY(): number {
    const { character, stats } = this.body;
    return character.y - Math.round(stats.height * 0.7);
  }
}
