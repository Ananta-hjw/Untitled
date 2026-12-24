import type { EnemyKey } from './monsterTypes.ts';

/**
 * 탁본 지키기 (7장 메인 2 「세 개의 석판」 단계 4): 베르넬이 셋째 석판의 탁본을 뜨는 동안 깨어난 석상과 박쥐가 몰려온다.
 * 적이 베르넬 곁에 닿아 있으면 그동안만 손이 멈춘다(진행이 줄지는 않고, 실패도 없다. 시온이 쓰러지면 처음부터 다시 한다).
 * 무리는 탁본이 나아간 만큼 나온다. 이 모듈은 Phaser를 쓰지 않아 tools/north-ruins.test.mjs가 직접 불러 검사한다.
 */
export const RUBBING = {
  /** 방해받지 않을 때 다 뜨는 데 걸리는 시간 */
  durationMs: 26000,
  /** 이 안에 살아 있는 적이 있으면 손을 멈춘다 */
  disturbRadius: 150,
  /** 주인공이 이보다 가까우면 적은 베르넬 대신 주인공을 노린다 */
  tauntRadius: 230,
} as const;

export interface RubbingFoe { readonly key: EnemyKey; readonly x: number; readonly y: number }
export interface RubbingWave { readonly from: number; readonly foes: readonly RubbingFoe[] }

/** 탁본이 from(0~1)만큼 나아가면 나오는 무리 (동쪽 회랑 안의 자리) */
export const RUBBING_WAVES: readonly RubbingWave[] = [
  { from: 0, foes: [{ key: 'moss-statue', x: 2430, y: 1230 }, { key: 'moss-statue', x: 3120, y: 1330 }] },
  { from: 0.34, foes: [{ key: 'frost-bat', x: 2520, y: 1420 }, { key: 'frost-bat', x: 3080, y: 1160 }, { key: 'moss-statue', x: 2760, y: 1430 }] },
  { from: 0.68, foes: [{ key: 'moss-statue', x: 2430, y: 1130 }, { key: 'moss-statue', x: 3120, y: 1180 }, { key: 'frost-bat', x: 2740, y: 1400 }] },
];

interface Spot { readonly x: number; readonly y: number }

export class RubbingRun {
  progress = 0;
  paused = false;
  private nextWave = 0;
  private readonly at: Spot;

  constructor(at: Spot) {
    this.at = at;
  }

  get done(): boolean { return this.progress >= 1; }

  /** 이번 틱에 나올 무리들. `foes`는 살아 있는 적의 자리. */
  step(stepMs: number, foes: Iterable<Spot>): readonly RubbingFoe[] {
    this.paused = false;
    for (const foe of foes) {
      if (Math.hypot(foe.x - this.at.x, foe.y - this.at.y) <= RUBBING.disturbRadius) { this.paused = true; break; }
    }
    if (!this.paused) this.progress = Math.min(1, this.progress + stepMs / RUBBING.durationMs);
    const due: RubbingFoe[] = [];
    while (!this.done && this.nextWave < RUBBING_WAVES.length && RUBBING_WAVES[this.nextWave]!.from <= this.progress) {
      due.push(...RUBBING_WAVES[this.nextWave]!.foes);
      this.nextWave += 1;
    }
    return due;
  }
}
