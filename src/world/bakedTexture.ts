import type Phaser from 'phaser';

/**
 * 다 그린 캔버스를 그림으로 올린다. Phaser의 `addCanvas`는 나중에 고쳐 그릴 때를 위해 화소를 통째로 되읽어 두는데(getImageData),
 * 큰 그림에서는 그것만으로 화면이 멈칫한다. 다시 고치지 않을 그림은 보통 그림으로 올리면 된다.
 */
export function uploadCanvas(textures: Phaser.Textures.TextureManager, key: string, canvas: HTMLCanvasElement): Phaser.Textures.Texture {
  // 타입에는 <img>만 적혀 있지만 Phaser의 TextureSource는 캔버스도 받는다.
  return textures.addImage(key, canvas as unknown as HTMLImageElement) ?? textures.get(key);
}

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
  return uploadCanvas(textures, key, canvas);
}
