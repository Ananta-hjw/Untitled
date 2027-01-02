import { ENEMY, PROGRESSION } from '../config.ts';
import { GARDENER_LEVEL, LOTUS_LEVEL, RAID_LEVELS, hpAtLevel } from './monsterLevel.ts';
import { STAGGER } from './stagger.ts';

export type MonsterKind = keyof typeof MONSTERS;
export type EnemyKey = Exclude<MonsterKind, 'slime'> | 'slime-green' | 'slime-blue';
/** 아직 전용 그림이 없어 다른 종류의 그림을 빌려 쓰는 적 (그림이 생기면 여기서 빼면 된다) */
export const BORROWED_ART: Partial<Record<MonsterKind, MonsterKind>> = {
  // 봉오리 전용 텍스처(lotus-rebloom)를 읽지 못했을 때만 물방울 버섯 그림을 폴백으로 쓴다.
  'lotus-bud': 'waterdrop-mushroom',
  // 길드 보스 흉내 내는 자: 두건 쓴 안개의 그림을 크게 빌린다.
  'step-mimic': 'mist-phantom',
};
/** 빌린 그림에 입히는 색 (전용 원화가 생기면 BORROWED_ART와 함께 뺀다) */
export const BORROWED_TINT: Partial<Record<MonsterKind, number>> = {
  'lotus-bud': 0xffc8de,
  'step-mimic': 0xd8c0ff,
};
/** 이 종류가 실제로 그리는 그림의 종류 */
export const ownArt = (kind: MonsterKind): MonsterKind => BORROWED_ART[kind] ?? kind;

export function monsterKind(key: EnemyKey): MonsterKind {
  if (key === 'slime-green' || key === 'slime-blue') return 'slime';
  return key;
}

const WATERDROP_MUSHROOM = { name: '물방울 버섯', hp: 47, damage: 6, xp: 12, height: 115, speed: 85,
  windupMs: 650, strikeMs: 110, returnMs: 220, recoverMs: 1500, color: 0x77bbd7 } as const;

export function isWaterdropMushroom(kind: MonsterKind | undefined): boolean {
  return kind === 'waterdrop-mushroom' || kind === 'foundry-waterdrop-mushroom';
}

/** 준비 때 방향을 고정하고 물방울(물줄기)을 쏘는 원거리 몬스터: 물방울 버섯과 여울 두꺼비 */
export function isWaterShooter(kind: MonsterKind | undefined): boolean {
  return isWaterdropMushroom(kind) || kind === 'shoal-toad';
}

