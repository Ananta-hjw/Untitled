import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldGates } from '../src/scenes/game/systems/WorldGates.ts';
import { MAPS } from '../src/world/maps.ts';
import { WORLD_GATES_SAVE_KEY } from '../src/world/gates.ts';
import { GORGE_LADDER, GORGE_LADDER_BOTTOM, GORGE_LADDER_TOP } from '../src/world/pilgrimGorge.ts';
import { ropeLadderMap } from '../src/world/ropeLadder.ts';
import { FERRY_BACK_GATE_KEY, FERRY_BACK_GATE_PROP, FERRY_GATE_LATCH, SWAMP_GATE_LATCH,
  ferrySwampShortcutMap } from '../src/world/ferrySwampShortcuts.ts';
import { MISSING_BRONZE_QUEST } from '../src/story/chapterTwo.ts';

const gorgeLadderMap = (map, opened) => ropeLadderMap(map, GORGE_LADDER, opened);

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
  for (const key of [FERRY_BACK_GATE_KEY, GORGE_LADDER.key]) assert.equal(gates.opened(key), false);
  assert.deepEqual(gates.mapFor('pilgrim-gorge', MAPS['pilgrim-gorge'], {}), gorgeLadderMap(MAPS['pilgrim-gorge'], false));
  assert.equal(gates.opened('untitled-rpg.nothing'), false);
});

test('예전 키는 새 저장으로 옮겨지고 지워지며, 저장소가 막혀도 이번 실행 동안은 기억한다', () => {
  const storage = memoryStorage({ [FERRY_BACK_GATE_KEY]: 'open' });
  const s = session();
  const gates = new WorldGates(storage, s);
  assert.equal(gates.opened(FERRY_BACK_GATE_KEY), true);
  assert.equal(storage.getItem(FERRY_BACK_GATE_KEY), null);
  assert.deepEqual(saved(storage), ['ferry-back-gate']);
  // 저장소가 없어도 session(registry)에 남은 기록을 쓴다.
  const again = new WorldGates(undefined, s);
  assert.equal(again.opened(FERRY_BACK_GATE_KEY), true);
});

test('그림이 없으면 열지도 저장하지도 않는다', () => {
  const storage = memoryStorage();
  const gates = new WorldGates(storage, session());
  const quests = { [MISSING_BRONZE_QUEST]: { status: 'done' } };
  const h = host('ferry-village', ferrySwampShortcutMap(MAPS['ferry-village'], false), quests, { art: false });
  gates.openFerrySwampShortcut(h, FERRY_GATE_LATCH);
  assert.deepEqual(h.log.map(entry => entry[0]), ['swap']);
  assert.equal(gates.opened(FERRY_BACK_GATE_KEY), false);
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
  assert.deepEqual(gates.mapFor('reed-swamp', MAPS['reed-swamp'], quests), ferrySwampShortcutMap(MAPS['reed-swamp'], true));
});

test('순례 협곡 사다리: 아래에서는 내릴 수 없고, 위에서 내린 뒤로는 오르내린다', () => {
  const storage = memoryStorage();
  const gates = new WorldGates(storage, session());
  const closed = host('pilgrim-gorge', gorgeLadderMap(MAPS['pilgrim-gorge'], false));
  gates.useLadder(closed, false);
  assert.deepEqual(closed.log, []);
  gates.useLadder(closed, true);
  assert.deepEqual(closed.log.map(entry => entry[0]), ['swap', 'map', 'remove', 'add', 'callout', 'hide']);
  assert.deepEqual(closed.log[0], ['swap', GORGE_LADDER.propId, false]);
  assert.equal(closed.log[1][1], false);
  assert.equal(closed.log[2][1], GORGE_LADDER.bottomHint);
  assert.equal(closed.log[3][1], GORGE_LADDER_BOTTOM);
  assert.equal(gates.opened(GORGE_LADDER.key), true);
  assert.ok(closed.map.localShortcut);

  const down = host('pilgrim-gorge', gates.mapFor('pilgrim-gorge', MAPS['pilgrim-gorge'], {}));
  gates.useLadder(down, true);
  gates.useLadder(down, false);
  assert.deepEqual(down.log, [['climb', GORGE_LADDER_BOTTOM], ['climb', GORGE_LADDER_TOP]]);
});
