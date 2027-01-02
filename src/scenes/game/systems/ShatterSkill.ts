// 시온의 첫 기술 「파쇄 일격」을 장면에서 움직인다 (docs/story-chapter4.md 시온의 첫 기술).
// 규칙(모으는 시간, 내려치는 자리, 피해, 대기 시간)은 순수한 combat/shatter.ts에 있다.
// 이 시스템은 기술 칸 입력으로 모으기를 시작하고, 모으는 동안 주인공을 세워 두고 바닥에 모이는 고리를 그리며,
// 내려친 순간 그 자리의 적과 "파쇄 일격으로 쳐야 하는 자리"(Interactable.needs === 'shatter')를 장면에 넘긴다.
// 적에게 피해를 주는 일과 그 뒤처리는 장면(ShatterHost.strikeEnemy)이 한다.
import type Phaser from 'phaser';
import type { Character } from '../../../entities/Character';
import { HeroSprite } from '../../../entities/HeroSprite';
import { MINE_RESCUE, registerMineRescue } from '../../../combat/mineRescueArt';
import { attackFacingFor, attackVector, movementFacing, strikePoseStart, type Facing } from '../../../entities/heroFrames';
import type { Enemy } from '../../../combat/Enemy';
import type { ImpactEffects } from '../../../combat/ImpactEffects';
import { SHATTER, ShatterSwing, insideShatter, nearestBreakable, shatterCenter, shatterDamage, type Point } from '../../../combat/shatter.ts';
import type { Interactable } from '../../../world/interactables';

export interface ShatterHost {
  readonly player: Character;
  readonly impacts: ImpactEffects;
  /** 지금 칠 수 있는 적들 */
  enemies(): readonly Enemy[];
  /** 칼로 벨 수도 겨눌 수도 없는 적 (안개를 잣는 자의 본체 등) */
  untargetable?(enemy: Enemy): boolean;
  /** 지금 맵의 상호작용 자리 (그중 needs === 'shatter'인 자리를 깬다) */
  spots(): readonly Interactable[];
  /** 조이스틱·이동 키 입력 (모으기를 시작할 때 그쪽을 본다) */
  input(): Point;
  /** 피해: 주인공 최대 피해, 그 밖의 배율(공명·축복), 현재 흡수 단수 배율 */
  heroDamage(): { max: number; scale: number; absorbScale?: number };
  /** 적 하나를 내려쳤다: 피해·숫자·뒤처리는 장면이 한다 */
  strikeEnemy(enemy: Enemy, damage: number, dirX: number, dirY: number, quickCancel?: boolean): void;
  /** 파쇄 일격으로 쳐야 하는 자리를 깼다 (살펴보기 대사와 퀘스트 이벤트) */
  breakSpot(spot: Interactable): void;
  shake(ms: number, intensity: number): void;
  sound(): void;
}

