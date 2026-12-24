import type { Enemy } from '../../../combat/Enemy';
import { MonsterSprite } from '../../../combat/MonsterSprite';
import { shellBlocks } from '../../../combat/monsterTypes';
import type { HeroCombat } from './HeroCombat';

const POPUP_LIFT = 40;

/** 칼이 닿았는데 껍질·방패·받아치기에 막히는 경우. 막히면 피해도 밀림도 없다. */
export class ShellContact {
  private readonly host: Pick<HeroCombat, 'now' | 'player' | 'feedback'>;

  constructor(host: ShellContact['host']) {
    this.host = host;
  }

  /** 막혔으면 true. piercing은 반격이나 7단의 칼처럼 껍질을 뚫는 공격, (x, y)는 칼이 닿은 자리 */
  blocked(enemy: Enemy, piercing: boolean, x: number, y: number): boolean {
    const { now, player, feedback } = this.host;
    const c = enemy.character;
    if (!(c.sprite instanceof MonsterSprite)) return false;
    // 하겔처럼 싸움이 몸을 움직이는 적은 그 싸움이 정한다 (encounters/HagelTrial.ts).
    const scripted = enemy.scriptedContact(player.x, player.y, piercing, { x, y, time: now });
    if (scripted) {
      if (scripted.popup) {
        this.clang(enemy, x, y, scripted.heavy ? 'crit' : 'normal');
        feedback.popupOver(enemy, POPUP_LIFT, scripted.popup, scripted.color ?? '#bfe8ff');
      }
      return scripted.blocked;
    }
    // 브람의 받아치기(combat/bramDuel.ts): 칼을 세운 앞에서 치면 막고 곧바로 되받아 벤다.
    if (enemy.bladeContact(now, player.x, player.y, piercing)) {
      this.clang(enemy, x, y, 'crit');
      feedback.popupOver(enemy, POPUP_LIFT, '받아치기!', '#ffe7a3');
      return true;
    }
    if (enemy.shellOpen(now)) return false; // 파쇄 일격에 깨진 등딱지는 한동안 막지 못한다
    if (!shellBlocks(enemy.kind, c.sprite.facingVector(), player.x - c.x, player.y - c.y, piercing)) return false;
    c.sprite.reactToShell(false);
    this.clang(enemy, x, y, 'normal');
    const countered = enemy.onShellBlocked(now, player.x - c.x, player.y - c.y);
    feedback.popup(c.x, c.y - 140, countered ? '반격!' : '막힘', countered ? '#ffd78a' : '#bfe8ff');
    return true;
  }

  private clang(enemy: Enemy, x: number, y: number, kind: 'normal' | 'crit'): void {
    const { now, player, feedback } = this.host;
    const c = enemy.character;
    feedback.audio.playShellBlock();
    feedback.impacts.impact(x, y, Math.sign(c.x - player.x) || 1, 0, kind, now, c.y);
  }
}
