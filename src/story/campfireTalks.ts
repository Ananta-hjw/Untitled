// 모닥불 대화: 쉬어 가기를 고르면 잠들기 전에 그 자리의 동료나 쉼터 사람과 짧은 대화를 한 번 나눈다.
// 퀘스트가 아니다. 놓쳐도 줄거리에 빠지는 것이 없고 보상도 없다. 한 번 본 대화는 다시 나오지 않는다.
// 어느 대화를 보일지(진행, 동료, 쓰러진 횟수, 렌의 외상값, 브람과의 결투)는 여기서만 정하고, 장면은 고른 대화를 틀기만 한다.
// Phaser 없이 tools/campfire-talks.test.mjs로 확인한다. 대사에는 이오르하·균열·공허·태초를 쓰지 않는다(docs/story.md 정체 공개 순서).
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { QuestId, QuestState } from './quests.ts';
import type { RestPointId } from './restPoints.ts';
import { kayaPondSpot } from './chapterThreeSides.ts';
import { columnAtStation } from './chapterFour.ts';
import { columnLeftStation } from './frostCart.ts';

export const CAMPFIRE_SAVE_KEY = 'untitled-rpg.campfire';

export type CampfireTalkId =
  | 'rosetta-pie' | 'serena-lantern-box' | 'dor-fire' | 'innkeeper-finn' | 'innkeeper-sleep-talk'
  | 'joan-why' | 'joan-lamp' | 'willow-inn-rain' | 'kaya-awake' | 'odel-dream' | 'bram-stance' | 'razen-ledger' | 'fork-alone'
  | 'white-spring-inn-lanterns' | 'white-spring-inn-homeward'
  | 'graben-barracks-lamp' | 'graben-camp-bram';

/** 본 대화와 대화 속에서 고른 대답 */
export interface CampfireSave {
  readonly seen: readonly CampfireTalkId[];
  readonly answers: Readonly<Partial<Record<CampfireTalkId, string>>>;
}

export const EMPTY_CAMPFIRE_SAVE: CampfireSave = { seen: [], answers: {} };

/** 대화를 고를 때 보는 것들. 모두 이미 저장된 값이다. */
export interface CampfireContext {
  readonly point: RestPointId;
  readonly quests: QuestState;
  /** 함께 다니는 동료 (저장된 동료만, 손님 동료는 아니다) */
  readonly companion?: string;
  /** 잔광을 남긴 횟수 */
  readonly deaths: number;
  /** 3장에서 렌에게 남긴 지도값 */
  readonly renDebt?: 'paid' | 'owed';
  /** 4장 오해의 결투(또는 재대결)에서 녹슨 용병단 표식을 받았는지 */
  readonly bramCrest: boolean;
  readonly save: CampfireSave;
}

/** 대화 속 두 갈래 선택: 첫째가 '예' 자리, 둘째가 '아니오' 자리(Esc도 둘째를 고른다) */
export interface CampfireChoice {
  readonly title: string;
  readonly text: string;
  readonly options: readonly [CampfireOption, CampfireOption];
}

export interface CampfireOption {
  readonly answer: string;
  readonly label: string;
  readonly lines: readonly CampfireLine[];
}

export interface CampfireLine extends DialogueLine {
  readonly gesture?: 'tend-fire' | 'look' | 'look-down' | 'settle' | 'stir-fire';
}

/** 틀 대사: 앞줄 → (선택 → 고른 갈래의 줄) → 뒷줄 */
export interface CampfireScript {
  readonly lines: readonly CampfireLine[];
  readonly choice?: CampfireChoice;
  readonly tail?: readonly CampfireLine[];
}

export interface CampfireTalk {
  readonly id: CampfireTalkId;
  /** 말하는 쪽: 동료가 먼저다 */
  readonly by: 'companion' | 'host';
  readonly points: readonly RestPointId[];
  readonly when: (ctx: CampfireContext) => boolean;
  readonly script: (ctx: CampfireContext) => CampfireScript;
}

// ---------------------------------------------------------------- 고르기

