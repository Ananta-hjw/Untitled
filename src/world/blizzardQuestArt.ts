import type Phaser from 'phaser';
import avalancheUrl from '../assets/chapter4/frost-cart/avalanche.webp?url';
import avalancheAtlas from '../assets/chapter4/frost-cart/avalanche-frames.json';
import fordUrl from '../assets/chapter4/frost-cart/frozen-ford.webp?url';
import fordAtlas from '../assets/chapter4/frost-cart/frozen-ford-frames.json';
import pushUrl from '../assets/chapter4/frost-cart/push-cart.webp?url';
import pushAtlas from '../assets/chapter4/frost-cart/push-cart-frames.json';
import type { StageContext } from '../scenes/game/GameContext';
import { AVALANCHE } from '../story/avalancheRoad';
import { AVALANCHE_ZONES, FORD, FROZEN_STREAM, ORSA_STUCK_CART } from './blizzardPass';
import type { AvalancheView } from './blizzardPainter';

const FORD_TEXTURE = 'blizzard-ford-states';
const AVALANCHE_TEXTURE = 'blizzard-avalanche';
const PUSH_TEXTURE = 'blizzard-hero-push';
const PUSH_DURATION_MS = 1050;
const SHEETS = [
  { key: FORD_TEXTURE, url: fordUrl, atlas: fordAtlas },
  { key: AVALANCHE_TEXTURE, url: avalancheUrl, atlas: avalancheAtlas },
  { key: PUSH_TEXTURE, url: pushUrl, atlas: pushAtlas },
] as const;

export function preloadBlizzardQuestArt(scene: Phaser.Scene): void {
  for (const { key, url } of SHEETS) if (!scene.textures.exists(key)) scene.load.image(key, url);
}

export function registerBlizzardQuestArt(scene: Phaser.Scene): void {
  for (const { key, atlas } of SHEETS) {
    const texture = scene.textures.get(key);
    for (const f of atlas.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
  }
}

export function placeFordArt(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const x = (FROZEN_STREAM.left + FROZEN_STREAM.right) / 2;
  const y = (FORD.top + FORD.bottom) / 2;
  // 원화 칸의 투명 여백을 포함한 크기. 얼음 양쪽의 말뚝은 기슭에 놓인다.
  return scene.add.image(x, y, FORD_TEXTURE, 'thin-ice').setDepth(-60)
    .setDisplaySize(342, 304).setName('blizzard-stream');
}

export class AvalancheArt {
  private readonly plume: Phaser.GameObjects.Image;
  private readonly buried: Phaser.GameObjects.Image;
  private readonly deposits: Phaser.GameObjects.Image[];

  constructor(scene: Phaser.Scene) {
    const effect = (frame: string, name: string) => scene.add.image(0, 0, AVALANCHE_TEXTURE, frame)
      .setOrigin(.5, .67).setName(name).setVisible(false);
    this.plume = effect('warning-0', 'blizzard-avalanche-plume');
    this.buried = effect('buried-cart-snow', 'blizzard-avalanche-buried');
    this.deposits = AVALANCHE_ZONES.map((z, i) => effect('deposit', `blizzard-avalanche-deposit-${i}`)
      .setPosition(z.fall.x, z.fall.y).setOrigin(.5, .68).setDepth(-29)
      .setDisplaySize(z.fall.rx * 2, z.fall.ry * 3));
  }

  draw(view?: AvalancheView): void {
    this.plume.setVisible(false);
    this.buried.setVisible(false);
    for (const deposit of this.deposits) deposit.setVisible(false);
    if (!view) return;
    const zone = AVALANCHE_ZONES[view.zone];
    if (zone && (view.warning > 0 || view.falling > 0)) {
      const { fall } = zone;
      const warning = view.falling === 0;
      const frame = warning ? view.warning < .52 ? 'warning-0' : 'warning-1'
        : view.falling < .48 ? 'fall-0' : 'fall-1';
      const y = fall.y - 280 * (1 - view.falling);
      this.plume.setFrame(frame).setPosition(fall.x, y).setDepth(y + 1)
        .setDisplaySize(fall.rx * 2.06, fall.ry * 2.3).setAlpha(warning ? .36 + .64 * view.warning : 1).setVisible(true);
    }
    for (const { zone: id, age } of view.piles) {
      const alpha = Math.max(0, 1 - age / AVALANCHE.pileMs);
      const deposit = this.deposits[id];
      deposit?.setAlpha(alpha).setVisible(alpha > 0);
    }
    if (view.buried) {
      this.buried.setPosition(view.cart.x, view.cart.y - 45).setDepth(view.cart.y + 1)
        .setDisplaySize(286, 251).setVisible(true);
    }
  }

  destroy(): void {
    for (const sprite of [this.plume, this.buried, ...this.deposits]) sprite.destroy();
  }
}

/** 오르사와 말할 때 수레 뒤에 선 시온의 짧은 동작. 대화가 닫히면 조작용 그림을 복원한다. */
export class CartPushArt {
  private readonly figure: Phaser.GameObjects.Image;
  private elapsed = 0;
  private pushing = false;

  constructor(private readonly ctx: StageContext, private readonly cart?: Phaser.GameObjects.Image) {
    this.figure = ctx.scene.add.image(0, 0, PUSH_TEXTURE, 'push-brace').setVisible(false).setName('blizzard-hero-push');
  }

  cue(line?: number): void {
    if (line !== 2) {
      this.restoreHero();
      if (line === undefined) this.cart?.setX(ORSA_STUCK_CART.x);
      return;
    }
    if (!this.cart || this.pushing) return;
    this.pushing = true;
    this.ctx.setHeroVisible(false);
    this.elapsed = 0;
    this.draw(0);
  }

  advance(elapsedMs: number): void {
    if (!this.pushing || this.elapsed >= PUSH_DURATION_MS) return;
    this.elapsed = Math.min(this.elapsed + elapsedMs, PUSH_DURATION_MS);
    this.draw(this.elapsed / PUSH_DURATION_MS);
  }

  private draw(t: number): void {
    const move = t < .55 ? 5 * t : 36 * (t - .55) / .45 + 3;
    const f = pushAtlas.frames[t < .2 ? 0 : t < .64 ? 1 : 2]!;
    this.cart?.setX(ORSA_STUCK_CART.x + move);
    const y = ORSA_STUCK_CART.y + 11;
    this.figure.setFrame(f.name).setPosition(ORSA_STUCK_CART.x - 145 + move, y)
      .setOrigin(f.originX, f.originY).setScale(138 / pushAtlas.frames[0]!.bodyHeight).setDepth(y).setVisible(true);
  }

  private restoreHero(): void {
    if (!this.pushing) return;
    this.pushing = false;
    this.figure.setVisible(false);
    this.ctx.setHeroVisible(true);
  }

  destroy(): void {
    this.restoreHero();
    this.figure.destroy();
  }
}
