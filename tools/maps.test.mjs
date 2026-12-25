import assert from 'node:assert/strict';
import test from 'node:test';
import { FIELD_PROPS } from '../src/world/southFieldLayout.ts';
import { DIALOGUES } from '../src/story/dialogues.ts';
import { findInteractable } from '../src/world/interactables.ts';
import { FERRY_BUILDINGS } from '../src/world/ferryVillage.ts';
import { SANCTUM_DOOR } from '../src/world/northSanctum.ts';
import { MAPS, START_MAP, findExit, insideRect, isIndoorMap, isMapId, mapObstacles, walkable } from '../src/world/maps.ts';
import { FIELD_BRUSH_HINT, FOREST_BRIDGE_LEVER, rowenShortcutMap } from '../src/world/rowenShortcut.ts';
import { PASS_LADDER, PASS_LADDER_TOP, PASS_LADDER_BOTTOM, PASS_LADDER_BOTTOM_HINT } from '../src/world/eastPass.ts';
import { ropeLadderMap } from '../src/world/ropeLadder.ts';
import { GORGE_LADDER, GORGE_LADDER_TOP, PILGRIM_GORGE } from '../src/world/pilgrimGorge.ts';
import { ferrySwampShortcutMap, FERRY_GATE_LATCH, SWAMP_GATE_LATCH, SWAMP_DECK_WINCH } from '../src/world/ferrySwampShortcuts.ts';

const maps = Object.values(MAPS);

test('들판 나무·바위는 개별 객체이고 모든 바닥 접점에 충돌이 있다', () => {
  const field = MAPS['south-field'];
  assert.ok(FIELD_PROPS.length >= 25);
  assert.equal(field.obstacles, undefined, '그림과 별개인 수동 장애물 목록을 두지 않는다');
  const obstacles = mapObstacles(field);
  for (const prop of FIELD_PROPS) {
    assert.ok(field.props.includes(prop));
    const obstacle = obstacles.find(o => o.x === prop.x && o.y === prop.y - prop.footprint.ry * .45);
    assert.ok(obstacle, `${prop.frame} ${prop.x},${prop.y}`);
    assert.equal(walkable(field, obstacle.x, obstacle.y), false);
  }
});

/** 시작점에서 32px 격자로 걸어서 닿을 수 있는 칸들 (출구 영역은 지나가지 않는다) */
function reachable(map, from) {
  const obstacles = mapObstacles(map), cell = 32, seen = new Set(), queue = [from], points = [];
  const key = (x, y) => `${Math.round(x)},${Math.round(y)}`;
  seen.add(key(from.x, from.y));
  while (queue.length) {
    const p = queue.shift();
    points.push(p);
    if (findExit(map, p.x, p.y)) continue;
    for (const [dx, dy] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) {
      const next = { x: p.x + dx, y: p.y + dy };
      if (seen.has(key(next.x, next.y)) || !walkable(map, next.x, next.y, obstacles)) continue;
      seen.add(key(next.x, next.y));
      queue.push(next);
    }
  }
  return points;
}

/** 맵에서 걸어 닿는 자리. 순례 협곡의 윗길은 승강대나 밧줄 사다리로 오르므로 사다리 위에서도 잰다. */
function reachableOn(map) {
  const points = reachable(map, map.spawn);
  return map.id === PILGRIM_GORGE ? [...points, ...reachable(map, GORGE_LADDER_TOP)] : points;
}

test('시작 맵은 로웬 마을 북쪽(시온의 집 앞)이고, 맵 id를 구별한다', () => {
  assert.equal(START_MAP, 'village-north');
  assert.equal(MAPS.village.name, '로웬 마을');
  assert.ok(MAPS['village-north'].buildings.some((b) => b.frame === 'family-house'));
  assert.equal(isMapId('south-field'), true);
  assert.equal(isMapId('nowhere'), false);
  assert.equal(isMapId('toString'), false);
});

test('마을에는 몬스터가 없고, 사냥터마다 몬스터가 있다', () => {
  assert.equal(MAPS.village.enemies.length, 0);
  assert.equal(MAPS['village-north'].enemies.length, 0);
  for (const id of ['south-field', 'west-forest', 'east-stream']) assert.ok(MAPS[id].enemies.length > 0, id);
});

