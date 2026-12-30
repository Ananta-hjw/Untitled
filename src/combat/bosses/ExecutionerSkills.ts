import { BLOCK } from '../../config.ts';
import type { BossStrike } from '../bossMoves';
import { BOSS, fanDirections, insideEllipse, shouldVeil, wantsVolley } from '../bossPattern.ts';
import { CAST_GRIP, type SkillGrip, type SkillTurn, type Vec } from './BossSkills.ts';
import { SkillCaster } from './SkillCaster.ts';

/** 부식의 집행자가 2페이즈에 쓰는 기술: 부식 산탄과 부식의 장막 */
export interface ExecutionerCast { skill: 'volley' | 'veil'; step: 'windup'; at: number }

const CAST_POSE_MS = 140;
/** 돌진 묶음이 끝난 자리에서 산탄으로 이을 만큼 떨어진 거리 */
const CHARGE_VOLLEY_RANGE = 180;
/** 산탄은 보통 공격처럼 받아쳐 끊을 수 있다 */
const VOLLEY_GRIP: SkillGrip = { ...CAST_GRIP, parryable: true };
/** 장막은 끊을 수 없지만 맞으면 몸이 움찔한다 */
const VEIL_GRIP: SkillGrip = { ...CAST_GRIP, steady: false, flinches: true };

/** 코앞에서 치는 2단 엇박자 오른팔 후려치기: 횡쓸기 → 반 박자 늦은 찍기 */
const CLEAVE: { range: number; cooldownMs: number; strikes: readonly BossStrike[] } = {
  range: 175,
  cooldownMs: 4600,
  strikes: [
    { windupMs: 600, strikeMs: 170, lunge: 85, reach: 90, radiusX: 122, radiusY: 74, shape: 'front', pose: 'claw', damageScale: 0.95 },
    { windupMs: 760, strikeMs: 185, lunge: 115, reach: 95, radiusX: 136, radiusY: 82, shape: 'front', pose: 'leap', damageScale: 1.18, arcHeight: 44 },
  ],
};

/** 부식의 집행자 (1장, 규칙은 bossPattern.ts). 연쇄 돌진과 포효는 보통 공격과 상태로 Enemy가 맡는다 */
export class ExecutionerSkills extends SkillCaster<ExecutionerCast> {
  /** 산탄의 쉼은 쏘는 순간부터 잰다. 장막은 한 번뿐이라 쉼이 없다 */
  protected readonly restMs = 0;
  private veilUsed = false;
  private cleaveReadyAt = 0;
  private fan: Vec[] = [];

  start(): void {}

  override get grip(): SkillGrip {
    return this.cast?.skill === 'volley' ? VOLLEY_GRIP : VEIL_GRIP;
  }

  override due(): boolean {
    return false;
  }

  choose({ time, opponent }: SkillTurn): boolean {
    const { phase, character: c } = this.body;
    const { dx, dy } = this.toward(opponent);
    if (shouldVeil(phase, c.hp, c.maxHp, this.veilUsed)) this.startVeil(time);
    else if (wantsVolley(phase, Math.hypot(dx, dy), time, this.readyAt)) this.startVolley(time, dx, dy);
    else return false;
    return true;
  }

  closeString(time: number, distance: number): readonly BossStrike[] | undefined {
    if (distance > CLEAVE.range || time < this.cleaveReadyAt) return undefined;
    this.cleaveReadyAt = time + CLEAVE.cooldownMs;
    return CLEAVE.strikes;
  }

  /** 2페이즈: 돌진 묶음이 멀찍이서 끝나면 바로 산탄으로 잇는다 */
  afterCharge({ time, opponent }: SkillTurn): boolean {
    const { dx, dy } = this.toward(opponent);
    if (this.body.phase !== 2 || Math.hypot(dx, dy) < CHARGE_VOLLEY_RANGE || time < this.readyAt) return false;
    this.startVolley(time, dx, dy);
    return true;
  }

