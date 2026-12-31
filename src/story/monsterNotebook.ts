import type { MonsterKind } from '../combat/monsterTypes.ts';
import { MONSTERS } from '../combat/monsterTypes.ts';
import type { ItemId } from '../items/inventory.ts';
import type { QuestId, QuestState } from './quests.ts';

/**
 * 마물 수첩 (7장 메인 1에서 베르넬이 건네는 빈 수첩).
 * 만난 마물은 그림과 이름이, 정해진 수만큼 쓰러뜨린 마물은 약점과 시온의 메모가 적힌다.
 * 무엇이 적혀 있는지는 저장(만남·처치 수)과 지나온 퀘스트에서 그때그때 셈하므로, 수첩을 받기 전에 싸운 마물도 함께 보인다.
 * Phaser를 쓰지 않아 tools/monster-notebook.test.mjs가 직접 불러 검사한다.
 */
export type NotebookRegionId = 'rowen' | 'ferry' | 'river' | 'snow' | 'ruins' | 'gorge' | 'plateau';

/** 수첩의 한 칸. 보통은 몬스터 종류이고, 다른 몬스터의 움직임을 빌린 중간 보스는 자기 이름을 쓴다. */
export type NotebookEntryId = MonsterKind | 'swamp-maw';

export type NotebookRank = 'normal' | 'elite' | 'boss';

export interface NotebookEntry {
  readonly id: NotebookEntryId;
  readonly name: string;
  readonly rank: NotebookRank;
  /** 어디에 사는지 */
  readonly home: string;
  readonly tip: string;
  /** 시온의 메모 */
  readonly note: string;
  /** 약점과 메모가 열리는 처치 수 */
  readonly need: number;
  /** 이 퀘스트를 마쳤으면 이미 만났거나(met) 충분히 싸웠다(fought) */
  readonly past?: { readonly quest: QuestId; readonly as: 'met' | 'fought' };
}

export interface NotebookRegion {
  readonly id: NotebookRegionId;
  readonly title: string;
  /** 이 지역을 다 채우면 받는 골드 */
  readonly gold: number;
  readonly entries: readonly NotebookEntry[];
}

export interface NotebookMilestone {
  readonly count: number;
  readonly title: string;
  readonly gold: number;
  readonly flaskHeal?: number;
  readonly flaskCharges?: number;
  readonly summary: string;
}

/** 누적 완전 기록 마물 수 달성 보상 (사용자 명시 요청으로 물약 강화 포함, 장기 누적 목표) */
export const NOTEBOOK_MILESTONES: readonly NotebookMilestone[] = [
  { count: 30, title: '견습 박물학자', gold: 350, summary: '350 G' },
  { count: 40, title: '유적의 기록자', gold: 600, flaskHeal: 10, summary: '600 G · 물약 회복 +10' },
  { count: 60, title: '길 위의 박물학자', gold: 900, flaskHeal: 15, summary: '900 G · 물약 회복 +15' },
  { count: 90, title: '에르다인 대도감', gold: 1500, flaskCharges: 1, summary: '1,500 G · 물약 횟수 +1' },
];

export const NOTEBOOK_SAVE_KEY = 'untitled-rpg.notebook';
/** 약점과 메모가 열리는 처치 수 */
export const NOTEBOOK_NEED: Readonly<Record<NotebookRank, number>> = { normal: 5, elite: 2, boss: 1 };
/** 이만큼 가까이 다가가면(바닥 거리) 본 것으로 친다 */
export const NOTEBOOK_SIGHT = 480;
/** 수첩을 모두 채우면 받는 기념품 */
export const NOTEBOOK_KEEPSAKE: ItemId = 'notebook-cover';

type EntryText = Omit<NotebookEntry, 'id' | 'name' | 'rank' | 'need'> & Partial<Pick<NotebookEntry, 'name' | 'rank' | 'need'>>;

function entry(id: NotebookEntryId, text: EntryText): NotebookEntry {
  const stats = id === 'swamp-maw' ? undefined : MONSTERS[id];
  const rank = text.rank ?? (stats && 'rank' in stats ? 'elite' : 'normal');
  return { id, name: stats?.name ?? '', need: NOTEBOOK_NEED[rank], ...text, rank };
}

const met = (quest: QuestId) => ({ quest, as: 'met' }) as const;
const fought = (quest: QuestId) => ({ quest, as: 'fought' }) as const;