test('로웬 숲길 지름길은 숲길에서만 개통하고 열린 뒤 양쪽 출구가 연결된다', () => {
  for (const [id, other, x, blockerY] of [['south-field', 'west-forest', 380, 2186], ['west-forest', 'south-field', 2470, 2125]]) {
    const closed = rowenShortcutMap(MAPS[id], false);
    const open = rowenShortcutMap(MAPS[id], true);
    const exit = open.exits.find(e => e.to === other);
    const destination = rowenShortcutMap(MAPS[other], true);
    assert.equal(closed.exits.some(e => e.to === other), false);
    assert.equal(closed.interactables.includes(FOREST_BRIDGE_LEVER), id === 'west-forest');
    assert.equal(closed.interactables.includes(FIELD_BRUSH_HINT), id === 'south-field');
    assert.equal(open.interactables.includes(FOREST_BRIDGE_LEVER), false);
    assert.equal(open.interactables.includes(FIELD_BRUSH_HINT), false);
    assert.equal(exit.shortcut, true);
    assert.equal(walkable(closed, x, blockerY), false);
    assert.equal(walkable(open, x, blockerY), true);
    assert.ok(reachable(open, open.spawn).some(p => findExit(open, p.x, p.y) === exit));
    assert.ok(walkable(destination, exit.arrive.x, exit.arrive.y));
    assert.equal(findExit(destination, exit.arrive.x, exit.arrive.y), undefined);
  }
  const forest = rowenShortcutMap(MAPS['west-forest'], false);
  assert.ok(reachable(forest, forest.spawn).some(p => findInteractable(p.x, p.y, forest.interactables) === FOREST_BRIDGE_LEVER));
  const field = rowenShortcutMap(MAPS['south-field'], false);
  assert.ok(reachable(field, field.spawn).some(p => findInteractable(p.x, p.y, field.interactables) === FIELD_BRUSH_HINT));
});

test('고갯길 쉼터 사다리는 상단에서만 개통하며 절벽과 기존 길은 양쪽 상태에서 유지된다', () => {
  const map = MAPS['east-pass'];
  for (const opened of [false, true]) {
    const pass = ropeLadderMap(map, PASS_LADDER, opened);
    const points = reachable(pass, pass.spawn);
    for (const spot of [PASS_LADDER_TOP, PASS_LADDER_BOTTOM]) {
      assert.ok(walkable(pass, spot.x, spot.y));
      assert.ok(points.some(p => Math.hypot(p.x - spot.x, p.y - spot.y) < 45));
    }
    assert.equal(walkable(pass, PASS_LADDER_TOP.x, 1360), false);
    assert.equal(findInteractable(PASS_LADDER_TOP.x, PASS_LADDER_TOP.y, pass.interactables), PASS_LADDER_TOP);
    assert.equal(findInteractable(PASS_LADDER_BOTTOM.x, PASS_LADDER_BOTTOM.y, pass.interactables), opened ? PASS_LADDER_BOTTOM : PASS_LADDER_BOTTOM_HINT);
    assert.equal(Boolean(pass.localShortcut), opened);
    assert.equal(pass.exits, map.exits);
  }
});

test('창고 뒷문과 늪 데크는 서로 독립적으로 개통하며 기존 출구와 안전한 도착점을 유지한다', () => {
  for (const gateOpened of [false, true]) for (const deckOpened of [false, true]) {
    const swamp = ferrySwampShortcutMap(MAPS['reed-swamp'], gateOpened, deckOpened);
    const ferry = ferrySwampShortcutMap(MAPS['ferry-village'], gateOpened, deckOpened);
    const swampPoints = reachable(swamp, swamp.spawn);
    assert.equal(swamp.interactables.includes(SWAMP_GATE_LATCH), !gateOpened);
    assert.equal(swamp.interactables.includes(SWAMP_DECK_WINCH), !deckOpened);
    for (const lever of swamp.interactables) assert.ok(swampPoints.some(p => findInteractable(p.x, p.y, swamp.interactables) === lever));
    assert.ok(!ferry.interactables.includes(SWAMP_GATE_LATCH));
    assert.equal(ferry.interactables.includes(FERRY_GATE_LATCH), !gateOpened);
    if (!gateOpened) {
      const ferryPoints = reachable(ferry, ferry.spawn);
      assert.ok(ferryPoints.some(p => findInteractable(p.x, p.y, ferry.interactables) === FERRY_GATE_LATCH));
    }
    assert.equal(Boolean(swamp.localShortcut), deckOpened);
    assert.equal(walkable(swamp, 700, 1040), deckOpened);
    assert.equal(walkable(swamp, 860, 1040), false);
    for (const [map, other] of [[swamp, ferry], [ferry, swamp]]) {
      const points = map === swamp ? swampPoints : reachableOn(map);
      assert.equal(map.exits.filter(e => e.shortcut).length, gateOpened ? 1 : 0);
      for (const exit of map.exits) {
        assert.ok(points.some(p => findExit(map, p.x, p.y) === exit), exit.label);
        if (!exit.shortcut) continue;
        assert.ok(walkable(other, exit.arrive.x, exit.arrive.y));
        assert.equal(findExit(other, exit.arrive.x, exit.arrive.y), undefined);
      }
    }
  }
});

