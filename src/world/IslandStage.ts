import Phaser from 'phaser';
import type { Point } from '../combat/blade';
import { FogApparition, preloadFogEncounter } from '../story/fogApparition';
import type { QuestState } from '../story/quests';
import { cocoonsOnIsland, cocoonsReleased, mistIslandStep, mistWeaverStep, shrineLit } from '../story/chapterTwo';
import type { Interactable } from './interactables';
import {
  BELL_CARRY_PATH, BELL_HANG, COCOONS, GANTRY, ILLUSION_TREE, ISLAND_BOAT, LANTERN_LIGHT, REAL_WAYMARKER, ROPE_POST, SHRINE, SHRINE_LAMP, SIA_ILLUSION,
  type CocoonId,
} from './mistIsland';
import {
  ISLAND_SHEETS, LANTERN_HANDHELD, SHRINE_BELL_KEY, placeSheetFrame, preloadMistIsland, registerMistIslandArt, rescueFrame, rescueKey,
} from './mistIslandArt';

/** 섬 위 사람 키(고치 그림의 몸 높이를 맞춘다) */
const BODY = 150;
/** 사당 종의 그림 크기 (원본 428×512) */
export const BELL_SCALE = 0.27;
/** 등불 빛이 닿아 그림자를 만드는 거리 */
const LIGHT_REACH = 560;
const COCOON_DEPTH_LIFT = 2;

/** 고치가 풀린 뒤의 모습: 구출 시트가 있는 사람은 깨어난 자세, 토비는 누운 그림, 조안은 장면의 NPC가 맡는다. */
const RELEASED: Partial<Record<CocoonId, { file: string; frame?: string }>> = {
  'missing-fisher': { file: 'sit-up', frame: 'sit-up' },
  'herbalist-husband': { file: 'cocoon-rescue', frame: 'cocoon-awake' },
  'millers-brother': { file: 'cocoon-rescue', frame: 'cocoon-awake' },
  'martas-son-in-law': { file: 'cocoon-rescue', frame: 'cocoon-awake' },
  toby: { file: 'boat-rest' },
};

