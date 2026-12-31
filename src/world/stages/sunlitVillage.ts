// 14장 메인 2 「해받이 마을」의 무대: 햇빛을 받는 거울 셋과 밭, 신호대의 덧문 등불, 먼 종탑의 불, 저녁상, 옛 돌.
// 불빛 말의 규칙은 story/lightWords.ts, 싸움은 encounters/ShutterWatch.ts. 신호대 원화 위에 기존 빛줄기와 점멸을 얹는다.
import type Phaser from 'phaser';
import healthyRowUrl from '../../assets/maps/lily-herb-garden/objects/row-healthy.webp?url';
import jornHouseUrl from '../../assets/chapter14/jorn-house.webp?url';
import cellarUrl from '../../assets/chapter14/cellar.webp?url';
import oldStoneUrl from '../../assets/chapter14/old-stone.webp?url';
import supperUrl from '../../assets/chapter14/supper.webp?url';
import { DEPTH_LIGHTING } from '../../config';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_FOURTEEN_FOLK, JORN_AT_MIRROR, chapterFourteenNpcs } from '../../story/chapterFourteen';
import { sunStep, villageNight } from '../../story/chapterFourteenSteps';
import { CHAPTER_FIFTEEN_FOLK, NORA_BY_LAMP, chapterFifteenNpcs } from '../../story/chapterFifteen';
import { chapterSixteenNpcs } from '../../story/chapterSixteen';
import { beaconStep, mirrorBent, reliefNight, signalerStep, villageRescue } from '../../story/chapterFifteenSteps';
import { scene as narrate } from '../../story/chapterSixParts';
import { LIGHT_LINES, LIGHT_REPLY, LIGHT_WORDS, LIGHT_WORDS_SPOT_ID, LightWordsRun, TOWER_MESSAGE, beatText, lightWord, type Beat, type LightWordId } from '../../story/lightWords';
import { OLD_LETTERS } from '../../story/oldLetters';
import { PuzzleHint } from '../../story/puzzleHint';
import type { InspectSpot, QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { MapExit, Point } from '../maps';
import type { ShutterPainter, ShutterView } from '../shutterPainter';
import { CROP_ROWS, FIELD_MIRRORS, HOUSE_TEXTURES, OLD_STONE, SIGNAL_STAND, SUN_POOLS, SUPPER_TABLE, TOWER_LIGHT } from '../sunlitVillage';
import { grabenProp, preloadGrabenArt } from '../grabenChapterArt';
import { CURFEW_LIGHTS, preloadCurfewLights } from '../grabenDetailArt';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { ClimberMotion, preloadClimberMotion } from './climberMotion';
import { drawLetter } from './oldLetterArt';
import { preloadGorgeCliffs } from './pilgrimGorge';
import { PLATEAU_PROPS, registerPlateauProps } from './plateauProps';
import { preloadSignalArt, registerSignalArt, SIGNAL_ART } from './sunlitArt';
import { SignalEchoView } from './signalEchoView';
import { syncPeople } from './syncPeople';

const FOLK_IDS: ReadonlySet<string> = new Set([...CHAPTER_FOURTEEN_FOLK, ...CHAPTER_FIFTEEN_FOLK].map(n => n.id));
const ROW = 'sunlit-row';
const STONE_ART = 'sunlit-old-stone';
const SUPPER_ART = 'sunlit-supper-table';
const STONE_REVEAL_MS = 740;
/** 등불이 걸린 높이와, 불빛이 뻗는 벽 밑(남서쪽)의 끝 */
const LANTERN: Point = { x: SIGNAL_STAND.x, y: SIGNAL_STAND.y - 118 };
const BEAM_END: Point = { x: SIGNAL_STAND.x - 560, y: SIGNAL_STAND.y - 330 };
/** 통금 거리의 불빛 그림을 빌린다: 둥근 빛, 바닥에 고인 빛 */
const GLOW = 0, POOL = 1;
/** 거울의 유리가 달린 높이 */
const GLASS = 120;

export interface SunlitVillageStage extends MapStage, ShutterPainter {
  readonly words: LightWordsRun;
}

export const SUNLIT_VILLAGE_STAGE: StageDefinition<SunlitVillageStage> = {
  id: 'sunlit-village',
  preload(scene) {
    preloadGorgeCliffs(scene);
    preloadSignalArt(scene);
    preloadCurfewLights(scene);
    preloadClimberMotion(scene);
    preloadGrabenArt(scene, 'camp');
    loadStageImage(scene, PLATEAU_PROPS.key, PLATEAU_PROPS.url);
    loadStageImage(scene, HOUSE_TEXTURES.jorn, jornHouseUrl);
    loadStageImage(scene, HOUSE_TEXTURES.cellar, cellarUrl);
    loadStageImage(scene, STONE_ART, oldStoneUrl);
    loadStageImage(scene, SUPPER_ART, supperUrl);
    loadStageImage(scene, ROW, healthyRowUrl);
    preloadNpcs(scene, CHAPTER_FOURTEEN_FOLK.filter(n => n.id !== 'razen' && n.id !== 'parcel-stranger'));
  },
  create: ctx => new SunlitVillage(ctx),
};

class SunlitVillage implements SunlitVillageStage {
  readonly words = new LightWordsRun();
  private readonly nudge = new PuzzleHint();
  private readonly props: readonly Phaser.GameObjects.Image[];
  private readonly sunbeams: readonly Phaser.GameObjects.Image[];
  private readonly pools: readonly Phaser.GameObjects.Image[];
  private readonly lantern: Phaser.GameObjects.Image;
  private readonly nightMirror: Phaser.GameObjects.Image;
  /** 등불 둘레와 발치의 빛, 벽 밑으로 뻗는 빛줄기 */
  private readonly light: readonly Phaser.GameObjects.Image[];
  private readonly beam: Phaser.GameObjects.Image;
  /** 먼 종탑의 불 */
  private readonly tower: readonly Phaser.GameObjects.Image[];
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly supper: Phaser.GameObjects.Image;
  private readonly emptyTable: Phaser.GameObjects.Image;
  private readonly carving: Phaser.GameObjects.Graphics;
  private readonly stoneLight: readonly Phaser.GameObjects.Image[];
  private readonly climbers: ClimberMotion;
  private stoneReveal = 0;
  private view?: ShutterView;
  private replyUntil = 0;
  private jornWalked = false;
  private markKey = '';
  private greeted = false;
  private hushed = false;
  /** 15장: 보스가 절벽 위로 달아난 동안 멀리서 끈으로 켜 둔 등불 */
  private called = false;
  /** 15장 서브 「꼬마 신호지기」 */
  private readonly echo: SignalEchoView;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    registerPlateauProps(scene);
    registerSignalArt(scene);
    this.climbers = new ClimberMotion(scene);
    this.props = [
      ...FIELD_MIRRORS.map((at, i) => this.signalProp(at, i === 1 ? 'mirror-angled' : 'mirror', 92).setName(`village-mirror-${i + 1}`)),
      this.signalProp(SIGNAL_STAND, 'stand', 128).setDisplaySize(128, 178).setName('signal-stand'),
      this.object(OLD_STONE, STONE_ART, 156, 'old-stone'),
      ...CROP_ROWS.map(({ x, y, width }, i) => {
        const row = scene.add.image(x, y, ROW).setDepth(-58).setFlipX(i % 2 === 1).setName(`village-row-${i + 1}`);
        return row.setScale(width / row.width);
      }),
    ];
    this.sunbeams = FIELD_MIRRORS.flatMap((mirror, i) => {
      const glass = { x: mirror.x, y: mirror.y - GLASS };
      return [this.ray({ x: glass.x + 210, y: glass.y - 420 }, glass), this.ray(glass, SUN_POOLS[i]!)];
    });
    this.pools = SUN_POOLS.map(({ x, y }) => this.glow(POOL, x, y, 460, 250, 0.34).setTint(0xfff0b0).setDepth(-57).setName('sun-pool'));
    this.light = [
      this.glow(GLOW, LANTERN.x, LANTERN.y, 420, 420, 0.5),
      this.glow(POOL, SIGNAL_STAND.x, SIGNAL_STAND.y, 460, 250, 0.6),
    ];
    this.beam = this.ray(LANTERN, BEAM_END).setDepth(DEPTH_LIGHTING + 2).setTint(0xffe2a0).setAlpha(0.6).setBlendMode('ADD').setName('shutter-beam');
    this.beam.setDisplaySize(this.beam.displayWidth, 170);
    this.lantern = scene.add.image(LANTERN.x, LANTERN.y, SIGNAL_ART, 'lantern-closed')
      .setDepth(SIGNAL_STAND.y + 1).setName('shutter-lantern');
    this.nightMirror = this.signalProp({ x: JORN_AT_MIRROR.x - 36, y: JORN_AT_MIRROR.y - 6 }, 'mirror', 88)
      .setName('signal-return-mirror');
    this.tower = [this.glow(GLOW, TOWER_LIGHT.x, TOWER_LIGHT.y, 170, 170, 1), this.glow(GLOW, TOWER_LIGHT.x, TOWER_LIGHT.y, 60, 60, 1)];
    for (const part of this.tower) part.setVisible(false).setName('far-tower-light');
    this.marks = scene.add.graphics().setDepth(DEPTH_LIGHTING + 3).setName('shutter-marks');
    this.emptyTable = grabenProp(scene, 'camp', 'roster-table', SUPPER_TABLE.x, SUPPER_TABLE.y, 150, 'supper-table-empty');
    this.supper = this.object(SUPPER_TABLE, SUPPER_ART, 150, 'supper-table');
    this.carving = scene.add.graphics().setDepth(OLD_STONE.y + 1).setName('old-stone-letters');
    const face = { x: OLD_STONE.x, y: OLD_STONE.y - 108 };
    this.stoneLight = [
      this.ray({ x: face.x - 290, y: face.y - 114 }, face).setDepth(OLD_STONE.y + 0.5).setTint(0xffe7ad)
        .setBlendMode('ADD').setName('old-stone-mirror-beam'),
      this.glow(GLOW, face.x, face.y, 158, 152, 0).setDepth(OLD_STONE.y + 0.5)
        .setTint(0xffdc88).setName('old-stone-morning-light'),
    ];
    OLD_LETTERS.forEach((letter, i) => {
      const x = OLD_STONE.x - 25 + (i % 2) * 50;
      const y = OLD_STONE.y - 117 + Math.floor(i / 2) * 31;
      // 거울 빛이 파인 획의 한쪽에만 걸려 네 글자가 드러난다.
      drawLetter(this.carving, letter, x + 0.5, y + 1.2, 10, 0xf1d9a7, 0.85);
      drawLetter(this.carving, letter, x, y, 10, 0x3c3428, 0.88);
    });
    this.echo = new SignalEchoView(ctx, () => signalerStep(ctx.quests) === 0, NORA_BY_LAMP, open => this.open(open));
    if ((sunStep(ctx.quests) ?? 0) > 3) this.words.settle();
    this.show(ctx.quests);
  }

  get liveSpots(): readonly Interactable[] { return this.echo.liveSpots; }
  use(spotId: string): void { this.echo.use(spotId); }

  sync(quests: QuestState): void {
    if ((sunStep(quests) ?? 0) > 3) this.words.settle();
    syncPeople(this.ctx, [...chapterFourteenNpcs(quests, this.ctx.mapId), ...chapterFifteenNpcs(quests, this.ctx.mapId), ...chapterSixteenNpcs(quests, this.ctx.mapId)], id => FOLK_IDS.has(id));
    this.show(quests);
  }

  update(now: number, dt: number): void {
    this.climbers.update(now);
    this.revealStone(dt * 1000);
    this.echo.update(now);
    const step = sunStep(this.ctx.quests);
    if (step === 1 && !this.jornWalked) {
      const jorn = this.ctx.npcById('jorn');
      if (jorn) {
        this.jornWalked = true;
        const field = SUN_POOLS[2]!;
        jorn.walkTo([{ x: 2110, y: 1680 }, { x: 2100, y: 1360 }, { x: field.x + 150, y: field.y + 140 }]);
      }
    }
    if (this.view || step !== 3) return;
    const sending = now < this.replyUntil;
    this.open(sending);
    this.signalHands(sending);

    this.showTower(this.words.phase === 'reply' || this.words.lit(now));
    const { hero } = this.ctx;
    if (!this.greeted) {
      if (Math.hypot(hero.x - SIGNAL_STAND.x, hero.y - SIGNAL_STAND.y) > 330) return;
      this.greeted = true;
      this.ctx.speak(LIGHT_LINES.opening);
      return;
    }
    if (this.words.phase === 'read' && this.nudge.due(dt * 1000)) this.ctx.speak(LIGHT_LINES.hint);
  }

  dialogueUpdate(ms: number): void { this.revealStone(ms); }

  climberMotion(kind: 'descent' | 'recoil', at: Point, now: number): void { this.climbers.play(kind, at, now); }

  clearClimberDescents(): void { this.climbers.clearDescents(); }

  choice(spotId: string): StageChoice | undefined {
    if (spotId !== LIGHT_WORDS_SPOT_ID || sunStep(this.ctx.quests) !== 3) return undefined;
    return this.words.phase === 'read' ? this.reading() : this.words.phase === 'reply' ? this.replying() : undefined;
  }

  exitBlock(_exit: MapExit, quests: QuestState): string | undefined {
    const step = sunStep(quests);
    if (step === undefined || step === Infinity) return undefined;
    return villageNight(quests) ? '벽 밑의 밤길이다. 아침에 가자' : step >= 2 ? '볼일이 남았다. 이리스와 함께 돌아가자' : undefined;
  }

  hint(quests: QuestState): string | undefined {
    switch (sunStep(quests)) {
      case 0: return '해받이 마을 · 남쪽 집 앞에 신호대지기가 서 있다';
      case 1: return '해받이 마을 · 거울이 햇빛을 밭에 내려놓는다';
      case 2: return '해받이 마을 · 국 냄새가 난다';
      case 3: return '해받이 마을의 밤 · 신호대에서 종탑의 불빛을 읽자';
      case 4: return '해받이 마을의 밤 · 신호대의 등불을 지켜야 한다';
      case 5: return '해받이 마을의 아침 · 밭에서 노랫소리가 들린다';
      case 6: return '해받이 마을의 아침 · 옛 돌에 해가 든다. 북동쪽 벽 밑이다';
      case 7: return '해받이 마을 · 서쪽 어귀에서 이리스가 기다린다';
      default: return undefined;
    }
  }

  shutter(view: ShutterView | undefined): void {
    if (!view && !this.view) return;
    this.view = view;
    this.hush(!!view);
    this.open(view?.open ?? false, view?.danger ?? 0);
    this.signalHands(view?.open ?? false, view?.danger ?? 0);
    this.drawMarks(view);
    this.light[0]!.setTint(view && view.danger > 0.35 ? 0xff9a6a : 0xffffff);
  }

  beacon(lit: boolean): void {
    if (lit === this.called) return;
    this.called = lit;
    this.open(lit);
    this.beam.setVisible(lit);
  }

  /** 그날 밤: 요른이 불을 켜고, 종탑이 읽었다고 답한다 */
  inspectionLine(spot: InspectSpot, index: number): void {
    if (spot !== 'supper-again') return;
    this.open(true);
    this.beam.setVisible(true);
    this.showTower(index === 1);
  }

  destroy(): void {
    this.climbers.destroy();
    this.echo.destroy();
    for (const part of [...this.props, ...this.sunbeams, ...this.pools, ...this.light, this.beam, ...this.tower, this.lantern, this.nightMirror, this.marks, this.emptyTable, this.supper, this.carving, ...this.stoneLight]) part.destroy();
  }

  private reading(): StageChoice {
    const { words, ctx } = this;
    const read = words.readWords.map(w => `「${w.text}」`).join(' ');
    return {
      title: `종탑의 불빛 말 (${words.readWords.length + 1}/${TOWER_MESSAGE.length})`,
      hint: read ? `지금까지: ${read} · 먼 불빛의 깜빡임과 같은 낱말을 고른다` : '북서쪽 먼 불빛의 깜빡임과 같은 낱말을 고른다 (취소하고 다시 볼 수 있다)',
      options: LIGHT_WORDS.map(word => ({ label: `${word.text} (${beatText(word.beats)})`, choose: () => {
        if (!words.read(word.id, ctx.now)) { this.nudge.miss(); return { lines: LIGHT_LINES.wrong }; }
        this.nudge.progress();
        return { lines: READ_LINES[word.id] ?? [] };
      } })),
    };
  }

  private replying(): StageChoice {
    const { words } = this, reply = lightWord(LIGHT_REPLY);
    const send = (beat: Beat, label: string) => ({ label, choose: () => {
      this.replyUntil = this.ctx.now + (beat === 's' ? 280 : 640);
      this.open(true);
      this.signalHands(true);
      const result = words.open(beat);
      if (result === 'done') return { lines: LIGHT_LINES.replyDone, records: 'light-words' as const };
      return { lines: result === 'ok' ? [narrate('신호대', `덧문이 ${beat === 's' ? '짧게' : '길게'} 열렸다 닫힌다.`)] : LIGHT_LINES.replyWrong };
    } });
    return {
      title: `「${reply.text}」로 답하기 (${words.reply.length}/${reply.beats.length})`,
      hint: words.reply.length ? `지금까지: ${beatText(words.reply)}` : '방금 읽은 대로 덧문을 차례로 연다',
      options: [send('s', '짧게 연다'), send('l', '길게 연다')],
    };
  }

  private show(quests: QuestState): void {
    const step = sunStep(quests), night = villageNight(quests), dusk = step === 2 || reliefNight(quests);
    const beacon = beaconStep(quests);
    this.lantern.setVisible(!(beacon === 1 || beacon === 2 || beacon === 3));
    // 15장: 마을을 구하는 날에는 거울이 덮여 있고, 셋째 거울은 펴기 전까지 볕을 모으지 못한다.
    const dark = night || dusk || villageRescue(quests), bent = mirrorBent(quests);
    this.sunbeams.forEach((part, i) => part.setVisible(!dark && !(bent && i >= 4)));
    this.pools.forEach((part, i) => part.setVisible(!dark && !(bent && i === 2)));
    this.props[2]!.setVisible(!bent);
    this.supper.setVisible(dusk);
    this.emptyTable.setVisible(!dusk);
    this.carving.setVisible(step === 6);
    for (const light of this.stoneLight) light.setVisible(step === 6);
    if (step !== 6) this.stoneReveal = 0;
    this.revealStone(0);
    if (step !== 3) this.showTower(false);
    this.nightMirror.setVisible(night);
    if (!this.view && !this.called) {
      const sending = step === 3 && this.ctx.now < this.replyUntil;
      this.open(sending);
      this.signalHands(sending);
    }
  }

  private revealStone(ms: number): void {
    if (!this.carving.visible) return;
    this.stoneReveal = Math.min(this.stoneReveal + ms, STONE_REVEAL_MS);
    const progress = this.stoneReveal / STONE_REVEAL_MS;
    this.stoneLight[0]!.setAlpha(progress * 0.31);
    this.stoneLight[1]!.setAlpha(progress * 0.22);
    this.carving.setAlpha(Math.max(0, (progress - 0.15) / 0.85));
  }

  private showTower(lit: boolean): void {
    if (this.tower[0]!.visible !== lit) for (const part of this.tower) part.setVisible(lit);
  }

  /** 등불 상태 그림은 실제 신호 타이밍과 벽타기의 긁기에 맞춘다. */
  private open(open: boolean, danger = 0): void {
    const frame = danger > 0.1 && open ? 'lantern-shaken' : open ? 'lantern-open' : 'lantern-closed';
    if (this.lantern.frame.name !== frame) this.lantern.setFrame(frame);
    const shake = Math.sin(this.ctx.now / 28) * danger;
    this.lantern.setPosition(LANTERN.x + shake * 7, LANTERN.y).setAngle(shake * 5)
      .setScale(61 / this.lantern.frame.height);
    for (const part of this.light) part.setVisible(open);
    this.beam.setVisible(open && (!!this.view || this.ctx.now < this.replyUntil));
  }

  private signalHands(open: boolean, danger = 0): void {
    if (!villageNight(this.ctx.quests)) return;
    const iris = this.ctx.npcById('iris'), jorn = this.ctx.npcById('jorn');
    const shutter = danger > 0.1 ? 'shutter-steady' : open ? 'shutter-open' : 'shutter-closed';
    const mirror = open ? 'mirror-turn' : 'mirror-hold';
    if (iris && iris.currentStoryAction !== shutter) iris.setStoryAction(shutter);
    if (jorn && jorn.currentStoryAction !== mirror) jorn.setStoryAction(mirror);
    this.nightMirror.setFrame(open ? 'mirror-angled' : 'mirror');
  }

  /** 등불 위에 보내는 낱말의 불빛 차례를 점(짧게)과 막대(길게)로 보인다 */
  private drawMarks(view: ShutterView | undefined): void {
    const key = view ? `${view.beats.map(Number).join('')}|${view.sent}|${view.open}|${Math.ceil(view.left * 24)}` : '';
    if (key === this.markKey) return;
    this.markKey = key;
    const g = this.marks.clear();
    if (!view) return;
    const widthOf = (long: boolean) => long ? 58 : 20, total = view.beats.reduce((sum, long) => sum + widthOf(long) + 14, -14);
    let x = LANTERN.x - total / 2;
    const y = LANTERN.y - 78;
    g.fillStyle(0x14100c, 0.6).fillRoundedRect(x - 16, y - 18, total + 32, 36, 12);
    view.beats.forEach((long, i) => {
      const width = widthOf(long), now = i === view.sent;
      g.fillStyle(0x6d6353, 1).fillRoundedRect(x, y - 7, width, 14, 6);
      const fill = i < view.sent ? 1 : now && view.open ? 1 - view.left : 0;
      if (fill > 0.1) g.fillStyle(i < view.sent ? 0xffd98a : 0xfff3cf, 1).fillRoundedRect(x, y - 7, Math.max(8, width * fill), 14, Math.min(6, width * fill / 2));
      if (now) g.lineStyle(2, 0xfff3cf, 1).strokeRoundedRect(x - 3, y - 10, width + 6, 20, 8);
      x += width + 14;
    });
  }

  /** 싸우는 동안에는 이리스와 요른에게 말을 걸 수 없다. 이리스는 등불 곁에서 덧문을 잡는다. */
  private hush(fighting: boolean): void {
    if (fighting === this.hushed) return;
    this.hushed = fighting;
    for (const id of ['iris', 'jorn']) {
      const npc = this.ctx.npcById(id);
      if (npc) this.ctx.setTalkable(npc, !fighting);
    }
  }

  private object(at: Point, texture: string, width: number, name: string): Phaser.GameObjects.Image {
    const image = this.ctx.scene.add.image(at.x, at.y, texture).setOrigin(0.5, 1).setDepth(at.y).setName(name);
    return image.setScale(width / image.frame.realWidth);
  }

  private signalProp(at: Point, frame: string, width: number): Phaser.GameObjects.Image {
    const image = this.ctx.scene.add.image(at.x, at.y, SIGNAL_ART, frame).setOrigin(0.5, 1).setDepth(at.y);
    return image.setScale(width / image.frame.realWidth);
  }

  private glow(frame: number, x: number, y: number, width: number, height: number, alpha: number): Phaser.GameObjects.Image {
    return this.ctx.scene.add.image(x, y, CURFEW_LIGHTS, frame).setDisplaySize(width, height).setAlpha(alpha).setBlendMode('ADD').setDepth(DEPTH_LIGHTING + 2);
  }

  private ray(from: Point, to: Point): Phaser.GameObjects.Image {
    return this.ctx.scene.add.image(from.x, from.y, PLATEAU_PROPS.key, 'ray').setOrigin(0, .5).setDepth(Math.max(from.y, to.y) + 1)
      .setRotation(Math.atan2(to.y - from.y, to.x - from.x)).setDisplaySize(Math.hypot(to.x - from.x, to.y - from.y), 26).setAlpha(0.5).setName('sunbeam');
  }
}

const READ_LINES: Partial<Record<LightWordId, (typeof LIGHT_LINES.read)[keyof typeof LIGHT_LINES.read]>> = LIGHT_LINES.read;