test('순례 협곡의 밧줄 사다리는 위에서만 내리고, 위아래는 걸어서 오갈 수 없다', () => {
  const map = MAPS[PILGRIM_GORGE];
  const { top, bottom, bottomHint } = GORGE_LADDER;
  assert.equal(reachable(map, map.spawn).some(p => Math.hypot(p.x - top.x, p.y - top.y) < 60), false);
  for (const opened of [false, true]) {
    const gorge = ropeLadderMap(map, GORGE_LADDER, opened);
    assert.equal(findInteractable(top.x, top.y, gorge.interactables), top);
    assert.equal(findInteractable(bottom.x, bottom.y, gorge.interactables), opened ? bottom : bottomHint);
    for (const spot of [top, bottom]) assert.equal(walkable(gorge, spot.x, spot.y), true, spot.id);
  }
});

test('시작점·몬스터·도착점은 걸을 수 있고, 시작점과 도착점은 출구 영역 밖이다', () => {
  for (const map of maps) {
    assert.equal(walkable(map, map.spawn.x, map.spawn.y), true, `${map.id} spawn`);
    assert.equal(findExit(map, map.spawn.x, map.spawn.y), undefined, `${map.id} spawn in exit`);
    for (const enemy of map.enemies) {
      assert.equal(walkable(map, enemy.x, enemy.y), true, `${map.id} enemy ${enemy.x},${enemy.y}`);
      assert.ok(Math.hypot(enemy.x - map.spawn.x, enemy.y - map.spawn.y) > 600, `${map.id} enemy too close`);
    }
    for (const exit of map.exits) {
      const target = MAPS[exit.to];
      assert.ok(target, exit.to);
      assert.equal(walkable(target, exit.arrive.x, exit.arrive.y), true, `${map.id} → ${exit.to} arrive`);
      // 도착하자마자 다시 출구에 걸려 되돌아가지 않는다.
      assert.equal(findExit(target, exit.arrive.x, exit.arrive.y), undefined, `${map.id} → ${exit.to} arrive in exit`);
      for (const enemy of target.enemies) {
        assert.ok(Math.hypot(enemy.x - exit.arrive.x, enemy.y - exit.arrive.y) > 600, `${exit.to} enemy near arrival`);
      }
    }
  }
});

test('모든 출구는 되돌아오는 출구가 있고, 그 출구로 돌아오면 처음 출구 근처에 선다', () => {
  for (const map of maps) {
    for (const exit of map.exits) {
      // 되돌아오는 길은 출구이거나, 실내라면 마을 건물의 문("들어가기")이다.
      const target = MAPS[exit.to];
      // 유적 안쪽 성소로 들어가는 돌문은 8장이 열려야 맵 연출이 내놓는다.
      const door = [...target.interactables, SANCTUM_DOOR].find((i) => i.enter?.to === map.id);
      const back = target.exits.find((e) => e.to === map.id) ?? (door && { arrive: door.enter.at });
      assert.ok(back, `${exit.to} → ${map.id}`);
      const z = exit.zone;
      const nearest = { x: Math.min(Math.max(back.arrive.x, z.left), z.right), y: Math.min(Math.max(back.arrive.y, z.top), z.bottom) };
      // 남문은 아치 그림 뒤에 가려지지 않게 아치 안쪽 광장에 서므로 조금 더 떨어져 있다.
      assert.ok(Math.hypot(back.arrive.x - nearest.x, back.arrive.y - nearest.y) < 400, `${map.id} ↔ ${exit.to}`);
    }
  }
});

