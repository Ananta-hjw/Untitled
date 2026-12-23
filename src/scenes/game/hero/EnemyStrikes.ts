import { NPC_COMBAT } from '../../../config.ts';
import type { Enemy } from '../../../combat/Enemy';
import { strikeReaches } from '../../../combat/justDodge.ts';
import { enemyHitReaches, hitParryKind, type EnemyHit } from '../../../combat/monsterTypes.ts';
import { strikeOutcome, type StrikeHero } from '../../../combat/strikeOutcome.ts';
import type { Npc } from '../../../entities/Npc';
import { woundFrom, type HeroDamage } from './HeroDamage.ts';
import type { HeroCombat, Spot } from './HeroCombat';
import type { HeroParry } from './HeroParry';

/** 이만큼(적의 보통 피해 배율) 센 공격은 크게 맞은 것으로 본다 */
const HEAVY_STRIKE_SCALE = 1.25;

export interface EnemyStrikesHost extends Pick<HeroCombat,
  'now' | 'player' | 'rig' | 'talking' | 'ground' | 'feedback' | 'dodge' | 'guard' | 'hurt'> {
  readonly damage: HeroDamage;
  readonly parry: HeroParry;
  /** 설정에 따른 저스트 회피 인정 시간 (ms) */
  readonly justDodgeWindow: number;
  justDodge(enemy: Enemy): void;
  /** 주인공 대신 맞을 수 있는 곁의 사람들 (수비대, 동료) */
  allies(): readonly Npc[];
  allyInjured(npc: Npc): void;
  /** 생명의 장막이 이 일격을 대신 받았으면 true */
  consumeWard(): boolean;
  /** 막지 못한 일격을 대신 받아 막아선 동료 */
  intercept(source: Spot): Spot | undefined;
  /** 물줄기 채찍에 맞은 자리의 물보라 (정원지기) */
  waterWhip(at: Spot, dirX: number): void;
}

/**
 * 적의 공격이 닿는 순간: 누가 맞는지, 막았는지, 맞았는지를 가려 맡은 객체에 넘긴다.
 * 판정은 순수 combat/strikeOutcome.ts, 막은 뒤는 HeroParry, 맞은 뒤는 HeroDamage가 한다.
 */
export class EnemyStrikes {
  private readonly host: EnemyStrikesHost;

  constructor(host: EnemyStrikesHost) {
    this.host = host;
  }

  /** 공격이 누군가에게 닿았으면(막거나 피한 것 포함) true */
  receive(enemy: Enemy, hit?: EnemyHit): boolean {
    const { host } = this;
    const { player, now, ground } = host;
    const c = enemy.character;
    if (!player.alive || host.talking) return false;
    const reaches = (x: number, y: number) => hit
      ? enemyHitReaches(hit, x, y) && ((!hit.cone && enemy.kind !== 'swamp-lurker') || ground.hasClearPath(hit.fromX, hit.fromY, x, y, 4))
      : strikeReaches(c.x, c.y, c.facing, x, y);
    if (!reaches(player.x, player.y) && this.hitAlly(enemy, reaches, hit)) return true;

    const outcome = strikeOutcome({
      now,
      hit,
      enemy: { x: c.x, y: c.y, elite: enemy.elite, charging: enemy.chargingNow(now), lastStrikeAt: enemy.lastStrikeAt },
      hero: this.stance(enemy),
      reaches,
    });
    switch (outcome.kind) {
      case 'miss': return false;
      case 'just-dodge': host.justDodge(enemy); return true;
      case 'charge-parry': host.parry.charge(enemy, outcome.guard, hit); return true;
      case 'perfect-parry': host.parry.perfect(enemy, outcome.guard, outcome.response, hit); return true;
      case 'guard': host.parry.imperfect(enemy, outcome.guard, hit?.damageScale ?? 1); return true;
      case 'hit':
        if (!this.shielded(enemy, hit)) this.wound(enemy, hit);
        return true;
    }
  }

  /** 주인공이 닿지 않는 곳에 있을 때: 닿는 사람 가운데 가장 가까운 한 명이 받는다 */
  private hitAlly(enemy: Enemy, reaches: (x: number, y: number) => boolean, hit?: EnemyHit): boolean {
    const { host } = this;
    const c = enemy.character;
    const ally = host.allies().filter(npc => npc.canFight && reaches(npc.x, npc.y))
      .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
    if (!ally) return false;
    const source = hit ? { x: ally.x - hit.dx, y: ally.y - hit.dy } : c;
    const result = ally.receiveCombatHit(host.now, source, enemy.stats.damage * enemy.strikeDamageScale * (hit?.damageScale ?? 1));
    if (result === 'injured') host.allyInjured(ally);
    if (result === 'miss') return false;
    const blocked = result === 'blocked';
    host.feedback.impacts.impact(ally.x, ally.y - 65, Math.sign(c.x - ally.x), 0, blocked ? 'counter' : 'normal', host.now, ally.y + 2);
    if (blocked && hitParryKind(hit) === 'melee') enemy.interrupt(host.now, NPC_COMBAT.blockStunMs);
    return true;
  }

