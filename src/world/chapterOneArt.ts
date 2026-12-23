import type Phaser from 'phaser';
import type { StorySpotArt } from './interactables';
import { iconKey } from '../ui/icons';
import wildflowerUrl from '../assets/maps/chapter1-gathering/wildflower.webp?url';
import tabletUrl from '../assets/maps/chapter1-gathering/ancient-tablet.webp?url';
import herbUrl from '../assets/maps/chapter1-gathering/silver-herb.webp?url';

import spearUrl from '../assets/maps/chapter1-gathering/broken-spear.webp?url';
import dragMarksUrl from '../assets/maps/chapter1-gathering/drag-marks.webp?url';
import clawMarksUrl from '../assets/maps/chapter1-gathering/claw-marks.webp?url';
import twigsUrl from '../assets/maps/chapter1-gathering/willow-twigs.webp?url';
import dryFrameUrl from '../assets/maps/chapter1-gathering/lantern-frame-dry.webp?url';
import wetFrameUrl from '../assets/maps/chapter1-gathering/lantern-frame-wet.webp?url';

export const LANTERN_FRAME_ART = { dry: 'gathering-lantern-frame-dry', wet: 'gathering-lantern-frame-wet' } as const;

const wildflower = { key: 'gathering-wildflower', width: 44, dy: 5 };
const tablet = { key: 'gathering-ancient-tablet', width: 54, flat: true };
const twigs = { key: 'gathering-willow-twigs', width: 150, flat: true };
const spear = { key: 'forest-broken-spear', width: 150, flat: true };
const dragMarks = { key: 'forest-drag-marks', width: 260, flat: true };
// 참나무 줄기 앞면 (줄기 밑동은 살펴보는 자리보다 위쪽)
const clawMarks = { key: 'forest-claw-marks', width: 74, dy: -48 };
const silverHerb = { key: 'gathering-silver-herb', width: 43, dy: 6 };

export const CHAPTER_ONE_SPOT_ART: Record<string, readonly StorySpotArt[]> = {
  'story-wildflower': [wildflower],
  'story-ancient-tablet': [tablet],
  'story-silver-herb-1': [silverHerb],
  'story-silver-herb-2': [silverHerb],
  'story-silver-herb-3': [silverHerb],
  'story-lantern-twigs': [twigs],
  'story-lantern-bundle': [{ key: LANTERN_FRAME_ART.dry, width: 82, dy: 10 }],
  'story-lantern-dropped': [{ ...twigs, width: 124 }],
  'story-broken-spear': [spear],
  'story-drag-marks': [dragMarks],
  'story-forest-voice': [clawMarks],
  'story-stream-pebble': [{ key: iconKey('items', 'sia-pebble'), width: 33, flat: true }],
};

function preloadArt(scene: Phaser.Scene, sources: readonly (readonly [string, string])[]): void {
  for (const [key, url] of sources) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

export function preloadChapterOneSpotArt(scene: Phaser.Scene): void {
  preloadArt(scene, [[wildflower.key, wildflowerUrl], [tablet.key, tabletUrl], [silverHerb.key, herbUrl]]);
}

export function preloadForestTraces(scene: Phaser.Scene, field: boolean): void {
  preloadArt(scene, field ? [[spear.key, spearUrl]] : [[dragMarks.key, dragMarksUrl], [clawMarks.key, clawMarksUrl]]);
}

export function preloadLanternMaterials(scene: Phaser.Scene): void {
  preloadArt(scene, [[twigs.key, twigsUrl], [LANTERN_FRAME_ART.dry, dryFrameUrl], [LANTERN_FRAME_ART.wet, wetFrameUrl]]);
}

/** 한 번만 그리는 캔버스 그림. 같은 이름의 텍스처가 있으면 그것을 쓴다. */
export function drawOnce(scene: Phaser.Scene, key: string, width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height)!;
  texture.context.lineCap = 'round';
  texture.context.lineJoin = 'round';
  draw(texture.context);
  texture.refresh();
}
