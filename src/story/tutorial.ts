import type { QuestId, QuestState } from './quests.ts';

/**
 * 초반 전투 가이드. 스승 루안과 마을 사람들에게 하나씩 배우는 수련 퀘스트(story/quests.ts의 tutorial)마다
 * 연습을 시작하는 순간 시스템 안내 창을 한 번 띄우고, 연습하는 동안 해당 버튼을 반짝여 알려 준다.
 *   회피(루안) → 막기·패링(루안, 들판의 슬라임) → 물약(에일라) → 공명(베르넬)
 * 차지 패링은 4장 「행렬의 뒤」에서 브람에게 배운다: 그 대화를 마친 단계(CHARGE_PARRY_STEP)에 안내 창만 띄우고 버튼은 반짝이지 않는다.
 * 첫 수련(공격)은 안내 창 없이, 칼이 닿는 범위만 땅 위에 그려 보여 준다(RANGE_HINTS).
 * 막기 수련은 안내 창을 닫은 뒤 막을 수 있는 방향을 땅 위에 그려 보여 준다.
 * 안내 창과 범위 보기는 화면을 새로 눌러야만 넘어간다. 본 안내는 기기에 따로 적어 두어(GUIDE_SAVE_KEY) 다시 띄우지 않는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/tutorial.test.mjs가 직접 불러 검사한다.
 */

export type LessonId = 'dodge' | 'parry' | 'potion' | 'resonance' | 'charge-parry';
/** 땅 위에 그려 보여 주는 범위 안내 */
export type RangeHintId = 'attack-range' | 'parry-range';
export type GuideId = LessonId | RangeHintId;
/** 반짝여 알려 줄 버튼 */
export type GuideButton = 'attack' | 'dodge' | 'block' | 'item' | 'resonance';

export interface Lesson {
  id: LessonId;
  /** 이 수련 퀘스트의 이 단계가 진행 중일 때가 연습 시간이다. */
  quest: QuestId;
  step: number;
  /** 가르쳐 준 사람 (창 머리에 보인다) */
  teacher: string;
  title: string;
  /** 시스템 안내: 쪽마다 몇 줄씩. 화면을 누르면 다음 쪽으로 넘어간다. */
  pages: string[][];
  button: GuideButton;
  /** false면 이 단계 동안 버튼을 반짝이지 않는다 (이야기 중에 배우고 따로 연습 단계가 없는 기술) */
  pulse?: false;
}

