import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { GuildMemberId } from './guild.ts';

/**
 * 길드 터에서 들리는 이야기 (순수 모듈).
 *  - YARD_TALES: 등급이 올라 새 의뢰가 열린 뒤 마당에 처음 들어섰을 때 한 번 (세드와 리안이 마당에 있을 때).
 *  - HEARTH_TALES: 「별채 모닥불」 곁에 앉으면 듣는 단원끼리의 이야기. 토벌이나 파견을 마칠 때마다 하나씩.
 * 단원 초상화가 아직 없어 이름만 띄운다.
 */
export type YardTaleId = 'raid' | 'mimic';

const by = (speaker: string) => (text: string): DialogueLine => ({ speaker, text });
const sion = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const sed = by('세드'), lian = by('리안'), moa = by('모아'), garen = by('가렌'), tabi = by('타비'), hein = by('헤인');

export const YARD_TALES: Readonly<Record<YardTaleId, readonly DialogueLine[]>> = {
  raid: [
    lian('시온 씨, 어젯밤에 마당 등불 하나가 꺼져 있었어요. 기름은 가득했는데요.'),
    sed('기둥에 긁힌 자국이 있더라. 벽을 타는 놈들이다. 불빛만 보면 달려든다지.'),
    sion('해받이 마을에서 봤어요. 거긴 불빛이 하나였는데….'),
    sed('여기는 넷이다. 넷을 다 보고 올 거다.'),
    lian('밤에는 등불을 꺼 두면 안 될까요?'),
    sion('그럼 밤길로 오는 사람이 여길 못 찾잖아요.'),
    sed('나도 그 말을 했다. 그러니 안 끈다. 준비가 되면 게시판을 봐라. 그날 밤은 모두 함께 선다.'),
  ],
  mimic: [
    lian('저, 이상한 이야기인데요. 어제저녁에 토벌 터에서 시온 씨 발소리를 들었어요.'),
    sion('어제저녁이요? 저 그때 여기 없었는데요.'),
    lian('그러니까요! 반가워서 불렀는데, 돌아본 게… 사람이 아니었어요.'),
    sed('나도 봤다. 네가 베듯이 베고, 네가 구르듯이 굴렀다. 안개에서 나와 안개로 돌아가더군.'),
    sion('제가 싸우는 걸 내내 보고 있었던 거네요.'),
    lian('따라 하는 건 잘하는데, 생각은 없어 보였어요. 본 것만 그대로 하더라고요.'),
    sed('우리까지 들어가면 발소리가 섞인다. 이번에는 너 혼자다. 우리는 울타리 밖에 있으마.'),
  ],
};

export interface HearthTale {
  readonly id: string;
  /** 이 단원들이 모두 길드 터에 있어야(파견 중이 아니어야) 들을 수 있다 */
  readonly who: readonly GuildMemberId[];
  /** 그 단원과의 이야기(guildBonds.ts)를 이만큼 들은 뒤에 나온다: 거기서 처음 밝히는 일을 먼저 말하지 않게 */
  readonly after?: Partial<Record<GuildMemberId, number>>;
  readonly lines: readonly DialogueLine[];
}

