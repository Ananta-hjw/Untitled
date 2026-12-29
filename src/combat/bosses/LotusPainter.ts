import Phaser from 'phaser';
import { BossEffectBursts } from '../BossEffectBursts';
import { LOTUS_ATTACK_ART, LOTUS_REBLOOM_ART, LOTUS_VINE_ART, registerBossEffect } from '../bossEffectArt';
import { LOTUS, angleBetween, ringAt, type PetalRing } from '../lotusMother';
import type { Vec } from './BossSkills';
import type { LotusCast } from './LotusMotherSkills';

export type LotusBloom = 'bud-absorb' | 'rebloom-open' | 'rebloom-gather';

/** 그림이 보는 수련 어미의 지금 */
export interface LotusView {
  body: Vec & { sprite: { setAlpha(alpha: number): unknown } };
  cast?: Readonly<LotusCast>;
  closed: boolean;
  buds: readonly Vec[];
  ripeness: number;
  phase: 1 | 2;
}

const GROUND = -52;
const RING_PETALS = 72;
const VINES = [-0.27, 0, 0.27] as const;
const { squash } = LOTUS;
const out = (t: number): number => 1 - (1 - t) ** 3;

/** 수련 어미의 그림: 오므린 꽃, 뿌리내린 물, 덩굴 부채꼴, 꽃잎 고리와 틈, 여무는 봉오리 */
export class LotusPainter {
  private readonly height: number;
  private readonly poolG: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly bud?: Phaser.GameObjects.Image;
  private readonly blooms?: BossEffectBursts;
  private readonly whirls?: BossEffectBursts;
  private readonly petals: Phaser.GameObjects.Image[] = [];
  private readonly vines: Phaser.GameObjects.Image[] = [];
  /** 꽃잎이 벌어진 정도 (0 오므림 ~ 1 벌어짐) */
  private openness = 0;
  private drawnAt = 0;
  private poolPosKey = '';
  private groundDirty = false;
  private petalDepth = Number.NaN;

  constructor(scene: Phaser.Scene, height: number) {
    this.height = height;
    this.poolG = scene.add.graphics().setDepth(GROUND - 0.5).setName('lotus-pool');
    this.ground = scene.add.graphics().setDepth(GROUND).setName('lotus-ground');
    if (registerBossEffect(scene, LOTUS_REBLOOM_ART)) {
      this.bud = scene.add.image(0, 0, LOTUS_REBLOOM_ART, 'bud-closed').setOrigin(0.5, 0.9).setVisible(false).setName('lotus-closed');
      this.blooms = new BossEffectBursts(scene, LOTUS_REBLOOM_ART);
    }
    if (registerBossEffect(scene, LOTUS_ATTACK_ART)) {
      this.whirls = new BossEffectBursts(scene, LOTUS_ATTACK_ART);
      for (let i = 0; i < RING_PETALS; i++) {
        this.petals.push(scene.add.image(0, 0, LOTUS_ATTACK_ART, 'petal').setVisible(false).setName('lotus-ring-petal'));
      }
    }
    if (registerBossEffect(scene, LOTUS_VINE_ART)) {
      for (const _ of VINES) this.vines.push(scene.add.image(0, 0, LOTUS_VINE_ART, 'whip-load').setVisible(false).setName('lotus-vine'));
    }
  }

  draw(view: LotusView, now: number): void {
    const { body, cast, buds, ripeness } = view;
    this.blooms?.update(now);
    this.whirls?.update(now);
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    this.pool(body, now);
    if (ripeness > 0.35 && buds.length > 0) {
      this.groundDirty = true;
      for (const at of buds) this.ripening(at, (ripeness - 0.35) / 0.65, now);
    }
    this.flower(view, now);
    if (cast?.skill === 'harvest' && cast.step === 'cast' && buds.length > 0) {
      this.groundDirty = true;
      const t = (now - cast.at) / LOTUS.harvest.channelMs;
      for (const at of buds) this.thread(at, body, t, now);
    }
    const slam = cast?.skill === 'vine' && cast.aim !== undefined ? cast : undefined;
    if (slam) this.slam(body, slam, now);
    else for (const vine of this.vines) if (vine.visible) vine.setVisible(false);
    if (cast?.ring && cast.step === 'telegraph') {
      this.groundDirty = true;
      const telegraphMs = cast.skill === 'bloom' ? LOTUS.bloom.telegraphMs : LOTUS.ring.telegraphMs;
      this.gapLane(cast.ring, (now - cast.at) / telegraphMs, now);
    }
    const spread = cast?.ring && cast.step === 'spread' ? now - cast.at : undefined;
    this.ring(cast?.ring, spread, now);
    if (!this.ground.visible) this.ground.setVisible(true);
  }

