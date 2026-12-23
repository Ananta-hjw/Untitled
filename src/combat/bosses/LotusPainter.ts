import Phaser from 'phaser';
import { BossEffectBursts } from '../BossEffectBursts';
import { LOTUS_REBLOOM_ART, registerBossEffect } from '../bossEffectArt';
import type { Vec } from './BossSkills';

export type LotusBloom = 'bud-bloom' | 'bud-absorb' | 'rebloom-open';

/** 수련 어미의 꽃 그림: 가라앉으며 모이는 꽃잎과, 봉오리가 피고 거둬지는 순간 */
export class LotusPainter {
  private readonly gather?: Phaser.GameObjects.Image;
  private readonly blooms?: BossEffectBursts;
  private readonly height: number;

  constructor(scene: Phaser.Scene, height: number) {
    this.height = height;
    if (!registerBossEffect(scene, LOTUS_REBLOOM_ART)) return;
    this.gather = scene.add.image(0, 0, LOTUS_REBLOOM_ART, 'rebloom-gather')
      .setOrigin(0.5, 0.88).setVisible(false).setName('rebloom-gather');
    this.blooms = new BossEffectBursts(scene, LOTUS_REBLOOM_ART);
  }

  /** gathered는 꽃잎이 모인 정도 (0~1). 모으는 중이 아니면 undefined */
  draw({ x, y }: Vec, gathered: number | undefined, time: number): void {
    this.blooms?.update(time);
    const { gather } = this;
    if (!gather) return;
    if (gathered === undefined) {
      gather.setVisible(false);
      return;
    }
    const t = Phaser.Math.Clamp(gathered, 0, 1);
    gather.setPosition(x, y).setDepth(y + 3).setScale(this.height * (0.9 - 0.25 * t) / gather.frame.width)
      .setAlpha(0.35 + 0.6 * t).setVisible(true);
  }

  /** 그림이 없으면 false (부른 쪽이 먼지로 대신한다) */
  play(bloom: LotusBloom, x: number, y: number, now: number): boolean {
    if (!this.blooms) return false;
    const open = bloom === 'rebloom-open';
    this.blooms.play([bloom], x, y, y + 3, now, open ? 700 : 450, open ? this.height * 1.13 : 126, 0.5, 0.88);
    return true;
  }

  hideGather(): void {
    this.gather?.setVisible(false);
  }

  clear(): void {
    this.blooms?.clear();
    this.hideGather();
  }
}
