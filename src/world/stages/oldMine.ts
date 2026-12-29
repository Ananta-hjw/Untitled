// 13장 메인 3 「천장이 버티는 동안」의 옛 갱도: 갱도를 막은 더미 셋과 드러난 돌, 허공에 멈춘 돌가루, 연 자리에 세운 버팀목, 카이렌과 갇힌 석공들.
// 규칙은 combat/ceilingHold.ts, 싸움은 encounters/CeilingHold.ts. 드러난 돌은 파쇄 일격으로만 깨진다.
import type Phaser from 'phaser';
import rockfallUrl from '../../assets/maps/refugee-camp/camp-rockfall.webp?url';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { preloadNpcStoryActions } from '../../entities/npcStoryActions';
import { QUARRY_EFFECTS } from '../../combat/quarryEffectsArt';
import { MINE_HEAPS } from '../../combat/ceilingHold';
import { CLAD_ARMOR, preloadStoneClad, registerStoneClad } from '../../combat/stoneCladArt';
import { MINE_RESCUE, preloadMineRescue, registerMineRescue } from '../../combat/mineRescueArt';
import { preloadNpcs, type Npc } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_THIRTEEN_FOLK, MASON_CARRIES_SUPPORT, chapterThirteenNpcs } from '../../story/chapterThirteen';
import { ceilingHeld, masonsFree, wearerStep } from '../../story/chapterThirteenSteps';
import type { QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { CeilingView, MinePainter } from '../minePainter';
import { HEAP_SPOTS, heapObstacle, heapStone } from '../oldMine';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';

const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_THIRTEEN_FOLK.map(n => n.id));
const STONE_WIDTH = 132;
const NO_SPOTS: readonly Interactable[] = [];
const STONE_ID = /^mine-stone-(\d)-(\d)$/;
/** 카이렌이 천장을 받치는 자세 */
const HOLD_POSE = 'ceiling-brace';
const MASON_SUPPORT_WALK = 2.2;
const MASON_INSTALL = 'install-support';
const LIMP = 'limp';
const INSTALL_MS = 600;
const COLLAPSE_MS = 520;
const STAGING_Y = 790;

export const OLD_MINE_STAGE: StageDefinition<MapStage & MinePainter> = {
  id: 'old-mine',
  preload(scene) {
    preloadStoneClad(scene);
    preloadMineRescue(scene);
    preloadNpcStoryActions(scene, 'graben-mason', false, new Set([MASON_INSTALL]));
    preloadNpcStoryActions(scene, 'quarry-mason-4', false, new Set([LIMP]));
    loadStageImage(scene, 'camp-rockfall', rockfallUrl);
    preloadNpcs(scene, CHAPTER_THIRTEEN_FOLK.map(npc => npc.id === 'graben-mason'
      ? { ...npc, storyAction: MASON_CARRIES_SUPPORT } : npc));
  },
  create: ctx => new OldMine(ctx),
};

interface Heap {
  readonly pile: readonly Phaser.GameObjects.Image[];
  readonly stones: readonly (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[];
  readonly support: Phaser.GameObjects.Image;
  readonly broken: Phaser.GameObjects.Image;
}

interface SupportJob {
  readonly index: number;
  installAt?: number;
  walking: boolean;
}

interface FallingHeap {
  readonly index: number;
  readonly started: number;
  readonly origins: readonly { x: number; y: number }[];
}

const GRIT_SPOTS = [
  { x: 465, y: 506, scale: 0.83 }, { x: 740, y: 620, scale: 1.10 }, { x: 1020, y: 476, scale: 0.93 },
  { x: 1370, y: 700, scale: 1.14 }, { x: 1680, y: 487, scale: 0.85 }, { x: 1970, y: 640, scale: 1.03 },
];

const EVACUATION = [
  { id: 'quarry-mason-4', x: 1410, y: 790 },
  { id: 'old-mason', x: 1475, y: 717 },
  { id: 'quarry-mason-2', x: 1520, y: 800 },
  { id: 'quarry-mason-1', x: 1575, y: 680 },
  { id: 'quarry-mason-3', x: 1610, y: 750 },
] as const;
const EXIT_PACE = 2.3;
const INJURED_EXIT_PACE = 1.65;
const EXIT_GAP_MS = 240;
interface Evacuee {
  readonly person: Npc;
  readonly at: { x: number; y: number };
  readonly startAt: number;
  started: boolean;
}

class OldMine implements MapStage, MinePainter {
  private readonly heaps: readonly Heap[];
  private readonly stoneSpots: readonly (readonly Interactable[])[];
  private readonly grit: readonly Phaser.GameObjects.Image[];
  private view?: CeilingView;
  private opened = -1;
  private evacuation?: Evacuee[];
  private supportFor = -1;
  private readonly supportJobs: SupportJob[] = [];
  private readonly falling: FallingHeap[] = [];
  private readonly dust: BossEffectBursts;
  private masonRetreated = false;

