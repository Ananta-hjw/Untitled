import type Phaser from 'phaser';
import type { QuestState } from '../story/quests';
import { gardenStep, pondBound, pondFlooded, sluiceClosed } from '../story/chapterThree';
import { WHITE_FLOWER_STAFF_TEXTURE } from './riverRoad';
import { snareStep } from '../story/chapterThreeSides';
import snareLineUrl from '../assets/maps/pond-village/broken-snare-line.webp?url';
import { PILGRIM_PATH } from './pilgrimRoad';
import {
  CHANNELS, CHANNEL_ORDER, ODEL_HOUSE_TEXTURE, POND_FIRE, POND_SHRINE, RELAY_BOX_TEXTURE, SNARE_LINE, STATION_WELL, WILTED_FLOWER, type ChannelId,
} from './pondVillage';
import shrineUrl from '../assets/maps/pond-village/shrine.webp?url';
import houseUrl from '../assets/maps/pond-village/odel-house.webp?url';
import houseEastUrl from '../assets/maps/pond-village/house-east.webp?url';
import houseSmallUrl from '../assets/maps/pond-village/house-small.webp?url';
import houseSouthUrl from '../assets/maps/pond-village/house-south.webp?url';
import houseWestUrl from '../assets/maps/pond-village/house-west.webp?url';
import relayUrl from '../assets/maps/pond-village/relay-box.webp?url';
import waterUrl from '../assets/maps/pond-village/flood-water-overlay.webp?url';
import growthUrl from '../assets/maps/pond-village/flood-growth-overlay.webp?url';
import floodData from '../assets/maps/pond-village/flood-overlays.json';
import flowerUrl from '../assets/maps/pond-village/wilted-white-flower.webp?url';
import petalUrl from '../assets/maps/pond-village/fallen-white-petal.webp?url';
import sluiceUrl from '../assets/maps/pond-village/sluices.webp?url';
import sluiceData from '../assets/maps/pond-village/sluices-frames.json';
import vineUrl from '../assets/maps/pond-village/bound-vines.webp?url';
import vineData from '../assets/maps/pond-village/bound-vines-frames.json';
import fireUrl from '../assets/maps/pond-village/odel-campfire.webp?url';
import fireData from '../assets/maps/pond-village/odel-campfire-frames.json';

const SNARE_LINE_TEXTURE = 'pond-broken-snare-line';
export const POND_PETAL_TEXTURE = 'pond-fallen-petal';
const ASSETS = {
  [SNARE_LINE_TEXTURE]: snareLineUrl, 'pond-shrine': shrineUrl, [ODEL_HOUSE_TEXTURE]: houseUrl,
  'pond-house-east': houseEastUrl, 'pond-house-small': houseSmallUrl, 'pond-house-south': houseSouthUrl, 'pond-house-west': houseWestUrl,
  [RELAY_BOX_TEXTURE]: relayUrl,
  'pond-flood-water': waterUrl, 'pond-flood-growth': growthUrl, 'pond-wilted-flower': flowerUrl,
  [POND_PETAL_TEXTURE]: petalUrl, 'pond-sluices': sluiceUrl, 'pond-bound-vines': vineUrl, 'pond-campfire': fireUrl,
};

export function preloadPondArt(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries(ASSETS)) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

