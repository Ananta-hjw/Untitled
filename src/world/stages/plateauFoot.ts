// 11장 메인 2 「벽 밑의 순찰병」의 바위 고원 벽 밑 길: 순찰조의 모닥불과 사람들, 거울 신호 퍼즐, 방패선의 자리와 구르미 떼.
// 퍼즐 규칙은 story/mirrorSignal.ts, 싸움은 scenes/game/encounters/ShieldLine.ts. 거울과 마물은 원화, 방패선의 안전한 자리는 바닥 표시로 그린다.
import type Phaser from 'phaser';
import propsUrl from '../../assets/maps/plateau-foot/props.webp?url';
import propsData from '../../assets/maps/plateau-foot/props-frames.json';
import rollerData from '../../assets/monsters/ash-roller/animation_frames.json';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { PLATEAU_IMPACT_ART, SHIELD_IMPACT_FRAMES, preloadBossEffect, registerBossEffect } from '../../combat/bossEffectArt';
import { SHIELD_LINE } from '../../combat/shieldLine';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_ELEVEN_FOLK, KAIREN_IN_LINE, LINE_KNIGHTS, MIRROR_SIGNAL_ID, chapterElevenNpcs, iris } from '../../story/chapterEleven';
import { patrolStep, shieldLineActive } from '../../story/chapterElevenSteps';
import { hero } from '../../story/chapterSixParts';
import { BOARD, FACINGS, FACING_NAMES, MIRRORS, MIRROR_ROCKS, MirrorSignal, type Cell } from '../../story/mirrorSignal';
import { PuzzleHint } from '../../story/puzzleHint';
import type { QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { MapExit, Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { MIRROR_FIELD, PATROL_FIRE, SHIELD_ARENA, SIGNAL_POST, TRACKS_END } from '../plateauFoot';
import type { ShieldPainter, ShieldView } from '../shieldPainter';
import { loadStageImage } from './frostRidge';
import { placeFire, preloadFire } from './blizzardPass';
import type { MapStage, StageChoice, StageDefinition } from './MapStage';
import { preloadGorgeCliffs } from './pilgrimGorge';
import { syncPeople } from './syncPeople';

const PROPS = 'plateau-foot-props';
const ROLLER = 'monster-ash-roller-walk_cardinal';
const ROLL_FRAMES = ['plateau-skill-right-1', 'plateau-skill-right-2'] as const;
const ORDERS = { gather: 'rally', spread: 'spread', hold: 'hold' } as const;
const CUTS = ['cut-ready', 'cut-strike', 'cut-recover'];
const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_ELEVEN_FOLK.map(n => n.id));
const cellAt = ({ col, row }: Cell): Point =>
  ({ x: MIRROR_FIELD.left + (col + 0.5) * MIRROR_FIELD.width, y: MIRROR_FIELD.top + (row + 0.5) * MIRROR_FIELD.height });
/** 거울의 유리가 달린 높이. 빛줄기도 이 높이로 지나간다. */
const GLASS = 58;
const NO_SPOTS: readonly Interactable[] = [];
const FIELD_OBSTACLES: readonly Obstacle[] = [
  ...MIRRORS.map((m): Obstacle => ({ ...cellAt(m), rx: 26, ry: 14 })),
  ...MIRROR_ROCKS.map((r): Obstacle => ({ ...cellAt(r), rx: 40, ry: 20 })),
  { ...SIGNAL_POST, rx: 18, ry: 10 }, { ...PATROL_FIRE, rx: 46, ry: 24 },
];

export interface PlateauFootStage extends MapStage, ShieldPainter {}

export const PLATEAU_FOOT_STAGE: StageDefinition<PlateauFootStage> = {
  id: 'plateau-foot',
  preload(scene) {
    loadStageImage(scene, PROPS, propsUrl);
    preloadBossEffect(scene, PLATEAU_IMPACT_ART);
    preloadFire(scene);
    preloadGorgeCliffs(scene);
    preloadNpcs(scene, CHAPTER_ELEVEN_FOLK.filter(n => n.id === 'iris' || n.id === 'kairen' || n.id.startsWith('graben-knight')));
  },
  create: ctx => new PlateauFoot(ctx),
};

class PlateauFoot implements PlateauFootStage {
  readonly signal = new MirrorSignal();
  private readonly nudge = new PuzzleHint();
  private readonly mirrors: readonly Phaser.GameObjects.Graphics[];
  private readonly beam: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly shieldImpacts?: BossEffectBursts;
  private readonly hitShields = new Set<string>();
  private lastRush = 0;
  private readonly herd: readonly Phaser.GameObjects.Image[];
  private readonly mirrorArt: readonly Phaser.GameObjects.Image[];
  private readonly rays: readonly Phaser.GameObjects.Image[];
  private readonly props: readonly Phaser.GameObjects.Image[];
  private readonly post: Phaser.GameObjects.Image;
  private cutAt?: number;
  private order?: ShieldView['order'];
  private readonly fire?: Phaser.GameObjects.Image;
  private readonly turnSpots: readonly (Interactable & { act: { button: string; marker: string } })[];
  private marked?: Point;
  private fighting = false;

  constructor(private readonly ctx: StageContext) {
    const { scene, quests } = ctx;
    this.beam = scene.add.graphics().setDepth(MIRROR_FIELD.top + BOARD.rows * MIRROR_FIELD.height).setName('mirror-beam');
    this.ground = scene.add.graphics().setDepth(-60).setName('shield-mark');
    if (registerBossEffect(scene, PLATEAU_IMPACT_ART)) this.shieldImpacts = new BossEffectBursts(scene, PLATEAU_IMPACT_ART);
    const texture = scene.textures.get(PROPS);
    for (const frame of propsData.frames) if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
    this.post = this.makeProp(SIGNAL_POST, 'tower', 105).setName('signal-post');
    this.mirrorArt = MIRRORS.map((m, i) => this.makeProp(cellAt(m), 'mirror', 79).setName(`signal-mirror-art-${i + 1}`));
    this.rays = Array.from({ length: BOARD.rows * BOARD.cols + 2 }, () => this.makeProp(SIGNAL_POST, 'ray', 1)
      .setOrigin(0, .5).setDepth(this.beam.depth + 1).setVisible(false));
    const rolls = scene.textures.get(ROLLER);
    if (scene.textures.exists(ROLLER)) {
      for (const f of rollerData.frames.filter(f => ROLL_FRAMES.some(name => name === f.name))) {
        if (!rolls.has(f.name)) rolls.add(f.name, 0, f.x, f.y, f.w, f.h);
      }
    }
    this.herd = scene.textures.exists(ROLLER) ? Array.from({ length: HERD }, () =>
      scene.add.image(0, 0, ROLLER, ROLL_FRAMES[0]).setName('shield-herd').setVisible(false)) : [];
    this.mirrors = MIRRORS.map((m, i) => { const at = cellAt(m); return scene.add.graphics({ x: at.x, y: at.y }).setDepth(at.y).setName(`signal-mirror-${i + 1}`); });
    this.props = [
      ...MIRROR_ROCKS.map(r => this.makeProp(cellAt(r), 'boulder', 108)),
      this.makeProp(TRACKS_END, 'tracks', 129).setDepth(-95),
    ];
    this.fire = placeFire(scene, PATROL_FIRE, 'patrol-fire');
    this.turnSpots = MIRRORS.map((m, i) => {
      const at = cellAt(m);
      return { id: `signal-mirror-${i + 1}`, x: at.x, y: at.y + 24, radius: 78, markerHeight: 130, act: { button: '돌리기', marker: '' } };
    });
    if ((patrolStep(quests) ?? 0) > 4) this.signal.settle();
    this.drawMirrors();
    ctx.setObstacles(FIELD_OBSTACLES);
    this.lightFire(quests);
  }

  private lightFire(quests: QuestState): void {
    const step = patrolStep(quests);
    this.fire?.setVisible(step !== undefined && step >= 2 && step <= 8);
  }

  sync(quests: QuestState): void {
    this.lightFire(quests);
    // 싸우는 동안의 자리는 구령이 정한다. 동료로 싸우는 이리스는 동료 쪽이 세운다.
    syncPeople(this.ctx, chapterElevenNpcs(quests, this.ctx.mapId), id => FOLK_IDS.has(id));
  }

  update(now: number, dt: number): void {
    if (this.cutAt !== undefined) {
      const pose = CUTS[Math.floor((now - this.cutAt) / 145)];
      const kairen = this.ctx.npcById('kairen');
      if (kairen?.currentStoryAction !== pose) kairen?.setStoryAction(pose);
      if (!pose) this.cutAt = undefined;
    }
    if (this.marked) for (const { id } of LINE_KNIGHTS) {
      const knight = this.ctx.npcById(id), guard = this.order === 'hold' ? 'shield-hold' : 'shield-up';
      if (knight && !knight.walking && knight.currentStoryAction !== guard) knight.setStoryAction(guard);
    }
    const step = patrolStep(this.ctx.quests);
    const from = cellAt(this.signal.beam.path[0]!);
    const beamNear = Math.hypot(this.ctx.hero.x - from.x, this.ctx.hero.y - from.y) <= 1350;
    const lit = step !== undefined && step >= 4 && step !== 5 && beamNear;
    if (this.beam.visible !== lit) this.beam.setVisible(lit);
    if (!lit) {
      for (const ray of this.rays) if (ray.visible) ray.setVisible(false);
      return;
    }
    this.drawBeam(now);
    if (step === 4 && !this.signal.solved && this.nudge.due(dt * 1000)) {
      this.ctx.speak([iris('바위에 막히네. 돌아서 보내야겠다.'), iris('오른쪽으로 먼저 보내고, 거기서 다시 위로. 셋 다 쓰면 되지 않을까?')]);
    }
  }

  get liveSpots(): readonly Interactable[] { return patrolStep(this.ctx.quests) === 4 && !this.signal.solved ? this.turnSpots : NO_SPOTS; }

  use(spotId: string): void {
    const i = this.turnSpots.findIndex(s => s.id === spotId);
    if (i < 0 || this.signal.solved) return;
    this.signal.turn(i);
    this.drawMirrors();
    if (this.signal.solved) this.ctx.callout('빛이 바위를 돌아 나갔다! 신호대에서 살펴보자');
  }

  choice(spotId: string): StageChoice | undefined {
    if (spotId !== MIRROR_SIGNAL_ID || this.signal.solved) return undefined;
    return {
      title: '거울 신호', hint: '거울 곁에서 한 칸씩 돌린다 · 빛은 거울이 보는 쪽으로 곧게 간다',
      options: [
        { label: '빛줄기 살펴보기', choose: () => ({ lines: [
          iris('저기 북동쪽 끝, 하늘로 트인 데 보이지? 망루는 그쪽이야.'),
          hero(`(지금 빛은 ${BEAM_ENDS[this.signal.beam.end]})`),
        ] }) },
        { label: '그만 보기', choose: () => ({ lines: [hero('(거울을 하나씩 돌려 보자.)')] }) },
      ],
    };
  }

  exitBlock(exit: MapExit, quests: QuestState): string | undefined {
    const step = patrolStep(quests);
    if (step === undefined || step === Infinity) return undefined;
    if (step >= 2) return '다친 사람들을 두고 갈 수는 없어';
    return exit.to === 'graben' ? '발자국부터 찾아보자. 북쪽 벽 앞이야' : undefined;
  }

  hint(quests: QuestState): string | undefined {
    const step = patrolStep(quests);
    if (step === undefined || step === Infinity) return undefined;
    return step === 1 ? '벽 밑 길 · 발자국이 북쪽 벽으로 이어진다'
      : step === 2 ? '벽 밑 길 · 깨어난 마물로부터 다친 기사들을 지키세요'
      : step === 3 ? '벽 밑 길 · 모닥불 곁의 정찰병과 이야기하세요'
      : step === 4 ? '벽 밑 길 · 거울 셋으로 망루에 빛을 보내세요'
      : step === 5 ? '벽 밑 길 · 짠 냄새가 나는 모닥불'
      : step === 6 ? '벽 밑 길 · 그라벤의 기사단장이 달려왔다'
      : step === 7 ? '벽 밑 길 · 카이렌의 방패선으로 가세요'
      : '벽 밑 길 · 먼지가 가라앉았다';
  }

  private groundDirty = false;

  line(view: ShieldView | undefined, now: number): void {
    const { ground, herd } = this;
    if (this.groundDirty) { ground.clear(); this.groundDirty = false; }
    for (const image of herd) if (image.visible) image.setVisible(false);
    if (view?.order !== this.order) {
      this.order = view?.order;
      if (this.cutAt === undefined) this.ctx.npcById('kairen')?.setStoryAction(this.order ? ORDERS[this.order] : undefined);
    }
    this.hush(!!view);
    this.form(view?.mark);
    if (!view) this.shieldImpacts?.clear();
    this.shieldImpacts?.update(now);
    if (view?.rush === undefined) {
      this.lastRush = 0;
      this.hitShields.clear();
    }
    if (!view?.mark) return;
    this.groundDirty = true;
    const { x, y } = view.mark, { rx, ry } = SHIELD_LINE.mark, pulse = 0.5 + 0.5 * Math.sin(now / 110);
    ground.fillStyle(0xffe08a, 0.16 + 0.1 * pulse).fillEllipse(x, y, rx * 2, ry * 2, 24);
    ground.fillStyle(0xffe9b0, 0.28).fillEllipse(x, y, rx * 2 * view.urgency, ry * 2 * view.urgency, 24);
    ground.lineStyle(5, 0xfff3cf, 0.9).strokeEllipse(x, y, rx * 2, ry * 2, 24);
    if (view.rush === undefined) return;
    // 서쪽에서 동쪽으로 휩쓸고 지나가는 구르미 떼
    const { x: cx, y: cy, rx: ax, ry: ay } = SHIELD_ARENA;
    for (const [i, ball] of herd.entries()) {
      const lane = cy - ay * 0.85 + (i / (HERD - 1)) * ay * 1.7, lead = ((i * 7) % 5) * 0.08;
      const t = view.rush * 1.45 - lead;
      if (t < 0 || t > 1.05) continue;
      const bx = cx - ax + t * ax * 2, size = 64 + (i * 13) % 28;
      const frame = ROLL_FRAMES[Math.floor(now / 75 + i) % 2]!;
      if (ball.frame.name !== frame) ball.setFrame(frame);
      ball.setPosition(bx, lane - size * .42).setDisplaySize(size, size).setRotation(now / 95 + i);
      if (ball.depth !== lane + 1) ball.setDepth(lane + 1);
      if (!ball.visible) ball.setVisible(true);
      const previousX = cx - ax + (this.lastRush * 1.45 - lead) * ax * 2;
      this.shieldContact(previousX + size / 2, bx + size / 2, lane, now);
    }
    this.lastRush = view.rush;
  }

  /** 화면을 지나가는 구르미의 앞쪽이 방패와 만날 때만 한 번 튄다. */
  private shieldContact(previousX: number, x: number, lane: number, now: number): void {
    if (!this.shieldImpacts) return;
    for (const { id } of SHIELD_FOLK) {
      if (this.hitShields.has(id)) continue;
      const knight = this.ctx.npcById(id);
      if (!knight || knight.walking || Math.abs(lane - knight.y) > 42) continue;
      const contact = knight.x - 36;
      if (previousX > contact || x < contact) continue;
      this.hitShields.add(id);
      this.shieldImpacts.play(SHIELD_IMPACT_FRAMES, contact, knight.y - 40, knight.y + 5, now, 370, 142, 0.5, 0.72);
    }
  }

  cut(now: number): void { this.cutAt = now; }

  destroy(): void {
    for (const part of [this.beam, this.ground, this.post, ...this.mirrors, ...this.props, ...this.mirrorArt, ...this.rays, ...this.herd]) part.destroy();
    this.shieldImpacts?.destroy();
    this.fire?.destroy();
  }

  private makeProp(at: Point, frame: string, width: number): Phaser.GameObjects.Image {
    const image = this.ctx.scene.add.image(at.x, at.y, PROPS, frame).setOrigin(.5, 1).setDepth(at.y);
    return image.setScale(width / image.frame.realWidth);
  }

  /** 싸우는 동안에는 방패선 사람들에게 말을 걸 수 없다 (공격 단추가 대화로 바뀌지 않게) */
  private hush(fighting: boolean): void {
    if (fighting === this.fighting) return;
    this.fighting = fighting;
    for (const { id } of SHIELD_FOLK) {
      const npc = this.ctx.npcById(id);
      if (npc) this.ctx.setTalkable(npc, !fighting);
    }
  }

  /** 기사들이 구령에 맞춰 자리 앞으로 뛰어가고, 끝나면 제자리로 돌아간다 */
  private form(mark: Point | undefined): void {
    if (!shieldLineActive(this.ctx.quests) || mark === this.marked) return;
    this.marked = mark;
    SHIELD_FOLK.forEach(({ id, at }, i) => {
      const npc = this.ctx.npcById(id);
      if (!npc) return;
      const offset = GUARD_OFFSETS[i]!, to = mark ? { x: mark.x + offset.x, y: mark.y + offset.y } : at;
      // 구령이 떨어지고 1.2초 안에 닿을 빠르기로 달린다
      if (i > 0) npc.setStoryAction(mark ? 'march' : undefined);
      if (i === 0 && mark && this.order && this.cutAt === undefined) npc.setStoryAction(ORDERS[this.order]);
      npc.walkTo([to, { x: to.x - 1, y: to.y }], Math.max(1.5, Math.hypot(to.x - npc.x, to.y - npc.y) / 94));
    });
  }

  private drawMirrors(): void {
    this.mirrors.forEach((g, i) => {
      const facing = this.signal.facings[i]!, way = FACINGS[facing]!, length = Math.hypot(way.col, way.row);
      const dx = way.col / length, dy = way.row / length * 0.72;
      g.clear();
      this.mirrorArt[i]!.setFlipX(dx < 0).setAngle(dx * 7);
      // 바닥의 화살표가 거울이 보는 쪽을 알린다
      const tip = { x: dx * 62, y: 6 + dy * 62 };
      g.lineStyle(5, 0xffe08a, 0.85).lineBetween(dx * 34, 6 + dy * 34, tip.x, tip.y);
      g.fillStyle(0xffe08a, 0.95).fillTriangle(tip.x + dx * 14, tip.y + dy * 14, tip.x - dy * 9, tip.y + dx * 9, tip.x + dy * 9, tip.y - dx * 9);
      this.turnSpots[i]!.act.marker = `▼ ${ORDINALS[i]} 거울 · ${FACING_NAMES[facing]}`;
    });
  }

  private drawBeam(now: number): void {
    const g = this.beam.clear(), { path, end } = this.signal.beam, glow = 0.55 + 0.15 * Math.sin(now / 160);
    const from = cellAt(path[0]!);
    let i = 0;
    const light = (a: Point, b: Point) => {
      const ray = this.rays[i++];
      if (!ray) return;
      const dx = b.x - a.x, dy = b.y - a.y;
      ray.setPosition(a.x, a.y).setRotation(Math.atan2(dy, dx)).setDisplaySize(Math.hypot(dx, dy), 23)
        .setAlpha(glow + .25).setVisible(true);
    };
    light({ x: from.x - 150, y: from.y - GLASS - 260 }, { x: from.x, y: from.y - GLASS });
    for (let index = 1; index < path.length; index++) {
      const a = cellAt(path[index - 1]!), b = cellAt(path[index]!);
      light({ x: a.x, y: a.y - GLASS }, { x: b.x, y: b.y - GLASS });
    }
    const last = cellAt(path[path.length - 1]!);
    if (end === 'tower') light({ x: last.x, y: last.y - GLASS }, { x: last.x + 460, y: last.y - GLASS - 330 });
    else if (end !== 'away') g.fillStyle(0xfff6cf, glow).fillCircle(last.x, last.y - GLASS + 10, 13);
    for (; i < this.rays.length; i++) this.rays[i]!.setVisible(false);
  }
}

const HERD = 13;
/** 방패선에 서는 카이렌과 기사 셋 (GUARD_OFFSETS와 같은 차례) */
const SHIELD_FOLK: readonly { readonly id: string; readonly at: Point }[] = [{ id: 'kairen', at: KAIREN_IN_LINE }, ...LINE_KNIGHTS];
const ORDINALS = ['첫째', '둘째', '셋째'] as const;
const BEAM_ENDS = { tower: '하늘로 뻗는다.', rock: '바위에 부딪혀 멎는다.', away: '엉뚱한 데로 흘러간다.', loop: '거울 사이만 오가고 있다.' } as const;
/** 자리의 서쪽을 둘러막는 카이렌과 기사 셋 */
const GUARD_OFFSETS: readonly Point[] = [{ x: -112, y: 0 }, { x: -84, y: -58 }, { x: -84, y: 62 }, { x: 70, y: -66 }];
