import Phaser from 'phaser';
import type { Obstacle } from '../world/obstacles';
import { bakeTexture } from '../world/bakedTexture';
import { createHawkStoneArt } from './cliffHawkArt';
import { BossEffectBursts } from './BossEffectBursts';
import { PLATEAU_IMPACT_ART, ROLLER_CRASH_FRAMES, registerBossEffect } from './bossEffectArt';
import { FALLEN_STONE, StoneField } from './plateauFoes';
import { DRIFTING_WEIGHT, SNAIL_TRAIL, insideMobEllipse } from './mobPatterns';
import slimeUrl from '../assets/effects/monster-ground/spring-snail-slime.webp?url';
import impactUrl from '../assets/effects/monster-ground/drifting-weight-impact.webp?url';

/** 물길·중력장 밑에 까는 그림. 해당 몬스터가 사는 맵에서만 preloadMonsters가 불러온다. */
export const MOB_GROUND_ART = {
  slick: { key: 'snail-trail-art', url: slimeUrl },
  gravity: { key: 'heavy-ground-art', url: impactUrl },
} as const;

/** 돌의 면: 색과, 너비(FALLEN_STONE.rx)를 1로 본 꼭짓점 (x, y가 번갈아 온다) */
const STONE_FACES: ReadonlyArray<readonly [color: number, alpha: number, points: readonly number[]]> = [
  [0x5e554f, 1, [-1, 0.18, -0.86, -0.62, -0.3, -1.12, 0.42, -1.02, 0.94, -0.44, 1, 0.2, 0.3, 0.42, -0.46, 0.42]],
  [0x8d8178, 1, [-0.86, -0.62, -0.3, -1.12, 0.42, -1.02, 0.2, -0.52, -0.4, -0.4]],
  [0xb5a899, 0.8, [-0.62, -0.74, -0.28, -1.04, 0.2, -0.98, -0.1, -0.66]],
];

/** 떨어지거나 땅에 박힌 돌 하나 (밑면 가운데가 (x, y)) */
export function drawStone(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha = 1): void {
  const { rx } = FALLEN_STONE;
  for (const [color, opacity, points] of STONE_FACES) {
    g.fillStyle(color, alpha * opacity).beginPath().moveTo(x + points[0]! * rx, y + points[1]! * rx);
    for (let i = 2; i < points.length; i += 2) g.lineTo(x + points[i]! * rx, y + points[i + 1]! * rx);
    g.closePath().fillPath();
  }
}

/** 돌이 길을 막는 세상: 걷는 영역의 장애물과, 돌에 끼면 안 되는 몸들 */
export interface StoneWorld { readonly obstacles: Obstacle[]; bodies(): Iterable<{ x: number; y: number }> }

interface Zone { x: number; y: number; born: number; until: number }

/**
 * 3·4장 일반 몬스터가 바닥에 남기는 지면 효과 모음:
 *  - 샘물 달팽이의 미끄러운 물길(slick): 밟고 있으면 회피 거리가 소폭 짧아진다(SNAIL_TRAIL.dodgeScale).
 *  - 떠돌이 추의 중력장(gravity): 밟고 있으면 걸음이 무거워진다(DRIFTING_WEIGHT.gravity.speedScale).
 *  - 벼랑 매가 떨어뜨린 돌(stone): 잠시 길을 막는다(plateauFoes.ts의 StoneField).
 * 그래픽 하나에 모두 그려 타격마다 새 객체를 만들지 않는다.
 */
export class MobGroundZones {
  private readonly g: Phaser.GameObjects.Graphics;
  private slicks: Zone[] = [];
  private gravities: Zone[] = [];
  private readonly stones = new StoneField();
  private readonly stoneImages: Phaser.GameObjects.Image[] = [];
  private readonly stoneArt: Phaser.GameObjects.Graphics[] = [];
  private stoneImpacts?: BossEffectBursts;
  /** 그림 조각은 풀에 두고 다시 쓴다(그림이 없으면 코드 타원만 그린다). */
  private readonly decals: Record<keyof typeof MOB_GROUND_ART, Phaser.GameObjects.Image[]> = { slick: [], gravity: [] };

  constructor(private readonly scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(-46).setName('mob-ground-zones');
  }

  addSlick(x: number, y: number, now: number): void {
    if (this.slicks.length >= SNAIL_TRAIL.max) this.slicks.shift();
    this.slicks.push({ x, y, born: now, until: now + SNAIL_TRAIL.lifeMs });
  }

