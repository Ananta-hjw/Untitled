import { barracksNight, visitorNight } from '../story/chapterElevenSteps.ts';
import { curfewNight } from '../story/chapterTwelveSteps.ts';
import { keystoneStep } from '../story/chapterThirteenSteps.ts';
import { towerNight } from '../story/chapterFourteenSteps.ts';
import { beforeDeparture, cellarOpen, cellarStep, eyeTurnActive } from '../story/chapterFifteenSteps.ts';
import { prayerRoomClosed } from '../story/chapterTenSteps.ts';
import { GRABEN_BARRACKS } from './graben.ts';
import { JORN_CELLAR } from './jornCellar.ts';
import { HOSPICE_PRAYER_ROOM, HOSPICE_WARD } from './hospiceRooms.ts';
import type { AbilityId } from '../entities/abilities.ts';
import type { ActionIcon } from '../ui/actionIcons';
import type { Interactable } from './interactables.ts';
import { isMapId, type MapId } from './maps.ts';
import type { DialogueLine } from '../story/dialogues.ts';
import type { QuestState } from '../story/quests.ts';
import { chapterCanTalk, raidDoorBlock } from '../story/chapterOne.ts';
import { ferryBackGateUnlocked, ferryNight, islandBoatBlock, warehouseDoorBlock } from '../story/chapterTwo.ts';
import { stationDoorBlock } from '../story/chapterFour.ts';
import { SHRINE_BELL_ID, SIA_APPARITION_ID } from '../story/talkPlan.ts';
import { ladderAt } from './ropeLadders.ts';
import { DRY_GULLY } from './dryGully.ts';
import { followActive, gullyNight, wardMemory } from '../story/chapterSixteenSteps.ts';
import { lilyGateDone } from '../story/chapterFive.ts';
import { WHITE_SPRING_HALL_ID } from './whiteSpringTown.ts';
import { FERRY_GATE_LATCH, SWAMP_GATE_LATCH } from './ferrySwampShortcuts.ts';

/**
 * 가까운 자리 하나에 대해 주 행동 버튼이 무엇이 되는지(9단계, docs/refactor-plan.md).
 * 아이콘(`action`), 버튼 글(`label`), 머리 위 표시 글(`marker`)과 문 표시(`badge`), 누르면 할 일(`use`).
 */
export type InteractionUse =
  | 'swamp-shortcut'  // 창고 뒷문 빗장
  | 'ladder-top' | 'ladder-bottom' // 밧줄 사다리의 위·아래 자리
  | 'door'            // 문·배·나가기 (travel)
  | 'act'             // 맵 연출의 물건 다루기 (MapStage.use)
  | 'inspect'         // 살펴보기 (대사가 없으면 알림 글만)
  | 'needs-shatter'   // 파쇄 일격으로 쳐야 하는 자리: 그 방법만 알린다
  | 'needs-ability'   // 파쇄 외 탐색 능력(도약·빛·허무)으로 열어야 하는 자리
  | 'talk';           // 대화 (여럿이 모여 있으면 고르기)

export interface InteractionButton {
  readonly action: ActionIcon;
  readonly label: string;
  readonly marker: string;
  readonly badge: 'exit' | 'enter' | 'talk';
  readonly use: InteractionUse;
}

export interface InteractionContext {
  readonly quests: QuestState;
  /** 밧줄 사다리가 이미 내려와 있다(맵의 지름길이 열렸다) */
  readonly ladderDown: boolean;
}

/** 파쇄 일격으로 쳐야 하는 자리에서 살펴보기를 누르면 띄우는 알림 */
export const NEEDS_SHATTER_HINT = '손으로는 꿈쩍도 않는다 · 기술 칸의 「파쇄」로 내려쳐 보자';

const ABILITY_GATE_MARKERS: Record<AbilityId, string> = {
  shatter: '파쇄 일격으로',
  'gap-dash': '도약 점프로',
  light: '희미한 빛으로',
  void: '허무의 힘으로',
  'origin-pulse': '근원의 울림으로',
  'time-slow': '시간 감속으로',
};

export const ABILITY_GATE_HINTS: Record<AbilityId, string> = {
  shatter: NEEDS_SHATTER_HINT,
  'gap-dash': '걸어서는 건널 수 없다 · 회피 버튼의 「도약 점프」로 뛰어넘어 보자',
  light: '어둠에 감춰진 봉인이다 · 기술 칸의 「희미한 빛」을 비춰 보자',
  void: '검붉은 결계가 막고 있다 · 기술 칸의 「허무」로 흩어 보자',
  'origin-pulse': '빛과 허무가 얽힌 이중 봉인이다 · 기술 칸의 「근원의 울림」으로 울려 보자',
  'time-slow': '찰나 만에 닫히는 석문이다 · 「근원의 울림(시간 감속)」으로 흐름을 늦춰 통과하자',
};

