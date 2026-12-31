// 8장 불의 방 화면 (규칙은 story/fireRoom.ts): 화로와 석등 셋, 벽 틈의 바람, 시온이 드는 불(횃대 또는 리네아의 등불).
import type Phaser from 'phaser';
import windUrl from '../../assets/effects/sanctum-fire-room-wind.webp?url';
import windFrames from '../../assets/effects/sanctum-fire-room-wind-frames.json';
import { loadStageImage } from './frostRidge';
import { registerStageFrames } from './stageArtFrames';
import type { StageContext } from '../../scenes/game/GameContext';
import { FIRE_ROOM, FireRoom, GENTLE_WIND, SANCTUM_WIND } from '../../story/fireRoom';
import { hero, scene as narrate } from '../../story/chapterSixParts';
import type { DialogueLine } from '../../story/dialogues';
import type { Interactable } from '../interactables';
import { LANTERN_NICHE, SANCTUM_ROOMS, insideRoom, nicheGate } from '../northSanctum';
import type { Obstacle } from '../obstacles';
import { RUINS_ART } from './ruinsArt';
import { DEEP_STONE_TINT, SANCTUM_ART, SanctumFlame } from './sanctumArt';
import { actSpot, type SanctumRoomView } from './sanctumRoom';

const F = FIRE_ROOM;
const ROOM = SANCTUM_ROOMS.fire;
const ROOM_VISIBLE = { left: ROOM.left - 420, right: ROOM.right + 420, top: ROOM.top - 420, bottom: ROOM.bottom + 420 } as const;
const lampId = (i: number): string => `sanctum-lamp-${i}`;
const LAMP_FLAME_Y = -58;
const WIND_ART = 'sanctum-fire-room-wind';
const WIND_LANES = [2010, 2135, 2240, 2360, 2470] as const;

export function preloadFireRoomArt(scene: Phaser.Scene): void {
  loadStageImage(scene, WIND_ART, windUrl);
}
const SOLVED_LINES: readonly DialogueLine[] = [
  narrate('불의 방', '세 번째 석등이 켜지자 벽 틈의 세찬 바람이 잦아든다. 쇠창살이 올라간다.'),
  hero('(거센 바람이 잦아들었네.)'),
];
const TAKE_NOTE = { torch: '횃대에 불을 옮겼다 · 바람이 불면 기둥 뒤로', lantern: '리네아의 등불에 불을 옮겼다' } as const;
const WIND_NOTE = '(바람이 숨을 쉬는 것 같아. 들이쉴 때… 지금.)';
const HINT = '(기둥에 바짝 붙어 서쪽에 서면 바람이 안 닿아. 켜 둔 석등에서 다시 불을 얻어도 되고.)';

/** `solve`: 석등 셋을 켠다 / `lantern`: 켜 둔 방에서 리네아의 등불에 불을 옮긴다 / `rest`: 더 할 일이 없다 */
export type FireRoomTask = 'solve' | 'lantern' | 'rest';

export class FireRoomView implements SanctumRoomView {
  readonly room: FireRoom;
  private readonly parts: { destroy(): void }[] = [];
  private readonly lampBodies: readonly Phaser.GameObjects.Image[];
  private readonly lamps: readonly SanctumFlame[];
  private readonly brazier: SanctumFlame;
  private readonly carried: SanctumFlame;
  private readonly tool: Phaser.GameObjects.Image;
  private readonly gate: Phaser.GameObjects.Image;
  private readonly shelter: Phaser.GameObjects.Graphics;
  private readonly wind: readonly Phaser.GameObjects.Image[];
  private blocked: Obstacle[] = [];
  private spots: Interactable[] = [];
  private toldWind = false;
  private flamesActive = true;

