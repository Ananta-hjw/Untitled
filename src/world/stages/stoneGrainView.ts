// 13장 「결 읽기」의 화면 (규칙은 story/stoneGrain.ts): 석공이 떠 놓은 돌 셋과, 받침돌처럼 속까지 성한 통돌.
// 돌 윗면의 줄은 바닥과 같은 방향으로 누워 있어, 줄이 가리키는 끝에 서서 친다.
import type Phaser from 'phaser';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { QUARRY_EFFECTS } from '../../combat/quarryEffectsArt';
import { QUARRY_PROPS } from './quarryArt';
import type { StageContext } from '../../scenes/game/GameContext';
import { GRAIN_LINES } from '../../story/chapterThirteen';
import { GRAIN_STONES, StoneGrain, standsOf } from '../../story/stoneGrain';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import type { Obstacle } from '../obstacles';
import { GRAIN_STONE_SPOTS, WHOLE_STONE } from '../stoneGorge';

const SLAB = { rx: 74, ry: 44, surface: 8 } as const;
const COLOR = { line: 0x5b534b, dry: 0xffefd0 } as const;
const POUR_ID = 'gorge-pour';
const WHOLE_ID = 'gorge-whole-stone';
const NO_SPOTS: readonly Interactable[] = [];
const HEARD_WITHIN = 330;

export const GRAIN_OBSTACLES: readonly Obstacle[] = [...GRAIN_STONE_SPOTS, WHOLE_STONE].map(({ x, y }) => ({ x, y, rx: SLAB.rx - 4, ry: SLAB.ry - 4 }));

export class StoneGrainView {
  readonly grain = new StoneGrain();
  private readonly bursts: BossEffectBursts;
  private readonly slabs: readonly { art: Phaser.GameObjects.Image; lines: Phaser.GameObjects.Graphics }[];
  private readonly whole: { art: Phaser.GameObjects.Image; lines: Phaser.GameObjects.Graphics };
  private readonly tools: Phaser.GameObjects.Image;
  /** 돌마다의 자리: 물 붓기와, 줄의 끝마다 치는 자리 */
  private readonly spots: readonly { readonly pour: readonly Interactable[]; readonly all: readonly Interactable[] }[];
  private readonly wholeSpot: readonly Interactable[] = [{ id: WHOLE_ID, x: WHOLE_STONE.x, y: WHOLE_STONE.y + 58, radius: 96, markerHeight: 130, act: { button: '치기', marker: '▼ 통돌' } }];
  private greeted = false;
  private effectTime = 0;

  constructor(private readonly ctx: StageContext, private readonly active: () => boolean) {
    const { scene } = ctx;
    this.bursts = new BossEffectBursts(scene, QUARRY_EFFECTS);
    const stoneAt = ({ x, y }: Point, name: string, width: number, frame: string) => {
      const art = scene.add.image(x, y + 37, QUARRY_PROPS, frame).setOrigin(.5, .97).setDepth(y).setName(name);
      art.setScale(width / art.width);
      return { art, lines: scene.add.graphics({ x, y }).setDepth(y + .5) };
    };
    this.slabs = GRAIN_STONE_SPOTS.map((at, i) => stoneAt(at, `grain-stone-${i + 1}`, 152, 'slab-dry'));
    this.whole = stoneAt(WHOLE_STONE, 'whole-stone', 171, 'whole');
    this.whole.lines.setY(WHOLE_STONE.y - 33);
    this.tools = scene.add.image(WHOLE_STONE.x + 109, WHOLE_STONE.y - 27, QUARRY_PROPS, 'mason-tools')
      .setOrigin(.5, .9).setDepth(WHOLE_STONE.y - 27).setName('gorge-mason-tools');
    this.tools.setScale(67 / this.tools.width);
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
    if (spotId === POUR_ID) {
      const at = GRAIN_STONE_SPOTS[grain.index];
      if (!at) return;
      grain.pour();
      this.draw();
      this.bursts.play(['water-pour'], at.x, at.y - 7, at.y + 2, this.effectTime, 500, 61, .5, .89);
      return;
    }
    if (spotId === WHOLE_ID && grain.done) {
      ctx.scene.cameras.main.shake(160, 0.004);
      this.chip(WHOLE_STONE, ['quarry-chips', 'quarry-dust']);
      ctx.speak(GRAIN_LINES.bounced, () => ctx.record({ type: 'inspect', spot: 'grain-stones', map: ctx.mapId }));
      return;
    }
    const line = /^gorge-strike-(\d)-/.exec(spotId)?.[1];
    if (line === undefined) return;
    const at = GRAIN_STONE_SPOTS[grain.index];
    const result = grain.strike(Number(line));
    if (!result) return;
    ctx.scene.cameras.main.shake(120, 0.004);
    this.draw();
    if (at) this.chip(at, result === 'chip' ? ['quarry-chips', 'quarry-dust'] : ['paw-gravel', 'quarry-dust']);
    if (result === 'chip') ctx.speak(GRAIN_LINES.chip);
    else if (grain.done) ctx.speak([...GRAIN_LINES.split, ...GRAIN_LINES.ready]);
    else ctx.callout(`돌이 결대로 갈라졌다 (${grain.index}/${GRAIN_STONES.length})`);
  }

