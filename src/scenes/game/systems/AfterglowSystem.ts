// 잔광 (쓰러짐의 대가, story/afterglow.ts의 규칙을 장면에 잇는다). docs/refactor-plan.md 4단계.
// 저장, 바닥에 떠 있는 빛, 되찾기, 쓰러질 때 남기기, 보스 결계 가운데로 옮기기를 맡는다.
// 골드와 공명 게이지는 장면의 것이라 여기서 바꾸지 않는다: 남길 때는 값을 받고, 되찾을 때는 돌려줄 값을 알린다.
import type Phaser from 'phaser';
import { DEPTH_LIGHTING, VERTICAL_SPEED_RATIO } from '../../../config';
import type { SaveStorage } from '../../../entities/saveData';
import {
  AFTERGLOW, AFTERGLOW_SAVE_KEY, EMPTY_AFTERGLOW_SAVE, absorbTierCap, dropAfterglow, moveAfterglow, parseAfterglow,
  recoverAfterglow, resonanceCracked, serializeAfterglow, type Afterglow, type AfterglowSave,
} from '../../../story/afterglow';
import { MAPS, type MapId, type Point } from '../../../world/maps';

/** 되찾은 것: 장면이 골드와 공명 게이지로 돌려준다 */
export interface AfterglowReclaim {
  readonly gold: number;
  readonly resonance: number;
}

/** 쓰러진 순간: 잔광에 담길 자리와 가진 것 */
export interface AfterglowDeath {
  readonly map: MapId;
  readonly x: number;
  readonly y: number;
  readonly gold: number;
  readonly resonance: number;
}

export const AFTERGLOW_TRAINING_NOTE = '전투 수련 중이라 쓰러져도 잃는 것이 없다 · 수련(칼끝의 울림)을 마치면 쓰러진 자리에 골드와 공명이 남는다';

export class AfterglowSystem {
  /** 쓰러짐 창에 덧붙이는 글 (쓰러질 때마다 새로 정한다) */
  note = '';
  private data: AfterglowSave;
  private glow?: Phaser.GameObjects.Graphics;
  private mapId?: MapId;
  private readonly scene: Phaser.Scene;
  private readonly storage?: SaveStorage;

  // 장면이 시작될 때(init) 저장을 읽는다. 빛은 맵을 그린 뒤 enter에서 놓는다.
  constructor(scene: Phaser.Scene, storage: SaveStorage | undefined) {
    this.scene = scene;
    this.storage = storage;
    this.data = this.load();
  }

  get save(): AfterglowSave { return this.data; }
  /** 되찾기 전에는 공명 구슬에 금이 가 있다 */
  get cracked(): boolean { return resonanceCracked(this.data); }
  get deaths(): number { return this.data.deaths; }
  /** 빛이 바닥에 그려져 있는지 */
  get glowing(): boolean { return !!this.glow; }

  /** 잔광이 있는 동안 정밀 패링으로 담는 힘의 상한 */
  absorbCap(maxTier: number): number { return absorbTierCap(this.data, maxTier); }

  /** 지금 맵에 남은 잔광 */
  here(): Afterglow | undefined {
    const a = this.data.afterglow;
    return a && a.map === this.mapId ? a : undefined;
  }

  /** 맵을 그린 뒤: 이 맵에 잔광이 있으면 빛을 놓는다. */
  enter(mapId: MapId, now: number): void {
    this.mapId = mapId;
    this.placeGlow(now);
  }

  /**
   * 매 프레임: 빛을 일렁이게 하고, 주울 수 있을 때 시온이 닿으면 되찾는다.
   * 되찾았으면 돌려줄 골드와 공명을 알린다.
   */
  update(now: number, hero: Point, canPickUp: boolean): AfterglowReclaim | undefined {
    const a = this.here();
    if (!a) return undefined;
    this.drawGlow(now);
    if (!canPickUp || Math.hypot(hero.x - a.x, hero.y - a.y) > AFTERGLOW.pickupRadius) return undefined;
    const result = recoverAfterglow(this.data);
    this.data = result.save;
    this.persist();
    this.clearGlow();
    // 빛이 시온에게 날아든다.
    const spark = this.scene.add.graphics().setDepth(DEPTH_LIGHTING + 3);
    spark.fillStyle(0xffe6a0, 0.35).fillCircle(0, 0, 22).fillStyle(0xfffbea, 1).fillCircle(0, 0, 9);
    spark.setPosition(a.x, a.y - 48);
    this.scene.tweens.add({ targets: spark, x: hero.x, y: hero.y - 90, scale: 0.4, duration: 420, ease: 'Sine.In', onComplete: () => spark.destroy() });
    return { gold: result.gold, resonance: result.resonance };
  }