export function interactionButton(target: Interactable, context: InteractionContext): InteractionButton {
  const id = target.id;
  const enter = target.enter;
  const boat = enter?.boat;
  // 실내에서 바깥으로 나가는 문은 "나가기"
  const leaving = !!enter && !enter.to.startsWith('in-') && !boat && !enter.inward;
  const observingPatient = id === 'npc-linea' && !chapterCanTalk('linea', context.quests);
  const climbing = ladderAt(id);
  const swampGate = id === SWAMP_GATE_LATCH.id || id === FERRY_GATE_LATCH.id;
  const inspecting = !!target.inspect || !!target.act || !!climbing || swampGate
    || id.startsWith('story-') || id === SHRINE_BELL_ID || id === SIA_APPARITION_ID || observingPatient;
  const action: ActionIcon = leaving ? 'exit' : enter ? 'enter' : inspecting ? 'inspect'
    : id.startsWith('rest-') ? 'rest' : id.startsWith('heal-') ? 'heal' : 'talk';
  const ladderLabel = !context.ladderDown ? '사다리 내리기' : climbing?.top ? '내려가기' : '올라가기';
  const needs = target.needs;
  const needsShatter = needs === 'shatter';
  const label = target.act ? target.act.button : swampGate ? (ferryBackGateUnlocked(context.quests) ? '문 빗장 열기' : '살펴보기')
    : climbing ? ladderLabel : leaving ? '나가기' : boat ? '배 타기' : enter ? enter.button ?? '들어가기'
    : id === SHRINE_BELL_ID ? '종 울리기' : action === 'inspect' ? '살펴보기' : action === 'rest' ? '쉬기' : action === 'heal' ? '치료받기' : '대화';
  const marker = target.act ? target.act.marker : swampGate ? '창고 뒷문' : climbing ? climbing.ladder.marker
    : leaving ? '▼ 나가기' : enter ? `▲ ${enter.label}` : needs ? ABILITY_GATE_MARKERS[needs] : target.inspect?.label ?? '···';
  const use: InteractionUse = target.act ? (needsShatter ? 'needs-shatter' : needs ? 'needs-ability' : 'act') : swampGate ? 'swamp-shortcut'
    : climbing ? (climbing.top ? 'ladder-top' : 'ladder-bottom')
    : enter && isMapId(enter.to) ? 'door' : needsShatter ? 'needs-shatter' : needs ? 'needs-ability' : target.inspect ? 'inspect' : 'talk';
  return { action, label, marker, badge: leaving ? 'exit' : enter ? 'enter' : 'talk', use };
}

/** 문을 지날 수 없는 까닭: 알림 글 한 줄(`callout`) 또는 대사(`lines`). 지날 수 있으면 undefined. */
export type DoorLock = { readonly callout: string } | { readonly lines: DialogueLine[] };

export function doorLock(quests: QuestState, from: MapId, to: MapId): DoorLock | undefined {
  if (from === 'ferry-village' && ferryNight(quests)) return { callout: '한밤중이다. 강가의 종소리부터 확인하자' };
  if (to === WHITE_SPRING_HALL_ID && !lilyGateDone(quests)) return { callout: '치유원 방문을 마친 뒤 성읍 관청에 들어갈 수 있다' };
  // 10장 메인 2: 치료하는 밤에는 기도실이 닫혀 있고, 시온도 병실을 떠나지 않는다.
  if (prayerRoomClosed(quests) && from === HOSPICE_WARD) {
    if (to === HOSPICE_PRAYER_ROOM) return { callout: '문틈으로 흰 빛이 샌다. 지금은 열면 안 된다' };
    if (to === 'white-spring-hospice') return { callout: '리네아가 치료받는 밤이다. 멀리 갈 수 없다' };
  }
  // 11장 메인 1: 모두 잠든 밤에는 병실과 약초실만 오간다.
  if (visitorNight(quests) && from === HOSPICE_WARD && (to === HOSPICE_PRAYER_ROOM || to === 'white-spring-hospice')) {
    return { callout: '다들 잠들었다. 리네아 곁으로 돌아가자' };
  }
  // 11장 메인 3: 숙소에서 보내는 첫 밤에는 이리스와 이야기를 마칠 때까지 나가지 않는다.
  if (barracksNight(quests) && from === GRABEN_BARRACKS) return { callout: '밤이 깊었다. 이리스가 창가에서 부른다' };
  // 12장 메인 3: 통금 순찰 밤에는 숙소에 들어가지 않고 종탑 거리를 마저 살핀다.
  if (curfewNight(quests) && to === GRABEN_BARRACKS) return { callout: '통금 순찰 중이다. 종탑 거리로 돌아가자' };
  if (towerNight(quests) && to === GRABEN_BARRACKS) return { callout: '이리스가 종탑에서 기다린다' };
  // 15장: 떠날 채비를 하는 새벽의 숙소, 해받이 마을의 지하 창고
  if (beforeDeparture(quests) && from === GRABEN_BARRACKS) return { callout: '카이렌과 이리스가 떠날 채비를 마쳤다' };
  if (to === JORN_CELLAR && !cellarOpen(quests)) return { callout: '자물쇠가 셋이나 채워져 있다' };
  if (to === JORN_CELLAR && cellarStep(quests) === undefined) return { callout: '이리스가 문 앞에서 숨을 고르고 있다' };
  if (to === JORN_CELLAR && eyeTurnActive(quests)) return { callout: '사람들이 나설 참이다. 밭의 거울부터 살피자' };
  if (from === JORN_CELLAR && (cellarStep(quests) ?? Infinity) < 2) return { callout: '아직 이야기가 남았다' };
  // 16장: 며칠 전의 병실, 마른 물골의 밤
  if (wardMemory(quests) && from === HOSPICE_WARD) return { callout: '리네아의 창가다' };
  if (gullyNight(quests) && from === DRY_GULLY) return { callout: followActive(quests) ? '떼를 놓치면 안 된다. 그늘을 따라가자' : '여기까지 왔다. 이리스와 끝까지 가 보자' };
  // 13장 메인 2: 금 간 벽을 깬 직후에는 석공과 먼저 이야기하고 함께 옛 갱도에 들어간다.
  if (to === 'old-mine' && keystoneStep(quests) === 6) return { callout: '석공과 먼저 이야기하고 함께 들어가자' };
  const lines = raidDoorBlock(quests, to) ?? warehouseDoorBlock(quests, to) ?? islandBoatBlock(quests, from, to) ?? stationDoorBlock(quests, to);
  return lines ? { lines } : undefined;
}
