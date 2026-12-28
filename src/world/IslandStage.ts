import Phaser from 'phaser';
import type { Point } from '../combat/blade';
import { FogApparition, preloadFogEncounter } from '../story/fogApparition';
import type { QuestState } from '../story/quests';
import { cocoonsOnIsland, cocoonsReleased, mistIslandStep, mistWeaverStep, risingBoatStep, shrineLit } from '../story/chapterTwo';
import type { Interactable } from './interactables';
import ropeUrl from '../assets/maps/mist-island/rigging-rope.webp?url';
import knotUrl from '../assets/maps/mist-island/rigging-knot.webp?url';
import weaverShadowUrl from '../assets/monsters/mist-weaver/sd_idle.webp?url';
import {
  BELL_CARRY_PATH, BELL_HANG, COCOONS, GANTRY, ILLUSION_TREE, ILLUSION_WAYMARKER, ISLAND_BOAT, LANTERN_LIGHT,
  REAL_WAYMARKER, ROPE_POST, SHRINE, SHRINE_LAMP, SIA_ILLUSION, islandTexture,
  type CocoonId,
} from './mistIsland';
import {
  ISLAND_SHEETS, LANTERN_HANDHELD, SHRINE_BELL_KEY, SHRINE_LAMP_TEXTURES, placeRescuePassengers, placeSheetFrame,
  preloadMistIsland, registerMistIslandArt, rescueFrame, rescueKey,
} from './mistIslandArt';

/** 섬 위 사람 키(고치 그림의 몸 높이를 맞춘다) */
const BODY = 150;
/** 사당 종의 그림 크기 (원본 428×512) */
export const BELL_SCALE = 0.27;
/** 등불 빛이 닿아 그림자를 만드는 거리 */
const LIGHT_REACH = 560;
const COCOON_DEPTH_LIFT = 2;
const LIGHT_TEXTURE = 'island-lantern-falloff';
const ROPE = 'island-rope';
const ROPE_KNOT = 'island-rope-knot';
const WEAVER_SHADOW = 'island-weaver-shadow';
const FORK_LIGHT = { x: (REAL_WAYMARKER.x + ILLUSION_WAYMARKER.x) / 2, y: ILLUSION_WAYMARKER.y + 70 };

function ensureLanternTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(LIGHT_TEXTURE)) return;
  const texture = scene.textures.createCanvas(LIGHT_TEXTURE, 256, 256)!;
  const ctx = texture.context;
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255, 196, 106, .42)');
  gradient.addColorStop(.34, 'rgba(255, 175, 74, .21)');
  gradient.addColorStop(1, 'rgba(255, 175, 74, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  texture.refresh();
}

/** 고치가 풀린 뒤의 모습: 구출 시트가 있는 사람은 깨어난 자세, 토비는 누운 그림, 조안은 장면의 NPC가 맡는다. */
const RELEASED: Partial<Record<CocoonId, { file: string; frame?: string }>> = {
  'missing-fisher': { file: 'sit-up', frame: 'sit' },
  'herbalist-husband': { file: 'cocoon-rescue', frame: 'cocoon-awake' },
  'millers-brother': { file: 'cocoon-rescue', frame: 'cocoon-awake' },
  'martas-son-in-law': { file: 'cocoon-rescue', frame: 'cocoon-awake' },
  toby: { file: 'boat-rest' },
};

export function preloadIslandStage(scene: Phaser.Scene): void {
  preloadMistIsland(scene, true);
  preloadFogEncounter(scene);
  if (!scene.textures.exists(ROPE)) scene.load.image(ROPE, ropeUrl);
  if (!scene.textures.exists(ROPE_KNOT)) scene.load.image(ROPE_KNOT, knotUrl);
  if (!scene.textures.exists(WEAVER_SHADOW)) scene.load.image(WEAVER_SHADOW, weaverShadowUrl);
}

/**
 * 안개섬의 이야기 그림 (퀘스트 13~15): 사당 둘레의 고치(풀리면 깨어난 사람들), 종(배 위 → 갈림길 → 들보),
 * 도르래 줄, 시아의 환영, 시온이 든 등불과 그 빛이 만드는 그림자.
 * 그림자 규칙(docs/story-chapter2.md): 진짜(나무, 진짜 표지석, 고치, 짙게 뭉친 권속의 몸)에는 등불 반대쪽으로 그림자가 지고,
 * 환영(환영 표지석, 시아, 분신)에는 지지 않는다.
 */
