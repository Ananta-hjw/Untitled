import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config';
import perimeter from '../assets/village/rowen/perimeter.webp?url';
import perimeterFrames from '../assets/village/rowen/perimeter.json';
import { PERIMETER_TEXTURE, perimeterPieces } from './villagePerimeter';
import { preloadEastPass } from './eastPassArt';
import { preloadFoundry, preloadFoundryTracks } from './foundryArt';
import { ferryTexture } from './ferryVillage';
import { preloadFerryInterior, preloadFerryVillage } from './ferryVillageArt';
import flowerStoneUrl from '../assets/maps/river-road/white-flower-stone.webp?url';
import flowerStaffUrl from '../assets/maps/river-road/white-flower-staff.webp?url';
import ashenStumpUrl from '../assets/maps/willow-field/ashen-willow-stump.webp?url';
import { ASHEN_WILLOW_STUMP } from './willowField';
import { WHITE_FLOWER_STONE_TEXTURE, WHITE_FLOWER_STAFF_TEXTURE } from './riverRoad';
import pilgrimWallAUrl from '../assets/maps/pilgrim-road/ruined-wall-a.webp?url';
import pilgrimWallBUrl from '../assets/maps/pilgrim-road/ruined-wall-b.webp?url';
import pilgrimRemnantUrl from '../assets/maps/pilgrim-road/old-station-remnant.webp?url';
import { PILGRIM_REMNANT_TEXTURE, PILGRIM_WALL_A_TEXTURE, PILGRIM_WALL_B_TEXTURE } from './pilgrimRoad';
import { preloadWillowVillage } from './willowArt';
import ground from '../assets/village/ground.webp?url';
import buildings from '../assets/village/rowen/buildings.webp?url';
import buildingFrames from '../assets/village/rowen/buildings.json';
import rowenFirstWellUrl from '../assets/village/rowen/first-well.webp?url';
import props from '../assets/village/props.png?url';
import frames from '../assets/village/frames.json';
import snowProps from '../assets/chapter4/snow-props/snow-props.webp?url';
import snowPropFrames from '../assets/chapter4/snow-props/snow-props.json';
import { WalkArea } from './walkArea';
import { addGroundImage, drawFieldArt, fieldArtKey, hasCustomMapArt, preloadMapArt } from './mapArt';
import { drawInterior } from './interiorArt';
import { mapObstacles, mapPolygon, type GameMap, type MapId } from './maps';
import { ROWEN_SHORTCUT_PROP } from './rowenShortcut';
import { ROWEN_FIRST_WELL_TEXTURE } from './villageLayout';

