import Phaser from 'phaser';
import { preloadFestival } from '../scenes/FestivalStage';
import { PASS_FIRE, PASS_KILN, PASS_SHELTER } from './eastPass';
import tree from '../assets/maps/east-pass/dead-tree.webp?url';
import cliff from '../assets/maps/east-pass/cliff-straight.webp?url';
import corner from '../assets/maps/east-pass/cliff-corner.webp?url';
import shelter from '../assets/maps/east-pass/stone-shelter.webp?url';
import ladderClosed from '../assets/maps/east-pass/ladder-closed.webp?url';
import ladderOpen from '../assets/maps/east-pass/ladder-open.webp?url';

export function preloadEastPass(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries({ 'dead-tree': tree, 'cliff-straight': cliff, 'cliff-corner': corner,
    'stone-shelter': shelter, 'rope-ladder-closed': ladderClosed, 'rope-ladder-open': ladderOpen })) {
    if (!scene.textures.exists(`east-pass-${key}`)) scene.load.image(`east-pass-${key}`, url);
  }
  preloadFestival(scene);
}

/** Independent campfire and roof transparency use the same paused game clock as NPCs. */
export class EastPassScenery {
  private readonly flame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly shelter: Phaser.GameObjects.Image;
  private readonly kiln: Phaser.GameObjects.Graphics;
  private readonly kilnSmoke: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene) {
    const { x, y } = PASS_FIRE;
    scene.add.image(x, y, 'festival-props', 'bonfire-base').setOrigin(0.5, 0.7).setDisplaySize(80, 36).setDepth(y - 1).setName('pass-fire-base');
    this.flame = scene.add.image(x, y - 6, 'festival-props', 'flame-0').setOrigin(0.5, 1).setDisplaySize(48, 68).setDepth(y + 1).setName('pass-fire');
    this.glow = scene.add.graphics().setDepth(y + 2).setBlendMode(Phaser.BlendModes.ADD);
    this.shelter = scene.children.getByName('village-prop-stone-shelter') as Phaser.GameObjects.Image;
    this.kiln = scene.add.graphics().setDepth(PASS_KILN.y).setName('pass-kiln');
    this.kilnSmoke = scene.add.graphics().setDepth(PASS_KILN.y + 200).setName('pass-kiln-smoke');
    drawKiln(this.kiln);
  }
  update(time: number, player: { x: number; y: number }): void {
    this.flame.setFrame(`flame-${Math.floor(time / 110) % 4}`).setDisplaySize(48, 66 + Math.sin(time / 90) * 3);
    this.glow.clear().fillStyle(0xffb958, 0.045 + Math.sin(time / 180) * 0.008).fillEllipse(PASS_FIRE.x, PASS_FIRE.y - 10, 130, 65);
    const underRoof = Math.abs(player.x - PASS_SHELTER.x) < 195 && player.y > 1260 && player.y < 1420;
    this.shelter.setAlpha(underRoof ? 0.35 : 1);
    // 숯가마 꼭대기 구멍에서 연기가 가늘게 피어오른다.
    const g = this.kilnSmoke.clear();
    for (let i = 0; i < 5; i++) {
      const t = ((time / 2600) + i / 5) % 1;
      const x = PASS_KILN.x + 6 + Math.sin(time / 700 + i * 1.7) * 10 + t * 30;
      const y = PASS_KILN.y - 112 - t * 150;
      g.fillStyle(0xcfd3d6, 0.28 * (1 - t)).fillCircle(x, y, 10 + t * 22);
    }
  }
}

/**
 * 도르의 숯가마 (서브 6): 흙을 둥글게 쌓은 가마, 아궁이의 잔불, 곁에 기대 둔 숯 자루 셋.
 * 숯가마 그림이 생기면 소품으로 바꾼다.
 */
function drawKiln(g: Phaser.GameObjects.Graphics): void {
  const { x, y } = PASS_KILN;
  g.fillStyle(0x000000, 0.22).fillEllipse(x + 6, y + 2, 200, 44);
  // 흙 둔덕: 아래가 넓은 반구, 위로 갈수록 밝게
  g.fillStyle(0x6b4a31, 1).fillEllipse(x, y - 52, 170, 120);
  g.fillStyle(0x6b4a31, 1).fillRect(x - 85, y - 52, 170, 44);
  g.fillStyle(0x6b4a31, 1).fillEllipse(x, y - 8, 170, 30);
  g.fillStyle(0x7f5a3c, 1).fillEllipse(x - 10, y - 66, 130, 82);
  g.fillStyle(0x93704d, 1).fillEllipse(x - 18, y - 80, 80, 44);
  // 흙덩이 무늬
  g.fillStyle(0x5a3d28, 0.7);
  for (const [dx, dy, w] of [[-50, -30, 18], [30, -44, 14], [-20, -96, 12], [52, -70, 12], [8, -20, 16]] as const) g.fillEllipse(x + dx, y + dy, w, w * 0.55);
  // 꼭대기 연기 구멍
  g.fillStyle(0x2b1d14, 1).fillEllipse(x + 6, y - 110, 22, 8);
  // 아궁이와 잔불
  g.fillStyle(0x2b1d14, 1).fillEllipse(x, y - 22, 52, 40).fillRect(x - 26, y - 22, 52, 16);
  g.fillStyle(0xd2602a, 0.9).fillEllipse(x, y - 12, 34, 16);
  g.fillStyle(0xffb04a, 0.9).fillEllipse(x, y - 10, 18, 8);
  g.lineStyle(3, 0x8f8a80, 1).strokeEllipse(x, y - 22, 56, 44);
  // 숯 자루 셋 (가마 오른쪽)
  for (const [dx, dy, s] of [[96, 6, 1], [118, -4, 0.9], [130, 10, 1.05]] as const) {
    const bx = x + dx, by = y + dy;
    g.fillStyle(0x8c7a58, 1).fillEllipse(bx, by - 22 * s, 34 * s, 46 * s);
    g.fillStyle(0x6f5f42, 1).fillEllipse(bx + 5 * s, by - 18 * s, 18 * s, 34 * s);
    g.fillStyle(0x2a2420, 1).fillEllipse(bx, by - 44 * s, 18 * s, 7 * s);
    g.lineStyle(2, 0x4e3f2a, 1).lineBetween(bx - 9 * s, by - 40 * s, bx + 9 * s, by - 40 * s);
  }
}