export const MONSTERS = {
  slime: { name: '슬라임', hp: ENEMY.maxHp, damage: ENEMY.damage, xp: PROGRESSION.slimeXp, height: 95, speed: ENEMY.chaseSpeed,
    windupMs: ENEMY.windupMs, strikeMs: ENEMY.strikeMs, returnMs: ENEMY.returnMs, recoverMs: ENEMY.recoverMs, color: 0x8fe06a },
  'waterdrop-mushroom': WATERDROP_MUSHROOM,
  'foundry-waterdrop-mushroom': { ...WATERDROP_MUSHROOM, name: '보랏빛 물방울 버섯', color: 0xa078d4 },
  'river-fish-hunter': { name: '나루의 물 마물', hp: 95, damage: 10, xp: 21, height: 100, speed: 0,
    windupMs: 760, strikeMs: 240, returnMs: 360, recoverMs: 1400, color: 0x5d7873 },
  'iron-scale-lizard': { name: '쇠비늘 도마뱀', hp: 88, damage: 12, xp: 18, height: 105, speed: 145,
    windupMs: 560, strikeMs: 225, returnMs: 220, recoverMs: 1100, color: 0xa88b69 },
  // 소멸(네이룬)의 하급 권속. 해 질 무렵부터 나타나 부식성 가루를 뿌리며 덮친다. 약하지만 닿으면 몸이 무거워진다.
  'ashen-moth': { name: '잿빛 나방', hp: 34, damage: 5, xp: 10, height: 100, speed: 120,
    windupMs: 520, strikeMs: 100, returnMs: 200, recoverMs: 1300, color: 0x9c96b3 },
  // 습격의 권속 (소멸·네이룬 계열). 추적자(하급)는 낮게 달려들어 할퀴고, 집행자(중급 정예)는 길게 준비한 뒤 무겁게 돌진한다.
  'corrosion-tracker': { name: '부식의 추적자', hp: 51, damage: 7, xp: 12, height: 100, speed: 150,
    windupMs: 440, strikeMs: 85, returnMs: 200, recoverMs: 850, color: 0x6d6278 },
  // 수호(바르덴)의 하급 권속. 2장 동쪽 고갯길. 느리고 단단하며 얼음 껍질이 정면 공격을 막는다(FROST_SHELL).
  'frost-beetle': { name: '서리 딱정벌레', hp: 118, damage: 12, xp: 22, height: 105, speed: 70,
    windupMs: 520, strikeMs: 140, returnMs: 240, recoverMs: 1400, color: 0x9fd8ee },
  'fog-crow': { name: '안개 까마귀', hp: 38, damage: 5, xp: 12, height: 76, speed: 205,
    windupMs: 600, strikeMs: 125, returnMs: 180, recoverMs: 900, color: 0x9daac7 },
  'blink-fairy': { name: '깜빡이 요정', hp: 56, damage: 8, xp: 18, height: 92, speed: 150,
    windupMs: 500, strikeMs: 95, returnMs: 195, recoverMs: 1150, color: 0x91b99d },
  'stone-sentry': { name: '돌 파수꾼', hp: 144, damage: 14, defense: 1.2, xp: 27, height: 132, speed: 62,
    windupMs: 690, strikeMs: 125, returnMs: 250, recoverMs: 1600, color: 0x969378 },
  'swamp-lurker': { name: '늪의 잠복 마물', hp: 229, damage: 15, defense: 1.1, xp: 55, height: 130, speed: 78, rank: 'elite', stagger: 10,
    windupMs: 760, strikeMs: 315, returnMs: 320, recoverMs: 1450, color: 0x747e53 },
  'reed-stalker': { name: '갈대밭의 마물', hp: 78, damage: 9, xp: 19, height: 105, speed: 115,
    windupMs: 450, strikeMs: 105, returnMs: 260, recoverMs: 1250, color: 0x537f7d },
  'mist-phantom': { name: '안개 환영', hp: 55, damage: 9, xp: 18, height: 110, speed: 142,
    windupMs: 440, strikeMs: 90, returnMs: 220, recoverMs: 1100, color: 0xa8b8ba },
  // 안개섬 사당 버티기 전투(combat/MistHoldout.ts)에서 사용하는 상급 네임드 권속.
  'mist-weaver': { name: '안개를 잣는 자', hp: 1, damage: 0, xp: 0, height: 208, speed: 0,
    windupMs: 0, strikeMs: 0, returnMs: 0, recoverMs: 0, color: 0x8d9fac },
  // 3장 (docs/story-chapter3.md "3장의 일반 몬스터"). 아우레아(물) 하급: 두꺼비는 물줄기를 곧게 뿜고(물방울 버섯처럼 쏜다),
  // 미끄럼이는 미끄러지듯 두 번 덮치고, 까치는 날쌔게 쪼고, 달팽이는 느리고 단단하다.
  'shoal-toad': { name: '여울 두꺼비', hp: 68, damage: 8, xp: 18, height: 105, speed: 70,
    windupMs: 700, strikeMs: 110, returnMs: 240, recoverMs: 1500, color: 0x4fa79a },
  'shoal-glider': { name: '여울 미끄럼이', hp: 74, damage: 9, xp: 19, height: 100, speed: 150,
    windupMs: 430, strikeMs: 100, returnMs: 230, recoverMs: 1200, color: 0x5d9fb0 },
  'water-magpie': { name: '물빛 까치', hp: 51, damage: 7, xp: 16, height: 86, speed: 190,
    windupMs: 460, strikeMs: 90, returnMs: 200, recoverMs: 1000, color: 0x3f5f86 },
  'spring-snail': { name: '샘물 달팽이', hp: 135, damage: 11, defense: 1.25, xp: 24, height: 100, speed: 55,
    windupMs: 650, strikeMs: 140, returnMs: 260, recoverMs: 1600, color: 0x9fd3e4 },
  // 세르딘(중력) 하급: 떠 있다가 내려앉는다(짧은 돌진).
  'drifting-weight': { name: '떠돌이 추', hp: 101, damage: 13, xp: 22, height: 110, speed: 80,
    windupMs: 760, strikeMs: 200, returnMs: 260, recoverMs: 1500, color: 0x6f7c92 },
  // 네이룬(부식) 중급: 버들밭의 우두머리. 두 번 할퀴고, 맞으면 잿빛 반점이 남아 잠깐 방어가 약해지고 몸이 무거워진다(CORROSION_MARK).
  'ashen-hound': { name: '잿빛 반점의 사냥개', hp: 237, damage: 14, defense: 1.15, xp: 60, height: 130, speed: 165,
    windupMs: 420, strikeMs: 95, returnMs: 220, recoverMs: 1000, color: 0x5b5263 },
  // 4장 서릿재 고갯길 (docs/story-chapter4.md "4장의 일반 몬스터"): 무리로 다니며 두세 번 이어 문다(연타).
  'frost-wolf': { name: '서리 늑대', hp: 118, damage: 12, xp: 30, height: 118, speed: 175,
    windupMs: 400, strikeMs: 90, returnMs: 210, recoverMs: 1000, color: 0xb8cfe0 },
  // 9장 순례 협곡 (docs/story-part2.md 제9장): 북동쪽 고원에서 쫓겨 내려온 불기운의 하급 권속. 서리 늑대처럼 무리로 이어 문다.
  'ember-wolf': { name: '불티 늑대', hp: 104, damage: 13, xp: 32, height: 118, speed: 185,
    windupMs: 380, strikeMs: 90, returnMs: 200, recoverMs: 1050, color: 0xf0824a },
  // 4장 메인 2 전령 초소 (docs/story-chapter4.md "4장의 일반 몬스터"). 하급이라 따로 싸움 특징을 두지 않는다.
  // 바위 등딱지: 서리 딱정벌레처럼 등딱지로 정면을 막는다(shellBlocks). 더 느리고 단단하다(전용 원화).
  'rock-shell': { name: '바위 등딱지', hp: 186, damage: 15, defense: 1.15, xp: 34, height: 112, speed: 58,
    windupMs: 600, strikeMs: 150, returnMs: 260, recoverMs: 1500, color: 0x9a948a },
  // 눈더미 두더지: 멀리 있으면 눈 속으로 파고들어 발밑에서 튀어나온다(combat/snowMole.ts). 가까우면 앞발로 할퀸다(전용 원화).
  'snow-mole': { name: '눈더미 두더지', hp: 98, damage: 12, xp: 28, height: 92, speed: 120,
    windupMs: 460, strikeMs: 100, returnMs: 220, recoverMs: 1150, color: 0xd9e2ea },
  // 7장 북쪽 유적 외곽 회랑 (docs/story-part2.md 제7장). 특징은 combat/mobPatterns.ts의 MOSS_STATUE·FROST_BAT.
  // 이끼 낀 석상 병사: 다가가기 전에는 돌처럼 서 있다가 깨어난다. 느리지만 창이 길게 닿는다.
  'moss-statue': { name: '이끼 낀 석상 병사', hp: 172, damage: 15, defense: 1.2, xp: 36, height: 158, speed: 62,
    windupMs: 780, strikeMs: 130, returnMs: 340, recoverMs: 1500, color: 0x8f9c86 },
  // 서리 박쥐: 높이 떠올랐다가 머리 위로 내리꽂힌다. 내려앉은 직후가 빈틈이다.
  'frost-bat': { name: '서리 박쥐', hp: 92, damage: 13, xp: 30, height: 100, speed: 150,
    windupMs: 460, strikeMs: 130, returnMs: 240, recoverMs: 1100, color: 0xa9cfe8 },
  // 낡은 결계 딱정벌레(정예): 정면을 막는 갑각. 등 뒤로 돌거나 반격으로 친다.
  'ward-beetle': { name: '낡은 결계 딱정벌레', hp: 420, damage: 17, defense: 1.2, xp: 92, height: 138, speed: 66, rank: 'elite', stagger: 9,
    windupMs: 560, strikeMs: 140, returnMs: 260, recoverMs: 1300, color: 0xb39a6a },
  // 11장 벽 밑 길 (combat/plateauFoes.ts). 잿돌 구르미: 굴러 와 벽이나 돌에 부딪히면 배가 드러난다.
  'ash-roller': { name: '잿돌 구르미', hp: 118, damage: 13, defense: 1.1, xp: 34, height: 104, speed: 92,
    windupMs: 620, strikeMs: 140, returnMs: 280, recoverMs: 1200, color: 0x9a8f8a },
  // 벼랑 매: 떠올라 돌을 떨어뜨린다. 떨어진 돌은 잠시 길을 막는다.
  'cliff-hawk': { name: '벼랑 매', hp: 88, damage: 12, xp: 32, height: 96, speed: 165,
    windupMs: 480, strikeMs: 130, returnMs: 240, recoverMs: 1100, color: 0xb98a58 },
  // 14장 해받이 마을 (combat/shutterWatch.ts). 벽타기: 고원 벽에 붙어 산다. 어둠에 익은 눈이 불빛을 보면 달려들어 두 번 할퀸다.
  'wall-climber': { name: '벽타기', hp: 72, damage: 13, xp: 34, height: 104, speed: 172,
    windupMs: 440, strikeMs: 100, returnMs: 220, recoverMs: 1050, color: 0x8d86a8 },
  // 4장 메인 1의 정예 서리갈기 곰 (combat/frostMane.ts): 내려찍기·수레 돌진을 한 번에 하나씩 쓰고, 그 사이는 앞발로 할퀸다.
  // 무겁고 느리다(정예: 맞아도 휘청이지 않는다, 전용 원화). 브람과 나란히 상대하는 짧은 싸움이라 보스보다 몸이 가볍다.
  'frost-mane': { name: '서리갈기 곰', hp: 640, damage: 17, defense: 1.2, xp: 120, height: 215, speed: 125, rank: 'elite', stagger: 10,
    windupMs: 720, strikeMs: 130, returnMs: 300, recoverMs: 1000, color: 0xcfe3ef },
  // 3장 메인 3 연못골 (docs/story-chapter3.md "3장의 일반 몬스터"). 물풀 덩굴이(하급)는 몸을 던져 철퍼덕 덮치고(짧은 돌진),
  // 떨어진 자리에 작은 물웅덩이(WATER_PUDDLE)가 남는다.
  'pondweed-creeper': { name: '물풀 덩굴이', hp: 78, damage: 11, xp: 22, height: 95, speed: 120,
    windupMs: 560, strikeMs: 240, returnMs: 260, recoverMs: 1300, color: 0x5f9a6a },
  // 수로지기(중급, 정예 아님): 물대포(길게 모았다 곧게 쏜다, 막기로 반사)와 몸 굴리기 돌진을 번갈아 쓴다(CHANNEL_KEEPER).
  'channel-keeper': { name: '수로지기', hp: 254, damage: 16, defense: 1.15, xp: 70, height: 165, speed: 90,
    windupMs: 900, strikeMs: 240, returnMs: 300, recoverMs: 1300, color: 0x4f8fa8 },
  // 3장 보스 시들지 않는 정원지기(아우레아 중급 네임드, combat/undyingGardener.ts). 중간 보스로 나와 제 기술을 쓴다.
  'undying-gardener': { name: '시들지 않는 정원지기', hp: hpAtLevel(8000, GARDENER_LEVEL), damage: 18.75, defense: 1.2, xp: 160, height: 290, speed: 0, rank: 'elite', stagger: 15,
    windupMs: 760, strikeMs: 150, returnMs: 300, recoverMs: 1100, color: 0x8fc7c4 },
  // 5장 메인 2 샘의 근원의 중간 보스 거듭 피어나는 수련 어미(아우레아 일반 상급, combat/lotusMother.ts). 주 원소 생명을 얕게 다루며 짧게 말을 읊조린다.
  // 꽃이 열린 동안에만 칼이 든다. 뿌리를 내려 걷지 않는다.
  'lotus-mother': { name: '거듭 피어나는 수련 어미', hp: hpAtLevel(11000, LOTUS_LEVEL), damage: 18.75, defense: 1.2, xp: 190, height: 290, speed: 0, rank: 'elite', stagger: 15,
    windupMs: 760, strikeMs: 150, returnMs: 300, recoverMs: 1100, color: 0xf0d6e4 },
  // 수련 어미가 둘레에 맺는 봉오리: 움직이지도 치지도 않는다. 모두 베면 꽃이 열린다(encounters/LotusMother.ts).
  'lotus-bud': { name: '수련 봉오리', hp: 8, damage: 0, xp: 0, height: 78, speed: 0,
    windupMs: 0, strikeMs: 0, returnMs: 0, recoverMs: 0, color: 0xf3c9dc },
  // 4장 오해의 결투의 브람 (combat/bramDuel.ts). 자세를 잡고 다가오는 칼잡이라 보통 공격의 시간은 쓰지 않는다. 맞아도 휘청이지 않는다(정예).
  // 체력 20%에서 싸움이 끝나므로 쓰러지지 않는다(경험치 없음).
  'bram-duelist': { name: '늙은 용병', hp: hpAtLevel(8200, 20), damage: 16.1, defense: 1.2, xp: 0, height: 158, speed: 210, rank: 'elite', stagger: 16,
    windupMs: 620, strikeMs: 110, returnMs: 190, recoverMs: 260, color: 0x8c7a62 },
  // 6장 친선 대련의 루안 (combat/ruanDuel.ts). 자리를 지키며 정면의 칼을 흘려 낸다(경험치 없음).
  'ruan-duelist': { name: '루안', hp: hpAtLevel(8000, 22), damage: 13, defense: 1.1, xp: 0, height: 156, speed: 120, rank: 'elite', stagger: 15,
    windupMs: 640, strikeMs: 140, returnMs: 220, recoverMs: 700, color: 0x3f4a78 },
  // 8장 보스 잠든 성역의 석주 파수꾼 (combat/pillarWarden.ts): 보통 공격 없이 제 기술만 쓴다. 닫힌 돌 몸은 칼을 덜 받는다.
  // 체력이 바닥나면 무릎을 꿇으므로 쓰러지지 않는다(경험치 없음).
  'pillar-warden': { name: '잠든 성역의 석주 파수꾼', hp: hpAtLevel(12000, 26), damage: 18.75, defense: 1.2, xp: 0, height: 320, speed: 90, rank: 'elite', stagger: 18,
    windupMs: 950, strikeMs: 220, returnMs: 300, recoverMs: 900, color: 0x9aa7a0 },
  // 10장 보스 잿불 뿔짐승 카르가스 (드라칸 계열 상급, combat/kargas.ts): 보통 공격 없이 제 기술만 쓴다. 전용 자세와 뿔의 불을 사용한다.
  'kargas': { name: '잿불 뿔짐승 카르가스', hp: hpAtLevel(14000, 28), damage: 18.75, defense: 1.2, xp: 210, height: 270, speed: 135, rank: 'elite', stagger: 18,
    windupMs: 760, strikeMs: 150, returnMs: 300, recoverMs: 1000, color: 0x8a3a2a },
  // 13장 메인 3의 보스 돌을 껴입는 자(바르덴 계열 상급, combat/stoneClad.ts). 돌이 있는 쪽은 칼이 덜 든다.
  'stone-clad': { name: '돌을 껴입는 자', hp: hpAtLevel(13000, 31), damage: 18.75, defense: 1.2, xp: 230, height: 265, speed: 98, rank: 'elite', stagger: 20,
    windupMs: 760, strikeMs: 150, returnMs: 300, recoverMs: 1100, color: 0xa9bccb },
  // 15장 메인 3의 보스 벽을 내려온 자(자이레스 계열 상급, combat/wallDescender.ts). 벽에 붙어 있는 동안에는 칼이 닿지 않는다.
  'wall-descender': { name: '벽을 내려온 자', hp: hpAtLevel(15000, 33), damage: 18.75, defense: 1.2, xp: 250, height: 235, speed: 120, rank: 'elite', stagger: 20,
    windupMs: 760, strikeMs: 150, returnMs: 300, recoverMs: 1100, color: 0x7d6a80 },
  // 길드 보스 흉내 내는 자 (길드 5등급의 토벌, combat/stepMimic.ts): 시온의 동작을 외워 되돌려 친다. 보통 공격은 없다(경험치 없음).
  'step-mimic': { name: '흉내 내는 자', hp: hpAtLevel(13000, 33), damage: 18.75, defense: 1.2, xp: 0, height: 190, speed: 150, rank: 'elite', stagger: 20,
    windupMs: 760, strikeMs: 150, returnMs: 300, recoverMs: 1000, color: 0xb8a6e0 },
  // 4장 메인 3 하겔의 시험 (combat/hagelTrial.ts): 쓰러뜨릴 수 없는 거인 사령관. 체력은 깎이지 않고 사건(encounters/HagelTrial.ts)이
  // 자리와 방패 기술 자세를 정한다.
  'hagel': { name: '방패의 거인', hp: 9999, damage: 30, defense: 9, xp: 0, height: 300, speed: 95, rank: 'elite', stagger: 99,
    windupMs: 900, strikeMs: 200, returnMs: 300, recoverMs: 1200, color: 0x9fc4dc },
  // 1장 보스. 레벨 7에서 체력 3000·공격력 41·방어 1.2·노란 게이지 15 (combat/bossPattern.ts의 고속 연쇄 돌진·부식 패턴을 쓴다)
  'corrosion-executioner': { name: '부식의 집행자', hp: hpAtLevel(3000, RAID_LEVELS.executioner), damage: 21.6, defense: 1.2, xp: 80, height: 150, speed: 155, rank: 'elite', stagger: STAGGER.bossMax,
    // 돌진 빠르기를 20% 줄였다(strikeMs 175 → 219: 같은 거리를 1/0.8배 시간에 달린다).
    windupMs: 760, strikeMs: 219, returnMs: 160, recoverMs: 750, color: 0x5e5468 },
} as const;

