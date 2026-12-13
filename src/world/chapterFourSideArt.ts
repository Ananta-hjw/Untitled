import type Phaser from 'phaser';
import type { ChapterFourSideIllustration } from '../story/dialogues';
import type { MapId } from './maps';
import dryAsh from '../assets/chapter4/side-quests/dry-ash.webp?url';
import blockedRavine from '../assets/chapter4/side-quests/blocked-ravine.webp?url';
import hollowPine from '../assets/chapter4/side-quests/hollow-pine.webp?url';
import goatTracks from '../assets/chapter4/side-quests/goat-and-boot-tracks.webp?url';
import pioBranch from '../assets/chapter4/side-quests/pio-branch-practice.webp?url';
import pioSword from '../assets/chapter4/side-quests/pio-wooden-sword-guard.webp?url';
import bramWoodcarving from '../assets/chapter4/side-quests/bram-woodcarving.webp?url';
import ravineElder from '../assets/chapter4/side-quests/ravine-elder-rescue.webp?url';
import pineBoy from '../assets/chapter4/side-quests/hollow-pine-boy.webp?url';
import shoelessTeamster from '../assets/chapter4/side-quests/shoeless-teamster.webp?url';
import goatReunion from '../assets/chapter4/side-quests/goat-girl-reunion.webp?url';

type Art = { key: string; url: string };

export const CHAPTER_FOUR_SIDE_ART: Record<ChapterFourSideIllustration, Art> = {
  'pio-branch-practice': { key: 'side-pio-branch-practice', url: pioBranch },
  'pio-wooden-sword-guard': { key: 'side-pio-wooden-sword-guard', url: pioSword },
  'bram-woodcarving': { key: 'side-bram-woodcarving', url: bramWoodcarving },
  'ravine-elder-rescue': { key: 'side-ravine-elder-rescue', url: ravineElder },
  'hollow-pine-boy': { key: 'side-hollow-pine-boy', url: pineBoy },
  'shoeless-teamster': { key: 'side-shoeless-teamster', url: shoelessTeamster },
  'goat-girl-reunion': { key: 'side-goat-girl-reunion', url: goatReunion },
};

const MAP_ART: Partial<Record<MapId, readonly Art[]>> = {
  'frost-ridge-road': [
    { key: 'side-dry-ash', url: dryAsh },
    { key: 'side-blocked-ravine', url: blockedRavine },
    { key: 'side-hollow-pine', url: hollowPine },
    CHAPTER_FOUR_SIDE_ART['ravine-elder-rescue'],
    CHAPTER_FOUR_SIDE_ART['hollow-pine-boy'],
  ],
  'jaeneomi-station': [
    { key: 'side-goat-tracks', url: goatTracks },
    CHAPTER_FOUR_SIDE_ART['pio-branch-practice'],
    CHAPTER_FOUR_SIDE_ART['pio-wooden-sword-guard'],
    CHAPTER_FOUR_SIDE_ART['bram-woodcarving'],
    CHAPTER_FOUR_SIDE_ART['goat-girl-reunion'],
  ],
  'in-jaeneomi-tavern': [CHAPTER_FOUR_SIDE_ART['shoeless-teamster']],
};

export function preloadChapterFourSideArt(scene: Phaser.Scene, map: MapId): void {
  for (const { key, url } of MAP_ART[map] ?? []) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}