  /** 겨눔선과 장막은 몸이 지운다 (어느 보스나 같다) */
  protected override dropped(): void {
    this.body.sprite?.setPosition?.(0, 0);
    this.body.sprite?.setScale?.(1);
  }

  protected run(cast: ExecutionerCast, turn: SkillTurn): void {
    if (cast.skill === 'volley') this.volley(cast, turn);
    else this.veil(cast, turn);
  }

  private startVolley(time: number, dx: number, dy: number): void {
    const { character: c, sprite } = this.body;
    this.open({ skill: 'volley', step: 'windup', at: time });
    this.aimAt(dx, dy);
    this.showFan(time, time + BOSS.shot.windupMs);
    c.setMotion(false, dx);
    sprite?.setMovement(dx, dy);
    sprite?.showSpecial('volley-windup');
  }

  private startVeil(time: number): void {
    const { character: c, hazards, sprite } = this.body;
    this.veilUsed = true;
    this.open({ skill: 'veil', step: 'windup', at: time });
    hazards?.startVeil(c.x, c.y, time);
    c.setMotion(false);
    sprite?.showSpecial('veil-windup');
  }

  /** 부식 산탄: 웅크렸다가 겨눈 쪽으로 부채꼴로 쏜다. 예고 앞쪽 동안만 겨눔을 돌린다 */
  private volley(cast: ExecutionerCast, turn: SkillTurn): void {
    const { time, dt, opponent } = turn;
    const { character: c, aim, hazards, sprite, stats } = this.body;
    const { windupMs, cooldownMs, recoverMs } = BOSS.shot;
    const end = cast.at + windupMs;
    if (time - cast.at <= windupMs * 0.7 && dt > 0 && opponent.alive) {
      this.trackAim(turn);
      this.showFan(time, end);
    }
    const left = end - time;
    if (left <= BLOCK.bossGlintLeadMs) {
      const dist = Math.hypot(opponent.x - c.x, opponent.y - c.y);
      const flightMs = Math.max(0, dist - 36) / BOSS.shot.speed * 1000;
      this.glintOnce(turn, c.x + aim.x * 36, c.y - Math.round(stats.height * 0.56), 'parry', Math.max(0, left) + flightMs);
    }
    c.setMotion(false, aim.x);
    if (time < end) return;
    sprite?.showSpecial('volley-cast', 'volley-recover', CAST_POSE_MS);
    hazards?.fire(c.x, c.y, this.fan);
    this.readyAt = time + cooldownMs;
    this.finish(time, recoverMs);
  }

  /** 부식의 장막: 자리를 굳히고 몸을 떨다가 터뜨린다. 바닥 공격이라 회피나 범위 밖으로 빠져서만 피한다 */
  private veil(cast: ExecutionerCast, turn: SkillTurn): void {
    const { time, opponent } = turn;
    const { character: c, hazards, sprite, stats } = this.body;
    const { telegraphMs, recoverMs, rx, ry } = BOSS.veil;
    const { dx, dy, dirX, dirY } = this.toward(opponent);
    const end = cast.at + telegraphMs;
    c.knockback.set(0, 0);
    c.setMotion(false, dx);
    c.sprite.setPosition(Math.sin(time / 30) * 3, 0);
    if (end - time <= BLOCK.unblockableGlintLeadMs) {
      this.glintOnce(turn, c.x, c.y - Math.round(stats.height * 0.65), 'dodge', BLOCK.unblockableGlintLeadMs);
    }
    if (time < end) return;
    c.sprite.setPosition(0, 0);
    sprite?.showSpecial('veil-cast', 'veil-recover', CAST_POSE_MS);
    hazards?.burstVeil(time);
    turn.signal('veil', insideEllipse(dx, dy, rx, ry), dirX, dirY);
    if (this.cast === cast) this.finish(time, recoverMs);
  }

  private showFan(time: number, until: number): void {
    const { character: c, aim, hazards } = this.body;
    this.fan = fanDirections(aim.x, aim.y, BOSS.shot.count, BOSS.shot.spreadDeg);
    hazards?.showAim(c.x, c.y, this.fan, time, until);
  }
}