export function preloadIslandStage(scene: Phaser.Scene): void {
  preloadMistIsland(scene, true);
  preloadFogEncounter(scene);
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
  private readonly rope: Phaser.GameObjects.Graphics;
  private readonly shadows: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly lantern?: Phaser.GameObjects.Image;
  private sia?: FogApparition;
  private ropeShown = false;
  /** 사당 안 등잔의 불꽃과 그 빛 (서브 10 "사당의 등불"로 밝힌 뒤) */
  private shrineLamp?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene, state: QuestState) {
    registerMistIslandArt(scene);
    this.shadows = scene.add.graphics().setDepth(-60).setName('island-shadows');
    this.glow = scene.add.graphics().setDepth(-55).setBlendMode(Phaser.BlendModes.ADD).setName('island-lantern-glow');
    this.rope = scene.add.graphics().setDepth(GANTRY.y - 1).setName('island-rope');
    const q13 = mistIslandStep(state), q14 = mistWeaverStep(state);
    // 섬을 둘러보는 동안은 시온이 등불을 든다. 버티기부터는 사당 기둥에 걸려 있다.
    if (q13 !== undefined) this.lantern = scene.add.image(0, 0, LANTERN_HANDHELD).setOrigin(0.5, 0.15).setScale(0.17).setName('island-lantern');
    if (cocoonsOnIsland(state)) this.placeCocoons(cocoonsReleased(state));
    // 종: 섬을 둘러보는 동안은 배 위, 고치를 찾은 뒤에는 갈림길에 내려놓고, 매단 뒤로는 들보에 걸려 있다.
    if (q13 !== undefined && q13 < 5) this.placeBell({ x: ISLAND_BOAT.x + 90, y: ISLAND_BOAT.y - 70 }, 0.2, ISLAND_BOAT.y + 1);
    else if (q13 === 5 || q14 === 0 || q14 === 1) this.placeBell(BELL_CARRY_PATH[0]);
    else if (q14 !== undefined || state['mist-weaver']?.status === 'done') this.hangBell(1);
    if (shrineLit(state)) this.lightShrine();
    if (q13 === 3) this.sia = new FogApparition(scene, { id: 'island-sia', ...SIA_ILLUSION, radius: 0, markerHeight: 0 } satisfies Interactable);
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
    this.bell!.setPosition(BELL_HANG.x, y).setScale(BELL_SCALE).setDepth(GANTRY.y - 2).setVisible(true).setRotation(0);
    this.showRope(true);
  }

  hideBell(): void {
    this.bell?.setVisible(false);
  }

  /** 종이 흔들린다(돌풍이 들보에 닿았을 때, 종이 울릴 때) */
  swingBell(angle: number): void {
    this.bell?.setRotation(angle);
  }

  get bellPoint(): Point | undefined {
    return this.bell?.visible ? { x: this.bell.x, y: this.bell.y } : undefined;
  }

  /** 도르래에서 매듭 기둥까지 이어진 줄 */
  showRope(visible: boolean): void {
    if (visible === this.ropeShown) return;
    this.ropeShown = visible;
    const g = this.rope.clear();
    if (!visible) return;
    const pulley = { x: GANTRY.x + 8, y: GANTRY.y - GANTRY.width * 0.78 };
    g.lineStyle(4, 0x8a6a3c, 1).lineBetween(pulley.x, pulley.y, ROPE_POST.x - 8, ROPE_POST.y - 118);
    g.lineStyle(2, 0xd2b27a, 0.7).lineBetween(pulley.x, pulley.y - 2, ROPE_POST.x - 8, ROPE_POST.y - 120);
  }

  /** 사당 안 등잔에 불을 붙인다 (서브 10) */
  lightShrine(): void {
    this.shrineLamp ??= this.scene.add.graphics().setDepth(SHRINE.y + 1).setName('island-shrine-lamp');
  }

  get shrineLampLit(): boolean { return !!this.shrineLamp; }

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
    this.sia?.update(now);
    const light = this.lantern ? { x: hero.x + (hero.facing ?? 1) * 30, y: hero.y - 64 } : LANTERN_LIGHT;
    if (this.lantern) this.lantern.setPosition(light.x, light.y).setDepth(hero.y + 1);
    const flicker = 1 + 0.05 * Math.sin(now / 90) + 0.03 * Math.sin(now / 37);
    const glow = this.glow.clear();
    for (let i = 4; i >= 1; i--) glow.fillStyle(0xffc46a, 0.035 * flicker).fillCircle(light.x, light.y + 40, 70 * i);
    this.drawShrineLamp(now);
    const g = this.shadows.clear();
    const ground = { x: light.x, y: light.y + (this.lantern ? 64 : 205) };
    const casters: Array<Point & { size: number }> = [
      { ...REAL_WAYMARKER, size: 90 }, { ...ILLUSION_TREE, size: 90 },
      ...[...this.cocoons.values()].map(c => ({ x: c.x, y: c.y, size: 44 })),
      ...(this.bell?.visible ? [{ x: this.bell.x, y: this.bell.y + 4, size: 40 }] : []),
      ...extra.map(p => ({ ...p, size: 90 })),
    ];
    for (const c of casters) {
      const dx = c.x - ground.x, dy = (c.y - ground.y) * 1.6;
      const distance = Math.hypot(dx, dy);
      if (distance > LIGHT_REACH || distance < 8) continue;
      const fade = Math.sqrt(1 - distance / LIGHT_REACH);
      // 그림 뒤에 가려지지 않게 몸 높이보다 길게 뻗는다(멀수록 더 길고 옅다).
      const length = c.size * (2.4 + 2.2 * (1 - fade)) * flicker;
      const ux = dx / distance, uy = dy / distance / 1.6;
      g.fillStyle(0x0c0a14, 0.55 * fade);
      // 밑동에서 빛 반대쪽으로 길게 뻗는 그림자
      const w = c.size * 0.36;
      g.fillTriangle(c.x - uy * w, c.y + ux * w * 0.5, c.x + uy * w, c.y - ux * w * 0.5, c.x + ux * length, c.y + uy * length);
      g.fillEllipse(c.x + ux * length * 0.45, c.y + uy * length * 0.45, w * 1.6, w * 0.9);
    }
  }

  /** 등잔: 놋쇠 접시 위 작은 불꽃이 흔들리고, 사당 문간과 계단에 따뜻한 빛이 번진다. */
  private drawShrineLamp(now: number): void {
    const g = this.shrineLamp?.clear();
    if (!g) return;
    const { x, y } = SHRINE_LAMP;
    const flicker = 1 + 0.08 * Math.sin(now / 70) + 0.05 * Math.sin(now / 23);
    for (let i = 3; i >= 1; i--) g.fillStyle(0xffc46a, 0.1 * flicker).fillEllipse(x, y + 6 + i * 16, 80 * i, 46 * i);
    g.fillStyle(0x8a6a3c, 1).fillEllipse(x, y + 4, 22, 7);
    g.fillStyle(0xc9a25a, 1).fillEllipse(x, y + 2, 18, 5);
    const sway = Math.sin(now / 160) * 1.5;
    g.fillStyle(0xff9a3a, 0.95).fillTriangle(x - 7, y, x + 7, y, x + sway, y - 24 * flicker);
    g.fillStyle(0xfff1b0, 1).fillTriangle(x - 3.5, y, x + 3.5, y, x + sway * 0.6, y - 13 * flicker);
  }

  destroy(): void {
    this.shrineLamp?.destroy();
    for (const image of this.cocoons.values()) image.destroy();
    this.cocoons.clear();
    this.bell?.destroy();
    this.rope.destroy();
    this.shadows.destroy();
    this.glow.destroy();
    this.lantern?.destroy();
  }
}
