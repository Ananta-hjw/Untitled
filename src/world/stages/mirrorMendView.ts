// 15장 서브 「휜 거울 펴기」의 화면 (규칙은 story/mirrorMend.ts): 휜 셋째 거울, 밭에 흩어진 빛 점, 두드릴 자리 고르기.
import type Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../../config';
import { scene as narrate } from '../../story/chapterSixParts';
import { MIRROR_MEND_LINES, MIRROR_PLATES, MirrorMend } from '../../story/mirrorMend';
import { PuzzleHint } from '../../story/puzzleHint';
import { FIELD_MIRRORS, SUN_POOLS } from '../sunlitVillage';
import { CURFEW_LIGHTS } from '../grabenDetailArt';
import type { StageChoice } from './MapStage';

export const BENT_MIRROR_ART = 'sunlit-bent-mirror';
const THIRD = 2, WIDTH = 92;
/** 움푹한 자리마다 하나씩 흩어진 빛 점 */
const SCATTER = [{ x: -210, y: -70 }, { x: -120, y: 80 }, { x: 10, y: -110 }, { x: 130, y: 70 }, { x: 220, y: -50 }] as const;

export class MirrorMendView {
  readonly mend = new MirrorMend();
  private readonly nudge = new PuzzleHint();
  private readonly mirror: Phaser.GameObjects.Image;
  private readonly dots: readonly Phaser.GameObjects.Image[];

  constructor(scene: Phaser.Scene) {
    const { x, y } = FIELD_MIRRORS[THIRD]!, pool = SUN_POOLS[THIRD]!;
    this.mirror = scene.add.image(x, y, BENT_MIRROR_ART).setOrigin(0.5, 1).setDepth(y).setName('bent-mirror');
    this.mirror.setScale(WIDTH / this.mirror.width);
    this.dots = SCATTER.map(at => scene.add.image(pool.x + at.x, pool.y + at.y, CURFEW_LIGHTS, 1).setDisplaySize(120, 66).setAlpha(0.6)
      .setBlendMode('ADD').setTint(0xfff0b0).setDepth(DEPTH_LIGHTING + 1).setName('scattered-light'));
  }

  /** bent: 아직 휘어 있다, fallen: 큰 놈이 후려쳐 쓰러져 있다, daylight: 볕이 드는 낮이다 */
  show(bent: boolean, fallen: boolean, daylight: boolean): void {
    this.mirror.setVisible(bent).setAngle(fallen ? 76 : 0);
    this.dots.forEach((dot, i) => dot.setVisible(bent && daylight && this.mend.dents[i]!));
  }

  choice(): StageChoice {
    const { mend } = this;
    const state = MIRROR_PLATES.map((name, i) => `${name} ${mend.dents[i] ? '움푹' : '반듯'}`).join(' · ');
    return {
      title: `나무망치로 어디를 두드릴까? (움푹한 자리 ${mend.left})`, hint: state,
      options: [
        ...MIRROR_PLATES.map((name, i) => ({ label: `${name}${mend.dents[i] ? ' (움푹)' : ''}`, choose: () => {
          mend.tap(i);
          this.show(true, false, true);
          if (mend.done) return { lines: MIRROR_MEND_LINES.done, records: 'mirror-mend' as const };
          if (mend.taps % 5 === 0) this.nudge.miss();
          const lines = [narrate('셋째 거울', `통. ${name}${i === 0 || i === MIRROR_PLATES.length - 1 ? '과 그 옆이' : '과 양옆이'} 함께 움직인다. 밭에 흩어진 빛이 ${mend.left}개다.`)];
          return { lines: this.nudge.due(0) || mend.taps === 4 ? [...lines, { speaker: '요른', portrait: 'jorn' as const, text: MIRROR_MEND_LINES.hint.replace('요른: ', '') }] : lines };
        } })),
        { label: '처음부터 다시', choose: () => { mend.reset(); this.show(true, false, true); return { lines: [narrate('셋째 거울', '처음 휜 모양으로 되돌려 놓았다.')] }; } },
      ],
    };
  }

  destroy(): void { for (const part of [this.mirror, ...this.dots]) part.destroy(); }
}
