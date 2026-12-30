import type Phaser from 'phaser';
import { chargeParryProgress, isUnboundActive } from '../../../combat/parry.ts';
import { BLOCK, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { attackVector } from '../../../entities/heroFrames.ts';
import type { HeroSprite } from '../../../entities/HeroSprite';
import type { HeroCombat } from './HeroCombat';

export interface GuardPainterHost extends Pick<HeroCombat, 'player' | 'rig' | 'dodge' | 'guard' | 'absorb'> {
  /** 막기 호와 고리를 그리는 붓 (화면을 만들 때 생긴다) */
  readonly shield: Phaser.GameObjects.Graphics | undefined;
}

/** 지금 막기의 어느 순간인지. 자세와 그림이 함께 이것을 본다. */
interface GuardLook {
  readonly blocking: boolean;
  /** 정밀 패링이 되는 동안 / 그 뒤 불완전 막기가 되는 동안 */
  readonly perfect: boolean;
  readonly imperfect: boolean;
  /** 막기를 누른 뒤 지난 시간 */
  readonly elapsed: number;
  readonly perfectMs: number;
  /** 차지 패링을 모으는 중 / 다 모음 / 뗀 뒤 받아칠 수 있는 동안 */
  readonly charging: boolean;
  readonly ready: boolean;
  readonly unbound: boolean;
  /** 튕겨 낸 자세 / 막고 되밀린 자세 */
  readonly deflect: boolean;
  readonly recoil: boolean;
}

/** 방어 호가 도는 가운데와 바라보는 각도 */
interface Fan {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
}

/** 막아 주는 부채꼴의 절반 각도 */
const HALF_FAN = ((BLOCK.guardAngleDeg / 2) * Math.PI) / 180;

/** 막기 자세를 잡아 주고, 방어 호·차지 고리·칼날의 빛을 그린다. */
export class GuardPainter {
  private readonly host: GuardPainterHost;
  private dirty = false;
  private readonly lookBuf: {
    blocking: boolean; perfect: boolean; imperfect: boolean; elapsed: number; perfectMs: number;
    charging: boolean; ready: boolean; unbound: boolean; deflect: boolean; recoil: boolean;
  } = { blocking: false, perfect: false, imperfect: false, elapsed: 0, perfectMs: 1, charging: false, ready: false, unbound: false, deflect: false, recoil: false };

  constructor(host: GuardPainterHost) {
    this.host = host;
  }

  update(time: number): void {
    const { player, rig, shield } = this.host;
    if (!shield) return;
    const look = this.look(time);
    this.pose(look);
    const visible = look.blocking || look.charging || look.unbound || look.deflect;
    if (!visible || !rig) {
      if (this.dirty) { shield.clear(); this.dirty = false; }
      if (shield.visible) shield.setVisible(false);
      return;
    }
    shield.clear();
    this.dirty = true;
    if (!shield.visible) shield.setVisible(true);
    // 공격 검기 궤적(player.y + 6)보다 위에 그려 공격 캔슬 패링 순간에도 방어 호가 가리지 않게 한다.
    // 등 뒤로 튕겨 낸 칼의 빛만 몸 뒤에 둔다.
    shield.setDepth(player.y + (look.deflect && rig.guardWeaponBehind ? -0.1 : 8));

    const pulse = 0.80 + 0.20 * Math.sin(time / (look.ready || look.unbound || look.deflect ? 46 : 75));
    const facing = attackVector(rig.lookDirection);
    const fan: Fan = { x: player.x, y: player.y - 84, angle: Math.atan2(facing.y, facing.x) };
    if (look.blocking && !look.deflect) {
      if (look.perfect) this.perfectArc(shield, fan, look, pulse);
      else this.imperfectArc(shield, fan, look);
    }
    if (look.unbound) this.unboundFan(shield, fan, time);
    else if (look.charging && look.ready) this.readySeal(shield, fan, time, pulse);
    else if (look.charging) this.chargeRing(shield, fan, time);
    else if (this.host.guard.chargeHoldStart !== undefined && time - this.host.guard.chargeHoldStart >= 110 && !look.deflect) {
      // 일반 패링 창이 끝나기 전(110ms 이후)부터 차지 링이 차오르는 모습을 바로 보여 줘
      // 300ms에 갑자기 79%로 튀어나오는 어색함을 없앤다.
      this.chargeRing(shield, fan, time);
    }
    this.bladeSheen(shield, rig, look, time, pulse);
  }

  private look(time: number): GuardLook {
    const { player, dodge, guard } = this.host;
    const free = !player.isAttacking && !dodge.active;
    const { blocking } = guard;
    const charging = guard.chargeHoldStart !== undefined && free && !blocking;
    const deflect = time < guard.guardDeflectUntil && free && !charging;
    const elapsed = blocking ? Math.max(0, time - guard.parryStartedAt) : 0;
    const perfectMs = Math.max(1, guard.activePerfectWindowMs);
    const perfect = blocking && elapsed <= perfectMs;
    const b = this.lookBuf;
    b.blocking = blocking;
    b.perfect = perfect;
    b.imperfect = blocking && !perfect;
    b.elapsed = elapsed;
    b.perfectMs = perfectMs;
    b.charging = charging;
    b.ready = guard.chargeParryReady;
    b.unbound = isUnboundActive(time, guard.unboundUntil) && !player.isAttacking;
    b.deflect = deflect;
    b.recoil = (time < guard.guardPoseUntil || deflect) && free;
    return b;
  }

  private pose(look: GuardLook): void {
    const { rig } = this.host;
    if (!rig) return;
    const active = look.blocking || look.charging || look.unbound || look.recoil;
    rig.setGuarding(active);
    if (active) {
      const earlyCharge = this.host.guard.chargeHoldStart !== undefined && !look.perfect && !look.deflect && !look.unbound;
      rig.setGuardMode(
        look.deflect ? 'deflect'
          : look.unbound ? 'unboundRelease'
          : (look.charging || earlyCharge) ? (look.ready ? 'chargeReady' : 'charging')
          : 'guard',
      );
    }
    rig.setGuardWindowPhase(active && look.perfect ? 'perfect' : active && look.imperfect ? 'imperfect' : 'none');
  }

  /** 정밀 패링 구간: 먹빛 대비선 + 맑은 청백 방어 부채꼴과 남은 정밀 창을 조여 오는 선명한 흰 호 */
  private perfectArc(g: Phaser.GameObjects.Graphics, fan: Fan, { elapsed, perfectMs }: GuardLook, pulse: number): void {
    const remain = Math.max(0, 1 - elapsed / perfectMs);
    const radius = 70 + (1 - remain) * 5;
    const sweep = Math.max(0.18, HALF_FAN * remain);
    // 1) 전방 방어 부채꼴 내부의 은은한 청백 막
    g.fillStyle(0x46e8ff, 0.11 * (0.45 + 0.55 * remain)).beginPath();
    g.moveTo(fan.x, fan.y);
    g.arc(fan.x, fan.y, radius, fan.angle - HALF_FAN, fan.angle + HALF_FAN, false);
    g.closePath().fillPath();
    // 2) 밝은 배경·공격 이펙트 위에서도 윤곽이 또렷하도록 먹빛 대비 호를 깔고 선명한 청백 이중 호를 올린다
    arc(g, fan, radius, HALF_FAN, [11, 0x0b1a28, 0.36]);
    arc(g, fan, radius, HALF_FAN, [8.5, 0x38e4ff, 0.48 * pulse]);
    arc(g, fan, radius + 1.5, sweep, [4.2, 0xf6feff, 0.98]);
    // 3) 정밀 창의 양 끝점 틱(남은 시간이 조여 오는 느낌을 명확히 표시)
    for (const sign of [-1, 1] as const) {
      const a = fan.angle + sign * sweep;
      const cos = Math.cos(a), sin = Math.sin(a);
      g.lineStyle(2.4, 0xdffbff, 0.92).lineBetween(
        fan.x + cos * (radius - 6), fan.y + sin * (radius - 6),
        fan.x + cos * (radius + 6), fan.y + sin * (radius + 6),
      );
    }
    // 4) 막는 쪽 한가운데를 가리키는 마름모
    const x = fan.x + Math.cos(fan.angle) * (radius + 4);
    const y = fan.y + Math.sin(fan.angle) * (radius + 4);
    g.fillStyle(0x0b1a28, 0.48).beginPath()
      .moveTo(x, y - 7.5).lineTo(x + 6, y).lineTo(x, y + 7.5).lineTo(x - 6, y)
      .closePath().fillPath();
    g.fillStyle(0xffffff, 0.98).beginPath()
      .moveTo(x, y - 5.5).lineTo(x + 4.5, y).lineTo(x, y + 5.5).lineTo(x - 4.5, y)
      .closePath().fillPath();
  }

  /** 불완전 막기 구간: 주황으로 바뀌어 정밀 구간이 끝났음을 알리고 옅어진다 */
  private imperfectArc(g: Phaser.GameObjects.Graphics, fan: Fan, { elapsed, perfectMs }: GuardLook): void {
    const remain = Math.max(0, 1 - (elapsed - perfectMs) / Math.max(1, BLOCK.windowMs - perfectMs));
    const radius = 52 + remain * 5;
    arc(g, fan, radius, HALF_FAN * 0.85, [8.5, 0x241208, 0.24 * remain]);
    arc(g, fan, radius, HALF_FAN * 0.85, [6.5, 0xff8c32, 0.40 * remain]);
    arc(g, fan, radius, HALF_FAN * 0.72 * remain, [2.6, 0xffd090, 0.82 * remain]);
  }

  /** 차지 패링을 받아칠 수 있는 동안: 진홍과 황금의 부채꼴 */
  private unboundFan(g: Phaser.GameObjects.Graphics, fan: Fan, time: number): void {
    const remain = Math.max(0, Math.min(1, (this.host.guard.unboundUntil - time) / BLOCK.unboundWindowMs));
    const radius = 74 + (1 - remain) * 14;
    g.fillStyle(0xff425e, 0.16 * remain).beginPath();
    g.moveTo(fan.x, fan.y);
    g.arc(fan.x, fan.y, radius, fan.angle - HALF_FAN, fan.angle + HALF_FAN, false);
    g.closePath();
    g.fillPath();
    arc(g, fan, radius, HALF_FAN, [14, 0xff3654, 0.44 * remain]);
    arc(g, fan, radius + 2, Math.max(0.24, HALF_FAN * (0.4 + 0.6 * remain)), [5, 0xffe878, 0.98 * Math.min(1, remain + 0.25)]);
    g.lineStyle(2.5, 0xfff8d8, 0.85 * remain).strokeCircle(fan.x, fan.y, 56 + (1 - remain) * 18);
  }

  /** 다 모았을 때: 황금과 진홍의 겹고리와 도는 네 점 */
  private readySeal(g: Phaser.GameObjects.Graphics, { x, y }: Fan, time: number, pulse: number): void {
    const radius = 60 + 5 * Math.sin(time / 48);
    g.lineStyle(8, 0xff4c62, 0.36 * pulse).strokeCircle(x, y, radius + 7);
    g.lineStyle(4.5, 0xffd85a, 0.65 * pulse).strokeCircle(x, y, radius + 2);
    g.lineStyle(2.6, 0xfff8d4, 0.98).strokeCircle(x, y, radius - 1);
    for (let i = 0; i < 4; i++) {
      const a = time / 420 + (i * Math.PI) / 2;
      g.fillStyle(i % 2 === 0 ? 0xfff3b0 : 0xff5a6e, 0.95)
        .fillCircle(x + Math.cos(a) * (radius + 3), y + Math.sin(a) * (radius + 3), 4);
    }
  }

  /** 모으는 동안: 차오르는 황금 고리와 빨려 드는 선 */
  private chargeRing(g: Phaser.GameObjects.Graphics, { x, y }: Fan, time: number): void {
    const progress = chargeParryProgress(time - (this.host.guard.chargeHoldStart ?? time));
    if (progress <= 0.05) return;
    const radius = 58 - progress * 14;
    const top = -Math.PI / 2, filled = top + Math.PI * 2 * progress;
    g.lineStyle(3, 0xffd86b, 0.18).strokeCircle(x, y, radius);
    g.lineStyle(4.5, 0xffcc52, 0.85).beginPath();
    g.arc(x, y, radius, top, filled, false);
    g.strokePath();
    const outer = radius + 16 * (1 - progress);
    for (let i = 0; i < 4; i++) {
      const a = filled + (i * Math.PI) / 2;
      g.lineStyle(2, 0xffe896, 0.55 * progress).lineBetween(
        x + Math.cos(a) * outer, y + Math.sin(a) * outer,
        x + Math.cos(a) * (radius - 4), y + Math.sin(a) * (radius - 4),
      );
    }
  }

  /** 칼날의 빛: 차지는 황금, 패링 성공은 백금, 정밀 구간은 푸른 흰빛, 불완전 구간은 주황. 받친 손은 비워 둔다. */
  private bladeSheen(g: Phaser.GameObjects.Graphics, rig: HeroSprite, look: GuardLook, time: number, pulse: number): void {
    const { base, tip } = rig.getBlade();
    const dx = tip.x - base.x, dy = tip.y - base.y, length = Math.hypot(dx, dy);
    if (length < 1) return;
    const charged = look.ready || look.unbound;
    const { color, wide, thin, strength } = this.sheen(look, charged, time);
    const palm = rig.getGuardSupportPoint();
    const at = palm ? ((palm.x - base.x) * dx + (palm.y - base.y) * dy) / (length * length) : 0;
    const gap = 22 * Math.abs(rig.scaleY) / length;
    const segments = palm ? [[0, Math.max(0, at - gap)], [Math.min(1, at + gap), 1]] : [[0, 1]];
    for (const [width, alpha] of [[wide, 0.28], [thin, 0.92]]) {
      g.lineStyle(width, color, Math.min(1, alpha * pulse * strength));
      for (const [from, to] of segments) g.lineBetween(base.x + dx * from, base.y + dy * from, base.x + dx * to, base.y + dy * to);
    }
    if (!look.perfect && !charged) return;
    // 칼 밑동의 십자 반짝임
    const glint = charged ? 14 : 11;
    g.lineStyle(2.2, charged ? 0xfff2a8 : 0xffffff, 0.9 * pulse);
    g.lineBetween(base.x - glint, base.y, base.x + glint, base.y);
    g.lineBetween(base.x, base.y - glint, base.x, base.y + glint);
  }

  private sheen(look: GuardLook, charged: boolean, time: number): { color: number; wide: number; thin: number; strength: number } {
    const { guard, absorb } = this.host;
    if (charged) return { color: 0xffe478, wide: 12, thin: 3.8, strength: 1.4 };
    if (look.deflect) {
      const strong = guard.parryChain.count >= 2 || absorb.state.tier >= 2;
      const fade = Math.max(0.25, Math.min(1, (guard.guardDeflectUntil - time) / 160));
      return { color: strong ? 0xffe588 : 0xd8f6ff, wide: 12, thin: 3.8, strength: 1.35 * fade };
    }
    if (look.perfect) return { color: 0xdaf7ff, wide: 10, thin: 3, strength: 1.25 };
    return { color: 0xffa64d, wide: 5.5, thin: 1.8, strength: 0.72 };
  }
}

function arc(g: Phaser.GameObjects.Graphics, fan: Fan, radius: number, half: number, [width, color, alpha]: [number, number, number]): void {
  g.lineStyle(width, color, alpha).beginPath();
  g.arc(fan.x, fan.y, radius, fan.angle - half, fan.angle + half, false);
  g.strokePath();
}
