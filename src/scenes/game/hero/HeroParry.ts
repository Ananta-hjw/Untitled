import { BLOCK, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { ABSORB } from '../../../combat/absorb.ts';
import { BOSS, entersPhaseTwo } from '../../../combat/bossPattern.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { HitKind } from '../../../combat/hitFeel';
import { monsterDamageTaken, type EnemyHit, type MonsterKind } from '../../../combat/monsterTypes.ts';
import { isAttackInGuardDirection, isUnboundActive, parrySlowOutFor, reflectDirection } from '../../../combat/parry.ts';
import { STAGGER, staggerDamageMultiplier } from '../../../combat/stagger.ts';
import type { StrikeGuard } from '../../../combat/strikeOutcome';
import { slipBear } from './bearSlip.ts';
import type { HeroCombat, Spot } from './HeroCombat';

export interface HeroParryHost extends Pick<HeroCombat,
  'now' | 'player' | 'rig' | 'talking' | 'feedback' | 'input' | 'dodge' | 'attack' | 'guard' | 'hurt' | 'absorb' | 'style' | 'gains' | 'stats'
  | 'damageScale' | 'mitigated' | 'stopMoving' | 'refreshHud' | 'questEvent' | 'focusCompanion' | 'resolveHit' | 'bossRoar' | 'isBoss' | 'finaleShowing'> {
  /** 막기 버튼이나 키를 아직 누르고 있는지 (뗀 뒤에야 다음 막기를 받는다) */
  readonly blockHeld: boolean;
}

/** 사건이 날린 투사체·돌진을 막은 결과 (하겔의 서리 창 …) */
export type ProjectileParry = 'perfect' | 'unbound' | 'imperfect' | 'none';

export interface Projectile {
  readonly dir: Spot;
  readonly damage: number;
  /** 차지 패링으로만 막을 수 있다 (하겔의 방패 밀치기) */
  readonly chargeOnly: boolean;
  /** 정밀 패링 배너에 띄울 공격 이름 (생략 시 '서리 창') */
  readonly label?: string;
}

interface Chip {
  label: string;
  color: string;
}

type ParryTier = 1 | 2 | 3;

const CART_CHIP: Chip = { label: '수레 방어', color: '#9fe6ff' };
/** 튕겨내기 자세를 잡는 시간: 세게 튕길수록 길다 */
const DEFLECT_MS: Record<ParryTier, number> = { 1: 165, 2: 190, 3: 225 };

const parryTier = (...levels: number[]): ParryTier => Math.min(3, Math.max(1, ...levels)) as ParryTier;

/**
 * 막기에 성공한 뒤의 일: 정밀 패링·불완전 막기·차지 패링의 보상과 연출.
 * 막았는지 맞았는지는 순수 판정(combat/strikeOutcome.ts)이 먼저 정하고, 자세와 창의 시간은 HeroGuard가 든다.
 */
export class HeroParry {
  private readonly host: HeroParryHost;

  constructor(host: HeroParryHost) {
    this.host = host;
  }

  // ---------------------------------------------------------------- 적의 공격

  /** 차지 패링: 적의 강공격을 깨고 충격을 되돌린다. 공명 구슬 한 칸, 흡수 3단, 내상 전량 회복. */
  charge(enemy: Enemy, guard: StrikeGuard, hit?: EnemyHit): void {
    const { host } = this;
    const at = this.clashPoint({ x: host.player.x + host.player.facing * 60, y: host.player.y - 95 });
    this.holdRelease();
    host.input.takeParry();
    this.unbound({
      away: { x: guard.awayX, y: guard.awayY },
      recoil: 1.15,
      protectMs: 450,
      clash: () => this.clashPoint(at),
      source: enemy.kind,
      strikeBack: () => {
        let killedBoss = false;
        if (guard.ranged && hit) this.reflect(enemy, at, hit, true);
        else if (hit?.remoteParry) {
          enemy.onUnboundParried(host.now, BOSS.unboundStunMs, guard.enemyPushX, guard.enemyPushY, 0);
        } else {
          if (enemy.kind === 'pillar-warden' && enemy.heavyRush) {
            enemy.skillsOf('pillar-warden')?.parryImpact(this.clashPoint(at), host.now, true);
          }
          killedBoss = this.shock(enemy, guard);
        }
        host.focusCompanion(enemy);
        return killedBoss;
      },
      title: '차지 패링',
      chips: recovered => [
        ...(guard.ranged ? [{ label: '강화 반사', color: '#ffe67a' }] : []),
        ...(recovered > 0 ? [{ label: `내상 +${recovered}`, color: '#9ff2c8' }] : []),
      ],
    });
  }

  /** 정밀 패링: 투사체는 되돌려 보내고(reflect), 근접은 적의 연타를 하나씩 받아 낸다(melee). */
  perfect(enemy: Enemy, guard: StrikeGuard, response: 'reflect' | 'melee' | 'none', hit?: EnemyHit): void {
    const { host } = this;
    const { now, player, rig, feedback } = host;
    const { awayX, awayY, ranged } = guard;
    const at = this.clashPoint({ x: player.x + player.facing * 60, y: player.y - 95 });
    this.holdRelease();
    host.guard.land(now);

    const heavyCounter = enemy.heavyRush;
    // 동시 다중 패링 유예·체인·발도 반격 기한을 열고, 곧바로 다시 막고 반격할 수 있게 한다.
    const chain = host.guard.perfect(now, (ranged || hit?.remoteParry) ? undefined : enemy);
    let chainBreak = false, continuing = false, step = 1, total = 1;
    if (response === 'reflect' && hit) {
      this.reflect(enemy, at, hit, false);
    } else if (response === 'melee') {
      // 정예·보스 돌진은 방향을 꺾지 않고 직진 통과한다(guard.pass).
      const result = enemy.onParried(now, BLOCK.stunMs, guard.enemyPushX, guard.enemyPushY, BLOCK.enemyKnockback, true, guard.pass);
      chainBreak = result.outcome === 'chainBreak';
      continuing = result.outcome === 'continueChain';
      step = result.step;
      total = result.total;
    }
    host.gains.power(enemy.kind, chainBreak ? 2 : 1);

    // 튕겨내기 자세를 먼저 잡은 뒤 실제 칼날 자리를 읽어 섬광이 칼날 위에서 터지게 한다.
    this.deflect(chainBreak ? 3 : parryTier(chain, host.absorb.state.tier));
    const clash = this.clashPoint(at);
    if (enemy.kind === 'pillar-warden' && response === 'melee') {
      enemy.skillsOf('pillar-warden')?.parryImpact(clash, now, false);
    }
    this.clashSpark(clash, { x: guard.fromX, y: guard.fromY }, chain, rig?.getBlade());

    if (chainBreak) {
      feedback.audio.playParry('perfect', chain, true);
      feedback.impacts.impactFrame(0xffe488, 62);
      player.flash(0xfff0a0);
    } else {
      feedback.audio.playParry('perfect', chain);
      player.flash(chain >= 2 ? 0xfff0b0 : 0xd0f4ff);
    }
    const stagger = this.staggerFrom(enemy, guard, chainBreak, heavyCounter);
    this.pushHero(awayX, awayY, BLOCK.perfectRecoil);
    host.gains.resonanceOnParry(clash, chainBreak ? BLOCK.chainBreakResonanceBonus : 0);
    const recovered = this.rally(host.hurt.rallyRecoverAmount(chainBreak ? 'chainBreak' : 'parry'));
    this.perfectCard(enemy, { chain, chainBreak, continuing, step, total, ranged, recovered, ...stagger });

    host.focusCompanion(enemy);
    host.style.hit(now, 1, 'counter');
    host.style.record(now, chainBreak ? 'chainBreak' : 'parry');
    this.openNextMove();
    const kind: HitKind = chainBreak ? 'chainBreak' : chain >= 3 ? 'parryHeavy' : 'parry';
    feedback.shakeFor(kind);
    feedback.zoom(chainBreak ? BLOCK.zoomChainBreakPeak : chain >= 2 ? BLOCK.zoomChainPeak : BLOCK.zoomPeak);
    feedback.hitStop(kind);
    // 1·2회는 슬로우아웃 없이 경쾌하게, 3연속·파훼에서만 여운을 건다.
    const slowOut = parrySlowOutFor(chain, chainBreak);
    if (slowOut.durationMs > 0) feedback.feel.slowOut(slowOut.scale, slowOut.durationMs);
  }

  /** 불완전 막기: 담아 둔 기운이 깨지고, 되찾을 수 있는 내상만 입으며 밀려난다. */
  imperfect(enemy: Enemy, guard: StrikeGuard, damageScale: number): void {
    const { host } = this;
    const { player } = host;
    const at = this.clashPoint({ x: player.x + player.facing * 60, y: player.y - 95 });
    this.holdRelease();
    host.guard.land(host.now);
    this.weakGuard({
      at,
      away: { x: guard.awayX, y: guard.awayY },
      damage: enemy.stats.damage * enemy.strikeDamageScale * damageScale,
      title: () => {
        if (guard.parryKind !== 'melee') return '막기';
        const result = enemy.onParried(host.now, BLOCK.imperfectStunMs, guard.enemyPushX, guard.enemyPushY, BLOCK.enemyKnockback * 0.55, false, guard.pass);
        return result.outcome === 'continueChain' ? `막기  ${result.step} / ${result.total}` : '막기';
      },
      chips: [],
    });
  }

  // ---------------------------------------------------------------- 사건의 투사체

  /** 사건이 날린 투사체를 막는다. 바라보는 쪽이 맞고 막기·차지 패링 창 안이면 쳐내고 결과를 돌려준다. */
  projectile({ dir, damage, chargeOnly, label }: Projectile): ProjectileParry {
    const { host } = this;
    const { now, player, rig, guard } = host;
    if (!player?.alive || host.talking) return 'none';
    const length = Math.hypot(dir.x, dir.y) || 1;
    const away = { x: dir.x / length, y: dir.y / length };
    const from = { x: -away.x, y: -away.y };
    const look = rig ? rig.lookDirection : player.facing < 0 ? 'left' : 'right';
    if (!isAttackInGuardDirection(look, from.x, from.y)) return 'none';

    const unbound = isUnboundActive(now, guard.unboundUntil);
    const inStance = !player.isAttacking && host.dodge.progress === 1
      && (guard.blocking || now < guard.guardDeflectUntil || now < guard.guardPoseUntil);
    const chained = !chargeOnly && inStance && now <= guard.parryMultiUntil;
    if (!unbound && !(guard.blocking && !chargeOnly) && !chained) return 'none';

    const clash = this.clashPoint({ x: player.x + from.x * 48, y: player.y - 72 });
    this.holdRelease();
    if (unbound) {
      this.unbound({
        away, recoil: 1.1, protectMs: 400, clash: () => clash, source: 'frost-beetle',
        title: label ? `차지 패링 · ${label} 파쇄` : chargeOnly ? '차지 패링 · 돌진 저지' : '차지 패링 · 서리 창 파쇄',
        chips: () => [CART_CHIP],
      });
      return 'unbound';
    }
    guard.land(now);
    if (now - guard.parryStartedAt <= guard.activePerfectWindowMs || now <= guard.parryMultiUntil) {
      this.perfectProjectile(clash, from, away, label);
      return 'perfect';
    }
    this.weakGuard({ at: clash, away, damage, title: () => '막기', chips: [CART_CHIP] });
    return 'imperfect';
  }

  private perfectProjectile(clash: Spot, from: Spot, away: Spot, label = '서리 창'): void {
    const { host } = this;
    const { now, player, rig, feedback } = host;
    const chain = host.guard.perfect(now, undefined);
    host.gains.power('frost-beetle', 1);
    const tier = parryTier(chain, host.absorb.state.tier);
    const blade = rig?.getBlade();
    this.deflect(tier);
    this.clashSpark(clash, from, chain, blade);
    feedback.impacts.resonanceRipple(clash.x, clash.y, 0x9fe6ff, tier, now, player.y + 2);
    feedback.audio.playParry('perfect', chain);
    player.flash(0xd0f4ff);
    this.pushHero(away.x, away.y, BLOCK.perfectRecoil);
    host.gains.resonanceOnParry(clash, 0);
    if (host.gains.rally(host.hurt.rallyRecoverAmount('parry')) > 0) host.refreshHud();
    feedback.hud.showParryFeedback({
      title: chain >= 2 ? `${label} 패링 ×${chain}` : `${label} 패링`,
      accent: 0x8be4ff,
      titleColor: '#eefaff',
      absorb: host.absorb.banner(),
      chips: [CART_CHIP],
    });
    host.style.hit(now, 1, 'counter');
    host.style.record(now, 'parry');
    this.openNextMove();
    const kind: HitKind = chain >= 3 ? 'parryHeavy' : 'parry';
    feedback.shakeFor(kind);
    feedback.zoom(chain >= 2 ? BLOCK.zoomChainPeak : BLOCK.zoomPeak);
    feedback.hitStop(kind);
  }

  // ---------------------------------------------------------------- 함께 쓰는 단계

  /** 차지 패링의 공통 흐름. strikeBack은 보상 뒤, 연출 앞에 적에게 되돌리는 일이고, 그것으로 보스를 쓰러뜨렸으면 true. */
  private unbound(move: {
    away: Spot; recoil: number; protectMs: number; clash: () => Spot; source: MonsterKind | undefined; title: string;
    chips: (recovered: number) => Chip[]; strikeBack?: () => boolean;
  }): void {
    const { host } = this;
    const { now, player, feedback } = host;
    host.guard.unboundCounter(now);
    host.attack.allowBy(now);
    this.deflectPose(3);
    const clash = move.clash();
    feedback.audio.playUnboundCounter();
    feedback.impacts.parryBurst(clash.x, clash.y, -move.away.x, -move.away.y, 'unbound', 3, now, player.y + 2);
    player.flash(0xfff4b0);
    player.knockback.set(
      move.away.x * BLOCK.perfectRecoil * move.recoil,
      move.away.y * BLOCK.perfectRecoil * move.recoil * VERTICAL_SPEED_RATIO,
    );
    player.invulnerableUntil = Math.max(player.invulnerableUntil, now + move.protectMs);
    host.gains.resonance(clash, BLOCK.unboundResonanceParts);
    host.gains.power(move.source, ABSORB.chargeParryTiers);
    const recovered = host.gains.rallyAll();
    const killedBoss = move.strikeBack?.() ?? false;

    host.style.hit(now, 1, 'counter');
    host.style.record(now, 'unbound');
    host.dodge.resetCooldown(now);
    host.questEvent({ type: 'parry', charge: true });
    feedback.hud.showParryFeedback({
      title: move.title,
      accent: 0xffd24c,
      titleColor: '#fff4b8',
      absorb: host.absorb.banner(),
      chips: move.chips(recovered),
      heavy: true,
    });
    // 이름 있는 보스를 이 충격으로 쓰러뜨렸으면 마무리 연출의 흔들림과 느린 화면을 덮지 않는다.
    const finale = killedBoss && host.finaleShowing;
    if (!finale) feedback.shakeFor('unbound');
    feedback.zoom(BLOCK.zoomUnboundPeak, BLOCK.zoomInMs, 240);
    feedback.hitStop('unbound');
    if (!finale) feedback.feel.slowOut(BLOCK.unboundSlowOutScale, BLOCK.unboundSlowOutMs);
    host.refreshHud();
  }

  /** 불완전 막기의 공통 흐름. title은 적이 막힌 것을 겪은 뒤에 정해진다. */
  private weakGuard(block: { at: Spot; away: Spot; damage: number; title: () => string; chips: readonly Chip[] }): void {
    const { host } = this;
    const { now, player, feedback } = host;
    host.guard.imperfect(now);
    const lostPower = host.absorb.lose();
    host.stopMoving();
    host.attack.clearStage();
    feedback.audio.playParry('imperfect', 1);
    feedback.impacts.parryBurst(block.at.x, block.at.y, -block.away.x, -block.away.y, 'imperfect', 1, now, player.y + 2);
    const { applied, nextHp } = host.hurt.guardInternal(now, host.mitigated(block.damage), player.hp, player.maxHp);
    if (applied > 0) {
      player.hp = Math.max(Math.min(player.hp, player.hpFloor), nextHp);
      feedback.damage(player.x, player.y - 190, applied, '#e896dc', 32);
    }
    player.flash(0xffaa55);
    this.pushHero(block.away.x, block.away.y, BLOCK.imperfectKnockback);
    this.guardPose('guard');
    const title = block.title();
    host.attack.allowBy(now + 90);
    const chips = [...block.chips];
    if (applied > 0) chips.push({ label: `내상 ${applied}`, color: '#f2a4e4' });
    if (lostPower) chips.push({ label: '기운 흩어짐', color: '#b4becd' });
    feedback.hud.showParryFeedback({ title, accent: 0xe89348, titleColor: '#ffd4a3', chips });
    feedback.shakeFor('imperfectGuard');
    feedback.hitStop('imperfectGuard');
    host.refreshHud();
  }

  /** 정밀 패링이 정예·보스의 노란 게이지를 깎는다: 연타를 끝까지 받아 냈을 때, 곰의 큰 돌진을 받아 냈을 때 */
  private staggerFrom(enemy: Enemy, guard: StrikeGuard, chainBreak: boolean, heavyCounter: boolean): { broke: boolean; lost: number } {
    const { now, feedback } = this.host;
    const c = enemy.character;
    let broke = false, lost = 0;
    if (chainBreak && enemy.stagger) {
      const hit = enemy.applyStaggerAmount(now, STAGGER.chainBreakDamage);
      lost = hit.lost;
      if (hit.broke) {
        broke = true;
        feedback.audio.playChainBreak();
        feedback.impacts.parryBurst(c.x, c.y - 60, -guard.awayX, -guard.awayY, 'chainBreak', 3, now, c.y + 2);
        feedback.impacts.screenFlash(0xffe066, 0.2, 240);
        feedback.popupOver(enemy, 55, '붕괴', '#ffe875');
      } else if (hit.lost > 0) {
        feedback.popupOver(enemy, 45, `태세 -${hit.lost}`, '#ffe066');
      }
    }
    // 서리갈기 곰: 도약 덮치기·수레 돌진을 받아 내면 얼음에 미끄러지며 게이지가 더 깎인다.
    if (heavyCounter && enemy.stagger && !broke) {
      const extra = slipBear(enemy, now, feedback);
      lost += extra.lost;
      broke = extra.broke;
    }
    return { broke, lost };
  }

  /**
   * 정밀 패링 결과 카드. 화면을 깔끔하게 두려고 단발 패링은 소리와 섬광으로만 알리고,
   * 연속 패링·파훼·반사·게이지 피해·내상 회수·최대 흡수일 때만 띄운다.
   */
  private perfectCard(enemy: Enemy, r: {
    chain: number; chainBreak: boolean; continuing: boolean; step: number; total: number; ranged: boolean; recovered: number; broke: boolean; lost: number;
  }): void {
    const { host } = this;
    const chips: Chip[] = [];
    if (r.broke) chips.push({ label: '태세 붕괴', color: '#ffe875' });
    else if (r.lost > 0) chips.push({ label: `태세 -${r.lost}`, color: '#ffe67a' });
    if (r.recovered > 0) chips.push({ label: `내상 +${r.recovered}`, color: '#9ff2c8' });
    const heavy = r.chainBreak || r.chain >= 3;
    const linked = r.continuing || r.chain >= 2;
    if (!heavy && !linked && !r.ranged && !chips.length && host.absorb.state.tier < ABSORB.maxTier) return;
    const title = r.chainBreak ? (r.broke ? `${enemy.stats.name} 기절!` : '연타 파훼')
      : r.continuing ? `연속 패링  ${r.step} / ${r.total}`
      : r.ranged ? '투사체 반사'
      : r.chain >= 2 ? `정밀 패링 ×${r.chain}` : '정밀 패링';
    host.feedback.hud.showParryFeedback({
      title,
      accent: heavy ? 0xffd866 : linked ? 0xffe08a : 0x8be4ff,
      titleColor: heavy || linked ? '#fff0b2' : '#eefaff',
      absorb: host.absorb.banner(),
      chips,
      heavy,
    });
  }

  /** 되돌린 원거리 공격은 온 방향 그대로 날아간다 */
  private reflect(enemy: Enemy, at: Spot, hit: EnemyHit, unbound: boolean): void {
    const { player, now } = this.host, back = enemy.shotParried(now);
    const dir = back ? reflectDirection(player.x - back.x, player.y - back.y) : reflectDirection(hit.dx, hit.dy);
    this.host.absorb.reflect(enemy, at.x, at.y, dir.x, dir.y, unbound, hit.damageScale ?? 1, now, hit.projectileArt);
  }

  /** 차지 패링의 반사 충격: 적의 공격을 깨고 피해를 준다 (기절은 없다). 보스를 쓰러뜨렸으면 true */
  private shock(enemy: Enemy, guard: StrikeGuard): boolean {
    const { host } = this;
    const c = enemy.character;
    enemy.onUnboundParried(host.now, BOSS.unboundStunMs, guard.enemyPushX, guard.enemyPushY, BLOCK.enemyKnockback);
    if (!c.alive || enemy.untouchable) return false;
    const damage = monsterDamageTaken(
      Math.round(host.stats.damageMax * BOSS.unboundCounterScale * host.damageScale() * staggerDamageMultiplier(enemy.stagger) * (enemy.damageTakenScale ?? 1)),
      enemy.stats.defense,
    );
    const died = c.hurt(damage, 0xfff0a0);
    host.feedback.damage(c.x, c.y - 125, damage, '#ffe878', 56);
    const killedBoss = died && host.isBoss(enemy);
    if (died) host.resolveHit(enemy, true, guard.enemyPushX, guard.enemyPushY, BLOCK.enemyKnockback * 1.5);
    else if (enemy.boss && entersPhaseTwo(enemy.phase, c.hp, c.maxHp)) host.bossRoar(enemy);
    return killedBoss;
  }

  /** 내상을 되찾고, 되찾았으면 초록 맥동과 숫자를 띄운다 */
  private rally(amount: number): number {
    const { now, player, feedback, gains, refreshHud } = this.host;
    const recovered = gains.rally(amount);
    if (recovered > 0) {
      feedback.impacts.rallyHealPulse(player.x, player.y, now);
      feedback.popup(player.x, player.y - 205, `+${recovered}`, '#9effc0');
      refreshHud();
    }
    return recovered;
  }

  /** 패링에 성공하면 곧바로 반격할 수 있고 회피 대기도 줄어든다 */
  private openNextMove(): void {
    const { host } = this;
    host.attack.allowBy(host.now);
    host.questEvent({ type: 'parry' });
    host.dodge.refund(host.now, BLOCK.dodgeRefundMs);
  }

  /** 누른 채로 막았으면 한 번 떼어야 다음 막기를 받는다 */
  private holdRelease(): void {
    if (this.host.blockHeld) this.host.input.requireBlockRelease();
  }

  private pushHero(awayX: number, awayY: number, speed: number): void {
    this.host.player.knockback.set(awayX * speed, awayY * speed * VERTICAL_SPEED_RATIO);
  }

  /** 튕겨내기 자세와 그 시간 */
  private deflect(tier: ParryTier): void {
    this.host.guard.deflect(this.host.now, DEFLECT_MS[tier]);
    this.deflectPose(tier);
  }

  private deflectPose(tier: ParryTier): void {
    this.host.rig?.setParryTier(tier);
    this.guardPose('deflect');
  }

  private guardPose(mode: 'guard' | 'deflect'): void {
    const { rig } = this.host;
    if (!rig) return;
    rig.setGuarding(true);
    rig.setGuardMode(mode);
    rig.triggerGuardRecoil();
  }

  /** 칼날 가운데보다 조금 끝쪽: 부딪치는 자리. 칼 그림이 없으면 fallback */
  private clashPoint(fallback: Spot): Spot {
    const blade = this.host.rig?.getBlade();
    if (!blade) return fallback;
    return { x: blade.base.x + (blade.tip.x - blade.base.x) * 0.55, y: blade.base.y + (blade.tip.y - blade.base.y) * 0.55 };
  }

  /** 칼날의 기울기에 맞춘 충돌 섬광 */
  private clashSpark(at: Spot, from: Spot, chain: number, blade: { base: Spot; tip: Spot } | undefined): void {
    const { now, player, feedback } = this.host;
    const dx = blade ? blade.tip.x - blade.base.x : 0;
    const dy = blade ? blade.tip.y - blade.base.y : 0;
    const sourceAngle = Math.atan2(from.y, from.x);
    const bladeAngle = dx || dy ? Math.atan2(dy, dx) : sourceAngle + Math.PI / 2;
    feedback.impacts.parryClash(at.x, at.y, bladeAngle, sourceAngle, chain, now, player.y + 2);
  }
}
