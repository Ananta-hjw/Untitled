import cellarGround from '../assets/chapter15/cellar/ground.webp?url';
import barracksGround from '../assets/maps/graben/interiors/barracks-ground.webp?url';
import pilgrimInnGround from '../assets/maps/white-spring-town/interiors/pilgrim-inn-ground.webp?url';
import townHallGround from '../assets/maps/white-spring-town/interiors/town-hall-ground.webp?url';
import { WHITE_SPRING_HALL_ID, WHITE_SPRING_INN_ID } from './whiteSpringTown';
import wardGround from '../assets/chapter4/white-spring/ward-ground.webp?url';
import herbRoomGround from '../assets/maps/white-spring-hospice/interiors/herb-room-ground.webp?url';
import prayerRoomGround from '../assets/maps/white-spring-hospice/interiors/prayer-room-ground.webp?url';
import { HOSPICE_WARD, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM } from './hospiceRooms';
import Phaser from 'phaser';
import { outdoorArtBounds } from './maps';
import home from '../assets/village/rowen/interiors/home.webp?url';
import linea from '../assets/village/rowen/interiors/linea.webp?url';
import chief from '../assets/village/rowen/interiors/chief.webp?url';
import clinic from '../assets/village/rowen/interiors/clinic.webp?url';
import hall from '../assets/village/rowen/interiors/hall.webp?url';
import store from '../assets/village/rowen/interiors/store.webp?url';
import smithy from '../assets/village/rowen/interiors/smithy.webp?url';
import inn from '../assets/village/rowen/interiors/inn.webp?url';
import field from '../assets/maps/south-field/ground.webp?url';
import guildHuntGround from '../assets/guild/arena/ground.webp?url';
import mindRingGround from '../assets/maps/mind-ring/ground.webp?url';
import swamp from '../assets/maps/reed-swamp/ground.webp?url';
import foundry from '../assets/maps/abandoned-foundry/ground.webp?url';
import island from '../assets/maps/mist-island/ground.webp?url';
import eastBank from '../assets/maps/east-bank/ground.webp?url';
import willowField from '../assets/maps/willow-field/ground.webp?url';
import ridgeGround from '../assets/maps/frost-ridge-road/ground.json';
import stationGround from '../assets/maps/jaeneomi-station/ground.json';
import postGround from '../assets/maps/messenger-post/ground.json';
import campGround from '../assets/maps/refugee-camp/ground.webp?url';
import stationOfficeGround from '../assets/chapter4/main2/station-office/ground.webp?url';
import { STATION_OFFICE_ID } from './jaeneomiStation';
import tavernGround from '../assets/chapter4/main2/tavern/hall-ground.webp?url';
import apothecaryGround from '../assets/chapter4/main2/apothecary/ground.webp?url';
import backroomArt from '../assets/chapter4/main2/tavern/backroom-ground.webp?url';
import blizzardGround from '../assets/maps/blizzard-pass/ground.json';
import forkGround from '../assets/maps/white-spring-fork/ground.json';
import lilyRoadGround from '../assets/maps/lily-pilgrim-road/ground.json';
import whiteSpringTownGround from '../assets/maps/white-spring-town/ground.json';
import herbGardenGround from '../assets/maps/lily-herb-garden/ground.json';
import whiteSpringHospiceGround from '../assets/maps/white-spring-hospice/ground.json';
import springSourceGround from '../assets/maps/spring-source/ground.json';
import forestGround from '../assets/maps/west-forest/ground.json';
import streamGround from '../assets/maps/east-stream/ground.json';
import riverRoadGround from '../assets/maps/river-road/ground.json';
import backwoodGround from '../assets/maps/pond-backwood/ground.json';
import pondGround from '../assets/maps/pond-village/ground.json';
import willowGround from '../assets/maps/willow-village/ground.json';
import pilgrimRoadGround from '../assets/maps/pilgrim-road/ground.json';
import passAssets from '../assets/maps/east-pass/assets.json';
import ferryGround from '../assets/maps/ferry-village/ground.json';
import northRuinsGround from '../assets/maps/north-ruins-outer/ground.json';
import northSanctumGround from '../assets/maps/north-ruins-sanctum/ground.json';
import gorgeGround from '../assets/maps/pilgrim-gorge/ground.json';
import plateauGround from '../assets/maps/plateau-foot/ground.json';
import grabenGround from '../assets/maps/graben/ground.json';
import streetGround from '../assets/maps/graben-street/ground.json';
import campGroundTiles from '../assets/maps/graben-camp/ground.json';
import stoneGorgeGround from '../assets/maps/stone-gorge/ground.json';
import sunlitVillageGround from '../assets/maps/sunlit-village/ground.json';
import oldMineGround from '../assets/maps/old-mine/ground.json';
import dryGullyGround from '../assets/maps/dry-gully/ground.json';
import foundryCaveGround from '../assets/maps/foundry-cave/ground.webp?url';
import ridgeCaveGround from '../assets/maps/ridge-cave/ground.webp?url';
import forestCaveGround from '../assets/maps/forest-cave/ground.webp?url';
import passCaveGround from '../assets/maps/pass-cave/ground.webp?url';
import gorgeCaveGround from '../assets/maps/gorge-cave/ground.webp?url';
import hiddenCaveGround from '../assets/maps/hidden-cave/ground.json';
import { OLD_MINE, STONE_GORGE } from './stoneGorge';
import { DRY_GULLY } from './dryGully';
import { SUNLIT_VILLAGE } from './sunlitVillage';
import { JORN_CELLAR } from './jornCellar';
import { GRABEN, GRABEN_BARRACKS } from './graben';
import { GRABEN_STREET } from './grabenStreet';
import { GRABEN_CAMP } from './grabenCamp';
import { PLATEAU_FOOT } from './plateauFoot';
import { NORTH_RUINS } from './northRuins';
import { NORTH_SANCTUM } from './northSanctum';
import { PILGRIM_GORGE } from './pilgrimGorge';
import type { GameMap } from './maps';

