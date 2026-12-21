// 공명 (combat/resonance.ts의 규칙을 장면에 잇는다). docs/refactor-plan.md 4단계.
// 게이지(조각 수)와 저장, 공명이 끝나는 시각, 공명 버튼·F 키, 발밑 금빛 고리를 맡는다.
// 공명을 켰을 때의 알림·퀘스트 이벤트·화면 번쩍임, 구슬 그리기(잔광의 금 포함)는 장면이 한다.
import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../../../config';
import { RESONANCE_SAVE_KEY, canResonate, parseCharge, sameResonance, type ResonancePower } from '../../../combat/resonance';
import type { SaveStorage } from '../../../entities/saveData';
import { ActionButton } from '../../../ui/ActionButton';
import { BUTTON_RADIUS } from '../../../ui/buttonLayout';
import { actionIcon } from '../../../ui/actionIcons';

/** 이번 프레임에 공명 버튼을 누른 결과 */
export type ResonancePress = 'started' | 'cracked' | 'empty' | undefined;

export interface ResonanceUiOptions {
  readonly ignore: (pointer: Phaser.Input.Pointer) => boolean;
  readonly sizeScale: number;
}

export class ResonanceSystem {
  /** 공명 게이지 (조각 수, 구슬 하나 = power.parts 조각) */
  charge: number;
  /** 지금 공명의 힘 (이야기로 자란다: 퀘스트 단계의 rewardResonance) */
  power: ResonancePower;
  /** 이번 실행 중에 자랐지만 아직 강화 카드를 보이지 않은 공명 (장면이 조용할 때 takeGrowth로 꺼낸다) */
  private grown?: { before: ResonancePower; after: ResonancePower };
  /** 공명이 끝나는 게임 시각 (ms) */
  until = 0;
  button?: ActionButton;
  aura?: Phaser.GameObjects.Graphics;
  private keys: Phaser.Input.Keyboard.Key[] = [];
  private readonly storage?: SaveStorage;
  private readonly carriedMs?: number;

  // 장면이 시작될 때(init) 저장된 게이지를 읽는다. 맵을 옮기며 넘겨받은 공명 남은 시간은 begin에서 잇는다.
  constructor(storage: SaveStorage | undefined, carriedMs: number | undefined, power: ResonancePower) {
    this.storage = storage;
    this.carriedMs = carriedMs;
    this.power = power;
    this.charge = parseCharge(this.read(), power);
  }

  /**
   * 퀘스트가 바뀐 뒤: 공명의 힘을 새로 맞춘다. 자랐으면 강화 카드를 띄울 수 있게 남겨 둔다
   * (같은 실행에서 여러 번 자라면 처음 값과 마지막 값으로 하나만 보인다).
   */
  setPower(power: ResonancePower): void {
    if (sameResonance(this.power, power)) return;
    this.grown = { before: this.grown?.before ?? this.power, after: power };
    this.power = power;
  }

  /** 아직 보이지 않은 공명의 자람을 꺼낸다(한 번만). */
  takeGrowth(): { before: ResonancePower; after: ResonancePower } | undefined {
    const grown = this.grown;
    this.grown = undefined;
    return grown;
  }

  /** 보일 공명의 자람이 남아 있는지 */
  get growthPending(): boolean {
    return !!this.grown;
  }

  /** 버튼(물약 칸 위, 자리는 장면의 layout)과 F 키, 금빛 고리를 만든다. */
  createUi(scene: Phaser.Scene, options: ResonanceUiOptions): void {
    this.button = new ActionButton(scene, {
      x: 0, y: 0, radius: BUTTON_RADIUS.resonance, label: '공명', icon: actionIcon('resonance'), color: 0x6a4a12, fontSize: 22, cooldown: true, ignore: options.ignore,
    });
    this.button.setSizeScale(options.sizeScale);
    this.keys = scene.input.keyboard ? [scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F)] : [];
    this.aura = scene.add.graphics().setVisible(false);
    this.aura.lineStyle(5, 0xffd76a, 0.9).strokeEllipse(0, 0, 150, 150 * VERTICAL_SPEED_RATIO);
    this.aura.lineStyle(12, 0xffd76a, 0.25).strokeEllipse(0, 0, 166, 166 * VERTICAL_SPEED_RATIO);
  }

  /** 주인공을 세운 뒤: 공명 중에 맵을 옮겼으면 남은 시간을 이어 받는다. */
  begin(now: number): void {
    this.until = this.carriedMs !== undefined ? now + Math.max(0, this.carriedMs) : 0;
  }

  isActive(now: number): boolean {
    return now < this.until;
  }

  /** 다음 맵으로 넘길 공명 남은 시간 */
  carryMs(now: number): number {
    return Math.max(0, this.until - now);
  }

  /** 게이지를 바꾸고 저장한다. 바뀌었으면 true (장면이 구슬을 다시 그린다). */
  setCharge(charge: number): boolean {
    if (charge === this.charge) return false;
    this.charge = charge;
    try { this.storage?.setItem(RESONANCE_SAVE_KEY, String(charge)); } catch { /* 저장이 막혀도 게임은 계속한다 */ }
    return true;
  }

  /**
   * 매 프레임: 버튼이나 F를 눌렀으면 구슬을 쓰고 durationMs 동안 공명한다. 버튼의 원형 대기에 남은 시간을 보이고,
   * 고리를 주인공 발밑에 둔다. `canUse`는 주인공이 살아 있고 연출 중이 아닌지, `cracked`는 잔광으로 구슬에 금이 갔는지.
   * 공명이 켜지거나 꺼지면 `toggled`가 true다(장면이 구슬을 다시 그린다).
   */
  update(now: number, hero: { x: number; y: number; depth: number }, canUse: boolean, cracked: boolean): { press: ResonancePress; toggled: boolean } {
    const button = this.button;
    if (!button) return { press: undefined, toggled: false };
    let pressed = button.consumePress();
    for (const key of this.keys) if (Phaser.Input.Keyboard.JustDown(key)) pressed = true;
    const wasActive = this.aura?.visible ?? false;
    const active = this.isActive(now);
    const ready = canUse && canResonate(this.charge, this.power, active);
    let press: ResonancePress;
    if (pressed && ready) {
      this.until = now + this.power.durationMs;
      press = 'started';
    } else if (pressed && canUse && !active) {
      press = cracked ? 'cracked' : 'empty';
    }
    const on = this.isActive(now);
    button.setEnabled(on || ready);
    button.setCooldown(on ? this.until - now : 0, this.power.durationMs);
    const aura = this.aura;
    if (aura) {
      aura.setVisible(on);
      if (on) aura.setPosition(hero.x, hero.y).setDepth(hero.depth - 1).setAlpha(0.65 + 0.35 * Math.sin(now / 120));
    }
    return { press, toggled: on !== wasActive };
  }

  /** 창을 닫은 뒤 등: 쌓인 누름과 F 키를 버린다. */
  drainInput(): void {
    this.button?.consumePress();
    for (const key of this.keys) Phaser.Input.Keyboard.JustDown(key);
  }

  private read(): string | null {
    try { return this.storage?.getItem(RESONANCE_SAVE_KEY) ?? null; } catch { return null; }
  }
}
