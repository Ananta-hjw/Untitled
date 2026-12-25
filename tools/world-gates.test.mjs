import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldGates } from '../src/scenes/game/systems/WorldGates.ts';
import { MAPS } from '../src/world/maps.ts';
import { WORLD_GATES_SAVE_KEY } from '../src/world/gates.ts';
import { FOREST_BRIDGE_LEVER, ROWEN_SHORTCUT_KEY, ROWEN_SHORTCUT_PROP, rowenShortcutMap } from '../src/world/rowenShortcut.ts';
import { PASS_LADDER, PASS_LADDER_BOTTOM, PASS_LADDER_BOTTOM_HINT, PASS_LADDER_KEY, PASS_LADDER_PROP, PASS_LADDER_TOP } from '../src/world/eastPass.ts';
import { ropeLadderMap } from '../src/world/ropeLadder.ts';

const passLadderMap = (map, opened) => ropeLadderMap(map, PASS_LADDER, opened);
import { FERRY_BACK_GATE_KEY, FERRY_BACK_GATE_PROP, FERRY_GATE_LATCH, SWAMP_DECK_KEY, SWAMP_DECK_PROP, SWAMP_DECK_WINCH, SWAMP_GATE_LATCH,
  ferrySwampShortcutMap } from '../src/world/ferrySwampShortcuts.ts';
import { MISSING_BRONZE_QUEST } from '../src/story/chapterTwo.ts';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

function session() {
  const data = new Map();
  return { data, get: (key) => data.get(key), set: (key, value) => { data.set(key, value); } };
}

function host(mapId, map, quests = {}, { art = true } = {}) {
  const log = [];
  const h = {
    mapId, map: { ...map }, quests, log,
    swapProp: (prop, keepDepth) => { log.push(['swap', prop.id, keepDepth]); return art; },
    applyMap: (opened, walls) => { log.push(['map', walls]); Object.assign(h.map, opened); },
    removeSpot: (spot) => log.push(['remove', spot]),
    addSpot: (spot) => log.push(['add', spot]),
    callout: (text) => log.push(['callout', text]),
    hideTalkMarker: () => log.push(['hide']),
    climb: (to) => log.push(['climb', to]),
  };
  return h;
}

const saved = (storage) => JSON.parse(storage.getItem(WORLD_GATES_SAVE_KEY)).opened;

test('처음에는 아무 지름길도 열려 있지 않고, 맵은 닫힌 모양이다', () => {
  const gates = new WorldGates(memoryStorage(), session());
  for (const key of [ROWEN_SHORTCUT_KEY, PASS_LADDER_KEY, FERRY_BACK_GATE_KEY, SWAMP_DECK_KEY]) assert.equal(gates.opened(key), false);
  assert.deepEqual(gates.mapFor('west-forest', MAPS['west-forest'], {}), rowenShortcutMap(MAPS['west-forest'], false));
  assert.deepEqual(gates.mapFor('east-pass', MAPS['east-pass'], {}), passLadderMap(MAPS['east-pass'], false));
  assert.equal(gates.opened('untitled-rpg.nothing'), false);
});

test('예전 키는 새 저장으로 옮겨지고 지워지며, 저장소가 막혀도 이번 실행 동안은 기억한다', () => {
  const storage = memoryStorage({ [ROWEN_SHORTCUT_KEY]: 'open' });
  const s = session();
  const gates = new WorldGates(storage, s);
  assert.equal(gates.opened(ROWEN_SHORTCUT_KEY), true);
  assert.equal(storage.getItem(ROWEN_SHORTCUT_KEY), null);
  assert.deepEqual(saved(storage), ['rowen-field-forest']);
  // 저장소가 없어도 session(registry)에 남은 기록을 쓴다.
  const again = new WorldGates(undefined, s);
  assert.equal(again.opened(ROWEN_SHORTCUT_KEY), true);
});

test('통나무 다리: 소품·맵·손잡이·저장·알림을 차례로 바꾼다', () => {
  const storage = memoryStorage();
  const gates = new WorldGates(storage, session());
  const h = host('west-forest', rowenShortcutMap(MAPS['west-forest'], false));
  gates.lowerForestBridge(h);
  assert.deepEqual(h.log.map(entry => entry[0]), ['swap', 'map', 'remove', 'hide', 'callout']);
  assert.deepEqual(h.log[0], ['swap', ROWEN_SHORTCUT_PROP, true]);
  assert.equal(h.log[1][1], true);
  assert.equal(h.log[2][1], FOREST_BRIDGE_LEVER);
  assert.equal(gates.opened(ROWEN_SHORTCUT_KEY), true);
  assert.deepEqual(saved(storage), ['rowen-field-forest']);
  // 손잡이가 없는 맵(이미 연 맵)에서는 아무것도 하지 않는다.
  const opened = host('west-forest', rowenShortcutMap(MAPS['west-forest'], true));
  gates.lowerForestBridge(opened);
  assert.deepEqual(opened.log, []);
});

