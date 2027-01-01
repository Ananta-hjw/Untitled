import type Phaser from 'phaser';
import { SPARROW_ART } from '../stages/chapterSixteenArt';

export interface MapFrame { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** 탁자에 편 낡은 두루마리 지도 */
export const traceMapImage = (scene: Phaser.Scene, { x, y, w, h }: MapFrame): Phaser.GameObjects.Image =>
  scene.add.image(x, y, SPARROW_ART.traceMap.key).setOrigin(0).setDisplaySize(w, h);

/** 위에서 본 거리 그림: 네모난 원화의 가운데 띠만 틀에 맞춰 보인다 */
export function streetMapImage(scene: Phaser.Scene, { x, y, w, h }: MapFrame): Phaser.GameObjects.Image {
  const image = scene.add.image(x + w / 2, y + h / 2, SPARROW_ART.deliveryMap.key).setDisplaySize(w, w);
  const band = image.width * h / w;
  return image.setCrop(0, (image.height - band) / 2, image.width, band);
}
