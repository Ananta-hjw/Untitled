// 13장 메인 3 「천장이 버티는 동안」의 옛 갱도: 갱도를 막은 더미 셋과 드러난 돌, 허공에 멈춘 돌가루, 연 자리에 세운 버팀목, 카이렌과 갇힌 석공들.
// 규칙은 combat/ceilingHold.ts, 싸움은 encounters/CeilingHold.ts. 드러난 돌은 파쇄 일격으로만 깨진다.
import type Phaser from 'phaser';
import rockfallUrl from '../../assets/maps/refugee-camp/camp-rockfall.webp?url';
import { MINE_HEAPS } from '../../combat/ceilingHold';
import { PLATEAU_PROPS, preloadStoneClad, registerRocks } from '../../combat/stoneCladArt';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_THIRTEEN_FOLK, chapterThirteenNpcs } from '../../story/chapterThirteen';
import { ceilingHeld, masonsFree, wearerStep } from '../../story/chapterThirteenSteps';
import type { QuestState } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { CeilingView, MinePainter } from '../minePainter';
import { HEAP_SPOTS, heapObstacle, heapStone } from '../oldMine';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';
import { syncPeople } from './syncPeople';

const FOLK_IDS: ReadonlySet<string> = new Set(CHAPTER_THIRTEEN_FOLK.map(n => n.id));
const STONE = { width: 132, tint: 0xb3a994 } as const;
const NO_SPOTS: readonly Interactable[] = [];
const STONE_ID = /^mine-stone-(\d)-(\d)$/;
const GRIT = 46;
/** 카이렌이 천장을 받치는 자세 */
const HOLD_POSE = 'rally';

export const OLD_MINE_STAGE: StageDefinition<MapStage & MinePainter> = {
  id: 'old-mine',
  preload(scene) {
    preloadStoneClad(scene);
    loadStageImage(scene, 'camp-rockfall', rockfallUrl);
    preloadNpcs(scene, CHAPTER_THIRTEEN_FOLK);
  },
  create: ctx => new OldMine(ctx),
};

interface Heap { readonly pile: readonly Phaser.GameObjects.Image[]; readonly stones: readonly Phaser.GameObjects.GameObject[]; readonly props: Phaser.GameObjects.Graphics }

class OldMine implements MapStage, MinePainter {
  private readonly heaps: readonly Heap[];
  private readonly stoneSpots: readonly (readonly Interactable[])[];
  private readonly grit: Phaser.GameObjects.Graphics;
  private view?: CeilingView;
  private opened = -1;

  constructor(private readonly ctx: StageContext) {
    registerRocks(ctx.scene);
    this.heaps = HEAP_SPOTS.map((_, i) => this.buildHeap(i));
    this.stoneSpots = MINE_HEAPS.map(({ stones }, heap) => Array.from({ length: stones }, (_, i) => {
      const at = heapStone(HEAP_SPOTS[heap]!, i, stones);
      return { id: `mine-stone-${heap}-${i}`, x: at.x, y: at.y, radius: 62, markerHeight: 100, needs: 'shatter' as const, act: { button: '살펴보기', marker: '▼ 드러난 돌' } };
    }));
    this.grit = ctx.scene.add.graphics().setDepth(960).setName('mine-grit').setVisible(false);
    for (let i = 0; i < GRIT; i++) {
      const x = 380 + (i * 397) % 1720, y = 330 + (i * 211) % 520;
      this.grit.fillStyle(i % 3 ? 0xcfc6b6 : 0xf6e9c4, 0.75).fillRect(x, y, 3 + i % 4, 3 + (i * 3) % 4);
    }
    this.open(this.passed(ctx.quests));
  }

  sync(quests: QuestState): void {
    if (!this.view) this.open(this.passed(quests));
    syncPeople(this.ctx, chapterThirteenNpcs(quests, this.ctx.mapId), id => FOLK_IDS.has(id));
  }

  ceiling(view: CeilingView | undefined): void {
    if (!!view !== !!this.view) this.hold(!!view);
    this.view = view;
    if (view) this.open(view.opened);
  }

  update(now: number): void {
    const { view } = this;
    if (!view) return;
    // 멈춘 돌가루가 셈이 늘수록 떨린다.
    const shiver = view.strain * 2.6;
    this.grit.setPosition(Math.sin(now / 37) * shiver, Math.cos(now / 29) * shiver);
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
    this.grit.destroy();
    for (const { pile, stones, props } of this.heaps) for (const part of [...pile, ...stones, props]) part.destroy();
  }

  private passed(quests: QuestState): number { return masonsFree(quests) ? HEAP_SPOTS.length : 0; }

  /** 버티기가 시작되고 끝날 때: 돌가루가 멈추고, 카이렌이 손을 들고, 사람들에게 말을 걸 수 없다 */
  private hold(on: boolean): void {
    this.grit.setVisible(on);
    this.ctx.npcById('kairen')?.setStoryAction(on ? HOLD_POSE : undefined);
    for (const npc of this.ctx.npcs) if (FOLK_IDS.has(npc.def.id)) this.ctx.setTalkable(npc, !on);
  }

  private open(count: number): void {
    if (count === this.opened) return;
    this.opened = count;
    this.heaps.forEach(({ pile, stones, props }, i) => {
      for (const part of pile) part.setVisible(i >= count);
      for (const part of stones) (part as Phaser.GameObjects.Image).setVisible(i >= count);
      props.setVisible(i < count);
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
      const rock = scene.add.image(at.x + 34, at.y + 30, PLATEAU_PROPS.key, 'falling-stone').setOrigin(0.5, 1).setDepth(y + 150 + i).setTint(STONE.tint).setName(`mine-stone-${index}-${i}`);
      rock.setScale(STONE.width / rock.width);
      return [rock, this.drawGrain(at.x + 26, at.y - 4, y + 150.5 + i, i === keystone, i)];
    }).flat();
    const props = scene.add.graphics({ x, y: y - 150 }).setDepth(y - 150).setName('mine-prop');
    for (const dx of [-54, 46]) props.fillStyle(0x4d3522, 1).fillRect(dx, -120, 16, 122).fillStyle(0x7a5636, 1).fillRect(dx + 2, -120, 7, 122);
    props.fillStyle(0x4d3522, 1).fillRect(-76, -136, 160, 20).fillStyle(0x8a6340, 1).fillRect(-76, -136, 160, 8);
    return { pile, stones, props };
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
