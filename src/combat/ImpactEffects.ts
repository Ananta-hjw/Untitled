import Phaser from 'phaser';
import { DEPTH_UI, STYLE_COMBAT, VERTICAL_SPEED_RATIO, VIEW_HEIGHT } from '../config';
import { KARGAS_FIRE_ART } from './bossEffectArt';
import { BossPatternReturns } from './BossPatternReturns';
import { StoneCladReturns } from './stoneCladArt';
import { KargasRockImages, type RockFlight } from './KargasFireArt';
import { parryImpactShadeAlpha } from './parry';
import { RingArt } from './RingArt';
import type { AbsorbElement } from './absorb';
import combatBurstsUrl from '../assets/effects/combat/combat-bursts.webp?url';
import combatBurstsFrames from '../assets/effects/combat/combat-bursts-frames.json';
import elementBurstsUrl from '../assets/effects/combat/element-bursts.webp?url';
import elementBurstsFrames from '../assets/effects/combat/element-bursts-frames.json';

/**
 * 묵직한 타격·패링 연출: 칼이 닿은 자리의 섬광과 불꽃, 패링 임팩트 프레임·십자 별빛·공명 오브 흡입,
 * 적 공격 예고 안광, 바닥 충격파, 먼지, 쓰러진 슬라임의 파편, 화면 번쩍임.
 *
 * - 입자는 처음에 만든 이미지들을 돌려 쓴다(풀). 한 번에 MAX_PARTICLES개를 넘으면 가장 오래된 것을 다시 쓴다.
 * - 입자는 씬의 게임 시계(now)로 움직인다. 그래서 히트스톱 동안 섬광과 불꽃이 그 자리에 멈춰
 *   "맞는 순간의 한 장면"이 화면에 남고, 저스트 회피·패링 슬로우아웃에서는 함께 느려진다.
 * - 화면 번쩍임·패링 임팩트 프레임·HUD 오브 흡입만 실제 시간으로 움직인다.
 * 그림 파일 없이 코드로 그린 텍스처를 쓴다.
 */

export type ImpactStrength = 'normal' | 'crit' | 'finisher' | 'counter';
/** 예고 안광 종류: 일반 패링(황금) · 차지 패링 파훼 가능(진홍 X) · 회피 전용(보라 ◇) */
export type GlintKind = 'parry' | 'charge' | 'dodge';

const MAX_PARTICLES = 210;
const MAX_SCREEN_ORBS = 18;
const MAX_IAIDO_CUTS = 8;
const MAX_GROUND_SCARS = 18;
const MAX_POOL_SPRITES = 6;
const MAX_FROST_RINGS = 8;
const TEX = {
  flash: 'fx-flash',
  streak: 'fx-streak',
  ring: 'fx-ring',
  parryCrescent: 'fx-parry-crescent',
  dust: 'fx-dust',
  drop: 'fx-drop',
  star: 'fx-star',
  slash: 'fx-slash',
  slashInk: 'fx-slash-ink',
  orb: 'fx-orb',
  hurtVignette: 'fx-hurt-vignette',
  scarSlash: 'fx-scar-slash',
  scarCrater: 'fx-scar-crater',
  sealInk: 'fx-seal-ink',
  sealCross: 'fx-seal-cross',
  combatBursts: 'fx-combat-bursts',
  elementBursts: 'fx-element-bursts',
} as const;

/** 비네트의 빈 가운데 (화면 너비·높이의 비율) */
const VIGNETTE_CLEAR = 0.33;

type FrameRect = { x: number; y: number; w: number; h: number };

/** 패링·뇌광 발도·4속성 브러시 이펙트 아틀라스 선로딩 */
export function preloadImpactEffects(scene: Phaser.Scene): void {
  if (!scene.textures.exists(TEX.combatBursts)) scene.load.image(TEX.combatBursts, combatBurstsUrl);
  if (!scene.textures.exists(TEX.elementBursts)) scene.load.image(TEX.elementBursts, elementBurstsUrl);
}

function registerAtlasFrames(scene: Phaser.Scene, key: string, frames: Record<string, FrameRect>): void {
  if (!scene.textures.exists(key)) return;
  const tex = scene.textures.get(key);
  for (const [name, f] of Object.entries(frames)) {
    if (!tex.has(name)) tex.add(name, 0, f.x, f.y, f.w, f.h);
  }
}

interface Particle {
  image: Phaser.GameObjects.Image;
  born: number;
  life: number;
  x: number; y: number;
  vx: number; vy: number;
  /** 바닥에서의 높이와 그 속도 (파편이 포물선을 그리며 떨어진다) */
  h: number; vh: number;
  gravity: number;
  drag: number;
  scale0: number; scale1: number;
  /** 세로 배율 (바닥에 깔린 충격파는 납작하다) */
  flat: number;
  alpha0: number;
  /** 날아가는 방향으로 그림을 돌린다 */
  align: boolean;
  /** 고정 회전각(라디안) 및 초당 회전 속도 */
  rotation: number;
  spin: number;
  depthOffset: number;
  /** 지정하면 Y 정렬 대신 이 깊이를 그대로 쓴다(임팩트 프레임 위로 솟는 별빛 등) */
  depthOverride?: number;
  /** true면 사라지는 대신 수명 끝(타격 박자)에 가까워질수록 더 밝고 또렷해진다(수축 타이밍 링) */
  brighten?: boolean;
  /** 움직이는 공격자를 따라가며 상대 오프셋을 유지한다 */
  followTarget?: { readonly x: number; readonly y: number };
  followOx?: number;
  followOy?: number;
}

interface ScreenOrb {
  image: Phaser.GameObjects.Image;
  elapsed: number;
  duration: number;
  x0: number; y0: number;
  cx: number; cy: number;
  x1: number; y1: number;
  onArrive?: () => void;
}

interface IaidoCut {
  glow: Phaser.GameObjects.Image;
  core: Phaser.GameObjects.Image;
  born: number;
  holdMs: number;
  fadeMs: number;
  lengthScale: number;
  thickScale: number;
}

interface GroundScar {
  image: Phaser.GameObjects.Image;
  born: number;
  life: number;
  alpha0: number;
}

interface ThunderBoltArc {
  born: number;
  life: number;
  main: Array<{ x: number; y: number }>;
  branches: Array<Array<{ x: number; y: number }>>;
}

const STYLE: Record<ImpactStrength, { streaks: number; speed: number; flash: number; color: number; ring: boolean }> = {
  normal: { streaks: 5, speed: 740, flash: 0.42, color: 0xd6e4f0, ring: false },
  crit: { streaks: 8, speed: 880, flash: 0.62, color: 0xe6c062, ring: true },
  finisher: { streaks: 9, speed: 960, flash: 0.72, color: 0xe4864a, ring: true },
  counter: { streaks: 10, speed: 1040, flash: 0.84, color: 0x7cd8ff, ring: true },
};

