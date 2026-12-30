// 4장 메인 3 「서리 수레」의 맵 연출 (docs/story-chapter4.md): 눈보라 고개와 하얀 샘 갈림길.
// 행렬 수레와 연못골 모닥불을 재사용한다. 여울·눈사태는 상태별 원화와 위험 범위 표시를 함께 쓴다.
// 눈사태 길과 하겔의 시험은 Phaser를 쓰지 않는 싸움(encounters/AvalancheRoad.ts, HagelTrial.ts)이 매 프레임 넘기는 모습을 여기서 그린다
// (world/blizzardPainter.ts).
import type Phaser from 'phaser';
import columnWagonUrl from '../../assets/chapter4/caravan/objects/wagon.webp?url';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import fireData from '../../assets/maps/pond-village/odel-campfire-frames.json';
import { DEPTH_LIGHTING } from '../../config';
import { HAGEL } from '../../combat/hagelTrial';
import { preloadNpcs } from '../../entities/Npc';
import { CHAPTER_FOUR_CAST } from '../../story/chapterFour';
import {
  FORK_REST_SPOT, blizzardThick, columnAtFord, columnAtFork, fordBlocked, fordRoped, forkOpen, forkRestOpen, frostCartStands,
  orsaCartStuck, passFireLit, passNight,
} from '../../story/frostCart';
import {
  AVALANCHE_ZONES, CART_GUARD_MARK, FORD_THIN_ICE, FROST_CART, ORSA_STUCK_CART, PASS_FIRE,
} from '../blizzardPass';
import type { AvalancheView, BlizzardPainter, TrialView } from '../blizzardPainter';
import { FORK_CARTS, FORK_SHELTER, forkCartFootprint } from '../whiteSpringFork';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { loadStageImage, placeCart, syncChapterFourPeople } from './frostRidge';
import { HagelTrialArt, preloadHagelTrialArt } from '../hagelTrialArt';
import { AvalancheArt, CartPushArt, placeFordArt, preloadBlizzardQuestArt, registerBlizzardQuestArt } from '../blizzardQuestArt';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'column-wagon';
export const FIRE = 'pond-campfire';
/** 여울 서쪽 기슭에서 기다리는 행렬의 수레 둘 (단계 2~4) */
const FORD_CARTS = [{ x: 1250, y: 1560, width: 240 }, { x: 1380, y: 1820, width: 240, flip: true }] as const;
/** 눈발: 화면을 덮는 눈송이 수 (평소, 눈보라) */
const FLAKES = { calm: 36, thick: 64 } as const;

