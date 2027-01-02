import type { ActiveDispatch, GuildMemberId, GuildReward } from './guild.ts';

/**
 * 길드 파견의 자료 (순수 모듈): 의뢰마다 찾는 특기, 단원의 특기, 돌아오는 길에 생기는 일.
 *  - 보낸 단원들의 특기가 의뢰가 찾는 것을 모두 채우면 대성공이다(GREAT).
 *  - 돌아오면 길에서 생긴 일 하나를 시온이 정해 준다. 어느 쪽을 골라도 잃는 것은 없고, 특기를 가진 단원이 있으면 더 나은 길이 열린다.
 * 보내고 거두는 일(startDispatch, collectDispatch)은 story/guild.ts가 한다.
 */
export type GuildTrait = 'strength' | 'guard' | 'eyes' | 'hands' | 'feet' | 'words';
export const TRAIT_LABEL: Record<GuildTrait, string> = {
  strength: '힘', guard: '지킴', eyes: '눈썰미', hands: '손재주', feet: '빠른 발', words: '말솜씨',
};

/** 특기 하나를 두 사람씩 가진다 */
export const MEMBER_TRAITS: Record<GuildMemberId, readonly GuildTrait[]> = {
  sed: ['strength', 'guard'],
  lian: ['eyes', 'hands'],
  moa: ['hands', 'words'],
  garen: ['strength', 'feet'],
  tabi: ['feet', 'eyes'],
  hein: ['guard', 'words'],
};

export const traitText = (traits: readonly GuildTrait[]): string => traits.map(t => TRAIT_LABEL[t]).join(' · ');

export interface GuildDispatchDef {
  readonly id: string;
  readonly tier: number;
  readonly name: string;
  readonly summary: string;
  readonly boardLevel: number;
  /** 길드 등급이 이만큼 되어야 들어오는 의뢰 */
  readonly rank?: number;
  readonly durationSec: number;
  readonly memberCount: number;
  /** 이 특기를 모두 갖춰 보내면 대성공 */
  readonly wants: readonly GuildTrait[];
  readonly reward: GuildReward;
}

export const GUILD_DISPATCHES: readonly GuildDispatchDef[] = [
  {
    id: 'd1-timber', tier: 1, name: '목재 채벌 의뢰', boardLevel: 1, durationSec: 60, memberCount: 1, wants: ['strength'],
    summary: '비탈에 쓰러진 나무를 베어 나르는 일.',
    reward: { wood: 22, stone: 6, seal: 0, gold: 45, guildXp: 20, memberXp: 18 },
  },
  {
    id: 'd2-quarry', tier: 2, name: '채석장 보수 지원', boardLevel: 1, durationSec: 90, memberCount: 1, wants: ['hands'],
    summary: '무너진 받침대를 고치고 돌을 얻어 오는 일.',
    reward: { wood: 10, stone: 24, seal: 1, gold: 60, guildXp: 28, memberXp: 24 },
  },
  {
    id: 'd3-escort', tier: 3, name: '상단 호위 파견', boardLevel: 2, durationSec: 150, memberCount: 2, wants: ['guard', 'words'],
    summary: '장터까지 가는 상단의 앞뒤를 지키는 일.',
    reward: { wood: 28, stone: 28, seal: 2, gold: 120, guildXp: 50, memberXp: 40 },
  },
  {
    id: 'd4-patrol', tier: 4, name: '고원 외곽 정찰', boardLevel: 3, durationSec: 240, memberCount: 2, wants: ['eyes', 'feet'],
    summary: '순찰이 닿지 않는 외딴집들을 돌아보는 일.',
    reward: { wood: 40, stone: 42, seal: 4, gold: 180, guildXp: 80, memberXp: 65 },
  },
  {
    id: 'd5-far-road', tier: 5, name: '먼 골짜기의 부탁', boardLevel: 1, rank: 5, durationSec: 420, memberCount: 3, wants: ['strength', 'eyes', 'words'],
    summary: '길드의 이름을 듣고 아주 먼 골짜기에서 온 편지. 셋이서 며칠 길을 나선다.',
    reward: { wood: 70, stone: 70, seal: 7, gold: 320, guildXp: 120, memberXp: 100 },
  },
];

export function findDispatch(id: string | undefined): GuildDispatchDef | undefined {
  return id ? GUILD_DISPATCHES.find(d => d.id === id) : undefined;
}

/** 대성공이면 목재·석재·골드가 이만큼 늘고 인장을 하나 더 받는다 */
export const GREAT = { haul: 1.5, seal: 1 } as const;

