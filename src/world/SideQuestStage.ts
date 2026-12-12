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

/** 두 물꼬의 상태에 맞춰 샘과 흐르는 물을 갱신한다. */
export class BackwoodStage {
  private readonly spring: Phaser.GameObjects.Image;
  private readonly outlets: Record<OutletId, Phaser.GameObjects.Image>;
  private readonly water: Phaser.GameObjects.Graphics;
  private key = '';

  constructor(scene: Phaser.Scene) {
    this.spring = scene.add.image(SPRING.x, SPRING.y, 'backwood-spring-stagnant').setDepth(-87).setName('backwood-spring');
    this.outlets = {
      west: scene.add.image(SPRING_OUTLETS.west.x, SPRING_OUTLETS.west.y, 'backwood-outlet-west-blocked'),
      east: scene.add.image(SPRING_OUTLETS.east.x, SPRING_OUTLETS.east.y, 'backwood-outlet-east-blocked'),
    };
    for (const id of OUTLETS) this.outlets[id].setDepth(SPRING_OUTLETS[id].y).setName(`backwood-outlet-${id}`);
    this.water = scene.add.graphics().setDepth(-89);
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
    const w = this.water.clear();
    for (const id of OUTLETS) {
      const open = id === 'west' ? west : east;
      this.outlets[id].setTexture(`backwood-outlet-${id}-${open ? 'open' : 'blocked'}`).setDisplaySize(114, 80);
      if (!open) continue;
      const path = OUTLET_STREAMS[id];
      for (const [width, color, alpha] of [[70, 0x4c8fae, 0.55], [40, 0x8cc7de, 0.6]] as const) {
        w.lineStyle(width, color, alpha);
        w.beginPath();
        w.moveTo(path[0]!.x, path[0]!.y);
        for (const p of path.slice(1)) w.lineTo(p.x, p.y);
        w.strokePath();
      }
    }
    if (!trail) return;
    w.fillStyle(0x3d6a3c, 0.55);
    for (let i = 0; i < BACKWOOD_TRAIL.length - 1; i++) {
      const a = BACKWOOD_TRAIL[i]!, b = BACKWOOD_TRAIL[i + 1]!;
      for (let t = 0.1; t < 1; t += 0.2) {
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        w.fillEllipse(x - 18, y, 26, 10).fillEllipse(x + 20, y + 14, 22, 9);
      }
    }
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
