import type Phaser from 'phaser';
import type { WillowQuestIllustration } from '../story/dialogues';
import type { StorySpotArt } from './interactables';
import lineaLetter from '../assets/maps/willow-village/quest-art/linea-letter-willow.webp?url';
import eilaNote from '../assets/maps/willow-village/quest-art/eila-note.webp?url';
import fernNote from '../assets/maps/willow-village/quest-art/fern-note.webp?url';
import renMapRolled from '../assets/maps/willow-village/quest-art/ren-road-map-rolled.webp?url';
import renMapOpen from '../assets/maps/willow-village/quest-art/ren-road-map-open.webp?url';

import dispatchBox from '../assets/chapter4/main2/items/dispatch-box.webp?url';

export const WILLOW_QUEST_ART: Record<WillowQuestIllustration, { key: string; url: string }> = {
  'dispatch-box': { key: 'chapter-four-dispatch-box', url: dispatchBox },
  'linea-letter-willow': { key: 'icon:items/linea-letter-willow', url: lineaLetter },
  'eila-note': { key: 'willow-eila-note', url: eilaNote },
  'fern-note': { key: 'willow-fern-note', url: fernNote },
  'ren-road-map-rolled': { key: 'icon:items/ren-road-map', url: renMapRolled },
  'ren-road-map-open': { key: 'willow-ren-road-map-open', url: renMapOpen },
};

export function preloadWillowQuestArt(scene: Phaser.Scene, ids: readonly WillowQuestIllustration[]): void {
  for (const id of ids) {
    const { key, url } = WILLOW_QUEST_ART[id];
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** 편지는 조사 지점보다 뒤쪽의 역참 카운터 위에 눕혀 놓는다. */
export const WILLOW_LETTER_SPOT_ART: Readonly<Partial<Record<string, readonly StorySpotArt[]>>> = {
  'story-linea-letter': [{ key: WILLOW_QUEST_ART['linea-letter-willow'].key, width: 69, height: 34, dx: -26, dy: -214 }],
  'story-eila-note': [{ key: WILLOW_QUEST_ART['eila-note'].key, width: 55, height: 27, dx: -26, dy: -214 }],
  'story-fern-note': [{ key: WILLOW_QUEST_ART['fern-note'].key, width: 63, height: 29, dx: -26, dy: -214 }],
};