/**
 * 정예(각 등급의 강화 개체 — 노란 태세 게이지·슈퍼아머 보유): 습격의 집행자(중급 정예)와 늪의 잠복 마물(하급 정예). 보스도 정예로 친다(Enemy.elite).
 * 정예와 보스의 돌진은 정밀 패링을 당해도 멈추지 않고 원래 가려던 자리까지 지나간 뒤 경직한다.
 */
export function isEliteKind(kind: MonsterKind | undefined): boolean {
  return kind !== undefined && (MONSTERS[kind] as { rank?: 'elite' }).rank === 'elite';
}

/** 정예·보스의 노란색 게이지 최대치 (일반 몬스터는 undefined) */
export function staggerMaxOf(kind: MonsterKind | undefined, boss = false): number | undefined {
  if (!boss && !isEliteKind(kind)) return undefined;
  const custom = kind !== undefined ? (MONSTERS[kind] as { stagger?: number }).stagger : undefined;
  return custom ?? (boss ? STAGGER.bossMax : STAGGER.defaultEliteMax);
}

/** 잠근 방향으로 실제 위치를 옮겨 돌진·덮치기 공격을 하는 몬스터 */
export function isCharger(kind: MonsterKind | undefined): boolean {
  return kind === 'fog-crow' || kind === 'iron-scale-lizard' || kind === 'corrosion-executioner' || kind === 'drifting-weight'
    || kind === 'pondweed-creeper';
}

