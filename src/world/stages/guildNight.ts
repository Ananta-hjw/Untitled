import { MIREL_SUPPORT_ART, preloadBossEffect } from '../../combat/bossEffectArt';
import { preloadKayaEffects } from '../../scenes/game/systems/AllySystem';
import { GUILD_ART_EFFECTS, preloadGuildEffects } from '../../combat/guildEffectArt';
import { preloadNpcStoryActions } from '../../entities/npcStoryActions';
// 길드 습격의 밤. 등불과 목책은 별채 길드의 낮 마당과 같은 자리를 쓴다.
import type Phaser from 'phaser';
import directionUrl from '../../assets/guild/raid/raid-direction.webp?url';
import postUrl from '../../assets/maps/ferry-village/objects/lamp-post.webp?url';
import fenceUrl from '../../assets/chapter4/caravan/objects/barricade-intact.webp?url';
import { DEPTH_LIGHTING } from '../../config';
import { FLAME_ART, flameFrame, preloadFlames } from '../../combat/flameArt';
import { HUNT, goalText } from '../../combat/guildHunt';
import { defaultGuildSave, findHunt } from '../../story/guild';
import type { StageContext } from '../../scenes/game/GameContext';
import type { GuildHuntPainter, RaidApproach, RaidSide } from '../guildHuntPainter';
import { GUILD_CENTER, GUILD_DECOR_POS, GUILD_TOWN_BOUNDS } from '../guildTown';
import type { Point } from '../maps';
import { CLIMBER_DESCENT_MS } from '../shutterPainter';
import { ClimberMotion, preloadClimberMotion } from './climberMotion';
import { preloadGuildDecor } from './guildDecorArt';
import { GuildYardArt } from './guildYardArt';
import { NIGHT_GLOW, drawNightGlow } from './litNight';
import type { MapStage, StageDefinition } from './MapStage';

const ART = { post: 'guild-raid-post', fence: 'guild-raid-fence', direction: 'guild-raid-direction' };
const RING = -43;
/** 고리가 바뀔 때만 다시 그린다. 끝까지 찬 상태는 다시 켜지기 전 프레임까지 유지한다. */
const STEPS = 32;
const POST_HEIGHT = 96;
const IGNITION_MS = 460;
const SIDES: readonly RaidSide[] = ['east', 'west', 'north', 'south'];
const INWARD: Record<RaidSide, Point> = { east: { x: -1, y: 0 }, west: { x: 1, y: 0 }, north: { x: 0, y: 1 }, south: { x: 0, y: -1 } };
const LAMP_TRIM: Readonly<Record<string, number>> = {
  'lamps-paper': 0xffd0a9, 'lamps-bronze': 0xffe4aa, 'lamps-watch': 0xd6b1a1, 'lamps-lily': 0xc0dadf,
};

class RaidLamp {
  private readonly post: Phaser.GameObjects.Image;
  private readonly flame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private share = 1;
  private litAt = -Infinity;

  constructor(scene: Phaser.Scene, readonly at: Point, private readonly phase: number, tint: number) {
    const { x, y } = at;
    // 나루 등불은 왼쪽 기둥의 발이 설치점이고, 불꽃은 오른쪽 유리 안에서 타오른다.
    this.post = scene.add.image(x, y, ART.post).setOrigin(.18, .98).setDepth(y).setName('guild-raid-lamp-post');
    this.post.setScale(POST_HEIGHT / this.post.height).setTint(tint);
    const glassX = x + POST_HEIGHT * .26, glassY = y - POST_HEIGHT * .49;
    this.flame = scene.add.image(glassX, glassY, FLAME_ART, 0)
      .setOrigin(.5, 1).setDepth(y + 1).setName('guild-raid-lamp-flame');
    this.glow = scene.add.image(glassX, glassY - 8, NIGHT_GLOW).setBlendMode('ADD')
      .setDepth(DEPTH_LIGHTING + 1).setName('guild-raid-lamp-glow');
  }

  setShare(share: number, now: number): void {
    const switched = (this.share > 0) !== (share > 0);
    if (this.share <= 0 && share > 0) this.litAt = now;
    this.share = share;
    if (switched) this.update(now);
  }

