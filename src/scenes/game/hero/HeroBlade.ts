import { swingCueAt } from '../../../audio/swingCue.ts';
import { ABSORB, ABSORB_LOOK, absorbDamageScale, absorbReach, counterDamageScale, elementReady } from '../../../combat/absorb.ts';
import { hitRecoilOffset, isDashStrikeWindow, resonanceSlashPalette, weaponSlashPalette } from '../../../combat/attackFeel.ts';
import { attackBladeSweep, type Blade, type BladeSweep } from '../../../combat/blade.ts';
import type { Enemy } from '../../../combat/Enemy';
import { critMultiplier, heavierKind, strikeKind, type StrikeHitKind } from '../../../combat/hitFeel.ts';
import { monsterDamageTaken } from '../../../combat/monsterTypes.ts';
import { isParryRiposteActive } from '../../../combat/parry.ts';
import { spacingStepScale } from '../../../combat/spacing.ts';
import { staggerDamageMultiplier } from '../../../combat/stagger.ts';
import type { StyleAction } from '../../../combat/styleRank';
import { standingBody, swingTouches, type Swing } from '../../../combat/swingReach.ts';
import { ATTACK_FEEL, BLOCK, HIT_FEEL, JUST_DODGE, PLAYER, STYLE_COMBAT, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { randomInt } from '../../../core/random.ts';
import { strikePoseStart } from '../../../entities/heroFrames.ts';
import { lungeDistanceFor } from './HeroAttack.ts';
import type { HeroCombat, Spot } from './HeroCombat';
import { SwingTrail, type TrailSource } from './SwingTrail.ts';

const LAST_STAGE = PLAYER.combo.length - 1;
/** 판정이 끝난 뒤에도 칼의 자국을 잠깐 더 그리는 시간 */
const TRAIL_FOLLOW_MS = 36;

export interface HeroBladeHost extends Pick<HeroCombat,
  'player' | 'rig' | 'enemies' | 'ground' | 'feedback' | 'dodge' | 'attack' | 'guard' | 'hurt' | 'absorb' | 'style' | 'camera' | 'aim' | 'gains' | 'stats' | 'derived' | 'passives'
  | 'resonating' | 'weaponRank' | 'damageScale' | 'stopMoving' | 'dismissHint' | 'refreshHud' | 'questEvent' | 'shellBlocked' | 'resolveHit' | 'isBoss' | 'finaleShowing'> {
  /** 안개 실이나 고리에 묶여 나아가지 못한다 */
  readonly bound: boolean;
  /** 적이 아닌 것(안개 실, 고치, 분신)을 벤다 */
  cutStory(sweep: BladeSweep, trace: SwingTrace, time: number): void;
}

/** 칼질 하나: 시작부터 판정이 끝날 때까지 들고 있는 것 */
export interface SwingTrace extends TrailSource {
  /** 지난 프레임의 칼날과 시간: 이번 프레임의 칼날까지를 쓸어 판정한다 */
  previous: Blade;
  elapsed: number;
  /** 이미 맞은 적 (한 칼질에 한 번만 맞는다) */
  readonly hit: Set<Enemy>;
  /** 속성을 실은 첫 명중 */
  elementHit?: Enemy;
  recoiled?: boolean;
  cutCocoon?: boolean;
}

/** 한 프레임에 맞힌 것들의 합계 */
interface SwingTally {
  hits: number;
  kills: number;
  bossKilled: boolean;
  staggerBroke: boolean;
  healed: boolean;
  heaviest?: StrikeHitKind;
  action?: StyleAction;
  lastKill?: Spot;
}

/** 적 하나가 맞은 자리 */
interface Contact {
  readonly enemy: Enemy;
  readonly x: number;
  readonly y: number;
  /** 몸 가운데의 높이 (납작해지지 않은 키로 잰다) */
  readonly bodyY: number;
  readonly cutAngle: number;
}

/**
 * 주인공의 칼질: 시작(방향과 자세), 전진, 칼날이 쓸고 지나간 자리의 판정, 맞힌 적의 피해와 손맛.
 * 콤보 단계와 시각은 HeroAttack, 닿는지는 순수 combat/swingReach.ts, 자국은 SwingTrail이 맡는다.
 */
export class HeroBlade {
  trace?: SwingTrace;
  private readonly host: HeroBladeHost;
  private readonly trail: SwingTrail;
  /** 프레임마다 적의 크기를 재는 데 다시 쓰는 사각형 (처음 잴 때 만들어진다) */
  private bounds?: Phaser.Geom.Rectangle;
  private readonly lungeBodies: Array<Enemy['character']> = [];

  constructor(host: HeroBladeHost) {
    this.host = host;
    this.trail = new SwingTrail(host);
  }

  // ---------------------------------------------------------------- 시작과 전진

  start(time: number, input: Spot): void {
    const { host } = this;
    const { player, rig, attack, guard, dodge, absorb } = host;
    const counterOpen = time <= attack.counterUntil;
    // 기절한 적이 곁에 있어도 공격 버튼은 평소 콤보를 친다. 일섬과 발도는 전용 버튼(FlashFinisher)에서만 나간다.
    const begun = attack.begin(time, isParryRiposteActive(time, guard.parryRiposteUntil), {
      dash: !counterOpen && isDashStrikeWindow(time, dodge.lastEndedAt),
    });
    const { stage, counter, riposte, dash } = begun;
    if (dash) dodge.consumeDashStrike();
    guard.onSwing();
    host.stopMoving();
    host.dismissHint();
    if (stage === LAST_STAGE) host.questEvent({ type: 'finisher' });
    if (!rig) return;

    const { facing, direction, targetDist } = host.aim.choose({ input, rush: counter, prefer: host.aim.counterTarget });
    host.aim.forget();
    player.face(direction.x);
    rig.setAttackFacing(facing);
    player.playAttack(stage + 1);
    host.camera.lead(direction, time);
    this.showStart(begun, direction, time);
    attack.startLunge(time, begun, direction, lungeDistanceFor(begun, targetDist));
    // 칼에 담긴 힘(맞거나 불완전하게 막기 전까지 남는다)만큼 칼질이 세진다.
    const power = absorb.active;
    if (power && elementReady(power)) this.ghost(time, ABSORB_LOOK[power.element].color, 0.4);
    this.trace = { startedAt: time, stage, direction, previous: rig.getBlade(), elapsed: 0, hit: new Set(), counter, riposte, dash, absorb: power };
  }

  /** 하던 칼질을 그만둔다. 시각(time)이 주어지면 남은 검기 궤적도 빠르게 걷어낸다. */
  drop(time?: number): void {
    if (this.trace?.effect && time !== undefined) {
      this.host.feedback.effects.fadeOutAttack?.(this.trace.effect, time);
    }
    this.trace = undefined;
    this.host.attack.lunge = undefined;
  }

  /** 전진 진행도의 차이만큼 움직여, 프레임 길이와 상관없이 같은 거리를 간다. */
  updateLunge(time: number): void {
    const { player, rig, attack, enemies, ground, bound, resonating, weaponRank } = this.host;
    if (!attack.lunge) return;
    if (!player.alive || !player.isAttacking || bound) {
      attack.lunge = undefined;
      return;
    }
    const step = attack.stepLunge(time, !!rig)!;
    // 앞의 적과 몸이 겹치기 직전에 멈춘다 (combat/spacing.ts).
    const bodies = this.lungeBodies;
    bodies.length = 0;
    for (const e of enemies) if (e.character.alive && e.state !== 'dead') bodies.push(e.character);
    const keep = spacingStepScale(player, step.moveX, step.moveY, bodies);
    const next = ground.move(player.x, player.y, step.moveX * keep, step.moveY * keep);
    player.placeAt(next.x, next.y);
    if (step.ghost === 'counter') this.ghost(time, 0x7ee0ff, 0.45);
    else if (step.ghost === 'dash') this.ghost(time, 0x7ce6ff, 0.45);
    else if (step.ghost) this.ghost(time, resonating ? resonanceSlashPalette(weaponRank).bladeSheath : 0xffcf82, 0.3);
  }

  /** 휘두르기 시작하는 순간의 소리, 먼지, 잔상 */
  private showStart({ stage, counter, riposte, dash }: { stage: number; counter: boolean; riposte?: boolean; dash?: boolean }, direction: Spot, time: number): void {
    const { player, feedback, style, resonating, weaponRank } = this.host;
    const { audio, impacts } = feedback;
    if (counter) {
      audio.playSwing(stage, true, resonating, style.pitch(stage));
      impacts.dust(player.x, player.y, 7, time, 55);
      this.ghost(time, 0x7ee0ff, 0.45);
    } else if (dash) {
      audio.playDashStrike();
      impacts.mistStep(player.x, player.y, direction.x, direction.y, time, true);
      this.ghost(time, 0x7ce6ff, 0.46);
    } else if (riposte) {
      audio.playRiposte?.();
      impacts.mistStep(player.x, player.y, direction.x, direction.y, time, true);
      this.ghost(time, 0x9ceeff, 0.45);
    } else if (resonating) {
      this.ghost(time, resonanceSlashPalette(weaponRank).bladeSheath, 0.34);
    }
  }

  private ghost(time: number, tint: number, alpha: number): void {
    const { player, rig, feedback } = this.host;
    if (rig) feedback.effects.spawnGhost(rig, player.x, player.y, player.y - 1, time, tint, alpha);
  }

  // ---------------------------------------------------------------- 칼날 판정

  /** 화면에 보이는 자국과 판정이 같은 칼날 자리를 쓴다. 적마다 한 칼질에 한 번만 맞는다. */
  update(time: number): void {
    const { host, trace } = this;
    const { player, rig } = host;
    if (!trace) return;
    if (!player.alive || !player.isAttacking || !rig) {
      this.trace = undefined;
      return;
    }
    const blade = rig.getBlade();
    const elapsed = time - trace.startedAt;
    const from = trace.elapsed;
    const rawStrikeAt = strikePoseStart(trace.stage, rig.activeAttackFacing);
    // 패링 직후 발도 반격(Riposte)은 선딜을 32% 압축해 '패링 → 찰진 즉각 반격' 리듬을 살린다.
    const strikeAt = trace.riposte ? Math.round(rawStrikeAt * 0.68) : rawStrikeAt;
    this.playSwing(trace, from, elapsed, strikeAt);
    // 안개를 담은 칼과 대시 공격은 칼끝이 더 멀리 닿는다: 보이는 자국도 판정도 길어진 칼로 잰다.
    const reach = absorbReach(trace.absorb) * (trace.dash ? STYLE_COMBAT.dashStrikeReachScale : 1);
    const previous = lengthened(trace.previous, reach), current = lengthened(blade, reach);
    trace.previous = blade;
    trace.elapsed = elapsed;

    const hitEnd = PLAYER.combo[trace.stage].hitDelayMs + PLAYER.hitWindowMs;
    const trailEnd = hitEnd + TRAIL_FOLLOW_MS;
    if (elapsed >= trailEnd) this.trace = undefined;
    this.trail.draw(trace, { previous, current, from, to: elapsed, strikeAt, end: trailEnd, reach }, time);

    const sweep = attackBladeSweep(previous, current, from, elapsed, strikeAt, hitEnd);
    if (!sweep) return;
    host.cutStory(sweep, trace, time);
    this.strike(trace, { stage: trace.stage, counter: trace.counter, facing: rig.activeAttackFacing, direction: trace.direction, reach, sweep }, time);
  }

  private playSwing(trace: SwingTrace, from: number, to: number, strikeAt: number): void {
    if (trace.counter || trace.dash || trace.riposte) return; // 시작할 때 이미 울렸다
    const { feedback, resonating, style } = this.host;
    const cueAt = swingCueAt(trace.stage, strikeAt);
    if (from < cueAt && to >= cueAt) feedback.audio.playSwing(trace.stage, false, resonating, style.pitch(trace.stage));
  }

  /** 이번 프레임에 칼이 닿은 적을 모두 베고, 합쳐서 손맛과 보상을 준다 */
  private strike(trace: SwingTrace, swing: Swing, time: number): void {
    const { player, enemies, shellBlocked } = this.host;
    const cutAngle = angleOfCut(swing);
    const tally: SwingTally = { hits: 0, kills: 0, bossKilled: false, staggerBroke: false, healed: false };
    for (const enemy of enemies) {
      const c = enemy.character;
      if (!c.alive || enemy.untouchable || trace.hit.has(enemy)) continue;
      const shown = this.bounds = c.sprite.getBounds(this.bounds) as Phaser.Geom.Rectangle;
      const body = standingBody(c, shown, enemy.stats.height);
      if (!swingTouches(player, swing, body)) continue;
      trace.hit.add(enemy);
      // 껍질이나 방패에 막힌 공격이 7단의 속성을 써 버리지 않도록 막혔는지 먼저 본다.
      const piercing = trace.counter || (elementReady(trace.absorb) && !trace.elementHit);
      const contact = { enemy, x: shown.centerX, y: shown.centerY, bodyY: body.centerY, cutAngle };
      if (!shellBlocked(enemy, piercing, contact.x, contact.y)) this.wound(trace, contact, tally, time);
    }
    if (tally.healed) this.host.refreshHud();
    if (!tally.hits) return;
    this.reward(trace, tally, time);
    this.feelHit(trace, tally, cutAngle, time);
  }

  // ---------------------------------------------------------------- 맞힌 적 하나

  private wound(trace: SwingTrace, contact: Contact, tally: SwingTally, time: number): void {
    const { host } = this;
    const { enemy, x, y } = contact;
    const { direction: dir } = trace;
    const c = enemy.character;
    const finisher = trace.stage === LAST_STAGE;
    const elementHit = host.absorb.claimElement(trace, enemy);
    tally.hits++;

    // 민첩(DEX)만큼 치명타 확률이 오른다: 굴린 값을 늘어난 확률만큼 낮춘다.
    const strike = strikeKind(trace.counter, finisher, Math.random() - (host.derived.critChance - HIT_FEEL.critChance));
    tally.heaviest = heavierKind(tally.heaviest, strike.kind);
    const damage = this.rollDamage(trace, enemy, strike.crit);
    const died = c.hurt(damage);
    const burst = finisher || trace.counter;
    if (elementHit && trace.absorb) {
      host.absorb.release(trace.absorb, enemy, x, y, dir, died, time, burst);
      if (burst && trace.absorb.element === 'frost') host.feedback.audio.playFrostCrack();
    }
    // 속성이 터지며 쓰러진 적의 뒤처리는 흡수 쪽에서 이미 했다.
    const diedByBurst = !died && !c.alive;
    const killed = died || diedByBurst;
    if (killed) {
      tally.kills++;
      tally.lastKill = { x, y: contact.bodyY };
      if (host.isBoss(enemy)) tally.bossKilled = true;
    }
    this.showWound(trace, contact, strike, damage, time);
    tally.action = trace.counter ? 'counter' : tally.action ?? (trace.dash ? 'dashStrike' : finisher ? 'finisher' : strike.crit ? 'crit' : 'hit');
    this.recoil(trace);
    if (this.rally(trace, time)) tally.healed = true;

    if (!diedByBurst) {
      const heavy = (strike.kind !== 'normal' ? HIT_FEEL.heavyKnockback : 1)
        * (elementHit && trace.absorb?.element === 'force' ? ABSORB.force.knockbackScale : 1);
      host.resolveHit(enemy, died, dir.x, dir.y, PLAYER.knockback * PLAYER.combo[trace.stage].knockback * heavy);
    }
    if (!killed && this.breakStagger(trace, contact, time)) {
      tally.staggerBroke = true;
      tally.heaviest = heavierKind(tally.heaviest, 'finisher');
    }
  }

  private rollDamage(trace: SwingTrace, enemy: Enemy, crit: boolean): number {
    const { stats, derived, style, damageScale, passives } = this.host;
    const tier = trace.absorb?.tier ?? 0;
    const riposteScale = BLOCK.riposteDamageScale * (1 + (passives?.riposteDamageBonus ?? 0));
    const staggerMult = staggerDamageMultiplier(enemy.stagger);
    const brokenBonus = staggerMult > 1 ? 1 + (passives?.staggerDamageBonus ?? 0) : 1;
    // 반격 일섬은 담은 단수에 따로 비례하고, 나머지는 콤보 단계의 배율에 담은 힘의 배율을 곱한다.
    const swing = trace.counter
      ? counterDamageScale(tier, JUST_DODGE.counterDamage, JUST_DODGE.counterTierScale)
      : PLAYER.combo[trace.stage].damage
        * (trace.dash ? STYLE_COMBAT.dashStrikeDamageScale : 1)
        * (trace.riposte ? riposteScale : 1);
    const power = trace.counter ? 1 : absorbDamageScale(tier);
    const raw = randomInt(stats.damageMin, stats.damageMax) * swing * critMultiplier(crit, derived.critDamage)
      * damageScale() * power * staggerDamageMultiplier(enemy.stagger) * brokenBonus * style.damageScale * enemy.damageTakenScale;
    return monsterDamageTaken(Math.round(raw), enemy.stats.defense);
  }

  /** 피해 숫자와, 칼이 닿은 자리의 섬광·베인 각도 그대로의 참격선·바닥의 검흔 */
  private showWound(trace: SwingTrace, { enemy, x, y, cutAngle }: Contact, strike: ReturnType<typeof strikeKind>, damage: number, time: number): void {
    const { feedback } = this.host;
    const { impacts } = feedback;
    const { direction: dir } = trace;
    const c = enemy.character;
    const finisher = trace.stage === LAST_STAGE;
    const [color, size] = trace.counter ? ['#c8ecff', 50]
      : strike.crit ? ['#e5be62', finisher ? 54 : 48]
      : [trace.dash ? '#b8dff2' : finisher ? '#e0c28c' : '#eceae4', finisher ? 44 : 33];
    feedback.damage(c.x, c.y - 100, damage, color as string, size as number, dir.x);
    impacts.impact(x, y, dir.x, dir.y, strike.kind, time, c.y);
    impacts.slashCut(x, y, cutAngle, strike.kind, time);
    if (trace.counter) {
      impacts.iaidoCut(x, y, cutAngle, 0x8ce4ff, time, { lengthScale: 3.1, thickScale: 0.82 });
      impacts.groundScar(c.x, c.y, cutAngle, 'slash', time, 0.95);
    } else if (trace.riposte) {
      impacts.iaidoCut(x, y, cutAngle, 0x9ceeff, time, { lengthScale: 1.65, thickScale: 0.52 });
    } else if (finisher && !trace.dash) {
      impacts.groundScar(c.x, c.y, cutAngle, 'slash', time, 0.85);
    }
    this.ripple(trace, x, y, c.y, time);
  }

  /** 담은 힘이 실린 타격, 3타, 반격, 높은 스타일 랭크에서 퍼지는 맑은 파문 */
  private ripple(trace: SwingTrace, x: number, y: number, groundY: number, time: number): void {
    const { feedback, style, resonating, weaponRank } = this.host;
    const tier = trace.absorb?.tier ?? 0;
    const { rank } = style;
    const special = trace.riposte || trace.dash;
    if (tier === 0 && trace.stage !== 2 && !special && rank !== 'A' && rank !== 'S') return;
    const palette = weaponSlashPalette(weaponRank, resonating);
    const color = trace.absorb && !palette.glowWrap ? ABSORB_LOOK[trace.absorb.element].color
      : special ? 0x9ceeff
      : palette.glowWrap || resonating ? palette.spark
      : rank === 'S' ? 0xffe066 : 0xd6f2ff;
    feedback.impacts.resonanceRipple(x, y, color, Math.max(1, tier, trace.stage === 2 ? 2 : 1), time, groundY);
  }

  /** 1·2타가 처음 맞는 순간 몸이 살짝 되밀려 칼이 닿은 느낌을 준다 */
  private recoil(trace: SwingTrace): void {
    if (trace.recoiled) return;
    trace.recoiled = true;
    const { player, ground } = this.host;
    const push = hitRecoilOffset(trace.direction.x, trace.direction.y, trace.stage, trace.counter || !!trace.dash);
    if (push.x === 0 && push.y === 0) return;
    const at = ground.move(player.x, player.y, push.x, push.y * VERTICAL_SPEED_RATIO);
    player.placeAt(at.x, at.y);
  }

  /** 벨 때마다(특히 반격 일섬) 쌓인 내상을 되찾는다. 되찾았으면 true */
  private rally(trace: SwingTrace, time: number): boolean {
    const { player, feedback, gains, hurt, passives } = this.host;
    const hitRecover = Math.max(1, Math.ceil(BLOCK.internalHealOnHit * (1 + (passives?.rallyRecoverBonus ?? 0))));
    const recovered = gains.rally(trace.counter ? hurt.rallyRecoverAmount('counter') : hitRecover);
    if (recovered <= 0) return false;
    if (trace.counter) {
      feedback.impacts.rallyHealPulse(player.x, player.y, time);
      feedback.popup(player.x, player.y - 205, `+${recovered}`, '#9effc0');
    }
    return true;
  }

  /** 힘을 담은 칼질이 정예·보스의 노란 게이지를 깎는다. 다 깎여 기절했으면 true */
  private breakStagger(trace: SwingTrace, { enemy, x, y }: Contact, time: number): boolean {
    const tier = trace.absorb?.tier ?? 0;
    if (trace.counter || tier <= 0 || !enemy.stagger) return false;
    const staggerScale = this.host.hurt.whetstoneStaggerScale(time);
    const scaledTier = staggerScale > 1 ? Math.max(tier + 1, Math.round(tier * staggerScale)) : tier;
    if (!enemy.applyStaggerDamage(time, scaledTier).broke) return false;
    const { feedback } = this.host;
    feedback.impacts.parryBurst(x, y, trace.direction.x, trace.direction.y, 'chainBreak', 3, time, enemy.character.y + 2);
    feedback.impacts.screenFlash(0xffe066, 0.18, 220);
    feedback.audio.playChainBreak();
    feedback.popupOver(enemy, 55, '붕괴', '#ffe875');
    return true;
  }

  // ---------------------------------------------------------------- 칼질 하나의 마무리

  private reward(trace: SwingTrace, tally: SwingTally, time: number): void {
    const { style, gains } = this.host;
    style.hit(time, tally.hits, trace.counter || trace.dash ? 'counter' : 'normal');
    if (tally.action) style.record(time, tally.action);
    if (!tally.lastKill) return;
    style.record(time, 'kill', tally.kills);
    // 스타일 랭크 A·S에서 쓰러뜨리면 공명 조각 하나를 더 얻는다.
    if (style.bonusResonanceParts > 0) gains.resonance(tally.lastKill, style.bonusResonanceParts);
  }

  /** 가장 센 명중에 맞춘 흔들림·타격 정지·소리. 마지막 적을 쓰러뜨리면 느린 화면이 따른다. */
  private feelHit(trace: SwingTrace, tally: SwingTally, cutAngle: number, time: number): void {
    const { heaviest } = tally;
    if (!heaviest) return;
    const { feedback, enemies, style, finaleShowing } = this.host;
    const killed = tally.kills > 0;
    const lastKill = killed && (tally.bossKilled || enemies.every(e => !e.character.alive || e.kind === 'mist-weaver'));
    const finale = tally.bossKilled && finaleShowing;
    if (!finale) feedback.shakeFor(heaviest, trace.direction);
    feedback.hitStop(killed ? heavierKind(heaviest, 'kill') : heaviest);
    feedback.audio.playHit(heaviest, killed, lastKill, trace.stage, style.pitch(trace.stage));
    if (tally.staggerBroke) feedback.zoom(BLOCK.zoomChainBreakPeak);
    if (lastKill && tally.lastKill) feedback.impacts.finishCut(tally.lastKill.x, tally.lastKill.y, cutAngle, time);
    if (finale) return;
    if (lastKill) feedback.feel.slowOut(ATTACK_FEEL.lastKillSlowScale, ATTACK_FEEL.lastKillSlowMs);
    if (heaviest === 'counter') feedback.impacts.screenFlash(0x9fdcff, 0.16);
    else if (heaviest !== 'normal' || lastKill) feedback.impacts.screenFlash(0xffffff, lastKill ? 0.14 : heaviest === 'finisher' ? 0.1 : 0.07);
  }
}

function lengthened(blade: Blade, scale: number): Blade {
  if (scale === 1) return blade;
  const { base, tip } = blade;
  return { base, tip: { x: base.x + (tip.x - base.x) * scale, y: base.y + (tip.y - base.y) * scale } };
}

/** 칼끝이 지나간 각도. 거의 움직이지 않았으면 칼질의 방향을 쓴다 */
function angleOfCut({ sweep, direction }: Swing): number {
  const dx = sweep.current.tip.x - sweep.previous.tip.x, dy = sweep.current.tip.y - sweep.previous.tip.y;
  return Math.hypot(dx, dy) > 4 ? Math.atan2(dy, dx) : Math.atan2(direction.y * VERTICAL_SPEED_RATIO, direction.x);
}