/** 지금 보일 대화 하나. 동료의 대화가 먼저이고, 같은 쪽이면 목록 순서다. 없으면 undefined */
export function campfireTalk(ctx: CampfireContext): CampfireTalk | undefined {
  const ready = CAMPFIRE_TALKS.filter(talk =>
    talk.points.includes(ctx.point) && !ctx.save.seen.includes(talk.id) && talk.when(ctx));
  return ready.find(talk => talk.by === 'companion') ?? ready[0];
}

/** 본 대화를 기록한다 (같은 대화는 한 번만, 고른 대답이 있으면 함께) */
export function markCampfireSeen(save: CampfireSave, id: CampfireTalkId, answer?: string): CampfireSave {
  return {
    seen: save.seen.includes(id) ? save.seen : [...save.seen, id],
    answers: answer === undefined ? save.answers : { ...save.answers, [id]: answer },
  };
}

export function parseCampfireSave(raw: string | null): CampfireSave {
  if (!raw) return EMPTY_CAMPFIRE_SAVE;
  try {
    const data = JSON.parse(raw) as { seen?: unknown; answers?: unknown };
    const ids = new Set<string>(CAMPFIRE_TALKS.map(talk => talk.id));
    const seen = Array.isArray(data.seen)
      ? [...new Set(data.seen.filter((id): id is CampfireTalkId => typeof id === 'string' && ids.has(id)))] : [];
    const answers: Partial<Record<CampfireTalkId, string>> = {};
    if (data.answers && typeof data.answers === 'object') {
      for (const [id, answer] of Object.entries(data.answers as Record<string, unknown>)) {
        if (ids.has(id) && typeof answer === 'string') answers[id as CampfireTalkId] = answer;
      }
    }
    return { seen, answers };
  } catch {
    return EMPTY_CAMPFIRE_SAVE;
  }
}

export function serializeCampfireSave(save: CampfireSave): string {
  return JSON.stringify(save);
}

// ---------------------------------------------------------------- 조건 도우미

const done = (state: QuestState, id: QuestId): boolean => state[id]?.status === 'done';
const atStep = (state: QuestState, id: QuestId, from: number): boolean => {
  const q = state[id];
  return q?.status === 'done' || (q?.status === 'active' && (q.step ?? 0) >= from);
};
const seen = (ctx: CampfireContext, id: CampfireTalkId): boolean => ctx.save.seen.includes(id);

// ---------------------------------------------------------------- 대사

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const narrate = (place: string, text: string, gesture?: CampfireLine['gesture']): CampfireLine => ({ speaker: place, text, gesture });
const rosetta = (text: string): DialogueLine => ({ speaker: '로제타', portrait: 'rosetta', text });
const serena = (text: string): DialogueLine => ({ speaker: '세레나', portrait: 'serena', text });
const dor = (text: string): DialogueLine => ({ speaker: '도르', portrait: 'dor', text });
const innkeeper = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'fog-innkeeper', text });
const joan = (text: string, gesture?: CampfireLine['gesture']): CampfireLine => ({ speaker: '조안', portrait: 'joan', text, gesture });
const kaya = (text: string): DialogueLine => ({ speaker: '카야', portrait: 'kaya', text });
const odel = (text: string): DialogueLine => ({ speaker: '오델', portrait: 'odel', text });
const bram = (text: string): DialogueLine => ({ speaker: '브람', portrait: 'bram', text });
const razen = (text: string): DialogueLine => ({ speaker: '라젠', portrait: 'razen', text });
const willowInnkeeper = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'willow-innkeeper', text });
const springInnkeeper = (text: string): DialogueLine => ({ speaker: '여관 안주인', portrait: 'white-spring-innkeeper', text });
const iris = (text: string): DialogueLine => ({ speaker: '이리스', portrait: 'iris', text });

/** 조안이 동료로 함께 다니는 동안 쉴 수 있는 자리 */
const JOAN_REST_POINTS: readonly RestPointId[] = ['ferry-inn', 'willow-inn', 'shelter', 'inn', 'home'];

