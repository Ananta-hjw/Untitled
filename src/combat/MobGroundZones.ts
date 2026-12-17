import Phaser from 'phaser';
import { DRIFTING_WEIGHT, SNAIL_TRAIL, insideMobEllipse } from './mobPatterns';

interface Zone { x: number; y: number; born: number; until: number }

/**
 * 3·4장 일반 몬스터가 바닥에 남기는 지면 효과 모음:
 *  - 샘물 달팽이의 미끄러운 물길(slick): 밟고 있으면 회피 거리가 소폭 짧아진다(SNAIL_TRAIL.dodgeScale).
 *  - 떠돌이 추의 중력장(gravity): 밟고 있으면 걸음이 무거워진다(DRIFTING_WEIGHT.gravity.speedScale).
 * 그래픽 하나에 모두 그려 타격마다 새 객체를 만들지 않는다.
 */
export class MobGroundZones {
  private readonly g: Phaser.GameObjects.Graphics;
  private slicks: Zone[] = [];
  private gravities: Zone[] = [];

  constructor(scene: Phaser.Scene) {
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

  update(now: number): void {
    const g = this.g;
    g.clear();
    if (!this.slicks.length && !this.gravities.length) return;
    this.slicks = this.slicks.filter(s => now < s.until);
    this.gravities = this.gravities.filter(z => now < z.until);

    for (const s of this.slicks) {
      const fade = Math.min(1, (s.until - now) / 800);
      const grow = Math.min(1, (now - s.born) / 180);
      const rx = SNAIL_TRAIL.rx * (0.7 + 0.3 * grow), ry = SNAIL_TRAIL.ry * (0.7 + 0.3 * grow);
      g.fillStyle(0x4c9ab8, 0.32 * fade).fillEllipse(s.x, s.y, rx * 2, ry * 2);
      g.fillStyle(0xcff6ff, 0.38 * fade).fillEllipse(s.x - rx * 0.2, s.y - ry * 0.16, rx * 0.9, ry * 0.6);
      g.lineStyle(1.5, 0xe8fbff, 0.48 * fade).strokeEllipse(s.x, s.y, rx * 2, ry * 2);
    }

    for (const z of this.gravities) {
      const fade = Math.min(1, (z.until - now) / 700);
      const grow = Math.min(1, (now - z.born) / 180);
      const rx = DRIFTING_WEIGHT.gravity.rx * (0.75 + 0.25 * grow);
      const ry = DRIFTING_WEIGHT.gravity.ry * (0.75 + 0.25 * grow);
      g.fillStyle(0x231d3b, 0.44 * fade).fillEllipse(z.x, z.y, rx * 2, ry * 2);
      g.lineStyle(3, 0x110c1f, 0.55 * fade).strokeEllipse(z.x, z.y, rx * 2, ry * 2);
      g.lineStyle(2, 0x8d9ce8, 0.72 * fade).strokeEllipse(z.x, z.y, rx * 2, ry * 2);
      // 안쪽으로 빨려 드는 중력 고리
      const pull = 1 - ((now - z.born) % 950) / 950;
      g.lineStyle(1.8, 0xc3ceff, 0.55 * fade * pull).strokeEllipse(z.x, z.y, rx * 2 * pull, ry * 2 * pull);
    }
  }

  clear(): void {
    this.slicks = [];
    this.gravities = [];
    this.g.clear();
  }

  destroy(): void {
    this.slicks = [];
    this.gravities = [];
    this.g.destroy();
  }
}
