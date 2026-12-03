import Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../config';
import { Npc } from '../entities/Npc';
import type { NpcDef } from './npcs';
import type { Obstacle } from './obstacles';
import { STEALTH, alertLevel, coverOf, facingOf, hearsNoise, seenDistance, sentryFacing, stepAlert, visionFan, type Sentry, type Watcher } from './stealth';

/**
 * 숨어들기 화면 (world/stealth.ts의 규칙을 그린다). 처음 쓰는 곳은 퀘스트 11의 모르간 창고.
 *
 * - 감시자(제자리에서 고개를 돌리는 사람)마다 시야 부채꼴을 바닥에 그린다. 가구에 가린 곳은 잘려 그려진다.
 *   평소에는 옅은 노랑, 의심하면 주황, 붙잡히기 직전에는 빨강.
 * - 보이는 동안 주인공 머리 위의 들킴 게이지가 차고(가까울수록 빨리), 안 보이면 천천히 빠진다. 감시자 머리 위에는 ? / !.
 * - 칼을 휘두르거나 구르면 소리가 나서, 들리는 거리의 감시자가 그쪽을 잠시 돌아본다.
 * 시계는 장면의 게임 시계(time)를 쓴다. 대화·메뉴 동안에는 장면이 update를 부르지 않으므로 함께 멈춘다.
 */
export class StealthStage {
  private readonly guards: Array<{ sentry: Sentry; npc: Npc; mark: Phaser.GameObjects.Text; look?: { x: number; y: number; until: number } }>;
  private readonly fans: Phaser.GameObjects.Graphics;
  private readonly meter: Phaser.GameObjects.Graphics;
  private readonly cover: Obstacle[];
  private alert = 0;
  private startedAt?: number;
  private lastNoiseAt = -Infinity;
  caught = false;

  constructor(scene: Phaser.Scene, sentries: readonly Sentry[], look: Omit<NpcDef, 'id' | 'x' | 'y'>, obstacles: readonly Obstacle[]) {
    this.cover = coverOf(obstacles);
    this.fans = scene.add.graphics().setDepth(-45);
    this.meter = scene.add.graphics().setDepth(DEPTH_LIGHTING + 3);
    this.guards = sentries.map(sentry => {
      const npc = new Npc(scene, { ...look, id: sentry.id as NpcDef['id'], x: sentry.x, y: sentry.y, facing: sentry.turns[0].facing });
      const mark = scene.add.text(sentry.x, sentry.y - look.height - 30, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '44px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1a1008', strokeThickness: 7,
      }).setOrigin(0.5, 1).setDepth(DEPTH_LIGHTING + 2).setResolution(2);
      return { sentry, npc, mark };
    });
  }

  /** 지금 감시자가 바라보는 쪽 (소리를 들었으면 소리 난 쪽) */
  private watcher(guard: StealthStage['guards'][number], time: number): Watcher {
    const { sentry, look } = guard;
    if (look && time < look.until) return { x: sentry.x, y: sentry.y, facing: { x: look.x - sentry.x, y: look.y - sentry.y } };
    return { x: sentry.x, y: sentry.y, facing: facingOf(sentryFacing(sentry, time - (this.startedAt ?? time))) };
  }

  /**
   * 한 프레임: 칼질·구르기 소리(noisy), 시야와 들킴 게이지를 진행하고 그린다. 붙잡히면 true를 한 번 돌려준다.
   */
  update(time: number, dt: number, hero: { x: number; y: number; alive: boolean }, noisy: boolean): boolean {
    this.startedAt ??= time;
    if (noisy && time - this.lastNoiseAt > 300) {
      this.lastNoiseAt = time;
      for (const guard of this.guards) {
        if (hearsNoise(guard.sentry, hero.x, hero.y)) guard.look = { x: hero.x, y: hero.y, until: time + STEALTH.investigateMs };
      }
    }
    let nearest: number | undefined;
    const watchers = this.guards.map(guard => this.watcher(guard, time));
    for (const w of watchers) {
      const d = hero.alive && !this.caught ? seenDistance(w, hero.x, hero.y, this.cover) : undefined;
      if (d !== undefined && (nearest === undefined || d < nearest)) nearest = d;
    }
    if (!this.caught) this.alert = stepAlert(this.alert, nearest, dt * 1000);
    const level = this.caught ? 'caught' : alertLevel(this.alert);
    this.draw(watchers, level, hero, time);
    if (level === 'caught' && !this.caught) {
      this.caught = true;
      return true;
    }
    return false;
  }

  private draw(watchers: Watcher[], level: ReturnType<typeof alertLevel>, hero: { x: number; y: number }, time: number): void {
    const g = this.fans;
    g.clear();
    const color = level === 'caught' ? 0xff4a3a : level === 'suspect' ? 0xffa53a : 0xfff0a0;
    const alpha = level === 'calm' ? 0.16 : 0.24 + 0.08 * Math.sin(time / 90);
    watchers.forEach((w, i) => {
      const guard = this.guards[i];
      guard.npc.faceTowards(w.x + w.facing.x * 100, w.y + w.facing.y * 100);
      const fan = visionFan(w, this.cover) as Phaser.Math.Vector2[];
      g.fillStyle(color, alpha).fillPoints(fan, true);
      g.lineStyle(2, color, alpha + 0.2).strokePoints(fan, true);
      const looking = guard.look && time < guard.look.until;
      guard.mark.setText(level === 'caught' ? '!' : level === 'suspect' || looking ? '?' : '')
        .setColor(level === 'caught' ? '#ff5a4a' : '#ffd23f')
        .setY(guard.sentry.y - guard.npc.def.height - 30 - Math.abs(Math.sin(time / 260)) * 6);
    });
    const m = this.meter;
    m.clear();
    if (this.alert <= 0.001 && level !== 'caught') return;
    const w = 90, h = 10, x = hero.x - w / 2, y = hero.y - 215;
    m.fillStyle(0x10141c, 0.75).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 4);
    m.fillStyle(color, 0.95).fillRoundedRect(x, y, w * Math.min(1, this.alert), h, 3);
  }

  destroy(): void {
    for (const guard of this.guards) {
      guard.npc.destroy();
      guard.mark.destroy();
    }
    this.fans.destroy();
    this.meter.destroy();
  }
}
