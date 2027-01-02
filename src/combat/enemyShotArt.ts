import type Phaser from 'phaser';
import { bakeTexture } from '../world/bakedTexture';

export const MOB_SHOT_SHADOW_KEY = 'mob-shot-shadow';
export const MOB_SHOT_HALO_KEY = 'mob-shot-halo';

export function ensureMobShotArt(scene: Phaser.Scene): void {
  bakeTexture(scene.textures, MOB_SHOT_SHADOW_KEY, 40, 16, pen => {
    const g = pen.createRadialGradient(20, 8, 2, 20, 8, 18);
    g.addColorStop(0, 'rgba(6, 10, 18, 0.56)');
    g.addColorStop(0.65, 'rgba(6, 10, 18, 0.28)');
    g.addColorStop(1, 'rgba(6, 10, 18, 0)');
    pen.fillStyle = g;
    pen.beginPath();
    pen.ellipse(20, 8, 18, 7, 0, 0, Math.PI * 2);
    pen.fill();
  });
  bakeTexture(scene.textures, MOB_SHOT_HALO_KEY, 68, 30, pen => {
    // 어두운 먹선 테두리 + 밝은 청백 꼬리 광채로 어떤 배경 위에서도 고속 투사체 실루엣이 또렷하게 분리된다.
    pen.fillStyle = 'rgba(8, 20, 32, 0.58)';
    pen.beginPath();
    pen.ellipse(44, 15, 22, 13, 0, 0, Math.PI * 2);
    pen.fill();
    const tail = pen.createLinearGradient(2, 15, 62, 15);
    tail.addColorStop(0, 'rgba(130, 232, 255, 0)');
    tail.addColorStop(0.55, 'rgba(130, 232, 255, 0.45)');
    tail.addColorStop(1, 'rgba(238, 252, 255, 0.92)');
    pen.fillStyle = tail;
    pen.beginPath();
    pen.moveTo(4, 15);
    pen.quadraticCurveTo(38, 5, 64, 15);
    pen.quadraticCurveTo(38, 25, 4, 15);
    pen.closePath();
    pen.fill();
  });
}
