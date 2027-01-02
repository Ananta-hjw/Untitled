import type Phaser from 'phaser';
import well from '../../assets/maps/ferry-village/objects/well.webp?url';
import bench from '../../assets/chapter4/main2/tavern/objects/bench.webp?url';
import hearth from '../../assets/maps/pond-village/odel-campfire.webp?url';
import { FlamePool, preloadFlames } from '../../combat/flameArt';
import { GUILD_DECOR_POS } from '../guildTown';
import { patchStage, type GuildSave } from '../../story/guild';

const art = import.meta.glob<string>('../../assets/guild/decor/*.webp', { eager: true, query: '?url', import: 'default' });
const key = (name: string) => `guild-decor-${name}`;
const CENTER_WIDTH: Readonly<Record<string, number>> = {
  well: 118, flowers: 118, campfire: 125, bell: 116, fountain: 140,
};

export function preloadGuildDecor(scene: Phaser.Scene): void {
  const urls: Record<string, string> = { well, bench, campfire: hearth };
  for (const [file, url] of Object.entries(art)) urls[file.split('/').at(-1)!.replace('.webp', '')] = url;
  for (const [name, url] of Object.entries(urls)) {
    if (!scene.textures.exists(key(name))) scene.load.image(key(name), url);
  }
  preloadFlames(scene);
}

/** 마당의 꾸미기는 같은 발 위치로 원화만 교체한다. */
export class GuildDecorArt {
  private readonly center: Phaser.GameObjects.Image;
  private readonly corner: Phaser.GameObjects.Image;
  private readonly flame: FlamePool;
  private readonly water: Phaser.GameObjects.Graphics;
  private centerName = '';

  constructor(scene: Phaser.Scene) {
    const center = GUILD_DECOR_POS.center[0]!, corner = GUILD_DECOR_POS.corner[0]!;
    const hearthTexture = scene.textures.get(key('campfire'));
    if (!hearthTexture.has('base')) hearthTexture.add('base', 0, 0, 0, 320, 320);
    this.center = scene.add.image(center.x, center.y + 14, key('well')).setDepth(center.y + 14);
    this.corner = scene.add.image(corner.x, corner.y + 14, key('bench')).setDepth(corner.y + 14);
    this.flame = new FlamePool(scene);
    this.water = scene.add.graphics({ x: center.x, y: center.y - 3 }).setDepth(center.y + 15);
  }

  paint(state: GuildSave): void {
    this.centerName = state.decor.center.slice('center-'.length);
    const campfire = this.centerName === 'campfire';
    this.center.setTexture(key(this.centerName), campfire ? 'base' : undefined)
      .setOrigin(.5, campfire ? .66875 : .95).setName(key(this.centerName))
      .setScale((CENTER_WIDTH[this.centerName] ?? 116) / this.center.width);
    const corner = state.decor.corner.slice('corner-'.length);
    this.corner.setVisible(corner !== 'grass');
    if (corner === 'grass') return;
    const name = corner === 'pumpkin' ? `pumpkin-${patchStage(state, Date.now()) ?? 'bare'}` : corner;
    this.corner.setTexture(key(name)).setName(key(name)).setOrigin(.5, .95)
      .setScale((corner === 'dummy' ? 65 : 120) / this.corner.width);
  }

  update(now: number): void {
    const center = GUILD_DECOR_POS.center[0]!;
    this.flame.begin();
    if (this.centerName === 'campfire') this.flame.at(center.x, center.y + 4, 57, now, center.y + 15);
    this.flame.end();
    this.water.clear();
    if (this.centerName === 'fountain') {
      const phase = (now % 1040) / 1040;
      this.water.lineStyle(1, 0xccf1e9, .48 * (1 - phase)).strokeEllipse(0, 3, 18 + phase * 58, 5 + phase * 16);
    }
  }

  destroy(): void {
    this.center.destroy();
    this.corner.destroy();
    this.flame.destroy();
    this.water.destroy();
  }
}
