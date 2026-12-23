import Phaser from 'phaser';
import { BRONZE_ART, MUD_ART, RIPPLE_FRAMES } from '../../world/bronzeArt';
import { BossEffectBursts } from '../BossEffectBursts';
import { MUD_EMERGE_ART, MUD_WAVE_ART, registerBossEffect } from '../bossEffectArt';
import { fanDirections } from '../bossPattern';
import type { EnemyShot } from '../EnemyShot';
import { waterShotTexture } from '../MonsterSprite';
import { SWAMP_MAW } from '../swampMaw';
import type { Vec } from './BossSkills';
import type { DiveCast } from './SwampMawSkills';

const EMERGE_FRAMES = ['emerge-burst', 'emerge-fall', 'emerge-splash', 'emerge-ripple'] as const;
const EMERGE_MS = 520;
const WARN = 0xffb04a;
/** 세 갈래 진흙 파도 */
const WAVE = {
  count: 3, spreadDeg: 24, forward: 42, forwardY: 28, lift: 34, lifetimeMs: 1750, speed: 470, radiusX: 30, radiusY: 26, damageScale: 0.85,
  width: 88, height: 40, riseMs: 100, crestMs: 360,
};
const WAVE_IMPACT_FRAMES = ['wave-impact', 'wave-ripple'] as const;

