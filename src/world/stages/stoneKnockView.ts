// 13장 「세 군데에서 두드려 보기」의 화면 (규칙은 story/stoneKnock.ts): 무너진 갱도 입구의 돌 더미와 틈 다섯, 두드리는 자리 셋, 땅에 번지는 동그라미.
import type Phaser from 'phaser';
import echoUrl from '../../assets/chapter13/effects/stone-knock-echo.webp?url';
import echoData from '../../assets/chapter13/effects/stone-knock-echo-frames.json';
import { loadStageImage } from './frostRidge';
import { registerStageFrames } from './stageArtFrames';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { QUARRY_EFFECTS } from '../../combat/quarryEffectsArt';
import { QUARRY_GAPS, QUARRY_PROPS } from './quarryArt';
import type { StageContext } from '../../scenes/game/GameContext';
import { KNOCK_LINES } from '../../story/chapterThirteen';
import { PuzzleHint } from '../../story/puzzleHint';
import { KNOCK_GAPS, KNOCK_SPOTS, STONE_KNOCK, StoneKnock } from '../../story/stoneKnock';
import type { Interactable } from '../interactables';

const HEAPS = [{ x: 1580, y: 588, width: 430 }, { x: 1950, y: 634, width: 430 }] as const;
const ECHO_ART = 'gorge-stone-knock-echo';
const PULSE = echoData.frames[0]!, TRAIL = echoData.frames[1]!;
const ARRIVAL = echoData.frames[2]!, SETTLED = echoData.frames[3]!;

export function preloadStoneKnockArt(scene: Phaser.Scene): void {
  loadStageImage(scene, ECHO_ART, echoUrl);
}
/** 이만큼 다가서면 두드리는 소리가 들린다 */
const HEARD_WITHIN = 420;
const NO_SPOTS: readonly Interactable[] = [];

const KNOCKS: readonly Interactable[] = KNOCK_SPOTS.map((at, i) =>
  ({ id: `gorge-knock-${i}`, x: at.x, y: at.y, radius: 84, markerHeight: 120, act: { button: '두드리기', marker: `▼ ${'첫둘셋'[i]}째 자리` } }));
const PICKS: readonly Interactable[] = KNOCK_GAPS.map(({ id, label, x, y }) =>
  ({ id: `gorge-gap-${id}`, x, y: y + 24, radius: 62, markerHeight: 130, act: { button: '귀 대기', marker: `▼ ${label}` } }));

export class StoneKnockView {
  readonly knock = new StoneKnock();
  private readonly nudge = new PuzzleHint();
  private readonly bursts: BossEffectBursts;
  private readonly rings: readonly Phaser.GameObjects.Image[];
  private readonly parts: Phaser.GameObjects.GameObject[];
  private readonly supplies: Phaser.GameObjects.Image;
  private knockingAt = -1;
  private answeredAt = -Infinity;
  private heard = false;

  constructor(private readonly ctx: StageContext, private readonly active: () => boolean) {
    const { scene } = ctx;
    this.bursts = new BossEffectBursts(scene, QUARRY_EFFECTS);
    const hasEchoArt = scene.textures.exists(ECHO_ART);
    if (hasEchoArt) registerStageFrames(scene, ECHO_ART, Object.fromEntries(echoData.frames.map(frame => [frame.name, frame])));
    this.rings = hasEchoArt
      ? KNOCK_SPOTS.map(({ x, y }, i) => scene.add.image(x, y, ECHO_ART, PULSE.name)
          .setDepth(-80).setVisible(false).setName(`knock-ring-${i + 1}`))
      : [];
    this.parts = [
      ...HEAPS.map(({ x, y, width }, i) => {
        const art = scene.add.image(x, y, QUARRY_PROPS, 'rockfall').setOrigin(0.5, 0.92).setDepth(y - 60).setFlipX(i === 1).setName('gorge-rockfall');
        return art.setScale(width / art.width);
      }),
      ...KNOCK_GAPS.map(({ id, x, y }) => {
        const art = scene.add.image(x, y - 8, QUARRY_GAPS, id).setOrigin(.5, .98).setDepth(y - 20).setName(`gorge-gap-${id}`);
        return art.setScale(128 / art.width);
      }),
      ...KNOCK_SPOTS.map(({ x, y }, i) => this.drawStand(x, y, i)),
    ];
    const { x, y } = KNOCK_GAPS.find(gap => gap.id === 'wet-gap')!;
    this.supplies = scene.add.image(x + 31, y + 5, QUARRY_PROPS, 'supplies')
      .setOrigin(.5, .92).setDepth(y + 5).setName('gorge-rescue-supplies').setVisible(false);
    this.supplies.setScale(59 / this.supplies.width);
  }

