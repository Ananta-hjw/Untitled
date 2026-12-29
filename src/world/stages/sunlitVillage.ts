// 14장 메인 2 「해받이 마을」의 무대: 햇빛을 받는 거울 셋과 밭, 신호대의 덧문 등불, 먼 종탑의 불, 저녁상, 옛 돌.
// 불빛 말의 규칙은 story/lightWords.ts, 싸움은 encounters/ShutterWatch.ts. 전용 그림이 생기기 전까지 벽 밑 길의 소품을 빌리고 나머지는 코드로 그린다.
import type Phaser from 'phaser';
import healthyRowUrl from '../../assets/maps/lily-herb-garden/objects/row-healthy.webp?url';
import herbShedUrl from '../../assets/maps/lily-herb-garden/objects/herb-shed.webp?url';
import { DEPTH_LIGHTING } from '../../config';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_FOURTEEN_FOLK, chapterFourteenNpcs } from '../../story/chapterFourteen';
import { sunStep, villageNight } from '../../story/chapterFourteenSteps';
import { scene as narrate } from '../../story/chapterSixParts';
import { LIGHT_LINES, LIGHT_REPLY, LIGHT_WORDS, LIGHT_WORDS_SPOT_ID, LightWordsRun, TOWER_MESSAGE, beatText, lightWord, type Beat, type LightWordId } from '../../story/lightWords';
import { OLD_LETTERS } from '../../story/oldLetters';
import { PuzzleHint } from '../../story/puzzleHint';
import type { QuestState } from '../../story/quests';
import { HERB_SHED_TEXTURE } from '../lilyHerbGarden';
import type { MapExit, Point } from '../maps';
import type { ShutterPainter, ShutterView } from '../shutterPainter';
import { CROP_ROWS, FIELD_MIRRORS, OLD_STONE, SIGNAL_STAND, SUN_POOLS, SUPPER_TABLE, TOWER_LIGHT } from '../sunlitVillage';
import { grabenProp, preloadGrabenArt } from '../grabenChapterArt';
import { CURFEW_LIGHTS, preloadCurfewLights } from '../grabenDetailArt';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { drawLetter } from './oldLetterArt';
import { preloadGorgeCliffs } from './pilgrimGorge';
import { PLATEAU_PROPS, registerPlateauProps } from './plateauProps';
import { syncPeople } from './syncPeople';

const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_FOURTEEN_FOLK.map(n => n.id));
const ROW = 'sunlit-row';
/** 등불이 걸린 높이와, 불빛이 뻗는 벽 밑(남서쪽)의 끝 */
const LANTERN: Point = { x: SIGNAL_STAND.x, y: SIGNAL_STAND.y - 118 };
const BEAM_END: Point = { x: SIGNAL_STAND.x - 560, y: SIGNAL_STAND.y - 330 };
/** 통금 거리의 불빛 그림을 빌린다: 둥근 빛, 바닥에 고인 빛 */
const GLOW = 0, POOL = 1;
/** 거울의 유리가 달린 높이 */
const GLASS = 58;

export interface SunlitVillageStage extends MapStage, ShutterPainter {
  readonly words: LightWordsRun;
}

