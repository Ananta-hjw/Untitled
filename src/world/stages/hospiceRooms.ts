import basinCloudedUrl from '../../assets/maps/white-spring-hospice/objects/spring-basin-clouded.webp?url';
import basinClearUrl from '../../assets/maps/white-spring-hospice/objects/spring-basin-clear.webp?url';
import cornerPatientUrl from '../../assets/maps/white-spring-hospice/objects/corner-bed-patient.webp?url';
import herbDoorUrl from '../../assets/chapter4/main2/tavern/objects/backroom-door-open.webp?url';
import workbenchUrl from '../../assets/maps/white-spring-hospice/interiors/herb-workbench.webp?url';
import petalAngelUrl from '../../assets/maps/white-spring-hospice/interiors/petal-angel.webp?url';
import altarUrl from '../../assets/maps/white-spring-hospice/interiors/prayer-altar.webp?url';
import { cloudedSpringDone, cloudedSpringStep, springPromiseStep } from '../../story/chapterFive';
import { CLOUDED_BASIN, CORNER_BED, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM, HOSPICE_ROOMS, HOSPICE_WARD, WARD_BED_WIDTH, type HospiceRoomId } from '../hospiceRooms';
import { loadStageImage, placeCart } from './frostRidge';
import type { StageDefinition } from './MapStage';

const objects = import.meta.glob<string>('../../assets/chapter4/white-spring/objects/*.webp', {
  eager: true, query: '?url', import: 'default',
});

function roomStage(id: HospiceRoomId, create: StageDefinition['create']): StageDefinition {
  const extra = {
    [HOSPICE_WARD]: { 'hospice-herb-door': herbDoorUrl, 'hospice-corner-patient': cornerPatientUrl },
    [HOSPICE_HERB_ROOM]: { 'hospice-herb-workbench': workbenchUrl, 'hospice-basin-clouded': basinCloudedUrl, 'hospice-basin-clear': basinClearUrl },
    [HOSPICE_PRAYER_ROOM]: { 'hospice-prayer-altar': altarUrl, 'hospice-petal-angel': petalAngelUrl },
  }[id];
  const textures = new Set(HOSPICE_ROOMS[id].props.map(prop => prop.texture));
  return {
    id,
    preload(scene) {
      for (const key of textures) {
        if (!key?.startsWith('white-spring-')) continue;
        const file = key.slice('white-spring-'.length);
        loadStageImage(scene, key, objects[`../../assets/chapter4/white-spring/objects/${file}.webp`]!);
      }
      for (const [key, url] of Object.entries(extra)) loadStageImage(scene, key, url);
    },
    create,
  };
}

export const HOSPICE_WARD_STAGE = roomStage(HOSPICE_WARD, ctx => {
  // 환자 시트는 침대와 캔버스·기준점을 맞춘 오버레이이다.
  const patient = placeCart(ctx.scene, 'hospice-corner-patient', { ...CORNER_BED, width: WARD_BED_WIDTH }, 'hospice-corner-patient')
    ?.setDepth(CORNER_BED.y + .1);
  const sync = () => { patient?.setVisible(springPromiseStep(ctx.quests) !== undefined); };
  sync();
  return { sync, destroy: () => patient?.destroy() };
});

export const HOSPICE_HERB_ROOM_STAGE = roomStage(HOSPICE_HERB_ROOM, ctx => {
  const basin = ctx.scene.add.image(CLOUDED_BASIN.x, CLOUDED_BASIN.y, 'hospice-basin-clouded')
    .setOrigin(.5, .84).setDepth(CLOUDED_BASIN.y).setName('clouded-basin');
  const sync = () => {
    const clouded = cloudedSpringStep(ctx.quests) !== undefined && !cloudedSpringDone(ctx.quests);
    basin.setTexture(clouded ? 'hospice-basin-clouded' : 'hospice-basin-clear');
    basin.setScale(104 / basin.width);
  };
  ctx.setObstacles([{ x: CLOUDED_BASIN.x, y: CLOUDED_BASIN.y - 8, rx: 48, ry: 20 }]);
  sync();
  return { sync, destroy: () => basin.destroy() };
});

export const HOSPICE_PRAYER_ROOM_STAGE = roomStage(HOSPICE_PRAYER_ROOM, () => ({}));