  showSupplies(visible: boolean): void { this.supplies.setVisible(visible); }

  get liveSpots(): readonly Interactable[] {
    if (!this.active() || this.knock.solved || this.knock.waiting) return NO_SPOTS;
    return this.knock.ready ? BOTH : KNOCKS;
  }

  use(spotId: string): void {
    const { knock, ctx } = this;
    const spot = KNOCKS.findIndex(s => s.id === spotId);
    if (spot >= 0) {
      if (knock.knock(spot)) {
        this.knockingAt = spot;
        const { x, y } = KNOCK_SPOTS[spot]!;
        this.bursts.play(['quarry-chips', 'quarry-dust'], x, y - 4, y + 1, ctx.now, 300, 54, .5, .85);
        ctx.callout('똑. 똑똑.');
      }
      return;
    }
    const gap = KNOCK_GAPS.find(g => `gorge-gap-${g.id}` === spotId);
    if (!gap) return;
    if (knock.pick(gap.id)) {
      ctx.speak(KNOCK_LINES.found, () => ctx.record({ type: 'inspect', spot: 'knock-field', map: ctx.mapId }));
    } else {
      this.nudge.miss();
      ctx.speak(KNOCK_LINES.wrong);
    }
  }

  update(ms: number): void {
    const { ctx, knock } = this, active = this.active();
    this.bursts.update(ctx.now);
    if (!active) {
      for (const ring of this.rings) ring.setVisible(false);
      return;
    }
    if (knock.solved) return;
    if (!this.heard) {
      if (!KNOCK_SPOTS.some(({ x, y }) => Math.hypot(ctx.hero.x - x, ctx.hero.y - y) <= HEARD_WITHIN)) return;
      this.heard = true;
      ctx.speak(KNOCK_LINES.opening);
      return;
    }
    const step = knock.step(ms);
    if (step === 'answer') {
      this.answeredAt = ctx.now;
      this.nudge.progress();
      ctx.callout(knock.ready ? '셋 다 대답이 왔다 · 세 동그라미가 만나는 틈을 찾자' : `…똑똑. 대답이 왔다 (${KNOCK_SPOTS.filter((_, i) => knock.heardAt(i)).length}/3)`);
    }
    this.drawRings();
    if (knock.ready && this.nudge.due(ms)) ctx.speak(KNOCK_LINES.hint);
  }

  settle(): void { this.knock.settle(); }

  destroy(): void {
    this.bursts.destroy();
    for (const ring of this.rings) ring.destroy();
    this.supplies.destroy();
    for (const part of this.parts) part.destroy();
  }

  private drawRings(): void {
    const { rings } = this.knock;
    this.rings.forEach((image, index) => {
      const at = KNOCK_SPOTS[index]!;
      const ring = rings.find(({ x, y }) => x === at.x && y === at.y);
      if (!ring) { image.setVisible(false); return; }
      const returning = index === this.knockingAt && this.ctx.now - this.answeredAt < STONE_KNOCK.beatMs;
      const pulse = (ring.rx % STONE_KNOCK.perBeat) < STONE_KNOCK.perBeat / 2;
      const frame = ring.answered ? (returning ? ARRIVAL : SETTLED) : pulse ? PULSE : TRAIL;
      image.setVisible(true).setFrame(frame.name).setOrigin(frame.originX, frame.originY)
        .setDisplaySize(frame.w * ring.rx / frame.radiusX, frame.h * ring.ry / frame.radiusY);
    });
  }

  private drawStand(x: number, y: number, index: number): Phaser.GameObjects.Graphics {
    const g = this.ctx.scene.add.graphics({ x, y }).setDepth(-90).setName(`gorge-knock-${index}`);
    g.fillStyle(0xe8dcc0, 0.34).fillEllipse(0, 0, 78, 44).lineStyle(3, 0xf6ecd2, 0.75).strokeEllipse(0, 0, 78, 44);
    for (let i = 0; i <= index; i++) g.fillStyle(0x5c5348, 0.9).fillEllipse((i - index / 2) * 16, 0, 8, 6);
    return g;
  }
}
const BOTH: readonly Interactable[] = [...KNOCKS, ...PICKS];