export const NOTEBOOK: readonly NotebookRegion[] = [
  { id: 'rowen', title: '로웬 둘레', gold: 200, entries: [
    entry('slime', { home: '남쪽 들판', past: fought('ruan-field'),
      tip: '납작하게 움츠렸다가 뛰어든다. 뛰기 직전에 막으면 된다.', note: '처음엔 무서웠는데. 이제는 좀 미안하다.' }),
    entry('ashen-moth', { home: '남쪽 들판, 해 질 무렵', past: fought('moth-trail'),
      tip: '날갯가루에 맞으면 몸이 무거워진다. 해독초를 쓰면 풀린다.', note: '등불을 좋아하는 줄 알았다. 끄려고 오는 거였다.' }),
    entry('waterdrop-mushroom', { home: '서쪽 숲길, 강가 길', past: fought('ruan-forest'),
      tip: '멀리서 물방울을 쏜다. 때맞춰 막으면 그대로 되돌아간다.', note: '시아가 하나만 키우자고 했다. 안 된다고 했다.' }),
    entry('iron-scale-lizard', { home: '서쪽 숲길', past: fought('ruan-forest'),
      tip: '곧게 돌진한다. 옆으로 비켜서면 등이 빈다.', note: '비늘 하나를 도란 아저씨에게 가져갔더니 못 쓴다고 했다.' }),
    entry('corrosion-tracker', { home: '서쪽 숲길, 습격의 밤', past: fought('village-raid'),
      tip: '두세 번 이어 할퀸다. 한 번만 막고 마음 놓으면 다음 것에 맞는다.', note: '발소리가 낮다. 그날 뒤로 낮은 소리에 잠이 깬다.' }),
    entry('blink-fairy', { home: '동쪽 개울가', past: fought('three-lanterns'),
      tip: '맞기 전에 사라졌다가 옆에서 나타난다. 한 번 깜빡인 뒤에는 잠깐 도망치지 못한다.', note: '등불 가지를 채 갔던 녀석들. 시아가 제일 먼저 쫓아갔다.' }),
    entry('stone-sentry', { home: '동쪽 개울가, 순례자 길', past: met('three-lanterns'),
      tip: '느리지만 단단하고 한 방이 무겁다. 제 자리에서 멀어지면 돌아간다.', note: '지키던 게 뭐였는지는 잊은 것 같다. 자리만 기억한다.' }),
    entry('corrosion-executioner', { home: '로웬 북쪽 길, 습격의 밤', rank: 'boss', past: fought('village-raid'),
      tip: '돌진을 거푸 이어 온다. 바닥이 차오르는 장막은 막을 수 없으니 벗어나야 한다.', note: '이겼는데 이긴 것 같지 않았다. 늦었으니까.' }),
  ] },
  { id: 'ferry', title: '고개와 나루', gold: 250, entries: [
    entry('frost-beetle', { home: '동쪽 고갯길', past: fought('mountain-pass'),
      tip: '얼음 껍질이 앞을 막는다. 뒤로 돌거나, 막은 뒤 되받아친다.', note: '앞은 껍질. 뒤로 돌면 된다. 브람 아저씨라면 앞에서 부쉈을 것 같다.' }),
    entry('fog-crow', { home: '동쪽 고갯길', past: fought('pass-shelter'),
      tip: '안개를 가르고 내리꽂힌다. 지나간 뒤 돌아설 때를 친다.', note: '도르의 도시락을 노린다. 모닥불 옆에 두면 못 온다.' }),
    entry('reed-stalker', { home: '갈대밭 늪', past: fought('still-ferry'),
      tip: '두 번째 공격이 한 박자 늦게 오기도 한다. 서둘러 막지 않는다.', note: '갈대가 바람과 반대로 흔들리면 그쪽에 있다.' }),
    entry('swamp-lurker', { home: '갈대밭 늪', past: met('still-ferry'),
      tip: '늪에 숨어 물줄기를 쏜다. 때맞춰 막으면 되돌려 보낼 수 있다.', note: '핀에게는 있다고만 말했다. 크기는 말 안 했다.' }),
    entry('mist-phantom', { home: '물안개 나루, 안개섬', past: fought('night-bell'),
      tip: '세 번까지 이어 친다. 마지막까지 막고 나서 벤다.', note: '벤 것 같지가 않다. 안개는 손에 남지 않는다.' }),
    entry('foundry-waterdrop-mushroom', { home: '버려진 주물터', past: fought('marta-song'),
      tip: '물방울 버섯처럼 멀리서 쏜다. 막아서 돌려보내면 편하다.', note: '물빛이 쇠 녹인 물을 닮았다. 마르타는 못 본 척했다.' }),
    entry('river-fish-hunter', { home: '물안개 나루의 강', need: 3, past: fought('river-angler'),
      tip: '물가에 다가서면 튀어 오른다. 물 위로 올라온 때를 노린다.', note: '낚시꾼 할아버지는 이걸 보고도 낚싯대를 안 놓는다.' }),
    entry('swamp-maw', { name: '진흙 아가리', home: '갈대밭 늪의 바닥', rank: 'elite', past: fought('bell-tongue'),
      tip: '벨 수 없다. 발밑에 물결이 번지면 벗어나고, 풀더미를 딛고 마른 땅까지 달아난다.', note: '추를 메고 뛰었다. 모르간은 창으로 찔러 봤다는데, 나는 그럴 생각도 안 들었다.' }),
    entry('mist-weaver', { home: '안개섬 사당', rank: 'boss', past: fought('mist-weaver'),
      tip: '바람 길에 서서 사람들을 가린다. 본체를 베면 짜던 안개가 풀린다.', note: '듣고 싶은 목소리를 골라 들려주었다. 그래서 더 화가 났다.' }),
  ] },
  { id: 'river', title: '강가와 연못골', gold: 300, entries: [
    entry('shoal-glider', { home: '강가 길, 버들밭', past: fought('white-flower-mark'),
      tip: '물 위를 미끄러지듯 두 번 덮친다. 두 번째까지 보고 움직인다.', note: '조안은 이걸 노로 받아넘겼다. 나는 아직 그렇게는 못 한다.' }),
    entry('water-magpie', { home: '강가 길, 순례자 길', past: fought('white-flower-mark'),
      tip: '쪼고 물러나면서 깃을 셋 던진다. 깃은 막아서 돌려보낼 수 있다.', note: '반짝이는 건 뭐든 가져간다. 단추가 하나 없어졌다.' }),
    entry('shoal-toad', { home: '강가 길, 버들밭', past: fought('undying-garden'),
      tip: '물줄기가 곧고 빠르다. 바짝 다가서면 뒤로 뛰어 물러난다.', note: '울음소리가 멀쩡한 두꺼비랑 똑같다. 그게 제일 곤란하다.' }),
    entry('spring-snail', { home: '순례자 길, 버들밭', past: met('undying-garden'),
      tip: '맞으면 껍질에 숨었다가 들이받는다. 지나간 자리는 미끄러워 회피가 짧아진다.', note: '급할 게 없는 녀석이다. 급한 건 늘 나였다.' }),
    entry('drifting-weight', { home: '강가 길, 순례자 길', past: met('white-flower-mark'),
      tip: '떠올라 바닥에 둥근 자리를 그리고 떨어진다. 막지 말고 벗어난다. 내려앉은 뒤가 빈틈이다.', note: '떠 있는 게 이상하지 않은 척하고 있다. 추인데.' }),
    entry('ashen-hound', { home: '버들밭', past: fought('white-flower-mark'),
      tip: '맞으면 잿빛 반점이 남아 한동안 더 아프고 몸이 무겁다. 이어 무는 것을 끝까지 막는다.', note: '목에 낡은 끈이 있었다. 누가 이름을 불러 주던 개였을 거다.' }),
    entry('pondweed-creeper', { home: '연못골, 뒷숲', past: fought('undying-garden'),
      tip: '몸을 던져 덮친다. 떨어진 자리의 물웅덩이를 밟으면 느려진다.', note: '카야는 덫 세 개면 된다고 했다. 정말 세 개면 됐다.' }),
    entry('channel-keeper', { home: '연못골 물길', past: fought('undying-garden'),
      tip: '물대포와 몸 굴리기를 번갈아 쓴다. 물대포는 막아서 돌려보낸다.', note: '물을 지키라고 했더니 물을 가뒀다. 말은 똑바로 해야 한다.' }),
    entry('undying-gardener', { home: '연못골 사당', rank: 'boss', past: fought('undying-garden'),
      tip: '물에 숨으면 흰 꽃잎이 뜬 물을 찾는다. 거기가 진짜다. 길게 뻗는 채찍은 막아서 끌어낸다.', note: '지키고 싶었던 거겠지. 그래서 더 슬펐다.' }),
  ] },
  { id: 'snow', title: '설산과 하얀 샘', gold: 300, entries: [
    entry('frost-wolf', { home: '서릿재 고갯길', past: fought('refugee-column'),
      tip: '여럿이 옆으로 돌아 에워싼다. 떨어져 있으면 뛰어 덮치니 한 마리씩 떼어 놓는다.', note: '무리에서 한 마리가 꼭 뒤를 본다. 나도 그래야 한다.' }),
    entry('snow-mole', { home: '전령 초소, 눈보라 고개', past: fought('station-informant'),
      tip: '눈 둔덕이 발밑으로 오면 피한다. 솟구치는 것은 막을 수 없다.', note: '피오가 잡아 오면 재워 주겠다고 했다. 어디에.' }),
    entry('rock-shell', { home: '전령 초소', past: fought('station-informant'),
      tip: '등딱지가 앞을 막는다. 앞에서 자꾸 치면 들이받으니 뒤로 돈다.', note: '라젠이라면 비켜서 지나갔을 거다. 값을 매겨 보고.' }),
    entry('frost-mane', { home: '서릿재 고갯길', rank: 'elite', past: fought('refugee-column'),
      tip: '내려찍기는 피하고, 수레로 달려드는 것은 가로막는다. 막히면 한참 비틀거린다.', note: '브람 아저씨가 처음으로 등을 맡겼다. 곰보다 그게 더 떨렸다.' }),
    entry('lotus-mother', { home: '샘의 근원', rank: 'boss', past: fought('clouded-spring'),
      tip: '꽃잎을 오므리면 칼이 들지 않는다. 둘레의 봉오리를 모두 베면 꽃이 열린다.', note: '지는 게 무서웠던 꽃. 미렐은 한참을 그 앞에 앉아 있었다.' }),
  ] },
  { id: 'ruins', title: '북쪽 유적', gold: 300, entries: [
    entry('moss-statue', { home: '북쪽 유적 외곽 회랑',
      tip: '가까이 가야 깨어난다. 느리지만 창이 길게 닿으니, 찌른 뒤 파고든다.', note: '짐승 소리가 아니었다. 돌이 돌을 긁는 소리였다.' }),
    entry('frost-bat', { home: '북쪽 유적 외곽 회랑',
      tip: '높이 떠올랐다가 바닥의 둥근 자리로 내리꽂힌다. 막지 말고 벗어난다. 내려앉은 직후가 빈틈이다.', note: '위를 보느라 목이 아프다. 베르넬은 바닥만 본다.' }),
    entry('ward-beetle', { home: '북쪽 유적 외곽 회랑',
      tip: '두꺼운 갑각이 앞을 막는다. 등 뒤로 돌거나, 막은 뒤 되받아친다.', note: '고갯길 딱정벌레의 할아버지쯤 되나 보다. 뒤로 도는 데 한참 걸린다.' }),
    entry('pillar-warden', { home: '북쪽 유적 안쪽 성소', rank: 'boss', past: fought('thousand-years'),
      tip: '성한 기둥 뒤에 숨어 울림을 피한다. 멀리서 달려오게 해 기둥을 들이받으면 가슴이 열린다. 빛이 돌 때 쓸 기둥은 남겨 둔다.', note: '이긴 게 아니다. 비켜 준 거다. 천 년 만에 처음으로.' }),
  ] },
  { id: 'gorge', title: '순례 협곡', gold: 150, entries: [
    entry('ember-wolf', { home: '순례 협곡 윗길', need: 3,
      tip: '두 번 물고 나서 한 박자 쉬었다가 또 문다. 마지막 것까지 막고 나서 벤다.', note: '털끝에 불티가 붙어 있었다. 사냥하러 온 게 아니라, 뭔가에 쫓겨 온 것 같았다.' }),
    entry('kargas', { home: '순례 협곡 윗길', rank: 'boss', past: fought('gorge-embers'),
      tip: '멀어지면 뿔의 불이 커진다. 품으로 파고들어 막아 내면 한 칸씩 꺼지고, 다 꺼지면 쓰러진다. 되돌린 바위는 다시 온다.', note: '춥다고 했다. 마지막에. …고원에서 왔다면 더 있을지도 모른다.' }),
  ] },
  { id: 'plateau', title: '바위 고원', gold: 150, entries: [
    entry('ash-roller', { home: '벽 밑 길',
      tip: '벽이나 돌에 부딪히면 뒤집혀 배가 드러난다. 돌을 등지고 섰다가 비키거나, 구르는 것을 정밀하게 받아친다.', note: '벽에 붙어 있으면 그냥 바위다. 소리를 지르면 깬다. 내가 깨웠다.' }),
    entry('cliff-hawk', { home: '벽 밑 길',
      tip: '돌을 떨어뜨린 뒤 내려앉아 숨을 고른다. 떨어진 돌은 잠시 남으니 구르미가 들이받게 쓴다.', note: '던지는 게 아니라 놓치는 것 같다. 그런데 꼭 내 머리 위에서 놓친다.' }),
    entry('wall-climber', { home: '해받이 마을',
      past: fought('sun-village'),
      tip: '불빛을 보면 등불로 달려든다. 어두워지면 앞을 못 보고 더듬으니, 빛이 꺼졌을 때 몰아친다.', note: '벽에서 돌이 하나 굴러떨어지면 위를 본다. 이리스가 가르쳐 줬다. 위에 있으면, 벌써 봤다는 뜻이란다.' }),
    entry('stone-clad', { home: '바위 협곡', rank: 'boss', past: fought('stone-wearer'),
      tip: '박자가 있다. 금빛 칼타를 모두 받아 내면 휘청인다. 돌을 다 벗기면 무너지지만 그 뒤로 더 빠르다. 큰 돌은 결이 빛나는 쪽에서 파쇄 일격으로 친다.', note: '보지 말라고 했다. 상처를 가리려고 껴입은 거였다. 다 벗기고 나니 생각보다 작았다.' }),
    entry('wall-descender', { home: '해받이 마을 뒤 절벽', rank: 'boss', past: fought('three-days'),
      tip: '벽에 붙어 있으면 칼이 닿지 않는다. 돌을 받아치거나 돌진을 세우거나, 내리꽂을 때 굴러 떨어뜨린다. 달아나면 신호대 불빛으로 끌어내린다.', note: '사흘 동안 아무도 오지 않더라고 했다. 이번에는 해 뜰 때 갔다.' }),
  ] },
];

