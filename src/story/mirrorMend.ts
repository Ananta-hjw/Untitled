import { say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 「휜 거울 펴기」 (15장 서브, docs/story-part3.md 제15장). 거울 뒤판의 다섯 자리를 나무망치로 두드려 편다.
 * 한 자리를 두드리면 그 자리와 양옆이 함께 움직인다: 들어간 곳은 펴지고, 펴진 곳은 도로 들어간다.
 * 움푹한 자리마다 빛 점이 하나씩 흩어지고, 다 펴지면 빛 점이 한곳에 모인다. Phaser를 쓰지 않는다.
 */
export const MIRROR_MEND_SPOT_ID = 'story-mirror-mend';
export const MIRROR_PLATES = ['왼쪽 끝', '왼쪽', '가운데', '오른쪽', '오른쪽 끝'] as const;
/** 처음에 움푹한 자리 */
export const MIRROR_DENTS: readonly boolean[] = [true, false, false, false, true];

export class MirrorMend {
  private plates = [...MIRROR_DENTS];
  taps = 0;

  get dents(): readonly boolean[] { return this.plates; }
  get left(): number { return this.plates.filter(Boolean).length; }
  get done(): boolean { return this.left === 0; }

  tap(plate: number): void {
    this.taps++;
    for (const i of [plate - 1, plate, plate + 1]) if (i in this.plates) this.plates[i] = !this.plates[i];
  }
  reset(): void { this.plates = [...MIRROR_DENTS]; this.taps = 0; }
  settle(): void { this.plates = this.plates.map(() => false); }
}

const jorn = (text: string): DialogueLine => say('jorn', '요른', text);
export const MIRROR_MEND_LINES = {
  hint: '요른: 끝을 두드리면 둘만 움직인다. 가운데는 셋이 움직이고',
  done: [
    scene('셋째 거울', '마지막 자리를 두드리자, 흩어져 있던 빛 점들이 스르르 모여 하나가 된다. 밭 한가운데가 환해진다.'),
    jorn('…됐다. 손이 맵구나.'),
    scene('해받이 마을', '볕이 든 이랑 위로 아지랑이가 오른다. 요른이 망치를 받아 허리춤에 꽂는다.'),
  ] satisfies DialogueLine[],
} as const;
