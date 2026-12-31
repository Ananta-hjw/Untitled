// 숨은 굴 21곳과 옛 갱도의 오래된 상자: 한 번 열면 내용물을 주고 열린 채로 남는다. 무엇이 들었는지는 world/hiddenCaches.ts.
// 정예가 지키는 굴은 수호자를 쓰러뜨려야 상자의 봉인이 풀린다.
import type Phaser from 'phaser';
import closedUrl from '../../assets/chapter6/lantern-box/chest-closed.webp?url';
import openUrl from '../../assets/chapter6/lantern-box/chest-open.webp?url';
import type { StageContext } from '../../scenes/game/GameContext';
import { HIDDEN_CACHES_SAVE_KEY, cacheLines, cacheOn, parseOpenedCaches, serializeOpenedCaches, type HiddenCache } from '../hiddenCaches';
import { CAVE_GUARDIANS_SAVE_KEY, hiddenCaveOn, guardianFallen } from '../hiddenCaves';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import type { MapStage, StageDefinition } from './MapStage';

const ART = { closed: 'hidden-cache-closed', open: 'hidden-cache-open' } as const;
const WIDTH = 104;
const SPOT_ID = 'hidden-cache';
const SEAL_CHECK_MS = 250;

export const HIDDEN_CACHE_STAGE: StageDefinition = {
  id: 'hidden-cache',
  preload(scene) {
    loadStageImage(scene, ART.closed, closedUrl);
    loadStageImage(scene, ART.open, openUrl);
  },
  create: ctx => new HiddenCacheStage(ctx, cacheOn(ctx.mapId)!),
};

class HiddenCacheStage implements MapStage {
  liveSpots: readonly Interactable[] = [];
  private readonly image: Phaser.GameObjects.Image;
  private readonly guardianId: string | undefined;
  private sealed = false;
  private nextSealCheckAt = 0;

  constructor(private readonly ctx: StageContext, private readonly cache: HiddenCache) {
    const { x, y } = cache.at;
    this.guardianId = hiddenCaveOn(ctx.mapId)?.guardian?.id;
    this.image = ctx.scene.add.image(x, y, ART.closed).setOrigin(0.5, 1).setDepth(y).setName('hidden-cache');
    ctx.addObstacles([{ x, y: y - 14, rx: 46, ry: 18 }]);
    const opened = parseOpenedCaches(ctx.readSave(HIDDEN_CACHES_SAVE_KEY)).has(cache.map);
    this.sealed = !opened && this.guardianId !== undefined && !guardianFallen(ctx.readSave(CAVE_GUARDIANS_SAVE_KEY), this.guardianId);
    this.show(opened);
  }

  update(now: number): void {
    if (!this.sealed || !this.guardianId || now < this.nextSealCheckAt) return;
    this.nextSealCheckAt = now + SEAL_CHECK_MS;
    if (!guardianFallen(this.ctx.readSave(CAVE_GUARDIANS_SAVE_KEY), this.guardianId)) return;
    this.sealed = false;
    this.show(false);
  }

  private show(opened: boolean): void {
    this.image.setTexture(opened ? ART.open : ART.closed);
    this.image.setScale(WIDTH / this.image.width);
    if (this.sealed && !opened) this.image.setTint(0x7c86a8);
    else this.image.clearTint();
    const { x, y } = this.cache.at;
    this.liveSpots = opened ? [] : [{
      id: SPOT_ID, x, y: y + 26, radius: 82, markerHeight: 130,
      act: this.sealed ? { button: '살펴보기', marker: '▼ 봉인된 상자' } : { button: '열기', marker: '▼ 오래된 상자' },
    }];
  }

  use(spotId: string): void {
    if (spotId !== SPOT_ID || !this.liveSpots.length) return;
    const { ctx, cache } = this;
    if (this.sealed && this.guardianId) {
      if (!guardianFallen(ctx.readSave(CAVE_GUARDIANS_SAVE_KEY), this.guardianId)) {
        ctx.callout('수호자를 쓰러뜨려야 상자의 봉인이 풀린다');
        return;
      }
      this.sealed = false;
    }
    const opened = parseOpenedCaches(ctx.readSave(HIDDEN_CACHES_SAVE_KEY));
    ctx.writeSave(HIDDEN_CACHES_SAVE_KEY, serializeOpenedCaches(new Set([...opened, cache.map])));
    this.show(true);
    ctx.speak(cacheLines(cache), () => ctx.grantBounty(0, cache.gold, cache.gear, cache.items));
  }

  destroy(): void { this.image.destroy(); }
}
