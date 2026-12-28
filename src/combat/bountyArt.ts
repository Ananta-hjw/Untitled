import type Phaser from 'phaser';
import { BOUNTIES, type BountyId } from '../story/bounties';
import type { MapId } from '../world/maps';

const SHEETS = import.meta.glob<string>('../assets/chapter12/bounties/*/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const ROOT = '../assets/chapter12/bounties/';
export const bountySheetKey = (id: BountyId, sheet: string): string => `bounty-${id}-${sheet.replace(/\.png$/, '')}`;

export function preloadBountyArt(scene: Phaser.Scene, map: MapId): void {
  for (const bounty of BOUNTIES) {
    if (bounty.map !== map) continue;
    const { id } = bounty;
    const folder = `${ROOT}${id}/`;
    for (const [path, url] of Object.entries(SHEETS)) {
      if (!path.startsWith(folder)) continue;
      const key = bountySheetKey(id, path.slice(folder.length).replace(/\.webp$/, ''));
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
  }
}