export class IslandStage {
  readonly cocoons = new Map<CocoonId, Phaser.GameObjects.Image>();
  private bell?: Phaser.GameObjects.Image;
  private readonly rope: Phaser.GameObjects.Image;
  private readonly ropeKnot: Phaser.GameObjects.Image;
  private readonly shadows: Phaser.GameObjects.Image[] = [];
  private readonly glow: Phaser.GameObjects.Image;
  private readonly lantern?: Phaser.GameObjects.Image;
  private sia?: FogApparition;
  private bellSwing?: { start: number; angle: number };
  private lastNow = 0;
  private readonly shrineLamp: Phaser.GameObjects.Image;
  private readonly shrineGlow: Phaser.GameObjects.Image;
  private readonly passengers: Phaser.GameObjects.Image[];

  constructor(private readonly scene: Phaser.Scene, state: QuestState) {
    registerMistIslandArt(scene);
    ensureLanternTexture(scene);
    this.glow = scene.add.image(0, 0, LIGHT_TEXTURE).setDepth(-65).setBlendMode(Phaser.BlendModes.ADD).setName('island-lantern-glow');
    this.shrineGlow = scene.add.image(SHRINE_LAMP.x, SHRINE_LAMP.y + 48, LIGHT_TEXTURE)
      .setDisplaySize(230, 158).setDepth(SHRINE.y + 1).setBlendMode(Phaser.BlendModes.ADD)
      .setName('island-shrine-glow');
    this.shrineLamp = scene.add.image(SHRINE_LAMP.x, SHRINE_LAMP.y, SHRINE_LAMP_TEXTURES.unlit)
      .setOrigin(.5, 484 / 512).setScale(.1).setDepth(SHRINE.y + 2).setName('island-shrine-lamp');
    const pulley = { x: GANTRY.x + 8, y: GANTRY.y - GANTRY.width * .78 };
    const tie = { x: ROPE_POST.x - 38, y: ROPE_POST.y - 129 };
    const dx = tie.x - pulley.x, dy = tie.y - pulley.y;
    this.rope = scene.add.image(pulley.x, pulley.y, ROPE).setOrigin(0, .5)
      .setRotation(Math.atan2(dy, dx)).setDisplaySize(Math.hypot(dx, dy), 10)
      .setDepth(GANTRY.y - 1).setName(ROPE).setVisible(false);
    this.ropeKnot = scene.add.image(tie.x, tie.y, ROPE_KNOT).setOrigin(0, .42)
      .setDepth(ROPE_POST.y + 1).setName(ROPE_KNOT).setVisible(false);
    this.ropeKnot.setScale(50 / this.ropeKnot.width);
    const q13 = mistIslandStep(state), q14 = mistWeaverStep(state);
    // 섬을 둘러보는 동안은 시온이 등불을 든다. 버티기부터는 사당 기둥에 걸려 있다.
    if (q13 !== undefined) this.lantern = scene.add.image(0, 0, LANTERN_HANDHELD).setOrigin(0.5, 0.15).setScale(0.17).setName('island-lantern');
    if (cocoonsOnIsland(state)) this.placeCocoons(cocoonsReleased(state));
    // 종: 섬을 둘러보는 동안은 배 위, 고치를 찾은 뒤에는 갈림길에 내려놓고, 매단 뒤로는 들보에 걸려 있다.
    if (q13 !== undefined && q13 < 5) this.placeBell({ x: ISLAND_BOAT.x + 90, y: ISLAND_BOAT.y - 70 }, 0.2, ISLAND_BOAT.y + 1);
    else if (q13 === 5 || q14 === 0 || q14 === 1) this.placeBell(BELL_CARRY_PATH[0]);
    else if (q14 !== undefined || state['mist-weaver']?.status === 'done') this.hangBell(1);
    const boat = scene.children.getByName('village-prop-smuggler-boat') as Phaser.GameObjects.Image;
    this.passengers = risingBoatStep(state) === 0 && boat ? placeRescuePassengers(scene, boat, false) : [];
    this.sync(state);
  }

