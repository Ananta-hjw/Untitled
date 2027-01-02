// 보스 이름 카드와 결정타 연출 (할로우 나이트의 보스 칭호, 세키로의 인살 같은 마무리).
// 보스마다 등장 때와 쓰러뜨렸을 때 띄울 칭호를 정한다. 카드가 어떻게 나타나고 사라지는지도
// 여기서 시간으로만 정하고, 그리는 일은 ui/BossHud.ts가 한다. Phaser 없이 tools/boss-titles.test.mjs로 확인한다.
// 칭호에는 이오르하·균열·공허·태초 같은 말을 쓰지 않는다(docs/story.md의 정체 공개 순서).
import type { MidBossId } from './midBoss.ts';

export const BOSS_RANK_LABELS = { low: '하급', mid: '중급', high: '상급', supreme: '최상급', commander: '사령관' } as const;
export type BossRank = keyof typeof BOSS_RANK_LABELS;

export interface BossTitle {
  readonly rank?: BossRank;
  readonly distinction?: 'elite' | 'named';
  /** 경고 띠와 이름 카드에 띄우는 칭호 */
  readonly epithet: string;
}

type BossTitleId = MidBossId | 'corrosion-executioner';

/** 보스별 칭호와 마무리 (중간 보스는 그 싸움의 이름, 습격 보스는 몬스터 종류로 찾는다) */
export const BOSS_TITLES: Readonly<Record<BossTitleId, BossTitle>> = {
  // 1장: 습격 무리의 선두. 축제 밤의 등불을 끄며 북쪽 길까지 밀고 들어왔다.
  'corrosion-executioner': {
    epithet: '등불을 끄러 온 습격의 선두', rank: 'mid', distinction: 'elite',
  },
  // 3장: 아무것도 시들지 않게 마을을 물과 덩굴로 붙잡아 둔 중급 네임드.
  'undying-gardener': {
    epithet: '연못골을 잠재운 물', rank: 'mid', distinction: 'named',
  },
  // 5장: 샘의 근원에 뿌리를 내리고 봉오리를 끝없이 피워 내는 일반 상급 권속(주 원소 생명을 얕게 다루며 짧게 말을 읊조린다).
  'lotus-mother': {
    epithet: '지지 않는 꽃의 어미', rank: 'high',
  },
  // 4장: 오해의 결투. 쓰러뜨리지 않고 바닥(20%)에서 끝나므로 등장 카드만 쓴다.
  'bram-duel': { epithet: '행렬을 지키는 늙은 칼' },
  // 6장: 제자와의 친선 대련. 브람처럼 바닥에서 끝나므로 등장 카드만 쓴다.
  'ruan-duel': { epithet: '제자를 기다린 첫 스승' },
  // 8장: 오르웬이 빚은 유적 수호체. 권속이 아니라 등급이 없고, 부수지 않고 무릎을 꿇으므로 등장 카드만 쓴다.
  'pillar-warden': { epithet: '천 년 동안 비키지 않은 돌' },
  // 10장: 볼가르가 부리는 드라칸 계열의 상급 권속(네임드가 아니다). 도망치는 수레만 쫓아 태운다.
  'kargas': { epithet: '등을 보인 것부터 태우는 불', rank: 'high' },
  // 13장: 옆구리의 상처를 가리려고 산의 돌을 뜯어 입는 바르덴 계열의 상급 권속(네임드가 아니다). 짧게 말한다.
  'stone-clad': { epithet: '산을 뜯어 입은 상처', rank: 'high' },
  // 15장: 늦은 명령서가 묶어 둔 사흘씩을 벽 위에서 먹고 자란 자이레스 계열의 상급 권속(네임드가 아니다). 짧게 말한다.
  'wall-descender': { epithet: '늦게 온 사흘이 키운 것', rank: 'high' },
  // 길드 5등급의 토벌: 남의 발소리만 외워 온 안개의 상급 권속(네임드가 아니다). 짧게 말한다.
  'step-mimic': { epithet: '제 걸음이 없는 메아리', rank: 'high' },
};