/** 모닥불 그림 하나 (불 붙은 칸) + 은은한 불꽃 일렁임 */
export const preloadFire = (scene: Phaser.Scene): void => loadStageImage(scene, FIRE, fireUrl);
export function placeFire(scene: Phaser.Scene, at: Point, name: string): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(FIRE)) return undefined;
  const texture = scene.textures.get(FIRE);
  for (const f of fireData.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  const lit = fireData.frames[1]!;
  const fire = scene.add.image(at.x, at.y, FIRE, lit.name).setOrigin(lit.originX, lit.originY).setDepth(at.y).setScale(.36).setName(name);
  scene.tweens.add({ targets: fire, scaleX: .378, scaleY: .344, alpha: .92, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  return fire;
}

const cartObstacle = (c: { x: number; y: number; width: number }): Obstacle =>
  ({ x: c.x, y: c.y - 28, rx: Math.round(c.width * .41), ry: 36 });

/** 눈사태 길·하겔의 시험을 그리는 연출 (장면은 StageHost.get(BLIZZARD_STAGE)로 받아 싸움에 넘긴다) */
export interface BlizzardStage extends MapStage, BlizzardPainter {}

/** 눈보라 고개: 얼어붙은 개울과 여울, 비탈의 눈더미, 행렬의 수레, 서리 수레, 고개 마루 모닥불, 눈발 */
export const BLIZZARD_STAGE: StageDefinition<BlizzardStage> = {
  id: 'blizzard-pass',
  preload(scene) {
    preloadBlizzardQuestArt(scene);
    preloadHagelTrialArt(scene);
    loadStageImage(scene, CART, columnWagonUrl);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const { scene } = ctx;
    const objects: Array<Phaser.GameObjects.GameObject | undefined> = [];
    registerBlizzardQuestArt(scene);
    const ford = placeFordArt(scene);
    const avalancheArt = new AvalancheArt(scene);
    objects.push(ford);
    const fordCarts = FORD_CARTS.map((c, i) => placeCart(scene, CART, c, `blizzard-ford-cart-${i}`));
    const orsaCart = placeCart(scene, CART, { ...ORSA_STUCK_CART, flip: true }, 'blizzard-orsa-cart');
    orsaCart?.setAngle(-6);
    const push = new CartPushArt(ctx, orsaCart);
    const trialArt = new HagelTrialArt(scene);
    const leadCart = placeCart(scene, CART, { x: 0, y: 0, width: 230 }, 'blizzard-lead-cart')?.setVisible(false);
    const fire = placeFire(scene, PASS_FIRE, 'blizzard-pass-fire');
    objects.push(...fordCarts, orsaCart, leadCart, fire);
    const ground = scene.add.graphics().setDepth(-30).setName('blizzard-ground-fx');
    const snowField = createSnowField(scene);
    objects.push(ground, snowField.veil, ...snowField.flakes);
    let avalanche: AvalancheView | undefined;
    let trial: TrialView | undefined;
    let crumbleAt: number | undefined;
    let obstacleKey = '';

    const syncObstacles = () => {
      const blocked = fordBlocked(ctx.quests);
      const atFord = columnAtFord(ctx.quests);
      const stuck = orsaCartStuck(ctx.quests);
      const frost = crumbleAt === undefined && frostCartStands(ctx.quests);
      const key = `${blocked ? 1 : 0}${atFord ? 1 : 0}${stuck ? 1 : 0}${frost ? 1 : 0}`;
      if (key === obstacleKey) return;
      obstacleKey = key;
      const list: Obstacle[] = [];
      // 밧줄을 걸기 전의 얇은 얼음은 건널 수 없다(밧줄을 걸면 맵을 다시 열어 없앤다: story/talkScenes.ts).
      if (blocked) list.push({ ...FORD_THIN_ICE });
      if (atFord) list.push(...FORD_CARTS.map(cartObstacle));
      if (stuck) list.push(cartObstacle(ORSA_STUCK_CART));
      if (frost) list.push(cartObstacle(FROST_CART));
      ctx.setObstacles(list);
    };

    const syncProps = () => {
      ford.setFrame(fordRoped(ctx.quests) ? 'roped' : 'thin-ice');
      for (const c of fordCarts) c?.setVisible(columnAtFord(ctx.quests));
      orsaCart?.setVisible(orsaCartStuck(ctx.quests));
      if (crumbleAt === undefined) trialArt.setVisible(frostCartStands(ctx.quests));
      fire?.setVisible(passFireLit(ctx.quests));
      syncObstacles();
    };
    syncProps();

    let groundDirty = false;
    const redraw = (now: number) => {
      if (groundDirty) { ground.clear(); groundDirty = false; }
      avalancheArt.draw(avalanche);
      if (avalanche) {
        groundDirty = true;
        leadCart?.setVisible(true).setPosition(avalanche.cart.x, avalanche.cart.y).setDepth(avalanche.cart.y)
          .setAlpha(avalanche.buried ? .66 : 1);
        drawAvalancheMarkers(ground, avalanche);
      } else if (leadCart?.visible) leadCart.setVisible(false);
      if (trial) { groundDirty = true; drawTrialMarkers(ground, trial); }
      trialArt.draw(now, trial, crumbleAt);
    };

    const stage: BlizzardStage = {
      sync: () => { syncChapterFourPeople(ctx); syncProps(); },
      update(now) {
        redraw(now);
        // 하겔 시험 전투 중에는 전화면 눈보라 베일(1280×720)과 64개 눈송이 대신 가벼운 눈송이로 낮춰 GPU 필레이트 부담을 줄인다.
        updateSnowField(snowField, scene.cameras.main.worldView, now, !trial && blizzardThick(ctx.quests));
      },
      exitBlock: (exit, quests) => exit.to === 'jaeneomi-station' && (blizzardThick(quests) || passNight(quests))
        ? (passNight(quests) ? '눈보라가 잦아든 밤이다 · 모닥불 곁에서 밤을 보내자' : '눈보라가 거세 역참으로 되돌아갈 수 없다')
        : exit.to === 'white-spring-fork' && !forkOpen(quests)
          ? '행렬과 함께 고개를 마저 넘는다'
          : undefined,
      dialoguePoses({ npc, result }) {
        if (npc !== 'bram' || result?.progressed?.id !== 'frost-cart' || result.state['frost-cart']?.step !== 10) return;
        return ['mark-covered', 'mark-covered', 'mark-revealed', 'mark-revealed', 'mark-covered', undefined];
      },
      dialogueCue({ npc, result }) {
        if (npc === 'orsa' && result?.progressed?.id === 'frost-cart' && result.state['frost-cart']?.step === 7) {
          return index => push.cue(index);
        }
        return undefined;
      },
      dialogueUpdate(elapsedMs) { push.advance(elapsedMs); },
      avalanche(view) { avalanche = view; },
      trial(view) { trial = view; },
      crumbleFrostCart(now) { crumbleAt ??= now; syncObstacles(); },
      destroy: () => {
        trialArt.destroy();
        avalancheArt.destroy();
        push.destroy();
        for (const o of objects) o?.destroy();
      },
    };
    return stage;
  },
};

/** 하얀 샘 갈림길: 북동쪽 길 어귀에 선 행렬의 수레, 일이 끝난 뒤의 쉼터 모닥불과 "쉬기" 자리 */
export const FORK_STAGE: StageDefinition = {
  id: 'white-spring-fork',
  preload(scene) {
    loadStageImage(scene, CART, columnWagonUrl);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, [...CHAPTER_FOUR_CAST]);
  },
  create(ctx) {
    const { scene } = ctx;
    const carts = FORK_CARTS.map((c, i) => placeCart(scene, CART, c, `fork-cart-${i}`));
    const fire = placeFire(scene, { x: FORK_SHELTER.x, y: FORK_SHELTER.y }, 'fork-shelter-fire');
    const snowField = createSnowField(scene, FLAKES.calm);
    let cartsBlocked: boolean | undefined;
    const sync = () => {
      const present = columnAtFork(ctx.quests);
      for (const c of carts) c?.setVisible(present);
      fire?.setVisible(forkRestOpen(ctx.quests));
      if (cartsBlocked !== present) {
        cartsBlocked = present;
        ctx.setObstacles(present ? FORK_CARTS.map(forkCartFootprint) : []);
      }
    };
    sync();
    return {
      sync: () => { syncChapterFourPeople(ctx); sync(); },
      update: now => updateSnowField(snowField, scene.cameras.main.worldView, now, false),
      // 갈림길 쉼터는 메인 3을 마친 뒤에 연다(사람 없이 그 자리의 "쉬기"로 쉰다).
      spots: quests => forkRestOpen(quests) ? [{ ...FORK_REST_SPOT }] : [],
      destroy: () => { for (const o of [...carts, fire, snowField.veil, ...snowField.flakes]) o?.destroy(); },
    } satisfies MapStage;
  },
};

// ---------------------------------------------------------------- 눈사태 길

/** 원화와 별도로 위험 범위와 바위 그늘을 기존 판정과 같은 크기로 표시한다. */
function drawAvalancheMarkers(ground: Phaser.GameObjects.Graphics, view: AvalancheView): void {
  const zone = AVALANCHE_ZONES[view.zone];
  if (!zone || (view.warning <= 0 && view.falling <= 0)) return;
  const { fall, shelter } = zone;
  const pulse = .5 + .5 * Math.sin(view.now / 120);
  ground.fillStyle(0xffffff, .12 + .38 * Math.max(view.warning, view.falling));
  ground.fillEllipse(fall.x, fall.y, fall.rx * 2 * Math.max(.2, view.warning || 1), fall.ry * 2 * Math.max(.2, view.warning || 1));
  ground.lineStyle(4, 0xff6a5a, .55 + .35 * pulse).strokeEllipse(fall.x, fall.y, fall.rx * 2, fall.ry * 2);
  ground.lineStyle(4, 0xffd27a, .45 + .45 * pulse).strokeEllipse(shelter.x, shelter.y, shelter.rx * 2, shelter.ry * 2);
}

// ---------------------------------------------------------------- 하겔의 시험

function drawTrialMarkers(ground: Phaser.GameObjects.Graphics, view: TrialView): void {
  const pulse = .5 + .5 * Math.sin(view.now / 110);
  const cast = view.cast;
  if (cast?.skill === 'wall') {
    // 땅에 박은 방패: 하겔 앞쪽의 푸른 반원 + 끝자락 서리 파동 차오름 표시
    const a = Math.atan2(cast.facing.y, cast.facing.x);
    const half = HAGEL.wall.frontHalfDeg * Math.PI / 180;
    const charge = Math.min(1, view.elapsed / HAGEL.wall.holdMs);
    ground.lineStyle(10, 0x3f7fc0, .5 + .4 * pulse);
    ground.beginPath();
    ground.arc(view.hagel.x, view.hagel.y, 150, a - half, a + half, false);
    ground.strokePath();
    if (charge > 0.55) {
      const wHalf = HAGEL.wall.waveHalfDeg * Math.PI / 180;
      const t = (charge - 0.55) / 0.45;
      ground.fillStyle(0x70c8ff, .12 + .18 * t).slice(view.hagel.x, view.hagel.y, HAGEL.wall.waveRange * t, a - wHalf, a + wHalf, false).fillPath();
      ground.lineStyle(3, 0xdcf6ff, .45 + .45 * pulse).beginPath().arc(view.hagel.x, view.hagel.y, HAGEL.wall.waveRange, a - wHalf, a + wHalf, false).strokePath();
    }
  } else if (cast?.skill === 'spikes') {
    const s = HAGEL.spikes;
    const telegraph = cast.telegraphMs;
    const { from, dir, length } = cast.line;
    const endX = from.x + dir.x * length;
    const endY = from.y + dir.y * length;
    if (view.elapsed < telegraph) {
      // 패링 가능한 공중 서리 창 궤적: 짙은 빙청 외곽 + 밝은 백금-하늘 중심선 + 진행 방향 화살촉
      ground.lineStyle(14, 0x2674c0, .32 + .34 * pulse).lineBetween(from.x, from.y, endX, endY);
      ground.lineStyle(5, 0x8ae8ff, .55 + .35 * pulse).lineBetween(from.x, from.y, endX, endY);
      ground.lineStyle(2.2, 0xfff4cf, .85).lineBetween(from.x, from.y, endX, endY);
      const px = -dir.y, py = dir.x;
      const step = 110;
      const shift = (view.now / 5) % step;
      for (let d = shift + 40; d < length - 50; d += step) {
        const cx = from.x + dir.x * d, cy = from.y + dir.y * d;
        ground.lineStyle(3, 0xfff3c4, .72);
        ground.lineBetween(cx - dir.x * 12 + px * 11, cy - dir.y * 12 + py * 11, cx + dir.x * 6, cy + dir.y * 6);
        ground.lineBetween(cx - dir.x * 12 - px * 11, cy - dir.y * 12 - py * 11, cx + dir.x * 6, cy + dir.y * 6);
      }
    } else if (!cast.resolved) {
      // 비행 중 바닥 레인 표시 + 서리 창 바로 아래 그림자(패링 위치 가독성)
      const front = Math.min(length, s.speed * (view.elapsed - telegraph) / 1000);
      const sx = from.x + dir.x * front, sy = from.y + dir.y * front;
      ground.lineStyle(4, 0x70d4ff, .26).lineBetween(sx, sy, endX, endY);
      ground.fillStyle(0x0c1e34, .34).fillEllipse(sx - dir.x * 36, sy - dir.y * 36, 78, 20);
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
    const ratio = Math.max(0, Math.min(1, view.elapsed / HAGEL.shove.windupMs));
    ground.lineStyle(28, 0xff5a4a, .16 + .18 * pulse).lineBetween(from.x, from.y, from.x + dir.x * length, from.y + dir.y * length);
    // 차지 패링 타이밍을 눈으로 읽을 수 있도록 돌진 직전까지 붉은 선이 차오른다
    ground.lineStyle(12, 0xff9a6a, .35 + .45 * ratio).lineBetween(from.x, from.y, from.x + dir.x * length * ratio, from.y + dir.y * length * ratio);
    ground.lineStyle(3, 0xffe2b8, .4 + .5 * ratio).lineBetween(from.x, from.y, from.x + dir.x * length * ratio, from.y + dir.y * length * ratio);
  }
  if (view.wall) drawRisenWallShadow(ground, view.wall);
  if (view.final !== undefined) {
    // 서리가 몰아쳐도 시온이 막아설 자리는 계속 읽을 수 있게 표시한다.
    ground.lineStyle(5, 0xffd27a, .55 + .45 * pulse).strokeEllipse(CART_GUARD_MARK.x, CART_GUARD_MARK.y, HAGEL.final.markRadius * 2, HAGEL.final.markRadius * 1.1);
    ground.fillStyle(0xffd27a, .18 + .2 * pulse).fillEllipse(CART_GUARD_MARK.x, CART_GUARD_MARK.y, HAGEL.final.markRadius * 2, HAGEL.final.markRadius * 1.1);
  }
}

const RISEN_WALL_PTS: Point[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];

/** 솟은 땅의 실제 바닥 범위는 원화 아래에 표시한다. */
function drawRisenWallShadow(ground: Phaser.GameObjects.Graphics, wall: NonNullable<TrialView['wall']>): void {
  const half = wall.length / 2, t = wall.thickness / 2;
  const cx = wall.center.x, cy = wall.center.y + 10, ax = wall.along.x, ay = wall.along.y;
  const set = (i: number, a: number, n: number) => {
    RISEN_WALL_PTS[i]!.x = cx + ax * a - ay * n;
    RISEN_WALL_PTS[i]!.y = cy + ay * a + ax * n;
  };
  set(0, -half, -t); set(1, half, -t); set(2, half, t); set(3, -half, t);
  fillPoly(ground.fillStyle(0x000000, .18), RISEN_WALL_PTS);
}

/** 점 목록으로 닫힌 다각형을 채운다 */
function fillPoly(g: Phaser.GameObjects.Graphics, pts: readonly Point[]): void {
  g.beginPath();
  g.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
  g.closePath();
  g.fillPath();
}

// ---------------------------------------------------------------- 눈발

const SNOW_DOT_KEY = 'blizzard-snow-dot';

interface SnowField {
  veil: Phaser.GameObjects.Rectangle;
  flakes: Phaser.GameObjects.Image[];
}

/** 눈송이를 매 프레임 Graphics.fillCircle로 삼각분할하는 대신, 작은 텍스처 스프라이트 풀로 그린다. */
function createSnowField(scene: Phaser.Scene, maxFlakes: number = FLAKES.thick): SnowField {
  if (!scene.textures.exists(SNOW_DOT_KEY)) {
    const tex = scene.textures.createCanvas(SNOW_DOT_KEY, 12, 12);
    if (tex) {
      const ctx = tex.getContext();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, 6, 5, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }
  const veil = scene.add.rectangle(0, 0, 1, 1, 0xf4f8fb, 0.22)
    .setOrigin(0, 0)
    .setScrollFactor(0)
    .setDepth(DEPTH_LIGHTING - 11)
    .setVisible(false)
    .setName('blizzard-snow-veil');
  const flakes: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < maxFlakes; i++) {
    const scale = (2 + (i % 3)) / 5;
    flakes.push(
      scene.add.image(0, 0, SNOW_DOT_KEY)
        .setScale(scale)
        .setDepth(DEPTH_LIGHTING - 10)
        .setVisible(false),
    );
  }
  return { veil, flakes };
}

/** 카메라가 보는 자리에 눈송이를 흩뿌린다. 눈보라면 더 많고 빠르고 하얀 막이 덮인다. */
function updateSnowField(field: SnowField, view: Phaser.Geom.Rectangle, now: number, thick: boolean): void {
  const n = thick ? FLAKES.thick : FLAKES.calm;
  const t = now / 1000;
  if (field.veil.visible !== thick) field.veil.setVisible(thick);
  if (thick) {
    const w = view.width + 4, h = view.height + 4;
    if (field.veil.displayWidth !== w || field.veil.displayHeight !== h) field.veil.setDisplaySize(w, h);
  }
  const alpha = thick ? 0.9 : 0.75;
  const drift = thick ? 220 : 30;
  for (let i = 0; i < field.flakes.length; i++) {
    const flake = field.flakes[i]!;
    if (i >= n) {
      if (flake.visible) flake.setVisible(false);
      continue;
    }
    const speed = thick ? 260 + (i % 7) * 40 : 60 + (i % 5) * 18;
    const fx = ((i * 197.3 + t * drift) % view.width + view.width) % view.width;
    const fy = ((i * 131.7 + t * speed) % view.height + view.height) % view.height;
    flake.setPosition(view.x + fx, view.y + fy);
    if (flake.alpha !== alpha) flake.setAlpha(alpha);
    if (!flake.visible) flake.setVisible(true);
  }
}
