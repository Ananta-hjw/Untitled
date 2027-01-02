import type Phaser from 'phaser';
import { guildEffect } from '../../../combat/guildEffectArt';
import { ART_RULES } from '../../../combat/guildArts';
import type { Npc } from '../../../entities/Npc';
import type { Point } from '../../../world/maps';

const ART = {
  smoke: { file: 'herbal-burst', ms: 660, width: ART_RULES.burst.range * 1.85, height: 155 },
  gather: { file: 'gather', ms: 410, width: 140, height: 72 },
  follow: { file: 'follow-cut', ms: 280, width: 154, height: 126 },
  rally: { file: 'drum-wave', ms: 760, width: 320, height: 176 },
} as const;

export type GuildEffectCue = keyof typeof ART;
interface Effect {
  readonly image: Phaser.GameObjects.Image;
  cue: GuildEffectCue;
  start: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/** 기술의 타격 좌표는 그대로 사용하고, 이미지는 정해진 시간 뒤 다시 풀에 돌려 둔다. */
export class GuildArtsView {
  private readonly effects: Effect[] = [];
  private drum?: { npc: Npc; at: number };
  private shot?: { npc: Npc; at: number };

  constructor(private readonly scene: Phaser.Scene) {}

  play(cue: GuildEffectCue, now: number, from: Point, to = from): void {
    const { file } = ART[cue];
    if (!this.scene.textures.exists(guildEffect(file))) return;
    let effect = this.effects.find(effect => !effect.image.visible);
    if (!effect) {
      const image = this.scene.add.image(0, 0, guildEffect(file)).setName('guild-art-effect');
      this.effects.push(effect = { image, cue, start: now, fromX: 0, fromY: 0, toX: 0, toY: 0 });
    }
    effect.cue = cue;
    effect.start = now;
    effect.fromX = from.x;
    effect.fromY = from.y;
    effect.toX = to.x;
    effect.toY = to.y;
    effect.image.setTexture(guildEffect(file)).setVisible(true).setName(`guild-art-${cue}`);
    this.draw(effect, now);
  }

  drumbeat(npc: Npc, now: number): void { this.drum = { npc, at: now }; }
  archer(npc: Npc, now: number): void { this.shot = { npc, at: now }; }

  update(now: number, hidden: boolean): void {
    for (const effect of this.effects) {
      if (hidden) effect.image.setVisible(false);
      else if (effect.image.visible) this.draw(effect, now);
    }
    if (this.drum) {
      const { npc, at } = this.drum, p = (now - at) / 630;
      if (hidden || p >= 1 || npc.downed) this.drum = undefined;
      else npc.showBattleArt('guild-drum', Math.floor(p * 3));
    }
    if (this.shot) {
      const { npc, at } = this.shot, elapsed = now - at;
      if (hidden || elapsed >= 225 || npc.downed) this.shot = undefined;
      else npc.showBattleArt(elapsed < 85 ? 'bow-draw' : 'bow-release');
    }
  }

  private draw({ cue, start, fromX, fromY, toX, toY, image }: Effect, now: number): void {
    const { ms, width, height } = ART[cue], p = (now - start) / ms;
    if (p >= 1) { image.setVisible(false); return; }
    const moving = cue === 'gather' || cue === 'follow';
    const span = moving ? p : 0;
    const grow = moving ? .88 + p * .18 : .48 + p * .58;
    const tilt = moving ? Math.atan2(toY - fromY, toX - fromX) : 0;
    const lift = cue === 'follow' ? 46 : cue === 'gather' ? 26 : 0;
    image.setPosition(fromX + (toX - fromX) * span, fromY + (toY - fromY) * span - lift)
      .setRotation(tilt).setDisplaySize(width * grow, height * grow).setDepth(moving ? toY + 8 : -37)
      .setAlpha(Math.min(1, (1 - p) * 1.4));
  }

  destroy(): void {
    for (const { image } of this.effects) image.destroy();
    this.effects.length = 0;
    this.shot = this.drum = undefined;
  }
}
