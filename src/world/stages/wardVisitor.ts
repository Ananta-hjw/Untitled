// 11장 메인 1 「잠든 병실의 손님」의 하얀 샘 병실과 기도실: 꽃잎 벽, 코 고는 아저씨, 손님과 미렐의 드나듦.
// 싸움의 규칙은 combat/wardVisitor.ts, 흐름은 scenes/game/encounters/WardVisitor.ts.
import type Phaser from 'phaser';
import petalWallUrl from '../../assets/effects/chapter11/vertical-petal-wall.webp?url';
import petalWallData from '../../assets/effects/chapter11/vertical-petal-wall-frames.json';
import { WARD, laneCenter, type Snore } from '../../combat/wardVisitor';
import { preloadNpcs } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import { CHAPTER_ELEVEN_FOLK, MIREL_AT_DAWN } from '../../story/chapterEleven';
import { visitorHere, visitorNight, visitorStep } from '../../story/chapterElevenSteps';
import type { QuestState } from '../../story/quests';
import { CURFEW_LIGHTS, preloadCurfewLights } from '../grabenDetailArt';
import { CORNER_BED } from '../hospiceRooms';
import { CHAPTER_FIVE_CAST } from '../../story/chapterFive';
import type { WardPainter, WardView } from '../wardPainter';
import type { MapStage, StageDefinition } from './MapStage';
import { loadStageImage } from './frostRidge';
import { syncWhiteSpringPeople } from './whiteWard';

const visiting = (quests: QuestState): boolean => { const step = visitorStep(quests); return step !== undefined && step !== Infinity; };
const LUMIERA = CHAPTER_ELEVEN_FOLK.filter(n => n.id === 'lumiera');
const SNORE_LOOK: Record<Snore, { text: string; color: string }> = {
  loud: { text: '드르렁… 쿠우…', color: '#d8e4f4' }, falter: { text: '드르… 컥', color: '#ffd98a' }, hush: { text: '…', color: '#ff9c8a' },
};
const PETAL_WALL = 'ward-vertical-petal-wall';
const LANE_HEIGHT = (WARD.bottom - WARD.top) / WARD.lanes;
type PetalFrame = 'gather' | 'active' | 'dissipate';
const FONT = 'system-ui, sans-serif';

/** 병실의 그림을 싸움에 빌려준다 (장면은 StageHost.get(WARD_VISITOR_STAGE)로 받는다) */
export interface WardVisitorStage extends MapStage, WardPainter {}

export const WARD_VISITOR_STAGE: StageDefinition<WardVisitorStage> = {
  id: 'ward-visitor',
  active: visiting,
  preload(scene) {
    loadStageImage(scene, PETAL_WALL, petalWallUrl);
    preloadCurfewLights(scene);
    preloadNpcs(scene, [...LUMIERA, ...CHAPTER_FIVE_CAST.filter(n => n.id === 'mirel')]);
  },
  create: ctx => new VisitorWard(ctx),
};

class VisitorWard implements WardVisitorStage {
  /** 줄마다 하나: 시온의 앞뒤로 알맞게 가려지게 깊이를 나눈다 */
  private readonly lanes: readonly Phaser.GameObjects.Graphics[];
  private readonly curtains: Phaser.GameObjects.Image[] = [];
  private curtainCount = 0;
  private readonly openings: Phaser.GameObjects.Image[] = [];
  private openingCount = 0;
  private departure?: Phaser.Tweens.Tween;
  private readonly snore: Phaser.GameObjects.Text;
  private heard?: Snore;

  constructor(private readonly ctx: StageContext) {
    const { scene } = ctx;
    const texture = scene.textures.get(PETAL_WALL);
    for (const { name, x, y, w, h } of petalWallData.frames) {
      if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
    }
    this.lanes = Array.from({ length: WARD.lanes }, (_, lane) => scene.add.graphics().setDepth(laneCenter(lane) + 20).setName(`ward-petals-${lane}`));
    // 코를 고는 사람은 5장부터 구석 자리에 누워 있던 환자다 (그림은 stages/hospiceRooms.ts)
    this.snore = scene.add.text(CORNER_BED.x, CORNER_BED.y - 150, '', {
      fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#d8e4f4', stroke: '#1a1008', strokeThickness: 5,
    }).setOrigin(0.5, 1).setResolution(2).setDepth(1400).setVisible(false).setName('ward-snore');
    this.sync();
  }

  private visitorSilenced = false;
  private lanesDirty = false;

  sync(): void {
    const { quests } = this.ctx;
    this.visitorSilenced = false;
    // 낯선 이에게는 말을 걸 수 없다 (다가가는 것이 싸움이다)
    const visitor = this.ctx.npcById('lumiera');
    if (visitor && visitorHere(quests)) {
      this.ctx.setTalkable(visitor, false);
      this.visitorSilenced = true;
    }
  }

  update(now: number): void {
    // 사람은 연출보다 늦게 서므로 첫 프레임에 한 번 더 맞춘다.
    if (!this.visitorSilenced && visitorHere(this.ctx.quests)) {
      const visitor = this.ctx.npcById('lumiera');
      if (visitor) {
        this.ctx.setTalkable(visitor, false);
        this.visitorSilenced = true;
      }
    }
    if (this.snore.visible) this.snore.setScale(1 + (this.heard === 'loud' ? 0.06 * Math.sin(now / 420) : 0));
  }

