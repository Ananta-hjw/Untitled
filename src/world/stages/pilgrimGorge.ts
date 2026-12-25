// 9장 메인 2 「순례자 아랫길」의 순례 협곡: 하얀 수레(서 있는 자리와 구르는 모습), 순례 승강대의 균형돌, 야영 자리의 불, 발작 달래기, 붉어진 하늘.
// 호위의 진행은 scenes/game/encounters/WagonEscort.ts, 퍼즐 규칙은 story/cartHoist.ts와 careSteps.ts.
// 승강대와 돌, 그을린 바위는 임시로 코드로 그린다.
import type Phaser from 'phaser';
import fireUrl from '../../assets/maps/pond-village/odel-campfire.webp?url';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import {
  ESCORT_ROUTE, FIT_LINES, FIT_SPOT_ID, GORGE_REST_SPOT, HOIST_SPOT_ID, SCORCHED_ROCK, WAGON_ON_UPPER_ROAD,
  escortActive, gorgeBurning, gorgeNight, gorgeRestOpen, hoistActive, hoistOpen, lowerRoadStep, priestAt, wagonHeading, wagonSpot, whiteCartPeople, whiteSpringRoadText,
} from '../../story/chapterNine';
import { GORGE_TO_TOWN } from '../../story/chapterTen';
import { gorgeRoadOpen } from '../../story/chapterTenSteps';
import { FIT_STEPS, FitCare } from '../../story/careSteps';
import { CartHoist, HOIST_LOAD, STONES } from '../../story/cartHoist';
import { poseOnRoad, roadLength } from '../../story/cartRide';
import { hero, say, scene as narrate } from '../../story/chapterSixParts';
import type { InspectSpot, QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { GORGE_FIRE, HOIST, HOIST_BASKET, HOIST_LEVER, HOIST_STONES, HOIST_TOP, PILGRIM_GORGE, WHITE_SPRING_ROAD } from '../pilgrimGorge';
import { defaultPropsTexture } from '../village';
import type { WagonPainter, WagonView } from '../wagonPainter';
import { FIRE, placeFire } from './blizzardPass';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { placeSeat, placeWagon, preloadWagon, wagonFootprint } from './whiteCartArt';

const PRIEST = 'lily-priest';
/** 새벽에 윗길로 나서는 수레의 빠르기 (px/초) */
const ROLL_SPEED = 170;
/** 승강대가 오르는 빠르기 */
const LIFT_SPEED = 95;
const STONE_NAMES = ['점 여섯', '점 다섯', '점 넷', '점 셋'] as const;

const stoneSpotId = (i: number): string => `gorge-stone-${i}`;
const HOIST_LANDING: Point = { x: HOIST.x, y: HOIST.bottom + 60 };
/** 맞춰진 승강대: 발판에 올라 위아래를 오간다 */
const LIFT_SPOTS: readonly Interactable[] = [
  { id: 'gorge-hoist-up', ...HOIST_LANDING, radius: 95, markerHeight: 120,
    enter: { to: PILGRIM_GORGE, at: { x: HOIST_TOP.x, y: HOIST_TOP.y - 40 }, label: '승강대 · 윗길로', inward: true, button: '타기' } },
  { id: 'gorge-hoist-down', ...HOIST_TOP, radius: 85, markerHeight: 110,
    enter: { to: PILGRIM_GORGE, at: { x: HOIST_LANDING.x, y: HOIST_LANDING.y + 110 }, label: '승강대 · 아랫길로', inward: true, button: '타기' } },
];
const NO_SPOTS: readonly Interactable[] = [];
/** 발작을 달랠 때 고르는 차례 (맞는 답이 늘 맨 위에 오지 않게 섞어 둔다) */
const FIT_OPTIONS = ['hands', 'breath', 'head'].map(id => FIT_STEPS.find(step => step.id === id)!);

const stageObstacles = (quests: QuestState): Obstacle[] => {
  const wagon = escortActive(quests) ? undefined : wagonSpot(quests);
  return [
    ...(wagon ? [wagonFootprint(wagon)] : []),
    { x: HOIST_BASKET.x, y: HOIST_BASKET.y - 8, rx: 50, ry: 20 },
    { x: SCORCHED_ROCK.x, y: SCORCHED_ROCK.y - 60, rx: 74, ry: 28 },
  ];
};

/** 수레와 그 곁의 사제. 호위 중에는 진행기가, 새벽에는 스스로 굴러 자리를 옮긴다. */
class WagonTeam {
  private readonly image: Phaser.GameObjects.Image;
  private target?: Point;

  constructor(private readonly ctx: StageContext, at: Point, heading: 1 | -1) {
    this.image = placeWagon(ctx.scene, at, 'white-wagon');
    this.face(heading);
  }

  get rolling(): boolean { return this.target !== undefined; }
  get at(): Point { return { x: this.image.x, y: this.image.y }; }

  /** 수레를 그 자리에 바로 세운다 */
  stand(at: Point): void {
    this.target = undefined;
    this.image.setPosition(at.x, at.y).setDepth(at.y).setRotation(0);
  }

  rollTo(at: Point): void { this.target = at; }

  /** 한 걸음 굴러 at에 선다. 사제가 끌채를 잡고 앞장선다. */
  move(at: Point, heading: 1 | -1, moving: boolean): void {
    const beat = this.ctx.now / 1000;
    this.face(heading);
    this.image.setPosition(at.x, at.y - (moving ? Math.abs(Math.sin(beat * 9)) * 3 : 0)).setDepth(at.y).setRotation(moving ? Math.sin(beat * 6) * 0.012 : 0);
    const priest = this.ctx.npcById(PRIEST);
    if (!priest) return;
    const spot = priestAt(at, heading);
    if (Math.hypot(spot.x - priest.x, spot.y - priest.y) > 1) priest.strideTo(spot.x, spot.y);
  }

  update(dt: number): void {
    const { target } = this;
    if (!target) return;
    const dx = target.x - this.image.x, dy = target.y - this.image.depth, left = Math.hypot(dx, dy), step = Math.min(left, ROLL_SPEED * dt);
    if (left <= 1 || step >= left) { this.move(target, dx < 0 ? -1 : 1, false); this.stand(target); return; }
    this.move({ x: this.image.x + (dx / left) * step, y: this.image.depth + (dy / left) * step }, dx < 0 ? -1 : 1, true);
  }

  private face(heading: 1 | -1): void { this.image.setFlipX(heading > 0); }
  destroy(): void { this.image.destroy(); }
}

/** 승강대: 두 기둥과 도르래, 발판, 돌 바구니, 손잡이, 균형돌 */
class HoistView {
  readonly puzzle = new CartHoist();
  /** 발판이 오른 높이 */
  lift = 0;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly moving: Phaser.GameObjects.Graphics;
  private readonly lever: Phaser.GameObjects.Graphics;
  private readonly stones: readonly Phaser.GameObjects.Graphics[];

  constructor(scene: Phaser.Scene) {
    const { x, bottom, top } = HOIST, head = top - 110;
    const g = this.frame = scene.add.graphics().setDepth(bottom - 40).setName('cart-hoist');
    for (const side of [-1, 1]) {
      g.fillStyle(0x3d2c1e, 1).fillRect(x + side * 128 - 13, head, 26, bottom - head).fillStyle(0x7a5a3b, 1).fillRect(x + side * 128 - 13, head, 17, bottom - head);
      for (let y = head + 60; y < bottom - 60; y += 90) g.lineStyle(7, 0x5a4029, 1).lineBetween(x + side * 128 - 26, y, x + side * 128 + 26, y + 26);
    }
    g.fillStyle(0x4b3623, 1).fillRect(x - 160, head - 14, 380, 28).fillStyle(0x8a6742, 1).fillRect(x - 160, head - 14, 380, 17);
    for (const px of [x - 70, x + 70, HOIST_BASKET.x]) g.fillStyle(0x2c2c30, 1).fillCircle(px, head + 22, 19).fillStyle(0x8c8f96, 1).fillCircle(px, head + 22, 11);
    this.moving = scene.add.graphics().setDepth(bottom - 38);
    this.lever = scene.add.graphics().setPosition(HOIST_LEVER.x, HOIST_LEVER.y - 30).setDepth(HOIST_LEVER.y - 30);
    this.lever.fillStyle(0x1c1a16, 0.3).fillEllipse(0, 2, 62, 16).fillStyle(0x5a4029, 1).fillRoundedRect(-18, -34, 36, 34, 6);
    this.lever.lineStyle(9, 0x8a6742, 1).lineBetween(0, -28, 26, -84).fillStyle(0xc9b27a, 1).fillCircle(26, -84, 10);
    // 곁에 선 무게 표지
    this.lever.fillStyle(0x6d4f33, 1).fillRect(-66, -92, 9, 92).fillStyle(0xcab488, 1).fillRoundedRect(-104, -128, 84, 50, 6);
    for (let i = 0; i < 3; i++) this.lever.fillStyle(0x4a3a28, 1).fillRect(-96, -118 + i * 13, 40 - i * 9, 4).fillCircle(-34, -116 + i * 13, 3.5);
    this.stones = STONES.map((dots, i) => drawStone(scene, dots, i));
    this.draw();
  }

  solve(): void { this.puzzle.solved = true; this.stones.forEach((_, i) => this.placeStone(i, [0, 2, 3].includes(i))); this.draw(); }

  toggle(i: number): void {
    this.placeStone(i, this.puzzle.toggle(i));
    this.draw();
  }

  private placeStone(i: number, loaded: boolean): void {
    const at = loaded ? { x: HOIST_BASKET.x - 34 + i * 23, y: HOIST_BASKET.y - 26 - (i % 2) * 10 } : HOIST_STONES[i]!;
    this.stones[i]!.setPosition(at.x, at.y).setScale(loaded ? 0.62 : 1).setDepth(loaded ? HOIST_BASKET.y + 1 : at.y);
  }

  draw(): void {
    const { x, bottom, top } = HOIST, head = top - 110, y = bottom + 26 - this.lift, basket = HOIST_BASKET.y;
    const g = this.moving.clear();
    g.lineStyle(5, 0x3a2f22, 1);
    for (const rope of [x - 100, x + 100]) g.lineBetween(x + Math.sign(rope - x) * 70, head + 30, rope, y - 14);
    g.lineBetween(HOIST_BASKET.x, head + 30, HOIST_BASKET.x, basket - 78);
    g.fillStyle(0x4b3623, 1).fillRoundedRect(x - 122, y - 12, 244, 34, 6).fillStyle(0xa27c50, 1).fillRoundedRect(x - 122, y - 18, 244, 26, 6);
    for (let i = -3; i <= 3; i++) g.lineStyle(2, 0x6d4f33, 0.8).lineBetween(x + i * 34, y - 17, x + i * 34, y + 7);
    g.lineStyle(4, 0x3a2f22, 1).lineBetween(HOIST_BASKET.x, basket - 78, HOIST_BASKET.x - 48, basket - 34).lineBetween(HOIST_BASKET.x, basket - 78, HOIST_BASKET.x + 48, basket - 34);
    g.fillStyle(0x6d4f33, 1).fillRoundedRect(HOIST_BASKET.x - 54, basket - 36, 108, 38, 10).fillStyle(0x9a7a4e, 1).fillRoundedRect(HOIST_BASKET.x - 54, basket - 36, 108, 26, 10);
  }

  destroy(): void { for (const part of [this.frame, this.moving, this.lever, ...this.stones]) part.destroy(); }
}

function drawStone(scene: Phaser.Scene, dots: number, i: number): Phaser.GameObjects.Graphics {
  const at = HOIST_STONES[i]!, size = 30 + dots * 3;
  const g = scene.add.graphics().setPosition(at.x, at.y).setDepth(at.y).setName(stoneSpotId(i));
  g.fillStyle(0x1c1a16, 0.3).fillEllipse(0, 1, size * 1.9, 16);
  g.fillStyle(0x5e6168, 1).fillRoundedRect(-size * 0.85, -size * 1.25, size * 1.7, size * 1.25, 12);
  g.fillStyle(0x8d929b, 1).fillRoundedRect(-size * 0.85, -size * 1.25, size * 1.7, size * 1.05, 12);
  for (let d = 0; d < dots; d++) g.fillStyle(0xfff3cf, 1).fillCircle((d % 3 - 1) * 13, -size * 0.92 + Math.floor(d / 3) * 14, 4);
  return g;
}

/** 새까맣게 그을린 바위 */
function drawScorchedRock(ctx: StageContext): Phaser.GameObjects.GameObject[] {
  const { scene } = ctx, { x, y } = SCORCHED_ROCK;
  const soot = scene.add.graphics().setDepth(-60);
  soot.fillStyle(0x14100e, 0.34).fillEllipse(x + 10, y - 46, 300, 96).fillStyle(0x14100e, 0.4).fillEllipse(x - 20, y - 52, 190, 60);
  const rock = scene.add.image(x, y - 42, defaultPropsTexture(ctx.mapId), 'boulders').setOrigin(0.5, 1).setDepth(y - 42).setTint(0x4d4240);
  rock.setScale(190 / rock.width);
  return [soot, rock];
}

/** 비탈의 결: 수레가 오르는 두 구간에 통나무를 가로로 깐다 */
function drawSlopes(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-70), length = roadLength(ESCORT_ROUTE.path);
  for (const { from, to } of ESCORT_ROUTE.slopes) {
    for (let at = from; at <= to; at += 0.022) {
      const { x, y, dx, dy } = poseOnRoad(ESCORT_ROUTE.path, at * length);
      // 바퀴가 미끄러지지 않게 가로로 박은 통나무. 길의 결처럼 보이도록 끝을 조금씩 어긋나게 둔다.
      const half = 40 + Math.round(at * 1000) % 3 * 7;
      g.lineStyle(12, 0x2c2117, 0.32).lineBetween(x - dy * half, y + dx * half + 4, x + dy * half, y - dx * half + 4);
      g.lineStyle(9, 0x5d4530, 0.85).lineBetween(x - dy * half, y + dx * half, x + dy * half, y - dx * half);
      g.lineStyle(3, 0x93734e, 0.8).lineBetween(x - dy * half, y + dx * half - 2, x + dy * half, y - dx * half - 2);
    }
  }
  return g;
}