  addGravity(x: number, y: number, now: number): void {
    if (this.gravities.length >= DRIFTING_WEIGHT.gravity.max) this.gravities.shift();
    this.gravities.push({ x, y, born: now, until: now + DRIFTING_WEIGHT.gravity.lifeMs });
  }

  addStone(x: number, y: number, now: number): void {
    this.stones.add(x, y, now);
    // 돌이 바닥에 닿을 때마다 재생한다. 시온이 맞았는지와는 별개다.
    if (!this.stoneImpacts && registerBossEffect(this.scene, PLATEAU_IMPACT_ART)) {
      this.stoneImpacts = new BossEffectBursts(this.scene, PLATEAU_IMPACT_ART);
    }
    this.stoneImpacts?.play(ROLLER_CRASH_FRAMES, x, y + 8, y + 7, now, 340, FALLEN_STONE.rx * 3.6, 0.5, 0.88);
  }

  /** 미끄러운 물길 위라면 회피 거리 배율 반환 */
  dodgeScaleAt(x: number, y: number, now: number): number {
    for (const s of this.slicks) {
      if (now < s.until && insideMobEllipse(s.x, s.y, SNAIL_TRAIL.rx, SNAIL_TRAIL.ry, x, y)) {
        return SNAIL_TRAIL.dodgeScale;
      }
    }
    return 1;
  }

  /** 중력장 위라면 이동 속도 배율 반환 */
  speedScaleAt(x: number, y: number, now: number): number {
    for (const z of this.gravities) {
      if (now < z.until && insideMobEllipse(z.x, z.y, DRIFTING_WEIGHT.gravity.rx, DRIFTING_WEIGHT.gravity.ry, x, y)) {
        return DRIFTING_WEIGHT.gravity.speedScale;
      }
    }
    return 1;
  }

  private dirty = false;
  private hadStones = false;

  update(now: number, world: StoneWorld): void {
    this.stoneImpacts?.update(now);
    const hasStones = this.stones.stones.length > 0;
    if (hasStones) this.stones.update(now, world.obstacles, world.bodies());
    if (hasStones || this.hadStones) {
      this.hadStones = this.stones.stones.length > 0;
      this.drawStones(now);
    }
    const g = this.g;
    if (this.dirty) { g.clear(); this.dirty = false; }
    if (!this.slicks.length && !this.gravities.length) return;
    for (let i = this.slicks.length - 1; i >= 0; i--) if (now >= this.slicks[i]!.until) this.slicks.splice(i, 1);
    for (let i = this.gravities.length - 1; i >= 0; i--) if (now >= this.gravities[i]!.until) this.gravities.splice(i, 1);
    this.drawDecals('slick', this.slicks, SNAIL_TRAIL, now, 800);
    this.drawDecals('gravity', this.gravities, DRIFTING_WEIGHT.gravity, now, 700);
    if (!this.slicks.length && !this.gravities.length) return;
    const hasSlickArt = this.scene.textures.exists(MOB_GROUND_ART.slick.key);
    const hasGravityArt = this.scene.textures.exists(MOB_GROUND_ART.gravity.key);
    if (!hasSlickArt && this.slicks.length) {
      this.dirty = true;
      for (const s of this.slicks) {
        const fade = Math.min(1, (s.until - now) / 800);
        const grow = Math.min(1, (now - s.born) / 180);
        const rx = SNAIL_TRAIL.rx * (0.7 + 0.3 * grow), ry = SNAIL_TRAIL.ry * (0.7 + 0.3 * grow);
        g.fillStyle(0x4c9ab8, 0.32 * fade).fillEllipse(s.x, s.y, rx * 2, ry * 2, 20);
        g.fillStyle(0xcff6ff, 0.38 * fade).fillEllipse(s.x - rx * 0.2, s.y - ry * 0.16, rx * 0.9, ry * 0.6, 16);
        g.lineStyle(1.5, 0xe8fbff, 0.48 * fade).strokeEllipse(s.x, s.y, rx * 2, ry * 2, 20);
      }
    }
    if (this.gravities.length) {
      this.dirty = true;
      for (const z of this.gravities) {
        const fade = Math.min(1, (z.until - now) / 700);
        const grow = Math.min(1, (now - z.born) / 180);
        const rx = DRIFTING_WEIGHT.gravity.rx * (0.75 + 0.25 * grow);
        const ry = DRIFTING_WEIGHT.gravity.ry * (0.75 + 0.25 * grow);
        if (!hasGravityArt) {
          g.fillStyle(0x231d3b, 0.44 * fade).fillEllipse(z.x, z.y, rx * 2, ry * 2, 20);
          g.lineStyle(3, 0x110c1f, 0.55 * fade).strokeEllipse(z.x, z.y, rx * 2, ry * 2, 20);
          g.lineStyle(2, 0x8d9ce8, 0.72 * fade).strokeEllipse(z.x, z.y, rx * 2, ry * 2, 20);
        }
        // 안쪽으로 빨려 드는 중력 고리
        const pull = 1 - ((now - z.born) % 950) / 950;
        g.lineStyle(1.8, 0xc3ceff, 0.55 * fade * pull).strokeEllipse(z.x, z.y, rx * 2 * pull, ry * 2 * pull, 20);
      }
    }
  }

