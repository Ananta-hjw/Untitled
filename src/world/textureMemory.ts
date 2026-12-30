import type Phaser from 'phaser';
import { TextureKeeper } from '../core/textureKeeper';

/** 장면이 다시 시작해도 이어지도록 게임의 텍스처 관리자마다 하나씩 둔다. */
const keepers = new WeakMap<Phaser.Textures.TextureManager, TextureKeeper>();

/** Phaser.WEBGL (이 파일은 Phaser를 타입으로만 쓴다) */
const WEBGL = 2;

/** 파일에서 읽은 그림인지. 코드로 그린 캔버스·글자와 Phaser 기본 그림(`__`)은 건드리지 않는다. */
function isLoadedImage(textures: Phaser.Textures.TextureManager, key: string): boolean {
  return !key.startsWith('__') && textures.get(key).getSourceImage() instanceof HTMLImageElement;
}

/**
 * 맵의 그림을 불러오면서, 지금 맵과 바로 앞 맵이 쓰지 않는 그림을 GPU 메모리에서 지운다.
 * 그러지 않으면 지나온 맵의 그림이 계속 쌓여 저사양 휴대폰이 멈춘다.
 *
 * `preload` 동안 있는지 물어본 그림(`textures.exists`)이 이 맵이 쓰는 그림이다. 불러오는 코드는 모두 먼저 이것을 묻고,
 * Phaser의 로더도 겹치는 키를 이것으로 거른다. 앞 장면의 객체는 이미 사라진 뒤라 지워도 안전하다.
 * `retired`가 참인 그림은 이야기가 지나가 다시 나오지 않는 것이다(story/retiredArt.ts). 이미 있다고 답해 부르지 않게 하고,
 * 이 맵이 쓰는 것으로 적지도 않아 남아 있던 것까지 지워지게 한다.
 */
export function preloadKeepingMemory(
  scene: Phaser.Scene, map: string, preload: () => void, retired: (key: string) => boolean = () => false,
): void {
  const { textures } = scene;
  let keeper = keepers.get(textures);
  if (!keeper) keepers.set(textures, keeper = new TextureKeeper());
  keeper.enter(map);
  const asked = keeper;
  const exists = textures.exists;
  textures.exists = key => {
    if (retired(key)) return true;
    asked.need(key);
    return exists.call(textures, key);
  };
  try {
    preload();
  } finally {
    textures.exists = exists;
  }
  for (const key of keeper.stale(textures.getTextureKeys().filter(key => isLoadedImage(textures, key)))) textures.remove(key);
}

/**
 * 원본은 남긴 채 GPU에서만 내린다. 갑옷을 칠해 더는 그리지 않는 시온의 원화처럼, 있는 줄 알아야 하지만 지금은 안 그리는 그림에 쓴다.
 * 다시 그리려면 먼저 wakeTexture를 부른다.
 */
export function restTexture(textures: Phaser.Textures.TextureManager, key: string): void {
  if (!isLoadedImage(textures, key)) return;
  for (const source of textures.get(key).source) {
    if (!source.glTexture) continue;
    (textures.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).deleteTexture(source.glTexture);
    (source as { glTexture: unknown }).glTexture = null;
  }
}

/** 내려 둔 그림을 다시 올린다. 올라 있으면 아무 일도 하지 않는다. */
export function wakeTexture(textures: Phaser.Textures.TextureManager, key: string): void {
  if (textures.game.renderer.type !== WEBGL) return;
  for (const source of textures.get(key).source) if (!source.glTexture) source.init(textures.game);
}
