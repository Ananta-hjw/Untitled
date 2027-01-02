import { SNOW_MOLE, insidePop } from '../../../combat/snowMole.ts';
import { ASH_SLOW } from '../../../combat/monsterTypes.ts';
import { BOSS } from '../../../combat/bossPattern.ts';
import { BRAM_DUEL } from '../../../combat/bramDuel.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { KARGAS } from '../../../combat/kargas.ts';
import { FROST_MANE } from '../../../combat/frostMane.ts';
import { LOTUS } from '../../../combat/lotusMother.ts';
import { DRIFTING_WEIGHT, FROST_BAT } from '../../../combat/mobPatterns.ts';
import { CLIFF_HAWK } from '../../../combat/plateauFoes.ts';
import { PILLAR_WARDEN } from '../../../combat/pillarWarden.ts';
import { STEP_MIMIC } from '../../../combat/stepMimic.ts';
import { STONE_CLAD } from '../../../combat/stoneClad.ts';
import { WALL_DESCENDER } from '../../../combat/wallDescender.ts';
import { GARDENER } from '../../../combat/undyingGardener.ts';
import type { Npc } from '../../../entities/Npc';
import type { CombatFeedback } from '../CombatFeedback';
import { woundFrom, type HeroDamage, type SlowEffect } from './HeroDamage.ts';
import type { HeroCombat, Spot } from './HeroCombat';

/** 바닥 공격 한 종류가 주인공에게 하는 일 */
interface HazardRule {
  /** 쓰러졌을 때의 창에 보일 기술 이름 */
  readonly what: string;
  /** 적의 피해에 곱하는 배율 */
  readonly scale: number | ((enemy: Enemy) => number);
  /** 피해 숫자의 색 */
  readonly color: string;
  /** 밀려나는 세기 (0이면 밀리지 않는다) */
  readonly push: number;
  readonly heavy: boolean;
  readonly slow?: SlowEffect;
  /** 생명의 장막이 대신 받을 수 있는지 */
  readonly wardable?: boolean;
  /** 맞든 피하든 터지는 순간의 연출 */
  readonly burst?: (enemy: Enemy, now: number, feedback: CombatFeedback) => void;
  /** 곁의 동료도 다치는 공격이면 그 범위와 배율 */
  readonly allies?: { readonly inside: (from: Spot, at: Spot) => boolean; readonly scale: number };
}

/** 땅이 크게 울리는 터짐: 흔들림, 묵직한 소리, 먼지, (있으면) 움푹 팬 자국 */
const thud = (o: { shake: [number, number]; heavySound: boolean; dust: [number, number]; crater?: number }): HazardRule['burst'] =>
  (enemy, now, feedback) => {
    const c = enemy.character;
    feedback.shake(...o.shake);
    feedback.audio.playHeavyImpact(o.heavySound);
    feedback.impacts.dust(c.x, c.y, o.dust[0], now, o.dust[1]);
    if (o.crater !== undefined) feedback.impacts.groundScar(c.x, c.y, 0, 'crater', now, o.crater);
  };

/** 여러 번 잇달아 터지는 돌: 가벼운 흔들림과 소리만 (먼지는 그 기술의 그림이 낸다) */
const thump = (ms: number, strength: number): HazardRule['burst'] => (_enemy, _now, feedback) => {
  feedback.shake(ms, strength);
  feedback.audio.playHeavyImpact(false);
};

/**
 * 바닥에 깔리거나 몸 둘레를 휩쓰는 공격들. 패링도 차지 패링도 받지 않고, 회피(무적)나 범위 밖으로 빠져서만 피한다.
 * 새 바닥 공격은 여기에 한 줄을 더하면 된다. 여기 없는 종류는 그 싸움(scenes/game/encounters/)이 맡는다.
 */
