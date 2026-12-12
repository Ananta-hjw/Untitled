// 4장 메인 3 「서리 수레」의 맵 연출 (docs/story-chapter4.md): 눈보라 고개와 하얀 샘 갈림길.
// 수레(눈사태 길의 앞 수레, 여울에서 기다리는 수레, 처진 오르사의 수레, 서리 수레, 갈림길의 수레)는 페른의 수레 그림을,
// 고개 마루와 갈림길 쉼터의 모닥불은 연못골 모닥불 그림을 빌린다. 얼어붙은 개울, 눈사태, 하겔의 기술은 아직 그림이 없어 코드로 그린다.
// 눈사태 길과 하겔의 시험은 Phaser를 쓰지 않는 싸움(encounters/AvalancheRoad.ts, HagelTrial.ts)이 매 프레임 넘기는 모습을 여기서 그린다
// (world/blizzardPainter.ts).
import type Phaser from 'phaser';
import fernCartRepairedUrl from '../../assets/village/rowen/fern-cart-repaired.webp?url';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import fireData from '../../assets/maps/pond-village/odel-campfire-frames.json';
import { DEPTH_LIGHTING, WORLD_HEIGHT, WORLD_WIDTH } from '../../config';
import { HAGEL } from '../../combat/hagelTrial';
import { preloadNpcs } from '../../entities/Npc';
import { CHAPTER_FOUR_CAST } from '../../story/chapterFour';
import { AVALANCHE } from '../../story/avalancheRoad';
import {
  FORK_REST_SPOT, blizzardThick, columnAtFord, columnAtFork, fordBlocked, fordRoped, forkOpen, forkRestOpen, frostCartStands,
  orsaCartStuck, passFireLit,
} from '../../story/frostCart';
import {
  AVALANCHE_ZONES, CART_GUARD_MARK, FORD, FORD_ROPE, FORD_THIN_ICE, FROST_CART, FROZEN_STREAM, ORSA_STUCK_CART, PASS_FIRE,
} from '../blizzardPass';
import type { AvalancheView, BlizzardPainter, TrialView } from '../blizzardPainter';
import { FORK_CARTS, FORK_SHELTER } from '../whiteSpringFork';
import type { Point } from '../maps';
import { loadStageImage, placeCart, syncChapterFourPeople } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'fern-cart-repaired';
const FIRE = 'pond-campfire';
/** 여울 서쪽 기슭에서 기다리는 행렬의 수레 둘 (단계 2~4) */
const FORD_CARTS = [{ x: 1250, y: 1560, width: 240 }, { x: 1380, y: 1820, width: 240, flip: true }] as const;
/** 눈발: 화면을 덮는 눈송이 수 (평소, 눈보라) */
const FLAKES = { calm: 46, thick: 130 } as const;

/** 모닥불 그림 하나 (불 붙은 칸) */
function placeFire(scene: Phaser.Scene, at: Point, name: string): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(FIRE)) return undefined;
  const texture = scene.textures.get(FIRE);
  for (const f of fireData.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  const lit = fireData.frames[1]!;
  return scene.add.image(at.x, at.y, FIRE, lit.name).setOrigin(lit.originX, lit.originY).setDepth(at.y).setScale(.36).setName(name);
}

/** 눈사태 길·하겔의 시험을 그리는 연출 (장면은 StageHost.get(BLIZZARD_STAGE)로 받아 싸움에 넘긴다) */
export interface BlizzardStage extends MapStage, BlizzardPainter {}