/** 보통 몬스터의 돌진 거리 (보스·안개 까마귀는 따로 정한다). 없으면 260 */
const CHARGE_DISTANCE: Partial<Record<MonsterKind, number>> = { 'pondweed-creeper': 170, 'channel-keeper': 300 };
export function chargeDistanceOf(kind: MonsterKind | undefined): number {
  return (kind && CHARGE_DISTANCE[kind]) ?? 260;
}

/**
 * 수로지기: 물대포와 몸 굴리기 돌진을 번갈아 쓴다(한 번에 하나). 첫 공격은 물대포다.
 * 물대포는 물방울 버섯의 물방울보다 길게 모으고(cannonWindupScale) 크고 빠르게 곧게 날아간다. 막기·패링으로 되돌려 보낼 수 있다.
 * 몸 굴리기는 돌진처럼 잠근 방향으로 굴러 오고(chargeDistanceOf), 막기로 받아 내거나 저스트 회피로 흘린다.
 * 정예가 아니라 맞으면 움찔한다.
 */
export const CHANNEL_KEEPER = {
  cannonRange: 420,
  rollRange: 280,
  cannonWindupScale: 1.25,
  cannon: { speed: 640, lifetimeMs: 1500, radiusX: 34, radiusY: 40, damageScale: 1.2 },
} as const;

