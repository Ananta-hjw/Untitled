// 4장 메인 2 「역참의 정보상」의 맵 연출 (docs/story-chapter4.md): 재너미 역참, 주막과 뒷방, 전령 초소 언덕.
// 역참의 수레 셋은 페른의 수레 그림을 빌리고, 수레를 이끄는 사람이 고드가 내준 자리로 걸어가면 수레도 따라간다.
// 초소의 무너진 돌담과 전언 상자, 두더지 굴은 아직 그림이 없어 코드로 그린다(담이 막는 자리는 맵의 장애물이다).
import type Phaser from 'phaser';
import fernCartRepairedUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import { preloadNpcs } from '../../entities/Npc';
import {
  CHAPTER_FOUR_CAST, STATION_FAMILIES, STATION_WALKERS, columnAtStation, familySpot, messageBoxThere, postOpen, stationCartAt,
} from '../../story/chapterFour';
import { columnLeftStation } from '../../story/frostCart';
import { STATION_CART_WIDTH } from '../jaeneomiStation';
import { MESSAGE_BOX, POST_BREACH, POST_WALLS } from '../messengerPost';
import { loadStageImage, placeCart, syncChapterFourPeople } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'fern-cart-repaired';
/** 자리로 걸어가는 빠르기 (수레를 끌고 가니 조금 느리다) */
const WALK_SPEED = .8;

/** 그림을 불러 둘 사람들 (역참의 실내 맵에서도 쓴다) */
export const STATION_PEOPLE: StageDefinition = {
  id: 'station-people',
  preload(scene) { preloadNpcs(scene, [...CHAPTER_FOUR_CAST]); },
  create(ctx) {
    return { sync: () => syncChapterFourPeople(ctx) } satisfies MapStage;
  },
};

