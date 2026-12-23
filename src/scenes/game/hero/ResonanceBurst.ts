import { resonanceSlashPalette } from '../../../combat/attackFeel.ts';
import { STYLE_COMBAT, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import type { HeroCombat } from './HeroCombat';

/** 불티와 잔상 사이의 간격, 잔상이 남기 시작하는 빠르기 */
const EMBER_MS = 115;
const GHOST_MS = 105;
const GHOST_SPEED = 160;

export interface ResonanceBurstHost extends Pick<HeroCombat, 'player' | 'rig' | 'enemies' | 'feedback' | 'dodge' | 'style' | 'weaponRank'> {
  /** 지금 걷는 빠르기 (px/s) */
  readonly walkSpeed: number;
  flashScreen(ms: number, red: number, green: number, blue: number): void;
}

/** 공명이 터지는 순간의 폭발과, 이어지는 동안의 불티와 잔상. 색은 무기의 승급 단계를 따른다. */
export class ResonanceBurst {
  private nextEmberAt = 0;
  private nextGhostAt = 0;
  private readonly host: ResonanceBurstHost;

  constructor(host: ResonanceBurstHost) {
    this.host = host;
  }

  burst(time: number): void {
    const { player, feedback, style, weaponRank, flashScreen } = this.host;
    const palette = resonanceSlashPalette(weaponRank);
    flashScreen(180, (palette.spark >> 16) & 0xff, (palette.spark >> 8) & 0xff, palette.spark & 0xff);
    feedback.shake(125, 0.0085);
    feedback.zoom(STYLE_COMBAT.resonanceBurstZoomPeak, 32, 260);
    feedback.feel.slowOut(STYLE_COMBAT.resonanceBurstSlowScale, STYLE_COMBAT.resonanceBurstSlowMs);
    feedback.audio.playResonanceActivate();
    feedback.impacts.resonanceBurst(player.x, player.y, time, {
      primary: palette.bladeSheath, secondary: palette.dualAccent ?? palette.outer, bright: palette.inner,
    });
    style.record(time, 'resonance');
    this.pushAround(time, palette.spark);
    this.nextEmberAt = time + 90;
    this.nextGhostAt = time + 120;
  }

  /** 공명이 이어지는 동안 */
  sustain(time: number): void {
    const { player, rig, dodge, feedback, walkSpeed, weaponRank } = this.host;
    if (time >= this.nextEmberAt) {
      this.nextEmberAt = time + EMBER_MS;
      const palette = resonanceSlashPalette(weaponRank);
      feedback.impacts.resonanceEmber(player.x, player.y, time, { primary: palette.bladeSheath, bright: palette.dualAccent ?? palette.inner });
    }
    if (walkSpeed > GHOST_SPEED && !dodge.active && !player.isAttacking && time >= this.nextGhostAt && rig) {
      this.nextGhostAt = time + GHOST_MS;
      feedback.effects.spawnGhost(rig, player.x, player.y, player.y - 1, time, resonanceSlashPalette(weaponRank).bladeSheath, 0.24);
    }
  }

  /** 둘러싼 적(보스 제외)을 밀쳐 내며 짧게 굳혀 빠져나갈 틈을 연다 */
  private pushAround(time: number, color: number): void {
    const { player, enemies } = this.host;
    const { resonanceBurstRadius: radius, resonanceBurstPush: push, resonanceBurstStunMs: stunMs } = STYLE_COMBAT;
    for (const enemy of enemies) {
      const c = enemy.character;
      if (!c.alive || enemy.untouchable || enemy.boss || enemy.midBoss) continue;
      const dx = c.x - player.x, dy = (c.y - player.y) / VERTICAL_SPEED_RATIO;
      const distance = Math.hypot(dx, dy);
      if (distance > radius) continue;
      const nx = distance > 1e-3 ? dx / distance : player.facing;
      const ny = distance > 1e-3 ? dy / distance : 0;
      c.knockback.set(nx * push, ny * push * VERTICAL_SPEED_RATIO);
      enemy.interrupt(time, stunMs);
      c.flash(color);
    }
  }
}