/** 눈보라 고개: 얼어붙은 개울과 여울, 비탈의 눈더미, 행렬의 수레, 서리 수레, 고개 마루 모닥불, 눈발 */
export const BLIZZARD_STAGE: StageDefinition<BlizzardStage> = {
  id: 'blizzard-pass',
  preload(scene) {
    loadStageImage(scene, CART, fernCartRepairedUrl);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const { scene } = ctx;
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = [];
    objects.push(drawSnowCover(scene, .8), drawStream(scene, fordRoped(ctx.quests)), drawSlopes(scene));
    // 밧줄을 걸기 전의 얇은 얼음은 건널 수 없다(밧줄을 걸면 맵을 다시 열어 없앤다: story/talkScenes.ts).
    if (fordBlocked(ctx.quests)) ctx.addObstacles([{ ...FORD_THIN_ICE }]);
    const fordCarts = FORD_CARTS.map((c, i) => placeCart(scene, CART, c, `blizzard-ford-cart-${i}`));
    const orsaCart = placeCart(scene, CART, { ...ORSA_STUCK_CART, flip: true }, 'blizzard-orsa-cart');
    orsaCart?.setAngle(-6);
    const frostCart = placeCart(scene, CART, FROST_CART, 'blizzard-frost-cart');
    frostCart?.setTint(0xcfe6f7);
    const frostScale = frostCart?.scale ?? 1;
    const leadCart = placeCart(scene, CART, { x: 0, y: 0, width: 230 }, 'blizzard-lead-cart')?.setVisible(false);
    const fire = placeFire(scene, PASS_FIRE, 'blizzard-pass-fire');
    objects.push(...fordCarts, orsaCart, frostCart, leadCart, fire);
    const ground = scene.add.graphics().setDepth(-30).setName('blizzard-ground-fx');
    const upright = scene.add.graphics().setName('blizzard-upright-fx');
    const snow = scene.add.graphics().setDepth(DEPTH_LIGHTING - 10).setName('blizzard-snow');
    objects.push(ground, upright, snow);
    let avalanche: AvalancheView | undefined;
    let trial: TrialView | undefined;
    let crumbleAt: number | undefined;

    const syncProps = () => {
      for (const c of fordCarts) c?.setVisible(columnAtFord(ctx.quests));
      orsaCart?.setVisible(orsaCartStuck(ctx.quests));
      frostCart?.setVisible(frostCartStands(ctx.quests) && crumbleAt === undefined);
      fire?.setVisible(passFireLit(ctx.quests));
    };
    syncProps();

    const redraw = (now: number) => {
      ground.clear();
      upright.clear();
      if (avalanche) drawAvalanche(ground, upright, leadCart, avalanche);
      else leadCart?.setVisible(false);
      if (trial) drawTrial(ground, upright, frostCart, frostScale, trial);
      if (crumbleAt !== undefined && frostCart) {
        const t = Math.min(1, (now - crumbleAt) / 1400);
        frostCart.setVisible(t < 1).setAlpha(1 - t).setScale(frostScale * (1 + t * .08));
        drawFrostDust(upright, t);
      }
    };

    const stage: BlizzardStage = {
      sync: () => { syncChapterFourPeople(ctx); syncProps(); },
      update(now) {
        redraw(now);
        drawSnow(snow, scene.cameras.main.worldView, now, blizzardThick(ctx.quests));
      },
      exitBlock: (exit, quests) => exit.to === 'white-spring-fork' && !forkOpen(quests)
        ? '행렬과 함께 고개를 마저 넘는다'
        : undefined,
      avalanche(view) { avalanche = view; },
      trial(view) { trial = view; },
      crumbleFrostCart(now) { crumbleAt ??= now; },
      destroy: () => { for (const o of objects) o?.destroy(); },
    };
    return stage;
  },
};

/** 하얀 샘 갈림길: 북동쪽 길 어귀에 선 행렬의 수레, 일이 끝난 뒤의 쉼터 모닥불과 "쉬기" 자리 */
export const FORK_STAGE: StageDefinition = {
  id: 'white-spring-fork',
  preload(scene) {
    loadStageImage(scene, CART, fernCartRepairedUrl);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const { scene } = ctx;
    const carts = FORK_CARTS.map((c, i) => placeCart(scene, CART, c, `fork-cart-${i}`));
    const fire = placeFire(scene, { x: FORK_SHELTER.x, y: FORK_SHELTER.y }, 'fork-shelter-fire');
    const snow = scene.add.graphics().setDepth(DEPTH_LIGHTING - 10).setName('fork-snow');
    const cover = drawSnowCover(scene, .62);
    const sync = () => {
      for (const c of carts) c?.setVisible(columnAtFork(ctx.quests));
      fire?.setVisible(forkRestOpen(ctx.quests));
    };
    sync();
    return {
      sync: () => { syncChapterFourPeople(ctx); sync(); },
      update: now => drawSnow(snow, scene.cameras.main.worldView, now, false),
      // 갈림길 쉼터는 메인 3을 마친 뒤에 연다(사람 없이 그 자리의 "쉬기"로 쉰다).
      spots: quests => forkRestOpen(quests) ? [{ ...FORK_REST_SPOT }] : [],
      destroy: () => { for (const o of [...carts, fire, snow, cover]) o?.destroy(); },
    } satisfies MapStage;
  },
};

