import type Phaser from 'phaser';
import url from '../assets/effects/monster-ground/early-strikes.webp?url';
import { VERTICAL_SPEED_RATIO } from '../config';
import type { MonsterKind } from './monsterTypes';

const KEY = 'early-monster-strikes';
const FRAME = { width: 256, height: 160, count: 3 } as const;
const LOOK = {
  'corrosion-tracker': { first: 0, name: 'tracker-claw', lift: 0.4, reach: 0.58, width: 1.18 },
  'iron-scale-lizard': { first: 3, name: 'lizard-ram', lift: 0.14, reach: 0.65, width: 1.38 },
} as const;
type StrikeLook = (typeof LOOK)[keyof typeof LOOK];
type Point = Readonly<{ x: number; y: number }>;

export function preloadEarlyMonsterStrikes(scene: Phaser.Scene, kinds: ReadonlySet<MonsterKind>): void {
  if ((kinds.has('corrosion-tracker') || kinds.has('iron-scale-lizard')) && !scene.textures.exists(KEY)) {
    scene.load.spritesheet(KEY, url, { frameWidth: FRAME.width, frameHeight: FRAME.height });
  }
}

/** 공격 판정에는 관여하지 않는다. 기존 타격 구간에 발톱이나 앞발의 움직임을 얹는다. */
export class EarlyMonsterStrike {
  static create(scene: Phaser.Scene, kind: MonsterKind): EarlyMonsterStrike | undefined {
    if (kind !== 'corrosion-tracker' && kind !== 'iron-scale-lizard') return undefined;
    if (!scene.textures.exists(KEY)) return undefined;
    const look = LOOK[kind];
    const image = scene.add.image(0, 0, KEY, look.first).setName(look.name).setVisible(false);
    return new EarlyMonsterStrike(image, look);
  }

  private constructor(private readonly image: Phaser.GameObjects.Image, private readonly look: StrikeLook) {}

  draw(at: Point, aim: Point, height: number, progress: number): void {
    const { image, look } = this;
    const dy = aim.y * VERTICAL_SPEED_RATIO;
    const offset = height * look.reach * (0.76 + Math.min(1, progress * 2) * 0.24);
    image.setPosition(at.x + aim.x * offset, at.y - height * look.lift + dy * offset)
      .setDepth(Math.round(at.y) + 2).setRotation(Math.atan2(dy, aim.x))
      .setFrame(look.first + Math.min(FRAME.count - 1, Math.floor(progress * FRAME.count)))
      .setScale(height * look.width / FRAME.width).setAlpha(1 - progress ** 1.7).setVisible(true);
  }

  hide(): void { if (this.image.visible) this.image.setVisible(false); }
  destroy(): void { this.image.destroy(); }
}
