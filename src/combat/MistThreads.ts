import type Phaser from 'phaser';
import { MIST_THREAD_ART, registerBossEffect } from './bossEffectArt';
import { MIST_THREADS as THREADS, PLAYER } from '../config';
import { bladeHitsEllipse, type BladeSweep, type Point } from './blade';
import { insideEllipse } from './bossPattern';
import type { MonsterSprite } from './MonsterSprite';

const WEAVE_FRAMES = ['weave-start', 'weave-cross', 'weave-tight'] as const;

interface Weave {
  at: Point;
  target: Point;
  startedAt: number;
  resolved: boolean;
}

/** Fixed ground warning, target-specific bind, and severable threads on the game clock. */
export class MistThreads {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly strands: Phaser.GameObjects.Graphics;
  private readonly patternArt?: Phaser.GameObjects.Image;
  private readonly bindArt?: Phaser.GameObjects.Image;
  private readonly cutArt?: Phaser.GameObjects.Image;
  private weave?: Weave;
  private held?: Point;
  private caughtAt = 0;
  private unravel?: { at: Point; cutAt: Point; time: number };
  private nextCastAt: number;

  constructor(scene: Phaser.Scene, private readonly caster: MonsterSprite, now: number) {
    this.ground = scene.add.graphics().setDepth(-40).setName('mist-thread-pattern');
    this.strands = scene.add.graphics().setName('mist-thread-bind');
    if (registerBossEffect(scene, MIST_THREAD_ART)) {
      this.patternArt = scene.add.image(0, 0, MIST_THREAD_ART, 'weave-start')
        .setName('mist-thread-pattern-art').setDepth(-39).setVisible(false);
      this.bindArt = scene.add.image(0, 0, MIST_THREAD_ART, 'bind-rise').setName('mist-thread-bind-art').setVisible(false);
      this.cutArt = scene.add.image(0, 0, MIST_THREAD_ART, 'sever').setName('mist-thread-cut-art').setVisible(false);
    }
    this.nextCastAt = now + THREADS.firstCastMs;
  }

  get target(): Point | undefined { return this.held; }
  get active(): boolean { return this.weave !== undefined || this.held !== undefined; }
  /** 실을 잣는 중(아직 내려앉기 전·회수 중)인지. 이미 붙든 실만 남았으면 false */
  get weaving(): boolean { return this.weave !== undefined; }
  /** 아직 내려앉지 않은 실 잣기의 대상과 진행도 (보스 머리 위 시전 표시용) */
  weaveStatus(now: number): { target: Point; progress: number } | undefined {
    const w = this.weave;
    if (!w || w.resolved) return undefined;
    return { target: w.target, progress: Math.min(1, Math.max(0, (now - w.startedAt) / THREADS.windupMs)) };
  }
  holds(target: Point): boolean { return target === this.held; }

  cast(now: number, from: Point, target: Point): boolean {
    if (this.active || now < this.nextCastAt) return false;
    this.weave = { at: { x: target.x, y: target.y }, target, startedAt: now, resolved: false };
    this.nextCastAt = now + THREADS.cooldownMs;
    this.caster.setMovement(target.x - from.x, target.y - from.y);
    return true;
  }

  /** Resolve once, after movement for this frame. Only the warned actor can be caught. */
  update(now: number): Point | undefined {
    let caught: Point | undefined;
    const w = this.weave;
    if (w) {
      const elapsed = now - w.startedAt;
      if (!w.resolved && elapsed >= THREADS.windupMs) {
        w.resolved = true;
        if (insideEllipse(w.target.x - w.at.x, w.target.y - w.at.y, THREADS.rx, THREADS.ry)) {
          caught = this.held = w.target;
          this.caughtAt = now;
        }
      }
      if (elapsed >= THREADS.windupMs + THREADS.strikeMs + THREADS.recoveryMs) {
        this.weave = undefined;
        this.caster.endStrike();
      } else {
        this.caster.showAttack(elapsed, THREADS.windupMs, THREADS.strikeMs, THREADS.recoveryMs);
      }
    }
    this.draw(now);
    return caught;
  }

  cutWithBlade(player: Point, sweep: BladeSweep, now: number): Point | undefined {
    const target = this.held;
    if (!target) return;
    const knot = { x: target.x, y: target.y - THREADS.knotLift };
    // Own tethers are in reach of every sword swing. Another actor's knot needs an actual blade hit.
    if (target !== player && !bladeHitsEllipse(sweep.previous, sweep.current, knot,
      THREADS.knotRx + PLAYER.bladeRadius, THREADS.knotRy + PLAYER.bladeRadius)) return;
    return this.sever(target, target === player ? sweep.current.base : knot, now);
  }

