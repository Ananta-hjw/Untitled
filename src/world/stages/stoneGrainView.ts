// 13장 「결 읽기」의 화면 (규칙은 story/stoneGrain.ts): 석공이 떠 놓은 돌 셋과, 받침돌처럼 속까지 성한 통돌.
// 돌 윗면의 줄은 바닥과 같은 방향으로 누워 있어, 줄이 가리키는 끝에 서서 친다.
import Phaser from 'phaser';
import type { StageContext } from '../../scenes/game/GameContext';
import { GRAIN_LINES } from '../../story/chapterThirteen';
import { GRAIN_STONES, StoneGrain, standsOf } from '../../story/stoneGrain';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { GRAIN_STONE_SPOTS, WHOLE_STONE } from '../stoneGorge';

const SLAB = { rx: 74, ry: 44, thick: 30 } as const;
const COLOR = { top: 0xbdb7ab, side: 0x857f76, wet: 0x5f6470, line: 0x7d766c, dry: 0xf3ead6 } as const;
const POUR_ID = 'gorge-pour';
const WHOLE_ID = 'gorge-whole-stone';
const NO_SPOTS: readonly Interactable[] = [];
const HEARD_WITHIN = 330;

export const GRAIN_OBSTACLES: readonly Obstacle[] = [...GRAIN_STONE_SPOTS, WHOLE_STONE].map(({ x, y }) => ({ x, y, rx: SLAB.rx - 4, ry: SLAB.ry - 4 }));

export class StoneGrainView {
  readonly grain = new StoneGrain();
  private readonly slabs: readonly Phaser.GameObjects.Graphics[];
  private readonly whole: Phaser.GameObjects.Graphics;
  /** 돌마다의 자리: 물 붓기와, 줄의 끝마다 치는 자리 */
  private readonly spots: readonly { readonly pour: readonly Interactable[]; readonly all: readonly Interactable[] }[];
  private readonly wholeSpot: readonly Interactable[] = [{ id: WHOLE_ID, x: WHOLE_STONE.x, y: WHOLE_STONE.y + 58, radius: 96, markerHeight: 130, act: { button: '치기', marker: '▼ 통돌' } }];
  private greeted = false;

  constructor(private readonly ctx: StageContext, private readonly active: () => boolean) {
    const { scene } = ctx;
    this.slabs = GRAIN_STONE_SPOTS.map(({ x, y }, i) => scene.add.graphics({ x, y }).setDepth(y).setName(`grain-stone-${i + 1}`));
    this.whole = scene.add.graphics(WHOLE_STONE).setDepth(WHOLE_STONE.y).setName('whole-stone');
    this.spots = GRAIN_STONES.map((stone, i) => {
      const center = GRAIN_STONE_SPOTS[i]!;
      const pour: Interactable = { id: POUR_ID, x: center.x, y: center.y, radius: 150, markerHeight: 120, act: { button: '물 붓기', marker: '▼ 떠 놓은 돌' } };
      const strikes = stone.lines.flatMap((_, line) => ([0, 1] as const).map((end): Interactable => {
        const at = standsOf(center, stone.lines[line]!, end);
        return { id: `gorge-strike-${line}-${end}`, x: at.x, y: at.y, radius: 46, markerHeight: 130, act: { button: '치기', marker: '▼ 이 줄 끝에서' } };
      }));
      return { pour: [pour], all: [...strikes, pour] };
    });
    this.draw();
  }

  get liveSpots(): readonly Interactable[] {
    if (!this.active()) return NO_SPOTS;
    const spots = this.spots[this.grain.index];
    return spots ? this.grain.read ? spots.all : spots.pour : this.wholeSpot;
  }

  use(spotId: string): void {
    const { grain, ctx } = this;
    if (spotId === POUR_ID) { grain.pour(); this.draw(); return; }
    if (spotId === WHOLE_ID && grain.done) {
      ctx.scene.cameras.main.shake(160, 0.004);
      ctx.speak(GRAIN_LINES.bounced, () => ctx.record({ type: 'inspect', spot: 'grain-stones', map: ctx.mapId }));
      return;
    }
    const line = /^gorge-strike-(\d)-/.exec(spotId)?.[1];
    if (line === undefined) return;
    const result = grain.strike(Number(line));
    if (!result) return;
    ctx.scene.cameras.main.shake(120, 0.004);
    this.draw();
    if (result === 'chip') ctx.speak(GRAIN_LINES.chip);
    else if (grain.done) ctx.speak([...GRAIN_LINES.split, ...GRAIN_LINES.ready]);
    else ctx.callout(`돌이 결대로 갈라졌다 (${grain.index}/${GRAIN_STONES.length})`);
  }

