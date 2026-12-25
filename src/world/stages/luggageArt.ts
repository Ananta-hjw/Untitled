// 10장 서브 「주인 잃은 짐」의 짐 셋: 둥근 천 보따리, 납작한 가죽 가방, 얇은 나무 상자 전용 원화.
import type Phaser from 'phaser';
import bundleUrl from '../../assets/maps/pilgrim-gorge/props/luggage-bundle.png?url';
import caseUrl from '../../assets/maps/pilgrim-gorge/props/luggage-case.png?url';
import boxUrl from '../../assets/maps/pilgrim-gorge/props/luggage-box.png?url';
import type { Point } from '../maps';
import { loadStageImage } from './frostRidge';

const LUGGAGE_ART = [
  { key: 'gorge-luggage-bundle', url: bundleUrl, width: 74, shadowW: 78 },
  { key: 'gorge-luggage-case', url: caseUrl, width: 76, shadowW: 78 },
  { key: 'gorge-luggage-box', url: boxUrl, width: 86, shadowW: 88 },
] as const;

export function preloadLuggageArt(scene: Phaser.Scene): void {
  for (const { key, url } of LUGGAGE_ART) loadStageImage(scene, key, url);
}

export function drawBag(scene: Phaser.Scene, index: number, at: Point): Phaser.GameObjects.Container {
  const spec = LUGGAGE_ART[index]!;
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x1c1a16, 0.28).fillEllipse(0, 0, spec.shadowW, 18);
  const children: Phaser.GameObjects.GameObject[] = [shadow];
  if (scene.textures.exists(spec.key)) {
    const image = scene.add.image(0, 3, spec.key).setOrigin(0.5, 1);
    image.setScale(spec.width / image.width);
    children.push(image);
  }
  return scene.add.container(at.x, at.y, children).setDepth(at.y).setName(`luggage-${index + 1}`);
}
