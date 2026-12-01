import type { MapId } from '../world/maps.ts';
import type { EnemyKey, MonsterKind } from '../combat/monsterTypes.ts';
import { insideArena, type Arena } from '../combat/bossArena.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { RestPointId } from './restPoints.ts';

/**
 * 잔광(殘光)과 빈 형상: 쓰러졌을 때의 페널티 (docs/story.md "쓰러짐: 잔광과 빈 형상").
 *
 *  - 쓰러지면 그 자리에 작은 흰금빛 한 점(잔광)이 남는다. 가진 골드 전부와 공명 게이지 전부가 그 안에 담긴다.
 *    레벨·경험치·아이템은 잃지 않는다.
 *  - 잔광을 되찾기 전까지 공명 구슬은 모두 금이 가 있다: 패링해도 차지 않고 공명을 쓸 수 없다.
 *    정밀 패링으로 칼에 담는 힘(흡수)도 1단까지만 찬다.
 *  - 잔광 곁에는 시온을 쓰러뜨린 마지막 일격의 주인이 색이 빠진 검은 윤곽(빈 형상)으로 서 있다.
 *    다가가면 나타나 그 공격을 해 온다. 정밀 패링이나 저스트 회피로 받아 내면 전부 되찾고 흡수 1단을 더 얻는다.
 *    칼로 베어 없애면 되찾기만 한다.
 *  - 되찾기 전에 또 쓰러지면 앞의 잔광은 사라지고(허무에 삼켜진다) 새 잔광이 남는다.
 *  - 전투 수련(칼끝의 울림까지)을 마치기 전에는 잔광이 남지 않는다.
 *
 * 이야기 안에서는 무엇인지 설명하지 않는다: 쓰러지면 어둠 속에서 빛 한 점이 떠오르고 쉼터에서 깨어날 뿐이다.
 * 이 파일은 Phaser를 쓰지 않아 tools/afterglow.test.mjs가 직접 불러 검사한다.
 */

export const AFTERGLOW = {
  /** 금 간 동안 흡수가 찰 수 있는 최대 단수 */
  absorbCap: 1,
  /** 정밀 패링·저스트 회피로 되찾으면 더 얻는 흡수 단수 */
  bonusTier: 1,
  /** 빈 형상이 나타나는 거리 (잔광에서 주인공까지) */
  appearRadius: 440,
  /** 빈 형상이 잔광에서 이만큼 넘게 벗어나면 쫓기를 그만두고 돌아간다 */
  leash: 380,
  /** 빈 형상의 체력 배율 (그 몬스터의 같은 레벨 대비) */
  shadeHpScale: 0.7,
  /** 결계 안에서 쓰러지면 결계 밖 이 배율 위치에 남는다 */
  arenaMargin: 1.18,
} as const;

export const AFTERGLOW_SAVE_KEY = 'untitled-rpg.afterglow';

/** 빈 형상이 될 마지막 일격의 주인 */
export interface ShadeSource { key: EnemyKey; level: number; name: string }

export interface Afterglow {
  map: MapId;
  x: number;
  y: number;
  gold: number;
  /** 담긴 공명 게이지 (조각 수) */
  resonance: number;
  shade?: ShadeSource;
}

export interface AfterglowSave {
  /** 지금 남아 있는 잔광 (없으면 공명이 온전하다) */
  afterglow?: Afterglow;
  /** 지금까지 쓰러진 횟수 (깨어날 때의 혼잣말·말 거는 사람의 순서에 쓴다) */
  deaths: number;
}

export const EMPTY_AFTERGLOW_SAVE: AfterglowSave = { deaths: 0 };

/** 잔광이 남는지: 전투 수련의 마지막(칼끝의 울림)을 마친 뒤부터 */
export function afterglowApplies(state: QuestState): boolean {
  return state['vernel-resonance']?.status === 'done';
}

/** 공명이 금 가 있는지 (잔광을 아직 되찾지 않았다) */
export function resonanceCracked(save: AfterglowSave): boolean {
  return save.afterglow !== undefined;
}

/** 흡수 단수의 상한: 금 간 동안은 absorbCap까지 */
export function absorbTierCap(save: AfterglowSave, maxTier: number): number {
  return resonanceCracked(save) ? Math.min(maxTier, AFTERGLOW.absorbCap) : maxTier;
}

/**
 * 빈 형상으로 세울 몬스터: 맵·물가에 묶인 몬스터나 장면이 따로 다루는 몬스터는 비슷한 몬스터로 바꾼다.
 * 이름표는 원래 몬스터 이름을 그대로 쓴다.
 */
