import type Phaser from 'phaser';
import type { Character } from '../../entities/Character';
import type { Arena } from '../bossArena';
import { DEPTH_LIGHTING } from '../../config';
import { BossEffectBursts } from '../BossEffectBursts';
import { HAWK_STONE_ART } from '../cliffHawkArt';
import { MonsterSprite } from '../MonsterSprite';
import { WALL_DESCENDER, runToEdge } from '../wallDescender';
import { DESCENDER_EFFECT, GravityPress, registerWallDescender } from '../wallDescenderArt';
import type { Vec } from './BossSkills';
import { ArtPool, WARN_DISC, WARN_RING, warnArt } from './paintKit';
import type { WallCast, WallStone } from './WallDescenderSkills';

/** 그림이 보는 보스의 지금 */
export interface WallView {
  body: Character;
  height: number;
  aim: Vec;
  cast?: Readonly<WallCast>;
  /** 땅에서 뜬 높이 */
  up: number;
  stones: readonly WallStone[];
  arena?: Arena;
  /** 땅의 y에서 벽에 붙은 몸이 뜨는 높이 */
  wallUp(y: number): number;
  opened: boolean;
}

const GROUND = -45;
const WARN = 0xb48cff;
const RED = 0xff705a;
const SHADOW = 0x15121c;
/** 벽에 붙은 진짜 몸에서 돌가루가 떨어지는 간격 */
const CRUMBS_MS = 150;

const BURSTS = {
  dust: { frames: ['dust-fade'], width: 210, ms: 380 },
  stone: { frames: ['claw-impact', 'dust-fade'], width: 220, ms: 420 },
  crumbs: { frames: ['dust-fade'], width: 96, ms: 460 },
} as const;
export type WallBurst = keyof typeof BURSTS;

/** 화면 위쪽 정보 줄 바로 아래: 이보다 위에 있으면 보이지 않는 것으로 친다 */
const POINTER = { above: 120, y: 150 } as const;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const wallDescenderArt = warnArt;

