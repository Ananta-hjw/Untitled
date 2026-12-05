import type { GameMap } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { FoundryPropId, VillageProp } from './villageLayout.ts';

/**
 * 버려진 주물터 (2장 퀘스트 10 "마르타의 노래", docs/story-chapter2.md).
 * 나루 북쪽 끝 흙길에서 강 상류로 올라온 곳이다. 남쪽 가운데로 들어와 얕은 여울을 건너면
 * 마당 한가운데에 녹슨 거푸집, 북동쪽에 무너진 가마, 동쪽에 노래가 새겨진 벽이 있다.
 * 바닥은 3432×2288 원화 한 장(src/assets/maps/abandoned-foundry/ground.png)이고, 소품은 따로 올린다
 * (tools/build_foundry_assets.py). 개울은 여울(가운데의 얕은 곳)만 건널 수 있다.
 * 메트로배니아 설계(docs/metroidvania-design.md 4-2): 가마 뒤에는 훗날 파쇄 일격으로 여는 금 간 벽이 있다.
 */

const WIDTH = 3432;
const HEIGHT = 2288;

/** 나루에서 올라오면 서는 자리: 남쪽 가운데 흙길, 여울 아래 */
export const FOUNDRY_ENTRY = { x: 1690, y: 2060 };
/** 주물터에서 나루로 내려가면 서는 자리: 나루 북쪽 끝 흙길 */
export const FERRY_FROM_FOUNDRY = { x: 2975, y: 330 };

export const foundryTexture = (name: FoundryPropId): string => `foundry-${name}`;

/** 검은 무리의 발자국은 개울 둑을 따라 에반이 목격한 본류의 여울로 이어진다. */
export const FORD_TRACKS = { x: 1760, y: 1790 };
/** 시아의 머리끈과 같은 색의 실이 걸린 물가 바위 */
export const SIA_THREAD_ROCK = { x: 1330, y: 1730 };
/** 노래가 새겨진 벽 */
export const SONG_WALL = { x: 2640, y: 1230 };
export const FOUNDRY_KILN = { x: 2520, y: 700 };
/** 가마 굴뚝 옆으로 균열이 보이는 바닥 접점 */
export const FOUNDRY_KILN_BACK = { x: 2280, y: 420 };
const CRACKED_WALL_ID = 'foundry-cracked-wall';

const art = (name: FoundryPropId, x: number, y: number, width: number, extra: Partial<VillageProp> = {}): VillageProp =>
  ({ frame: name, texture: foundryTexture(name), x, y, width, ...extra });

const props: VillageProp[] = [
  art('collapsed-kiln', FOUNDRY_KILN.x, FOUNDRY_KILN.y, 400, { footprint: { rx: 165, ry: 58 } }),
  { id: CRACKED_WALL_ID, frame: 'cracked-wall', texture: 'foundry-cracked-wall-closed',
    ...FOUNDRY_KILN_BACK, width: 390, footprint: { rx: 177, ry: 38, offsetY: -16, shape: 'rect' } },
  art('song-wall', SONG_WALL.x, SONG_WALL.y, 440, { footprint: { rx: 205, ry: 34 } }),
  // 마당 가운데 녹슨 거푸집 세 덩이
  art('mold-1', 1480, 930, 190, { footprint: { rx: 72, ry: 30 } }),
  art('mold-2', 1760, 1010, 210, { footprint: { rx: 82, ry: 30 } }),
  art('mold-3', 1600, 1180, 210, { footprint: { rx: 82, ry: 30 } }),
  // 바닥에 찍힌 발자국은 사람 아래에 그린다.
  art('ford-beast-tracks', FORD_TRACKS.x, FORD_TRACKS.y, 330, { depth: -50 }),
  art('sia-thread-rock', SIA_THREAD_ROCK.x, SIA_THREAD_ROCK.y, 120, { footprint: { rx: 46, ry: 20 } }),
  // 가장자리로 돌아오는 숲과 덤불
  ...[[260, 330], [700, 220], [3200, 360], [3250, 900], [300, 1250], [3150, 2150], [250, 2150]].map(([x, y]): VillageProp =>
    ({ frame: 'pine', x, y, width: 250, footprint: { rx: 30, ry: 20 } })),
  ...[[980, 420], [3000, 1150], [600, 1500]].map(([x, y]): VillageProp =>
    ({ frame: 'boulders', x, y, width: 180, footprint: { rx: 76, ry: 30 } })),
  ...[[1150, 1500], [2150, 1500], [900, 2050], [2500, 2080]].map(([x, y]): VillageProp =>
    ({ frame: 'shrub', x, y, width: 110, footprint: { rx: 44, ry: 19 } })),
];

/**
 * 개울: 여울(x 1290~2200) 양옆을 막는다. 바닥 원화의 물빛을 따라 잰 사각형들이다.
 * 사각형 끝을 조금씩 겹쳐 틈이 생기지 않게 했다.
 */
const STREAM: Obstacle[] = [
  { x: 210, y: 1760, rx: 230, ry: 90, shape: 'rect' },
  { x: 620, y: 1850, rx: 210, ry: 115, shape: 'rect' },
  { x: 1050, y: 1830, rx: 245, ry: 100, shape: 'rect' },
  { x: 2420, y: 1690, rx: 200, ry: 90, shape: 'rect' },
  { x: 2760, y: 1630, rx: 160, ry: 135, shape: 'rect' },
  { x: 3060, y: 1505, rx: 160, ry: 175, shape: 'rect' },
  { x: 3330, y: 1400, rx: 130, ry: 105, shape: 'rect' },
];

export const ABANDONED_FOUNDRY: GameMap = {
  id: 'abandoned-foundry',
  name: '버려진 주물터',
  hint: '버려진 주물터 · 보랏빛 물방울 버섯이 둥지를 틀었습니다',
  artBounds: { left: 0, top: 0, right: WIDTH, bottom: HEIGHT },
  bounds: { left: 90, top: 140, right: 3340, bottom: 2240 },
  props,
  buildings: [],
  npcs: [],
  obstacles: STREAM,
  spawn: FOUNDRY_ENTRY,
  enemies: [
    { key: 'foundry-waterdrop-mushroom', x: 1150, y: 760 },
    { key: 'foundry-waterdrop-mushroom', x: 2050, y: 620 },
    { key: 'foundry-waterdrop-mushroom', x: 2150, y: 1180 },
    { key: 'foundry-waterdrop-mushroom', x: 1000, y: 1250 },
    { key: 'foundry-waterdrop-mushroom', x: 1900, y: 1400 },
  ],
  exits: [
    { to: 'ferry-village', zone: { left: 1480, top: 2170, right: 1900, bottom: HEIGHT }, arrive: FERRY_FROM_FOUNDRY,
      label: '▼ 물안개 나루', labelAt: { x: 1690, y: 2150 } },
  ],
  interactables: [{
    id: CRACKED_WALL_ID, x: FOUNDRY_KILN_BACK.x, y: FOUNDRY_KILN_BACK.y + 57, radius: 98, markerHeight: 290,
    inspect: { label: '금 간 벽', text: '그을린 벽돌 사이로 깊은 금이 나 있다. 틈새에서 차가운 바람이 샌다.' },
  }],
};
