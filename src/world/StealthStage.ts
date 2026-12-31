import Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../config';
import type { Obstacle } from './obstacles';
import { BRONZE_ART } from './bronzeArt';
import { STEALTH, alertLevel, coverOf, hearsNoise, seenDistance, stepAlert, visionFan, type StealthPost, type Watcher } from './stealth';

/**
 * 숨어들기 화면 (world/stealth.ts의 규칙을 그린다). 처음 쓰는 곳은 퀘스트 11의 모르간 창고.
 *
 * - 감시자(제자리에서 고개를 돌리는 사람, 또는 길을 따라 걷다 뒤를 돌아보는 사람)마다 시야 부채꼴을 바닥에 그린다. 가구에 가린 곳은 잘려 그려진다.
 *   평소에는 옅은 노랑, 의심하면 주황, 붙잡히기 직전에는 빨강.
 * - 보이는 동안 주인공 머리 위의 들킴 게이지가 차고(가까울수록 빨리), 안 보이면 천천히 빠진다. 감시자 머리 위에는 ? / !.
 * - 칼을 휘두르거나 구르면 소리가 나서, 들리는 거리의 감시자가 그쪽을 잠시 돌아본다.
 * 시계는 장면의 게임 시계(time)를 쓴다. 대화·메뉴 동안에는 장면이 update를 부르지 않으므로 함께 멈춘다.
 */
/** ?/! 아이콘의 화면 크기 */
const MARK_SIZE = 58;
/** 시야 그림(454×512)에서 꼭짓점부터 호 끝까지의 길이(px): 시야 거리(STEALTH.range)를 여기에 맞춘다. */
const CONE_REACH = 440;

/** 감시자의 몸: 사람(entities/Npc.ts)이나 마물(stealthMonster.ts) */
export interface StealthBody {
  readonly def: { readonly height: number };
  /** 한 걸음 옮기며 걷는 그림을 보인다 */
  strideTo(x: number, y: number): void;
  faceTowards(x: number, y: number): void;
  destroy(): void;
}

const rangeOf = (post: StealthPost): number => post.range ?? STEALTH.range;

export class StealthStage {
  private readonly guards: Array<{ sentry: StealthPost; body: StealthBody; mark: Phaser.GameObjects.Image; cone?: Phaser.GameObjects.Image;
    look?: { x: number; y: number; until: number } }>;
  /** 시야 부채꼴의 테두리 (그림이 없으면 채우기까지) */
  private readonly fans: Phaser.GameObjects.Graphics;
  /** 시야 그림(vision-cone)을 가구에서 잘라 내는 가리개: 잘린 부채꼴을 흰색으로 칠한다. 화면에는 그리지 않는다. */
  private readonly coneMask?: Phaser.GameObjects.Graphics;
  private readonly cones?: Phaser.GameObjects.Container;
  private readonly meter: Phaser.GameObjects.Graphics;
  private readonly cover: Obstacle[];
  private alert = 0;
  private startedAt?: number;
  private lastNoiseAt = -Infinity;
  caught = false;

  constructor(scene: Phaser.Scene, sentries: readonly { readonly post: StealthPost; readonly body: StealthBody }[], obstacles: readonly Obstacle[]) {
    this.cover = coverOf(obstacles);
    this.fans = scene.add.graphics().setDepth(-44);
    this.meter = scene.add.graphics().setDepth(DEPTH_LIGHTING + 3);
    const art = scene.textures.exists(BRONZE_ART.cone);
    if (art) {
      this.coneMask = scene.make.graphics({}, false);
      this.cones = scene.add.container(0, 0).setDepth(-45);
      this.cones.enableFilters();
      this.cones.filters?.internal.addMask(this.coneMask);
    }
    this.guards = sentries.map(({ post: sentry, body }) => {
      const mark = scene.add.image(sentry.x, sentry.y - body.def.height - 30, BRONZE_ART.suspicion).setOrigin(0.5, 0.9)
        .setDisplaySize(MARK_SIZE, MARK_SIZE).setDepth(DEPTH_LIGHTING + 2).setVisible(false);
      // 그림은 오른쪽을 보는 부채꼴: 왼쪽 가운데 꼭짓점을 감시자 발에 맞추고 바라보는 쪽으로 돌린다.
      const cone = art ? scene.add.image(sentry.x, sentry.y, BRONZE_ART.cone).setOrigin(0, 0.5).setScale(rangeOf(sentry) / CONE_REACH) : undefined;
      if (cone) this.cones!.add(cone);
      return { sentry, body, mark, cone };
    });
  }

