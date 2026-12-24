import type { ActionIcon } from '../ui/actionIcons';
import type { Interactable } from './interactables.ts';
import { isMapId, type MapId } from './maps.ts';
import type { DialogueLine } from '../story/dialogues.ts';
import type { QuestState } from '../story/quests.ts';
import { chapterCanTalk, raidDoorBlock } from '../story/chapterOne.ts';
import { ferryBackGateUnlocked, ferryNight, islandBoatBlock, warehouseDoorBlock } from '../story/chapterTwo.ts';
import { stationDoorBlock } from '../story/chapterFour.ts';
import { SHRINE_BELL_ID, SIA_APPARITION_ID } from '../story/talkPlan.ts';
import { FOREST_BRIDGE_LEVER } from './rowenShortcut.ts';
import { PASS_LADDER_BOTTOM, PASS_LADDER_TOP } from './eastPass.ts';
import { lilyGateDone } from '../story/chapterFive.ts';
import { WHITE_SPRING_HALL_ID } from './whiteSpringTown.ts';
import { FERRY_GATE_LATCH, SWAMP_DECK_WINCH, SWAMP_GATE_LATCH } from './ferrySwampShortcuts.ts';

/**
 * 가까운 자리 하나에 대해 주 행동 버튼이 무엇이 되는지(9단계, docs/refactor-plan.md).
 * 아이콘(`action`), 버튼 글(`label`), 머리 위 표시 글(`marker`)과 문 표시(`badge`), 누르면 할 일(`use`).
 */
export type InteractionUse =
  | 'bridge'          // 통나무 다리 내리기
  | 'swamp-shortcut'  // 창고 뒷문 빗장·나무 데크
  | 'ladder-top' | 'ladder-bottom' // 고개 쉼터 사다리의 위·아래 자리
  | 'door'            // 문·배·나가기 (travel)
  | 'act'             // 맵 연출의 물건 다루기 (MapStage.use)
  | 'inspect'         // 살펴보기 (대사가 없으면 알림 글만)
  | 'needs-shatter'   // 파쇄 일격으로 쳐야 하는 자리: 그 방법만 알린다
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
  /** 고갯길 사다리가 이미 내려와 있다(맵의 지름길이 열렸다) */
  readonly ladderDown: boolean;
}

/** 파쇄 일격으로 쳐야 하는 자리에서 살펴보기를 누르면 띄우는 알림 */
export const NEEDS_SHATTER_HINT = '손으로는 꿈쩍도 않는다 · 기술 칸의 「파쇄」로 내려쳐 보자';

export function interactionButton(target: Interactable, context: InteractionContext): InteractionButton {
  const id = target.id;
  const enter = target.enter;
  const boat = enter?.boat;
  // 실내에서 바깥으로 나가는 문은 "나가기"
  const leaving = !!enter && !enter.to.startsWith('in-') && !boat && !enter.inward;
  const observingPatient = id === 'npc-linea' && !chapterCanTalk('linea', context.quests);
  const bridgeLever = id === FOREST_BRIDGE_LEVER.id;
  const passLadder = id === PASS_LADDER_TOP.id || id === PASS_LADDER_BOTTOM.id;
  const swampGate = id === SWAMP_GATE_LATCH.id || id === FERRY_GATE_LATCH.id;
  const swampDeck = id === SWAMP_DECK_WINCH.id;
  const inspecting = !!target.inspect || !!target.act || bridgeLever || passLadder || swampGate || swampDeck
    || id.startsWith('story-') || id === SHRINE_BELL_ID || id === SIA_APPARITION_ID || observingPatient;
  const action: ActionIcon = leaving ? 'exit' : enter ? 'enter' : inspecting ? 'inspect'
    : id.startsWith('rest-') ? 'rest' : id.startsWith('heal-') ? 'heal' : 'talk';
  const ladderLabel = !context.ladderDown ? '사다리 내리기' : id === PASS_LADDER_TOP.id ? '내려가기' : '올라가기';
  const label = target.act ? target.act.button : swampGate ? (ferryBackGateUnlocked(context.quests) ? '문 빗장 열기' : '살펴보기') : swampDeck ? '데크 내리기'
    : passLadder ? ladderLabel : bridgeLever ? '다리 내리기' : leaving ? '나가기' : boat ? '배 타기' : enter ? '들어가기'
    : id === SHRINE_BELL_ID ? '종 울리기' : action === 'inspect' ? '살펴보기' : action === 'rest' ? '쉬기' : action === 'heal' ? '치료받기' : '대화';
  const marker = target.act ? target.act.marker : swampGate ? '창고 뒷문' : swampDeck ? '나무 데크' : passLadder ? '쉼터 사다리' : bridgeLever ? '통나무 다리'
    : leaving ? '▼ 나가기' : enter ? `▲ ${enter.label}` : target.needs === 'shatter' ? '파쇄 일격으로' : target.inspect?.label ?? '···';
  const use: InteractionUse = target.act ? 'act' : bridgeLever ? 'bridge' : swampGate || swampDeck ? 'swamp-shortcut'
    : passLadder ? (id === PASS_LADDER_TOP.id ? 'ladder-top' : 'ladder-bottom')
    : enter && isMapId(enter.to) ? 'door' : target.needs === 'shatter' ? 'needs-shatter' : target.inspect ? 'inspect' : 'talk';
  return { action, label, marker, badge: leaving ? 'exit' : enter ? 'enter' : 'talk', use };
}

/** 문을 지날 수 없는 까닭: 알림 글 한 줄(`callout`) 또는 대사(`lines`). 지날 수 있으면 undefined. */
export type DoorLock = { readonly callout: string } | { readonly lines: DialogueLine[] };

export function doorLock(quests: QuestState, from: MapId, to: MapId): DoorLock | undefined {
  if (from === 'ferry-village' && ferryNight(quests)) return { callout: '한밤중이다. 강가의 종소리부터 확인하자' };
  if (to === WHITE_SPRING_HALL_ID && !lilyGateDone(quests)) return { callout: '치유원 방문을 마친 뒤 성읍 관청에 들어갈 수 있다' };
  const lines = raidDoorBlock(quests, to) ?? warehouseDoorBlock(quests, to) ?? islandBoatBlock(quests, from, to) ?? stationDoorBlock(quests, to);
  return lines ? { lines } : undefined;
}
