import type Phaser from 'phaser';

/**
 * 코드로 그린 그림을 한 번만 GPU에 올린다. `textures.createCanvas`는 빈 캔버스를 먼저 올리고 `refresh`에서 또 올리므로,
 * 큰 그림은 다 그린 뒤에 넘긴다. 이미 있는 그림은 그대로 쓴다.
 */
export function bakeTexture(textures: Phaser.Textures.TextureManager, key: string, width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void): Phaser.Textures.Texture {
  if (textures.exists(key)) return textures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (pen) paint(pen);
  return textures.addCanvas(key, canvas) ?? textures.get(key);
}