function registerFrames(scene: Phaser.Scene, key: string, data: typeof vineData): void {
  const texture = scene.textures.get(key);
  for (const f of data.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
}

function useFrame(image: Phaser.GameObjects.Image, frame: (typeof vineData.frames)[number]): void {
  image.setFrame(frame.name).setOrigin(frame.originX, frame.originY);
}

export class PondStage {
  private readonly water: Phaser.GameObjects.Image;
  private readonly growth: Phaser.GameObjects.Image;
  private readonly shrine: Phaser.GameObjects.Image;
  private readonly flower: Phaser.GameObjects.Image;
  private readonly petal: Phaser.GameObjects.Image;
  private readonly snareLine: Phaser.GameObjects.Image;
  private readonly fire: Phaser.GameObjects.Image;
  private readonly sluices = new Map<ChannelId, Phaser.GameObjects.Image>();
  private vines: Phaser.GameObjects.Image[] = [];
  private staves: Phaser.GameObjects.Image[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    registerFrames(scene, 'pond-sluices', sluiceData);
    registerFrames(scene, 'pond-bound-vines', vineData);
    registerFrames(scene, 'pond-campfire', fireData);
    const water = floodData['flood-water'];
    const growth = floodData['flood-growth'];
    this.water = scene.add.image(water.x, water.y, 'pond-flood-water').setOrigin(0).setDepth(-86).setName('pond-flood-water');
    this.growth = scene.add.image(growth.x, growth.y, 'pond-flood-growth').setOrigin(0).setDepth(-85).setName('pond-flood-growth');
    this.shrine = scene.add.image(POND_SHRINE.x, POND_SHRINE.y, 'pond-shrine').setOrigin(.5, 1)
      .setDepth(POND_SHRINE.y).setScale(260 / 768).setName('pond-shrine');
    this.flower = scene.add.image(WILTED_FLOWER.x, WILTED_FLOWER.y, 'pond-wilted-flower')
      .setOrigin(.07, .98).setDepth(WILTED_FLOWER.y).setScale(44 / 256).setName('pond-wilted-flower');
    this.petal = scene.add.image(WILTED_FLOWER.x + 34, WILTED_FLOWER.y + 6, POND_PETAL_TEXTURE)
      .setDepth(WILTED_FLOWER.y + 6).setScale(18 / 128).setVisible(false).setName('pond-fallen-petal');
    this.snareLine = scene.add.image(SNARE_LINE.x, SNARE_LINE.y, SNARE_LINE_TEXTURE)
      .setOrigin(.5, .9).setScale(.37).setDepth(SNARE_LINE.y).setName(SNARE_LINE_TEXTURE).setVisible(false);
    this.fire = scene.add.image(POND_FIRE.x, POND_FIRE.y, 'pond-campfire', 'unlit')
      .setDepth(POND_FIRE.y).setScale(.36).setName('pond-campfire');
    useFrame(this.fire, fireData.frames[0]!);
    for (const id of CHANNEL_ORDER) {
      const { x, y } = CHANNELS[id].sluice;
      const open = sluiceData.frames[id === 'north' ? 0 : 2]!;
      const object = scene.add.image(x, y, 'pond-sluices', open.name)
        .setDepth(y).setScale(id === 'north' ? .32 : .39).setName(`pond-sluice-${id}`);
      useFrame(object, open);
      this.sluices.set(id, object);
    }
  }

  sync(state: QuestState, bound: readonly { x: number; y: number; height: number }[]): void {
    const snare = snareStep(state);
    this.snareLine.setVisible(snare !== undefined && snare >= 1 && snare <= 3);
    const step = gardenStep(state) ?? -1;
    for (const [id, image] of this.sluices) {
      useFrame(image, sluiceData.frames[(id === 'north' ? 0 : 2) + Number(sluiceClosed(state, id))]!);
    }
    const flooded = pondFlooded(state);
    this.water.setVisible(flooded);
    this.growth.setVisible(flooded);
    this.petal.setVisible(step >= 12 && step <= 13);
    useFrame(this.fire, fireData.frames[step >= 14 ? 1 : 0]!);
    this.placeStaves(step <= 14);
    for (const vine of this.vines) vine.destroy();
    this.vines = [];
    const binding = pondBound(state);
    if (!binding) return;
    const frame = vineData.frames[binding === 'tight' ? 0 : 1]!;
    for (const person of bound) {
      const image = this.scene.add.image(person.x, person.y, 'pond-bound-vines', frame.name)
        .setDepth(person.y + 1).setScale(person.height / 350).setName('pond-binding');
      useFrame(image, frame);
      this.vines.push(image);
    }
  }

  pickUpPetal(person: { x: number; y: number }): void {
    this.petal.setVisible(false);
    this.vines.find(vine => vine.x === person.x && vine.y === person.y)?.setVisible(false);
  }

  private placeStaves(show: boolean): void {
    if (!show) {
      for (const staff of this.staves) staff.destroy();
      this.staves = [];
      return;
    }
    if (this.staves.length || !this.scene.textures.exists(WHITE_FLOWER_STAFF_TEXTURE)) return;
    for (const i of [-1, 0, 1]) {
      const staff = this.scene.add.image(STATION_WELL.x + 70 + i * 16, STATION_WELL.y - 4, WHITE_FLOWER_STAFF_TEXTURE)
        .setOrigin(1, .5).setAngle(78 + i * 5).setDepth(STATION_WELL.y + 2);
      this.staves.push(staff.setScale(130 / staff.width));
    }
  }

  destroy(): void {
    for (const image of [this.water, this.growth, this.shrine, this.flower, this.petal, this.fire, this.snareLine,
      ...this.sluices.values(), ...this.vines, ...this.staves]) image.destroy();
  }
}

/** 순례자 길의 흙길 (버들목 → 연못골) */
export function drawPilgrimPath(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(-89);
  const path = PILGRIM_PATH;
  const stroke = (width: number, color: number, alpha: number) => {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(path[0]!.x, path[0]!.y);
    for (const p of path.slice(1)) g.lineTo(p.x, p.y);
    g.strokePath();
  };
  stroke(150, 0x9a8460, 0.5);
  stroke(110, 0xb89f74, 0.55);
}