export const PILGRIM_GORGE_STAGE: StageDefinition<MapStage & WagonPainter> = {
  id: 'pilgrim-gorge',
  preload(scene, quests) {
    preloadWagon(scene);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, whiteCartPeople(quests, PILGRIM_GORGE));
    preloadMonsters(scene, [{ key: 'ember-wolf' }]);
  },
  create(ctx) {
    const { scene } = ctx, first = ctx.quests;
    const parts: Phaser.GameObjects.GameObject[] = [...drawScorchedRock(ctx), drawSlopes(scene)];
    const spot = wagonSpot(first), team = spot && new WagonTeam(ctx, spot, wagonHeading(first));
    const hoist = new HoistView(scene);
    // 10장 메인 1을 마치면 서쪽 길이 하얀 샘 성읍으로 이어진다.
    const roadSpot: Interactable = gorgeRoadOpen(first) ? { ...WHITE_SPRING_ROAD, enter: GORGE_TO_TOWN } : { ...WHITE_SPRING_ROAD, inspect: { label: '하얀 샘 쪽 길', get text() { return whiteSpringRoadText(ctx.quests); } } };
    if (hoistOpen(first)) hoist.solve();
    const fire = placeFire(scene, GORGE_FIRE, 'gorge-campfire');
    fire?.setVisible(hoistOpen(first));
    const night = gorgeNight(first) ? whiteCartPeople(first, PILGRIM_GORGE).find(n => n.id === 'linea') : undefined;
    if (night) parts.push(placeSeat(scene, night));
    const push = scene.add.graphics().setDepth(-40);
    const glow = scene.add.graphics().setDepth(262).setVisible(false);
    parts.push(push, glow);
    const fit = new FitCare();
    /** 수레가 오르는 장면 (승강대를 맞춘 뒤의 대사 동안) */
    let lifting = false;
    let step = lowerRoadStep(first);
    const stoneSpots = HOIST_STONES.map((at, i): Interactable => ({ id: stoneSpotId(i), x: at.x, y: at.y + 34, radius: 62, markerHeight: 100 }));

    const drawPush = (view: WagonView | undefined, now: number) => {
      push.clear();
      if (!view?.pushSpot) return;
      const { x, y } = view.pushSpot, on = view.state === 'pushed', pulse = 0.5 + 0.3 * Math.sin(now / 160);
      push.fillStyle(on ? 0x9fe0a0 : 0xffd76a, on ? 0.28 : 0.2).fillEllipse(x, y, 150, 62).lineStyle(4, on ? 0xb8f5b8 : 0xffe9a8, pulse).strokeEllipse(x, y, 150, 62);
    };
    const drawGlow = (now: number) => {
      const beat = 0.8 + 0.2 * Math.sin(now / 420) * Math.sin(now / 173);
      glow.clear();
      for (let i = 0; i < 5; i++) glow.fillStyle(i < 3 ? 0xff5a22 : 0xffb04a, 0.13 * beat).fillEllipse(1420, 150, 1500 - i * 250, 420 - i * 66);
      for (let i = 0; i < 7; i++) {
        const rise = ((now / 5200 + i * 0.37) % 1);
        glow.fillStyle(0x2a2226, 0.32 * (1 - rise)).fillEllipse(1120 + i * 100 + Math.sin(now / 900 + i) * 20, 270 - rise * 260, 110 + rise * 130, 60 + rise * 70);
      }
    };

    return {
      sync(quests) {
        const next = lowerRoadStep(quests);
        const at = wagonSpot(quests);
        // 새벽 싸움이 끝나면 수레가 스스로 윗길로 나선다. 다른 단계는 화면이 어두워진 사이에 옮긴다.
        if (team && at && next !== step && next === 6) team.rollTo(at);
        step = next;
        ctx.setObstacles(stageObstacles(quests));
        glow.setVisible(gorgeBurning(quests));
        const priest = ctx.npcById(PRIEST);
        if (priest) ctx.setTalkable(priest, !escortActive(quests));
      },
      roll(view) {
        if (!team) return;
        if (!view) { drawPush(undefined, ctx.now); team.stand(team.at); return; }
        team.move(view.pose, view.pose.dx < -0.3 ? -1 : 1, view.state === 'rolling' || view.state === 'pushed');
        drawPush(view, ctx.now);
      },
      update(now, dt) {
        team?.update(dt);
        if (gorgeBurning(ctx.quests)) drawGlow(now);
        if (hoistActive(ctx.quests) && !ctx.isLeaving(ctx.npcById(PRIEST)!) && hoist.puzzle.hintDue(dt * 1000)) {
          ctx.speak([say(PRIEST, '순례 사제', '빈 수레가 여덟, 탄 사람이 셋, 자루가 하나씩이라오. 우리는 아가씨 하나에 자루 둘이지. …셈은 젊은이에게 맡기리다.')]);
        }
      },
      dialogueUpdate(ms) {
        if (!lifting || !team) return;
        const wagon = team.at, ready = Math.abs(wagon.x - HOIST.x) < 2;
        if (!ready) {
          const dx = HOIST.x - wagon.x, dy = HOIST.bottom + 14 - wagon.y, left = Math.hypot(dx, dy), stepBy = Math.min(1, (ROLL_SPEED * ms) / 1000 / left);
          team.move({ x: wagon.x + dx * stepBy, y: wagon.y + dy * stepBy }, 1, true);
          return;
        }
        hoist.lift = Math.min(HOIST.bottom - HOIST.top, hoist.lift + (LIFT_SPEED * ms) / 1000);
        hoist.draw();
        const floor = HOIST.bottom + 14 - hoist.lift;
        team.stand({ x: HOIST.x, y: floor });
        // 시온과 사제도 수레 양옆에 서서 함께 오른다.
        ctx.placeHero({ x: HOIST.x + 92, y: floor + 6 });
        ctx.npcById(PRIEST)?.placeAt(HOIST.x - 96, floor + 6);
      },
      inspectionLine(spotId: InspectSpot, index: number) {
        if (spotId === 'gorge-fire' && index === 0) { glow.setVisible(true); drawGlow(ctx.now); scene.cameras.main.shake(700, 0.007); }
      },
      choice(spotId): StageChoice | undefined {
        if (spotId === HOIST_SPOT_ID && hoistActive(ctx.quests)) return leverChoice(hoist, () => { lifting = true; });
        if (spotId !== FIT_SPOT_ID || step !== 6 || fit.done) return undefined;
        if (team?.rolling) team.stand(WAGON_ON_UPPER_ROAD);
        return {
          title: fit.round === 0 ? '리네아가 숨을 몰아쉰다. 무엇부터?' : '그다음은?',
          hint: '에일라의 말을 떠올리자. 차례가 있었다.',
          options: FIT_OPTIONS.map(option => ({ label: option.label, choose: () => {
            const round = fit.round;
            if (!fit.choose(option.id)) return { lines: [hero(fit.whyNot(option.id))] };
            return { lines: FIT_LINES[round]!, records: fit.done ? 'linea-fit' as const : undefined };
          } })),
        };
      },
      get liveSpots() {
        if (hoistOpen(ctx.quests)) return LIFT_SPOTS;
        if (!hoistActive(ctx.quests) || hoist.puzzle.solved) return NO_SPOTS;
        stoneSpots.forEach((at, i) => {
          const loaded = hoist.puzzle.inBasket(i);
          at.act = loaded ? IN_BASKET[i]! : ON_GROUND[i]!;
        });
        return stoneSpots;
      },
      use(spotId) {
        const i = stoneSpots.findIndex(s => s.id === spotId);
        if (i < 0) return;
        hoist.toggle(i);
        ctx.callout(`바구니의 무게: 점 ${hoist.puzzle.weight}`);
      },
      spots: quests => [roadSpot, ...(gorgeRestOpen(quests) ? [{ ...GORGE_REST_SPOT }] : [])],
      hint: quests => hoistActive(quests) ? '순례 협곡 · 균형돌로 수레와 무게를 맞춰 승강대를 움직이세요'
        : gorgeBurning(quests) ? '순례 협곡 · 북쪽 하늘이 붉다' : hoistOpen(quests) ? '순례 협곡 윗길 · 하얀 샘 성읍까지 하루 길' : undefined,
      destroy() {
        for (const part of parts) part.destroy();
        team?.destroy();
        hoist.destroy();
        fire?.destroy();
      },
    };
  },
};

