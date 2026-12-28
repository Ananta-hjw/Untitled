import type Phaser from 'phaser';

/** 적이 쏜 것 하나 (게임 시계로 난다). 움직이고 맞히는 것은 Enemy.updateProjectile이 맡는다. */
export interface EnemyShot {
  image: Phaser.GameObjects.Image;
  /** 바닥 그림자(2.5D 시점에서 투사체의 Y 라인과 패링 거리 판독을 돕는다) */
  shadow?: Phaser.GameObjects.Image;
  /** 배경과 분리되는 고대비 외곽/꼬리 광채 */
  halo?: Phaser.GameObjects.Image;
  /** 도착 직전 패링 안광을 이미 띄웠는지 */
  glintFired?: boolean;
  /** 바닥 자리 (그림은 yOffset만큼 위) */
  x: number;
  y: number;
  dx: number;
  dy: number;
  expires: number;
  speed: number;
  radiusX: number;
  radiusY: number;
  damageScale?: number;
  yOffset: number;
  /** 날아가는 동안 그림을 넘긴다 */
  animate?(time: number): void;
  /** (x, y)에 부딪히거나 스러지며 흩어진다 */
  splash?(x: number, y: number, time: number): void;
}
