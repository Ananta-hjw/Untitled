import { BLOCK, VERTICAL_SPEED_RATIO } from '../../config.ts';
import type { BossStrikeFx } from '../BossStrikeFx';
import type { EnemyHit } from '../monsterTypes';
import {
  GARDENER, caughtRising, chooseRipples, draggedDistance, insideDrop, insideSpout, nextGardenSkill, rainDrops,
  type GardenSkill, type Ripples,
} from '../undyingGardener.ts';
import { CAST_GRIP, CHANNEL_GRIP, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';

/** 정원지기가 지금 쓰는 기술 (combat/GardenSkills.ts가 물웅덩이와 예고를 그린다) */
export interface GardenCast {
  skill: GardenSkill;
  /** 숨기: sink → ripple → rise → (들키면) caught. 채찍: cast → strike → burst, 패링당하면 dragged */
  step: 'cast' | 'telegraph' | 'channel' | 'burst' | 'sink' | 'ripple' | 'rise' | 'caught' | 'strike' | 'dragged';
  at: number;
  ripples?: Ripples;
  drops?: Vec[];
  /** 도미노 물방울 비: 지금까지 터진 방울 수와 방금 터진 방울 자리 */
  burstIndex?: number;
  lastDrop?: Vec;
  /** 채찍이 상대가 있을 자리를 지나갔는지 (한 번만 친다) */
  landed?: boolean;
  /** 물 밖으로 끌려온 거리 */
  slid?: number;
  /** 회복 시도: 물을 불렀다고 알렸는지 (한 번만) */
  called?: boolean;
}

/** 무방비로 드러난 동안: 맞으면 움찔한다 */
const OPEN_GRIP: SkillGrip = { ...CAST_GRIP, flinches: true };
/** 채찍 그림이 가슴이 아니라 상대의 몸 높이로 뻗게 하는 비율 */
const WHIP_HEIGHT = 0.62;

/** 시들지 않는 정원지기 (3장, 규칙은 undyingGardener.ts): 물에 녹아 옮겨 다니며 긴 채찍과 물방울 비를 쓴다 */
export class UndyingGardenerSkills extends SkillCaster<GardenCast> {
  /** 녹아들 수 있는 고인 물 (싸움 encounters/UndyingGardener.ts가 알려 준다) */
  pools: readonly Vec[] = [];
  /** 비 장막이 끝나는 때 (장면이 비를 그리고 젖은 땅을 남긴다) */
  downpourUntil = 0;
  healUsed = false;
  /** 물에서 물로만 옮겨 다닌다 */
  readonly rooted = true;
  private downpourReadyAt = 0;
  private last?: GardenSkill;

  protected get restMs(): number {
    return GARDENER.restMs[this.phaseIndex];
  }

  start(time: number): void {
    this.readyAt = time + GARDENER.firstSkillMs;
  }

  override get grip(): SkillGrip {
    if (this.cast?.skill === 'heal') return CHANNEL_GRIP;
    return this.cast?.step === 'caught' || this.cast?.step === 'dragged' ? OPEN_GRIP : CAST_GRIP;
  }

  /** 몸이 물에 다 녹아 보이지 않는지 */
  get hidden(): boolean {
    return this.cast?.step === 'ripple';
  }

  /** 물에 녹은 동안에는 칼이 닿지 않는다 */
  get untouchable(): boolean {
    return this.hidden;
  }

  /** 채찍이 겨눈 방향 (바닥의 예고 줄을 그린다) */
  get lashAim(): Vec {
    return this.body.aim;
  }

  get strikePose(): 'whip' | undefined {
    return this.cast?.step === 'strike' ? 'whip' : undefined;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { hp, maxHp } = this.body.character;
    const { dx, dy } = this.toward(opponent);
    const skill = nextGardenSkill({ phase: this.body.phase, distance: Math.hypot(dx, dy), now: time, readyAt: this.readyAt,
      healUsed: this.healUsed, hpRatio: hp / maxHp, downpourReadyAt: this.downpourReadyAt, pools: this.pools.length > 1, last: this.last });
    if (!skill) return false;
    this.last = skill;
    if (skill === 'heal') this.healUsed = true;
    this.begin({ skill, step: skill === 'melt' ? 'sink' : skill === 'heal' ? 'channel' : 'cast', at: time }, dx, dy);
    return true;
  }

  /** 걸어서 다가가지 않는다: 물 위에 선 채 상대를 본다 */
  approach({ opponent }: SkillTurn): boolean {
    const { dx, dy } = this.toward(opponent);
    this.body.character.setMotion(false, dx);
    this.body.sprite?.setMovement(dx, dy);
    return true;
  }

  /** 뻗은 채찍을 받아쳤다: 줄기째 물 밖으로 끌려 나온다 */
  parried(time: number, perfect: boolean): boolean {
    const { cast } = this;
    if (cast?.skill !== 'whip' || cast.step !== 'strike' || !perfect) return false;
    this.next(cast, 'dragged', time, { slid: 0 });
    this.body.clearStrikeFx();
    return true;
  }

  /** 물에 녹는 만큼 몸이 내려앉고, 굵은 비 속에서는 흐려진다 */
  draw(time: number): void {
    const { character: c } = this.body;
    const melted = this.melted(time);
    c.setConcealed(melted >= 1);
    c.sprite.setAlpha((time < this.downpourUntil && !this.exposed ? GARDENER.downpour.bodyAlpha : 1) * (1 - melted ** 3));
    if (this.cast?.skill === 'melt') c.sprite.setScale(1 + 0.35 * melted, Math.max(0.02, 1 - melted));
  }

  /** 채찍은 연계의 물줄기 그림으로 그린다 */
  paintCast(fx: BossStrikeFx, time: number): boolean {
    const { cast } = this;
    if (cast?.skill !== 'whip' || (cast.step !== 'strike' && cast.step !== 'burst')) return false;
    const { character: c, aim, stats } = this.body;
    const W = GARDENER.whip, whole = W.strikeMs + W.recoverMs * 0.6;
    const elapsed = time - cast.at + (cast.step === 'burst' ? W.strikeMs : 0);
    // 그림은 세로를 눌러 그리므로, 겨눈 방향을 미리 펴서 실제로 치는 줄과 겹치게 한다.
    fx.whip(c.x, c.y, stats.height * WHIP_HEIGHT, { x: aim.x, y: aim.y / VERTICAL_SPEED_RATIO }, elapsed / whole, W.strikeMs * W.contact / whole, 1, W.reach);
    return true;
  }

  override clear(): void {
    super.clear();
    this.downpourUntil = 0;
  }

  protected override dropped(): void {
    super.dropped();
    this.body.character.sprite.setScale(1);
  }

  /** 들켰거나 끌려 나와 무방비인지 (비 속에서도 또렷하게 보인다) */
  private get exposed(): boolean {
    return this.cast?.step === 'caught' || this.cast?.step === 'dragged';
  }

  /** 몸이 물에 풀린 정도 (0 = 다 드러남, 1 = 보이지 않음) */
  private melted(time: number): number {
    const { cast } = this;
    if (cast?.step === 'ripple') return 1;
    if (cast?.step === 'sink') return Math.min(1, (time - cast.at) / GARDENER.melt.sinkMs) ** 2;
    if (cast?.step === 'rise') return Math.max(0, 1 - (time - cast.at) / GARDENER.melt.riseMs) ** 2;
    return 0;
  }

  protected run(cast: GardenCast, turn: SkillTurn): void {
    this.body.character.setMotion(false, this.toward(turn.opponent).dx);
    switch (cast.skill) {
      case 'melt': return this.melt(cast, turn);
      case 'whip': return this.whip(cast, turn);
      case 'rain': return this.rain(cast, turn);
      case 'downpour': return this.downpour(cast, turn);
      case 'heal': return this.heal(cast, turn);
    }
  }

  /** 숨기: 녹아들고, 물 여럿이 일렁이고, 꽃잎이 뜬 물에서 솟는다. 가짜에서는 물기둥이 터진다 */
  private melt(cast: GardenCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, phase } = this.body;
    const M = GARDENER.melt;
    const elapsed = time - cast.at;
    if (cast.step === 'sink') {
      if (elapsed >= M.sinkMs) this.next(cast, 'ripple', time, { ripples: chooseRipples(this.pools, c, opponent, phase, Math.random) });
    } else if (cast.step === 'ripple') {
      if (elapsed < M.rippleMs[this.phaseIndex]) return;
      const { real, decoys } = cast.ripples!;
      c.placeAt(real.x, real.y);
      this.next(cast, 'rise', time);
      const { dx, dy, dirX, dirY } = this.toward(opponent);
      this.aimAt(dx, dy);
      this.body.sprite?.setMovement(dx, dy);
      turn.blow('pillar', opponent.alive && decoys.some(d => insideSpout(d, opponent.x, opponent.y)), dirX, dirY);
    } else if (cast.step === 'rise') {
      if (elapsed < M.riseMs) return;
      if (!opponent.alive || !caughtRising(c, opponent)) return this.finish(time, 120);
      this.next(cast, 'caught', time);
      turn.signal('found');
    } else {
      this.body.sprite?.showPose('failed-heal', elapsed < 260 ? 1 : 2);
      if (elapsed >= M.caughtMs[this.phaseIndex]) this.finish(time, 100);
    }
  }

  /** 낚아채는 채찍: 겨눔을 따라 돌다가 뻗기 직전에 굳는다. 금빛 안광으로 패링을 알린다 */
  private whip(cast: GardenCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { body } = this;
    const { character: c, aim, sprite } = body;
    const W = GARDENER.whip;
    const elapsed = time - cast.at;
    const windupMs = W.windupMs[this.phaseIndex];
    if (cast.step === 'cast') {
      const left = windupMs - elapsed;
      if (left > W.lockMs) this.trackAim(turn);
      if (left <= BLOCK.bossGlintLeadMs) this.glintOnce(turn, c.x, this.headY, 'parry', Math.max(0, left) + W.strikeMs * W.contact);
      sprite?.showAttack(elapsed, windupMs, W.strikeMs, W.recoverMs);
      if (left > 0) return;
      this.next(cast, 'strike', time, { landed: false });
      body.cueSwing();
    } else if (cast.step === 'strike') {
      sprite?.showAttack(windupMs + elapsed, windupMs, W.strikeMs, W.recoverMs);
      if (!cast.landed && elapsed >= W.strikeMs * W.contact) {
        cast.landed = true;
        turn.strike(this.lash());
      }
      // 패링당했으면 그 자리에서 dragged로 바뀌어 있다.
      if (cast.step === 'strike' && elapsed >= W.strikeMs) this.next(cast, 'burst', time);
    } else if (cast.step === 'dragged') {
      const D = GARDENER.dragged;
      const slid = draggedDistance(elapsed), step = slid - (cast.slid ?? 0);
      if (step > 0) {
        body.shift(aim.x * step, aim.y * step, turn.area);
        body.ghost(time);
      }
      cast.slid = slid;
      sprite?.showPose('failed-heal', elapsed < D.slideMs ? 2 : 3);
      if (elapsed >= D.ms[this.phaseIndex]) this.finish(time, 100);
    } else {
      sprite?.showAttack(windupMs + W.strikeMs + elapsed, windupMs, W.strikeMs, W.recoverMs);
      if (elapsed >= W.recoverMs) this.finish(time, 100);
    }
  }

  private lash(): EnemyHit {
    const { character: c, aim } = this.body;
    const W = GARDENER.whip;
    return { fromX: c.x, fromY: c.y, toX: c.x + aim.x * W.reach, toY: c.y + aim.y * W.reach,
      radiusX: W.radiusX, radiusY: W.radiusY, dx: aim.x, dy: aim.y, melee: true, damageScale: W.damageScale };
  }

  /** 물방울 비: 상대 둘레에 떨어질 자리를 깔고 차례로 터뜨린다 */
  private rain(cast: GardenCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { sprite } = this.body;
    const R = GARDENER.rain;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      sprite?.showPose('water-drop-rain', elapsed < R.castMs * 0.5 ? 0 : 1);
      if (elapsed < R.castMs) return;
      this.next(cast, 'telegraph', time, { drops: rainDrops(opponent, Math.random), burstIndex: 0, lastDrop: undefined });
      turn.glint(this.body.character.x, this.headY, 'dodge', Math.min(R.telegraphMs, BLOCK.unblockableGlintLeadMs));
      return;
    }
    if (cast.step === 'telegraph') {
      const drops = cast.drops ?? [];
      let index = cast.burstIndex ?? 0;
      sprite?.showPose('water-drop-rain', index > 0 ? 2 : 1);
      const { dirX, dirY } = this.toward(opponent);
      while (index < drops.length && elapsed >= R.telegraphMs + index * R.staggerMs) {
        const drop = drops[index]!;
        cast.lastDrop = drop;
        cast.burstIndex = ++index;
        turn.blow('rain', opponent.alive && insideDrop(drop, opponent.x, opponent.y), dirX, dirY);
      }
      if (index >= drops.length) this.next(cast, 'burst', time);
      return;
    }
    sprite?.showPose('water-drop-rain', elapsed < 220 ? 2 : 3);
    if (elapsed >= R.recoverMs) this.finish(time, 150);
  }

  /** 비 장막: 맞히지 않는다. 비와 젖은 땅은 싸움(encounters/UndyingGardener.ts)이 낸다 */
  private downpour(cast: GardenCast, { time, signal }: SkillTurn): void {
    const { sprite } = this.body;
    const D = GARDENER.downpour;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      sprite?.showPose('rain-veil', elapsed < D.castMs * 0.5 ? 0 : 1);
      if (elapsed < D.castMs) return;
      this.next(cast, 'burst', time);
      this.downpourUntil = time + D.durationMs;
      this.downpourReadyAt = time + D.cooldownMs;
      signal('downpour');
      return;
    }
    sprite?.showPose('rain-veil', elapsed < 160 ? 2 : 3);
    if (elapsed >= D.recoverMs) this.finish(time, 100);
  }

  /** 회복 시도: 물을 부르지만, 막아 둔 물길에서는 진흙과 물풀만 떨어진다 */
  private heal(cast: GardenCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { sprite } = this.body;
    const H = GARDENER.heal;
    if (!cast.called) {
      cast.called = true;
      turn.signal('heal');
    }
    const { dx, dy } = this.toward(opponent);
    sprite?.setMovement(dx, dy);
    const t = (time - cast.at) / H.channelMs;
    sprite?.showPose('failed-heal', t < 0.3 ? 0 : t < 0.6 ? 1 : t < 0.85 ? 2 : 3);
    if (t >= 1) this.finish(time, H.recoverMs);
  }

  private get phaseIndex(): 0 | 1 {
    return this.body.phase === 2 ? 1 : 0;
  }

  private get headY(): number {
    const { character, stats } = this.body;
    return character.y - Math.round(stats.height * 0.7);
  }
}