const HAZARD_RULES: Partial<Record<HazardKind, HazardRule>> = {
  // 시들지 않는 정원지기 (combat/undyingGardener.ts)
  rain: { what: '물방울 비', scale: GARDENER.rain.damageScale, color: '#9fdcff', push: 0, heavy: false },
  pillar: {
    what: '솟구치는 물기둥', scale: GARDENER.spout.damageScale, color: '#9fdcff', push: GARDENER.spout.push, heavy: true,
    slow: { scale: GARDENER.spout.slowScale, ms: GARDENER.spout.slowMs, callout: '흠뻑 젖어 몸이 무거워졌다' },
  },
  // 거듭 피어나는 수련 어미 (combat/lotusMother.ts)
  vine: {
    what: '덩굴 내리치기', scale: LOTUS.vine.damageScale, color: '#c9e08a', push: LOTUS.vine.push, heavy: true, wardable: true,
    burst: thud({ shake: [240, 0.008], heavySound: true, dust: [12, 140] }),
  },
  petals: { what: '꽃잎 고리', scale: LOTUS.ring.damageScale, color: '#ffc8de', push: LOTUS.ring.push, heavy: true, wardable: true },
  // 눈더미 두더지가 눈 속에서 튀어나온다 (combat/snowMole.ts)
  pop: {
    what: '튀어나오기', scale: SNOW_MOLE.damageScale, color: '#ffb47a', push: SNOW_MOLE.push, heavy: false,
    burst: thud({ shake: [200, 0.006], heavySound: false, dust: [9, 80] }),
    allies: { inside: (from, at) => insidePop(from.x, from.y, at.x, at.y), scale: SNOW_MOLE.damageScale },
  },
  // 떠돌이 추의 내려앉기
  'weight-slam': {
    what: '중력 낙하', scale: DRIFTING_WEIGHT.damageScale, color: '#c8ceff', push: DRIFTING_WEIGHT.push, heavy: false,
    burst: thud({ shake: [200, 0.006], heavySound: false, dust: [9, 80], crater: 0.85 }),
  },
  // 서리 박쥐의 급강하
  'bat-dive': {
    what: '급강하', scale: FROST_BAT.damageScale, color: '#bfe4ff', push: FROST_BAT.push, heavy: false,
    burst: thud({ shake: [140, 0.004], heavySound: false, dust: [7, 60] }),
  },
  // 벼랑 매가 떨어뜨리는 돌 (combat/plateauFoes.ts)
  'stone-drop': {
    what: '떨어지는 돌', scale: CLIFF_HAWK.damageScale, color: '#d8c4a8', push: CLIFF_HAWK.push, heavy: false,
    burst: (enemy, now, feedback) => {
      const at = enemy.stoneImpactSpot ?? enemy.character;
      feedback.shake(160, 0.005);
      feedback.audio.playHeavyImpact(false);
      feedback.impacts.dust(at.x, at.y, 8, now, 70);
    },
  },
  // 브람의 눕힌 칼 (combat/bramDuel.ts)
  sweep: {
    what: '눕혀 베기', scale: BRAM_DUEL.level.damageScale, color: '#ffb47a', push: BRAM_DUEL.level.push, heavy: true,
    burst: thud({ shake: [200, 0.006], heavySound: false, dust: [9, 80] }),
  },
  // 서리갈기 곰의 내려찍기: 흔들림과 소리는 그 싸움(encounters/FrostMane.ts)이 낸다
  slam: {
    what: '내려찍기', color: '#bfe4ff', push: 1.4, heavy: true,
    scale: () => FROST_MANE.slam.damageScale,
    slow: { scale: FROST_MANE.slam.slowScale, ms: FROST_MANE.slam.slowMs, callout: '얼음 조각에 발이 묶였다' },
    burst: (enemy, now, feedback) => {
      const at = enemy.skillsOf('frost-mane')?.slamCenter ?? enemy.character;
      feedback.impacts.groundScar(at.x, at.y, 0, 'crater', now, 1.15);
    },
  },
  // 잠든 성역의 석주 파수꾼 (combat/pillarWarden.ts)
  raise: { what: '솟는 돌기둥', scale: PILLAR_WARDEN.raise.damageScale, color: '#d8cfff', push: PILLAR_WARDEN.raise.push, heavy: true },
  quake: {
    what: '성소의 울림', scale: PILLAR_WARDEN.quake.damageScale, color: '#d8cfff', push: PILLAR_WARDEN.quake.push, heavy: true,
    burst: thud({ shake: [360, 0.012], heavySound: true, dust: [16, 160], crater: 1.3 }),
  },
  'watch-light': {
    what: '살피는 빛', scale: PILLAR_WARDEN.watch.damageScale, color: '#fff0b8', push: PILLAR_WARDEN.watch.push, heavy: true,
    burst: (_enemy, _now, feedback) => feedback.impacts.screenFlash(0xfff0b8, 0.16, 200),
  },
  'pillar-tether': {
    what: '기둥 공명선', scale: PILLAR_WARDEN.tether.damageScale, color: '#d8cfff', push: PILLAR_WARDEN.tether.push, heavy: true,
    burst: thud({ shake: [280, 0.01], heavySound: true, dust: [12, 120] }),
  },
  // 잿불 뿔짐승 카르가스 (combat/kargas.ts)
  'fire-ring': {
    what: '불고리', scale: KARGAS.ring.damageScale, color: '#ff9a5a', push: KARGAS.ring.push, heavy: true,
    burst: thud({ shake: [320, 0.011], heavySound: true, dust: [16, 200] }),
  },
  'fire-echo': {
    what: '되돌아온 불길', scale: KARGAS.ring.echoScale, color: '#ff9a5a', push: KARGAS.ring.push, heavy: true,
    burst: thud({ shake: [260, 0.009], heavySound: true, dust: [12, 140], crater: 1.2 }),
  },
  fissure: {
    what: '땅 가르기', scale: KARGAS.fissure.damageScale, color: '#ff9a5a', push: KARGAS.fissure.push, heavy: true,
    burst: thud({ shake: [300, 0.011], heavySound: true, dust: [12, 90], crater: 1 }),
  },
  'fire-leap': {
    what: '도약 화염 찍기', scale: KARGAS.flurry.leap.damageScale, color: '#ff9a5a', push: KARGAS.flurry.leap.push, heavy: true,
    burst: thud({ shake: [300, 0.011], heavySound: true, dust: [14, 130], crater: 1.15 }),
  },
  // 돌을 껴입는 자 (combat/stoneClad.ts)
  'rock-rain': {
    what: '떨어지는 돌', scale: STONE_CLAD.rock.damageScale, color: '#d8c4a8', push: STONE_CLAD.rock.push, heavy: true,
    burst: thump(150, 0.005),
  },
  'rock-crash': {
    what: '내리꽂기', scale: STONE_CLAD.dive.damageScale, color: '#d8c4a8', push: STONE_CLAD.dive.push, heavy: true,
    burst: thud({ shake: [280, 0.011], heavySound: true, dust: [12, 120], crater: 1.1 }),
  },
  'stone-spikes': {
    what: '솟는 돌', scale: STONE_CLAD.spikes.damageScale, color: '#d8c4a8', push: STONE_CLAD.spikes.push, heavy: true,
    burst: thump(170, 0.006),
  },
  // 벽을 내려온 자 (combat/wallDescender.ts)
  'wall-plunge': {
    what: '내리꽂기', scale: WALL_DESCENDER.plunge.damageScale, color: '#d8c4a8', push: WALL_DESCENDER.plunge.push, heavy: true,
    burst: thud({ shake: [280, 0.011], heavySound: true, dust: [12, 120], crater: 1.1 }),
  },
  // 길드 보스 흉내 내는 자 (combat/stepMimic.ts)
  'mimic-cross': {
    what: '되돌아온 걸음', scale: STEP_MIMIC.roll.damageScale, color: '#d8c8ff', push: STEP_MIMIC.roll.push, heavy: true,
    burst: thump(150, 0.005),
  },
  // 부식의 집행자 2페이즈의 장막
  veil: {
    what: '부식의 장막', scale: BOSS.veil.damageScale, color: '#ff8a7a', push: 1.6, heavy: true,
    burst: (enemy, now, feedback) => {
      feedback.shake(320, 0.012);
      feedback.audio.playHeavyImpact(true);
      feedback.impacts.screenFlash(0x8a2bd0, 0.18, 260);
      feedback.impacts.groundScar(enemy.character.x, enemy.character.y, 0, 'crater', now, 1.35);
    },
  },
};

