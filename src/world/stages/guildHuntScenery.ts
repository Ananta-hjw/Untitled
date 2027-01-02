import type Phaser from 'phaser';
import reedsUrl from '../../assets/maps/ferry-village/objects/reeds.webp?url';
import snowUrl from '../../assets/chapter4/snow-props/snow-props.webp?url';
import snowData from '../../assets/chapter4/snow-props/snow-props.json';
import ashUrl from '../../assets/maps/pilgrim-gorge/objects/scorched-rock.webp?url';
import gorgeUrl from '../../assets/maps/north-ruins-outer/objects/ruins-side.webp?url';
import { guildEffect, preloadGuildEffects } from '../../combat/guildEffectArt';
import type { HuntGoal } from '../../combat/guildHunt';

const REEDS = 'hunt-scenery-reeds';
const SNOW = 'hunt-scenery-snow';
const ASH = 'hunt-scenery-ash';
const GORGE = 'hunt-scenery-gorge';
const SLAB = guildEffect('ruin-slab');
type Prop = readonly [key: string, x: number, y: number, width: number, frame?: string];
const SETS: Partial<Record<HuntGoal['kind'], readonly Prop[]>> = {
  rush: [[REEDS, 273, 292, 126], [REEDS, 1124, 215, 136], [REEDS, 1160, 836, 140], [REEDS, 324, 813, 120]],
  guard: [[SNOW, 266, 284, 154, 'boulders'], [SNOW, 1160, 239, 154, 'pine'], [SNOW, 1232, 776, 142, 'shrub']],
  lure: [[ASH, 250, 292, 126], [ASH, 1168, 215, 145], [ASH, 1280, 748, 130], [ASH, 300, 840, 108]],
  hold: [[SLAB, 385, 258, 125], [SLAB, 1120, 238, 116], [SLAB, 1123, 843, 122], [SLAB, 310, 806, 110]],
  alpha: [[GORGE, 239, 287, 182], [GORGE, 1212, 254, 181], [ASH, 1258, 777, 135], [ASH, 295, 828, 105]],
  duel: [[GORGE, 310, 244, 150], [GORGE, 1193, 268, 156], [SLAB, 1188, 812, 100]],
};

export function preloadGuildHuntScenery(scene: Phaser.Scene): void {
  for (const [key, url] of [[REEDS, reedsUrl], [SNOW, snowUrl], [ASH, ashUrl], [GORGE, gorgeUrl]] as const) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
  preloadGuildEffects(scene, ['ruin-slab']);
}

/** 장식은 이동 영역 가장자리에 깔고, 투명한 배경과 발 위치를 유지한다. */
export function placeGuildHuntScenery(scene: Phaser.Scene, kind: HuntGoal['kind']): Phaser.GameObjects.Image[] {
  if (kind === 'guard') {
    const atlas = scene.textures.get(SNOW);
    for (const { name, x, y, w, h } of snowData.frames) if (!atlas.has(name)) atlas.add(name, 0, x, y, w, h);
  }
  return (SETS[kind] ?? []).map(([key, x, y, width, frame]) => {
    const prop = scene.add.image(x, y, key, frame).setOrigin(.5, 1).setDepth(-56).setName('guild-hunt-scenery');
    return prop.setScale(width / prop.width);
  });
}
