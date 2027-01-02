import { heroArmorPalette } from './armorMaterials';
import Phaser from 'phaser';
import { HERO_BLADE_WIDTH_SCALE, HERO_HURT_FEEL } from '../config';
import { heroHurtRecoil } from '../combat/hitFeel';
import { armorTexture, evictUnusedArmorTextures, hangArmorTextures, paintAhead, planArmorTextures, type ArmorFrame, type HeroSheet } from './armorAppearance';
import { attackBodyMotion } from './attackBodyMotion';
import { guardMotion, type GuardMode } from './guardMotion';
import { locomotionBodyMotion, type LocomotionGait } from './locomotion';
import type { Blade } from '../combat/blade';
import data from '../assets/hero/academy/frames.json';
import deathData from '../assets/hero/academy/death/frames.json';
import deathSheet from '../assets/hero/academy/death/collapse.webp?url';
import guardBakedData from '../assets/hero/academy/guard/guard-baked-frames.json';
import guardBakedSheet from '../assets/hero/academy/guard/guard-baked.webp?url';
import parryDeflectData from '../assets/hero/academy/parry/frames.json';
import parryDeflectSheet from '../assets/hero/academy/parry/deflect.webp?url';
import runData from '../assets/hero/academy/run/frames.json';
import runSheet from '../assets/hero/academy/run/run.webp?url';
import dodgeData from '../assets/hero/academy/dodge/frames.json';
import dodgeSheet from '../assets/hero/academy/dodge/cardinal.webp?url';
import potionData from '../assets/hero/academy/potion/frames.json';
import potionSheet from '../assets/hero/academy/potion/drink.webp?url';
import attackSideData from '../assets/hero/academy/attack-six/attack-side_frames.json';
import attackSideSheet from '../assets/hero/academy/attack-six/attack-side.webp?url';
import attackSideTransition from '../assets/hero/academy/attack-six/attack-side-transition.webp?url';
import attack2SideData from '../assets/hero/academy/attack-six/attack2-side_frames.json';
import attack2SideSheet from '../assets/hero/academy/attack-six/attack2-side.webp?url';
import attack3SideData from '../assets/hero/academy/attack-six/attack3-side_frames.json';
import attack3SideSheet from '../assets/hero/academy/attack-six/attack3-side.webp?url';
import attack1FrontData from '../assets/hero/academy/attack-six/attack1-front_frames.json';
import attack1FrontSheet from '../assets/hero/academy/attack-six/attack1-front.webp?url';
import attack2FrontData from '../assets/hero/academy/attack-six/attack2-front_frames.json';
import attack2FrontSheet from '../assets/hero/academy/attack-six/attack2-front.webp?url';
import attack3FrontData from '../assets/hero/academy/attack-six/attack3-front_frames.json';
import attack3FrontSheet from '../assets/hero/academy/attack-six/attack3-front.webp?url';
import attack1BackData from '../assets/hero/academy/attack-six/attack1-back_frames.json';
import attack1BackSheet from '../assets/hero/academy/attack-six/attack1-back.webp?url';
import attack2BackData from '../assets/hero/academy/attack-six/attack2-back_frames.json';
import attack2BackSheet from '../assets/hero/academy/attack-six/attack2-back.webp?url';
import attack3BackData from '../assets/hero/academy/attack-six/attack3-back_frames.json';
import attack3BackSheet from '../assets/hero/academy/attack-six/attack3-back.webp?url';
import shatterData from '../assets/hero/academy/shatter/frames.json';
import shatterSheet from '../assets/hero/academy/shatter/shatter.webp?url';
import iaidoData from '../assets/hero/academy/iaido/frames.json';
import iaidoSheet from '../assets/hero/academy/iaido/iaido.webp?url';
import { isAttackFollowPause } from './attackTiming';
import walkSheet from '../assets/hero/academy/unarmed/player_walk.webp?url';
import combatSheet from '../assets/hero/academy/unarmed/player_combat.webp?url';
import diagonalSheet from '../assets/hero/academy/unarmed/player_walk_diagonal.webp?url';
import weaponAtlas from '../assets/hero/weapons/atlas.json';
import weaponSheet from '../assets/hero/weapons/weapons.webp?url';
import temperedScabbard from '../assets/hero/weapons/tempered-scabbard.webp?url';
import radiantScabbard from '../assets/hero/weapons/radiant-scabbard.webp?url';
import perspectiveAtlas from '../assets/hero/weapons/perspective_atlas.json';
import perspectiveSheet from '../assets/hero/weapons/perspective.png?url';
import { weaponId, weaponLengthScale, weaponPose, type WeaponId } from './weaponPose';
import { ACTION_DURATION, attackFacingFor, cardinalPoseFacing, heroFrame, movementFacing, parryDeflectFrame, runFrame, type AttackFacing, type Facing, type HeroAction } from './heroFrames';

export const HERO_SPRITE_HEIGHT = data.height;
const POTION_TEXTURE = 'hero-academy-potion';
const SCABBARD_ART = {
  'tempered-sword': { key: 'hero-tempered-scabbard', url: temperedScabbard },
  'radiant-sword': { key: 'hero-radiant-scabbard', url: radiantScabbard },
} as const;
const scabbardArt = (weapon: WeaponId | null) =>
  weapon === 'tempered-sword' || weapon === 'radiant-sword' ? SCABBARD_ART[weapon] : undefined;
