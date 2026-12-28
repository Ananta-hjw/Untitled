import type Phaser from 'phaser';
import rulesUrl from '../assets/chapter12/documents/barracks-rules.webp?url';
import rosterUrl from '../assets/chapter12/documents/roster.webp?url';
import notesUrl from '../assets/chapter12/documents/notes.webp?url';
import orderUrl from '../assets/chapter12/documents/sealed-order.webp?url';
import overlookUrl from '../assets/chapter12/scenes/wall-overlook.webp?url';
import towerUrl from '../assets/chapter12/scenes/bell-tower.webp?url';
import lightsUrl from '../assets/chapter12/effects/curfew-lights.webp?url';
import breachUrl from '../assets/chapter12/effects/gap-breach.webp?url';
import type { GrabenIllustration } from '../story/dialogues';
import type { MapId } from './maps';

export const GRABEN_ILLUSTRATIONS = {
  'graben-rules': { key: 'graben-rules-art', url: rulesUrl },
  'graben-roster': { key: 'graben-roster-art', url: rosterUrl },
  'graben-notes': { key: 'graben-notes-art', url: notesUrl },
  'graben-sealed-order': { key: 'graben-sealed-order-art', url: orderUrl },
  'graben-overlook': { key: 'graben-overlook-art', url: overlookUrl },
  'graben-tower-view': { key: 'graben-tower-view-art', url: towerUrl },
} satisfies Record<GrabenIllustration, { key: string; url: string }>;

export function preloadGrabenIllustrations(scene: Phaser.Scene, map: MapId): void {
  const names: readonly GrabenIllustration[] = map === 'graben-street'
    ? ['graben-overlook', 'graben-tower-view', 'graben-roster']
    : map === 'graben-camp' ? ['graben-roster', 'graben-notes']
      : map === 'in-graben-barracks' ? ['graben-rules'] : map === 'graben' ? ['graben-sealed-order'] : [];
  for (const name of names) {
    const { key, url } = GRABEN_ILLUSTRATIONS[name];
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

export const CURFEW_LIGHTS = 'graben-curfew-lights';
export const GAP_BREACH = 'graben-gap-breach';
export const GAP_BREACH_FRAMES = ['0', '1', '2', '3', '4', '5'];

export function preloadCurfewLights(scene: Phaser.Scene): void {
  if (!scene.textures.exists(CURFEW_LIGHTS)) {
    scene.load.spritesheet(CURFEW_LIGHTS, lightsUrl, { frameWidth: 192, frameHeight: 192 });
  }
}

export function preloadGapBreach(scene: Phaser.Scene): void {
  if (!scene.textures.exists(GAP_BREACH)) {
    scene.load.spritesheet(GAP_BREACH, breachUrl, { frameWidth: 320, frameHeight: 224 });
  }
}
