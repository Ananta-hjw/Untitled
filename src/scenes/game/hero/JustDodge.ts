import type { Enemy } from '../../../combat/Enemy';
import { JUST_DODGE } from '../../../config.ts';
import { slipBear } from './bearSlip.ts';
import type { HeroCombat } from './HeroCombat';

export interface JustDodgeHost extends Pick<HeroCombat,
  'now' | 'player' | 'rig' | 'feedback' | 'dodge' | 'attack' | 'aim' | 'style' | 'passives' | 'focusCompanion'> {
  /** 지금 자리에서의 회피 대기 시간 (ms) */
  dodgeCooldownMs(): number;
  /** 회피 버튼을 지금 상태에 맞춘다 */
  showDodgeReady(ready: boolean): void;
  flashScreen(ms: number, red: number, green: number, blue: number): void;
}

/** 저스트 회피의 보상: 느린 화면, 다음 공격 한 번의 반격 일섬, 짧아진 회피 대기, 멈칫한 적 */
export class JustDodge {
  private readonly host: JustDodgeHost;

  constructor(host: JustDodgeHost) {
    this.host = host;
  }

  reward(enemy: Enemy): void {
    const { host } = this;
    const { now, player, rig, feedback, dodge } = host;
    const heavyCounter = enemy.heavyRush;
    dodge.markJust(now, host.dodgeCooldownMs(), JUST_DODGE.cooldownRefundRatio);
    feedback.feel.slowMotion(JUST_DODGE.slowMs + (host.passives?.justDodgeSlowBonusMs ?? 0));
    host.aim.counterTarget = enemy;
    host.attack.openCounter(now);
    host.showDodgeReady(dodge.ready(now));
    enemy.interrupt(now, JUST_DODGE.stunMs);
    if (heavyCounter && enemy.stagger) slipBear(enemy, now, feedback);
    host.focusCompanion(enemy, 'dodge');
    host.style.record(now, 'justDodge');
    if (rig) feedback.effects.spawnGhost(rig, player.x, player.y, player.y - 1, now, 0x8eeeff, 0.56);
    feedback.impacts.dust(player.x, player.y, 6, now, 60);
    feedback.audio.playJustDodge?.();
    host.flashScreen(120, 170, 220, 255);
  }
}
