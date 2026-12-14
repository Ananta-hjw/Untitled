import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import type { Character } from '../entities/Character';
import { HeroSprite } from '../entities/HeroSprite';
import { interpolateSwingBlade, smoothSwingTrail, swingTrailArc, swingTrailEdge } from '../entities/attackMotion';
import { weaponSmearStyle, type WeaponId } from '../entities/weaponPose';
import { interpolateBlade, type Blade, type BladeSweep } from './blade';
import type { TrailStyle } from './attackFeel';

const TRAIL_SAMPLE_MS = 10;
const ATTACK_FADE_MS = 100;
const SWING_REVEAL_MS = 16;
const THRUST_FADE_IN_MS = 22;
const GHOST_FADE_MS = 220;
const POTION_GLOW_MS = 840;
const POTION_MOTES = 13;

const TRAIL_PALETTE: Record<TrailStyle, { outer: number; outerAlpha: number; inner: number; innerAlpha: number; core: number; widthScale: number }> = {
  stage1: { outer: 0x364d68, outerAlpha: 0.34, inner: 0xbdd6eb, innerAlpha: 0.56, core: 0xf4f9ff, widthScale: 0.72 },
  stage2: { outer: 0x2c4a6b, outerAlpha: 0.38, inner: 0xcce2f5, innerAlpha: 0.62, core: 0xffffff, widthScale: 0.78 },
  finisher: { outer: 0x993524, outerAlpha: 0.40, inner: 0xf2cfa0, innerAlpha: 0.66, core: 0xfff8eb, widthScale: 0.88 },
  riposte: { outer: 0x2b6488, outerAlpha: 0.42, inner: 0xcceeff, innerAlpha: 0.68, core: 0xffffff, widthScale: 0.90 },
  counter: { outer: 0x1a5685, outerAlpha: 0.46, inner: 0xd0f0ff, innerAlpha: 0.74, core: 0xffffff, widthScale: 0.98 },
  dash: { outer: 0x24587c, outerAlpha: 0.40, inner: 0xd4f2ff, innerAlpha: 0.70, core: 0xffffff, widthScale: 0.90 },
  breakFinisher: { outer: 0xb81d24, outerAlpha: 0.52, inner: 0xffd28a, innerAlpha: 0.78, core: 0xffffff, widthScale: 1.12 },
  resonance: { outer: 0xb58624, outerAlpha: 0.38, inner: 0xf7e4a8, innerAlpha: 0.66, core: 0xfffdf2, widthScale: 0.88 },
};