  advanceEffects(ms: number): void {
    this.effectTime += ms;
    this.bursts.update(this.effectTime);
  }

  update(ms: number): void {
    this.advanceEffects(ms);
    if (!this.active()) return;
    if (!this.greeted) {
      const { hero } = this.ctx, first = GRAIN_STONE_SPOTS[0]!;
      if (Math.hypot(hero.x - first.x, hero.y - first.y) > HEARD_WITHIN) return;
      this.greeted = true;
      this.ctx.speak(GRAIN_LINES.opening);
      return;
    }
    const before = this.grain.look, wasDrying = this.grain.drying;
    this.grain.step(ms);
    if (before !== 'dry' && (before !== 'same' || this.grain.look !== before || wasDrying || this.grain.drying)) this.drawSlab(this.grain.index);
  }

  settle(): void {
    this.grain.settle();
    this.draw();
  }

  destroy(): void {
    this.bursts.destroy();
    for (const { art, lines } of [...this.slabs, this.whole]) { art.destroy(); lines.destroy(); }
    this.tools.destroy();
  }

  private draw(): void {
    this.slabs.forEach((_, i) => this.drawSlab(i));
    this.line(this.whole.lines.clear(), { x: 1, y: 0 }, 1.15, COLOR.dry, 4);
  }

  private drawSlab(index: number): void {
    const slab = this.slabs[index];
    if (!slab) return;
    const { grain } = this, { art, lines } = slab, stone = GRAIN_STONES[index]!;
    lines.clear();
    if (index < grain.index) {
      // The painted gap is nearly horizontal. Turn it toward the line that actually split.
      const rad = stone.lines[grain.splitGrain(index)]! * Math.PI / 180;
      art.setFrame('slab-split').setOrigin(.5, .65).setPosition(lines.x, lines.y + 8)
        .setRotation(Math.atan2(Math.sin(rad) * .6, Math.cos(rad)) - Math.PI * .47).setScale(154 / art.width);
      return;
    }
    const current = index === grain.index && grain.look !== 'dry';
    const wet = current && grain.look !== 'same';
    art.setFrame(wet ? 'slab-wet' : 'slab-dry').setPosition(lines.x, lines.y + 37)
      .setOrigin(.5, .97).setRotation(0).setScale(152 / art.width);
    stone.lines.forEach((angle, line) => {
      const rad = angle * Math.PI / 180, dry = current ? grain.dryness(line) : 0;
      this.line(lines, { x: Math.cos(rad), y: Math.sin(rad) }, 1, COLOR.line, 3);
      if (dry > 0) this.line(lines, { x: Math.cos(rad), y: Math.sin(rad) }, 1, COLOR.dry, 6, dry);
    });
  }

  private chip({ x, y }: Point, frames: readonly string[]): void {
    this.bursts.play(frames, x, y - 11, y + 3, this.effectTime, 360, 82, .5, .82);
  }

  private line(g: Phaser.GameObjects.Graphics, way: Point, scale: number, color: number, width: number, alpha = 1): void {
    const x = way.x * SLAB.rx * 0.95 * scale, y = way.y * SLAB.ry * 0.57 * scale;
    g.lineStyle(width, color, alpha).lineBetween(-x, -y - SLAB.surface, x, y - SLAB.surface);
  }

}
