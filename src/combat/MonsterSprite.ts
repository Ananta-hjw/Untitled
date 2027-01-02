import Phaser from 'phaser';
import { bountySheetKey } from './bountyArt';
import type { BountyId } from '../story/bounties';
import { KARGAS_EMBER_ART, KARGAS_GROUND_ART, KARGAS_FIRE_ART, BEAR_BRAM_MOTION_ART, BRAM_CATCH_ART, BRAM_SLASH_ART, FROST_MANE_EFFECT_ART, FROST_MANE_SLAM_ART, MUD_EFFECT_ART, EXECUTIONER_ATTACK_ART, EXECUTIONER_COMBO_ART, GARDEN_WHIP_ART, LOTUS_ATTACK_ART, LOTUS_REBLOOM_ART, LOTUS_VINE_ART, FROST_BAT_IMPACT_ART, EMBER_WOLF_BITE_ART, PILLAR_WARDEN_ART, WARDEN_RESONANCE_ART, PLATEAU_IMPACT_ART, ROCK_COUNTER_ART, RUAN_SWEEP_ART, preloadBossEffect, preloadBossImpact, registerBossEffect } from './bossEffectArt';
import { preloadStoneClad } from './stoneCladArt';
import { preloadEarlyMonsterStrikes } from './EarlyMonsterStrike';
import { preloadWallDescender } from './wallDescenderArt';
import { BORROWED_ART, BORROWED_TINT, FROST_SHELL, MONSTERS, hasShell, monsterKind, ownArt, isWaterShooter, type EnemyKey, type MonsterKind } from './monsterTypes';
import { WHITE_FLOWER_STAFF_TEXTURE } from '../world/riverRoad';
import { direction8, direction8Smooth, type Direction8 } from '../world/npcs';
import phantomFadeUrl from '../assets/monsters/mist-phantom/fade.webp?url';
import phantomFade from '../assets/monsters/mist-phantom/fade-frames.json';
import weaverShadowUrl from '../assets/monsters/mist-weaver/shadowless-pounce-shadow.webp?url';
import swampBurrow from '../assets/monsters/swamp-lurker/burrow-frames.json';
import swampEmerge from '../assets/monsters/swamp-lurker/emerge-frames.json';

import riverSurfaceUrl from '../assets/chapter2/river-fish-hunter/surface-idle.webp?url';
import riverSurface from '../assets/chapter2/river-fish-hunter/surface-idle-frames.json';
import riverAttackUrl from '../assets/chapter2/river-fish-hunter/breach-attack.webp?url';
import riverAttack from '../assets/chapter2/river-fish-hunter/breach-attack-frames.json';
import riverIdleUrl from '../assets/chapter2/river-fish-hunter/sd_idle.webp?url';
import foundryShotUrl from '../assets/chapter2/foundry-waterdrop-mushroom/projectile.webp?url';
import keeperShotFrame from '../assets/monsters/channel-keeper/projectile_frame.json';
import blinkFrames from '../assets/monsters/blink-fairy/blink-frames.json';
import hagelWalk from '../assets/chapter4/hagel/walk_frames.json';
import hagelShield from '../assets/chapter4/hagel/shield-skills-frames.json';
import hagelCardinalUrl from '../assets/chapter4/hagel/walk_cardinal-60.webp?url';
import hagelDiagonalUrl from '../assets/chapter4/hagel/walk_diagonal-60.webp?url';
import hagelShieldUrl from '../assets/chapter4/hagel/shield-skills.webp?url';
import hagelIdleUrl from '../assets/chapter4/hagel/sd_idle.webp?url';
import executionerMotion from '../assets/monsters/corrosion-executioner/skill-motion-frames.json';
import behemothUrl from '../assets/monsters/frost-behemoth/sd_idle.webp?url';
import behemothData from '../assets/monsters/frost-behemoth/sd_idle-frames.json';
import behemothWalkUrl from '../assets/monsters/frost-behemoth/walk-cardinal.webp?url';
import behemothWalk from '../assets/monsters/frost-behemoth/walk-cardinal-frames.json';
import behemothDiagonalUrl from '../assets/monsters/frost-behemoth/walk-diagonal.webp?url';
import behemothDiagonal from '../assets/monsters/frost-behemoth/walk-diagonal-frames.json';
import behemothClawUrl from '../assets/monsters/frost-behemoth/claw.webp?url';
import behemothClaw from '../assets/monsters/frost-behemoth/claw-frames.json';
import bearRearArt from '../assets/monsters/frost-mane/rear-skill-frames.json';
import gardenerRearArt from '../assets/monsters/undying-gardener/rear-skill-frames.json';
import { HAWK_STONE_ART } from './cliffHawkArt';
import { MOB_GROUND_ART } from './MobGroundZones';
import bearSlamGroundUrl from '../assets/effects/monster-ground/frost-mane-slam.webp?url';
import bearCartTracksUrl from '../assets/effects/monster-ground/frost-mane-cart-tracks.webp?url';

const SPECIAL_ATLASES = {
  'blink-fairy': { sheet: 'blink', data: blinkFrames },
  'corrosion-executioner': { sheet: 'skill-motion', data: executionerMotion },
};
const specialAtlas = (kind: MonsterKind) =>
  kind === 'blink-fairy' || kind === 'corrosion-executioner' ? SPECIAL_ATLASES[kind] : undefined;

type ArtPoint = readonly [number, number];

interface Frame {
  name: string; animation: string; direction: string; pose: number; sheet: string;
  x: number; y: number; w: number; h: number; originX: number; originY: number; scale: number; flip?: boolean;
  horns?: readonly (readonly ArtPoint[])[];
}
interface FrameData { bodyHeight?: number; animations?: { walk: { fps: number; poses: number[] } }; frames: Frame[]; sheets: Record<string, { width: number; height: number }> }
const DATA = import.meta.glob<FrameData>('../assets/{monsters,chapter4/main2/monsters}/*/animation_frames.json', { eager: true, import: 'default' });
const URLS = import.meta.glob<string>('../assets/{monsters,chapter4/main2/monsters}/*/*.webp', { eager: true, query: '?url', import: 'default' });
const FOUNDRY_URLS = import.meta.glob<string>('../assets/chapter2/foundry-waterdrop-mushroom/*.webp',
  { eager: true, query: '?url', import: 'default' });
const RIVER_SHEETS = [
  { key: 'monster-river-surface', url: riverSurfaceUrl, data: riverSurface },
  { key: 'monster-river-breach', url: riverAttackUrl, data: riverAttack },
] as const;
export const waterShotTexture = (kind?: MonsterKind): string =>
  kind === 'foundry-waterdrop-mushroom' ? 'monster-foundry-water-shot'
    : kind === 'shoal-toad' ? 'monster-shoal-toad-shot'
    : kind === 'water-magpie' ? 'monster-water-magpie-shot'
    : 'monster-water-shot';
