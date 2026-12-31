import { PLAYER, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import {
  ABSORB, ABSORB_LOOK, NO_ABSORB, absorbDamageScale, absorbElementOf, absorbParry, absorbReach, activeAbsorb,
  elementReady, insidePool, spendElement, type AbsorbState, type MinorFlashEffect,
} from '../../../combat/absorb.ts';
import { enemyHitReaches, monsterDamageTaken, type EnemyHit, type MonsterKind } from '../../../combat/monsterTypes.ts';
import { staggerDamageMultiplier } from '../../../combat/stagger.ts';
import { BOSS, entersPhaseTwo } from '../../../combat/bossPattern.ts';
import type { SmallReturnArt } from '../../../combat/BossPatternReturns.ts';
import type { Enemy } from '../../../combat/Enemy.ts';
import type { ImpactEffects } from '../../../combat/ImpactEffects.ts';
import type { HudAbsorbInfo } from '../../../ui/Hud.ts';

interface Point { x: number; y: number }

/** 이 시스템이 그리는 판 (Phaser Graphics가 그대로 맞는다) */
export interface AbsorbPainter {
  clear(): unknown;
  setDepth(depth: number): unknown;
  lineStyle(width: number, color: number, alpha?: number): AbsorbPainter;
  lineBetween(x1: number, y1: number, x2: number, y2: number): unknown;
  fillStyle(color: number, alpha?: number): AbsorbPainter;
  fillCircle(x: number, y: number, radius: number): unknown;
  fillEllipse(x: number, y: number, width: number, height: number, smoothness?: number): unknown;
  strokeEllipse(x: number, y: number, width: number, height: number, smoothness?: number): unknown;
  fillPoints(points: Point[], closeShape?: boolean): unknown;
}

/** 패링으로 되돌려 보낸 원거리 공격 */
export interface ReflectedShot { x: number; y: number; dx: number; dy: number; travelled: number; damage: number; unbound: boolean; source: Enemy; projectileArt?: SmallReturnArt }
/** 부식을 실은 일격이 남긴 시온 편 웅덩이 */
export interface AllyPool { x: number; y: number; until: number; nextTick: number; tier: number }

/** 장면이 이 시스템에 빌려주는 것 */
export interface AbsorbHost {
  graphics(depth?: number): AbsorbPainter;
  readonly hero: { readonly x: number; readonly y: number; readonly alive: boolean };
  /** 주인공 그림의 칼날 (주인공 그림이 아니면 undefined: 표시를 그리지 않는다) */
  blade(): { base: Point; tip: Point } | undefined;
  /** 공명 1·3·5단계 칼빛 덮어씌우기가 켜져 있을 때는 흡수 칼날 광선을 숨겨 색이 섞이지 않게 한다. */
  suppressBladeGlow?: () => boolean;
  /** 지금 칼질에 실린 힘 (칼질 중이 아니면 undefined) */
  swing(): AbsorbState | undefined;
  readonly enemies: readonly Enemy[];
  /** 되돌린 공격이 맞히지 않는 적 (안개를 잣는 자의 본체) */
  shotImmune(enemy: Enemy): boolean;
  clearPath(x1: number, y1: number, x2: number, y2: number): boolean;
  heroDamageMax(): number;
  resonanceDamage(): number;
  readonly impacts: Pick<ImpactEffects, 'dust' | 'thrustCone' | 'impact' | 'slashCut' | 'screenFlash' | 'parryBurst'>
    & Partial<Pick<ImpactEffects, 'elementBurst' | 'resonanceRipple' | 'syncElementGrounds' | 'syncKargasReturns' | 'syncCladReturns' | 'syncSmallReturns' | 'kargasDeflect'>>;
  hud(info: HudAbsorbInfo | undefined): void;
  callout(text: string, style: { color: string; stroke: string; scale: number }): void;
  popup(x: number, y: number, text: string, color: string): void;
  showDamage(x: number, y: number, amount: number, color: string, size?: number, dirX?: number): void;
  resolveHit(enemy: Enemy, died: boolean, dirX: number, dirY: number, push: number): void;
  bossRoar(enemy: Enemy): void;
}

const SHOT_SPEED = 640;
/** 카르가스 불벽 결계(폭 1456px, 바위 사거리 1350px) 너머까지 되돌려 닿도록 넉넉히 잡는다 */
const SHOT_RANGE = 1400;

/**
 * 흡수: 정밀 패링으로 칼에 담은 적의 힘(단수와 속성), 그 힘을 실은 첫 명중, 패링으로 되돌려 보낸 원거리 공격,
 * 부식 일격의 웅덩이, 그리고 그 표시(칼날·발밑 고리·단수 마름모·언 적의 서리 고리). 규칙은 `combat/absorb.ts`.
 * 장면의 `init`에서 새로 만들고, 판은 `create`에서 `build()`로 만든다. Phaser를 직접 쓰지 않아 Node 테스트가 부른다.
 */
export class AbsorbSystem {
  /** 칼에 담긴 힘 (화면 테스트가 직접 넣기도 한다) */
  state: AbsorbState = NO_ABSORB;
  shots: ReflectedShot[] = [];
  pools: AllyPool[] = [];

  private readonly host: AbsorbHost;
  private ground?: AbsorbPainter;
  private glow?: AbsorbPainter;
  private shotPainter?: AbsorbPainter;

  constructor(host: AbsorbHost) {
    this.host = host;
  }

  build(): void {
    this.ground = this.host.graphics(-48);
    this.glow = this.host.graphics();
    this.shotPainter = this.host.graphics(9000);
  }

  /** 담긴 힘 (0단이면 undefined) */
  get active(): AbsorbState | undefined {
    return activeAbsorb(this.state);
  }

  /** 정밀 패링으로 막아 낸 적의 힘을 tiers단 담는다. cap은 잔광을 되찾기 전의 상한(1단). */
  gain(kind: MonsterKind | undefined, tiers: number, cap: number = ABSORB.maxTier): void {
    const next = absorbParry(this.state, absorbElementOf(kind), tiers);
    this.state = next.tier > cap ? { ...next, tier: cap } : next;
    this.syncHud();
  }

  /** 맞거나 불완전하게 막으면 담긴 힘이 흩어진다. 흩어질 힘이 있었는지 돌려준다. */
  lose(): boolean {
    const lost = !!this.active;
    this.state = NO_ABSORB;
    this.syncHud();
    return lost;
  }

  /** 7단 발도 일격 발동 시 모아 둔 기운을 전부 소모해 0단으로 되돌린다. */
  consume(): void {
    this.state = NO_ABSORB;
    this.syncHud();
  }

  /** 패링 알림 띠에 보일 담긴 힘 */
  banner() {
    const active = this.active;
    if (!active) return undefined;
    const look = ABSORB_LOOK[active.element];
    return { name: look.name, tier: active.tier, maxTier: ABSORB.maxTier, color: look.color, textColor: look.text, elementReady: elementReady(active) };
  }

  syncHud(): void {
    const active = this.active;
    if (!active) {
      this.host.hud(undefined);
      return;
    }
    const look = ABSORB_LOOK[active.element];
    this.host.hud({
      name: look.name, tier: active.tier, maxTier: ABSORB.maxTier, color: look.color, textColor: look.text,
      damageScale: absorbDamageScale(active.tier), elementReady: elementReady(active),
    });
  }

  /**
   * 이 명중에 속성을 싣는지: 7단일 때 정밀 패링 뒤 맨 첫 명중 한 번만 싣는다(같은 칼질의 다른 적에게는 싣지 않는다).
   * 실으면 칼에 담긴 속성을 비운다(단수는 그대로).
   */
  claimElement(trace: { absorb?: AbsorbState; elementHit?: Enemy }, enemy: Enemy): boolean {
    if (trace.elementHit) return trace.elementHit === enemy;
    if (!elementReady(trace.absorb) || !this.state.charged) return false;
    trace.elementHit = enemy;
    this.state = spendElement(this.state);
    this.syncHud();
    return true;
  }

  /**
   * 속성을 실은 첫 명중: 알림·번쩍임과 속성 효과(서리는 얼림, 부식은 웅덩이, 물결은 물살 쇄도).
   * burst가 true(3타 막타·반격 일섬·브레이크 일섬으로 7단 기운 방출)면 담은 속성을 한 방에 터뜨리는 속성 폭발을 발동한다.
   */
  release(absorbed: AbsorbState, enemy: Enemy, x: number, y: number, direction: Point, died: boolean, now: number, burst = false): void {
    const host = this.host, c = enemy.character, look = ABSORB_LOOK[absorbed.element];
    host.callout(`${look.name} ${burst ? '폭발' : '일격'} (${absorbed.tier}단)`, { color: look.text, stroke: '#14202a', scale: Math.min(1.52, (burst ? 1.38 : 1.3) + absorbed.tier * 0.03) });
    host.impacts.screenFlash(look.color, Math.min(0.32, (burst ? 0.14 : 0.1) + absorbed.tier * 0.025), burst ? 200 : 160);
    host.impacts.parryBurst(x, y, direction.x, direction.y, absorbed.tier >= ABSORB.maxTier ? 'chainBreak' : 'perfect', Math.min(3, Math.ceil(absorbed.tier / 2)), now, c.y + 2);
    host.impacts.elementBurst?.(absorbed.element, x, y, direction.x, direction.y, absorbed.tier, burst, now, c.y + 2);
    if (absorbed.element === 'frost' && !died) {
      enemy.chill(now + ABSORB.frost.chillMs[absorbed.tier], ABSORB.frost.speedScale, ABSORB.frost.windupScale);
      host.popup(c.x, c.y - 165, '얼어붙음', look.text);
    } else if (absorbed.element === 'corrosion') {
      this.pools.push({ x: c.x, y: c.y, until: now + ABSORB.corrosion.poolMs, nextTick: now + ABSORB.corrosion.tickMs, tier: absorbed.tier });
    } else if (absorbed.element === 'water') {
      host.impacts.thrustCone(x, y, direction.x, direction.y * VERTICAL_SPEED_RATIO, look.color, now);
    }

    // 7단 기운 방출 폭발: 3타 막타·반격으로 터뜨리면 속성별 추가 폭발 피해가 들어간다.
    if (burst && absorbed.tier >= ABSORB.maxTier) {
      const ratio = absorbed.element === 'water' ? ABSORB.water.burstRatio
        : absorbed.element === 'frost' ? ABSORB.frost.burstRatio
        : absorbed.element === 'corrosion' ? ABSORB.corrosion.burstRatio
        : absorbed.element === 'mist' ? ABSORB.mist.burstRatio : ABSORB.force.burstRatio;
      const baseBurst = host.heroDamageMax() * ratio * host.resonanceDamage();
      const targets = absorbed.element === 'water'
        ? host.enemies.filter(e => {
            const tc = e.character;
            if (!tc.alive || e.untouchable) return false;
            const dx = (tc.x - (c.x + direction.x * 45)) / ABSORB.water.surgeRx;
            const dy = (tc.y - (c.y + direction.y * 24)) / ABSORB.water.surgeRy;
            return dx * dx + dy * dy <= 1;
          })
        : (!died && c.alive && !enemy.untouchable ? [enemy] : []);
      for (const t of targets) {
        const tc = t.character;
        const dmg = monsterDamageTaken(Math.round(baseBurst * staggerDamageMultiplier(t.stagger) * (t.damageTakenScale ?? 1)), t.stats.defense);
        const killed = tc.hurt(dmg, look.color);
        host.showDamage(tc.x, tc.y - 126, dmg, look.text, 44, direction.x);
        host.impacts.impact(tc.x, tc.y - 60, direction.x, direction.y, 'counter', now, tc.y);
        host.impacts.slashCut(tc.x, tc.y - 60, Math.atan2(direction.y * VERTICAL_SPEED_RATIO, direction.x) + Math.PI * 0.42, 'counter', now);
        if (killed) host.resolveHit(t, true, direction.x, direction.y, PLAYER.knockback * 0.9);
        else if (t.boss && entersPhaseTwo(t.phase, tc.hp, tc.maxHp)) host.bossRoar(t);
      }
    }
  }

  /**
   * 2~6단 관통 일섬의 약화 속성 효과: 7단 전면 폭발 전에도 "어떤 적을 패링했는가"의 손맛을 살린다.
   * 서리는 짧은 둔화, 부식은 소형 웅덩이, 물결은 작은 물살 파동을 터뜨린다(안개 사거리·기운 밀치기는 FlashFinisher가 적용).
   */
  applyMinorFlash(effect: MinorFlashEffect, enemy: Enemy, x: number, y: number, direction: Point, died: boolean, now: number): void {
    const host = this.host, c = enemy.character, look = ABSORB_LOOK[effect.element];
    host.impacts.resonanceRipple?.(x, y, look.color, Math.max(1, Math.floor(effect.tier / 2)), now, c.y + 2);
    if (effect.element === 'frost' && effect.chillMs && !died) {
      enemy.chill(now + effect.chillMs, 0.65, 1.2);
      host.popup(c.x, c.y - 160, '서리 일섬', look.text);
    } else if (effect.element === 'corrosion' && effect.poolMs) {
      this.pools.push({ x: c.x, y: c.y, until: now + effect.poolMs, nextTick: now + ABSORB.corrosion.tickMs, tier: Math.max(1, Math.floor(effect.tier / 2)) });
      host.popup(c.x, c.y - 160, '부식 흔적', look.text);
    } else if (effect.element === 'water' && effect.waterBurstRatio) {
      host.impacts.thrustCone(x, y, direction.x, direction.y * VERTICAL_SPEED_RATIO, look.color, now);
      const baseDmg = host.heroDamageMax() * effect.waterBurstRatio * host.resonanceDamage();
      for (const t of host.enemies) {
        const tc = t.character;
        if (!tc.alive || t.untouchable || t === enemy) continue;
        const dx = (tc.x - (c.x + direction.x * 35)) / (ABSORB.water.surgeRx * 0.75);
        const dy = (tc.y - (c.y + direction.y * 18)) / (ABSORB.water.surgeRy * 0.75);
        if (dx * dx + dy * dy > 1) continue;
        const dmg = monsterDamageTaken(Math.round(baseDmg * staggerDamageMultiplier(t.stagger) * (t.damageTakenScale ?? 1)), t.stats.defense);
        const killed = tc.hurt(dmg, look.color);
        host.showDamage(tc.x, tc.y - 118, dmg, look.text, 36, direction.x);
        if (killed) host.resolveHit(t, true, direction.x, direction.y, PLAYER.knockback * 0.6);
        else if (t.boss && entersPhaseTwo(t.phase, tc.hp, tc.maxHp)) host.bossRoar(t);
      }
      host.popup(c.x, c.y - 160, '물살 파동', look.text);
    }
  }

  /** 패링·차지 패링으로 받아친 원거리 공격을 원래 온 방향(dx, dy)으로 그대로 되돌려 보낸다. */
  reflect(source: Enemy, x: number, y: number, dx: number, dy: number, unbound: boolean, damageScale: number, now: number, art?: EnemyHit['projectileArt']): void {
    const host = this.host;
    const base = Math.max(host.heroDamageMax(), source.stats.damage * damageScale);
    const mult = unbound ? BOSS.unboundCounterScale : 3.2;
    const damage = Math.max(1, Math.round(base * mult * host.resonanceDamage()));
    const projectileArt = art ?? (source.kind === 'lotus-mother' ? 'lotus-pollen' : undefined);
    this.shots.push({ x: host.hero.x + dx * 24, y: host.hero.y + dy * 24, dx, dy, travelled: 0, damage, unbound, source, projectileArt });
    if (source.kind === 'kargas' && !projectileArt && host.impacts.kargasDeflect?.(x, y, dx, dy, now)) {
      host.impacts.syncKargasReturns?.(this.shots);
    } else {
      host.impacts.thrustCone(x, y, dx, dy * VERTICAL_SPEED_RATIO, unbound ? 0xffe478 : 0xbfe9ff, now);
      if (source.kind === 'stone-clad') host.impacts.syncCladReturns?.(this.shots);
      if (projectileArt) host.impacts.syncSmallReturns?.(this.shots);
    }
  }

  private shotsDirty = false;
  private glowDirty = false;
  private groundDirty = false;
  private lastGlowDepth = Number.NaN;
  private hadPaintedGrounds = false;
  private readonly pipPts: Point[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly chilledBuf: Point[] = [];
  private readonly poolSyncBuf: Array<{ x: number; y: number; until: number; rx: number; ry: number }> = [];

  private readonly shotHitBuf: EnemyHit = { fromX: 0, fromY: 0, toX: 0, toY: 0, radiusX: 46, radiusY: 34, dx: 1, dy: 0 };

  /** 되돌린 공격이 날아가며 경로의 첫 적(쏜 적 포함)에게 맞는다. 벽이나 사거리 끝에서 흩어진다. dt는 초. */
  updateShots(time: number, dt: number): void {
    const host = this.host, g = this.shotPainter;
    if (this.shotsDirty) { g?.clear(); this.shotsDirty = false; }
    if (!this.shots.length) {
      host.impacts.syncCladReturns?.(this.shots);
      host.impacts.syncSmallReturns?.(this.shots);
      return;
    }
    const hitBox = this.shotHitBuf;
    let keep = 0;
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i]!;
      // 벽을 내려온 자에게 되돌린 돌은 지상 장애물 위로 날아 벽에 붙어 기어가는 보스에게 정확히 돌아간다.
      const airborneReturn = shot.source.kind === 'wall-descender';
      if (airborneReturn && shot.source.character.alive) {
        const sc = shot.source.character;
        const tdx = sc.x - shot.x, tdy = sc.y - shot.y, dist = Math.hypot(tdx, tdy);
        if (dist > 1) { shot.dx = tdx / dist; shot.dy = tdy / dist; }
      }
      const step = SHOT_SPEED * dt;
      const nx = shot.x + shot.dx * step;
      const ny = shot.y + shot.dy * step;
      if ((!airborneReturn && !host.clearPath(shot.x, shot.y, nx, ny)) || shot.travelled + step >= SHOT_RANGE) {
        host.impacts.dust(shot.x, shot.y, 4, time, 28);
        continue;
      }
      hitBox.fromX = shot.x; hitBox.fromY = shot.y; hitBox.toX = nx; hitBox.toY = ny;
      hitBox.dx = shot.dx; hitBox.dy = shot.dy;
      let target: Enemy | undefined;
      for (const enemy of host.enemies) {
        const c = enemy.character;
        const canHit = !enemy.untouchable || (airborneReturn && enemy === shot.source);
        if (c.alive && canHit && !host.shotImmune(enemy) && enemyHitReaches(hitBox, c.x, c.y)) {
          target = enemy;
          break;
        }
      }
      if (target) {
        const tc = target.character;
        if (target.volleys?.(time)) {
          host.impacts.parryBurst(tc.x, tc.y - 70, shot.dx, shot.dy, 'perfect', 1, time, tc.y + 2);
          continue;
        }
        const damage = monsterDamageTaken(Math.round(shot.damage * staggerDamageMultiplier(target.stagger) * (target.damageTakenScale ?? 1)), target.stats.defense);
        const died = tc.hurt(damage, shot.unbound ? 0xfff0a0 : 0xbfe9ff);
        host.showDamage(tc.x, tc.y - 110, damage, shot.unbound ? '#ffe878' : '#bfe9ff', shot.unbound ? 52 : 44, shot.dx);
        host.impacts.impact(tc.x, tc.y - 60, shot.dx, shot.dy, shot.unbound ? 'finisher' : 'counter', time, tc.y);
        host.impacts.slashCut(tc.x, tc.y - 60, Math.atan2(shot.dy * VERTICAL_SPEED_RATIO, shot.dx), 'counter', time);
        // 부식의 집행자 전용 파훼 보너스: 2페이즈 부식 산탄을 되돌려 맞히면 부식 갑각이 깨지며 태세 게이지가 크게 깎인다.
        if (!died && target.boss && target.kind === 'corrosion-executioner') {
          target.applyStaggerAmount?.(time, shot.unbound ? 4 : 3);
          host.impacts.parryBurst(tc.x, tc.y - 70, shot.dx, shot.dy, 'chainBreak', 3, time, tc.y + 2);
          host.popup(tc.x, tc.y - 175, '갑각 파열!', '#ffe48a');
        }
        // 제 투사체에 맞고 무너지는 보스 (카르가스의 불바위)
        if (!died && target.reflected?.(time)) {
          host.impacts.parryBurst(tc.x, tc.y - 70, shot.dx, shot.dy, 'chainBreak', 3, time, tc.y + 2);
        }
        host.resolveHit(target, died, shot.dx, shot.dy, PLAYER.knockback * (shot.unbound ? 1.5 : 1.1));
        continue;
      }
      shot.x = nx;
      shot.y = ny;
      shot.travelled += step;
      this.shots[keep++] = shot;
    }
    this.shots.length = keep;
    const kargasArt = host.impacts.syncKargasReturns?.(this.shots);
    const cladArt = host.impacts.syncCladReturns?.(this.shots);
    const smallArt = host.impacts.syncSmallReturns?.(this.shots);
    if (!g) return;
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i]!;
      if (shot.projectileArt && smallArt?.[shot.projectileArt]) continue;
      if ((kargasArt && shot.source.kind === 'kargas' && !shot.projectileArt)
        || (cladArt && shot.source.kind === 'stone-clad')) continue;
      this.shotsDirty = true;
      const vy = shot.y - 54;
      const tailX = shot.x - shot.dx * 46;
      const tailY = vy - shot.dy * 46;
      const ink = shot.unbound ? 0x2b1206 : 0x071a26;
      const core = shot.unbound ? 0xfff6be : 0xf0fcff;
      const aura = shot.unbound ? 0xffb83c : 0x5cd2ff;
      // 바닥 그림자 + 먹선 윤곽 + 발광 코어로 반사탄의 라인·속도감을 또렷하게 만든다.
      g.fillStyle(0x000000, 0.28).fillEllipse(shot.x, shot.y, 38, 13);
      g.lineStyle(14, ink, 0.42).lineBetween(tailX, tailY, shot.x, vy);
      g.lineStyle(10, aura, 0.55).lineBetween(tailX, tailY, shot.x, vy);
      g.lineStyle(4.5, core, 0.96).lineBetween(tailX, tailY, shot.x, vy);
      g.fillStyle(ink, 0.48).fillCircle(shot.x, vy, shot.unbound ? 16 : 13);
      g.fillStyle(aura, 0.72).fillCircle(shot.x, vy, shot.unbound ? 13 : 10);
      g.fillStyle(core, 1).fillCircle(shot.x, vy, shot.unbound ? 7.5 : 5.5);
    }
  }

  /**
   * 흡수 표시와 시온 편 부식 웅덩이 (게임 시계).
   *  - 칼에 힘이 담겨 있으면 칼날을 따라 속성 색으로 빛나고, 발밑 고리와 이름 위에 단수만큼 마름모가 뜬다.
   *  - 언 적의 발밑에는 서리 고리.
   *  - 부식 웅덩이는 tickMs마다 위에 선 적을 갉는다.
   */
  update(time: number): void {
    const glow = this.glow, ground = this.ground, host = this.host;
    if (!glow || !ground) return;
    if (this.glowDirty) { glow.clear(); this.glowDirty = false; }
    if (this.groundDirty) { ground.clear(); this.groundDirty = false; }
    const hero = host.hero;
    const held = hero.alive ? this.active : undefined;
    const drawn = held ? host.blade() : undefined;
    if (held && drawn) {
      this.glowDirty = true;
      const look = ABSORB_LOOK[held.element];
      // 속성을 실은 칼질 동안에는 안개의 길어진 칼끝까지 빛난다.
      const swing = host.swing(), reach = swing ? absorbReach(swing) : 1;
      const tipX = drawn.base.x + (drawn.tip.x - drawn.base.x) * reach;
      const tipY = drawn.base.y + (drawn.tip.y - drawn.base.y) * reach;
      const pulse = 0.55 + 0.25 * Math.sin(time / 70);
      const glowDepth = hero.y + 6;
      if (this.lastGlowDepth !== glowDepth) { this.lastGlowDepth = glowDepth; glow.setDepth(glowDepth); }
      const full = held.tier >= ABSORB.maxTier;
      const auraColor = full ? 0xffe45e : look.color;
      // 칼을 뽑은 동안(공격·막기)은 칼날이 빛난다(단, 공명 1·3·5단계 칼빛이 켜져 있으면 공명 빛을 우선한다).
      if (!host.suppressBladeGlow?.() && Math.hypot(tipX - drawn.base.x, tipY - drawn.base.y) > 10) {
        glow.lineStyle(8 + Math.min(12, held.tier * 1.8), auraColor, (full ? 0.30 : 0.16) * pulse).lineBetween(drawn.base.x, drawn.base.y, tipX, tipY);
        glow.lineStyle(2.5 + Math.min(3, held.tier * 0.45), auraColor, full ? 0.90 : 0.68).lineBetween(drawn.base.x, drawn.base.y, tipX, tipY);
      }
      const ring = 1 + 0.06 * Math.sin(time / (full ? 70 : 120));
      // 7단 발도 준비 시 황금 전격 고리가 강하게 맥동한다.
      const charge = full || elementReady(held) ? 1 : 0.45;
      glow.lineStyle(2 + Math.min(3.5, held.tier * 0.5), auraColor, (full ? 0.92 : 0.7) * charge).strokeEllipse(hero.x, hero.y, 96 * ring, 32 * ring, 20);
      glow.fillStyle(auraColor, (full ? 0.2 : 0.12) * pulse).fillEllipse(hero.x, hero.y, 96 * ring, 32 * ring, 20);
      // 7단 도달 시 발밑에 치지직 튀는 미니 전격 지그재그
      if (full) {
        const phase = Math.floor(time / 55);
        for (let b = 0; b < 3; b++) {
          const a = (phase * 1.9 + b * 2.1) % (Math.PI * 2);
          const x0 = hero.x + Math.cos(a) * 34, y0 = hero.y + Math.sin(a) * 12;
          const xm = hero.x + Math.cos(a + 0.35) * 48, ym = hero.y - 26 + Math.sin(a) * 14;
          const x1 = hero.x + Math.cos(a - 0.15) * 28, y1 = hero.y - 54 + Math.sin(a) * 10;
          glow.lineStyle(2.2, 0xfff6b0, 0.85).lineBetween(x0, y0, xm, ym);
          glow.lineStyle(1.6, 0x8ceeff, 0.78).lineBetween(xm, ym, x1, y1);
        }
      }
      // 단수만큼의 마름모는 이름 위에 띄운다(최대 7단까지 깔끔하게 간격 13px).
      const pipStep = held.tier > 4 ? 13 : 16;
      const pts = this.pipPts;
      for (let i = 0; i < held.tier; i++) {
        const px = hero.x + (i - (held.tier - 1) / 2) * pipStep, py = hero.y - 236;
        pts[0]!.x = px; pts[0]!.y = py - 5;
        pts[1]!.x = px + 4.5; pts[1]!.y = py;
        pts[2]!.x = px; pts[2]!.y = py + 5;
        pts[3]!.x = px - 4.5; pts[3]!.y = py;
        glow.fillStyle(full ? 0xffe45e : look.color, 0.95).fillPoints(pts, true);
      }
    }
    const chilledTargets = this.chilledBuf;
    chilledTargets.length = 0;
    const usePaintedGrounds = typeof host.impacts.syncElementGrounds === 'function';
    for (const enemy of host.enemies) {
      const c = enemy.character;
      if (!c.alive || !enemy.chilled(time)) continue;
      chilledTargets.push({ x: c.x, y: c.y });
      if (!usePaintedGrounds) {
        this.groundDirty = true;
        const a = 0.55 + 0.2 * Math.sin(time / 90);
        ground.lineStyle(3, ABSORB_LOOK.frost.color, a).strokeEllipse(c.x, c.y, 110, 38);
        ground.fillStyle(ABSORB_LOOK.frost.color, 0.16).fillEllipse(c.x, c.y, 110, 38);
      }
    }
    if (this.pools.length > 0) this.updatePools(time, ground, usePaintedGrounds);
    if (usePaintedGrounds) {
      const hasGrounds = this.pools.length > 0 || chilledTargets.length > 0;
      if (hasGrounds || this.hadPaintedGrounds) {
        this.hadPaintedGrounds = hasGrounds;
        const { rx, ry } = ABSORB.corrosion;
        const sync = this.poolSyncBuf;
        sync.length = 0;
        for (const p of this.pools) sync.push({ x: p.x, y: p.y, until: p.until, rx, ry });
        host.impacts.syncElementGrounds?.(sync, chilledTargets, time);
      }
    }
  }

  private updatePools(time: number, ground: AbsorbPainter, usePaintedGrounds: boolean): void {
    const host = this.host;
    const { rx, ry, tickMs, tickRatio } = ABSORB.corrosion;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      if (this.pools[i]!.until <= time) this.pools.splice(i, 1);
    }
    for (const pool of this.pools) {
      if (!usePaintedGrounds) this.groundDirty = true;
      const left = Math.min(1, (pool.until - time) / 600);
      if (!usePaintedGrounds) {
        const pulse = 0.5 + 0.5 * Math.sin(time / 130);
        const rot = time / 720;
        const ringRx = rx - 2 + pulse * 3;
        const ringRy = ry - 1 + pulse * 1.5;

        // 시온 편 정화 공명 결계진: 적의 어두운 검보라·진홍 독기와 확실히 구분되는 금빛·청백 결계
        ground.fillStyle(0x78dcff, 0.14 * left).fillEllipse(pool.x, pool.y, rx * 2, ry * 2);
        ground.fillStyle(0xd8b8ff, 0.22 * left).fillEllipse(pool.x, pool.y, rx * 1.38, ry * 1.38);
        // 이중 공명 테두리(바깥 금빛 + 안쪽 청백)
        ground.lineStyle(3.2, 0xffe074, (0.82 + 0.16 * pulse) * left).strokeEllipse(pool.x, pool.y, ringRx * 2, ringRy * 2);
        ground.lineStyle(1.8, 0xb8f2ff, 0.76 * left).strokeEllipse(pool.x, pool.y, rx * 1.56, ry * 1.56);

        // 회전하는 4방향 공명 결계선 + 다이아몬드(◆) 노드
        for (let i = 0; i < 4; i++) {
          const a = rot + (i * Math.PI) / 2;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const ix = pool.x + cos * rx * 0.34;
          const iy = pool.y + sin * ry * 0.34;
          const nx = pool.x + cos * ringRx;
          const ny = pool.y + sin * ringRy;
          ground.lineStyle(1.5, 0xffe488, 0.36 * left).lineBetween(ix, iy, nx, ny);
          const r = 6.5;
          ground.fillStyle(i % 2 === 0 ? 0xffe478 : 0xb8f4ff, 0.94 * left).fillPoints([
            { x: nx, y: ny - r * 0.72 },
            { x: nx + r, y: ny },
            { x: nx, y: ny + r * 0.72 },
            { x: nx - r, y: ny },
          ], true);
          ground.fillStyle(0xffffff, 0.85 * left).fillCircle(nx, ny, 2);
        }
      }

      // 맑게 위로 피어오르는 금청색 빛 입자(독기 거품과 반대 인상 — 브러시 결계진 위에도 겹쳐 생동감을 더한다)
      for (let i = 0; i < 6; i++) {
        const t = ((time / 680) + i / 6) % 1;
        const a = i * 2.15 + pool.until * 0.001;
        const px = pool.x + Math.cos(a) * rx * 0.62;
        const py = pool.y + Math.sin(a) * ry * 0.56 - t * 28;
        const alpha = Math.sin(Math.PI * t) * 0.82 * left;
        ground.fillStyle(i % 2 === 0 ? 0xfff3b8 : 0x9ceeff, alpha).fillCircle(px, py, 2.2 + (1 - t) * 1.6);
      }

      if (time < pool.nextTick) continue;
      pool.nextTick = time + tickMs;
      for (const enemy of host.enemies) {
        const c = enemy.character;
        if (!c.alive || enemy.untouchable || !insidePool(c.x - pool.x, c.y - pool.y)) continue;
        const damage = monsterDamageTaken(Math.round(host.heroDamageMax() * tickRatio[pool.tier] * host.resonanceDamage() * staggerDamageMultiplier(enemy.stagger) * (enemy.damageTakenScale ?? 1)), enemy.stats.defense);
        const died = c.hurt(damage, ABSORB_LOOK.corrosion.color);
        host.showDamage(c.x, c.y - 100, damage, ABSORB_LOOK.corrosion.text, 28);
        if (died) host.resolveHit(enemy, true, 0, 0, 0);
        else if (enemy.boss && entersPhaseTwo(enemy.phase, c.hp, c.maxHp)) host.bossRoar(enemy);
      }
    }
  }
}
