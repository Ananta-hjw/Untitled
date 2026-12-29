import { mapLength, mapPoint } from '../world/mapScale.ts';
import type { DialogueLine } from './dialogues.ts';
import { currentObjective, isSubPaused, questDef, type QuestId, type QuestState } from './quests.ts';
import { GUARDS, isGuardId } from '../world/guards.ts';
import { NPCS, type Direction8, type DutyPoint, type NamedNpcId, type NpcDef, type NpcId } from '../world/npcs.ts';
import { INTERIORS, interiorArtPoint, type InteriorId } from '../world/interiors.ts';
import type { MapId } from '../world/maps.ts';
import type { Interactable } from '../world/interactables.ts';
import { BUILDINGS, LINEA_HOME, LINEA_YARD } from '../world/villageLayout.ts';
import { RAID_LEVELS } from '../combat/monsterLevel.ts';
import { festivalInvite, placeFestivalHosts } from './festivalGames.ts';
import { FOREST_INSPECTIONS, FOREST_SPOTS, placeForestPeople, rickDialogue, rickNpcs } from './forestVoice.ts';
import { PIE_AFTER_RAID_LINES, PIE_INSPECTIONS, PIE_SPOTS, pieBesideRuan, withoutPieThief } from './pumpkinPie.ts';
import { LANTERN_INSPECTIONS, LANTERN_SPOTS, placeLanternMakers } from './threeLanterns.ts';
import { lineaDeparted } from './chapterNine.ts';
import { wardLineaPose } from './chapterTenSteps.ts';
import { chapterSixRowenNpcs, chapterSixStarted, lineaAsleep } from './chapterSix.ts';
import { lineaIsOut } from './lineaOuting.ts';

/** 1장 "풀리지 않는 매듭" 진행 중 시아가 리네아의 집 창문 앞에서 끈을 묶는 자리. */
export const SIA_KNOT_SPOT = { x: LINEA_HOME.door.x - mapLength(145), y: LINEA_HOME.door.y + mapLength(10) };

export type ChapterPhase = 'day' | 'raid' | 'aftermath';

/** 장면과 NPC 상태는 별도 저장 대신 완료한 퀘스트에서 복원한다. */
export function chapterPhase(state: QuestState): ChapterPhase {
  if (state['village-raid']?.status === 'done') return 'aftermath';
  return state['festival-eve']?.status === 'done' ? 'raid' : 'day';
}

/**
 * 습격 때 주민들은 여관, 치유소, 촌장의 집에 피한다. 실내는 원화 픽셀 좌표(room).
 * 세레나는 여관 문 안에서 주민을 받고, 안전을 확인한 시온이 돌아가면 북쪽 치유소로 향한다.
 * 시아는 보이지 않으며, 리네아는 북쪽 길 전투 이후 치유소 병상에 나타난다.
 */
type RaidPlace = { map: MapId; x: number; y: number; facing?: Direction8 } | { map: MapId; room: InteriorId; x: number; y: number; facing?: Direction8 };
const RAID_PLACES: Partial<Record<NamedNpcId, RaidPlace>> = {
  ruan: { map: 'village', ...mapPoint({ x: 1080, y: 1150 }) },
  teon: { map: 'village', ...mapPoint({ x: 1340, y: 1450 }) },
  serena: { map: 'in-inn', room: 'inn', x: 830, y: 750, facing: 'down-left' },
  eila: { map: 'in-clinic', room: 'clinic', x: 850, y: 560, facing: 'left' },
  herman: { map: 'in-chief', room: 'chief', x: 650, y: 705, facing: 'down' },
  doran: { map: 'village-north', ...mapPoint({ x: 2090, y: 600 }), facing: 'down' },
  rosetta: { map: 'in-inn', room: 'inn', x: 950, y: 620, facing: 'down' },
  merina: { map: 'in-clinic', room: 'clinic', x: 930, y: 650, facing: 'down' },
  vernel: { map: 'in-chief', room: 'chief', x: 860, y: 450, facing: 'down' },
};
/** 습격 단계(village-raid의 step)가 이 값 이상이면 옮겨 간 자리 */
const RAID_MOVES: Partial<Record<NamedNpcId, { fromStep: number; place: RaidPlace }>> = {
  // 세레나 안전 확인(step 3)을 마치면
  serena: { fromStep: 4, place: { map: 'in-clinic', room: 'clinic', x: 600, y: 560, facing: 'left' } },
  rosetta: { fromStep: 4, place: { map: 'in-clinic', room: 'clinic', x: 680, y: 560, facing: 'left' } },
};

export type LineaRecovery = 'unconscious' | 'awake' | 'journal';

