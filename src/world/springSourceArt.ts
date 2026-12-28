import type Phaser from 'phaser';
import rootUrl from '../assets/maps/spring-source/objects/black-root.webp?url';
import stumpUrl from '../assets/maps/spring-source/objects/cut-stump.webp?url';
import lotusUrl from '../assets/maps/spring-source/objects/pond-lotus.webp?url';
import clearWater from '../assets/maps/spring-source/clear-water.json';
import { SOURCE_POND, SPRING_ROOTS } from './springSource';
import { bakeTexture } from './bakedTexture';

const ROOT = 'spring-source-black-root';
const STUMP = 'spring-source-cut-stump';
const LOTUS = 'spring-source-lotus';
const MOTE_DOT = 'spring-source-mote-dot';
const clearTileKey = (index: number): string => `spring-source-clear-water-${index}`;
const clearWaterUrls = import.meta.glob<string>('../assets/maps/spring-source/clear-water-*.webp',
  { eager: true, query: '?url', import: 'default' });

export function preloadSpringSourceArt(scene: Phaser.Scene): void {
  for (const [key, url] of [[ROOT, rootUrl], [STUMP, stumpUrl], [LOTUS, lotusUrl]]) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
  clearWater.tiles.forEach(({ file }, index) => {
    const key = clearTileKey(index);
    if (!scene.textures.exists(key)) scene.load.image(key, clearWaterUrls[`../assets/maps/spring-source/${file}`]);
  });
}

/** 바닥은 고정하고, 퀘스트 진행에 따라 바뀌는 그림만 각각의 월드 객체로 관리한다. */
export class SpringSourceArt {
  private readonly cleanWater: Phaser.GameObjects.Image[];
  private readonly roots: Phaser.GameObjects.Image[];
  private readonly stumps: Phaser.GameObjects.Image[];
  private readonly lotus: Phaser.GameObjects.Image;
  private readonly motes: Phaser.GameObjects.Image[];
  private clear = false;

  constructor(scene: Phaser.Scene) {
    this.cleanWater = clearWater.tiles.map(({ x, y }, index) =>
      scene.add.image(x, y, clearTileKey(index)).setOrigin(0).setDepth(-99).setVisible(false).setName('spring-source-clear-water'));
    this.roots = SPRING_ROOTS.map(({ x, y }, index) => scene.add.image(x, y, ROOT)
      .setName(`spring-source-root-${index + 1}`).setOrigin(0.5, 0.79).setDepth(y)
      .setScale(116 / scene.textures.getFrame(ROOT).cutWidth).setFlipX(index === 1));
    this.stumps = SPRING_ROOTS.map(({ x, y }, index) => scene.add.image(x, y, STUMP)
      .setName(`spring-source-stump-${index + 1}`).setOrigin(0.5, 0.80).setDepth(y)
      .setScale(87 / scene.textures.getFrame(STUMP).cutWidth).setFlipX(index === 1).setVisible(false));
    this.lotus = scene.add.image(SOURCE_POND.x, SOURCE_POND.y, LOTUS).setName(LOTUS)
      .setOrigin(0.5, 0.76).setDepth(SOURCE_POND.y);
    bakeTexture(scene.textures, MOTE_DOT, 8, 8, pen => {
      pen.fillStyle = '#ffffff';
      pen.beginPath();
      pen.arc(4, 4, 3, 0, Math.PI * 2);
      pen.fill();
    });
    this.motes = Array.from({ length: 9 }, () =>
      scene.add.image(0, 0, MOTE_DOT).setDepth(SOURCE_POND.y + 1).setName('spring-source-water-motes'));
  }

  sync(step: number | undefined): void {
    this.clear = step === Infinity;
    for (const water of this.cleanWater) water.setVisible(this.clear);
    this.roots.forEach((root, index) => {
      const cut = (step ?? -1) > 4 + index;
      root.setVisible(!cut);
      this.stumps[index]!.setVisible(cut);
    });
    this.lotus.setVisible((step ?? 0) <= 7);
    const tint = this.clear ? 0xf4ffff : 0xf0cf62;
    const scale = this.clear ? 0.72 : 0.82;
    for (const mote of this.motes) mote.setTint(tint).setScale(scale);
  }

  update(now: number): void {
    const { x, y, rx, ry } = SOURCE_POND;
    if (this.lotus.visible) {
      const pulse = Math.sin(now / 900);
      const scale = 155 / this.lotus.frame.width;
      this.lotus.setPosition(x, y + 1.5 * pulse).setScale(scale * (1 + 0.023 * pulse), scale * (1 - 0.016 * pulse));
    }
    for (let i = 0; i < this.motes.length; i++) {
      const t = ((now / 2600) + i / 9) % 1, a = i * 2.39;
      const px = x + Math.cos(a) * rx * 0.7 * (0.4 + t * 0.6);
      const py = y + Math.sin(a) * ry * 0.7 * (0.4 + t * 0.6) - t * 30;
      this.motes[i]!.setPosition(px, py).setAlpha((1 - t) * 0.56);
    }
  }

  destroy(): void {
    for (const image of [...this.cleanWater, ...this.roots, ...this.stumps, ...this.motes]) image.destroy();
    this.lotus.destroy();
  }
}