export class ImpactEffects {
  private readonly particles: Particle[] = [];
  private next = 0;
  private lastNow = 0;
  private readonly screen: Phaser.GameObjects.Rectangle;
  private screenLeft = 0;
  private screenAlpha = 0;
  private screenMs = 1;
  /** 시온 피격 시 화면 가장자리에 번지는 붉은 비네트 (실제 시간으로 사라진다) */
  private readonly vignette: RingArt;
  private viewWidth: number;
  private vignetteLeft = 0;
  private vignetteAlpha = 0;
  private vignetteMs = 1;
  /** 패링 1~2프레임 임팩트 프레임용 어두운 화면 덮개(별빛·불꽃이 이 위에서 눈부시게 튄다) */
  private readonly impactShade: Phaser.GameObjects.Rectangle;
  private impactShadeElapsed = -1;
  private impactShadeHold = 34;
  private impactShadeFade = 24;
  private impactShadeMax = 0.46;
  private readonly screenOrbs: ScreenOrb[] = [];
  private nextOrb = 0;
  private readonly iaidoCuts: IaidoCut[] = [];
  private nextIaido = 0;
  private readonly groundScars: GroundScar[] = [];
  private nextScar = 0;
  /** 7단 뇌광 발도 전용 지그재그 번개 궤적 오버레이 */
  private readonly thunderGraphic: Phaser.GameObjects.Graphics;
  private thunderBolts: ThunderBoltArc[] = [];
  private thunderDirty = false;
  private readonly scene: Phaser.Scene;
  private readonly returnedRocks: KargasRockImages;
  private readonly returnedClad: StoneCladReturns;
  private readonly returnedSmall: BossPatternReturns;
  /** 정화 결계진(부식 웅덩이) · 서리 빙결 고리 재사용 풀 (원근 납작 컨테이너 안에서 회전해 바닥 평면 유지) */
  private readonly poolSprites: Array<{ wrap: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image }> = [];
  private readonly frostRings: Array<{ wrap: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image }> = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.returnedSmall = new BossPatternReturns(scene);
    this.returnedClad = new StoneCladReturns(scene);
    this.returnedRocks = new KargasRockImages(scene, true);
    makeTextures(scene);
    registerAtlasFrames(scene, TEX.combatBursts, combatBurstsFrames);
    registerAtlasFrames(scene, TEX.elementBursts, elementBurstsFrames);
    // 입자 이미지를 처음에 모두 만들어 둔다. 싸우는 동안에는 새 객체를 만들지 않는다.
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const image = scene.add.image(0, 0, TEX.flash).setVisible(false);
      this.particles.push({ image } as Particle);
    }
    for (let i = 0; i < MAX_POOL_SPRITES; i++) {
      const hasSeal = this.hasAtlasFrame(TEX.elementBursts, 'corrosion-puddle');
      const img = scene.add.image(0, 0, hasSeal ? TEX.elementBursts : TEX.ring, hasSeal ? 'corrosion-puddle' : undefined);
      const wrap = scene.add.container(0, 0, [img]).setDepth(-47).setVisible(false);
      this.poolSprites.push({ wrap, img });
    }
    for (let i = 0; i < MAX_FROST_RINGS; i++) {
      const hasFrost = this.hasAtlasFrame(TEX.elementBursts, 'frost-ground-ring');
      const img = scene.add.image(0, 0, hasFrost ? TEX.elementBursts : TEX.ring, hasFrost ? 'frost-ground-ring' : undefined)
        .setBlendMode(Phaser.BlendModes.ADD);
      const wrap = scene.add.container(0, 0, [img]).setDepth(-39.5).setVisible(false);
      this.frostRings.push({ wrap, img });
    }
    for (let i = 0; i < MAX_GROUND_SCARS; i++) {
      const image = scene.add.image(0, 0, TEX.scarSlash).setVisible(false);
      this.groundScars.push({ image, born: -Infinity, life: 1, alpha0: 0.7 });
    }
    for (let i = 0; i < MAX_IAIDO_CUTS; i++) {
      const glow = scene.add.image(0, 0, TEX.slash).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      const core = scene.add.image(0, 0, TEX.slash).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      this.iaidoCuts.push({ glow, core, born: -Infinity, holdMs: 110, fadeMs: 80, lengthScale: 3.2, thickScale: 1 });
    }
    const initW = scene.scale.gameSize.width || 1280;
    this.impactShade = scene.add.rectangle(0, 0, initW, VIEW_HEIGHT, 0x050a16, 0)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI - 2).setVisible(false);
    this.thunderGraphic = scene.add.graphics()
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_UI - 1.5);
    this.screen = scene.add.rectangle(0, 0, initW, VIEW_HEIGHT, 0xffffff, 0)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTH_UI - 1).setVisible(false);
    this.viewWidth = initW;
    this.vignette = new RingArt(scene, TEX.hurtVignette, { __BASE: { inner: VIGNETTE_CLEAR * 2, outer: 1.5 } });
    this.vignette.rope.setName(TEX.hurtVignette).setScrollFactor(0).setDepth(DEPTH_UI - 1);
    for (let i = 0; i < MAX_SCREEN_ORBS; i++) {
      const image = scene.add.image(0, 0, TEX.orb)
        .setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_UI + 3).setVisible(false);
      this.screenOrbs.push({ image, elapsed: -1, duration: 1, x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0 });
    }
  }

  /** 칼이 적에게 닿은 자리. (dirX, dirY)는 베는 방향이다. 적 공격 모션이 가리지 않도록 섬광을 절제한다. */
  impact(x: number, y: number, dirX: number, dirY: number, strength: ImpactStrength, now: number, groundY: number): void {
    const style = STYLE[strength];
    const base = Math.atan2(dirY, dirX);
    // 섬광: 짧고 또렷하게 번졌다가 빠르게 사라져 적 모션을 가리지 않는다.
    this.spawn(TEX.flash, now, { x, y, life: 68, scale0: 0.18 * style.flash, scale1: 0.52 * style.flash, alpha0: 0.68, tint: 0xffffff, depthOffset: 400 });
    this.spawn(TEX.flash, now, { x, y, life: 115, scale0: 0.30 * style.flash, scale1: 0.82 * style.flash, alpha0: 0.24, tint: style.color, depthOffset: 399 });
    // 불꽃: 베는 방향을 중심으로 부채꼴로 튄다.
    for (let i = 0; i < style.streaks; i++) {
      const angle = base + (Math.random() - 0.5) * 2.0;
      const speed = style.speed * (0.55 + Math.random() * 0.55);
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.8,
        life: 115 + Math.random() * 60, scale0: 0.52 + Math.random() * 0.32, scale1: 0.10,
        alpha0: 0.76, tint: i % 3 === 0 ? 0xffffff : style.color, drag: 5.5, align: true, depthOffset: 401,
      });
    }
    if (style.ring) {
      // 바닥을 따라 퍼지는 충격파
      this.spawn(TEX.ring, now, { x, y: groundY, life: 210, scale0: 0.26, scale1: strength === 'crit' ? 1.25 : 1.65, alpha0: 0.55, tint: style.color, flat: 0.42, depthOffset: -1 });
      this.dust(x, groundY, strength === 'crit' ? 3 : 5, now, 58);
    }
  }

  /** 베인 각도 그대로 적 몸을 가르는 날카로운 먹선 + 백은 참격선(Cut Line) */
  slashCut(x: number, y: number, angle: number, strength: ImpactStrength, now: number): void {
    const color = STYLE[strength].color;
    const scale = strength === 'counter' ? 1.12 : strength === 'finisher' ? 0.96 : strength === 'crit' ? 0.88 : 0.70;
    const life = strength === 'normal' ? 88 : 122;
    // 비-가산 먹빛 칼자국을 뒤에 깔아 밝은 낮 맵에서도 공간이 예리하게 베이는 대비를 만든다.
    // ADD 입자들(399..407) 사이에 끼어 배치를 끊지 않도록 NORMAL 먹선은 390 대역에 분리한다.
    this.spawn(TEX.slashInk, now, { x, y, life: life + 18, scale0: scale * 1.06, scale1: scale * 0.32, alpha0: 0.76, tint: 0x0a0d14, rotation: angle, depthOffset: 390 });
    this.spawn(TEX.slash, now, { x, y, life: life + 22, scale0: scale * 1.14, scale1: scale * 0.24, alpha0: 0.44, tint: color, rotation: angle, depthOffset: 405 });
    this.spawn(TEX.slash, now, { x, y, life, scale0: scale, scale1: scale * 0.16, alpha0: 0.92, tint: 0xffffff, rotation: angle, depthOffset: 406 });
    if (strength === 'crit' || strength === 'counter') {
      this.spawn(TEX.star, now, { x, y, life: 105, scale0: scale * 0.42, scale1: 0.10, alpha0: 0.68, tint: strength === 'counter' ? 0xb4ecff : 0xf0cf74, rotation: angle, spin: 0.35, depthOffset: 407 });
    }
  }

  /** 검호 끝자락에서 흩날리는 극세 강철 불티(둥근 방울 대신 날카로운 바늘 파편) */
  slashMistSparks(x: number, y: number, dirX: number, dirY: number, color: number, count: number, now: number): void {
    const base = Math.atan2(dirY, dirX);
    const trimmed = Math.max(1, Math.ceil(count * 0.7));
    for (let i = 0; i < trimmed; i++) {
      const a = base + (Math.random() - 0.5) * 1.05;
      const sp = 220 + Math.random() * 260;
      this.spawn(TEX.streak, now, {
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.75 - 10,
        life: 95 + Math.random() * 65,
        scale0: 0.36 + Math.random() * 0.24,
        scale1: 0.06,
        alpha0: 0.72,
        tint: i % 2 === 0 ? 0xffffff : color,
        drag: 5.8,
        align: true,
        depthOffset: 405,
      });
    }
  }

  /** 3타 마무리 찌르기·반격 돌진 일섬 시 칼끝에서 터지는 관통 돌풍 고리(소닉 콘) */
  thrustCone(x: number, y: number, dirX: number, dirY: number, color: number, now: number): void {
    const ang = Math.atan2(dirY, dirX);
    this.spawn(TEX.ring, now, {
      x, y, vx: dirX * 80, vy: dirY * 55, life: 145, scale0: 0.22, scale1: 0.94,
      alpha0: 0.54, tint: color, flat: 0.52, rotation: ang + Math.PI / 2, drag: 5, depthOffset: 404,
    });
    for (let i = -1; i <= 1; i += 2) {
      const a = ang + i * 0.32;
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(a) * 540, vy: Math.sin(a) * 450, life: 115, scale0: 0.58, scale1: 0.10,
        alpha0: 0.56, tint: color, drag: 5.5, align: true, depthOffset: 403,
      });
    }
  }

  /** 적 처치(Kill) 피니시 폭발 연출 — 마지막 적·보스 막타에는 웅장한 십자 별빛과 충격파를 더한다. */
  killBurst(x: number, y: number, color: number, dirX: number, dirY: number, lastKill: boolean, now: number): void {
    const ang = Math.atan2(dirY, dirX);
    this.spawn(TEX.ring, now, { x, y, life: lastKill ? 340 : 240, scale0: 0.35, scale1: lastKill ? 2.6 : 1.75, alpha0: 0.85, tint: lastKill ? 0xffe885 : color, flat: 0.45, depthOffset: -1 });
    if (lastKill) {
      this.spawn(TEX.star, now, { x, y: y - 55, life: 240, scale0: 1.85, scale1: 0.5, alpha0: 0.98, tint: 0xffffff, rotation: ang, spin: 0.5, depthOffset: 415 });
      this.spawn(TEX.star, now, { x, y: y - 55, life: 300, scale0: 2.35, scale1: 0.75, alpha0: 0.65, tint: 0xffdd66, rotation: ang + Math.PI / 4, spin: -0.4, depthOffset: 414 });
    }
    for (let i = 0; i < (lastKill ? 14 : 8); i++) {
      const a = ang + (Math.random() - 0.5) * 1.9;
      const speed = (480 + Math.random() * 440) * (lastKill ? 1.2 : 1);
      this.spawn(TEX.streak, now, {
        x, y: y - 50, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.75,
        life: 180 + Math.random() * 110, scale0: 0.9 + Math.random() * 0.45, scale1: 0.14,
        alpha0: 0.95, tint: i % 2 === 0 ? 0xffffff : (lastKill ? 0xffe074 : color), drag: 4.5, align: true, depthOffset: 410,
      });
    }
  }

  /**
   * 일반 막기 시전 순간의 나인솔즈식 전방 방어 검호('탁!').
   * 빈 허공에 막기만 눌러도 검날 앞쪽에 날카로운 초승달 방어선이 찰나에 서며 방어 창이 열렸음을 체감하게 한다.
   */
  guardSnap(x: number, y: number, bladeAngle: number, facingAngle: number, now: number, depthOverride?: number): void {
    const rotation = Math.sin(facingAngle - bladeAngle) > 0 ? bladeAngle + Math.PI : bladeAngle;
    // 밝은 설원·낮 배경에서도 막기 전개 순간이 즉각 읽히도록 얇은 먹빛 대비 링을 뒤에 깐다.
    if (this.hasAtlasFrame(TEX.combatBursts, 'parry-ink-ring')) {
      this.spawn(TEX.combatBursts, now, {
        frame: 'parry-ink-ring', additive: false,
        x, y, life: 110, scale0: 0.16, scale1: 0.42, alpha0: 0.42,
        rotation: facingAngle, depthOverride: depthOverride !== undefined ? depthOverride - 0.1 : undefined,
      });
    }
    this.spawn(TEX.parryCrescent, now, {
      x, y, life: 135, scale0: 0.50, scale1: 0.92,
      alpha0: 0.94, tint: 0xc2f2ff, rotation, depthOverride,
    });
    this.spawn(TEX.slash, now, {
      x, y, life: 105, scale0: 0.68, scale1: 0.16,
      alpha0: 0.88, tint: 0xffffff, rotation: bladeAngle, depthOverride,
    });
    this.spawn(TEX.star, now, {
      x, y, life: 115, scale0: 0.46, scale1: 0.12,
      alpha0: 0.92, tint: 0xe6fbff, rotation: bladeAngle, spin: 1.2, depthOverride,
    });
    this.spawn(TEX.flash, now, {
      x, y, life: 90, scale0: 0.22, scale1: 0.52,
      alpha0: 0.72, tint: 0xdaf7ff, depthOverride,
    });
  }

  /**
   * 정밀 패링 시그니처 연출 (1·2·3+ 단계별 고조, 적 공격 방향 360° 추적):
   * - 화면은 어둡게 하지 않는다: 자주 나오는 패링마다 깜빡이면 끊겨 보인다
   * - 종소리 파문(맑은 동심원 링 확산)
   * - 역류 흡수선(적 공격 쪽에서 검날 접점으로 빛 줄기가 빨려 들어감)
   */
  parryClash(x: number, y: number, bladeAngle: number, sourceAngle: number, chain: number, now: number, groundY?: number): void {
    const depthOverride = DEPTH_UI - 1;
    const tier = Math.max(1, Math.min(3, Math.floor(chain)));
    const primary = tier >= 3 ? 0xffdd6e : tier === 2 ? 0xffe69c : 0xc6f0ff;
    const secondary = tier >= 3 ? 0xfff5c2 : tier === 2 ? 0x9ce8ff : 0xeef8ff;

    // 중심 섬광 + 십자 별빛 (캐릭터 방어 실루엣이 가리지 않도록 선명하고 날카로운 크기로 유지)
    const flashBoost = tier >= 3 ? 0.96 : tier === 2 ? 0.78 : 0.62;
    this.spawn(TEX.flash, now, {
      x, y, life: 78 + tier * 14, scale0: 0.25 * flashBoost, scale1: 0.85 * flashBoost,
      alpha0: 0.94, tint: 0xffffff, depthOverride,
    });
    this.spawn(TEX.star, now, {
      x, y, life: 100 + tier * 24, scale0: (0.42 + tier * 0.20), scale1: 0.12,
      alpha0: 0.98, tint: 0xffffff, rotation: bladeAngle, spin: tier >= 3 ? 0.55 : 0.35, depthOverride,
    });
    if (tier >= 2) {
      this.spawn(TEX.star, now, {
        x, y, life: 145 + tier * 22, scale0: 0.58 + tier * 0.24, scale1: 0.20,
        alpha0: 0.78, tint: primary, rotation: bladeAngle + Math.PI / 4, spin: -0.45, depthOverride,
      });
    }

    // 검날 축 고휘도 방어 섬광 + 전방 초승달 방어 아크(1단부터 나인솔즈식 '딱! / 탕! / 캉!!' 실루엣 확보)
    const crescentRot = Math.sin(sourceAngle - bladeAngle) > 0 ? bladeAngle + Math.PI : bladeAngle;
    this.spawn(TEX.parryCrescent, now, {
      x, y, life: 135 + tier * 20, scale0: 0.52 + tier * 0.14, scale1: 0.92 + tier * 0.18,
      alpha0: 0.96, tint: tier === 1 ? 0xdcf6ff : primary, rotation: crescentRot, depthOverride,
    });
    this.spawn(TEX.slash, now, {
      x, y, life: 115 + tier * 20, scale0: 0.82 + tier * 0.22, scale1: 0.16,
      alpha0: 0.94, tint: 0xffffff, rotation: bladeAngle, depthOverride,
    });

    // 종소리 파문(Resonance Ripple): 검날 접점에서 맑게 퍼지는 음파 고리
    this.spawn(TEX.ring, now, {
      x, y, life: 165 + tier * 26, scale0: 0.22, scale1: 1.05 + tier * 0.34,
      alpha0: 0.94, tint: primary, depthOverride,
    });
    if (tier >= 2) {
      this.spawn(TEX.ring, now, {
        x, y, life: 215 + tier * 28, scale0: 0.30, scale1: 1.38 + tier * 0.36,
        alpha0: 0.68, tint: secondary, depthOffset: 400,
      });
      // 2단+: 외곽 보조 초승달 아크를 한 겹 더 깔아 튕겨내는 두께감을 키운다
      this.spawn(TEX.parryCrescent, now, {
        x, y, life: 170 + tier * 15, scale0: 0.68 + tier * 0.14, scale1: 1.16 + tier * 0.18,
        alpha0: 0.72, tint: secondary, rotation: crescentRot, depthOverride,
      });
    }
    if (tier >= 3) {
      for (const tilt of [-0.55, 0.55]) {
        this.spawn(TEX.slash, now, {
          x, y, life: 145, scale0: 1.15, scale1: 0.22, alpha0: 0.94,
          tint: 0xffffff, rotation: sourceAngle + tilt, depthOverride,
        });
      }
      if (groundY !== undefined) {
        this.spawn(TEX.ring, now, {
          x, y: groundY, life: 260, scale0: 0.28, scale1: 2.15, alpha0: 0.82,
          tint: primary, flat: 0.4, depthOffset: -1,
        });
      }
    }

    // 역류 흡수선(Inward Pull): 적 공격 쪽 바깥에서 검날 접점으로 빠르게 빨려 들어가는 빛 줄기
    const inwardCount = tier >= 3 ? 9 : tier === 2 ? 7 : 5;
    for (let i = 0; i < inwardCount; i++) {
      const spread = (i / (inwardCount - 1) - 0.5) * 1.65 + (Math.random() - 0.5) * 0.18;
      const ang = sourceAngle + spread;
      const dist = 76 + Math.random() * 44;
      const life = 105 + Math.random() * 35;
      const speed = (dist / (life / 1000)) * 1.12;
      this.spawn(TEX.streak, now, {
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist * 0.85,
        vx: -Math.cos(ang) * speed,
        vy: -Math.sin(ang) * speed * 0.85,
        life,
        scale0: 0.58 + tier * 0.12,
        scale1: 0.16,
        alpha0: 0.92,
        tint: i % 2 === 0 ? secondary : primary,
        drag: 1.6,
        align: true,
        depthOverride,
      });
    }

    // 외향 금속 튕김 스파크(360° 공격 출처 각도 기준 부채꼴 분사)
    const sparkCount = tier >= 3 ? 12 : tier === 2 ? 8 : 6;
    for (let i = 0; i < sparkCount; i++) {
      const angle = sourceAngle + (Math.random() - 0.5) * 1.9;
      const speed = (360 + Math.random() * 340) * (0.9 + tier * 0.15);
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.85,
        life: 115 + Math.random() * 65, scale0: 0.42 + tier * 0.14, scale1: 0.08,
        alpha0: 0.96, tint: i % 3 === 0 ? 0xffffff : primary, drag: 4.8, align: true, depthOverride,
      });
    }
    if (groundY !== undefined) {
      this.dust(x, groundY, tier >= 3 ? 8 : 4, now, tier >= 3 ? 75 : 48);
    }
  }

  /** 흡수 기운 명중·3타 관통 끝단에서 맑게 터지는 공명 파문 + 물안개 잔광 입자 */
  resonanceRipple(x: number, y: number, color: number, tier: number, now: number, groundY?: number): void {
    const scale = 0.66 + Math.max(1, tier) * 0.16;
    this.spawn(TEX.ring, now, {
      x, y, life: 155 + tier * 15, scale0: 0.20, scale1: 0.95 * scale,
      alpha0: 0.56, tint: color, depthOffset: 405,
    });
    this.spawn(TEX.flash, now, {
      x, y, life: 95, scale0: 0.18 * scale, scale1: 0.52 * scale,
      alpha0: 0.44, tint: 0xffffff, depthOffset: 406,
    });
    const drops = 3 + tier;
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 180;
      this.spawn(TEX.orb, now, {
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.75 - 24,
        life: 145 + Math.random() * 80, scale0: 0.34 + Math.random() * 0.20, scale1: 0.06,
        alpha0: 0.56, tint: i % 2 === 0 ? 0xffffff : color, drag: 4.6, depthOffset: 408,
      });
    }
    if (groundY !== undefined) {
      this.spawn(TEX.ring, now, {
        x, y: groundY, life: 195, scale0: 0.22, scale1: 1.25 * scale,
        alpha0: 0.44, tint: color, flat: 0.42, depthOffset: -1,
      });
    }
  }

  /** 검호 끝자락·달리기 출발·급선회 시 가볍게 흩날리는 물안개/발먼지 잔광 퍼프 */
  mistStep(x: number, y: number, dirX: number, dirY: number, now: number, strong = false): void {
    const count = strong ? 5 : 2;
    const back = Math.atan2(-dirY, -dirX);
    for (let i = 0; i < count; i++) {
      const a = back + (Math.random() - 0.5) * 1.15;
      const sp = (strong ? 75 : 42) + Math.random() * (strong ? 85 : 45);
      this.spawn(TEX.dust, now, {
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.35 - (strong ? 22 : 12),
        life: (strong ? 310 : 230) + Math.random() * 110,
        scale0: strong ? 0.38 : 0.26,
        scale1: strong ? 0.92 : 0.62,
        alpha0: strong ? 0.46 : 0.32,
        tint: 0xdce4e8,
        drag: 3.6,
        depthOffset: -2,
      });
    }
  }

  /** 불완전 막기, 차지 패링, 흡수한 힘을 방출할 때의 섬광과 충격파. */
  parryBurst(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    grade: 'perfect' | 'imperfect' | 'chainBreak' | 'unbound',
    chain: number,
    now: number,
    groundY: number,
  ): void {
    const base = Math.atan2(dirY, dirX);
    if (grade === 'imperfect') {
      const color = 0xff9a44;
      this.spawn(TEX.flash, now, { x, y, life: 95, scale0: 0.25, scale1: 0.85, alpha0: 0.8, tint: 0xffd7a8, depthOffset: 400 });
      this.spawn(TEX.flash, now, { x, y, life: 160, scale0: 0.4, scale1: 1.05, alpha0: 0.38, tint: color, depthOffset: 399 });
      for (let i = 0; i < 9; i++) {
        const angle = base + (Math.random() - 0.5) * 2.4;
        const speed = 420 + Math.random() * 340;
        this.spawn(TEX.streak, now, {
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.75,
          life: 140 + Math.random() * 80, scale0: 0.75 + Math.random() * 0.35, scale1: 0.12,
          alpha0: 0.9, tint: i % 3 === 0 ? 0xffe4b8 : color, drag: 6, align: true, depthOffset: 401,
        });
      }
      this.spawn(TEX.ring, now, { x, y: groundY, life: 210, scale0: 0.25, scale1: 1.45, alpha0: 0.55, tint: color, flat: 0.42, depthOffset: -1 });
      this.dust(x, groundY, 6, now, 65);
      this.screenFlash(0xff8838, 0.09, 90);
      return;
    }

    const unbound = grade === 'unbound';
    const chainBreak = grade === 'chainBreak';
    const color = unbound ? 0xffd86b : chainBreak ? 0xffe878 : chain >= 3 ? 0xfff2a8 : chain === 2 ? 0xffdd66 : 0x9ce8ff;
    const secondary = unbound ? 0xff5a5a : color;
    const popDepth = DEPTH_UI - 1;
    // 연타 마지막 파훼와 차지 패링만 1~2프레임 어둡게 눌러 충돌 지점을 돋보이게 한다.
    if (unbound) this.triggerImpactShade(0x120512, 0.62, 58, 36);
    else if (chainBreak) this.triggerImpactShade(0x050a16, 0.54, 46, 26);

    // 눈부신 십자 별빛(코어 + 오라) + 먹빛/황금/진홍 브러시 충격파 아틀라스
    const boost = unbound ? 1.65 : chainBreak ? 1.35 : chain >= 2 ? 1.18 : 1;
    if (this.hasAtlasFrame(TEX.combatBursts, 'parry-ink-ring')) {
      this.spawn(TEX.combatBursts, now, {
        frame: 'parry-ink-ring', additive: false,
        x, y, life: unbound ? 290 : 210, scale0: 0.34 * boost, scale1: 1.05 * boost, alpha0: unbound ? 0.92 : 0.78,
        rotation: base + (Math.random() - 0.5) * 0.4, spin: unbound ? 1.1 : 0.75, depthOverride: popDepth - 0.15,
      });
      this.spawn(TEX.combatBursts, now, {
        frame: unbound ? 'parry-burst-crimson' : 'parry-burst-gold', additive: true,
        x, y, life: unbound ? 275 : 205, scale0: 0.42 * boost, scale1: 1.12 * boost, alpha0: 1,
        rotation: base * 0.25 + (Math.random() - 0.5) * 0.3, spin: unbound ? -0.95 : 0.55, depthOverride: popDepth + 0.08,
      });
    }
    this.spawn(TEX.star, now, {
      x, y, life: unbound ? 240 : 170, scale0: 1.55 * boost, scale1: 0.45 * boost, alpha0: 1,
      tint: 0xffffff, rotation: (Math.random() - 0.5) * 0.28, spin: 0.6, depthOverride: popDepth,
    });
    this.spawn(TEX.star, now, {
      x, y, life: unbound ? 310 : 230, scale0: 2.1 * boost, scale1: 0.75 * boost, alpha0: 0.82,
      tint: color, rotation: Math.PI / 4 + (Math.random() - 0.5) * 0.2, spin: -0.45, depthOverride: popDepth,
    });
    this.spawn(TEX.flash, now, {
      x, y, life: unbound ? 180 : 130, scale0: 0.55 * boost, scale1: 1.85 * boost, alpha0: 0.95, tint: 0xffffff, depthOverride: popDepth,
    });
    this.spawn(TEX.flash, now, {
      x, y, life: unbound ? 300 : 220, scale0: 0.85 * boost, scale1: 2.5 * boost, alpha0: 0.52, tint: secondary, depthOverride: popDepth,
    });
    // X자(차지 패링은 4방향) 충돌 빛줄기
    const tilts = unbound ? [0, Math.PI / 4, Math.PI / 2, (Math.PI * 3) / 4]
      : chainBreak ? [-0.65, 0, 0.65] : [-0.58, 0.58];
    for (const tilt of tilts) {
      this.spawn(TEX.slash, now, {
        x, y, life: unbound ? 190 : 135, scale0: 1.45 * boost, scale1: 0.25, alpha0: 0.95,
        tint: unbound && tilt % (Math.PI / 2) !== 0 ? color : 0xffffff, rotation: base + tilt, depthOverride: popDepth,
      });
    }
    // 충돌 지점 수직 충격파 + 바닥 충격파
    this.spawn(TEX.ring, now, { x, y, life: unbound ? 280 : 210, scale0: 0.22, scale1: 2.25 * boost, alpha0: 0.95, tint: 0xffffff, depthOverride: popDepth });
    this.spawn(TEX.ring, now, { x, y, life: unbound ? 360 : 280, scale0: 0.35, scale1: 2.8 * boost, alpha0: 0.72, tint: secondary, depthOffset: 400 });
    this.spawn(TEX.ring, now, { x, y: groundY, life: unbound ? 380 : 290, scale0: 0.3, scale1: 2.8 * boost, alpha0: 0.88, tint: color, flat: 0.4, depthOffset: -1 });

    // 고속 스파크(흡수 방출 18~24줄기 / 차지 패링 30줄기)
    const sparkCount = unbound ? 30 : chainBreak ? 24 : 18;
    for (let i = 0; i < sparkCount; i++) {
      const spread = (!unbound && i < 12) ? base + (Math.random() - 0.5) * 2.1 : Math.random() * Math.PI * 2;
      const speed = (740 + Math.random() * 620) * boost;
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(spread) * speed, vy: Math.sin(spread) * speed * 0.82,
        life: 165 + Math.random() * (unbound ? 170 : 115), scale0: 1.05 + Math.random() * 0.65, scale1: 0.14,
        alpha0: 1, tint: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? color : secondary, drag: 4.3, align: true, depthOverride: popDepth,
      });
    }
    this.dust(x, groundY, unbound ? 15 : chainBreak ? 12 : 9, now, unbound ? 115 : 80);
  }

  /** 차지 패링 충전 완료(380ms 도달) 순간의 황금·진홍 완료 섬광과 집중 고리 */
  chargeReadyPulse(x: number, y: number, now: number): void {
    const topDepth = DEPTH_UI - 2.2;
    this.spawn(TEX.ring, now, { x, y, life: 200, scale0: 1.55, scale1: 0.35, alpha0: 0.92, tint: 0xffd85a, depthOverride: topDepth });
    this.spawn(TEX.ring, now, { x, y, life: 240, scale0: 0.32, scale1: 1.75, alpha0: 0.78, tint: 0xff5a68, depthOverride: topDepth });
    this.spawn(TEX.star, now, { x, y, life: 210, scale0: 1.25, scale1: 0.28, alpha0: 1, tint: 0xfff6c2, spin: 2.4, depthOverride: topDepth + 0.1 });
    this.spawn(TEX.flash, now, { x, y, life: 150, scale0: 0.45, scale1: 1.35, alpha0: 0.85, tint: 0xffe478, depthOverride: topDepth });
  }

  /** 차지 패링 버튼을 뗄 때 주인공 주변으로 퍼지는 진홍-황금 파훼 방출 파동 */
  unboundReleasePulse(x: number, y: number, now: number, dirAngle?: number): void {
    const topDepth = DEPTH_UI - 2.1;
    if (this.hasAtlasFrame(TEX.combatBursts, 'parry-burst-crimson')) {
      this.spawn(TEX.combatBursts, now, {
        frame: 'parry-burst-crimson', additive: true,
        x, y, life: 230, scale0: 0.28, scale1: 0.82, alpha0: 0.88,
        rotation: dirAngle ?? 0, spin: 0.8, depthOverride: topDepth,
      });
    }
    this.spawn(TEX.ring, now, { x, y, life: 240, scale0: 0.35, scale1: 2.05, alpha0: 0.95, tint: 0xffe074, depthOffset: 410 });
    this.spawn(TEX.ring, now, { x, y, life: 260, scale0: 0.48, scale1: 2.35, alpha0: 0.74, tint: 0xff4c64, depthOffset: 409 });
    this.spawn(TEX.flash, now, { x, y, life: 150, scale0: 0.38, scale1: 1.28, alpha0: 0.68, tint: 0xfff3b0, depthOffset: 409 });
  }

  /**
   * 적 공격 직전 예고 안광 — 플레이어 공격 이펙트와 색상·실루엣·깊이를 완전히 분리해
   * 콤보 연타 중에도 최상단(DEPTH_UI - 3)에 즉각 읽히게 한다.
   * - parry(백금·청백): 일반 패링·막기 가능 — 수평 백금 강철 플래어 + 순백 별빛 + 청백 수축 링 (진홍과 0.1초 구분)
   * - charge(진홍): 차지 패링으로 정면 파훼 가능(또는 회피) — 진홍 X자 경고선 + 2중 붉은 수축 링
   * - dodge(보라): 패링·차지 패링 모두 불가(회피/이탈 전용) — 보라·자주 마름모(◇) 프레임 + 보라 경고 링
   */
  glint(x: number, y: number, now: number, kind: GlintKind | boolean = 'parry', leadMs?: number, follow?: { readonly x: number; readonly y: number }): void {
    const resolved: GlintKind = typeof kind === 'boolean' ? (kind ? 'charge' : 'parry') : kind;
    const topDepth = DEPTH_UI - 3;
    const coreColor = resolved === 'dodge' ? 0xe58cff : resolved === 'charge' ? 0xff3b5c : 0xeefbff;
    const outerColor = resolved === 'dodge' ? 0x9b28ff : resolved === 'charge' ? 0xe6002e : 0x6ce2ff;
    // 수축 링과 플래어 수명을 실제 안광→타격 딜레이(leadMs)에 정확히 맞춘다(원거리 탄·긴 선딜도 820ms에서 잘리지 않게 상한 확장).
    const defaultLead = resolved === 'parry' ? 310 : 740;
    const ringLife = Math.max(150, Math.min(1600, Math.round(leadMs ?? defaultLead)));
    const flareLife = Math.round(ringLife * 0.96);
    const followOpts = follow ? { followTarget: follow, followOx: x - follow.x, followOy: y - follow.y } : {};

    if (resolved === 'dodge') {
      // 회피 전용: 붉은 X자와 확실히 구분되는 보라색 마름모(◇) 4변 경고 프레임 + 보라 파동
      const offset = 28;
      for (const [ox, oy, rot] of [
        [0, -offset, 0.58],
        [0, -offset, -0.58],
        [0, offset, 0.58],
        [0, offset, -0.58],
      ] as const) {
        this.spawn(TEX.slash, now, {
          x: x + ox, y: y + oy, life: flareLife, scale0: 0.72, scale1: 0.16, alpha0: 0.98,
          tint: coreColor, rotation: rot, depthOverride: topDepth,
          ...(follow ? { followTarget: follow, followOx: x + ox - follow.x, followOy: y + oy - follow.y } : {}),
        });
      }
      this.spawn(TEX.flash, now, {
        x, y, life: Math.round(ringLife * 0.82), scale0: 1.05, scale1: 0.28, alpha0: 0.78,
        tint: outerColor, depthOverride: topDepth - 1, ...followOpts,
      });
      // 바깥으로 번졌다가 경고하는 보라 2중 링(수축하는 패링·차지 패링 링과 움직임까지 다르게)
      this.spawn(TEX.ring, now, {
        x, y, life: ringLife, scale0: 0.32, scale1: 1.85, alpha0: 0.94,
        tint: coreColor, depthOverride: topDepth - 1, brighten: true, ...followOpts,
      });
      this.spawn(TEX.ring, now, {
        x, y, life: ringLife + 40, scale0: 0.55, scale1: 2.25, alpha0: 0.72,
        tint: outerColor, depthOverride: topDepth - 1, ...followOpts,
      });
      return;
    }

    const charge = resolved === 'charge';
    // 패링 가능: 백금·청백 수평 강철 섬광 / 차지 패링 가능: 진홍 X자 경고선
    if (charge) {
      for (const rot of [-0.68, 0.68]) {
        this.spawn(TEX.slash, now, {
          x, y, life: flareLife, scale0: 1.52, scale1: 0.24, alpha0: 1,
          tint: outerColor, rotation: rot, depthOverride: topDepth, ...followOpts,
        });
      }
    } else {
      this.spawn(TEX.slash, now, {
        x, y, life: flareLife, scale0: 1.38, scale1: 0.16, alpha0: 1,
        tint: coreColor, rotation: 0, depthOverride: topDepth, ...followOpts,
      });
      this.spawn(TEX.slash, now, {
        x, y, life: Math.round(flareLife * 0.72), scale0: 0.74, scale1: 0.12, alpha0: 0.85,
        tint: outerColor, rotation: Math.PI / 2, depthOverride: topDepth, ...followOpts,
      });
    }
    this.spawn(TEX.star, now, {
      x, y, life: flareLife, scale0: charge ? 1.3 : 1.08, scale1: 0.28, alpha0: 1,
      tint: charge ? 0xff9aae : 0xffffff, rotation: 0, spin: 0.55, depthOverride: topDepth, ...followOpts,
    });
    this.spawn(TEX.flash, now, {
      x, y, life: Math.round(ringLife * 0.78), scale0: charge ? 1.0 : 0.74, scale1: 0.22, alpha0: 0.74,
      tint: outerColor, depthOverride: topDepth - 1, ...followOpts,
    });
    // 바깥에서 안쪽으로 수축하는 타이밍 링: 모일수록 선명해지고(brighten) 공격자를 따라다녀 패링 순간을 정확히 짚어 준다.
    this.spawn(TEX.ring, now, {
      x, y, life: ringLife, scale0: charge ? 1.65 : 1.42, scale1: 0.18, alpha0: 0.96,
      tint: coreColor, depthOverride: topDepth - 1, brighten: true, ...followOpts,
    });
    if (charge) {
      this.spawn(TEX.ring, now, {
        x, y, life: ringLife + 40, scale0: 2.0, scale1: 0.28, alpha0: 0.78,
        tint: outerColor, depthOverride: topDepth - 1, brighten: true, ...followOpts,
      });
    }
  }

  /** 패링 충돌 지점(화면 좌표)에서 공명 조각이 곡선을 그리며 HUD 공명 구슬로 빨려 들어간다. */
  absorbOrb(screenFromX: number, screenFromY: number, screenToX: number, screenToY: number, color = 0xffe074, onArrive?: () => void): void {
    const count = 3;
    for (let i = 0; i < count; i++) {
      const orb = this.screenOrbs[this.nextOrb];
      this.nextOrb = (this.nextOrb + 1) % MAX_SCREEN_ORBS;
      const spreadAngle = -Math.PI / 2 + (i - 1) * 1.05 + (Math.random() - 0.5) * 0.4;
      const lift = 95 + Math.random() * 55;
      orb.elapsed = -i * 38;
      orb.duration = 320 + i * 45;
      orb.x0 = screenFromX;
      orb.y0 = screenFromY;
      orb.cx = (screenFromX + screenToX) * 0.5 + Math.cos(spreadAngle) * lift;
      orb.cy = Math.min(screenFromY, screenToY) - 60 + Math.sin(spreadAngle) * lift * 0.6;
      orb.x1 = screenToX;
      orb.y1 = screenToY;
      orb.onArrive = i === 0 ? onArrive : undefined;
      orb.image.setPosition(screenFromX, screenFromY).setTint(i === 0 ? 0xffffff : color).setScale(0.75).setAlpha(0).setVisible(true);
    }
  }

  /** 바닥의 흙먼지. 회피, 넉백으로 미끄러질 때, 무거운 타격 때. */
  dust(x: number, y: number, count: number, now: number, spread = 40): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 110;
      this.spawn(TEX.dust, now, {
        x: x + Math.cos(angle) * spread * 0.3, y: y + Math.sin(angle) * spread * 0.15,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.35 - 25,
        life: 380 + Math.random() * 220, scale0: 0.45 + Math.random() * 0.3, scale1: 1.2 + Math.random() * 0.5,
        alpha0: 0.5, tint: 0xd9c49c, drag: 3, depthOffset: -2,
      });
    }
  }

  /** 쓰러진 슬라임이 터지며 흩어지는 파편과 바닥에 남는 얼룩 */
  splatter(x: number, y: number, color: number, now: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 260;
      this.spawn(TEX.drop, now, {
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.45,
        h: 30 + Math.random() * 20, vh: 260 + Math.random() * 300, gravity: 1500,
        life: 520 + Math.random() * 200, scale0: 0.5 + Math.random() * 0.6, scale1: 0.3,
        alpha0: 1, tint: color, drag: 1.5, depthOffset: 2,
      });
    }
    this.spawn(TEX.drop, now, { x, y, life: 900, scale0: 2.4, scale1: 3.4, alpha0: 0.55, tint: color, flat: 0.35, depthOffset: -3 });
    this.spawn(TEX.flash, now, { x, y: y - 30, life: 160, scale0: 0.6, scale1: 1.6, alpha0: 0.8, tint: 0xffffff, depthOffset: 400 });
  }

  /** 화면 크기가 바뀔 때 비네트 크기를 맞춘다. */
  layout(width: number): void {
    this.viewWidth = width;
    this.impactShade.setSize(width, VIEW_HEIGHT);
    this.screen.setSize(width, VIEW_HEIGHT);
  }

  /** 시온이 막지 못하고 정통으로 맞은 자리의 붉은 충격 섬광·참격선·방향성 스파크·충격 고리 */
  heroHurtBurst(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    now: number,
    heavy: boolean,
    groundY: number,
  ): void {
    const base = Math.atan2(dirY, dirX);
    const scale = heavy ? 1.18 : 0.88;
    // 피격 지점 중심 섬광(짧고 날카로운 붉은-살구 코어)
    this.spawn(TEX.flash, now, { x, y, life: heavy ? 95 : 75, scale0: 0.24 * scale, scale1: 0.72 * scale, alpha0: 0.82, tint: 0xffdcd4, depthOffset: 412 });
    this.spawn(TEX.flash, now, { x, y, life: heavy ? 150 : 120, scale0: 0.36 * scale, scale1: 1.05 * scale, alpha0: 0.48, tint: 0xff3228, depthOffset: 411 });
    // 피격 참격선(강피격 시 교차 X자 추가)
    const slashAngle = base + (dirX >= 0 ? -0.55 : 0.55);
    this.spawn(TEX.slash, now, { x, y, life: heavy ? 130 : 100, scale0: 0.72 * scale, scale1: 0.18, alpha0: 0.84, tint: 0xffc8be, rotation: slashAngle, depthOffset: 414 });
    this.spawn(TEX.slash, now, { x, y, life: heavy ? 160 : 125, scale0: 0.92 * scale, scale1: 0.24, alpha0: 0.58, tint: 0xff2e24, rotation: slashAngle, depthOffset: 413 });
    if (heavy) {
      this.spawn(TEX.slash, now, { x, y, life: 145, scale0: 0.82, scale1: 0.2, alpha0: 0.62, tint: 0xff4234, rotation: slashAngle + Math.PI * 0.52, depthOffset: 413 });
    }
    // 밀려나는 방향 뒤쪽으로 튀어 나가는 붉은 불꽃 스파크
    const count = heavy ? 10 : 6;
    const speedBase = heavy ? 780 : 600;
    for (let i = 0; i < count; i++) {
      const angle = base + (Math.random() - 0.5) * 1.45;
      const speed = speedBase * (0.55 + Math.random() * 0.6);
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.78,
        life: (heavy ? 155 : 120) + Math.random() * 65,
        scale0: (heavy ? 0.68 : 0.52) + Math.random() * 0.32, scale1: 0.1,
        alpha0: 0.9, tint: i % 3 === 0 ? 0xffd2c4 : i % 2 === 0 ? 0xff4538 : 0xff7b4a,
        drag: 5.2, align: true, depthOffset: 415,
      });
    }
    // 몸통 중심 충격 고리 (+ 강피격 시 바닥 충격파 고리)
    this.spawn(TEX.ring, now, { x, y, life: heavy ? 220 : 170, scale0: 0.2, scale1: heavy ? 1.25 : 0.92, alpha0: heavy ? 0.74 : 0.56, tint: 0xff453a, depthOffset: 410 });
    if (heavy) {
      this.spawn(TEX.ring, now, { x, y: groundY, life: 240, scale0: 0.28, scale1: 1.55, alpha0: 0.52, tint: 0xff5a45, flat: 0.42, depthOffset: -1 });
    }
  }

  /** 시온 피격 시 화면 가장자리만 붉게 조이는 비네트(실제 시간으로 사라진다). */
  hurtVignette(alpha: number, ms = 240): void {
    this.showVignette(alpha);
    this.vignetteAlpha = Math.max(this.vignetteAlpha * (this.vignetteLeft > 0 ? this.vignetteLeft / this.vignetteMs : 0), alpha);
    this.vignetteLeft = ms;
    this.vignetteMs = ms;
  }

  private showVignette(alpha: number): void {
    this.vignette.show('__BASE', this.viewWidth / 2, VIEW_HEIGHT / 2, this.viewWidth, VIEW_HEIGHT, alpha);
  }

  /**
   * 1~2프레임 고대비 임팩트 암전(실제 시간 기준).
   * 이미 더 진한 암전이 진행 중이면 약한 암전으로 덮어쓰지 않는다.
   */
  triggerImpactShade(color: number, alpha: number, holdMs: number, fadeMs: number): void {
    if (this.impactShadeElapsed >= 0 && alpha < this.impactShadeMax) return;
    this.impactShadeElapsed = 0;
    this.impactShadeHold = holdMs;
    this.impactShadeFade = fadeMs;
    this.impactShadeMax = alpha;
    this.impactShade.setFillStyle(color, 1).setAlpha(alpha).setVisible(true);
  }

  /**
   * 2프레임 흑백 먹선 임팩트 프레임: 연타 패링 최종 파훼·지연 참격 폭발·보스 막타 처형 피니시용.
   * 짧은 짙은 먹빛 암전과 밝은 섬광을 겹쳐 애니메이션식 극대비 쾌감을 만든다.
   */
  impactFrame(accentColor: number, durationMs = 64): void {
    const hold = Math.max(24, Math.round(durationMs * 0.52));
    const fade = Math.max(24, durationMs - hold);
    this.triggerImpactShade(0x06070c, 0.72, hold, fade);
    this.screenFlash(accentColor, 0.24, durationMs + 45);
  }

  /** 일섬 돌파 궤적: 출발점→도착점을 잇는 면도날 같은 백은·은청 직선 검선 1줄 + 얇은 출발 바람 고리 */
  flashPierceLine(fromX: number, fromY: number, toX: number, toY: number, now: number, isBreak = false): void {
    const dx = toX - fromX, dy = toY - fromY;
    const dist = Math.max(40, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const midX = (fromX + toX) * 0.5, midY = (fromY + toY) * 0.5 - 52;
    const lenScale = Math.max(1.5, Math.min(3.6, dist / 140));
    const popDepth = DEPTH_UI - 1.2;
    this.spawn(TEX.slashInk, now, {
      x: midX, y: midY, life: 165, scale0: lenScale * 0.72, scale1: lenScale * 0.52, alpha0: 0.72,
      tint: 0x060a14, rotation: angle, depthOverride: popDepth - 0.1,
    });
    this.iaidoCut(midX, midY, angle, isBreak ? 0xbef2ff : 0x8ce8ff, now, {
      lengthScale: lenScale, thickScale: 0.76, holdMs: 95, fadeMs: 75, depthOverride: popDepth,
    });
    this.thrustCone(fromX, fromY - 52, dx / dist, dy / dist, 0xb8f0ff, now);
  }

  /** 관통 일섬 0.165초 지연 절단: 처음 벤 단선이 '스윽—착!' 하며 깔끔하게 갈라지는 백은 마감 */
  delayedSeverBurst(x: number, y: number, angle: number, now: number, groundY: number): void {
    const popDepth = DEPTH_UI - 1;
    this.triggerImpactShade(0x050914, 0.34, 34, 28);
    this.spawn(TEX.slashInk, now, {
      x, y, life: 195, scale0: 1.55, scale1: 0.36, alpha0: 0.84, tint: 0x070b14, rotation: angle, depthOverride: popDepth - 0.1,
    });
    this.iaidoCut(x, y, angle, 0xa8f0ff, now, {
      lengthScale: 3.5, thickScale: 0.92, holdMs: 115, fadeMs: 85, depthOverride: popDepth,
    });
    this.spawn(TEX.star, now, {
      x, y, life: 165, scale0: 1.25, scale1: 0.18, alpha0: 0.96, tint: 0xeefbff, rotation: angle, depthOverride: popDepth + 0.15,
    });
    // 베기 축 양끝으로만 날카롭게 뻗는 정돈된 바늘 불티 8개
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? 0 : Math.PI;
      const a = angle + side + (Math.random() - 0.5) * 0.36;
      const sp = 480 + Math.random() * 440;
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.82,
        life: 135 + Math.random() * 75, scale0: 0.72 + Math.random() * 0.34, scale1: 0.08,
        alpha0: 0.94, tint: i % 2 === 0 ? 0xffffff : 0x8ee8ff, drag: 5.2, align: true, depthOverride: popDepth + 0.1,
      });
    }
    this.groundScar(x, groundY, angle, 'slash', now, 0.95);
  }

  /** 패링·반격으로 내상 체력을 즉시 되찾을 때 주인공 주위로 피어오르는 연두·금빛 랠리 회복 파동 */
  rallyHealPulse(x: number, y: number, now: number): void {
    this.spawn(TEX.ring, now, { x, y, life: 220, scale0: 0.24, scale1: 1.35, alpha0: 0.68, tint: 0x8ef5b4, flat: 0.42, depthOffset: -1 });
    for (let i = 0; i < 5; i++) {
      const ox = (i - 2) * 16;
      this.spawn(TEX.streak, now, {
        x: x + ox, y: y - 16, vx: ox * 1.4, vy: -190 - Math.random() * 90,
        life: 240 + Math.random() * 80, scale0: 0.42, scale1: 0.08,
        alpha0: 0.86, tint: i % 2 === 0 ? 0x9effc0 : 0xfff0a8, drag: 2.6, align: true, depthOffset: 405,
      });
    }
  }

  /**
   * 화면을 가로지르는 예리한 일섬 참격선(Iaido Cut).
   * 히트스톱·슬로우아웃 동안 선명하게 머문 뒤 가늘게 조여지며 번쩍 사라진다.
   */
  iaidoCut(
    x: number,
    y: number,
    angle: number,
    color: number,
    now: number,
    opts?: { lengthScale?: number; thickScale?: number; holdMs?: number; fadeMs?: number; depthOverride?: number },
  ): void {
    const cut = this.iaidoCuts[this.nextIaido];
    this.nextIaido = (this.nextIaido + 1) % MAX_IAIDO_CUTS;
    const lengthScale = opts?.lengthScale ?? 3.1;
    const thickScale = opts?.thickScale ?? 0.92;
    const depth = opts?.depthOverride ?? DEPTH_UI - 1;
    cut.born = now;
    cut.holdMs = opts?.holdMs ?? 120;
    cut.fadeMs = opts?.fadeMs ?? 85;
    cut.lengthScale = lengthScale;
    cut.thickScale = thickScale;
    cut.glow
      .setPosition(x, y)
      .setRotation(angle)
      .setTint(color)
      .setScale(lengthScale * 1.06, thickScale * 1.45)
      .setAlpha(0.76)
      .setDepth(depth)
      .setVisible(true);
    cut.core
      .setPosition(x, y)
      .setRotation(angle)
      .setTint(0xffffff)
      .setScale(lengthScale, thickScale * 0.56)
      .setAlpha(1)
      .setDepth(depth + 0.1)
      .setVisible(true);
  }

  /**
   * 일섬 적중 연출 (0~6단 — 차가운 백은·은청 면도날 단선 절단):
   * 둥근 인장·별·360° 스파크 난사를 덜어내고, 먹선 대비 + 예리한 백은 단선 1줄 + 방향성 바늘 불티만 남긴다.
   * 기절 처형(isBreak=true)일 때만 미세 각도로 얇은 진홍 포인트 선 1줄을 더해 처형 무게감을 구분한다.
   */
  breakFinisherBurst(x: number, y: number, angle: number, now: number, groundY: number, isBreak = false): void {
    const popDepth = DEPTH_UI - 1;
    this.triggerImpactShade(0x050914, isBreak ? 0.42 : 0.34, 36, 28);
    this.spawn(TEX.slashInk, now, {
      x, y, life: 185, scale0: 1.5, scale1: 0.35, alpha0: 0.86, tint: 0x070b14, rotation: angle, depthOverride: popDepth - 0.1,
    });
    this.iaidoCut(x, y, angle, 0x8ee8ff, now, {
      lengthScale: isBreak ? 3.4 : 3.0, thickScale: isBreak ? 0.94 : 0.84, holdMs: 115, fadeMs: 80, depthOverride: popDepth,
    });
    if (isBreak) {
      this.iaidoCut(x, y, angle + 0.11, 0xff5a76, now, {
        lengthScale: 2.9, thickScale: 0.46, holdMs: 100, fadeMs: 75, depthOverride: popDepth + 0.05,
      });
    }
    // 베기 진행 축으로만 날카롭게 뻗는 바늘 스파크 8줄기
    for (let i = 0; i < 8; i++) {
      const back = i >= 6 ? Math.PI : 0;
      const a = angle + back + (Math.random() - 0.5) * 0.34;
      const sp = 520 + Math.random() * 480;
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8,
        life: 130 + Math.random() * 75, scale0: 0.78 + Math.random() * 0.36, scale1: 0.08,
        alpha0: 0.96, tint: i % 3 === 0 ? 0xffffff : isBreak && i === 1 ? 0xff7890 : 0x92e8ff,
        drag: 5.0, align: true, depthOverride: popDepth + 0.15,
      });
    }
    this.groundScar(x, groundY, angle, 'slash', now, isBreak ? 1.05 : 0.88);
  }

  /**
   * 보스·마지막 적 처치 "피니시 컷":
   * - 1~2프레임 고대비 흑백 암전 위를 가르는 백금 대각선 일섬선
   */
  finishCut(x: number, y: number, angle: number, now: number): void {
    const popDepth = DEPTH_UI - 1;
    this.triggerImpactShade(0x040712, 0.58, 54, 42);
    this.iaidoCut(x, y, angle, 0xffe68a, now, { lengthScale: 4.1, thickScale: 1.04, holdMs: 155, fadeMs: 105, depthOverride: popDepth });
    this.spawn(TEX.flash, now, { x, y, life: 150, scale0: 0.42, scale1: 1.65, alpha0: 0.88, tint: 0xffffff, depthOverride: popDepth });
  }

  /** 공명 각성 시전 폭발: 무기 승급 단계 색의 2중 충격파 고리 + 방사형 잔광 + 상승 불티 */
  resonanceBurst(
    x: number,
    y: number,
    now: number,
    palette?: { primary: number; secondary: number; bright: number },
  ): void {
    const primary = palette?.primary ?? 0xffe478;
    const secondary = palette?.secondary ?? 0xffd552;
    const bright = palette?.bright ?? 0xfff3b2;
    const popDepth = DEPTH_UI - 1;
    this.spawn(TEX.ring, now, { x, y, life: 340, scale0: 0.3, scale1: 2.85, alpha0: 0.95, tint: primary, flat: 0.46, depthOffset: -1 });
    this.spawn(TEX.ring, now, { x, y: y - 55, life: 260, scale0: 0.25, scale1: 2.25, alpha0: 0.9, tint: 0xffffff, depthOverride: popDepth });
    this.spawn(TEX.flash, now, { x, y: y - 65, life: 210, scale0: 0.45, scale1: 1.9, alpha0: 0.88, tint: primary, depthOverride: popDepth });
    this.spawn(TEX.star, now, { x, y: y - 70, life: 280, scale0: 1.65, scale1: 0.4, alpha0: 0.96, tint: bright, rotation: 0, spin: 0.45, depthOverride: popDepth });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const sp = 240 + Math.random() * 260;
      this.spawn(TEX.orb, now, {
        x: x + Math.cos(a) * 18,
        y: y - 48 + Math.sin(a) * 12,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.48 - 110 - Math.random() * 90,
        life: 320 + Math.random() * 200,
        scale0: 0.44 + Math.random() * 0.26,
        scale1: 0.06,
        alpha0: 0.9,
        tint: i % 2 === 0 ? 0xffffff : secondary,
        drag: 3.4,
        depthOffset: 412,
      });
    }
    this.dust(x, y, 10, now, 85);
  }

  /** 공명 유지 중 시온 주변에서 부드럽게 피어오르는 공명 불티(무기 승급 단계 색 연동) */
  resonanceEmber(
    x: number,
    y: number,
    now: number,
    palette?: { primary: number; bright: number },
  ): void {
    const primary = palette?.primary ?? 0xffd24c;
    const bright = palette?.bright ?? 0xfff8d2;
    const ox = (Math.random() - 0.5) * 58;
    const oy = (Math.random() - 0.5) * 20;
    this.spawn(TEX.orb, now, {
      x: x + ox,
      y: y - 16 + oy,
      vx: (Math.random() - 0.5) * 28,
      vy: -78 - Math.random() * 68,
      life: 360 + Math.random() * 220,
      scale0: 0.26 + Math.random() * 0.2,
      scale1: 0.04,
      alpha0: 0.72,
      tint: Math.random() < 0.35 ? bright : primary,
      drag: 1.4,
      depthOffset: 24,
    });
  }

  /**
   * 바닥에 남는 검흔(slash) 또는 충격 균열(crater) 잔흔.
   * 캐릭터 발 아래 깊이(y - 8)에 깔려 약 3초 동안 천천히 식으며 사라진다.
   */
  groundScar(x: number, y: number, angle: number, kind: 'slash' | 'crater', now: number, scale = 1): void {
    const scar = this.groundScars[this.nextScar];
    this.nextScar = (this.nextScar + 1) % MAX_GROUND_SCARS;
    const isCrater = kind === 'crater';
    scar.born = now;
    scar.life = isCrater ? STYLE_COMBAT.groundScarCraterMs : STYLE_COMBAT.groundScarSlashMs;
    scar.alpha0 = isCrater ? 0.66 : 0.72;
    scar.image
      .setTexture(isCrater ? TEX.scarCrater : TEX.scarSlash)
      .setPosition(x, y)
      .setRotation(isCrater ? angle * 0.35 : angle)
      .setScale(scale, scale * (isCrater ? 0.54 : 0.68))
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setAlpha(scar.alpha0)
      .setDepth(y - 8)
      .setVisible(true);
  }

  /** 화면 전체를 아주 잠깐 물들인다 (실제 시간으로 사라진다). */
  screenFlash(color: number, alpha: number, ms = 130): void {
    this.screen.setFillStyle(color, 1).setAlpha(alpha).setVisible(true);
    this.screenAlpha = alpha;
    this.screenLeft = ms;
    this.screenMs = ms;
  }

  /** now: 게임 시계, realDelta: 실제 프레임 간격 */
  update(now: number, realDelta: number): void {
    const dt = Math.max(0, Math.min(50, now - this.lastNow)) / 1000;
    this.lastNow = now;
    for (const p of this.particles) {
      if (!p.image.visible) continue;
      const t = (now - p.born) / p.life;
      if (t >= 1) {
        p.image.setVisible(false);
        continue;
      }
      if (p.followTarget) {
        p.x = p.followTarget.x + (p.followOx ?? 0);
        p.y = p.followTarget.y + (p.followOy ?? 0);
      } else if (dt > 0) {
        const keep = Math.max(0, 1 - p.drag * dt);
        p.vx *= keep; p.vy *= keep;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.spin) p.rotation += p.spin * dt;
        if (p.gravity) {
          p.vh -= p.gravity * dt;
          p.h = Math.max(0, p.h + p.vh * dt);
          if (p.h === 0) { p.vh = 0; p.vx *= 0.6; p.vy *= 0.6; }
        }
      }
      if (p.followTarget && p.spin && dt > 0) p.rotation += p.spin * dt;
      if (dt === 0 && !p.followTarget && now !== p.born) continue;
      const scale = p.scale0 + (p.scale1 - p.scale0) * t;
      const depth = p.depthOverride ?? p.y + p.depthOffset;
      const alpha = p.brighten
        ? Math.min(1, p.alpha0 * (0.34 + 0.66 * (t ** 0.75)))
        : p.alpha0 * (1 - t) * (1 - t * 0.3);
      if (p.brighten && t >= 0.84) p.image.setTint(0xffffff);
      p.image.setPosition(p.x, p.y - p.h).setScale(scale, scale * p.flat)
        .setAlpha(alpha);
      if (p.image.depth !== depth) p.image.setDepth(depth);
      if (p.align && (p.vx || p.vy)) p.image.setRotation(Math.atan2(p.vy, p.vx));
      else p.image.setRotation(p.rotation);
    }
    for (const cut of this.iaidoCuts) {
      if (!cut.core.visible) continue;
      const age = now - cut.born;
      const total = cut.holdMs + cut.fadeMs;
      if (age < 0 || age >= total) {
        cut.core.setVisible(false);
        cut.glow.setVisible(false);
        continue;
      }
      if (age <= cut.holdMs) {
        const pulse = 1 - (age / Math.max(1, cut.holdMs)) * 0.16;
        cut.glow.setScale(cut.lengthScale * 1.06, cut.thickScale * 1.45 * pulse).setAlpha(0.76);
        cut.core.setScale(cut.lengthScale, cut.thickScale * 0.56 * pulse).setAlpha(1);
      } else {
        const f = (age - cut.holdMs) / Math.max(1, cut.fadeMs);
        const squeeze = Math.max(0.04, (1 - f) * (1 - f));
        cut.glow.setScale(cut.lengthScale * (1.06 + f * 0.14), cut.thickScale * 1.2 * squeeze).setAlpha(0.76 * (1 - f));
        cut.core.setScale(cut.lengthScale * (1 + f * 0.12), cut.thickScale * 0.48 * squeeze).setAlpha(1 - f);
      }
    }
    for (const scar of this.groundScars) {
      if (!scar.image.visible) continue;
      const t = (now - scar.born) / scar.life;
      if (t < 0 || t >= 1) {
        scar.image.setVisible(false);
        continue;
      }
      // 초반 45%는 또렷하게 남고, 후반 55%에서 부드럽게 스며 사라진다.
      const fade = t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.55);
      scar.image.setAlpha(scar.alpha0 * fade * fade);
    }
    if (this.impactShadeElapsed >= 0) {
      this.impactShadeElapsed += realDelta;
      const a = parryImpactShadeAlpha(this.impactShadeElapsed, this.impactShadeHold, this.impactShadeFade, this.impactShadeMax);
      if (a <= 0) {
        this.impactShadeElapsed = -1;
        this.impactShade.setVisible(false);
      } else {
        this.impactShade.setAlpha(a).setVisible(true);
      }
    }
    if (this.thunderDirty) {
      this.thunderGraphic.clear();
      this.thunderDirty = false;
    }
    if (this.thunderBolts.length > 0) {
      this.thunderDirty = true;
      let write = 0;
      for (let i = 0; i < this.thunderBolts.length; i++) {
        const b = this.thunderBolts[i];
        if (now - b.born < b.life) this.thunderBolts[write++] = b;
      }
      this.thunderBolts.length = write;
      for (const b of this.thunderBolts) {
        const t = Math.max(0, Math.min(1, (now - b.born) / b.life));
        const fade = (1 - t) * (1 - t * 0.4);
        const jitter = t < 0.35 ? (1 - t / 0.35) * 4 : 0;
        // 검붉은 혈홍 외곽 오라 → 선명한 진홍 코어 → 면도날 순백 중심선
        this.drawThunderPoly(b.main, 20 * (1 - t * 0.38), 0x8c0a22, 0.42 * fade, jitter);
        this.drawThunderPoly(b.main, 9.2 * (1 - t * 0.42), 0xff1e42, 0.88 * fade, jitter);
        this.drawThunderPoly(b.main, 3.2 * (1 - t * 0.48), 0xfff0f2, 0.96 * fade, jitter);
        for (const br of b.branches) {
          this.drawThunderPoly(br, 5.0 * (1 - t * 0.42), 0x9c0e2a, 0.58 * fade, jitter);
          this.drawThunderPoly(br, 1.8 * (1 - t * 0.48), 0xff8098, 0.88 * fade, jitter);
        }
      }
    }
    if (this.screenLeft > 0) {
      this.screenLeft -= realDelta;
      const k = Math.max(0, this.screenLeft / this.screenMs);
      this.screen.setAlpha(this.screenAlpha * k);
      if (k === 0) this.screen.setVisible(false);
    }
    if (this.vignetteLeft > 0) {
      this.vignetteLeft -= realDelta;
      const k = Math.max(0, this.vignetteLeft / this.vignetteMs);
      if (k === 0) this.vignette.hide();
      else this.showVignette(this.vignetteAlpha * k * k);
    }
    for (const orb of this.screenOrbs) {
      if (!orb.image.visible) continue;
      orb.elapsed += realDelta;
      if (orb.elapsed < 0) continue;
      const t = orb.elapsed / orb.duration;
      if (t >= 1) {
        orb.image.setVisible(false);
        const cb = orb.onArrive;
        orb.onArrive = undefined;
        cb?.();
        continue;
      }
      // 가속하며 HUD 구슬로 빨려 들어가는 2차 베지어 궤적
      const u = t * t * (3 - 2 * t);
      const inv = 1 - u;
      const px = inv * inv * orb.x0 + 2 * inv * u * orb.cx + u * u * orb.x1;
      const py = inv * inv * orb.y0 + 2 * inv * u * orb.cy + u * u * orb.y1;
      const sc = 0.55 + 0.55 * Math.sin(t * Math.PI);
      orb.image.setPosition(px, py).setScale(sc).setAlpha(Math.min(1, t * 4) * (1 - t * 0.25));
    }
  }

  /** 7단 검붉은 발도 직전 웅크림: 칠흑·심홍 정적 속에서 칼집 한 점으로 검붉은 기운이 수렴한다. */
  thunderIaidoCharge(x: number, y: number, now: number): void {
    const topDepth = DEPTH_UI - 2.5;
    this.impactShadeElapsed = 0;
    this.impactShadeHold = 135;
    this.impactShadeFade = 80;
    this.impactShadeMax = 0.48;
    this.impactShade.setFillStyle(0x0b0206, 1).setAlpha(this.impactShadeMax).setVisible(true);

    // 칼집 높이로 깔끔하게 수축하는 진홍 집중 고리 1개 + 순백·진홍 십자 섬광
    this.spawn(TEX.ring, now, {
      x, y: y - 48, life: 150, scale0: 1.65, scale1: 0.14, alpha0: 0.9,
      tint: 0xff264a, depthOverride: topDepth,
    });
    this.spawn(TEX.star, now, {
      x, y: y - 48, life: 150, scale0: 0.22, scale1: 1.25, alpha0: 0.96,
      tint: 0xff9eb0, spin: 3.2, depthOverride: topDepth + 0.1,
    });
    // 칼집으로 빨려 드는 검붉은 잔광 바늘 6줄기
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.35;
      const r = 48 + Math.random() * 28;
      const speed = 190 + Math.random() * 110;
      this.spawn(TEX.streak, now, {
        x: x + Math.cos(a) * r, y: y - 46 + Math.sin(a) * r * 0.52,
        vx: -Math.cos(a) * speed, vy: -Math.sin(a) * speed * 0.52,
        life: 110 + Math.random() * 35, scale0: 0.56, scale1: 0.08, alpha0: 0.92,
        tint: i % 2 === 0 ? 0xff2e50 : 0x9c1028, align: true, depthOverride: topDepth,
      });
    }
  }

  /**
   * 7단 검붉은 발도 돌파 순간:
   * 둥근 브러시/플래시 덩어리 없이 칠흑·심홍 암전 위로 검붉은 직선 검기와 날카로운 혈홍 아크가 공간을 가른다.
   * (실제 체력 피해와 참격 파열은 납도 순간까지 아껴 둔다.)
   */
  thunderIaidoFlash(fromX: number, fromY: number, toX: number, toY: number, now: number): void {
    const topDepth = DEPTH_UI - 1.4;
    const dx = toX - fromX, dy = toY - fromY;
    const dist = Math.max(40, Math.hypot(dx, dy));
    const ux = dx / dist, uy = dy / dist;
    const px = -uy, py = ux;
    const angle = Math.atan2(dy, dx);
    const midX = (fromX + toX) * 0.5, midY = (fromY + toY) * 0.5 - 54;

    // 짙은 칠흑·혈홍 암전 임팩트 프레임
    this.impactShadeElapsed = 0;
    this.impactShadeHold = 78;
    this.impactShadeFade = 135;
    this.impactShadeMax = 0.58;
    this.impactShade.setFillStyle(0x090205, 1).setAlpha(this.impactShadeMax).setVisible(true);
    this.screenFlash(0xff1e42, 0.16, 95);

    // 출발점 바닥 검흔 + 얇은 진홍 지면 충격 고리 1개
    this.groundScar(fromX, fromY, angle, 'slash', now, 1.1);
    this.spawn(TEX.ring, now, {
      x: fromX, y: fromY, life: 250, scale0: 0.25, scale1: 2.35, alpha0: 0.85,
      tint: 0xd91438, flat: 0.38, depthOffset: -1,
    });

    // 경로 전체를 가르는 먹빛 칼자국 + 검붉은 직선 주 검선
    const lenScale = Math.max(2.0, Math.min(4.4, dist / 120));
    this.spawn(TEX.slashInk, now, {
      x: midX, y: midY, life: 260, scale0: lenScale * 0.78, scale1: lenScale * 0.56, alpha0: 0.88,
      tint: 0x0b0205, rotation: angle, depthOverride: topDepth - 0.2,
    });
    this.iaidoCut(midX, midY, angle, 0xd91438, now, {
      lengthScale: lenScale, thickScale: 1.02, holdMs: 145, fadeMs: 115, depthOverride: topDepth - 0.05,
    });

    // 경로를 따라 예리하게 찢어지는 검붉은 검기 메인 아크 + 3갈래 날카로운 잔선
    const steps = Math.max(7, Math.min(14, Math.round(dist / 34)));
    const main: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const env = Math.sin(f * Math.PI);
      const zig = i === 0 || i === steps ? 0 : ((i % 2 === 0 ? 1 : -1) * (6 + Math.random() * 8)) * env;
      main.push({
        x: fromX + dx * f + px * zig,
        y: (fromY - 54) + dy * f + py * zig,
      });
    }
    const branches: Array<Array<{ x: number; y: number }>> = [];
    for (let b = 0; b < 3; b++) {
      const idx = Math.max(1, Math.min(steps - 1, Math.floor(((b + 0.8) / 3.6) * steps)));
      const anchor = main[idx];
      const side = b % 2 === 0 ? 1 : -1;
      const branchLen = 46 + Math.random() * 44;
      const bPts = [anchor];
      for (let k = 1; k <= 2; k++) {
        const bf = k / 2;
        bPts.push({
          x: anchor.x + ux * branchLen * bf * 0.78 + px * side * branchLen * bf * 0.52,
          y: anchor.y + uy * branchLen * bf * 0.78 + py * side * branchLen * bf * 0.52,
        });
      }
      branches.push(bPts);
    }
    this.thunderBolts.push({ born: now, life: 310, main, branches });

    // 돌파 방향으로만 날카롭게 흐르는 검붉은·순백 바늘 스파크 12줄기
    for (let i = 0; i < 12; i++) {
      const f = Math.random();
      const sx = fromX + dx * f + px * (Math.random() - 0.5) * 18;
      const sy = (fromY - 54) + dy * f + py * (Math.random() - 0.5) * 18;
      const spread = angle + (Math.random() - 0.5) * 0.36;
      const sp = 360 + Math.random() * 440;
      this.spawn(TEX.streak, now, {
        x: sx, y: sy, vx: Math.cos(spread) * sp, vy: Math.sin(spread) * sp, drag: 5.8,
        life: 145 + Math.random() * 95, scale0: 0.72 + Math.random() * 0.42, scale1: 0.08, alpha0: 0.96,
        tint: i % 4 === 0 ? 0xfff0f4 : i % 2 === 0 ? 0xff2848 : 0x8f0d28, align: true, depthOverride: topDepth + 0.1,
      });
    }
  }

  /** 7단 발도 납도('찰칵!') 순간: 시온의 칼집에서 번쩍이는 순백·진홍 십자 섬광 */
  iaidoSheathGlint(x: number, y: number, now: number): void {
    const topDepth = DEPTH_UI - 1.1;
    const gx = x, gy = y - 48;
    this.spawn(TEX.slash, now, {
      x: gx, y: gy, life: 170, scale0: 1.45, scale1: 0.12, alpha0: 1,
      tint: 0xff3b5c, rotation: 0, depthOverride: topDepth,
    });
    this.spawn(TEX.star, now, {
      x: gx, y: gy, life: 185, scale0: 1.45, scale1: 0.18, alpha0: 1,
      tint: 0xffffff, rotation: 0, depthOverride: topDepth + 0.1,
    });
    this.spawn(TEX.ring, now, {
      x: gx, y: gy, life: 200, scale0: 0.18, scale1: 1.65, alpha0: 0.88,
      tint: 0xff2e50, depthOverride: topDepth - 0.05,
    });
  }

  /**
   * 7단 검붉은 발도 납도 참격 파열 (수직 낙뢰 없음):
   * 칼집에 칼을 꽂아 넣는('찰칵!') 순간, 베임선이 그어져 있던 적 몸에서 검붉은 참격이 일괄 파열한다.
   */
  thunderSeverBurst(x: number, y: number, angle: number, now: number, groundY: number): void {
    const topDepth = DEPTH_UI - 1.2;
    this.impactShadeElapsed = 0;
    this.impactShadeHold = 58;
    this.impactShadeFade = 92;
    this.impactShadeMax = 0.62;
    this.impactShade.setFillStyle(0x0b0205, 1).setAlpha(this.impactShadeMax).setVisible(true);
    this.screenFlash(0xff264a, 0.2, 110);

    // 먹빛 칼자국 + 강렬한 검붉은 주 참격선 + 좁은 각도 교차 참격선 (둥근 플래시·수직 낙뢰 제거)
    for (const [offset, color, len, thick] of [
      [0, 0xff1e42, 4.0, 1.32],
      [0.34, 0x9e0f28, 3.2, 0.92],
    ] as const) {
      this.spawn(TEX.slashInk, now, {
        x, y, life: 240, scale0: 1.85, scale1: 0.42, alpha0: 0.92,
        tint: 0x0a0205, rotation: angle + offset, depthOverride: topDepth - 0.1,
      });
      this.iaidoCut(x, y, angle + offset, color, now, {
        lengthScale: len, thickScale: thick, holdMs: 145, fadeMs: 115, depthOverride: topDepth,
      });
    }
    this.spawn(TEX.star, now, {
      x, y, life: 195, scale0: 1.6, scale1: 0.22, alpha0: 0.98,
      tint: 0xffd0da, rotation: angle, depthOverride: topDepth + 0.15,
    });
    this.spawn(TEX.ring, now, {
      x, y: groundY, life: 280, scale0: 0.26, scale1: 2.55, alpha0: 0.9,
      tint: 0xff2448, flat: 0.38, depthOffset: -1,
    });
    // 베기 축 양끝으로 날카롭게 찢어지는 검붉은·순백 바늘 스파크 12줄기
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 0 : Math.PI;
      const a = angle + side + (Math.random() - 0.5) * 0.52;
      const sp = 520 + Math.random() * 540;
      this.spawn(TEX.streak, now, {
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.82,
        life: 165 + Math.random() * 95, scale0: 0.85 + Math.random() * 0.45, scale1: 0.08,
        alpha0: 0.98, tint: i % 4 === 0 ? 0xffffff : i % 2 === 0 ? 0xff2848 : 0x8c0c24,
        drag: 4.8, align: true, depthOverride: topDepth + 0.12,
      });
    }
    this.groundScar(x, groundY, angle, 'slash', now, 1.25);
  }

  /**
   * 4속성(서리·부식·안개·물결) 및 기본(힘) 흡수 방출 전용 브러시 이펙트.
   * 7단(burst=true)일수록 스케일·회전·잔광 파편이 크게 터진다.
   */
  elementBurst(
    element: AbsorbElement,
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    tier: number,
    burst: boolean,
    now: number,
    groundY: number,
  ): void {
    const scale = (burst ? 1.12 : 0.82) + Math.min(7, tier) * 0.048;
    const angle = Math.atan2(dirY * VERTICAL_SPEED_RATIO, dirX);
    const topDepth = DEPTH_UI - 1.6;
    const hasEl = this.hasAtlasFrame(TEX.elementBursts, 'frost-burst');

    if (element === 'frost') {
      if (this.hasAtlasFrame(TEX.combatBursts, 'parry-ink-ring')) {
        this.spawn(TEX.combatBursts, now, {
          frame: 'parry-ink-ring', additive: false,
          x, y, life: 220, scale0: 0.3 * scale, scale1: 0.92 * scale, alpha0: 0.52,
          rotation: angle, spin: 0.5, depthOverride: topDepth - 0.1,
        });
      }
      if (hasEl) {
        this.spawn(TEX.elementBursts, now, {
          frame: 'frost-burst', additive: true,
          x, y, life: burst ? 330 : 250, scale0: 0.36 * scale, scale1: 1.18 * scale, alpha0: 1,
          rotation: angle * 0.3, spin: 0.65, depthOverride: topDepth,
        });
        this.spawn(TEX.elementBursts, now, {
          frame: 'frost-ground-ring', additive: true,
          x, y: groundY, life: burst ? 440 : 320, scale0: 0.28 * scale, scale1: 1.08 * scale, alpha0: 0.94,
          flat: 0.4, depthOffset: -1,
        });
      }
      for (let i = 0; i < (burst ? 14 : 9); i++) {
        const a = (i / (burst ? 14 : 9)) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const sp = (260 + Math.random() * 340) * scale;
        this.spawn(TEX.streak, now, {
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.72,
          life: 180 + Math.random() * 110, scale0: 0.65, scale1: 0.12, alpha0: 0.95,
          tint: i % 2 === 0 ? 0xffffff : 0x8fe4ff, drag: 5.2, align: true, depthOverride: topDepth,
        });
      }
      return;
    }

    if (element === 'corrosion') {
      if (hasEl) {
        this.spawn(TEX.elementBursts, now, {
          frame: 'corrosion-burst', additive: true,
          x, y, life: burst ? 340 : 260, scale0: 0.34 * scale, scale1: 1.16 * scale, alpha0: 0.98,
          rotation: Math.random() * Math.PI, spin: 1.5, depthOverride: topDepth,
        });
        this.spawn(TEX.elementBursts, now, {
          frame: 'corrosion-puddle', additive: true,
          x, y: groundY, life: burst ? 420 : 320, scale0: 0.32 * scale, scale1: 1.12 * scale, alpha0: 0.88,
          flat: 0.4, depthOffset: -1,
        });
      }
      for (let i = 0; i < (burst ? 14 : 9); i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (180 + Math.random() * 240) * scale;
        this.spawn(TEX.orb, now, {
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 - 90 - Math.random() * 80,
          life: 260 + Math.random() * 160, scale0: 0.34 + Math.random() * 0.22, scale1: 0.06, alpha0: 0.92,
          tint: i % 3 === 0 ? 0xffe478 : i % 3 === 1 ? 0x9ceeff : 0xdcb8ff, drag: 3.6, depthOffset: 410,
        });
      }
      return;
    }

    if (element === 'mist') {
      if (hasEl) {
        this.spawn(TEX.elementBursts, now, {
          frame: 'mist-burst', additive: true,
          x, y, life: burst ? 360 : 280, scale0: 0.38 * scale, scale1: 1.24 * scale, alpha0: 0.96,
          rotation: angle, spin: 1.85, depthOverride: topDepth,
        });
        const wispCount = burst ? 4 : 3;
        for (let i = 0; i < wispCount; i++) {
          const wa = angle + (i - (wispCount - 1) / 2) * 0.62;
          const sp = (260 + i * 45) * scale;
          this.spawn(TEX.elementBursts, now, {
            frame: 'mist-wisp', additive: true,
            x, y, vx: Math.cos(wa) * sp, vy: Math.sin(wa) * sp * 0.72,
            life: burst ? 340 : 260, scale0: 0.42 * scale, scale1: 0.88 * scale, alpha0: 0.88,
            rotation: wa, drag: 4.5, depthOffset: 408,
          });
        }
      }
      return;
    }

    if (element === 'water') {
      if (hasEl) {
        this.spawn(TEX.elementBursts, now, {
          frame: 'water-surge', additive: true,
          x: x + dirX * 26, y: y + dirY * 12,
          vx: dirX * (burst ? 360 : 240), vy: dirY * VERTICAL_SPEED_RATIO * (burst ? 360 : 240),
          life: burst ? 340 : 260, scale0: 0.48 * scale, scale1: (burst ? 1.48 : 1.12) * scale, alpha0: 1,
          rotation: angle, drag: 4.8, depthOverride: topDepth,
        });
        this.spawn(TEX.elementBursts, now, {
          frame: 'water-ripple', additive: true,
          x, y: groundY, life: burst ? 420 : 320, scale0: 0.32 * scale, scale1: (burst ? 1.38 : 1.05) * scale, alpha0: 0.92,
          flat: 0.42, depthOffset: -1,
        });
      }
      for (let i = 0; i < (burst ? 16 : 10); i++) {
        const a = angle + (Math.random() - 0.5) * 1.5;
        const sp = (320 + Math.random() * 380) * scale;
        this.spawn(TEX.orb, now, {
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.65 - 45,
          life: 200 + Math.random() * 140, scale0: 0.34 + Math.random() * 0.24, scale1: 0.06, alpha0: 0.9,
          tint: i % 2 === 0 ? 0xe8feff : 0x56d8ff, drag: 4.6, depthOffset: 410,
        });
      }
      return;
    }

    // force(기본 기운) 7단 폭발 시 먹빛+황금 충격파 한 겹 보강
    if (burst && this.hasAtlasFrame(TEX.combatBursts, 'parry-burst-gold')) {
      this.spawn(TEX.combatBursts, now, {
        frame: 'parry-burst-gold', additive: true,
        x, y, life: 240, scale0: 0.42 * scale, scale1: 1.08 * scale, alpha0: 0.92,
        rotation: angle, spin: 0.6, depthOverride: topDepth,
      });
    }
  }

  /** 시온 편 정화 결계진(부식 웅덩이)과 빙결 적 발밑 서리 룬 고리를 브러시 스프라이트로 동기화한다. */
  syncElementGrounds(
    pools: ReadonlyArray<{ x: number; y: number; until: number; rx: number; ry: number }>,
    chilled: ReadonlyArray<{ x: number; y: number }>,
    now: number,
  ): void {
    const hasSeal = this.hasAtlasFrame(TEX.elementBursts, 'corrosion-puddle');
    for (let i = 0; i < this.poolSprites.length; i++) {
      const { wrap, img } = this.poolSprites[i];
      const pool = pools[i];
      if (!pool || !hasSeal) {
        wrap.setVisible(false);
        continue;
      }
      const left = Math.min(1, Math.max(0, (pool.until - now) / 600));
      const pulse = 1 + 0.03 * Math.sin(now / 130 + i);
      // 384×384 셀 안 외곽 금빛 결계 고리 지름(300px)을 실제 피해 반경(pool.rx·ry)과 1:1 일치시킨다(2 × 384 / 300 = 2.56).
      const scaleX = ((pool.rx * 2.56) / 384) * pulse;
      const scaleY = ((pool.ry * 2.56) / 384) * pulse;
      wrap.setPosition(pool.x, pool.y).setScale(scaleX, scaleY).setVisible(true);
      img.setRotation((now / 1600) + i * 1.1).setAlpha(0.92 * left);
    }

    const hasFrost = this.hasAtlasFrame(TEX.elementBursts, 'frost-ground-ring');
    for (let i = 0; i < this.frostRings.length; i++) {
      const { wrap, img } = this.frostRings[i];
      const target = chilled[i];
      if (!target || !hasFrost) {
        wrap.setVisible(false);
        continue;
      }
      const pulse = 1 + 0.05 * Math.sin(now / 110 + i * 0.9);
      wrap.setPosition(target.x, target.y).setScale(0.36 * pulse, 0.145 * pulse).setVisible(true);
      img.setRotation(-(now / 1900) + i * 0.7).setAlpha(0.72 + 0.18 * Math.sin(now / 90 + i));
    }
  }

  syncCladReturns(shots: Parameters<StoneCladReturns['sync']>[0]): boolean {
    return this.returnedClad.sync(shots);
  }

  syncSmallReturns(shots: Parameters<BossPatternReturns['sync']>[0]): ReturnType<BossPatternReturns['sync']> {
    return this.returnedSmall.sync(shots);
  }

  syncKargasReturns(shots: readonly (RockFlight & { source: { kind?: string }; projectileArt?: string })[]): boolean {
    if (!this.returnedRocks.ready) return false;
    for (const shot of shots) {
      if (shot.source.kind === 'kargas' && !shot.projectileArt) this.returnedRocks.put(shot);
    }
    this.returnedRocks.finish();
    return true;
  }

  kargasDeflect(x: number, y: number, dx: number, dy: number, now: number): boolean {
    if (!this.hasAtlasFrame(KARGAS_FIRE_ART, 'rock-parry')) return false;
    this.spawn(KARGAS_FIRE_ART, now, {
      frame: 'rock-parry', additive: false, x, y, life: 240, scale0: 0.36, scale1: 0.75, alpha0: 1,
      rotation: Math.atan2(dy, dx), depthOverride: 9002,
    });
    return true;
  }

  private hasAtlasFrame(texture: string, frame: string): boolean {
    return this.scene.textures.exists(texture) && this.scene.textures.get(texture).has(frame);
  }

  private drawThunderPoly(pts: Array<{ x: number; y: number }>, width: number, color: number, alpha: number, jitter: number): void {
    if (pts.length < 2) return;
    this.thunderGraphic.lineStyle(width, color, alpha).beginPath();
    this.thunderGraphic.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const jx = i < pts.length - 1 && jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
      const jy = i < pts.length - 1 && jitter > 0 ? (Math.random() - 0.5) * jitter : 0;
      this.thunderGraphic.lineTo(pts[i].x + jx, pts[i].y + jy);
    }
    this.thunderGraphic.strokePath();
  }

  private spawn(texture: string, now: number, o: {
    frame?: string; additive?: boolean;
    x: number; y: number; vx?: number; vy?: number; h?: number; vh?: number; gravity?: number; drag?: number;
    life: number; scale0: number; scale1: number; alpha0: number; tint?: number; flat?: number; align?: boolean;
    rotation?: number; spin?: number; depthOffset?: number; depthOverride?: number;
    brighten?: boolean; followTarget?: { readonly x: number; readonly y: number }; followOx?: number; followOy?: number;
  }): void {
    const p = this.particles[this.next];
    this.next = (this.next + 1) % MAX_PARTICLES;
    p.born = now;
    p.life = o.life;
    p.x = o.x;
    p.y = o.y;
    p.vx = o.vx ?? 0;
    p.vy = o.vy ?? 0;
    p.h = o.h ?? 0;
    p.vh = o.vh ?? 0;
    p.gravity = o.gravity ?? 0;
    p.drag = o.drag ?? 0;
    p.scale0 = o.scale0;
    p.scale1 = o.scale1;
    p.flat = o.flat ?? 1;
    p.alpha0 = o.alpha0;
    p.align = o.align ?? false;
    p.rotation = o.rotation ?? 0;
    p.spin = o.spin ?? 0;
    p.depthOffset = o.depthOffset ?? 0;
    p.depthOverride = o.depthOverride;
    p.brighten = o.brighten ?? false;
    p.followTarget = o.followTarget;
    p.followOx = o.followOx;
    p.followOy = o.followOy;
    // 흙먼지·슬라임 파편·먹빛 인장/칼자국 바탕은 빛이 아니라서 더하기 합성을 쓰지 않는다.
    const additive = o.additive ?? (texture !== TEX.dust && texture !== TEX.drop && texture !== TEX.sealInk && texture !== TEX.slashInk);
    const initRot = o.align && (o.vx || o.vy) ? Math.atan2(o.vy ?? 0, o.vx ?? 0) : (o.rotation ?? 0);
    const initAlpha = o.brighten ? o.alpha0 * 0.34 : o.alpha0;
    p.image.setTexture(texture, o.frame).setRotation(initRot)
      .setBlendMode(additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
      .setPosition(o.x, o.y - p.h).setScale(o.scale0, o.scale0 * p.flat).setAlpha(initAlpha)
      .setDepth(o.depthOverride ?? o.y + p.depthOffset).setVisible(true);
    if (o.tint !== undefined) p.image.setTint(o.tint);
    else p.image.clearTint();
  }
}

function makeTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX.flash)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // 가운데가 밝고 가장자리로 갈수록 옅어지는 원
  const radial = (key: string, r: number, steps: number, power: number) => {
    g.clear();
    for (let i = steps; i >= 1; i--) {
      const k = i / steps;
      g.fillStyle(0xffffff, Math.pow(1 - k, power) * 0.9 + 0.02).fillCircle(r, r, r * k);
    }
    g.generateTexture(key, r * 2, r * 2);
  };
  radial(TEX.flash, 64, 16, 1.6);
  radial(TEX.dust, 24, 8, 1.2);
  // 면도날 스파크 한 줄기: 극도로 가늘고 길게 뻗는 강철 불티
  g.clear().fillStyle(0xffffff, 1).fillPoints([
    new Phaser.Math.Vector2(0, 2), new Phaser.Math.Vector2(62, 0), new Phaser.Math.Vector2(96, 2), new Phaser.Math.Vector2(62, 4),
  ], true);
  g.generateTexture(TEX.streak, 96, 4);
  // 충격파 고리
  g.clear().lineStyle(6, 0xffffff, 0.9).strokeCircle(64, 64, 58).lineStyle(14, 0xffffff, 0.25).strokeCircle(64, 64, 52);
  g.generateTexture(TEX.ring, 128, 128);
  // 양 끝이 가늘어지는 초승달. 긴 축을 실제 검날에 맞춰 회전시킨다.
  const arc = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    return new Phaser.Math.Vector2(4 + 120 * t, 28 - 18 * Math.sin(Math.PI * t));
  });
  const inner = arc.map(({ x, y }, i) => new Phaser.Math.Vector2(x, y + 8 * Math.sin(Math.PI * i / 24))).reverse();
  g.clear().lineStyle(5, 0xffffff, 0.19).strokePoints(arc).fillStyle(0xffffff, 1).fillPoints([...arc, ...inner], true);
  g.generateTexture(TEX.parryCrescent, 128, 56);
  // 파편 방울
  g.clear().fillStyle(0xffffff, 1).fillCircle(9, 9, 8).fillStyle(0xffffff, 0.5).fillCircle(9, 9, 9);
  g.generateTexture(TEX.drop, 18, 18);
  // 4방향 예리한 십자 섬광(패링 섬광 · 공격 예고 안광)
  const s = 64;
  g.clear();
  g.fillStyle(0xffffff, 0.28).fillCircle(s, s, 14);
  g.fillStyle(0xffffff, 0.96).fillPoints([
    new Phaser.Math.Vector2(s, 0), new Phaser.Math.Vector2(s + 5, s - 5),
    new Phaser.Math.Vector2(s * 2, s), new Phaser.Math.Vector2(s + 5, s + 5),
    new Phaser.Math.Vector2(s, s * 2), new Phaser.Math.Vector2(s - 5, s + 5),
    new Phaser.Math.Vector2(0, s), new Phaser.Math.Vector2(s - 5, s - 5),
  ], true);
  g.fillStyle(0xffffff, 1).fillCircle(s, s, 6);
  g.generateTexture(TEX.star, s * 2, s * 2);
  // 날카롭게 찢어지는 백은 참격선
  g.clear();
  g.fillStyle(0xffffff, 0.34).fillPoints([
    new Phaser.Math.Vector2(0, 6), new Phaser.Math.Vector2(120, 0.5), new Phaser.Math.Vector2(240, 6), new Phaser.Math.Vector2(120, 11.5),
  ], true);
  g.fillStyle(0xffffff, 1).fillPoints([
    new Phaser.Math.Vector2(10, 6), new Phaser.Math.Vector2(120, 3.5), new Phaser.Math.Vector2(230, 6), new Phaser.Math.Vector2(120, 8.5),
  ], true);
  g.generateTexture(TEX.slash, 240, 12);
  // 참격선 뒤의 비-가산 먹빛 칼자국(대비 강화)
  g.clear();
  g.fillStyle(0xffffff, 0.92).fillPoints([
    new Phaser.Math.Vector2(0, 8), new Phaser.Math.Vector2(120, 1), new Phaser.Math.Vector2(240, 8), new Phaser.Math.Vector2(120, 15),
  ], true);
  g.generateTexture(TEX.slashInk, 240, 16);
  // 공명 흡입 조각 오브
  radial(TEX.orb, 16, 10, 1.8);
  // 바닥 검흔(어두운 패임 + 미세한 잔열)
  g.clear();
  g.fillStyle(0x0c0908, 0.56).fillPoints([
    new Phaser.Math.Vector2(4, 14), new Phaser.Math.Vector2(80, 4), new Phaser.Math.Vector2(156, 14), new Phaser.Math.Vector2(80, 24),
  ], true);
  g.fillStyle(0x1c1410, 0.78).fillPoints([
    new Phaser.Math.Vector2(14, 14), new Phaser.Math.Vector2(80, 8), new Phaser.Math.Vector2(146, 14), new Phaser.Math.Vector2(80, 20),
  ], true);
  g.lineStyle(2, 0xd8a86a, 0.42).beginPath().moveTo(24, 14).lineTo(136, 14).strokePath();
  g.generateTexture(TEX.scarSlash, 160, 28);
  // 바닥 충격 균열(방사형 갈라짐 + 어두운 분화구)
  const cr = 72;
  g.clear();
  g.fillStyle(0x100b08, 0.46).fillCircle(cr, cr, 34);
  g.fillStyle(0x070504, 0.62).fillCircle(cr, cr, 18);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.1);
    const r1 = 12;
    const r2 = i % 2 === 0 ? 64 : 50;
    const midA = a + (i % 2 === 0 ? 0.14 : -0.14);
    g.lineStyle(i % 2 === 0 ? 3.2 : 2.2, 0x0a0706, 0.8).beginPath()
      .moveTo(cr + Math.cos(a) * r1, cr + Math.sin(a) * r1)
      .lineTo(cr + Math.cos(midA) * (r2 * 0.55), cr + Math.sin(midA) * (r2 * 0.55))
      .lineTo(cr + Math.cos(a) * r2, cr + Math.sin(a) * r2)
      .strokePath();
    g.lineStyle(1, 0xcab08a, 0.22).beginPath()
      .moveTo(cr + Math.cos(a) * (r1 + 2), cr + Math.sin(a) * (r1 + 2))
      .lineTo(cr + Math.cos(midA) * (r2 * 0.52), cr + Math.sin(midA) * (r2 * 0.52))
      .strokePath();
  }
  g.generateTexture(TEX.scarCrater, cr * 2, cr * 2);
  // 일섬 먹빛 원형 바탕(끊어진 붓선 느낌의 어두운 인장 원)
  const ir = 96;
  g.clear();
  g.fillStyle(0xffffff, 0.44).fillCircle(ir, ir, 46);
  g.lineStyle(11, 0xffffff, 0.86);
  g.beginPath().arc(ir, ir, 66, -0.35, Math.PI * 1.48, false).strokePath();
  g.lineStyle(5, 0xffffff, 0.62);
  g.beginPath().arc(ir, ir, 74, Math.PI * 0.15, Math.PI * 1.72, false).strokePath();
  g.generateTexture(TEX.sealInk, ir * 2, ir * 2);
  // 일섬 기하학 검광 인장(가는 원 + 안쪽 마름모 + 4방향 바늘 끝)
  const sr = 110;
  g.clear();
  g.lineStyle(2.5, 0xffffff, 0.85).strokeCircle(sr, sr, 58);
  g.lineStyle(1.5, 0xffffff, 0.48).strokeCircle(sr, sr, 72);
  g.lineStyle(3, 0xffffff, 0.95).strokePoints([
    new Phaser.Math.Vector2(sr, sr - 42),
    new Phaser.Math.Vector2(sr + 42, sr),
    new Phaser.Math.Vector2(sr, sr + 42),
    new Phaser.Math.Vector2(sr - 42, sr),
  ], true);
  // 4방향 날카로운 검광 바늘
  const needle = (dx: number, dy: number) => {
    const px = -dy * 4.5, py = dx * 4.5;
    g.fillStyle(0xffffff, 0.96).fillPoints([
      new Phaser.Math.Vector2(sr + dx * 16 + px, sr + dy * 16 + py),
      new Phaser.Math.Vector2(sr + dx * 104, sr + dy * 104),
      new Phaser.Math.Vector2(sr + dx * 16 - px, sr + dy * 16 - py),
      new Phaser.Math.Vector2(sr + dx * 6, sr + dy * 6),
    ], true);
  };
  needle(1, 0); needle(-1, 0); needle(0, 1); needle(0, -1);
  g.generateTexture(TEX.sealCross, sr * 2, sr * 2);
  g.destroy();
  // 시온 피격용 화면 가장자리 붉은 비네트(가운데는 완전히 비워 시야를 가리지 않는다)
  if (!scene.textures.exists(TEX.hurtVignette)) {
    const w = 512, h = 288;
    const canvas = scene.textures.createCanvas(TEX.hurtVignette, w, h);
    if (canvas) {
      const ctx = canvas.getContext();
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(1, h / w);
      const grad = ctx.createRadialGradient(0, 0, w * VIGNETTE_CLEAR, 0, 0, w * 0.62);
      grad.addColorStop(0, 'rgba(180, 18, 22, 0)');
      grad.addColorStop(0.47, 'rgba(190, 22, 26, 0.24)');
      grad.addColorStop(0.81, 'rgba(165, 14, 18, 0.72)');
      grad.addColorStop(1, 'rgba(108, 6, 12, 0.96)');
      ctx.fillStyle = grad;
      ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.restore();
      canvas.refresh();
    }
  }
}
