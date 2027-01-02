import { WARD } from '../combat/wardVisitor.ts';
import { withParticle } from '../core/particle.ts';
import { HAGEL } from '../combat/hagelTrial.ts';
import { HOLDOUT } from '../combat/holdout.ts';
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
/** 처음 맞붙는 특별한 싸움 앞에서 한 번 띄우는 안내 창 */
export type FightGuideId = 'mist-holdout' | 'hagel-trial' | 'ward-visitor' | 'shield-line' | 'two-gaps' | 'pio-spar' | 'ceiling-hold' | 'stone-clad' | 'shutter-watch' | 'roof-swarm' | 'wall-descender' | 'rolling-slope';
export type GuideId = LessonId | RangeHintId | FightGuideId;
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
        '저스트 회피 뒤 1.5초 안에 휘두른 첫 공격은 반격 일섬이 되어 최소 5.4배(흡수 단수에 따라 더 강해짐) 피해를 줍니다. 회피 대기 시간도 30% 줄어듭니다.',
        '너무 일찍 피하면 그냥 회피입니다. 적이 몸을 뒤로 당기며 하얗게 번쩍이는 순간을 노리세요.',
      ],
      [
        '싸우는 중에는 한 번 피하면 다시 피하기까지 3초가 걸립니다. 버튼 둘레의 원과 숫자가 남은 시간입니다.',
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
        '적이 황금빛 안광을 내며 내려치는 순간에 맞춰 누르세요. 일반 막기는 미리 눌러 두어도 길어지지 않습니다.',
        '바라보는 쪽에서 오는 공격만 막습니다. 옆이나 등 뒤에서 오는 공격은 막지 못합니다. 막을 수 있는 방향은 이 창을 닫으면 땅 위에 그려 보여 드립니다.',
      ],
      [
        '정밀 패링: 누른 뒤 처음 0.17초 안에 막으면 피해가 없고, 공명 구슬이 1/3 차고, 회피 대기 시간이 1초 줄어듭니다.',
        '정밀 패링 때마다 적의 힘을 칼에 최대 7단까지 흡수해 공격이 강해집니다. 맞거나 불완전하게 막기 전까지 남습니다.',
        '불완전 막기: 0.17~0.3초 사이에 막으면 회복 가능한 내상만 입고(죽지 않음) 뒤로 밀리며, 흡수한 힘이 흩어집니다.',
      ],
      [
        '일섬·발도 버튼(막기 위, 키보드 U·R): 2단 이상 모았거나 적이 기절했을 때 모아 둔 힘을 한 방에 해방합니다.',
        '2~6단은 전방을 꿰뚫는 관통 일섬, 7단 최대치는 번개로 경로를 가르는 뇌광 발도가 나갑니다(사용 후 0단 초기화).',
        '태세가 무너져 기절한 적에게는 0단부터 풀 위력(100%)이 들어가고, 평소 자유 해방은 75% 위력으로 나갑니다.',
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
        '병은 치유소에서 치료받거나, 집·여관·모닥불 쉼터에서 쉴 때마다 가득 찹니다.',
        '싸움 뒤 물약이 모자라면 가까운 쉼터나 치유소에 들러 채우고 다시 나서세요.',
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
        '막기 버튼(키보드 L)을 0.3초쯤 누르고 있으면 칼에 힘이 모입니다. 다 모이면 금빛으로 반짝입니다.',
        '그때 버튼을 떼면, 뗀 순간부터 잠깐 동안 바라보는 쪽에서 오는 강한 공격까지 받아 내고 충격파로 되받아칩니다.',
        '보스의 강공격이나 연타도 끊고 밀쳐 내며, 칼에 흡수한 힘이 한 번에 3단 차고 공명 구슬 하나가 찹니다.',
      ],
      [
        '정밀 패링처럼 바라보는 쪽에서 오는 공격만 받아 냅니다. 붉은 X자 안광의 강공격은 차지 패링으로 파훼할 수 있습니다.',
        '보라색 마름모 안광이 뜨는 회피 전용 공격(바닥 범위·눕혀 베기 등)은 막을 수 없으니 회피로 피하세요.',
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
      '진한 띠: 1·2타가 닿는 곳 · 옅은 둥근 범위: 3타(마무리 베기)가 닿는 곳',
      '조이스틱을 민 방향(손을 떼면 가까운 적 쪽)으로 휘두르고, 범위 안에 발이 들어온 적만 맞습니다.',
      '여덟 방향을 차례로 보여 드립니다. 3타는 옆과 바로 뒤의 적까지 벱니다.',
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

/** 특별한 싸움의 안내 창: 싸움이 시작되기 직전에 한 번 띄운다 (본 것은 GUIDE_SAVE_KEY에 함께 적는다). */
export interface FightGuide {
  id: FightGuideId;
  /** 창 머리의 띠 글 */
  badge: string;
  title: string;
  pages: string[][];
}

const seconds = (ms: number) => `${Math.round(ms / 100) / 10}초`;

export const FIGHT_GUIDES: Readonly<Record<FightGuideId, FightGuide>> = {
  // 2장 퀘스트 14 「안개를 잣는 자」의 종 버티기 (combat/holdout.ts의 규칙과 숫자를 그대로 쓴다)
  'mist-holdout': {
    id: 'mist-holdout', badge: '보스 안내 · 종 버티기', title: '안개를 잣는 자',
    pages: [
      [
        '안개를 잣는 자는 쓰러뜨릴 수 없습니다. 화면 위 막대가 끝까지 찰 때까지 종을 거는 사람들을 지키세요.',
        '1단계 종 나르기: 에반과 모르간을 노린 돌풍이 모이면 땅에 금빛 바람줄기가 그려집니다. 그 줄기 안에 서 있으면 시온이 대신 막습니다. 구르는 중에는 막지 못합니다.',
        '본체를 베면 흩어져 자리를 옮기고, 쓰려던 기술이 끊깁니다.',
      ],
      [
        `2단계 종 들어 올리기: 에반 발밑에 타원이 그려지면 곧 안개 실에 묶입니다. 묶인 동안은 일이 멈추고, ${seconds(HOLDOUT.holdLimitMs)}를 넘기면 실패합니다.`,
        '묶인 에반에게 달려가 머리 위 매듭을 칼로 베세요. 실을 잣는 동안 본체를 베면 미리 끊을 수 있습니다.',
        `들보로 가는 돌풍은 ${HOLDOUT.morganGrip}번 맞으면 실패합니다(막대 아래 들보 n/${HOLDOUT.morganGrip}). 이것도 금빛 바람줄기 안에 서서 막으세요.`,
      ],
      [
        `3단계 마지막 매듭: 분신 셋이 한꺼번에 옵니다. 매듭 기둥으로 간 분신을 ${seconds(HOLDOUT.untieMs)} 안에 베지 못하면 곧바로 실패하니 가장 먼저 베세요.`,
        `고치로 간 분신을 놓치면 고치 n/${HOLDOUT.cocoonStrength}이 줄고, 0이 되면 실패합니다. 조안의 고치는 에반이 지켜 가장 오래 버팁니다.`,
        '시온을 노리는 기술: 발밑 타원은 1초 안에 벗어나고, 붉은 바람줄기는 옆으로 비키고, 안개 고리는 고리의 틈 쪽으로 구르세요. 시온이 쓰러진 것이 아닌 실패는 잔광 없이 처음부터 다시 합니다.',
      ],
    ],
  },
  // 4장 메인 3 「서리 수레」 하겔의 시험 (combat/hagelTrial.ts의 규칙과 숫자를 그대로 쓴다)
  'hagel-trial': {
    id: 'hagel-trial', badge: '보스 안내 · 수레 지키기', title: HAGEL.name,
    pages: [
      [
        `${withParticle(HAGEL.name, '은/는')} 쓰러뜨릴 수 없습니다. 화면 위 막대가 끝까지 찰 때까지 서리 수레를 지키세요.`,
        '서리 창: 푸른 궤적선과 황금 안광 뒤 얼음 창을 쏩니다(중·후반에는 2~3연사). 줄 위에서 패링(L)으로 쳐내지 못하면 수레까지 뚫고 들어갑니다.',
        '성벽 세우기: 방패를 땅에 박으면 정면은 막힙니다. 옆·뒤를 베어 무너뜨리지 않으면 마지막에 전방 서리 파동이 터집니다(패링·회피 가능).',
      ],
      [
        '솟는 땅: 보라색 마름모 안광 뒤 시온과 수레 사이에 벽이 솟습니다. 곧바로 서리 창이 날아오니 벽 끝을 돌아 빠르게 수레 앞으로 복귀하세요.',
        '방패 밀치기: 붉은 X자 안광과 바닥 충전선 뒤 돌진합니다. 차지 패링으로 정면에서 받아쳐 멈추거나, 수레 방향을 비켜 옆으로 피하세요.',
        `수레가 ${HAGEL.cartHitsToFail}번 맞으면 잔광 없이 처음부터 다시 시작합니다. 진행 막대가 다 차면 수레 앞 노란 원 안에 서서 마지막 일격을 막아내세요.`,
      ],
    ],
  },
  // 11장 메인 1 (combat/wardVisitor.ts)
  'ward-visitor': {
    id: 'ward-visitor', badge: '싸움 안내 · 깨우지 않기', title: '리네아를 깨우지 말 것',
    pages: [[
      '낯선 이는 때리지 않습니다. 꽃잎 벽을 세워 밀어낼 뿐입니다. 벽마다 비어 있는 줄로 지나 침상 곁까지 가세요. 세 번 다가가면 끝납니다.',
      '칼로 벽을 베면 앞의 한 줄이 뚫립니다. 구석 자리의 코 고는 소리가 칼 소리를 묻어 줍니다.',
      `코 고는 소리가 멎은 동안에는 칼도 구르기도 멈추세요. 침상 바로 곁에서도 휘두르지 마세요. 리네아가 ${WARD.stirsToWake}번 뒤척이면 처음부터 다시 합니다.`,
    ]],
  },
  // 11장 메인 2 (combat/shieldLine.ts)
  'shield-line': {
    id: 'shield-line', badge: '싸움 안내 · 방패선', title: '카이렌의 구령',
    pages: [[
      '싸우는 사이 카이렌이 구령을 부르면 땅에 금빛 자리가 뜹니다. 구르미 떼가 닿기 전에 그 안에 서면 기사들이 막아 줍니다.',
      '「모여!」는 한가운데, 「벌려!」는 바깥 자리, 「버텨!」는 지금 선 자리를 떠나지 않는 것입니다.',
      '자리를 지키면 카이렌이 앞의 마물을 벱니다. 놓치면 혼자 떼를 맞습니다.',
    ]],
  },
  // 12장 메인 2 (combat/twoGaps.ts)
  'two-gaps': {
    id: 'two-gaps', badge: '싸움 안내 · 야영지 지키기', title: '두 군데의 틈',
    pages: [[
      '서쪽 틈의 무거운 마물은 브람이 막아 섭니다. 시온은 동쪽 틈으로 파고드는 빠른 마물을 막아 야영지 안쪽으로 못 들어가게 하세요.',
      '마물이 야영지 방어선 안쪽으로 세 마리 이상 뚫고 들어가면 실패합니다.',
      '실패하거나 쓰러져도 잔광을 남기지 않고 즉시 다시 도전할 수 있습니다.',
    ]],
  },
  // 14장 메인 2 (combat/shutterWatch.ts)
  'shutter-watch': {
    id: 'shutter-watch', badge: '싸움 안내 · 등불 지키기', title: '덧문이 열리는 동안',
    pages: [[
      '이리스가 덧문을 여닫아 「마물 · 벽 밑 · 문 닫아라」를 보냅니다. 다 보낼 때까지 등불을 지키세요.',
      '덧문이 열리면 벽타기가 눈을 뜨고 등불로 달려듭니다. 길을 막고 받아 내세요.',
      '덧문이 닫히면 벽타기는 앞을 못 보고 더듬습니다. 이때 몰아칩니다.',
    ], [
      '벽타기가 등불에 붙어 긁으면 등불이 붉게 떨립니다. 잠시 안에 쓰러뜨리거나 밀어내세요.',
      '못 막으면 등불이 흔들려, 보내던 낱말을 처음부터 다시 보냅니다.',
      '네 번 흔들리거나 쓰러지면 보내던 낱말부터 다시 합니다. 이미 보낸 낱말은 그대로입니다.',
    ]],
  },
  // 15장 메인 1 (combat/roofSwarm.ts)
  'roof-swarm': {
    id: 'roof-swarm', badge: '싸움 안내 · 카이렌과 함께', title: '지붕 위의 떼',
    pages: [[
      '벽타기는 칼이 닿으면 지붕으로 튀어 오릅니다. 그냥 베어서는 잡을 수 없습니다.',
      '카이렌이 땅의 한 자리를 짚고 셋을 셉니다. 벽타기는 시온을 쫓아오니, 그 자리로 몰고 가세요.',
      '셈이 끝날 때 그 자리에 있던 놈들은 무게에 눌려 묶입니다. 그때 베면 됩니다. 따로 부를 필요는 없습니다.',
    ]],
  },
  // 15장 메인 3 (combat/wallDescender.ts)
  'wall-descender': {
    id: 'wall-descender', badge: '싸움 안내 · 벽을 내려온 자', title: '벽에 붙은 놈을 떨어뜨려라',
    pages: [[
      '놈은 절벽에 붙어 있을 때 칼이 닿지 않습니다. 떨어뜨리는 길은 셋입니다.',
      '긁어 뿌리는 돌(금빛)을 받아쳐 두 번 맞히기, 벽을 박찬 돌진(붉은 X자 안광)을 차지 패링으로 세우기.',
      '내리꽂는 순간(보라색 마름모 안광)에 아슬아슬하게 굴러 피하기. 놈이 땅에 처박혀 가장 큰 틈이 납니다.',
    ], [
      '놈이 떨어지면 카이렌이 저절로 눌러 틈을 늘려 줍니다. 여섯 번뿐이지만, 다 써도 틈은 짧게 납니다.',
      '놈이 절벽 위로 달아나면 요른과 이리스가 신호대에 불을 켭니다. 불빛 밑으로 떨어지니 비켜섰다가 치세요.',
    ]],
  },
  // 16장 메인 3 (combat/rollingSlope.ts)
  'rolling-slope': {
    id: 'rolling-slope', badge: '싸움 안내 · 이리스와 함께', title: '구르는 비탈',
    pages: [[
      '잿돌 구르미의 등은 칼을 튕깁니다. 어딘가에 부딪혀 뒤집히면 무른 배가 드러나고, 그때 베면 됩니다.',
      '벼랑 매가 떨군 돌은 잠시 길에 남습니다. 돌을 사이에 두고 서면 구르미가 돌에 부딪힙니다.',
      '금 간 바위 뿌리 둘을 파쇄 일격으로 치면 바위 턱이 솟습니다. 골짜기의 벽에 부딪히게 하거나, 구르는 순간 정밀하게 받아쳐도 뒤집힙니다.',
    ]],
  },
  // 12장 서브 2 (combat/pioSpar.ts)
  'pio-spar': {
    id: 'pio-spar', badge: '싸움 안내 · 목검 겨루기', title: '피오와의 겨루기',
    pages: [[
      '어린 피오에게 진짜 칼을 휘두르면 안 됩니다. 피오가 기합을 넣고 목검을 휘두를 때 막기(L)나 패링으로 세 차례 받아 내세요.',
      '칼을 휘두르면 그 차례를, 세 번 놓치면 처음부터 다시 겨룹니다. 잃는 것은 없습니다.',
    ]],
  },
  // 13장 메인 3 (combat/ceilingHold.ts)
  'ceiling-hold': {
    id: 'ceiling-hold', badge: '구출 안내 · 옛 갱도', title: '천장이 버티는 동안',
    pages: [[
      '카이렌이 백을 셀 동안 천장이 버팁니다. 갱도를 막은 더미 셋을 차례로 열어 갇힌 석공들에게 닿으세요.',
      '더미마다 드러난 돌 가운데 결이 끝에서 끝까지 이어진 것이 받침돌입니다. 그 앞에서 기술 「파쇄 일격」을 쓰세요.',
      '결이 끊긴 돌을 치면 셈이 훌쩍 넘어갑니다. 마물을 다 쓰러뜨릴 필요는 없습니다.',
    ], [
      '백을 넘기거나 쓰러지면 마지막으로 더미를 연 때로 되돌아갑니다. 잃는 것은 없습니다.',
    ]],
  },
  // 13장 메인 3 (combat/stoneClad.ts)
  'stone-clad': {
    id: 'stone-clad', badge: '보스 안내', title: '돌을 껴입는 자',
    pages: [[
      '땅속으로 파고들었다가 솟아서, 박자에 맞춰 잇달아 칩니다. 금빛은 막아 내고, 보라색 마름모 안광은 걸어서 비키거나 구르세요. 붉은 X자 안광 꼬리는 차지 패링이나 회피입니다.',
      '잇달아 오는 칼타를 모두 정밀 패링하면 놈이 휘청입니다. 날아오는 돌조각도 받아치면 되돌아갑니다.',
    ], [
      '앞발, 등, 꼬리에 붙인 돌은 칼과 패링에 벗겨집니다. 셋을 다 벗기면 크게 무너집니다. 그 뒤로는 맨몸이라 더 빨라집니다.',
      '큰 돌을 통째로 걸치고 돌조각을 뿜으면, 결이 빛나는 쪽으로 돌아가 「파쇄 일격」을 쓰세요. 놓쳐도 끝까지 피하면 놈이 지칩니다.',
    ]],
  },
};

/** 이번에 띄울 싸움 안내: 본 적이 없을 때만 */
export function fightGuideToShow(id: FightGuideId, seen: ReadonlySet<GuideId>): FightGuide | undefined {
  return seen.has(id) ? undefined : FIGHT_GUIDES[id];
}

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
    const ids = new Set<GuideId>([...LESSONS.map((l) => l.id), ...RANGE_HINTS.map((h) => h.id), ...Object.keys(FIGHT_GUIDES) as FightGuideId[]]);
    return new Set(Array.isArray(data) ? data.filter((id): id is GuideId => ids.has(id as GuideId)) : []);
  } catch {
    return new Set();
  }
}

export function serializeSeenLessons(seen: ReadonlySet<GuideId>): string {
  return JSON.stringify([...seen]);
}