export const SUNLIT_VILLAGE_STAGE: StageDefinition<SunlitVillageStage> = {
  id: 'sunlit-village',
  preload(scene) {
    preloadGorgeCliffs(scene);
    preloadCurfewLights(scene);
    preloadGrabenArt(scene, 'camp');
    loadStageImage(scene, PLATEAU_PROPS.key, PLATEAU_PROPS.url);
    loadStageImage(scene, HERB_SHED_TEXTURE, herbShedUrl);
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
  private readonly lantern: Phaser.GameObjects.Graphics;
  /** 등불 둘레와 발치의 빛, 벽 밑으로 뻗는 빛줄기 */
  private readonly light: readonly Phaser.GameObjects.Image[];
  private readonly beam: Phaser.GameObjects.Image;
  /** 먼 종탑의 불 */
  private readonly tower: readonly Phaser.GameObjects.Image[];
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly supper: Phaser.GameObjects.Graphics;
  private readonly carving: Phaser.GameObjects.Graphics;
  private view?: ShutterView;
  private lanternLook = '';
  private markKey = '';
  private greeted = false;
  private hushed = false;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    registerPlateauProps(scene);
    this.props = [
      ...FIELD_MIRRORS.map((at, i) => this.prop(at, 'mirror', 92).setName(`village-mirror-${i + 1}`)),
      this.prop(SIGNAL_STAND, 'tower', 128).setName('signal-stand'),
      this.prop(OLD_STONE, 'boulder', 156).setName('old-stone'),
      grabenProp(scene, 'camp', 'roster-table', SUPPER_TABLE.x, SUPPER_TABLE.y, 150, 'supper-table'),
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
    this.lantern = scene.add.graphics().setDepth(SIGNAL_STAND.y + 1).setName('shutter-lantern');
    this.tower = [this.glow(GLOW, TOWER_LIGHT.x, TOWER_LIGHT.y, 170, 170, 1), this.glow(GLOW, TOWER_LIGHT.x, TOWER_LIGHT.y, 60, 60, 1)];
    for (const part of this.tower) part.setVisible(false).setName('far-tower-light');
    this.marks = scene.add.graphics().setDepth(DEPTH_LIGHTING + 3).setName('shutter-marks');
    this.supper = scene.add.graphics().setDepth(SUPPER_TABLE.y + 1).setName('supper-bowls');
    for (const dx of [-42, 0, 42]) {
      this.supper.fillStyle(0x5c3b22, 1).fillEllipse(SUPPER_TABLE.x + dx, SUPPER_TABLE.y - 58, 30, 15).fillStyle(0xd9a55c, 1).fillEllipse(SUPPER_TABLE.x + dx, SUPPER_TABLE.y - 60, 23, 10);
    }
    this.carving = scene.add.graphics().setDepth(OLD_STONE.y + 1).setName('old-stone-letters');
    OLD_LETTERS.forEach((letter, i) => drawLetter(this.carving, letter, OLD_STONE.x - 24 + (i % 2) * 54, OLD_STONE.y - 62 + Math.floor(i / 2) * 34, 11, 0xffe9ac));
    if ((sunStep(ctx.quests) ?? 0) > 3) this.words.settle();
    this.show(ctx.quests);
  }

  sync(quests: QuestState): void {
    if ((sunStep(quests) ?? 0) > 3) this.words.settle();
    this.show(quests);
    syncPeople(this.ctx, chapterFourteenNpcs(quests, this.ctx.mapId), id => FOLK_IDS.has(id));
  }

  update(now: number, dt: number): void {
    if (this.view || sunStep(this.ctx.quests) !== 3) return;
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
    this.open(view?.open ?? villageNight(this.ctx.quests));
    this.drawMarks(view);
    // 벽타기가 긁는 동안 등불이 점점 크게 떨린다.
    const shake = view?.danger ? Math.sin(this.ctx.now / 28) * 7 * view.danger : 0;
    this.lantern.setPosition(shake, 0);
    this.light[0]!.setTint(view && view.danger > 0.35 ? 0xff9a6a : 0xffffff);
  }

  destroy(): void {
    for (const part of [...this.props, ...this.sunbeams, ...this.pools, ...this.light, this.beam, ...this.tower, this.lantern, this.marks, this.supper, this.carving]) part.destroy();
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
    const step = sunStep(quests), night = villageNight(quests), dusk = step === 2;
    for (const part of [...this.sunbeams, ...this.pools]) part.setVisible(!night && !dusk);
    this.supper.setVisible(dusk);
    this.carving.setVisible(step === 6);
    if (step !== 3) this.showTower(false);
    if (!this.view) this.open(night);
  }

  private showTower(lit: boolean): void {
    if (this.tower[0]!.visible !== lit) for (const part of this.tower) part.setVisible(lit);
  }

  /** 등불과 덧문. 밤에는 등불 둘레가 밝고, 싸우는 동안 덧문이 열리면 불빛이 벽 밑으로 뻗는다. 바뀔 때만 다시 그린다. */
  private open(open: boolean): void {
    const beam = open && !!this.view, look = `${open}|${beam}`;
    if (look === this.lanternLook) return;
    this.lanternLook = look;
    const { x, y } = LANTERN, { lantern } = this;
    lantern.clear().fillStyle(0x4a3524, 1).fillRect(x - 21, y - 27, 42, 54).fillStyle(open ? 0xffe6a0 : 0x2a1f18, 1).fillRect(x - 15, y - 20, 30, 40);
    if (open) lantern.fillStyle(0x6b4a2f, 1).fillRect(x - 34, y - 24, 11, 48).fillRect(x + 23, y - 24, 11, 48);
    else lantern.lineStyle(3, 0x6b4a2f, 1).lineBetween(x, y - 20, x, y + 20);
    for (const part of this.light) part.setVisible(open);
    this.beam.setVisible(beam);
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

  private prop(at: Point, frame: string, width: number): Phaser.GameObjects.Image {
    const image = this.ctx.scene.add.image(at.x, at.y, PLATEAU_PROPS.key, frame).setOrigin(.5, 1).setDepth(at.y);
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