  /** 판정에 넘길 주인공의 자세 */
  private stance(enemy: Enemy): StrikeHero {
    const { player, rig, dodge, guard, justDodgeWindow } = this.host;
    return {
      x: player.x, y: player.y,
      dir: rig ? rig.lookDirection : player.facing < 0 ? 'left' : 'right',
      invulnerableUntil: player.invulnerableUntil,
      attacking: player.isAttacking,
      dodgeProgress: dodge.progress,
      dodgeOrigin: dodge.origin,
      dodgeStartedAt: dodge.startedAt,
      justDodged: dodge.justDodged,
      justDodgeWindow,
      unboundUntil: guard.unboundUntil,
      blocking: guard.blocking,
      parryStartedAt: guard.parryStartedAt,
      perfectWindowMs: guard.activePerfectWindowMs,
      parryMultiUntil: guard.parryMultiUntil,
      guardDeflectUntil: guard.guardDeflectUntil,
      guardPoseUntil: guard.guardPoseUntil,
      parryGraceUntil: guard.parryGraceUntil,
      parriedBefore: guard.parryMultiHitEnemies.has(enemy),
    };
  }

  /** 막지 못한 일격을 장막이나 막아선 동료가 대신 받았으면 true */
  private shielded(enemy: Enemy, hit?: EnemyHit): boolean {
    const { host } = this;
    const { player, now, feedback } = host;
    const c = enemy.character;
    const source = hit ? { x: player.x - hit.dx * 80, y: player.y - hit.dy * 80 } : { x: c.x, y: c.y };
    if (this.warded(source)) return true;
    const guardian = host.intercept(source);
    if (!guardian) return false;
    feedback.impacts.impact(guardian.x, guardian.y - 65, Math.sign(source.x - guardian.x) || 1, 0, 'counter', now, guardian.y + 2);
    feedback.audio.playParry('perfect', 1);
    feedback.popup(guardian.x, guardian.y - 200, '막아서기!', '#ffd9a0');
    if (hitParryKind(hit) === 'melee') enemy.interrupt(now, NPC_COMBAT.blockStunMs);
    feedback.shake(120, 0.004);
    return true;
  }

  /** 생명의 장막(손님 미렐): 막지 못한 일격 하나를 얇은 막이 대신 받고 사라진다. 바닥 공격도 이것으로 막는다. */
  warded(source: Spot): boolean {
    const { host } = this;
    if (!host.consumeWard()) return false;
    const { player, now, feedback } = host;
    feedback.impacts.impact(player.x, player.y - 70, Math.sign(source.x - player.x) || 1, 0, 'counter', now, player.y + 2);
    feedback.audio.playParry('perfect', 1);
    feedback.popup(player.x, player.y - 210, '장막이 막았다', '#fff6e0');
    host.damage.protect();
    return true;
  }

  private wound(enemy: Enemy, hit?: EnemyHit): void {
    const { host } = this;
    // 보스의 부식 산탄처럼 공격마다 배율(damageScale)이 다를 수 있다.
    const scale = enemy.strikeDamageScale * (hit?.damageScale ?? 1);
    const dir = { x: hit?.dx ?? enemy.character.facing, y: hit?.dy ?? 0 };
    const heavy = enemy.boss || !!enemy.midBoss || enemy.chargingNow(host.now) || scale >= HEAVY_STRIKE_SCALE;
    host.damage.land({
      ...woundFrom(enemy, scale), dir, push: 1, heavy,
      color: heavy ? '#ff6454' : '#ff8a7a',
      afflict: () => this.afflict(enemy, dir.x),
    });
  }

  /** 맞은 자리에 남는 것: 가루와 반점의 둔화, 물줄기의 물보라 */
  private afflict(enemy: Enemy, dirX: number): void {
    const { player, now, hurt, feedback, waterWhip } = this.host;
    if (enemy.kind === 'ashen-moth') {
      if (hurt.ashDust(now)) feedback.hud.showCallout('잿빛 가루에 몸이 무거워졌다');
      feedback.impacts.dust(player.x, player.y - 60, 5, now, 40);
    }
    // 이미 더 강한 둔화(나방 가루·진흙)가 걸려 있으면 그쪽을 남긴다.
    if (enemy.kind === 'ashen-hound' && hurt.corrode(now)) feedback.hud.showCallout('잿빛 반점이 번졌다 · 방어 약화 · 둔화');
    const pose = enemy.strikePose;
    if (enemy.strikeTheme === 'water' && (pose === 'whip' || pose === 'backstep' || pose === 'rush' || pose === 'sweep')) {
      waterWhip(player, dirX);
      feedback.audio.playWaterWhipImpact();
    }
  }
}
