// 9·10장 「하얀 수레」의 길에서 여러 맵이 함께 쓰는 그림: 하얀 순례 수레, 페른의 수레, 리네아가 앉는 이불 꾸러미.
import type Phaser from 'phaser';
import fernCartUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import wagonUrl from '../../assets/maps/lily-pilgrim-road/objects/pilgrim-cart.webp?url';
import lineaSeatUrl from '../../assets/maps/pilgrim-gorge/props/linea-seat.png?url';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { loadStageImage } from './frostRidge';

export const WAGON = 'white-spring-pilgrim-cart';
const FERN_CART_ART = 'fern-cart-repaired';
const SEAT_ART = 'linea-travel-seat';
export const WAGON_WIDTH = 260;
const SEAT_WIDTH = 96;

export const preloadSeat = (scene: Phaser.Scene): void => loadStageImage(scene, SEAT_ART, lineaSeatUrl);
export const preloadWagon = (scene: Phaser.Scene): void => {
  loadStageImage(scene, WAGON, wagonUrl);
  preloadSeat(scene);
};
export const preloadFernCart = (scene: Phaser.Scene): void => {
  loadStageImage(scene, FERN_CART_ART, fernCartUrl);
  preloadSeat(scene);
};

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
export function placeSeat(scene: Phaser.Scene, at: Point): Phaser.GameObjects.Container {
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x1c1a16, 0.28).fillEllipse(0, 2, 102, 22);
  const children: Phaser.GameObjects.GameObject[] = [shadow];
  if (scene.textures.exists(SEAT_ART)) {
    const image = scene.add.image(0, 5, SEAT_ART).setOrigin(0.5, 1);
    image.setScale(SEAT_WIDTH / image.width);
    children.push(image);
  }
  return scene.add.container(at.x, at.y, children).setDepth(at.y - 1).setName('linea-seat');
}
