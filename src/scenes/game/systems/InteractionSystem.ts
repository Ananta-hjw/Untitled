// 상호작용 (9단계 ③, docs/refactor-plan.md). Phaser 없이 장면이 건넨 좁은 InteractionHost로 일한다.
// 가까운 자리를 찾아 주 행동 버튼(공격 ↔ 대화·들어가기·살펴보기 …)과 머리 위 표시를 바꾸고,
// 누르면 그 자리의 일(문, 지름길, 살펴보기, 대화, 여럿 중 고르기)을 한다.
// 버튼이 무엇이 될지는 순수한 world/interactionButton.ts, 문이 잠긴 까닭은 그 doorLock이 정한다.
import type { ActionIcon } from '../../../ui/actionIcons';
import type { DialogueLine } from '../../../story/dialogues.ts';
import type { QuestState } from '../../../story/quests.ts';
import { findInteractable, talkChoices, type Interactable } from '../../../world/interactables.ts';
import { isMapId, type MapId } from '../../../world/maps.ts';
import { ABILITY_GATE_HINTS, NEEDS_SHATTER_HINT, doorLock, interactionButton } from '../../../world/interactionButton.ts';

/** 모여 있는 사람 하나: 이름표를 밝히거나 흐린다. */
export interface CrowdPerson {
  readonly spot: Interactable;
  readonly def: { readonly name: string };
  setTalkFocus(focus: 'target' | 'other' | 'none'): void;
}

export interface InteractionHost<N extends CrowdPerson> {
  readonly opening: boolean;
  readonly quests: QuestState;
  readonly mapId: MapId;
  /** 고갯길 사다리가 이미 내려와 있다 */
  readonly ladderDown: boolean;
  readonly hero: { readonly x: number; readonly y: number; readonly alive: boolean; readonly isAttacking: boolean };
  /** 회피가 아직 끝나지 않았다 */
  readonly dodging: boolean;
  /** 안개 실에 묶여 있다 */
  readonly bound: boolean;
  inCombat(): boolean;
  readonly interactables: readonly Interactable[];
  /** 싸우는 중에도 닿는 자리(안개를 잣는 자가 깨어 있을 때 섬의 종). 없으면 undefined */
  readonly combatSpot: Interactable | undefined;
  readonly people: readonly N[];

  showButton(visible: boolean): void;
  setPrimary(action: ActionIcon, label: string): void;
  hideMarker(): void;
  showMarker(target: Interactable, text: string, badge: 'exit' | 'enter' | 'talk'): void;
  /** E·Enter가 이번 프레임에 눌렸는지(누름을 쓴다) */
  talkPressed(): boolean;
  /** 주 행동 버튼·공격 키의 누름을 가져가고, 눌려 있으면 놓을 때까지 공격을 막는다 */
  takePress(): boolean;

  lowerBridge(): void;
  openSwampShortcut(target: Interactable): void;
  useLadder(fromTop: boolean): void;
  openDialogue(target: Interactable): void;
  /** 맵 연출이 다루는 물건을 쓴다 (MapStage.use) */
  act(target: Interactable): void;
  callout(text: string): void;
  pick(choices: { label: string; onPick: () => void }[]): void;
  /** 잠긴 문 앞: 입력을 비우고 버튼·표시를 숨긴 채 대사를 연다 */
  showLocked(lines: DialogueLine[]): void;
  /** 문 너머 맵으로 간다 */
  travelTo(to: MapId, at: { x: number; y: number }): void;
}

export class InteractionSystem<N extends CrowdPerson> {
  private readonly host: InteractionHost<N>;
  /** 이름표를 정리해 둔 모여 있는 사람들 */
  private crowd = new Set<N>();

  constructor(host: InteractionHost<N>) {
    this.host = host;
  }

  /** 지금 서 있는 건물 문 또는 실내 출구. 전투·회피·공격 중에는 없다. */
  doorTarget(): Interactable | undefined {
    const host = this.host, hero = host.hero;
    if (!hero.alive || hero.isAttacking || host.dodging || host.inCombat()) return undefined;
    const target = findInteractable(hero.x, hero.y, host.interactables);
    return target?.enter ? target : undefined;
  }

