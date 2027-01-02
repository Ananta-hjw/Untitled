import { MIREL_SUPPORT_ART, preloadBossEffect } from '../../combat/bossEffectArt';
import { preloadNpcStoryActions } from '../../entities/npcStoryActions';
// 길드 토벌 터의 무대: 고른 토벌에 따라 지킬 짐수레나 봉인 문양을 그리고 입장 안내를 붙인다.
// 규칙은 combat/guildHunt.ts, 싸움은 encounters/GuildHunt.ts. 덫은 AllySystem이 그린다.
import type Phaser from 'phaser';
import wagonUrl from '../../assets/chapter4/caravan/objects/wagon.webp?url';
import { guildEffect, GUILD_ART_EFFECTS, preloadGuildEffects } from '../../combat/guildEffectArt';
import { preloadStepMimicEffects } from '../../combat/bosses/StepMimicPainter';
import { placeGuildHuntScenery, preloadGuildHuntScenery } from './guildHuntScenery';
import { HUNT, goalText } from '../../combat/guildHunt';
import { findHunt } from '../../story/guild';
import { preloadKayaEffects } from '../../scenes/game/systems/AllySystem';
import type { StageContext } from '../../scenes/game/GameContext';
import type { GuildHuntPainter } from '../guildHuntPainter';
import { GUILD_HUNT_CENTER } from '../guildTown';
import { loadStageImage, placeCart } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const CART = 'guild-hunt-cart';
const CART_WIDTH = 176;
const CART_FEET = 30;
const SHAKE_MS = 320;
const SEAL_DEPTH = -44;
/** 차오르는 정도를 이만큼씩 나누어 그린다 (바뀔 때만 다시 그린다) */
const STEPS = 40;
const BLUE = 0x8fc7ff, PALE = 0xe7f3ff, DIM = 0x6b7690;

class GuildHuntStage implements MapStage, GuildHuntPainter {
  private readonly cartArt?: Phaser.GameObjects.Image;
  private readonly scenery: Phaser.GameObjects.Image[] = [];
  private readonly sealStone?: Phaser.GameObjects.Image;
  private readonly sealGlow?: Phaser.GameObjects.Image;
  private readonly sealArt?: Phaser.GameObjects.Graphics;
  private readonly entry?: string;
  private bittenAt?: number;
  private drawn = '';

  constructor(ctx: StageContext) {
    const goal = findHunt(ctx.guildState?.().activeHunt)?.goal;
    if (!goal) return;
    this.entry = goalText(goal).how;
    this.scenery = placeGuildHuntScenery(ctx.scene, goal.kind);
    const { x, y } = GUILD_HUNT_CENTER;
    if (goal.kind === 'guard') {
      this.cartArt = placeCart(ctx.scene, CART, { x, y: y + CART_FEET, width: CART_WIDTH }, CART);
      ctx.addObstacles([{ x, y, rx: 80, ry: 28 }]);
    } else if (goal.kind === 'hold') {
      const { rx, ry } = HUNT.seal;
      this.sealStone = ctx.scene.add.image(x, y, guildEffect('seal-stone')).setDepth(SEAL_DEPTH - 2)
        .setDisplaySize(rx * 2, ry * 2).setName('guild-hunt-seal-stone');
      this.sealGlow = ctx.scene.add.image(x, y, guildEffect('seal-complete')).setDepth(SEAL_DEPTH - 1)
        .setDisplaySize(rx * 2, ry * 2).setName('guild-hunt-seal-glow').setVisible(false);
      this.sealArt = ctx.scene.add.graphics({ x, y }).setDepth(SEAL_DEPTH).setName('guild-hunt-seal');
      this.seal(0, false);
    }
  }

  hint(): string | undefined { return this.entry; }

  cart(health: number, bitten: boolean, now: number): void {
    const art = this.cartArt;
    if (!art) return;
    if (bitten) this.bittenAt = now;
    const since = this.bittenAt === undefined ? SHAKE_MS : now - this.bittenAt;
    const sway = since < SHAKE_MS ? Math.sin(since / 22) * 6 * (1 - since / SHAKE_MS) : 0;
    // 물릴수록 한쪽으로 기울고 어두워진다.
    art.setX(GUILD_HUNT_CENTER.x + sway).setAngle((1 - health) * -7);
    const shade = Math.round(150 + 105 * health);
    art.setTint(since < SHAKE_MS ? 0xff9a8a : (shade << 16) | (shade << 8) | shade);
  }

  seal(share: number, inside: boolean): void {
    const g = this.sealArt, filled = Math.floor(share * STEPS), key = `${filled}|${inside}`;
    if (!g || key === this.drawn) return;
    this.drawn = key;
    const { rx, ry } = HUNT.seal, color = inside ? BLUE : DIM, complete = share >= 1;
    this.sealStone?.setTint(complete ? 0xfeffff : inside ? 0xd0edff : 0x9a9aab);
    this.sealGlow?.setVisible(filled > 0).setAlpha(complete ? .94 : .18 + .38 * share);
    g.clear();
    g.fillStyle(color, inside ? .13 : .06).fillEllipse(0, 0, rx * 2, ry * 2, 48);
    g.lineStyle(inside ? 3 : 2, inside ? PALE : color, .65).strokeEllipse(0, 0, rx * 2, ry * 2, 48);
    if (!filled) return;
    // 판정의 타원과 일치하는 테를 시계 방향으로 채운다.
    g.lineStyle(5, complete ? 0xf5ffff : BLUE, .96).beginPath().moveTo(0, -ry);
    for (let i = 1; i <= filled; i++) {
      const a = i / STEPS * 2 * Math.PI;
      g.lineTo(Math.sin(a) * rx, -Math.cos(a) * ry);
    }
    g.strokePath();
  }

  destroy(): void {
    this.cartArt?.destroy();
    this.sealArt?.destroy();
    this.sealStone?.destroy();
    this.sealGlow?.destroy();
    for (const prop of this.scenery) prop.destroy();
  }
}

export const GUILD_HUNT_STAGE: StageDefinition<GuildHuntStage> = {
  id: 'guild-hunt',
  preload(scene) {
    preloadNpcStoryActions(scene, 'teon', false, new Set(['guild-drum']));
    loadStageImage(scene, CART, wagonUrl);
    preloadKayaEffects(scene);
    preloadBossEffect(scene, MIREL_SUPPORT_ART);
    preloadStepMimicEffects(scene);
    preloadGuildHuntScenery(scene);
    preloadGuildEffects(scene, [...GUILD_ART_EFFECTS, 'seal-stone', 'seal-complete']);
  },
  create: ctx => new GuildHuntStage(ctx),
};
