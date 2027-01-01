import type Phaser from 'phaser';
import deliveryMap from '../../assets/chapter16/props/delivery-map.webp?url';
import mapArt from '../../assets/chapter16/props/trace-map.webp?url';
import notebook from '../../assets/chapter16/scenes/notebook.webp?url';
import footprint from '../../assets/chapter16/scenes/footprint-detail.webp?url';
import journalOpen from '../../assets/chapter16/scenes/journal-open.webp?url';
import journalFound from '../../assets/chapter16/scenes/journal-found.webp?url';
import mirror from '../../assets/chapter15/village/mirror-bent.webp?url';
import claw from '../../assets/chapter13/effects/claw-marks.webp?url';
import flower from '../../assets/chapter16/props/window-flower.webp?url';
import runA from '../../assets/chapter16/props/clerk-run-a.webp?url';
import runB from '../../assets/chapter16/props/clerk-run-b.webp?url';
import yoke from '../../assets/chapter16/props/hero-yoke.webp?url';
import yokeWalkA from '../../assets/chapter16/props/hero-yoke-step-a.webp?url';
import yokeWalkB from '../../assets/chapter16/props/hero-yoke-step-b.webp?url';
import supper from '../../assets/chapter14/soup-pot.webp?url';
import { loadStageImage } from './frostRidge';

const art = (id: string, url: string) => ({ key: 'chapter16-' + id, url });
export const SPARROW_ART = {
  deliveryMap: art('delivery-map', deliveryMap),
  map: art('trace-map', mapArt), notebook: art('notebook', notebook),
  footprint: art('footprint', footprint), journalOpen: art('journal-open', journalOpen), journalFound: art('journal-found', journalFound),
  mirror: art('mirror', mirror), claw: art('claw', claw), flower: art('flower', flower),
  runA: art('clerk-run-a', runA), runB: art('clerk-run-b', runB), yoke: art('hero-yoke', yoke),
  yokeWalkA: art('hero-yoke-step-a', yokeWalkA), yokeWalkB: art('hero-yoke-step-b', yokeWalkB),
  supper: art('supper', supper),
};

export function loadSparrowArt(scene: Phaser.Scene, ...ids: Array<keyof typeof SPARROW_ART>): void {
  for (const id of ids) {
    const { key, url } = SPARROW_ART[id];
    loadStageImage(scene, key, url);
  }
}

export const SPARROW_ILLUSTRATIONS = {
  'chapter16-footprint': SPARROW_ART.footprint,
  'chapter16-journal-open': SPARROW_ART.journalOpen,
  'chapter16-journal-found': SPARROW_ART.journalFound,
} as const;