export function shadeKey(key: EnemyKey): EnemyKey {
  switch (key as MonsterKind) {
    case 'mist-weaver': return 'mist-phantom';
    case 'swamp-lurker': case 'river-fish-hunter': return 'reed-stalker';
    case 'stone-sentry': return 'frost-beetle';
    default: return key;
  }
}

/**
 * 쓰러졌다: 잔광을 남긴다. 앞의 잔광이 있었으면 그것은 사라진다(lost).
 * 골드와 공명은 전부 새 잔광에 담기고, 몸에는 하나도 남지 않는다.
 */
export function dropAfterglow(
  save: AfterglowSave,
  death: { map: MapId; x: number; y: number; gold: number; resonance: number; shade?: ShadeSource },
): { save: AfterglowSave; lost?: Afterglow } {
  const afterglow: Afterglow = {
    map: death.map, x: Math.round(death.x), y: Math.round(death.y),
    gold: Math.max(0, Math.floor(death.gold)), resonance: Math.max(0, Math.floor(death.resonance)),
    ...(death.shade ? { shade: { key: shadeKey(death.shade.key), level: death.shade.level, name: death.shade.name } } : {}),
  };
  return { save: { afterglow, deaths: save.deaths + 1 }, ...(save.afterglow ? { lost: save.afterglow } : {}) };
}

/** 잔광을 되찾았다: 담겼던 골드·공명을 돌려주고 금이 사라진다. */
export function recoverAfterglow(save: AfterglowSave): { save: AfterglowSave; gold: number; resonance: number } {
  const a = save.afterglow;
  return { save: { deaths: save.deaths }, gold: a?.gold ?? 0, resonance: a?.resonance ?? 0 };
}

/**
 * 결계(보스전) 안에서 쓰러지면 잔광은 결계 밖에 남는다: 결계 가운데에서 쓰러진 자리 쪽으로 고리 밖까지 나가고,
 * 그 자리에 설 수 없으면 둘레를 돌며 설 수 있는 곳을 찾는다. 결계 밖이면 그대로 둔다.
 */
export function afterglowSpot(
  at: { x: number; y: number }, arena: Arena | undefined, canStand: (x: number, y: number) => boolean,
): { x: number; y: number } {
  if (!arena || !insideArena(arena, at.x, at.y)) return { x: at.x, y: at.y };
  const base = Math.atan2((at.y - arena.y) / arena.ry, (at.x - arena.x) / arena.rx);
  for (const scale of [AFTERGLOW.arenaMargin, 1.35, 1.6]) {
    for (let i = 0; i < 24; i++) {
      const turn = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 12);
      const angle = base + turn;
      const x = arena.x + Math.cos(angle) * arena.rx * scale, y = arena.y + Math.sin(angle) * arena.ry * scale;
      if (canStand(x, y)) return { x: Math.round(x), y: Math.round(y) };
    }
  }
  return { x: at.x, y: at.y };
}

// ------------------------------------------------------------------ 저장

export function serializeAfterglow(save: AfterglowSave): string {
  return JSON.stringify({ version: 1, ...save });
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 저장된 값 읽기. 깨진 잔광은 버리고(공명이 온전해진다), 쓰러진 횟수는 따로 살린다. */
export function parseAfterglow(raw: string | null, knownMaps: readonly string[]): AfterglowSave {
  if (!raw) return EMPTY_AFTERGLOW_SAVE;
  try {
    const data = JSON.parse(raw) as { deaths?: unknown; afterglow?: Record<string, unknown> };
    const deaths = isNumber(data?.deaths) && data.deaths >= 0 ? Math.floor(data.deaths) : 0;
    const a = data?.afterglow;
    if (!a || typeof a.map !== 'string' || !knownMaps.includes(a.map) || !isNumber(a.x) || !isNumber(a.y)
      || !isNumber(a.gold) || a.gold < 0 || !isNumber(a.resonance) || a.resonance < 0) return { deaths };
    const s = a.shade as Record<string, unknown> | undefined;
    const shade = s && typeof s.key === 'string' && isNumber(s.level) && typeof s.name === 'string'
      ? { key: s.key as EnemyKey, level: Math.max(1, Math.floor(s.level)), name: s.name } : undefined;
    return {
      deaths,
      afterglow: { map: a.map as MapId, x: a.x, y: a.y, gold: Math.floor(a.gold), resonance: Math.floor(a.resonance), ...(shade ? { shade } : {}) },
    };
  } catch {
    return EMPTY_AFTERGLOW_SAVE;
  }
}

// ------------------------------------------------------------------ 깨어남

/**
 * 깨어날 때 시온의 혼잣말. 처음 쓰러졌을 때는 꼭, 그 뒤로는 세 번에 한 번 꿈을 떠올린다.
 * 무엇인지 설명하지 않는다: 넓은 어둠과 빛 한 점(이오르하의 눈물을 모른 채 꾸는 꿈, docs/story.md C).
 */
const DREAMS = [
  '(…꿈? 넓고 어두운 곳이었어. 아무것도 없는데… 빛 하나가 있었어.)',
  '(또 그 꿈… 끝이 없는 어둠 속에, 빛 하나.)',
  '(그 빛, 나를 부르는 것 같았는데. 아니면 내가 그 빛을 부른 건가.)',
  '(어둠이 날 조금 가져간 것 같아. 그런데 빛이 날 다시 여기로 밀어 올렸어.)',
];

export function dreamLine(deaths: number): string | undefined {
  if (deaths <= 0) return undefined;
  if (deaths === 1) return DREAMS[0];
  if (deaths % 3 !== 1) return undefined;
  return DREAMS[1 + Math.floor((deaths - 4) / 3) % (DREAMS.length - 1)];
}

/** 깨어난 자리의 사람이 묻는 말 (그 사람이 그 맵에 있을 때만). 시온은 기억하지 못한다. */
export interface WakeVisitor { npc: string; lines: DialogueLine[] }

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });

const VISITORS: Partial<Record<RestPointId | 'ferry-night', { npc: string; speaker: string; portrait: string; asks: string[] }>> = {
  inn: { npc: 'rosetta', speaker: '로제타', portrait: 'rosetta', asks: [
    '어머, 시온? 언제 들어왔니. 문 열리는 소리도 못 들었는데.',
    '또 너니? 방금 전까지 아무도 없었는데… 귀신이 데려다 놓은 것처럼 서 있구나.',
  ] },
  shelter: { npc: 'dor', speaker: '도르', portrait: 'dor', asks: [
    '불 옆에 쓰러져 있더군. 누가 업고 온 것도 아닌데… 발자국도 없었어.',
    '또 불가에 누워 있었네. 산짐승도 자네는 건드리지 않나 봐.',
  ] },
  'ferry-inn': { npc: 'fog-innkeeper', speaker: '여관 주인', portrait: 'fog-innkeeper', asks: [
    '손님? 문은 분명 잠가 뒀는데… 어떻게 들어왔소?',
    '또 그 자리에 앉아 있구려. 문소리는 못 들었소만.',
  ] },
  'ferry-night': { npc: 'finn', speaker: '핀', portrait: 'finn', asks: [
    '형! 언제 거기 서 있었어? 방금까지 아무도 없었는데…',
  ] },
};

const HERO_REPLIES = [
  '(…기억이 안 나. 분명 쓰러졌는데.)',
  '(누가 데려다준 걸까. 아니, 아무도 없었어.)',
];

/** 아무도 없는 자리(시온의 집, 처음 시작한 곳)에서 깨어날 때 */
const ALONE = [
  '(…여기는, 집? 분명 쓰러졌는데. 누가 데려다줬지?)',
  '(또 여기야. 아무도 날 옮겨 주지 않았는데.)',
];

/**
 * 깨어날 때의 대사: 혼잣말(꿈)과, 그 자리 사람의 물음(또는 혼자일 때의 혼잣말).
 * 사람의 물음은 처음 쓰러졌을 때와 그 뒤 두 번에 한 번만 나온다(present: 그 사람이 지금 맵에 있는지).
 */
export function wakeLines(deaths: number, point: RestPointId | 'ferry-night' | undefined, present: (npc: string) => boolean): DialogueLine[] {
  const lines: DialogueLine[] = [];
  const dream = dreamLine(deaths);
  if (dream) lines.push(hero(dream));
  if (deaths <= 0 || (deaths > 1 && deaths % 2 === 0)) return lines;
  const visitor = point ? VISITORS[point] : undefined;
  const turn = Math.floor((deaths - 1) / 2);
  if (visitor && present(visitor.npc)) {
    lines.push({ speaker: visitor.speaker, portrait: visitor.portrait as DialogueLine['portrait'], text: visitor.asks[turn % visitor.asks.length] });
    lines.push(hero(HERO_REPLIES[turn % HERO_REPLIES.length]));
  } else if (!visitor && !dream) {
    lines.push(hero(ALONE[turn % ALONE.length]));
  }
  return lines;
}