  /** 그림이 없으면 false (부른 쪽이 먼지로 대신한다) */
  play(bloom: LotusBloom, x: number, y: number, now: number): boolean {
    if (!this.blooms) return false;
    if (bloom === 'rebloom-open') this.whirls?.clear();
    const absorb = bloom === 'bud-absorb';
    const duration = bloom === 'rebloom-gather' ? LOTUS.bloom.castMs : absorb ? 450 : 700;
    this.blooms.play([bloom], x, y, y + 3, now, duration, absorb ? 126 : this.height * 1.13, 0.5, 0.88);
    return true;
  }

  /** 꽃 가까이에서 파동이 생기는 순간만 보여 준다. 바깥 고리는 실제 안전 틈대로 그린다. */
  whirl(phase: 'gather' | 'spread', x: number, y: number, now: number): void {
    const charging = phase === 'gather';
    this.whirls?.play(charging ? ['whirl-gather'] : ['whirl-burst', 'whirl-fade'],
      x, y, y - 1, now, charging ? LOTUS.bloom.telegraphMs : 380, this.height * (charging ? 0.98 : 1.3));
  }

  clearWhirls(): void {
    this.whirls?.clear();
  }

  clear(): void {
    this.blooms?.clear();
    this.whirls?.clear();
    this.poolG.clear();
    this.poolPosKey = '';
    if (this.groundDirty) { this.ground.clear(); this.groundDirty = false; }
    this.bud?.setVisible(false);
    for (const image of this.petals) if (image.visible) image.setVisible(false);
    for (const image of this.vines) if (image.visible) image.setVisible(false);
  }

  /** 뿌리를 내린 얕은 샘물: 정적 바닥 타원은 한 번만 그려 DrawTape 캐시에 태우고, 동적 물결 2겹만 그린다 */
  private pool({ x, y }: Vec, now: number): void {
    const w = this.height * 1.15;
    const key = `${Math.round(x)},${Math.round(y)}`;
    if (key !== this.poolPosKey) {
      this.poolPosKey = key;
      const pg = this.poolG.clear();
      pg.fillStyle(0x3f7f86, 0.5).fillEllipse(x, y, w * 1.12, w * 0.5, 24);
      pg.fillStyle(0x6fb4b4, 0.45).fillEllipse(x, y, w * 0.86, w * 0.36, 24);
    }
    this.groundDirty = true;
    const g = this.ground;
    for (let i = 0; i < 2; i++) {
      const t = (now / 2600 + i / 2) % 1;
      g.lineStyle(2, 0xd9f3ee, 0.5 * (1 - t)).strokeEllipse(x, y, w * (0.5 + 0.62 * t), w * (0.2 + 0.3 * t), 22);
    }
  }

  /** 오므린 꽃과 벌어진 몸을 서로 바꿔 보인다. 기술을 쓰기 전에는 꽃이 움츠렸다 부푼다 */
  private flower({ body, cast, closed }: LotusView, now: number): void {
    const step = Math.min(1, Math.max(0, now - this.drawnAt) / LOTUS.open.unfoldMs);
    this.drawnAt = now;
    this.openness = Phaser.Math.Clamp(this.openness + (closed ? -step : step), 0, 1);
    if (!this.bud) return;
    body.sprite.setAlpha(this.openness);
    const isWindup = cast && (cast.step === 'cast' || cast.step === 'telegraph');
    const isBurst = cast && (cast.step === 'burst' || cast.step === 'spread');
    const windElapsed = isWindup ? Math.min(1, (now - cast.at) / 650) : 0;
    const winding = isWindup ? 0.08 * windElapsed + Math.sin((now - cast.at) / 48) * 0.045 : 0;
    const burstPop = isBurst ? Math.max(0, 1 - (now - cast.at) / 220) * 0.18 : 0;
    const jitterX = isWindup && windElapsed > 0.55 ? Math.sin(now / 24) * 3.5 : 0;
    const breath = Math.sin(now / 520) * 0.016;
    const scale = this.height * 1.02 / this.bud.frame.height * (1 + 0.16 * this.openness);
    this.bud.setPosition(body.x + jitterX, body.y + this.height * 0.09 + (isWindup ? 6 * windElapsed : 0) - burstPop * 28)
      .setDepth(body.y + 1).setVisible(this.openness < 1)
      .setAlpha(1 - this.openness)
      .setScale(scale * (1 + breath + winding + burstPop), scale * (1 - breath - winding * 1.15 + burstPop * 0.6));
  }

