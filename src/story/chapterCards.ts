// 장 시작 카드와 장 끝 정리 화면: 새 장에 들어서면 검은 화면에 장 번호·제목·해설 두 줄이 뜨고,
// 장의 마지막 퀘스트를 마치면 레터박스 화면에 닫는 해설과 이 장에서 있었던 일이 한 줄씩 올라온다.
// 어느 카드를 언제 보일지, 무엇을 적을지는 여기서만 정한다. 장면(scenes/ChapterCardStage.ts)은 받은 글을 그리기만 한다.
// 정리 줄은 이미 저장된 값(퀘스트, 렌의 외상값, 브람과의 결투, 모닥불 대답)만 읽는다.
// Phaser 없이 tools/chapter-cards.test.mjs로 확인한다. 글에는 이오르하·균열·공허·태초와 아직 드러나지 않은 이름을 쓰지 않는다.
import type { QuestId, QuestState } from './quests.ts';

export const CHAPTER_CARD_SAVE_KEY = 'untitled-rpg.chapter-cards';

export type ChapterNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;
export type ChapterCardId = `start-${ChapterNumber}` | `end-${ChapterNumber}`;

/** 장 끝 정리의 한 줄 */
export interface RecapRow {
  readonly label: string;
  readonly value: string;
}

/** 화면에 그릴 카드 하나 */
export interface ChapterCardView {
  readonly id: ChapterCardId;
  readonly kind: 'start' | 'end';
  /** 작은 윗줄: 「제2장」, 「제2장 끝」, 부의 마지막 장이면 「제1부 끝」 */
  readonly heading: string;
  readonly title: string;
  /** 시작 카드는 해설 두 줄, 끝 카드는 닫는 해설 한 줄 */
  readonly lines: readonly string[];
  /** 끝 카드의 정리 줄 */
  readonly recap: readonly RecapRow[];
}

/** 정리 줄이 읽는 저장값 */
export interface ChapterRecapContext {
  readonly quests: QuestState;
  readonly renDebt?: 'paid' | 'owed';
  /** 브람과의 결투에서 이겨 용병단 표식을 받았는지 */
  readonly bramCrest: boolean;
  /** 모닥불에서 조안에게 한 대답(campfireTalks의 joan-why) */
  readonly joanAnswer?: string;
}

interface ChapterDef {
  readonly n: ChapterNumber;
  readonly title: string;
  readonly opening: readonly [string, string];
  readonly endTitle: string;
  readonly closing: string;
  /** 이 퀘스트를 마치면 장이 끝난다. 장의 마지막 메인이 아직 없으면 비워 두고, 끝 카드는 뜨지 않는다 */
  readonly endsWith?: QuestId;
  readonly recap: (ctx: ChapterRecapContext) => RecapRow[];
  /**
   * 이 장이 부(部)의 마지막 장이면, 끝 카드가 「제n부 끝」과 부 이름을 띄우고 정리 줄도 부 전체를 돌아본다.
   * 1부는 5장으로 끝난다(`docs/story-part2.md` 장 전환 연출).
   */
  readonly partEnd?: { readonly n: number; readonly title: string };
  /**
   * 앞 장이 끝난 곳과 이 장이 열리는 곳이 다르면, 시작 카드는 이 퀘스트가 이 단계에 이른 뒤에 뜬다.
   * 6장은 하얀 샘 성읍 서문을 떠나 동쪽 개울가 언덕에 선 뒤에 연다(`docs/story-part2.md` 제6장 장의 시작).
   */
  readonly startsAt?: { readonly quest: QuestId; readonly step: number };
}

const done = (state: QuestState, id: QuestId): boolean => state[id]?.status === 'done';
const opened = (state: QuestState, chapter: ChapterDef): boolean => {
  if (!chapter.startsAt) return true;
  const progress = state[chapter.startsAt.quest];
  return !!progress && (progress.status === 'done' || (progress.step ?? 0) >= chapter.startsAt.step);
};
const row = (label: string, value: string): RecapRow => ({ label, value });

