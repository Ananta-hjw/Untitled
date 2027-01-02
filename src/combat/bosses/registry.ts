// 보스마다 어떤 몸으로 나타나 어떤 기술 객체를 쓰는지. 새 보스는 여기에 한 줄씩 더한다.
import type Phaser from 'phaser';
import type { BossHazards } from '../BossHazards';
import type { BossStrikeTheme } from '../bossMoves';
import { BramDuelFx } from '../BramDuelFx';
import type { MonsterKind } from '../monsterTypes';
import type { MidBossId } from '../midBoss';
import type { SweepArt } from '../BossStrikeFx';
import { RUAN_SWEEP_ART, STEEL_SWEEP_FRAMES } from '../bossEffectArt';
import type { Arena } from '../bossArena';
import type { BossBody, BossSkills } from './BossSkills';
import { AshRollerPainter } from './AshRollerPainter';
import { AshRollerSkills } from './AshRollerSkills';
import { BramDuelSkills } from './BramDuelSkills';
import { CliffHawkPainter } from './CliffHawkPainter';
import { CliffHawkSkills } from './CliffHawkSkills';
import { ExecutionerSkills } from './ExecutionerSkills';
import { FrostManePainter } from './FrostManePainter';
import { FrostManeSkills } from './FrostManeSkills';
import { KargasPainter, kargasArt } from './KargasPainter';
import { KargasSkills } from './KargasSkills';
import { LotusMotherSkills } from './LotusMotherSkills';
import { LotusPainter } from './LotusPainter';
import { PillarWardenPainter, wardenArt } from './PillarWardenPainter';
import { PillarWardenSkills } from './PillarWardenSkills';
import { RuanDuelSkills } from './RuanDuelSkills';
import { StepMimicPainter, stepMimicArt } from './StepMimicPainter';
import { StepMimicSkills } from './StepMimicSkills';
import { StoneCladPainter, stoneCladArt } from './StoneCladPainter';
import { StoneCladSkills } from './StoneCladSkills';
import { UndyingGardenerSkills } from './UndyingGardenerSkills';
import { WallDescenderPainter, wallDescenderArt } from './WallDescenderPainter';
import { WallDescenderSkills } from './WallDescenderSkills';

/** 제 기술이 있는 보스와 그 기술 객체. 1장 보스는 id가 없어 'executioner'로 부른다 */
export interface BossSkillBook {
  executioner: ExecutionerSkills;
  'undying-gardener': UndyingGardenerSkills;
  'bram-duel': BramDuelSkills;
  'frost-mane': FrostManeSkills;
  'lotus-mother': LotusMotherSkills;
  'ruan-duel': RuanDuelSkills;
  'pillar-warden': PillarWardenSkills;
  kargas: KargasSkills;
  'stone-clad': StoneCladSkills;
  'wall-descender': WallDescenderSkills;
  'step-mimic': StepMimicSkills;
  'ash-roller': AshRollerSkills;
  'cliff-hawk': CliffHawkSkills;
}
export type SkilledBossId = keyof BossSkillBook;

const SKILLS: { readonly [K in SkilledBossId]: (scene: Phaser.Scene, body: BossBody, steelFx?: BramDuelFx) => BossSkillBook[K] } = {
  executioner: (_scene, body) => new ExecutionerSkills(body),
  'undying-gardener': (_scene, body) => new UndyingGardenerSkills(body),
  'bram-duel': (scene, body, steelFx) => new BramDuelSkills(body, steelFx ?? new BramDuelFx(scene)),
  'frost-mane': (scene, body) => new FrostManeSkills(body, new FrostManePainter(scene)),
  'lotus-mother': (scene, body) => new LotusMotherSkills(body, new LotusPainter(scene, body.stats.height)),
  'ruan-duel': (_scene, body, steelFx) => new RuanDuelSkills(body, steelFx),
  'pillar-warden': (scene, body) => new PillarWardenSkills(body, new PillarWardenPainter(scene)),
  kargas: (scene, body) => new KargasSkills(body, new KargasPainter(scene)),
  'stone-clad': (scene, body) => new StoneCladSkills(body, new StoneCladPainter(scene)),
  'wall-descender': (scene, body) => new WallDescenderSkills(body, new WallDescenderPainter(scene)),
  'step-mimic': (scene, body) => new StepMimicSkills(body, new StepMimicPainter(scene)),
  'ash-roller': (scene, body) => new AshRollerSkills(body, new AshRollerPainter(scene)),
  'cliff-hawk': (scene, body) => new CliffHawkSkills(body, new CliffHawkPainter(scene)),
};

/** 나타나기 전에 미리 구워 둘 그림 (한 걸음에 한 장). 여기 없는 보스는 구울 그림이 없다 */
const ART: Partial<Record<SkilledBossId, (textures: Phaser.Textures.TextureManager, arena?: Arena) => Array<() => void>>> = {
  'pillar-warden': wardenArt,
  kargas: kargasArt,
  'stone-clad': stoneCladArt,
  'wall-descender': wallDescenderArt,
  'step-mimic': stepMimicArt,
};
export const bossArt = (scene: Phaser.Scene, id: SkilledBossId | undefined, arena?: Arena): Array<() => void> => (id && ART[id]?.(scene.textures, arena)) ?? [];

/** 몸의 생김새: 바닥 기술의 색, 연계(bossMoves.ts) 없이 기술로만 뻗는 일격의 색 */
export interface BossLook {
  readonly hazards?: BossHazards['palette'];
  readonly strikes?: BossStrikeTheme;
  readonly sweepArt?: SweepArt;
}

const LOOKS: Partial<Record<SkilledBossId, BossLook>> = {
  executioner: { hazards: 'corrosion' },
  'undying-gardener': { strikes: 'water' },
  'lotus-mother': { hazards: 'pollen' },
  'ruan-duel': { sweepArt: { key: RUAN_SWEEP_ART, frames: STEEL_SWEEP_FRAMES } },
};

/** 보스가 아니어도 제 기술이 있는 마물: 정예 서리갈기 곰(4장), 벽 밑 길의 구르미와 매(11장) */
const SKILLED_FOES: Partial<Record<MonsterKind, SkilledBossId>> = { 'frost-mane': 'frost-mane', 'ash-roller': 'ash-roller', 'cliff-hawk': 'cliff-hawk' };

/** 이 적이 어느 기술 객체를 쓰는지. 기술 객체가 없는 적(보통 몬스터, 안개를 잣는 자)은 undefined */
export function skilledBossId(boss: boolean, midBoss: MidBossId | undefined, kind: MonsterKind | undefined): SkilledBossId | undefined {
  return midBoss ?? (kind && SKILLED_FOES[kind]) ?? (boss && kind === 'corrosion-executioner' ? 'executioner' : undefined);
}

export function bossLook(id: SkilledBossId | undefined): BossLook {
  return (id && LOOKS[id]) ?? {};
}

export function createBossSkills(id: SkilledBossId, scene: Phaser.Scene, body: BossBody, steelFx?: BramDuelFx): BossSkills {
  return SKILLS[id](scene, body, steelFx);
}