/** 진흙 아가리의 그림: 진흙 속을 헤엄치는 물결, 튀어 오를 자리 예고, 세 갈래 진흙 파도 */
export class SwampMawPainter {
  private readonly scene: Phaser.Scene;
  private readonly mark: Phaser.GameObjects.Graphics;
  /** 튀어 오르는 진흙과, 그 그림이 없을 때의 물결 */
  private readonly emerge?: Phaser.GameObjects.Image;
  private readonly ripple?: Phaser.GameObjects.Image;
  /** 입 앞에 모이는 진흙과, 파도가 부딪혀 흩어지는 그림 */
  private readonly gather?: Phaser.GameObjects.Image;
  private readonly impacts?: BossEffectBursts;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.mark = scene.add.graphics().setDepth(-40);
    if (registerBossEffect(scene, MUD_EMERGE_ART)) {
      this.emerge = scene.add.image(0, 0, MUD_EMERGE_ART, 'emerge-swell')
        .setOrigin(0.5, 0.84).setVisible(false).setName(MUD_EMERGE_ART);
    }
    if (registerBossEffect(scene, MUD_WAVE_ART)) {
      this.gather = scene.add.image(0, 0, MUD_WAVE_ART, 'wave-gather')
        .setOrigin(0.5).setVisible(false).setName('mud-wave-gather');
      this.impacts = new BossEffectBursts(scene, MUD_WAVE_ART);
    }
    if (scene.textures.exists(BRONZE_ART.ripple)) {
      this.ripple = scene.add.image(0, 0, BRONZE_ART.ripple, RIPPLE_FRAMES[0]).setDepth(-41).setVisible(false);
    }
  }

  clear(): void {
    this.clearMark();
    this.ripple?.setVisible(false);
    this.emerge?.setVisible(false);
    this.hideGather();
    this.impacts?.clear();
  }

  clearMark(): void {
    this.mark.clear();
  }

  hideGather(): void {
    this.gather?.setVisible(false);
  }

  /** 진흙 속을 헤엄치는 물결과, 튀어 오르기 전 번지는 범위 예고 */
  draw(cast: Readonly<DiveCast> | undefined, body: Vec, time: number): void {
    this.impacts?.update(time);
    this.clearMark();
    this.ripple?.setVisible(false);
    this.emerge?.setVisible(false);
    if (!cast) return;
    const elapsed = time - cast.at;
    if (cast.step === 'rise') this.drawEmerge(body, elapsed / EMERGE_MS);
    else if (cast.step === 'mark') this.drawWarning(body, elapsed, cast.markMs, time);
    else this.drawSwim(body, time);
  }

  /** 입 앞에 진흙이 모인다. gathered는 모인 정도 (0~1), 모으는 중이 아니면 undefined */
  drawGather({ x, y }: Vec, aim: Vec, gathered: number | undefined): void {
    this.hideGather();
    if (!this.gather || gathered === undefined || gathered < 0 || gathered >= 1) return;
    this.gather.setPosition(x + aim.x * 38, y + aim.y * 28 - WAVE.lift).setDepth(y + 2)
      .setRotation(Math.atan2(aim.y, aim.x)).setScale((38 + 41 * gathered) / this.gather.frame.width)
      .setAlpha(0.3 + 0.7 * gathered).setVisible(true);
  }

  /** 바닥을 낮게 쓸고 가는 세 갈래 진흙 파도 (사이로 피하거나 패링으로 되돌린다) */
  mudWaves(body: Vec, aim: Vec, time: number): EnemyShot[] {
    const painted = this.gather !== undefined;
    this.hideGather();
    return fanDirections(aim.x, aim.y, WAVE.count, WAVE.spreadDeg).map(d => {
      const x = body.x + d.x * WAVE.forward, y = body.y + d.y * WAVE.forwardY;
      const image = this.scene.add.image(x, y - WAVE.lift, painted ? MUD_WAVE_ART : waterShotTexture('swamp-lurker'), painted ? 'wave-rise' : undefined)
        .setName('swamp-maw-mud-wave').setOrigin(0.82, 0.58).setDisplaySize(WAVE.width, WAVE.height)
        .setRotation(Math.atan2(d.y, d.x)).setDepth(y + 1);
      const shot: EnemyShot = { image, x, y, dx: d.x, dy: d.y, expires: time + WAVE.lifetimeMs,
        speed: WAVE.speed, radiusX: WAVE.radiusX, radiusY: WAVE.radiusY, damageScale: WAVE.damageScale, yOffset: WAVE.lift };
      if (!painted) return shot;
      return { ...shot,
        animate: now => {
          const age = now - time;
          image.setFrame(age < WAVE.riseMs ? 'wave-rise' : age < WAVE.crestMs ? 'wave-crest' : 'wave-low').setDisplaySize(WAVE.width, WAVE.height);
        },
        splash: (sx, sy, now) => this.impacts?.play(WAVE_IMPACT_FRAMES, sx, sy, sy + 2, now, 350, 112, 0.64, 0.73, image.rotation),
      };
    });
  }

  private drawEmerge({ x, y }: Vec, t: number): void {
    if (!this.emerge || t < 0 || t >= 1) return;
    this.emerge.setFrame(EMERGE_FRAMES[Math.floor(t * 4)]!).setPosition(x, y).setDepth(y + 2)
      .setScale(SWAMP_MAW.dive.rx * (2.26 + 0.25 * t) / this.emerge.frame.width).setAlpha(1 - t ** 1.7).setVisible(true);
  }

  private drawWarning({ x, y }: Vec, elapsed: number, markMs: number, time: number): void {
    const g = this.mark;
    const { rx, ry, telegraphMs } = SWAMP_MAW.dive;
    const t = Math.min(1, elapsed / telegraphMs);
    if (this.emerge) {
      const swell = Phaser.Math.Clamp(elapsed / markMs, 0, 1);
      this.emerge.setFrame(swell < 0.80 ? 'emerge-swell' : 'emerge-break').setPosition(x, y).setDepth(-41)
        .setScale(rx * (1.9 + 0.36 * swell) / this.emerge.frame.width).setAlpha(0.42 + 0.55 * swell).setVisible(true);
    } else if (this.ripple) {
      this.showRipple(x, y, t < 0.35 ? 1 : 2, 0.7 + 0.3 * Math.min(1, t * 1.6));
    } else {
      g.fillStyle(0x3b2d1a, 0.35).fillEllipse(x, y, rx * 2, ry * 2);
      g.fillStyle(0x7a5c30, 0.35 + 0.25 * t).fillEllipse(x, y, rx * 2 * t, ry * 2 * t);
    }
    const blink = 0.5 + 0.5 * Math.sin(time / 60);
    g.lineStyle(4, WARN, 0.5 + 0.5 * blink).strokeEllipse(x, y, rx * 2, ry * 2);
  }

  /** 가라앉아 헤엄치는 동안 따라오는 작은 물결 */
  private drawSwim({ x, y }: Vec, time: number): void {
    if (this.ripple) {
      this.showRipple(x, y, 0, 0.45 + 0.05 * Math.sin(time / 90));
      return;
    }
    for (let i = 0; i < 3; i++) {
      const t = ((time / 420) + i / 3) % 1;
      this.mark.lineStyle(3, 0x6b5a3a, 0.55 * (1 - t)).strokeEllipse(x, y, 50 + 70 * t, 20 + 28 * t);
    }
  }

  private showRipple(x: number, y: number, frame: number, size: number): void {
    const { rx, ry } = SWAMP_MAW.dive;
    this.ripple?.setVisible(true).setPosition(x, y).setFrame(RIPPLE_FRAMES[frame])
      .setScale(rx * 2 * size / MUD_ART.ripple.w, ry * 2 * size / MUD_ART.ripple.h);
  }
}