/** 쓰러뜨리지 않는 버티기 싸움의 칭호. 경고 띠에는 할 일을 그대로 두고, 싸움이 시작될 때 이름 카드로만 띄운다.
 * 보스가 죽지 않으므로 격파 카드는 없고, bossTitle()로는 찾지 않는다. */
export type HoldoutTitleId = 'mist-holdout' | 'hagel-trial';

export const HOLDOUT_TITLES: Readonly<Record<HoldoutTitleId, BossTitle>> = {
  // 2장: 그리운 사람의 목소리와 모습으로 사람들을 홀려 고치에 감아 둔 안개섬의 상급 권속.
  'mist-holdout': { epithet: '그리움을 실로 잣는 안개', rank: 'high', distinction: 'named' },
  // 4장: 성벽 같은 방패를 진 거인 사령관. 눈보라 한가운데서 흔들림 없이 길을 막아선다.
  'hagel-trial': { epithet: '눈보라를 거느린 무너지지 않는 성벽', rank: 'commander' },
};

/** 보스 칭호를 찾는다: 중간 보스면 그 싸움의 이름으로, 아니면 몬스터 종류로. 없으면 undefined */
export function bossTitle(key: string | undefined, midBoss?: MidBossId): BossTitle | undefined {
  const id = midBoss ?? key;
  if (id === undefined) return undefined;
  return Object.hasOwn(BOSS_TITLES, id) ? BOSS_TITLES[id as BossTitleId] : undefined;
}

/** 권속 등급과 개체 구분을 등장 카드 한 줄에 함께 보여 준다. */
export function bossRankLabel(title: BossTitle): string {
  const rank = title.rank && BOSS_RANK_LABELS[title.rank];
  const distinction = title.distinction === 'elite' ? '정예' : title.distinction === 'named' ? '네임드' : '';
  return [rank, distinction].filter(Boolean).join(' · ');
}

/** 칭호가 없는 보스의 경고 띠 아랫줄 (예전부터 쓰던 말) */
export const DEFAULT_BOSS_EPITHET = '습격 무리의 우두머리';

/** 게임 시계(ms) 기준의 카드 시간. 슬로 모션 중에는 그만큼 길게 보인다. */
export const BOSS_CARD = {
  /** 등장 이름 카드가 떠 있는 시간 */
  titleMs: 2800,
  fadeInMs: 280,
  fadeOutMs: 600,
} as const;

/** 보스를 쓰러뜨렸을 때의 마무리: 느린 화면, 위아래 띠, 「격파」와 이름, 칭호 */
export const BOSS_FINALE = {
  ms: 3600,
  slideMs: 260,
  barRatio: 0.11,
  fadeInMs: 360,
  fadeOutMs: 700,
  /** 실제 시간(ms) 동안 게임 시계를 늦춘다 (TimeFeel.slowOut) */
  slowScale: 0.22,
  slowMs: 1100,
} as const;

/** 나타나고(fadeIn) 머물다 사라지는(fadeOut) 투명도 0~1. 시간 밖이면 0 */
export function cardAlpha(elapsed: number, total: number, fadeInMs: number, fadeOutMs: number): number {
  if (elapsed < 0 || elapsed >= total) return 0;
  const fadeIn = fadeInMs > 0 ? elapsed / fadeInMs : 1;
  const fadeOut = fadeOutMs > 0 ? (total - elapsed) / fadeOutMs : 1;
  return Math.max(0, Math.min(1, fadeIn, fadeOut));
}

/** 위아래 띠가 들어와 있는 정도 0~1 (부드럽게 밀려 들어오고 나간다) */
export function letterboxAmount(elapsed: number, total: number, slideMs: number): number {
  const t = cardAlpha(elapsed, total, slideMs, slideMs);
  return t * t * (3 - 2 * t);
}
