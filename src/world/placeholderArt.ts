import Phaser from 'phaser';

/** 캐릭터·몬스터 공통 발밑 그림자 텍스처. 모든 적과 NPC는 전용 원화 시트를 쓴다. */

function radialTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  stops: Array<[number, string]>,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  // 타원형 그라데이션을 위해 세로 비율만큼 캔버스를 눌러서 그린다.
  ctx.save();
  ctx.scale(1, height / width);
  const r = width / 2;
  const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, width);
  ctx.restore();
  texture.refresh();
}

/** 텍스처는 게임 전체에 남으므로, 씬을 재시작해도 이미 있는 것은 다시 만들지 않는다. */
export function createPlaceholderArt(scene: Phaser.Scene): void {
  radialTexture(scene, 'shadow', 128, 40, [
    [0, 'rgba(0,0,0,0.9)'],
    [0.6, 'rgba(0,0,0,0.55)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
}