test('마을 광장에서 세 사냥터와 마을 북쪽으로, 북쪽에서 유적으로, 사냥터에서 마을로 갈 수 있다', () => {
  assert.deepEqual(MAPS.village.exits.map((e) => e.to).sort(), ['east-stream', 'south-field', 'village-north', 'west-forest']);
  assert.deepEqual(MAPS['village-north'].exits.map((e) => e.to), ['village', 'north-ruins-outer']);
  for (const map of maps) {
    const points = reachableOn(map);
    for (const exit of map.exits) {
      assert.ok(points.some((p) => insideRect(exit.zone, p.x, p.y)), `${map.id}: ${exit.to} 출구에 걸어서 닿지 못한다`);
    }
    for (const enemy of map.enemies) {
      assert.ok(points.some((p) => Math.hypot(p.x - enemy.x, p.y - enemy.y) < 40), `${map.id}: 몬스터 ${enemy.x},${enemy.y}에 닿지 못한다`);
    }
    for (const npc of map.npcs) {
      const y = npc.y + (npc.talkOffset ?? 0) + 20;
      assert.ok(points.some(p => Math.hypot(p.x - npc.x, p.y - y) < 40), `${map.id}: ${npc.name}의 대화 위치에 닿지 못한다`);
    }
  }
});

test('남쪽 들판은 원화의 물가를 막고, 다리와 흙길은 열며 나무·바위의 접점을 막는다', () => {
  const field = MAPS['south-field'];
  const canWalk = (x, y) => walkable(field, x, y);
  assert.equal(canWalk(3016.40625, 983.125), true, '다리 위');
  assert.equal(canWalk(3016.40625, 1251.25), false, '다리 아래의 개울');
  assert.equal(canWalk(1865.703125, 2095.84375), false, '전경 나무 줄기');
  assert.equal(canWalk(1452.34375, 1157.40625), false, '중앙 바위');
  assert.equal(canWalk(1698.125, 1430), true, '중앙 흙길');
});

test('사냥터의 표지판은 대사가 있고, 시작점에서는 대화 버튼이 뜨지 않는다', () => {
  for (const map of maps) {
    assert.equal(findInteractable(map.spawn.x, map.spawn.y, map.interactables), undefined, map.id);
    for (const spot of map.interactables) {
      if (spot.enter && !isIndoorMap(map) && !isIndoorMap(MAPS[spot.enter.to])) {
        // 바깥 맵끼리 오가는 배(나루 ↔ 안개섬): 내리면 걸을 수 있는 자리에 선다.
        assert.equal(walkable(MAPS[spot.enter.to], spot.enter.at.x, spot.enter.at.y), true, spot.id);
        assert.ok(reachableOn(map).some(p => findInteractable(p.x, p.y, map.interactables) === spot), `${spot.id} 앞`);
        continue;
      }
      if (spot.enter) {
        // 건물 문: 들어가는 실내가 있고, 들어가면 걸을 수 있는 자리에 선다.
        // 실내의 "나가기": 나가면 바깥 마을의 걸을 수 있는 자리에 선다.
        const target = MAPS[spot.enter.to];
        const indoor = isIndoorMap(map);
        // 재너미 주막의 뒷방 문과 뒷방의 나가기는 실내에서 실내로 간다. 뒷방 문은 안벽에 있어 그 앞(아래)에 선다.
        const roomToRoom = indoor && isIndoorMap(target);
        const wallDoor = roomToRoom && spot.id.startsWith('door-');
        if (!roomToRoom) assert.notEqual(isIndoorMap(target), indoor, spot.id);
        assert.equal(walkable(target, spot.enter.at.x, spot.enter.at.y), true, spot.id);
        const y = indoor && !wallDoor ? spot.y - 20 : spot.y + 20;
        assert.equal(findInteractable(spot.x, y, map.interactables)?.id, spot.id);
        if (indoor || map.id === 'ferry-village') assert.equal(walkable(map, spot.x, y), true, `${spot.id} 문 앞`);
        continue;
      }
      if (spot.inspect) {
        assert.ok(spot.inspect.label && spot.inspect.text, spot.id);
        assert.ok(reachableOn(map).some(p => findInteractable(p.x, p.y, map.interactables) === spot), spot.id);
      } else {
        const lines = DIALOGUES[spot.dialogue];
        assert.ok(lines?.length > 0, spot.dialogue);
        for (const line of lines) assert.ok(line.text.length <= 90, `${spot.dialogue}: ${line.text.length}자`);
      }
      assert.equal(findInteractable(spot.x, spot.y + 20, map.interactables)?.id, spot.id);
      assert.equal(findExit(map, spot.x, spot.y), undefined);
    }
  }
});

