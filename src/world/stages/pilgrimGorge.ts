// 9장 메인 2 「순례자 아랫길」의 순례 협곡: 하얀 수레(서 있는 자리와 구르는 모습), 순례 승강대의 균형돌, 야영 자리의 불, 발작 달래기, 붉어진 하늘.
// 호위의 진행은 scenes/game/encounters/WagonEscort.ts, 퍼즐 규칙은 story/cartHoist.ts와 careSteps.ts.
import { plateauOpen, slopeCooled } from '../../story/chapterElevenSteps';
import { PLATEAU_FOOT, PLATEAU_PATH } from '../plateauFoot';
import type Phaser from 'phaser';
import cliffAUrl from '../../assets/maps/pilgrim-gorge/objects/cliff-a.webp?url';
import cliffBUrl from '../../assets/maps/pilgrim-gorge/objects/cliff-b.webp?url';
import bridgeUrl from '../../assets/maps/pilgrim-gorge/objects/broken-bridge.webp?url';
import scorchedRockUrl from '../../assets/maps/pilgrim-gorge/objects/scorched-rock.webp?url';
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
import { GORGE_BROKEN_BRIDGE_TEXTURE, GORGE_CLIFF_TEXTURES, GORGE_FIRE, GORGE_SCORCHED_ROCK_TEXTURE, HOIST, HOIST_BASKET, HOIST_LEVER, HOIST_STONES, HOIST_TOP, PILGRIM_GORGE, WHITE_SPRING_ROAD } from '../pilgrimGorge';
import type { WagonPainter, WagonView } from '../wagonPainter';
import { drawOnce } from '../chapterOneArt';
import { FIRE, placeFire } from './blizzardPass';
import { loadStageImage } from './frostRidge';
import { GorgeFireView, preloadGorgeFire } from './gorgeFireView';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { placeSeat, placeWagon, preloadWagon, wagonFootprint } from './whiteCartArt';

/** 작은 무늬는 두 배로 구워 또렷하게 둔다 */
const BAKE = 2;

const EXTRA_ART = import.meta.glob<string>('../../assets/maps/pilgrim-gorge/{hoist,care}/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const CARE_POSES = ['care-unwell', 'care-head', 'care-hands', 'care-settled'] as const;
const HOIST_DECK_Y = HOIST.bottom + 14;
// 시온의 기본 월드 배율과 맞춘 시트. 리네아의 앉은 위치는 여섯 칸에 공통으로 둔다.
const CARE_SCALE = 0.5;
const CARE_ORIGIN_X = 307 / 448;
const CARE_BREATH_SETTLES_LINE = 5;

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
  private readonly frame: Phaser.GameObjects.Image;
  private readonly ropes: Phaser.GameObjects.Graphics;
  private readonly deck: Phaser.GameObjects.Image;
  private readonly basket: Phaser.GameObjects.Image;
  private readonly lever: Phaser.GameObjects.Image;
  private readonly stones: readonly Phaser.GameObjects.Container[];

  constructor(scene: Phaser.Scene) {
    const { x, bottom } = HOIST;
    this.frame = scene.add.image(x, bottom, 'hoist-frame').setOrigin(0.5, 1)
      .setDisplaySize(312, 474).setDepth(bottom - 41).setName('cart-hoist');
    this.ropes = scene.add.graphics().setDepth(bottom - 40);
    this.deck = scene.add.image(x, HOIST_DECK_Y, 'hoist-deck').setOrigin(0.5, 0.53)
      .setDisplaySize(244, 78).setName('cart-hoist-deck');
    this.basket = scene.add.image(HOIST_BASKET.x, HOIST_BASKET.y, 'hoist-basket').setOrigin(0.5, 1)
      .setDisplaySize(108, 103).setDepth(HOIST_BASKET.y);
    this.lever = scene.add.image(HOIST_LEVER.x - 20, HOIST_LEVER.y - 20, 'hoist-lever').setOrigin(0.5, 1)
      .setDisplaySize(151, 135).setDepth(HOIST_LEVER.y - 20);
    this.stones = STONES.map((dots, i) => placeWeight(scene, dots, i));
    this.draw();
  }

  solve(): void { this.puzzle.solved = true; this.stones.forEach((_, i) => this.placeStone(i, [0, 2, 3].includes(i))); this.draw(); }

  toggle(i: number): void {
    this.placeStone(i, this.puzzle.toggle(i));
  }

  private placeStone(i: number, loaded: boolean): void {
    const at = loaded ? { x: HOIST_BASKET.x - 31 + i * 20, y: HOIST_BASKET.y - 19 - (i % 2) * 9 } : HOIST_STONES[i]!;
    this.stones[i]!.setPosition(at.x, at.y).setScale(loaded ? 0.48 : 1).setDepth(loaded ? HOIST_BASKET.y + 1 : at.y);
  }

  draw(): void {
    const { x, top } = HOIST, pulleyY = top - 13, y = HOIST_DECK_Y - this.lift;
    this.deck.setY(y).setDepth(y - 2);
    const g = this.ropes.clear();
    for (const [width, color] of [[6, 0x32251a], [3, 0xaa8456]] as const) {
      g.lineStyle(width, color, 0.98);
      for (const side of [-1, 1]) g.lineBetween(x + side * 60, pulleyY, x + side * 101, y - 12);
      g.lineBetween(x + 60, pulleyY, HOIST_BASKET.x, HOIST_BASKET.y - 95);
    }
  }

  destroy(): void {
    for (const part of [this.frame, this.ropes, this.deck, this.basket, this.lever, ...this.stones]) part.destroy();
  }
}