  /** 지금 감시자가 바라보는 쪽 (소리를 들었으면 소리 난 쪽) */
  private watcher(guard: StealthStage['guards'][number], time: number): Watcher {
    const { sentry, look } = guard;
    if (look && time < look.until) return { x: sentry.x, y: sentry.y, facing: { x: look.x - sentry.x, y: look.y - sentry.y } };
    return { x: sentry.x, y: sentry.y, facing: sentry.facing(time - (this.startedAt ?? time)) };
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
    // 걷는 사람은 소리 난 쪽을 돌아보는 동안 멈춘다.
    for (const { sentry, look } of this.guards) if (!this.caught && !(look && time < look.until)) sentry.step?.(dt * 1000, hero);
    const watchers = this.guards.map(guard => this.watcher(guard, time));
    const distances = watchers.map((w, i) => hero.alive ? seenDistance(w, hero.x, hero.y, this.cover, rangeOf(this.guards[i]!.sentry)) : undefined);
    // 가까울수록 빨리 찬다: 가장 가까이서(제 시야에 견주어) 보는 감시자를 따른다.
    let nearest: { distance: number; range: number } | undefined;
    distances.forEach((distance, i) => {
      const range = rangeOf(this.guards[i]!.sentry);
      if (distance !== undefined && (!nearest || distance / range < nearest.distance / nearest.range)) nearest = { distance, range };
    });
    if (!this.caught) this.alert = stepAlert(this.alert, nearest?.distance, dt * 1000, nearest?.range);
    const level = this.caught ? 'caught' : alertLevel(this.alert);
    this.draw(watchers, distances, level, hero, time);
    if (level === 'caught' && !this.caught) {
      this.caught = true;
      return true;
    }
    return false;
  }

  private draw(watchers: Watcher[], distances: (number | undefined)[], level: ReturnType<typeof alertLevel>, hero: { x: number; y: number }, time: number): void {
    const g = this.fans;
    g.clear();
    this.coneMask?.clear();
    const color = level === 'caught' ? 0xff4a3a : level === 'suspect' ? 0xffa53a : 0xfff0a0;

    // 그림 부채꼴은 평소 옅은 노랑, 의심하면 주황, 붙잡히기 직전 빨강으로 물들인다(바닥이 읽히도록 반투명).

    watchers.forEach((w, i) => {
      const guard = this.guards[i];
      const seesHero = distances[i] !== undefined;
      const looking = !!guard.look && time < guard.look.until;
      const caught = seesHero && level === 'caught';
      const suspect = seesHero && level === 'suspect';
      const fanColor = caught ? 0xff4a3a : suspect || looking ? 0xffa53a : 0xfff4c8;
      const alpha = suspect || caught ? 0.24 + 0.08 * Math.sin(time / 90) : 0.16;
      if (guard.sentry.walking && !looking) guard.body.strideTo(w.x, w.y);
      else guard.body.faceTowards(w.x + w.facing.x * 100, w.y + w.facing.y * 100);
      const fan = visionFan(w, this.cover, STEALTH.rays, rangeOf(guard.sentry)) as Phaser.Math.Vector2[];
      if (guard.cone && this.coneMask) {
        guard.cone.setPosition(w.x, w.y).setRotation(Math.atan2(w.facing.y, w.facing.x)).setTint(fanColor).setAlpha(suspect || caught ? .95 : .8);
        this.coneMask.fillStyle(0xffffff, 1).fillPoints(fan, true);
      } else g.fillStyle(fanColor, alpha).fillPoints(fan, true);
      g.lineStyle(2, fanColor, alpha + 0.2).strokePoints(fan, true);
      guard.mark.setVisible(caught || suspect || looking || !!guard.sentry.warning)
        .setTexture(caught ? BRONZE_ART.detected : BRONZE_ART.suspicion).setDisplaySize(MARK_SIZE, MARK_SIZE)
        .setPosition(w.x, w.y - guard.body.def.height - 30 - Math.abs(Math.sin(time / 260)) * 6);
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
      guard.body.destroy();
      guard.mark.destroy();
    }
    this.cones?.destroy(true);
    this.coneMask?.destroy();
    this.fans.destroy();
    this.meter.destroy();
  }
}
