import type Phaser from 'phaser';
import type { StorySpotArt } from './interactables';
import { iconKey } from '../ui/icons';
import wildflowerUrl from '../assets/maps/chapter1-gathering/wildflower.webp?url';
import tabletUrl from '../assets/maps/chapter1-gathering/ancient-tablet.webp?url';
import herbUrl from '../assets/maps/chapter1-gathering/silver-herb.webp?url';

const wildflower = { key: 'gathering-wildflower', width: 44, dy: 5 };
const tablet = { key: 'gathering-ancient-tablet', width: 54, flat: true };
const silverHerb = { key: 'gathering-silver-herb', width: 43, dy: 6 };

export const CHAPTER_ONE_SPOT_ART: Record<string, readonly StorySpotArt[]> = {
  'story-wildflower': [wildflower],
  'story-ancient-tablet': [tablet],
  'story-silver-herb-1': [silverHerb],
  'story-silver-herb-2': [silverHerb],
  'story-silver-herb-3': [silverHerb],
  'story-stream-pebble': [{ key: iconKey('items', 'sia-pebble'), width: 33, flat: true }],
};

export function preloadChapterOneSpotArt(scene: Phaser.Scene): void {
  for (const [key, url] of [[wildflower.key, wildflowerUrl], [tablet.key, tabletUrl], [silverHerb.key, herbUrl]]) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}
