import Phaser from 'phaser';
import { cooldownDisplay } from './cooldownDisplay';
import { buttonSkin } from './buttonSkin';
import { DEPTH_UI } from '../config';

export interface ActionButtonOptions {
  x: number;
  y: number;
  radius?: number;
  label: string;
  color?: number;
  fontSize?: number;
  icon?: { texture: string; frame: string };
  cooldown?: boolean;
  releaseToPress?: boolean;
  onLongPress?: () => void;
  /** 이 누름을 받지 않을 때 (대화·창이 열려 있거나, 그 누름으로 대화를 넘겼을 때). 전투 버튼에만 준다. */
  ignore?: (pointer: Phaser.Input.Pointer) => boolean;
}

/**
 * 화면에 고정된 원형 버튼.
 * 조이스틱과 마찬가지로 자기 터치(포인터 ID)만 추적하므로 이동하면서 동시에 누를 수 있다.
 * 누르고 있는 동안 `isDown`이 true다.
 */
/** 이 버튼보다 위에 그려지는 보이는 입력 대상(창의 버튼·가림막)인지. 버튼의 글자·대기 표시(+3)까지는 같은 버튼이다. */
function covers(o: Phaser.GameObjects.GameObject, depth: number): boolean {
  const shown = o as Phaser.GameObjects.GameObject & { depth?: number; visible?: boolean };
  return (shown.depth ?? 0) > depth + 3 && shown.visible !== false;
}

export class ActionButton {
  isDown = false;

  private pressed = false;
  private enabled = true;
  private shown = true;
  /** 설정의 버튼 크기 배율 */
  private sizeScale = 1;

  private readonly scene: Phaser.Scene;
  private readonly radius: number;
  private color: number;
  private readonly image: Phaser.GameObjects.Image;
  private readonly icon?: Phaser.GameObjects.Image;
  private readonly text: Phaser.GameObjects.Text;
  private pointerId: number | null = null;
  private holdTimer?: Phaser.Time.TimerEvent;
  private held = false;
  private iconAssigned = false;
  private readonly cooldownShade?: Phaser.GameObjects.Graphics;
  private readonly cooldownText?: Phaser.GameObjects.Text;
  private cooldownStep = 0;
  private cooldownSeconds = 0;
  private highlightRing?: Phaser.GameObjects.Graphics;
  private highlighted = false;
  private highlightColor = 0xffd25a;