/** 이 공격(번갈아 쓰는 것 가운데 지금 고른 것)이 굴러 오는 돌진인지 */
export function keeperRolls(attackIndex: number): boolean {
  return attackIndex % 2 === 1;
}

/**
 * 물풀 덩굴이가 떨어진 자리, 정원지기의 비 장막이 적신 땅에 고이는 얕은 물: 밟고 있는 동안 걸음이 조금 느려진다
 * (아프지 않다). lifeMs(게임 시계) 뒤 마른다. 정원지기의 기술이 끝난 뒤에도 남는다(남은 효과는 다른 기술과 겹쳐도 된다).
 */
export const WATER_PUDDLE = { lifeMs: 4000, rx: 70, ry: 34, speedScale: 0.8, max: 12 } as const;

/** (x, y)가 웅덩이(cx, cy, 크기 scale) 안인지 */
export function insidePuddle(cx: number, cy: number, x: number, y: number, scale = 1): boolean {
  const nx = (x - cx) / (WATER_PUDDLE.rx * scale), ny = (y - cy) / (WATER_PUDDLE.ry * scale);
  return nx * nx + ny * ny <= 1;
}

/**
 * 서리 딱정벌레의 얼음 껍질: 바라보는 쪽에서 frontDegrees 안으로 들어온 공격은 막힌다(피해 없음).
 * 옆과 뒤로 돌아가 베거나, 패링·저스트 회피 뒤의 반격(counter)으로 친다. 몸을 천천히 돌려서(turnMs마다 8방향 한 칸)
 * 빠르게 돌면 등을 잡을 수 있다.
 */