test('그림이 없으면 열지도 저장하지도 않는다', () => {
  const storage = memoryStorage();
  const gates = new WorldGates(storage, session());
  const h = host('west-forest', rowenShortcutMap(MAPS['west-forest'], false), {}, { art: false });
  gates.lowerForestBridge(h);
  assert.deepEqual(h.log.map(entry => entry[0]), ['swap']);
  assert.equal(gates.opened(ROWEN_SHORTCUT_KEY), false);
  assert.equal(storage.getItem(WORLD_GATES_SAVE_KEY), null);
});

test('창고 뒷문은 사라진 청동 전에는 잠겨 있고, 뒤에는 열린다', () => {
  const gates = new WorldGates(memoryStorage(), session());
  const locked = host('ferry-village', MAPS['ferry-village']);
  gates.openFerrySwampShortcut(locked, FERRY_GATE_LATCH);
  assert.deepEqual(locked.log, [['callout', '모르간 창고 뒤로 이어진 문이다 · 지금은 잠겨 있다'], ['hide']]);
  const swampSide = host('reed-swamp', MAPS['reed-swamp']);
  gates.openFerrySwampShortcut(swampSide, SWAMP_GATE_LATCH);
  assert.equal(swampSide.log[0][1], '안쪽에서 빗장이 질려 있다 · 열리지 않는다');
  assert.equal(gates.opened(FERRY_BACK_GATE_KEY), false);

  const quests = { [MISSING_BRONZE_QUEST]: { status: 'done' } };
  const open = host('ferry-village', MAPS['ferry-village'], quests);
  gates.openFerrySwampShortcut(open, FERRY_GATE_LATCH);
  assert.deepEqual(open.log[0], ['swap', FERRY_BACK_GATE_PROP, true]);
  assert.equal(open.log.at(-1)[1], '창고 뒷문이 열렸다 · 갈대밭 늪 지름길 개통');
  assert.equal(gates.ferryBackGateOpened(quests), true);
  assert.equal(gates.ferryBackGateOpened({}), false);
  assert.deepEqual(gates.mapFor('reed-swamp', MAPS['reed-swamp'], quests), ferrySwampShortcutMap(MAPS['reed-swamp'], true, false));
});

test('늪 입구 데크는 퀘스트와 상관없이 열고, 뒷문 기록은 그대로 둔다', () => {
  const gates = new WorldGates(memoryStorage(), session());
  const h = host('reed-swamp', MAPS['reed-swamp']);
  gates.openFerrySwampShortcut(h, SWAMP_DECK_WINCH);
  assert.deepEqual(h.log[0], ['swap', SWAMP_DECK_PROP, true]);
  assert.equal(h.log.at(-1)[1], '나무 데크를 내렸다 · 늪 입구 지름길 개통');
  assert.equal(gates.opened(SWAMP_DECK_KEY), true);
  assert.equal(gates.opened(FERRY_BACK_GATE_KEY), false);
});

test('고갯길 사다리: 아래에서는 내릴 수 없고, 위에서 내린 뒤로는 오르내린다', () => {
  const storage = memoryStorage();
  const gates = new WorldGates(storage, session());
  const closed = host('east-pass', passLadderMap(MAPS['east-pass'], false));
  gates.useLadder(closed, false);
  assert.deepEqual(closed.log, []);
  gates.useLadder(closed, true);
  assert.deepEqual(closed.log.map(entry => entry[0]), ['swap', 'map', 'remove', 'add', 'callout', 'hide']);
  assert.deepEqual(closed.log[0], ['swap', PASS_LADDER_PROP, false]);
  assert.equal(closed.log[1][1], false);
  assert.equal(closed.log[2][1], PASS_LADDER_BOTTOM_HINT);
  assert.equal(closed.log[3][1], PASS_LADDER_BOTTOM);
  assert.equal(gates.opened(PASS_LADDER_KEY), true);
  assert.ok(closed.map.localShortcut);

  const down = host('east-pass', gates.mapFor('east-pass', MAPS['east-pass'], {}));
  gates.useLadder(down, true);
  gates.useLadder(down, false);
  assert.deepEqual(down.log, [['climb', PASS_LADDER_BOTTOM], ['climb', PASS_LADDER_TOP]]);
});