  constructor(private readonly ctx: StageContext) {
    registerStoneClad(ctx.scene);
    registerMineRescue(ctx.scene);
    this.dust = new BossEffectBursts(ctx.scene, QUARRY_EFFECTS);
    this.heaps = HEAP_SPOTS.map((_, i) => this.buildHeap(i));
    this.stoneSpots = MINE_HEAPS.map(({ stones }, heap) => Array.from({ length: stones }, (_, i) => {
      const at = heapStone(HEAP_SPOTS[heap]!, i, stones);
      return { id: `mine-stone-${heap}-${i}`, x: at.x, y: at.y, radius: 62, markerHeight: 100, needs: 'shatter' as const, act: { button: '살펴보기', marker: '▼ 드러난 돌' } };
    }));
    this.grit = GRIT_SPOTS.map(({ x, y, scale }, i) => ctx.scene.add.image(x, y, MINE_RESCUE, 'grit')
      .setDepth(960).setScale(scale).setFlipX(i % 2 === 0).setAlpha(.68).setName('mine-grit').setVisible(false));
    this.open(this.passed(ctx.quests));
  }

  sync(quests: QuestState): void {
    if (!this.view && !this.evacuation) this.open(this.passed(quests));
    syncPeople(this.ctx, chapterThirteenNpcs(quests, this.ctx.mapId), id => FOLK_IDS.has(id));
  }

  ceiling(view: CeilingView | undefined): void {
    if (!!view !== !!this.view && (!!view || !this.evacuation)) this.hold(!!view);
    this.view = view;
    if (view) {
      this.open(view.opened);
      if (!this.supportJobs.length) this.moveSupport(view.opened);
    }
  }

  collapse(index: number, now: number): void {
    const heap = this.heaps[index], at = HEAP_SPOTS[index];
    if (!heap || !at || index < this.opened) return;
    if (this.ctx.npcById('graben-mason')) this.supportJobs.push({ index, walking: false });
    this.falling.push({ index, started: now, origins: heap.pile.map(({ x, y }) => ({ x, y })) });
    this.open(index + 1);
    this.drawCollapse(now);
    this.dust.play(['quarry-chips', 'quarry-dust'], at.x - 94, at.y + 100, at.y + 170, now,
      COLLAPSE_MS + 130, 260, 0.58, 0.8);
  }

  evacuate(now: number): void {
    this.open(HEAP_SPOTS.length);
    for (const npc of this.ctx.npcs) if (FOLK_IDS.has(npc.def.id)) this.ctx.setTalkable(npc, false);
    this.evacuation = EVACUATION.flatMap(({ id, x, y }, index) => {
      const person = this.ctx.npcById(id);
      return person ? [{ person, at: { x, y }, startAt: now + EXIT_GAP_MS * index, started: false }] : [];
    });
  }

  get evacuating(): boolean {
    return this.supportJobs.length > 0
      || (this.evacuation?.some(({ person, started }) => !started || person.walking) ?? false);
  }