export const CAMPFIRE_TALKS: readonly CampfireTalk[] = [
  // ---- 동료: 조안 (2장 끝 ~ 3장 강 끝의 약속에서 나루로 돌아갈 때까지)
  {
    id: 'joan-why', by: 'companion', points: JOAN_REST_POINTS,
    when: ctx => ctx.companion === 'joan',
    script: ctx => ({
      lines: [
        narrate('잠들기 전', ctx.point === 'shelter'
          ? '불티가 낮게 오른다. 조안이 불가에 한쪽 무릎을 세우고 앉아 있다.'
          : '등잔 불이 낮게 깜박인다. 조안이 등잔 곁에 한쪽 무릎을 세우고 앉아 있다.', 'settle'),
        ctx.point === 'ferry-inn'
          ? joan('늘 지나다니던 여관인데, 길 떠나다 다시 들르니 기분이 묘하네.')
          : ctx.point === 'willow-inn'
            ? joan('나루를 벗어나서 자 보는 건 처음이야. 강물 소리가 여긴 좀 다르네.')
            : joan('나루 밖에서 자 보는 건 처음이야. 강 소리가 안 들리니까 잠이 안 오네.'),
        joan('넌 왜 떠나왔어? 아빠한테 대충 들었는데, 네 입으로 듣고 싶어.', 'look'),
      ],
      choice: {
        title: '조안의 물음',
        text: '왜 떠나왔느냐고 조안이 묻는다.',
        options: [
          { answer: 'linea', label: '리네아를 살릴 방법을 찾으려고', lines: [
            hero('리네아가 아파. 마을 치유사도 못 고치는 병이야.'),
            joan('…그래서 강 건널 때도 계속 로웬 쪽만 돌아봤구나.', 'look-down'),
          ] },
          { answer: 'sia', label: '동생을 찾으려고', lines: [
            hero('시아가 습격 날 밤에 사라졌어. 아무도 어디로 갔는지 몰라.'),
            joan('나도 꿈속에 갇혀서 사라졌던 사람이잖아. 그러니까 찾을 수 있어.', 'look'),
            joan('다들 내가 물에 빠진 줄 알았대. 근데 봐, 멀쩡하잖아.'),
          ] },
        ],
      },
      tail: [joan('좋아. 강이 이어진 데까지는 내가 길을 아니까, 거기까진 내가 데려다줄게.', 'look')],
    }),
  },
  {
    id: 'joan-lamp', by: 'companion', points: JOAN_REST_POINTS,
    when: ctx => ctx.companion === 'joan' && seen(ctx, 'joan-why') && done(ctx.quests, 'shrine-lantern'),
    script: ctx => ({
      lines: [
        joan('섬 사당에 불 켜는 거, 원래 엄마 일이었어. 철마다 기름 단지를 들고 배를 저어 갔지.'),
        hero('그래서 그렇게 서둘렀구나.'),
        joan('꺼진 채로 두면 엄마가 정말 없는 것 같아서. 켜 두면 그냥 잠깐 자리를 비운 것 같고. …이상하지?', 'look-down'),
        hero('아니. 나도 시아가 두고 간 머리끈을 아직 품에 두고 있어. 꼭 돌려줄 거니까.'),
        ctx.save.answers['joan-why'] === 'sia'
          ? joan('동생 찾으면 꼭 데려와. 내가 강 건너편까지 태워 줄 테니까.')
          : joan('넌 소중한 사람 얘기만 나오면 목소리가 달라져. 알아?'),
      ],
    }),
  },
  // ---- 로웬 (1장 습격 뒤 ~ 2장 떠날 채비)
  {
    id: 'rosetta-pie', by: 'host', points: ['inn'],
    when: ctx => done(ctx.quests, 'village-raid') && !done(ctx.quests, 'farewell'),
    script: () => ({
      lines: [
        narrate('로웬 여관 · 밤', '난롯가에 데운 파이 냄새가 퍼진다.'),
        rosetta('잔치 상에 올리려던 고기 파이가 그대로 남았지 뭐니. 데워 줄 테니 반만이라도 먹어.'),
        hero('괜찮아요. 입맛이 없어서.'),
        rosetta('그 말, 네 어머니한테서도 똑같이 들었다.'),
        rosetta('둘 다 굶으면 리네아 곁엔 누가 서 있니. …자, 반만.'),
        hero('…반만 먹을게요.'),
        rosetta('그래, 착하다. 다 먹을 때까지 여기 앉아 있을 거야.'),
      ],
    }),
  },
  {
    id: 'serena-lantern-box', by: 'host', points: ['home'],
    when: ctx => atStep(ctx.quests, 'farewell', 2) && !done(ctx.quests, 'farewell'),
    script: () => ({
      lines: [
        narrate('시온의 집 · 밤', '문이 조심스레 열린다. 리네아 곁을 지키던 세레나가 잠깐 집에 들렀다.'),
        serena('안 자고 있었구나. 짐은 다 쌌니?'),
        hero('거의요. 어머니는 리네아 곁에 계셔야 하잖아요.'),
        serena('에일라가 잠깐 쉬고 오래. 엄마 얼굴이 리네아보다 더 창백하다나.'),
        serena('…아까 축제 등불 상자를 열어 보려다 말았어. 시아 몫 등불이 거기 들어 있을 텐데, 손이 안 가더라.'),
        hero('돌아오면 같이 열어요. 시아까지 셋이서.'),
        serena('그래. 그 약속은 엄마가 지킬게. 너는 돌아오는 약속만 지켜.'),
      ],
    }),
  },
  // ---- 2장: 고개 쉼터, 나루 여관
  {
    id: 'dor-fire', by: 'host', points: ['shelter'],
    when: ctx => done(ctx.quests, 'pass-shelter'),
    script: () => ({
      lines: [
        narrate('고개 쉼터 · 밤', '장작 타는 소리 너머로 바람이 고개를 넘는다.'),
        dor('이 불 말이야, 사십 년째 같은 자리에 피우고 있네.'),
        hero('혼자서요?'),
        dor('처음엔 둘이었지. 같이 약초 캐던 친구가 있었는데, 고개 너머로 장사를 하겠다고 떠났어.'),
        dor('돌아오는 길에 불이 꺼져 있으면 서운할까 봐, 그 뒤로 매일 피우게 됐네.'),
        hero('그분은 돌아오셨어요?'),
        narrate('고개 쉼터', '도르가 대답 대신 장작을 하나 더 넣는다.', 'tend-fire'),
        dor('…아직은. 뭐, 온다고 했으니 오겠지. 자네도 돌아오는 길에 들르게. 불은 피워 둘 테니.'),
      ],
    }),
  },
  {
    id: 'innkeeper-finn', by: 'host', points: ['ferry-inn'],
    when: ctx => done(ctx.quests, 'mist-weaver'),
    script: () => ({
      lines: [
        narrate('물안개 나루 여관 · 밤', '계단 위에서 핀의 고른 숨소리가 들린다.'),
        innkeeper('핀 녀석, 오늘은 일찍 곯아떨어졌어. 내가 홀려서 집을 나가 걸은 뒤로 한 번도 그런 적이 없었는데.'),
        hero('아버지를 지키느라 밤마다 깨어 있었대요.'),
        innkeeper('알아. 애가 나를 지키고 있었다는 걸 이제야 알았네. 부끄러운 아비지.'),
        innkeeper('내일 아침엔 내가 먼저 일어나서 그 녀석 좋아하는 생선죽을 끓일 거야.'),
        innkeeper('…손님 몫도 끓여 둘 테니, 늦잠 자도 되네.'),
      ],
    }),
  },
  {
    id: 'innkeeper-sleep-talk', by: 'host', points: ['ferry-inn'],
    when: ctx => ctx.deaths >= 3 && seen(ctx, 'innkeeper-finn'),
    script: () => ({
      lines: [
        innkeeper('손님, 지난번에 묵었을 때 잠꼬대를 하더군.'),
        hero('제가요?'),
        innkeeper('무슨 말인지는 못 알아들었어. 다만 누굴 부르는 것 같았네.'),
        innkeeper('나도 밤에 홀려서 강가까지 걸어 나가 봤으니 아는데, 그런 밤엔 혼자 견디지 않는 게 좋아.'),
        innkeeper('잠이 안 오면 아래층으로 내려오게. 불은 늘 켜 두지.'),
      ],
    }),
  },
  // ---- 3장: 버들목 여관, 연못골 모닥불
  {
    id: 'willow-inn-rain', by: 'host', points: ['willow-inn'],
    when: ctx => done(ctx.quests, 'white-flower-mark'),
    script: () => ({
      lines: [
        narrate('버들목 여관 · 밤', '창밖 버드나무 잎이 밤바람에 사각거린다.'),
        willowInnkeeper('흰 꽃의 치유사님이 다녀가신 뒤로, 여기 묵는 손님들 표정이 한결 밝아졌소.'),
        willowInnkeeper('아픈 아이를 업고 밤새 울던 어머니도, 아침엔 웃으면서 보리차를 두 잔이나 마셨지.'),
        hero('그 아이도 나았나 보네요. …다행이다.'),
        willowInnkeeper('그래도 정작 치유사님은 밥 한 그릇도 채 못 비우고 떠나셨소. 손님도 남동쪽까지 갈 거면, 몸부터 챙기시오.'),
      ],
    }),
  },
  {
    id: 'kaya-awake', by: 'host', points: ['pond-village'],
    when: ctx => done(ctx.quests, 'undying-garden') && kayaPondSpot(ctx.quests) !== null,
    script: () => ({
      lines: [
        narrate('연못골 모닥불 · 밤', '오델은 먼저 잠들고, 카야가 불가에서 화살 깃을 고르고 있다.'),
        kaya('마을 사람들이 다 웃으면서 묶여 있을 때, 나 혼자만 깨어 있었어.'),
        hero('무서웠겠다.'),
        kaya('무서운 건 괜찮았어. 그보다 다들 행복해 보여서, 깨우는 게 맞나 싶었던 게 힘들었지.'),
        kaya('…오늘 오델 할아버지가 무릎 아프다고 투덜댔어. 그 소리가 그렇게 반갑더라.'),
        hero('아픈 소리가 반가웠다고?'),
        kaya('진짜 사람 소리잖아. 됐어, 자. 불은 내가 볼게.'),
      ],
    }),
  },
  {
    id: 'odel-dream', by: 'host', points: ['pond-village'],
    when: ctx => seen(ctx, 'kaya-awake'),
    script: () => ({
      lines: [
        narrate('연못골 모닥불 · 밤', '오델이 무릎을 주무르며 불 쪽으로 몸을 기울인다.'),
        odel('덩굴에 묶여 있는 동안은 무릎이 하나도 안 쑤셨다네. 눈은 뜬 채로 따스하고 아무 걱정도 없었지.'),
        odel('풀려나고 나니 무릎은 쑤시고 머리는 하얗고… 그런데도 이쪽이 낫더군.'),
        hero('아프지 않았던 쪽이 더 좋지 않으셨어요?'),
        odel('그대로 있었으면 카야가 활을 저렇게 잘 쏘게 된 것도 못 봤을 테지. 코흘리개가 언제 저만큼 컸는지.'),
        odel('아까는 그 녀석이 나더러 잔소리가 늘었다더군. 어찌나 반갑던지. …자, 푹 자게.'),
      ],
    }),
  },
  // ---- 4장: 야영지, 재너미 주막, 하얀 샘 갈림길
  {
    id: 'bram-stance', by: 'host', points: ['refugee-camp', 'jaeneomi-tavern'],
    when: ctx => done(ctx.quests, 'refugee-column') && (
      (ctx.point === 'refugee-camp' && !columnAtStation(ctx.quests))
      || (ctx.point === 'jaeneomi-tavern' && columnAtStation(ctx.quests) && !columnLeftStation(ctx.quests))
    ),
    script: ctx => {
      const place = ctx.point === 'jaeneomi-tavern' ? '재너미 주막' : '피난민 야영지';
      return {
        lines: [
          narrate(`${place} · 밤`, ctx.point === 'jaeneomi-tavern'
            ? '행렬이 잠든 뒤, 브람이 난로 건너편에서 칼날을 닦고 있다.'
            : '행렬이 잠든 뒤, 브람이 모닥불 건너편에서 칼날을 닦고 있다.'),
          bram(done(ctx.quests, 'wooden-sword')
            ? '피오 녀석이 목검을 들고 네 자세를 흉내 내더군. 오른발이 너무 앞으로 나간다.'
            : '피오 녀석이 막대기를 들고 네 자세를 흉내 내더군. 오른발이 너무 앞으로 나간다.'),
          hero('제 자세가요, 피오 자세가요?'),
          bram('둘 다.'),
          ...(ctx.bramCrest ? [
            bram('그날 표식을 넘긴 건 진 값이다. 오래 들고 다닌 물건이니 녹이 좀 슬어도 버리진 마라.'),
            hero('무슨 표식인지 물어봐도 돼요?'),
            bram('안 돼.'),
            narrate(place, '장작이 안으로 무너지고 불티가 잠깐 높이 오른다.', 'stir-fire'),
            bram('…언젠가 알아보는 사람이 있으면, 그때 듣든가.'),
          ] : [
            bram('그날 네가 진 건 칼이 느려서가 아니다. 뒤에 누군가를 둔 것처럼 발을 빼더군.'),
            bram('지키는 놈은 원래 그렇게 진다. 그래서 더 버텨야 하는 거고.'),
            hero('다시 붙으면 안 돌아볼게요.'),
            bram('아니, 돌아봐. 돌아보면서도 버텨. 그게 늘어야 할 실력이다.'),
          ]),
        ],
      };
    },
  },
  {
    id: 'razen-ledger', by: 'host', points: ['jaeneomi-tavern'],
    when: ctx => atStep(ctx.quests, 'station-informant', 8),
    script: ctx => ({
      lines: [
        narrate('재너미 주막 · 밤', '라젠이 잔 두 개를 들고 맞은편 자리에 앉는다.'),
        razen('정보상이 같은 손님을 두 번 만나는 일은 드물어. 한 번은 우연이고, 두 번은 장사지.'),
        hero('세 번이면요?'),
        razen('세 번이면 인연이라고 해 두지. 그건 공짜야. 드물게.'),
        ...(ctx.renDebt === 'paid' ? [
          razen('나머지 지도값까지 마저 치른 거, 솔직히 놀랐다. 그런 손님은 나중에 꼭 큰 걸 물어 오거든.'),
          razen('그날이 오면 값은 좀 깎아 주지. 아주 조금.'),
        ] : [
          razen('그러고 보니 장부에 네 이름이 아직 남아 있더라. 아, 지금 달라는 건 아니야.'),
          razen('외상이 있는 손님은 다시 찾아오거든. 난 그게 좋아.'),
        ]),
      ],
    }),
  },
  {
    id: 'fork-alone', by: 'host', points: ['white-spring-fork'],
    when: ctx => done(ctx.quests, 'frost-cart') && ctx.quests['return-square']?.status !== 'done' && (ctx.quests['return-square']?.step ?? 0) < 1,
    script: () => ({
      lines: [
        narrate('하얀 샘 갈림길 · 밤', '행렬이 떠난 쉼터. 처음으로 혼자 피운 불이다.'),
        hero('(수레 바퀴 소리가 없으니까 이렇게 조용하구나.)'),
        hero('(브람 씨가 그랬지. 그 칼 버릇, 누구한테 배웠는지는 다음에 묻겠다고.)'),
        hero('(루안 스승님 이야기를 할 걸 그랬나. 스승님 상처는 좀 나으셨을까.)'),
        narrate('하얀 샘 갈림길', '불씨가 하나 튀어 눈 위에서 꺼진다. 남동쪽 하늘이 희미하게 밝다.'),
        hero('(뒤는 브람 씨가 맡았어. 나는 앞을 보자.)'),
      ],
    }),
  },
  // ---- 5장: 하얀 샘 순례자 여관 안의 화덕
  {
    id: 'white-spring-inn-lanterns', by: 'host', points: ['white-spring-inn'],
    when: ctx => done(ctx.quests, 'lily-gate'),
    script: () => ({
      lines: [
        narrate('하얀 샘 순례자 여관 · 밤', '화덕 곁 창밖으로 성읍 북쪽 치유원의 종탑이 희미하게 보인다.'),
        springInnkeeper('저기 치유원 불빛 보이세요? 밤늦게까지 꺼지지 않는 창이 미렐 님 약초실이에요.'),
        springInnkeeper('줄에 섰던 순례자들이 고맙다고 놓고 간 마른 꽃다발이 창턱마다 가득하대요.'),
        hero('이 시간까지 안 주무시는 거예요?'),
        springInnkeeper('원장님이 아무리 말려도 저러신대요. 다들 아프다는 말만 하지, 그분 얼굴이 어떤지는 잘 안 보더라고요.'),
        springInnkeeper('…그래도 오늘은 손님이 다녀오셔서 그런가, 저녁때 원장님 표정이 조금 풀려 있었어요. 보리차 식기 전에 드세요.'),
      ],
    }),
  },
  {
    id: 'white-spring-inn-homeward', by: 'host', points: ['white-spring-inn'],
    when: ctx => done(ctx.quests, 'white-spring-promise') && seen(ctx, 'white-spring-inn-lanterns') && ctx.quests['return-square']?.status !== 'done' && (ctx.quests['return-square']?.step ?? 0) < 1,
    script: () => ({
      lines: [
        narrate('하얀 샘 순례자 여관 · 밤', '화덕 앞에서 품 안의 얇은 나무패를 꺼내 본다. 숯으로 적은 리네아의 이름 아래 작은 백합 하나.'),
        hero('(로웬을 떠난 지 얼마나 됐지. 고갯길, 물안개 나루, 버들목, 연못골, 눈보라 고개…)'),
        hero('(조안, 카야, 브람 씨, 그리고 미렐 님까지. 혼자였으면 여기까지 못 왔을 거야.)'),
        narrate('하얀 샘 순례자 여관', '불씨가 탁 튀어 올랐다가 재 위에서 사그라든다.', 'tend-fire'),
        hero('(이제 집으로 돌아갈 차례야. 어머니랑 리네아가 기다리고 있어.)'),
      ],
    }),
  },
  // ---- 11장: 그라벤 기사단 숙소
  {
    id: 'graben-barracks-lamp', by: 'host', points: ['graben-barracks'],
    when: ctx => done(ctx.quests, 'carved-gate') && !done(ctx.quests, 'seventh-token') && (ctx.quests['seventh-token']?.step ?? 0) < 1,
    script: () => ({
      lines: [
        narrate('그라벤 기사단 숙소 · 밤', '창밖으로 멀리 성벽 바깥의 불빛들이 점점이 흔들린다. 이리스가 기름잔 심지를 돋운다.'),
        iris('침대 삐걱거리는 거 적응됐어? 처음엔 나도 밤새 뒤척였는데, 일주일 지나니까 바닥보다 낫더라.'),
        hero('벽 밑보다 훨씬 따뜻해. 담요도 두 장이고.'),
        iris('제9조 덕이지. …다친 그 녀석, 오늘 복도에서 봤는데 생각보다 멀쩡히 걷더라? 아무한테도 말하지 마.'),
        hero('단장님은 아실 것 같은데.'),
        iris('아셔도 누가 묻기 전엔 말씀 안 하실걸. …푹 자. 신청서 내려오면 제일 먼저 벽 밑부터 같이 돌자.'),
      ],
    }),
  },
  // ---- 12장: 성벽 밖 야영지 모닥불
  {
    id: 'graben-camp-bram', by: 'host', points: ['graben-camp'],
    when: ctx => done(ctx.quests, 'outer-roster'),
    script: () => ({
      lines: [
        narrate('성벽 밖 야영지 · 밤', '성벽 그림자 아래 모닥불이 타오른다. 브람이 장작을 뒤집으며 시온을 힐끗 본다.', 'tend-fire'),
        bram('서릿재에서 처음 만났을 때보다 어깨가 넓어졌군. 오늘 동쪽 틈도 꽤 버텼어.'),
        hero('브람 씨가 서쪽을 꽉 막아 주셔서요.'),
        bram('…그 칼 버릇 말이다. 서릿재에서 다음에 묻겠다고 했지.'),
        hero('스승님께 배운 버릇이에요. 이상한가요?'),
        bram('아니. 썩 잘 배웠다. …그래서 묻기가 어려운 거다.'),
        narrate('성벽 밖 야영지 · 밤', '브람이 입을 떼려다 말고, 타다 만 장작 하나를 불 속으로 밀어 넣는다.', 'tend-fire'),
        bram('술도 없이 꺼낼 얘기가 아니야. 오늘은 푹 자 둬라.'),
      ],
    }),
  },
];