const FONT = 'system-ui, "Noto Sans KR", sans-serif';
export const SNOW_PROPS_TEXTURE = 'snow-props';
const SNOW_PROP_MAPS = new Set<MapId>([
  'frost-ridge-road', 'refugee-camp', 'jaeneomi-station',
  'messenger-post', 'blizzard-pass', 'white-spring-fork',
]);
/** 4장 설산(서릿재~하얀 샘 갈림길)에서는 눈 덮인 전용 자연 소품 시트를 쓰고, 그 밖은 기본 소품을 쓴다. */
export function defaultPropsTexture(mapId: MapId): string {
  return SNOW_PROP_MAPS.has(mapId) ? SNOW_PROPS_TEXTURE : 'village-props';
}
const shortcutUrls = import.meta.glob<string>('../assets/maps/rowen-shortcut/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const ferryShortcutUrls = import.meta.glob<string>('../assets/maps/ferry-swamp-shortcuts/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const crackedWallUrls = import.meta.glob<string>('../assets/maps/cracked-walls/*-{closed,open}.webp', {
  eager: true, query: '?url', import: 'default',
});

export function preloadVillage(scene: Phaser.Scene, map: GameMap): void {
  preloadMapArt(scene, map);
  const shortcut = map.props.find(prop => prop.id === ROWEN_SHORTCUT_PROP);
  if (shortcut) {
    for (const state of ['closed', 'open']) {
      const key = `${shortcut.frame}-${state}`;
      if (!scene.textures.exists(key)) scene.load.image(key, shortcutUrls[`../assets/maps/rowen-shortcut/${key}.webp`]);
    }
  }
  for (const frame of ['ferry-back-gate', 'swamp-hinged-deck'] as const) {
    if (!map.props.some(prop => prop.frame === frame)) continue;
    for (const state of ['closed', 'open']) {
      const key = `${frame}-${state}`;
      if (!scene.textures.exists(key)) scene.load.image(key, ferryShortcutUrls[`../assets/maps/ferry-swamp-shortcuts/${key}.webp`]);
    }
  }
  for (const prop of map.props) {
    if (prop.frame !== 'cracked-wall') continue;
    const keys = prop.id ? [`${prop.id}-closed`, `${prop.id}-open`] : prop.texture ? [prop.texture] : [];
    for (const key of keys) {
      const url = crackedWallUrls[`../assets/maps/cracked-walls/${key}.webp`];
      if (url && !scene.textures.exists(key)) scene.load.image(key, url);
    }
  }
  // 다른 맵의 그림을 빌려 쓰는 맵(4장 재너미 역참, 9장 순례 협곡)도 소품의 텍스처 이름으로 알아본다.
  // 빌려 쓰는 맵은 그 소품의 그림만 부른다(나루의 집 여덟 채를 나무 상자 하나 때문에 부르지 않게).
  const propTextures = new Set(map.props.map(prop => prop.texture).filter(texture => texture !== undefined));
  const borrows = (prefix: string) => [...propTextures].some(texture => texture.startsWith(prefix));
  if (borrows('east-pass-')) preloadEastPass(scene, map.id === 'east-pass' ? undefined : propTextures);
  if (map.id === 'ferry-village') preloadFerryVillage(scene);
  else if (!map.indoorThreshold && borrows('ferry-')) preloadFerryVillage(scene, propTextures);
  if (map.id === 'willow-village' || map.id === 'willow-field' || borrows('willow-')) preloadWillowVillage(scene);
  if (map.id === 'willow-field' && !scene.textures.exists(ASHEN_WILLOW_STUMP)) scene.load.image(ASHEN_WILLOW_STUMP, ashenStumpUrl);
  if (map.id === 'reed-swamp') preloadFerryVillage(scene, new Set([ferryTexture('reeds')]));
  if (map.id === 'abandoned-foundry') preloadFoundry(scene);
  if (map.id === 'east-bank' || map.id === 'river-road') preloadFoundryTracks(scene);
  // 연못골(3장 메인 3) 역참 길 어귀 우물가에 순례자들의 흰 꽃 지팡이가 기대어 있다.
  if (map.id === 'pond-village' && !scene.textures.exists(WHITE_FLOWER_STAFF_TEXTURE)) scene.load.image(WHITE_FLOWER_STAFF_TEXTURE, flowerStaffUrl);
  if (map.id === 'river-road') {
    if (!scene.textures.exists(WHITE_FLOWER_STONE_TEXTURE)) scene.load.image(WHITE_FLOWER_STONE_TEXTURE, flowerStoneUrl);
    if (!scene.textures.exists(WHITE_FLOWER_STAFF_TEXTURE)) scene.load.image(WHITE_FLOWER_STAFF_TEXTURE, flowerStaffUrl);
  }
  if (map.id === 'pilgrim-road') {
    if (!scene.textures.exists(PILGRIM_WALL_A_TEXTURE)) scene.load.image(PILGRIM_WALL_A_TEXTURE, pilgrimWallAUrl);
    if (!scene.textures.exists(PILGRIM_WALL_B_TEXTURE)) scene.load.image(PILGRIM_WALL_B_TEXTURE, pilgrimWallBUrl);
    if (!scene.textures.exists(PILGRIM_REMNANT_TEXTURE)) scene.load.image(PILGRIM_REMNANT_TEXTURE, pilgrimRemnantUrl);
  }
  if (map.id === 'village-north' && !scene.textures.exists(ROWEN_FIRST_WELL_TEXTURE)) {
    scene.load.image(ROWEN_FIRST_WELL_TEXTURE, rowenFirstWellUrl);
  }
  if (map.indoorThreshold && map.props.length) preloadFerryInterior(scene, map.props);
  if (perimeterPieces(map.id).length && !scene.textures.exists(PERIMETER_TEXTURE)) scene.load.image(PERIMETER_TEXTURE, perimeter);
  // 전용 바닥·실내 맵에서는 로웬 기본 바닥(30MB VRAM)과 쓰지 않는 건물 시트를 올리지 않고, 남아 있으면 해제한다.
  const needsVillageGround = !map.interior && !hasCustomMapArt(map);
  if (needsVillageGround) {
    if (!scene.textures.exists('village-ground')) scene.load.image('village-ground', ground);
  } else if (scene.textures.exists('village-ground')) {
    scene.textures.remove('village-ground');
  }
  const needsVillageBuildings = !map.interior && map.buildings.length > 0;
  if (needsVillageBuildings) {
    if (!scene.textures.exists('village-buildings')) scene.load.image('village-buildings', buildings);
  } else if (scene.textures.exists('village-buildings')) {
    scene.textures.remove('village-buildings');
  }
  const needsDefaultProps = !map.interior && map.props.some(p => !p.texture);
  const propsKey = defaultPropsTexture(map.id);
  if (needsDefaultProps && !scene.textures.exists(propsKey)) {
    scene.load.image(propsKey, propsKey === SNOW_PROPS_TEXTURE ? snowProps : props);
  }
}

/**
 * 맵 하나를 그린다. 지면, 건물, 소품을 따로 두어 바닥 접점과 충돌 영역이 일치하게 한다.
 * 건물 이름은 지붕 위에 띄운다. 마을 사람(NPC)은 씬이 따로 만든다.
 * 전용 바닥이 있는 맵은 원본 해상도로 표시한다.
 */
export function buildMap(scene: Phaser.Scene, map: GameMap): WalkArea {
  if (map.interior) {
    drawInterior(scene, map.interior);
    return new WalkArea(mapPolygon(map), mapObstacles(map));
  }
  for (const f of [...frames.frames, ...snowPropFrames.frames]) {
    if (!scene.textures.exists(f.texture)) continue; // 예전 집 그림(home.png)은 로웬 마을 건물로 바뀌었다.
    const texture = scene.textures.get(f.texture);
    if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  }
  if (map.buildings.length > 0) {
    const buildingTexture = scene.textures.get('village-buildings');
    for (const f of buildingFrames.frames) {
      if (!buildingTexture.has(f.name)) buildingTexture.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
  }
  if (map.indoorThreshold || scene.textures.exists(fieldArtKey(map))) drawFieldArt(scene, map);
  else {
    const floor = addGroundImage(scene, { key: 'village-ground', x: 0, y: 0, width: WORLD_WIDTH, height: WORLD_HEIGHT });
    if (map.groundTint !== undefined) floor.setTint(map.groundTint);
    if (map.water) drawWater(scene, map.water.top, map.water.bottom);
  }

  if (perimeterPieces(map.id).length) {
    const texture = scene.textures.get(PERIMETER_TEXTURE);
    for (const f of perimeterFrames.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
    for (const p of perimeterPieces(map.id)) scene.add.image(p.x, p.y, PERIMETER_TEXTURE, p.frame)
      .setOrigin(.5, 1).setDisplaySize(p.width, p.height).setDepth(p.y).setName(p.name);
  }
  const propsKey = defaultPropsTexture(map.id);
  for (const p of map.props) {
    const texture = scene.textures.get(p.texture ?? propsKey);
    const image = scene.add.image(p.x, p.y, texture.key, texture.has(p.frame) ? p.frame : '__BASE').setOrigin(.5, 1).setDepth(p.depth ?? p.y).setName(`village-prop-${p.id ?? p.frame}`);
    // 소품은 원본 그림보다 크게 늘리지 않는다(늘리면 폰에서 픽셀이 뭉개진다). 로웬 맵을 1.3배로 키우며
    // 참나무·소나무가 원본보다 크게 그려지던 것도 여기서 원본 크기에 멈춘다. 발 위치와 발밑 충돌은 그대로다.
    image.setScale(Math.min(1, p.width / image.width));
    if (p.label) addBuildingLabel(scene, p.x, p.y - image.displayHeight - 4, p.y, p.label);
  }
  for (const b of map.buildings) {
    const image = scene.add.image(b.x, b.y, 'village-buildings', b.frame).setOrigin(.5, 1).setDepth(b.y);
    image.setScale(b.width / image.width);
    if (b.label) addBuildingLabel(scene, b.x, b.y - image.displayHeight - 4, b.y, b.label);
  }


  return new WalkArea(mapPolygon(map), mapObstacles(map));
}


/** 건물 이름: 지붕 위 */
function addBuildingLabel(scene: Phaser.Scene, x: number, top: number, depth: number, label: string): void {
  scene.add.text(x, top, label, {
    fontFamily: FONT, fontSize: '20px', fontStyle: 'bold',
    color: '#ffe6b5', stroke: '#392416', strokeThickness: 4,
  }).setOrigin(.5, 0).setDepth(depth + 1).setResolution(2);
}

/** 개울: 걸을 수 있는 영역 위쪽에 물결 띠를 그린다. 그림이 생기면 바꾼다. */
function drawWater(scene: Phaser.Scene, top: number, bottom: number): void {
  const g = scene.add.graphics().setDepth(-90);
  const wave = (x: number, phase: number) => Math.sin(x / 140 + phase) * 14;
  const band = (y0: number, y1: number, color: number, alpha: number, phase: number) => {
    const points: Phaser.Math.Vector2[] = [];
    for (let x = 0; x <= WORLD_WIDTH; x += 40) points.push(new Phaser.Math.Vector2(x, y0 + wave(x, phase)));
    for (let x = WORLD_WIDTH; x >= 0; x -= 40) points.push(new Phaser.Math.Vector2(x, y1 + wave(x, phase + 1.7)));
    g.fillStyle(color, alpha);
    g.fillPoints(points, true);
  };
  band(top - 18, bottom + 12, 0x7a6a4a, 0.55, 0);
  band(top, bottom, 0x4f9fc4, 1, 0.4);
  band(top + 30, bottom - 40, 0x6fbedc, 0.8, 1.1);
  g.lineStyle(3, 0xd9f2ff, 0.55);
  for (let row = top + 45; row < bottom - 30; row += 38) {
    for (let x = 60; x < WORLD_WIDTH; x += 260) {
      g.beginPath();
      g.arc(x + (row % 3) * 70, row, 26, Math.PI * 1.1, Math.PI * 1.9);
      g.strokePath();
    }
  }
}
