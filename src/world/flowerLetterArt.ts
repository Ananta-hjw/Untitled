import type Phaser from 'phaser';
import type { FlowerLettersIllustration } from '../story/dialogues';
import type { MapId } from './maps';
import thanks from '../assets/chapter5/flower-letters/thank-you-letters.webp?url';
import paper from '../assets/chapter5/flower-letters/writing-paper.webp?url';
import replies from '../assets/chapter5/flower-letters/replies.webp?url';
import keepsake from '../assets/chapter5/flower-letters/flower-mark-letter.webp?url';

export const FLOWER_LETTER_ART: Record<FlowerLettersIllustration, { key: string; url: string }> = {
  'flower-thank-you-letters': { key: 'quest-flower-thank-you-letters', url: thanks },
  'flower-writing-paper': { key: 'quest-flower-writing-paper', url: paper },
  'flower-replies': { key: 'quest-flower-replies', url: replies },
  'flower-mark-letter': { key: 'quest-flower-mark-letter', url: keepsake },
};

export function preloadFlowerLetterArt(scene: Phaser.Scene, map: MapId): void {
  if (map !== 'white-spring-town' && map !== 'white-spring-hospice') return;
  for (const [id, { key, url }] of Object.entries(FLOWER_LETTER_ART)) {
    if (id === 'flower-writing-paper' && map !== 'white-spring-hospice') continue;
    if (id === 'flower-mark-letter' && map !== 'white-spring-town') continue;
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}