/** Recovery follows story progress, so reloads cannot make a patient stand up or appear twice. */
export function lineaRecovery(state: QuestState): LineaRecovery | undefined {
  const phase = chapterPhase(state);
  if (phase === 'day' || (phase === 'raid' && (state['village-raid']?.step ?? 0) < 5)) return undefined;
  if (state['first-sword']?.status === 'done') return 'journal';
  const search = state['missing-sia'];
  return search && (search.status === 'done' || (search.step ?? 0) >= 2) ? 'awake' : 'unconscious';
}

/**
 * 지금 침상의 리네아가 보일 자세. 돌아온 날(6장 메인 1)에는 자기 집에서 잠들어 있고, 손수레로 외출한 동안에는 침상 자세가 없다.
 * 9장에서 길을 떠난 뒤로는 하얀 샘 병실에 눕기 전까지 없다(그 자리의 앉은 자세를 그대로 쓴다).
 */
export function lineaPose(state: QuestState): LineaRecovery | 'asleep' | undefined {
  if (lineaDeparted(state)) return wardLineaPose(state);
  if (lineaIsOut(state)) return undefined;
  return lineaAsleep(state) ? 'asleep' : lineaRecovery(state);
}

export function chapterCanTalk(npc: NpcId, state: QuestState): boolean {
  if (npc !== 'linea') return true;
  const pose = lineaPose(state);
  return pose !== 'unconscious' && pose !== 'asleep';
}

function lineaCareNpcs(state: QuestState): NpcDef[] {
  const action = lineaRecovery(state);
  if (!action) return [];
  const inside: InteriorId = action === 'journal' ? 'linea' : 'clinic';
  const clinic = inside === 'clinic';
  const room = INTERIORS.find(i => i.id === inside)!;
  const at = ([x, y]: readonly [number, number]) => interiorArtPoint(room, x, y);
  // 침대 곁에는 세레나 한 사람만 오래 머물고, 에일라는 약을 준비하다 짧게 치료하러 다녀간다.
  // 리네아와 대화하는 자리는 세레나의 반대쪽(치유소는 침대 발치, 집은 침대 앞)에 두어 세 사람의 대화 자리가 겹치지 않는다.
  // 집 침대는 세로로 놓여 있다: 앉으면 발치 쪽에, 잠들면 침대 가운데에 눕는다.
  const pose = lineaPose(state) ?? action;
  const body = at(clinic ? [340, 432] : pose === 'asleep' ? [1340, 440] : [1340, 650]);
  const bedside = at(clinic ? [545, 490] : [1150, 830]);
  const patient: NpcDef = {
    ...NPCS.find(n => n.id === 'linea')!, ...body, inside, wander: undefined,
    storyAction: pose, shadow: false, labelOffset: clinic ? 75 : pose === 'asleep' ? 110 : 153,
    depthOffset: clinic ? at([340, 515]).y - body.y : pose === 'asleep' ? at([1340, 650]).y - body.y : 0,
    talkOffsetX: bedside.x - body.x, talkOffset: bedside.y - body.y,
  };
  const serenaDuty: DutyPoint[] = clinic ? [
    { ...at([430, 530]), label: '리네아 간호 중', action: 'nurse-left', facing: 'up-left', durationMs: 30000 },
    { ...at([520, 528]), label: '물수건 챙기는 중', durationMs: 0 },
    { ...at([650, 660]), label: '물수건 준비 중', action: 'wring-cloth', durationMs: 5000 },
    { ...at([520, 528]), label: '병상으로 돌아가는 중', durationMs: 0 },
  ] : [
    { ...at([1190, 610]), label: '리네아 간호 중', action: 'nurse-right', facing: 'up-right', durationMs: 30000 },
    { ...at([930, 680]), label: '물수건 준비 중', action: 'wring-cloth', durationMs: 5000 },
  ];
  const eilaDuty: DutyPoint[] = [
    { ...at(clinic ? [850, 540] : [600, 505]), label: '약초와 붕대 준비 중', facing: 'up-left', action: 'mix-herbs', durationMs: 20000 },
    { ...at(clinic ? [520, 600] : [1120, 700]), label: '리네아 치료 중', facing: clinic ? 'up-left' : 'right',
      action: clinic ? 'treat-left' : 'treat-right', durationMs: 6000 },
  ];
  const carers = (['eila', 'serena'] as const).map(id => {
    const duty = id === 'eila' ? eilaDuty : serenaDuty;
    return {
      ...NPCS.find(n => n.id === id)!, inside, wander: undefined,
      facing: duty[0].facing ?? 'down', x: duty[0].x, y: duty[0].y, talkOffset: 0, duty,
    };
  });
  return [patient, ...carers];
}

function raidPlace(id: NamedNpcId, step: number): RaidPlace | undefined {
  const move = RAID_MOVES[id];
  return move && step >= move.fromStep ? move.place : RAID_PLACES[id];
}