  /** 문·배·나가기: 잠겼으면 까닭을 보이고, 아니면 그 맵으로 간다. */
  enterDoor(target: Interactable): void {
    const enter = target.enter;
    if (!enter || !isMapId(enter.to)) return;
    const lock = doorLock(this.host.quests, this.host.mapId, enter.to);
    if (lock && 'callout' in lock) this.host.callout(lock.callout);
    else if (lock) this.host.showLocked(lock.lines);
    else this.host.travelTo(enter.to, enter.at);
  }

  /** 대상을 먼저 찾아 주 행동 버튼을 전환하고, 전투 입력을 받기 전에 상호작용을 처리한다. */
  update(): void {
    const host = this.host, hero = host.hero;
    if (host.opening) {
      host.showButton(false);
      host.hideMarker();
      host.talkPressed();
      return;
    }
    const canInteract = hero.alive && !hero.isAttacking && !host.dodging && !host.bound;
    const free = canInteract && !host.inCombat();
    const combatSpot = host.combatSpot;
    const target = free ? findInteractable(hero.x, hero.y, host.interactables)
      : canInteract && combatSpot ? findInteractable(hero.x, hero.y, [combatSpot]) : undefined;
    // 문·살펴보기 자리가 가리켜지면(문은 사각 문턱 범위로 닿는다) 사람을 고르지 않는다.
    const crowd = free && target?.id.startsWith('npc-') ? talkChoices(hero.x, hero.y, host.interactables) : [];
    this.focusCrowd(crowd, target);
    host.showButton(true);
    if (!target) {
      host.setPrimary('attack', '공격');
      host.hideMarker();
      host.talkPressed(); // 대상이 없을 때 누른 키는 버린다
      return;
    }
    const button = interactionButton(target, { quests: host.quests, ladderDown: host.ladderDown });
    host.setPrimary(button.action, button.label);
    host.showMarker(target, button.marker, button.badge);

    const pressed = host.takePress();
    const talk = host.talkPressed();
    if (!pressed && !talk) return;
    switch (button.use) {
      case 'bridge': host.lowerBridge(); break;
      case 'swamp-shortcut': host.openSwampShortcut(target); break;
      case 'ladder-top': host.useLadder(true); break;
      case 'ladder-bottom': host.useLadder(false); break;
      case 'door': this.enterDoor(target); break;
      case 'act': host.act(target); break;
      case 'needs-shatter': host.callout(NEEDS_SHATTER_HINT); break;
      case 'needs-ability': host.callout(target.needs ? ABILITY_GATE_HINTS[target.needs] : NEEDS_SHATTER_HINT); break;
      case 'inspect':
        if (target.dialogue) host.openDialogue(target);
        else host.callout(target.inspect?.text ?? '');
        break;
      case 'talk':
        if (crowd.length >= 2) {
          // 여러 사람이 모여 있으면 누구와 이야기할지 고른다(가장 가까운 사람이 첫 번째).
          host.pick(crowd.map(spot => ({
            label: host.people.find(person => person.spot === spot)?.def.name ?? '대화',
            onPick: () => host.openDialogue(spot),
          })));
        } else {
          host.openDialogue(target);
        }
        break;
    }
  }

  /** 모여 있는 사람들의 이름표: 대화 버튼이 가리키는 사람만 밝게, 나머지는 흐리게, 하는 일 표시는 숨긴다. */
  private focusCrowd(crowd: readonly Interactable[], target: Interactable | undefined): void {
    const focused = new Set<N>();
    if (crowd.length >= 2) {
      for (const spot of crowd) {
        const person = this.host.people.find(p => p.spot === spot);
        if (!person) continue;
        person.setTalkFocus(spot === target ? 'target' : 'other');
        focused.add(person);
      }
    }
    for (const person of this.crowd) if (!focused.has(person)) person.setTalkFocus('none');
    this.crowd = focused;
  }
}