  constructor(private readonly ctx: StageContext, private task: FireRoomTask, private readonly moved: () => void) {
    const { scene } = ctx;
    this.room = new FireRoom(task === 'solve' ? SANCTUM_WIND : GENTLE_WIND);
    if (task !== 'solve') this.room.lit.fill(true);
    const put = (key: string, x: number, y: number, depth = y) => {
      const image = scene.add.image(x, y, key).setOrigin(0.5, 1).setDepth(depth);
      this.parts.push(image);
      return image;
    };
    for (const at of F.pillars) put(SANCTUM_ART.pillar, at.x, at.y + 18, at.y).setScale(0.86);
    for (const y of [2010, 2240, 2470]) put(SANCTUM_ART.crack, F.crackX + 32, y, ROOM.bottom + 30).setScale(0.8);
    put(SANCTUM_ART.brazier, F.brazier.x, F.brazier.y);
    this.lampBodies = F.lamps.map(at => put(SANCTUM_ART.lamp, at.x, at.y));
    this.gate = put(RUINS_ART.gate, (LANTERN_NICHE.left + LANTERN_NICHE.right) / 2, LANTERN_NICHE.gateY + 22).setDisplaySize(262, 190).setTint(DEEP_STONE_TINT);
    this.brazier = new SanctumFlame(scene, 0.62, 0, 2.3).place(F.brazier.x, F.brazier.y - 46, F.brazier.y + 1);
    this.brazier.lit = true;
    this.lamps = F.lamps.map((at, i) => new SanctumFlame(scene, 0.34, 300 * i, 2).place(at.x, at.y + LAMP_FLAME_Y, at.y + 1));
    this.carried = new SanctumFlame(scene, task === 'lantern' ? 0.16 : 0.4, 150, 1.9);
    this.tool = task === 'lantern'
      ? put(SANCTUM_ART.handLantern, 0, 0).setDisplaySize(30, 52) : put(SANCTUM_ART.torch, 0, 0).setDisplaySize(13, 52);
    this.tool.setVisible(false);
    registerStageFrames(scene, WIND_ART, windFrames);
    this.shelter = scene.add.graphics().setDepth(-80);
    this.wind = WIND_LANES.map(y => scene.add.image(F.crackX - 100, y, WIND_ART, 'gust-gather')
      .setDepth(y - 6).setVisible(false).setName('sanctum-wind-lane'));
    this.parts.push(this.brazier, ...this.lamps, this.carried, this.shelter, ...this.wind);
    this.refresh();
  }

  get obstacles(): readonly Obstacle[] { return this.blocked; }
  get liveSpots(): readonly Interactable[] { return this.spots; }
  /** 불붙은 등불(횃대)을 들고 있다 */
  get carrying(): boolean { return this.room.flame; }

  /** 더 할 일이 없어졌다: 들고 있던 불을 거둔다. */
  finish(): void {
    this.task = 'rest';
    this.room.flame = false;
    this.refresh();
  }

  use(spotId: string): boolean {
    const { room } = this, lamp = F.lamps.findIndex((_, i) => lampId(i) === spotId);
    if (spotId !== 'sanctum-brazier' && lamp < 0) return false;
    if (lamp >= 0 && room.light(lamp)) {
      if (room.solved) {
        this.task = 'rest';
        room.flame = false;
        this.ctx.speak(SOLVED_LINES);
      } else this.ctx.callout('석등에 불이 옮겨붙었다');
    } else {
      room.take();
      this.ctx.callout(TAKE_NOTE[this.task === 'lantern' ? 'lantern' : 'torch']);
    }
    this.refresh();
    return true;
  }

  update(stepMs: number): void {
    const { room, ctx } = this, inside = insideRoom(ROOM, ctx.hero);
    const near = inside || insideRoom(ROOM_VISIBLE, ctx.hero);
    if (near !== this.flamesActive) {
      this.flamesActive = near;
      this.brazier.setActive(near);
      for (const lamp of this.lamps) lamp.setActive(near);
    }
    // 방이 이미 끝났고 시온이 밖(파수꾼 보스전 등)에 있으면 화면 밖 불꽃·바람 갱신을 건너뛴다.
    if (this.task === 'rest' && !near && !room.flame) return;
    const event = this.task === 'rest' ? undefined : room.step(stepMs, inside ? ctx.hero : undefined);
    const { phase, t } = room.gust, strength = this.task === 'rest' || phase === 'calm' ? 0 : phase === 'rising' ? t * 0.35 : Math.sin(Math.PI * Math.min(1, t * 1.05));
    this.brazier.update(stepMs, -strength * 0.35);
    for (const lamp of this.lamps) lamp.update(stepMs, 0);
    this.carry(stepMs, inside ? -strength : 0);
    this.drawWind(inside ? strength : 0, phase === 'gust', t);
    if (event === 'blown-out') {
      ctx.callout('바람에 불이 꺼졌다 · 켜진 불에서 다시 옮기자');
      this.refresh();
    } else if (event === 'wind-rises' && !this.toldWind) {
      this.toldWind = true;
      ctx.callout(WIND_NOTE);
    } else if (event === 'hint') ctx.callout(HINT);
  }

