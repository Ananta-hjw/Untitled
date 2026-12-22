import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import type { Character } from '../entities/Character';
import { HeroSprite } from '../entities/HeroSprite';
import { interpolateSwingBlade, smoothSwingTrail, swingTrailArc, swingTrailEdge } from '../entities/attackMotion';
import { weaponSmearStyle, type WeaponId } from '../entities/weaponPose';
import { beamAlong, interpolateBlade, type Blade, type BladeSweep } from './blade';
import { weaponSlashPalette, type ResonanceSlashPalette, type TrailStyle } from './attackFeel';

const TRAIL_SAMPLE_MS = 10;
const ATTACK_FADE_MS = 230;
const SWING_REVEAL_MS = 74;
const THRUST_FADE_IN_MS = 24;
const GHOST_FADE_MS = 220;
const POTION_GLOW_MS = 840;
const POTION_MOTES = 13;

const TRAIL_PALETTE: Record<TrailStyle, { outer: number; outerAlpha: number; inner: number; innerAlpha: number; core: number; ink: number; widthScale: number }> = {
  stage1: { outer: 0x3b6088, outerAlpha: 0.40, inner: 0xc8e2f8, innerAlpha: 0.66, core: 0xf7fbff, ink: 0x0c1424, widthScale: 0.88 },
  stage2: { outer: 0x2f5f90, outerAlpha: 0.44, inner: 0xd6ecff, innerAlpha: 0.70, core: 0xffffff, ink: 0x0a1324, widthScale: 0.96 },
  finisher: { outer: 0xb03a24, outerAlpha: 0.48, inner: 0xffd9a6, innerAlpha: 0.76, core: 0xfffaf0, ink: 0x1c0b0e, widthScale: 1.06 },
  riposte: { outer: 0x2a76a6, outerAlpha: 0.50, inner: 0xd6f4ff, innerAlpha: 0.78, core: 0xffffff, ink: 0x081726, widthScale: 1.08 },
  counter: { outer: 0x1a68a4, outerAlpha: 0.54, inner: 0xd8f5ff, innerAlpha: 0.82, core: 0xffffff, ink: 0x071526, widthScale: 1.16 },
  dash: { outer: 0x246b98, outerAlpha: 0.48, inner: 0xdcf6ff, innerAlpha: 0.78, core: 0xffffff, ink: 0x081626, widthScale: 1.06 },
  resonance: { outer: 0xc49022, outerAlpha: 0.46, inner: 0xfbe8ad, innerAlpha: 0.76, core: 0xfffef4, ink: 0x1d1508, widthScale: 1.04 },
};

export interface AttackEffect {
  /** NORMAL 블렌드 먹선·강철 음영 바탕(밝은 설원·낮 맵에서도 칼날 궤적이 선명하게 살아난다). */
  inkGraphic: Phaser.GameObjects.Graphics;
  graphic: Phaser.GameObjects.Graphics;
  stage: number;
  style: TrailStyle;
  weapon: WeaponId | null;
  startedAt: number;
  activeUntil: number;
  nextSampleAt: number;
  samples: Blade[];
  arc: Blade[];
  /** 찌르기 빛줄기를 칼끝 너머로 늘이는 배율 (1 = 칼 길이). 원근으로 짧게 그린 칼에 쓴다. */
  thrustReach: number;
  /** 즉발 물안개·공명 이중 검호의 기준 중심과 방향(8방향 지면 벡터) 및 흡수 단계·속성색. */
  origin?: { x: number; y: number };
  direction?: { x: number; y: number };
  absorbTier: number;
  absorbColor?: number;
  /** 공명·무기 승급 단계(0·1·3·5)별 발광 빛 덮어씌우기 정보 및 마지막 렌더 시각 */
  resonating: boolean;
  weaponRank: number;
  lastDrawnAt: number;
}

interface GhostEffect {
  object: Phaser.GameObjects.Container | Phaser.GameObjects.Image;
  kind: 'hero' | 'sprite';
  startedAt: number;
  alpha0: number;
}

/** 효과 객체를 재사용하고, 생성·농도가 렌더 프레임 수에 비례하지 않게 한다. */
export class CombatEffects {
  private readonly attackPool: AttackEffect[] = [];
  private readonly ghostPool: GhostEffect[] = [];
  private potionGlow?: { graphic: Phaser.GameObjects.Graphics; target: Character; startedAt: number };

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  startPotionGlow(target: Character, time: number): void {
    if (!this.potionGlow || this.potionGlow.target !== target) {
      this.potionGlow?.graphic.destroy();
      const graphic = this.scene.add.graphics().setName('potion-recovery').setBlendMode(Phaser.BlendModes.ADD);
      target.add(graphic);
      this.potionGlow = { graphic, target, startedAt: time };
    }
    this.potionGlow.startedAt = time;
    this.potionGlow.graphic.setActive(true).setVisible(true);
    this.updatePotionGlow(time);
  }

  private updatePotionGlow(time: number): void {
    const glow = this.potionGlow;
    if (!glow?.graphic.active) return;
    const age = time - glow.startedAt;
    const graphic = glow.graphic.clear();
    if (age >= POTION_GLOW_MS || !glow.target.alive) {
      graphic.setActive(false).setVisible(false);
      return;
    }

    // 발밑의 빛이 퍼진 뒤 작은 빛 입자가 몸 쪽으로 말려 올라온다.
    const ring = Phaser.Math.Clamp(age / 430, 0, 1);
    const radius = 30 + 50 * (1 - (1 - ring) ** 2);
    const ringAlpha = (1 - ring) ** 1.6;
    graphic.lineStyle(7, 0x57cfa3, 0.21 * ringAlpha).strokeEllipse(0, -4, radius * 2, radius * 0.62);
    graphic.lineStyle(2.5, 0xc7ffd0, 0.84 * ringAlpha).strokeEllipse(0, -4, radius * 2, radius * 0.62);

    for (let i = 0; i < POTION_MOTES; i++) {
      const delay = 14 + (i % 5) * 34;
      const life = 490 + (i % 4) * 58;
      const t = (age - delay) / life;
      if (t <= 0 || t >= 1) continue;
      const angle = i * 2.4 + t * 2.9;
      const reach = (56 + (i % 4) * 7) * (1 - t) ** 1.3 + 5;
      const x = Math.cos(angle) * reach;
      const y = Math.sin(angle) * reach * 0.26 - t * (95 + (i % 5) * 7);
      const alpha = Math.sin(Math.PI * t) ** 0.8;
      const size = (i % 3 === 0 ? 3.6 : 2.5) * (1 - t * 0.42);
      graphic.fillStyle(0x53dba0, 0.25 * alpha).fillCircle(x, y, size * 2.6);
      graphic.fillStyle(i % 3 === 0 ? 0xffedaf : 0xc8ffd4, 0.92 * alpha).fillCircle(x, y, size);
    }
  }

