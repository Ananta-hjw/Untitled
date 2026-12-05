import Phaser from 'phaser';
import { islandTexture } from './mistIsland';
import type { MistIslandPropId } from './villageLayout';
import cocoonsUrl from '../assets/maps/mist-island/cocoons.webp?url';
import cocoonFrames from '../assets/maps/mist-island/cocoons-frames.json';
import rowUrl from '../assets/maps/mist-island/smuggler-boat-row.webp?url';
import rowFrames from '../assets/maps/mist-island/smuggler-boat-row-frames.json';
import eastBankRowUrl from '../assets/maps/east-bank/joan-sion-crossing.webp?url';
import eastBankRowFrames from '../assets/maps/east-bank/joan-sion-crossing-frames.json';
import shrineLampUnlitUrl from '../assets/maps/mist-island/shrine-lamp-unlit.webp?url';
import shrineLampLitUrl from '../assets/maps/mist-island/shrine-lamp-lit.webp?url';
import carryUrl from '../assets/chapter2/bell-carry.webp?url';
import carryFrames from '../assets/chapter2/bell-carry-frames.json';
import bellUrl from '../assets/chapter2/shrine-bell.webp?url';
import deadTreeUrl from '../assets/maps/east-pass/dead-tree.webp?url';

const objectUrls = import.meta.glob<string>('../assets/maps/mist-island/objects/*.webp', { eager: true, query: '?url', import: 'default' });
const rescueUrls = import.meta.glob<string>('../assets/chapter2/rescue/*/{boat-rest,cocoon-rescue,supported-stand,sit-up}.webp', {
  eager: true, query: '?url', import: 'default',
});
const rescueFrames = import.meta.glob<{ frames: SheetFrame[] }>('../assets/chapter2/rescue/*/*-frames.json', { eager: true, import: 'default' });

export interface SheetFrame { name: string; x: number; y: number; w: number; h: number; originX: number; originY: number }

/** 고치 시트(3×2), 밀수선 노 젓기(2×2), 종 나르기(2칸), 사당 종 */
export const ISLAND_SHEETS = {
  cocoons: { key: 'mist-island-cocoons', url: cocoonsUrl, frames: cocoonFrames.frames as SheetFrame[], bodyHeight: cocoonFrames.bodyHeight },
  row: { key: 'mist-island-boat-row', url: rowUrl, frames: rowFrames.frames as SheetFrame[], fps: rowFrames.fps },
  eastBankRow: { key: 'east-bank-boat-row', url: eastBankRowUrl, frames: eastBankRowFrames.frames as SheetFrame[], fps: eastBankRowFrames.fps },
  carry: { key: 'chapter2-bell-carry', url: carryUrl, frames: carryFrames.frames as SheetFrame[] },
} as const;
export const SHRINE_BELL_KEY = 'chapter2-shrine-bell';
export const LANTERN_HANDHELD = islandTexture('lantern-handheld');
export const SHRINE_LAMP_TEXTURES = { unlit: 'shrine-lamp-unlit', lit: 'shrine-lamp-lit' } as const;
export const rescueKey = (who: string, sheet: string): string => `rescue-${who}-${sheet}`;

export function preloadEastBankCrossing(scene: Phaser.Scene): void {
  const sheet = ISLAND_SHEETS.eastBankRow;
  if (!scene.textures.exists(sheet.key)) scene.load.image(sheet.key, sheet.url);
}