export const LESSONS: readonly Lesson[] = [
  {
    id: 'dodge', quest: 'ruan-dodge', step: 0, teacher: '루안', title: '회피', button: 'dodge',
    pages: [
      [
        '회피 버튼(오른쪽 아래 모서리, 키보드 Shift·K)을 누르면 조이스틱을 민 방향으로 몸을 날립니다.',
        '조이스틱에서 손을 떼고 있으면 지금 바라보는 쪽으로 몸을 날립니다.',
        '몸을 날리는 동안과 착지한 직후 잠깐은 어떤 공격에도 맞지 않습니다. 벽이나 바위는 뚫지 못합니다.',
      ],
      [
        '저스트 회피: 적의 공격이 막 닿으려는 순간(0.2초 안)에 피하면 화면이 잠깐 느려지고, 그 적은 잠시 기절합니다.',
        '저스트 회피 뒤 1.5초 안에 휘두른 첫 공격은 반격 일섬이 되어 3배 피해를 줍니다. 회피 대기 시간도 30% 줄어듭니다.',
        '너무 일찍 피하면 그냥 회피입니다. 적이 몸을 뒤로 당기며 하얗게 번쩍이는 순간을 노리세요.',
      ],
      [
        '싸우는 중에는 한 번 피하면 다시 피하기까지 10초가 걸립니다. 버튼 둘레의 원과 숫자가 남은 시간입니다.',
        '싸움이 없는 마을 안에서는 1초 만에 다시 피할 수 있습니다. 민첩을 올리면 대기 시간이 줄어듭니다.',
        '연습: 세 번 피해 보세요.',
      ],
    ],
  },
  {
    id: 'parry', quest: 'ruan-parry', step: 0, teacher: '루안', title: '막기 · 패링', button: 'block',
    pages: [
      [
        '막기 버튼(공격 버튼 왼쪽 아래, 키보드 L)을 누르면 그 순간부터 0.3초 동안만 막습니다.',
        '일반 막기는 누르고 있어도 길어지지 않으니, 미리 눌러 두지 말고 적이 칼을 내려치는 순간에 맞춰 누르세요.',
        '바라보는 쪽에서 오는 공격만 막습니다. 옆이나 등 뒤에서 오는 공격은 막지 못합니다. 막을 수 있는 방향은 이 창을 닫으면 땅 위에 그려 보여 드립니다.',
      ],
      [
        '정밀 패링: 누른 뒤 처음 0.17초 안에 막으면 피해가 없고, 공명 구슬이 1/3 차고, 회피 대기 시간이 0.5초 줄어듭니다.',
        '정밀 패링 때마다 적의 힘을 칼에 흡수해 다음 공격이 강해집니다. 흡수한 힘은 맞거나 불완전하게 막기 전까지 남습니다.',
        '불완전 막기: 0.17~0.3초 사이에 막으면 피해 일부를 받고 뒤로 밀리며, 흡수해 둔 힘이 흩어집니다.',
      ],
      [
        '허공을 막으면 0.45초 동안 다시 막을 수 없고, 연달아 헛막으면 정밀 패링 시간이 점점 짧아집니다. 잠깐 쉬면 돌아옵니다.',
        '원거리 공격(물줄기·화살 등)을 정밀 패링하면 온 방향으로 되돌려 보냅니다. 연습: 들판의 슬라임 공격을 두 번 패링하세요.',
      ],
    ],
  },
  {
    id: 'potion', quest: 'eila-potion', step: 1, teacher: '에일라', title: '물약', button: 'item',
    pages: [
      [
        '물약 버튼(막기 버튼 왼쪽, 키보드 Q)을 누르면 물약 병에서 한 모금 마셔 체력을 50 채웁니다.',
        '버튼의 숫자(물약 2/2)는 남은 횟수와 최대 횟수입니다. 한 모금 마신 뒤 1.2초 동안은 다시 마실 수 없습니다.',
        '체력이 가득하면 마셔지지 않습니다. 싸우는 중에도 바로 마실 수 있으니 적의 공격이 끝난 틈에 마시세요.',
      ],
      [
        '병은 치유소 침대에서 치료받거나 에일라에게 치료를 부탁하면 가득 찹니다.',
        '여관이나 집 침대에서 쉬면 체력은 차지만 병은 채워지지 않습니다.',
        '이야기를 따라가며 도움을 주면 병이 커지거나 한 모금의 회복량이 늘어납니다. 연습: 지금 한 모금 마셔 보세요.',
      ],
    ],
  },
  {
    id: 'resonance', quest: 'vernel-resonance', step: 1, teacher: '베르넬', title: '공명', button: 'resonance',
    pages: [
      [
        '정밀 패링에 성공할 때마다 체력 막대 오른쪽 구슬이 1/3씩 찹니다.',
        '구슬 다섯 개가 모두 차면 공명 버튼(물약 버튼 위, 키보드 F)을 쓸 수 있습니다. 구슬을 모두 써서 10초 동안 공명합니다.',
        '공명하는 동안 공격력과 이동 속도가 1.2배가 되고, 받는 피해는 0.8배로 줄어듭니다. 버튼 둘레의 원이 남은 시간입니다.',
      ],
      [
        '채운 구슬은 맵을 옮기거나 쉬어도 그대로 남습니다.',
        '이번 한 번은 연습할 수 있게 구슬을 가득 채워 두었습니다. 지금 공명을 써 보세요.',
      ],
    ],
  },
  {
    // 4장 「행렬의 뒤」 아침, 무너진 길 앞에서 브람에게 배운다 (story/chapterFour.ts의 CHARGE_PARRY_STEP, chargeParryLearned).
    id: 'charge-parry', quest: 'refugee-column', step: 12, teacher: '브람', title: '차지 패링', button: 'block', pulse: false,
    pages: [
      [
        '막기 버튼(키보드 L)을 0.4초쯤 누르고 있으면 칼에 힘이 모입니다. 다 모이면 금빛으로 반짝입니다.',
        '그때 버튼을 떼면, 뗀 순간부터 잠깐 동안 바라보는 쪽에서 오는 강한 공격까지 받아 내고 충격파로 되받아칩니다.',
        '보스의 강공격이나 연타도 끊고 밀쳐 내며, 칼에 흡수한 힘이 단번에 가득 차고 공명 구슬 하나가 찹니다.',
      ],
      [
        '정밀 패링처럼 바라보는 쪽에서 오는 공격만 받아 냅니다. 다 모이기 전에 떼면 헛막기가 됩니다.',
        '장막·물기둥·내려찍기처럼 바닥에 깔리는 범위 공격은 받아 낼 수 없습니다. 회피로 피하세요.',
      ],
    ],
  },
];