  /**
   * 쓰러졌다: 가진 골드와 공명을 전부 담은 잔광을 남긴다. 앞의 잔광은 사라진다.
   * 쓰러짐 창의 글(note)도 여기서 정한다. 골드와 공명을 비우는 일은 장면이 한다.
   */
  leave(death: AfterglowDeath, now: number): void {
    const { save, lost } = dropAfterglow(this.data, death);
    const kept = save.afterglow!;
    this.data = save;
    this.persist();
    this.placeGlow(now);
    const lines = [`쓰러진 자리(${MAPS[kept.map].name})에 빛 한 점이 남았다 · 골드 ${kept.gold} · 공명 구슬 전부`];
    lines.push('되찾기 전까지 공명 구슬에 금이 간다 · 쓰러진 자리로 돌아가 빛에 닿으면 되찾는다');
    if (lost) lines.push(`앞서 남긴 빛(골드 ${lost.gold})은 어둠에 삼켜졌다.`);
    this.note = lines.join('\n');
  }

  /** 보스 결계가 열리면 이 맵의 잔광을 결계 정중앙으로 옮긴다: 싸우면서 가운데로 들어가 되찾는다. */
  moveTo(spot: Point, now: number): void {
    if (!this.here() || !this.mapId) return;
    this.data = moveAfterglow(this.data, this.mapId, spot);
    this.persist();
    this.placeGlow(now);
  }

  destroy(): void {
    this.clearGlow();
  }

  private load(): AfterglowSave {
    try { return parseAfterglow(this.storage?.getItem(AFTERGLOW_SAVE_KEY) ?? null, Object.keys(MAPS)); } catch { return EMPTY_AFTERGLOW_SAVE; }
  }

  private persist(): void {
    try { this.storage?.setItem(AFTERGLOW_SAVE_KEY, serializeAfterglow(this.data)); } catch { /* 저장이 막혀도 이번 실행 동안은 기억한다 */ }
  }

  private placeGlow(now: number): void {
    this.clearGlow();
    const a = this.here();
    if (!a) return;
    const g = this.glow = this.scene.add.graphics().setDepth(a.y + 1).setName('afterglow');
    // 잔광 도형은 원점 기준으로 한 번만 그려 DrawTape 캐시에 태우고, 매 프레임에는 위치·크기만 흔든다.
    const r = 7;
    g.fillStyle(0xffe6a0, 0.18).fillEllipse(0, 0, 80, 80 * VERTICAL_SPEED_RATIO, 24);
    for (let i = 4; i >= 1; i--) g.fillStyle(0xffe6a0, 0.07 * (5 - i)).fillCircle(0, -48, r * (1 + i * 1.1));
    g.fillStyle(0xfffbea, 1).fillCircle(0, -48, r);
    g.fillTriangle(-r * 0.86, -48 - r * 0.5, r * 0.86, -48 - r * 0.5, 0, -48 - r * 2.4);
    this.drawGlow(now);
  }

  private clearGlow(): void {
    this.glow?.destroy();
    this.glow = undefined;
  }

  /** 잔광: 바닥의 옅은 빛과, 그 위에 떠 있는 눈물방울 같은 흰금빛 한 점 */
  private drawGlow(time: number): void {
    const a = this.here(), g = this.glow;
    if (!a || !g) return;
    const pulse = 1 + 0.12 * Math.sin(time / 260);
    g.setPosition(a.x, a.y - 4 * Math.sin(time / 520)).setScale(pulse);
  }
}
