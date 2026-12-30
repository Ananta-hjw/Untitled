import Phaser from 'phaser';
import { VERTICAL_SPEED_RATIO } from '../config';
import { EMBER_WOLF_BITE_ART, FROST_BAT_IMPACT_ART, ROCK_COUNTER_ART, registerBossEffect } from './bossEffectArt';
import type { MonsterKind } from './monsterTypes';
import { FROST_BAT, ROCK_SHELL, type MobStrikeTheme } from './mobPatterns';

interface Palette {
  readonly ink: number;
  readonly main: number;
  readonly edge: number;
}

const PALETTES: Record<MobStrikeTheme, Palette> = {
  water: { ink: 0x0a1e2a, main: 0x7fd4f5, edge: 0xebfbff },
  gravity: { ink: 0x120f24, main: 0x8c9be0, edge: 0xdce4ff },
  frost: { ink: 0x0b1826, main: 0xcbeeff, edge: 0xffffff },
  corrosion: { ink: 0x180a22, main: 0xa66bd4, edge: 0xf1d6ff },
  ember: { ink: 0x2a0d06, main: 0xff8a4a, edge: 0xffe3b0 },
};

/**
 * 3·4장 일반 몬스터용 경량 공격 궤적·지면 예고 연출.
 * 보스(BossStrikeFx)보다 간결하되 짙은 먹선 + 속성색 코어로 "팔만 쓱" 느낌을 없앤다.
 */