// 뒷모습 계열 원화에서 입구 기준선 끝과 기존 칼집 끝 사이의 차이(px).
const REAR_SCABBARD_TIPS: Readonly<Record<string, readonly [number, number]>> = {
  'walk-12': [-14, 22], 'walk-13': [-14, 24], 'walk-14': [-14, 22], 'walk-15': [-14, 24],
  'diagonal-8': [-6, 13], 'diagonal-9': [-2, 1], 'diagonal-10': [-12, 5], 'diagonal-11': [-8, 0],
  'diagonal-12': [7, 12], 'diagonal-13': [-13, 11], 'diagonal-14': [-9, 15], 'diagonal-15': [-12, 2],
};
const POTION_SIP_MS = 110;
const POTION_LOWER_MS = 320;
const POTION_END_MS = 510;
interface CoverFrame { name: string; x: number; y: number; w: number; h: number }
interface SpriteFrame {
  name: string; texture: string; x: number; y: number; w: number; h: number;
  originX: number; originY: number; scale: number; blade: Blade | null;
  bodyScale?: number;
  bodyScaleY?: number;
  sheathedBlade?: Blade;
  grip?: { x: number; y: number };
  gripCover?: CoverFrame & { atlasX: number; atlasY: number };
  supportGrip?: { x: number; y: number };
  supportCover?: CoverFrame;
  supportBackCover?: CoverFrame;
  weaponBehind?: boolean;
  weaponPerspective?: string;
  /** 검이 원화 스프라이트에 일체형으로 그려진 프레임(별도 무기 레이어 숨김 + 칼날 색만 장착 무기에 맞춤). */
  bakedWeapon?: boolean;
}
const FRAMES = new Map<string, SpriteFrame>([
  ...data.frames.filter(f => f.texture !== 'hero-academy-attack-down' && f.texture !== 'hero-academy-attack-up'),
  ...deathData.frames,
  ...parryDeflectData.frames,
  ...runData.frames,
  ...dodgeData.frames,
  ...potionData.frames,
  ...shatterData.frames,
  // Match the walking body height while keeping the equipped blade at its authored length.
  ...[...attackSideData.frames, ...attack2SideData.frames, ...attack3SideData.frames]
    .map(frame => ({ ...frame, bodyScale: 0.96 })),
  ...attack1FrontData.frames,
  ...attack2FrontData.frames,
  ...attack3FrontData.frames,
  ...[...attack1BackData.frames, ...attack2BackData.frames, ...attack3BackData.frames]
    .map(frame => ({ ...frame, bodyScale: 0.95 })),
  ...iaidoData.frames.map(frame => ({ ...frame, bodyScale: 0.96 })),
  ...guardBakedData.frames.map(frame => ({ ...frame, bodyScale: 0.96 })),
].map((f) => [f.name, f]));

const BASE_PALETTE_SHEETS = new Set([
  'hero-academy-parry-deflect', 'hero-academy-dodge-cardinal', 'hero-academy-combat',
]);
const WEAPON_META = new Map(weaponAtlas.frames.map(entry => [entry.name, entry]));
const PERSPECTIVE_META = new Map(perspectiveAtlas.frames.map(entry => [entry.name, entry]));
const ARMOR_FRAMES = new Map<string, ArmorFrame[]>();
for (const frame of FRAMES.values()) {
  const list = ARMOR_FRAMES.get(frame.texture) ?? [];
  list.push(frame);
  ARMOR_FRAMES.set(frame.texture, list);
}
for (const frame of FRAMES.values()) {
  const cover = frame.gripCover;
  if (cover) ARMOR_FRAMES.get(frame.texture)?.push({ ...cover, x: cover.atlasX, y: cover.atlasY, detail: true });
}

/** 검이 몸과 함께 그려진 자세가 있는 원화 */
const BAKED_WEAPON_SHEETS = new Set([...ARMOR_FRAMES].filter(([, frames]) => frames.some(f => f.bakedWeapon)).map(([key]) => key));
const REAR_SCABBARD_SHEETS = new Set([
  'hero-academy-parry-deflect', 'hero-academy-dodge-cardinal', 'hero-academy-run',
]);
/** 미리 칠하는 차례: 걷고 달리고 막고 베는 그림이 먼저, 물약과 쓰러짐은 나중 */
const PAINT_LAST = ['hero-academy-iaido', 'hero-academy-potion', 'hero-academy-death'];
const PAINT_FIRST = [
  'hero-academy-walk', 'hero-academy-run', 'hero-academy-guard-baked', 'hero-academy-parry-deflect',
  'hero-academy-dodge-cardinal',
  'hero-academy-attack-side6', 'hero-academy-attack-side-transition', 'hero-academy-attack2-side6', 'hero-academy-attack3-side6',
  'hero-academy-attack-front6', 'hero-academy-attack2-front6', 'hero-academy-attack3-front6',
  'hero-academy-diagonal',
];
const PAINT_ORDER = [...PAINT_FIRST, ...[...ARMOR_FRAMES.keys()].filter(key => ![...PAINT_FIRST, ...PAINT_LAST].includes(key)), ...PAINT_LAST];

/** 시온의 원화 */
const SHEET_URLS: Record<string, string> = {
  [POTION_TEXTURE]: potionSheet,
  'hero-academy-death': deathSheet,
  'hero-academy-dodge-cardinal': dodgeSheet,
  'hero-academy-attack-side6': attackSideSheet,
  'hero-academy-attack-side-transition': attackSideTransition,
  'hero-academy-attack2-side6': attack2SideSheet,
  'hero-academy-attack3-side6': attack3SideSheet,
  'hero-academy-attack-front6': attack1FrontSheet,
  'hero-academy-attack2-front6': attack2FrontSheet,
  'hero-academy-attack3-front6': attack3FrontSheet,
  'hero-academy-attack-back6': attack1BackSheet,
  'hero-academy-attack2-back6': attack2BackSheet,
  'hero-academy-attack3-back6': attack3BackSheet,
  'hero-academy-shatter': shatterSheet,
  'hero-academy-iaido': iaidoSheet,
  'hero-academy-walk': walkSheet,
  'hero-academy-combat': combatSheet,
  'hero-academy-diagonal': diagonalSheet,
  'hero-academy-guard-baked': guardBakedSheet,
  'hero-academy-parry-deflect': parryDeflectSheet,
  'hero-academy-run': runSheet,
};

/** 이 차림으로 원화 한 장을 어떻게 칠하는지 */
function heroSheet(key: string, weapon: WeaponId | null, armorStage: number): HeroSheet {
  return {
    key, frames: ARMOR_FRAMES.get(key)!, url: SHEET_URLS[key],
    palette: heroArmorPalette(armorStage) ?? (BASE_PALETTE_SHEETS.has(key) ? 'base-match' : undefined),
    weapon: BAKED_WEAPON_SHEETS.has(key) || (scabbardArt(weapon) && REAR_SCABBARD_SHEETS.has(key)) ? weapon : undefined,
  };
}
/** 이 차림에 쓰는 그림 모두 (먼저 쓰일 것부터) */
const heroSheets = (weapon: WeaponId | null, armorStage: number): HeroSheet[] =>
  PAINT_ORDER.filter(key => key in SHEET_URLS).map(key => heroSheet(key, weapon, armorStage));