function placeWeight(scene: Phaser.Scene, dots: number, i: number): Phaser.GameObjects.Container {
  const { x, y } = HOIST_STONES[i]!, width = 48 + dots * 5, height = width * 0.81;
  const art = scene.add.image(0, 0, `hoist-stone-${dots}`).setOrigin(0.5, 1).setDisplaySize(width, height);
  const marks = scene.add.image(0, 0, stoneMarks(scene, dots, width, height)).setOrigin(0.5, 1).setScale(1 / BAKE);
  return scene.add.container(x, y, [art, marks]).setDepth(y).setName(stoneSpotId(i));
}

/** 돌에 새긴 점. 원화 위에 규칙이 정한 수만큼 새겨 배율과 상관없이 정확히 읽게 하고, 한 번만 굽는다. */
function stoneMarks(scene: Phaser.Scene, dots: number, width: number, height: number): string {
  const key = `gorge-stone-marks-${dots}`;
  drawOnce(scene, key, Math.ceil(width * BAKE), Math.ceil(height * BAKE), pen => {
    pen.scale(BAKE, BAKE);
    const dot = (x: number, y: number, radius: number, color: string) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc(x, y, radius, 0, Math.PI * 2);
      pen.fill();
    };
    for (let d = 0; d < dots; d++) {
      const row = Math.floor(d / 3), count = Math.min(3, dots - row * 3);
      const x = width / 2 + (d % 3 - (count - 1) / 2) * width * 0.16, y = height * (0.43 + row * 0.19);
      dot(x, y, 4.6, 'rgba(50, 42, 35, 0.94)');
      dot(x, y - 0.6, 3.3, '#f9de9c');
    }
  });
  return key;
}

/** 새까맣게 그을린 바위 */
function placeScorchedRock(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const { x, y } = SCORCHED_ROCK;
  const rock = scene.add.image(x, y - 42, GORGE_SCORCHED_ROCK_TEXTURE).setOrigin(0.5, 1).setDepth(y - 42);
  return rock.setScale(190 / rock.width).setName('gorge-scorched-rock');
}