  /** 퀘스트 단계가 맵 안에서 바로 바뀔 때(갈림길 → 시아 환영 등) 필요한 소품을 동기화한다 */
  sync(state: QuestState): void {
    const lit = shrineLit(state);
    this.shrineLamp.setTexture(lit ? SHRINE_LAMP_TEXTURES.lit : SHRINE_LAMP_TEXTURES.unlit);
    this.shrineGlow.setVisible(lit);
    if (mistIslandStep(state) === 3 && !this.sia) {
      this.sia = new FogApparition(this.scene, { id: 'island-sia', ...SIA_ILLUSION, radius: 0, markerHeight: 0 } satisfies Interactable);
    }
  }

  private placeCocoons(released: boolean): void {
    const { key, frames, bodyHeight } = ISLAND_SHEETS.cocoons;
    for (const c of COCOONS) {
      const rescue = RELEASED[c.id];
      if (released && c.id === 'joan') continue;
      if (released && rescue) {
        const frame = rescue.frame ? rescueFrame(c.id, rescue.file, rescue.frame) : undefined;
        const tex = rescueKey(c.id, rescue.file);
        if (!this.scene.textures.exists(tex)) continue;
        const image = frame ? placeSheetFrame(this.scene, tex, frame, c.x, c.y, BODY / 235)
          : this.scene.add.image(c.x, c.y, tex).setOrigin(0.5, 0.85).setScale(0.42).setDepth(c.y);
        this.cocoons.set(c.id, image.setName(`island-rescued-${c.id}`));
        continue;
      }
      const frame = frames.find(f => f.name === c.id)!;
      const image = placeSheetFrame(this.scene, key, frame, c.x, c.y, BODY / bodyHeight, c.y + COCOON_DEPTH_LIFT)
        .setName(`island-cocoon-${c.id}`);
      this.cocoons.set(c.id, image);
    }
  }

  private placeBell(at: Point, scale = BELL_SCALE, depth = at.y): void {
    this.bell?.destroy();
    this.bell = this.scene.add.image(at.x, at.y, SHRINE_BELL_KEY).setOrigin(0.5, 0.95).setScale(scale).setDepth(depth).setName('island-bell');
  }

  /** 종을 들보 아래에 단다: lift 0이면 땅, 1이면 고리 높이 */
  hangBell(lift: number): void {
    const y = BELL_HANG.groundY + (BELL_HANG.hungY - BELL_HANG.groundY) * Phaser.Math.Clamp(lift, 0, 1);
    if (!this.bell) this.placeBell({ x: BELL_HANG.x, y }, BELL_SCALE, GANTRY.y - 2);
    this.bell!.setPosition(BELL_HANG.x, y).setScale(BELL_SCALE).setDepth(GANTRY.y - 2).setVisible(true);
    if (!this.bellSwing) this.bell!.setRotation(0);
    this.showRope(true);
  }

  hideBell(): void {
    this.bell?.setVisible(false);
  }

  /** 종이 흔들린다(돌풍이 들보에 닿았을 때, 종이 울릴 때) */
  swingBell(angle: number, now?: number): void {
    this.bellSwing = { start: now ?? this.lastNow, angle };
    this.bell?.setRotation(angle);
  }

  get bellPoint(): Point | undefined {
    return this.bell?.visible ? { x: this.bell.x, y: this.bell.y } : undefined;
  }

  /** 도르래에서 매듭 기둥까지 이어진 줄 */
  showRope(visible: boolean): void {
    this.rope.setVisible(visible);
    this.ropeKnot.setVisible(visible);
  }

  /** 시아의 환영이 웃으며 흩어진다 */
  dissolveSia(now: number): void {
    this.sia?.dissolve(now);
  }

  /** 고치가 이슬처럼 풀린다: 깨어난 모습으로 바꾼다 */
  releaseCocoons(): void {
    for (const image of this.cocoons.values()) image.destroy();
    this.cocoons.clear();
    this.placeCocoons(true);
  }