// ---------------------------------------------------------------- 고정 그림

/**
 * 눈 덮개: 함께 쓰는 풀밭 바닥 위에 눈빛을 덮는다(땅 그림 바로 위, 소품·사람 아래).
 * 바닥 그림의 색조(groundTint)는 초록을 곱하기만 해서 눈빛이 나지 않는다. 고개와 갈림길 바닥 그림이 생기면 없앤다.
 */
function drawSnowCover(scene: Phaser.Scene, alpha: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-90).setName('snow-cover');
  g.fillStyle(0xeef3f8, alpha).fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // 바람에 쌓인 눈더미와 옅은 푸른 그늘 (자리는 정해 두어 늘 같은 모습)
  for (let i = 0; i < 70; i++) {
    const x = (i * 571) % WORLD_WIDTH, y = 120 + (i * 359) % (WORLD_HEIGHT - 160);
    const w = 180 + (i * 97) % 260, h = 40 + (i * 53) % 50;
    g.fillStyle(i % 3 ? 0xffffff : 0xd6e2ec, i % 3 ? alpha * .55 : alpha * .45).fillEllipse(x, y, w, h);
  }
  return g;
}

/** 얼어붙은 개울: 여울 위아래의 두꺼운 얼음, 여울의 얇은 얼음(금)과 걸린 밧줄 */
function drawStream(scene: Phaser.Scene, roped: boolean): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-60).setName('blizzard-stream');
  const { left, right } = FROZEN_STREAM;
  g.fillStyle(0xa9c6da, .9).fillRect(left, 80, right - left, 2170);
  g.fillStyle(0xd8e8f3, .8);
  for (let y = 120; y < 2250; y += 150) g.fillEllipse(left + 40 + (y * 37 % 100), y, 90, 26);
  g.lineStyle(6, 0xf4f8fb, .9).lineBetween(left, 80, left, 2250).lineBetween(right, 80, right, 2250);
  // 여울: 얕아서 하얗게 언 자리
  g.fillStyle(0xe7f0f7, .95).fillRect(left, FORD.top, right - left, FORD.bottom - FORD.top);
  if (!roped) {
    g.lineStyle(3, 0x6f8fa8, .8);
    const cx = (left + right) / 2, cy = (FORD.top + FORD.bottom) / 2;
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      g.lineBetween(cx, cy, cx + Math.cos(a) * 80, cy + Math.sin(a) * 110);
    }
  } else {
    // 서쪽 기슭 말뚝에서 동쪽 기슭 말뚝까지 걸린 밧줄
    const east = { x: right + 100, y: FORD_ROPE.y - 40 };
    g.fillStyle(0x6d4a2e, 1).fillRect(FORD_ROPE.x - 6, FORD_ROPE.y - 60, 12, 60).fillRect(east.x - 6, east.y - 60, 12, 60);
    g.lineStyle(4, 0x9b7a4a, 1).lineBetween(FORD_ROPE.x, FORD_ROPE.y - 52, east.x, east.y - 52);
  }
  return g;
}