export const CHAPTERS: readonly ChapterDef[] = [
  {
    n: 1, title: '로웬의 하루',
    opening: ['내일은 수확제다. 마을의 등불이 하나씩 걸린다.', '그 등불이 모두 켜지는 밤을, 시온은 아직 모른다.'],
    endTitle: '꺼져 가는 등불', closing: '축제는 끝내 열리지 못했다. 그래도 로웬은 다시 아침을 맞는다.',
    endsWith: 'first-sword',
    recap: () => [
      row('지켜 낸 곳', '로웬 마을'),
      row('쓰러뜨린 적', '부식의 집행자'),
      row('얻은 것', '도란의 검'),
    ],
  },
  {
    n: 2, title: '물안개 나루의 종소리',
    opening: ['처음으로 고개를 넘는다. 등 뒤로 로웬이 작아진다.', '강 건너 나루에서는, 밤마다 울리지 않아야 할 종이 운다.'],
    endTitle: '다시 뜨는 배', closing: '종은 제자리에서 다시 울렸고, 나루에는 배가 뜬다.',
    endsWith: 'rising-boat',
    recap: ctx => [
      row('돌아온 사람', '안개섬 고치 속의 여섯 사람'),
      row('따돌린 것', '늪의 진흙 아가리'),
      row('버텨 낸 싸움', '안개를 잣는 자'),
      row('함께하는 사람', '조안'),
      ...(done(ctx.quests, 'kite-again') ? [row('나루의 하늘', '핀의 연이 다시 떴다')] : []),
    ],
  },
  {
    n: 3, title: '흰 꽃이 지나간 길',
    opening: ['강은 끝나고 길은 남쪽으로 이어진다.', '누군가 걸어간 자리마다, 하얀 꽃 표식이 남아 있다.'],
    endTitle: '흰 꽃이 지나간 길', closing: '소문은 하나의 이름이 되었다. 길은 교단의 땅을 가리킨다.',
    endsWith: 'undying-garden',
    recap: ctx => [
      row('다시 흐르게 한 곳', '연못골의 세 물길'),
      row('쓰러뜨린 적', '시들지 않는 정원지기'),
      row('헤어진 사람', '조안 · 나루로 돌아갔다'),
      ...(ctx.joanAnswer === 'linea' ? [row('모닥불에서 한 대답', '리네아를 살릴 방법을 찾으려고')]
        : ctx.joanAnswer === 'sia' ? [row('모닥불에서 한 대답', '동생을 찾으려고')] : []),
      ...(ctx.renDebt === 'paid' ? [row('렌의 지도값', '마저 치렀다')]
        : ctx.renDebt === 'owed' ? [row('렌의 지도값', '외상으로 남겼다')] : []),
    ],
  },
  {
    n: 4, title: '하얀 샘으로 가는 길',
    opening: ['갈림길을 넘자 바람이 차가워진다.', '남쪽에서 올라오는 긴 행렬이, 같은 눈길을 걷고 있었다.'],
    endTitle: '하얀 샘으로 가는 길', closing: '행렬은 북동쪽으로 떠났다. 시온은 하얀 샘 쪽으로 발을 돌린다.',
    endsWith: 'frost-cart',
    recap: ctx => [
      row('지켜 낸 사람', '피난민 행렬'),
      row('겨룬 사람', ctx.bramCrest ? '브람 · 이겨서 용병단 표식을 받았다' : '브람 · 끝내 이기지 못했다'),
      row('쓰러뜨린 적', '서리갈기 곰'),
      row('견뎌 낸 시험', '하겔 · 서리 수레를 지켜 냈다'),
      row('배운 것', '차지 패링'),
    ],
  },
  {
    n: 5, title: '하얀 샘',
    opening: ['갈림길에서 다시 혼자가 된다. 남동쪽 길가에 흰 꽃이 핀다.', '그 길의 끝에서, 흰 옷의 치유사가 쉬지 않고 손을 얹는다.'],
    endTitle: '하얀 샘의 약속', closing: '흰 꽃이 기다린다. 이제 집으로 돌아갈 차례다.',
    endsWith: 'white-spring-promise',
    partEnd: { n: 1, title: '흰 꽃의 길' },
    // 1부 끝 카드라 5장만이 아니라 1~5장의 길을 돌아본다.
    recap: () => [
      row('지나온 길', '로웬에서 하얀 샘까지'),
      row('함께 걸은 사람', '조안 · 카야 · 브람 · 흰 옷의 치유사'),
      row('쓰러뜨린 적', '부식의 집행자부터 수련 어미까지'),
      row('받은 것', '순례 수레 통행 증표'),
      row('남은 약속', '리네아 몫의 자리'),
    ],
  },
  {
    // 2부의 첫 장. 메인 4 「불 켜진 밤」으로 닫는다.
    n: 6, title: '돌아온 로웬',
    opening: ['흰 꽃의 길을 거슬러, 다시 고향 언덕에 선다.', '기다리던 얼굴들, 그리고 기다리지 못한 시간.'],
    endTitle: '불 켜진 밤', closing: '이번에는 마을이 스스로 밤을 지켜 냈다.',
    startsAt: { quest: 'return-square', step: 1 },
    endsWith: 'lit-night',
    recap: () => [
      row('돌아온 곳', '로웬'),
      row('다시 만난 사람', '어머니 · 리네아 · 로웬 사람들'),
      row('손끝을 스친 것', '이름 모를 옅은 빛'),
      row('상자 속에서 찾은 것', '시아의 등불과 쪽지'),
      row('다시 켠 것', '북쪽 길의 횃불 셋'),
      row('남은 약속', '셋이서 띄울 등불, 하얀 샘까지의 길'),
    ],
  },
  {
    n: 7, title: '북쪽 유적의 문',
    opening: ['산이 삼킨 돌문 앞에 두 사람이 선다.', '글자를 아는 사람은 없다. 그림만이 천 년을 건너왔다.'],
    endTitle: '안쪽의 소리', closing: '돌문이 열렸다. 어둠 속에서 누군가 아직 깨어 있다.',
    endsWith: 'inner-sound',
    recap: ctx => [
      row('함께 걸은 사람', '베르넬'),
      row('찾아낸 것', '세 개의 석판'),
      row('비어 있던 자리', '우물 앞 아이의 얼굴'),
      row('새로 적기 시작한 것', '마물 수첩'),
      ...(done(ctx.quests, 'new-forging') ? [row('손에 낀 것', '유적의 철반지')] : []),
    ],
  },
  {
    n: 8, title: '천 년을 지킨 자',
    opening: ['오래 닫혀 있던 문이 열렸다.', '안에서는 아직도 누가 지키고 있었다.'],
    endTitle: '등불 하나', closing: '비워 두지 않은 자리에, 등불이 하나 늘었다.',
    endsWith: 'one-lantern',
    recap: ctx => [
      row('비켜 준 것', '잠든 성역의 석주 파수꾼'),
      row('눈을 뜬 사람', '오르웬'),
      row('채운 자리', '마지막 줄의 등불 한 칸'),
      row('아직 열지 못한 것', '손잡이 없는 문'),
      ...(done(ctx.quests, 'second-forging') ? [row('다시 벼린 것', '도란의 검 · 두 번째 벼림')] : []),
    ],
  },
  {
    n: 9, title: '하얀 수레',
    opening: ['이번 길은 쫓아가는 길이 아니라, 데려가는 길이다.', '보고 싶은 것 셋을 적은 종이가 앞장선다.'],
    endTitle: '붉은 협곡', closing: '하얀 샘까지 하루. 그 앞에서 협곡이 울었다.',
    endsWith: 'pilgrim-lower-road',
    recap: ctx => [
      row('함께 떠난 사람', '리네아'),
      row('목록에 그은 줄', '고개의 바람 · 강 위의 종소리 · 하얀 수레'),
      row('다시 만난 얼굴', '도르 · 에반 · 조안 · 모르간'),
      row('맨 아래에 적힌 것', '넷, 다음에는 셋이서'),
      ...(done(ctx.quests, 'changed-bellringer') ? [row('트인 물길', '모르간의 뒷길')] : []),
      row('협곡 너머의 것', '구부러진 뿔 그림자'),
    ],
  },
  {
    // 2부의 마지막 장. 메인 2 「하얀 병실」을 마치면 2부 전체를 돌아보는 끝 카드가 뜬다.
    n: 10, title: '불타는 협곡',
    opening: ['수레는 하나, 길도 하나. 그 길이 타고 있다.', '도망치는 것부터 쫓아오는 불 앞에서, 한 사람이 멈춰 선다.'],
    endTitle: '하얀 병실', closing: '맞은편 벽에 등불이 걸렸다. 돌아올 때까지, 누군가 그 불을 본다.',
    endsWith: 'white-ward',
    partEnd: { n: 2, title: '귀환과 흰 수레' },
    recap: () => [
      row('돌아온 곳', '로웬'),
      row('만난 사람', '천 년을 지킨 기사, 오르웬'),
      row('지켜 낸 사람', '리네아'),
      row('맞선 적', '석주 파수꾼 · 잿불 뿔짐승'),
      row('다음 길', '바위 고원 · 그라벤'),
    ],
  },
  {
    n: 11, title: '법이 새겨진 도시',
    opening: ['맞은편 벽의 등불을 두고, 다시 길을 나선다.', '발자국은 벽 앞에서 끊기고, 벽에는 끝까지 읽은 사람이 없는 글이 있다.'],
    endTitle: '새겨진 문', closing: '한 장을 다 채웠다. 창밖에는 아직 들어오지 못한 불빛들이 있다.',
    endsWith: 'carved-gate',
    recap: ({ quests }) => [
      row('칼을 뽑은 상대', '천사 루미에라 · 한 대도 못 맞힘'),
      row('만난 사람', '이리스 · 카이렌'),
      row('찾은 것', '벽 앞에서 끊긴 발자국'),
      row('들어온 까닭', '제9조의 손님'),
      row('전한 편지', quests['grandma-reply']?.status === 'done' ? '리네아에게 한 장 · 할머니의 답장 한 장' : '리네아에게 한 장'),
    ],
  },
  {
    n: 12, title: '벽 안쪽의 하루',
    opening: ['다친 기사가 제 발로 걸었다. 이제 다른 증표가 필요하다.', '종탑 거리의 낮과, 종이 열 번 울린 뒤의 밤. 그리고 성벽 밖의 불빛.'],
    endTitle: '늦게 온 명령서', closing: '행선지는 바위 협곡이다. 성벽 밖의 사람들도, 종탑 위의 약속도 남긴 채 길을 나선다.',
    endsWith: 'ten-bells',
    recap: ({ quests }) => [
      row('받은 증표', '제7조의 손님 · 명령에 묶이지 않는 길'),
      row('다시 만난 사람', '브람 · 오르사 · 피오 · 한나 · 토마'),
      row('지켜 낸 자리', '성벽 밖 야영지의 두 군데 틈'),
      row('남긴 이야기', quests['ninth-sock']?.status === 'done' ? '아홉 번째 양말 · 쪽문 아래의 그림자' : '쪽문 아래의 그림자'),
      row('다음 길', '바위 협곡 토벌'),
    ],
  },
  {
    n: 13, title: '받침돌 하나',
    opening: ['사흘 늦은 명령서 뒤에, 사흘 묵은 종이 한 장이 붙어 있었다.', '돌 더미 너머에서 누군가 두드린다. 여기 있다고.'],
    endTitle: '백하나', closing: '아무도 백하나를 세지 않았다. 성문에는 벽에 기대 잠든 손님이 있다.',
    endsWith: 'stone-wearer',
    recap: ({ quests, renDebt }) => [
      row('구해 낸 사람', '갇힌 석공 다섯'),
      row('배운 것', '파쇄 일격 · 피오가 지은 이름'),
      row('쓰러뜨린 상대', '돌을 껴입는 자'),
      row('알게 된 것', '카이렌은 백을 셀 만큼만 쓴다'),
      ...(quests['stone-tower']?.status === 'done' ? [row('쌓은 것', '돌 일곱 개')] : []),
      row('기다리는 손님', renDebt === 'paid' ? '반값까지 받아 간 사람' : '외상값을 받으러 온 사람'),
    ],
  },
  {
    n: 14, title: '반만 읽은 편지',
    opening: ['성문에는 이름이 셋인 손님이 기대어 있다. 오래된 서신을 반쯤은 읽을 수 있다고 한다.', '읽어 주는 값은 편지 한 통. "바쁘면 안 와도 된다"고 적힌.'],
    endTitle: '켜지지 않는 불', closing: '종은 열 번 울렸다. 벽 그늘의 마을은 아직 어둡다.',
    endsWith: 'half-read-letter',
    recap: ({ quests }) => [
      row('읽은 것', '"그 아이를 이곳으로 데려오라" · 이름은 비어 있다'),
      row('배운 것', '불빛 말 · 이름은 깊게 눌러 쓴다'),
      row('지켜 낸 것', '해받이 마을의 등불'),
      row('적어 둔 약속', '이리스, 시온, 시아. 해받이 마을. 국 먹으러'),
      ...(quests['sealed-parcel']?.status === 'done' ? [row('열지 않은 것', '봉한 꾸러미')] : []),
      ...(quests['ladle-and-half']?.status === 'done' ? [row('알게 된 것', '국자로 하나 반')] : []),
    ],
  },
  {
    // 3부의 마지막 장. 메인 3 「사흘과 반나절」을 마치면 3부 전체를 돌아보는 끝 카드가 뜬다.
    n: 15, title: '반나절',
    opening: ['그날은 기사가 반나절 뒤에 왔다. 줄을 맞춰서.', '오늘은 명령서보다 먼저 성문을 나선다.'],
    endTitle: '사흘과 반나절', closing: '벽 그늘에 다시 불이 켜졌다. 짧게, 길게, 짧게. 별일 없다.',
    endsWith: 'three-days',
    partEnd: { n: 3, title: '바위 고원과 칙령도시' },
    recap: () => [
      row('들어선 곳', '벽에 법을 새긴 도시, 그라벤'),
      row('같은 조가 된 사람', '이리스 · 카이렌'),
      row('구해 낸 사람', '갇힌 석공 다섯 · 해받이 마을 스물셋'),
      row('쓰러뜨린 적', '돌을 껴입는 자 · 벽을 내려온 자'),
      row('읽은 것', '반만 읽힌 편지 · 이름 없는 지침'),
      row('새로 적은 줄', '불이 꺼진 마을에는 먼저 간다'),
    ],
  },
  {
    n: 16, title: '참새 세 마리',
    opening: ['하얀 샘에서 편지가 왔다. 날씨와 참새 이야기뿐이다.', '이상 없다고 적힌 종이 석 장을, 창가에서 겹쳐 본다.'],
    endTitle: '막힘', closing: '지도에 적힌 두 글자 뒤에 계단이 있었다. 이번에는 묻기로 한다.',
    endsWith: 'blocked-gully',
    recap: () => [
      row('겹쳐 읽은 말', '시아가 왔었다'),
      row('밤마다 벽을 본 사람', '요른'),
      row('열린 곳', '벽 밑의 돌 더미, 마른 물골'),
      row('찾은 것', '작은 신발 자국 하나'),
      row('아직 못 간 곳', '끊긴 계단 너머'),
    ],
  },
];