export class ShatterSkill {
  private readonly swing = new ShatterSwing();
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly charge: Phaser.GameObjects.Image;
  private readonly burst: Phaser.GameObjects.Image;
  private lastStartedAt = -1;
  /** 모으기를 시작할 때 본 쪽과, 내려치는 자세를 틀었는지 (기존 공격 상태는 그에 맞춰 켠다) */
  private look: Facing = 'right';
  private posed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly host: ShatterHost) {
    registerMineRescue(scene);
    this.mark = scene.add.graphics().setName('shatter-mark');
    this.charge = scene.add.image(0, 0, MINE_RESCUE, 'grit').setName('shatter-charge').setVisible(false);
    this.burst = scene.add.image(0, 0, MINE_RESCUE, 'shatter-hit').setOrigin(.5, .83).setName('shatter-impact').setVisible(false);
  }

  /** 모으거나 내려치는 중: 주인공은 움직이지도, 다른 동작을 하지도 않는다 */
  get active(): boolean { return this.swing.active; }
  get startedAt(): number { return this.lastStartedAt; }

  /** 내려친 뒤 후딜 후반부에서 회피·막기로 매끄럽게 캔슬할 수 있는지 */
  canCancel(time: number): boolean { return this.swing.canCancel(time); }

  ready(time: number): boolean { return this.swing.ready(time); }

  cooldownLeft(time: number): number { return this.swing.cooldownLeft(time); }

  /** 기술 칸을 눌렀다: 쓸 수 있으면 모으기를 시작한다. quickCancel=true(정밀 패링 직후)면 차지 시간이 40% 단축된다. */
  start(time: number, quickCancel = false): boolean {
    const hero = this.host.player;
    if (!hero.alive || !(hero.sprite instanceof HeroSprite)) return false;
    const input = this.host.input();
    const look = Math.hypot(input.x, input.y) > 0.2
      ? movementFacing(input.x, input.y, hero.sprite.lookDirection, false)
      : hero.sprite.lookDirection;
    if (!this.swing.start(time, attackVector(look), quickCancel)) return false;
    this.lastStartedAt = time;
    this.look = look;
    this.posed = false;
    if (Math.abs(this.swing.dir.x) > 0.05) hero.face(this.swing.dir.x);
    hero.sprite.setAttackFacing(attackFacingFor(look));
    hero.endAttack();
    hero.setMotion(false);
    hero.sprite.setShatterPose(0);
    if (quickCancel) {
      hero.flash(0xffe680);
      this.host.impacts.resonanceRipple(hero.x, hero.y - 54, 0xffe488, 2, time, hero.y + 2);
    }
    this.host.impacts.dust(hero.x, hero.y, quickCancel ? 7 : 4, time, quickCancel ? 44 : 30);
    return true;
  }

  /** 맞거나 쓰러져 끊긴다 */
  cancel(): void {
    if (!this.swing.active) return;
    this.swing.cancel();
    if (this.posed) {
      this.posed = false;
      this.host.player.endAttack();
    }
    this.clearPose();
  }

  /** 매 프레임 (주인공을 움직이는 대신 부른다) */
  update(time: number): void {
    const hero = this.host.player;
    hero.setMotion(false);
    // 기존 공격 상태만 시작한다. 전용 시트의 충돌 자세는 파쇄 판정과 동시에 바꾼다.
    if (this.swing.charging && !this.posed && this.swing.elapsed(time) >= this.swing.activeChargeMs - strikePoseStart(2, this.look)) {
      this.posed = true;
      hero.playAttack(3);
    }
    const event = this.swing.step(time);
    if (event === 'strike') {
      if (hero.sprite instanceof HeroSprite) hero.sprite.setShatterPose(1);
      this.strike(time);
    } else if (!this.swing.charging && this.swing.elapsed(time) >= this.swing.activeChargeMs + 115) {
      if (hero.sprite instanceof HeroSprite) hero.sprite.setShatterPose(2);
    }
    if (event === 'end' || !this.swing.active) { this.clearPose(); return; }
    this.draw(time);
  }

  private strike(time: number): void {
    const hero = this.host.player;
    const dir = this.swing.dir;
    const center = shatterCenter(hero, dir);
    if (!this.posed) hero.playAttack(3);
    this.host.sound();
    this.showImpact(center);
    this.host.impacts.groundScar(center.x, center.y, Math.atan2(dir.y, dir.x), 'crater', time, 1.05);
    this.host.impacts.dust(center.x, center.y, 12, time, SHATTER.rx * .6);
    this.host.shake(150, 0.012);
    const { max, scale, absorbScale } = this.host.heroDamage();
    const cancelBonus = this.swing.isQuickCancel ? SHATTER.cancelDamageScale : 1;
    const damage = shatterDamage(max, scale * cancelBonus, absorbScale ?? 1);
    for (const enemy of this.host.enemies()) {
      const c = enemy.character;
      if (!c.alive || enemy.untouchable || this.host.untargetable?.(enemy) || !insideShatter(center, c.x, c.y)) continue;
      const len = Math.hypot(c.x - hero.x, c.y - hero.y) || 1;
      this.host.strikeEnemy(enemy, damage, (c.x - hero.x) / len, (c.y - hero.y) / len, this.swing.isQuickCancel);
    }
    // 깰 자리가 여럿이면 내려친 가운데에서 가장 가까운 것 하나만 깬다.
    const spot = nearestBreakable(center, this.host.spots().filter(s => s.needs === 'shatter'));
    if (spot) this.host.breakSpot(spot);
  }

  /** 모이는 고리: 내려칠 바닥 타원이 바깥에서 안으로 차오르고, 다 모이면 밝게 빛난다 */
  private draw(time: number): void {
    const hero = this.host.player;
    const center = shatterCenter(hero, this.swing.dir);
    const t = this.swing.progress(time);
    const g = this.mark.clear().setDepth(center.y - 2);
    this.charge.setVisible(this.swing.charging);
    if (!this.swing.charging) return;
    this.charge.setPosition(center.x, center.y - t * 19).setDepth(center.y + 1)
      .setScale(0.85 - .35 * t, .52 - .20 * t).setAlpha(.14 + .54 * t).setRotation(time * .002);
    g.lineStyle(4, 0xffe2a0, .35 + t * .45).strokeEllipse(center.x, center.y, SHATTER.rx * 2, SHATTER.ry * 2);
    g.fillStyle(0xffc860, .10 + t * .22).fillEllipse(center.x, center.y, SHATTER.rx * 2 * t, SHATTER.ry * 2 * t);
    if (t >= 1) g.lineStyle(6, 0xfff4d0, .9).strokeEllipse(center.x, center.y, SHATTER.rx * 2 + 12, SHATTER.ry * 2 + 8);
  }

  private showImpact({ x, y }: Point): void {
    const art = this.burst.setFrame('shatter-hit').setPosition(x, y).setDepth(y + 92).setAlpha(1).setVisible(true);
    art.setScale(SHATTER.rx * 1.9 / art.width);
    this.scene.tweens.killTweensOf(art);
    this.scene.tweens.add({
      targets: art, alpha: 0, duration: 320, ease: 'Quad.easeIn',
      onUpdate: () => {
        if (art.alpha < .79 && art.frame.name !== 'shatter-fade') {
          art.setFrame('shatter-fade').setScale(SHATTER.rx * 2.2 / art.width);
        }
      },
      onComplete: () => { art.setVisible(false); },
    });
  }

  private clearPose(): void {
    const { sprite } = this.host.player;
    if (sprite instanceof HeroSprite) sprite.setShatterPose();
    this.mark.clear();
    this.charge.setVisible(false);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.burst);
    this.burst.destroy();
    this.charge.destroy();
    this.mark.destroy();
  }
}