/** 습격 중 이 맵에 있을 사람: 그 맵의 병사들과 RAID_PLACES에서 이 맵에 있는 마을 사람들 */
function raidNpcs(base: readonly NpcDef[], map: MapId, step: number): NpcDef[] {
  const guards = base.filter((n) => isGuardId(n.id)).map((n) => ({ ...n, wander: undefined }));
  const people = NPCS.flatMap((n): NpcDef[] => {
    const place = raidPlace(n.id as NamedNpcId, step);
    if (!place || place.map !== map) return [];
    const def: NpcDef = { ...n, x: place.x, y: place.y, wander: undefined, ...(place.facing ? { facing: place.facing } : {}),
      ...(n.id === 'eila' ? { storyAction: 'mix-herbs' } : {}),
      ...(n.id === 'serena' && 'room' in place ? { storyAction: 'wring-cloth' } : {}) };
    if (n.id === 'merina') def.storyAction = 'supplies';
    if (n.id === 'rosetta') def.storyAction = 'blankets';
    if ('room' in place) {
      const at = interiorArtPoint(INTERIORS.find((i) => i.id === place.room)!, place.x, place.y);
      return [{ ...def, ...at, inside: place.room, talkOffsetX: 0, talkOffset: 0 }];
    }
    delete def.inside;
    delete def.talkOffset;
    delete def.talkOffsetX;
    return [{ ...def, area: map === 'village-north' ? 'village-north' : 'village' }];
  });
  return [...guards, ...people];
}

/**
 * 습격 뒤 마을 사람들이 맡은 일: 복구·치료·경계. 자리들을 차례로 오가며 멈춘 동안 머리 위에 하는 일을 띄운다(NpcDef.duty).
 * 루안은 부상 자세로 쉬고, 리네아와 간호자는 병실에 있으며, 가게 주인들은 가게를 다시 연다. 좌표는 옛 배치 기준(mapPoint).
 */
const duty = (label: string, ...points: Array<[number, number]>): DutyPoint[] =>
  points.map(([x, y]) => ({ ...mapPoint({ x, y }), label }));
export const AFTERMATH_DUTIES: Partial<Record<NpcId, DutyPoint[]>> = {
  herman: [...duty('피해 상황 기록 중', [1290, 600]), ...duty('복구 물자 기록 중', [1150, 1080]), ...duty('대피 주민 확인 중', [1450, 1180])]
    .map(p => ({ ...p, action: 'record', durationMs: 7000 })),
  'guard-homes-west': duty('경계 중', [980, 760], [900, 1200], [1350, 1250]),
  'guard-homes-east': duty('경계 중', [1900, 1160], [2300, 1100], [2250, 800], [1800, 800]),
  // 2장부터 남문 오른쪽 위에 페른의 수레가 서므로(story/chapterTwo.ts) 그 자리를 비켜 다닌다.
  teon: duty('남문 경계 중', [1340, 1450], [1050, 1420], [1300, 1300]),
  vernel: duty('권속 흔적 조사 중', [1200, 1330], [1350, 1250], [1140, 1410])
    .map(p => ({ ...p, action: 'inspect', facing: 'down-left', durationMs: 8000 })),
  'guard-plaza-west': duty('목재 수리 중', [900, 1180], [1120, 1280])
    .map(p => ({ ...p, action: 'repair', facing: 'up-left', durationMs: 6000 })),
  'guard-plaza-east': duty('경계 중', [1550, 930], [1700, 1250], [1250, 1250], [1250, 950]),
};

/** 맡은 일이 있으면 그 첫 자리에서 시작해 자리들을 오간다. */
function withDuty(n: NpcDef): NpcDef {
  const points = AFTERMATH_DUTIES[n.id];
  return points ? { ...n, x: points[0].x, y: points[0].y, wander: undefined, duty: points } : n;
}

export function chapterNpcs(base: readonly NpcDef[], state: QuestState, map?: MapId): NpcDef[] {
  const phase = chapterPhase(state);
  if (phase === 'raid') {
    if (map === undefined) return base.filter(n => n.id !== 'sia' && n.id !== 'linea').map(n => ({ ...n, wander: undefined }));
    const placed = raidNpcs(base, map, state['village-raid']?.step ?? 0);
    // Her rescue happens after the north-road fight. Eila starts bedside care as soon as the patient arrives.
    const care = lineaCareNpcs(state);
    return map === 'in-clinic' && care.length
      ? [...placed.filter(n => !care.some(c => c.id === n.id)), ...care] : placed;
  }
  const people = base.map(n => n.id === 'doran' && n.inside === 'smithy' ? { ...n, storyAction: 'hammer' } : n);
  // 6장: 복구된 마을. 맡은 일은 끝났고 세레나는 시온의 집, 리네아는 자기 집 침상에 있다(story/chapterSix.ts).
  if (chapterSixStarted(state)) return [...chapterSixRowenNpcs(people, map, lineaCareNpcs(state)[0], state), ...rickNpcs(state, map)];
  if (phase === 'day') {
    const knotStep0 = state['sia-knot']?.status === 'active' && (state['sia-knot'].step ?? 0) === 0;
    if (!knotStep0) return withoutPieThief(placeFestivalHosts(placeLanternMakers(people, NPCS, state, map), NPCS, state, map), state, map);
    return withoutPieThief(people.map(n => n.id === 'sia'
      ? { ...n, x: SIA_KNOT_SPOT.x, y: SIA_KNOT_SPOT.y, wander: undefined, facing: 'up' as const }
      : n), state, map);
  }
  const placed = people.filter(n => !['sia', 'linea', 'eila', 'serena'].includes(n.id)).map(n => {
    if (n.id === 'ruan') return { ...n, ...mapPoint({ x: 1080, y: 1150 }), wander: undefined };
    if (n.id === 'merina') return { ...n, wander: undefined, storyAction: 'supplies' };
    // Fold blankets on the guest side: the tall counter would hide both hands and the blanket.
    // Her feet now occupy the original conversation point, so the reachable talk spot stays unchanged.
    if (n.id === 'rosetta') return { ...n, y: n.y + (n.talkOffset ?? 0), talkOffset: 0, wander: undefined, storyAction: 'blankets' };
    return { ...n, wander: undefined };
  }).map(withDuty);
  const care = lineaCareNpcs(state).filter(n => map === undefined || map === `in-${n.inside}`);
  return placeForestPeople([...placed, ...care], state, map);
}