  private readonly stoneShadows: Phaser.GameObjects.Image[] = [];

  /** 돌은 사람과 앞뒤로 겹치므로 하나씩 제 깊이에 그린다 */
  private drawStones(now: number): void {
    const { stones } = this.stones;
    if (stones.length && !this.scene.textures.exists('fallen-stone-shadow')) {
      bakeTexture(this.scene.textures, 'fallen-stone-shadow', 96, 48, pen => {
        pen.fillStyle = 'rgba(32, 21, 18, 0.28)';
        pen.beginPath();
        pen.ellipse(48, 24, 46, 22, 0, 0, Math.PI * 2);
        pen.fill();
      });
    }
    stones.forEach((stone, i) => {
      const { x, y } = stone.body, left = stone.until - now;
      const drawX = x + (left < FALLEN_STONE.crumbleMs ? Math.sin(now / 18) * 2 : 0);
      const alpha = Math.min(1, left / FALLEN_STONE.crumbleMs);
      const image = this.stoneImages[i] ?? createHawkStoneArt(this.scene)?.setName('fallen-stone-art');
      if (image) {
        this.stoneImages[i] = image;
        const shadow = this.stoneShadows[i] ?? (this.stoneShadows[i] = this.scene.add.image(0, 0, 'fallen-stone-shadow')
          .setName('fallen-stone-shadow').setDisplaySize(FALLEN_STONE.rx * 2.2, FALLEN_STONE.ry * 1.5));
        shadow.setPosition(x, y + 6).setDepth(y + 5).setAlpha(alpha).setVisible(true);
        image.setPosition(drawX, y).setDepth(y + 6).setAlpha(alpha).setVisible(true);
      } else {
        const g = this.stoneArt[i] ??= this.scene.add.graphics().setName('fallen-stone');
        g.clear().setDepth(y + 6);
        g.fillStyle(0x201512, 0.28).fillEllipse(x, y + 6, FALLEN_STONE.rx * 2.2, FALLEN_STONE.ry * 1.5, 16);
        drawStone(g, drawX, y, alpha);
      }
    });
    for (let i = stones.length; i < this.stoneArt.length; i++) this.stoneArt[i]!.clear();
    for (let i = stones.length; i < this.stoneImages.length; i++) this.stoneImages[i]?.setVisible(false);
    for (let i = stones.length; i < this.stoneShadows.length; i++) this.stoneShadows[i]?.setVisible(false);
  }

  private drawDecals(kind: keyof typeof MOB_GROUND_ART, zones: readonly Zone[],
    size: { rx: number; ry: number }, now: number, fadeMs: number): void {
    const pool = this.decals[kind];
    const { key } = MOB_GROUND_ART[kind];
    if (zones.length && !this.scene.textures.exists(key)) return;
    zones.forEach((zone, i) => {
      const decal = pool[i] ?? (pool[i] = this.scene.add.image(0, 0, key)
        .setDepth(-47).setName(key).setDisplaySize(size.rx * 2, size.ry * 2));
      decal.setPosition(zone.x, zone.y).setAlpha(Math.min(1, (zone.until - now) / fadeMs) * 0.85).setVisible(true);
    });
    for (let i = zones.length; i < pool.length; i++) pool[i]!.setVisible(false);
  }

  clear(obstacles?: Obstacle[]): void {
    this.stoneImpacts?.clear();
    this.slicks = [];
    this.gravities = [];
    if (obstacles && this.stones.stones.length > 0) {
      this.stones.clear(obstacles);
      this.hadStones = true;
    }
    this.g.clear();
    for (const pool of Object.values(this.decals)) for (const decal of pool) decal.setVisible(false);
  }

  destroy(): void {
    this.stoneImpacts?.destroy();
    for (const g of this.stoneArt) g.destroy();
    for (const image of this.stoneImages) image.destroy();
    for (const shadow of this.stoneShadows) shadow.destroy();
    this.slicks = [];
    this.gravities = [];
    this.g.destroy();
    for (const pool of Object.values(this.decals)) for (const decal of pool) decal.destroy();
  }
}