/** 축하 카드 미리보기용 정면 시온(`walk-0`) 텍스처 키를 돌려준다. */
export function heroPreviewWalkTexture(scene: Phaser.Scene, stage: number): string {
  const baseKey = 'hero-academy-walk';
  const frames = ARMOR_FRAMES.get(baseKey);
  if (!frames || !scene.textures.exists(baseKey)) return baseKey;
  const palette = heroArmorPalette(stage);
  if (palette) return armorTexture(scene, { key: baseKey, frames, palette });
  armorTexture(scene, { key: baseKey, frames });
  const tex = scene.textures.get(baseKey);
  const f0 = FRAMES.get('walk-0');
  if (f0 && !tex.has('walk-0')) tex.add('walk-0', 0, f0.x, f0.y, f0.w, f0.h);
  return baseKey;
}

/** 시온의 그림을 부르고, 입을 차림대로 칠하는 일을 맵을 불러오는 동안 먼저 시작한다. */
export function preloadHeroSprite(scene: Phaser.Scene, weapon: string | undefined, armorStage: number): void {
  const art = { ...SHEET_URLS, 'hero-weapons': weaponSheet, 'hero-weapons-perspective': perspectiveSheet };
  for (const [key, url] of Object.entries(art)) if (!scene.textures.exists(key)) scene.load.image(key, url);
  for (const { key, url } of Object.values(SCABBARD_ART)) if (!scene.textures.exists(key)) scene.load.image(key, url);
  planArmorTextures(scene, heroSheets(weaponId(weapon), armorStage));
}