  constructor(scene: Phaser.Scene, options: ActionButtonOptions) {
    this.scene = scene;
    this.radius = options.radius ?? 78;
    const color = options.color ?? 0x8a2c2c;
    this.color = color;
    const key = buttonSkin(scene, this.radius, color);
    this.image = scene.add.image(options.x, options.y, key).setScrollFactor(0).setDepth(DEPTH_UI).setScale(.5).setAlpha(.88);
    if (options.icon) this.icon = scene.add.image(options.x, options.y - this.radius * .2, options.icon.texture, options.icon.frame)
      .setScrollFactor(0).setDepth(DEPTH_UI + 1).setDisplaySize(this.radius * 1.08, this.radius * 1.08);
    this.iconAssigned = !!options.icon;
    this.text = scene.add
      .text(options.x, options.y + (this.icon ? this.radius * .57 : 0), options.label, {
        fontFamily: 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
        fontSize: `${options.fontSize ?? 30}px`,
        fontStyle: 'bold',
        color: '#e9d9b6',
        stroke: '#1a1008',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_UI + 1)
      .setResolution(2);

    if (options.cooldown) {
      this.cooldownShade = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 2).setVisible(false);
      this.cooldownText = scene.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '25px',
        fontStyle: 'bold', color: '#fff4d7', stroke: '#102019', strokeThickness: 4 })
        .setOrigin(.5).setScrollFactor(0).setDepth(DEPTH_UI + 3).setResolution(2).setVisible(false);
    }
    const onDown = (pointer: Phaser.Input.Pointer) => {
      if (this.pointerId !== null || !this.shown) return;
      const reach = this.radius * this.sizeScale * 1.2;
      const dx = pointer.x - this.image.x;
      const dy = pointer.y - this.image.y;
      if (dx * dx + dy * dy > reach * reach) return;
      // 버튼은 화면 전체의 누름을 직접 받으므로, 그 위에 열린 창(선택지·안내·메뉴 등)의 버튼이나 가림막을
      // 누른 것이면 무시한다. 그러지 않으면 창이 닫힌 뒤 눌림이 남아 공명 같은 버튼이 저절로 쓰였다.
      if (scene.input.hitTestPointer(pointer).some((o) => covers(o, this.image.depth))) return;
      if (options.ignore?.(pointer)) return;
      this.holdTimer?.remove();
      this.holdTimer = undefined;
      this.pointerId = pointer.id;
      this.pressed = !options.releaseToPress;
      this.held = false;
      if (options.onLongPress) this.holdTimer = scene.time.delayedCall(450, () => {
        if (this.pointerId === pointer.id && this.shown) {
          this.held = true;
          this.pressed = false;
          options.onLongPress?.();
        }
      });
      this.setPressed(true);
    };
    const onUp = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.pointerId) return;
      if (options.releaseToPress && !this.held) this.pressed = true;
      this.release();
    };
    const onBlur = () => this.release();

    scene.input.on(Phaser.Input.Events.POINTER_DOWN, onDown);
    scene.input.on(Phaser.Input.Events.POINTER_UP, onUp);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUp);
    scene.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    scene.game.events.on(Phaser.Core.Events.HIDDEN, onBlur);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.holdTimer?.remove();
      this.holdTimer = undefined;
      scene.input.off(Phaser.Input.Events.POINTER_DOWN, onDown);
      scene.input.off(Phaser.Input.Events.POINTER_UP, onUp);
      scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUp);
      scene.game.events.off(Phaser.Core.Events.BLUR, onBlur);
      scene.game.events.off(Phaser.Core.Events.HIDDEN, onBlur);
    });
  }

  setPosition(x: number, y: number): void {
    this.image.setPosition(x, y);
    this.text.setX(x);
    this.icon?.setX(x);
    this.refresh();
  }

  /** 아직 소비되지 않은 누름 입력이 대기 중인지(히트스톱 해제 판단용). */
  get hasPendingPress(): boolean {
    return this.pressed;
  }

  /** 눌린 순간을 한 번만 알려준다. (누르고 있어도 반복되지 않는다) */
  consumePress(): boolean {
    const pressed = this.pressed;
    this.pressed = false;
    return pressed;
  }

  /** 현재 크기(반지름, 배율 반영) */
  /** 화면에서 버튼 가운데 (가이드 강조 고리용) */
  get center(): { x: number; y: number } {
    return { x: this.image.x, y: this.image.y };
  }

  /** 보이는지 (가이드 강조 고리용) */
  get visible(): boolean {
    return this.shown && this.image.visible;
  }

  get size(): number {
    return this.radius * this.sizeScale;
  }

  /** 설정에서 고른 크기 배율. 누를 수 있는 범위도 함께 바뀐다. */
  setSizeScale(scale: number): void {
    this.sizeScale = scale;
    this.refresh();
  }

  /** 누르고 있던 터치와 길게 누르기 타이머를 즉시 해제한다. */
  release(): void {
    this.holdTimer?.remove();
    this.holdTimer = undefined;
    this.held = false;
    this.pointerId = null;
    this.setPressed(false);
  }

  /** 숨기면 눌리지 않는다. 누르고 있던 중이면 뗀 것으로 친다. */
  /** 화면에 보이는지 */
  get isShown(): boolean { return this.shown; }

  setVisible(visible: boolean): void {
    if (visible === this.shown) return;
    this.shown = visible;
    this.image.setVisible(visible);
    this.text.setVisible(visible);
    this.icon?.setVisible(visible && this.iconAssigned);
    this.drawCooldown();
    this.drawHighlight();
    if (!visible) {
      this.pressed = false;
      this.release();
    }
  }

  setLabel(label: string): void {
    this.text.setText(label);
  }

  setIcon(texture: string, frame: string | null): void {
    this.iconAssigned = frame !== null;
    if (frame) this.icon?.setTexture(texture, frame);
    this.icon?.setVisible(this.shown && this.iconAssigned);
    this.refresh();
  }

  /** 주 행동 전환(공격 ↔ 들어가기·나가기·대화)에 맞춰 금속 버튼 바탕 색감을 바꾼다. */
  setColor(color: number): void {
    if (this.color === color) return;
    this.color = color;
    this.image.setTexture(buttonSkin(this.scene, this.radius, color));
  }

  /** 원형 암부가 시계 방향으로 줄어든다. 6도 단위·남은 초가 바뀔 때만 다시 그려 매 프레임 원호 테셀레이션을 줄인다. */
  setCooldown(remaining: number, duration: number): void {
    const { step, seconds } = cooldownDisplay(remaining, duration);
    const visualStep = step > 0 ? Math.min(360, Math.max(6, Math.ceil(step / 6) * 6)) : 0;
    if (visualStep === this.cooldownStep && seconds === this.cooldownSeconds) return;
    const wasActive = this.cooldownStep > 0;
    this.cooldownStep = visualStep;
    this.cooldownSeconds = seconds;
    if (wasActive !== (visualStep > 0)) this.refresh();
    else this.drawCooldown();
  }

  private drawCooldown(): void {
    const active = this.shown && this.cooldownStep > 0;
    this.cooldownShade?.setVisible(active);
    this.cooldownText?.setVisible(active);
    const g = this.cooldownShade?.clear();
    if (!g || !active) return;
    const r = this.size * (this.isDown ? .93 : 1) - 3, x = this.image.x, y = this.image.y;
    g.fillStyle(0x04110e, .62).beginPath().moveTo(x, y);
    g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.cooldownStep / 360, false);
    g.closePath().fillPath();
    this.cooldownText?.setPosition(x, y - (this.iconAssigned ? 5 : 12) * this.sizeScale).setText(`${this.cooldownSeconds}`)
      .setScale(this.sizeScale);
  }

  /** 재사용 대기 중에는 흐리게 표시한다. */
  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    this.refresh();
  }

  private setPressed(pressed: boolean): void {
    this.isDown = pressed;
    this.refresh();
  }

  /** 일섬 등 특수 조건이 열렸을 때 버튼 테두리에 금빛 강조 고리를 띄운다. */
  setHighlight(active: boolean, color = 0xffd25a): void {
    if (this.highlighted === active && this.highlightColor === color) return;
    this.highlighted = active;
    this.highlightColor = color;
    if (active && !this.highlightRing) {
      this.highlightRing = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_UI + 1);
    }
    this.drawHighlight();
  }

  private drawHighlight(): void {
    const active = this.shown && this.highlighted;
    this.highlightRing?.setVisible(active);
    const g = this.highlightRing?.clear();
    if (!g || !active) return;
    const scale = (this.isDown ? 0.96 : 1) * this.sizeScale;
    const r = this.radius * scale;
    const x = this.image.x, y = this.image.y;
    g.lineStyle(7, this.highlightColor, 0.24).strokeCircle(x, y, r + 4);
    g.lineStyle(3, this.highlightColor, 0.92).strokeCircle(x, y, r + 1);
    g.lineStyle(1.5, 0xfff7d6, 0.9).strokeCircle(x, y, r - 2);
  }

  private refresh(): void {
    const scale = (this.isDown ? 0.96 : 1) * this.sizeScale;
    const cooling = this.cooldownStep > 0;
    this.image.setAlpha(!this.enabled && !cooling ? 0.46 : this.isDown ? 1 : 0.88).setScale(scale * .5);
    this.text.setAlpha(this.enabled || cooling ? 1 : 0.4).setScale(scale * (cooling && !this.iconAssigned ? .7 : 1));
    this.icon?.setAlpha(this.enabled || cooling ? 1 : 0.45).setDisplaySize(this.radius * 1.08 * scale, this.radius * 1.08 * scale);
    this.text.setY(this.image.y + (this.iconAssigned ? this.radius * .57 * scale : cooling ? this.radius * .48 * scale : 0));
    this.icon?.setY(this.image.y - this.radius * .2 * scale);
    this.drawCooldown();
    this.drawHighlight();
  }
}