// ---------------------------------------------------------------- 저장

export interface NotebookSave {
  readonly met: readonly NotebookEntryId[];
  readonly kills: Readonly<Partial<Record<NotebookEntryId, number>>>;
  /** 다 채운 것을 이미 셈한 지역 (골드를 두 번 주지 않는다) */
  readonly settled: readonly NotebookRegionId[];
  /** 기념품을 받았는지 */
  readonly finished: boolean;
  /** 이미 받은 누적 기록 마일스톤(마물 종 수). 예전 저장과의 호환을 위해 비어 있으면 생략한다. */
  readonly milestones?: readonly number[];
}

export const EMPTY_NOTEBOOK: NotebookSave = { met: [], kills: {}, settled: [], finished: false };

const ENTRIES: ReadonlyMap<string, NotebookEntry> = new Map(NOTEBOOK.flatMap(region => region.entries.map(e => [e.id, e] as const)));

/** 수첩에 칸이 있는 마물. 대련 상대, 봉오리처럼 적지 않는 적은 undefined */
export const notebookEntry = (id: string): NotebookEntry | undefined => ENTRIES.get(id);

/** 저장이 없거나 깨졌으면 undefined (처음 받은 수첩) */
export function parseNotebook(raw: string | null): NotebookSave | undefined {
  if (!raw) return undefined;
  try {
    const data = JSON.parse(raw) as { met?: unknown; kills?: unknown; settled?: unknown; finished?: unknown; milestones?: unknown };
    if (!data || typeof data !== 'object') return undefined;
    const list = (value: unknown): string[] => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
    const kills: Partial<Record<NotebookEntryId, number>> = {};
    if (data.kills && typeof data.kills === 'object') {
      for (const [id, count] of Object.entries(data.kills as Record<string, unknown>)) {
        const known = notebookEntry(id);
        if (known && Number.isInteger(count) && (count as number) > 0) kills[known.id] = Math.min(count as number, known.need);
      }
    }
    const validCounts = new Set(NOTEBOOK_MILESTONES.map(m => m.count));
    const milestones = Array.isArray(data.milestones)
      ? NOTEBOOK_MILESTONES.map(m => m.count).filter(c => (data.milestones as unknown[]).includes(c) && validCounts.has(c))
      : [];
    return {
      met: [...new Set(list(data.met).flatMap(id => notebookEntry(id)?.id ?? []))],
      kills,
      settled: NOTEBOOK.map(region => region.id).filter(id => list(data.settled).includes(id)),
      finished: data.finished === true,
      ...(milestones.length > 0 ? { milestones } : {}),
    };
  } catch {
    return undefined;
  }
}