/** 밟고 서 있는 동안 조금씩 닳는 웅덩이: 무적 시간도 밀려남도 없다 */
interface PoolRule {
  readonly what: string;
  readonly scale: number;
  readonly color: string;
  readonly slow?: SlowEffect;
}

const POOL_RULES: Partial<Record<HazardKind, PoolRule>> = {
  pool: {
    what: '부식 웅덩이', scale: BOSS.pool.damageScale, color: '#c9a3e6',
    slow: { scale: ASH_SLOW.speedScale, ms: BOSS.pool.slowMs, callout: '부식 웅덩이에 발이 무거워졌다' },
  },
  // 카르가스의 불: 느려지지 않고 데기만 한다
  'edge-fire': { what: '불타는 가장자리', scale: KARGAS.edge.tickScale, color: '#ff9a5a' },
  'fire-wall': { what: '불벽', scale: KARGAS.wall.tickScale, color: '#ff9a5a' },
  'fire-trail': { what: '남은 불길', scale: KARGAS.trail.tickScale, color: '#ff9a5a' },
};

export interface GroundHazardsHost extends Pick<HeroCombat, 'now' | 'player' | 'feedback' | 'refreshHud'> {
  readonly damage: HeroDamage;
  /** 곁에서 싸우는 동료들 */
  companions(): readonly Npc[];
  /** 생명의 장막이 대신 받았으면 true */
  warded(source: Spot): boolean;
  died(): void;
}

