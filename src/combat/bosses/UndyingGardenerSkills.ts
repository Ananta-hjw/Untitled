import { BLOCK } from '../../config.ts';
import { GARDENER, insideDrop, insidePillar, nextGardenSkill, pillarCenter, rainDrops, retreatDone, type GardenSkill } from '../undyingGardener.ts';
import { CAST_GRIP, CHANNEL_GRIP, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';

/** 정원지기가 지금 쓰는 기술 (combat/GardenSkills.ts가 예고 원·물기둥을 그린다) */
export interface GardenCast {
  skill: GardenSkill;
  step: 'cast' | 'telegraph' | 'retreat' | 'channel' | 'burst';
  at: number;
  drops?: Vec[];
  /** 도미노 물방울 비: 지금까지 터진 방울 수와 방금 터진 방울 자리 */
  burstIndex?: number;
  lastDrop?: Vec;
  center?: Vec;
  /** 회복 시도: 물을 불렀다고 알렸는지 (한 번만) */
  called?: boolean;
}

/** 비 장막 속에서 빗겨 다가오는 걸음 */
const RAIN_STEP = { switchMs: 1400, speedScale: 1.32, back: 160, side: 115, backY: 95, sideY: 75 };

/** 시들지 않는 정원지기 (3장, 규칙은 undyingGardener.ts): 물방울 비·물기둥·비 장막, 첫 상처 때 한 번 회복 시도 */
export class UndyingGardenerSkills extends SkillCaster<GardenCast> {
  /** 비 장막이 끝나는 때 (장면이 비를 그리고 젖은 땅을 남긴다) */
  downpourUntil = 0;
  healUsed = false;
  readonly standOff = GARDENER.whip.standOff;
  protected readonly restMs = GARDENER.skillEveryMs;
  private downpourReadyAt = 0;
  private last?: GardenSkill;
  /** 회복 시도 때 물러나는 연못 가장자리 */
  private home?: Vec;

  start(time: number, home?: Vec): void {
    this.readyAt = time + GARDENER.firstSkillMs;
    this.home = home;
  }

  override get grip(): SkillGrip {
    return this.cast?.skill === 'heal' ? CHANNEL_GRIP : CAST_GRIP;
  }

  /** 첫 상처의 회복 시도는 연계를 기다리지 않는다 */
  protected override get urgent(): boolean {
    const { hp, maxHp } = this.body.character;
    return !this.healUsed && hp / maxHp < GARDENER.heal.below;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    if (this.waits) return false;
    const { hp, maxHp } = this.body.character;
    const { dx, dy } = this.toward(opponent);
    const skill = nextGardenSkill({ phase: this.body.phase, distance: Math.hypot(dx, dy), now: time, readyAt: this.readyAt,
      healUsed: this.healUsed, hpRatio: hp / maxHp, downpourUntil: this.downpourUntil, downpourReadyAt: this.downpourReadyAt, last: this.last });
    if (!skill) return false;
    this.last = skill;
    if (skill === 'heal') this.healUsed = true;
    this.begin({ skill, step: skill !== 'heal' ? 'cast' : this.home ? 'retreat' : 'channel', at: time }, dx, dy);
    return true;
  }

  /** 비 장막이 내리는 동안은 반원으로 미끄러지며 비스듬히 다가온다 */
  approach({ time, dt, opponent, area }: SkillTurn): boolean {
    if (time >= this.downpourUntil) return false;
    const { body } = this;
    const { dirX, dirY } = this.toward(opponent);
    const side = Math.floor(time / RAIN_STEP.switchMs) % 2 === 0 ? 1 : -1;
    const x = opponent.x + (-dirX * RAIN_STEP.back) + -dirY * side * RAIN_STEP.side;
    const y = opponent.y + (-dirY * RAIN_STEP.backY) + dirX * side * RAIN_STEP.sideY;
    body.stepToward(x, y, body.stats.speed * RAIN_STEP.speedScale * body.speedScale(time) * dt, area, opponent);
    body.ghost(time);
    return true;
  }

  /** 굵은 비 속에서 몸이 흐려진다 (얼굴의 흰 꽃잎만 빛난다) */
  draw(time: number): void {
    this.body.character.sprite.setAlpha(time < this.downpourUntil ? GARDENER.downpour.bodyAlpha : 1);
  }

  override clear(): void {
    super.clear();
    this.downpourUntil = 0;
  }

  protected run(cast: GardenCast, turn: SkillTurn): void {
    this.body.character.setMotion(false, this.toward(turn.opponent).dx);
    if (cast.skill === 'rain') this.rain(cast, turn);
    else if (cast.skill === 'pillar') this.pillar(cast, turn);
    else if (cast.skill === 'downpour') this.downpour(cast, turn);
    else this.heal(cast, turn);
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
      this.warn(turn, R.telegraphMs, 0);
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

  /** 솟구치는 물기둥: 시전 동안만 따라 돌고, 예고가 시작되면 자리가 굳는다 */
  private pillar(cast: GardenCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, aim, sprite } = this.body;
    const P = GARDENER.pillar;
    const elapsed = time - cast.at;
    if (cast.step === 'cast') {
      this.trackAim(turn);
      sprite?.showPose('water-pillar', 0);
      if (elapsed < P.castMs) return;
      this.next(cast, 'telegraph', time, { center: pillarCenter(c, aim) });
      this.warn(turn, P.telegraphMs, 36);
      return;
    }
    if (cast.step === 'telegraph') {
      sprite?.showPose('water-pillar', 1);
      if (elapsed < P.telegraphMs) return;
      this.next(cast, 'burst', time);
      const { dirX, dirY } = this.toward(opponent);
      turn.blow('pillar', opponent.alive && insidePillar(cast.center!, opponent.x, opponent.y), dirX, dirY);
      return;
    }
    sprite?.showPose('water-pillar', elapsed < 260 ? 2 : 3);
    if (elapsed >= P.recoverMs) this.finish(time, 200);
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
    if (elapsed >= D.recoverMs + 200) this.finish(time, 100);
  }

  /** 회복 시도: 연못 가장자리로 물러나 물을 부르지만, 막아 둔 물길에서는 진흙과 물풀만 떨어진다 */
  private heal(cast: GardenCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { sprite } = this.body;
    const H = GARDENER.heal;
    const elapsed = time - cast.at;
    if (cast.step === 'retreat') {
      if (this.backOff(this.home!, H.retreatSpeed, turn, distance => retreatDone(elapsed, distance))) this.next(cast, 'channel', time);
      return;
    }
    if (!cast.called) {
      cast.called = true;
      turn.signal('heal');
    }
    const { dx, dy } = this.toward(opponent);
    sprite?.setMovement(dx, dy);
    const t = elapsed / H.channelMs;
    sprite?.showPose('failed-heal', t < 0.3 ? 0 : t < 0.6 ? 1 : t < 0.85 ? 2 : 3);
    if (elapsed >= H.channelMs) this.finish(time, H.recoverMs);
  }

  /** 바닥에 깔리는 공격의 보라색 안광: 회피나 범위 밖으로 빠져서만 피한다 */
  private warn(turn: SkillTurn, telegraphMs: number, forward: number): void {
    const { character: c, aim, stats } = this.body;
    turn.glint(c.x + aim.x * forward, c.y - Math.round(stats.height * 0.7), 'dodge', Math.min(telegraphMs, BLOCK.unblockableGlintLeadMs));
  }
}
