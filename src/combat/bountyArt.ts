import type Phaser from 'phaser';
import type { BountyDef, BountyId } from '../story/bounties';

const SHEETS = import.meta.glob<string>('../assets/chapter12/bounties/*/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const ROOT = '../assets/chapter12/bounties/';
export const bountySheetKey = (id: BountyId, sheet: string): string => `bounty-${id}-${sheet.replace(/\.png$/, '')}`;

/** 이 맵에서 지금 쫓는 정예의 그림만 부른다. 의뢰는 종탑 거리의 게시판에서 받으므로 맵에 들어올 때면 정해져 있다. */
export function preloadBountyArt(scene: Phaser.Scene, bounties: readonly BountyDef[]): void {
  for (const { id } of bounties) {
    const folder = `${ROOT}${id}/`;
    for (const [path, url] of Object.entries(SHEETS)) {
      if (!path.startsWith(folder)) continue;
      const key = bountySheetKey(id, path.slice(folder.length).replace(/\.webp$/, ''));
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
  }
}
