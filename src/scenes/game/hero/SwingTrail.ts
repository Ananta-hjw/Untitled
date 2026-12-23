import { ABSORB_LOOK, type AbsorbState } from '../../../combat/absorb.ts';
import { attackTrailStyle, weaponSlashPalette } from '../../../combat/attackFeel.ts';
import { attackBladeSweep, beamAlong, type Blade } from '../../../combat/blade.ts';
import type { AttackEffect } from '../../../combat/CombatEffects';
import { VERTICAL_SPEED_RATIO } from '../../../config.ts';
import type { HeroCombat, Spot } from './HeroCombat';

/** 칼질 하나에서 궤적을 그리는 데 쓰는 것 (HeroBlade의 SwingTrace) */
export interface TrailSource {
  readonly startedAt: number;
  readonly stage: number;
  readonly direction: Spot;
  readonly counter: boolean;
  readonly riposte?: boolean;
  readonly dash?: boolean;
  /** 이 칼질을 시작할 때 칼에 담겨 있던 힘 */
  readonly absorb?: AbsorbState;
  effect?: AttackEffect;
  sparksShown?: boolean;
  burstShown?: boolean;
}

/** 이번 프레임에 칼날이 움직인 구간 (칼질을 시작한 뒤 지난 시간) */
export interface TrailFrame {
  readonly previous: Blade;
  readonly current: Blade;
  readonly from: number;
  readonly to: number;
  readonly strikeAt: number;
  /** 자국이 사라지기 시작하는 때 */
  readonly end: number;
  /** 실제 사거리 배율(안개 흡수·대시 공격 등): 판정이 늘어날 때만 궤적 반지름도 함께 확장 */
  readonly reach?: number;
}

/** 반격 일섬의 자국은 앞으로 더 길게 뻗는다 */
const COUNTER_THRUST_REACH = 1.42;

/** 휘두르는 칼의 자국과 그 끝에서 튀는 불꽃·먼지. 판정에는 영향이 없다. */
export class SwingTrail {
  private readonly host: Pick<HeroCombat, 'player' | 'rig' | 'feedback' | 'resonating' | 'weaponRank'>;

  constructor(host: SwingTrail['host']) {
    this.host = host;
  }

  draw(trace: TrailSource, frame: TrailFrame, time: number): void {
    const { player, rig, feedback, resonating, weaponRank } = this.host;
    const sweep = attackBladeSweep(frame.previous, frame.current, frame.from, frame.to, frame.strikeAt, frame.end);
    if (!sweep || !rig) return;
    const up = rig.activeAttackFacing === 'up';
    // 위쪽 1·2타와 위로 뻗는 반격 일섬만 몸 뒤에 깔고, 나머지와 3타 회전 베기는 몸 앞에서 휘둘린다.
    const behind = up && !(trace.stage === 2 && !trace.counter);
    const origin = { x: player.x, y: player.y - 74 };
    trace.effect ??= feedback.effects.beginAttack(
      trace.stage, trace.startedAt + frame.strikeAt, trace.startedAt + frame.end,
      frame.strikeAt, player.y + (behind ? -4 : 6), trace.counter ? COUNTER_THRUST_REACH : 1,
      attackTrailStyle(trace.stage, trace.counter, resonating, trace.riposte, trace.dash), rig.equippedWeapon,
      { origin, direction: trace.direction, absorbTier: trace.absorb?.tier ?? 0, absorbColor: absorbColor(trace), resonating, weaponRank, reachScale: frame.reach ?? 1 },
    );
    // 표본은 end에서 멈추지만, 보이는 끝은 그 순간 화면에 그려진 칼과 만나야 한다.
    feedback.effects.drawAttack(trace.effect, sweep, time, frame.current, origin);
    if (trace.stage < 2) this.stepSparks(trace, origin, time);
    if (trace.stage === 2 || trace.counter) this.burst(trace, frame.current, origin, time);
  }

  /** 1·2타: 칼이 지나간 앞쪽의 불꽃과 내디딘 뒷발의 흙먼지 */
  private stepSparks(trace: TrailSource, origin: Spot, time: number): void {
    if (trace.sparksShown) return;
    trace.sparksShown = true;
    const { player, resonating, feedback: { impacts } } = this.host;
    const { direction: d } = trace;
    const palette = this.palette();
    const color = palette.glowWrap ? palette.spark
      : trace.dash ? 0x7ce6ff : trace.riposte ? 0x9ceeff : absorbColor(trace) ?? palette.spark;
    const count = trace.riposte || trace.dash ? 9
      : 6 + (trace.absorb?.tier ?? 0) + (palette.glowWrap ? (resonating ? 3 : 2) : 0);
    impacts.slashMistSparks(origin.x + d.x * 86, origin.y + d.y * VERTICAL_SPEED_RATIO * 62, d.x, d.y * VERTICAL_SPEED_RATIO, color, count, time);
    impacts.dust(player.x - d.x * 14, player.y, trace.stage === 1 ? 4 : 3, time, 28);
  }

  /** 3타의 회전 불꽃과 원형 흙먼지, 반격 일섬의 빛줄기 */
  private burst(trace: TrailSource, blade: Blade, origin: Spot, time: number): void {
    if (trace.burstShown) return;
    trace.burstShown = true;
    const { player, resonating, feedback: { impacts } } = this.host;
    const { direction: d } = trace;
    const palette = this.palette();
    const color = palette.glowWrap ? palette.spark
      : trace.counter ? 0x8ee4ff : absorbColor(trace) ?? (resonating ? palette.spark : 0xffbe6b);
    if (trace.counter) {
      const beam = beamAlong(blade, origin, d, VERTICAL_SPEED_RATIO);
      impacts.thrustCone(beam.tip.x, beam.tip.y, d.x, d.y * VERTICAL_SPEED_RATIO, color, time);
      impacts.dust(player.x - d.x * 22, player.y, 7, time, 48);
      return;
    }
    impacts.slashMistSparks(origin.x + d.x * 92, origin.y + d.y * VERTICAL_SPEED_RATIO * 52, d.x, d.y * VERTICAL_SPEED_RATIO, color, 10 + (trace.absorb?.tier ?? 0), time);
    impacts.slashMistSparks(origin.x - d.y * 74, origin.y + d.x * 36, -d.y, d.x * VERTICAL_SPEED_RATIO, color, 6, time);
    impacts.dust(player.x, player.y, 9, time, 62);
  }

  private palette(): ReturnType<typeof weaponSlashPalette> {
    return weaponSlashPalette(this.host.weaponRank, this.host.resonating);
  }
}

const absorbColor = ({ absorb }: TrailSource): number | undefined => absorb && ABSORB_LOOK[absorb.element].color;
