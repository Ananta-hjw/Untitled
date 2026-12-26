import type Phaser from 'phaser';
import petalWallUrl from '../../assets/effects/chapter11/petal-wall.webp?url';
import petalWallData from '../../assets/effects/chapter11/petal-wall-frames.json';
import { CHAPTER_ELEVEN_CAST } from '../../story/chapterEleven';
import { DEPTH_LIGHTING } from '../../config';
import { preloadNpcs } from '../../entities/Npc';
import { LINEA_BED } from '../../story/chapterTen';
import type { Interactable } from '../interactables';
import type { NpcDef } from '../npcs';
import { loadStageImage } from './frostRidge';
import type { StageDefinition } from './MapStage';

const WALL = 'chapter-eleven-petal-wall';
const PETAL_WALL_TIMING = { rise: 240, hold: 600, release: 520 };
const LUMIERA: NpcDef = {
  ...CHAPTER_ELEVEN_CAST.lumiera,
  x: LINEA_BED.x + 105, y: LINEA_BED.y - 22, storyAction: 'bedside', shadow: false,
};
const LINEA: NpcDef = {
  id: 'linea', name: '리네아', role: '잠든 환자', height: 142, dialogue: 'npc-linea',
  x: LINEA_BED.x - 6, y: LINEA_BED.y - 62, storyAction: 'unconscious',
  shadow: false, depthOffset: 64,
};
const IRIS: NpcDef = { ...CHAPTER_ELEVEN_CAST.iris, x: 0, y: 0 };
const HOOK_POSES = ['hook-ready', 'hook-cast', 'hook-pull'] as const;

function artPreview(name: string): boolean {
  return import.meta.env.DEV && new URLSearchParams(location.search).get('chapter11-art') === name;
}

/** 실제 방에서 병상 자세와 벽의 발동·유지·소멸을 같은 깊이 기준으로 확인한다. */
export const LUMIERA_WARD_ART: StageDefinition = {
  id: 'lumiera-ward-art',
  active: () => artPreview('ward'),
  preload(scene) {
    preloadNpcs(scene, [LUMIERA, LINEA], true);
    loadStageImage(scene, WALL, petalWallUrl);
  },
  create(ctx) {
    const shade = ctx.scene.add.rectangle(0, 0, ctx.scene.scale.width, ctx.scene.scale.height, 0x171631, 0.30)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_LIGHTING);
    const wall = createPetalWall(ctx.scene, 625, 612);
    const spot: Interactable = {
      id: WALL, x: 735, y: 664, radius: 104, markerHeight: 55,
      act: { button: '연출 보기', marker: '꽃잎 벽' },
    };
    let started: number | undefined;
    return {
      liveSpots: [spot],
      layout: width => { shade.setSize(width, ctx.scene.scale.height); },
      sync() {
        const patient = ctx.npcById('linea') ?? ctx.addNpc(LINEA);
        if (patient.currentStoryAction !== 'unconscious') patient.setStoryAction('unconscious');
        ctx.setTalkable(patient, false);
        if (!ctx.npcById('lumiera')) ctx.addNpc(LUMIERA);
      },
      use(id) {
        if (id !== spot.id || started !== undefined) return;
        started = ctx.now;
        ctx.npcById('lumiera')?.setStoryAction('defend');
      },
      update(now) {
        if (started === undefined) return;
        const visitor = ctx.npcById('lumiera');
        const age = now - started;
        const { rise, hold, release } = PETAL_WALL_TIMING;
        if (age < rise) wall.show('rise', Math.min(1, age / (rise * 0.55)));
        else if (age < rise + hold) wall.show('hold', 1);
        else if (age < rise + hold + release) {
          if (visitor?.currentStoryAction !== 'retreat') visitor?.setStoryAction('retreat');
          wall.show('release', 1 - (age - rise - hold) / release);
        } else {
          wall.hide();
          visitor?.setStoryAction('bedside');
          started = undefined;
        }
      },
      destroy: () => { wall.destroy(); shade.destroy(); },
    };
  },
};

function createPetalWall(scene: Phaser.Scene, x: number, y: number) {
  const texture = scene.textures.get(WALL);
  for (const frame of petalWallData.frames) {
    if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
  }
  // 벽 사이 한 칸을 비워 지나갈 수 있는 곳이 보이게 한다.
  const width = 190;
  const gap = 104;
  const panels = [-1, 1].map(side => scene.add.image(x + side * (gap + width) / 2, y, WALL, 'rise')
    .setOrigin(0.5, 0.86).setDepth(y).setVisible(false).setName(WALL + (side < 0 ? '-left' : '-right')));
  return {
    show(frame: string, alpha: number) {
      for (const panel of panels) {
        panel.setFrame(frame).setAlpha(alpha).setVisible(true);
        panel.setScale(width / panel.frame.realWidth);
      }
    },
    hide: () => { for (const panel of panels) panel.setVisible(false); },
    destroy: () => { for (const panel of panels) panel.destroy(); },
  };
}

/** 고원 맵이 생기기 전, 협곡에서 이리스의 대화와 갈고리 자세를 확인한다. */
export const IRIS_SCOUT_ART: StageDefinition = {
  id: 'iris-scout-art',
  active: () => artPreview('iris'),
  preload(scene) { preloadNpcs(scene, [IRIS], true); },
  create(ctx) {
    const at = { x: ctx.hero.x - 105, y: ctx.hero.y - 35 };
    const spot: Interactable = {
      id: 'iris-hook-preview', x: ctx.hero.x + 40, y: ctx.hero.y - 20,
      radius: 85, markerHeight: 45, act: { button: '동작 보기', marker: '밧줄 갈고리' },
    };
    let started: number | undefined;
    const stepMs = 210;
    return {
      liveSpots: [spot],
      sync() { if (!ctx.npcById('iris')) ctx.addNpc({ ...IRIS, ...at }); },
      use(id) {
        if (id === spot.id && started === undefined) started = ctx.now;
      },
      update(now) {
        if (started === undefined) return;
        const pose = HOOK_POSES[Math.floor((now - started) / stepMs)];
        const scout = ctx.npcById('iris');
        if (scout?.currentStoryAction !== pose) scout?.setStoryAction(pose);
        if (!pose) started = undefined;
      },
    };
  },
};
