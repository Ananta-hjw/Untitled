import type Phaser from 'phaser';
import type { Point } from './maps';
import { SPARROW_ART, loadSparrowArt, type SparrowArtId } from './stages/chapterSixteenArt';

const FRAMES = ['climbFirst', 'climbSecond', 'climbThird'] as const satisfies readonly SparrowArtId[];
/** 오른쪽 앞발을 뻗고, 좌우를 뒤집어 왼쪽 앞발을 뻗는다 */
const CYCLE = [0, 1, 2, 1] as const;
const HEIGHT = 118;
/** 그림 한 장이 나아가는 거리(px): 걸음처럼 시간이 아니라 오른 거리로 넘긴다 */
const STRIDE = 24;
/** 이만큼 벽에 붙으면 걷는 그림을 오르는 그림으로 바꾼다 */
const GRIP = 0.004;
const DUST_MS = 620;

export const preloadWallClimb = (scene: Phaser.Scene): void => loadSparrowArt(scene, ...FRAMES, 'wallDust');

/** 벽을 기어오르는 마물의 그림 여럿과, 벽 밑에서 떨어지는 돌가루. 놓는 자리는 부르는 쪽이 정한다 (16장 「따라 걷기」) */
export class WallClimbers {
  private readonly bodies: readonly Phaser.GameObjects.Image[];
  private readonly grit: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, count: number, private readonly foot: Point) {
    this.bodies = Array.from({ length: count }, (_, i) =>
      scene.add.image(foot.x, foot.y, SPARROW_ART.climbFirst.key).setOrigin(0.5, 1).setVisible(false).setName(`wall-climber-${i + 1}`));
    this.grit = scene.add.image(foot.x, foot.y, SPARROW_ART.wallDust.key).setDisplaySize(190, 158).setVisible(false).setName('wall-dust');
  }

  /** share는 벽을 오르며 어둠에 묻힌 정도(0~1). 오르는 그림을 보였으면 true (걷는 그림은 감춘다) */
  show(i: number, { x, y }: Point, share: number): boolean {
    const body = this.bodies[i]!, gripping = share > GRIP;
    body.setVisible(gripping);
    if (!gripping) return false;
    const step = Math.floor((this.foot.y - y) / STRIDE) + i, art = FRAMES[CYCLE[((step % 4) + 4) % 4]!]!;
    body.setTexture(SPARROW_ART[art].key).setPosition(x, y).setDepth(y).setAlpha(1 - share).setFlipX(Math.floor(step / 4) % 2 !== 0);
    body.setScale(HEIGHT / body.height);
    return true;
  }

  /** 오르는 동안 벽 밑으로 돌가루가 흘러내린다 */
  dust(now: number, climbing: boolean): void {
    this.grit.setVisible(climbing);
    if (!climbing) return;
    const t = (now % DUST_MS) / DUST_MS;
    this.grit.setPosition(this.foot.x - 20, this.foot.y - 120 + 90 * t).setDepth(this.foot.y + 1).setAlpha(0.75 * Math.sin(t * Math.PI));
  }

  destroy(): void {
    for (const body of this.bodies) body.destroy();
    this.grit.destroy();
  }
}
