import type { SaveStorage } from '../../../entities/saveData.ts';
import type { QuestState } from '../../../story/quests.ts';
import { ferryBackGateUnlocked } from '../../../story/chapterTwo.ts';
import { MAPS, type GameMap, type MapId, type Point } from '../../../world/maps.ts';
import type { Interactable } from '../../../world/interactables.ts';
import type { VillageProp } from '../../../world/villageLayout.ts';
import { ropeLadderMap } from '../../../world/ropeLadder.ts';
import { ladderOn } from '../../../world/ropeLadders.ts';
import { FERRY_BACK_GATE_KEY, FERRY_BACK_GATE_PROP, FERRY_GATE_LATCH, ferrySwampShortcutMap, SWAMP_DECK_KEY, SWAMP_DECK_PROP,
  SWAMP_GATE_LATCH } from '../../../world/ferrySwampShortcuts.ts';
import { FOREST_BRIDGE_LEVER, ROWEN_SHORTCUT_KEY, ROWEN_SHORTCUT_PROP, rowenShortcutMap } from '../../../world/rowenShortcut.ts';
import { ABILITY_SAVE_KEY, parseAbilities, type AbilityId } from '../../../entities/abilities.ts';
import { HIDDEN_GATES, LEGACY_GATE_KEYS, WORLD_GATES_SAVE_KEY, crackedWallMap, emptyWorldGates, gateOpened, migrateLegacyGates, openGate, parseWorldGates,
  serializeWorldGates, type WorldGateState } from '../../../world/gates.ts';

/** 저장소가 막혀도 이번 실행 동안 열림 기록을 기억해 두는 곳 (장면의 registry) */
export interface GateSession {
  get(key: string): unknown;
  set(key: string, value: unknown): unknown;
}

/** 지름길을 열 때 장면이 해 주는 일. Phaser는 장면 쪽에만 있다. */
export interface WorldGatesHost {
  readonly mapId: MapId;
  readonly map: GameMap;
  readonly quests: QuestState;
  /** 놓인 소품의 그림을 열린 그림으로 바꾼다. 그 그림이 맵에 없으면 false (아무것도 바꾸지 않는다) */
  swapProp(prop: VillageProp, keepDepth: boolean): boolean;
  /** 열린 맵을 지금 맵에 덮어쓴다. walls: 장애물·길 찾기·월드맵 출구까지 다시 만든다 */
  applyMap(opened: GameMap, walls: boolean): void;
  removeSpot(spot: Interactable): void;
  addSpot(spot: Interactable): void;
  callout(text: string): void;
  hideTalkMarker(): void;
  /** 화면을 어둡게 하고 같은 맵의 다른 자리로 옮긴다(사다리 오르내리기) */
  climb(destination: Point): void;
}

/**
 * 지름길·사다리·창고 뒷문과 금 간 벽 (12단계 ①, docs/metroidvania-design.md 6-2).
 * 열림 기록(`untitled-rpg.world-gates`)을 읽고 쓰고, 맵을 열린 모양으로 고르고, 손잡이를 당기면 연다.
 * 그림 바꾸기·장애물 다시 만들기·화면 어둡게 하기는 WorldGatesHost가 한다.
 */
export class WorldGates {
  private state: WorldGateState;
  private readonly storage: SaveStorage | undefined;
  private readonly session: GateSession;

  constructor(storage: SaveStorage | undefined, session: GateSession) {
    this.storage = storage;
    this.session = session;
    this.state = this.load();
  }

  get gates(): WorldGateState {
    return this.state;
  }

  /** key는 각 지름길 모듈의 예전 저장 키다(world/gates.ts의 LEGACY_GATE_KEYS가 항목 id로 바꾼다). */
  opened(key: string): boolean {
    const id = LEGACY_GATE_KEYS[key];
    return !!id && gateOpened(this.state, id);
  }

  /** 창고 뒷문이 열려 있는지: 열어 둔 기록이 있어도 퀘스트 11 "사라진 청동" 전이면 닫힌 것으로 본다. */
  ferryBackGateOpened(quests: QuestState): boolean {
    return ferryBackGateUnlocked(quests) && this.opened(FERRY_BACK_GATE_KEY);
  }