/** 안개섬의 소품·고치·배·종과 구출 그림을 불러온다. 바닥은 mapArt.ts가 읽는다. */
export function preloadMistIsland(scene: Phaser.Scene, rescue = false): void {
  for (const [path, url] of Object.entries(objectUrls)) {
    const name = path.slice(path.lastIndexOf('/') + 1, -'.webp'.length);
    const key = islandTexture(name as MistIslandPropId);
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
  for (const sheet of [ISLAND_SHEETS.cocoons, ISLAND_SHEETS.row, ISLAND_SHEETS.carry]) {
    if (!scene.textures.exists(sheet.key)) scene.load.image(sheet.key, sheet.url);
  }
  if (!scene.textures.exists(SHRINE_BELL_KEY)) scene.load.image(SHRINE_BELL_KEY, bellUrl);
  // 시아의 환영 곁의 마른 나무는 고갯길의 그림을 함께 쓴다.
  if (!scene.textures.exists('east-pass-dead-tree')) scene.load.image('east-pass-dead-tree', deadTreeUrl);
  if (rescue) preloadRescue(scene);
  if (rescue && !scene.textures.exists(SHRINE_LAMP_TEXTURES.unlit)) scene.load.image(SHRINE_LAMP_TEXTURES.unlit, shrineLampUnlitUrl);
  if (rescue && !scene.textures.exists(SHRINE_LAMP_TEXTURES.lit)) scene.load.image(SHRINE_LAMP_TEXTURES.lit, shrineLampLitUrl);
}

/** 구출된 사람들의 그림(배에 누운 모습, 고치에서 깨어나는 모습, 부축받아 서는 조안) */
export function preloadRescue(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(rescueUrls)) {
    const [, who, file] = path.match(/rescue\/([^/]+)\/([^/]+)\.webp$/)!;
    const key = rescueKey(who, file);
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** 시트 칸을 텍스처 프레임으로 등록한다(불러온 뒤 한 번). */
export function registerMistIslandArt(scene: Phaser.Scene): void {
  for (const sheet of Object.values(ISLAND_SHEETS)) {
    if (!scene.textures.exists(sheet.key)) continue;
    const texture = scene.textures.get(sheet.key);
    for (const f of sheet.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  }
  for (const [path, data] of Object.entries(rescueFrames)) {
    const [, who, file] = path.match(/rescue\/([^/]+)\/([^/]+)-frames\.json$/)!;
    const key = rescueKey(who, file);
    if (!scene.textures.exists(key)) continue;
    const texture = scene.textures.get(key);
    for (const f of data.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  }
}

/** 구출 시트의 한 칸 (없으면 undefined) */
export function rescueFrame(who: string, file: string, name: string): SheetFrame | undefined {
  return rescueFrames[`../assets/chapter2/rescue/${who}/${file}-frames.json`]?.frames.find(f => f.name === name);
}

const PASSENGERS = ['toby', 'joan', 'herbalist-husband', 'millers-brother', 'martas-son-in-law', 'missing-fisher'] as const;
// Seat offsets as fractions of hull width, measured from each boat sprite's origin.
const DOCKED_SEATS = [[-.31, -.065], [-.18, -.115], [-.065, -.09], [.055, -.15], [.18, -.12], [.29, -.19]];
const ROWING_SEATS = [[-.15, .022], [-.055, -.045], [.045, .008], [.135, -.055], [.235, -.02], [.32, -.085]];

export function placeRescuePassengers(scene: Phaser.Scene, boat: Phaser.GameObjects.Image, sailing: boolean): Phaser.GameObjects.Image[] {
  const seats = sailing ? ROWING_SEATS : DOCKED_SEATS;
  const width = boat.displayWidth;
  return PASSENGERS.map((id, i) => {
    const [dx, dy] = seats[i];
    const image = scene.add.image(boat.x + dx * width, boat.y + dy * width, rescueKey(id, 'boat-rest'))
      .setOrigin(.5, .86).setDisplaySize(width * .172, width * .172)
      .setDepth(boat.depth + 1).setName(`rescue-aboard-${id}`);
    image.setScrollFactor(boat.scrollFactorX, boat.scrollFactorY).setAlpha(boat.alpha);
    if (sailing && id === 'missing-fisher') {
      const frames = ['brace-elbow', 'rise', 'sit'];
      frames.forEach((frame, index) => scene.time.delayedCall(1600 + index * 300, () => {
        if (image.active) image.setTexture(rescueKey(id, 'sit-up'), frame);
      }));
    }
    return image;
  });
}

/** 시트의 한 칸을 그 칸의 발 기준점으로 놓고, 몸 높이(bodyHeight 픽셀)를 height로 맞춘다. */
export function placeSheetFrame(scene: Phaser.Scene, key: string, frame: SheetFrame, x: number, y: number, scale: number, depth = y): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key, frame.name).setOrigin(frame.originX, frame.originY).setScale(scale).setDepth(depth);
}
