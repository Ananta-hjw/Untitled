// 16장의 원화와 소품 (원화 목록은 docs/story-part4.md의 「맵과 그림」). 무대는 쓸 그림만 loadSparrowArt로 부른다.
import type Phaser from 'phaser';
import sheetInk from '../../assets/chapter16/sparrow-memos/ink.webp?url';
import memoFirst from '../../assets/chapter16/sparrow-memos/memo-1.webp?url';
import memoSecond from '../../assets/chapter16/sparrow-memos/memo-2.webp?url';
import memoThird from '../../assets/chapter16/sparrow-memos/memo-3.webp?url';
import memoOverlaid from '../../assets/chapter16/sparrow-memos/overlaid.webp?url';
import sheetPaper from '../../assets/chapter16/sparrow-memos/paper.webp?url';
import climbFirst from '../../assets/chapter16/gully/climb-1.webp?url';
import climbSecond from '../../assets/chapter16/gully/climb-2.webp?url';
import climbThird from '../../assets/chapter16/gully/climb-3.webp?url';
import coverShadow from '../../assets/chapter16/gully/cover-shadow.webp?url';
import footprints from '../../assets/chapter16/gully/footprints.webp?url';
import wallDust from '../../assets/chapter16/gully/wall-dust.webp?url';
import clerkRunFirst from '../../assets/chapter16/props/clerk-run-a.webp?url';
import clerkRunSecond from '../../assets/chapter16/props/clerk-run-b.webp?url';
import deliveryMap from '../../assets/chapter16/props/delivery-map.webp?url';
import heroYoke from '../../assets/chapter16/props/hero-yoke.webp?url';
import heroYokeStepFirst from '../../assets/chapter16/props/hero-yoke-step-a.webp?url';
import heroYokeStepSecond from '../../assets/chapter16/props/hero-yoke-step-b.webp?url';
import traceMap from '../../assets/chapter16/props/trace-map.webp?url';
import windowFlower from '../../assets/chapter16/props/window-flower.webp?url';
import footprintDetail from '../../assets/chapter16/scenes/footprint-detail.webp?url';
import journalFound from '../../assets/chapter16/scenes/journal-found.webp?url';
import journalOpen from '../../assets/chapter16/scenes/journal-open.webp?url';
import notebook from '../../assets/chapter16/scenes/notebook.webp?url';
import brokenStairs from '../../assets/maps/dry-gully/broken-stairs.webp?url';
import entranceClosed from '../../assets/maps/dry-gully/entrance-closed.webp?url';
import entranceOpen from '../../assets/maps/dry-gully/entrance-open.webp?url';
import ledge from '../../assets/maps/dry-gully/ledge.webp?url';
import type { Point } from '../maps';
import { loadStageImage } from './frostRidge';

const art = (id: string, url: string) => ({ key: `chapter16-${id}`, url });
export const SPARROW_ART = {
  sheetPaper: art('sheet-paper', sheetPaper), sheetInk: art('sheet-ink', sheetInk),
  memoFirst: art('memo-1', memoFirst), memoSecond: art('memo-2', memoSecond), memoThird: art('memo-3', memoThird), memoOverlaid: art('memo-overlaid', memoOverlaid),
  climbFirst: art('climb-1', climbFirst), climbSecond: art('climb-2', climbSecond), climbThird: art('climb-3', climbThird),
  coverShadow: art('cover-shadow', coverShadow), footprints: art('footprints', footprints), wallDust: art('wall-dust', wallDust),
  clerkRunFirst: art('clerk-run-1', clerkRunFirst), clerkRunSecond: art('clerk-run-2', clerkRunSecond),
  deliveryMap: art('delivery-map', deliveryMap), traceMap: art('trace-map', traceMap),
  heroYoke: art('hero-yoke', heroYoke), heroYokeStepFirst: art('hero-yoke-step-1', heroYokeStepFirst), heroYokeStepSecond: art('hero-yoke-step-2', heroYokeStepSecond),
  windowFlower: art('window-flower', windowFlower),
  footprintDetail: art('footprint', footprintDetail), journalFound: art('journal-found', journalFound), journalOpen: art('journal-open', journalOpen), notebook: art('notebook', notebook),
  brokenStairs: art('broken-stairs', brokenStairs), entranceClosed: art('entrance-closed', entranceClosed), entranceOpen: art('entrance-open', entranceOpen), ledge: art('ledge', ledge),
} as const;
export type SparrowArtId = keyof typeof SPARROW_ART;