export interface AttackEffect {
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
    arcMeta?: { origin: { x: number; y: number }; direction: { x: number; y: number }; absorbTier?: number; absorbColor?: number },
  ): AttackEffect {
    const resolvedStyle: TrailStyle = style ?? (stage >= 2 ? 'finisher' : stage === 1 ? 'stage2' : 'stage1');
    let effect = this.attackPool.find((entry) => !entry.graphic.active);
    if (!effect) {
      effect = {
        graphic: this.scene.add.graphics(), stage, style: resolvedStyle, weapon, startedAt, activeUntil,
        nextSampleAt: sampleStart, samples: [], arc: [], thrustReach, absorbTier: 0,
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

    effect.graphic.clear().setAlpha(this.alphaOf(effect, time));
    const age = Math.max(0, time - effect.startedAt);
    if (effect.stage === 2) {
      this.renderThrust(effect.graphic, displayed, effect.thrustReach, effect.style, effect.weapon, age, effect.absorbTier, effect.absorbColor);
    } else if (effect.origin && effect.direction) {
      const totalLife = Math.max(80, (effect.activeUntil - effect.startedAt) + ATTACK_FADE_MS);
      this.renderMistArc(effect.graphic, effect.origin, effect.direction, effect.stage, effect.style, effect.weapon, age, totalLife, effect.absorbTier, effect.absorbColor);
    } else {
      // Keep the bright end on the blade while gradually revealing the path behind it.
      const grow = Math.max(0, Math.min(1, age / SWING_REVEAL_MS));
      const firstVisible = (1 - (0.25 + 0.75 * grow)) * (effect.arc.length - 1);
      const index = Math.floor(firstVisible);
      const tail = interpolateBlade(effect.arc[index], effect.arc[index + 1], firstVisible - index);
      this.renderSwing(effect.graphic, [tail, ...effect.arc.slice(index + 1), ...effect.samples, displayed], effect.style, effect.weapon);
    }
  }

  private paletteOf(style: TrailStyle, weapon: WeaponId | null, absorbTier = 0, absorbColor?: number) {
    const base = TRAIL_PALETTE[style];
    const ws = weaponSmearStyle(weapon);
    const hasAbsorb = absorbTier > 0 && absorbColor !== undefined && style !== 'counter' && style !== 'riposte';
    const useWeaponTint = (style === 'stage1' || style === 'stage2') && !hasAbsorb;
    return {
      outer: hasAbsorb ? absorbColor! : useWeaponTint ? ws.outer : base.outer,
      outerAlpha: Math.min(0.42, base.outerAlpha + absorbTier * 0.03),
      inner: hasAbsorb ? 0xeef9ff : useWeaponTint ? ws.mid : base.inner,
      innerAlpha: Math.min(0.72, base.innerAlpha + absorbTier * 0.025),
      core: useWeaponTint ? ws.core : base.core,
      widthScale: base.widthScale * ws.widthScale * (1 + absorbTier * 0.045),
    };
  }

  /**
   * 즉발 물안개·공명 이중 검호(Mist-Resonance Double-Edge Arc):
   * - 14ms 만에 전체 호가 홱 펼쳐지고, 뒷꼬리가 앞으로 말려 올라가며 찢어지듯 소멸한다.
   * - 외곽 예리한 백은빛 칼선 + 내부 물안개 결 + 이중 공명 잔선으로 우리 게임 고유의 실루엣을 만든다.
   */
  private renderMistArc(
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
  ): void {
    const p = this.paletteOf(style, weapon, absorbTier, absorbColor);
    const centerAngle = Math.atan2(direction.y * VERTICAL_SPEED_RATIO, direction.x);
    const sweepSign = stage === 1 ? -1 : 1;
    const span = style === 'riposte' ? 2.9 : stage === 1 ? 2.74 : 2.34;
    const unfold = Math.min(1, age / SWING_REVEAL_MS);
    const tear = Math.max(0, Math.min(1, (age - 22) / Math.max(45, totalLife - 22)));
    const headFrac = 0.42 + 0.58 * unfold;
    const tailFrac = Math.min(headFrac - 0.08, tear * tear * 0.86);
    if (headFrac <= tailFrac) return;

    const radius = (style === 'riposte' ? 122 : stage === 1 ? 114 : 106) * (1 + absorbTier * 0.045);
    const ySquash = 0.78;
    const cx = origin.x + direction.x * 16;
    const cy = origin.y + direction.y * VERTICAL_SPEED_RATIO * 12;
    const startAng = centerAngle - sweepSign * span * 0.52;
    const segs = 22;

    const pointAt = (frac: number, r: number) => {
      const a = startAng + sweepSign * span * frac;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * ySquash };
    };

    const drawCrescent = (maxWidth: number, radiusOffset: number, color: number, alpha: number) => {
      const outerPts: { x: number; y: number }[] = [];
      const innerPts: { x: number; y: number }[] = [];
      for (let i = 0; i <= segs; i++) {
        const local = i / segs;
        const frac = tailFrac + (headFrac - tailFrac) * local;
        // 앞쪽(local ~ 0.82)이 면도날처럼 예리하게 치우치고 양 끝은 바늘처럼 좁아지는 단면
        const taper = Math.sin(Math.PI * local) ** 0.58 * (0.28 + 0.72 * local);
        const w = maxWidth * taper;
        outerPts.push(pointAt(frac, radius + radiusOffset));
        innerPts.push(pointAt(frac, Math.max(18, radius + radiusOffset - w)));
      }
      g.fillStyle(color, alpha).beginPath();
      g.moveTo(outerPts[0].x, outerPts[0].y);
      for (let i = 1; i < outerPts.length; i++) g.lineTo(outerPts[i].x, outerPts[i].y);
      for (let i = innerPts.length - 1; i >= 0; i--) g.lineTo(innerPts[i].x, innerPts[i].y);
      g.closePath().fillPath();
    };

    // 0) 먹남색 강철 음영 바탕 → 1) 강철 외곽 → 2) 백은 중층 → 3) 면도날 코어 (밝은 낮 맵에서도 시퍼렇게 살아나는 대비)
    drawCrescent(22 * p.widthScale, 1, 0x0b121e, 0.34 * (1 - tear * 0.7));
    drawCrescent(19 * p.widthScale, 2.5, p.outer, p.outerAlpha);
    drawCrescent(9.5 * p.widthScale, 4.5, p.inner, p.innerAlpha);
    drawCrescent(3.0 * p.widthScale, 6, p.core, 0.86);

    // 4) 이중 공명 잔선: 바깥쪽을 따라 살짝 떨어져 흐르는 극세 백은 칼선
    const rimAlpha = Math.max(0, (1 - tear) * 0.48);
    if (rimAlpha > 0.05) {
      g.lineStyle(1.3 * Math.min(1.2, p.widthScale), p.core, rimAlpha).beginPath();
      for (let i = 0; i <= segs; i++) {
        const local = i / segs;
        const frac = tailFrac + (headFrac - tailFrac) * local;
        const pt = pointAt(frac, radius + 11 + 4 * Math.sin(Math.PI * local));
        if (i === 0) g.moveTo(pt.x, pt.y);
        else g.lineTo(pt.x, pt.y);
      }
      g.strokePath();
    }
  }

  /**
   * 3단 초승달 스미어 아크(외곽 잔상 → 밝은 칼날 스미어 몸통 → 백색 예리한 날 끝).
   * 고속 스윙 중 일자 무기 이미지가 반투명해지는 순간 그 자리를 풍성하고 날카로운 호(Arc)로 메운다.
   */
  private renderSwing(g: Phaser.GameObjects.Graphics, trail: Blade[], style: TrailStyle, weapon: WeaponId | null): void {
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
    const p = this.paletteOf(style, weapon);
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

  /** 3타 관통 일섬: 3단 직선 광선 + 2단 풍압 고리(Shock Collar) + 끝단 공명 파문. */
  private renderThrust(
    g: Phaser.GameObjects.Graphics,
    { base, tip }: Blade,
    reach = 1,
    style: TrailStyle = 'finisher',
    weapon: WeaponId | null = null,
    age = 0,
    absorbTier = 0,
    absorbColor?: number,
  ): void {
    if (tip.x === base.x && tip.y === base.y) return;
    const dx = (tip.x - base.x) * reach, dy = (tip.y - base.y) * reach;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    tip = { x: base.x + dx, y: base.y + dy };
    // 늘인 빛줄기는 길이에 비례해 굵어지지 않게 폭을 되돌린다.
    const p = this.paletteOf(style, weapon, absorbTier, absorbColor);
    const thin = (1 / Math.sqrt(reach)) * p.widthScale;
    for (const [w, color, alpha, tipExt] of [
      [0.12, p.outer, p.outerAlpha, 0.10],
      [0.06, p.inner, p.innerAlpha, 0.14],
      [0.024, p.core, 0.76, 0.18],
    ] as const) {
      const width = w * thin;
      g.fillStyle(color, alpha).beginPath().moveTo(base.x, base.y);
      g.lineTo(base.x + dx * 0.68 - dy * width, base.y + dy * 0.68 + dx * width);
      g.lineTo(tip.x + dx * tipExt, tip.y + dy * tipExt);
      g.lineTo(base.x + dx * 0.68 + dy * width, base.y + dy * 0.68 - dx * width).closePath().fillPath();
    }
    // 찌르기 직후 칼자루 앞쪽으로 2단 수직 타원형 풍압 고리가 번지며 관통감을 강조한다.
    const ringT = Math.min(1, age / 120);
    if (ringT < 1) {
      const ux = dx / len, uy = dy / len;
      const px = -uy, py = ux;
      for (const [offset, radiusMult, color, alphaScale] of [
        [0.28 + 0.22 * ringT, 1, p.inner, 0.50],
        [0.54 + 0.26 * ringT, 0.72, p.outer, 0.34],
      ] as const) {
        const cx = base.x + dx * offset, cy = base.y + dy * offset;
        const rx = (14 + 20 * ringT) * p.widthScale * radiusMult;
        const ry = (5 + 5 * ringT) * p.widthScale * radiusMult;
        const ringAlpha = (1 - ringT) * alphaScale;
        g.lineStyle(2.2 * (1 - ringT * 0.5), color, ringAlpha).beginPath();
        for (let i = 0; i <= 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const ox = px * Math.cos(a) * rx + ux * Math.sin(a) * ry;
          const oy = py * Math.cos(a) * rx + uy * Math.sin(a) * ry;
          if (i === 0) g.moveTo(cx + ox, cy + oy);
          else g.lineTo(cx + ox, cy + oy);
        }
        g.closePath().strokePath();
      }
    }
  }

  private alphaOf(effect: AttackEffect, time: number): number {
    const age = time - effect.startedAt;
    const rise = Math.max(0, Math.min(1, age / THRUST_FADE_IN_MS));
    const remaining = Math.max(0, Math.min(1, (effect.activeUntil + ATTACK_FADE_MS - time) / ATTACK_FADE_MS));
    return (effect.stage === 2 ? 0.25 + 0.75 * rise : 1) * remaining * remaining * (3 - 2 * remaining);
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
        effect.graphic.clear().setActive(false).setVisible(false);
      } else {
        if (effect.stage !== 2 && effect.origin && effect.direction && time > effect.activeUntil) {
          const age = Math.max(0, time - effect.startedAt);
          const totalLife = Math.max(80, (effect.activeUntil - effect.startedAt) + ATTACK_FADE_MS);
          effect.graphic.clear();
          this.renderMistArc(
            effect.graphic, effect.origin, effect.direction, effect.stage, effect.style, effect.weapon,
            age, totalLife, effect.absorbTier, effect.absorbColor,
          );
        }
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
    for (const effect of this.attackPool) effect.graphic.destroy();
    for (const effect of this.ghostPool) effect.object.destroy();
    this.attackPool.length = 0;
    this.ghostPool.length = 0;
  }
}
