// 보스마다 어떤 몸으로 나타나 어떤 기술 객체를 쓰는지. 새 보스는 여기에 한 줄씩 더한다.
import type Phaser from 'phaser';
import type { BossHazards } from '../BossHazards';
import { BramDuelFx } from '../BramDuelFx';
import type { MonsterArt } from '../MonsterSprite';
import type { MidBossId } from '../swampMaw';
import type { BossBody, BossSkills } from './BossSkills';
import { BramDuelSkills } from './BramDuelSkills';
import { ExecutionerSkills } from './ExecutionerSkills';
import { FrostManePainter } from './FrostManePainter';
import { FrostManeSkills } from './FrostManeSkills';
import { LotusMotherSkills } from './LotusMotherSkills';
import { LotusPainter } from './LotusPainter';
import { RuanDuelSkills } from './RuanDuelSkills';
import { SwampMawPainter } from './SwampMawPainter';
import { SwampMawSkills } from './SwampMawSkills';
import { UndyingGardenerSkills } from './UndyingGardenerSkills';

/** 제 기술이 있는 보스와 그 기술 객체. 1장 보스는 id가 없어 'executioner'로 부른다 */
export interface BossSkillBook {
  executioner: ExecutionerSkills;
  'swamp-maw': SwampMawSkills;
  'undying-gardener': UndyingGardenerSkills;
  'bram-duel': BramDuelSkills;
  'frost-mane': FrostManeSkills;
  'lotus-mother': LotusMotherSkills;
  'ruan-duel': RuanDuelSkills;
}
export type SkilledBossId = keyof BossSkillBook;

const SKILLS: { readonly [K in SkilledBossId]: (scene: Phaser.Scene, body: BossBody) => BossSkillBook[K] } = {
  executioner: (_scene, body) => new ExecutionerSkills(body),
  'swamp-maw': (scene, body) => new SwampMawSkills(body, new SwampMawPainter(scene)),
  'undying-gardener': (_scene, body) => new UndyingGardenerSkills(body),
  'bram-duel': (scene, body) => new BramDuelSkills(body, new BramDuelFx(scene)),
  'frost-mane': (scene, body) => new FrostManeSkills(body, new FrostManePainter(scene)),
  'lotus-mother': (scene, body) => new LotusMotherSkills(body, new LotusPainter(scene, body.stats.height)),
  'ruan-duel': (_scene, body) => new RuanDuelSkills(body),
};

/** 몸의 생김새: 바닥 기술의 색, 다른 그림, 키에 맞춰 키운 몸 */
export interface BossLook {
  readonly hazards?: BossHazards['palette'];
  readonly art?: MonsterArt;
  readonly grown?: boolean;
}

const LOOKS: Partial<Record<SkilledBossId, BossLook>> = {
  executioner: { hazards: 'corrosion' },
  'swamp-maw': { hazards: 'mud', art: 'mud-maw', grown: true },
  'lotus-mother': { hazards: 'pollen' },
};

/** 이 적이 어느 보스인지. 기술 객체가 없는 적(보통 몬스터, 안개를 잣는 자)은 undefined */
export function skilledBossId(boss: boolean, midBoss: MidBossId | undefined): SkilledBossId | undefined {
  return midBoss ?? (boss ? 'executioner' : undefined);
}

export function bossLook(id: SkilledBossId | undefined): BossLook {
  return (id && LOOKS[id]) ?? {};
}

export function createBossSkills(id: SkilledBossId, scene: Phaser.Scene, body: BossBody): BossSkills {
  return SKILLS[id](scene, body);
}