  update(now: number): void {
    const { share, flame, glow } = this;
    const lit = share > 0;
    // 다시 켜는 동안에는 유리가 어둡고, 완료하는 순간에만 불이 번진다.
    flame.setVisible(lit);
    glow.setVisible(lit);
    if (!lit) return;
    const weakened = share < .99;
    const flicker = Math.sin(now / (weakened ? 47 : 140) + this.phase) * (weakened ? .12 : .035);
    const ignition = Math.max(0, 1 - (now - this.litAt) / IGNITION_MS);
    const frame = flameFrame(now, this.phase * 173);
    if (Number(flame.frame.name) !== frame) flame.setFrame(frame);
    flame.setScale((.075 + share * .105 + ignition * .11) * (1 + flicker))
      .setAlpha(.55 + share * .45);
    glow.setScale(.5 + .73 * share + .75 * ignition + flicker)
      .setAlpha(Math.min(.92, .12 + .52 * share + .3 * ignition));
  }

  destroy(): void {
    for (const part of [this.post, this.flame, this.glow]) part.destroy();
  }
}

function fenceFoot({ x, y }: Point, side: RaidSide): Point {
  const { left, top, right, bottom } = GUILD_TOWN_BOUNDS;
  switch (side) {
    case 'east': return { x: right + 13, y };
    case 'west': return { x: left - 13, y };
    case 'north': return { x, y: top - 16 };
    case 'south': return { x, y: bottom + 13 };
  }
}

class GuildNightStage implements MapStage, GuildHuntPainter {
  private readonly yard: GuildYardArt;
  private readonly lights: readonly RaidLamp[];
  private readonly fences: Phaser.GameObjects.Image[] = [];
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly markers: Record<RaidSide, Phaser.GameObjects.Image>;
  private readonly view: Phaser.Cameras.Scene2D.Camera;
  private readonly climbers: ClimberMotion;
  private readonly entry?: string;
  private drawn = '';
  private coming: readonly RaidApproach[] = [];
  private comingUntil = 0;
  private descending = false;

  constructor(ctx: StageContext) {
    const { scene } = ctx, state = ctx.guildState?.() ?? defaultGuildSave(), goal = findHunt(state.activeHunt)?.goal;
    this.entry = goal && goalText(goal).how;
    this.yard = new GuildYardArt(scene, state, true);
    this.view = scene.cameras.main;
    this.climbers = new ClimberMotion(scene);
    this.rings = scene.add.graphics().setDepth(RING).setName('guild-night-rings');
    const makeMarker = (side: RaidSide) => scene.add.image(0, 0, ART.direction)
      .setDisplaySize(66, 46).setRotation(Math.atan2(INWARD[side].y, INWARD[side].x))
      .setDepth(DEPTH_LIGHTING + 2).setName('guild-night-omen').setVisible(false);
    this.markers = { east: makeMarker('east'), west: makeMarker('west'), north: makeMarker('north'), south: makeMarker('south') };
    this.paintFence(scene);
    const tint = LAMP_TRIM[state.decor.lamps] ?? 0xe6d6c4;
    this.lights = GUILD_DECOR_POS.lamps.map((at, i) => new RaidLamp(scene, at, i, tint));
  }

  /** 넘어오는 자세의 시작점을 보여 주되, 기존 전투 영역 바깥에만 목책을 놓는다. */
  private paintFence(scene: Phaser.Scene): void {
    const { left, right, top, bottom } = GUILD_TOWN_BOUNDS;
    const add = (at: Point, side: RaidSide) => {
      const { x, y } = fenceFoot(at, side);
      this.fences.push(scene.add.image(x, y, ART.fence).setOrigin(.5, 1).setDisplaySize(88, 83)
        .setTint(0xc5c1c8).setDepth(-38).setName('guild-raid-fence'));
    };
    for (let y = top + 64; y < bottom; y += 76) {
      add({ x: left, y }, 'west');
      add({ x: right, y }, 'east');
    }
    for (let x = left + 36; x < right; x += 83) add({ x, y: bottom }, 'south');
  }

  hint(): string | undefined { return this.entry; }

  lamps(glow: readonly number[], now: number): void {
    for (const [i, lamp] of this.lights.entries()) lamp.setShare(glow[i] ?? -1, now);
    const key = glow.map(share => share >= .99 ? 'lit' : share > 0
      ? `weak${Math.round(share * STEPS)}` : `out${Math.floor((1 + share) * STEPS)}`).join();
    if (key === this.drawn) return;
    this.drawn = key;
    const g = this.rings.clear();
    for (const [i, { at: { x, y } }] of this.lights.entries()) {
      const share = glow[i] ?? -1, { heroRange, rx, ry } = HUNT.lamp;
      if (share >= .99) continue;
      if (share > 0) {
        g.fillStyle(0xde541f, .06).fillEllipse(x, y, rx * 2, ry * 2);
        g.lineStyle(2, 0xff9062, .38).strokeEllipse(x, y, rx * 2, ry * 2);
        this.traceRing(x, y, rx, ry, 1 - share, 0xff8e55);
      } else {
        g.fillStyle(0xffcf79, .09).fillEllipse(x, y, heroRange * 2, heroRange * 1.4);
        g.lineStyle(2, 0xffda99, .70).strokeEllipse(x, y, heroRange * 2, heroRange * 1.4);
        this.traceRing(x, y, heroRange, heroRange * .7, 1 + share, 0xffdc9c);
      }
    }
  }

