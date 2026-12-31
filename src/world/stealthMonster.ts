import type Phaser from 'phaser';
import { MonsterSprite } from '../combat/MonsterSprite';
import { MONSTERS, type MonsterKind } from '../combat/monsterTypes';
import type { StealthBody } from './StealthStage';

/** 걸음 1px에 걷는 그림이 나아가는 시간(ms): 발이 미끄러져 보이지 않게 거리로 넘긴다 */
const MS_PER_PX = 6.6;

/** 숨어들기에서 걷고 돌아보는 마물 한 마리 (싸우지 않는 그림) */
export class StealthMonster implements StealthBody {
  readonly def: { readonly height: number };
  private readonly sprite: MonsterSprite;
  private walking = false;

  constructor(scene: Phaser.Scene, private readonly kind: MonsterKind, at: { readonly x: number; readonly y: number }) {
    this.def = { height: MONSTERS[kind].height };
    this.sprite = scene.add.existing(new MonsterSprite(scene, kind)).setPosition(at.x, at.y).setDepth(at.y);
  }

  strideTo(x: number, y: number): void {
    const dx = x - this.sprite.x, dy = y - this.sprite.y, distance = Math.hypot(dx, dy);
    if (distance < 0.1) return this.stand();
    if (!this.walking) this.sprite.play(`${this.kind}-walk`);
    this.walking = true;
    this.sprite.setPosition(x, y).setDepth(y);
    this.sprite.setMovement(dx, dy);
    this.sprite.advance(distance * MS_PER_PX);
  }

  faceTowards(x: number, y: number): void {
    this.stand();
    this.sprite.setMovement(x - this.sprite.x, y - this.sprite.y);
  }

  setAlpha(alpha: number): void { this.sprite.setAlpha(alpha); }
  destroy(): void { this.sprite.destroy(); }

  private stand(): void {
    if (this.walking) this.sprite.play(`${this.kind}-idle`);
    this.walking = false;
  }
}