const SPOTS = {
  'south-watch': { id: 'story-south-watch', ...mapPoint({ x: 1180, y: 1340 }), radius: 95, markerHeight: 55 },
  'home-search': { id: 'story-home-search', ...mapPoint({ x: 415, y: 640 }), radius: 85, markerHeight: 55 },
  // 해 질 무렵 남쪽 들판: 나방이 모여 앉았던 풀숲
  'moth-nest': { id: 'story-moth-nest', x: 1787.5, y: 1229.8, radius: 95, markerHeight: 55 },
  // 습격 중 마을 북쪽: 리네아의 집 옆 골목
  'north-alley': { id: 'story-north-alley', x: LINEA_YARD.x + mapLength(120), y: LINEA_YARD.y + mapLength(70), radius: 95, markerHeight: 55 },
  // 1장 첫날 서브 퀘스트 채집·조사 지점
  wildflower: { id: 'story-wildflower', x: 1120, y: 880, radius: 95, markerHeight: 55 },
  'ancient-tablet': { id: 'story-ancient-tablet', x: 2640, y: 760, radius: 95, markerHeight: 55 },
  'silver-herb-1': { id: 'story-silver-herb-1', x: 640, y: 1320, radius: 95, markerHeight: 55 },
  'silver-herb-2': { id: 'story-silver-herb-2', x: 1580, y: 1720, radius: 95, markerHeight: 55 },
  'silver-herb-3': { id: 'story-silver-herb-3', x: 2060, y: 1120, radius: 95, markerHeight: 55 },
  'stream-pebble': { id: 'story-stream-pebble', ...mapPoint({ x: 960, y: 470 }), radius: 95, markerHeight: 55 },
  'clear-water': { id: 'story-clear-water', ...mapPoint({ x: 1760, y: 470 }), radius: 95, markerHeight: 55 },
  // 1장 메인 「셋이서 만드는 등불」의 개울가
  ...LANTERN_SPOTS,
  // 1장 메인 「숲에서 들린 소리」의 들판과 숲
  ...FOREST_SPOTS,
  // 1장 서브 「사라지는 호박파이」의 여관 부엌
  ...PIE_SPOTS,
} satisfies Record<string, Interactable>;

export function chapterSpots(state: QuestState, map: MapId): Interactable[] {
  return Object.values(SPOTS).filter((spot: Interactable) => Object.entries(state).some(([id, p]) => {
    const def = questDef(id as QuestId);
    if (isSubPaused(def, state)) return false;
    const objective = currentObjective(def, p);
    return p.status === 'active' && objective.event === 'inspect' && objective.map === map && `story-${objective.spot}` === spot.id;
  }));
}

