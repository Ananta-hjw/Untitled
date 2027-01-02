// 15장 「반나절」의 해받이 마을과 지하 창고 무대 (docs/story-part3.md 제15장): 간밤의 흔적 넷, 카이렌이 짚는 자리, 열린 창고 문, 눈 돌리기, 휜 거울.
// 사람과 신호대는 stages/sunlitVillage.ts가 맡는다. 싸움은 encounters/RoofSwarm.ts·WallDescender.ts.
import type Phaser from 'phaser';
import cellarOpenUrl from '../../assets/chapter15/village/cellar-open.webp?url';
import rubbleUrl from '../../assets/chapter15/village/cliff-rubble.webp?url';
import manUrl from '../../assets/chapter15/village/man-relieved.webp?url';
import womanUrl from '../../assets/chapter15/village/woman-relieved.webp?url';
import mirrorUrl from '../../assets/chapter15/village/mirror-bent.webp?url';
import { preloadMonsters } from '../../combat/MonsterSprite';
import { preloadGravity } from '../../combat/wallDescenderArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CELLAR_SIGNAL_LINE, CHAPTER_FIFTEEN_FOLK, KAIREN_ON_WATCH, KAIREN_READY, chapterFifteenNpcs } from '../../story/chapterFifteen';
import {
  beaconStep, cellarOpen, cellarStep, chapterFifteenStarted, daysStep, eyeTurnActive, mirrorBent, reliefNight, villageRescue, villageRestored, watcherOnCliff,
} from '../../story/chapterFifteenSteps';
import { DARK_SIGNAL_DONE, DARK_SIGNAL_HINT, DARK_SIGNAL_SPOT_ID, DARK_SIGNAL_WRONG, NIGHT_TURNS, TRACES, TraceWalk, trace, type NightTurn, type TraceId } from '../../story/darkSignal';
import { MatchPuzzle } from '../../story/matchPuzzle';
import { MIRROR_MEND_SPOT_ID } from '../../story/mirrorMend';
import { PuzzleHint } from '../../story/puzzleHint';
import type { InspectSpot, QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import { CELLAR_CRACK } from '../jornCellar';
import type { Point } from '../maps';
import type { RescuePainter, SwarmMark } from '../rescuePainter';
import { CELLAR_FRONT, FIELD_MIRRORS, HOUSE_TEXTURES, SIGNAL_STAND, SUPPER_TABLE } from '../sunlitVillage';
import { EyeTurnView } from './eyeTurnView';
import { CellarSignalView } from './cellarSignalView';
import { CELLAR_FOOTPRINTS, CEILING_CRACK, COVERED_LANTERN, SUPPER_POT, preloadCeilingCrack, preloadRescueClues } from './chapterFifteenArt';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { BENT_MIRROR_ART, MirrorMendView } from './mirrorMendView';
import { registerPlateauProps } from './plateauProps';
import { SwarmMarkView } from './swarmMarkView';
import { syncPeople } from './syncPeople';

const CELLAR_OPEN = 'sunlit-cellar-open', RUBBLE = 'sunlit-cliff-rubble', MAN = 'sunlit-man-relieved', WOMAN = 'sunlit-woman-relieved';
/** 벽에서 떨어진 돌 무더기 */
const RUBBLE_AT = { x: 2330, y: 730, width: 250, rx: 112, ry: 34 } as const;
const NO_SPOTS: readonly Interactable[] = [];
/** 창고에서 나온 다른 사람들: 어귀에 모인 자리와 저녁 자리 */
const AT_GATE: readonly Point[] = [{ x: 800, y: 1390 }, { x: 640, y: 1640 }];
const AT_SUPPER: readonly Point[] = [{ x: SUPPER_TABLE.x - 330, y: SUPPER_TABLE.y + 70 }, { x: SUPPER_TABLE.x - 250, y: SUPPER_TABLE.y + 170 }];

/** 문 앞의 자리는 잠긴 문(map의 door-sunlit-cellar)보다 넓게 잡아 먼저 닿는다. 가운데가 문 자리와 같다 */
const TRACE_AT: Readonly<Record<TraceId, Omit<Interactable, 'id'>>> = {
  'covered-lamp': { x: SIGNAL_STAND.x, y: SIGNAL_STAND.y + 44, radius: 110, markerHeight: 190 },
  'fallen-stones': { x: RUBBLE_AT.x, y: RUBBLE_AT.y + 40, radius: 140, markerHeight: 150 },
  'barred-door': { ...CELLAR_FRONT, radius: 150, markerHeight: 150, reach: { rx: 150, up: 80, down: 97 } },
  'bent-mirror': { x: FIELD_MIRRORS[2]!.x, y: FIELD_MIRRORS[2]!.y + 46, radius: 115, markerHeight: 110 },
};
const TRACE_SPOTS: Readonly<Record<TraceId, Interactable>> = Object.fromEntries(TRACES.map(({ id, spotId, mark }) =>
  [id, { id: spotId, ...TRACE_AT[id], act: { button: '살펴보기', marker: `◆ ${mark}` } }])) as unknown as Record<TraceId, Interactable>;
const PIECE_TOGETHER: readonly Interactable[] = [{ id: DARK_SIGNAL_SPOT_ID, x: KAIREN_ON_WATCH.x - 110, y: KAIREN_ON_WATCH.y + 6, radius: 130, markerHeight: 120 }];

export interface SunlitRescueStage extends MapStage, RescuePainter {
  readonly traces: TraceWalk;
  readonly eyes?: EyeTurnView;
}

export const SUNLIT_RESCUE_STAGE: StageDefinition<SunlitRescueStage> = {
  id: 'sunlit-rescue',
  active: chapterFifteenStarted,
  preload(scene, quests) {
    loadStageImage(scene, CELLAR_OPEN, cellarOpenUrl);
    loadStageImage(scene, BENT_MIRROR_ART, mirrorUrl);
    if (villageRescue(quests)) {
      preloadRescueClues(scene);
      loadStageImage(scene, RUBBLE, rubbleUrl);
      loadStageImage(scene, MAN, manUrl);
      loadStageImage(scene, WOMAN, womanUrl);
      if ((beaconStep(quests) ?? 0) <= 2) preloadGravity(scene);
      if (watcherOnCliff(quests)) preloadMonsters(scene, [{ key: 'wall-descender' }]);
    }
    // 이 날 여기서 쓸 이야기 자세(카이렌의 무게, 요른과 노라)도 함께 부른다.
    preloadNpcs(scene, [...CHAPTER_FIFTEEN_FOLK, ...chapterFifteenNpcs(quests, 'sunlit-village'), ...((beaconStep(quests) ?? 0) <= 2 ? [KAIREN_READY] : [])]);
  },
  create: ctx => new SunlitRescue(ctx),
};

class SunlitRescue implements SunlitRescueStage {
  readonly traces = new TraceWalk();
  readonly eyes?: EyeTurnView;
  private readonly turns = new MatchPuzzle<TraceId, NightTurn>(NIGHT_TURNS, TRACES.map(t => t.id));
  private readonly nudge = new PuzzleHint();
  private readonly mending: MirrorMendView;
  private readonly marks?: SwarmMarkView;
  private readonly rubble?: Phaser.GameObjects.Image;
  private readonly coveredLantern?: Phaser.GameObjects.Image;
  private readonly footprints?: Phaser.GameObjects.Image;
  private readonly pot?: Phaser.GameObjects.Image;
  private readonly cellarSignal?: CellarSignalView;
  private readonly others: readonly Phaser.GameObjects.Image[];
  private cellarDoor?: Phaser.GameObjects.Image;
  private cellarDoorSearched = false;
  private spotsCache: readonly Interactable[] = TRACES.map(t => TRACE_SPOTS[t.id]);

  constructor(private readonly ctx: StageContext) {
    const { scene, quests } = ctx, rescue = villageRescue(quests);
    registerPlateauProps(scene);
    this.mending = new MirrorMendView(scene);
    if ((beaconStep(quests) ?? 0) <= 2) this.marks = new SwarmMarkView(scene);
    if (watcherOnCliff(quests)) this.eyes = new EyeTurnView(ctx, () => eyeTurnActive(ctx.quests), () => watcherOnCliff(ctx.quests));
    if (rescue) {
      this.coveredLantern = scene.add.image(SIGNAL_STAND.x, SIGNAL_STAND.y - 118, COVERED_LANTERN)
        .setDepth(SIGNAL_STAND.y + 2).setName('covered-signal-lantern');
      this.coveredLantern.setScale(73 / this.coveredLantern.height);
      this.footprints = scene.add.image(CELLAR_FRONT.x, CELLAR_FRONT.y + 72, CELLAR_FOOTPRINTS)
        .setTint(0xb4a087).setAlpha(0.72).setDepth(-63).setName('cellar-footprints');
      this.footprints.setScale(215 / this.footprints.width);
      this.pot = scene.add.image(SUPPER_TABLE.x - 29, SUPPER_TABLE.y + 4, SUPPER_POT)
        .setOrigin(0.5, 1).setDepth(SUPPER_TABLE.y + 4).setName('relief-soup-pot');
      this.pot.setScale(90 / this.pot.width);
      this.cellarSignal = new CellarSignalView(scene);
      this.rubble = scene.add.image(RUBBLE_AT.x, RUBBLE_AT.y + 16, RUBBLE).setOrigin(0.5, 1).setDepth(RUBBLE_AT.y + 10).setName('cliff-rubble');
      this.rubble.setScale(RUBBLE_AT.width / this.rubble.width);
      ctx.setObstacles([{ x: RUBBLE_AT.x, y: RUBBLE_AT.y - 14, rx: RUBBLE_AT.rx, ry: RUBBLE_AT.ry }]);
    }
    this.others = rescue ? [MAN, WOMAN].map((key, i) => {
      const image = scene.add.image(0, 0, key).setOrigin(0.5, 1).setName(`rescued-${i + 1}`);
      return image.setScale((i ? 136 : 142) / image.height);
    }) : [];
    if ((beaconStep(quests) ?? 0) > 1) this.traces.settle();
    this.show(quests);
  }

  get liveSpots(): readonly Interactable[] {
    const { quests } = this.ctx;
    if (beaconStep(quests) === 1) return this.traces.done ? this.turns.done ? NO_SPOTS : PIECE_TOGETHER : this.spotsCache;
    return this.eyes?.liveSpots ?? NO_SPOTS;
  }

  sync(quests: QuestState): void { this.show(quests); }

  update(now: number, dt: number): void {
    this.marks?.update(now);
    this.eyes?.update(now, dt * 1000);
  }

  inspectionLine(spot: InspectSpot, index: number): void {
    if (spot === 'cellar-knock' && index === CELLAR_SIGNAL_LINE) this.cellarSignal?.start();
  }

  dialogueUpdate(ms: number): void { this.cellarSignal?.advance(ms); }

  use(spotId: string): void {
    if (this.eyes?.use(spotId)) return;
    const found = TRACES.find(t => t.spotId === spotId);
    if (!found || beaconStep(this.ctx.quests) !== 1) return;
    this.traces.look(found.id);
    this.spotsCache = TRACES.filter(t => !this.traces.has(t.id)).map(t => TRACE_SPOTS[t.id]);
    this.ctx.speak(found.lines, () => this.ctx.callout(this.traces.done ? '흔적을 다 살폈다 · 카이렌 곁에서 간밤의 일을 맞춰 보자' : `흔적을 살폈다 (${this.traces.count}/${TRACES.length})`));
  }

  choice(spotId: string): StageChoice | undefined {
    if (spotId === DARK_SIGNAL_SPOT_ID) return this.piecing();
    if (spotId === MIRROR_MEND_SPOT_ID) return this.mending.choice();
    return undefined;
  }

  exitBlock(_exit: unknown, quests: QuestState): string | undefined {
    if (!villageRescue(quests)) return undefined;
    return reliefNight(quests) ? '다들 마당에 모여 있다. 국부터 먹자' : '마을 사람들을 두고 갈 수는 없어';
  }

  hint(quests: QuestState): string | undefined {
    if (eyeTurnActive(quests)) return '해받이 마을 · 밭의 거울로 놈의 눈을 돌리자';
    if (cellarStep(quests) === 3) return '해받이 마을 어귀 · 요른이 신호대를 올려다보고 있다';
    if (daysStep(quests) === 0) return '해받이 마을, 해 질 녘 · 신호대 아래로 가면 싸움이 시작된다';
    if (reliefNight(quests)) return '해받이 마을의 밤 · 요른의 집 마당에 솥이 걸렸다';
    if (villageRestored(quests)) return '해받이 마을 · 집집마다 굴뚝에 연기가 오른다';
    switch (beaconStep(quests)) {
      case 1: return '해받이 마을, 해 뜰 때 · 간밤의 흔적 넷을 살피자';
      case 2: return '해받이 마을 · 집들 사이 빈터로 가면 지붕에서 뛰어내린다';
      case 3: return '해받이 마을 · 지하 창고 문 앞에 첫 햇살이 든다';
      case 4: case Infinity: return '해받이 마을 · 지하 창고가 열렸다';
      default: return undefined;
    }
  }

  swarmMark(mark: SwarmMark | undefined): void { this.marks?.swarmMark(mark); }
  press(at: Point, now: number, ms: number): void { this.marks?.press(at, now, ms); }

  destroy(): void {
    this.marks?.destroy();
    this.eyes?.destroy();
    this.mending.destroy();
    this.rubble?.destroy();
    this.coveredLantern?.destroy();
    this.footprints?.destroy();
    this.pot?.destroy();
    this.cellarSignal?.destroy();
    for (const image of this.others) image.destroy();
  }

  private piecing(): StageChoice | undefined {
    const { turns } = this, turn = turns.current;
    if (!turn || !this.traces.done) return undefined;
    const settled = turns.settled.map(t => trace(t.answer).event);
    return {
      title: turn.title, hint: settled.length ? `지금까지: ${settled.join(' → ')}` : '본 것들을 일어난 차례대로 놓는다',
      options: turns.open.map(id => ({ label: trace(id).event, choose: () => {
        if (!turns.place(id)) {
          this.nudge.miss();
          return { lines: this.nudge.due(0) ? [...DARK_SIGNAL_WRONG, { speaker: '이리스', portrait: 'iris', text: DARK_SIGNAL_HINT.replace('이리스: ', '') }] : DARK_SIGNAL_WRONG };
        }
        if (turns.done) return { lines: DARK_SIGNAL_DONE, records: 'dark-signal' as const };
        return { lines: [{ speaker: '간밤의 일', text: `${turns.settled.map(t => trace(t.answer).event).join(', 그리고 ')}.` }] };
      } })),
    };
  }

  private show(quests: QuestState): void {
    const beacon = beaconStep(quests);
    const beforeDoorOpens = beacon === 1 || beacon === 2 || beacon === 3;
    this.coveredLantern?.setVisible(beforeDoorOpens);
    this.footprints?.setVisible(beforeDoorOpens);
    this.pot?.setVisible(reliefNight(quests));
    if (beacon !== 3) this.cellarSignal?.hide();
    this.openCellar(cellarOpen(quests));
    this.eyes?.show();
    this.mending.show(mirrorBent(quests), villageRescue(quests), villageRestored(quests));
    const spots = reliefNight(quests) ? AT_SUPPER : cellarStep(quests) === 3 ? AT_GATE : undefined;
    this.others.forEach((image, i) => {
      const at = spots?.[i];
      image.setVisible(!!at);
      if (at) image.setPosition(at.x, at.y).setDepth(at.y);
    });
  }

  /** 맵이 놓은 창고 그림을 문이 열린 그림으로 바꾼다 */
  private openCellar(open: boolean): void {
    if (!open) return;
    if (!this.cellarDoorSearched) {
      this.cellarDoorSearched = true;
      this.cellarDoor = this.ctx.scene.children.list.find(c => 'texture' in c && (c as Phaser.GameObjects.Image).texture.key === HOUSE_TEXTURES.cellar) as Phaser.GameObjects.Image | undefined;
    }
    const door = this.cellarDoor;
    if (!door || !door.active) return;
    const width = door.displayWidth;
    door.setTexture(CELLAR_OPEN).setScale(1);
    door.setScale(width / door.width);
  }
}

/** 지하 창고: 요른과 마을 사람들, 천장의 금 */
export const JORN_CELLAR_STAGE: StageDefinition = {
  id: 'jorn-cellar',
  preload(scene) {
    preloadCeilingCrack(scene);
    preloadNpcs(scene, CHAPTER_FIFTEEN_FOLK);
  },
  create(ctx) {
    const crack = ctx.scene.add.image(CELLAR_CRACK.x, CELLAR_CRACK.y, CEILING_CRACK)
      .setTint(0x97826d).setDepth(-70).setName('cellar-crack');
    crack.setScale(308 / crack.width);
    const owned = new Set(CHAPTER_FIFTEEN_FOLK.map(n => n.id as string));
    return {
      sync: quests => syncPeople(ctx, chapterFifteenNpcs(quests, ctx.mapId), id => owned.has(id)),
      hint: quests => cellarStep(quests) === undefined || cellarStep(quests)! > 1 ? '지하 창고 · 지금은 비어 있다. 선반에 마른 콩이 돌아왔다' : undefined,
      destroy: () => crack.destroy(),
    };
  },
};
