import { STYLE_COMBAT } from '../../../config.ts';
import { combatCameraOffset, smoothCameraOffset, watchOffset } from '../../../combat/attackFeel.ts';

interface Spot {
  x: number;
  y: number;
}

/** 멈춘 때(대화·연출·이동·쓰러짐)와 싸우는 때에 카메라가 자리를 찾아가는 빠르기 */
const SETTLE_SPEED = 8;
const FOLLOW_SPEED = 6.5;

/**
 * 싸움 카메라의 치우침: 공격한 쪽으로 살짝 앞서 가고, 보스와 맞설 때는 둘 사이를 잡는다.
 * 얼마나 치우칠지만 계산한다(Phaser를 모른다). 카메라에 옮기는 일은 장면이 한다.
 */
export class CombatCamera {
  private offset: Spot = { x: 0, y: 0 };
  private leadDir: Spot = { x: 0, y: 0 };
  private leadAt = -Infinity;

  /** 공격을 시작했다: 그쪽으로 잠깐 앞서 간다 */
  lead(direction: Spot, now: number): void {
    this.leadDir = { x: direction.x, y: direction.y };
    this.leadAt = now;
  }

  /** 싸우는 동안의 치우침. boss는 맞서고 있는 보스, watch는 높은 데서 노려보는 보스의 머리 */
  follow(now: number, dtSec: number, hero: Spot, boss: Spot | undefined, watch?: Spot): Readonly<Spot> {
    const age = now - this.leadAt;
    const ratio = age >= 0 && age < STYLE_COMBAT.cameraLeadDecayMs ? 1 - age / STYLE_COMBAT.cameraLeadDecayMs : 0;
    const target = watch ? watchOffset(hero, watch) : combatCameraOffset(hero, ratio > 0 ? this.leadDir : undefined, ratio, boss);
    this.offset = smoothCameraOffset(this.offset, target, dtSec, FOLLOW_SPEED);
    return this.offset;
  }

  /** 싸움이 멈춘 동안: 서서히 가운데로 돌아온다 */
  settle(dtSec: number): Readonly<Spot> {
    this.offset = smoothCameraOffset(this.offset, { x: 0, y: 0 }, dtSec, SETTLE_SPEED);
    return this.offset;
  }

  /** 쓰러짐: 곧바로 가운데로 */
  reset(): void {
    this.offset = { x: 0, y: 0 };
    this.leadAt = -Infinity;
  }
}
