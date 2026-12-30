// 15장 「눈 돌리기」의 화면 (규칙은 story/eyeTurn.ts): 절벽에 붙은 큰 놈과 그 눈길, 밭 거울의 덮개, 숨을 곳을 따라 건너는 사람들.
import type Phaser from 'phaser';
import { MonsterSprite } from '../../combat/MonsterSprite';
import type { StageContext } from '../../scenes/game/GameContext';
import { EYE_TURN_LINES } from '../../story/chapterFifteen';
import { EyeTurnRun, type EyeEvent, type GroupId } from '../../story/eyeTurn';
import { PuzzleHint } from '../../story/puzzleHint';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import { FIELD_MIRRORS, HIDING_PATH, WATCHER_PERCH } from '../sunlitVillage';
import { PLATEAU_PROPS } from './plateauProps';

/** 거울 발치에서 본 유리의 한가운데. 셋째는 간밤에 쓰러져 옆으로 누웠다 */
const GLASS: readonly Point[] = [{ x: 0, y: -118 }, { x: 1, y: -127 }, { x: 121, y: -30 }];
const NO_SPOTS: readonly Interactable[] = [];
/** 무리마다 함께 걷는 사람 (앞사람부터) */
const WALKERS: Readonly<Record<GroupId, readonly string[]>> = { children: ['nora'], 'grown-ups': ['sun-villager-a', 'sun-villager-b'], jorn: ['jorn'] };
/** 뒷사람이 앞사람을 따르는 거리 */
const FILE_GAP = { x: 46, y: 26 } as const;
const COVER = { w: 96, h: 92 } as const;
const spots: readonly Interactable[] = FIELD_MIRRORS.map((at, i) =>
  ({ id: `eye-mirror-${i}`, x: at.x, y: at.y + 34, radius: 92, markerHeight: 130, act: { button: '덮개 벗기기', marker: `▼ ${'첫둘셋'[i]}째 거울` } }));

export class EyeTurnView {
  private run = new EyeTurnRun(HIDING_PATH, FIELD_MIRRORS.length);
  private readonly nudge = new PuzzleHint();
  private readonly watcher: MonsterSprite;
  private readonly covers: readonly Phaser.GameObjects.Graphics[];
  private readonly beam: Phaser.GameObjects.Image;
  private readonly sunray: Phaser.GameObjects.Image;
  private readonly dial: Phaser.GameObjects.Graphics;
  private dialShown = -1;
  private opened = false;
  private ending = false;

  constructor(private readonly ctx: StageContext, private readonly active: () => boolean, private readonly watching: () => boolean) {
    const { scene } = ctx;
    this.watcher = scene.add.existing(new MonsterSprite(scene, 'wall-descender')).setPosition(WATCHER_PERCH.x, WATCHER_PERCH.y)
      .setDepth(WATCHER_PERCH.y + 60).setName('cliff-watcher');
    this.watcher.snapFacing(0, 1);
    this.covers = FIELD_MIRRORS.map(({ x, y }, i) => drawCover(scene.add.graphics().setPosition(x + GLASS[i]!.x, y + GLASS[i]!.y).setDepth(y + 1).setName(`mirror-cover-${i + 1}`)));
    const ray = () => scene.add.image(0, 0, PLATEAU_PROPS.key, 'ray').setOrigin(0, 0.5).setAlpha(0.75).setBlendMode('ADD').setVisible(false);
    this.beam = ray().setName('eye-beam');
    this.sunray = ray().setName('eye-sunray');
    this.dial = scene.add.graphics().setPosition(WATCHER_PERCH.x, WATCHER_PERCH.y - 236).setDepth(WATCHER_PERCH.y + 61).setName('eye-dial');
    this.show();
  }

  get liveSpots(): readonly Interactable[] {
    return this.active() && this.opened && !this.run.done ? this.ready : NO_SPOTS;
  }
  private get ready(): readonly Interactable[] {
    const open = spots.filter((_, i) => this.run.mirrorLeft(i, this.ctx.now) <= 0);
    return open.length === spots.length ? spots : open;
  }

  use(spotId: string): boolean {
    const mirror = spots.findIndex(s => s.id === spotId);
    if (mirror < 0) return false;
    if (this.run.uncover(mirror, this.ctx.now)) this.lookAt(mirror);
    return true;
  }

  /** 퀘스트가 바뀌었다 */
  show(): void {
    const active = this.active();
    this.watcher.setVisible(this.watching());
    for (const cover of this.covers) cover.setVisible(active);
    if (!active) for (const part of [this.beam, this.sunray, this.dial]) part.setVisible(false);
  }

  update(now: number, ms: number): void {
    if (this.watcher.visible) this.watcher.advance(ms * 0.35);
    if (!this.active() || this.ending) return;
    if (!this.opened) {
      this.opened = true;
      this.ctx.speak(EYE_TURN_LINES.opening);
      return;
    }
    const { run, ctx } = this;
    for (const event of run.step(now, ms)) this.play(event);
    this.moveGroup();
    this.drawDial(run.gazeLeft(now) / 4600);
    for (const [i, cover] of this.covers.entries()) {
      const shown = run.gaze !== i;
      if (cover.visible !== shown) cover.setVisible(shown);
      const alpha = run.mirrorLeft(i, now) > 0 ? 0.5 : 1;
      if (cover.alpha !== alpha) cover.setAlpha(alpha);
    }
    if (!run.done && this.nudge.due(ms)) ctx.callout(EYE_TURN_LINES.hint);
  }

