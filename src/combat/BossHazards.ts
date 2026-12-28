import Phaser from 'phaser';
import { BOSS_IMPACT_ART, EXECUTIONER_ATTACK_ART, LOTUS_ATTACK_ART, registerBossEffect } from './bossEffectArt';
import type { Character } from '../entities/Character';
import type { WalkArea } from '../world/walkArea';
import { BOSS, insideEllipse } from './bossPattern';
import { enemyHitReaches, type EnemyHit } from './monsterTypes';
import { LOTUS } from './lotusMother';

interface Pool { x: number; y: number; scale: number; born: number; image?: Phaser.GameObjects.Image }
interface Splash { image: Phaser.GameObjects.Image; born: number; scale: number }
interface Shot { x: number; y: number; dx: number; dy: number; travelled: number }

/** 바닥 효과는 땅(-100) 바로 위, 캐릭터·소품보다 아래에 그린다 */
const GROUND_DEPTH = -50;
const SHOT_HEIGHT = 55;

export interface HazardCallbacks {
  /** 산탄이 닿을 수 있는 순간. 씬이 맞았는지(패링·저스트 회피 포함) 판정하고, 소모되었으면 true */
  strike(hit: EnemyHit): boolean;
  /** 주인공이 웅덩이 안에 있는 틱 */
  pool(): void;
}

/**
 * 1장 보스 2페이즈의 부식 효과(combat/bossPattern.ts): 바닥의 부식 웅덩이, 날아가는 부식 산탄과 겨눔선,
 * 부식의 장막의 범위 표시와 터짐. 모두 장면의 게임 시계로 움직이고(멈추면 같이 멈춘다), 보스가 쓰러지면 지운다.
 */
export class BossHazards {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private pools: Pool[] = [];
  private shots: Shot[] = [];
  private readonly splashes: Splash[] = [];
  private readonly hasCorrosionArt: boolean;
  private readonly hasAttackArt: boolean;
  private readonly shotArt: Phaser.GameObjects.Image[] = [];
  private readonly veilArt?: Phaser.GameObjects.Image;
  private readonly pollenGather?: Phaser.GameObjects.Image;
  private aim?: { x: number; y: number; dirs: Array<{ x: number; y: number }>; from: number; until: number };
  private veil?: { x: number; y: number; from: number; until: number; rx: number; ry: number };
  private burst?: { x: number; y: number; at: number; rx: number; ry: number };
  private nextPoolTick = 0;

  private readonly scene: Phaser.Scene;

  /** 웅덩이·산탄 색: 1장 집행자의 부식(보라), 수련 어미의 꽃가루(금빛, 떨어져도 웅덩이를 남기지 않는다) */
  constructor(scene: Phaser.Scene, readonly palette: 'corrosion' | 'pollen' = 'corrosion') {
    this.scene = scene;
    this.hasCorrosionArt = palette === 'corrosion' && registerBossEffect(scene, BOSS_IMPACT_ART);
    this.hasAttackArt = palette === 'corrosion' && registerBossEffect(scene, EXECUTIONER_ATTACK_ART);
    if (this.hasAttackArt) {
      this.veilArt = scene.add.image(0, 0, EXECUTIONER_ATTACK_ART, 'veil-erupt')
        .setName('executioner-veil').setVisible(false);
    }
    if (palette === 'pollen' && registerBossEffect(scene, LOTUS_ATTACK_ART)) {
      this.pollenGather = scene.add.image(0, 0, LOTUS_ATTACK_ART, 'pollen-gather')
        .setName('lotus-pollen-gather').setVisible(false);
    }
    this.ground = scene.add.graphics().setDepth(GROUND_DEPTH);
    this.air = scene.add.graphics();
  }

  private readonly poolArtPool: Phaser.GameObjects.Image[] = [];
  private readonly splashArtPool: Phaser.GameObjects.Image[] = [];
  private groundDirty = false;
  private airDirty = false;

  /** 지금 있는 웅덩이 수 (테스트용) */
  get poolCount(): number { return this.pools.length; }
  get shotCount(): number { return this.shots.length; }

