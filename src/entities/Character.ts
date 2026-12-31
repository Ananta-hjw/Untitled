import Phaser from 'phaser';
import { HERO_HURT_FEEL } from '../config';
import { levelBadge } from '../ui/levelBadge';
import { sceneTurns } from '../ui/sceneTurns';
import { HeroSprite } from './HeroSprite';
import { FADE_FRAME_MS, MonsterSprite } from '../combat/MonsterSprite';
import type { MonsterKind } from '../combat/monsterTypes';

export interface CharacterOptions {
  /** 텍스처/애니메이션 키 접두어. `${key}-idle`, `${key}-walk` 애니메이션이 있어야 한다. */
  key: string;
  name?: string;
  level?: number;
  /** 머리 위 이름표 높이(발 기준) */
  labelOffset?: number;
  shadowWidth?: number;
  maxHp?: number;
  /** 맞았을 때 머리 위에 체력 막대를 보여줄지 */
  showHpBar?: boolean;
  /** 정예처럼 체력이 가득 차 있어도 머리 위 체력·노란 게이지를 항상 보여줄지 */
  alwaysShowHpBar?: boolean;
  /** 그림을 화면에 그릴 때의 배율 */
  scale?: number;
  /** 스프라이트 대신 주인공 프레임 시트를 쓴다. 애니메이션 이름은 같은 규칙(`${key}-idle` 등)을 따른다. */
  hero?: boolean;
  monster?: MonsterKind;
  /** 종류와 다른 그림 (중간 보스) */
  /** 이름 없이 머리 위에 작게 "Lv. N"만 보여 준다 (몬스터). 문자열이면 그대로 쓴다(예: '???') */
  levelTag?: number | string;
}

const HP_BAR_WIDTH = 70;
const FONT = 'system-ui, "Noto Sans KR", sans-serif';
let nextCharacterTurnId = 0;

/**
 * 필드 위에 서 있는 모든 것(플레이어, NPC, 몬스터)의 공통 틀.
 *
 * 위치(x, y)는 "발"의 위치다. 깊이를 y로 맞추기 때문에
 * 화면 아래쪽에 있는 캐릭터가 자연스럽게 앞에 그려진다.
 *
 * 몸은 프레임 스프라이트(NPC, 몬스터)이거나 주인공 프레임 시트(주인공)다.
 * 어느 쪽이든 `${key}-idle`, `${key}-walk` 같은 이름으로 동작을 재생한다.
 */
export class Character extends Phaser.GameObjects.Container {
  /** 캐릭터의 몸. 프레임 스프라이트이거나 주인공 프레임 시트다. */
  readonly sprite: Phaser.GameObjects.Sprite | HeroSprite | MonsterSprite;
  maxHp: number;
  hp: number;
  alive = true;
  /** 1 = 오른쪽, -1 = 왼쪽 */
  facing: 1 | -1 = 1;
  /** 맞아서 밀려나는 속도(px/초). 씬이 매 프레임 적용하고 줄여 나간다. */
  readonly knockback = new Phaser.Math.Vector2();
  invulnerableUntil = 0;
  /** 피해로 이 아래로는 떨어지지 않는다 (0이면 쓰러질 수 있다). 4장 오해의 결투에서 둘 다 체력 20%에서 멈춘다. */
  hpFloor = 0;

  private readonly key: string;
  private readonly baseScale: number;
  private readonly shadow: Phaser.GameObjects.Image;
  private hpGhostRatio = 1;
  private hpGhostTween?: Phaser.Tweens.Tween;
  private recentDamage = 0;
  private damageFadeTimer?: Phaser.Time.TimerEvent;
  private readonly hpBar?: Phaser.GameObjects.Graphics;
  /** 체력 막대 옆의 '-N'. 처음 맞았을 때 만든다 */
  private hpDamageText?: Phaser.GameObjects.Text;
  private damageShown = false;
  private alwaysShowHpBar: boolean;
  private staggerBar?: { current: number; max: number; stunned: boolean; stunRatio: number };
  private concealed = false;
  /** 몬스터 머리 위 'Lv. N'. 죽으면 몸과 함께 사라진다. */
  private readonly levelTagText?: Phaser.GameObjects.Image;
  private readonly hpBarY: number;
  private readonly nameText?: Phaser.GameObjects.Text;
  private levelText?: Phaser.GameObjects.Text;
  private moving = false;
  private attacking = false;
  private dodging = false;
  private blinking = false;
  private flashTimer?: Phaser.Time.TimerEvent;
  private readonly damageTurnKey = `char-dmg-${++nextCharacterTurnId}`;