  update(now: number): void {
    this.drawCollapse(now);
    this.dust.update(now);
    this.installSupport(now);
    if (this.evacuation) {
      for (const evacuee of this.evacuation) {
        if (evacuee.started || now < evacuee.startAt) continue;
        const { person, at } = evacuee;
        evacuee.started = true;
        const injured = person.def.id === 'quarry-mason-4';
        person.setStoryAction(injured ? LIMP : undefined);
        person.walkTo([{ x: 1930, y: at.y }, at], injured ? INJURED_EXIT_PACE : EXIT_PACE);
      }
      const injured = this.ctx.npcById('quarry-mason-4');
      if (injured?.currentStoryAction === LIMP && !injured.walking) injured.setStoryAction('rest');
      if (!this.evacuating) {
        this.evacuation = undefined;
        this.hold(false);
      }
    }
    const { view } = this;
    if (!view && !this.evacuation) return;
    // 멈춘 돌가루가 셈이 늘수록 떨린다 (대피가 끝날 때까지 천장을 받친다).
    const shiver = (view?.strain ?? 0.92) * 2.6;
    this.grit.forEach((art, i) => {
      const { x, y } = GRIT_SPOTS[i]!;
      art.setPosition(x + Math.sin(now / 37 + i) * shiver, y + Math.cos(now / 29 + i) * shiver);
    });
  }

  get liveSpots(): readonly Interactable[] { return this.view ? this.stoneSpots[this.view.opened] ?? NO_SPOTS : NO_SPOTS; }

  use(spotId: string): void {
    const match = STONE_ID.exec(spotId);
    if (match && Number(match[1]) === this.view?.opened) this.view.strike(Number(match[2]));
  }

  hint(quests: QuestState): string | undefined {
    const step = wearerStep(quests);
    if (step === 0) return '옛 갱도 · 안쪽 더미는 받침돌이 셋이다';
    if (ceilingHeld(quests)) return '옛 갱도 · 결이 끝까지 이어진 돌이 받침돌이다';
    return masonsFree(quests) ? '옛 갱도 · 버팀목이 천장을 받치고 있다' : undefined;
  }

  destroy(): void {
    this.dust.destroy();
    for (const art of this.grit) art.destroy();
    for (const { pile, stones, support, broken } of this.heaps) {
      for (const part of [...pile, ...stones, support, broken]) part.destroy();
    }
  }

  private passed(quests: QuestState): number { return masonsFree(quests) ? HEAP_SPOTS.length : 0; }

  /** 버티기가 시작되고 끝날 때: 돌가루가 멈추고, 카이렌이 손을 들고, 사람들에게 말을 걸 수 없다 */
  private hold(on: boolean): void {
    for (const art of this.grit) art.setVisible(on);
    this.ctx.npcById('kairen')?.setStoryAction(on ? HOLD_POSE : undefined);
    for (const npc of this.ctx.npcs) if (FOLK_IDS.has(npc.def.id)) this.ctx.setTalkable(npc, !on);
  }

  /** 이미 연 더미를 지나 다음 버팀목을 놓을 자리까지 운반한다. */
  private moveSupport(index: number): void {
    if (this.supportFor === index) return;
    const heap = HEAP_SPOTS[index], mason = this.ctx.npcById('graben-mason');
    if (!heap || !mason) return;
    this.supportFor = index;
    mason.walkTo([{ x: mason.x, y: 790 }, { x: heap.x - 145, y: 790 }], MASON_SUPPORT_WALK);
  }

  private drawCollapse(now: number): void {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const { index, started, origins } = this.falling[i]!;
      const progress = Math.min(1, (now - started) / COLLAPSE_MS);
      this.heaps[index]!.pile.forEach((art, part) => {
        const { x, y } = origins[part]!, fall = progress * progress;
        art.setPosition(x - (45 + part * 18) * progress, y + (45 + part * 12) * fall)
          .setRotation(progress * (part % 2 ? 0.32 : -0.25))
          .setAlpha(1 - fall).setVisible(progress < 1);
      });
      if (progress >= 1) this.falling.splice(i, 1);
    }
  }