  destroy(): void {
    for (const part of [this.watcher, ...this.covers, this.beam, this.sunray, this.dial]) part.destroy();
  }

  private play(event: EyeEvent): void {
    const { ctx } = this;
    switch (event.kind) {
      case 'leave':
        if (this.run.cover === 0) ctx.callout(`이리스: ${event.group.name}, 지금! 뛰어!`);
        break;
      case 'cover': this.nudge.progress(); break;
      case 'safe':
        this.nudge.progress();
        ctx.callout(EYE_TURN_LINES.safe[event.group.id]);
        break;
      case 'caught':
        this.nudge.miss();
        ctx.callout('놈이 돌아봤다! 이리스가 모두 창고로 끌고 들어간다 · 이 무리만 다시');
        ctx.scene.cameras.main.shake(220, 0.004);
        break;
      case 'back': this.lookAt(undefined); break;
      case 'done':
        this.ending = true;
        this.lookAt(undefined);
        ctx.speak(EYE_TURN_LINES.done, () => ctx.record({ type: 'inspect', spot: 'eye-turn', map: ctx.mapId }));
    }
  }

  /** 지금 건너는 무리를 정한 자리로 옮긴다. 뒷사람은 조금 비켜 따라온다 */
  private moveGroup(): void {
    const { run, ctx } = this, { walker } = run;
    if (!walker) return;
    const { x, y } = run.at;
    WALKERS[walker.id].forEach((id, i) => {
      const npc = ctx.npcById(id), at = { x: x + FILE_GAP.x * i, y: y + FILE_GAP.y * i };
      if (!npc || Math.hypot(npc.x - at.x, npc.y - at.y) < 0.5) return;
      if (run.walked === undefined) npc.placeAt(at.x, at.y);
      else npc.strideTo(at.x, at.y);
    });
  }

  private lookAt(mirror: number | undefined): void {
    const target: Point = mirror === undefined ? { x: WATCHER_PERCH.x, y: WATCHER_PERCH.y + 400 } : FIELD_MIRRORS[mirror]!;
    this.watcher.snapFacing(target.x - WATCHER_PERCH.x, target.y - WATCHER_PERCH.y);
    for (const part of [this.beam, this.sunray]) part.setVisible(mirror !== undefined);
    if (mirror === undefined) return;
    const glass = { x: target.x + GLASS[mirror]!.x, y: target.y + GLASS[mirror]!.y };
    this.ctx.scene.cameras.main.flash(120, 255, 240, 190, false);
    aim(this.beam, glass, { x: WATCHER_PERCH.x, y: WATCHER_PERCH.y - 90 }, 40);
    aim(this.sunray, { x: glass.x + 210, y: glass.y - 420 }, glass, 26);
  }

  /** 놈이 딴 데를 보는 남은 시간 */
  private drawDial(left: number): void {
    const step = Math.ceil(left * 30);
    if (step === this.dialShown) return;
    this.dialShown = step;
    this.dial.clear().setVisible(step > 0);
    if (step <= 0) return;
    this.dial.fillStyle(0x14100c, 0.7).fillCircle(0, 0, 25);
    this.dial.fillStyle(step > 9 ? 0xffd98a : 0xff8a5a, 1).slice(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (step / 30), false, 0.2).fillPath();
  }
}

function aim(image: Phaser.GameObjects.Image, from: Point, to: Point, width: number): void {
  image.setPosition(from.x, from.y).setDepth(Math.max(from.y, to.y) + 62).setRotation(Math.atan2(to.y - from.y, to.x - from.x))
    .setDisplaySize(Math.hypot(to.x - from.x, to.y - from.y), width);
}

/** 유리에 씌운 천 (원점이 유리의 한가운데): 둥근 테를 덮고 자락이 늘어지며, 끈을 한 번 둘렀다 */
function drawCover(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
  const { w, h } = COVER, top = -h / 2 - 2;
  g.fillStyle(0x3d352b, 1).fillRoundedRect(-w / 2 - 2, top - 2, w + 4, h + 8, { tl: 44, tr: 44, bl: 10, br: 18 });
  g.fillStyle(0x6f6250, 1).fillRoundedRect(-w / 2, top, w, h + 4, { tl: 42, tr: 42, bl: 8, br: 16 });
  g.fillStyle(0x857762, 1).fillRoundedRect(-w / 2 + 8, top + 8, w * 0.4, h * 0.82, { tl: 32, tr: 12, bl: 6, br: 8 });
  g.lineStyle(2, 0x574c3e, 0.9).lineBetween(w * 0.08, top + 14, w * 0.14, top + h - 2).lineBetween(w * 0.28, top + 22, w * 0.33, top + h - 6);
  g.lineStyle(4, 0xb59a6a, 1).lineBetween(-w / 2 + 1, top + h * 0.62, w / 2 - 1, top + h * 0.67);
  return g;
}