export interface RangeHint {
  id: RangeHintId;
  /** 이 수련 퀘스트의 이 단계가 진행 중일 때 보여 준다. */
  quest: QuestId;
  step: number;
  /** 이 안내 창을 먼저 본 뒤에 보여 준다 */
  after?: LessonId;
  /** 땅 위에 그릴 모양: 공격 범위 띠 또는 막기 부채꼴 */
  shape: 'attack' | 'parry';
  title: string;
  lines: string[];
}

export const RANGE_HINTS: readonly RangeHint[] = [
  {
    id: 'attack-range', quest: 'ruan-training', step: 0, shape: 'attack', title: '칼이 닿는 범위',
    lines: [
      '진한 띠: 1·2타가 닿는 곳 · 옅은 띠: 3타(마무리)가 닿는 곳',
      '조이스틱을 민 방향(손을 떼면 가까운 적 쪽)으로 휘두르고, 그 방향의 띠 안에 발이 들어온 적만 맞습니다.',
      '여덟 방향을 차례로 보여 드립니다. 위와 옆으로는 조금 더 멀리 닿습니다.',
    ],
  },
  {
    id: 'parry-range', quest: 'ruan-parry', step: 0, after: 'parry', shape: 'parry', title: '막을 수 있는 방향',
    lines: [
      '밝은 부채꼴 쪽에서 오는 공격만 막습니다. 멀리서 날아오는 공격도 이 방향이면 막습니다.',
      '붉은 쪽(옆과 등 뒤)에서 오는 공격은 막지 못합니다. 막기 전에 적 쪽으로 몸을 돌리세요.',
    ],
  },
];

/** 연습하는 동안 땅 위에 옅게 그려 둘 범위 */
export function practiceRange(state: QuestState): RangeHint['shape'] | undefined {
  return RANGE_HINTS.find((h) => isPracticing(state, h.quest, h.step))?.shape;
}

export const GUIDE_SAVE_KEY = 'untitled-rpg.guide';

/** 지금 연습 중인 수련 (그 퀘스트의 그 단계가 진행 중일 때) */
export function activeLesson(state: QuestState): Lesson | undefined {
  return LESSONS.find((l) => isPracticing(state, l.quest, l.step));
}

function isPracticing(state: QuestState, quest: QuestId, step: number): boolean {
  return state[quest]?.status === 'active' && (state[quest]!.step ?? 0) === step;
}

/** 이번에 안내 창을 띄울 수련: 연습 중이고 아직 안내를 본 적이 없을 때 */
export function lessonToShow(state: QuestState, seen: ReadonlySet<GuideId>): Lesson | undefined {
  const lesson = activeLesson(state);
  return lesson && !seen.has(lesson.id) ? lesson : undefined;
}

/** 이번에 보여 줄 범위 안내: 연습 중이고, 먼저 볼 안내 창은 봤고, 아직 본 적이 없을 때 */
export function rangeHintToShow(state: QuestState, seen: ReadonlySet<GuideId>): RangeHint | undefined {
  return RANGE_HINTS.find((h) => isPracticing(state, h.quest, h.step) && !seen.has(h.id) && (!h.after || seen.has(h.after)));
}

/** 본 안내 목록을 읽는다. 깨졌거나 모르는 값은 버린다. */
export function parseSeenLessons(raw: string | null): Set<GuideId> {
  if (!raw) return new Set();
  try {
    const data: unknown = JSON.parse(raw);
    // 예전의 공격 안내 창('attack')처럼 이제 없는 값은 버린다.
    const ids = new Set<GuideId>([...LESSONS.map((l) => l.id), ...RANGE_HINTS.map((h) => h.id)]);
    return new Set(Array.isArray(data) ? data.filter((id): id is GuideId => ids.has(id as GuideId)) : []);
  } catch {
    return new Set();
  }
}

export function serializeSeenLessons(seen: ReadonlySet<GuideId>): string {
  return JSON.stringify([...seen]);
}