const URLS: Record<string, string> = {
  'foundry-cave': foundryCaveGround, 'ridge-cave': ridgeCaveGround,
  'forest-cave': forestCaveGround, 'pass-cave': passCaveGround, 'gorge-cave': gorgeCaveGround,
  'mind-ring': mindRingGround,
  'guild-town': field,
  'guild-night': field,
  'guild-hunt': guildHuntGround,
  [GRABEN_BARRACKS]: barracksGround,
  [JORN_CELLAR]: cellarGround,
  [STATION_OFFICE_ID]: stationOfficeGround,
  [WHITE_SPRING_INN_ID]: pilgrimInnGround, [WHITE_SPRING_HALL_ID]: townHallGround,
  [HOSPICE_WARD]: wardGround, [HOSPICE_HERB_ROOM]: herbRoomGround, [HOSPICE_PRAYER_ROOM]: prayerRoomGround, 'refugee-camp': campGround, 'in-jaeneomi-tavern': tavernGround, 'in-jaeneomi-backroom': backroomArt, 'in-jaeneomi-apothecary': apothecaryGround, home, linea, chief, clinic, hall, store, smithy, inn, 'south-field': field, 'reed-swamp': swamp, 'abandoned-foundry': foundry, 'mist-island': island, 'east-bank': eastBank, 'willow-field': willowField };
export const mapArtKey = (id: string): string => `map-art-${id}`;
const tileUrls = import.meta.glob<string>('../assets/maps/{dry-gully,east-pass,ferry-village,river-road,willow-village,pilgrim-road,pond-village,pond-backwood,west-forest,east-stream,frost-ridge-road,jaeneomi-station,messenger-post,blizzard-pass,white-spring-fork,spring-source,lily-pilgrim-road,white-spring-town,white-spring-hospice,lily-herb-garden,north-ruins-outer,north-ruins-sanctum,pilgrim-gorge,plateau-foot,graben,graben-street,graben-camp,stone-gorge,old-mine,sunlit-village,hidden-cave}/ground-*.webp', { eager: true, query: '?url', import: 'default' });
const interiorUrls = import.meta.glob<string>('../assets/maps/{ferry-village,willow-village}/interiors/rooms/*.webp', {
  eager: true, query: '?url', import: 'default',
});
interface GroundPiece { key: string; x: number; y: number; width: number; height: number }

const tiledGround = new Map(Object.entries({ [NORTH_RUINS]: northRuinsGround, [NORTH_SANCTUM]: northSanctumGround, [PILGRIM_GORGE]: gorgeGround, [PLATEAU_FOOT]: plateauGround, [GRABEN]: grabenGround, [GRABEN_STREET]: streetGround, [GRABEN_CAMP]: campGroundTiles, [STONE_GORGE]: stoneGorgeGround, [OLD_MINE]: oldMineGround, [DRY_GULLY]: dryGullyGround, [SUNLIT_VILLAGE]: sunlitVillageGround, 'hidden-cave': hiddenCaveGround, 'blizzard-pass': blizzardGround, 'white-spring-fork': forkGround, 'spring-source': springSourceGround, 'lily-pilgrim-road': lilyRoadGround, 'white-spring-town': whiteSpringTownGround, 'white-spring-hospice': whiteSpringHospiceGround, 'lily-herb-garden': herbGardenGround, 'frost-ridge-road': ridgeGround, 'jaeneomi-station': stationGround, 'messenger-post': postGround, 'east-pass': passAssets.ground, 'ferry-village': ferryGround, 'river-road': riverRoadGround, 'willow-village': willowGround, 'pilgrim-road': pilgrimRoadGround, 'pond-village': pondGround, 'pond-backwood': backwoodGround, 'west-forest': forestGround, 'east-stream': streamGround })
  .map(([id, { sourceWidth, sourceHeight, tiles }]) => {
    return [id, {
      sourceWidth, sourceHeight,
      tiles: tiles.map(({ file, ...bounds }, index) => ({
        ...bounds, key: index === 0 ? mapArtKey(id) : `${mapArtKey(id)}-${index}`,
        url: tileUrls[`../assets/maps/${id}/${file}`],
      })),
    }] as const;
  }));