/** 눈사태 길 북쪽 비탈에 걸린 눈더미 (쏟아지는 자리 위) */
function drawSlopes(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-50).setName('blizzard-slopes');
  for (const z of AVALANCHE_ZONES) {
    g.fillStyle(0xffffff, .9).fillEllipse(z.fall.x, z.fall.y - 300, 360, 120);
    g.fillStyle(0xe4edf4, .9).fillEllipse(z.fall.x + 40, z.fall.y - 270, 240, 70);
    g.lineStyle(2, 0xb8c9d6, .7).strokeEllipse(z.fall.x, z.fall.y - 300, 360, 120);
  }
  return g;
}

// ---------------------------------------------------------------- 눈사태 길

function drawAvalanche(ground: Phaser.GameObjects.Graphics, upright: Phaser.GameObjects.Graphics,
  cart: Phaser.GameObjects.Image | undefined, view: AvalancheView): void {
  cart?.setVisible(true).setPosition(view.cart.x, view.cart.y).setDepth(view.cart.y).setAlpha(view.buried ? .35 : 1);
  const zone = AVALANCHE_ZONES[view.zone];
  if (zone && (view.warning > 0 || view.falling > 0)) {
    const { fall, shelter } = zone;
    const pulse = .5 + .5 * Math.sin(view.now / 120);
    // 쏟아질 자리: 차오르는 흰 타원과 붉은 테
    ground.fillStyle(0xffffff, .12 + .38 * Math.max(view.warning, view.falling));
    ground.fillEllipse(fall.x, fall.y, fall.rx * 2 * Math.max(.2, view.warning || 1), fall.ry * 2 * Math.max(.2, view.warning || 1));
    ground.lineStyle(4, 0xff6a5a, .55 + .35 * pulse).strokeEllipse(fall.x, fall.y, fall.rx * 2, fall.ry * 2);
    // 수레를 숨길 바위 그늘: 금빛 테
    ground.lineStyle(4, 0xffd27a, .45 + .45 * pulse).strokeEllipse(shelter.x, shelter.y, shelter.rx * 2, shelter.ry * 2);
    // 비탈에서 일어나는 눈
    const rise = view.falling > 0 ? 1 : view.warning;
    upright.setDepth(fall.y + fall.ry + 40);
    upright.fillStyle(0xffffff, .45 + .4 * rise);
    for (let i = 0; i < 6; i++) {
      const ox = Math.sin(i * 1.7 + view.now / 300) * 90 * rise;
      upright.fillEllipse(fall.x + ox + (i - 2.5) * 50, fall.y - 300 - rise * 50 - (i % 2) * 20, 90 + rise * 70, 50 + rise * 30);
    }
    if (view.falling > 0) {
      // 눈더미가 비탈을 타고 길로 쏟아진다
      const t = view.falling;
      const y = fall.y - 300 + t * 300;
      upright.fillStyle(0xf6fafd, 1).fillEllipse(fall.x, y, fall.rx * (1.2 + t * .8), 120 + t * 120);
      upright.fillStyle(0xdde8f0, 1).fillEllipse(fall.x - 40, y + 20, fall.rx * (.8 + t * .6), 70 + t * 70);
    }
  }
  for (const pile of view.piles) {
    const z = AVALANCHE_ZONES[pile.zone];
    if (!z) continue;
    const alpha = Math.max(0, 1 - pile.age / AVALANCHE.pileMs);
    ground.fillStyle(0xf8fbfd, alpha).fillEllipse(z.fall.x, z.fall.y, z.fall.rx * 1.9, z.fall.ry * 1.6);
    ground.fillStyle(0xdfe9f1, alpha * .8).fillEllipse(z.fall.x + 30, z.fall.y + 20, z.fall.rx * 1.2, z.fall.ry);
  }
  if (view.buried) {
    // 묻힌 수레 위의 눈 무더기
    upright.setDepth(view.cart.y + 1);
    upright.fillStyle(0xf6fafd, 1).fillEllipse(view.cart.x, view.cart.y - 50, 260, 120);
    upright.fillStyle(0xdde8f0, 1).fillEllipse(view.cart.x + 30, view.cart.y - 30, 160, 60);
  }
}

// ---------------------------------------------------------------- 하겔의 시험

