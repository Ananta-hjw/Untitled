import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ABILITIES, ABILITY_NAMES, learnAbility, parseAbilities, serializeAbilities } from '../src/entities/abilities.ts';
import {
  HIDDEN_GATES, LEGACY_GATE_KEYS, SHORTCUT_GATES, emptyWorldGates, gateOpened, migrateLegacyGates,
  openGate, parseWorldGates, serializeWorldGates,
} from '../src/world/gates.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { HIDDEN_CAVES } from '../src/world/hiddenCaves.ts';
import { findInteractable } from '../src/world/interactables.ts';
import { WorldGates } from '../src/scenes/game/systems/WorldGates.ts';

test('탐색 능력 넷은 처음에 하나도 없고, 저장했다 불러와도 얻은 것만 남으며 모르는 값은 버린다', () => {
  assert.deepEqual([...parseAbilities(null)], []);
  assert.equal(ABILITIES.length, 4);
  for (const id of ABILITIES) assert.ok(ABILITY_NAMES[id]);
  // 정체를 알기 전이라 화면 이름에 이오르하·눈물을 쓰지 않는다.
  for (const name of Object.values(ABILITY_NAMES)) assert.doesNotMatch(name, /이오르하|눈물|태초/);
  const owned = learnAbility(new Set(), 'shatter');
  assert.equal(learnAbility(owned, 'shatter'), owned, '이미 얻은 능력은 같은 집합');
  const raw = serializeAbilities(learnAbility(owned, 'gap-dash'));
  assert.deepEqual([...parseAbilities(raw)], ['gap-dash', 'shatter']);
  assert.deepEqual([...parseAbilities('{"version":1,"owned":["shatter","fly"]}')], ['shatter']);
  assert.deepEqual([...parseAbilities('{"version":9,"owned":["shatter"]}')], []);
  assert.deepEqual([...parseAbilities('깨짐')], []);
});

test('숨은 문 14곳은 4대 탐색 능력으로 나뉘고, 모르는 id는 열지 않는다', () => {
  assert.equal(HIDDEN_GATES.length, 14);
  const byAbility = new Map();
  for (const item of HIDDEN_GATES) byAbility.set(item.needs, (byAbility.get(item.needs) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries(byAbility), { shatter: 5, 'gap-dash': 3, light: 3, void: 3 });
  const artDir = path.resolve(import.meta.dirname, '../src/assets/maps/cracked-walls');
  for (const { id } of HIDDEN_GATES) {
    assert.ok(fs.existsSync(path.join(artDir, `${id}-closed.webp`)), `${id}-closed.webp`);
    assert.ok(fs.existsSync(path.join(artDir, `${id}-open.webp`)), `${id}-open.webp`);
  }
  const state = openGate(emptyWorldGates(), 'rowen-field-forest');
  assert.ok(gateOpened(state, 'rowen-field-forest'));
  assert.equal(openGate(state, 'rowen-field-forest'), state, '이미 열린 곳은 같은 상태');
  assert.equal(openGate(state, 'nowhere'), state, '모르는 id는 열지 않는다');
});

test('열림 기록은 하나의 저장에 남고, 깨진 값과 모르는 항목은 버린다', () => {
  const state = openGate(emptyWorldGates(), 'east-pass-ladder');
  const back = parseWorldGates(serializeWorldGates(state));
  assert.ok(gateOpened(back, 'east-pass-ladder'));
  const dirty = parseWorldGates(JSON.stringify({ version: 1, opened: ['east-pass-ladder', 'nowhere', 3] }));
  assert.deepEqual([...dirty.opened], ['east-pass-ladder']);
  assert.deepEqual(parseWorldGates('깨짐'), emptyWorldGates());
  assert.deepEqual(parseWorldGates('{"version":2,"opened":["east-pass-ladder"]}'), emptyWorldGates());
});

test('세 금 간 벽 원화는 맵에 들어올 때 각 벽의 열림 기록을 따른다', () => {
  for (const { id } of HIDDEN_GATES) {
    const map = Object.values(MAPS).find(map => map.props.some(prop => prop.id === id));
    const closed = new WorldGates(undefined, new Map()).mapFor(map.id, map, {});
    const session = new Map([['untitled-rpg.world-gates', openGate(emptyWorldGates(), id)]]);
    const opened = new WorldGates(undefined, session).mapFor(map.id, map, {});
    const closedProp = closed.props.find(prop => prop.id === id);
    assert.equal(closedProp.texture, `${id}-closed`);
    assert.deepEqual(opened.props.find(prop => prop.id === id), { ...closedProp, texture: `${id}-open` });
    assert.deepEqual(opened.obstacles, closed.obstacles);
    assert.deepEqual(opened.exits, closed.exits);
  }
});

test('숨은 문 14곳: 배우기 전에는 살펴보기만 하고, 능력을 얻으면 여는 자리, 연 뒤에는 굴로 들어가는 자리가 된다', () => {
  for (const { id, needs } of HIDDEN_GATES) {
    const map = Object.values(MAPS).find(m => m.props.some(prop => prop.id === id));
    assert.ok(map, `맵에 원화가 없다: ${id}`);
    const spotOf = m => m.interactables.find(spot => spot.id === id);
    const saved = new Map([['untitled-rpg.abilities', serializeAbilities(learnAbility(new Set(), needs))]]);
    const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) };
    assert.equal(spotOf(new WorldGates(undefined, new Map()).mapFor(map.id, map, {})).needs, undefined);
    const gates = new WorldGates(storage, new Map()), here = gates.mapFor(map.id, map, {}), spot = spotOf(here);
    assert.equal(spot.needs, needs);
    const log = [];
    const host = { map: here, swapProp: prop => log.push(prop.texture), applyMap: opened => { host.map = opened; }, removeSpot: s => log.push(s === spot),
      addSpot: s => log.push(s.enter.to), callout() {}, hideTalkMarker() {} };
    assert.equal(gates.openAbilityGate(host, { ...spot, id: 'story-elsewhere' }, needs), false);
    const wrong = ABILITIES.find(a => a !== needs);
    assert.equal(gates.openAbilityGate(host, spot, wrong), false, `${id}는 다른 능력으로 열리지 않는다`);
    assert.equal(gates.openAbilityGate(host, spot, needs), true);
    const cave = HIDDEN_CAVES.find(c => c.wall === id);
    assert.deepEqual(log, [`${id}-open`, true, cave.id]);
    assert.equal(cave.outside.map, map.id);
    // 다시 들어와도 열려 있고, 굴에서 나오면 문 앞에 선다.
    const again = spotOf(new WorldGates(storage, new Map()).mapFor(map.id, map, {}));
    assert.deepEqual([again.enter.to, again.needs, again.inspect], [cave.id, undefined, undefined]);
    const back = MAPS[cave.id].interactables[0].enter;
    assert.equal(back.to, map.id);
    assert.ok(Math.hypot(back.at.x - again.x, back.at.y - again.y) < 260, id);
    assert.equal(findInteractable(back.at.x, back.at.y, [again]), undefined, `나오자마자 다시 들어가지 않는다: ${id}`);
    assert.ok(walkable(map, back.at.x, back.at.y), id);
  }
});