  constructor(scene: Phaser.Scene, x: number, y: number, options: CharacterOptions) {
    super(scene, x, y);
    this.key = options.key;
    this.baseScale = options.scale ?? 1;
    this.maxHp = options.maxHp ?? 1;
    this.hp = this.maxHp;

    this.shadow = scene.add.image(0, 0, 'shadow').setAlpha(0.45);
    this.shadow.setDisplaySize(options.shadowWidth ?? 90, (options.shadowWidth ?? 90) * 0.3);
    this.add(this.shadow);

    if (options.monster) {
      this.sprite = new MonsterSprite(scene, options.monster).setScale(this.baseScale);
      this.sprite.attachWeaverShadow(this.shadow);
    } else if (options.hero) {
      this.sprite = new HeroSprite(scene).setScale(this.baseScale);
    } else {
      const first = scene.anims.get(`${options.key}-idle`)!.frames[0]!;
      this.sprite = scene.add
        .sprite(0, 0, first.textureKey, first.textureFrame)
        .setOrigin(0.5, 1)
        .setScale(this.baseScale);
    }
    this.sprite.play(`${options.key}-idle`);
    this.sprite.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (this.attacking) this.endAttack();
    });
    this.add(this.sprite);

    const top = -(options.labelOffset ?? this.sprite.displayHeight + 8);
    this.hpBarY = top;

    if (options.name) {
      this.nameText = scene.add
        .text(0, top - 20, options.name, {
          fontFamily: 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#f5ead2',
          stroke: '#1a1008',
          strokeThickness: 5,
          resolution: 2,
        })
        .setOrigin(0.5, 1);
      this.add(this.nameText);

      if (options.level !== undefined) {
        this.levelText = scene.add
          .text(0, top, `Lv. ${options.level}`, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '17px',
            fontStyle: 'bold',
            color: '#f0b445',
            stroke: '#1a1008',
            strokeThickness: 4,
            resolution: 2,
          })
          .setOrigin(0.5, 1);
        this.add(this.levelText);
      }
    }

    if (options.levelTag !== undefined && !options.name) {
      this.levelTagText = levelBadge(scene, 0, top - 8, options.levelTag);
      this.add(this.levelTagText);
    }

    this.alwaysShowHpBar = !!options.alwaysShowHpBar;
    if (options.showHpBar) {
      this.hpBar = scene.add.graphics().setVisible(false);
      this.add(this.hpBar);
      if (this.alwaysShowHpBar) this.drawHpBar();
    }

    scene.add.existing(this);
    this.setDepth(y);
  }

  /** 머리 위 레벨 표시를 바꾼다. */
  setLevel(level: number): void {
    this.levelText?.setText(`Lv. ${level}`);
  }

  /** 최대 체력을 바꾼다. heal이면 체력을 가득 채운다. */
  setMaxHp(maxHp: number, heal: boolean): void {
    this.maxHp = maxHp;
    this.hp = heal ? maxHp : Math.min(this.hp, maxHp);
    this.drawHpBar();
  }

  get isAttacking(): boolean {
    return this.attacking;
  }

  face(direction: number): void {
    if (direction > 0.05) this.facing = 1;
    else if (direction < -0.05) this.facing = -1;
    this.sprite.setFlipX(this.facing === -1);
  }

  /** 이동 여부와 바라보는 방향을 알려주면 애니메이션을 맞춰 준다. 공격 중에는 공격 동작이 우선한다. */
  setMotion(moving: boolean, directionX = 0, animSpeed = 1): void {
    if (!this.alive && this.sprite instanceof HeroSprite) return;
    if (this.attacking) {
      this.moving = moving;
      return;
    }
    this.face(directionX);
    if (moving !== this.moving) {
      this.moving = moving;
      this.sprite.play(`${this.key}-${moving ? 'walk' : 'idle'}`);
    }
    this.sprite.anims.timeScale = moving ? Phaser.Math.Clamp(animSpeed, 0, 2.2) : 1;
  }

  /** 공격 동작(콤보 단계 1~)을 한 번 재생하고, 끝나면 원래 동작으로 돌아간다. */
  playAttack(stage = 1): void {
    this.attacking = true;
    this.sprite.anims.timeScale = 1;
    this.sprite.play(`${this.key}-attack${stage}`);
  }

  /** 공격 동작을 중간에 끊는다 (회피 등). */
  endAttack(): void {
    if (!this.attacking) return;
    this.attacking = false;
    this.sprite.play(`${this.key}-${this.moving ? 'walk' : 'idle'}`);
  }

  /** 회피 자세로 들어가거나 나온다. `${key}-dodge` 애니메이션이 있는 캐릭터에만 쓴다. */
  setDodging(dodging: boolean): void {
    if (dodging === this.dodging) return;
    this.dodging = dodging;
    this.blinking = false;
    this.sprite.setAlpha(dodging ? 0.85 : 1);
    this.sprite.play(`${this.key}-${dodging ? 'dodge' : this.moving ? 'walk' : 'idle'}`);
  }

  /** 피격 후 무적 시간 동안 몸을 깜박여 무적 상태를 알린다. 회피 중이거나 쓰러졌을 때는 건드리지 않는다. */
  setInvulnerableBlink(active: boolean, now: number): void {
    if (!this.alive || this.dodging) {
      this.blinking = false;
      return;
    }
    if (!active) {
      if (this.blinking) {
        this.blinking = false;
        this.sprite.setAlpha(1);
      }
      return;
    }
    this.blinking = true;
    const phase = Math.floor(now / HERO_HURT_FEEL.blinkPeriodMs) % 2;
    this.sprite.setAlpha(phase === 0 ? HERO_HURT_FEEL.blinkMinAlpha : 1);
  }

  /** 발 위치를 옮기고 깊이(Y정렬)를 바뀔 때만 갱신한다. */
  placeAt(x: number, y: number): void {
    this.setPosition(x, y);
    if (this.depth !== y) this.setDepth(y);
  }

  /** 피해를 준다. 이번 타격으로 쓰러졌으면 true. */
  hurt(amount: number, flashColor = 0xffffff): boolean {
    if (!this.alive) return false;
    const prevRatio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);
    this.hp = Math.max(Math.min(this.hp, this.hpFloor), this.hp - amount);
    const nextRatio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);
    if (this.hpBar && nextRatio < prevRatio) {
      const lost = Math.max(1, Math.round(amount));
      this.hpGhostRatio = Math.max(this.hpGhostRatio, prevRatio);
      this.recentDamage += lost;
      if (this.hp > 0) this.showRecentDamage();
      this.hpGhostTween?.stop();
      const proxy = { ghost: this.hpGhostRatio };
      let lastGhostDraw = this.hpGhostRatio;
      this.hpGhostTween = this.scene.tweens.add({
        targets: proxy,
        ghost: nextRatio,
        delay: 280,
        duration: 420,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          this.hpGhostRatio = proxy.ghost;
          if (Math.abs(proxy.ghost - lastGhostDraw) >= 0.015) {
            lastGhostDraw = proxy.ghost;
            this.drawHpBar();
          }
        },
        onComplete: () => {
          this.hpGhostRatio = nextRatio;
          this.drawHpBar();
        },
      });
    }
    this.flash(flashColor);
    this.drawHpBar();
    if (this.hp > 0) return false;
    this.alive = false;
    return true;
  }

  /** 체력 막대 옆에 최근에 받은 피해를 잠깐 보여 준다. 여럿이 한꺼번에 맞아도 글자는 한 프레임에 하나씩 그린다. */
  private showRecentDamage(): void {
    this.damageShown = true;
    this.hpDamageText?.setAlpha(1).setVisible(true);
    sceneTurns(this.scene).put(this.damageTurnKey, () => this.writeRecentDamage(`-${this.recentDamage}`));
    this.damageFadeTimer?.remove();
    this.damageFadeTimer = this.scene.time.delayedCall(950, () => {
      this.recentDamage = 0;
      this.hideRecentDamage();
    });
  }

  private writeRecentDamage(text: string): boolean {
    if (!this.damageShown || this.hpDamageText?.text === text) return false;
    if (this.hpDamageText) this.hpDamageText.setText(text);
    else {
      this.hpDamageText = this.scene.add.text(HP_BAR_WIDTH / 2 + 6, this.hpBarY - 6, text, {
        fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#ffeaa6', stroke: '#1a0a04', strokeThickness: 3, resolution: 2,
      }).setOrigin(0, 0.5);
      this.add(this.hpDamageText);
    }
    return true;
  }

  private hideRecentDamage(): void {
    this.damageShown = false;
    this.hpDamageText?.setVisible(false);
  }

  /** 쓰러지는 연출 */
  playDeath(): void {
    this.attacking = false;
    this.knockback.set(0, 0);
    this.hpBar?.setVisible(false);
    this.hideRecentDamage();
    this.hpGhostTween?.stop();
    this.damageFadeTimer?.remove();
    this.recentDamage = 0;
    this.hpGhostRatio = 0;
    if (this.sprite instanceof HeroSprite) {
      this.blinking = false;
      this.moving = false;
      this.nameText?.setVisible(false);
      this.levelText?.setVisible(false);
      this.sprite.clearHurtRecoil();
      this.sprite.setAlpha(1).play(`${this.key}-death`);
      return;
    }
    // 안개 환영은 몸이 흩어지는 그림(게임 시계)을 보여 주고, 거의 사라진 마지막 칸만 살짝 지운다.
    if (this.sprite instanceof MonsterSprite && this.sprite.hasFade) {
      this.sprite.playFade('dissipate');
      const tail = this.levelTagText ? [this.shadow, this.levelTagText] : [this.shadow];
      this.scene.tweens.add({ targets: tail, alpha: 0, duration: 300, ease: 'Quad.easeIn' });
      this.scene.tweens.add({ targets: this.sprite, alpha: 0, delay: FADE_FRAME_MS.dissipate * 4, duration: 160 });
      return;
    }
    // 레벨 글씨도 몸과 함께 사라진다(예전에는 몸이 사라진 뒤에도 남아 있었다).
    const heavy = this.alwaysShowHpBar || this.sprite.displayHeight >= 180;
    const fadeMs = heavy ? 520 : 380;
    this.scene.tweens.add({
      targets: this.levelTagText ? [this.sprite, this.shadow, this.levelTagText] : [this.sprite, this.shadow],
      alpha: 0,
      duration: fadeMs,
      ease: 'Quad.easeIn',
    });
    if (heavy) {
      // 키가 큰 정예·보스는 납작하게 찌그러뜨리지 않고 무릎이 꺾이듯 가라앉으며 사라진다.
      this.scene.tweens.add({
        targets: this.sprite,
        y: 26,
        scaleY: this.baseScale * 0.88,
        duration: fadeMs,
        ease: 'Quad.easeIn',
      });
    } else {
      this.scene.tweens.add({
        targets: this.sprite,
        scaleY: this.baseScale * 0.25,
        scaleX: this.baseScale * 1.3,
        duration: fadeMs,
        ease: 'Quad.easeIn',
      });
    }
  }

  revive(x: number, y: number): void {
    this.scene.tweens.killTweensOf(this.levelTagText ? [this.sprite, this.shadow, this.levelTagText] : [this.sprite, this.shadow]);
    this.levelTagText?.setAlpha(1);
    this.nameText?.setVisible(true);
    this.levelText?.setVisible(true);
    this.alive = true;
    this.hp = this.maxHp;
    this.hpGhostTween?.stop();
    this.damageFadeTimer?.remove();
    this.recentDamage = 0;
    this.hideRecentDamage();
    this.hpGhostRatio = 1;
    this.attacking = false;
    this.dodging = false;
    this.blinking = false;
    this.moving = false;
    this.knockback.set(0, 0);
    if (this.sprite instanceof HeroSprite) this.sprite.clearHurtRecoil();
    this.sprite.setScale(this.baseScale).setAngle(0).setAlpha(1).setPosition(0, 0);
    this.sprite.play(`${this.key}-idle`);
    this.shadow.setAlpha(0.45);
    this.concealed = false;
    if (this.alwaysShowHpBar) this.drawHpBar();
    else this.hpBar?.setVisible(false);
    this.placeAt(x, y);
  }

  /** 다치지 않았어도 체력 막대를 늘 띄운다 (정예로 올린 마물) */
  pinHpBar(): void {
    this.alwaysShowHpBar = true;
    this.drawHpBar();
  }

  /**
   * 맞은 순간 나인솔즈처럼 짧고 강렬하게 백색 섬광이 번쩍인다(ADD 블렌드로 윤곽은 유지).
   */
  flash(color = 0xffffff): void {
    this.sprite.setTint(color === 0xffffff ? 0xb8b8b8 : color).setTintMode(Phaser.TintModes.ADD);
    this.flashTimer?.remove();
    this.flashTimer = this.scene.time.delayedCall(68, () => {
      this.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    });
  }

  setStagger(current: number, max: number, stunned: boolean, stunRatio = 0): void {
    const qRatio = stunned ? Math.round(Phaser.Math.Clamp(stunRatio, 0, 1) * 40) / 40 : 0;
    const prev = this.staggerBar;
    if (prev && prev.current === current && prev.max === max && prev.stunned === stunned && prev.stunRatio === qRatio) {
      return;
    }
    this.staggerBar = { current, max, stunned, stunRatio: qRatio };
    if (this.alive && !this.concealed && (this.alwaysShowHpBar || this.hp < this.maxHp || current < max || stunned)) {
      this.drawHpBar();
    }
  }

  setConcealed(concealed: boolean): void {
    if (this.concealed === concealed && this.shadow.visible === !concealed) return;
    this.concealed = concealed;
    this.shadow.setVisible(!concealed);
    this.levelTagText?.setVisible(!concealed);
    this.nameText?.setVisible(!concealed);
    if (concealed) {
      this.hpBar?.setVisible(false);
      this.hideRecentDamage();
    }
    else if (this.alwaysShowHpBar || this.hp < this.maxHp || (this.staggerBar && (this.staggerBar.current < this.staggerBar.max || this.staggerBar.stunned))) {
      this.drawHpBar();
    }
  }

  private drawHpBar(): void {
    const bar = this.hpBar;
    if (!bar) return;
    const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);
    const visible = this.hp > 0 && !this.concealed;
    bar.setVisible(visible);
    if (!visible) return;
    bar.clear();
    bar.fillStyle(0x1a1008, 0.9);
    bar.fillRoundedRect(-HP_BAR_WIDTH / 2 - 2, this.hpBarY - 12, HP_BAR_WIDTH + 4, 12, 4);
    bar.fillStyle(0x3a1512, 1);
    bar.fillRoundedRect(-HP_BAR_WIDTH / 2, this.hpBarY - 10, HP_BAR_WIDTH, 8, 3);
    // 방금 깎인 피해량을 밝은 금백색 잔상 게이지로 잠시 남겨 타격량을 한눈에 보여 준다.
    if (this.hpGhostRatio > ratio + 0.004) {
      const ghostW = Math.max(4, HP_BAR_WIDTH * Phaser.Math.Clamp(this.hpGhostRatio, 0, 1));
      bar.fillStyle(0xffda85, 0.96);
      bar.fillRoundedRect(-HP_BAR_WIDTH / 2, this.hpBarY - 10, ghostW, 8, 3);
      bar.fillStyle(0xfff8dc, 0.58);
      bar.fillRoundedRect(-HP_BAR_WIDTH / 2, this.hpBarY - 10, ghostW, 3, 2);
    }
    bar.fillStyle(0xd9483b);
    bar.fillRoundedRect(-HP_BAR_WIDTH / 2, this.hpBarY - 10, Math.max(4, HP_BAR_WIDTH * ratio), 8, 3);
    const st = this.staggerBar;
    if (st && st.max > 0) {
      const sy = this.hpBarY + 1;
      bar.fillStyle(0x1a1008, 0.9);
      bar.fillRoundedRect(-HP_BAR_WIDTH / 2 - 2, sy, HP_BAR_WIDTH + 4, 8, 3);
      bar.fillStyle(0x3a2c0c, 1);
      bar.fillRoundedRect(-HP_BAR_WIDTH / 2, sy + 2, HP_BAR_WIDTH, 4, 2);
      const fillRatio = st.stunned ? st.stunRatio : Phaser.Math.Clamp(st.current / st.max, 0, 1);
      if (fillRatio > 0) {
        bar.fillStyle(st.stunned ? 0xfff099 : 0xf5c842, 1);
        bar.fillRoundedRect(-HP_BAR_WIDTH / 2, sy + 2, Math.max(3, HP_BAR_WIDTH * fillRatio), 4, 2);
      }
    }
  }

  /** 분신·소환 몹 등 수명이 짧은 캐릭터가 파괴될 때 남은 타이머·트윈이 파괴된 스프라이트를 건드리지 않게 정리한다. */
  override preDestroy(): void {
    this.flashTimer?.remove();
    this.flashTimer = undefined;
    this.damageFadeTimer?.remove();
    this.damageFadeTimer = undefined;
    this.hpGhostTween?.stop();
    this.hpGhostTween = undefined;
    if (this.scene) sceneTurns(this.scene).drop(this.damageTurnKey);
    super.preDestroy();
  }
}