export const FROST_SHELL = { frontDegrees: 60, turnMs: 260 };

/** 등딱지로 정면을 막고 몸을 천천히 돌리는 몬스터: 서리 딱정벌레(2장), 바위 등딱지(4장), 낡은 결계 딱정벌레(7장) */
export function hasShell(kind: MonsterKind | undefined): boolean {
  return kind === 'frost-beetle' || kind === 'rock-shell' || kind === 'ward-beetle';
}

/** 이 몬스터가 attacker 쪽에서 온 공격을 껍질로 막는지. facing은 몬스터가 바라보는 방향(화면 좌표). */
export function shellBlocks(kind: MonsterKind | undefined, facing: { x: number; y: number }, toAttackerX: number, toAttackerY: number, counter = false): boolean {
  if (!hasShell(kind) || counter) return false;
  const a = Math.hypot(facing.x, facing.y), b = Math.hypot(toAttackerX, toAttackerY);
  if (!a || !b) return false;
  return (facing.x * toAttackerX + facing.y * toAttackerY) / (a * b) >= Math.cos(FROST_SHELL.frontDegrees * Math.PI / 180);
}

/** 몬스터 한 마리의 능력치 (레벨을 반영한 값) */
export interface MonsterStats {
  name: string; hp: number; damage: number; xp: number; height: number; speed: number;
  windupMs: number; strikeMs: number; returnMs: number; recoverMs: number; color: number;
  /** 방어: 받는 피해를 이 값으로 나눈다 (없으면 1) */
  defense?: number;
  /** 정예(각 등급의 강화 개체 — 노란 태세 게이지·슈퍼아머 보유) */
  rank?: 'elite';
  /** 정예·보스의 노란색(기절) 게이지 최대치 */
  stagger?: number;
}