export const CHAPTER_CARD_IDS: readonly ChapterCardId[] = CHAPTERS.flatMap(c => [`start-${c.n}`, `end-${c.n}`] as const);

const chapterOf = (id: ChapterCardId): ChapterDef => CHAPTERS[Number(id.slice(id.indexOf('-') + 1)) - 1];

/**
 * 지금 보일 수 있는 카드(아직 안 본 것은 거르지 않는다), 이야기 순서대로.
 * 1장 시작은 오프닝을 보았거나 퀘스트가 하나라도 있을 때, 다음 장의 시작은 앞 장이 끝났을 때다.
 * `openingSeen`은 1장 시작을 가를 때만 부른다(저장소 읽기를 줄인다).
 */
export function reachedChapterCards(quests: QuestState, openingSeen: () => boolean): ChapterCardId[] {
  const cards: ChapterCardId[] = [];
  if (Object.keys(quests).length > 0 || openingSeen()) cards.push('start-1');
  else return cards;
  for (const chapter of CHAPTERS) {
    if (!chapter.endsWith || !done(quests, chapter.endsWith)) break;
    cards.push(`end-${chapter.n}`);
    const next = CHAPTERS[chapter.n];
    if (next && !opened(quests, next)) break;
    if (next) cards.push(`start-${next.n}`);
  }
  return cards;
}