  hint(quests: QuestState): string | undefined {
    return visitorNight(quests) ? '치유원 병실 · 모두 잠들었다' : undefined;
  }

  petals(view: WardView | undefined, now: number): void {
    if (this.lanesDirty) {
      for (const lane of this.lanes) lane.clear();
      this.lanesDirty = false;
    }
    for (const curtain of this.curtains) if (curtain.visible) curtain.setVisible(false);
    this.curtainCount = 0;
    for (const opening of this.openings) if (opening.visible) opening.setVisible(false);
    this.openingCount = 0;
    if (this.snore.visible !== !!view) this.snore.setVisible(!!view);
    if (!view) return;
    this.lanesDirty = true;
    // 꽃잎을 피울 때는 손을 내밀고, 벽이 지나가는 동안에는 다시 침상을 살핀다
    const visitor = this.ctx.npcById('lumiera'), pose = view.gathering ? 'defend' : 'bedside';
    if (visitor && visitor.currentStoryAction !== pose) visitor.setStoryAction(pose);
    if (view.snore !== this.heard) {
      this.heard = view.snore;
      const { text, color } = SNORE_LOOK[view.snore];
      this.snore.setText(text).setColor(color);
    }
    for (const wall of view.walls) {
      const fade = Math.min(1, (WARD.wallTo - wall.x) / 110);
      for (let lane = 0; lane < WARD.lanes; lane++) {
        if (lane === wall.gap) this.opening(lane, wall.x, now, fade);
        else if (lane !== wall.cut) this.curtain(lane, wall.x, fade < 0.64 ? 'dissipate' : 'active', fade);
      }
    }
    if (!view.gathering) return;
    const { gap, bloom } = view.gathering;
    for (let lane = 0; lane < WARD.lanes; lane++) {
      if (lane === gap) this.opening(lane, WARD.wallFrom, now, bloom);
      else this.curtain(lane, WARD.wallFrom, 'gather', bloom * 0.85);
    }
  }

  visitorLeaves(): void {
    const { ctx } = this, visitor = ctx.npcById('lumiera');
    if (visitor) {
      visitor.setStoryAction('retreat');
      this.departure = ctx.scene.tweens.add({
        targets: visitor, x: visitor.x - 34, y: visitor.y - 24, alpha: 0,
        duration: 540, ease: 'Sine.easeIn',
        onComplete: () => { this.departure = undefined; ctx.removeNpc(visitor); },
      });
    }
    if (!ctx.npcById('mirel')) ctx.addNpc({ ...CHAPTER_FIVE_CAST.find(n => n.id === 'mirel')!, ...MIREL_AT_DAWN, facing: 'right' });
  }

  destroy(): void {
    this.departure?.stop();
    for (const curtain of this.curtains) curtain.destroy();
    for (const opening of this.openings) opening.destroy();
    for (const lane of this.lanes) lane.destroy();
    this.snore.destroy();
  }

  /** 꽃잎 그림 아래의 얇은 빛 띠가 실제로 막히는 범위를 보여 준다. */
  private curtain(lane: number, x: number, phase: PetalFrame, alpha: number): void {
    const y = laneCenter(lane), index = this.curtainCount++;
    this.lanes[lane]!.fillStyle(0x7d62c8, 0.2 * alpha)
      .fillRoundedRect(x - WARD.wallHalf, y - LANE_HEIGHT / 2, WARD.wallHalf * 2, LANE_HEIGHT, 14);
    const image = this.curtains[index] ??= this.ctx.scene.add.image(0, 0, PETAL_WALL)
      .setOrigin(0.5, 1).setName('ward-petal-curtain');
    if (image.frame.name !== phase) image.setFrame(phase);
    image.setDisplaySize(62, LANE_HEIGHT + 18).setPosition(x, y + LANE_HEIGHT / 2).setAlpha(alpha);
    if (image.depth !== y + 21) image.setDepth(y + 21);
    if (!image.visible) image.setVisible(true);
  }

  /** 비어 있는 줄: 바닥에 달빛이 길을 낸다 */
  private opening(lane: number, x: number, now: number, alpha: number): void {
    const g = this.lanes[lane]!, pulse = 0.42 + 0.1 * Math.sin(now / 170);
    const index = this.openingCount++;
    const pool = this.openings[index] ?? (this.openings[index] = this.ctx.scene.add.image(0, 0, CURFEW_LIGHTS, 1)
      .setDisplaySize(168, 62).setTint(0xd9e7ff).setBlendMode('ADD').setName('ward-moonlit-opening'));
    pool.setPosition(x + 24, laneCenter(lane)).setDepth(laneCenter(lane) + 18)
      .setAlpha((0.48 + pulse * 0.45) * alpha).setVisible(true);
    g.lineStyle(4, 0xf2c14a, (pulse + 0.4) * alpha).strokeEllipse(x + 24, laneCenter(lane), 150, 50, 20);
  }
}

/** 기도실: 이른 아침, 꽃잎 날개의 석상 곁에 선 루미에라 */
export const PRAYER_VISITOR_STAGE: StageDefinition = {
  id: 'prayer-visitor',
  active: visiting,
  preload: scene => preloadNpcs(scene, LUMIERA),
  create: ctx => ({
    sync: () => syncWhiteSpringPeople(ctx),
    hint: quests => visitorStep(quests) === 4 ? '백합 기도실 · 석상 곁에 누가 서 있다' : undefined,
  }),
};