/** 방어를 반영해 몬스터가 실제로 받는 피해 (최소 1) */
export function monsterDamageTaken(damage: number, defense = 1): number {
  return Math.max(1, Math.round(damage / defense));
}

export const HOUND_BREATH = { minRange: 95, range: 185, halfAngle: Math.PI / 6, windupMs: 840, cooldownMs: 5000 };

/**
 * 잿빛 반점의 사냥개에게 맞으면 몸에 잿빛 반점이 남아 durationMs(게임 시계) 동안 받는 피해가 takenScale배가 된다
 * (부식은 방어 약화, docs/story.md G). 다시 맞으면 시간만 새로 잰다(겹치지 않는다).
 */
/** 잿빛 반점: 사냥개에게 맞으면 durationMs 동안 받는 피해 × takenScale(방어 약화), 이동 속도 × speedScale(기력 저하·둔화). */
export const CORROSION_MARK = { durationMs: 4000, takenScale: 1.25, speedScale: 0.8 };

/** 잿빛 나방의 부식성 가루에 닿으면 잠깐 느려진다 (게임 시계 ms, 이동 속도 배율). */
export const ASH_SLOW = { durationMs: 2000, speedScale: 0.55 };

export const WATER_SHOT = { speed: 560, lifetimeMs: 1800, radiusX: 24, radiusY: 30 };
/** damageScale: 몬스터 공격력에 곱하는 배율 (보스의 부식 산탄 등). 없으면 1. melee: 근접 스텝 공격 여부 */
export interface EnemyHit { fromX: number; fromY: number; toX: number; toY: number; radiusX: number; radiusY: number; dx: number; dy: number; damageScale?: number; melee?: boolean; cone?: { range: number; halfAngle: number };
  /** 맞았을 때 밀려나는 세기의 배율 (없으면 1) */
  push?: number;
  /** 진홍 안광 강공격: 일반 정밀 패링·막기로는 막지 못하고 차지 패링(또는 회피)으로만 파훼한다 */
  chargeOnly?: boolean;
  /** 멀리 떠 있는 소환물·불씨에 대한 근접 패링: 차지 패링 시 본체 원격 반격 피해 및 동일 적 연쇄 차단을 건너뛴다 */
  remoteParry?: boolean;
  /** 반사되어도 불바위와 구분해야 하는 산개 불똥 */
  projectileArt?: 'kargas-ember' }
