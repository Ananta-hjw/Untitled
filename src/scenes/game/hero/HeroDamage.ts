import { ENEMY, HERO_HURT_FEEL, PLAYER, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { HeroCombat, Spot } from './HeroCombat';

/** 피해 창에 레벨을 쓰지 않는 것 (안개를 잣는 자) */
const NO_LEVEL = -1;
/** 정통으로 맞은 피해 가운데 패링·반격으로 되찾을 수 있게 남기는 비율 */
const RALLY_RATIO = 0.35;

export interface HeroDamageHost extends Pick<HeroCombat,
  'now' | 'player' | 'rig' | 'talking' | 'feedback' | 'attack' | 'guard' | 'hurt' | 'absorb' | 'style' | 'aim' | 'stats' | 'stopMoving' | 'refreshHud'> {
  /** 방어력·공명·축복·잿빛 반점까지 반영한 피해 */
  taken(raw: number): number;
  /** 하던 기술(파쇄 일격, 발도)이 끊긴다 */
  interruptSkills(): void;
  /** 받은 피해를 적어 둔다 (쓰러졌을 때의 창) */
  record(source: string, level: number, taken: number): void;
  died(): void;
}

/** 받는 피해 하나: 이름은 쓰러졌을 때의 창에 보인다 */
export interface Wound {
  readonly level: number;
  readonly damage: number;
  readonly source: string;
  /** 바닥 웅덩이처럼 조금씩 닳는 피해: 콤보·차지·약초 기운을 끊지 않는다 */
  readonly dot?: boolean;
}

export interface SlowEffect {
  readonly scale: number;
  readonly ms: number;
  readonly callout: string;
}

/** 정통으로 들어온 공격 하나 */
export interface Blow extends Wound {
  /** 밀려나는 쪽 (길이 1) */
  readonly dir: Spot;
  /** 밀려나는 세기 (적의 보통 밀치기 배율). 0이면 밀리지 않는다 */
  readonly push: number;
  /** 피해 숫자의 색 */
  readonly color: string;
  /** 크게 맞은 것으로 보인다 */
  readonly heavy: boolean;
  readonly slow?: SlowEffect;
  /** 피해 숫자 뒤, 맞은 연출 앞에 덧붙이는 것 */
  readonly afflict?: () => void;
}

/** 적의 공격이 남기는 피해의 이름표 */
export const woundFrom = (enemy: Enemy, scale: number, what?: string): Wound => ({
  level: enemy.kind === 'mist-weaver' ? NO_LEVEL : enemy.level,
  damage: enemy.stats.damage * scale,
  source: what ? `${enemy.stats.name}(${what})` : enemy.stats.name,
});

/** 주인공이 피해를 받는 일: 줄이고 적고, 하던 것을 끊고, 아파하는 연출을 하고, 쓰러졌으면 장면에 알린다. */
export class HeroDamage {
  /** 정통으로 맞은 뒤의 짧은 경직과 무적 깜박임이 끝나는 시각 (게임 시계) */
  hitstunUntil = 0;
  blinkUntil = 0;
  private readonly host: HeroDamageHost;

  constructor(host: HeroDamageHost) {
    this.host = host;
  }

  /** 지금 맞을 수 있는지 (쓰러졌거나 무적이거나 대화 중이면 맞지 않는다) */
  get open(): boolean {
    const { player, now, talking } = this.host;
    return !!player?.alive && now >= player.invulnerableUntil && !talking;
  }

  /** 맞은 뒤 잠깐 다시 맞지 않는다 */
  protect(): void {
    this.host.player.invulnerableUntil = this.host.now + PLAYER.invulnerableMs;
  }

  /** 정통으로 들어온 공격: 피해, 무적 시간, 밀려남, 둔화, 아파하는 연출, 쓰러짐까지 */
  land(blow: Blow): void {
    const { host } = this;
    const { player, feedback } = host;
    const { taken, died } = this.take(blow);
    feedback.damage(player.x, player.y - 190, taken, blow.color);
    this.protect();
    if (blow.push > 0) {
      player.knockback.set(blow.dir.x * ENEMY.knockback * blow.push, blow.dir.y * ENEMY.knockback * blow.push * VERTICAL_SPEED_RATIO);
    }
    if (blow.slow) this.slow(blow.slow);
    blow.afflict?.();
    this.recoil(taken, died, blow.dir, blow.heavy);
    host.refreshHud();
    if (died) host.died();
  }

  slow(slow: SlowEffect): void {
    if (this.host.hurt.slow(this.host.now, slow.scale, slow.ms)) this.host.feedback.hud.showCallout(slow.callout);
  }

  /** 피해만 받는다(연출 없이): 방어력과 공명을 반영하고(최소 1), 받은 피해를 적는다. */
  take({ level, damage, source, dot = false }: Wound): { taken: number; died: boolean } {
    const { host } = this;
    const { player, feedback, hurt } = host;
    if (!dot) this.breakOff(damage);
    const taken = host.taken(damage);
    const died = player.hurt(taken, dot ? 0xb87ae6 : 0xff5a4a);
    // 받은 피해의 일부를 내상(회복 가능 체력)으로 남겨 패링·반격으로 되찾게 한다.
    if (!dot && !died) hurt.rallyFromHit(host.now, taken, player.hp, player.maxHp, RALLY_RATIO);
    host.record(source, level, taken);
    // 약초 기운은 직접 맞으면 사라진다. 남은 체력이 기본 최대보다 많으면 기본 최대로 맞춘다.
    if (!dot && hurt.loseHerb()) {
      player.setMaxHp(host.stats.maxHp, false);
      if (!died) feedback.hud.showCallout('약초 기운이 사라졌다');
    }
    return { taken, died };
  }

  /** 되살아나거나 쓰러질 때: 경직과 깜박임을 거둔다 */
  clear(): void {
    this.hitstunUntil = 0;
    this.blinkUntil = 0;
  }

  /** 정통으로 맞으면 되찾을 수 있던 내상, 칼에 담은 힘, 패링 체인, 차지, 콤보가 모두 끊긴다. */
  private breakOff(damage: number): void {
    const { host } = this;
    const { player, feedback } = host;
    host.hurt.hit();
    if (host.absorb.lose()) feedback.popup(player.x, player.y - 230, '기운이 흩어졌다', '#c8c8c8');
    host.guard.hurt();
    host.interruptSkills();
    host.stopMoving();
    if (!player.isAttacking) host.attack.clearStage();
    host.rig?.setGuarding(false);
    host.aim.forget();
    host.style.hurt(damage >= player.maxHp * HERO_HURT_FEEL.heavyDamageRatio);
  }

  /**
   * 맞은 연출: 몸이 젖혀지고 짧게 굳으며, 붉은 섬광·먼지·화면 가장자리·흔들림·역줌·타격 정지·소리가 함께 난다.
   * 피해가 크거나(최대 체력의 15% 이상) 강한 공격(heavy)이면 더 세게.
   */
  private recoil(taken: number, died: boolean, dir: Spot, forceHeavy: boolean): void {
    const { player, rig, now, attack, feedback } = this.host;
    const { impacts } = feedback;
    const length = Math.hypot(dir.x, dir.y);
    const nx = length > 1e-4 ? dir.x / length : -player.facing;
    const ny = length > 1e-4 ? dir.y / length : 0;
    const heavy = forceHeavy || taken >= Math.max(1, player.maxHp * HERO_HURT_FEEL.heavyDamageRatio);

    feedback.audio.playHeroHurt(heavy);
    if (!died) {
      this.blinkUntil = now + PLAYER.invulnerableMs;
      this.hitstunUntil = now + (heavy ? HERO_HURT_FEEL.heavyHitstunMs : HERO_HURT_FEEL.hitstunMs);
      attack.lunge = undefined;
      player.endAttack();
      rig?.triggerHurtRecoil(nx, heavy);
    }
    impacts.heroHurtBurst(player.x, player.y - 72, nx, ny, now, heavy, player.y + 2);
    impacts.dust(player.x, player.y, heavy ? 8 : 5, now, heavy ? 46 : 28);
    impacts.hurtVignette(
      heavy ? HERO_HURT_FEEL.heavyVignetteAlpha : HERO_HURT_FEEL.vignetteAlpha,
      heavy ? HERO_HURT_FEEL.heavyVignetteMs : HERO_HURT_FEEL.vignetteMs,
    );
    feedback.shakeFor(heavy ? 'hurtHeavy' : 'hurt');
    feedback.feel.hurtZoom(heavy ? HERO_HURT_FEEL.heavyZoomOutPeak : HERO_HURT_FEEL.zoomOutPeak);
    feedback.hitStop(heavy ? 'hurtHeavy' : 'hurt');
  }
}