  /** 여물어 가는 봉오리: 고리가 조여들며 밝아진다 */
  private ripening({ x, y }: Vec, t: number, now: number): void {
    const wide = 150 - 70 * t, blink = 0.65 + 0.35 * Math.sin(now / (180 - 110 * t));
    this.ground.lineStyle(3, 0xffd86b, (0.3 + 0.6 * t) * blink).strokeEllipse(x, y, wide, wide * squash);
  }

  /** 거두는 동안 봉오리에서 어미로 흘러가는 빛 */
  private thread(from: Vec, to: Vec, t: number, now: number): void {
    const g = this.ground;
    g.lineStyle(3 + 3 * t, 0xffe6a6, 0.3 + 0.4 * t).lineBetween(from.x, from.y, to.x, to.y);
    for (let i = 0; i < 4; i++) {
      const k = (now / 700 + i / 4) % 1;
      g.fillStyle(0xfff6d6, 0.9).fillEllipse(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, 14, 9);
    }
  }

  /** 덩굴 부채꼴: 예고가 번지고, 치켜든 덩굴 셋이 바닥에 내리꽂힌다 */
  private slam({ x, y }: Vec, cast: Readonly<LotusCast>, now: number): void {
    const V = LOTUS.vine, aim = cast.aim!, elapsed = now - cast.at;
    const telegraphed = V.telegraphMs[cast.strike ? 1 : 0];
    const raised = cast.step === 'cast' ? Math.min(1, elapsed / V.castMs) : 1;
    const fallen = cast.step === 'telegraph' ? Math.max(0, (elapsed - telegraphed + 110) / 110) : cast.step === 'cast' ? 0 : 1;
    const fade = cast.step === 'burst' ? 1 - Math.max(0, elapsed / V.burstMs - 0.55) / 0.45 : cast.step === 'recover' ? 0 : 1;
    if (cast.step === 'telegraph') {
      this.groundDirty = true;
      const t = Math.min(1, elapsed / telegraphed);
      this.wedge(x, y, aim, V.halfAngle, V.reach, 0x3a1240, 0.26);
      this.wedge(x, y, aim, V.halfAngle, V.reach * t, 0xb53dff, 0.2 + 0.16 * t);
      this.outline(x, y, aim, V.halfAngle, V.reach, 0xe89eff, 0.6 + 0.4 * Math.sin(now / 60));
    } else if (cast.step === 'burst') {
      this.groundDirty = true;
      this.wedge(x, y, aim, V.halfAngle, V.reach, 0x4a3420, 0.4 * fade);
    }
    this.vines.forEach((vine, i) => {
      const angle = aim + VINES[i]!;
      const across = Math.cos(angle), down = Math.sin(angle) * squash;
      // 치켜든 때는 머리 위로 서 있다가, 떨어지며 바닥 방향으로 눕는다.
      const lift = (1 - fallen) * (0.9 + 0.1 * raised);
      const tilt = Math.atan2(down - lift * 1.5, across + (1 - fallen) * VINES[i]! * 1.2);
      const reach = V.reach * Math.hypot(across, down);
      const long = Phaser.Math.Linear(this.height * 0.95 * raised, reach, fallen);
      const flip = across < 0;
      vine.setFrame(fallen > 0.4 ? 'whip-snap' : 'whip-load').setOrigin(0.025, flip ? 0.17 : 0.83).setFlipY(flip)
        .setPosition(x, y - this.height * 0.28 * (1 - fallen)).setRotation(tilt)
        .setDepth(down < 0 && fallen > 0.4 ? y - 1 : y + 2 + i).setAlpha(raised * fade).setVisible(fade > 0);
      vine.setScale(long / vine.frame.width, Math.min(1.35, long / vine.frame.width) * (fallen > 0.4 ? 0.95 : 0.8));
    });
  }

