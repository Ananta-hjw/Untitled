import Phaser from 'phaser';
import type { QuestState } from '../story/quests';
import { arinPot, outletOpen, snareStep } from '../story/chapterThreeSides';
import { ARIN_POT } from './willowVillage';
import droopingPotUrl from '../assets/maps/willow-village/quest-art/arin-pot-drooping.webp?url';
import uprightPotUrl from '../assets/maps/willow-village/quest-art/arin-pot-upright.webp?url';

const ARIN_POT_TEXTURES = {
  drooping: 'arin-pot-drooping',
  upright: 'arin-pot-upright',
} as const;

export function preloadArinPot(scene: Phaser.Scene): void {
  if (!scene.textures.exists(ARIN_POT_TEXTURES.drooping)) scene.load.image(ARIN_POT_TEXTURES.drooping, droopingPotUrl);
  if (!scene.textures.exists(ARIN_POT_TEXTURES.upright)) scene.load.image(ARIN_POT_TEXTURES.upright, uprightPotUrl);
}
import { BACKWOOD_TRAIL, OUTLET_STREAMS, SPRING, SPRING_OUTLETS, type OutletId } from './pondBackwood';

const OUTLETS = ['west', 'east'] as const;

const BACKWOOD_ART = import.meta.glob<string>('../assets/maps/pond-backwood/objects/*.webp',
  { eager: true, query: '?url', import: 'default' });

export function preloadBackwoodSpring(scene: Phaser.Scene): void {
  for (const [path, url] of Object.entries(BACKWOOD_ART)) {
    const key = `backwood-${path.split('/').at(-1)!.slice(0, -5)}`;
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** 두 물꼬의 상태에 맞춰 샘과 흐르는 개울·물풀 자국 원화를 갱신한다. */
export class BackwoodStage {
  private readonly spring: Phaser.GameObjects.Image;
  private readonly outlets: Record<OutletId, Phaser.GameObjects.Image>;
  private readonly streams: Record<OutletId, Phaser.GameObjects.Image[]>;
  private readonly trails: Phaser.GameObjects.Image[] = [];
  private key = '';

  constructor(scene: Phaser.Scene) {
    this.spring = scene.add.image(SPRING.x, SPRING.y, 'backwood-spring-stagnant').setDepth(-87).setName('backwood-spring');
    this.outlets = {
      west: scene.add.image(SPRING_OUTLETS.west.x, SPRING_OUTLETS.west.y, 'backwood-outlet-west-blocked'),
      east: scene.add.image(SPRING_OUTLETS.east.x, SPRING_OUTLETS.east.y, 'backwood-outlet-east-blocked'),
    };
    for (const id of OUTLETS) this.outlets[id].setDepth(SPRING_OUTLETS[id].y).setName(`backwood-outlet-${id}`);

    this.streams = { west: [], east: [] };
    for (const id of OUTLETS) {
      const path = OUTLET_STREAMS[id];
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i]!, b = path[i + 1]!;
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const seg = scene.add.image((a.x + b.x) / 2, (a.y + b.y) / 2, 'backwood-stream-segment')
          .setDisplaySize(dist + 68, 92)
          .setRotation(angle)
          .setFlipY(i % 2 === 1)
          .setDepth(-89)
          .setVisible(false)
          .setName(`backwood-stream-${id}-${i}`);
        this.streams[id].push(seg);
      }
    }

    let idx = 0;
    for (let i = 0; i < BACKWOOD_TRAIL.length - 1; i++) {
      const a = BACKWOOD_TRAIL[i]!, b = BACKWOOD_TRAIL[i + 1]!;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const count = Math.max(1, Math.round(dist / 230));
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const wobble = (idx % 2 === 0 ? 1 : -1) * 0.08;
        const scale = 0.72 + (idx % 3) * 0.07;
        const offset = (idx % 2 === 0 ? 1 : -1) * 10;
        const nx = -dy / dist, ny = dx / dist;
        const decal = scene.add.image(a.x + dx * t + nx * offset, a.y + dy * t + ny * offset, 'backwood-creeper-trail')
          .setRotation(angle + wobble)
          .setScale(scale)
          .setFlipY(idx % 2 === 1)
          .setAlpha(0.92)
          .setDepth(-88)
          .setName(`backwood-trail-${idx}`);
        this.trails.push(decal);
        idx++;
      }
    }
  }

  sync(state: QuestState): void {
    const trail = (snareStep(state) ?? -1) < 9;
    const west = outletOpen(state, 'west');
    const east = outletOpen(state, 'east');
    const key = `${trail}-${west}-${east}`;
    if (key === this.key) return;
    this.key = key;
    this.spring.setTexture(west && east ? 'backwood-spring-flowing' : 'backwood-spring-stagnant')
      .setDisplaySize(SPRING.rx * 2 + 46, SPRING.ry * 2 + 34);
    for (const id of OUTLETS) {
      const open = id === 'west' ? west : east;
      this.outlets[id].setTexture(`backwood-outlet-${id}-${open ? 'open' : 'blocked'}`).setDisplaySize(114, 80);
      for (const seg of this.streams[id]) seg.setVisible(open);
    }
    for (const decal of this.trails) decal.setVisible(trail);
  }
}

/**
 * 도나의 집 앞에 놓인 아린의 화분 (3장 서브 「아린의 화분」): 꽃을 심은 뒤부터 보이고,
 * 물을 준 그날 밤까지는 흰 꽃이 고개를 숙이고 있다가 아침부터 고개를 든다.
 */
export class ArinPotStage {
  private readonly image: Phaser.GameObjects.Image;
  private shown?: ReturnType<typeof arinPot>;

  constructor(scene: Phaser.Scene) {
    this.image = scene.add.image(ARIN_POT.x, ARIN_POT.y, ARIN_POT_TEXTURES.drooping)
      .setOrigin(.5, 1).setDepth(ARIN_POT.y).setName('arin-flowerpot').setVisible(false);
  }

  sync(state: QuestState): void {
    const pot = arinPot(state);
    if (pot === this.shown) return;
    this.shown = pot;
    this.image.setVisible(pot !== undefined);
    if (pot) this.image.setTexture(ARIN_POT_TEXTURES[pot]).setScale(0.24);
  }
}
