// 10장 서브 「주인 잃은 짐」의 짐 셋: 둥근 천 보따리, 납작한 가죽 가방, 얇은 나무 상자. 전용 그림이 생기기 전까지 코드로 그린다.
import type Phaser from 'phaser';
import type { Point } from '../maps';

type Drawing = (g: Phaser.GameObjects.Graphics) => void;

const DRAWINGS: readonly Drawing[] = [
  g => {
    g.fillStyle(0x6b4a55, 1).fillEllipse(0, -20, 62, 42).fillStyle(0x94697a, 1).fillEllipse(-3, -24, 52, 32);
    g.fillStyle(0x94697a, 1).fillTriangle(-16, -38, -2, -42, -22, -56).fillTriangle(16, -38, 2, -42, 22, -56).fillStyle(0x6b4a55, 1).fillCircle(0, -41, 6);
    g.fillStyle(0x2a2220, 0.5).fillEllipse(14, -14, 22, 14);
  },
  g => {
    g.fillStyle(0x4d3322, 1).fillRoundedRect(-36, -38, 72, 38, 7).fillStyle(0x7d5534, 1).fillRoundedRect(-36, -40, 72, 30, 7);
    g.fillStyle(0x5f3f27, 1).fillRoundedRect(-36, -40, 72, 14, 6).fillStyle(0xd0ab64, 1).fillRect(-5, -32, 10, 10);
    g.lineStyle(5, 0x4d3322, 1).beginPath().arc(0, -40, 15, Math.PI, 0).strokePath();
  },
  g => {
    g.fillStyle(0x6d5130, 1).fillRect(-42, -26, 84, 26).fillStyle(0xb08a55, 1).fillRect(-42, -34, 84, 16);
    g.lineStyle(2, 0x6d5130, 1).lineBetween(-42, -18, 42, -18).strokeRect(-42, -34, 84, 34);
    g.fillStyle(0x3f6fae, 1).fillCircle(22, -26, 5).fillStyle(0x2a2220, 0.55).fillTriangle(-42, 0, -42, -20, -24, 0);
  },
];

export function drawBag(scene: Phaser.Scene, index: number, at: Point): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setPosition(at.x, at.y).setDepth(at.y).setName(`luggage-${index + 1}`);
  g.fillStyle(0x1c1a16, 0.3).fillEllipse(0, 0, 84, 18);
  DRAWINGS[index]!(g);
  return g;
}