/** 수로지기의 물대포 그림 (원본 512×384에서 잰 칸을 런타임 WebP 크기에 맞춰 'cannon' 프레임으로 등록한다) */
export const KEEPER_SHOT_TEXTURE = 'monster-channel-keeper-shot';
const KEEPER_SHOT_SOURCE_WIDTH = 512;
export function registerKeeperShot(scene: Phaser.Scene): boolean {
  if (!scene.textures.exists(KEEPER_SHOT_TEXTURE)) return false;
  const texture = scene.textures.get(KEEPER_SHOT_TEXTURE);
  if (!texture.has('cannon')) {
    const k = texture.getSourceImage().width / KEEPER_SHOT_SOURCE_WIDTH;
    texture.add('cannon', 0, Math.round(keeperShotFrame.x * k), Math.round(keeperShotFrame.y * k),
      Math.round(keeperShotFrame.w * k), Math.round(keeperShotFrame.h * k));
  }
  return true;
}
const keyFor = (kind: MonsterKind, sheet: string) => `monster-${kind}-${sheet.replace('.png', '')}`;
const monsterArtPath = (kind: MonsterKind): string => kind === 'snow-mole' ? '../assets/chapter4/main2/monsters/snowdrift-mole'
  : kind === 'rock-shell' ? '../assets/chapter4/main2/monsters/rock-shell'
    : `../assets/monsters/${kind}`;
// 이동 시트와 방패 시트는 원본 배율에 맞춘 좌표를 각각 갖고 있다.
const HAGEL_ART_URLS: Record<string, string> = {
  'walk_cardinal.png': hagelCardinalUrl,
  'walk_diagonal.png': hagelDiagonalUrl,
  'shield-skills.png': hagelShieldUrl,
};
const HAGEL_SKILLS = ['wall', 'spikes', 'rise', 'shove'] as const;
const HAGEL_ART: FrameData = {
  sheets: { ...hagelWalk.sheets, 'shield-skills.png': { width: 1536, height: 1024 } },
  frames: [
    ...hagelWalk.frames.map(f => ({ ...f, name: `walk-${f.name}`, animation: 'walk' })),
    ...hagelShield.frames.map((f, index) => {
      const skill = HAGEL_SKILLS[index % HAGEL_SKILLS.length];
      const pose = Math.floor(index / HAGEL_SKILLS.length);
      return { ...f, animation: skill, pose, sheet: 'shield-skills.png', direction: 'down-right',
        name: `hagel-${skill}-down-right-${pose}`, scale: 1 };
    }),
  ],
};
const REAR_SKILL_ART = { 'frost-mane': bearRearArt, 'undying-gardener': gardenerRearArt };
for (const [kind, rear] of Object.entries(REAR_SKILL_ART)) {
  const path = `${monsterArtPath(kind as keyof typeof REAR_SKILL_ART)}/animation_frames.json`;
  const base = DATA[path]!;
  DATA[path] = { ...base, sheets: { ...base.sheets, ...rear.sheets }, frames: [...base.frames, ...rear.frames] };
}
const frameData = (kind: MonsterKind): FrameData | undefined => kind === 'hagel' ? HAGEL_ART : DATA[`${monsterArtPath(kind === 'foundry-waterdrop-mushroom' ? 'waterdrop-mushroom' : kind)}/animation_frames.json`];
export const SNOW_MOLE_MOUND = { travel: 'monster-snow-mole-mound-small', mark: 'monster-snow-mole-mound-warning' } as const;
export const BEAR_GROUND = { slam: 'bear-ground-slam', cart: 'bear-ground-cart' } as const;
const idleKey = (kind: MonsterKind) => keyFor(kind, 'idle');
/**
 * 안개 환영의 등장(안개 한 줄기에서 몸이 생긴다)·쓰러짐(몸이 흩어져 사라진다) 4칸씩 (tools/build_mist_phantom_fade.py).
 * 게임 시계로 칸을 넘긴다. FADE_FRAME_MS × 4가 한 동작의 길이다.
 */
const FADE_KEY = 'monster-mist-phantom-fade';
export const FADE_FRAME_MS = { materialize: 130, dissipate: 120 };
export type FadeMotion = keyof typeof FADE_FRAME_MS;
const WEAVER_SHADOW = 'monster-mist-weaver-shadow';
const SHADOW_DIRECTIONS: Direction8[] = ['down', 'left', 'right', 'up', 'down-left', 'down-right', 'up-left', 'up-right'];
const SHADOW_CELL = 313;
const SWAMP_TRANSITIONS = { burrow: swampBurrow.frames, emerge: swampEmerge.frames };
/** 가라앉기·튀어 오르기 그림에서 다 드러난 몸의 키(px) */
const SWAMP_BODY = 270;
const SWAMP_FRAME_MS = 120;
const HOUND_BREATH_KEY = 'monster-ashen-hound-breath';
const HOUND_BREATH_CELL = 188;

/** 런타임 WebP(752×752)에서 잰 부리 좌표. 위를 본 자세는 머리 뒤로 겹친다. */
const MAGPIE_BEAK: Record<string, ReadonlyArray<readonly [number, number]>> = {
  'walk-down': [[94, 147], [281, 149], [467, 132], [658, 141]],
  'walk-left': [[22, 306], [204, 310], [394, 291], [581, 306]],
  'walk-right': [[165, 495], [352, 500], [538, 479], [726, 497]],
  'walk-up': [[94, 617], [281, 621], [470, 612], [659, 618]],
  'walk-down-left': [[28, 115], [207, 127], [393, 101], [588, 119]],
  'walk-down-right': [[159, 301], [351, 308], [542, 278], [731, 300]],
  'walk-up-left': [[31, 441], [221, 442], [401, 429], [589, 434]],
  'walk-up-right': [[163, 615], [344, 617], [532, 596], [722, 609]],
  'attack-down': [[94, 147], [281, 153], [470, 140], [656, 128]],
  'attack-left': [[22, 306], [212, 328], [393, 306], [582, 299]],
  'attack-right': [[165, 495], [347, 515], [541, 498], [731, 483]],
  'attack-up': [[94, 617], [282, 637], [470, 636], [658, 616]],
  'attack-down-left': [[28, 115], [230, 145], [417, 135], [606, 135]],
  'attack-down-right': [[159, 301], [334, 323], [517, 323], [712, 323]],
  'attack-up-left': [[31, 441], [223, 461], [412, 445], [596, 435]],
  'attack-up-right': [[163, 615], [345, 642], [525, 628], [716, 611]],
};
// 입을 벌린 타격 프레임에서 잰 입 위치. 원본 시트 px, 프레임의 기준점 상대 좌표.
const SWAMP_MOUTH: Record<Direction8, [number, number]> = {
  down: [13, -119], left: [-100, -97], right: [99, -97], up: [13, -223],
  'down-left': [-92, -112], 'down-right': [91, -112], 'up-left': [-99, -174], 'up-right': [98, -174],
};
const BEHEMOTH_CARDINALS: readonly Direction8[] = ['down', 'left', 'right', 'up'];
const BEHEMOTH_DIAGONALS: readonly Direction8[] = ['down-left', 'down-right', 'up-left', 'up-right'];
const BEHEMOTH_SHEETS = {
  idle: { key: 'frost-behemoth-idle', url: behemothUrl, ...behemothData },
  walk: { key: 'frost-behemoth-walk', url: behemothWalkUrl, ...behemothWalk },
  diagonal: { key: 'frost-behemoth-diagonal', url: behemothDiagonalUrl, ...behemothDiagonal },
  claw: { key: 'frost-behemoth-claw', url: behemothClawUrl, ...behemothClaw },
} as const;