export class MobStrikeFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly pal: Palette;
  private readonly rockArt?: Phaser.GameObjects.Image;

  private readonly emberArt?: Phaser.GameObjects.Image;
  private readonly batArt?: Phaser.GameObjects.Image;
  private readonly slashPoly: Phaser.Math.Vector2[] = Array.from({ length: 22 }, () => new Phaser.Math.Vector2());
  private readonly inkPoly: Phaser.Math.Vector2[] = Array.from({ length: 22 }, () => new Phaser.Math.Vector2());
  private readonly outerPts: Phaser.Math.Vector2[] = Array.from({ length: 11 }, () => new Phaser.Math.Vector2());
  private dirty = false;
  private groundDirty = false;

  constructor(scene: Phaser.Scene, theme: MobStrikeTheme, kind?: MonsterKind) {
    this.pal = PALETTES[theme];
    this.g = scene.add.graphics().setName('mob-strike-fx');
    this.ground = scene.add.graphics().setName('mob-strike-ground').setDepth(-40);
    if (kind === 'ember-wolf' && registerBossEffect(scene, EMBER_WOLF_BITE_ART)) {
      this.emberArt = scene.add.image(0, 0, EMBER_WOLF_BITE_ART, 'flash').setName(EMBER_WOLF_BITE_ART).setVisible(false);
    }
    if (kind === 'rock-shell' && registerBossEffect(scene, ROCK_COUNTER_ART)) {
      this.rockArt = scene.add.image(0, 0, ROCK_COUNTER_ART, 'wake').setDepth(-39).setName(ROCK_COUNTER_ART).setVisible(false);
    }
    if (kind === 'frost-bat' && registerBossEffect(scene, FROST_BAT_IMPACT_ART)) {
      this.batArt = scene.add.image(0, 0, FROST_BAT_IMPACT_ART, 'burst').setDepth(-39)
        .setName(FROST_BAT_IMPACT_ART).setVisible(false);
    }
  }

  clear(): void {
    if (this.dirty) { this.g.clear(); this.dirty = false; }
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    if (this.rockArt?.visible) this.rockArt.setVisible(false);
    if (this.batArt?.visible) this.batArt.setVisible(false);
    if (this.emberArt?.visible) this.emberArt.setVisible(false);
  }

  destroy(): void {
    this.g.destroy();
    this.ground.destroy();
    this.rockArt?.destroy();
    this.batArt?.destroy();
    this.emberArt?.destroy();
  }

  /** 실제로 내리꽂힌 자리에서 서리 파편이 퍼진 뒤 가라앉는다. */
  frostBatImpact(x: number, y: number, elapsed: number): boolean {
    const art = this.batArt;
    if (!art) return false;
    this.clear();
    const life = 390;
    if (elapsed >= life) return true;
    const progress = elapsed / life;
    art.setFrame(progress < .22 ? 'burst' : progress < .57 ? 'spread' : 'fade')
      .setPosition(x, y).setDisplaySize(FROST_BAT.rx * (1.7 + .5 * progress), FROST_BAT.ry * (1.65 + .45 * progress))
      .setAlpha(1 - progress ** 1.8).setVisible(true);
    return true;
  }

  /** 몸 뒤의 먼지와, 머리가 닿는 자리의 파편. 먼지는 지면 레이어에 깐다. */
  rockCounter(x: number, y: number, aim: { x: number; y: number }, elapsed: number, strikeMs: number, returnMs: number): boolean {
    const art = this.rockArt;
    if (!art) return false;
    this.clear();
    if (elapsed < 0 || elapsed >= strikeMs + returnMs) return true;
    if (elapsed < strikeMs) {
      const progress = elapsed / strikeMs;
      art.setFrame('wake').setPosition(x - aim.x * 40, y - aim.y * 25)
        .setRotation(Math.atan2(aim.y * VERTICAL_SPEED_RATIO, aim.x))
        .setDisplaySize(100 + 49 * progress, 50).setAlpha(Math.min(1, progress * 5)).setVisible(true);
    } else {
      const progress = (elapsed - strikeMs) / returnMs;
      art.setFrame(progress < .42 ? 'impact' : 'settle').setPosition(x + aim.x * 58, y + aim.y * 58)
        .setRotation(0).setDisplaySize(ROCK_SHELL.rx * (1.8 + .2 * progress), ROCK_SHELL.ry * (1.6 + .2 * progress))
        .setAlpha(1 - progress).setVisible(true);
    }
    return true;
  }

  /** 경량 근접 베기/할퀴기 호 (t: 0~1) */
  slash(x: number, y: number, height: number, aim: { x: number; y: number }, t: number, side: 1 | -1, reach: number): void {
    if (this.rockArt?.visible) this.rockArt.setVisible(false);
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    const g = this.g;
    if (this.dirty) { g.clear(); this.dirty = false; }
    if (g.depth !== y + 2) g.setDepth(y + 2);
    const ember = this.emberArt;
    if (ember?.visible) ember.setVisible(false);
    if (t < 0 || t >= 1) return;
    if (ember) {
      const at = reach * 0.58, size = 80 + 25 * t;
      ember.setFrame(t < 0.2 ? 'flash' : t < 0.58 ? 'spread' : 'fade')
        .setPosition(x + aim.x * at, y - height * 0.45 + aim.y * at * VERTICAL_SPEED_RATIO)
        .setRotation(Math.atan2(aim.y * VERTICAL_SPEED_RATIO, aim.x))
        .setDisplaySize(size, size * 0.67).setAlpha(1 - 0.75 * t).setVisible(true);
      if (ember.depth !== y + 2) ember.setDepth(y + 2);
      return;
    }
    this.dirty = true;
    const p = this.pal;
    const swing = Math.min(1, t / 0.34);
    const fade = t < 0.34 ? 1 : 1 - (t - 0.34) / 0.66;
    const base = Math.atan2(aim.y, aim.x);
    const cy = y - height * 0.44;
    const from = base - side * 1.05, to = from + side * 2.1 * swing;
    const steps = 10;
    const slashPoly = this.slashPoly, inkPoly = this.inkPoly, outerPts = this.outerPts;
    for (let i = 0; i <= steps; i++) {
      const a = from + (to - from) * (i / steps);
      const thick = Math.sin((i / steps) * Math.PI) * 10 + 2;
      const r0 = reach * 0.68 - thick, r1 = reach * 0.68 + thick * 0.45;
      const cos = Math.cos(a), sin = Math.sin(a) * VERTICAL_SPEED_RATIO;
      const rev = steps * 2 + 1 - i;
      const ox = x + cos * r1, oy = cy + sin * r1;
      slashPoly[i]!.x = ox; slashPoly[i]!.y = oy;
      outerPts[i]!.x = ox; outerPts[i]!.y = oy;
      slashPoly[rev]!.x = x + cos * r0; slashPoly[rev]!.y = cy + sin * r0;
      inkPoly[i]!.x = x + cos * (r1 + 3); inkPoly[i]!.y = cy + sin * (r1 + 3);
      inkPoly[rev]!.x = x + cos * (r0 - 2.5); inkPoly[rev]!.y = cy + sin * (r0 - 2.5);
    }
    g.fillStyle(p.ink, 0.48 * fade).fillPoints(inkPoly, true);
    g.fillStyle(p.main, 0.72 * fade).fillPoints(slashPoly, true);
    g.lineStyle(2, p.edge, 0.9 * fade).strokePoints(outerPts, false);
  }

  /** 슬라이드·도약 이동 시 뒤로 흐르는 속성 바람 줄 (progress: 0~1) */
  wake(x: number, y: number, height: number, aim: { x: number; y: number }, progress: number): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    const g = this.g;
    if (this.dirty) { g.clear(); this.dirty = false; }
    if (g.depth !== y - 1) g.setDepth(y - 1);
    if (progress <= 0 || progress >= 1) return;
    this.dirty = true;
    const p = this.pal;
    const nx = -aim.y, ny = aim.x;
    const fade = Math.sin(progress * Math.PI);
    for (let i = -1; i <= 1; i++) {
      const off = i * height * 0.16;
      const sx = x + nx * off - aim.x * 16, sy = y - height * 0.42 + ny * off * VERTICAL_SPEED_RATIO;
      const len = 56 + (i === 0 ? 22 : 0);
      const ex = sx - aim.x * len, ey = sy - aim.y * len * VERTICAL_SPEED_RATIO;
      g.lineStyle(4, p.ink, 0.35 * fade).lineBetween(sx, sy, ex, ey);
      g.lineStyle(2, p.main, 0.68 * fade).lineBetween(sx, sy, ex, ey);
    }
  }

  /** 떠돌이 추 공중 낙하 예고 원 (p: 0~1) */
  dropTelegraph(x: number, y: number, rx: number, ry: number, p: number, time: number): void {
    if (this.dirty) { this.g.clear(); this.dirty = false; }
    const g = this.ground.clear();
    this.groundDirty = true;
    const blink = 0.5 + 0.5 * Math.sin(time / 55);
    g.fillStyle(0x4b4280, 0.14 + 0.22 * p).fillEllipse(x, y, rx * 2 * p, ry * 2 * p);
    const shrink = 1 + 0.38 * (1 - p);
    g.lineStyle(2.5, 0xa89cff, 0.4 + 0.5 * blink).strokeEllipse(x, y, rx * 2 * shrink, ry * 2 * shrink);
    g.lineStyle(2, 0xd9d2ff, 0.7).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 떠돌이 추 낙하·바위 등딱지 지면 박치기 충격파 (t: 0~1) */
  impactRing(x: number, y: number, rx: number, ry: number, t: number): void {
    if (this.dirty) { this.g.clear(); this.dirty = false; }
    const g = this.ground;
    if (this.groundDirty) { g.clear(); this.groundDirty = false; }
    if (t < 0 || t >= 1) return;
    this.groundDirty = true;
    const p = this.pal;
    const fade = 1 - t;
    const spread = 0.65 + 0.5 * t;
    g.fillStyle(p.main, 0.2 * fade).fillEllipse(x, y, rx * 2 * spread, ry * 2 * spread);
    g.lineStyle(6, p.ink, 0.52 * fade).strokeEllipse(x, y, rx * 2 * spread, ry * 2 * spread);
    g.lineStyle(2.5, p.edge, 0.9 * fade).strokeEllipse(x, y, rx * 2 * spread, ry * 2 * spread);
  }

  /** 샘물 달팽이 껍질 방어 오라 */
  shellGuard(x: number, y: number, height: number, time: number): void {
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    const g = this.g.clear().setDepth(y + 2);
    this.dirty = true;
    const pulse = 0.6 + 0.4 * Math.sin(time / 90);
    g.lineStyle(4, this.pal.ink, 0.45).strokeCircle(x, y - height * 0.45, height * 0.52);
    g.lineStyle(2.2, this.pal.edge, 0.65 + 0.25 * pulse).strokeCircle(x, y - height * 0.45, height * 0.52);
  }
}