  beginAttack(
    stage: number,
    startedAt: number,
    activeUntil: number,
    sampleStart: number,
    depth: number,
    thrustReach = 1,
    style?: TrailStyle,
    weapon: WeaponId | null = null,
    arcMeta?: { origin: { x: number; y: number }; direction: { x: number; y: number }; absorbTier?: number; absorbColor?: number; resonating?: boolean; weaponRank?: number },
  ): AttackEffect {
    const resolvedStyle: TrailStyle = style ?? (stage >= 2 ? 'finisher' : stage === 1 ? 'stage2' : 'stage1');
    let effect = this.attackPool.find((entry) => !entry.graphic.active);
    if (!effect) {
      effect = {
        inkGraphic: this.scene.add.graphics(),
        graphic: this.scene.add.graphics(), stage, style: resolvedStyle, weapon, startedAt, activeUntil,
        nextSampleAt: sampleStart, samples: [], arc: [], thrustReach, absorbTier: 0, resonating: false, weaponRank: 0, lastDrawnAt: -Infinity,
      };
      this.attackPool.push(effect);
    }
    effect.thrustReach = thrustReach;
    effect.stage = stage;
    effect.style = resolvedStyle;
    effect.weapon = weapon;
    effect.startedAt = startedAt;
    effect.activeUntil = activeUntil;
    effect.nextSampleAt = sampleStart + TRAIL_SAMPLE_MS;
    effect.samples.length = 0;
    effect.arc.length = 0;
    effect.origin = arcMeta ? { x: arcMeta.origin.x, y: arcMeta.origin.y } : undefined;
    effect.direction = arcMeta ? { x: arcMeta.direction.x, y: arcMeta.direction.y } : undefined;
    effect.absorbTier = arcMeta?.absorbTier ?? 0;
    effect.absorbColor = arcMeta?.absorbColor;
    effect.resonating = !!arcMeta?.resonating || resolvedStyle === 'resonance';
    effect.weaponRank = arcMeta?.weaponRank ?? 0;
    effect.lastDrawnAt = -Infinity;
    effect.inkGraphic.clear().setActive(true).setVisible(true).setAlpha(1).setDepth(depth - 0.1)
      .setBlendMode(Phaser.BlendModes.NORMAL);
    effect.graphic.clear().setActive(true).setVisible(true).setAlpha(1).setDepth(depth)
      .setBlendMode(Phaser.BlendModes.ADD).setData('attackStage', stage + 1);
    return effect;
  }

  drawAttack(effect: AttackEffect, sweep: BladeSweep, time: number, displayed: Blade, origin?: { x: number; y: number }): void {
    const first = effect.samples.length === 0;
    if (first) {
      effect.samples.push(sweep.current);
      if (effect.stage !== 2) effect.arc = swingTrailArc(sweep.previous, sweep.current);
    }
    if (origin && effect.origin) {
      effect.origin.x = origin.x;
      effect.origin.y = origin.y;
    }
    const span = sweep.end - sweep.start;
    const interpolate = effect.stage === 2 ? interpolateBlade : interpolateSwingBlade;
    while (effect.nextSampleAt <= sweep.end + 1e-6) {
      effect.samples.push(first || span <= 0 ? sweep.current
        : interpolate(sweep.previous, sweep.current, (effect.nextSampleAt - sweep.start) / span));
      effect.nextSampleAt += TRAIL_SAMPLE_MS;
    }

    const alpha = this.alphaOf(effect, time);
    effect.lastDrawnAt = time;
    effect.inkGraphic.clear().setAlpha(alpha);
    effect.graphic.clear().setAlpha(alpha);
    const age = Math.max(0, time - effect.startedAt);
    const totalLife = Math.max(120, (effect.activeUntil - effect.startedAt) + ATTACK_FADE_MS);
    const slashPal = this.slashPaletteOf(effect);
    const showLeadBlade = !!(slashPal?.glowWrap && time <= effect.activeUntil);
    if (effect.stage === 2 && effect.style === 'counter') {
      const beam = effect.origin && effect.direction
        ? beamAlong(displayed, effect.origin, effect.direction, VERTICAL_SPEED_RATIO) : displayed;
      this.renderThrust(effect.inkGraphic, effect.graphic, beam, effect.thrustReach, effect.style, effect.weapon, age, effect.absorbTier, effect.absorbColor, slashPal);
      if (showLeadBlade && slashPal) {
        this.renderResonanceBladeWrap(effect.inkGraphic, effect.graphic, beam, slashPal, age, effect.resonating);
      }
    } else if (effect.stage === 2 && effect.origin && effect.direction) {
      this.renderSpinCleave(effect.inkGraphic, effect.graphic, effect.origin, effect.direction, effect.style, effect.weapon, age, totalLife, effect.absorbTier, effect.absorbColor, slashPal, effect.resonating, showLeadBlade);
    } else if (effect.origin && effect.direction) {
      this.renderMistArc(effect.inkGraphic, effect.graphic, effect.origin, effect.direction, effect.stage, effect.style, effect.weapon, age, totalLife, effect.absorbTier, effect.absorbColor, slashPal, effect.resonating, showLeadBlade);
    } else {
      // Keep the bright end on the blade while gradually revealing the path behind it.
      const grow = Math.max(0, Math.min(1, age / SWING_REVEAL_MS));
      const firstVisible = (1 - (0.25 + 0.75 * grow)) * (effect.arc.length - 1);
      const index = Math.floor(firstVisible);
      const tail = interpolateBlade(effect.arc[index], effect.arc[index + 1], firstVisible - index);
      this.renderSwing(effect.graphic, [tail, ...effect.arc.slice(index + 1), ...effect.samples, displayed], effect.style, effect.weapon, slashPal);
      if (showLeadBlade && slashPal) {
        this.renderResonanceBladeWrap(effect.inkGraphic, effect.graphic, displayed, slashPal, age, effect.resonating);
      }
    }
  }

  /** 무기 승급(1·3·5단 상시 빛) 및 공명 ON 각성 변신 팔레트를 결정한다. */
  private slashPaletteOf(effect: AttackEffect): ResonanceSlashPalette | undefined {
    const pal = weaponSlashPalette(effect.weaponRank, effect.resonating);
    if (effect.resonating || pal.glowWrap) return pal;
    return undefined;
  }

