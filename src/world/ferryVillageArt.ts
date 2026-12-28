import Phaser from 'phaser';
import { ferryTexture } from './ferryVillage';
import type { FerryObjectId, VillageProp } from './villageLayout';

const urls = import.meta.glob<string>('../assets/maps/ferry-village/objects/*.webp', { eager: true, query: '?url', import: 'default' });

/** 물안개 나루의 건물·소품을 하나씩 따로 불러온다(각 그림이 하나의 텍스처, 프레임은 '__BASE'). only는 빌려 쓰는 맵이 쓰는 텍스처 이름 */
export function preloadFerryVillage(scene: Phaser.Scene, only?: ReadonlySet<string>): void {
  for (const [path, url] of Object.entries(urls)) {
    const id = path.slice(path.lastIndexOf('/') + 1, -'.webp'.length) as FerryObjectId;
    const key = ferryTexture(id);
    if (only && !only.has(key)) continue;
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

import innRepairedUrl from '../assets/maps/ferry-village/quest-art/leaking-roof/inn-repaired.webp?url';
import reedBundleUrl from '../assets/maps/ferry-village/quest-art/leaking-roof/reed-bundle.webp?url';
import net1Url from '../assets/maps/reed-swamp/quest-art/tangled-nets/net-1.webp?url';
import net2Url from '../assets/maps/reed-swamp/quest-art/tangled-nets/net-2.webp?url';
import net3Url from '../assets/maps/reed-swamp/quest-art/tangled-nets/net-3.webp?url';
import fisherReunionUrl from '../assets/chapter2/rescue/missing-fisher/dock-reunion.webp?url';
import kiteUrl from '../assets/chapter2/ux/kite.webp?url';
import muddyBellUrl from '../assets/maps/reed-swamp/quest-art/muddy-brass-bell.webp?url';
import trail1Url from '../assets/chapter2/ux/barefoot-trail-1.webp?url';
import trail2Url from '../assets/chapter2/ux/barefoot-trail-2.webp?url';
import bronzeShardUrl from '../assets/chapter2/ux/bronze-shard.webp?url';
import herb1Url from '../assets/chapter2/ux/pass-herb-1.webp?url';
import herb2Url from '../assets/chapter2/ux/pass-herb-2.webp?url';

/** 서브 퀘스트 "새는 지붕"을 끝낸 뒤의 나루 여관 그림 (원래 여관 그림과 같은 크기) */
export const FERRY_INN_REPAIRED = 'ferry-inn-repaired';
export const FISHER_REUNION_ART = 'ferry-fisher-reunion';

/** 살펴보기 자리에 놓이는 퀘스트 소품 그림을 그 맵에서만 읽는다 (story/chapterTwo.ts STORY_SPOT_ART의 키). */
export function preloadStorySpotArt(scene: Phaser.Scene, map: string): void {
  const art: Array<[string, string]> = map === 'reed-swamp'
    ? [['quest-reed-bundle', reedBundleUrl], ['quest-net-1', net1Url], ['quest-net-2', net2Url], ['quest-net-3', net3Url],
      ['quest-reed-kite', kiteUrl], ['quest-muddy-brass-bell', muddyBellUrl]]
    : map === 'ferry-village' ? [[FERRY_INN_REPAIRED, innRepairedUrl], ['quest-barefoot-1', trail1Url],
      ['quest-barefoot-2', trail2Url], ['quest-bronze-shard', bronzeShardUrl], [FISHER_REUNION_ART, fisherReunionUrl]]
      : map === 'east-pass' ? [['quest-pass-herb-1', herb1Url], ['quest-pass-herb-2', herb2Url]] : [];
  for (const [key, url] of art) if (!scene.textures.exists(key)) scene.load.image(key, url);
}

const interiorUrls = import.meta.glob<string>('../assets/maps/ferry-village/interiors/props/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export function preloadFerryInterior(scene: Phaser.Scene, props: readonly VillageProp[]): void {
  const loaded = new Set<string>();
  for (const { frame, texture } of props) {
    if (!texture?.startsWith('ferry-') || loaded.has(texture) || scene.textures.exists(texture)) continue;
    const url = interiorUrls[`../assets/maps/ferry-village/interiors/props/${frame}.webp`]
      ?? urls[`../assets/maps/ferry-village/objects/${frame}.webp`];
    if (!url) throw new Error(`Missing ferry interior prop ${frame}`);
    scene.load.image(texture, url);
    loaded.add(texture);
  }
}

/** 강 위 안개 한 덩이: 강의 가로 범위(x) 안에서 천천히 오르내리며 흘러간다. */
interface FogPuff { image: Phaser.GameObjects.Image; x: number; y: number; drift: number; phase: number; alpha: number }

export const FOG_TEXTURE = 'ferry-river-fog';

/** 부드러운 안개 덩이 텍스처(가운데가 짙고 가장자리로 사라지는 원)를 한 번 만든다. */
export function ensureFogTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(FOG_TEXTURE)) return;
  const size = 256, texture = scene.textures.createCanvas(FOG_TEXTURE, size, size)!, ctx = texture.context;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [stop, alpha] of [[0, 1], [0.35, 0.7], [0.7, 0.22], [1, 0]]) gradient.addColorStop(stop, `rgba(235, 242, 245, ${alpha})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  texture.refresh();
}
/** 강물이 시작되는 x (걸을 수 있는 강둑의 동쪽 끝 너머) */
const RIVER_LEFT = 3150;
/** 사람·건물(깊이 = 발 y, 최대 3200)보다 위, 조명과 화면 효과(5000)보다 아래 */
const DEPTH_FOG = 3400;

/**
 * 물안개 나루의 강 위 안개. 낮에도 강 위에만 엷게 걸려 있다(docs/story-chapter2.md: "해가 떴는데도 강 위에 안개가 걸려 있어").
 * 부드러운 안개 덩이 몇 개를 처음에 만들어 두고 게임 시계로 움직이므로, 일시정지·대화 중에는 멈춘다.
 */
export class FerryScenery {
  private readonly puffs: FogPuff[] = [];

  constructor(scene: Phaser.Scene) {
    ensureFogTexture(scene);
    // 강을 따라 위에서 아래로 줄지어 둔다. 크기·짙기·흐름을 조금씩 다르게.
    for (let i = 0; i < 14; i++) {
      // 강둑 가까이(잔교·배가 보이는 곳)에 더 많이 걸리게, 강 서쪽 2/3 안에 둔다.
      const x = RIVER_LEFT + 150 + ((i * 577) % 1100);
      const y = 120 + i * 225;
      const alpha = 0.32 + (i % 3) * 0.07;
      const image = scene.add.image(x, y, FOG_TEXTURE).setDisplaySize(1100 + (i % 4) * 180, 420 + (i % 3) * 70)
        .setAlpha(alpha).setDepth(DEPTH_FOG).setName('ferry-river-fog');
      this.puffs.push({ image, x, y, drift: 18 + (i % 5) * 7, phase: i * 1.7, alpha });
    }
  }

  update(time: number): void {
    const t = time / 1000;
    for (const p of this.puffs) {
      // 강물 따라 아래로 아주 천천히 흐르고, 좌우로 숨 쉬듯 흔들린다.
      const y = ((p.y + t * p.drift) % 3400) - 100;
      p.image.setPosition(p.x + Math.sin(t / 7 + p.phase) * 60, y)
        .setAlpha(p.alpha * (0.85 + 0.15 * Math.sin(t / 5 + p.phase)));
    }
  }
}