function drawTrial(ground: Phaser.GameObjects.Graphics, upright: Phaser.GameObjects.Graphics,
  cart: Phaser.GameObjects.Image | undefined, cartScale: number, view: TrialView): void {
  const pulse = .5 + .5 * Math.sin(view.now / 110);
  cart?.setAlpha(view.failed ? .45 : 1).setScale(cartScale);
  // 수레의 금: 닿은 만큼
  if (view.cartHits > 0 && !view.failed) {
    upright.setDepth(FROST_CART.y + 1);
    upright.lineStyle(3, 0x5b7a92, .9);
    for (let i = 0; i < view.cartHits; i++) {
      const x = FROST_CART.x - 70 + i * 60;
      upright.lineBetween(x, FROST_CART.y - 150, x + 18, FROST_CART.y - 100).lineBetween(x + 18, FROST_CART.y - 100, x - 6, FROST_CART.y - 60);
    }
  }
  const cast = view.cast;
  if (cast?.skill === 'wall') {
    // 땅에 박은 방패: 하겔 앞쪽의 푸른 반원
    const a = Math.atan2(cast.facing.y, cast.facing.x);
    const half = HAGEL.wall.frontHalfDeg * Math.PI / 180;
    ground.lineStyle(10, 0x3f7fc0, .5 + .4 * pulse);
    ground.beginPath();
    ground.arc(view.hagel.x, view.hagel.y, 150, a - half, a + half, false);
    ground.strokePath();
  } else if (cast?.skill === 'spikes') {
    const s = HAGEL.spikes;
    const { from, dir, length } = cast.line;
    if (view.elapsed < s.telegraphMs) {
      // 눈 바닥에서 보이도록 짙은 푸른 줄 위에 밝은 속줄
      ground.lineStyle(9, 0x2f6aa8, .4 + .45 * pulse).lineBetween(from.x, from.y, from.x + dir.x * length, from.y + dir.y * length);
      ground.lineStyle(3, 0xe6f4ff, .8).lineBetween(from.x, from.y, from.x + dir.x * length, from.y + dir.y * length);
    } else {
      const front = Math.min(cast.stop ?? length, (view.elapsed - s.telegraphMs) / 1000 * s.speed);
      upright.setDepth(Math.max(from.y, from.y + dir.y * front) + 2);
      for (let d = 40; d <= front; d += 44) {
        const x = from.x + dir.x * d, y = from.y + dir.y * d;
        const h = 60 + (d * 13 % 30);
        upright.fillStyle(0xd9f0ff, .95).fillTriangle(x - 16, y, x + 16, y, x + 4, y - h);
        upright.fillStyle(0x5f93c0, .95).fillTriangle(x + 4, y - h, x + 16, y, x + 6, y);
        upright.lineStyle(2, 0x2d5c86, .9).strokeTriangle(x - 16, y, x + 16, y, x + 4, y - h);
      }
    }
  } else if (cast?.skill === 'rise') {
    const t = Math.min(1, view.elapsed / HAGEL.rise.telegraphMs);
    const w = cast.wall;
    ground.lineStyle(3 + t * 6, 0x6a5240, .5 + .4 * pulse);
    const half = w.length / 2;
    let px = w.center.x - w.along.x * half, py = w.center.y - w.along.y * half;
    for (let i = 1; i <= 10; i++) {
      const k = -half + w.length * i / 10;
      const jag = (i % 2 ? 1 : -1) * 10;
      const x = w.center.x + w.along.x * k - w.along.y * jag, y = w.center.y + w.along.y * k + w.along.x * jag;
      ground.lineBetween(px, py, x, y);
      px = x; py = y;
    }
  } else if (cast?.skill === 'shove' && view.elapsed < HAGEL.shove.windupMs) {
    const { from, dir, length } = cast.line;
    ground.lineStyle(26, 0xff7a5a, .18 + .25 * pulse).lineBetween(from.x, from.y, from.x + dir.x * length, from.y + dir.y * length);
  }
  if (view.wall) drawRisenWall(ground, upright, view.wall);
  if (view.final !== undefined) {
    // 수레 위로 드리운 방패 그림자와, 시온이 막아설 자리
    ground.fillStyle(0x203448, .15 + .35 * view.final).fillEllipse(FROST_CART.x, FROST_CART.y, 300 + view.final * 120, 110 + view.final * 40);
    ground.lineStyle(5, 0xffd27a, .55 + .45 * pulse).strokeEllipse(CART_GUARD_MARK.x, CART_GUARD_MARK.y, HAGEL.final.markRadius * 2, HAGEL.final.markRadius * 1.1);
    ground.fillStyle(0xffd27a, .18 + .2 * pulse).fillEllipse(CART_GUARD_MARK.x, CART_GUARD_MARK.y, HAGEL.final.markRadius * 2, HAGEL.final.markRadius * 1.1);
  }
}