  private paletteOf(
    style: TrailStyle,
    weapon: WeaponId | null,
    absorbTier = 0,
    absorbColor?: number,
    resPalette?: ResonanceSlashPalette,
  ) {
    const base = TRAIL_PALETTE[style];
    const ws = weaponSmearStyle(weapon);
    if (resPalette) {
      // 0단계 공명: 기존 흰색 궤적만 유지 / 1·3·5단계 공명: 승급 단계 전용 빛 팔레트로 덮어씌움
      if (style === 'resonance' || resPalette.glowWrap) {
        return {
          outer: resPalette.outer,
          outerAlpha: Math.min(0.84, resPalette.outerAlpha + absorbTier * 0.025),
          inner: resPalette.inner,
          innerAlpha: Math.min(0.96, resPalette.innerAlpha + absorbTier * 0.02),
          core: resPalette.core,
          ink: resPalette.ink,
          widthScale: resPalette.widthScale * ws.widthScale * (1 + absorbTier * 0.04),
        };
      }
    }
    const hasAbsorb = absorbTier > 0 && absorbColor !== undefined && style !== 'counter' && style !== 'riposte';
    const useWeaponTint = (style === 'stage1' || style === 'stage2') && !hasAbsorb;
    return {
      outer: hasAbsorb ? absorbColor! : useWeaponTint ? ws.outer : base.outer,
      outerAlpha: Math.min(0.62, base.outerAlpha + absorbTier * 0.03),
      inner: hasAbsorb ? 0xeef9ff : useWeaponTint ? ws.mid : base.inner,
      innerAlpha: Math.min(0.88, base.innerAlpha + absorbTier * 0.03),
      core: useWeaponTint ? ws.core : base.core,
      ink: base.ink,
      widthScale: base.widthScale * ws.widthScale * (1 + absorbTier * 0.05),
    };
  }