/** 적 공격을 막았을 때의 성질: 근접 맞부딪침(경직·넉백), 부채꼴 가루(패링은 되지만 멀리 있는 적은 밀지 않음), 투사체(반사). */
export type HitParryKind = 'melee' | 'cone' | 'projectile';
export function hitParryKind(hit?: EnemyHit): HitParryKind {
  if (!hit || hit.melee) return 'melee';
  return hit.cone ? 'cone' : 'projectile';
}
/** Swept ellipse: prevents fast projectiles and charges tunnelling between game steps. */
export function enemyHitReaches(hit: EnemyHit, x: number, y: number): boolean {
  if (hit.cone) {
    const dx = x - hit.fromX, dy = y - hit.fromY;
    const distance = Math.hypot(dx, dy);
    return distance <= hit.cone.range && dx * hit.dx + dy * hit.dy >= distance * Math.cos(hit.cone.halfAngle);
  }
  const ax = (x - hit.fromX) / hit.radiusX, ay = (y - hit.fromY) / hit.radiusY;
  const dx = (hit.toX - hit.fromX) / hit.radiusX, dy = (hit.toY - hit.fromY) / hit.radiusY;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, (ax * dx + ay * dy) / length)) : 0;
  return (ax - dx * t) ** 2 + (ay - dy * t) ** 2 <= 1;
}