  /** 맵에 들어올 때 이미 연 지름길을 연 모양으로 고른다. */
  mapFor(mapId: MapId, map: GameMap, quests: QuestState): GameMap {
    map = this.withWalls(map);
    const ladder = ladderOn(mapId);
    if (ladder) return ropeLadderMap(map, ladder, this.opened(ladder.key));
    if (mapId === 'ferry-village' || mapId === 'reed-swamp') {
      return ferrySwampShortcutMap(map, this.ferryBackGateOpened(quests), this.opened(SWAMP_DECK_KEY));
    }
    return rowenShortcutMap(map, this.opened(ROWEN_SHORTCUT_KEY));
  }

  /** 서쪽 숲의 통나무 다리 */
  lowerForestBridge(host: WorldGatesHost): void {
    if (!host.map.interactables.includes(FOREST_BRIDGE_LEVER)) return;
    const opened = rowenShortcutMap(this.withWalls(MAPS['west-forest']), true);
    if (!this.openPassage(host, opened, ROWEN_SHORTCUT_PROP, FOREST_BRIDGE_LEVER, ROWEN_SHORTCUT_KEY)) return;
    host.callout('통나무 다리를 내렸다 · 남쪽 들판 지름길 개통');
  }

  /** 모르간 창고 뒷문(양쪽 빗장)과 늪 입구 나무 데크 */
  openFerrySwampShortcut(host: WorldGatesHost, lever: Interactable): void {
    const gate = lever === SWAMP_GATE_LATCH || lever === FERRY_GATE_LATCH;
    if (gate && !ferryBackGateUnlocked(host.quests)) {
      host.callout(lever === FERRY_GATE_LATCH
        ? '모르간 창고 뒤로 이어진 문이다 · 지금은 잠겨 있다'
        : '안쪽에서 빗장이 질려 있다 · 열리지 않는다');
      host.hideTalkMarker();
      return;
    }
    const fromFerry = host.mapId === 'ferry-village';
    const baseMap = fromFerry ? MAPS['ferry-village'] : MAPS['reed-swamp'];
    const opened = ferrySwampShortcutMap(baseMap, gate || this.ferryBackGateOpened(host.quests),
      !gate || this.opened(SWAMP_DECK_KEY));
    const key = gate ? FERRY_BACK_GATE_KEY : SWAMP_DECK_KEY;
    const prop = gate ? FERRY_BACK_GATE_PROP : SWAMP_DECK_PROP;
    if (!this.openPassage(host, opened, prop, lever, key)) return;
    host.callout(gate
      ? (fromFerry ? '창고 뒷문이 열렸다 · 갈대밭 늪 지름길 개통' : '창고 뒷문이 열렸다 · 물안개 나루 지름길 개통')
      : '나무 데크를 내렸다 · 늪 입구 지름길 개통');
  }

  /** 밧줄 사다리: 처음에는 위에서 내리고, 내린 뒤로는 위아래를 오간다. */
  useLadder(host: WorldGatesHost, fromTop: boolean): void {
    const ladder = ladderOn(host.mapId);
    if (!ladder) return;
    if (host.map.localShortcut) {
      host.climb(fromTop ? ladder.bottom : ladder.top);
      return;
    }
    if (!fromTop) return;
    const opened = ropeLadderMap(this.withWalls(MAPS[ladder.mapId]), ladder, true);
    const artwork = opened.props.find(prop => prop.id === ladder.propId);
    if (!artwork?.texture || !host.swapProp(artwork, false)) return;
    host.applyMap(opened, false);
    host.removeSpot(ladder.bottomHint);
    host.addSpot(ladder.bottom);
    this.open(ladder.key);
    host.callout(ladder.openedText);
    host.hideTalkMarker();
  }

