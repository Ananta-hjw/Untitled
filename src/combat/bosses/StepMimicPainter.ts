import type Phaser from 'phaser';
import type { Character } from '../../entities/Character';
import echoUrl from '../../assets/chapter13/effects/stone-knock-echo.webp?url';
import echoData from '../../assets/chapter13/effects/stone-knock-echo-frames.json';
import { guildEffect, preloadGuildEffects } from '../guildEffectArt';
import { STEP_MIMIC, SQUASH, type MimicStep } from '../stepMimic';
import type { Vec } from './BossSkills';
import type { MimicCast } from './StepMimicSkills';
import { ArtPool, WARN_DISC, WARN_RING, warnArt } from './paintKit';

/** 그림이 보는 보스의 지금 */
export interface MimicView {
  body: Character;
  height: number;
  aim: Vec;
  cast?: Readonly<MimicCast>;
  /** 머리 위에 띄울 걸음: 듣는 동안은 지금까지 외운 것, 치는 동안은 되돌려 칠 차례 */
  notes: readonly MimicStep[];
  phaseIndex: 0 | 1;
  opened: boolean;
}

const GROUND = -45;
const ECHO = 'mimic-echo-dust';
const SLASH = guildEffect('follow-cut');
const noteKey = (step: MimicStep): string => guildEffect(`note-${step}`);
const NOTE_NAMES = ['cut', 'roll', 'guard', 'heavy'] as const;
const [echoFrame] = echoData.frames;
/** 걸음마다의 색은 안광의 색과 같다: 금빛은 패링, 보랏빛은 회피, 붉은빛은 차지 패링. 막기는 건드리지 말라는 푸른빛 */
const COLOR: Readonly<Record<MimicStep, number>> = { cut: 0xffdf8a, roll: 0xb48cff, guard: 0x9fd6ff, heavy: 0xff705a };
const CAUGHT_MS = 260;

const clamp = (n: number) => Math.max(0, Math.min(1, n));

export function preloadStepMimicEffects(scene: Phaser.Scene): void {
  preloadGuildEffects(scene, [...NOTE_NAMES.map(name => `note-${name}`), 'follow-cut']);
  if (!scene.textures.exists(ECHO)) scene.load.image(ECHO, echoUrl);
}

/** 보스 공용 판정 고리 */
export const stepMimicArt = warnArt;

