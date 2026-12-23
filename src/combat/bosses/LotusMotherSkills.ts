import { BLOCK } from '../../config.ts';
import { fanDirections } from '../bossPattern.ts';
import type { BossStrike } from '../bossMoves';
import { LOTUS, insideWhirl, nextLotusSkill, rebloomRetreatDone, type LotusSkill } from '../lotusMother.ts';
import { CAST_GRIP, CHANNEL_GRIP, type BossBody, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import type { LotusBloom, LotusPainter } from './LotusPainter';
import { SkillCaster } from './SkillCaster.ts';

/** 수련 어미가 지금 쓰는 기술 */
export interface LotusCast {
  skill: LotusSkill;
  step: 'cast' | 'telegraph' | 'burst' | 'retreat' | 'sink';
  at: number;
  /** 꽃잎 회오리의 가운데 (예고가 시작될 때 몸 자리로 굳는다) */
  center?: Vec;
  /** 거듭 피어나기: 봉오리를 거둔다고 알렸는지 (한 번만) */
  called?: boolean;
  /** 거둔 봉오리로 체력을 되찾았는지 */
  fueled?: boolean;
}

/** 거듭 피어나는 수련 어미 (5장, 규칙은 lotusMother.ts): 봉오리·꽃가루 화살·꽃잎 회오리, 절반 아래에서 한 번 거듭 피어나기 */
export class LotusMotherSkills extends SkillCaster<LotusCast> {
  /** 연못가에 살아 있는 봉오리 수 (싸움 encounters/LotusMother.ts가 알려 준다) */
  budsAlive = 0;
  protected readonly restMs = LOTUS.skillEveryMs;
  private readonly painter: LotusPainter;
  private last?: LotusSkill;
  private rebloomUsed = false;
  private home?: Vec;
  /** 꽃가루 화살이 날아갈 방향들 */
  private fan: Vec[] = [];

  constructor(body: BossBody, painter: LotusPainter) {
    super(body);
    this.painter = painter;
  }

  start(time: number, home?: Vec): void {
    this.readyAt = time + LOTUS.firstSkillMs;
    this.home = home;
  }

  override get grip(): SkillGrip {
    return this.cast?.skill === 'rebloom' ? CHANNEL_GRIP : CAST_GRIP;
  }

  /** 거듭 피어나기는 연계를 기다리지 않는다 */
  protected override get urgent(): boolean {
    const { hp, maxHp } = this.body.character;
    return !this.rebloomUsed && hp / maxHp <= LOTUS.rebloom.below;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    if (this.waits) return false;
    const { body } = this;
    const { x, y, hp, maxHp } = body.character;
    const { dx, dy } = this.toward(opponent);
    const skill = nextLotusSkill({ phase: body.phase, distance: Math.hypot(dx, dy), now: time, readyAt: this.readyAt,
      rebloomUsed: this.rebloomUsed, hpRatio: hp / maxHp, budsAlive: this.budsAlive, last: this.last });
    if (!skill) return false;
    this.last = skill;
    if (skill === 'rebloom') this.rebloomUsed = true;
    this.begin({ skill, step: skill !== 'rebloom' ? 'cast' : this.home ? 'retreat' : 'sink', at: time }, dx, dy);
    if (skill === 'pollen') {
      this.fan = fanDirections(body.aim.x, body.aim.y, LOTUS.pollen.count, LOTUS.pollen.spreadDeg);
      body.hazards?.showAim(x, y, this.fan, time, time + LOTUS.pollen.windupMs);
    }
    return true;
  }

  /** 거둔 봉오리로 체력을 되찾는다 (싸움이 부른다) */
  regain(amount: number): void {
    if (!this.body.character.alive || amount <= 0) return;
    if (this.cast?.skill === 'rebloom') this.cast.fueled = true;
    this.body.regain(amount);
  }

  /** 봉오리가 피거나 거둬지는 그림. 그림이 없으면 false */
  playBloom(bloom: LotusBloom, x: number, y: number, now: number): boolean {
    return this.body.character.alive && this.painter.play(bloom, x, y, now);
  }

  showStrikePose({ pose }: BossStrike, elapsed: number, windupMs: number, strikeMs: number, returnMs: number): boolean {
    if (pose !== 'sweep') return false;
    const { sprite } = this.body;
    if (elapsed >= windupMs + strikeMs + returnMs) sprite?.endPose();
    else sprite?.showPose('lotus-whirl', elapsed < windupMs * 0.5 ? 0 : elapsed < windupMs ? 1 : elapsed < windupMs + strikeMs ? 2 : 3);
    return true;
  }

  draw(time: number): void {
    const { cast } = this;
    const { character } = this.body;
    const { sinkMs, sinkAlpha } = LOTUS.rebloom;
    const sunk = cast?.step === 'sink' ? (time - cast.at) / sinkMs : undefined;
    const fueled = cast?.called ? cast.fueled : this.budsAlive > 0;
    this.painter.draw(character, sunk !== undefined && fueled ? sunk : undefined, time);
    // 물에 가라앉은 동안 몸이 흐려졌다가 떠오르며 돌아온다.
    const risen = sunk === undefined ? 1 : Math.min(1, Math.max(0, (sunk - 0.82) / 0.18));
    character.sprite.setAlpha(sinkAlpha + (1 - sinkAlpha) * risen);
  }

  override clear(): void {
    super.clear();
    this.painter.clear();
  }

  protected override dropped(): void {
    super.dropped();
    this.painter.hideGather();
  }

  protected run(cast: LotusCast, turn: SkillTurn): void {
    this.body.character.setMotion(false, this.toward(turn.opponent).dx);
    if (cast.skill === 'buds') this.plantBuds(cast, turn);
    else if (cast.skill === 'pollen') this.shootPollen(cast, turn);
    else if (cast.skill === 'whirl') this.whirl(cast, turn);
    else this.rebloom(cast, turn);
  }

  /** 봉오리 낳기: 심는 것은 싸움이 한다 */
  private plantBuds(cast: LotusCast, { time, signal }: SkillTurn): void {
    const { sprite } = this.body;
    const B = LOTUS.buds;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      sprite?.showPose('lotus-buds', elapsed < B.castMs * 0.5 ? 0 : 1);
      if (elapsed < B.castMs) return;
      this.next(cast, 'burst', time);
      signal('buds');
      return;
    }
    sprite?.showPose('lotus-buds', elapsed < 160 ? 2 : 3);
    if (elapsed >= B.recoverMs) this.finish(time, 150);
  }

  /** 꽃가루 화살: 막을 수 있는 원거리 공격이라 금빛 안광으로 패링을 알린다 */
  private shootPollen(cast: LotusCast, turn: SkillTurn): void {
    const { time } = turn;
    const { character: c, hazards, sprite } = this.body;
    const P = LOTUS.pollen;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      sprite?.showPose('lotus-pollen', elapsed < P.windupMs * 0.5 ? 0 : 1);
      const left = P.windupMs - elapsed;
      if (left <= BLOCK.bossGlintLeadMs) this.glintOnce(turn, c.x, this.headY, 'parry', Math.max(0, left));
      if (left > 0) return;
      this.next(cast, 'burst', time);
      turn.struck();
      hazards?.fire(c.x, c.y, this.fan);
      return;
    }
    sprite?.showPose('lotus-pollen', elapsed < 200 ? 2 : 3);
    if (elapsed >= P.recoverMs) this.finish(time, 200);
  }

  /** 꽃잎 회오리: 바닥 범위 공격이라 회피나 범위 밖으로 빠져서만 피한다 */
  private whirl(cast: LotusCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, hazards, sprite } = this.body;
    const W = LOTUS.whirl;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      sprite?.showPose('lotus-whirl', 0);
      if (elapsed < W.castMs) return;
      this.next(cast, 'telegraph', time, { center: { x: c.x, y: c.y } });
      hazards?.startVeil(c.x, c.y, time, W);
      turn.glint(c.x, this.headY, 'dodge', Math.min(W.telegraphMs, BLOCK.unblockableGlintLeadMs));
      return;
    }
    if (cast.step === 'telegraph') {
      sprite?.showPose('lotus-whirl', 1);
      if (elapsed < W.telegraphMs) return;
      this.next(cast, 'burst', time);
      hazards?.burstVeil(time);
      const { dirX, dirY } = this.toward(opponent);
      turn.blow('whirl', opponent.alive && insideWhirl(cast.center!, opponent.x, opponent.y), dirX, dirY);
      return;
    }
    sprite?.showPose('lotus-whirl', elapsed < 260 ? 2 : 3);
    if (elapsed >= W.recoverMs) this.finish(time, 200);
  }

  /** 거듭 피어나기: 제자리로 물러나 가라앉아 살아 있는 봉오리를 거둔다 (거두고 되찾는 것은 싸움이 한다) */
  private rebloom(cast: LotusCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, sprite } = this.body;
    const R = LOTUS.rebloom;
    const elapsed = time - cast.at;
    if (cast.step === 'retreat') {
      if (this.backOff(this.home!, R.retreatSpeed, turn, distance => rebloomRetreatDone(elapsed, distance))) this.next(cast, 'sink', time);
      return;
    }
    if (!cast.called) {
      cast.called = true;
      turn.signal('rebloom');
    }
    const { dx, dy } = this.toward(opponent);
    sprite?.setMovement(dx, dy);
    const t = elapsed / R.sinkMs;
    sprite?.showPose('lotus-rebloom', t < 0.18 ? 0 : t < 0.82 ? 1 : 2);
    if (elapsed < R.sinkMs) return;
    if (cast.fueled) this.playBloom('rebloom-open', c.x, c.y, time);
    this.finish(time, R.recoverMs);
  }

  private get headY(): number {
    const { character, stats } = this.body;
    return character.y - Math.round(stats.height * 0.7);
  }
}