  update(ms: number): void {
    if (!this.active()) return;
    if (!this.greeted) {
      const { hero } = this.ctx, first = GRAIN_STONE_SPOTS[0]!;
      if (Math.hypot(hero.x - first.x, hero.y - first.y) > HEARD_WITHIN) return;
      this.greeted = true;
      this.ctx.speak(GRAIN_LINES.opening);
      return;
    }
    const before = this.grain.look;
    this.grain.step(ms);
    if (before !== 'dry' && (before !== 'same' || this.grain.look !== before)) this.drawSlab(this.grain.index);
  }

  settle(): void {
    this.grain.settle();
    this.draw();
  }

  destroy(): void { for (const part of [...this.slabs, this.whole]) part.destroy(); }

  private draw(): void {
    this.slabs.forEach((_, i) => this.drawSlab(i));
    this.whole.clear();
    this.body(this.whole, 1.18, COLOR.top);
    this.line(this.whole, { x: 1, y: 0 }, 1.18, COLOR.dry, 5);
  }

  private drawSlab(index: number): void {
    const g = this.slabs[index]?.clear();
    if (!g) return;
    const { grain } = this;
    if (index < grain.index) return this.halves(g, GRAIN_STONES[index]!.lines[GRAIN_STONES[index]!.grain]!);
    const current = index === grain.index && grain.look !== 'dry';
    this.body(g, 1, current && grain.look !== 'same' ? COLOR.wet : COLOR.top);
    GRAIN_STONES[index]!.lines.forEach((angle, line) => {
      const rad = angle * Math.PI / 180, dry = current ? grain.dryness(line) : 0;
      this.line(g, { x: Math.cos(rad), y: Math.sin(rad) }, 1, COLOR.line, 3);
      if (dry > 0) this.line(g, { x: Math.cos(rad), y: Math.sin(rad) }, 1, COLOR.dry, 7, dry);
    });
  }

  private body(g: Phaser.GameObjects.Graphics, scale: number, top: number): void {
    const w = SLAB.rx * 2 * scale, h = SLAB.ry * 2 * scale;
    g.fillStyle(0x000000, 0.24).fillEllipse(0, 8, w * 1.12, h * 1.05);
    g.fillStyle(COLOR.side, 1).fillEllipse(0, 0, w, h).fillRect(-w / 2, -SLAB.thick, w, SLAB.thick);
    g.fillStyle(top, 1).fillEllipse(0, -SLAB.thick, w, h).lineStyle(3, 0x5f5a53, 0.7).strokeEllipse(0, -SLAB.thick, w, h);
  }

  private line(g: Phaser.GameObjects.Graphics, way: Point, scale: number, color: number, width: number, alpha = 1): void {
    const x = way.x * SLAB.rx * 0.95 * scale, y = way.y * SLAB.ry * 0.95 * scale;
    g.lineStyle(width, color, alpha).lineBetween(-x, -y - SLAB.thick, x, y - SLAB.thick);
  }

  /** 결대로 갈라져 벌어진 두 쪽 */
  private halves(g: Phaser.GameObjects.Graphics, angle: number): void {
    const rad = angle * Math.PI / 180, across = { x: -Math.sin(rad) * 13, y: Math.cos(rad) * 8 };
    for (const side of [-1, 1]) {
      const from = rad + (side > 0 ? 0 : Math.PI), points: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = from + (i / 12) * Math.PI;
        points.push(new Phaser.Math.Vector2(Math.cos(a) * SLAB.rx + across.x * side, Math.sin(a) * SLAB.ry + across.y * side));
      }
      g.fillStyle(COLOR.side, 1).fillPoints(points, true);
      for (const point of points) point.y -= 16;
      g.fillStyle(COLOR.top, 1).fillPoints(points, true).lineStyle(2, 0x5f5a53, 0.7).strokePoints(points, true);
    }
  }
}
