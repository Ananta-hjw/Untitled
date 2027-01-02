// 길드 습격의 밤의 무대: 밤의 마당과 등불 넷, 다음 무리가 오는 쪽.
// 규칙은 combat/guildHunt.ts의 lamps, 싸움은 encounters/GuildHunt.ts.
import { DEPTH_LIGHTING } from '../../config';
import { HUNT, goalText } from '../../combat/guildHunt';
import { defaultGuildSave, findHunt } from '../../story/guild';
import type { StageContext } from '../../scenes/game/GameContext';
import type { GuildHuntPainter } from '../guildHuntPainter';
import { GUILD_DECOR_POS } from '../guildTown';
import type { Point } from '../maps';
import { GuildYardArt } from './guildYardArt';
import { NIGHT_GLOW, drawNightGlow } from './litNight';
import type { MapStage, StageDefinition } from './MapStage';

const LAMP_TOP = 52;
/** 바닥의 고리는 밝기를 이만큼씩 나누어, 바뀔 때만 다시 그린다 */
const STEPS = 20;
const RING = -43;

class GuildNightStage implements MapStage, GuildHuntPainter {
  private readonly yard: GuildYardArt;
  private readonly lights: readonly { glow: Phaser.GameObjects.Image; bulb: Phaser.GameObjects.Arc }[];
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly arrows: Phaser.GameObjects.Graphics;
  private readonly entry?: string;
  private drawn = '';
  private coming: readonly Point[] = [];
  private comingUntil = 0;

  constructor(ctx: StageContext) {
    const state = ctx.guildState?.() ?? defaultGuildSave(), goal = findHunt(state.activeHunt)?.goal;
    this.entry = goal && goalText(goal).how;
    this.yard = new GuildYardArt(ctx.scene, state, true);
    this.rings = ctx.scene.add.graphics().setDepth(RING).setName('guild-night-rings');
    this.arrows = ctx.scene.add.graphics().setDepth(DEPTH_LIGHTING + 2).setName('guild-night-omen').setVisible(false);
    this.lights = GUILD_DECOR_POS.lamps.map(({ x, y }) => ({
      // 밤 그늘 위에 얹어야 둘레가 밝아진다.
      glow: ctx.scene.add.image(x, y - 30, NIGHT_GLOW).setBlendMode('ADD').setDepth(DEPTH_LIGHTING + 1),
      bulb: ctx.scene.add.circle(x, y - LAMP_TOP, 8, 0xffd68a).setDepth(y + 1),
    }));
    this.lamps(GUILD_DECOR_POS.lamps.map(() => 1), 0);
  }

  hint(): string | undefined { return this.entry; }

  lamps(glow: readonly number[], now: number): void {
    this.lights.forEach((light, i) => {
      const share = glow[i] ?? 0, lit = share > 0;
      if (light.glow.visible !== lit) light.glow.setVisible(lit);
      if (light.bulb.visible !== lit) light.bulb.setVisible(lit);
      if (!lit) return;
      // 물어뜯길수록 어두워지고 떤다.
      const shaken = share < 0.99, flicker = Math.sin(now / (shaken ? 45 : 160) + i) * (shaken ? 0.16 : 0.05);
      light.glow.setScale(0.95 + 0.75 * share + flicker).setAlpha(0.25 + 0.4 * share);
    });
    const key = glow.map(share => Math.round(share * STEPS)).join();
    if (key === this.drawn) return;
    this.drawn = key;
    const g = this.rings.clear();
    GUILD_DECOR_POS.lamps.forEach(({ x, y }, i) => {
      const share = glow[i] ?? 0, { heroRange } = HUNT.lamp;
      if (share > 0.99) return;
      if (share > 0) { g.lineStyle(3, 0xff8f6a, 0.9).strokeEllipse(x, y, 150 * share, 84 * share, 28); return; }
      // 꺼진 등불: 이 고리 안에 서 있으면 다시 켜진다.
      const filled = 1 + share;
      g.lineStyle(3, 0xffe0a0, 0.85).strokeEllipse(x, y, heroRange * 2, heroRange * 1.4, 32);
      g.fillStyle(0xffe0a0, 0.28).fillEllipse(x, y, heroRange * 2 * filled, heroRange * 1.4 * filled, 32);
    });
  }

  omen(spots: readonly Point[], now: number, ms: number): void {
    this.coming = spots;
    this.comingUntil = now + ms;
    const g = this.arrows.clear().setVisible(true);
    const center = GUILD_DECOR_POS.center[0]!;
    for (const { x, y } of spots) {
      const far = Math.hypot(center.x - x, center.y - y) || 1, dx = (center.x - x) / far, dy = (center.y - y) / far;
      g.fillStyle(0xffb07a, 0.95).fillTriangle(x + dx * 46, y + dy * 46, x - dy * 18, y + dx * 18, x + dy * 18, y - dx * 18);
    }
  }

  update(now: number, dt: number): void {
    this.yard.update(dt);
    if (!this.coming.length) return;
    if (now >= this.comingUntil) { this.coming = []; this.arrows.setVisible(false); return; }
    this.arrows.setAlpha(0.55 + 0.45 * Math.sin(now / 90));
  }

  destroy(): void {
    this.yard.destroy();
    this.rings.destroy();
    this.arrows.destroy();
    for (const { glow, bulb } of this.lights) { glow.destroy(); bulb.destroy(); }
  }
}

export const GUILD_NIGHT_STAGE: StageDefinition<GuildNightStage> = {
  id: 'guild-night',
  preload: scene => drawNightGlow(scene),
  create: ctx => new GuildNightStage(ctx),
};