/** 막을 수 없는 바닥 공격이 터질 때: 표(HAZARD_RULES)를 보고 연출과 피해를 준다. */
export class GroundHazards {
  private readonly host: GroundHazardsHost;

  constructor(host: GroundHazardsHost) {
    this.host = host;
  }

  /** hit는 주인공이 범위 안에 있었는지, dir은 밀려날 쪽 */
  strike(enemy: Enemy, kind: HazardKind, hit: boolean, dir: Spot): void {
    const pool = POOL_RULES[kind];
    if (pool) {
      if (hit) this.soak(enemy, pool);
      return;
    }
    const rule = HAZARD_RULES[kind];
    if (!rule) return;
    const { host } = this;
    rule.burst?.(enemy, host.now, host.feedback);
    if (rule.allies) this.hurtAllies(enemy, rule.allies);
    if (!hit || !host.damage.open) return;
    if (rule.wardable && host.warded(enemy.character)) return;
    const scale = typeof rule.scale === 'number' ? rule.scale : rule.scale(enemy);
    host.damage.land({ ...woundFrom(enemy, scale, rule.what), dir, push: rule.push, color: rule.color, heavy: rule.heavy, slow: rule.slow });
  }

  private soak(enemy: Enemy, pool: PoolRule): void {
    const { host } = this;
    const { damage, player, feedback } = host;
    if (!damage.open) return;
    const { taken, died } = damage.take({ ...woundFrom(enemy, pool.scale, pool.what), dot: true });
    feedback.damage(player.x, player.y - 190, taken, pool.color);
    feedback.impacts.hurtVignette(0.22, 160);
    if (pool.slow) damage.slow(pool.slow);
    host.refreshHud();
    if (died) host.died();
  }

  private hurtAllies(enemy: Enemy, rule: NonNullable<HazardRule['allies']>): void {
    const { now, feedback, companions } = this.host;
    const c = enemy.character;
    for (const npc of companions()) {
      if (!rule.inside(c, npc)) continue;
      const result = npc.receiveCombatHit(now, c, enemy.stats.damage * rule.scale);
      if (result === 'miss') continue;
      feedback.impacts.impact(npc.x, npc.y - 65, Math.sign(npc.x - c.x), 0, result === 'blocked' ? 'counter' : 'normal', now, npc.y + 2);
    }
  }
}