/** Clean body frames and detachable weapons share measured foot, hand and blade anchors. */
export class HeroSprite extends Phaser.GameObjects.Container {
  readonly anims = { timeScale: 1 };
  flipX = false;
  private readonly image: Phaser.GameObjects.Image;
  private readonly weaponBack: Phaser.GameObjects.Image;
  private readonly weaponFront: Phaser.GameObjects.Image;
  private readonly supportHand: Phaser.GameObjects.Image;
  private weapon: WeaponId | null = 'wooden-sword';
  /** 방어구 4부위가 공유하는 외형 단계 (0, 1, 3, 5). */
  private armorStage = 0;
  private dressed = false;
  /** 이 차림으로 칠해 둔 그림의 이름 (원화의 이름으로 찾는다) */
  private readonly painted = new Map<string, string>();
  private animation: HeroAction = 'idle';
  private facing: Facing = 'down';
  private attackFacing: AttackFacing = 'right';
  private time = 0;
  private finished = false;
  private moving = false;
  private frame!: SpriteFrame;
  private guarding = false;
  private guardMode: GuardMode = 'guard';
  private guardWindowPhase: 'perfect' | 'imperfect' | 'none' = 'none';
  private parryTier: 1 | 2 | 3 = 1;
  private guardTime = 0;
  private guardRecoilAt = -Infinity;
  private attackWeaponBehind = false;
  private weaponAlpha = 1;
  private attackSwordAngle = 0;
  private gait: LocomotionGait = 'idle';
  private speedRatio = 0;
  private locomotionTime = 0;
  private runStartAt = -Infinity;
  private runStopAt = -Infinity;
  private hurtRecoilElapsed = -1;
  private hurtRecoilDuration: number = HERO_HURT_FEEL.recoilMs;
  private hurtRecoilDirX = 1;
  private hurtRecoilHeavy = false;
  private potionElapsed = Infinity;
  /** 7단 발도 전용 자세: 웅크림(crouch) → 돌파 잔심(follow) → 납도(sheath) */
  private iaidoStance: 'none' | 'crouch' | 'follow' | 'sheath' = 'none';
  private shatterPose?: 0 | 1 | 2;
  private lastPartOrder = -1;

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    for (const f of FRAMES.values()) {
      const texture = scene.textures.get(f.texture);
      if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
      const cover = f.gripCover;
      if (cover && !texture.has(cover.name)) texture.add(cover.name, 0, cover.atlasX, cover.atlasY, cover.w, cover.h);
    }
    const weapons = scene.textures.get('hero-weapons');
    for (const f of weaponAtlas.frames) if (!weapons.has(f.name)) weapons.add(f.name, 0, f.x, f.y, f.w, f.h);
    if (scene.textures.exists('hero-weapons-perspective')) {
      const persp = scene.textures.get('hero-weapons-perspective');
      for (const f of perspectiveAtlas.frames) if (!persp.has(f.name)) persp.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
    this.weaponBack = scene.add.image(0, 0, 'hero-weapons', 'wooden-sword-grip');
    this.weaponFront = scene.add.image(0, 0, 'hero-weapons', 'wooden-sword-blade');
    this.image = scene.add.image(0, 0, 'hero-academy-walk', 'walk-0');
    this.supportHand = scene.add.image(0, 0, 'hero-academy-walk', 'walk-0').setVisible(false);
    this.add(this.parts);
    this.applyFrame();
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.paintNext);
    this.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.paintNext));
  }

  private readonly paintNext = (): void => paintAhead(this.scene);

  /** 든 검과 갑옷 외형 단계(방어구 4부위가 함께 도달한 0, 1, 3, 5)를 한 번에 갈아입는다. */
  wear(weapon: string | undefined, armorStage: number): void {
    const next = weaponId(weapon), stage = Math.max(0, Math.floor(armorStage));
    const changed = next !== this.weapon || stage !== this.armorStage || !this.dressed;
    this.weapon = next;
    this.armorStage = stage;
    if (!changed) { this.applyWeapon(); return; }
    this.painted.clear();
    // 막기·회피·공격 자세를 처음 보일 때 멈칫하지 않도록, 이 차림의 그림을 먼저 쓰일 것부터 미리 칠해 둔다.
    const nextSheets = heroSheets(next, stage);
    planArmorTextures(this.scene, nextSheets);
    // 맵에 막 들어왔을 때는 화면이 아직 어두우니, 불러오는 동안 칠한 것을 한꺼번에 올린다.
    if (!this.dressed) hangArmorTextures(this.scene);
    this.dressed = true;
    this.applyFrame();
    const keep = new Set<string>([this.image.texture.key]);
    for (const s of nextSheets) {
      const tint = s.weapon && s.weapon !== 'iron-sword' ? s.weapon : undefined;
      keep.add(s.palette || tint ? `${s.key}-${s.palette ?? 'base'}${tint ? `-${tint}` : ''}` : s.key);
    }
    evictUnusedArmorTextures(this.scene, keep);
  }

  play(key: string): this {
    const name = key.slice(key.lastIndexOf('-') + 1) as HeroAction;
    if (!['idle', 'walk', 'attack1', 'attack2', 'attack3', 'dodge', 'death'].includes(name)) return this;
    if (name !== 'idle') this.potionElapsed = Infinity;
    if (name.startsWith('attack') || name === 'dodge' || name === 'death') {
      this.guarding = false;
      this.guardMode = 'guard';
      this.guardRecoilAt = -Infinity;
      this.guardTime = 0;
    }
    this.animation = name;
    this.time = 0;
    this.finished = false;
    this.applyFrame();
    return this;
  }

  setMovement(dx: number, dy: number): void {
    if (this.animation !== 'idle' && this.animation !== 'walk') return;
    const next = movementFacing(dx, dy, this.facing, this.moving);
    this.moving = Math.abs(dx) + Math.abs(dy) >= 0.001;
    if (this.moving) this.potionElapsed = Infinity;
    if (next !== this.facing) { this.facing = next; this.time = 0; }
    this.attackFacing = attackFacingFor(this.facing, this.flipX ? -1 : 1);
    this.applyFrame();
  }

  get equippedWeapon(): WeaponId | null { return this.weapon; }

  get currentArmorStage(): number { return this.armorStage; }

  get lookDirection(): Facing { return this.facing; }

  get isGuarding(): boolean { return this.guarding; }

  /** 회복은 씬에서 바로 처리한다. 시온이 제자리에 설 때만 병을 드는 자세를 겹쳐 보여 준다. */
  showPotionDrink(): void {
    if (this.animation !== 'idle' || this.moving || this.guarding || this.iaidoStance !== 'none' || this.hurtRecoilElapsed >= 0) return;
    this.potionElapsed = 0;
    this.applyFrame();
  }

  getGuardSupportPoint(): { x: number; y: number } | undefined {
    const f = this.frame, palm = f.supportGrip;
    if (!this.guarding || !palm) return undefined;
    return this.image.getWorldTransformMatrix().transformPoint(palm.x - f.originX * f.w, palm.y - f.originY * f.h);
  }

  setGuarding(active: boolean): void {
    if (this.animation === 'death' || this.guarding === active) return;
    this.guarding = active;
    if (active) this.potionElapsed = Infinity;
    this.guardTime = 0;
    if (!active) {
      this.guardRecoilAt = -Infinity;
      this.guardMode = 'guard';
    }
    this.applyFrame();
  }

  /** 일반 막기·차지 패링 충전·차지 패링 방출 상태를 반영한다. */
  setGuardMode(mode: GuardMode): void {
    if (this.guardMode === mode) return;
    const prev = this.guardMode;
    this.guardMode = mode;
    if (mode === 'charging' || (mode === 'guard' && prev === 'deflect')) {
      this.guardTime = 0;
      if (mode === 'guard') this.guardRecoilAt = -Infinity;
    }
    if (this.guarding) this.applyFrame();
  }

  /** 일반 막기 창의 정밀 패링('perfect') · 불완전 막기('imperfect') 구간 시각 구분. */
  setGuardWindowPhase(phase: 'perfect' | 'imperfect' | 'none'): void {
    if (this.guardWindowPhase === phase) return;
    this.guardWindowPhase = phase;
    if (this.guarding && this.guardMode === 'guard') this.applyFrame();
  }

  /** 정밀 패링·연속 패링·파훼 단수(1·2·3단)에 따라 서로 다른 튕겨내기 모션을 선택한다. */
  setParryTier(tier: number): void {
    const next: 1 | 2 | 3 = tier <= 1 ? 1 : tier >= 3 ? 3 : 2;
    if (this.parryTier === next) return;
    this.parryTier = next;
    if (this.guarding && this.guardMode === 'deflect') this.applyFrame();
  }

  /** 패링·막기로 충격을 받아낸 순간 검과 상체에 짧은 반동을 준다. */
  triggerGuardRecoil(): void {
    this.guardRecoilAt = this.guardTime;
    this.applyFrame();
  }

  /** 막지 못하고 정통으로 맞았을 때 상체가 뒤로 젖혀지며 찌그러졌다 복구되는 반동을 준다. */
  triggerHurtRecoil(dirX: number, heavy = false): void {
    if (this.animation === 'death') return;
    this.potionElapsed = Infinity;
    this.hurtRecoilElapsed = 0;
    this.hurtRecoilDuration = heavy ? HERO_HURT_FEEL.heavyRecoilMs : HERO_HURT_FEEL.recoilMs;
    this.hurtRecoilDirX = dirX < 0 ? -1 : 1;
    this.hurtRecoilHeavy = heavy;
    this.applyFrame();
  }

  clearHurtRecoil(): void {
    if (this.hurtRecoilElapsed < 0) return;
    this.hurtRecoilElapsed = -1;
    this.applyFrame();
  }

  /** 이동 상태(대기·걷기·달리기)와 출발·정지 이벤트를 절차적 신체 탄성에 반영한다. */
  setLocomotion(gait: LocomotionGait, speedRatio: number, started = false, stopped = false): void {
    this.gait = gait;
    this.speedRatio = speedRatio;
    if (started) this.runStartAt = this.locomotionTime;
    if (stopped) this.runStopAt = this.locomotionTime;
  }

  setAttackFacing(facing: AttackFacing): void {
    this.attackFacing = facing;
    this.facing = facing;
    this.applyFrame();
  }

  setShatterPose(pose?: 0 | 1 | 2): void {
    if (this.shatterPose === pose) return;
    this.shatterPose = pose;
    this.applyFrame();
  }

  /** 7단 발도 전용 웅크림 / 돌파 잔심 / 납도 자세 전환. */
  setIaidoStance(mode: 'none' | 'crouch' | 'follow' | 'sheath', facing?: AttackFacing): void {
    if (facing) {
      this.attackFacing = facing;
      this.facing = facing;
    }
    if (this.iaidoStance === mode && !facing) return;
    this.iaidoStance = mode;
    if (mode !== 'none') {
      this.guarding = false;
      this.potionElapsed = Infinity;
    }
    this.applyFrame();
  }

  setFlipX(flip: boolean): this {
    this.flipX = flip;
    this.applyFrame();
    return this;
  }

  setWeapon(id: string | undefined): void { this.wear(id, this.armorStage); }

  setArmorStage(stage: number): void { this.wear(this.weapon ?? undefined, stage); }

  setTint(color: number): this { for (const part of this.parts) part.setTint(color); return this; }
  setTintMode(mode: Phaser.TintModes): this { for (const part of this.parts) part.setTintMode(mode); return this; }
  clearTint(): this { for (const part of this.parts) part.clearTint(); return this; }
  private get supportHandInFront(): boolean {
    return false;
  }
  /** 뒤쪽 이동 원화에서 칼집 몸통이 드러난 자세만 새 칼집을 겹친다. */
  private get scabbardTip(): readonly [number, number] | undefined {
    return scabbardArt(this.weapon) ? REAR_SCABBARD_TIPS[this.frame?.name] : undefined;
  }

  private get parts(): Phaser.GameObjects.Image[] {
    if (this.scabbardTip) return [this.image, this.weaponBack, this.supportHand, this.weaponFront];
    if ((!this.guarding || this.guardMode === 'deflect') && this.frame?.gripCover) return [this.image, this.weaponBack, this.supportHand, this.weaponFront];
    if (this.guardWeaponBehind || this.attackWeaponBehind) return [this.weaponBack, this.weaponFront, this.image, this.supportHand];
    return this.supportHandInFront ? [this.weaponBack, this.image, this.weaponFront, this.supportHand]
      : [this.weaponBack, this.image, this.supportHand, this.weaponFront];
  }

  get guardWeaponBehind(): boolean {
    if (this.guarding) {
      if (this.guardMode === 'deflect') return cardinalPoseFacing(this.facing) === 'up';
      return !!this.frame?.weaponBehind;
    }
    return this.animation === 'walk' && this.gait === 'run' && !!this.frame?.weaponBehind;
  }

  get isInFollowPause(): boolean {
    return this.animation.startsWith('attack') && isAttackFollowPause(Number(this.animation.at(-1)) - 1, this.time);
  }

  get activeAttackFacing(): AttackFacing { return this.attackFacing; }

  private bX = NaN;
  private bY = NaN;
  private bSx = NaN;
  private bSy = NaN;
  private bAng = NaN;
  private bPx = NaN;
  private bPy = NaN;
  private bIx = NaN;
  private bIy = NaN;
  private bIsx = NaN;
  private bIsy = NaN;
  private bIr = NaN;
  private bFrame = '';
  private bWeap: WeaponId | null = null;
  private bWx = NaN;
  private bWy = NaN;
  private bWr = NaN;
  private bWsx = NaN;
  private bWsy = NaN;
  private bladeCache: Blade = { base: { x: 0, y: 0 }, tip: { x: 0, y: 0 } };

  getBlade(): Blade {
    const f = this.frame;
    const p = this.parentContainer;
    const px = p ? p.x : 0, py = p ? p.y : 0;
    const img = this.image, wf = this.weaponFront;
    if (
      this.bX === this.x && this.bY === this.y && this.bSx === this.scaleX && this.bSy === this.scaleY &&
      this.bAng === this.angle && this.bPx === px && this.bPy === py &&
      this.bIx === img.x && this.bIy === img.y && this.bIsx === img.scaleX && this.bIsy === img.scaleY && this.bIr === img.rotation &&
      this.bFrame === f.name && this.bWeap === this.weapon &&
      this.bWx === wf.x && this.bWy === wf.y && this.bWr === wf.rotation &&
      this.bWsx === wf.scaleX && this.bWsy === wf.scaleY
    ) {
      return { base: { x: this.bladeCache.base.x, y: this.bladeCache.base.y }, tip: { x: this.bladeCache.tip.x, y: this.bladeCache.tip.y } };
    }
    this.bX = this.x; this.bY = this.y; this.bSx = this.scaleX; this.bSy = this.scaleY;
    this.bAng = this.angle; this.bPx = px; this.bPy = py;
    this.bIx = img.x; this.bIy = img.y; this.bIsx = img.scaleX; this.bIsy = img.scaleY; this.bIr = img.rotation;
    this.bFrame = f.name; this.bWeap = this.weapon;
    this.bWx = wf.x; this.bWy = wf.y; this.bWr = wf.rotation;
    this.bWsx = wf.scaleX; this.bWsy = wf.scaleY;
    if (!this.weapon || !f.blade) {
      const pt = f.blade?.base ?? { x: f.originX * f.w, y: f.h };
      const point = this.image.getWorldTransformMatrix().transformPoint(pt.x - f.originX * f.w, pt.y - f.originY * f.h);
      this.bladeCache = { base: { x: point.x, y: point.y }, tip: { x: point.x, y: point.y } };
    } else if (f.bakedWeapon) {
      const m = this.image.getWorldTransformMatrix();
      const ox = f.originX * f.w, oy = f.originY * f.h;
      const base = m.transformPoint(f.blade.base.x - ox, f.blade.base.y - oy);
      const tip = m.transformPoint(f.blade.tip.x - ox, f.blade.tip.y - oy);
      this.bladeCache = { base: { x: base.x, y: base.y }, tip: { x: tip.x, y: tip.y } };
    } else {
      const matrix = this.weaponFront.getWorldTransformMatrix();
      const persp = this.frame.weaponPerspective;
      const meta = (persp === 'down' || persp === 'up') ? PERSPECTIVE_META.get(`${this.weapon}-${persp}`) : undefined;
      if (meta) {
        const base = matrix.transformPoint(0, 0);
        const tip = matrix.transformPoint(0, persp === 'down' ? meta.bladeLength : -meta.bladeLength);
        this.bladeCache = { base: { x: base.x, y: base.y }, tip: { x: tip.x, y: tip.y } };
      } else {
        const base = matrix.transformPoint(0, 0);
        const tip = matrix.transformPoint(weaponAtlas.bladeLength, 0);
        this.bladeCache = { base: { x: base.x, y: base.y }, tip: { x: tip.x, y: tip.y } };
      }
    }
    return { base: { x: this.bladeCache.base.x, y: this.bladeCache.base.y }, tip: { x: this.bladeCache.tip.x, y: this.bladeCache.tip.y } };
  }

  spawnGhost(x: number, y: number, depth: number, tint: number, alpha: number,
    reuse?: Phaser.GameObjects.Container): Phaser.GameObjects.Container {
    const ghost = reuse ?? this.scene.add.container();
    ghost.setPosition(x, y).setDepth(depth).setAlpha(alpha).setActive(true).setVisible(true)
      .setScale(this.scaleX, this.scaleY).setAngle(this.angle);
    this.parts.forEach((part, i) => {
      const copy = reuse ? ghost.getAt(i) as Phaser.GameObjects.Image : this.scene.add.image(0, 0, part.texture.key, part.frame.name);
      copy.setTexture(part.texture.key, part.frame.name).setPosition(part.x, part.y)
        .setOrigin(part.originX, part.originY).setScale(part.scaleX, part.scaleY)
        .setRotation(part.rotation).setAlpha(part.alpha).setTint(tint).setVisible(part.visible);
      if (!reuse) ghost.add(copy);
    });
    return ghost;
  }

  /**
   * 그림을 deltaMs만큼 진행한다. 씬이 게임 시계의 흐름(느린 화면·히트스톱·일시정지 반영)으로 부른다.
   * 실제 시간으로 진행하면 느린 화면에서 공격 그림이 타격 시점보다 먼저 끝나 공격이 빗나간다.
   */
  advance(delta: number): void {
    if (!this.active) return;
    if (this.animation === 'death' && this.finished) return;
    const loop = this.animation === 'idle' || this.animation === 'walk';
    const clamped = Math.max(0, Math.min(delta, 50));
    if (this.potionElapsed < POTION_END_MS) this.potionElapsed += clamped;
    this.locomotionTime += clamped;
    if (this.guarding) this.guardTime += clamped;
    if (this.hurtRecoilElapsed >= 0) {
      this.hurtRecoilElapsed += clamped;
      if (this.hurtRecoilElapsed >= this.hurtRecoilDuration) this.hurtRecoilElapsed = -1;
    }
    this.time += clamped * (loop ? this.anims.timeScale : 1);
    let complete = false;
    if (!loop && this.time + 1e-6 >= ACTION_DURATION[this.animation as keyof typeof ACTION_DURATION] && !this.finished) {
      this.finished = true;
      complete = this.animation !== 'dodge' && this.animation !== 'death';
    }
    this.applyFrame();
    if (complete) this.emit(Phaser.Animations.Events.ANIMATION_COMPLETE);
  }

  private applyFrame(): void {
    const attacking = this.animation.startsWith('attack');
    const iaido = this.iaidoStance !== 'none' && this.animation !== 'death';
    const running = !this.guarding && !iaido && this.animation === 'walk' && this.gait === 'run';
    const guardDir = cardinalPoseFacing(this.facing);
    const guardPoseName = (this.guardMode === 'deflect' || this.guardMode === 'unboundRelease')
      ? parryDeflectFrame(this.facing, this.guardMode === 'unboundRelease' ? 3 : this.parryTier)
      : (this.guardMode === 'charging' || this.guardMode === 'chargeReady')
        ? (guardDir === 'down' ? 'guard-charge-front' : guardDir === 'up' ? 'guard-charge-back' : 'guard-charge-side')
        : (guardDir === 'down' ? 'guard-baked-front' : guardDir === 'up' ? 'guard-baked-back' : 'guard-baked-side');
    const iaidoDir = cardinalPoseFacing(this.attackFacing);
    const iaidoPoseKey = this.iaidoStance === 'sheath' ? 'crouch' : this.iaidoStance;
    const iaidoFrameName = iaido
      ? (iaidoDir === 'down' ? `iaido-front-${iaidoPoseKey}`
        : iaidoDir === 'up' ? `iaido-back-${iaidoPoseKey}`
        : `iaido-side-${iaidoPoseKey}`)
      : undefined;
    const shatter = this.shatterPose !== undefined && this.animation !== 'death';
    const shatterDir = iaidoDir === 'up' ? 'back' : iaidoDir === 'down' ? 'front' : 'side';
    const drinking = !iaido && !shatter && this.potionElapsed < POTION_END_MS;
    const drinkDir = guardDir === 'up' ? 'back' : guardDir === 'down' ? 'front' : 'side';
    const drinkPose = this.potionElapsed < POTION_SIP_MS ? 'raise' : this.potionElapsed < POTION_LOWER_MS ? 'sip' : 'lower';
    const frame = FRAMES.get((shatter ? `shatter-${shatterDir}-${this.shatterPose}` : undefined)
      ?? iaidoFrameName
      ?? (drinking ? `potion-${drinkDir}-${drinkPose}` : undefined)
      ?? (this.guarding ? guardPoseName
      : running ? runFrame(this.facing, this.time)
        : heroFrame(this.animation, attacking ? this.attackFacing : this.facing, this.time)))!;
    const mirrored = shatter || iaido ? this.attackFacing.includes('left')
      : this.guarding ? this.facing.includes('left')
      : attacking ? this.attackFacing.includes('left')
        : (drinking ? drinkDir === 'side' : running || this.animation === 'dodge' || this.animation === 'death') && this.facing.includes('left');
    this.frame = frame;
    let bodyAngle = 0, scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0;
    if (shatter) {
      this.weaponAlpha = 1;
      this.attackSwordAngle = 0;
    } else if (iaido) {
      const side = iaidoDir === 'left' ? -1 : iaidoDir === 'right' ? 1 : 0;
      if (this.iaidoStance === 'crouch') {
        // 7단 발도 준비 웅크림 포즈: 전용 원화 비율을 해치지 않는 선에서 전방 응축 기울기만 더한다.
        bodyAngle = side * 0.055;
        scaleX = 1.03;
        scaleY = 0.96;
        offsetX = -side * 3;
        offsetY = 3;
        this.weaponAlpha = 1;
        this.attackSwordAngle = 0;
      } else if (this.iaidoStance === 'sheath') {
        // 납도('찰칵!') 포즈: 칼을 칼집에 꽂아 넣으며 중심을 정갈하게 세워 여운을 준다.
        bodyAngle = -side * 0.02;
        scaleX = 1;
        scaleY = 1.01;
        offsetX = -side * 2;
        offsetY = 0;
        this.weaponAlpha = 1;
        this.attackSwordAngle = 0;
      } else {
        // 적 뒤편 돌파 직후 전용 잔심 포즈: 착지 반동만 가볍게 얹어 원화 실루엣을 선명히 유지한다.
        bodyAngle = side * 0.035;
        scaleX = 1.02;
        scaleY = 0.98;
        offsetX = side * 3;
        offsetY = 1;
        this.weaponAlpha = 1;
        this.attackSwordAngle = 0;
      }
    } else if (this.guarding) {
      const guardRecoil = this.guardRecoilAt >= 0 ? this.guardTime - this.guardRecoilAt : undefined;
      const gm = guardMotion(this.guardTime, this.facing, guardRecoil, this.guardMode, this.parryTier);
      const side = this.facing.includes('left') ? -1 : this.facing.includes('right') ? 1 : 0;
      const isPerfectGuard = this.guardMode === 'guard' && this.guardWindowPhase === 'perfect';
      const isImperfectGuard = this.guardMode === 'guard' && this.guardWindowPhase === 'imperfect';
      const isChargeHold = this.guardMode === 'charging' || this.guardMode === 'chargeReady';
      const isUnbound = this.guardMode === 'unboundRelease';
      // 직관적 방어 실루엣 보정(전용 양손 막기·차지 가드 원화 비율을 해치지 않는 절제된 탄성):
      // - 정밀 패링(0~170ms): 상체를 전방으로 단단히 싣고 철벽 방어 자세 강조
      // - 불완전 막기(171~300ms): 중심이 살짝 풀리며 정밀 구간 경과를 즉각 전달
      // - 차지 충전: 전용 웅크림 원화에 가벼운 응축 떨림 / 차지 방출: 전방으로 강하게 밀어냄
      bodyAngle = gm.bodyAngle + (isPerfectGuard ? side * 0.045 : isImperfectGuard ? -side * 0.03 : 0);
      scaleX = gm.scaleX * (isPerfectGuard ? 1.03 : isChargeHold ? 1.02 : 1);
      scaleY = gm.scaleY * (isPerfectGuard ? 0.97 : isChargeHold ? 0.98 : 1);
      offsetX = isPerfectGuard ? side * 4 : isUnbound ? side * 7 : isChargeHold ? -side * 3 : 0;
      offsetY = gm.offsetY + (isPerfectGuard ? 2 : isChargeHold ? 1.5 : 0);
      this.weaponAlpha = 1;
      this.attackSwordAngle = isPerfectGuard ? 0.22 : isImperfectGuard ? -0.14 : isChargeHold ? 0.14 : 0;
    } else if (attacking) {
      const stage = Number(this.animation.at(-1)) - 1;
      const am = attackBodyMotion(stage, this.time, this.attackFacing);
      bodyAngle = am.bodyAngle;
      scaleX = am.scaleX;
      scaleY = am.scaleY;
      offsetX = am.offsetX;
      offsetY = am.offsetY;
      this.weaponAlpha = am.weaponAlpha;
      this.attackSwordAngle = am.swordAngleOffset;
    } else if (!drinking && (this.animation === 'idle' || this.animation === 'walk')) {
      const effectiveGait: LocomotionGait = this.animation === 'walk'
        ? (this.gait === 'idle' ? 'walk' : this.gait)
        : 'idle';
      const lm = locomotionBodyMotion({
        gait: effectiveGait,
        facing: this.facing,
        speedRatio: this.animation === 'walk' ? Math.max(0.35, this.speedRatio) : 0,
        elapsedMs: this.locomotionTime,
        startElapsedMs: this.runStartAt >= 0 ? this.locomotionTime - this.runStartAt : undefined,
        stopElapsedMs: this.runStopAt >= 0 ? this.locomotionTime - this.runStopAt : undefined,
      });
      bodyAngle = lm.bodyAngle;
      scaleX = lm.scaleX;
      scaleY = lm.scaleY;
      offsetY = lm.offsetY;
      this.weaponAlpha = 1;
      this.attackSwordAngle = 0;
    } else {
      this.weaponAlpha = 1;
      this.attackSwordAngle = 0;
    }
    if (this.hurtRecoilElapsed >= 0 && this.animation !== 'death') {
      const hr = heroHurtRecoil(this.hurtRecoilElapsed, this.hurtRecoilDuration, this.hurtRecoilDirX, this.hurtRecoilHeavy);
      bodyAngle += hr.bodyAngle;
      scaleX *= hr.scaleX;
      scaleY *= hr.scaleY;
      offsetX += hr.offsetX;
      offsetY += hr.offsetY;
    }
    this.setRotation(bodyAngle);
    const bodyScale = frame.scale * (frame.bodyScale ?? 1);
    let texture = this.painted.get(frame.texture);
    // 옷을 입기 전(wear)에는 화면에 그리지 않으니 원화의 이름만 빌린다. 내려 둔 원화를 괜히 다시 올리지 않게.
    if (!this.dressed) texture = frame.texture;
    else if (texture === undefined) this.painted.set(frame.texture, texture = armorTexture(this.scene, heroSheet(frame.texture, this.weapon, this.armorStage)));
    if (this.image.texture.key !== texture || this.image.frame.name !== frame.name) {
      this.image.setTexture(texture, frame.name);
    }
    this.image.setOrigin(frame.originX, frame.originY)
      .setPosition(offsetX, offsetY)
      .setScale(bodyScale * (mirrored ? -1 : 1) * scaleX, bodyScale * scaleY * (frame.bodyScaleY ?? 1));
    this.applyWeapon();
  }

  private applyWeapon(): void {
    if (this.animation === 'death' || this.frame?.bakedWeapon) {
      if (this.weaponBack.visible) this.weaponBack.setVisible(false);
      if (this.weaponFront.visible) this.weaponFront.setVisible(false);
      if (this.supportHand.visible) this.supportHand.setVisible(false);
      return;
    }
    const shatter = this.shatterPose !== undefined;
    const attacking = shatter || ((this.animation.startsWith('attack') || this.iaidoStance !== 'none') && !this.guarding);
    this.attackWeaponBehind = attacking && !shatter && this.attackFacing === 'up';
    const sheathTip = this.scabbardTip;
    const order = sheathTip ? 4 : ((!this.guarding || this.guardMode === 'deflect') && this.frame?.gripCover) ? 0
      : (this.guardWeaponBehind || this.attackWeaponBehind) ? 1
        : this.supportHandInFront ? 2 : 3;
    if (order !== this.lastPartOrder) {
      this.lastPartOrder = order;
      for (const part of this.parts) this.bringToTop(part);
    }
    this.supportHand.setVisible(false);
    this.weaponFront.setVisible(!!this.weapon).setAlpha(this.weaponAlpha);
    const pose = weaponPose(this.frame);
    const f = this.frame;
    const persp = !this.guarding && (f.weaponPerspective === 'down' || f.weaponPerspective === 'up') ? f.weaponPerspective : undefined;
    this.weaponBack.setVisible(!!this.weapon && !pose.sheathed).setAlpha(this.weaponAlpha);
    if (!this.weapon) return;
    const lengthScale = weaponLengthScale(this.weapon);
    let { base, tip } = pose.blade;
    if (this.guarding && (f.grip || this.guardMode === 'deflect')) {
      // A small settling motion keeps the blade and hilt rigid around the actual fist.
      // 원본 검이 왼쪽 위(tip.x < base.x)를 향하는 포즈(guard-back, parry-deflect-front-2 등)만 회전 각도 부호를 반전해 반동 방향을 맞춘다.
      const guardRecoil = this.guardRecoilAt >= 0 ? this.guardTime - this.guardRecoilAt : undefined;
      const rawAngle = guardMotion(this.guardTime, this.facing, guardRecoil, this.guardMode, this.parryTier).swordAngle + this.attackSwordAngle;
      const angle = tip.x < base.x ? -rawAngle : rawAngle;
      const pivot = f.grip ?? base;
      const rotate = (p: { x: number; y: number }) => ({
        x: pivot.x + (p.x - pivot.x) * Math.cos(angle) - (p.y - pivot.y) * Math.sin(angle),
        y: pivot.y + (p.x - pivot.x) * Math.sin(angle) + (p.y - pivot.y) * Math.cos(angle),
      });
      base = rotate(base); tip = rotate(tip);
    } else if (attacking && !persp && Math.abs(this.attackSwordAngle) > 1e-4) {
      // 공격 예비·스윙 원심력·잔심 팔로우스루: 주먹(grip)을 축으로 검 끝이 호를 그리며 휘두름 탄성을 더한다.
      const angle = this.attackSwordAngle;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const pivot = f.grip ?? base;
      const rotate = (p: { x: number; y: number }) => ({
        x: pivot.x + (p.x - pivot.x) * cos - (p.y - pivot.y) * sin,
        y: pivot.y + (p.x - pivot.x) * sin + (p.y - pivot.y) * cos,
      });
      base = rotate(base); tip = rotate(tip);
    }
    // 몸통 탄성(Squash & Stretch) 중에도 칼날 자체는 휘거나 늘어나지 않도록 주먹(grip)만 몸통에 밀착하고 칼은 고정 스케일로 유지한다.
    const uniformX = f.scale * (this.image.scaleX < 0 ? -1 : 1);
    const uniformY = f.scale;
    const grip = f.grip ?? base;
    const x = this.image.x + (grip.x - f.originX * f.w) * this.image.scaleX + (base.x - grip.x) * uniformX;
    const y = this.image.y + (grip.y - f.originY * f.h) * this.image.scaleY + (base.y - grip.y) * uniformY;
    const dx = (tip.x - base.x) * uniformX;
    const dy = (tip.y - base.y) * uniformY;
    if (persp) {
      const name = `${this.weapon}-${persp}`;
      const meta = PERSPECTIVE_META.get(name)!;
      const scale = Math.hypot(dx, dy) / meta.bladeLength;
      const baseAngle = persp === 'down' ? Math.PI / 2 : -Math.PI / 2;
      const rotation = Math.atan2(dy, dx) - baseAngle;
      const gripPart = `${name}-grip`;
      if (this.weaponBack.texture.key !== 'hero-weapons-perspective' || this.weaponBack.frame.name !== gripPart) {
        this.weaponBack.setTexture('hero-weapons-perspective', gripPart);
      }
      this.weaponBack.setOrigin(meta.originX, meta.originY).setPosition(x, y).setRotation(rotation).setScale(scale);
      if (this.weaponFront.texture.key !== 'hero-weapons-perspective' || this.weaponFront.frame.name !== name) {
        this.weaponFront.setTexture('hero-weapons-perspective', name);
      }
      this.weaponFront.setOrigin(meta.originX, meta.originY).setPosition(x, y).setRotation(rotation).setScale(scale, scale * lengthScale);
      if (attacking && f.gripCover) this.showHandCover(f, f.gripCover);
      return;
    }
    const scale = Math.hypot(dx, dy) / weaponAtlas.bladeLength;
    const rot = Math.atan2(dy, dx);
    const frontName = `${this.weapon}-${pose.sheathed ? 'hilt' : 'blade'}`;
    const frontMeta = WEAPON_META.get(frontName)!;
    if (this.weaponFront.texture.key !== 'hero-weapons' || this.weaponFront.frame.name !== frontName) {
      this.weaponFront.setTexture('hero-weapons', frontName);
    }
    this.weaponFront.setOrigin(frontMeta.originX, frontMeta.originY).setPosition(x, y).setRotation(rot)
      .setScale(pose.sheathed ? scale : scale * lengthScale, pose.sheathed ? scale : scale * HERO_BLADE_WIDTH_SCALE);
    const sheath = scabbardArt(this.weapon);
    if (pose.sheathed && sheathTip && sheath) {
      if (this.weaponBack.texture.key !== sheath.key) this.weaponBack.setTexture(sheath.key);
      // 칼집은 코트에 붙어 움직이므로 주먹 대신 몸통의 신축 값을 따라간다.
      const sheathX = (tip.x - base.x + sheathTip[0]) * this.image.scaleX;
      const sheathY = (tip.y - base.y + sheathTip[1]) * this.image.scaleY;
      this.weaponBack.setOrigin(.024, .5).setPosition(x, y).setRotation(Math.atan2(sheathY, sheathX))
        .setDisplaySize(Math.hypot(sheathX, sheathY) * 1.01, 20 * Math.abs(this.image.scaleY)).setVisible(true);
      return;
    }
    const gripName = `${this.weapon}-grip`;
    const gripMeta = WEAPON_META.get(gripName)!;
    if (this.weaponBack.texture.key !== 'hero-weapons' || this.weaponBack.frame.name !== gripName) {
      this.weaponBack.setTexture('hero-weapons', gripName);
    }
    this.weaponBack.setOrigin(gripMeta.originX, gripMeta.originY).setPosition(x, y).setRotation(rot).setScale(scale);
    if ((attacking || this.guarding) && f.gripCover) {
      // The painted fist covers the middle of the grip while the neck and pommel remain above the hair.
      this.weaponBack.setScale(scale * 1.2, scale);
      this.showHandCover(f, f.gripCover);
    }
    if (this.guarding && !f.gripCover && this.guardMode !== 'deflect' && f.supportCover) {
      const c = this.supportHandInFront ? f.supportBackCover ?? f.supportCover : f.supportCover;
      this.showHandCover(f, c);
    }
  }

  private showHandCover(f: SpriteFrame, cover: CoverFrame): void {
    this.supportHand.setTexture(this.image.texture.key, cover.name).setOrigin(0, 0)
      .setScale(this.image.scaleX, this.image.scaleY)
      .setPosition(this.image.x + (cover.x - f.originX * f.w) * this.image.scaleX, this.image.y + (cover.y - f.originY * f.h) * this.image.scaleY)
      .setVisible(true);
  }
}