export const serializeNotebook = (save: NotebookSave): string => JSON.stringify(save);

// ---------------------------------------------------------------- 읽기

/** 아직 못 봄 → 만남(그림과 이름) → 다 적음(약점과 메모) */
export type EntryState = 'unseen' | 'met' | 'full';

export function entryState(target: NotebookEntry, save: NotebookSave, quests: QuestState): EntryState {
  const past = target.past && quests[target.past.quest]?.status === 'done' ? target.past.as : undefined;
  const kills = save.kills[target.id] ?? 0;
  if (past === 'fought' || kills >= target.need) return 'full';
  return past === 'met' || kills > 0 || save.met.includes(target.id) ? 'met' : 'unseen';
}

export const regionDone = (region: NotebookRegion, save: NotebookSave, quests: QuestState): boolean =>
  region.entries.every(e => entryState(e, save, quests) === 'full');

/** 수첩 전체 마물 수와 현재까지 약점·메모까지 완전히 적은 마물 수 */
export function notebookTotals(save: NotebookSave, quests: QuestState): { full: number; total: number } {
  let full = 0;
  let total = 0;
  for (const region of NOTEBOOK) {
    total += region.entries.length;
    for (const e of region.entries) if (entryState(e, save, quests) === 'full') full++;
  }
  return { full, total };
}

