import type { Enemy } from '../../../combat/Enemy';
import { monsterDamageTaken } from '../../../combat/monsterTypes.ts';
import { SHATTER } from '../../../combat/shatter.ts';
import { staggerDamageMultiplier } from '../../../combat/stagger.ts';
import { ATTACK_FEEL, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import type { HeroCombat } from './HeroCombat';

export interface ShatterBlowHost extends Pick<HeroCombat, 'now' | 'enemies' | 'feedback' | 'style' | 'hurt' | 'passives' | 'shellBlocked' | 'resolveHit' | 'isBoss'> {
  /** 쓰러뜨리면 이름과 칭호가 뜨는 마무리 연출이 있는 보스인지 */
  hasFinale(enemy: Enemy): boolean;
  /** 맞은 적의 몸이 움찔한다 */
  flinch(enemy: Enemy): void;
}

/**
 * 파쇄 일격(systems/ShatterSkill.ts)이 적 하나를 내려쳤을 때: 큰 피해, 등딱지 깨기, 정예·보스의 노란 게이지 크게 깎기.
 * 보통 적은 공격 중이어도 끊기고 밀려난다(무거운 한 방).
 */
export class ShatterBlow {
  private readonly host: ShatterBlowHost;

  constructor(host: ShatterBlowHost) {
    this.host = host;
  }

  strike(enemy: Enemy, damage: number, dirX: number, dirY: number, quickCancel = false): void {
    const { now, enemies, feedback, style, shellBlocked, resolveHit, isBoss, hasFinale } = this.host;
    const { impacts, audio } = feedback;
    const c = enemy.character;
    const chestY = c.y - enemy.stats.height * 0.45;
    if (shellBlocked(enemy, true, c.x, chestY, true)) return;
    enemy.breakShell(now + SHATTER.shellBreakMs, now);
    const staggerMult = staggerDamageMultiplier(enemy.stagger);
    const brokenBonus = staggerMult > 1 ? 1 + (this.host.passives?.staggerDamageBonus ?? 0) : 1;
    const taken = monsterDamageTaken(
      Math.round(damage * staggerMult * brokenBonus * style.damageScale * (enemy.damageTakenScale ?? 1)),
      enemy.stats.defense,
    );
    const died = c.hurt(taken, 0xffe0a0);
    const lastKill = died && (isBoss(enemy) || enemies.every(e => !e.character.alive || e.kind === 'mist-weaver'));
    audio.playHit('finisher', died, lastKill, 2, style.pitch(2));
    feedback.damage(c.x, c.y - 125, taken, '#ffd27a', 58, dirX);
    impacts.impact(c.x, chestY, dirX, dirY, 'finisher', now, c.y);
    if (lastKill) {
      impacts.finishCut(c.x, chestY, Math.atan2(dirY * VERTICAL_SPEED_RATIO, dirX), now);
      if (!(isBoss(enemy) && hasFinale(enemy))) feedback.feel.slowOut(ATTACK_FEEL.lastKillSlowScale, ATTACK_FEEL.lastKillSlowMs);
    }
    feedback.hitStop('shatter');
    style.hit(now, 1, 'counter');
    style.record(now, 'shatter');
    if (died) style.record(now, 'kill');
    if (died || enemy.boss || enemy.elite) resolveHit(enemy, died, dirX, dirY, SHATTER.push);
    else this.throwBack(enemy, dirX, dirY);
    // 보스가 포효로 넘어간 뒤에 깎아야, 포효 중에는 자세가 무너지지 않는 규칙이 지켜진다.
    if (!died) this.crackStance(enemy, dirX, dirY, chestY, quickCancel ? 1.5 : 1);
  }

  private throwBack(enemy: Enemy, dirX: number, dirY: number): void {
    enemy.character.knockback.set(dirX * SHATTER.push, dirY * SHATTER.push * VERTICAL_SPEED_RATIO);
    enemy.interrupt(this.host.now);
    this.host.flinch(enemy);
  }

  private crackStance(enemy: Enemy, dirX: number, dirY: number, chestY: number, bonusScale = 1): void {
    const { now, feedback, hurt } = this.host;
    const c = enemy.character;
    const base = Math.max(SHATTER.staggerDamage, Math.round(SHATTER.staggerDamage * bonusScale));
    const scale = hurt?.whetstoneStaggerScale(now) ?? 1;
    const amount = scale > 1 ? Math.max(base + 1, Math.round(SHATTER.staggerDamage * bonusScale * scale)) : base;
    if (!enemy.stagger || !enemy.applyStaggerAmount(now, amount).broke) return;
    feedback.impacts.parryBurst(c.x, chestY, dirX, dirY, 'chainBreak', 3, now, c.y + 2);
    feedback.impacts.screenFlash(0xffe066, 0.18, 220);
    feedback.audio.playChainBreak();
    feedback.popupOver(enemy, 55, '붕괴', '#ffe875');
  }
}
