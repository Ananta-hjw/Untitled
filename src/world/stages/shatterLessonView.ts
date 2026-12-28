import type Phaser from 'phaser';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { MINE_RESCUE, registerMineRescue } from '../../combat/mineRescueArt';
import { QUARRY_EFFECTS, registerQuarryEffects } from '../../combat/quarryEffectsArt';
import { movementFacing } from '../../entities/heroFrames';
import type { StageContext } from '../../scenes/game/GameContext';
import { KEYSTONE_QUEST, keystoneStep } from '../../story/chapterThirteenSteps';
import type { StageTalk } from './MapStage';

const LESSON_LINE = { ready: 3, bounce: 4, charge: 7, release: 9 } as const;
const HIT_MS = 145;
const REBOUND_MS = 230;

export class ShatterLessonView {
  private readonly stone: Phaser.GameObjects.Image;
  private readonly chips: BossEffectBursts;
  private readonly shatter: BossEffectBursts;
  private ticking = 0;
  private active = false;
  private recoverAt?: number;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    registerQuarryEffects(scene);
    registerMineRescue(scene);
    this.stone = scene.add.image(0, 0, QUARRY_EFFECTS, 'plain-keystone')
      .setName('shatter-lesson-stone').setOrigin(.5, 1).setVisible(false);
    this.chips = new BossEffectBursts(scene, QUARRY_EFFECTS);
    this.shatter = new BossEffectBursts(scene, MINE_RESCUE);
  }

  cue(talk: StageTalk): ((line?: number) => void) | undefined {
    if (talk.npc !== 'bram' || keystoneStep(this.ctx.quests) !== 4
      || talk.result?.progressed?.id !== KEYSTONE_QUEST) return;
    const { x, y } = this.ctx.heroLook;
    const previous = movementFacing(x, y, 'right', false);
    const side = (talk.person?.x ?? this.ctx.hero.x) < this.ctx.hero.x ? 1 : -1;
    const face = side === 1 ? 'right' : 'left';
    return line => {
      if (line === undefined) {
        this.active = false;
        this.recoverAt = undefined;
        this.stone.setVisible(false);
        this.chips.clear();
        this.shatter.clear();
        this.ctx.setHeroShatterPose(undefined, previous);
      } else if (line === LESSON_LINE.ready) {
        const { x, y } = this.ctx.hero;
        this.active = true;
        this.setStone('plain-keystone');
        this.stone.setPosition(x + side * 102, y + 17).setDepth(y + 16).setVisible(true);
        this.ctx.setHeroShatterPose(0, face);
      } else if (line === LESSON_LINE.bounce) {
        this.ctx.setHeroShatterPose(1, face);
        this.chips.play(['quarry-chips', 'quarry-dust'], this.stone.x, this.stone.y - 22,
          this.stone.depth + 1, this.ticking, 330, 76, .5, .82);
        this.recoverAt = this.ticking + REBOUND_MS;
      } else if (line === LESSON_LINE.charge) {
        this.recoverAt = undefined;
        this.ctx.setHeroShatterPose(0, face);
      } else if (line === LESSON_LINE.release) {
        this.ctx.setHeroShatterPose(1, face);
        this.setStone('lesson-split');
        this.shatter.play(['shatter-hit', 'shatter-fade'], this.stone.x, this.stone.y - 4,
          this.stone.depth + 1, this.ticking, 400, 169, .5, .88);
        this.recoverAt = this.ticking + HIT_MS;
      } else if (line > LESSON_LINE.release && this.recoverAt === undefined) {
        this.ctx.setHeroShatterPose();
      }
    };
  }

  advance(ms: number): void {
    if (!this.active) return;
    this.ticking += ms;
    this.chips.update(this.ticking);
    this.shatter.update(this.ticking);
    if (this.recoverAt === undefined || this.ticking < this.recoverAt) return;
    this.recoverAt = undefined;
    this.ctx.setHeroShatterPose(2);
  }

  destroy(): void {
    this.stone.destroy();
    this.chips.destroy();
    this.shatter.destroy();
  }

  private setStone(frame: 'plain-keystone' | 'lesson-split'): void {
    this.stone.setFrame(frame).setScale(111 / this.stone.frame.width);
  }
}
