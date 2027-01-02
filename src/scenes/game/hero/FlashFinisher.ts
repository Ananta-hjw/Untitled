import { ABSORB, breakFinisherDamageScale, delayedSeverRatio, flashMode, freeFlashDamageScale, freeIaidoDamageScale, iaidoFlashDamageScale, minorFlashElement, type AbsorbState } from '../../../combat/absorb.ts';
import type { Enemy } from '../../../combat/Enemy';
import { alongFlash, distanceToFlash, flashDistance, flashPath, type FlashPath } from '../../../combat/flashDash.ts';
import { monsterDamageTaken } from '../../../combat/monsterTypes.ts';
import { staggerDamageMultiplier } from '../../../combat/stagger.ts';
import { PLAYER, STYLE_COMBAT, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { randomInt } from '../../../core/random.ts';
import type { AttackFacing } from '../../../entities/heroFrames';
import type { Aim } from './HeroAttack';
import type { HeroCombat, Spot } from './HeroCombat';

export type FlashFinisherHost = Pick<HeroCombat,
  'player' | 'rig' | 'enemies' | 'ground' | 'feedback' | 'attack' | 'guard' | 'hurt' | 'absorb' | 'style' | 'camera' | 'aim' | 'blade' | 'gains' | 'stats' | 'derived' | 'passives'
  | 'resonating' | 'damageScale' | 'stopMoving' | 'dismissHint' | 'refreshHud' | 'questEvent' | 'shellBlocked' | 'resolveHit' | 'untargetable'>;

/** 발도가 지나가며 벤 적: 칼집에 칼을 꽂는 순간 한꺼번에 피해를 입는다 */
interface PendingCut {
  readonly enemy: Enemy;
  /** 기절해 있던 적은 처형(온 위력)으로 벤다 */
  readonly execute: boolean;
}

interface IaidoRun {
  phase: 'charge' | 'follow' | 'sheath';
  readonly startedAt: number;
  readonly facing: AttackFacing;
  readonly direction: Spot;
  readonly absorbed: AbsorbState;
  readonly target?: Enemy;
  readonly targetDist?: number;
  cuts: PendingCut[];
}

/** 일섬이 지나간 자리에서 조금 늦게 터지는 참격 */
interface DelayedSever {
  readonly enemy: Enemy;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly at: number;
  readonly damage: number;
}

/** 칼 한 번에 입힐 피해를 정하는 것: 처형이면 배율이 다르고 게이지 보정이 없다 */
interface CutPower {
  readonly execute: number;
  readonly free: number;
}

const PIERCE = { steps: 10, past: 95, free: 230, tallMargin: 28, margin: 14, protectMs: 260, severDelayMs: 165 } as const;
const IAIDO = { steps: 12, past: 135, free: 340, tallMargin: 34, margin: 16 } as const;
/** 이보다 키 큰 적은 몸이 넓어 조금 더 멀리서도 베인다 */
const TALL_ENEMY = 180;

/**
 * 전용 버튼의 일섬(2~6단)과 발도(7단): 칼에 담은 힘을 모두 쏟아 길 위의 적을 꿰뚫는다.
 * 기절한 적에게는 처형으로 들어가 온 위력을 내고, 아니면 위력이 줄어든다(combat/absorb.ts).
 *  - 일섬: 누르자마자 뚫고 지나가며 베고, 잠시 뒤 참격이 한 번 더 터진다.
 *  - 발도: 웅크려 모으고(charge) → 뚫고 지나가며 베임선만 남기고(follow) → 칼집에 꽂는 순간(sheath) 한꺼번에 벤다.
 */
export class FlashFinisher {
  private run?: IaidoRun;
  private severs: DelayedSever[] = [];
  private readonly host: FlashFinisherHost;

  constructor(host: FlashFinisherHost) {
    this.host = host;
  }

  /** 발도가 진행 중: 주인공은 다른 동작을 하지 않는다 */
  get active(): boolean { return !!this.run; }
  get startedAt(): number | undefined { return this.run?.startedAt; }

  /** 발도에 베인 적은 칼집에 칼을 꽂을 때까지 그 자리에 멈춘다 */
  holds(enemy: Enemy): boolean {
    return this.run?.phase === 'follow' && this.run.cuts.some(cut => cut.enemy === enemy);
  }

  /** 지금 멈춰 세운 적이 있는지 */
  get holding(): boolean { return this.run?.phase === 'follow' && this.run.cuts.length > 0; }

  /** 지금 버튼을 누르면 나갈 기술과 그때 처형할 적 */
  offer(): { mode: ReturnType<typeof flashMode>; target?: Enemy } {
    const target = this.breakTarget();
    return { mode: flashMode(this.host.absorb.active, !!target), target };
  }

  /** 버튼을 눌렀다. 쓸 기술이 있으면 시작하고 true */
  release(time: number, input: Spot): boolean {
    const { mode, target } = this.offer();
    if (mode === 'none') return false;
    this.host.feedback.audio.unlock();
    this.host.guard.cancelStance();
    if (mode === 'iaido') this.beginIaido(time, target, input);
    else this.pierce(time, target, input);
    return true;
  }

  /** 발도를 진행한다: 웅크림 → 관통 → 납도 → 끝 */
  update(time: number): void {
    const { run } = this;
    if (!run) return;
    const { chargeMs, sheathDelayMs, recoverMs } = ABSORB.iaidoFlash;
    const elapsed = time - run.startedAt;
    if (run.phase === 'charge' && elapsed >= chargeMs) {
      run.phase = 'follow';
      this.dashThrough(run, time);
    } else if (run.phase === 'follow' && elapsed >= chargeMs + sheathDelayMs) {
      run.phase = 'sheath';
      this.sheathe(run, time);
    } else if (run.phase === 'sheath' && elapsed >= chargeMs + sheathDelayMs + recoverMs) {
      this.run = undefined;
      this.host.rig?.setIaidoStance('none');
    }
  }

  /** 끊긴다(포효·연출·맞음·쓰러짐). 이미 지나가며 벤 적은 피해를 놓치지 않는다. */
  cancel(time: number): void {
    const { run } = this;
    if (!run) return;
    if (run.phase === 'follow' && run.cuts.length) this.sheathe(run, time);
    this.run = undefined;
    this.host.rig?.setIaidoStance('none');
  }

  /** 일섬 뒤 늦게 터지는 참격을 처리한다 */
  updateSevers(time: number): void {
    for (let i = this.severs.length - 1; i >= 0; i--) {
      if (time < this.severs[i].at) continue;
      const [sever] = this.severs.splice(i, 1);
      this.sever(sever, time);
    }
  }

  dropSevers(): void {
    this.severs = [];
  }

  // ---------------------------------------------------------------- 일섬

  private pierce(time: number, target: Enemy | undefined, input: Spot): void {
    const { host } = this;
    const { player, rig, feedback } = host;
    if (!rig) return;
    const absorbedBefore = host.absorb.active;
    const tier = absorbedBefore?.tier ?? 0;
    const minor = minorFlashElement(absorbedBefore);
    const aim = this.spendPower(target, input);
    host.attack.startedAt = time;
    host.attack.stageActive = PLAYER.combo.length - 1;
    host.attack.holdUntil(time + ABSORB.flashDash.recoverMs);
    host.questEvent({ type: 'finisher' });

    player.face(aim.direction.x);
    rig.setAttackFacing(aim.facing);
    player.playAttack(PLAYER.combo.length);
    player.invulnerableUntil = Math.max(player.invulnerableUntil, time + PIERCE.protectMs);
    host.camera.lead(aim.direction, time);

    const { minDist: min, maxDist: max, laneHalfWidth } = ABSORB.flashDash;
    const laneScale = minor?.laneScale ?? 1;
    const path = this.dash(aim.direction, flashDistance(aim.targetDist, { min, max: Math.round(max * laneScale), past: PIERCE.past, free: Math.round(PIERCE.free * laneScale) }), PIERCE.steps);
    this.leaveGhosts(path, time, 3, () => 0xbcecff, ratio => 0.42 - ratio * 0.12);
    player.placeAt(path.to.x, path.to.y);
    feedback.audio.playSwing(2, true, host.resonating, host.style.pitch(2));
    feedback.impacts.flashPierceLine(path.from.x, path.from.y, path.to.x, path.to.y, time, !!target);
    feedback.zoom(STYLE_COMBAT.breakFinisherZoomPeak);
    feedback.hitStop('counter');
    feedback.feel.slowOut(STYLE_COMBAT.breakFinisherSlowScale, STYLE_COMBAT.breakFinisherSlowMs);

    const angle = Math.atan2(aim.direction.y * VERTICAL_SPEED_RATIO, aim.direction.x);
    const power: CutPower = { execute: breakFinisherDamageScale(tier), free: freeFlashDamageScale(tier) };
    const styleScale = host.style.damageScale;
    const staggerBonus = minor?.staggerBonus ?? 0;
    const kbScale = minor?.knockbackScale ?? 1;
    let hits = 0;
    this.eachOnPath(path, Math.round(laneHalfWidth * laneScale), PIERCE, (enemy, center) => {
      const c = enemy.character;
      hits++;
      const execute = enemy === target || enemy.canBreakExecute;
      const damage = this.rollCut(enemy, execute, power, styleScale);
      if (enemy.canBreakExecute) enemy.consumeStaggerBreak();
      const died = c.hurt(damage, execute ? 0xff9eb0 : 0xc8f0ff);
      feedback.damage(c.x, c.y - 118, damage, execute ? '#ff7c94' : '#dff7ff', execute ? 60 : 54, aim.direction.x);
      feedback.impacts.breakFinisherBurst(center.x, center.y, angle, time, c.y, execute);
      if (minor && hits === 1) {
        host.absorb.applyMinorFlash(minor, enemy, center.x, center.y, aim.direction, died, time);
      }
      if (execute) host.gains.resonance(center, STYLE_COMBAT.breakFinisherResonanceParts);
      else if (!died && tier > 0 && this.breakStagger(enemy, tier + staggerBonus, center, aim.direction, time)) {
        feedback.impacts.screenFlash(0xffe066, 0.2, 240);
        feedback.popupOver(enemy, 55, '붕괴', '#ffe875');
      }
      if (died) {
        host.style.record(time, 'kill');
        const bonus = host.style.bonusResonanceParts;
        if (bonus > 0) host.gains.resonance(center, bonus);
      }
      this.severs.push({
        enemy, x: center.x, y: center.y, angle, dirX: aim.direction.x, dirY: aim.direction.y, at: time + PIERCE.severDelayMs,
        damage: Math.max(1, Math.round(damage * delayedSeverRatio(tier))),
      });
      host.resolveHit(enemy, died, aim.direction.x, aim.direction.y, PLAYER.knockback * 1.5 * kbScale);
    });
    if (hits > 0) {
      feedback.audio.playHit('counter', false, false, 2, host.style.pitch(2));
      this.reward(hits, time, 'breakFinisher');
    }
  }

  private sever(sever: DelayedSever, time: number): void {
    const { feedback, resolveHit, style, gains } = this.host;
    const c = sever.enemy.character;
    const x = c.alive ? c.x : sever.x;
    const y = c.alive ? c.y - sever.enemy.stats.height * 0.48 : sever.y;
    feedback.impacts.delayedSeverBurst(x, y, sever.angle, time, c.alive ? c.y : sever.y + 60);
    feedback.audio.playFlashSever?.();
    feedback.shake(180, 0.0065, { x: sever.dirX, y: sever.dirY });
    if (sever.damage <= 0 || !c.alive || sever.enemy.untouchable) return;
    const died = c.hurt(sever.damage, 0xc8f0ff);
    feedback.damage(c.x, c.y - 135, sever.damage, '#e4f8ff', 52);
    if (died) {
      style.record(time, 'kill');
      const bonus = style.bonusResonanceParts;
      if (bonus > 0) gains.resonance({ x, y }, bonus);
    }
    resolveHit(sever.enemy, died, sever.dirX, sever.dirY, PLAYER.knockback * 0.7);
  }

  // ---------------------------------------------------------------- 발도

  private beginIaido(time: number, target: Enemy | undefined, input: Spot): void {
    const { host } = this;
    const { player, rig, feedback } = host;
    const absorbed = host.absorb.active;
    if (!rig || !absorbed) return;
    const aim = this.spendPower(target, input);
    const { chargeMs, sheathDelayMs, recoverMs } = ABSORB.iaidoFlash;
    const until = time + (chargeMs + sheathDelayMs + recoverMs);
    host.attack.holdUntil(until);
    host.questEvent({ type: 'finisher' });

    player.face(aim.direction.x);
    rig.setIaidoStance('crouch', aim.facing);
    player.invulnerableUntil = Math.max(player.invulnerableUntil, until);
    host.camera.lead(aim.direction, time);
    feedback.audio.playIaidoCharge();
    feedback.impacts.thunderIaidoCharge(player.x, player.y, time);
    feedback.zoom(1.03, 160, 300);
    this.run = { phase: 'charge', startedAt: time, facing: aim.facing, direction: aim.direction, absorbed, target, targetDist: aim.targetDist, cuts: [] };
  }

  /** 빠르게 뚫고 지나가며 길 위의 적에게 베임선만 남긴다. 체력은 아직 깎이지 않는다. */
  private dashThrough(run: IaidoRun, time: number): void {
    const { player, rig, feedback } = this.host;
    if (!rig) return;
    const { dashMinDist: min, dashMaxDist: max, laneHalfWidth, sheathDelayMs } = ABSORB.iaidoFlash;
    const path = this.dash(run.direction, flashDistance(run.targetDist, { min, max, past: IAIDO.past, free: IAIDO.free }), IAIDO.steps);
    this.leaveGhosts(path, time, 4, i => i % 2 === 0 ? 0xa6102b : 0xff3b5c, ratio => 0.48 - ratio * 0.14);
    player.placeAt(path.to.x, path.to.y);
    rig.setIaidoStance('follow', run.facing);
    feedback.impacts.thunderIaidoFlash(path.from.x, path.from.y, path.to.x, path.to.y, time);
    feedback.audio.playIaidoThunder();
    feedback.shake(180, 0.006, run.direction);
    feedback.zoom(1.05, 140, 320);
    feedback.feel.slowOut(0.64, 170);

    const angle = this.cutAngle(run);
    this.eachOnPath(path, laneHalfWidth, IAIDO, (enemy, center) => {
      run.cuts.push({ enemy, execute: enemy === run.target || enemy.canBreakExecute });
      enemy.character.flash(0x7a0d22);
      feedback.impacts.iaidoCut(center.x, center.y, angle, 0xff2848, time, {
        lengthScale: 2.9, thickScale: 0.62, holdMs: sheathDelayMs + 35, fadeMs: 70,
      });
    });
  }

  /** 칼집에 칼을 꽂는 순간: 벤 적 모두가 한꺼번에 피해를 입고, 칼에 담겼던 속성이 처음 적에게서 터진다. */
  private sheathe(run: IaidoRun, time: number): void {
    const { host } = this;
    const { player, rig, feedback } = host;
    rig?.setIaidoStance('sheath', run.facing);
    const { cuts } = run;
    run.cuts = [];
    feedback.impacts.iaidoSheathGlint(player.x, player.y, time);
    feedback.audio.playIaidoSheath(cuts.length > 0);
    if (!cuts.length) return;
    feedback.shake(290, 0.011);
    feedback.zoom(1.08, 140, 420);
    feedback.hitStop('counter');
    feedback.feel.slowOut(0.34, 210);

    const { critDamage } = host.derived;
    const power: CutPower = { execute: iaidoFlashDamageScale(critDamage), free: freeIaidoDamageScale(critDamage) };
    // 일섬의 늦게 터지는 참격만큼을 이 한 번에 모은다.
    const burst = 1 + delayedSeverRatio(ABSORB.maxTier);
    const styleScale = host.style.damageScale;
    const angle = this.cutAngle(run);
    let hits = 0;
    for (const { enemy, execute } of cuts) {
      const c = enemy.character;
      if (!c.alive || enemy.untouchable) continue;
      hits++;
      const { centerX: x, centerY: y } = c.sprite.getBounds();
      const damage = Math.max(1, Math.round(this.rollCut(enemy, execute, power, styleScale) * burst));
      if (enemy.canBreakExecute) enemy.consumeStaggerBreak();
      const died = c.hurt(damage, 0xff2848);
      feedback.damage(c.x, c.y - 135, damage, '#ff4d6a', 64, run.direction.x);
      feedback.impacts.thunderSeverBurst(x, y, angle, time, c.y);
      if (died) {
        host.style.record(time, 'kill');
        const bonus = host.style.bonusResonanceParts;
        if (bonus > 0) host.gains.resonance({ x, y }, bonus);
      }
      if (execute) host.gains.resonance({ x, y }, STYLE_COMBAT.breakFinisherResonanceParts);
      else if (!died) this.breakStagger(enemy, ABSORB.maxTier, { x, y }, run.direction, time);
      // 7단 속성 폭발은 1회성: 일반 공격으로 이미 방출했으면(charged === false) 발도에서 중복 폭발하지 않는다.
      if (hits === 1 && run.absorbed.charged) {
        host.absorb.release(run.absorbed, enemy, x, y, run.direction, died, time, true);
        if (run.absorbed.element === 'frost') feedback.audio.playFrostCrack();
      }
      // 속성이 터지며 쓰러진 적의 뒤처리는 흡수 쪽에서 이미 했다.
      if (died || c.alive) host.resolveHit(enemy, died, run.direction.x, run.direction.y, PLAYER.knockback * 2.1);
    }
    if (hits > 0) this.reward(hits, time, 'counter');
  }

  // ---------------------------------------------------------------- 함께 쓰는 단계

  /** 닿는 거리 안에서 기절해 처형을 기다리는 가장 가까운 적 */
  private breakTarget(): Enemy | undefined {
    const { enemies, player } = this.host;
    let best: Enemy | undefined;
    let bestDist: number = STYLE_COMBAT.breakFinisherRange;
    for (const enemy of enemies) {
      if (!breakable(enemy)) continue;
      const dist = breakDistance(enemy, player);
      if (dist > bestDist) continue;
      bestDist = dist;
      best = enemy;
    }
    return best;
  }

  /** 겨눈 쪽을 정하고, 담아 둔 힘을 쓰며, 하던 칼질과 콤보를 거둔다 */
  private spendPower(target: Enemy | undefined, input: Spot): Aim {
    const { host } = this;
    const aim = host.aim.choose({ input: target ? { x: 0, y: 0 } : input, rush: true, prefer: target });
    host.aim.forget();
    host.attack.counterUntil = 0;
    host.absorb.consume();
    host.guard.onSwing();
    host.stopMoving();
    host.dismissHint();
    host.blade.drop();
    host.attack.resetCombo();
    return aim;
  }

  private dash(direction: Spot, distance: number, steps: number): FlashPath {
    const { player, ground } = this.host;
    return flashPath(player, direction, distance, steps, (x, y, dx, dy) => ground.move(x, y, dx, dy));
  }

  private leaveGhosts(path: FlashPath, time: number, count: number, tint: (index: number) => number, alpha: (ratio: number) => number): void {
    const { rig, feedback } = this.host;
    for (let i = 0; i < count; i++) {
      const ratio = i / count;
      const at = alongFlash(path, ratio);
      feedback.effects.spawnGhost(rig!, at.x, at.y, at.y - 1, time, tint(i), alpha(ratio));
    }
  }

  /** 길 위에서 칼이 닿는 적마다 cut을 부른다. 껍질이나 방패에 막힌 적은 건너뛴다. */
  private eachOnPath(path: FlashPath, halfWidth: number, body: { tallMargin: number; margin: number }, cut: (enemy: Enemy, center: Spot) => void): void {
    const { host } = this;
    for (const enemy of host.enemies) {
      const c = enemy.character;
      if (!c.alive || enemy.untouchable || host.untargetable(enemy)) continue;
      const margin = enemy.stats.height > TALL_ENEMY ? body.tallMargin : body.margin;
      if (distanceToFlash(path, c) > halfWidth + margin) continue;
      const { centerX: x, centerY: y } = c.sprite.getBounds();
      if (!host.shellBlocked(enemy, true, x, y)) cut(enemy, { x, y });
    }
  }

  private rollCut(enemy: Enemy, execute: boolean, power: CutPower, styleScale: number): number {
    const { stats, damageScale, passives } = this.host;
    const base = randomInt(stats.damageMin, stats.damageMax);
    const staggerScale = execute ? 1 : staggerDamageMultiplier(enemy.stagger);
    const brokenBonus = execute || staggerScale > 1 ? 1 + (passives?.staggerDamageBonus ?? 0) : 1;
    const raw = base * (execute ? power.execute : power.free) * damageScale() * staggerScale * brokenBonus * styleScale * enemy.damageTakenScale;
    return monsterDamageTaken(Math.round(raw), enemy.stats.defense);
  }

  /** 정예·보스의 노란 게이지를 깎는다. 다 깎여 무너졌으면 true */
  private breakStagger(enemy: Enemy, tier: number, at: Spot, dir: Spot, time: number): boolean {
    const staggerScale = this.host.hurt.whetstoneStaggerScale(time);
    const scaled = staggerScale > 1 ? Math.max(tier + 1, Math.round(tier * staggerScale)) : tier;
    if (!enemy.stagger || !enemy.applyStaggerDamage(time, scaled).broke) return false;
    const { feedback } = this.host;
    feedback.audio.playParry('perfect', 3, true);
    feedback.impacts.parryBurst(at.x, at.y, dir.x, dir.y, 'chainBreak', 3, time, enemy.character.y + 2);
    return true;
  }

  private reward(hits: number, time: number, rally: 'breakFinisher' | 'counter'): void {
    const { style, gains, hurt, refreshHud } = this.host;
    style.hit(time, hits, 'counter');
    style.record(time, 'breakFinisher');
    gains.rally(hurt.rallyRecoverAmount(rally));
    refreshHud();
  }

  private cutAngle({ direction }: IaidoRun): number {
    return Math.atan2(direction.y * VERTICAL_SPEED_RATIO, direction.x);
  }
}

/** 기절해 처형을 기다리는 적인지 */
export const breakable = (enemy: Enemy): boolean => enemy.character.alive && !enemy.untouchable && enemy.canBreakExecute;

/** 처형 거리: 바닥 평면으로 편 거리 */
export const breakDistance = (enemy: Enemy, hero: Spot): number =>
  Math.hypot(enemy.character.x - hero.x, (enemy.character.y - hero.y) / VERTICAL_SPEED_RATIO);