const ON_GROUND = STONE_NAMES.map(name => ({ button: '담기', marker: `▼ ${name} 돌` }));
const IN_BASKET = STONE_NAMES.map(name => ({ button: '꺼내기', marker: `▼ ${name} 돌 (바구니)` }));

/** 손잡이: 당겨 보거나 곁의 표지를 읽는다 */
function leverChoice(hoist: HoistView, lifted: () => void): StageChoice {
  const { puzzle } = hoist;
  return {
    title: '순례 승강대',
    hint: puzzle.weight ? `지금 바구니의 무게는 점 ${puzzle.weight}이다.` : '바구니가 비어 있다. 곁에 점이 새겨진 돌 넷이 놓여 있다.',
    options: [
      { label: '손잡이 당기기', choose: () => {
        const pull = puzzle.pull();
        if (pull === 'light') return { lines: [narrate('순례 승강대', '밧줄이 팽팽해지기만 하고 발판은 꿈쩍도 하지 않는다. 바구니가 수레보다 가볍다.')] };
        if (pull === 'heavy') return { lines: [narrate('순례 승강대', '발판이 덜컥 튀더니 멈춤쇠가 철컥 걸린다. 바구니가 수레보다 무겁다.')] };
        lifted();
        return { lines: [
          narrate('순례 승강대', '딱 맞았다. 사제가 수레를 발판 위로 끌고, 시온도 그 옆에 뛰어오른다.'),
          say('linea', '리네아', '시온, 우리 떠 있어! 강이 보여. 우리가 건너온 강.'),
          say(PRIEST, '순례 사제', '마흔 해를 다녀도 여기서는 눈을 감는다오. …다 왔소?'),
          hero('거의요. 하나, 둘… 닿았다.'),
        ], records: 'cart-hoist' as const };
      } },
      { label: '표지 읽기', choose: () => ({ lines: [
        narrate('승강대의 표지', `빈 수레 ${HOIST_LOAD.wagon}. 탄 사람 하나에 ${HOIST_LOAD.rider}. 짐 한 자루에 ${HOIST_LOAD.sack}.`),
        narrate('승강대의 표지', '아래에 작게 적혀 있다. 「돌이 사람보다 무거우면 사람이 다친다. 셈하고 당길 것.」'),
        hero('(탄 사람은 리네아 하나. 짐은 두 자루.)'),
      ] }) },
    ],
  };
}