/** 아직 보지 않은 카드, 이야기 순서대로 */
export function dueChapterCards(quests: QuestState, seen: ReadonlySet<ChapterCardId>, openingSeen: () => boolean): ChapterCardId[] {
  return reachedChapterCards(quests, openingSeen).filter(id => !seen.has(id));
}

/** 카드의 글. 끝 카드는 정리 줄을 저장값으로 채운다. */
export function chapterCardView(id: ChapterCardId, ctx: ChapterRecapContext): ChapterCardView {
  const chapter = chapterOf(id);
  if (id.startsWith('start-')) {
    return { id, kind: 'start', heading: `제${chapter.n}장`, title: chapter.title, lines: chapter.opening, recap: [] };
  }
  const part = chapter.partEnd;
  return {
    id, kind: 'end',
    heading: part ? `제${part.n}부 끝` : `제${chapter.n}장 끝`,
    title: part ? part.title : chapter.endTitle,
    lines: [chapter.closing], recap: chapter.recap(ctx),
  };
}

/** 일시정지 메뉴의 「지난 장」 목록: 시작 카드를 본 장 */
export function replayableChapters(seen: ReadonlySet<ChapterCardId>): Array<{ n: ChapterNumber; label: string }> {
  return CHAPTERS.filter(c => seen.has(`start-${c.n}`)).map(c => ({ n: c.n, label: `제${c.n}장 · ${c.title}` }));
}