  /** 파쇄 일격으로 금 간 벽을 깬다: 벽 그림이 열린 그림으로 바뀌고 그 자리가 굴로 들어가는 자리가 된다. 벽이 아니면 false */
  breakWall(host: WorldGatesHost, spot: Interactable): boolean {
    return this.openAbilityGate(host, spot, 'shatter');
  }

  /** 탐색 능력으로 막힌 문을 연다(파쇄 일격·도약 점프·희미한 빛·허무 공용). 열리지 않으면 false */
  openAbilityGate(host: WorldGatesHost, spot: Interactable, ability: AbilityId): boolean {
    const wall = HIDDEN_GATES.find(gate => gate.id === spot.id && gate.needs === ability && spot.needs === ability);
    if (!wall || gateOpened(this.state, wall.id)) return false;
    const prop = host.map.props.find(p => p.id === wall.id);
    if (!prop) return false;
    this.remember(wall.id);
    const opened = crackedWallMap(host.map, this.state, this.ownedAbilities());
    host.swapProp(opened.props.find(p => p.id === wall.id)!, true);
    host.applyMap(opened, false);
    host.removeSpot(spot);
    host.addSpot(opened.interactables.find(s => s.id === wall.id)!);
    const note: Record<AbilityId, string> = {
      shatter: '벽이 무너졌다 · 너머로 길이 나 있다',
      'gap-dash': '틈 너머 발판이 눈에 들어왔다 · 건너갈 수 있다',
      light: '희미한 빛이 숨겨진 문을 드러냈다',
      void: '검붉은 결계가 끊어지며 길이 열렸다',
    };
    host.callout(note[ability]);
    host.hideTalkMarker();
    return true;
  }

  private ownedAbilities(): Set<AbilityId> {
    try { return parseAbilities(this.storage?.getItem(ABILITY_SAVE_KEY) ?? null); } catch { return new Set(); }
  }

  private withWalls(map: GameMap): GameMap {
    return crackedWallMap(map, this.state, this.ownedAbilities());
  }

  /** 막혀 있던 길을 연다: 소품 그림, 맵(출구·장애물), 손잡이 자리, 저장. 그림이 없으면 false */
  private openPassage(host: WorldGatesHost, opened: GameMap, propId: string, lever: Interactable, key: string): boolean {
    const artwork = opened.props.find(prop => prop.id === propId);
    if (!artwork?.texture || !host.swapProp(artwork, true)) return false;
    host.applyMap(opened, true);
    host.removeSpot(lever);
    this.open(key);
    host.hideTalkMarker();
    return true;
  }

  private open(key: string): void {
    const id = LEGACY_GATE_KEYS[key];
    if (id) this.remember(id);
  }

  private remember(id: string): void {
    this.state = openGate(this.state, id);
    this.session.set(WORLD_GATES_SAVE_KEY, this.state);
    try { this.storage?.setItem(WORLD_GATES_SAVE_KEY, serializeWorldGates(this.state)); } catch { /* 이번 실행 동안만 기억한다 */ }
  }

  /**
   * 열림 기록을 읽는다. 저장소가 막혀도 이번 실행 동안은 session에 남은 것을 쓴다.
   * 예전에 지름길마다 따로 쓰던 키가 있으면 새 저장으로 옮기고 지운다.
   */
  private load(): WorldGateState {
    const session = this.session.get(WORLD_GATES_SAVE_KEY) as WorldGateState | undefined;
    let state = session ?? emptyWorldGates();
    try {
      if (!session) state = parseWorldGates(this.storage?.getItem(WORLD_GATES_SAVE_KEY) ?? null);
      const migrated = migrateLegacyGates(state, key => this.storage?.getItem(key) ?? null);
      if (migrated.removeKeys.length) {
        state = migrated.state;
        this.storage?.setItem(WORLD_GATES_SAVE_KEY, serializeWorldGates(state));
        for (const key of migrated.removeKeys) this.storage?.removeItem(key);
      }
    } catch {
      // 저장소가 막혀 있으면 지금 가진 것만 쓴다.
    }
    this.session.set(WORLD_GATES_SAVE_KEY, state);
    return state;
  }
}