/** 벽을 내려온 자의 그림: 벽에 붙고 뛰어내리는 몸, 발톱 자국, 돌진 길, 내리꽂힐 자리, 날아오는 돌, 아지랑이, 카이렌의 중력 */
export class WallDescenderPainter {
  private readonly scene: Phaser.Scene;
  private readonly bursts: BossEffectBursts;
  private readonly gravity: GravityPress;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly rings: ArtPool;
  private readonly discs: ArtPool;
  private readonly stoneArt: ArtPool;
  private readonly scratchArt: Phaser.GameObjects.Image;
  private readonly wake: Phaser.GameObjects.Image;
  /** 아지랑이의 가짜 몸 */
  private readonly ghosts: Phaser.GameObjects.Image[] = [];
  /** 벽에 붙은 몸이 화면 위로 벗어났을 때 어디 있는지 가리키는 표시 */
  private readonly pointer: Phaser.GameObjects.Graphics;
  private crumbsAt = 0;
  private lifted = false;
  private drawn = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    registerWallDescender(scene);
    for (const bake of warnArt(scene.textures)) bake();
    this.bursts = new BossEffectBursts(scene, DESCENDER_EFFECT);
    this.gravity = new GravityPress(scene, 430);
    this.ground = scene.add.graphics().setDepth(GROUND).setName('descender-ground');
    this.rings = new ArtPool(() => scene.add.image(0, 0, WARN_RING).setDepth(GROUND).setName('descender-ring').setVisible(false));
    this.discs = new ArtPool(() => scene.add.image(0, 0, WARN_DISC).setDepth(GROUND).setName('descender-disc').setVisible(false));
    this.pointer = drawPointer(scene.add.graphics()).setDepth(DEPTH_LIGHTING + 4).setName('descender-pointer').setVisible(false);
    this.stoneArt = new ArtPool(() => scene.add.image(0, 0, HAWK_STONE_ART.key).setName('descender-stone').setVisible(false));
    this.scratchArt = scene.add.image(0, 0, DESCENDER_EFFECT, 'warn-scratch').setDepth(GROUND + 1)
      .setName('descender-scratch-warning').setVisible(false);
    this.wake = scene.add.image(0, 0, DESCENDER_EFFECT, 'lunge-wake').setDepth(GROUND + 1)
      .setName('descender-rush-wake').setVisible(false);
  }

  burst(kind: WallBurst, { x, y }: Vec, now: number): void {
    const { frames, width, ms } = BURSTS[kind];
    this.bursts.play(frames, x, y, y + 6, now, ms, width, 0.5, 0.66);
  }

  /** 앞발이 긋는 자국. 홀수 번째 타는 반대로 긋는다 */
  claw({ x, y }: Vec, aim: Vec, round: number, now: number): void {
    const { reach } = WALL_DESCENDER.claw, angle = Math.atan2(aim.y * 0.7, aim.x);
    this.bursts.play(['claw-arc'], x + aim.x * reach, y + aim.y * reach * 0.7 - 74, y + 8, now, 240, 268, 0.5, 0.5, angle + (round % 2 ? 0.7 : -0.35));
  }

  crash({ x, y }: Vec, now: number): void {
    const { rx } = WALL_DESCENDER.plunge;
    this.bursts.play(['landing-ring', 'landing-ring', 'dust-fade'], x, y, GROUND + 3, now, 520, rx * 2.2, 0.5, 0.52);
    this.bursts.play(['claw-impact', 'dust-fade'], x, y, y + 5, now, 360, rx * 1.5, 0.5, 0.7);
  }

  /** 카이렌이 무게로 누른다 */
  press({ x, y }: Vec, now: number, ms: number): void { this.gravity.start(x, y, GROUND + 2, now, ms); }

  /** 기술이 끊기거나 끝났다: 예고 그림만 지운다 */
  settle(): void {
    if (this.drawn) { this.ground.clear(); this.drawn = false; }
    for (const ghost of this.ghosts) if (ghost.visible) ghost.setVisible(false);
    this.rings.clear();
    this.discs.clear();
    this.scratchArt.setVisible(false);
    this.wake.setVisible(false);
  }

  clear(): void {
    this.settle();
    this.bursts.clear();
    this.gravity.hide();
    this.stoneArt.clear();
    this.pointer.setVisible(false);
  }

  draw(view: WallView, now: number): void {
    if (this.drawn) { this.ground.clear(); this.drawn = false; }
    this.rings.begin();
    this.discs.begin();
    this.poseBody(view, now);
    this.pointUp(view, now);
    this.drawStones(view.stones, now);
    this.scratchArt.setVisible(false);
    this.wake.setVisible(false);
    if (view.cast) this.drawCast(view, view.cast, now);
    this.drawGhosts(view, now);
    this.rings.end();
    this.discs.end();
    this.bursts.update(now);
    this.gravity.update(now);
  }

  destroy(): void {
    this.clear();
    this.bursts.destroy();
    this.gravity.destroy();
    this.ground.destroy();
    this.rings.destroy();
    this.discs.destroy();
    this.stoneArt.destroy();
    this.scratchArt.destroy();
    this.wake.destroy();
    this.pointer.destroy();
    for (const ghost of this.ghosts) ghost.destroy();
    this.ghosts.length = 0;
  }

  // ---------------------------------------------------------------- 몸

  private poseBody({ body, up, cast }: WallView, now: number): void {
    let sx = 1, sy = 1, alpha = 1;
    if (cast) {
      const elapsed = now - cast.at, beat = cast.beats[cast.round];
      const { plunge } = WALL_DESCENDER;
      if (cast.step === 'windup' && (beat?.kind === 'plunge' || beat?.kind === 'lamp') && up > plunge.up * 0.55 && beat.windupMs - elapsed > plunge.fallMs) alpha = 0;
      else if (cast.step === 'strike' && (beat?.kind === 'plunge' || beat?.kind === 'lamp')) {
        const p = clamp(elapsed / plunge.strikeMs);
        sx = 1.22 - 0.22 * p; sy = 0.74 + 0.26 * p;
      } else if (cast.step === 'windup') {
        const p = clamp(elapsed / 160);
        sx = 1 + 0.06 * p; sy = 1 - 0.07 * p;
      }
    }
    const posed = up > 0.5 || alpha < 1 || sx !== 1;
    if (!posed && !this.lifted) return;
    this.lifted = posed;
    body.sprite.setPosition(0, -up).setScale(sx, sy).setAlpha(alpha);
  }

  private pointUp({ body, cast, up }: WallView, now: number): void {
    const { scrollX, scrollY, width } = this.scene.cameras.main;
    const hidden = !!cast?.onWall && cast.step !== 'climb' && cast.skill !== 'haze' && body.y - up < scrollY + POINTER.above && up < WALL_DESCENDER.plunge.up * 0.5;
    if (this.pointer.visible !== hidden) this.pointer.setVisible(hidden);
    if (hidden) this.pointer.setPosition(Math.max(scrollX + 60, Math.min(scrollX + width - 60, body.x)), scrollY + POINTER.y + Math.sin(now / 90) * 4);
  }

  /** 아지랑이의 가짜 둘: 진짜와 같은 몸이지만 돌가루가 떨어지지 않고, 달려 나가다 흩어진다 */
  private drawGhosts({ body, cast, arena, wallUp }: WallView, now: number): void {
    const { bodies, real, order } = cast?.skill === 'haze' ? cast : {} as Partial<WallCast>;
    const { sprite } = body;
    if (!cast || !bodies || !order || !arena || !(sprite instanceof MonsterSprite) || cast.step === 'climb' || cast.step === 'open') {
      for (const ghost of this.ghosts) if (ghost.visible) ghost.setVisible(false);
      return;
    }
    let used = 0;
    bodies.forEach((spot, index) => {
      if (index === real) return;
      const turn = order.indexOf(index), ghost = this.ghosts[used] ??= sprite.createAfterimage(spot.x, spot.y).setName('descender-haze');
      used++;
      const ran = turn < cast.round || cast.step === 'recover' || cast.step === 'drop', running = turn === cast.round && cast.step === 'strike';
      if (ran) { ghost.setVisible(false); return; }
      const p = running ? clamp((now - cast.at) / WALL_DESCENDER.haze.fakeMs) : 0, mark = cast.mark ?? spot;
      const height = wallUp(spot.y) * (running ? Math.max(0, 1 - p * 2.4) : 1);
      const x = spot.x + (mark.x - spot.x) * p, y = spot.y + (mark.y - spot.y) * p;
      const facingRight = (mark.x - spot.x) >= 0;
      sprite.applyPoseAfterimage(ghost, x + Math.sin(now / 90 + index * 2) * 2, y - height, 'descender-lunge', running ? 1 : 0, facingRight)
        .clearTint().setDepth(y).setAlpha((running ? 1 - p ** 2 : 0.96));
    });
    for (let i = used; i < this.ghosts.length; i++) this.ghosts[i]!.setVisible(false);
  }

  // ---------------------------------------------------------------- 예고

  private drawCast(view: WallView, cast: Readonly<WallCast>, now: number): void {
    const { body, aim, arena, up } = view, elapsed = now - cast.at, beat = cast.beats[cast.round];
    if (cast.onWall && cast.step !== 'climb' && now - this.crumbsAt > CRUMBS_MS) {
      this.crumbsAt = now;
      this.burst('crumbs', { x: body.x + Math.sin(now) * 40, y: body.y - up * 0.35 }, now);
    }
    if (cast.step === 'strike' && (beat?.kind === 'rush' || beat?.kind === 'haze' && cast.order?.[cast.round] === cast.real)) {
      this.rushWake(body, aim, up);
    }
    if (cast.step !== 'windup' || !beat) return;
    const p = clamp(elapsed / beat.windupMs), blink = 0.5 + 0.5 * Math.sin(now / 60);
    if (beat.kind === 'claw') this.scratch(body, aim, p);
    else if (beat.kind === 'rush') this.lane(body, aim, arena ? runToEdge(arena, body, aim) : 700, p);
    else if (beat.kind === 'haze') {
      const turn = cast.order![cast.round]!, real = turn === cast.real, from = real ? body : cast.bodies![turn]!, to = cast.mark ?? from;
      const away = Math.hypot(to.x - from.x, to.y - from.y) || 1, dir = real ? aim : { x: (to.x - from.x) / away, y: (to.y - from.y) / away };
      this.lane(from, dir, arena ? runToEdge(arena, from, dir) : 700, p);
    } else if (beat.kind === 'plunge' || beat.kind === 'lamp') this.landing(body, elapsed, beat.windupMs, blink, beat.kind === 'lamp');
  }

  private scratch({ x, y }: Vec, aim: Vec, p: number): void {
    const { reach, rx, ry } = WALL_DESCENDER.claw;
    const centerX = x + aim.x * reach * 0.7, centerY = y + aim.y * reach * 0.5;
    this.discs.next().setPosition(centerX, centerY).setDisplaySize(rx * 2 * p, ry * 2 * p).setTint(0xffdf8a).setAlpha(0.07 + 0.1 * p);
    this.scratchArt.setPosition(centerX, centerY).setRotation(Math.atan2(aim.y * 0.7, aim.x))
      .setDisplaySize(rx * (1.2 + 0.8 * p), ry * 2).setAlpha(p * 0.8).setVisible(true);
  }

  private rushWake({ x, y }: Vec, aim: Vec, up: number): void {
    const alpha = 0.8 * clamp(1 - up / 120);
    if (alpha <= 0) return;
    // 원화에서 돌가루는 오른쪽 위로 향한다. 몸 뒤에 놓고 돌진 각도에 맞춘다.
    this.wake.setPosition(x - aim.x * 110, y - aim.y * 110)
      .setRotation(Math.atan2(aim.y, aim.x) + Math.PI / 6)
      .setDisplaySize(270, 145).setAlpha(alpha).setVisible(true);
  }

  /** 박차고 가로지를 길: 붉은 띠가 끝까지 차오르면 달려든다 */
  private lane({ x, y }: Vec, aim: Vec, length: number, p: number): void {
    this.drawn = true;
    const half = WALL_DESCENDER.rush.ry * 0.8, nx = -aim.y, ny = aim.x, g = this.ground;
    const strip = (reach: number, wide: number) => {
      g.beginPath().moveTo(x + nx * wide, y + ny * wide).lineTo(x + aim.x * reach + nx * wide, y + aim.y * reach + ny * wide)
        .lineTo(x + aim.x * reach - nx * wide, y + aim.y * reach - ny * wide).lineTo(x - nx * wide, y - ny * wide).closePath().fillPath();
    };
    g.fillStyle(RED, 0.1);
    strip(length, half);
    g.fillStyle(RED, 0.2);
    strip(length * p, half * 0.8);
  }

  /** 내리꽂힐 자리: 쫓는 동안은 옅은 그림자, 굳으면 테가 짙어진다 */
  private landing({ x, y }: Vec, elapsed: number, windupMs: number, blink: number, lured: boolean): void {
    const { hopMs, lockMs, rx, ry } = WALL_DESCENDER.plunge, left = windupMs - elapsed, locked = left <= lockMs;
    if (elapsed < hopMs || lured && !locked) return;
    const p = locked ? 1 - left / lockMs : 0;
    this.discs.next().setPosition(x, y).setDisplaySize(rx * 2 * (0.55 + 0.45 * p), ry * 2 * (0.55 + 0.45 * p)).setTint(SHADOW).setAlpha(0.2 + 0.3 * p);
    this.rings.next().setPosition(x, y).setDisplaySize(rx * 2, ry * 2).setTint(WARN).setAlpha(locked ? 0.6 + 0.4 * blink : 0.45);
  }

  private drawStones(stones: readonly WallStone[], now: number): void {
    this.stoneArt.begin();
    for (const { x, y, gone } of stones) {
      const art = this.stoneArt.next();
      art.setPosition(x, y - 54).setDepth(y).setScale(50 / art.width).setRotation(now / 90 + gone);
      this.discs.next().setPosition(x, y).setDisplaySize(44, 20).setTint(SHADOW).setAlpha(0.32);
    }
    this.stoneArt.end();
  }
}

/** 위를 가리키는 세 줄 발톱 자국 */
function drawPointer(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
  for (const [color, grow] of [[0x14100c, 4], [0xffd98a, 0]] as const) {
    g.fillStyle(color, grow ? 0.75 : 1);
    for (const x of [-20, 0, 20]) {
      const top = -Math.abs(x) * -0.5 - 26;
      g.fillTriangle(x - 7 - grow, 14 + grow, x + 7 + grow, 14 + grow, x, top - grow * 1.6);
    }
  }
  return g;
}