  private traceRing(x: number, y: number, rx: number, ry: number, progress: number, color: number): void {
    const filled = Math.floor(progress * STEPS);
    if (!filled) return;
    const g = this.rings.lineStyle(5, color, .98).beginPath().moveTo(x, y - ry);
    for (let i = 1; i <= filled; i++) {
      const radians = i * Math.PI * 2 / STEPS;
      g.lineTo(x + Math.sin(radians) * rx, y - Math.cos(radians) * ry);
    }
    g.strokePath();
  }

  omen(spots: readonly RaidApproach[], now: number, ms: number): void {
    this.clearOmen(now);
    this.coming = spots;
    this.comingUntil = now + ms;
    for (const side of SIDES) this.markers[side].setVisible(spots.some(spot => spot.side === side));
    this.positionMarkers(now);
  }

  clearOmen(now: number): void {
    this.climbers.update(now);
    this.climbers.clearDescents();
    this.coming = [];
    this.descending = false;
    for (const side of SIDES) this.markers[side].setVisible(false);
  }

  climberRecoil(at: Point, now: number): void {
    const { left, right, bottom } = GUILD_TOWN_BOUNDS;
    const west = at.x - left, east = right - at.x, south = bottom - at.y;
    const side = south < Math.min(west, east) ? 'south' : west < east ? 'west' : 'east';
    this.climbers.play('recoil', at, now, fenceFoot(at, side));
  }

  private positionMarkers(now: number): void {
    // 카메라 밖에서 오는 무리는 현재 화면 가장자리에도 같은 방향으로 표시한다.
    const view = this.view.worldView, inset = 49, pulse = Math.sin(now / 125);
    for (const side of SIDES) {
      const art = this.markers[side];
      if (!art.visible) continue;
      const inward = INWARD[side], { x, y } = this.coming.find(spot => spot.side === side)!;
      const markerX = inward.x ? x + inward.x * 56 : GUILD_CENTER.x;
      const markerY = inward.y ? y + inward.y * 56 : GUILD_CENTER.y;
      art.setPosition(
        Math.max(view.x + inset, Math.min(view.right - inset, markerX)) + inward.x * pulse * 4,
        Math.max(view.y + inset, Math.min(view.bottom - inset, markerY)) + inward.y * pulse * 4,
      ).setAlpha(.84 + .14 * pulse);
    }
  }

  update(now: number): void {
    this.yard.update(now);
    for (const lamp of this.lights) lamp.update(now);
    const descentAt = this.comingUntil - CLIMBER_DESCENT_MS;
    if (this.coming.length && !this.descending && now >= descentAt) {
      this.descending = true;
      for (const spot of this.coming) {
        if (!spot.climber) continue;
        const foot = fenceFoot(spot, spot.side);
        this.climbers.play('descent', spot, descentAt, { x: foot.x, y: foot.y - 74 });
      }
    }
    this.climbers.update(now);
    this.positionMarkers(now);
  }

  destroy(): void {
    this.yard.destroy();
    this.rings.destroy();
    this.climbers.destroy();
    for (const side of SIDES) this.markers[side].destroy();
    for (const lamp of this.lights) lamp.destroy();
    for (const fence of this.fences) fence.destroy();
  }
}

export const GUILD_NIGHT_STAGE: StageDefinition<GuildNightStage> = {
  id: 'guild-night',
  preload(scene) {
    preloadNpcStoryActions(scene, 'teon', false, new Set(['guild-drum']));
    preloadGuildDecor(scene);
    preloadGuildEffects(scene, GUILD_ART_EFFECTS);
    preloadKayaEffects(scene);
    preloadBossEffect(scene, MIREL_SUPPORT_ART);
    for (const [key, url] of [[ART.post, postUrl], [ART.fence, fenceUrl], [ART.direction, directionUrl]] as const) {
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
    preloadFlames(scene);
    preloadClimberMotion(scene);
    drawNightGlow(scene);
  },
  create: ctx => new GuildNightStage(ctx),
};