  private installSupport(now: number): void {
    const mason = this.ctx.npcById('graben-mason'), job = this.supportJobs[0];
    if (!job) {
      if (this.evacuation && !this.masonRetreated && mason) {
        this.masonRetreated = true;
        mason.setStoryAction();
        mason.walkTo([{ x: 700, y: STAGING_Y }, { x: 445, y: STAGING_Y }], MASON_SUPPORT_WALK);
      } else if (this.view) this.moveSupport(this.view.opened);
      return;
    }
    const { support } = this.heaps[job.index]!;
    if (mason && !job.walking) {
      job.walking = true;
      mason.setStoryAction(MASON_CARRIES_SUPPORT);
      mason.walkTo([{ x: mason.x, y: STAGING_Y }, { x: support.x + 20, y: support.y }], MASON_SUPPORT_WALK);
      return;
    }
    if (mason?.walking) return;
    if (mason && job.installAt === undefined) {
      job.installAt = now;
      mason.setStoryAction(MASON_INSTALL);
      return;
    }
    if (mason && now - job.installAt! < INSTALL_MS) return;
    this.supportJobs.shift();
    support.setVisible(true);
    mason?.setStoryAction(MASON_CARRIES_SUPPORT);
  }

  private open(count: number): void {
    if (count === this.opened) return;
    this.opened = count;
    this.heaps.forEach(({ pile, stones, support, broken }, i) => {
      for (const part of pile) part.setVisible(i >= count);
      for (const part of stones) part.setVisible(i >= count);
      support.setVisible(i < count && !this.supportJobs.some(job => job.index === i));
      broken.setVisible(i < count);
    });
    this.ctx.setObstacles(HEAP_SPOTS.filter((_, i) => i >= count).map(heapObstacle));
  }

  private buildHeap(index: number): Heap {
    const { scene } = this.ctx, { x, y } = HEAP_SPOTS[index]!, { stones: count, keystone } = MINE_HEAPS[index]!;
    const pile = ([[-110, 270], [-30, 300], [55, 290], [140, 310]] as const).map(([dy, width], i) => {
      const art = scene.add.image(x + (i % 2 ? 14 : -10), y + dy + 34, 'camp-rockfall').setOrigin(0.5, 1).setDepth(y + dy).setFlipX(i % 2 === 1).setTint(0xb7b0a6).setName('mine-heap');
      return art.setScale(width / art.width);
    });
    const stones = Array.from({ length: count }, (_, i) => {
      const at = heapStone({ x, y }, i, count);
      const rock = scene.add.image(at.x + 34, at.y + 30, QUARRY_EFFECTS, 'plain-keystone').setOrigin(0.5, 1).setDepth(y + 150 + i).setName(`mine-stone-${index}-${i}`);
      rock.setScale(STONE_WIDTH / rock.width);
      return [rock, this.drawGrain(at.x + 26, at.y - 4, y + 150.5 + i, i === keystone, i)];
    }).flat();
    const support = scene.add.image(x - 48, STAGING_Y, MINE_RESCUE, 'support')
      .setOrigin(.5, .98).setDepth(STAGING_Y - 10).setName(`mine-prop-${index}`);
    support.setScale(180 / support.width);
    const at = heapStone({ x, y }, keystone, count);
    const broken = scene.add.image(at.x + 34, at.y + 25, CLAD_ARMOR, 'keystone-broken')
      .setOrigin(.5, .98).setDepth(at.y).setName(`mine-broken-keystone-${index}`);
    broken.setScale(122 / broken.width);
    return { pile, stones, support, broken };
  }

  /** 돌 위의 결: 받침돌은 끝에서 끝까지 이어지고, 다른 돌은 가운데가 끊겼다 */
  private drawGrain(x: number, y: number, depth: number, whole: boolean, seed: number): Phaser.GameObjects.Graphics {
    const g = this.ctx.scene.add.graphics({ x, y }).setDepth(depth).setAngle(seed % 2 ? 9 : -7).setName('mine-grain');
    const breaks = whole ? [[-44, 44]] : seed % 2 ? [[-44, -8], [14, 44]] : [[-44, -20], [-4, 26]];
    for (const [w, color, alpha] of [[8, 0x9fe6ff, 0.3], [3.5, 0xf2fcff, 0.95]] as const) {
      for (const [from, to] of breaks) g.lineStyle(w, color, alpha).lineBetween(from!, Math.sin(from! / 9) * 4, (from! + to!) / 2, -5).lineBetween((from! + to!) / 2, -5, to!, Math.sin(to! / 9) * 4);
    }
    return g;
  }
}
