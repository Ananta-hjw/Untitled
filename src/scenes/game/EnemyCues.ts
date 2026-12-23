import { VERTICAL_SPEED_RATIO } from '../../config.ts';
import type { StrikePose, BossStrikeTheme } from '../../combat/bossMoves';
import type { Enemy } from '../../combat/Enemy';
import type { GlintKind } from '../../combat/ImpactEffects';
import { isCharger } from '../../combat/monsterTypes.ts';
import type { CombatFeedback } from './CombatFeedback';

export interface EnemyCuesHost {
  readonly now: number;
  readonly feedback: CombatFeedback;
  /** 주인공이 쓰러졌거나 대화 중이거나 대본 연출이 도는 동안에는 보이지 않는다 */
  readonly hidden: boolean;
  /** 수확제 연출 동안: 치는 몸짓은 숨기고 안광은 남긴다 */
  readonly festival: boolean;
}

type PoseCue = (enemy: Enemy, now: number, feedback: CombatFeedback) => void;

const DEFAULT_THEME_COLOR = 0xdff4ff;
const THEME_COLORS: Partial<Record<BossStrikeTheme, number>> = { water: 0x8be2ff, mud: 0xb59c6b, corrosion: 0xc77dff };

/** 키에 비례한 가슴 높이 */
const chest = (enemy: Enemy, ratio: number): number => enemy.character.y - Math.round((enemy.stats.height || 96) * ratio);

/** 발밑 먼지와 바람 소리만 나는 자세 */
const dustCue = (count: number, spread: number, heavy: boolean, shake?: [number, number]): PoseCue => (enemy, now, feedback) => {
  feedback.impacts.dust(enemy.character.x, enemy.character.y, count, now, spread);
  if (shake) feedback.shake(...shake);
  feedback.audio.playEnemySwing(heavy);
};

/** 보스 연계(combat/bossMoves.ts)의 자세마다 치는 순간의 연출. 여기 없는 자세는 보통 치기(plainSwing)로 보인다. */
const POSE_CUES: Partial<Record<StrikePose, PoseCue>> = {
  sweep: dustCue(12, 140, true, [110, 0.004]),
  leap: dustCue(10, 120, true),
  backstep: dustCue(6, 85, false),
  whip: (_enemy, _now, feedback) => feedback.audio.playEnemySwing(true),
  rush: (enemy, now, feedback) => {
    const c = enemy.character, aim = enemy.aimVector, theme = enemy.strikeTheme;
    // 물줄기 돌진은 제 그림이 있어 빛줄기를 따로 그리지 않는다.
    if (theme !== 'water') {
      feedback.impacts.thrustCone(c.x + aim.x * 90, chest(enemy, 0.4), aim.x, aim.y * VERTICAL_SPEED_RATIO, (theme && THEME_COLORS[theme]) ?? DEFAULT_THEME_COLOR, now);
    }
    dustCue(8, 110, true, [90, 0.0035])(enemy, now, feedback);
  },
};

const houndBreath: PoseCue = (enemy, now, feedback) => {
  const c = enemy.character, aim = enemy.aimVector;
  feedback.impacts.dust(c.x + aim.x * 86, c.y + aim.y * 86, 8, now, 95);
  feedback.audio.playEnemySwing(false);
};

/** 보통 치기: 앞쪽으로 날 선 빛줄기. 돌진은 몸이 빛줄기를 지나쳐 가므로 더 앞에 띄운다. */
const plainSwing: PoseCue = (enemy, now, feedback) => {
  const c = enemy.character, aim = enemy.aimVector, { impacts } = feedback;
  const lead = enemy.boss ? 150 : isCharger(enemy.kind) ? 120 : 46;
  const x = c.x + aim.x * lead, y = chest(enemy, 0.45) + aim.y * lead * 0.4;
  const dirY = aim.y * VERTICAL_SPEED_RATIO;
  if (enemy.boss) {
    // 보스 돌진: 보랏빛 충격파와 섬광, 발밑 흙먼지, 묵직한 화면 떨림
    impacts.thrustCone(x, y, aim.x, dirY, 0xc77dff, now);
    impacts.thrustCone(c.x + aim.x * 70, y, aim.x, dirY, 0xffd2a6, now);
    impacts.dust(c.x, c.y, 10, now, 95);
    feedback.shake(120, 0.0055);
  } else {
    impacts.thrustCone(x, y, aim.x, dirY, enemy.elite ? 0xffb6a0 : 0xfff2ea, now);
  }
  feedback.audio.playEnemySwing(enemy.elite);
};

/** 적의 몸짓을 보이고 들려주는 일: 예고 안광, 치는 순간, 보스의 착지와 2페이즈. 판정은 바꾸지 않는다. */
export class EnemyCues {
  private readonly host: EnemyCuesHost;

  constructor(host: EnemyCuesHost) {
    this.host = host;
  }

  /** 공격이 닿기 직전의 안광과 짧은 경고음 */
  glint(x: number, y: number, kind: GlintKind, leadMs?: number): void {
    const { hidden, now, feedback } = this.host;
    if (hidden) return;
    feedback.impacts.glint(x, y, now, kind, leadMs);
    feedback.audio.playGlint(kind);
  }

  /** 치는 순간 (combat/strikeFeel.ts) */
  swing(enemy: Enemy): void {
    const { hidden, festival, now, feedback } = this.host;
    if (hidden || festival) return;
    const pose = enemy.strikePose;
    const cue = enemy.houndBreath ? houndBreath : (pose && POSE_CUES[pose]) ?? plainSwing;
    cue(enemy, now, feedback);
  }

  /** 도약 덮치기의 착지와 연쇄 돌진의 급제동 */
  bossImpact(enemy: Enemy, cue: 'leap-land' | 'skid'): void {
    const { hidden, festival, now, feedback } = this.host;
    if (hidden || festival) return;
    const c = enemy.character, aim = enemy.aimVector;
    if (cue === 'skid') {
      feedback.impacts.dust(c.x, c.y, 9, now, 105);
      return;
    }
    feedback.impacts.dust(c.x + aim.x * 45, c.y + aim.y * 22, 14, now, 155);
    feedback.shake(135, 0.0055);
    if (enemy.strikeTheme === 'frost') feedback.audio.playFrostCrack();
    else feedback.audio.playEnemySwing(true);
  }

  /** 중간 보스가 체력 절반 아래로 떨어져 2페이즈로 들어선다 */
  midBossPhaseTwo(enemy: Enemy): void {
    const { now, feedback } = this.host;
    const c = enemy.character;
    feedback.audio.playRoar();
    feedback.impacts.impactFrame(0xffd27a, 66);
    feedback.zoom(1.12, 85, 560);
    feedback.shake(240, 0.0075);
    feedback.impacts.dust(c.x, c.y, 14, now, 130);
    feedback.impacts.impact(c.x, c.y - enemy.stats.height * 0.45, 0, -1, 'finisher', now, c.y);
    feedback.hud.showCallout(`${enemy.stats.name}의 기세가 거세진다!`);
  }
}