  /**
   * 한 프레임: 든 등불을 시온 손에 붙이고, 빛이 닿는 진짜들에 그림자를 드리운다.
   * extra는 그 밖에 그림자를 가진 몸(짙게 뭉친 권속)이다.
   */
  update(now: number, hero: Point & { facing?: number }, extra: readonly Point[] = []): void {
    this.lastNow = now;
    if (this.bellSwing && this.bell) {
      const t = Math.max(0, (now - this.bellSwing.start) / 900);
      if (t >= 1) {
        this.bellSwing = undefined;
        this.bell.setRotation(0);
      } else {
        this.bell.setRotation(this.bellSwing.angle * Math.cos(t * Math.PI * 3) * (1 - t));
      }
    }
    this.sia?.update(now);
    const light = this.lantern ? { x: hero.x + (hero.facing ?? 1) * 30, y: hero.y - 64 } : LANTERN_LIGHT;
    if (this.lantern) this.lantern.setPosition(light.x, light.y).setDepth(hero.y + 1);
    if (this.shrineGlow.visible) this.shrineGlow.setAlpha(.75 + .07 * Math.sin(now / 70) + .04 * Math.sin(now / 23));
    const ground = { x: light.x, y: light.y + (this.lantern ? 64 : 205) };
    this.paintLight(now, ground, extra);
  }

  /** 살펴보는 동안 한 광원으로 두 표지석을 비추어 차이를 바로 비교한다. */
  showForkComparison(now: number): void {
    this.lantern?.setPosition(FORK_LIGHT.x, FORK_LIGHT.y - 64).setDepth(FORK_LIGHT.y + 1);
    this.paintLight(now, FORK_LIGHT, []);
  }

  private paintLight(now: number, ground: Point, extra: readonly Point[]): void {
    const flicker = 1 + 0.05 * Math.sin(now / 90) + 0.03 * Math.sin(now / 37);
    this.glow.setPosition(ground.x, ground.y).setDisplaySize(LIGHT_REACH * 2, LIGHT_REACH * 1.25).setAlpha(0.8 * flicker);
    let index = 0;
    const cast = (x: number, y: number, key: string, width: number, height: number, frame: string): void => {
      const i = index++;
      let shadow = this.shadows[i];
      const dx = x - ground.x, dy = y - ground.y;
      const distance = Math.hypot(dx, dy * 1.6);
      if (distance > LIGHT_REACH || distance < 8) {
        if (shadow?.visible) shadow.setVisible(false);
        return;
      }
      if (!shadow) {
        shadow = this.scene.add.image(x, y, key, frame).setOrigin(.5, .94)
          .setDepth(-58).setTint(0x0c0a14).setTintMode(Phaser.TintModes.FILL).setName('island-cast-shadow');
        this.shadows[i] = shadow;
      } else if (shadow.texture.key !== key || shadow.frame.name !== frame) {
        shadow.setTexture(key, frame).setTint(0x0c0a14).setTintMode(Phaser.TintModes.FILL);
      }
      const fade = Math.sqrt(1 - distance / LIGHT_REACH);
      const length = height * (1.06 + (1 - fade) * .62) * flicker;
      shadow.setPosition(x, y).setRotation(Math.atan2(dy, dx) + Math.PI / 2)
        .setDisplaySize(width * .58, length).setAlpha(0.61 * fade);
      if (!shadow.visible) shadow.setVisible(true);
    };
    cast(REAL_WAYMARKER.x, REAL_WAYMARKER.y, islandTexture('waymarker'), 115, 200, '__BASE');
    cast(ILLUSION_TREE.x, ILLUSION_TREE.y, 'east-pass-dead-tree', 156, 260, '__BASE');
    for (const c of this.cocoons.values()) cast(c.x, c.y, c.texture.key, 90, 132, c.frame.name);
    if (this.bell?.visible) cast(this.bell.x, this.bell.y + 4, SHRINE_BELL_KEY, 110, 130, '__BASE');
    for (const p of extra) cast(p.x, p.y, WEAVER_SHADOW, 175, 225, '__BASE');
    for (let i = index; i < this.shadows.length; i++) if (this.shadows[i]?.visible) this.shadows[i]!.setVisible(false);
  }

  destroy(): void {
    this.sia?.destroy();
    this.shrineLamp.destroy();
    this.shrineGlow.destroy();
    for (const passenger of this.passengers) passenger.destroy();
    for (const image of this.cocoons.values()) image.destroy();
    this.cocoons.clear();
    this.bell?.destroy();
    this.rope.destroy();
    this.ropeKnot.destroy();
    this.shadows.forEach(shadow => shadow.destroy());
    this.glow.destroy();
    this.lantern?.destroy();
  }
}