test('지름길마다 따로 쓰던 저장 키는 새 저장으로 옮겨 담고 지운다', () => {
  assert.deepEqual(Object.keys(LEGACY_GATE_KEYS).sort(), [
    'untitled-rpg.east-pass-ladder', 'untitled-rpg.ferry-back-gate', 'untitled-rpg.gorge-rope-ladder', 'untitled-rpg.reed-swamp-deck', 'untitled-rpg.rowen-field-forest']);
  assert.equal(SHORTCUT_GATES.length, 5);
  const old = { 'untitled-rpg.rowen-field-forest': 'open', 'untitled-rpg.reed-swamp-deck': 'open', 'untitled-rpg.east-pass-ladder': 'closed?' };
  const start = openGate(emptyWorldGates(), 'ferry-back-gate');
  const { state, removeKeys } = migrateLegacyGates(start, key => old[key] ?? null);
  assert.deepEqual([...state.opened].sort(), ['ferry-back-gate', 'reed-swamp-deck', 'rowen-field-forest']);
  assert.deepEqual(removeKeys.sort(), Object.keys(old).sort(), "'open'이 아닌 값도 지운다");
  const none = migrateLegacyGates(start, () => null);
  assert.equal(none.state, start);
  assert.deepEqual(none.removeKeys, []);
});

test('지름길 id는 각 지름길 모듈의 예전 저장 키와 맞는다', async () => {
  const { ROWEN_SHORTCUT_KEY } = await import('../src/world/rowenShortcut.ts');
  const { PASS_LADDER_KEY } = await import('../src/world/eastPass.ts');
  const { FERRY_BACK_GATE_KEY, SWAMP_DECK_KEY } = await import('../src/world/ferrySwampShortcuts.ts');
  for (const key of [ROWEN_SHORTCUT_KEY, PASS_LADDER_KEY, FERRY_BACK_GATE_KEY, SWAMP_DECK_KEY]) assert.ok(key in LEGACY_GATE_KEYS, key);
  // 금 간 벽 id는 맵의 살펴보기 지점과 같다.
  for (const item of HIDDEN_GATES) {
    assert.ok(Object.values(MAPS).some(map => map.interactables.some(spot => spot.id === item.id)), item.id);
  }
});