/** 솟은 땅: 땅에 닿는 면과 위로 솟은 앞면 */
function drawRisenWall(ground: Phaser.GameObjects.Graphics, upright: Phaser.GameObjects.Graphics, wall: NonNullable<TrialView['wall']>): void {
  const half = wall.length / 2, t = wall.thickness / 2;
  const corner = (a: number, n: number) => ({
    x: wall.center.x + wall.along.x * a - wall.along.y * n,
    y: wall.center.y + wall.along.y * a + wall.along.x * n,
  });
  const pts = [corner(-half, -t), corner(half, -t), corner(half, t), corner(-half, t)];
  fillPoly(ground.fillStyle(0x000000, .18), pts.map(p => ({ x: p.x, y: p.y + 10 })));
  const height = 110;
  upright.setDepth(Math.max(...pts.map(p => p.y)));
  // 앞면: 아래쪽(화면 가까운 쪽) 두 모서리를 위로 올린 네모
  const [a, b] = [...pts].sort((p, q) => q.y - p.y);
  fillPoly(upright.fillStyle(0x7d6a58, 1), [a!, b!, { x: b!.x, y: b!.y - height }, { x: a!.x, y: a!.y - height }]);
  fillPoly(upright.fillStyle(0xcfe3ef, 1), pts.map(p => ({ x: p.x, y: p.y - height })));
}

/** 점 목록으로 닫힌 다각형을 채운다 */
function fillPoly(g: Phaser.GameObjects.Graphics, pts: readonly Point[]): void {
  g.beginPath();
  g.moveTo(pts[0]!.x, pts[0]!.y);
  for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
  g.closePath();
  g.fillPath();
}

/** 서리로 부서지는 수레의 가루 */
function drawFrostDust(upright: Phaser.GameObjects.Graphics, t: number): void {
  upright.setDepth(FROST_CART.y + 2);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996;
    const r = 30 + t * (80 + (i % 5) * 30);
    const x = FROST_CART.x + Math.cos(a) * r, y = FROST_CART.y - 90 + Math.sin(a) * r * .6 - t * 60;
    upright.fillStyle(0xeef7ff, (1 - t) * .9).fillCircle(x, y, 6 + (i % 3) * 3);
  }
}

// ---------------------------------------------------------------- 눈발

/** 카메라가 보는 자리에 눈송이를 흩뿌린다. 눈보라면 더 많고 빠르고 하얀 막이 덮인다. */
function drawSnow(g: Phaser.GameObjects.Graphics, view: Phaser.Geom.Rectangle, now: number, thick: boolean): void {
  g.clear();
  const n = thick ? FLAKES.thick : FLAKES.calm;
  const t = now / 1000;
  if (thick) g.fillStyle(0xf4f8fb, .22).fillRect(view.x, view.y, view.width, view.height);
  g.fillStyle(0xffffff, thick ? .9 : .75);
  for (let i = 0; i < n; i++) {
    const speed = thick ? 260 + (i % 7) * 40 : 60 + (i % 5) * 18;
    const drift = thick ? 220 : 30;
    const fx = ((i * 197.3 + t * drift) % view.width + view.width) % view.width;
    const fy = ((i * 131.7 + t * speed) % view.height + view.height) % view.height;
    g.fillCircle(view.x + fx, view.y + fy, 2 + (i % 3));
  }
}