/** 아직 아무도 갖추지 않은, 의뢰가 찾는 특기 */
export function missingTraits(mission: Pick<GuildDispatchDef, 'wants'>, members: readonly GuildMemberId[]): GuildTrait[] {
  return mission.wants.filter(trait => !members.some(id => MEMBER_TRAITS[id].includes(trait)));
}

export function isGreat(mission: Pick<GuildDispatchDef, 'wants'>, members: readonly GuildMemberId[]): boolean {
  return members.length > 0 && !missingTraits(mission, members).length;
}

// ---------------------------------------------------------------- 돌아오는 길에 생긴 일

export interface RoadGain { readonly wood?: number; readonly stone?: number; readonly seal?: number; readonly gold?: number; readonly memberXp?: number }

export interface RoadAnswer {
  readonly label: string;
  /** 이 특기를 가진 단원이 함께 갔을 때만 고를 수 있다 */
  readonly needs?: GuildTrait;
  readonly result: string;
  readonly gain: RoadGain;
}

export interface RoadEvent {
  readonly id: string;
  readonly text: string;
  readonly answers: readonly RoadAnswer[];
}

export const ROAD_EVENTS: Record<string, readonly RoadEvent[]> = {
  'd1-timber': [
    {
      id: 'bridge', text: '돌아오는 길의 통나무 다리가 끊어져 있다. 건너편에는 짐을 진 노인이 오도 가도 못하고 서 있다.',
      answers: [
        { label: '베어 온 나무로 다리를 놓는다', result: '다리를 놓고 노인을 건네주었다. 노인이 사례라며 주머니를 털어 주었다.', gain: { gold: 40 } },
        { label: '얕은 곳으로 돌아간다', result: '돌아가는 길에 떠내려온 좋은 나무를 주웠다.', gain: { wood: 10 } },
        { label: '통나무를 어깨에 메고 버틴다', needs: 'strength', result: '어깨에 걸친 통나무 위로 노인이 건너갔다. 노인은 나무 한 짐을 통째로 내주었다.', gain: { wood: 16, memberXp: 10 } },
      ],
    },
    {
      id: 'nest', text: '베려던 나무 위에 둥지가 있다. 새끼들이 입을 벌리고 운다.',
      answers: [
        { label: '그 나무는 두고 온다', result: '옆의 마른 나무를 베었다. 조금 늦었지만 다들 기분이 좋다.', gain: { wood: 6, memberXp: 8 } },
        { label: '둥지를 옆 나무로 옮긴다', needs: 'hands', result: '조심조심 옮긴 둥지에 어미가 돌아왔다. 둥지 밑에서 오래된 은화도 나왔다.', gain: { wood: 12, gold: 35 } },
        { label: '어미가 올 때까지 기다린다', result: '기다리는 동안 둘레의 돌을 골라 담았다.', gain: { stone: 9 } },
      ],
    },
    {
      id: 'woodcutter', text: '숲에서 만난 나무꾼이 도끼를 잃어버렸다며 울상이다.',
      answers: [
        { label: '함께 찾아 준다', result: '도끼는 나무꾼의 허리 뒤에 꽂혀 있었다. 한참 웃고 나무를 나눠 받았다.', gain: { wood: 10 } },
        { label: '남는 도끼를 빌려준다', result: '다음 날 도끼가 날까지 갈려 돌아왔다. 삯도 함께.', gain: { gold: 40 } },
        { label: '발자국을 거꾸로 짚어 간다', needs: 'eyes', result: '세 번째 그루터기에 꽂힌 도끼를 바로 찾았다. 나무꾼이 좋은 숲을 알려 주었다.', gain: { wood: 18, memberXp: 8 } },
      ],
    },
  ],
  'd2-quarry': [
    {
      id: 'cart', text: '돌을 실은 수레의 바퀴가 빠졌다. 해가 지려면 얼마 남지 않았다.',
      answers: [
        { label: '돌을 덜어 내고 끌고 온다', result: '가벼워진 수레가 잘도 굴렀다. 덜어 낸 돌은 길가 집에서 사 주었다.', gain: { gold: 45 } },
        { label: '하룻밤 묵고 고친다', result: '채석장 식구들과 저녁을 나눠 먹고, 아침에 돌을 더 얻었다.', gain: { stone: 10 } },
        { label: '그 자리에서 바퀴를 고친다', needs: 'hands', result: '쐐기 하나로 바퀴를 바로잡았다. 지켜보던 석공이 솜씨 값이라며 돌을 더 실어 주었다.', gain: { stone: 18, memberXp: 10 } },
      ],
    },
    {
      id: 'quarrel', text: '채석장의 두 석공이 품삯을 두고 다투고 있다. 일이 멈췄다.',
      answers: [
        { label: '다툼이 끝날 때까지 일을 대신한다', result: '땀을 흘린 만큼 팔이 단단해졌다.', gain: { memberXp: 14 } },
        { label: '둘 모두에게 물을 떠다 준다', result: '물을 마시더니 머쓱해하며 화해했다. 돌을 조금 더 받았다.', gain: { stone: 9 } },
        { label: '둘의 말을 차례로 들어 준다', needs: 'words', result: '들어 보니 셈이 틀린 것은 장부였다. 두 사람이 함께 사례했다.', gain: { stone: 12, gold: 60 } },
      ],
    },
    {
      id: 'old-stone', text: '무너진 벽 뒤에서 닳은 무늬가 새겨진 돌이 나왔다.',
      answers: [
        { label: '채석장에 맡긴다', result: '채석장 어른이 고맙다며 길드에 인장을 하나 찍어 주었다.', gain: { seal: 1 } },
        { label: '무늬를 베껴 온다', result: '베낀 그림은 숙소 벽에 걸었다. 다들 무늬가 무엇을 닮았는지 떠들었다.', gain: { memberXp: 14 } },
        { label: '벽이 더 무너지지 않게 받친다', needs: 'strength', result: '버틴 덕에 안쪽의 좋은 돌까지 꺼냈다.', gain: { stone: 20 } },
      ],
    },
  ],
  'd3-escort': [
    {
      id: 'toll', text: '처음 보는 사내 셋이 길을 막고 통행세를 내라고 한다. 셋 다 배가 고파 보인다.',
      answers: [
        { label: '먹을 것을 나눠 준다', result: '허겁지겁 먹고는 길을 비켰다. 상단 주인이 그 마음값을 쳐 주었다.', gain: { gold: 70 } },
        { label: '방패를 세우고 지나간다', needs: 'guard', result: '아무도 다치지 않고 지나갔다. 상단이 다음에도 길드를 부르겠다고 했다.', gain: { seal: 1, gold: 60 } },
        { label: '일자리를 소개해 준다', needs: 'words', result: '셋은 상단의 짐꾼이 되었다. 주인이 목재를 덤으로 보냈다.', gain: { wood: 26, memberXp: 14 } },
      ],
    },
    {
      id: 'storm', text: '고개에서 비바람을 만났다. 상단의 짐에는 종이와 천이 가득하다.',
      answers: [
        { label: '외투를 벗어 짐을 덮는다', result: '짐은 말짱했다. 대신 다들 콧물을 흘린다. 주인이 삯을 더 얹어 주었다.', gain: { gold: 70 } },
        { label: '바위 밑에서 비를 피한다', result: '비가 그치기를 기다리며 쓸 만한 돌을 골랐다.', gain: { stone: 18 } },
        { label: '나뭇가지로 지붕을 엮는다', needs: 'hands', result: '순식간에 지붕이 섰다. 주인이 그 지붕째 사 가겠다고 했다.', gain: { wood: 16, gold: 80 } },
      ],
    },
    {
      id: 'child', text: '장터에서 길 잃은 아이가 상단의 마차에 숨어 있다.',
      answers: [
        { label: '아이를 데리고 집을 찾아간다', result: '아이 아버지는 목수였다. 나무를 한 아름 안겨 주었다.', gain: { wood: 20 } },
        { label: '장터 한가운데서 부모를 부른다', needs: 'words', result: '목소리 한 번에 어머니가 달려왔다. 지켜보던 상인들이 길드의 이름을 물었다.', gain: { seal: 1, memberXp: 16 } },
        { label: '부모가 올 때까지 놀아 준다', result: '아이와 실컷 놀았다. 헤어질 때 아이가 반들반들한 돌을 한 줌 주었다.', gain: { stone: 12, memberXp: 10 } },
      ],
    },
  ],
  'd4-patrol': [
    {
      id: 'smoke', text: '아무도 살지 않는다던 집 굴뚝에서 연기가 오른다.',
      answers: [
        { label: '문을 두드린다', result: '늙은 부부가 살고 있었다. 오랜만의 손님이라며 한 상 차려 주고 골드까지 쥐여 주었다.', gain: { gold: 90 } },
        { label: '멀리서 먼저 살핀다', needs: 'eyes', result: '뒷마당을 노리던 들짐승을 먼저 찾아 쫓았다. 부부가 창고의 목재를 내주었다.', gain: { wood: 30, seal: 1 } },
        { label: '장작을 패 두고 간다', result: '다음 날 길드 앞에 돌 자루가 놓여 있었다. 누가 두고 갔는지는 알 만하다.', gain: { stone: 24 } },
      ],
    },
    {
      id: 'race', text: '고원 아이들이 정찰대를 둘러싸고 달리기 내기를 하자고 조른다.',
      answers: [
        { label: '져 준다', result: '아이들이 으스대며 비밀 지름길을 알려 주었다. 다음에는 더 빨리 돌겠다.', gain: { memberXp: 22 } },
        { label: '진짜로 달린다', needs: 'feet', result: '눈 깜짝할 새 이겼다. 아이들의 눈이 반짝였고, 내기에 건 나무 더미도 받았다.', gain: { wood: 34, memberXp: 12 } },
        { label: '심판을 본다', result: '공정한 심판이라고 소문이 났다. 어른들이 수고비를 주었다.', gain: { gold: 90 } },
      ],
    },
    {
      id: 'wall', text: '외딴집의 돌담이 무너져 있다. 집주인은 다리를 다쳐 누워 있다.',
      answers: [
        { label: '담을 다시 쌓아 준다', result: '담을 쌓고 남은 돌을 얻어 왔다.', gain: { stone: 26 } },
        { label: '이웃집에 알린다', needs: 'feet', result: '고개 너머 이웃까지 단숨에 다녀왔다. 이웃들이 모여 길드에 인장을 찍어 주었다.', gain: { seal: 2 } },
        { label: '밤새 곁을 지킨다', result: '아침에 일어난 집주인이 아껴 둔 주머니를 꺼냈다.', gain: { gold: 90 } },
      ],
    },
  ],
  'd5-far-road': [
    {
      id: 'valley', text: '편지를 보낸 골짜기에 닿았다. 마을 사람 모두가 길 어귀까지 나와 있다. 우물이 막혀 물이 나오지 않는다고 한다.',
      answers: [
        { label: '우물을 막은 바위를 들어낸다', needs: 'strength', result: '바위가 빠지자 물이 솟았다. 골짜기의 석공들이 돌을 길드까지 날라 주었다.', gain: { stone: 60, memberXp: 30 } },
        { label: '윗물의 물길을 더듬어 찾는다', needs: 'eyes', result: '막힌 곳은 우물이 아니라 윗물이었다. 마을이 가장 아끼는 나무를 베어 주었다.', gain: { wood: 60, seal: 1 } },
        { label: '하루 종일 함께 판다', result: '해 질 녘에 물이 나왔다. 온 마을이 잔치를 열었다.', gain: { gold: 160 } },
      ],
    },
    {
      id: 'two-villages', text: '골짜기 위아래 두 마을이 다리 하나를 두고 몇 해째 말을 섞지 않는다. 편지는 두 마을이 따로 보낸 것이었다.',
      answers: [
        { label: '두 마을 어른을 한자리에 앉힌다', needs: 'words', result: '밥을 세 번 먹고 나서야 웃음이 나왔다. 두 마을이 인장을 나란히 찍어 주었다.', gain: { seal: 3, memberXp: 20 } },
        { label: '다리를 둘로 늘린다', result: '다리가 둘이니 다툴 일이 없다. 남은 나무를 얻어 왔다.', gain: { wood: 50 } },
        { label: '편지 두 통을 바꿔 읽게 한다', result: '두 편지에는 똑같은 부탁이 적혀 있었다. 서로 도와 달라고. 양쪽에서 사례를 보냈다.', gain: { gold: 160 } },
      ],
    },
  ],
};

/** 이번 파견에서 생긴 일: 파견마다 정해져 있어 다시 켜도 바뀌지 않는다 */
export function roadEvent({ id, missionId }: Pick<ActiveDispatch, 'id' | 'missionId'>): RoadEvent | undefined {
  const events = ROAD_EVENTS[missionId];
  if (!events?.length) return undefined;
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return events[hash % events.length];
}

export function canAnswer(answer: RoadAnswer, members: readonly GuildMemberId[]): boolean {
  return !answer.needs || members.some(id => MEMBER_TRAITS[id].includes(answer.needs!));
}