/** 비탈의 결: 수레가 오르는 두 구간에 가로로 깐 통나무. 움직이지 않으므로 구간마다 한 장으로 굽는다. */
function placeSlopes(scene: Phaser.Scene): Phaser.GameObjects.Image[] {
  const length = roadLength(ESCORT_ROUTE.path);
  return ESCORT_ROUTE.slopes.map(({ from, to }, i) => {
    const logs: SlopeLog[] = [];
    for (let at = from; at <= to; at += 0.022) {
      const { x, y, dx, dy } = poseOnRoad(ESCORT_ROUTE.path, at * length);
      // 바퀴가 미끄러지지 않게 가로로 박은 통나무. 길의 결처럼 보이도록 끝을 조금씩 어긋나게 둔다.
      const half = 40 + Math.round(at * 1000) % 3 * 7;
      logs.push({ x, y, sideX: -dy * half, sideY: dx * half });
    }
    const xs = logs.map(l => l.x), ys = logs.map(l => l.y);
    const left = Math.floor(Math.min(...xs)) - LOG_PAD, top = Math.floor(Math.min(...ys)) - LOG_PAD;
    const key = `gorge-slope-${i}`;
    drawOnce(scene, key, Math.ceil(Math.max(...xs)) + LOG_PAD - left, Math.ceil(Math.max(...ys)) + LOG_PAD - top, pen => {
      pen.translate(-left, -top);
      pen.lineCap = 'butt';
      for (const log of logs) drawLog(pen, log);
    });
    return scene.add.image(left, top, key).setOrigin(0).setDepth(-70).setName(key);
  });
}

interface SlopeLog extends Point { sideX: number; sideY: number }
/** 통나무 끝과 그림자까지 들어가는 여유 */
const LOG_PAD = 70;

function drawLog(pen: CanvasRenderingContext2D, { x, y, sideX, sideY }: SlopeLog): void {
  for (const [width, color, down] of [[12, 'rgba(44, 33, 23, 0.32)', 4], [9, 'rgba(93, 69, 48, 0.85)', 0], [3, 'rgba(147, 115, 78, 0.8)', -2]] as const) {
    pen.lineWidth = width;
    pen.strokeStyle = color;
    pen.beginPath();
    pen.moveTo(x + sideX, y + sideY + down);
    pen.lineTo(x - sideX, y - sideY + down);
    pen.stroke();
  }
}

/** 협곡의 절벽 그림 (11장 벽 밑 길의 벽도 함께 쓴다) */
export function preloadGorgeCliffs(scene: Phaser.Scene): void {
  loadStageImage(scene, GORGE_CLIFF_TEXTURES[0], cliffAUrl);
  loadStageImage(scene, GORGE_CLIFF_TEXTURES[1], cliffBUrl);
}

