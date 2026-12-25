// 9장 「하얀 수레」의 길에서 여러 맵이 함께 쓰는 그림: 하얀 순례 수레, 페른의 수레, 리네아가 앉는 짐 꾸러미.
import type Phaser from 'phaser';
import fernCartUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import wagonUrl from '../../assets/maps/lily-pilgrim-road/objects/pilgrim-cart.webp?url';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { loadStageImage } from './frostRidge';

export const WAGON = 'white-spring-pilgrim-cart';
const FERN_CART_ART = 'fern-cart-repaired';
export const WAGON_WIDTH = 260;

export const preloadWagon = (scene: Phaser.Scene): void => loadStageImage(scene, WAGON, wagonUrl);
export const preloadFernCart = (scene: Phaser.Scene): void => loadStageImage(scene, FERN_CART_ART, fernCartUrl);

/** 수레 바퀴가 딛는 자리 */
export const wagonFootprint = (at: Point): Obstacle => ({ x: at.x, y: at.y - 28, rx: 104, ry: 34 });

export function placeWagon(scene: Phaser.Scene, at: Point, name: string): Phaser.GameObjects.Image {
  const image = scene.add.image(at.x, at.y, WAGON).setOrigin(0.5, 1).setDepth(at.y).setName(name);
  return image.setScale(WAGON_WIDTH / image.width);
}

export function placeFernCart(scene: Phaser.Scene, at: Point, width: number): Phaser.GameObjects.Image {
  const image = scene.add.image(at.x, at.y, FERN_CART_ART).setOrigin(0.5, 1).setDepth(at.y).setName('fern-cart-trip');
  return image.setScale(width / image.width);
}
export const fernCartFootprint = (at: Point): Obstacle => ({ x: at.x, y: at.y - 28, rx: 92, ry: 30, shape: 'rect' });

/** 리네아가 걸터앉는 이불 꾸러미. 앉은 그림은 발 자리에서 조금 떠 있으므로 그 밑을 받친다. */
export function placeSeat(scene: Phaser.Scene, at: Point): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setPosition(at.x, at.y).setDepth(at.y - 1).setName('linea-seat');
  g.fillStyle(0x1c1a16, 0.3).fillEllipse(0, 2, 104, 24);
  g.fillStyle(0x8a5a3c, 1).fillRoundedRect(-43, -34, 86, 34, 9);
  g.fillStyle(0xb98a5e, 1).fillRoundedRect(-43, -40, 86, 24, 11);
  g.lineStyle(3, 0x5f3d28, 0.9).lineBetween(-20, -39, -20, -1).lineBetween(20, -39, 20, -1);
  return g;
}