  /** 아직 내려앉지 않은 실 잣기를 거둔다(본체가 베여 흩어질 때). 이미 붙든 실은 그대로 둔다. */
  cancelWeave(now: number): boolean {
    if (!this.weave || this.weave.resolved) return false;
    this.weave = undefined;
    this.caster.endStrike();
    this.draw(now);
    return true;
  }

  clear(): void {
    if (this.weave) this.caster.endStrike();
    this.weave = undefined;
    this.held = undefined;
    this.unravel = undefined;
    this.ground.clear();
    this.strands.clear();
    this.hideArt();
  }

  destroy(): void {
    this.clear();
    this.ground.destroy();
    this.strands.destroy();
    this.patternArt?.destroy();
    this.bindArt?.destroy();
    this.cutArt?.destroy();
  }

  private sever(target: Point, cutAt: Point, now: number): Point {
    this.held = undefined;
    this.unravel = { at: { x: target.x, y: target.y }, cutAt, time: now };
    this.nextCastAt = Math.max(this.nextCastAt, now + THREADS.afterCutMs);
    this.draw(now);
    return target;
  }

  private groundDirty = false;
  private strandsDirty = false;

  private hideArt(): void {
    if (this.patternArt?.visible) this.patternArt.setVisible(false);
    if (this.bindArt?.visible) this.bindArt.setVisible(false);
    if (this.cutArt?.visible) this.cutArt.setVisible(false);
  }

  private draw(now: number): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.strandsDirty) { this.strands.clear(); this.strandsDirty = false; }
    this.hideArt();
    const ground = this.ground, strands = this.strands;
    const w = this.weave;
    if (w && !w.resolved) {
      this.groundDirty = true;
      const p = Math.min(1, (now - w.startedAt) / THREADS.windupMs);
      const { x, y } = w.at, { rx, ry } = THREADS;
      ground.fillStyle(0x3c315a, 0.22 + p * 0.15).fillEllipse(x, y, rx * 2, ry * 2, 22);
      ground.lineStyle(2.5, 0xf1cefd, 0.65 + p * 0.30).strokeEllipse(x, y, rx * 2, ry * 2, 22);
      const pattern = this.patternArt;
      if (pattern) {
        const frame = WEAVE_FRAMES[Math.min(2, Math.floor(p * 3))]!;
        if (pattern.frame.name !== frame) pattern.setFrame(frame);
        pattern.setPosition(x, y).setDisplaySize(rx * 1.94, ry * 1.88)
          .setAlpha(0.60 + 0.4 * p).setVisible(true);
      }
    }
    if (this.held) {
      this.groundDirty = true;
      this.strandsDirty = true;
      const { x, y } = this.held;
      const pulse = 0.80 + 0.14 * Math.sin(now / 140);
      ground.lineStyle(3, 0xceb2ff, pulse).strokeEllipse(x, y, 84, 43, 22);
      const bind = this.bindArt;
      const knotY = y - THREADS.knotLift;
      if (bind) {
        const rising = now - this.caughtAt < 110;
        const frame = rising ? 'bind-rise' : 'bind-knot';
        if (bind.frame.name !== frame) bind.setFrame(frame).setOrigin(0.5, rising ? 0.27 : 0.16);
        bind.setPosition(x, knotY).setDisplaySize(106, 65).setAlpha(pulse);
        if (bind.depth !== y + 2) bind.setDepth(y + 2);
        if (!bind.visible) bind.setVisible(true);
      }
      // 매듭의 절단 위치가 원화에 묻히지 않도록 짧은 표식을 함께 표시한다.
      if (strands.depth !== y + 3) strands.setDepth(y + 3);
      strands.lineStyle(2, 0xf3d9ff, pulse * 0.68).strokeEllipse(x, knotY, 34, 18, 18);
    }
    const u = this.unravel;
    if (!u) return;
    const t = (now - u.time) / THREADS.unravelMs;
    if (t >= 1) { this.unravel = undefined; return; }
    if (this.cutArt) {
      this.cutArt.setPosition(u.cutAt.x, u.cutAt.y).setDisplaySize(42 + 96 * t, 26 + 52 * t).setAlpha(1 - t ** 1.5);
      if (this.cutArt.depth !== u.at.y + 2) this.cutArt.setDepth(u.at.y + 2);
      if (!this.cutArt.visible) this.cutArt.setVisible(true);
    }
  }
}