/** 다시 볼 때 트는 카드: 그 장의 시작과, 끝을 보았으면 끝도 */
export function replayCards(n: ChapterNumber, seen: ReadonlySet<ChapterCardId>): ChapterCardId[] {
  return [`start-${n}`, ...(seen.has(`end-${n}`) ? [`end-${n}` as const] : [])];
}

/**
 * 저장된 본 카드를 읽는다. 저장이 아예 없는데 이미 진행한 저장이면(이 기능 전의 저장, 보스 연습)
 * 지나온 카드를 모두 본 것으로 친다: 지난 장의 카드가 한꺼번에 뜨지 않게. `write`면 그 값을 저장해 둔다.
 */
export function loadChapterSeen(raw: string | null, quests: QuestState, hasProgress: boolean, openingSeen: () => boolean)
  : { seen: Set<ChapterCardId>; write: boolean } {
  if (raw === null) {
    return { seen: new Set(hasProgress ? reachedChapterCards(quests, openingSeen) : []), write: true };
  }
  return { seen: parseChapterSeen(raw), write: false };
}

export function parseChapterSeen(raw: string | null): Set<ChapterCardId> {
  if (!raw) return new Set();
  try {
    const data = JSON.parse(raw) as { seen?: unknown };
    const ids = new Set<string>(CHAPTER_CARD_IDS);
    return new Set(Array.isArray(data.seen) ? data.seen.filter((id): id is ChapterCardId => typeof id === 'string' && ids.has(id)) : []);
  } catch {
    return new Set();
  }
}

export function serializeChapterSeen(seen: ReadonlySet<ChapterCardId>): string {
  return JSON.stringify({ seen: CHAPTER_CARD_IDS.filter(id => seen.has(id)) });
}