/** 바닥 그림의 이름: 여러 맵이 함께 쓰는 그림이면 그 이름(groundArt) */
const groundOf = (map: GameMap) => tiledGround.get(map.groundArt ?? map.id);
/** 이 맵의 바깥 바닥 그림을 불러 둔 키 */
export const fieldArtKey = (map: GameMap): string => mapArtKey(map.groundArt ?? map.id);

export function hasCustomMapArt(map: GameMap): boolean {
  if (groundOf(map)) return true;
  const id = map.interior?.id ?? map.id;
  return Object.hasOwn(URLS, id) || !!map.indoorThreshold;
}

/** 이전 맵에 남아 있던 대형 바닥·보스 결계·무대 베이킹 텍스처를 GPU 메모리에서 해제해 모바일 VRAM 누적을 막는다. */
export function evictUnusedMapArt(scene: Phaser.Scene, keepKeys: ReadonlySet<string>): void {
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith('map-art-') && !keepKeys.has(key)) {
      scene.textures.remove(key);
    } else if (key.startsWith('boss-arena-') || key.startsWith('kargas-edge-ring-') || key.startsWith('sanctum-old-lanterns-')) {
      scene.textures.remove(key);
    }
  }
}

/** 입장하는 맵만 다운로드하고, 이전 맵의 대형 바닥 텍스처는 VRAM에서 비운다. */
export function preloadMapArt(scene: Phaser.Scene, map: GameMap): void {
  const ground = groundOf(map);
  const keep = new Set<string>();
  if (ground) {
    for (const { key } of ground.tiles) keep.add(key);
    evictUnusedMapArt(scene, keep);
    for (const { key, url } of ground.tiles) if (!scene.textures.exists(key)) scene.load.image(key, url);
    return;
  }
  const id = map.interior?.id ?? map.id;
  const key = mapArtKey(id);
  keep.add(key);
  evictUnusedMapArt(scene, keep);
  // 원화가 아직 없는 실내는 다른 방의 그림을 빌려 이 맵의 키로 불러 둔다(roomArt).
  const art = map.roomArt ?? id;
  const folder = art.startsWith('in-willow-') ? 'willow-village' : 'ferry-village';
  const url = URLS[id] ?? (map.indoorThreshold ? interiorUrls[`../assets/maps/${folder}/interiors/rooms/${art}.webp`] : undefined);
  if (map.indoorThreshold && !url) throw new Error(`Missing interior ground ${id}`);
  if (url && !scene.textures.exists(key)) scene.load.image(key, url);
}

export function fieldArtPieces(map: GameMap): readonly GroundPiece[] {
  const { left, top, right, bottom } = outdoorArtBounds(map);
  const width = right - left, height = bottom - top;
  const ground = groundOf(map);
  if (!ground) return [{ key: mapArtKey(map.id), x: left, y: top, width, height }];
  if (ground.sourceWidth !== width || ground.sourceHeight !== height) {
    throw new Error(`Map ground ${map.id} must match its ${width}×${height} world bounds`);
  }
  return ground.tiles.map(tile => ({ ...tile, x: tile.x + left, y: tile.y + top }));
}

/** A terrain image covers one world pixel per texture pixel. */
export function addGroundImage(scene: Phaser.Scene, { key, x, y, width, height }: GroundPiece) {
  const frame = scene.textures.getFrame(key);
  if (!frame || frame.cutWidth !== width || frame.cutHeight !== height) {
    throw new Error(`Map ground ${key} must be ${width}×${height} pixels`);
  }
  return scene.add.image(x, y, key).setOrigin(0).setDepth(-100).setName('map-art-background');
}

export function drawFieldArt(scene: Phaser.Scene, map: GameMap): void {
  for (const piece of fieldArtPieces(map)) {
    const image = addGroundImage(scene, piece);
    if (map.groundArt && map.groundTint !== undefined) image.setTint(map.groundTint);
  }
}