  destroy(): void {
    for (const part of this.parts) part.destroy();
  }

  private refresh(): void {
    const { room, task } = this, open = room.solved;
    this.lamps.forEach((lamp, i) => {
      const lit = room.lit[i]!;
      lamp.lit = lit;
      this.lampBodies[i]!.setTexture(lit ? SANCTUM_ART.lampLit : SANCTUM_ART.lamp);
    });
    this.carried.lit = room.flame;
    this.gate.setTexture(open ? RUINS_ART.gateUp : RUINS_ART.gate);
    this.blocked = [
      ...F.pillars.map(p => ({ ...p, ...F.pillarSize })), ...F.lamps.map(p => ({ x: p.x, y: p.y - 6, rx: 34, ry: 14 })),
      { x: F.brazier.x, y: F.brazier.y - 8, rx: 44, ry: 18 }, ...(open ? [] : [nicheGate(LANTERN_NICHE)]),
    ];
    this.spots = task === 'rest' ? [] : [
      ...(room.flame ? [] : [actSpot('brazier', F.brazier.x, F.brazier.y + 30, '불 옮기기', '화로', 100, 130)]),
      ...F.lamps.flatMap((at, i) => room.lit[i] === room.flame ? []
        : [{ ...actSpot('', at.x, at.y + 24, room.flame ? '불 켜기' : '불 옮기기', room.flame ? '꺼진 석등' : '켜진 석등', 92, 140), id: lampId(i) }]),
    ];
    this.moved();
  }

  /** 시온이 든 불: 바라보는 쪽 손에 붙어 다닌다. */
  private carry(stepMs: number, lean: number): void {
    const { ctx, carried, tool } = this;
    tool.setVisible(this.room.flame);
    if (!this.room.flame) return;
    const { x, y } = ctx.hero, side = ctx.heroLook.x < -0.1 ? -1 : 1, depth = ctx.heroLook.y < -0.5 ? y - 1 : y + 1;
    tool.setPosition(x + side * 30, y - 34).setDepth(depth);
    carried.place(x + side * 30, y - (this.task === 'lantern' ? 44 : 82), depth + 1).update(stepMs, lean);
  }

  private shelterDirty = false;

  /** 벽 틈에서 서쪽으로 흐르는 바람 줄기. 기둥 뒤의 가려진 자리는 바닥에 옅게 보인다. */
  private drawWind(strength: number, blowing: boolean, progress: number): void {
    const { length, halfWidth } = F.shelter;
    if (strength > 0) {
      const g = this.shelter.clear();
      for (const p of F.pillars) g.fillStyle(0xffe2a0, 0.1 * strength + (blowing ? 0.08 : 0))
        .fillEllipse(p.x - length / 2 - 14, p.y, length - 20, halfWidth * 1.7);
      this.shelterDirty = true;
    } else if (this.shelterDirty) {
      this.shelter.clear();
      this.shelterDirty = false;
    }
    this.wind.forEach((image, i) => {
      if (strength <= 0) { if (image.visible) image.setVisible(false); return; }
      const travel = Math.max(0, Math.min(1, progress * 1.15 - i * 0.055));
      const frame = blowing ? travel < 0.62 ? 'gust-cross' : 'gust-fade' : progress < 0.48 ? 'gust-gather' : 'gust-rise';
      const width = blowing ? 300 + i % 2 * 68 : 220;
      const x = F.crackX - width / 2 - (blowing ? travel * (F.crackX - ROOM.left - width) : progress * (80 + 8 * i));
      if (image.frame.name !== frame) image.setFrame(frame);
      image.setPosition(x, WIND_LANES[i]! - 12)
        .setDisplaySize(width, width * 224 / 384).setAlpha(strength * (this.task === 'lantern' ? 0.48 : 0.9))
        .setVisible(true);
    });
  }
}
