import Phaser from 'phaser';
import { preloadFestival } from '../scenes/FestivalStage';
import { PASS_FIRE, PASS_KILN, PASS_SHELTER } from './eastPass';
import tree from '../assets/maps/east-pass/dead-tree.webp?url';
import cliff from '../assets/maps/east-pass/cliff-straight.webp?url';
import corner from '../assets/maps/east-pass/cliff-corner.webp?url';
import shelter from '../assets/maps/east-pass/stone-shelter.webp?url';
import ladderClosed from '../assets/maps/east-pass/ladder-closed.webp?url';
import ladderOpen from '../assets/maps/east-pass/ladder-open.webp?url';
import charcoalKiln from '../assets/maps/east-pass/charcoal-kiln.webp?url';
import charcoalSmoke from '../assets/maps/east-pass/charcoal-smoke.webp?url';

/** 고갯길의 소품. only는 빌려 쓰는 맵(협곡, 벽 밑 길 …)이 쓰는 텍스처 이름이고, 밧줄 사다리는 열고 닫는 두 그림을 늘 함께 부른다. */
export function preloadEastPass(scene: Phaser.Scene, only?: ReadonlySet<string>): void {
  const ladder = !only || [...only].some(texture => texture.startsWith('east-pass-rope-ladder-'));
  for (const [key, url] of Object.entries({ 'dead-tree': tree, 'cliff-straight': cliff, 'cliff-corner': corner,
    'stone-shelter': shelter, 'rope-ladder-closed': ladderClosed, 'rope-ladder-open': ladderOpen,
    'charcoal-kiln': charcoalKiln, 'charcoal-smoke': charcoalSmoke })) {
    if (only && !only.has(`east-pass-${key}`) && !(ladder && key.startsWith('rope-ladder-'))) continue;
    if (!scene.textures.exists(`east-pass-${key}`)) scene.load.image(`east-pass-${key}`, url);
  }
  // 도르의 모닥불은 고갯길에만 있다
  if (!only) preloadFestival(scene);
}

/** Independent campfire and roof transparency use the same paused game clock as NPCs. */
export class EastPassScenery {
  private readonly flame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly shelter: Phaser.GameObjects.Image;
  private readonly kilnSmoke: Phaser.GameObjects.Image[];
  constructor(scene: Phaser.Scene) {
    const { x, y } = PASS_FIRE;
    scene.add.image(x, y, 'festival-props', 'bonfire-base').setOrigin(0.5, 0.7).setDisplaySize(80, 36).setDepth(y - 1).setName('pass-fire-base');
    this.flame = scene.add.image(x, y - 6, 'festival-props', 'flame-0').setOrigin(0.5, 1).setDisplaySize(48, 68).setDepth(y + 1).setName('pass-fire');
    this.glow = scene.add.graphics().setDepth(y + 2).setBlendMode(Phaser.BlendModes.ADD);
    this.shelter = scene.children.getByName('village-prop-stone-shelter') as Phaser.GameObjects.Image;
    scene.add.image(PASS_KILN.x, PASS_KILN.y, 'east-pass-charcoal-kiln')
      .setOrigin(0.38, 0.94).setScale(0.49).setDepth(PASS_KILN.y).setName('pass-kiln');
    this.kilnSmoke = Array.from({ length: 3 }, (_, i) =>
      scene.add.image(PASS_KILN.x, PASS_KILN.y, 'east-pass-charcoal-smoke')
        .setOrigin(0.43, 0.96).setDepth(PASS_KILN.y + 1).setAlpha(0).setName(`pass-kiln-smoke-${i}`),
    );
  }
  update(time: number, player: { x: number; y: number }): void {
    this.flame.setFrame(`flame-${Math.floor(time / 110) % 4}`).setDisplaySize(48, 66 + Math.sin(time / 90) * 3);
    this.glow.clear().fillStyle(0xffb958, 0.045 + Math.sin(time / 180) * 0.008).fillEllipse(PASS_FIRE.x, PASS_FIRE.y - 10, 130, 65);
    const underRoof = Math.abs(player.x - PASS_SHELTER.x) < 195 && player.y > 1260 && player.y < 1420;
    this.shelter.setAlpha(underRoof ? 0.35 : 1);
    // 숯가마 꼭대기 구멍에서 연기가 가늘게 피어오른다.
    this.kilnSmoke.forEach((smoke, i) => {
      const age = (time / 2700 + i / this.kilnSmoke.length) % 1;
      const x = PASS_KILN.x + 13 + age * (18 + Math.sin(time / 760 + i) * 6);
      const y = PASS_KILN.y - 131 - age * 78;
      smoke.setPosition(x, y).setScale(0.25 + age * 0.2).setAlpha(0.38 * Math.sin(Math.PI * age));
    });
  }
}
