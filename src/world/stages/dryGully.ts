import ledgeUrl from '../../assets/maps/dry-gully/ledge.webp?url';
import stairUrl from '../../assets/maps/dry-gully/broken-stairs.webp?url';
import closedUrl from '../../assets/maps/dry-gully/entrance-closed.webp?url';
import openUrl from '../../assets/maps/dry-gully/entrance-open.webp?url';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { QUARRY_EFFECTS, preloadQuarryEffects, registerQuarryEffects } from '../../combat/quarryEffectsArt';
import { DRY_GULLY, GULLY_DOOR, GULLY_ENTRY, GULLY_LEDGE, GULLY_LEDGE_ID, GULLY_STAIR } from '../dryGully';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import type { StageDefinition } from './MapStage';

// 메인 3의 입장 조건이 연결될 때까지 개발 미리보기에서 벽 밑 길의 입구를 연다.
const previewing = (): boolean => import.meta.env.DEV && new URLSearchParams(location.search).has('chapter16-art');
const LEDGE = 'dry-gully-ledge-art', STAIRS = 'dry-gully-broken-stairs';
const CLOSED = 'dry-gully-entrance-closed', OPEN = 'dry-gully-entrance-open';
const DOOR_ID = 'dry-gully-rubble-door';
const PREVIEW_OPEN = 'dry-gully-preview-open';
const LEDGE_SPOT: Interactable = { id: GULLY_LEDGE_ID, ...GULLY_LEDGE, radius: 86, markerHeight: 88, needs: 'shatter',
  act: { button: '살펴보기', marker: '▼ 금 간 바위 턱' } };

export const DRY_GULLY_ENTRY_STAGE: StageDefinition = {
  id: 'dry-gully-entry',
  active: previewing,
  preload(scene) {
    loadStageImage(scene, CLOSED, closedUrl);
    loadStageImage(scene, OPEN, openUrl);
    preloadQuarryEffects(scene);
  },
  create(ctx) {
    const { scene } = ctx;
    registerQuarryEffects(scene);
    const dust = new BossEffectBursts(scene, QUARRY_EFFECTS);
    let open = scene.registry.get(PREVIEW_OPEN) === true;
    const door = scene.add.image(GULLY_DOOR.x, GULLY_DOOR.y, open ? OPEN : CLOSED).setOrigin(0.5, 1)
      .setDepth(GULLY_DOOR.y).setName('dry-gully-entry');
    const obstacle = { ...GULLY_DOOR, y: GULLY_DOOR.y - 18, rx: 105, ry: 25 };
    const shut: Interactable = { id: DOOR_ID, ...GULLY_DOOR, radius: 105, markerHeight: 134, needs: 'shatter',
      act: { button: '살펴보기', marker: '▼ 막힌 돌 더미' } };
    const passage: Interactable = { id: 'dry-gully-enter', ...GULLY_DOOR, radius: 120, markerHeight: 138,
      enter: { to: DRY_GULLY, at: GULLY_ENTRY, label: '마른 물골', inward: true } };
    door.setScale(238 / door.width);
    ctx.setObstacles(open ? [] : [obstacle]);
    return {
      get liveSpots() { return [open ? passage : shut]; },
      use(id) {
        if (id !== DOOR_ID || open) return;
        open = true;
        scene.registry.set(PREVIEW_OPEN, true);
        door.setTexture(OPEN).setScale(238 / door.width);
        ctx.setObstacles([]);
        dust.play(['quarry-chips', 'quarry-dust'], door.x, door.y - 29, door.y + 1, ctx.now, 540, 238, 0.5, 0.8);
        ctx.callout('돌 더미가 무너졌다 · 골 안쪽에서 바람이 나온다');
      },
      update: now => dust.update(now),
      destroy: () => { door.destroy(); dust.destroy(); },
    };
  },
};

export const DRY_GULLY_STAGE: StageDefinition = {
  id: 'dry-gully-art',
  preload(scene) {
    loadStageImage(scene, LEDGE, ledgeUrl);
    loadStageImage(scene, STAIRS, stairUrl);
    preloadQuarryEffects(scene);
  },
  create(ctx) {
    const { scene } = ctx;
    registerQuarryEffects(scene);
    const dust = new BossEffectBursts(scene, QUARRY_EFFECTS);
    const place = (at: { x: number; y: number }, key: string, width: number) => {
      const image = scene.add.image(at.x, at.y, key).setOrigin(0.5, 1).setDepth(at.y).setName(key);
      return image.setScale(width / image.width);
    };
    const ledge = place(GULLY_LEDGE, LEDGE, 170);
    const stairs = place(GULLY_STAIR, STAIRS, 237).setOrigin(0.32, 1);
    const stairFoot = { ...GULLY_STAIR, y: GULLY_STAIR.y - 6, rx: 90, ry: 25 };
    const ledgeFoot = { ...GULLY_LEDGE, y: GULLY_LEDGE.y - 12, rx: 68, ry: 25 };
    let broken = false;
    ctx.setObstacles([stairFoot, ledgeFoot]);
    return {
      get liveSpots() { return broken ? [] : [LEDGE_SPOT]; },
      use(id) {
        if (id !== GULLY_LEDGE_ID || broken) return;
        broken = true;
        ledge.setVisible(false);
        ctx.setObstacles([stairFoot]);
        dust.play(['quarry-chips', 'quarry-dust'], ledge.x, ledge.y - 18, ledge.y + 1, ctx.now, 450, 180, 0.5, 0.8);
      },
      update: now => dust.update(now),
      destroy: () => { ledge.destroy(); stairs.destroy(); dust.destroy(); },
    };
  },
};
