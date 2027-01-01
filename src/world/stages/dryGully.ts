import { HAWK_STONE_ART } from '../../combat/cliffHawkArt';
import ledgeUrl from '../../assets/maps/dry-gully/ledge.webp?url';
import stairUrl from '../../assets/maps/dry-gully/broken-stairs.webp?url';
import closedUrl from '../../assets/maps/dry-gully/entrance-closed.webp?url';
import openUrl from '../../assets/maps/dry-gully/entrance-open.webp?url';
import { BossEffectBursts } from '../../combat/BossEffectBursts';
import { QUARRY_EFFECTS, preloadQuarryEffects, registerQuarryEffects } from '../../combat/quarryEffectsArt';
import { DRY_GULLY, GULLY_DOOR, GULLY_ENTRY, GULLY_LEDGE, GULLY_LEDGE_ID, GULLY_STAIR } from '../dryGully';
import type { Interactable } from '../interactables';
import { loadStageImage } from './frostRidge';
import { chapterSixteenArtActive, chapterSixteenArtPreview, gullyStep } from '../../story/chapterSixteenSteps';
import type { StageDefinition } from './MapStage';

const LEDGE = 'dry-gully-ledge-art', STAIRS = 'dry-gully-broken-stairs';
const CLOSED = 'dry-gully-entrance-closed', OPEN = 'dry-gully-entrance-open';
const DOOR_ID = 'dry-gully-rubble-door';
const GULLY_OPEN = 'untitled-rpg.dry-gully-open';
const LEDGE_SAVE = 'untitled-rpg.dry-gully-ledge';
const LEDGE_SPOT: Interactable = { id: GULLY_LEDGE_ID, ...GULLY_LEDGE, radius: 86, markerHeight: 88, needs: 'shatter',
  act: { button: '살펴보기', marker: '▼ 금 간 바위 턱' } };

export const DRY_GULLY_ENTRY_STAGE: StageDefinition = {
  id: 'dry-gully-entry',
  active: chapterSixteenArtActive,
  preload(scene) {
    loadStageImage(scene, CLOSED, closedUrl);
    loadStageImage(scene, OPEN, openUrl);
    preloadQuarryEffects(scene);
  },
  create(ctx) {
    const { scene } = ctx;
    registerQuarryEffects(scene);
    const dust = new BossEffectBursts(scene, QUARRY_EFFECTS);
    const access = () => chapterSixteenArtPreview() || (gullyStep(ctx.quests) ?? 0) >= 1;
    let open = ctx.readSave(GULLY_OPEN) === 'open' || (chapterSixteenArtPreview() && scene.registry.get(GULLY_OPEN) === true);
    const door = scene.add.image(GULLY_DOOR.x, GULLY_DOOR.y, open ? OPEN : CLOSED).setOrigin(0.5, 1)
      .setDepth(GULLY_DOOR.y).setName('dry-gully-entry');
    const obstacle = { ...GULLY_DOOR, y: GULLY_DOOR.y - 18, rx: 105, ry: 25 };
    const shut: Interactable = { id: DOOR_ID, ...GULLY_DOOR, radius: 105, markerHeight: 134, needs: 'shatter',
      act: { button: '살펴보기', marker: '▼ 막힌 돌 더미' } };
    const passage: Interactable = { id: 'dry-gully-enter', ...GULLY_DOOR, radius: 120, markerHeight: 138,
      enter: { to: DRY_GULLY, at: GULLY_ENTRY, label: '마른 물골', inward: true } };
    door.setScale(238 / door.width);
    let entryVisible: boolean | undefined;
    const sync = () => {
      const visible = access();
      if (visible === entryVisible) return;
      entryVisible = visible;
      door.setVisible(visible);
      ctx.setObstacles(visible && !open ? [obstacle] : []);
    };
    sync();
    return {
      sync,
      get liveSpots() { return access() ? [open ? passage : shut] : []; },
      use(id) {
        if (id !== DOOR_ID || open || !access()) return;
        open = true;
        if (chapterSixteenArtPreview()) scene.registry.set(GULLY_OPEN, true);
        else ctx.writeSave(GULLY_OPEN, 'open');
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
    loadStageImage(scene, HAWK_STONE_ART.key, HAWK_STONE_ART.url);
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
    const fallen = { x: GULLY_LEDGE.x + 57, y: GULLY_LEDGE.y - 46 };
    const rubble = [
      place(fallen, HAWK_STONE_ART.key, 74).setAngle(5).setTint(0xb8a48c),
      place({ x: fallen.x - 37, y: fallen.y - 13 }, HAWK_STONE_ART.key, 39).setAngle(-16).setTint(0xa5907b),
    ];
    rubble.forEach(rock => rock.setVisible(false));
    const fallenFoot = { ...fallen, y: fallen.y - 8, rx: 39, ry: 15 };
    const stairFoot = { ...GULLY_STAIR, y: GULLY_STAIR.y - 6, rx: 90, ry: 25 };
    const ledgeFoot = { ...GULLY_LEDGE, y: GULLY_LEDGE.y - 12, rx: 68, ry: 25 };
    let broken = ctx.readSave(LEDGE_SAVE) === 'broken';
    if (broken) {
      ledge.setVisible(false);
      rubble.forEach(rock => rock.setVisible(true));
    }
    ctx.setObstacles(broken ? [stairFoot, fallenFoot] : [stairFoot, ledgeFoot]);
    return {
      get liveSpots() { return broken || gullyStep(ctx.quests) === 1 ? [] : [LEDGE_SPOT]; },
      use(id) {
        if (id !== GULLY_LEDGE_ID || broken) return;
        broken = true;
        ctx.writeSave(LEDGE_SAVE, 'broken');
        ledge.setVisible(false);
        rubble.forEach(rock => rock.setVisible(true));
        ctx.setObstacles([stairFoot, fallenFoot]);
        dust.play(['quarry-chips', 'quarry-dust'], ledge.x, ledge.y - 18, ledge.y + 1, ctx.now, 450, 180, 0.5, 0.8);
        ctx.callout('금 간 바위 턱이 부서졌다');
      },
      update: now => dust.update(now),
      destroy: () => { ledge.destroy(); stairs.destroy(); dust.destroy(); rubble.forEach(rock => rock.destroy()); },
    };
  },
};