export const PILGRIM_GORGE_STAGE: StageDefinition<MapStage & WagonPainter> = {
  id: 'pilgrim-gorge',
  preload(scene, quests) {
    preloadWagon(scene);
    preloadGorgeFire(scene);
    for (const [path, url] of Object.entries(EXTRA_ART)) {
      loadStageImage(scene, path.slice(path.lastIndexOf('/') + 1, -5), url);
    }
    preloadGorgeCliffs(scene);
    loadStageImage(scene, GORGE_BROKEN_BRIDGE_TEXTURE, bridgeUrl);
    loadStageImage(scene, GORGE_SCORCHED_ROCK_TEXTURE, scorchedRockUrl);
    loadStageImage(scene, FIRE, fireUrl);
    preloadNpcs(scene, whiteCartPeople(quests, PILGRIM_GORGE));
    preloadMonsters(scene, [{ key: 'ember-wolf' }]);
  },
  create(ctx) {
    const { scene } = ctx, first = ctx.quests;
    const parts: Phaser.GameObjects.GameObject[] = [placeScorchedRock(scene), ...placeSlopes(scene)];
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
    const omen = new GorgeFireView(scene);
    omen.setActive(gorgeBurning(first));
    parts.push(push);
    const fit = new FitCare();
    const care = scene.add.image(0, 0, CARE_POSES[0]).setOrigin(CARE_ORIGIN_X, 1).setScale(CARE_SCALE)
      .setName('linea-gorge-care').setVisible(false);
    parts.push(care);
    let step = lowerRoadStep(first);
    let caring = false;
    const hideCareHero = (hidden: boolean) => {
      if (caring === hidden) return;
      caring = hidden;
      ctx.setHeroVisible(!hidden);
    };
    const positionCare = () => {
      const at = team?.at ?? WAGON_ON_UPPER_ROAD;
      care.setPosition(at.x + 18, at.y + 46).setDepth(at.y + 48);
    };
    const careIdle = () => {
      const pose = step === 7 || fit.done ? 'care-relieved' : fit.round > 0 ? 'care-waiting' : CARE_POSES[0];
      care.setTexture(pose).setVisible((step === 6 || step === 7) && !team?.rolling);
    };
    const careCue = (round: number) => (line?: number) => {
      hideCareHero(line !== undefined);
      if (line === undefined) { careIdle(); return; }
      const pose = round === 0 ? CARE_POSES[1]
        : round === 1 || line < CARE_BREATH_SETTLES_LINE ? CARE_POSES[2] : CARE_POSES[3];
      care.setTexture(pose).setVisible(true);
    };
    positionCare();
    careIdle();
    /** 수레가 오르는 장면 (승강대를 맞춘 뒤의 대사 동안) */
    let lifting = false;
    const stoneSpots = HOIST_STONES.map((at, i): Interactable => ({ id: stoneSpotId(i), x: at.x, y: at.y + 34, radius: 62, markerHeight: 100 }));

    const drawPush = (view: WagonView | undefined, now: number) => {
      push.clear();
      if (!view?.pushSpot) return;
      const { x, y } = view.pushSpot, on = view.state === 'pushed', pulse = 0.5 + 0.3 * Math.sin(now / 160);
      push.fillStyle(on ? 0x9fe0a0 : 0xffd76a, on ? 0.28 : 0.2).fillEllipse(x, y, 150, 62).lineStyle(4, on ? 0xb8f5b8 : 0xffe9a8, pulse).strokeEllipse(x, y, 150, 62);
    };
    return {
      sync(quests) {
        const next = lowerRoadStep(quests);
        const at = wagonSpot(quests);
        // 새벽 싸움이 끝나면 수레가 스스로 윗길로 나선다. 다른 단계는 화면이 어두워진 사이에 옮긴다.
        if (team && at && next !== step && next === 6) team.rollTo(at);
        if (step !== next) omen.clearCue();
        step = next;
        positionCare();
        if (!caring) careIdle();
        ctx.setObstacles(stageObstacles(quests));
        omen.setActive(gorgeBurning(quests));
        const priest = ctx.npcById(PRIEST);
        if (priest) ctx.setTalkable(priest, !escortActive(quests));
      },
      roll(view) {
        if (!team) return;
        if (!view) { drawPush(undefined, ctx.now); team.stand(team.at); return; }
        team.move(view.pose, view.pose.dx < -0.3 ? -1 : 1, view.state === 'rolling' || view.state === 'pushed');
        drawPush(view, ctx.now);
      },
      update(_now, dt) {
        const wasRolling = !!team?.rolling;
        team?.update(dt);
        if (wasRolling && !team?.rolling && !caring) careIdle();
        if (care.visible) positionCare();
        omen.setNear(ctx.hero.x > 1650);
        omen.update(dt * 1000);
        if (hoistActive(ctx.quests) && !ctx.isLeaving(ctx.npcById(PRIEST)!) && hoist.puzzle.hintDue(dt * 1000)) {
          ctx.speak([say(PRIEST, '순례 사제', '빈 수레가 여덟, 탄 사람이 셋, 자루가 하나씩이라오. 우리는 아가씨 하나에 자루 둘이지. …셈은 젊은이에게 맡기리다.')]);
        }
      },
      dialogueUpdate(ms) {
        omen.update(ms);
        if (!lifting || !team) return;
        const wagon = team.at, ready = Math.abs(wagon.x - HOIST.x) < 2;
        if (!ready) {
          const dx = HOIST.x - wagon.x, dy = HOIST.bottom + 14 - wagon.y, left = Math.hypot(dx, dy), stepBy = Math.min(1, (ROLL_SPEED * ms) / 1000 / left);
          team.move({ x: wagon.x + dx * stepBy, y: wagon.y + dy * stepBy }, 1, true);
          return;
        }
        hoist.lift = Math.min(HOIST.bottom - HOIST.top, hoist.lift + (LIFT_SPEED * ms) / 1000);
        hoist.draw();
        const floor = HOIST_DECK_Y - hoist.lift;
        team.stand({ x: HOIST.x, y: floor });
        // 시온과 사제도 수레 양옆에 서서 함께 오른다.
        ctx.placeHero({ x: HOIST.x + 92, y: floor + 6 });
        ctx.npcById(PRIEST)?.placeAt(HOIST.x - 96, floor + 6);
      },
      inspectionLine(spotId: InspectSpot, index: number) {
        if (spotId !== 'gorge-fire') return;
        omen.cue(index);
        if (index === 0) scene.cameras.main.shake(700, 0.007);
      },
      choice(spotId): StageChoice | undefined {
        if (spotId === HOIST_SPOT_ID && hoistActive(ctx.quests)) return leverChoice(hoist, () => { lifting = true; });
        if (spotId !== FIT_SPOT_ID || step !== 6 || fit.done) return undefined;
        if (team?.rolling) team.stand(WAGON_ON_UPPER_ROAD);
        positionCare();
        return {
          title: fit.round === 0 ? '리네아가 숨을 몰아쉰다. 무엇부터?' : '그다음은?',
          hint: '에일라의 말을 떠올리자. 차례가 있었다.',
          options: FIT_OPTIONS.map(option => ({ label: option.label, choose: () => {
            const round = fit.round;
            if (!fit.choose(option.id)) return { lines: [hero(fit.whyNot(option.id))] };
            return { lines: FIT_LINES[round]!, records: fit.done ? 'linea-fit' as const : undefined, cue: careCue(round) };
          } })),
        };
      },
      get liveSpots() {
        if (hoistOpen(ctx.quests)) return LIFT_SPOTS;
        if (!hoistActive(ctx.quests) || hoist.puzzle.solved) return NO_SPOTS;
        stoneSpots.forEach((at, i) => {
          const loaded = hoist.puzzle.inBasket(i);
          if (loaded) {
            at.x = HOIST_BASKET.x - 31 + i * 20;
            at.y = HOIST_BASKET.y + 18;
          } else {
            at.x = HOIST_STONES[i]!.x;
            at.y = HOIST_STONES[i]!.y + 34;
          }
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
      exitBlock: (exit, quests) => exit.to === PLATEAU_FOOT && !plateauOpen(quests)
        ? slopeCooled(quests) ? '비탈부터 살펴보자' : '바위가 아직 뜨겁다 · 지금은 오를 수 없어' : undefined,
      spots: quests => [plateauPath(quests), roadSpot, ...(gorgeRestOpen(quests) ? [{ ...GORGE_REST_SPOT }] : [])],
      hint: quests => hoistActive(quests) ? '순례 협곡 · 균형돌로 수레와 무게를 맞춰 승강대를 움직이세요'
        : gorgeBurning(quests) ? '순례 협곡 · 북쪽 하늘이 붉다' : hoistOpen(quests) ? '순례 협곡 윗길 · 하얀 샘 성읍까지 하루 길' : undefined,
      destroy() {
        hideCareHero(false);
        for (const part of parts) part.destroy();
        team?.destroy();
        hoist.destroy();
        omen.destroy();
        fire?.destroy();
      },
    };
  },
};

/** 북동쪽 고원으로 오르는 비탈: 11장에는 다 식어 있다 */
const plateauPath = (quests: QuestState): Interactable => ({ ...PLATEAU_PATH, inspect: { label: '고원으로 오르는 비탈', text: slopeCooled(quests)
  ? '북동쪽 바위 고원으로 오르는 비탈이다. 뜨겁던 바위가 다 식었다. 그라벤 쪽 길이다.'
  : '북동쪽 바위 고원으로 오르는 비탈이다. 그라벤 쪽이라고 한다. 바위가 볕에 데운 것보다 따뜻하다.' } });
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
          narrate('순례 승강대', '딱 맞았다. 사제가 수레를 발판 위로 올리고 멈춤쇠를 풀자, 시온과 사제도 양옆 줄을 잡은 채 천천히 함께 오른다.'),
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