export const HEARTH_TALES: readonly HearthTale[] = [
  {
    id: 'salt', who: ['sed', 'lian'], lines: [
      lian('세드 씨, 국에 소금을 또 넣으셨죠?'),
      sed('안 넣었다.'),
      lian('그럼 누가 넣었는데요?'),
      sed('…네가 볼 때 한 번. 안 볼 때 한 번.'),
      lian('그걸 「또」라고 해요!'),
      sion('물을 좀 부을까요?'),
      sed('그러면 양이 는다. 좋은 일이지.'),
    ],
  },
  {
    id: 'bakery', who: ['sed', 'garen'], after: { sed: 2, garen: 1 }, lines: [
      garen('세드, 빵집 하는 친구는 몇 시에 일어난대?'),
      sed('새벽 네 시. 미련한 녀석이다.'),
      garen('나도 양 칠 때는 네 시였어.'),
      sed('그럼 너도 빵집을 해라.'),
      garen('빵은 안 도망가잖아. 심심해서 못 해.'),
      sion('도망가면 재밌어요?'),
      garen('아니. 하루가 다 가지.'),
    ],
  },
  {
    id: 'sneeze', who: ['lian', 'moa'], after: { lian: 1 }, lines: [
      moa('저… 리안 씨. 「번개」는 연기 냄새를 싫어할까요?'),
      lian('글쎄요? 저보다는 좋아할 거예요.'),
      moa('아니에요. 귀를 접는다면서요. 그건… 반가워도 그래요. 할머니네 개가 그랬어요.'),
      lian('…정말요?'),
      moa('네. 싫으면 귀를 접는 게 아니라 가 버려요. 안 가잖아요.'),
      lian('잠깐만요. 연기가 좀 맵네요. 모아 씨 향로 아직 안 켰죠?'),
      moa('네. 안 켰어요.'),
    ],
  },
  {
    id: 'drumstick', who: ['tabi', 'hein', 'sed'], after: { hein: 2 }, lines: [
      tabi('아저씨, 북 한 번만 쳐 봐도 돼? 딱 한 번만!'),
      hein('그러시오. 다만 둥, 둥둥은 안 되오. 그건 물러나라는 가락이오.'),
      tabi('알았어! 둥, 둥둥!'),
      hein('…'),
      tabi('어? 세드는 왜 짐을 싸?'),
      hein('저렇게 빨리 물러난 사람은 처음 보오.'),
    ],
  },
  {
    id: 'dishes', who: ['tabi', 'garen'], lines: [
      garen('타비, 설거지 너 차례지?'),
      tabi('내기하자. 저 지붕까지 먼저 가는 사람이 안 하기.'),
      garen('난 지붕 못 올라가.'),
      tabi('그러니까!'),
      garen('좋아. 대신 먼저 내려오는 사람이 안 하는 걸로 하자. 난 벌써 내려와 있어.'),
      tabi('…시온! 이거 내가 진 거야?'),
      sion('응. 수건 저기 있어.'),
    ],
  },
  {
    id: 'bandage', who: ['moa', 'sed'], lines: [
      moa('세드 아저씨, 손 주세요. 아까부터 뒤로 숨기시잖아요.'),
      sed('긁힌 거다.'),
      moa('긁힌 건 이렇게 안 부어요.'),
      sed('…조금 깊게 긁혔다.'),
      moa('시온 씨도 저 표정 잘 봐 두세요. 아픈데 안 아프다고 할 때 눈썹이 저렇게 돼요.'),
      sion('저도 저래요?'),
      moa('네. 똑같아요.'),
    ],
  },
  {
    id: 'stars', who: ['hein', 'lian'], after: { hein: 1 }, lines: [
      lian('헤인 씨는 밤에 왜 늘 저쪽 하늘만 보세요?'),
      hein('별을 세고 있소. 서른일곱까지만.'),
      lian('더 많은데요?'),
      hein('내 북소리를 듣고 돌아온 사람이 서른일곱이라 그렇소.'),
      sion('그럼 서른여덟 번째는요?'),
      hein('저기 낮게 뜬 걸로 봐 두었소. 아직 비어 있소만, 급할 것 없지.'),
    ],
  },
  {
    id: 'lantern', who: ['sed', 'lian'], lines: [
      sed('오늘 누가 물어봤다. 이 길드 이름이 뭐냐고.'),
      lian('뭐라고 하셨어요?'),
      sed('길드라고 했다.'),
      lian('그건 이름이 아니잖아요!'),
      sion('그 사람은 뭐래요?'),
      sed('「불 켜진 집」이라고 부르겠단다. 밤에 보고 찾아왔다고.'),
      lian('…그거 좋은데요. 그거로 해요.'),
      sed('간판 값이 든다. 안 달아도 다들 알더라.'),
    ],
  },
];

/** 불가에 아무 이야기도 없을 때 */
export const HEARTH_QUIET: readonly string[] = [
  '장작 타는 소리만 들린다. 다들 일을 마치고 오면 이야기도 늘겠지.',
  '불이 따뜻하다. 여기 앉으면 괜히 일어나기 싫어진다.',
];