export function preloadFrostBehemoth(scene: Phaser.Scene): void {
  for (const { key, url } of Object.values(BEHEMOTH_SHEETS)) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** Load only species that inhabit the current map; textures are reused on revisits. */
export function preloadMonsters(scene: Phaser.Scene, spawns: readonly { key: EnemyKey }[]): void {
  const kinds = new Set(spawns.map(s => monsterKind(s.key)).filter((k): k is MonsterKind => !!k).map(ownArt));
  preloadEarlyMonsterStrikes(scene, kinds);
  if (kinds.has('lotus-mother')) {
    preloadBossEffect(scene, LOTUS_ATTACK_ART);
    preloadBossEffect(scene, LOTUS_VINE_ART);
  }
  if (spawns.some(s => s.key === 'lotus-mother' || s.key === 'lotus-bud')) preloadBossEffect(scene, LOTUS_REBLOOM_ART);
  if (kinds.has('corrosion-executioner') || kinds.has('frost-mane')) preloadBossImpact(scene);
  if (kinds.has('undying-gardener')) preloadBossEffect(scene, GARDEN_WHIP_ART);
  if (kinds.has('corrosion-executioner')) {
    preloadBossEffect(scene, EXECUTIONER_ATTACK_ART);
    preloadBossEffect(scene, EXECUTIONER_COMBO_ART);
  }
  if (kinds.has('frost-mane')) preloadBossEffect(scene, BEAR_BRAM_MOTION_ART);
  if (kinds.has('ember-wolf')) preloadBossEffect(scene, EMBER_WOLF_BITE_ART);
  if (kinds.has('frost-bat')) preloadBossEffect(scene, FROST_BAT_IMPACT_ART);
  if (kinds.has('kargas')) {
    preloadBossEffect(scene, KARGAS_FIRE_ART);
    preloadBossEffect(scene, KARGAS_GROUND_ART);
    preloadBossEffect(scene, KARGAS_EMBER_ART);
  }
  if (kinds.has('pillar-warden')) {
    preloadBossEffect(scene, PILLAR_WARDEN_ART);
    preloadBossEffect(scene, WARDEN_RESONANCE_ART);
  }
  if (kinds.has('ash-roller') || kinds.has('cliff-hawk')) preloadBossEffect(scene, PLATEAU_IMPACT_ART);
  if (kinds.has('rock-shell')) preloadBossEffect(scene, ROCK_COUNTER_ART);
  if (kinds.has('bram-duelist') || kinds.has('ruan-duelist')) {
    preloadBossEffect(scene, RUAN_SWEEP_ART);
    preloadBossEffect(scene, BRAM_CATCH_ART);
    preloadBossEffect(scene, BRAM_SLASH_ART);
  }
  if ((kinds.has('cliff-hawk') || kinds.has('pillar-warden')) && !scene.textures.exists(HAWK_STONE_ART.key)) scene.load.image(HAWK_STONE_ART.key, HAWK_STONE_ART.url);
  if (spawns.some(s => s.key === 'stone-clad')) preloadStoneClad(scene);
  if (kinds.has('wall-descender')) preloadWallDescender(scene);
  for (const kind of kinds) {
    if (kind === 'river-fish-hunter') {
      for (const { key, url } of RIVER_SHEETS) if (!scene.textures.exists(key)) scene.load.image(key, url);
      if (!scene.textures.exists(idleKey(kind))) scene.load.image(idleKey(kind), riverIdleUrl);
      continue;
    }
    if (kind === 'hagel' && !scene.textures.exists(idleKey(kind))) scene.load.image(idleKey(kind), hagelIdleUrl);
    if (kind === 'step-mimic' && !scene.textures.exists(idleKey(kind))) {
      scene.load.image(idleKey(kind), URLS['../assets/monsters/step-mimic/sd_idle.webp']);
    }
    if (kind === 'frost-mane') {
      preloadBossEffect(scene, FROST_MANE_EFFECT_ART);
      preloadBossEffect(scene, FROST_MANE_SLAM_ART);
      if (!scene.textures.exists(BEAR_GROUND.slam)) scene.load.image(BEAR_GROUND.slam, bearSlamGroundUrl);
      if (!scene.textures.exists(BEAR_GROUND.cart)) scene.load.image(BEAR_GROUND.cart, bearCartTracksUrl);
    }
    if (kind === 'spring-snail' || kind === 'drifting-weight') {
      const { key, url } = MOB_GROUND_ART[kind === 'spring-snail' ? 'slick' : 'gravity'];
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    }
    if (kind === 'snow-mole') {
      for (const [phase, key] of Object.entries(SNOW_MOLE_MOUND)) {
        const file = phase === 'travel' ? 'mound-small' : 'mound-warning';
        if (!scene.textures.exists(key)) scene.load.image(key, URLS[`${monsterArtPath(kind)}/${file}.webp`]);
      }
    }
    const data = frameData(kind);
    if (!data) {
      const key = idleKey(kind);
      if (!scene.textures.exists(key)) scene.load.image(key, URLS[`../assets/monsters/${kind}/sd_idle.webp`]);
      continue;
    }
    for (const sheet of Object.keys(data.sheets)) {
      const key = keyFor(kind, sheet);
      if (scene.textures.exists(key)) continue;
      const file = sheet.replace('.png', '.webp');
      const url = kind === 'foundry-waterdrop-mushroom' ? FOUNDRY_URLS[`../assets/chapter2/${kind}/${file}`]
        : kind === 'hagel' ? HAGEL_ART_URLS[sheet] : URLS[`${monsterArtPath(kind)}/${file}`];
      scene.load.image(key, url);
    }
    const special = specialAtlas(kind);
    if (special && !scene.textures.exists(keyFor(kind, special.sheet))) {
      scene.load.image(keyFor(kind, special.sheet), URLS[`../assets/monsters/${kind}/${special.sheet}.webp`]);
    }
    if (kind === 'ashen-hound' && !scene.textures.exists(HOUND_BREATH_KEY)) {
      scene.load.image(HOUND_BREATH_KEY, URLS['../assets/monsters/ashen-hound/breath.webp']);
    }
    if (kind === 'fog-crow' && !scene.textures.exists('monster-fog-afterimage')) {
      scene.load.image('monster-fog-afterimage', URLS['../assets/monsters/fog-crow/afterimage-512.webp']);
    }
    if (kind === 'swamp-lurker') {
      preloadBossEffect(scene, MUD_EFFECT_ART);
      for (const name of Object.keys(SWAMP_TRANSITIONS)) {
        const key = keyFor(kind, name);
        if (!scene.textures.exists(key)) scene.load.image(key, URLS[`../assets/monsters/${kind}/${name}.webp`]);
      }
    }
    if (kind === 'mist-weaver' && !scene.textures.exists(WEAVER_SHADOW)) scene.load.image(WEAVER_SHADOW, weaverShadowUrl);
    if (kind === 'channel-keeper' && !scene.textures.exists(KEEPER_SHOT_TEXTURE)) {
      scene.load.image(KEEPER_SHOT_TEXTURE, URLS['../assets/monsters/channel-keeper/projectile.webp']);
    }
    if (kind === 'mist-phantom' && !scene.textures.exists(FADE_KEY)) scene.load.image(FADE_KEY, phantomFadeUrl);
    if (isWaterShooter(kind) && !scene.textures.exists(waterShotTexture(kind))) {
      const url = kind === 'foundry-waterdrop-mushroom' ? foundryShotUrl
        : kind === 'shoal-toad' ? URLS['../assets/monsters/shoal-toad/projectile.webp']
        : kind === 'water-magpie' ? URLS['../assets/monsters/water-magpie/projectile.webp']
        : URLS['../assets/monsters/waterdrop-mushroom/projectile.webp'];
      scene.load.image(waterShotTexture(kind), url);
    }
  }
}

/** Whole-character artwork with a fixed measured pivot; effects scale the outer container. */
export class MonsterSprite extends Phaser.GameObjects.Container {
  readonly anims = { timeScale: 1 };
  private readonly image: Phaser.GameObjects.Image;
  private readonly sheetData?: FrameData;
  private readonly frames: Map<string, Frame>;
  private scale0: number;
  private direction: Direction8 = 'down';
  private motion: 'idle' | 'walk' = 'idle';
  private elapsed = 0;
  private attackPose?: number;
  private pilgrimStaff?: Phaser.GameObjects.Image;
  private houndBreathFrame?: number;
  private riverPose?: number;
  private riverDefeated = false;
  private frostBehemoth = false;
  private special?: { name: string; next?: string; remaining: number };
  /** 걷기·공격 대신 보여 줄 기술 자세 (수로지기의 몸 굴리기, 정원지기의 기술): 프레임 이름 앞부분과 칸 번호 */
  private pose?: { name: string; index: number };
  /** 서리 딱정벌레가 마지막으로 몸을 돌린 시각(이 스프라이트가 받은 게임 시간 누계) */
  private turnedAt = -Infinity;
  private clock = 0;
  /** 등장·쓰러짐 동작 중이면 그 동작과 시작한 뒤 흐른 시간 */
  private fade?: { motion: FadeMotion; elapsed: number };
  private castShadow?: Phaser.GameObjects.Image;
  private swampMotion?: { phase: keyof typeof SWAMP_TRANSITIONS; elapsed: number };
  /** 입혀 둔 색 */
  private dyed?: number;
  private bountyLook?: BountyId;
  /** 마지막으로 image에 적용한 시트 프레임 (같은 프레임 반복 바인딩 생략) */
  private appliedKey?: string;
  private appliedFrame?: string;
  private appliedFlip?: boolean;
  /** 그리는 그림 (보통은 종류와 같다) */
  readonly art: MonsterKind;

  constructor(scene: Phaser.Scene, readonly kind: MonsterKind) {
    super(scene, 0, 0);
    const wanted = BORROWED_ART[kind];
    const look = this.art = wanted && frameData(wanted) && scene.textures.exists(keyFor(wanted, 'walk_cardinal.png')) ? wanted : kind;
    const data = this.sheetData = frameData(look);
    this.frames = new Map(data?.frames.map(f => [f.name, f]));
    if (kind === 'lotus-bud' && registerBossEffect(scene, LOTUS_REBLOOM_ART)) {
      this.image = scene.add.image(0, 0, LOTUS_REBLOOM_ART, 'bud-closed').setOrigin(0.5, 0.90).setName('lotus-bud-art');
      this.scale0 = MONSTERS[kind].height / this.image.frame.height;
      this.image.setScale(this.scale0).setFrame('bud-sprout');
      this.add(this.image);
      return;
    }
    if (kind === 'river-fish-hunter') {
      for (const { key, data: sheet } of RIVER_SHEETS) {
        const texture = scene.textures.get(key);
        for (const f of sheet.frames) {
          if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
        }
      }
      this.scale0 = MONSTERS[kind].height / riverAttack.bodyHeight;
      this.image = scene.add.image(0, 0, RIVER_SHEETS[0].key);
      this.add(this.image);
      this.showFrame();
      return;
    }
    if (!data) {
      this.image = scene.add.image(0, 0, idleKey(kind)).setOrigin(0.5, 1);
      this.scale0 = MONSTERS[kind].height / this.image.height;
      this.image.setScale(this.scale0);
      this.add(this.image);
      return;
    }
    for (const f of data.frames) {
      const texture = scene.textures.get(keyFor(look, f.sheet));
      const source = data.sheets[f.sheet];
      const sx = texture.getSourceImage().width / source.width;
      const sy = texture.getSourceImage().height / source.height;
      if (!texture.has(f.name)) texture.add(f.name, 0, Math.round(f.x * sx), Math.round(f.y * sy),
        Math.round((f.x + f.w) * sx) - Math.round(f.x * sx), Math.round((f.y + f.h) * sy) - Math.round(f.y * sy));
    }
    const idleHeight = data.bodyHeight ?? Math.max(...data.frames.filter(f => f.animation === 'walk' && f.pose === 0).map(f => f.h * f.scale));
    this.scale0 = MONSTERS[kind].height / idleHeight;
    this.image = scene.add.image(0, 0, keyFor(look, 'walk_cardinal.png'));
    // 나방은 땅에서 조금 떠서 난다. 그림자는 바닥(컨테이너 원점)에 그대로 남는다.
    if (kind === 'ashen-moth') this.image.setY(-28);
    if (look === 'fog-crow') this.image.setY(-12);
    if (kind === 'cliff-hawk') this.image.setY(-32);
    if (kind === 'blink-fairy' || kind === 'frost-bat') this.image.setY(-16);
    // 떠돌이 추는 땅에서 떠 있다(그림자는 땅에 남는다).
    if (kind === 'drifting-weight') this.image.setY(-24);
    if (look !== kind && BORROWED_TINT[kind] !== undefined) this.dye(BORROWED_TINT[kind]);
    const special = specialAtlas(kind);
    if (special) {
      const texture = scene.textures.get(keyFor(kind, special.sheet));
      for (const f of special.data.frames) {
        if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
      }
    }
    if (kind === 'ashen-hound') {
      const texture = scene.textures.get(HOUND_BREATH_KEY);
      for (let frame = 0; frame < 16; frame++) {
        if (!texture.has(String(frame))) texture.add(String(frame), 0, frame % 4 * HOUND_BREATH_CELL, Math.floor(frame / 4) * HOUND_BREATH_CELL,
          HOUND_BREATH_CELL, HOUND_BREATH_CELL);
      }
    }
    this.add(this.image);
    if (kind === 'swamp-lurker') {
      for (const [name, frames] of Object.entries(SWAMP_TRANSITIONS)) {
        const texture = scene.textures.get(keyFor(look, name));
        for (const frame of frames) {
          if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
        }
      }
    }
    if (kind === 'mist-phantom') {
      const texture = scene.textures.get(FADE_KEY);
      phantomFade.frames.forEach((name, i) => {
        if (!texture.has(name)) texture.add(name, 0, i * phantomFade.cell, 0, phantomFade.cell, phantomFade.cell);
      });
    }
    this.showFrame();
  }

  /** 등장·쓰러짐 그림이 있는 종류인지 (안개 환영) */
  get hasFade(): boolean { return this.kind === 'mist-phantom' && this.scene.textures.exists(FADE_KEY); }
  /** 등장 동작을 하는 중인지 (그동안 적은 움직이지 않는다) */
  get materializing(): boolean { return this.fade?.motion === 'materialize'; }

  /** 등장·쓰러짐 동작을 처음부터 보여 준다. 쓰러짐은 마지막 칸(거의 흩어진 안개)에서 멈춘다. */
  playFade(motion: FadeMotion): void {
    if (!this.hasFade) return;
    this.fade = { motion, elapsed: 0 };
    this.showFrame();
  }

  play(key: string): this {
    // 다시 살아나면(revive) 흩어진 그림을 지운다. 등장 동작은 끝까지 보여 준다.
    if (this.fade?.motion === 'dissipate') this.fade = undefined;
    this.motion = key.endsWith('-walk') ? 'walk' : 'idle';
    this.elapsed = 0;
    this.attackPose = undefined;
    this.riverPose = undefined;
    this.riverDefeated = false;
    this.showFrame();
    return this;
  }
  setMovement(dx: number, dy: number): void {
    const wanted = direction8Smooth(dx, dy, this.direction);
    // 서리 딱정벌레·바위 등딱지는 무거워서 한 번에 8방향 한 칸씩, 천천히 몸을 돌린다(등 뒤를 잡을 틈).
    if (hasShell(this.kind) && wanted !== this.direction) {
      if (this.clock - this.turnedAt < FROST_SHELL.turnMs) return;
      this.turnedAt = this.clock;
      const order: Direction8[] = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
      const from = order.indexOf(this.direction), to = order.indexOf(wanted);
      const step = ((to - from + 8) % 8) <= 4 ? 1 : -1;
      this.direction = order[(from + step + 8) % 8];
    } else this.direction = wanted;
    if (!this.sheetData && (wanted.endsWith('left') || wanted.endsWith('right'))) {
      this.image.setFlipX(wanted.endsWith('left'));
    }
    this.showFrame();
  }
  /** 곧바로 그쪽을 본다 (서리 딱정벌레의 느린 몸 돌리기도 건너뛴다) */
  snapFacing(dx: number, dy: number): void {
    const wanted = direction8(dx, dy, this.direction);
    this.direction = wanted;
    this.turnedAt = this.clock;
    if (!this.sheetData && (wanted.endsWith('left') || wanted.endsWith('right'))) this.image.setFlipX(wanted.endsWith('left'));
    this.showFrame();
  }
  /** 바라보는 방향 (화면 좌표의 단위 벡터에 가까운 값) */
  facingVector(): { x: number; y: number } {
    const v: Record<Direction8, [number, number]> = {
      right: [1, 0], 'down-right': [0.707, 0.707], down: [0, 1], 'down-left': [-0.707, 0.707],
      left: [-1, 0], 'up-left': [-0.707, -0.707], up: [0, -1], 'up-right': [0.707, -0.707],
    };
    const [x, y] = v[this.direction];
    return { x, y };
  }

  attachWeaverShadow(shadow: Phaser.GameObjects.Image): void {
    if (this.kind !== 'mist-weaver') return;
    const texture = this.scene.textures.get(WEAVER_SHADOW);
    const cell = Math.floor(texture.getSourceImage().width / 4) || SHADOW_CELL;
    for (let row = 0; row < SHADOW_DIRECTIONS.length; row++) {
      for (let pose = 0; pose < 4; pose++) {
        const name = `shadow-${SHADOW_DIRECTIONS[row]}-${pose}`;
        if (!texture.has(name)) texture.add(name, 0, pose * cell, row * cell, cell, cell);
      }
    }
    this.castShadow = shadow.setTexture(WEAVER_SHADOW, 'shadow-down-0').setDisplaySize(180, 180).setAlpha(0.75);
    this.showFrame();
  }

  get swampConcealed(): boolean { return this.swampMotion?.phase === 'burrow'; }

  /** Returns true while the ground transition owns the sprite and pauses the chase. */
  setSwampBurrowed(burrowed: boolean): boolean {
    if (burrowed !== this.swampConcealed) {
      this.swampMotion = { phase: burrowed ? 'burrow' : 'emerge', elapsed: 0 };
      this.showFrame();
    }
    return this.swampMotion !== undefined;
  }

  swampMouthOffset(): { x: number; y: number } {
    const [x, y] = SWAMP_MOUTH[this.direction];
    const scale = this.scale0 * this.frames.get(`attack-${this.direction}-2`)!.scale;
    return { x: x * scale, y: y * scale };
  }
  // Character.face is horizontal compatibility; real direction comes from setMovement.
  setFlipX(_flip: boolean): this { return this; }
  setTint(color: number): this { this.image.setTint(color); return this; }
  setTintMode(mode: Phaser.TintModes): this { this.image.setTintMode(mode); return this; }
  /** 번쩍임이 끝난 뒤에는 입혀 둔 색으로 돌아간다. */
  clearTint(): this {
    if (this.dyed === undefined) this.image.clearTint();
    else this.image.setTint(this.dyed);
    return this;
  }
  /** 그림에 색을 입혀 다른 종류와 구분한다 (푸른 슬라임, 그림을 빌려 쓰는 몬스터) */
  dye(color: number): this {
    this.dyed = color;
    return this.setTint(color);
  }
  /** 정예 변종은 원본과 같은 좌표로 움직임을 유지한다. */
  useBountyArt(id: BountyId, fallbackTint: number): void {
    const textures = this.scene.textures;
    if (!textures.exists(bountySheetKey(id, 'walk_cardinal'))) {
      this.dye(fallbackTint);
      return;
    }
    this.bountyLook = id;
    this.showFrame();
  }

  private motionSheet(frame: Frame): string {
    const base = keyFor(this.art, frame.sheet);
    if (!this.bountyLook) return base;
    const key = bountySheetKey(this.bountyLook, frame.sheet);
    const manager = this.scene.textures;
    if (!manager.exists(key)) return base;
    const variant = manager.get(key);
    if (!variant.has(frame.name)) {
      const f = manager.getFrame(base, frame.name);
      variant.add(frame.name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
    }
    return key;
  }

  get hasLotusBudArt(): boolean { return this.kind === 'lotus-bud' && this.image.texture.key === LOTUS_REBLOOM_ART; }

  growLotusBud(): void {
    if (this.hasLotusBudArt && this.image.frame.name === 'bud-sprout') this.image.setFrame('bud-closed');
  }
  advance(deltaMs: number): void {
    this.elapsed += deltaMs * this.anims.timeScale;
    this.clock += deltaMs;
    if (this.special?.next && (this.special.remaining -= deltaMs) <= 0) {
      this.showSpecial(this.special.next);
    }
    if (this.swampMotion) {
      this.swampMotion.elapsed += deltaMs;
      if (this.swampMotion.phase === 'emerge' && this.swampMotion.elapsed >= SWAMP_FRAME_MS * SWAMP_TRANSITIONS.emerge.length) {
        this.swampMotion = undefined;
      }
    }
    if (this.fade) {
      this.fade.elapsed += deltaMs;
      // 등장이 끝나면 평소 그림으로 돌아간다.
      if (this.fade.motion === 'materialize' && this.fade.elapsed >= FADE_FRAME_MS.materialize * 4) this.fade = undefined;
    }
    this.showFrame();
  }
  showSpecial(name: string, next?: string, remaining = 0): void {
    if (!specialAtlas(this.kind) && !this.poseFrame(name, 0)) return;
    this.special = { name, next, remaining };
    this.showFrame();
  }

  endSpecial(): void {
    if (!this.special) return;
    this.special = undefined;
    this.showFrame();
  }

  showAttack(elapsed: number, windup: number, strike: number, recovery: number, comboIndex = 0): void {
    if (this.kind === 'frost-mane') {
      if (elapsed >= windup + strike + recovery) this.endPose();
      else this.showPose('bear-claw', elapsed < windup * .55 ? 0 : elapsed < windup ? 1 : elapsed < windup + strike ? 2 : 3);
      return;
    }
    if (this.kind === 'river-fish-hunter') {
      this.riverPose = elapsed < windup * 0.55 ? 0 : elapsed < windup ? 1
        : elapsed < windup + strike ? 2 : 3;
    }
    // 2단계 준비 동작(0: 동작 시작 → 1: 정점 응축) → 2: 타격 스냅 → 3: 잔심 복귀
    // (기존에는 0을 건너뛰고 선딜 내내 1에 석상처럼 멈춰 준비 동작의 흐름이 밋밋했다.)
    const prep0 = windup >= 260 && elapsed < windup * 0.45;
    if (this.kind === 'wall-climber') {
      const second = comboIndex % 2 === 1;
      this.attackPose = elapsed < windup ? 1 : elapsed < windup + strike ? (second ? 3 : 2)
        : elapsed < windup + strike + recovery ? 0 : undefined;
      this.showFrame();
      return;
    }
    this.attackPose = elapsed < windup ? (prep0 ? 0 : 1) : elapsed < windup + strike ? 2 : elapsed < windup + strike + recovery ? 3 : undefined;
    this.showFrame();
  }
  showHoundBreath(elapsed: number, windup: number, strike: number, aim: { x: number; y: number }): void {
    const row = Math.abs(aim.x) > Math.abs(aim.y) ? (aim.x < 0 ? 1 : 2) : (aim.y < 0 ? 3 : 0);
    const pose = elapsed < windup * .5 ? 0 : elapsed < windup ? 1 : elapsed <= windup + strike ? 2 : 3;
    this.houndBreathFrame = row * 4 + pose;
    this.showFrame();
  }

  /**
   * 기술 자세를 보여 준다. 프레임은 `${name}-${방향}-${index}`이고, 그 방향이 없으면 가로 방향(대각선은 왼쪽·오른쪽),
   * 그것도 없으면 왼쪽 아래 그림을 오른쪽에서는 뒤집어 쓴다(정원지기의 기술 그림은 왼쪽 아래 하나뿐이다).
   */
  showPose(name: string, index: number): void {
    if (this.pose?.name === name && this.pose.index === index) return;
    this.pose = { name, index };
    this.showFrame();
  }

  endPose(): void {
    if (!this.pose) return;
    this.pose = undefined;
    this.showFrame();
  }

  private shellReaction?: { name: string; until: number };
  private duelDeflectUntil = 0;

  showDuelDeflect(): void {
    this.duelDeflectUntil = this.clock + 180;
    this.showFrame();
  }

  reactToShell(broken: boolean): void {
    if (this.kind !== 'rock-shell' && this.kind !== 'ward-beetle') return;
    this.shellReaction = { name: broken ? 'shell-break' : 'shell-guard', until: this.clock + 240 };
    this.showFrame();
  }

  private poseFrame(name: string, index: number): { frame: Frame; flip: boolean } | undefined {
    const own = this.frames.get(`${name}-${this.direction}-${index}`);
    if (own) return { frame: own, flip: !!own.flip };
    const side = this.direction.includes('left') ? 'left' : this.direction.includes('right') ? 'right' : this.direction;
    const cardinal = this.frames.get(`${name}-${side}-${index}`);
    if (cardinal) return { frame: cardinal, flip: !!cardinal.flip };
    const only = this.frames.get(`${name}-down-left-${index}`);
    // 한쪽만 그린 자세: `flip`이 붙은 그림은 원화가 오른쪽을 본다.
    if (only) return { frame: only, flip: this.direction.includes('right') !== !!only.flip };
    if (this.kind !== 'hagel') return undefined;
    const right = this.frames.get(`${name}-down-right-${index}`);
    return right && { frame: right, flip: this.direction.includes('left') };
  }

  endStrike(): void {
    this.pose = undefined;
    this.houndBreathFrame = undefined;
    this.attackPose = undefined;
    this.riverPose = undefined;
    this.showFrame();
  }

  get riverExposed(): boolean { return this.riverPose === 1 || this.riverPose === 2; }

  showRiverDefeat(): void {
    if (this.kind !== 'river-fish-hunter') return;
    this.riverDefeated = true;
    this.showFrame();
  }

  /** A visual decoy only: no Character, HP, collision or ground shadow. */
  createAfterimage(x: number, y: number): Phaser.GameObjects.Image {
    const image = this.scene.add.image(x, y, this.image.texture.key, this.image.frame.name);
    return this.applyAfterimage(image, x, y);
  }

  /** 풀링된 잔상 Image를 현재 몬스터 프레임·자세에 맞춰 재사용한다. */
  applyAfterimage(image: Phaser.GameObjects.Image, x: number, y: number): Phaser.GameObjects.Image {
    if (this.kind === 'fog-crow' && this.direction === 'down-right' && this.scene.textures.exists('monster-fog-afterimage')) {
      return image.setTexture('monster-fog-afterimage').setPosition(x, y + this.image.y).setOrigin(0.5, 0.85)
        .setDisplaySize(MONSTERS[this.kind].height * 1.8, MONSTERS[this.kind].height * 1.2)
        .clearTint().setDepth(y).setVisible(true);
    }
    return image.setTexture(this.image.texture.key, this.image.frame.name)
      .setPosition(x + this.image.x, y + this.image.y)
      .setOrigin(this.image.originX, this.image.originY).setScale(this.image.scaleX, this.image.scaleY)
      .setFlipX(this.image.flipX)
      .setTint(0xbacbe0).setDepth(y).setVisible(true);
  }

  /** 특정 자세 프레임과 좌우 방향으로 잔상·분신 Image를 갱신한다. */
  applyPoseAfterimage(image: Phaser.GameObjects.Image, x: number, y: number, name: string, index: number, facingRight: boolean): Phaser.GameObjects.Image {
    const f = this.frames.get(`${name}-${facingRight ? 'right' : 'left'}-${index}`)
      ?? this.frames.get(`${name}-down-left-${index}`)
      ?? this.poseFrame(name, index)?.frame;
    if (!f) return this.applyAfterimage(image, x, y).setFlipX(!facingRight);
    const key = this.motionSheet(f);
    const texture = this.scene.textures.get(key);
    const source = this.sheetData?.sheets[f.sheet];
    if (!source) return this.applyAfterimage(image, x, y).setFlipX(!facingRight);
    const sx = texture.getSourceImage().width / source.width, sy = texture.getSourceImage().height / source.height;
    const flip = facingRight !== !!f.flip;
    const originX = (this.kind === 'hagel' || f.flip) && flip ? 1 - f.originX : f.originX;
    return image.setTexture(texture.key, f.name)
      .setPosition(x, y)
      .setOrigin(originX, f.originY)
      .setScale(this.scale0 * f.scale / sx, this.scale0 * f.scale / sy)
      .setFlipX(flip)
      .setTint(0xbacbe0).setDepth(y).setVisible(true);
  }

  get carriesPilgrimStaff(): boolean { return this.pilgrimStaff !== undefined; }

  setPilgrimStaff(carry: boolean): void {
    if (this.kind !== 'water-magpie' || carry === this.carriesPilgrimStaff) return;
    if (carry) {
      this.pilgrimStaff = this.scene.add.image(0, 0, WHITE_FLOWER_STAFF_TEXTURE).setScale(86 / 512).setName('pilgrim-staff-carried');
      this.add(this.pilgrimStaff);
      this.showFrame();
    } else {
      this.pilgrimStaff?.destroy();
      this.pilgrimStaff = undefined;
    }
  }

  takePilgrimStaff(): { x: number; y: number; angle: number } | undefined {
    const prop = this.pilgrimStaff;
    if (!prop) return undefined;
    const at = this.getWorldTransformMatrix().transformPoint(prop.x, prop.y);
    this.setPilgrimStaff(false);
    return { x: at.x, y: at.y, angle: prop.angle };
  }

  useFrostBehemothArt(): void {
    for (const { key, frames } of Object.values(BEHEMOTH_SHEETS)) {
      const texture = this.scene.textures.get(key);
      for (const { name, x, y, w, h } of frames) {
        if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
      }
    }
    this.frostBehemoth = true;
    this.showFrame();
  }

  private showBehemoth(sheet: keyof typeof BEHEMOTH_SHEETS, index: number, flip = false): void {
    const { key, frames, bodyHeight } = BEHEMOTH_SHEETS[sheet];
    const frame = frames[index]!;
    if (this.appliedKey === key && this.appliedFrame === frame.name && this.appliedFlip === flip) return;
    this.image.setTexture(key, frame.name).setOrigin(flip ? 1 - frame.originX : frame.originX, frame.originY)
      .setScale(MONSTERS[this.kind].height / bodyHeight).setFlipX(flip);
    this.appliedKey = key;
    this.appliedFrame = frame.name;
    this.appliedFlip = flip;
  }

  private showFrame(): void {
    if (this.hasLotusBudArt) return;
    if (this.kind === 'river-fish-hunter') {
      const flip = this.direction.endsWith('left');
      if (this.riverDefeated) {
        this.image.setTexture(idleKey(this.kind)).setOrigin(0.5, 0.75).setScale(this.scale0 * 0.60).setFlipX(flip);
        return;
      }
      const sheet = RIVER_SHEETS[this.riverPose === undefined ? 0 : 1];
      const frame = sheet.data.frames[this.riverPose ?? Math.floor(this.elapsed * sheet.data.fps / 1000) % sheet.data.frames.length];
      this.image.setTexture(sheet.key, frame.name).setOrigin(frame.originX, frame.originY).setScale(this.scale0).setFlipX(flip);
      return;
    }
    if (!this.sheetData) return;
    if (this.fade) { this.appliedKey = undefined; this.showFade(this.fade.motion, this.fade.elapsed); return; }
    if (this.swampMotion) {
      const { phase, elapsed } = this.swampMotion;
      const frames = SWAMP_TRANSITIONS[phase];
      const frame = frames[Math.min(frames.length - 1, Math.floor(elapsed / SWAMP_FRAME_MS))];
      const key = keyFor('swamp-lurker', phase), flip = this.direction.endsWith('left');
      if (this.appliedKey !== key || this.appliedFrame !== frame.name || this.appliedFlip !== flip) {
        this.image.setTexture(key, frame.name).setOrigin(frame.originX, frame.originY)
          .setScale(MONSTERS[this.kind].height / SWAMP_BODY).setFlipX(flip);
        this.appliedKey = key; this.appliedFrame = frame.name; this.appliedFlip = flip;
      }
      return;
    }
    const atlas = this.special && specialAtlas(this.kind);
    if (this.special && atlas) {
      const key = keyFor(this.kind, atlas.sheet), flip = this.direction.endsWith('left');
      if (this.appliedKey !== key || this.appliedFrame !== this.special.name || this.appliedFlip !== flip) {
        const frame = atlas.data.frames.find(f => f.name === this.special?.name)!;
        this.image.setTexture(key, frame.name).setOrigin(frame.originX, frame.originY)
          .setScale(MONSTERS[this.kind].height / atlas.data.bodyHeight).setFlipX(flip);
        this.appliedKey = key; this.appliedFrame = frame.name; this.appliedFlip = flip;
      }
      return;
    }
    if (this.houndBreathFrame !== undefined) {
      const frameName = String(this.houndBreathFrame);
      if (this.appliedKey !== HOUND_BREATH_KEY || this.appliedFrame !== frameName || this.appliedFlip !== false) {
        // 원화 4×4 칸의 공통 발 기준선과 대기 자세의 몸 높이를 맞춘다.
        this.image.setTexture(HOUND_BREATH_KEY, frameName).setOrigin(.5, 165 / HOUND_BREATH_CELL)
          .setScale(MONSTERS['ashen-hound'].height / 155).setFlipX(false);
        this.appliedKey = HOUND_BREATH_KEY; this.appliedFrame = frameName; this.appliedFlip = false;
      }
      return;
    }
    if (this.frostBehemoth && this.pose?.name === 'bear-claw') {
      const row = this.direction.startsWith('up') ? 1 : 0;
      this.showBehemoth('claw', row * 4 + this.pose.index, this.direction.endsWith('left'));
      return;
    }
    const reaction = this.shellReaction;
    const specialPose = this.special && this.poseFrame(this.special.name, 0);
    const posed = specialPose ?? (reaction && reaction.until > this.clock
      ? this.poseFrame(reaction.name, Math.min(3, Math.floor((240 - (reaction.until - this.clock)) / 60)))
      : this.pose ? this.poseFrame(this.pose.name, this.pose.index)
        : this.clock < this.duelDeflectUntil ? this.poseFrame('ruan-duel', 5) : undefined);
    if (posed) {
      const f = posed.frame;
      const key = this.motionSheet(f);
      if (this.appliedKey === key && this.appliedFrame === f.name && this.appliedFlip === posed.flip) return;
      const texture = this.scene.textures.get(key);
      const source = this.sheetData.sheets[f.sheet];
      const sx = texture.getSourceImage().width / source.width, sy = texture.getSourceImage().height / source.height;
      const originX = (this.kind === 'hagel' || f.flip) && posed.flip ? 1 - f.originX : f.originX;
      this.image.setTexture(texture.key, f.name).setOrigin(originX, f.originY)
        .setScale(this.scale0 * f.scale / sx, this.scale0 * f.scale / sy).setFlipX(posed.flip);
      this.appliedKey = key;
      this.appliedFrame = f.name;
      this.appliedFlip = posed.flip;
      return;
    }
    if (this.motion === 'idle' && (this.kind === 'hagel' && this.direction.startsWith('down')
        || this.kind === 'step-mimic' && this.direction === 'down')) {
      const key = idleKey(this.kind), flip = this.direction.endsWith('left');
      if (this.appliedKey !== key || this.appliedFrame !== '__BASE' || this.appliedFlip !== flip) {
        const frame = this.scene.textures.getFrame(key);
        this.image.setTexture(key).setOrigin(.5, 1)
          .setScale(MONSTERS[this.kind].height / frame.cutHeight).setFlipX(flip);
        this.appliedKey = key; this.appliedFrame = '__BASE'; this.appliedFlip = flip;
      }
      return;
    }
    if (this.frostBehemoth && this.motion === 'idle' && this.attackPose === undefined) {
      this.showBehemoth('idle', 0, this.direction.endsWith('left'));
      return;
    }
    const flight = this.kind === 'frost-bat' || this.kind === 'fog-crow' || this.kind === 'cliff-hawk' || this.kind === 'blink-fairy' || this.kind === 'ashen-moth';
    const cycle = this.sheetData.animations?.walk;
    const poses = cycle?.poses ?? (flight ? [0, 1, 2, 3] : [1, 2, 3, 2]);
    const animate = this.motion === 'walk' || flight;
    const baseFps = cycle?.fps ?? (flight ? 10 : 8);
    const stats = MONSTERS[this.kind];
    // 지상 몬스터·보스는 체급(키) 대비 이동 속도에 맞춰 보폭 템포를 조율해 거구의 종종걸음·빠른 적의 미끄러짐을 줄인다.
    const fps = flight
      ? baseFps
      : Phaser.Math.Clamp(baseFps * (stats.speed / Math.max(85, stats.height * 0.92)), 5.2, 10.5);
    const pose = this.attackPose ?? (animate ? poses[Math.floor(this.elapsed * fps / 1000) % poses.length] : 0);
    if (this.frostBehemoth) {
      const diagonal = this.direction.includes('-');
      const row = (diagonal ? BEHEMOTH_DIAGONALS : BEHEMOTH_CARDINALS).indexOf(this.direction);
      this.showBehemoth(diagonal ? 'diagonal' : 'walk', row * 4 + pose);
      return;
    }
    if (this.castShadow) {
      const shadowFrame = `shadow-${this.direction}-${pose}`;
      if (this.castShadow.frame.name !== shadowFrame) this.castShadow.setFrame(shadowFrame);
    }
    const f = this.frames.get(`${this.attackPose === undefined ? 'walk' : 'attack'}-${this.direction}-${pose}`)
      ?? this.frames.get(`walk-${this.direction}-${pose}`)!;
    const key = this.motionSheet(f);
    const flip = !!f.flip;
    if (this.appliedKey !== key || this.appliedFrame !== f.name || this.appliedFlip !== flip) {
      const texture = this.scene.textures.get(key);
      const source = this.sheetData.sheets[f.sheet];
      const sx = texture.getSourceImage().width / source.width, sy = texture.getSourceImage().height / source.height;
      this.image.setTexture(texture.key, f.name).setOrigin(f.flip ? 1 - f.originX : f.originX, f.originY)
        .setScale(this.scale0 * f.scale / sx, this.scale0 * f.scale / sy).setFlipX(flip);
      this.appliedKey = key;
      this.appliedFrame = f.name;
      this.appliedFlip = flip;
    }
    const staff = this.pilgrimStaff;
    if (staff) {
      const [beakX, beakY] = MAGPIE_BEAK[`${f.animation}-${f.direction}`][f.pose];
      const frame = this.image.frame;
      staff.setPosition(
        this.image.x + (beakX - frame.cutX - this.image.displayOriginX) * this.image.scaleX,
        this.image.y + (beakY - frame.cutY - this.image.displayOriginY) * this.image.scaleY,
      ).setAngle(this.direction.endsWith('left') ? -15 : this.direction.endsWith('right') ? 12 : 0);
      if (this.direction === 'up') this.sendToBack(staff);
      else this.bringToTop(staff);
    }
  }

  get hornMarks(): readonly (readonly ArtPoint[])[] | undefined {
    return this.frames.get(this.image.frame.name)?.horns;
  }

  /** 뿔의 점을 현재 자세, 반전, 피격 때의 크기까지 반영한 발 기준 좌표로 바꾼다. */
  hornPoint([x, y]: ArtPoint, at: { x: number; y: number }): void {
    const image = this.image;
    const u = image.flipX ? 1 - x : x;
    at.x = this.x + (image.x + (u - image.originX) * image.displayWidth) * this.scaleX;
    at.y = this.y + (image.y + (y - image.originY) * image.displayHeight) * this.scaleY;
  }

  /** 온몸이 보이는 칸을 걷기 그림의 오른쪽 아래 정지 자세와 같은 높이로 그린다. 왼쪽을 보면 뒤집는다. */
  private showFade(motion: FadeMotion, elapsed: number): void {
    const index = Math.min(3, Math.floor(elapsed / FADE_FRAME_MS[motion]));
    const idle = this.frames.get('walk-down-right-0')!;
    const scale = this.scale0 * idle.h * idle.scale / phantomFade.bodyHeight;
    this.image.setTexture(FADE_KEY, `${motion}-${index}`).setOrigin(phantomFade.originX, phantomFade.originY)
      .setScale(scale).setFlipX(this.direction.endsWith('left'));
  }
}