  /** 틈이 열릴 쪽을 밝게 비춘다 */
  private gapLane({ center: { x, y }, gap, spin }: PetalRing, t: number, now: number): void {
    const R = LOTUS.ring, shown = out(Math.min(1, t * 1.6));
    this.ground.lineStyle(4, 0xff9fc6, 0.35 + 0.45 * t).strokeEllipse(x, y, 230 - 90 * t, (230 - 90 * t) * squash);
    this.wedge(x, y, gap, R.gap, R.reach * 0.78 * shown, 0xfff3d0, 0.2 + 0.08 * Math.sin(now / 90));
    this.outline(x, y, gap, R.gap, R.reach * 0.78 * shown, 0xfff3d0, 0.75);
    if (!spin) return;
    // 도는 틈: 도는 쪽으로 화살 셋
    for (let i = 1; i <= 3; i++) {
      const a = gap + Math.sign(spin) * (R.gap + 0.09 * i), r = 250;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * squash;
      const tx = -Math.sin(a) * Math.sign(spin), ty = Math.cos(a) * squash * Math.sign(spin);
      this.ground.fillStyle(0xfff3d0, 0.9 - 0.2 * i).fillTriangle(px + tx * 16, py + ty * 16, px - ty * 13, py + tx * 9, px + ty * 13, py - tx * 9);
    }
  }

  private ring(ring: PetalRing | undefined, elapsed: number | undefined, now: number): void {
    const at = ring && elapsed !== undefined ? ringAt(ring, elapsed) : undefined;
    if (!ring || !at) {
      for (const petal of this.petals) if (petal.visible) petal.setVisible(false);
      return;
    }
    const fade = Phaser.Math.Clamp((LOTUS.ring.reach - at.radius) / 160, 0, 1);
    const used = Math.min(RING_PETALS, 18 + Math.floor(at.radius / 11));
    // 72개 꽃잎이 매 프레임 서로 다른 setDepth(y)로 씬 전체 깊이 정렬을 유발하지 않도록 고리 중심 깊이에 고정한다.
    const ringDepth = ring.center.y + 1;
    const syncDepth = this.petalDepth !== ringDepth;
    if (syncDepth) this.petalDepth = ringDepth;
    for (let i = 0; i < this.petals.length; i++) {
      const petal = this.petals[i]!;
      const a = i / Math.max(1, used) * Math.PI * 2 + now / 2600;
      if (i >= used || angleBetween(a, at.gap) <= LOTUS.ring.gap) {
        if (petal.visible) petal.setVisible(false);
        continue;
      }
      const wave = Math.sin(i * 2.4 + now / 130) * 9;
      const x = ring.center.x + Math.cos(a) * (at.radius + wave), y = ring.center.y + Math.sin(a) * (at.radius + wave) * squash;
      petal.setPosition(x, y - 16 - 10 * Math.abs(Math.sin(i + now / 170)))
        .setRotation(Math.atan2(Math.cos(a) * squash, -Math.sin(a)) + Math.sin(i * 1.7 + now / 210) * 0.5)
        .setScale(0.82 + 0.3 * (i * 7 % 5) / 4).setAlpha(fade);
      if (syncDepth) petal.setDepth(ringDepth);
      if (!petal.visible) petal.setVisible(true);
    }
    this.groundDirty = true;
    const g = this.ground, segments = 28;
    for (const [width, color, alpha] of [[24, 0x7a1f4c, 0.24], [7, 0xff8fbf, 0.75]] as const) {
      g.lineStyle(width, color, alpha * fade).beginPath();
      for (let i = 0; i <= segments; i++) {
        const a = at.gap + LOTUS.ring.gap + i / segments * (Math.PI * 2 - LOTUS.ring.gap * 2);
        const x = ring.center.x + Math.cos(a) * at.radius, y = ring.center.y + Math.sin(a) * at.radius * squash;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokePath();
    }
  }

  private wedgePath(x: number, y: number, aim: number, half: number, reach: number): Phaser.GameObjects.Graphics {
    const g = this.ground.beginPath().moveTo(x, y);
    for (let i = 0; i <= 14; i++) {
      const a = aim - half + i / 14 * half * 2;
      g.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach * squash);
    }
    return g.closePath();
  }

  private wedge(x: number, y: number, aim: number, half: number, reach: number, color: number, alpha: number): void {
    this.ground.fillStyle(color, alpha);
    this.wedgePath(x, y, aim, half, reach).fillPath();
  }

  private outline(x: number, y: number, aim: number, half: number, reach: number, color: number, alpha: number): void {
    this.ground.lineStyle(3, color, alpha);
    this.wedgePath(x, y, aim, half, reach).strokePath();
  }
}
