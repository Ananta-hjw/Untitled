// 13장 서브 「돌탑 내기」의 화면 (규칙은 story/stoneTower.ts): 쌓는 탑과 고르기 창.
import type Phaser from 'phaser';
import { withParticle } from '../../core/particle';
import { QUARRY_TOWER } from './quarryArt';
import { TOWER_LINES } from '../../story/chapterThirteen';
import { scene as narrate } from '../../story/chapterSixParts';
import { StoneTower, TOWER_PLACES, TOWER_STONES, stoneText } from '../../story/stoneTower';
import { TOWER_SPOT } from '../stoneGorge';
import type { StageChoice, StageChoiceResult } from './MapStage';

/** 위로 갈수록 작아지는 돌의 너비와 한 층의 높이 */
const widthOf = (i: number): number => 118 - i * 11;
const LEAN_TEXT: Readonly<Record<string, string>> = {
  '-1': '탑이 왼쪽으로 살짝 기울었다.', 0: '탑이 반듯하게 섰다.', 1: '탑이 오른쪽으로 살짝 기울었다.',
};

export class StoneTowerView {
  readonly tower = new StoneTower();
  private readonly stones: readonly Phaser.GameObjects.Image[];

  constructor(scene: Phaser.Scene) {
    this.stones = TOWER_STONES.map((_, i) => scene.add.image(0, 0, QUARRY_TOWER, `stone-${i + 1}`)
      .setOrigin(0.5, 1).setDepth(TOWER_SPOT.y + i * 0.1).setName(`tower-stone-${i + 1}`));
    this.show();
  }

  choice(): StageChoice | undefined {
    const { tower } = this, stone = tower.next;
    if (!stone) return undefined;
    return {
      title: `돌탑 (${tower.laid.length + 1}/${TOWER_STONES.length})`,
      hint: `${stoneText(stone)}${tower.laid.length ? ` · ${LEAN_TEXT[tower.lean]}` : ''}`,
      options: [false, true].flatMap(flipped => TOWER_PLACES.map(({ place, label }) => ({
        label: `${flipped ? '뒤집어서' : '그대로'} ${label}`, choose: (): StageChoiceResult => {
          const result = tower.lay(flipped, place);
          this.show();
          if (result === 'done') return { lines: TOWER_LINES.done, records: 'stone-tower' as const };
          return { lines: result === 'laid' ? [narrate('돌탑', `${withParticle(stone.name, '이/가')} 자리를 잡는다. ${LEAN_TEXT[tower.lean]}`)] : TOWER_LINES[result] };
        },
      }))),
    };
  }

  settle(): void {
    this.tower.settle();
    this.show();
  }

  /** 쌓은 돌은 탑으로, 남은 돌은 곁에 늘어놓는다 */
  private show(): void {
    const { laid } = this.tower;
    let lean = 0, height = 0;
    this.stones.forEach((art, i) => {
      const done = laid[i], width = widthOf(i);
      art.setScale(width / art.width);
      if (!done) {
        art.setPosition(TOWER_SPOT.x + 96 + (i % 3) * 62, TOWER_SPOT.y - 52 + Math.floor(i / 3) * 40).setAngle(0).setDepth(art.y);
        return;
      }
      lean += done.place * 7;
      art.setPosition(TOWER_SPOT.x + lean, TOWER_SPOT.y - height).setAngle(done.flipped ? 180 : 0).setDepth(TOWER_SPOT.y + i * 0.1);
      // 뒤집은 돌은 그림의 위아래가 바뀌므로 바닥을 맞춘다.
      if (done.flipped) art.y -= art.displayHeight;
      height += art.displayHeight * .71;
    });
  }

  destroy(): void { for (const stone of this.stones) stone.destroy(); }
}