/** 재너미 역참: 행렬의 수레 셋, 수레를 자리로 이끄는 사람들, 초소 언덕으로 오르는 북쪽 길 막기 */
export const STATION_STAGE: StageDefinition = {
  id: 'jaeneomi-station',
  preload(scene) {
    loadStageImage(scene, CART, fernCartRepairedUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const carts = STATION_FAMILIES.map((_, i) =>
      placeCart(ctx.scene, CART, { ...stationCartAt(ctx.quests, i), width: STATION_CART_WIDTH, flip: i === 1 }, `station-cart-${i}`));
    const walks = (def: { id: string }) => (STATION_WALKERS.has(def.id as never) ? WALK_SPEED : undefined);
    let defsShown = false;
    const placeCarts = () => {
      STATION_FAMILIES.forEach((id, i) => {
        const cart = carts[i];
        if (!cart) return;
        const npc = ctx.npcById(id);
        const spot = familySpot(ctx.quests, i);
        const at = stationCartAt(ctx.quests, i);
        // 사람이 걸어가는 동안은 수레가 사람 뒤를 따라간다(사람과 수레의 간격은 처음과 끝이 같다).
        const p = npc && ctx.isLeaving(npc) ? { x: npc.x - (spot.x - at.x), y: npc.y - (spot.y - at.y) } : at;
        // 메인 3: 행렬이 눈보라 고개로 떠나면 수레도 없다.
        cart.setPosition(p.x, p.y).setDepth(p.y).setVisible(columnAtStation(ctx.quests) && !columnLeftStation(ctx.quests));
      });
    };
    const sync = () => {
      syncChapterFourPeople(ctx, walks);
      defsShown = true;
      placeCarts();
    };
    return {
      sync,
      update() {
        if (!defsShown || ctx.previewing || !columnAtStation(ctx.quests) || columnLeftStation(ctx.quests)) return;
        placeCarts();
        // 새 자리까지 걸어간 사람은 그 자리에 다시 선다.
        if (STATION_FAMILIES.some(id => !ctx.npcById(id)) || !ctx.npcById('pio')) syncChapterFourPeople(ctx, walks);
      },
      exitBlock: (exit, quests) => exit.to === 'messenger-post' && !postOpen(quests)
        ? '전령 초소 언덕에 오를 일은 아직 없다'
        // 메인 3: 행렬과 함께 떠나기 전(브람과 첫 대화 전)에는 눈보라 고개로 가지 않는다.
        : exit.to === 'blizzard-pass' && !columnLeftStation(quests)
          ? '눈보라 고개는 행렬과 함께 넘는다'
          : undefined,
      destroy: () => { for (const c of carts) c?.destroy(); },
    } satisfies MapStage;
  },
};

/** 전령 초소 언덕: 무너진 돌담, 동쪽 틈 앞의 두더지 굴, 초소 마당의 전언 상자 */
export const POST_STAGE: StageDefinition = {
  id: 'messenger-post',
  create(ctx) {
    const { scene } = ctx;
    const objects: Phaser.GameObjects.GameObject[] = POST_WALLS.map((wall, i) => drawWall(scene, wall, i));
    objects.push(drawMoleHoles(scene));
    const box = drawMessageBox(scene);
    objects.push(box);
    const syncBox = () => box.setVisible(messageBoxThere(ctx.quests));
    syncBox();
    return {
      sync: syncBox,
      destroy: () => { for (const o of objects) o.destroy(); },
    } satisfies MapStage;
  },
};

/** 돌담 한 칸: 앞면(아래)과 윗면, 그리고 쌓은 돌의 줄눈 */
function drawWall(scene: Phaser.Scene, wall: { x: number; y: number; rx: number; ry: number }, i: number): Phaser.GameObjects.Graphics {
  const left = wall.x - wall.rx, right = wall.x + wall.rx, top = wall.y - wall.ry, bottom = wall.y + wall.ry;
  const g = scene.add.graphics().setDepth(bottom).setName(`post-wall-${i}`);
  const height = 70;
  g.fillStyle(0x000000, .16).fillRect(left, bottom - 6, right - left, 16);
  g.fillStyle(0x7c7871, 1).fillRect(left, top - height, right - left, bottom - top + height);
  g.fillStyle(0x9a958c, 1).fillRect(left, top - height, right - left, Math.min(18, bottom - top + height));
  g.lineStyle(2, 0x5f5b55, .7);
  for (let y = top - height + 26; y < bottom; y += 22) g.lineBetween(left, y, right, y);
  g.fillStyle(0xf3f6f8, .85).fillRect(left, top - height - 6, right - left, 8);
  return g;
}

/** 무너진 동쪽 담 둘레에 줄지어 솟은 두더지 흙더미 */
function drawMoleHoles(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-40).setName('post-mole-holes');
  const holes = [
    { x: POST_BREACH.x + 70, y: POST_BREACH.bottom + 30 }, { x: POST_BREACH.x + 200, y: POST_BREACH.bottom + 120 },
    { x: POST_BREACH.x + 120, y: POST_BREACH.top - 90 }, { x: POST_BREACH.x - 60, y: POST_BREACH.bottom + 230 },
    { x: POST_BREACH.x + 330, y: POST_BREACH.bottom + 260 },
  ];
  for (const h of holes) {
    g.fillStyle(0x6b5a48, .9).fillEllipse(h.x, h.y, 86, 34);
    g.fillStyle(0x2c241c, 1).fillEllipse(h.x, h.y + 2, 40, 16);
    g.fillStyle(0xf3f6f8, .7).fillEllipse(h.x - 18, h.y - 10, 30, 8);
  }
  return g;
}

/** 쇠테를 두른 전언 상자 (쓰러진 선반 밑) */
function drawMessageBox(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const { x, y } = MESSAGE_BOX;
  const g = scene.add.graphics().setDepth(y).setName('post-message-box');
  g.fillStyle(0x000000, .2).fillEllipse(x, y, 90, 22);
  g.fillStyle(0x6d4a2e, 1).fillRect(x - 36, y - 46, 72, 44);
  g.fillStyle(0x8a6240, 1).fillRect(x - 36, y - 52, 72, 12);
  g.fillStyle(0x4b4b50, 1).fillRect(x - 36, y - 34, 72, 5).fillRect(x - 4, y - 52, 8, 50);
  g.fillStyle(0xd9c27a, 1).fillCircle(x, y - 24, 5);
  // 쓰러진 선반
  g.fillStyle(0x5a3b24, 1).fillRect(x - 70, y - 70, 140, 12);
  return g;
}