  addPool(x: number, y: number, scale: number, now: number): void {
    let image: Phaser.GameObjects.Image | undefined;
    if (this.hasCorrosionArt) {
      image = this.poolArtPool.pop() ?? this.scene.add.image(x, y, BOSS_IMPACT_ART, 'corrosion-pool-shallow')
        .setName('corrosion-pool-art').setDepth(GROUND_DEPTH - 1);
      image.setPosition(x, y).setVisible(false);
    }
    this.pools.push({ x, y, scale, born: now, image });
  }

  /** 산탄을 쏘기 전 겨눔선 (준비 동작 동안) */
  showAim(x: number, y: number, dirs: Array<{ x: number; y: number }>, now: number, until: number): void {
    this.aim = { x, y, dirs, from: now, until };
  }

  clearAim(): void {
    this.aim = undefined;
    this.pollenGather?.setVisible(false);
  }

  fire(x: number, y: number, dirs: Array<{ x: number; y: number }>): void {
    this.clearAim();
    for (const d of dirs) this.shots.push({ x: x + d.x * 40, y: y + d.y * 40, dx: d.x, dy: d.y, travelled: 0 });
  }

  /** 회피 전용 범위 공격(부식의 장막)의 예고를 깐다 */
  startVeil(x: number, y: number, now: number): void {
    const { telegraphMs, rx, ry } = BOSS.veil;
    this.veil = { x, y, from: now, until: now + telegraphMs, rx, ry };
  }

  /** 장막이 터진다: 범위 표시를 지우고 퍼지는 고리를 그린다. */
  burstVeil(now: number): void {
    if (this.veil) this.burst = { x: this.veil.x, y: this.veil.y, at: now, rx: this.veil.rx, ry: this.veil.ry };
    this.veil = undefined;
  }

  cancelVeil(): void {
    this.veil = undefined;
    if (!this.burst) this.veilArt?.setVisible(false);
  }

  clear(): void {
    for (const p of this.pools) {
      if (p.image) { p.image.setVisible(false); this.poolArtPool.push(p.image); }
    }
    this.pools.length = 0;
    this.shots.length = 0;
    for (const splash of this.splashes) {
      splash.image.setVisible(false);
      this.splashArtPool.push(splash.image);
    }
    this.splashes.length = 0;
    this.clearAim();
    this.veil = undefined;
    this.burst = undefined;
    this.veilArt?.setVisible(false);
    for (const image of this.shotArt) if (image.visible) image.setVisible(false);
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
  }

  destroy(): void {
    this.clear();
    this.ground.destroy();
    this.air.destroy();
    this.veilArt?.destroy();
    this.pollenGather?.destroy();
    for (const image of this.shotArt) image.destroy();
    for (const image of this.poolArtPool) image.destroy();
    for (const image of this.splashArtPool) image.destroy();
    this.poolArtPool.length = 0;
    this.splashArtPool.length = 0;
  }