test('맵을 옮겨 도착한 자리는 들어가기·나가기 지점 밖이고, 문지기 사이나 남문 아치 아래가 아니다', async () => {
  const { GUARDS } = await import('../src/world/guards.ts');
  const { VILLAGE_GATES } = await import('../src/world/villagePerimeter.ts');
  const arrivals = [];
  for (const map of Object.values(MAPS)) {
    for (const exit of map.exits) arrivals.push({ from: map.id, to: exit.to, at: exit.arrive });
    for (const spot of map.interactables) if (spot.enter) arrivals.push({ from: map.id, to: spot.enter.to, at: spot.enter.at });
  }
  for (const { from, to, at } of arrivals) {
    const target = MAPS[to];
    // 도착하자마자 들어가기·나가기가 떠서, 누르던 버튼에 바로 되돌아가지 않는다.
    assert.equal(findInteractable(at.x, at.y, target.interactables.filter((i) => i.enter)), undefined, `${from} → ${to}`);
    for (const g of GUARDS.filter((g) => g.gate && g.area === to)) {
      assert.ok(Math.hypot(g.x - at.x, g.y - at.y) > 140, `${from} → ${to}: ${g.id} 곁`);
    }
  }
  const south = MAPS['south-field'].exits.find((e) => e.to === 'village').arrive;
  assert.ok(south.y < VILLAGE_GATES.south.y - 300, '남문 아치(종·들보) 그림 뒤가 아니라 그 안쪽 광장');
});

test('물안개 나루의 건물은 벽으로 막히고, 입구에서 모든 건물 앞까지 걸어갈 수 있다', () => {
  const ferry = MAPS['ferry-village'];
  const points = reachable(ferry, ferry.spawn);
  const near = (x, y) => points.some(p => Math.hypot(p.x - x, p.y - y) <= 40);
  for (const b of FERRY_BUILDINGS) {
    assert.equal(walkable(ferry, b.x, b.y - 20), false, `${b.id} 벽`);
    assert.ok(near(b.x, b.y + 50), `${b.id} 앞까지 갈 수 있다`);
    assert.ok(ferry.props.some(p => p.frame === b.id && p.x === b.x && p.y === b.y), `${b.id} 그림`);
  }
  // 두 잔교 끝까지 걸어갈 수 있다
  assert.ok(near(3650, 1045) && near(3650, 2120));
});


test('나루 실내의 방마다 문과 가구 접점이 있고 문에서 방 안까지 걸을 수 있다', () => {
  const ferry = MAPS['ferry-village'];
  assert.equal(ferry.interactables.length, 9);
  const exterior = reachable(ferry, ferry.spawn);
  for (const door of ferry.interactables) {
    const room = MAPS[door.enter.to];
    assert.ok(exterior.some(p => findInteractable(p.x, p.y, ferry.interactables) === door), door.id);
    assert.equal(room.interactables[0].enter.to, ferry.id);
    assert.ok(reachable(room, room.spawn).some(p => findInteractable(p.x, p.y, room.interactables)), room.id);
    assert.equal(walkable(room, room.indoorThreshold.x, room.bounds.top - 50), false, `${room.id} 뒷벽`);
    assert.equal(walkable(room, room.bounds.left - 2, room.spawn.y), false, `${room.id} 옆벽`);
    assert.equal(walkable(room, room.indoorThreshold.x - 190, room.indoorThreshold.y - 10), false, `${room.id} 앞벽`);
    assert.equal(new Set(room.props.map(p => p.id)).size, room.props.length);
    for (const prop of room.props) {
      if (prop.footprint) {
        const { offsetY } = prop.footprint;
        assert.ok(mapObstacles(room).some(o => o.x === prop.x && o.y === prop.y + offsetY), prop.id);
        assert.equal(walkable(room, prop.x, prop.y + offsetY), false, prop.id);
      } else {
        assert.equal(walkable(room, prop.x, prop.y), true, prop.id);
        assert.ok(prop.depth < 0, prop.id);
      }
    }
  }
});

test('마을(로웬·물안개 나루·실내)만 짧은 회피 대기를 쓰는 마을로 센다', async () => {
  const { isTownMap } = await import('../src/world/maps.ts');
  for (const id of ['village', 'village-north', 'ferry-village', 'in-inn', 'in-ferry-inn']) assert.equal(isTownMap(id), true, id);
  for (const id of ['south-field', 'west-forest', 'east-stream', 'east-pass', 'reed-swamp']) assert.equal(isTownMap(id), false, id);
});
