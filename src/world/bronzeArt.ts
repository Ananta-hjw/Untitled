import type Phaser from 'phaser';
import bellCoveredUrl from '../assets/chapter2/warehouse-quest/shrine-bell-covered.webp?url';
import bellBareUrl from '../assets/chapter2/warehouse-quest/shrine-bell-uncovered.webp?url';
import bellWholeUrl from '../assets/chapter2/shrine-bell.webp?url';
import waxSackUrl from '../assets/chapter2/warehouse-quest/yellow-wax-sack.webp?url';
import ledgerUrl from '../assets/chapter2/warehouse-quest/morgan-ledger.webp?url';
import clapperMudUrl from '../assets/chapter2/warehouse-quest/clapper-in-mud.webp?url';
import coneUrl from '../assets/chapter2/warehouse-effects/vision-cone.webp?url';
import suspicionUrl from '../assets/chapter2/warehouse-effects/suspicion.webp?url';
import detectedUrl from '../assets/chapter2/warehouse-effects/detected.webp?url';
import rippleUrl from '../assets/chapter2/warehouse-effects/mud-ripple.webp?url';
import rippleData from '../assets/chapter2/warehouse-effects/mud-ripple-frames.json';
import puddleUrl from '../assets/chapter2/warehouse-effects/mud-puddle.webp?url';
import puddleData from '../assets/chapter2/warehouse-effects/mud-puddle-frames.json';
import jetUrl from '../assets/monsters/mud-maw/water-jet.webp?url';
import jetData from '../assets/monsters/mud-maw/water-jet-frames.json';

/**
 * 퀘스트 11 "사라진 청동"·12 "종의 혀"의 그림 (src/assets/chapter2/warehouse-quest, warehouse-effects, monsters/mud-maw):
 * 창고의 천 덮인 종·밀랍 자루·장부, 대장간의 천을 걷은 종(추 없음)과 추를 단 종, 늪의 진흙 속 추,
 * 숨어들기의 시야 부채꼴·?/! 아이콘, 진흙 아가리의 파고들기 물결·진흙 웅덩이·물줄기.
 */
export const BRONZE_ART = {
  bellCovered: 'bronze-bell-covered', bellBare: 'bronze-bell-bare', bellWhole: 'bronze-bell-whole',
  wax: 'bronze-wax-sack', ledger: 'bronze-ledger', clapperMud: 'bronze-clapper-mud',
  cone: 'stealth-cone', suspicion: 'stealth-suspicion', detected: 'stealth-detected',
  ripple: 'mud-ripple', puddle: 'mud-puddle', jet: 'mud-maw-jet',
} as const;

const URLS: Record<string, string> = {
  [BRONZE_ART.bellCovered]: bellCoveredUrl, [BRONZE_ART.bellBare]: bellBareUrl, [BRONZE_ART.bellWhole]: bellWholeUrl,
  [BRONZE_ART.wax]: waxSackUrl, [BRONZE_ART.ledger]: ledgerUrl, [BRONZE_ART.clapperMud]: clapperMudUrl,
  [BRONZE_ART.cone]: coneUrl, [BRONZE_ART.suspicion]: suspicionUrl, [BRONZE_ART.detected]: detectedUrl,
  [BRONZE_ART.ripple]: rippleUrl, [BRONZE_ART.puddle]: puddleUrl, [BRONZE_ART.jet]: jetUrl,
};
const SHEETS: Record<string, { frames: Array<{ name: string; x: number; y: number; w: number; h: number }> }> = {
  [BRONZE_ART.ripple]: rippleData, [BRONZE_ART.puddle]: puddleData, [BRONZE_ART.jet]: jetData,
};

/** 프레임 이름 (물결 3장, 웅덩이 3장, 물줄기 4장) */
export const RIPPLE_FRAMES = rippleData.frames.map(f => f.name);
export const PUDDLE_FRAMES = puddleData.frames.map(f => f.name);
export const JET_FRAMES = jetData.frames.map(f => f.name);
/** 물줄기 그림의 입 쪽 기준점과 한 칸의 크기 */
export const JET_FRAME = { w: jetData.frames[0].w, h: jetData.frames[0].h, originX: jetData.frames[0].originX, fps: jetData.fps };
/** 물결(가장 크게 일렁인 칸)·웅덩이 그림에서 진흙이 차지하는 크기(px): 바닥 타원의 지름을 여기에 맞춘다. */
export const MUD_ART = { ripple: { w: 342, h: 152 }, puddle: { w: 320, h: 137 } };

const MAPS = new Set(['in-ferry-morgan-warehouse', 'reed-swamp', 'in-ferry-marta-smithy']);

/** 이 그림을 쓰는 맵(창고·늪·대장간)에서만 읽는다. */
export function preloadBronzeArt(scene: Phaser.Scene, mapId: string): void {
  if (!MAPS.has(mapId)) return;
  for (const [key, url] of Object.entries(URLS)) if (!scene.textures.exists(key)) scene.load.image(key, url);
}

/** 숨어들기 화면(world/StealthStage.ts)의 시야·의심·들킴 그림만 읽는다 (광장의 뒤쫓기). */
export function preloadStealthArt(scene: Phaser.Scene): void {
  for (const key of [BRONZE_ART.cone, BRONZE_ART.suspicion, BRONZE_ART.detected]) if (!scene.textures.exists(key)) scene.load.image(key, URLS[key]!);
}

/** 여러 칸이 든 그림(물결·웅덩이·물줄기)의 칸을 등록한다. create에서 부른다. */
export function registerBronzeArt(scene: Phaser.Scene): void {
  for (const [key, sheet] of Object.entries(SHEETS)) {
    if (!scene.textures.exists(key)) continue;
    const texture = scene.textures.get(key);
    for (const f of sheet.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  }
}

/** 바닥에 놓는 소품: (x, y)가 바닥 접점, height는 화면에 그릴 높이(px). 그림 아래 여백은 originY로 맞춘다. */
export function placeBronzeProp(scene: Phaser.Scene, key: string, x: number, y: number, height: number, depth = y): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, key);
  const source = image.texture.getSourceImage() as HTMLImageElement;
  const bottom = PROP_BOTTOM[key] ?? source.height;
  const top = PROP_TOP[key] ?? 0;
  image.setOrigin(0.5, bottom / source.height).setScale(height / (bottom - top)).setDepth(depth);
  return image;
}
/** 그림 속 물건의 위·아래 끝(px): 투명 여백을 빼고 높이를 맞춘다. */
const PROP_TOP: Record<string, number> = {
  [BRONZE_ART.bellCovered]: 56, [BRONZE_ART.bellBare]: 48, [BRONZE_ART.wax]: 2, [BRONZE_ART.ledger]: 3, [BRONZE_ART.clapperMud]: 2,
};
const PROP_BOTTOM: Record<string, number> = {
  [BRONZE_ART.bellCovered]: 488, [BRONZE_ART.bellBare]: 488, [BRONZE_ART.wax]: 438, [BRONZE_ART.ledger]: 395, [BRONZE_ART.clapperMud]: 380,
};