  update(now: number, dt: number, player: Character, area: WalkArea, callbacks: HazardCallbacks): void {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i]!;
      if (now - p.born >= BOSS.pool.durationMs) {
        if (p.image) { p.image.setVisible(false); this.poolArtPool.push(p.image); }
        this.pools.splice(i, 1);
      }
    }
    // 웅덩이: 안에 서 있으면 일정한 간격으로 피해
    if (this.pools.length > 0 && player.alive && now >= this.nextPoolTick
      && this.pools.some((p) => insideEllipse(player.x - p.x, player.y - p.y, BOSS.pool.rx * p.scale, BOSS.pool.ry * p.scale))) {
      this.nextPoolTick = now + BOSS.pool.tickMs;
      callbacks.pool();
    }
    // 산탄: 벽에 막히거나 사거리 끝에 떨어지면 작은 웅덩이, 주인공에게 닿으면 사라진다
    const pollen = this.palette === 'pollen';
    const s = pollen ? LOTUS.pollen : BOSS.shot;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]!;
      const step = s.speed * dt;
      const x = shot.x + shot.dx * step, y = shot.y + shot.dy * step;
      if (!area.hasClearPath(shot.x, shot.y, x, y) || shot.travelled + step >= s.range) {
        if (!pollen) {
          this.addPool(shot.x, shot.y, BOSS.shot.poolScale, now);
          this.splash(shot.x, shot.y, now, BOSS.shot.poolScale);
        } else this.splash(shot.x, shot.y, now, 1, Math.atan2(shot.dy, shot.dx));
        this.shots.splice(i, 1);
        continue;
      }
      const hit: EnemyHit = { fromX: shot.x, fromY: shot.y, toX: x, toY: y, radiusX: s.radiusX, radiusY: s.radiusY, dx: shot.dx, dy: shot.dy, damageScale: s.damageScale };
      if (player.alive && (callbacks.strike(hit) || enemyHitReaches(hit, player.x, player.y))) {
        if (pollen) {
          const contact = enemyHitReaches(hit, player.x, player.y)
            ? Phaser.Math.Clamp((player.x - shot.x) * shot.dx + (player.y - shot.y) * shot.dy, 0, step)
            : step;
          this.splash(shot.x + shot.dx * contact, shot.y + shot.dy * contact, now, 1, Math.atan2(shot.dy, shot.dx));
        }
        this.shots.splice(i, 1);
        continue;
      }
      shot.x = x; shot.y = y; shot.travelled += step;
    }
    this.draw(now);
  }

  private splash(x: number, y: number, now: number, scale: number, rotation = 0): void {
    const pollen = this.palette === 'pollen';
    if (pollen ? !this.pollenGather : !this.hasCorrosionArt) return;
    if (this.splashes.length >= 12) {
      const oldest = this.splashes.shift();
      if (oldest) { oldest.image.setVisible(false); this.splashArtPool.push(oldest.image); }
    }
    const image = this.splashArtPool.pop() ?? this.scene.add.image(x, pollen ? y - SHOT_HEIGHT : y,
      pollen ? LOTUS_ATTACK_ART : BOSS_IMPACT_ART, pollen ? 'pollen-impact' : 'corrosion-splash')
      .setOrigin(pollen ? 0.73 : 0.5, pollen ? 0.5 : 0.86)
      .setName(pollen ? 'lotus-pollen-impact' : 'corrosion-splash-art');
    image.setPosition(x, pollen ? y - SHOT_HEIGHT : y).setRotation(rotation).setDepth(y + 1).setAlpha(1).setVisible(true);
    this.splashes.push({ image, born: now, scale });
  }

  private draw(now: number): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.airDirty) { this.air.clear(); this.airDirty = false; }
    const g = this.ground;
    const pollen = this.palette === 'pollen';
    if (this.veilArt?.visible) this.veilArt.setVisible(false);
    if (this.pollenGather?.visible) this.pollenGather.setVisible(false);
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const { image, born, scale } = this.splashes[i]!;
      const t = (now - born) / 285;
      if (t >= 1) {
        image.setVisible(false);
        this.splashArtPool.push(image);
        this.splashes.splice(i, 1);
        continue;
      }
      const width = pollen ? 32 + 52 * t : (86 + 90 * t) * Math.sqrt(scale);
      image.setDisplaySize(width, width * image.frame.height / image.frame.width).setAlpha(1 - t * t);
    }
    for (const p of this.pools) {
      this.groundDirty = true;
      const age = now - p.born, left = BOSS.pool.durationMs - age;
      const grow = Math.min(1, age / 250), fade = Math.min(1, left / 600);
      const rx = BOSS.pool.rx * p.scale * grow, ry = BOSS.pool.ry * p.scale * grow;
      if (p.image) {
        const frame = age < 300 || left < 550 ? 'corrosion-pool-shallow' : 'corrosion-pool-active';
        if (p.image.frame.name !== frame) p.image.setFrame(frame);
        p.image.setDisplaySize(rx * 2, ry * 2).setAlpha(0.95 * fade);
        if (!p.image.visible) p.image.setVisible(true);
        g.lineStyle(2.1, 0xe34e83, (0.4 + 0.24 * Math.sin(now / 150 + p.born * 0.01)) * fade)
          .strokeEllipse(p.x, p.y, rx * 2, ry * 2, 22);
        continue;
      }
      // 적/보스 부식 웅덩이: 어두운 검보라 독기 + 불규칙 가장자리 + 진홍 위험 테두리
      const warnPulse = 0.5 + 0.5 * Math.sin(now / 150 + p.born * 0.01);
      g.fillStyle(0x1c0824, 0.68 * fade).fillEllipse(p.x, p.y, rx * 2, ry * 2);
      // 불규칙하게 번지는 어두운 독기 가장자리
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + p.born * 0.002 + Math.sin(now / 420 + i) * 0.12;
        const lx = p.x + Math.cos(a) * rx * 0.78;
        const ly = p.y + Math.sin(a) * ry * 0.78;
        g.fillStyle(0x280b32, 0.56 * fade).fillEllipse(lx, ly, rx * 0.56, ry * 0.54);
      }
      g.fillStyle(0x521759, 0.56 * fade).fillEllipse(p.x, p.y, rx * 1.48, ry * 1.38);
      g.lineStyle(2.6, 0xff3b6b, (0.48 + 0.34 * warnPulse) * fade).strokeEllipse(p.x, p.y, rx * 2.02, ry * 2.02);
      // 부글거리는 검붉은 독기 거품
      for (let i = 0; i < 5; i++) {
        const t = ((now / 650) + i / 5) % 1;
        const a = i * 2.4 + p.born;
        g.fillStyle(i % 2 === 0 ? 0xb848c8 : 0xff5a8a, (1 - t) * 0.78 * fade)
          .fillCircle(p.x + Math.cos(a) * rx * 0.5, p.y + Math.sin(a) * ry * 0.5, 3 + t * 5.5);
      }
    }
    // 장막의 범위(회피 전용 폭발 예고): 보라 마름모(◇) 안광 규칙과 통일된 검보라 바닥 + 보라 마름모선 + 굵은 보라 이중 경고선
    if (this.veil) {
      this.groundDirty = true;
      const v = this.veil, t = Math.min(1, (now - v.from) / (v.until - v.from));
      const { rx, ry } = v;
      const blink = 0.5 + 0.5 * Math.sin(now / (90 - 50 * t));
      g.fillStyle(0x1f0830, 0.38).fillEllipse(v.x, v.y, rx * 2, ry * 2, 24);
      g.fillStyle(0x6b189e, 0.36 + 0.24 * t).fillEllipse(v.x, v.y, rx * 2 * t, ry * 2 * t, 24);
      // 내부 보라 마름모(◇) 프레임(붉은 X와 구분되는 회피 전용 기호)
      const dx = rx * 0.68;
      const dy = ry * 0.68;
      g.lineStyle(2.4, 0xdc7eff, 0.36 + 0.36 * t);
      g.lineBetween(v.x, v.y - dy, v.x + dx, v.y);
      g.lineBetween(v.x + dx, v.y, v.x, v.y + dy);
      g.lineBetween(v.x, v.y + dy, v.x - dx, v.y);
      g.lineBetween(v.x - dx, v.y, v.x, v.y - dy);
      const expand = 0.22 + t * 0.78;
      g.lineStyle(2.5, 0xe89eff, 0.68 * (1 - t * 0.2)).strokeEllipse(v.x, v.y, rx * 2 * expand, ry * 2 * expand, 24);
      g.lineStyle(4.5, 0xb53dff, 0.62 + 0.38 * blink).strokeEllipse(v.x, v.y, rx * 2, ry * 2, 24);
      g.lineStyle(2, 0xf0beff, 0.55 + 0.45 * blink).strokeEllipse(v.x, v.y, rx * 2 + 10, ry * 2 + 6, 24);
    }
    if (this.burst) {
      const t = (now - this.burst.at) / 450;
      if (t >= 1) this.burst = undefined;
      else {
        this.groundDirty = true;
        const { rx, ry } = this.burst;
        g.lineStyle(10 * (1 - t), 0xcf6bff, 1 - t).strokeEllipse(this.burst.x, this.burst.y, rx * 2 * (0.8 + 0.4 * t), ry * 2 * (0.8 + 0.4 * t), 24);
        if (this.veilArt) {
          const frame = t < 0.40 ? 'veil-erupt' : 'veil-release';
          if (this.veilArt.frame.name !== frame) this.veilArt.setFrame(frame);
          this.veilArt.setOrigin(0.5, 0.80)
            .setPosition(this.burst.x, this.burst.y).setDepth(this.burst.y + 2)
            .setDisplaySize(rx * (1.48 + 0.70 * t), ry * (1.55 + 0.32 * t))
            .setAlpha(1 - t ** 1.5).setVisible(true);
        } else {
          g.fillStyle(0x5d1888, 0.42 * (1 - t)).fillEllipse(this.burst.x, this.burst.y, rx * 2, ry * 2, 24);
        }
      }
    }
    const a = this.air;
    // 겨눔선: 준비 동작 동안 점점 진해진다
    if (this.aim) {
      this.airDirty = true;
      const t = Math.min(1, (now - this.aim.from) / Math.max(1, this.aim.until - this.aim.from));
      const aimLen = pollen ? LOTUS.pollen.range : BOSS.shot.range;
      for (const d of this.aim.dirs) {
        a.lineStyle(5, pollen ? 0xffd86b : 0xc77dff, 0.25 + 0.55 * t)
          .lineBetween(this.aim.x, this.aim.y - SHOT_HEIGHT, this.aim.x + d.x * aimLen, this.aim.y + d.y * aimLen - SHOT_HEIGHT);
      }
      const { x, y, dirs } = this.aim;
      const center = dirs[Math.floor(dirs.length / 2)];
      if (this.pollenGather && center) {
        const width = 24 + 43 * t;
        this.pollenGather.setPosition(x + center.x * 30, y - SHOT_HEIGHT + center.y * 30)
          .setRotation(Math.atan2(center.y, center.x))
          .setScale(width / this.pollenGather.frame.width).setAlpha(0.28 + 0.72 * t).setVisible(true);
        if (this.pollenGather.depth !== y + 2) this.pollenGather.setDepth(y + 2);
      }
    }
    let maxShotY = -Infinity;
    for (let index = 0; index < this.shots.length; index++) {
      const shot = this.shots[index]!;
      this.airDirty = true;
      if (shot.y > maxShotY) maxShotY = shot.y;
      a.fillStyle(0x000000, 0.28).fillEllipse(shot.x, shot.y, 36, 13, 16);
      if (this.pollenGather) {
        const art = this.shotArt[index] ??= this.scene.add.image(0, 0, LOTUS_ATTACK_ART, 'pollen-flight')
          .setName('lotus-pollen-arrow').setOrigin(0.79, 0.5);
        art.setPosition(shot.x, shot.y - SHOT_HEIGHT).setRotation(Math.atan2(shot.dy, shot.dx))
          .setScale(90 / art.frame.width).setVisible(true);
        if (art.depth !== shot.y + 2) art.setDepth(shot.y + 2);
        continue;
      }
      if (pollen) {
        // 꽃가루 화살: 금빛 꽃가루 뭉치와 흩날리는 꼬리
        a.fillStyle(0xffe9a3, 0.4).fillCircle(shot.x - shot.dx * 24, shot.y - SHOT_HEIGHT - shot.dy * 24, 8);
        a.fillStyle(0xf2c24e, 1).fillCircle(shot.x, shot.y - SHOT_HEIGHT, 12);
        a.fillStyle(0xfff6d4, 0.95).fillCircle(shot.x - 3, shot.y - SHOT_HEIGHT - 4, 5);
        continue;
      }
      if (this.hasAttackArt) {
        const art = this.shotArt[index] ??= this.scene.add.image(0, 0, EXECUTIONER_ATTACK_ART, 'corrosion-shot')
          .setName('executioner-shot').setOrigin(0.78, 0.50).setDisplaySize(78, 34);
        art.setPosition(shot.x, shot.y - SHOT_HEIGHT).setRotation(Math.atan2(shot.dy, shot.dx)).setVisible(true);
        if (art.depth !== shot.y + 2) art.setDepth(shot.y + 2);
        continue;
      }
      a.fillStyle(0x6a3d8a, 0.35).fillCircle(shot.x - shot.dx * 22, shot.y - SHOT_HEIGHT - shot.dy * 22, 9);
      a.fillStyle(0x4b2a63, 1).fillCircle(shot.x, shot.y - SHOT_HEIGHT, 14);
      a.fillStyle(0xb98ad8, 0.9).fillCircle(shot.x - 4, shot.y - SHOT_HEIGHT - 4, 5);
    }
    if (maxShotY > -Infinity && a.depth !== maxShotY + 1) a.setDepth(maxShotY + 1);
    for (let i = this.shots.length; i < this.shotArt.length; i++) if (this.shotArt[i]!.visible) this.shotArt[i]!.setVisible(false);
    if (!this.shots.length && this.aim && a.depth !== this.aim.y + 1) a.setDepth(this.aim.y + 1);
  }
}