/** 아직 받지 않은 다음 누적 마일스톤(모두 달성했으면 undefined) */
export function nextNotebookMilestone(save: NotebookSave): NotebookMilestone | undefined {
  const claimed = save.milestones ?? [];
  return NOTEBOOK_MILESTONES.find(m => !claimed.includes(m.count));
}

/** 수첩을 처음 받을 때: 지나온 이야기로 이미 찬 지역은 셈이 끝난 것으로 둔다 */
export const startNotebook = (quests: QuestState): NotebookSave => ({
  ...EMPTY_NOTEBOOK,
  settled: NOTEBOOK.filter(region => regionDone(region, EMPTY_NOTEBOOK, quests)).map(region => region.id),
});

// ---------------------------------------------------------------- 적기

export function recordMeeting(save: NotebookSave, id: NotebookEntryId): NotebookSave {
  return save.met.includes(id) ? save : { ...save, met: [...save.met, id] };
}

export function recordKill(save: NotebookSave, id: NotebookEntryId): NotebookSave {
  const target = notebookEntry(id);
  const count = save.kills[id] ?? 0;
  if (!target || count >= target.need) return save;
  return { ...recordMeeting(save, id), kills: { ...save.kills, [id]: count + 1 } };
}

export interface NotebookPrize {
  readonly regions: readonly NotebookRegion[];
  readonly gold: number;
  /** 이번에 수첩을 모두 채웠는지 (기념품) */
  readonly finished: boolean;
  /** 이번에 새로 달성한 누적 완전 기록 마일스톤 */
  readonly milestones: readonly NotebookMilestone[];
}

/** 새로 다 찬 지역과 누적 마일스톤을 셈한다. 받을 것이 없으면 prize가 없다. */
export function settleNotebook(save: NotebookSave, quests: QuestState): { save: NotebookSave; prize?: NotebookPrize } {
  const regions = NOTEBOOK.filter(region => !save.settled.includes(region.id) && regionDone(region, save, quests));
  const settled = [...save.settled, ...regions.map(region => region.id)];
  const finished = !save.finished && settled.length === NOTEBOOK.length;
  const { full } = notebookTotals(save, quests);
  const claimed = save.milestones ?? [];
  const newMilestones = NOTEBOOK_MILESTONES.filter(m => full >= m.count && !claimed.includes(m.count));
  if (regions.length === 0 && !finished && newMilestones.length === 0) return { save };
  const milestones = [...claimed, ...newMilestones.map(m => m.count)];
  return {
    save: {
      ...save,
      settled,
      finished: save.finished || finished,
      ...(milestones.length > 0 ? { milestones } : {}),
    },
    prize: { regions, gold: regions.reduce((sum, region) => sum + region.gold, 0), finished, milestones: newMilestones },
  };
}
