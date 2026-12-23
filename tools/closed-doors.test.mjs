import assert from 'node:assert/strict';
import test from 'node:test';
import { CLOSED_DOORS, PLANNED_INTERIORS, closedDoorSpots } from '../src/world/closedDoors.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { interactionButton } from '../src/world/interactionButton.ts';

test('닫힌 문은 맵의 살펴보기 자리로 들어가고, 걸어서 닿는 곳에 있다', () => {
  for (const door of CLOSED_DOORS) {
    const map = MAPS[door.map];
    const spot = map.interactables.find(spot => spot.id === door.id);
    assert.ok(spot, door.id);
    assert.ok(walkable(map, door.x, door.y), `${door.id} 문 자리를 밟을 수 있어야 한다`);
    assert.equal(findExit(map, door.x, door.y), undefined, `${door.id}는 출구 위가 아니다`);
    for (const other of map.interactables) {
      if (other === spot) continue;
      assert.ok(Math.hypot(other.x - door.x, other.y - door.y) > 150, `${door.id}와 ${other.id}가 너무 가깝다`);
    }
  }
});

test('닫힌 문을 누르면 대화 없이 알림만 띄운다', () => {
  const [spot] = closedDoorSpots('white-spring-town');
  const button = interactionButton(spot, { quests: {}, ladderDown: false });
  assert.equal(button.use, 'inspect');
  assert.equal(button.label, '살펴보기');
  assert.equal(spot.dialogue, undefined);
  assert.ok(spot.inspect.text.length > 0);
});

test('버들목 잡화점에는 닫힌 문 대신 실내로 들어가는 문이 있다', () => {
  assert.ok(!PLANNED_INTERIORS.some(d => d.id === 'closed-willow-store'));
  const { interactables } = MAPS['willow-village'];
  assert.ok(!interactables.some(spot => spot.id === 'closed-willow-store'));
  assert.equal(interactables.find(spot => spot.id === 'door-willow-store').enter.to, 'in-willow-store');
  const ids = CLOSED_DOORS.map(d => d.id);
  assert.equal(new Set(ids).size, ids.length);
});
