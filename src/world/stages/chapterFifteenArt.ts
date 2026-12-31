import type Phaser from 'phaser';
import coveredLanternUrl from '../../assets/chapter15/village/lantern-covered.webp?url';
import footprintsUrl from '../../assets/chapter15/village/cellar-footprints.webp?url';
import coverUrl from '../../assets/chapter15/village/mirror-cover.webp?url';
import crackUrl from '../../assets/chapter15/cellar/ceiling-crack.webp?url';
import supperPotUrl from '../../assets/chapter15/village/supper-pot.webp?url';
import orderUrl from '../../assets/chapter15/documents/stamped-order.webp?url';
import { GRABEN_ILLUSTRATIONS } from '../grabenDetailArt';
import { loadStageImage } from './frostRidge';

export const STAMPED_ORDER = { key: 'chapter15-stamped-order', url: orderUrl };
export const SIGNED_RULES = { key: 'chapter15-signed-rules' };
export const COVERED_LANTERN = 'sunlit-covered-lantern';
export const CELLAR_FOOTPRINTS = 'sunlit-cellar-footprints';
export const MIRROR_COVER = 'sunlit-mirror-cover';
export const CEILING_CRACK = 'sunlit-cellar-ceiling-crack';
export const SUPPER_POT = 'sunlit-supper-pot';

export function preloadRescueClues(scene: Phaser.Scene): void {
  loadStageImage(scene, COVERED_LANTERN, coveredLanternUrl);
  loadStageImage(scene, CELLAR_FOOTPRINTS, footprintsUrl);
  loadStageImage(scene, MIRROR_COVER, coverUrl);
  loadStageImage(scene, SUPPER_POT, supperPotUrl);
}

export function preloadCeilingCrack(scene: Phaser.Scene): void {
  loadStageImage(scene, CEILING_CRACK, crackUrl);
}

/** 기존 판의 빈칸에 넷째 규칙과 세 사람의 서명을 같은 종이 위에 얹는다. */
export function registerSignedRules(scene: Phaser.Scene): void {
  if (scene.textures.exists(SIGNED_RULES.key)) return;
  const key = GRABEN_ILLUSTRATIONS['graben-rules'].key;
  if (!scene.textures.exists(key)) return;
  const source = scene.textures.get(key).getSourceImage();
  if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) return;
  const texture = scene.textures.createCanvas(SIGNED_RULES.key, source.width, source.height);
  if (!texture) return;
  const ink = texture.context;
  ink.drawImage(source, 0, 0);
  ink.scale(source.width / 643, source.height / 479);
  ink.fillStyle = '#563424';
  ink.font = '16px "Noto Serif KR", "Noto Sans KR", serif';
  ink.fillText('넷 · 불이 꺼진 마을에는 먼저 간다.', 73, 304, 232);
  ink.fillText('명령은 나중에 받는다.', 96, 328, 210);
  ink.font = 'italic 15px "Noto Serif KR", "Noto Sans KR", serif';
  ink.fillText('카이렌  ·  이리스  ·  시온', 92, 369, 214);
  texture.refresh();
}