export function loadSparrowArt(scene: Phaser.Scene, ...ids: readonly SparrowArtId[]): void {
  for (const id of ids) loadStageImage(scene, SPARROW_ART[id].key, SPARROW_ART[id].url);
}

/** 대사 창에 크게 보이는 장면 그림 (ui/DialogueBox.ts). 그 대사가 나오는 무대가 미리 부른다. journal-open은 베개 밑에서 일기장을 꺼내는 그림, journal-found는 날짜를 짚는 그림 */
export const SPARROW_ILLUSTRATIONS = {
  'chapter16-footprint': SPARROW_ART.footprintDetail,
  'chapter16-journal-found': SPARROW_ART.journalFound,
  'chapter16-journal-open': SPARROW_ART.journalOpen,
  'chapter16-notebook': SPARROW_ART.notebook,
} as const;

/** 원화 한 장을 정한 너비로, 발을 기준으로 놓는다 */
export function placeSparrowArt(scene: Phaser.Scene, id: SparrowArtId, { x, y }: Point, width: number, depth: number, name: string): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, SPARROW_ART[id].key).setOrigin(0.5, 1).setDepth(depth).setName(name);
  return image.setScale(width / image.width);
}

/** 물지게 원화에서 물통 둘만 잘라 쓴다 (시온이 메지 않고 비탈 아래에 세워 둔 모습) */
const PAILS = [{ frame: 'pail-left', x: 0, y: 252, w: 104, h: 104, at: -42 }, { frame: 'pail-right', x: 288, y: 252, w: 104, h: 104, at: 42 }] as const;
const PAIL_WIDTH = 46;

/** 비탈 아래 세워 둔 물지게: 막대와 물통 둘 */
export function placeWaterYoke(scene: Phaser.Scene, { x, y }: Point): Phaser.GameObjects.Container {
  const texture = scene.textures.get(SPARROW_ART.heroYoke.key), pole = scene.add.graphics();
  pole.fillStyle(0x000000, 0.22).fillEllipse(0, 1, 142, 20).lineStyle(6, 0x7a5630).lineBetween(-64, -46, 64, -52);
  const pails = PAILS.map(({ frame, x: fx, y: fy, w, h, at }) => {
    if (!texture.has(frame)) texture.add(frame, 0, fx, fy, w, h);
    return scene.add.image(at, 2, texture.key, frame).setOrigin(0.5, 1).setDisplaySize(PAIL_WIDTH, PAIL_WIDTH * h / w);
  });
  return scene.add.container(x, y, [pole, ...pails]).setDepth(y).setName('camp-water-yoke');
}

const LEDGE_WIDTH = 190;

/** 비탈의 바위 턱: 깨기 전에는 금이 비치는 낮은 바위 뿌리이고, 파쇄 일격이 깎으면 솟아오른다 */
export class RockLedge {
  private readonly rock: Phaser.GameObjects.Image;
  private readonly crack: Phaser.GameObjects.Graphics;
  private raised = false;

  constructor(scene: Phaser.Scene, { x, y }: Point, name: string) {
    this.rock = placeSparrowArt(scene, 'ledge', { x, y: y + 24 }, LEDGE_WIDTH, y + 10, name);
    this.rock.setScale(this.rock.scaleX, this.rock.scaleX * 0.5).setTint(0xb9b2a6);
    this.crack = scene.add.graphics({ x, y }).setDepth(y + 11).setName(`${name}-crack`);
    this.crack.lineStyle(4, 0xf0cf8a, 0.75).beginPath().moveTo(-52, 8).lineTo(-18, 0).lineTo(8, 9).lineTo(50, -6).strokePath();
  }

  get built(): boolean { return this.raised; }

  raise(): void {
    this.raised = true;
    this.crack.setVisible(false);
    this.rock.clearTint().setScale(this.rock.scaleX);
  }

  destroy(): void { this.rock.destroy(); this.crack.destroy(); }
}