export const INSPECTION_LINES: Record<string, DialogueLine[]> = {
  'story-south-watch': [
    { speaker: '시온', portrait: 'hero-neutral', text: '잿빛 나방이 왜 이렇게 많지? 가까이 가도 안 날아가네. …테온한테 말해 줘야겠다.' },
  ],
  'story-moth-nest': [
    { speaker: '시온', portrait: 'hero-neutral', text: '나방이 앉았던 풀이 다 바스러졌어. 불에 탄 것도 아닌데… 어, 만지니까 가루가 되네.' },
  ],
  'story-north-alley': [
    { speaker: '시온', portrait: 'hero-neutral', text: '리네아가 들고 가던 손등불이야. 깨졌어. 그 옆에… 시아 머리끈.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '둘 다 여기 있었어. 집이 바로 앞인데. …치유소로 가 보자. 에일라 선생님은 아실 거야.' },
  ],
  'story-home-search': [
    { speaker: '시온', portrait: 'hero-neutral', text: '시아야? …시아야! 문은 열려 있는데. …안 왔구나.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '리네아가 끝까지 같이 있었잖아. 뭐라도 봤을 거야. 에일라 선생님께 가 보자.' },
  ],
  'story-wildflower': [
    { speaker: '시온', portrait: 'hero-neutral', text: '찾았다, 하늘색. …리네아가 좋아하겠네. 예쁜 걸로만 꺾어 가자.' },
  ],
  'story-ancient-tablet': [
    { speaker: '시온', portrait: 'hero-neutral', text: '그냥 돌이 아니네. 이 무늬는 뭐지? 베르넬 씨가 보면 난리 나겠다.' },
  ],
  'story-silver-herb-1': [
    { speaker: '시온', portrait: 'hero-neutral', text: '이거다. 잎 끝이 은빛이네. 뿌리 안 끊어지게, 살살….' },
  ],
  'story-silver-herb-2': [
    { speaker: '시온', portrait: 'hero-neutral', text: '여기도 있네. 흙을 터니까 냄새가 꽤 좋다.' },
  ],
  'story-silver-herb-3': [
    { speaker: '시온', portrait: 'hero-neutral', text: '셋 다 캤다. 시들기 전에 에일라 선생님께 갖다드리자.' },
  ],
  'story-stream-pebble': [
    { speaker: '시온', portrait: 'hero-neutral', text: '오, 반들반들하네. 시아가 좋아하겠다.' },
  ],
  'story-clear-water': [
    { speaker: '시온', portrait: 'hero-neutral', text: '바닥 돌까지 다 보이네. 가득 담았으니까 이제 가자. …무겁다.' },
  ],
  ...LANTERN_INSPECTIONS,
  ...FOREST_INSPECTIONS,
  ...PIE_INSPECTIONS,
};

/**
 * 해 질 무렵: "해 질 무렵의 순찰"을 받은 뒤부터 축제 전야가 시작되기 전까지
 * 남쪽 들판에 잿빛 나방(소멸의 하급 권속)이 나타난다. 습격 전에 네이룬 계열을 처음 마주하는 복선이다.
 * 좌표는 남쪽 들판의 월드 픽셀 기준이다. 마을에는 몬스터를 두지 않는다.
 */
export const DUSK_MOTH_POINTS: ReadonlyArray<readonly [number, number]> = [[1229.8, 1029.6], [2145, 1086.8], [1787.5, 1401.4], [1001, 1358.5]];

export function isDusk(state: QuestState): boolean {
  return !!state['evening-patrol'] && chapterPhase(state) === 'day';
}

/** 해 질 무렵 남쪽 들판에 잿빛 나방이 남아 있는지 (쫓아내기 완료 뒤에는 사라진다). */
export function hasDuskMoths(state: QuestState): boolean {
  return isDusk(state) && state['moth-trail']?.status !== 'done';
}

/**
 * 습격 중 리네아의 집 문: 북쪽 길의 무리(step 4)를 막기 전에는 들어가지 못한다.
 * 리네아와 시아는 북쪽 집으로 피한다고 했지만 실제로는 집 옆 골목에 있었으므로(story-north-alley),
 * 문 앞에서 불러도 대답이 없고, 빈 집을 먼저 뒤지게 하지 않는다. 막혔으면 시온의 독백을, 열려 있으면 undefined.
 */
export function raidDoorBlock(state: QuestState, to: MapId): DialogueLine[] | undefined {
  if (to !== 'in-linea' || chapterPhase(state) !== 'raid') return undefined;
  const step = state['village-raid']?.step ?? 0;
  if (step >= 5) return undefined;
  const hero = (text: string): DialogueLine => ({ speaker: '시온', portrait: 'hero-neutral', text });
  return step >= 4
    ? [hero('리네아, 시아! …대답이 없어.'), hero('집 앞을 막은 저놈들부터야. 비켜!')]
    : [{ speaker: '리네아의 집', text: '문이 닫혀 있다. 안은 조용하다.' },
      hero('리네아! 시아! …대답이 없어. 어디로 피한 거야?'),
      hero('…마을에 들어온 놈들부터 막자. 그래야 찾으러 가지.')];
}

/** 광장 표지판의 시기별 대사 (습격·수습 중에 첫날 축제 리본 감상이 나오지 않게 한다). */
export function villageSignDialogue(state: QuestState): DialogueLine[] | undefined {
  const phase = chapterPhase(state);
  if (phase === 'day') return undefined;
  const header: DialogueLine = { speaker: '표지판', text: '로웬 마을 광장\n북쪽: 집들 · 남쪽: 들판 · 서쪽: 숲길 · 동쪽: 개울가' };
  const reaction = phase === 'raid'
    ? '리본이 아직 걸려 있는데… 아니, 지금은 저놈들부터다.'
    : '리본이 아직 그대로네. 리네아가 묶은 건데. …떼지 말아야지.';
  return [header, { speaker: '시온', portrait: 'hero-neutral', text: reaction }];
}

export interface RaidSpawn {
  x: number; y: number;
  key: 'corrosion-tracker' | 'corrosion-executioner' | 'ashen-moth';
  level: number;
  /** 1장 보스: 경고를 띄운 뒤 나타나고, 화면 위에 체력 막대가 따로 보인다 */
  boss?: true;
}

const inn = BUILDINGS.find((b) => b.frame === 'inn')!.door;
const tracker = (x: number, y: number): RaidSpawn => ({ x, y, key: 'corrosion-tracker', level: RAID_LEVELS.tracker });
const moth = (x: number, y: number): RaidSpawn => ({ x, y, key: 'ashen-moth', level: RAID_LEVELS.moth });
const executioner = (x: number, y: number): RaidSpawn => ({ x, y, key: 'corrosion-executioner', level: RAID_LEVELS.executioner, boss: true });
const yard = (dx: number, dy: number) => ({ x: LINEA_YARD.x + mapLength(dx), y: LINEA_YARD.y + mapLength(dy) });

/**
 * 습격의 세 무리 (꺼져 가는 등불의 전투 단계): 남쪽 입구 → 여관 앞 골목 → 마을 북쪽 길.
 * 한 무리는 차례로 나오는 몇 개의 떼(groups)로 이루어진다. 앞 떼를 다 쓰러뜨려야 다음 떼가 나온다.
 * 남쪽 입구는 추적자 다섯과 잿빛 나방 둘, 북쪽 길은 추적자 셋과 잿빛 나방 셋을 먼저 막고,
 * 그다음 1장 보스 부식의 집행자가 경고와 함께 나타난다.
 * 첫 무리는 남문에서 광장 쪽으로 밀려온다. 축제 연출의 권속도 이 지점에서 전투를 시작한다.
 */
export const SOUTH_RAID_GATE = mapPoint({ x: 1181, y: 1560 });
export const SOUTH_RAID_ENTRIES: RaidSpawn[] = [
  tracker(mapLength(1185), mapLength(1320)),
  tracker(mapLength(1090), mapLength(1370)),
  tracker(mapLength(1270), mapLength(1375)),
  tracker(mapLength(1181), mapLength(1430)),
  tracker(mapLength(1181), mapLength(1500)),
  moth(mapLength(1000), mapLength(1390)),
  moth(mapLength(1430), mapLength(1380)),
];

export const RAID_WAVES: Array<{ step: number; map: MapId; groups: RaidSpawn[][] }> = [
  { step: 0, map: 'village', groups: [SOUTH_RAID_ENTRIES] },
  { step: 2, map: 'village', groups: [[tracker(inn.x - mapLength(260), inn.y + mapLength(30)), tracker(inn.x + mapLength(180), inn.y + mapLength(40)), tracker(inn.x - mapLength(90), inn.y + mapLength(45))]] },
  { step: 4, map: 'village-north', groups: [
    [tracker(1150, 1330), tracker(1500, 1100), tracker(1100, 1650),
      moth(700, 1450), moth(1800, 1350), moth(2250, 1050)],
    [executioner(yard(380, -20).x, yard(380, -20).y)],
  ] },
];

/** 그 무리에서 쓰러뜨려야 하는 수 (퀘스트 목표 수와 같다) */
export function raidWaveSize(step: number): number {
  return RAID_WAVES.find((w) => w.step === step)?.groups.reduce((n, g) => n + g.length, 0) ?? 0;
}

/** 습격 중 이 맵에 나올 수 있는 모든 권속 (그림을 미리 읽어 두려고 쓴다). */
export function raidSpawnsAnyStep(state: QuestState, map: MapId): RaidSpawn[] {
  if (chapterPhase(state) !== 'raid') return [];
  return RAID_WAVES.filter((w) => w.map === map).flatMap((w) => w.groups.flat());
}

/**
 * 지금 나와 있어야 할 떼에서 아직 쓰러뜨리지 않은 권속. 쓰러뜨린 수(count)로 어느 떼인지 정하므로
 * 재접속해도 남은 수만 다시 배치하고, 앞 떼를 다 잡았으면 다음 떼(보스)가 나온다.
 */
export function raidSpawns(state: QuestState, map: MapId): RaidSpawn[] {
  if (chapterPhase(state) !== 'raid') return [];
  const progress = state['village-raid'];
  if (progress?.status !== 'active') return [];
  const wave = RAID_WAVES.find((w) => w.step === (progress.step ?? 0) && w.map === map);
  if (!wave) return [];
  let left = progress.count;
  for (const group of wave.groups) {
    if (left < group.length) return group.slice(left);
    left -= group.length;
  }
  return [];
}

/**
 * 습격 전 첫날, 진행 단계에 맞춰 바뀐 평소 대사. 이미 끝난 일이나 지난 시간대를 다시 말하지 않게 한다.
 */
function dayDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const done = (id: QuestId) => state[id]?.status === 'done';
  const invite = festivalInvite(npc, state);
  if (invite) return invite;
  if (npc === 'ruan') {
    if (done('ruan-forest')) return [{ speaker: '루안', portrait: 'ruan', text: '오늘은 충분하다. 저녁에 광장에서 보자.' }];
    if (done('ruan-training')) return [{ speaker: '루안', portrait: 'ruan', text: '아직 수련이 남았다. 서두르지 말고 차근차근 익혀라.' }];
  }
  if (npc === 'linea') {
    if (done('sia-knot') || done('festival-supplies')) return [{ speaker: '리네아', portrait: 'linea', text: '등불 장식은 다 끝냈어! 이제 저녁만 기다리면 돼.' }];
    if (done('ruan-training')) return [{ speaker: '리네아', portrait: 'linea', text: '수련 잘 되고 있어? 장식은 거의 다 됐어. 끝나고 이따 들러!' }];
  }
  if (npc === 'sia' && done('three-lanterns')) {
    return [{ speaker: '시아', portrait: 'sia', text: '오빠 등불은 아직 보면 안 돼! 이따 띄울 때 보여 줄게.' }];
  }
  if (npc === 'sia' && done('sia-knot')) {
    return [{ speaker: '시아', portrait: 'sia', text: '창문 끈은 단단히 묶어 놨어! 이제 등불만 띄우면 돼!' }];
  }
  if (npc === 'serena' && isDusk(state)) {
    return [{ speaker: '세레나', portrait: 'serena', text: '벌써 해가 기울었네. 잔치 곧 시작한다니까 얼른 오렴.' }];
  }
  if (npc === 'doran' && isDusk(state)) {
    return [{ speaker: '도란', portrait: 'doran', text: '해 다 졌다! 오늘은 그만하고 잔치나 가자!' }];
  }
  if (npc === 'merina' && done('evening-patrol')) {
    return [{ speaker: '메리나', portrait: 'merina', text: '들판에 이상한 나방이 돌아다닌대. 가루 맞고 몸이 무거워지면 해독 약초 씹어.' }];
  }
  if (npc === 'teon' && done('watch-report')) return [{ speaker: '테온', portrait: 'teon', text: '숲 얘기 고마워. 오늘은 눈 부릅뜨고 있을게.' }];
  return undefined;
}

export function chapterDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (npc === 'rick') return rickDialogue(state, chapterSixStarted(state));
  const phase = chapterPhase(state);
  if (phase === 'day') return dayDialogue(npc, state);
  const raidProgress = state['village-raid'];
  const raidStep = raidProgress?.status === 'ready' ? 7 : (raidProgress?.step ?? 0);
  if (npc === 'serena' && phase === 'raid' && raidStep >= 4) return [{
    speaker: '세레나', portrait: 'serena', text: raidStep >= 6
      ? '리네아 손은 엄마가 잡고 있을게. 에일라 선생님 말씀부터 듣고 와.'
      : raidStep >= 5
        ? '방금 사람들이 리네아를 업고 왔어. 그런데 시아가, 시아가 없어…. 북쪽 골목 좀 봐 줘, 시온.'
        : '엄마는 괜찮아. 물 끓이고 수건 나르는 중이야. …시아 보거든 꼭 이리 데려와.',
  }];
  if (npc === 'eila' && phase === 'raid' && raidStep >= 5) return [{
    speaker: '에일라', portrait: 'eila', text: raidStep >= 7
      ? '리네아는 내가 볼게. 루안이 많이 다쳤어. 광장에 먼저 가 보렴.'
      : '리네아가 방금 업혀 왔어. 겉은 멀쩡한데 눈을 안 떠…. 골목에 뭐가 있었는지 봐 주겠니?',
  }];
  if (npc === 'linea' && !chapterCanTalk(npc, state)) return [{ speaker: '시온', portrait: 'hero-neutral', text: '리네아? …숨은 쉬고 있는데, 불러도 안 일어나. 에일라 선생님은 뭐라고 하실까.' }];
  if (npc === 'linea' && state['missing-sia']?.status === 'active' && (state['missing-sia'].step ?? 0) === 2) {
    return [{ speaker: '시온', portrait: 'hero-neutral', text: '방금 눈을 떴어…! 선생님! 에일라 선생님!' }];
  }
  // 동료(entities/companion.ts)는 이 대사를 쓰지 않는다.
  if (npc.startsWith('companion-')) return undefined;
  if (isGuardId(npc)) {
    const guard = GUARDS.find(g => g.id === npc);
    if (!guard) return undefined;
    // 남문은 테온이 맡던 자리다. 잔치 날 밤 남문 병사들은 테온의 지휘 아래 있었고, 입구는 뚫렸다.
    const south = guard.gate === 'south';
    const text = phase === 'raid'
      ? raidStep >= 5 ? '이제 더는 안 몰려옵니다. 다친 분들부터 봐 주세요.'
        : south ? '테온 대장님이랑 막고 있는데, 너무 많습니다! 안쪽을 부탁합니다!'
          : '사람들은 이쪽으로 보내고 있습니다! 시온 씨, 조심하세요!'
      : south ? '그날 밤 남문은 테온 대장님과 저희가 지켰습니다. …막아 내지 못했어요. 대장님은 혼자 다 짊어지려 하시고요.'
        : '무너진 담장부터 메우고 있습니다. 밤에는 둘씩 돌고요. 혼자는… 다들 싫다더군요.';
    return [{ speaker: guard.name, portrait: 'soldier', text }];
  }
  const texts: Partial<Record<NpcId, string>> = {
    ruan: '조금 쉬면 낫는다. 내 걱정은 말고 네 할 일 해라.',
    linea: state['missing-sia']?.status === 'done'
      ? '시온… 내가 북쪽 골목에서 손을 안 놓았으면…. …시아, 괜찮을 거야. 그치?'
      : '시온… 시아는 찾았어? 그 아이, 혼자 있으면 안 되는데…',
    serena: '리네아 곁에는 엄마가 있을게. 시아 좀 찾아 줘. …너도 꼭 돌아오고.',
    eila: '보통 상처가 아니야. …리네아는 내가 볼게. 넌 네가 할 수 있는 걸 하렴.',
    teon: state['first-sword']?.status === 'done'
      ? '많이 나았어. 순찰도 다시 시작했고. …이번엔 아무도 안 놓쳐.'
      : '에일라 선생님이 뛰면 혼낸대. 당분간은 여기서 망이나 봐야지. …그래도 문은 안 비워.',
    herman: '집집마다 돌면서 사람 수를 세고 있네. 빠진 사람이 더 없어야 할 텐데.',
    vernel: '옛 기록에 그놈들 얘기가 있어. 「권속」이라고 부르더라. 더 찾아볼게. 리네아한테 도움이 될지도 모르잖아.',
    merina: '필요한 거 있으면 말해. 해독 약초는 아직 좀 남았어.',
    doran: '다친 사람부터 챙겨라. 부러진 건 우리가 다시 만들면 돼.',
    rosetta: '여관 문은 안 잠글 거야. 집에 못 가는 사람은 다 여기서 자면 돼.',
  };
  const raidTexts: Partial<Record<NpcId, string>> = {
    ruan: raidStep >= 5 ? '후우… 물러난 모양이구나. 나는 됐다. 북쪽 골목이랑 치유소부터 가 봐라.' : '시온, 저놈들부터 치우자! 사람들이 지나갈 길이 없다!',
    serena: '다친 사람들은 북쪽 치유소로 보내고 있어. 시온, 조심해야 해!',
    eila: '걸을 수 있으면 북쪽으로! 다친 사람은 이리 데려오고!',
    teon: raidStep >= 2 ? '윽… 남문은 내가 버틸게. 안쪽 사람들을 부탁해!' : '끝도 없이 들어와! 안쪽으로 보내면 안 돼!',
    herman: '내 집하고 치유소에 사람들을 들였네. 못 따라온 사람이 보이거든 이리 보내 주게.',
    merina: '가게에 있던 붕대랑 약초, 다 들고 왔어! 다치면 참지 말고 와!',
    doran: raidStep >= 5 ? '놈들이 물러갔나 보군. 치유소 안부터 들여다봐라!' : '치유소 문은 내가 지킨다. 너는 길을 막는 놈들을 부탁한다!',
    vernel: '저것들은 대체 뭐야…? 아이들은 내가 볼게. 너는 가!',
    rosetta: '여관은 남쪽 입구와 너무 가까워서 다들 여기로 옮겼어. 담요는 넉넉해!',
  };
  const text = (phase === 'raid' ? raidTexts : texts)[npc];
  const extra = npc === 'ruan' && pieBesideRuan(state) ? PIE_AFTER_RAID_LINES
    : phase === 'aftermath' && npc === 'linea'
      ? [{ speaker: '시온', portrait: 'hero-neutral' as const, text: state['missing-sia']?.status === 'done'
        ? '응, 분명 괜찮을 거야. 시아 씩씩하잖아. 그러니까 넌 네 몸부터 챙겨.'
        : '아직 찾는 중이야. 꼭 찾아올 테니까 너무 무리하지 말고 쉬고 있어.' }]
      : [];
  const names: Partial<Record<NpcId, string>> = { ruan: '루안', linea: '리네아', serena: '세레나', eila: '에일라', teon: '테온', rosetta: '로제타', herman: '헤르만', vernel: '베르넬', merina: '메리나', doran: '도란' };
  return text ? [{ speaker: names[npc]!, portrait: npc as NamedNpcId, text }, ...extra] : undefined;
}