  /**
   * 나인솔즈식 발광 칼날 덮어씌우기(1·3·5단계 평소 빛 + 공명 각성 빛):
   * 60fps 궤적 선두(headFrac)를 따라 미끄러지듯 그려져 스프라이트 6프레임 전환에도 뚝뚝 끊어지지 않는다.
   */
  private renderResonanceBladeWrap(
    ink: Phaser.GameObjects.Graphics,
    g: Phaser.GameObjects.Graphics,
    blade: Blade,
    res: ResonanceSlashPalette,
    age: number,
    resonating = true,
  ): void {
    const dx = blade.tip.x - blade.base.x;
    const dy = blade.tip.y - blade.base.y;
    const len = Math.hypot(dx, dy);
    if (len < 10) return;
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    const pulse = 0.92 + 0.08 * Math.sin(age / 28);
    const boost = resonating ? 1.0 : 0.74;
    const ext = (res.stage >= 5 ? 0.24 : res.stage >= 3 ? 0.19 : 0.14) * boost;
    const drawRibbonBlade = (target: Phaser.GameObjects.Graphics, halfW: number, tipExt: number, color: number, alpha: number) => {
      const steps = 12;
      const topPts: { x: number; y: number }[] = [];
      const botPts: { x: number; y: number }[] = [];
      const rootOffset = -0.05;
      const totalSpan = 1 + tipExt - rootOffset;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const along = rootOffset + totalSpan * t;
        const env = Math.sin(Math.PI * t) ** 0.78 * (0.45 + 0.55 * Math.sin(Math.PI * (0.14 + 0.76 * t)));
        const w = halfW * env;
        const cx = blade.base.x + dx * along;
        const cy = blade.base.y + dy * along;
        topPts.push({ x: cx + px * w, y: cy + py * w });
        botPts.push({ x: cx - px * w, y: cy - py * w });
      }
      target.fillStyle(color, alpha).beginPath();
      target.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length; i++) target.lineTo(topPts[i].x, topPts[i].y);
      for (let i = botPts.length - 1; i >= 0; i--) target.lineTo(botPts[i].x, botPts[i].y);
      target.closePath().fillPath();
    };
    drawRibbonBlade(ink, 13.5 * res.widthScale * boost * pulse, ext + 0.05, res.outer, resonating ? 0.68 : 0.52);
    if (res.dualAccent !== undefined) {
      drawRibbonBlade(ink, 7.6 * res.widthScale * boost * pulse, ext + 0.01, res.dualAccent, resonating ? 0.74 : 0.56);
    }
    drawRibbonBlade(g, 18 * res.widthScale * boost * pulse, ext + 0.08, res.bladeSheath, resonating ? 0.34 : 0.24);
    if (res.dualAccent !== undefined) {
      drawRibbonBlade(g, 9.5 * res.widthScale * boost * pulse, ext + 0.03, res.dualAccent, resonating ? 0.42 : 0.28);
    }
    drawRibbonBlade(g, 6.2 * res.widthScale * boost, ext, res.inner, resonating ? 0.52 : 0.42);
    drawRibbonBlade(g, 2.6 * res.widthScale * boost, ext * 0.76, res.core, resonating ? 0.95 : 0.82);
    if (resonating) {
      const starR = (res.stage >= 5 ? 18 : res.stage >= 3 ? 14 : 11) * pulse;
      g.fillStyle(res.outer, 0.42).fillCircle(blade.base.x, blade.base.y, starR * 0.52);
      g.lineStyle(2.2, res.core, 0.88);
      g.lineBetween(blade.base.x - starR, blade.base.y, blade.base.x + starR, blade.base.y);
      g.lineBetween(blade.base.x, blade.base.y - starR * 0.85, blade.base.x, blade.base.y + starR * 0.85);
    }
  }

  /**
   * 나인솔즈·엔더릴리즈 스타일 2레이어 먹선·초승달 스미어 검호:
   * - NORMAL 블렌드(ink): 짙은 먹남색 대담한 초승달 바탕 + 안쪽 붓결로 낮·설원 배경에서도 날카롭게 떠오른다.
   * - ADD 블렌드(glow): 넓은 초승달 스미어 + 면도날 백은 외곽선 + 1타 내려베기 / 2타 역올려베기 사선 기울기
   *   + 공기를 가르는 바람 찢김(wind-tear) 선으로 검을 온몸으로 휘두르는 타격감을 만든다.
   */
  private renderMistArc(
    ink: Phaser.GameObjects.Graphics,
    g: Phaser.GameObjects.Graphics,
    origin: { x: number; y: number },
    direction: { x: number; y: number },
    stage: number,
    style: TrailStyle,
    weapon: WeaponId | null,
    age: number,
    totalLife: number,
    absorbTier: number,
    absorbColor?: number,
    resPalette?: ResonanceSlashPalette,
    resonating = false,
    showLeadBlade = false,
  ): void {
    const p = this.paletteOf(style, weapon, absorbTier, absorbColor, resPalette);
    const centerAngle = Math.atan2(direction.y * VERTICAL_SPEED_RATIO, direction.x);
    const sweepSign = stage === 1 ? -1 : 1;
    const isSpecial = style === 'riposte' || style === 'dash' || style === 'counter';
    const isBackhand = stage === 1;
    const span = isSpecial ? 3.18 : isBackhand ? 3.22 : 2.75;
    const revealMs = isBackhand ? 68 : SWING_REVEAL_MS;
    const unfold = Math.min(1, age / revealMs);
    const tearRaw = Math.max(0, Math.min(1, (age - 46) / Math.max(115, totalLife - 46)));
    const tear = tearRaw * tearRaw * (3 - 2 * tearRaw);
    // 60fps 매끄러운 붓결 스미어: 시작점(0.03)부터 곡선을 따라 미끄러지듯 펼쳐지고 꼬리는 smoothstep으로 자연스레 사라진다.
    const headFrac = 0.03 + 0.97 * (1 - (1 - unfold) ** 2.6);
    const tailFrac = Math.min(headFrac - 0.14, tear * 0.88);
    if (headFrac <= tailFrac) return;

    // 1타: 위→아래 사선 내려베기 / 2타: 지면과 나란하게 넓게 가르는 백핸드 역횡베기(납작한 수평 원근 타원!)
    const horizontalBias = Math.abs(direction.x);
    const tilt = (isBackhand ? 0.08 : -0.24) * horizontalBias * (direction.x < 0 ? -1 : 1);
    const cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);

    const radius = (isSpecial ? 124 : isBackhand ? 124 : 108) * (1 + absorbTier * 0.045);
    const ySquash = isBackhand ? (0.46 + 0.14 * (1 - horizontalBias)) : (0.76 + 0.06 * (1 - horizontalBias));
    const cx = origin.x + direction.x * (isBackhand ? 20 : 16);
    const cy = origin.y + direction.y * VERTICAL_SPEED_RATIO * 10 + (isBackhand ? 14 : 8);
    const startAng = centerAngle - sweepSign * span * 0.56;
    const segs = 60;

    const pointAt = (frac: number, r: number) => {
      const a = startAng + sweepSign * span * frac;
      const lx = Math.cos(a) * r;
      const ly = Math.sin(a) * r * ySquash;
      return {
        x: cx + lx * cosTilt - ly * sinTilt,
        y: cy + lx * sinTilt + ly * cosTilt,
      };
    };

    const drawCrescentSpan = (
      target: Phaser.GameObjects.Graphics,
      maxWidth: number,
      radiusOffset: number,
      color: number,
      alpha: number,
      fromLocal: number,
      bellyBias = 0.72,
    ) => {
      if (alpha <= 0.004) return;
      const fStart = tailFrac + (headFrac - tailFrac) * fromLocal;
      const fEnd = headFrac;
      if (fEnd <= fStart + 0.01) return;
      const subSegs = Math.max(16, Math.round(segs * (1 - fromLocal)));
      const outerPts: { x: number; y: number }[] = [];
      const innerPts: { x: number; y: number }[] = [];
      for (let i = 0; i <= subSegs; i++) {
        const sub = i / subSegs;
        const local = fromLocal + (1 - fromLocal) * sub;
        const frac = fStart + (fEnd - fStart) * sub;
        const smooth = Math.sin(Math.PI * sub);
        const taper = Math.pow(smooth, 0.94) * ((1 - bellyBias) + bellyBias * Math.pow(Math.sin(Math.PI * 0.5 * local), 1.15));
        const w = maxWidth * taper;
        outerPts.push(pointAt(frac, radius + radiusOffset));
        innerPts.push(pointAt(frac, Math.max(16, radius + radiusOffset - w)));
      }
      target.fillStyle(color, alpha).beginPath();
      target.moveTo(outerPts[0].x, outerPts[0].y);
      for (let i = 1; i < outerPts.length; i++) target.lineTo(outerPts[i].x, outerPts[i].y);
      for (let i = innerPts.length - 1; i >= 0; i--) target.lineTo(innerPts[i].x, innerPts[i].y);
      target.closePath().fillPath();
    };

    // 3단 부드러운 꼬리→선두 알파 그라데이션(딱딱한 끝선 없이 안개처럼 흩어지다 선두에서 진하게 응축!)
    const drawCrescent = (
      target: Phaser.GameObjects.Graphics,
      maxWidth: number,
      radiusOffset: number,
      color: number,
      alpha: number,
      bellyBias = 0.72,
    ) => {
      drawCrescentSpan(target, maxWidth * 0.96, radiusOffset, color, alpha * 0.34, 0.0, bellyBias);
      drawCrescentSpan(target, maxWidth, radiusOffset, color, alpha * 0.52, 0.24, bellyBias);
      drawCrescentSpan(target, maxWidth * 0.90, radiusOffset + 0.8, color, alpha * 0.62, 0.52, bellyBias);
    };

    // 0) NORMAL 블렌드 부드러운 수묵 바탕 + 1·3·5단계 고채도 리본 본체
    const inkFade = Math.max(0, 1 - tear * 0.82);
    const flashBoost = age < 56 ? 1 + 0.24 * (1 - age / 56) : 1;
    const backhandBoost = isBackhand ? 1.12 : 1;
    const glowScale = resonating ? 1.0 : 0.78;
    drawCrescent(ink, 36 * p.widthScale * backhandBoost, 2, p.ink, (resPalette?.glowWrap ? 0.38 : 0.30) * inkFade, 0.76);
    if (resPalette?.glowWrap) {
      drawCrescent(ink, 45 * p.widthScale * backhandBoost * (resonating ? 1 : 0.88), 6, resPalette.outer, Math.min(0.84, (resonating ? 0.76 : 0.58) * inkFade), 0.74);
      if (resPalette.dualAccent !== undefined) {
        drawCrescent(ink, 24 * p.widthScale * backhandBoost, 6.5, resPalette.dualAccent, Math.min(0.86, (resonating ? 0.78 : 0.56) * inkFade), 0.80);
      }
    }

    // 1) ADD 블렌드 부드러운 발광 베일 + 면도날 백열 외곽선
    if (resPalette?.glowWrap) {
      drawCrescent(g, 58 * p.widthScale * backhandBoost * glowScale, 9, resPalette.bladeSheath, Math.min(0.38, (resonating ? 0.32 : 0.20) * flashBoost) * inkFade, 0.72);
      if (resPalette.dualAccent !== undefined) {
        drawCrescent(g, 24 * p.widthScale * backhandBoost * glowScale, 7, resPalette.dualAccent, Math.min(0.46, (resonating ? 0.38 : 0.24) * flashBoost) * inkFade, 0.80);
      }
      drawCrescent(g, 34 * p.widthScale * backhandBoost, 4, p.outer, Math.min(0.56, (resonating ? 0.46 : 0.36) * flashBoost) * inkFade, 0.76);
      drawCrescent(g, 15 * p.widthScale * backhandBoost, 6, p.inner, Math.min(0.64, (resonating ? 0.56 : 0.44) * flashBoost) * inkFade, 0.84);
      drawCrescent(g, 4.4 * p.widthScale * backhandBoost, 8, p.core, Math.min(0.96, 0.90 * flashBoost) * inkFade, 0.90);
      // 60fps 연속 보간 선두 칼날 빛 덮어씌우기(스프라이트 6프레임 전환에도 뚝뚝 끊어지지 않고 호 선두를 매끈하게 미끄러진다!)
      if (showLeadBlade && unfold < 0.98) {
        const tipPt = pointAt(headFrac, radius + 7);
        const rootPt = pointAt(headFrac, Math.max(20, radius * 0.28));
        this.renderResonanceBladeWrap(ink, g, { base: rootPt, tip: tipPt }, resPalette, age, resonating);
      }
    } else {
      drawCrescent(g, 38 * p.widthScale * backhandBoost, 3, p.outer, Math.min(0.82, p.outerAlpha * 1.06 * flashBoost) * inkFade, 0.76);
      drawCrescent(g, 20 * p.widthScale * backhandBoost, 5.5, p.inner, Math.min(0.90, p.innerAlpha * 1.02 * flashBoost) * inkFade, 0.82);
      drawCrescent(g, 5.0 * p.widthScale * backhandBoost, 7.5, p.core, Math.min(0.96, 0.92 * flashBoost) * inkFade, 0.88);
    }
    if (resPalette?.glowWrap) {
      const moteCount = resPalette.stage >= 5 ? 6 : resPalette.stage >= 3 ? 4 : 3;
      const moteAlpha = Math.max(0, (1 - tear) * 0.92);
      if (moteAlpha > 0.08) {
        for (let m = 0; m < moteCount; m++) {
          const f = tailFrac + (headFrac - tailFrac) * (0.28 + (m / Math.max(1, moteCount - 1)) * 0.66);
          const pt = pointAt(f, radius + 9 + (m % 2 === 0 ? 5 : -4));
          const sz = (resPalette.stage >= 5 ? 5.2 : 4.2) * (1 - tear * 0.4);
          const col = resPalette.dualAccent !== undefined && m % 2 === 1 ? resPalette.dualAccent : resPalette.core;
          g.fillStyle(resPalette.bladeSheath, moteAlpha * 0.45).fillCircle(pt.x, pt.y, sz * 1.9);
          g.fillStyle(col, moteAlpha).beginPath()
            .moveTo(pt.x, pt.y - sz)
            .lineTo(pt.x + sz * 0.75, pt.y)
            .lineTo(pt.x, pt.y + sz)
            .lineTo(pt.x - sz * 0.75, pt.y)
            .closePath().fillPath();
        }
      }
    }

    // 2) 외곽 공명 잔선 + 안쪽 바람결 선 2줄
    const rimAlpha = Math.max(0, (1 - tear) * 0.54);
    if (rimAlpha > 0.06) {
      g.lineStyle(1.4 * Math.min(1.2, p.widthScale), p.core, rimAlpha).beginPath();
      for (let i = 0; i <= segs; i++) {
        const local = i / segs;
        const frac = tailFrac + (headFrac - tailFrac) * local;
        const pt = pointAt(frac, radius + 10 + 3.5 * Math.sin(Math.PI * local));
        if (i === 0) g.moveTo(pt.x, pt.y);
        else g.lineTo(pt.x, pt.y);
      }
      g.strokePath();

      for (const [rOff, fStart, fLen, lw, aScale] of [
        [-11, 0.28, 0.52, 1.5, 0.52],
        [-21, 0.44, 0.40, 1.1, 0.36],
      ] as const) {
        const s0 = tailFrac + (headFrac - tailFrac) * fStart;
        const s1 = Math.min(headFrac, s0 + (headFrac - tailFrac) * fLen);
        if (s1 <= s0 + 0.02) continue;
        g.lineStyle(lw, rOff > 0 ? p.core : p.inner, rimAlpha * aScale).beginPath();
        for (let k = 0; k <= 8; k++) {
          const pt = pointAt(s0 + (s1 - s0) * (k / 8), radius + rOff);
          if (k === 0) g.moveTo(pt.x, pt.y);
          else g.lineTo(pt.x, pt.y);
        }
        g.strokePath();
      }
    }
  }

  /**
   * 3단 초승달 스미어 아크(외곽 잔상 → 밝은 칼날 스미어 몸통 → 백색 예리한 날 끝).
   * 고속 스윙 중 일자 무기 이미지가 반투명해지는 순간 그 자리를 풍성하고 날카로운 호(Arc)로 메운다.
   */
  private renderSwing(
    g: Phaser.GameObjects.Graphics,
    trail: Blade[],
    style: TrailStyle,
    weapon: WeaponId | null,
    resPalette?: ResonanceSlashPalette,
  ): void {
    if (trail.every(({ base, tip }) => base.x === tip.x && base.y === tip.y)) return;
    // Collapse the tiny lunge samples, then round corners between the stepped poses.
    // Keep both ends exact so the moving end still meets the visible blade.
    const first = trail[0], last = trail[trail.length - 1];
    const knots = [first];
    for (let i = 1; i < trail.length - 1; i++) {
      const blade = trail[i], prev = knots[knots.length - 1];
      if (Math.hypot(blade.tip.x - prev.tip.x, blade.tip.y - prev.tip.y) >= 8) knots.push(blade);
    }
    knots.push(last);
    const edge = swingTrailEdge(smoothSwingTrail(knots));
    if (edge.length === 0) return;
    const p = this.paletteOf(style, weapon, 0, undefined, resPalette);
    for (const [thickness, color, alpha] of [
      [0.32 * p.widthScale, p.outer, p.outerAlpha],
      [0.16 * p.widthScale, p.inner, p.innerAlpha],
      [0.055 * p.widthScale, p.core, 0.72],
    ] as const) {
      g.fillStyle(color, alpha).beginPath();
      g.moveTo(first.tip.x, first.tip.y);
      for (let i = 1; i < edge.length; i++) g.lineTo(edge[i].tip.x, edge[i].tip.y);
      for (let i = edge.length - 1; i >= 0; i--) {
        const { tip, offset } = edge[i];
        g.lineTo(tip.x + offset.x * thickness, tip.y + offset.y * thickness);
      }
      g.closePath().fillPath();
    }
  }

  /**
   * 3타 돌진 300° 회전 대베기(추천안 A):
   * - 하데스·나인솔즈 스타일의 대담한 2중 원형 검기(주 회전호 295° + 후행 잔향호 180° + 원심 바람결)로
   *   주인공 주위 전방·양옆을 한 번에 싹 쓸어버리는 마무리 타격감을 만든다.
   */
  private renderSpinCleave(
    ink: Phaser.GameObjects.Graphics,
    g: Phaser.GameObjects.Graphics,
    origin: { x: number; y: number },
    direction: { x: number; y: number },
    style: TrailStyle,
    weapon: WeaponId | null,
    age: number,
    totalLife: number,
    absorbTier: number,
    absorbColor?: number,
    resPalette?: ResonanceSlashPalette,
    resonating = false,
    showLeadBlade = false,
  ): void {
    const p = this.paletteOf(style, weapon, absorbTier, absorbColor, resPalette);
    const centerAngle = Math.atan2(direction.y * VERTICAL_SPEED_RATIO, direction.x);
    const sweepSign = direction.x < 0 ? -1 : 1;
    const span = 5.18; // ~297° 대회전 일섬!
    const unfold = Math.min(1, age / 96);
    const tearRaw = Math.max(0, Math.min(1, (age - 62) / Math.max(120, totalLife - 62)));
    const tear = tearRaw * tearRaw * (3 - 2 * tearRaw);
    const headFrac = 0.04 + 0.96 * (1 - (1 - unfold) ** 2.5);
    const tailFrac = Math.min(headFrac - 0.16, tear * 0.88);
    if (headFrac <= tailFrac) return;

    const radius = 140 * (1 + absorbTier * 0.05);
    const ySquash = 0.56;
    const cx = origin.x + direction.x * 10;
    const cy = origin.y + direction.y * VERTICAL_SPEED_RATIO * 6 + 18;
    // 등 뒤 측면에서 출발해 정면과 반대편 측면까지 몸을 한 바퀴 감아 돌며 베어 넘긴다
    const startAng = centerAngle - sweepSign * (span * 0.58);
    const segs = 80;

    const pointAt = (frac: number, r: number) => {
      const a = startAng + sweepSign * span * frac;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * ySquash };
    };

    const drawRingSpan = (
      target: Phaser.GameObjects.Graphics,
      maxWidth: number,
      rOffset: number,
      color: number,
      alpha: number,
      f0: number,
      f1: number,
      fromLocal: number,
      bellyBias = 0.78,
    ) => {
      if (alpha <= 0.004 || f1 <= f0 + 0.02) return;
      const s0 = f0 + (f1 - f0) * fromLocal;
      const subSegs = Math.max(20, Math.round(segs * (1 - fromLocal)));
      const outerPts: { x: number; y: number }[] = [];
      const innerPts: { x: number; y: number }[] = [];
      for (let i = 0; i <= subSegs; i++) {
        const sub = i / subSegs;
        const local = fromLocal + (1 - fromLocal) * sub;
        const frac = s0 + (f1 - s0) * sub;
        const smooth = Math.sin(Math.PI * sub);
        const taper = Math.pow(smooth, 0.92) * ((1 - bellyBias) + bellyBias * Math.pow(Math.sin(Math.PI * 0.5 * local), 1.1));
        const w = maxWidth * taper;
        outerPts.push(pointAt(frac, radius + rOffset));
        innerPts.push(pointAt(frac, Math.max(20, radius + rOffset - w)));
      }
      target.fillStyle(color, alpha).beginPath();
      target.moveTo(outerPts[0].x, outerPts[0].y);
      for (let i = 1; i < outerPts.length; i++) target.lineTo(outerPts[i].x, outerPts[i].y);
      for (let i = innerPts.length - 1; i >= 0; i--) target.lineTo(innerPts[i].x, innerPts[i].y);
      target.closePath().fillPath();
    };

    const drawRing = (
      target: Phaser.GameObjects.Graphics,
      maxWidth: number,
      rOffset: number,
      color: number,
      alpha: number,
      f0: number,
      f1: number,
      bellyBias = 0.78,
    ) => {
      drawRingSpan(target, maxWidth * 0.96, rOffset, color, alpha * 0.34, f0, f1, 0.0, bellyBias);
      drawRingSpan(target, maxWidth, rOffset, color, alpha * 0.52, f0, f1, 0.24, bellyBias);
      drawRingSpan(target, maxWidth * 0.90, rOffset + 0.8, color, alpha * 0.62, f0, f1, 0.52, bellyBias);
    };

    const inkFade = Math.max(0, 1 - tear * 0.82);
    const flashBoost = age < 68 ? 1 + 0.26 * (1 - age / 68) : 1;
    const glowScale = resonating ? 1.0 : 0.80;
    // 0) 수묵 짙은 회전 바탕 + 1·3·5단계 고채도 리본 본체
    drawRing(ink, 44 * p.widthScale, 2, p.ink, (resPalette?.glowWrap ? 0.40 : 0.34) * inkFade, tailFrac, headFrac, 0.78);
    if (resPalette?.glowWrap) {
      drawRing(ink, 54 * p.widthScale * (resonating ? 1 : 0.88), 7, resPalette.outer, Math.min(0.86, (resonating ? 0.78 : 0.60) * inkFade), tailFrac, headFrac, 0.76);
      if (resPalette.dualAccent !== undefined) {
        drawRing(ink, 28 * p.widthScale, 8, resPalette.dualAccent, Math.min(0.88, (resonating ? 0.80 : 0.58) * inkFade), tailFrac, headFrac, 0.80);
      }
    }
    // 1) 주 대회전 검기 발광 레이어
    if (resPalette?.glowWrap) {
      drawRing(g, 66 * p.widthScale * glowScale, 11, resPalette.bladeSheath, Math.min(0.40, (resonating ? 0.34 : 0.22) * flashBoost) * inkFade, tailFrac, headFrac, 0.74);
      if (resPalette.dualAccent !== undefined) {
        drawRing(g, 28 * p.widthScale * glowScale, 8, resPalette.dualAccent, Math.min(0.48, (resonating ? 0.40 : 0.26) * flashBoost) * inkFade, tailFrac, headFrac, 0.80);
      }
      drawRing(g, 40 * p.widthScale, 5, p.outer, Math.min(0.58, (resonating ? 0.48 : 0.38) * flashBoost) * inkFade, tailFrac, headFrac, 0.78);
      drawRing(g, 18 * p.widthScale, 7.5, p.inner, Math.min(0.66, (resonating ? 0.58 : 0.46) * flashBoost) * inkFade, tailFrac, headFrac, 0.84);
      drawRing(g, 5.0 * p.widthScale, 9.5, p.core, Math.min(0.96, 0.92 * flashBoost) * inkFade, tailFrac, headFrac, 0.90);
      if (showLeadBlade && unfold < 0.98) {
        const tipPt = pointAt(headFrac, radius + 9);
        const rootPt = pointAt(headFrac, Math.max(24, radius * 0.28));
        this.renderResonanceBladeWrap(ink, g, { base: rootPt, tip: tipPt }, resPalette, age, resonating);
      }
    } else {
      drawRing(g, 46 * p.widthScale, 4, p.outer, Math.min(0.86, p.outerAlpha * 1.12 * flashBoost) * inkFade, tailFrac, headFrac, 0.78);
      drawRing(g, 24 * p.widthScale, 7, p.inner, Math.min(0.94, p.innerAlpha * 1.06 * flashBoost) * inkFade, tailFrac, headFrac, 0.82);
      drawRing(g, 5.6 * p.widthScale, 9, p.core, Math.min(0.98, 0.94 * flashBoost) * inkFade, tailFrac, headFrac, 0.88);
    }
    if (resPalette?.glowWrap) {
      const moteCount = resPalette.stage >= 5 ? 8 : resPalette.stage >= 3 ? 6 : 4;
      const moteAlpha = Math.max(0, (1 - tear) * 0.94);
      if (moteAlpha > 0.08) {
        for (let m = 0; m < moteCount; m++) {
          const f = tailFrac + (headFrac - tailFrac) * (0.20 + (m / Math.max(1, moteCount - 1)) * 0.74);
          const pt = pointAt(f, radius + 12 + (m % 2 === 0 ? 5 : -6));
          const sz = (resPalette.stage >= 5 ? 5.8 : 4.6) * (1 - tear * 0.35);
          const col = resPalette.dualAccent !== undefined && m % 2 === 1 ? resPalette.dualAccent : resPalette.core;
          g.fillStyle(resPalette.bladeSheath, moteAlpha * 0.46).fillCircle(pt.x, pt.y, sz * 2);
          g.fillStyle(col, moteAlpha).beginPath()
            .moveTo(pt.x, pt.y - sz)
            .lineTo(pt.x + sz * 0.75, pt.y)
            .lineTo(pt.x, pt.y + sz)
            .lineTo(pt.x - sz * 0.75, pt.y)
            .closePath().fillPath();
        }
      }
    }

    // 2) 안쪽 후행 2중 회전 리본 (회전 원심력과 두께감 극대화)
    const echoTail = Math.max(0, tailFrac * 0.85);
    const echoHead = Math.max(echoTail, headFrac - 0.14);
    drawRing(g, 18 * p.widthScale, -18, p.inner, 0.56 * inkFade, echoTail, echoHead, 0.72);

    // 3) 외곽 날카로운 바람 찢김선 2줄
    const rimAlpha = Math.max(0, (1 - tear) * 0.64);
    if (rimAlpha > 0.06) {
      for (const [rOff, lw, aScale] of [[14, 1.8, 0.9], [-26, 1.3, 0.55]] as const) {
        g.lineStyle(lw * Math.min(1.25, p.widthScale), p.core, rimAlpha * aScale).beginPath();
        for (let i = 0; i <= segs; i++) {
          const local = i / segs;
          const frac = tailFrac + (headFrac - tailFrac) * local;
          const pt = pointAt(frac, radius + rOff + 3 * Math.sin(Math.PI * local));
          if (i === 0) g.moveTo(pt.x, pt.y);
          else g.lineTo(pt.x, pt.y);
        }
        g.strokePath();
      }
    }
  }

  /** 반격 일섬 관통: 먹선 외곽 창 + 3단 직선 광선 + 3중 풍압 고리(Shock Collar) + 전방 속도선. */
  private renderThrust(
    ink: Phaser.GameObjects.Graphics,
    g: Phaser.GameObjects.Graphics,
    { base, tip }: Blade,
    reach = 1,
    style: TrailStyle = 'finisher',
    weapon: WeaponId | null = null,
    age = 0,
    absorbTier = 0,
    absorbColor?: number,
    resPalette?: ResonanceSlashPalette,
  ): void {
    if (tip.x === base.x && tip.y === base.y) return;
    const dx = (tip.x - base.x) * reach, dy = (tip.y - base.y) * reach;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    tip = { x: base.x + dx, y: base.y + dy };
    // 늘인 빛줄기는 길이에 비례해 굵어지지 않게 폭을 되돌린다.
    const p = this.paletteOf(style, weapon, absorbTier, absorbColor, resPalette);
    const thin = (1 / Math.sqrt(reach)) * p.widthScale;
    // NORMAL 블렌드 먹선 창 바탕
    const inkW = 0.16 * thin;
    ink.fillStyle(p.ink, 0.56).beginPath().moveTo(base.x - dx * 0.08, base.y - dy * 0.08);
    ink.lineTo(base.x + dx * 0.62 - dy * inkW, base.y + dy * 0.62 + dx * inkW);
    ink.lineTo(tip.x + dx * 0.24, tip.y + dy * 0.24);
    ink.lineTo(base.x + dx * 0.62 + dy * inkW, base.y + dy * 0.62 - dx * inkW).closePath().fillPath();

    for (const [w, color, alpha, tipExt] of [
      [0.145, p.outer, p.outerAlpha, 0.16],
      [0.075, p.inner, p.innerAlpha, 0.22],
      [0.028, p.core, 0.92, 0.28],
    ] as const) {
      const width = w * thin;
      g.fillStyle(color, alpha).beginPath().moveTo(base.x, base.y);
      g.lineTo(base.x + dx * 0.65 - dy * width, base.y + dy * 0.65 + dx * width);
      g.lineTo(tip.x + dx * tipExt, tip.y + dy * tipExt);
      g.lineTo(base.x + dx * 0.65 + dy * width, base.y + dy * 0.65 - dx * width).closePath().fillPath();
    }
    // 찌르기 직후 3단 수직 타원형 풍압 고리 + 관통 속도선
    const ringT = Math.min(1, age / 140);
    if (ringT < 1) {
      const ux = dx / len, uy = dy / len;
      const px = -uy, py = ux;
      for (const [offset, radiusMult, color, alphaScale] of [
        [0.24 + 0.20 * ringT, 1.12, p.inner, 0.64],
        [0.52 + 0.24 * ringT, 0.84, p.outer, 0.46],
        [0.78 + 0.22 * ringT, 0.54, p.core, 0.58],
      ] as const) {
        const cx = base.x + dx * offset, cy = base.y + dy * offset;
        const rx = (16 + 24 * ringT) * p.widthScale * radiusMult;
        const ry = (5.5 + 6 * ringT) * p.widthScale * radiusMult;
        const ringAlpha = (1 - ringT) * alphaScale;
        g.lineStyle(2.4 * (1 - ringT * 0.45), color, ringAlpha).beginPath();
        for (let i = 0; i <= 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const ox = px * Math.cos(a) * rx + ux * Math.sin(a) * ry;
          const oy = py * Math.cos(a) * rx + uy * Math.sin(a) * ry;
          if (i === 0) g.moveTo(cx + ox, cy + oy);
          else g.lineTo(cx + ox, cy + oy);
        }
        g.closePath().strokePath();
      }
      // 좌우로 찢어지는 2줄 관통 바람선
      const streakAlpha = (1 - ringT) * 0.65;
      for (const side of [-1, 1] as const) {
        const sx = base.x + dx * 0.15 + px * side * (16 + 8 * ringT);
        const sy = base.y + dy * 0.15 + py * side * (16 + 8 * ringT);
        const ex = tip.x + dx * (0.28 + 0.12 * ringT) + px * side * 6;
        const ey = tip.y + dy * (0.28 + 0.12 * ringT) + py * side * 6;
        g.lineStyle(1.6, p.core, streakAlpha).lineBetween(sx, sy, ex, ey);
      }
    }
  }

  private alphaOf(effect: AttackEffect, time: number): number {
    const age = Math.max(0, time - effect.startedAt);
    const rise = Math.max(0, Math.min(1, age / THRUST_FADE_IN_MS));
    const smoothRise = 0.25 + 0.75 * (rise * rise * (3 - 2 * rise));
    const remaining = Math.max(0, Math.min(1, (effect.activeUntil + ATTACK_FADE_MS - time) / ATTACK_FADE_MS));
    return smoothRise * remaining * remaining * (3 - 2 * remaining);
  }

  spawnGhost(sprite: HeroSprite | Phaser.GameObjects.Sprite, x: number, y: number, depth: number, time: number, tint = 0x9fc4ff, alpha = 0.35): void {
    const kind = sprite instanceof HeroSprite ? 'hero' : 'sprite';
    let effect = this.ghostPool.find((entry) => entry.kind === kind && !entry.object.active);
    if (!effect) {
      const object = sprite instanceof HeroSprite
        ? sprite.spawnGhost(x, y, depth, tint, alpha)
        : this.scene.add.image(x, y, sprite.texture.key, sprite.frame.name);
      effect = { object, kind, startedAt: time, alpha0: alpha };
      this.ghostPool.push(effect);
      if (sprite instanceof HeroSprite) return; // 새 잔상에는 이미 현재 자세를 복사했다.
    }
    effect.startedAt = time;
    effect.alpha0 = alpha;
    if (sprite instanceof HeroSprite) {
      sprite.spawnGhost(x, y, depth, tint, alpha, effect.object as Phaser.GameObjects.Container);
    } else {
      (effect.object as Phaser.GameObjects.Image).setTexture(sprite.texture.key, sprite.frame.name)
        .setOrigin(0.5, 1).setPosition(x, y).setFlipX(sprite.flipX).setScale(sprite.scaleX, sprite.scaleY)
        .setAngle(sprite.angle).setTint(tint).setAlpha(alpha).setDepth(depth).setActive(true).setVisible(true);
    }
  }

  update(time: number): void {
    this.updatePotionGlow(time);
    for (const effect of this.attackPool) {
      if (!effect.graphic.active) continue;
      const alpha = this.alphaOf(effect, time);
      if (alpha <= 0) {
        effect.inkGraphic.clear().setActive(false).setVisible(false);
        effect.graphic.clear().setActive(false).setVisible(false);
      } else {
        // drawAttack이 이번 프레임에 그리지 않은 활성 궤적(페이드아웃·콤보/회피 캔슬 포함)도 매 프레임 끊김 없이 이어 그린다.
        if (effect.origin && effect.direction && effect.lastDrawnAt !== time) {
          const age = Math.max(0, time - effect.startedAt);
          const totalLife = Math.max(120, (effect.activeUntil - effect.startedAt) + ATTACK_FADE_MS);
          const slashPal = this.slashPaletteOf(effect);
          if (effect.stage === 2 && effect.style === 'counter') {
            const last = effect.samples[effect.samples.length - 1];
            if (last) {
              effect.inkGraphic.clear();
              effect.graphic.clear();
              const beam = beamAlong(last, effect.origin, effect.direction, VERTICAL_SPEED_RATIO);
              this.renderThrust(
                effect.inkGraphic, effect.graphic, beam, effect.thrustReach, effect.style, effect.weapon,
                age, effect.absorbTier, effect.absorbColor, slashPal,
              );
            }
          } else {
            effect.inkGraphic.clear();
            effect.graphic.clear();
            if (effect.stage === 2) {
              this.renderSpinCleave(
                effect.inkGraphic, effect.graphic, effect.origin, effect.direction, effect.style, effect.weapon,
                age, totalLife, effect.absorbTier, effect.absorbColor, slashPal, effect.resonating, false,
              );
            } else {
              this.renderMistArc(
                effect.inkGraphic, effect.graphic, effect.origin, effect.direction, effect.stage, effect.style, effect.weapon,
                age, totalLife, effect.absorbTier, effect.absorbColor, slashPal, effect.resonating, false,
              );
            }
          }
        }
        effect.inkGraphic.setAlpha(alpha);
        effect.graphic.setAlpha(alpha);
      }
    }
    for (const effect of this.ghostPool) {
      if (!effect.object.active) continue;
      const remaining = 1 - (time - effect.startedAt) / GHOST_FADE_MS;
      if (remaining <= 0) effect.object.setActive(false).setVisible(false);
      else effect.object.setAlpha(effect.alpha0 * remaining);
    }
  }

  private destroy(): void {
    this.potionGlow?.graphic.destroy();
    this.potionGlow = undefined;
    for (const effect of this.attackPool) {
      effect.inkGraphic.destroy();
      effect.graphic.destroy();
    }
    for (const effect of this.ghostPool) effect.object.destroy();
    this.attackPool.length = 0;
    this.ghostPool.length = 0;
  }
}