/** 흉내 내는 자의 그림: 외운 걸음의 표식, 되돌려 치는 칼과 길, 소리 고리 */
export class StepMimicPainter {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly rings: ArtPool;
  private readonly discs: ArtPool;
  private readonly dust: ArtPool;
  private readonly slash: Phaser.GameObjects.Image;
  private readonly marks: readonly Phaser.GameObjects.Image[];
  private drawn = false;
  /** 막기를 건드린 순간의 번쩍임 */
  private caughtAt = -Infinity;
  private caughtSpot: Vec = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene) {
    for (const bake of stepMimicArt(scene.textures)) bake();
    this.ground = scene.add.graphics().setDepth(GROUND).setName('mimic-ground');
    this.rings = new ArtPool(() => scene.add.image(0, 0, WARN_RING).setDepth(GROUND).setName('mimic-ring').setVisible(false));
    this.discs = new ArtPool(() => scene.add.image(0, 0, WARN_DISC).setDepth(GROUND).setName('mimic-disc').setVisible(false));
    const dust = scene.textures.get(ECHO);
    for (const { name, x, y, w, h } of echoData.frames) if (!dust.has(name)) dust.add(name, 0, x, y, w, h);
    this.dust = new ArtPool(() => scene.add.image(0, 0, ECHO, 'knock-pulse').setDepth(GROUND - 1).setName('mimic-echo-dust'));
    this.slash = scene.add.image(0, 0, SLASH).setName('mimic-slash').setVisible(false);
    this.marks = Array.from({ length: STEP_MIMIC.notes + 1 }, () => scene.add.image(0, 0, noteKey('cut')).setName('mimic-note').setVisible(false));
  }

  /** 막는 몸이 칼을 받아 냈다 */
  caught({ x, y }: Vec, aim: Vec, height: number, now: number): void {
    this.caughtAt = now;
    this.caughtSpot = { x: x + aim.x * 40, y: y - height * 0.45 };
  }

  draw(view: MimicView, now: number): void {
    if (this.drawn) { this.ground.clear(); this.drawn = false; }
    this.rings.begin();
    this.discs.begin();
    this.dust.begin();
    this.drawNotes(view, now);
    const { cast } = view;
    let slashing = false;
    if (cast?.skill === 'echo') this.drawEcho(view.body, cast, now);
    else if (cast?.skill === 'recite') slashing = this.drawBeat(view, cast, now);
    if (this.slash.visible !== slashing) this.slash.setVisible(slashing);
    const caught = (now - this.caughtAt) / CAUGHT_MS;
    if (caught >= 0 && caught < 1) {
      this.rings.next().setDepth(view.body.y + 6).setPosition(this.caughtSpot.x, this.caughtSpot.y)
        .setDisplaySize(60 + 110 * caught, 60 + 110 * caught).setTint(COLOR.guard).setAlpha(1 - caught);
    }
    this.rings.end();
    this.discs.end();
    this.dust.end();
  }

  /** 예고 그림만 지운다 */
  settle(): void {
    if (this.drawn) { this.ground.clear(); this.drawn = false; }
    this.rings.clear();
    this.discs.clear();
    this.dust.clear();
    this.slash.setVisible(false);
  }

  clear(): void {
    this.settle();
    for (const mark of this.marks) mark.setVisible(false);
  }

  destroy(): void {
    this.ground.destroy();
    this.rings.destroy();
    this.discs.destroy();
    this.dust.destroy();
    this.slash.destroy();
    for (const mark of this.marks) mark.destroy();
  }

  // ---------------------------------------------------------------- 표식

  private drawNotes({ body, height, notes, cast, opened }: MimicView, now: number): void {
    const gap = 46, shown = opened ? [] : notes, left = body.x - (shown.length - 1) * gap / 2, y = body.y - height - 72;
    const turn = cast?.skill === 'recite' && cast.step !== 'learned' ? cast.round : -1;
    this.marks.forEach((mark, i) => {
      const step = shown[i], visible = step !== undefined;
      if (mark.visible !== visible) mark.setVisible(visible);
      if (!step) return;
      const key = noteKey(step), current = i === turn;
      if (mark.texture.key !== key) mark.setTexture(key);
      mark.setPosition(left + i * gap, y - (current ? 8 + Math.sin(now / 70) * 3 : 0)).setDepth(body.y + 8)
        .setDisplaySize(current ? 45 : 34, current ? 45 : 34).setTint(COLOR[step]).setAlpha(turn >= 0 && i < turn ? 0.3 : current ? 1 : 0.85);
    });
  }

  // ---------------------------------------------------------------- 되돌려 치기

  /** 칼자국이 보이면 true */
  private drawBeat({ body, aim, height, phaseIndex }: MimicView, cast: Readonly<MimicCast>, now: number): boolean {
    const beat = cast.beats[cast.round], elapsed = now - cast.at;
    if (!beat) return false;
    if (cast.step === 'riposte' || (beat === 'cut' || beat === 'guard') && cast.step === 'strike') return this.drawCut(body, aim, height, cast, elapsed);
    const p = cast.step === 'windup' ? clamp(elapsed / STEP_MIMIC[beat].windupMs[phaseIndex]) : 1;
    if (beat === 'cut' && cast.step === 'windup') {
      const { reach, rx, ry } = STEP_MIMIC.cut;
      this.discs.next().setDepth(GROUND).setPosition(body.x + aim.x * reach * 0.8, body.y + aim.y * reach * 0.55)
        .setDisplaySize(rx * 2 * p, ry * 2 * p).setTint(COLOR.cut).setAlpha(0.06 + 0.12 * p);
    } else if (beat === 'roll' && cast.step === 'windup') {
      this.drawn = true;
      const { length, halfWidth } = STEP_MIMIC.roll, nx = -aim.y * halfWidth, ny = aim.x * halfWidth, g = this.ground;
      for (const [reach, alpha] of [[length, 0.13], [length * p, 0.24]] as const) {
        g.fillStyle(COLOR.roll, alpha).beginPath().moveTo(body.x + nx, body.y + ny).lineTo(body.x + aim.x * reach + nx, body.y + aim.y * reach + ny)
          .lineTo(body.x + aim.x * reach - nx, body.y + aim.y * reach - ny).lineTo(body.x - nx, body.y - ny).closePath().fillPath();
      }
    } else if (beat === 'heavy' && (cast.step === 'windup' || cast.step === 'strike')) {
      const { rx, ry } = STEP_MIMIC.heavy, done = cast.step === 'strike';
      this.discs.next().setDepth(GROUND).setPosition(body.x, body.y).setDisplaySize(rx * 2 * p, ry * 2 * p).setTint(COLOR.heavy).setAlpha(done ? 0.5 : 0.1 + 0.16 * p);
      this.rings.next().setDepth(GROUND).setPosition(body.x, body.y).setDisplaySize(rx * 2, ry * 2).setTint(COLOR.heavy).setAlpha(0.35 + 0.5 * p);
    } else if (beat === 'guard' && cast.step === 'windup') {
      // 칼을 받아 낼 채비: 몸 앞에 선 푸른 막
      this.rings.next().setDepth(body.y + 5).setPosition(body.x + aim.x * 34, body.y + aim.y * 18 - height * 0.42)
        .setDisplaySize(96, 150).setTint(COLOR.guard).setAlpha(0.45 + 0.3 * Math.sin(now / 80));
    }
    return false;
  }

  private drawCut({ x, y }: Vec, aim: Vec, height: number, cast: Readonly<MimicCast>, elapsed: number): boolean {
    if (cast.step !== 'strike') return false;
    const p = clamp(elapsed / STEP_MIMIC.cut.strikeMs), { reach } = STEP_MIMIC.cut;
    this.slash.setPosition(x + aim.x * reach * 0.7, y + aim.y * reach * 0.5 - height * 0.38).setDepth(y + 7)
      .setRotation(Math.atan2(aim.y * 0.7, aim.x)).setFlipY(cast.round % 2 === 1).setDisplaySize(165 + 65 * p, 178).setTint(COLOR.cut).setAlpha(1 - p * 0.45);
    return true;
  }

  // ---------------------------------------------------------------- 메아리

  private drawEcho({ x, y }: Vec, cast: Readonly<MimicCast>, now: number): void {
    const { speed, maxR, windupMs } = STEP_MIMIC.echo, elapsed = now - cast.at;
    if (cast.step === 'windup') {
      const p = clamp(elapsed / windupMs), size = 420 * (1 - p) + 60;
      this.rings.next().setDepth(GROUND).setPosition(x, y).setDisplaySize(size, size * SQUASH).setTint(COLOR.cut).setAlpha(0.3 + 0.6 * p);
      return;
    }
    if (cast.step !== 'strike') return;
    for (const ring of cast.rings!) {
      const r = (elapsed - ring.at) / 1000 * speed;
      if (r <= 0 || r >= maxR) continue;
      this.drawn = true;
      // 큰 고리를 그림으로 늘이면 빈 속까지 칠하게 되므로 선으로 그린다.
      const alpha = (ring.met ? 0.3 : 0.95) * (1 - r / maxR * 0.5);
      this.dust.next().setFrame(ring.met ? 'echo-settled' : 'knock-pulse').setPosition(x, y)
        .setDisplaySize(r * echoFrame.w / echoFrame.radiusX, r * SQUASH * echoFrame.h / echoFrame.radiusY)
        .setTint(ring.met ? 0xb4cfff : COLOR.cut).setAlpha(alpha * .56);
      this.ground.lineStyle(ring.met ? 4 : 7, ring.met ? 0xc3d4fb : COLOR.cut, alpha)
        .strokeEllipse(x, y, r * 2, r * 2 * SQUASH, 40);
    }
  }
}
