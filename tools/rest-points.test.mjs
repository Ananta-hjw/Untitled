import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { findInteractable } from '../src/world/interactables.ts';
import { CLINIC_BED_SPOT, HERB_BONUS_RATIO, HOME_BED_SPOT, herbBonus, REST_POINTS, canRest, parseRestPoint, restKindForMap, serializeRestPoint } from '../src/story/restPoints.ts';

test('쉬는 곳(여관·시온의 집·고개 쉼터·나루 여관·버들목 여관·연못골 모닥불·피난민 야영지 모닥불·하얀 샘 갈림길 쉼터·하얀 샘 순례자 여관·북쪽 유적 모닥불·순례 협곡 야영 자리)에서 다시 시작하는 자리는 걸을 수 있는 곳이고, 출구나 나가기 버튼 바로 앞이 아니다', () => {
  for (const point of Object.values(REST_POINTS)) {
    const map = MAPS[point.map];
    // 마을과 나루의 쉬는 곳은 실내(나루 여관은 원화 실내 indoorThreshold), 2장의 고개 쉼터와 3장의 연못골 모닥불, 4장의 피난민 야영지 모닥불, 7장의 북쪽 유적 모닥불, 9장의 순례 협곡 야영 자리는 바깥
    const outside = { shelter: 'east-pass', 'pond-village': 'pond-village', 'refugee-camp': 'refugee-camp', 'white-spring-fork': 'white-spring-fork', 'north-ruins': 'north-ruins-outer', 'pilgrim-gorge': 'pilgrim-gorge', 'graben-camp': 'graben-camp' }[point.id];
    assert.ok(outside ? point.map === outside : map?.interior || map?.indoorThreshold, point.id);
    assert.equal(restKindForMap(point.map), point.kind, point.id);
    assert.equal(point.kind, outside ? 'camp' : point.id === 'home' ? 'seat' : 'sleep', point.id);
    assert.equal(walkable(map, point.at.x, point.at.y), true, point.id);
    assert.equal(findExit(map, point.at.x, point.at.y), undefined, point.id);
    assert.notEqual(findInteractable(point.at.x, point.at.y, map.interactables)?.enter?.label, '나가기', point.id);
  }
});

test('시온의 집 침대 앞 쉬기 자리는 걸어서 닿을 수 있다', () => {
  const map = MAPS['in-home'];
  const at = { x: HOME_BED_SPOT.x, y: HOME_BED_SPOT.y + 30 };
  assert.equal(walkable(map, at.x, at.y), true);
  assert.equal(findInteractable(at.x, at.y, [...map.interactables, HOME_BED_SPOT])?.id, 'rest-home');
});

test('치유소 침대 옆 치료받기 자리는 걸어서 닿을 수 있고, 나가기 문과 겹치지 않는다', () => {
  const map = MAPS['in-clinic'];
  const at = { x: CLINIC_BED_SPOT.x, y: CLINIC_BED_SPOT.y + 30 };
  assert.equal(walkable(map, at.x, at.y), true);
  assert.equal(findInteractable(at.x, at.y, [...map.interactables, CLINIC_BED_SPOT])?.id, 'heal-clinic');
  const door = map.interactables.find((i) => i.enter?.label === '나가기');
  assert.ok(door);
  assert.equal(findInteractable(door.x, door.y, [...map.interactables, CLINIC_BED_SPOT])?.id, door.id);
});

test('쉰 곳을 저장했다가 읽고, 모르는 값이나 깨진 값은 버린다', () => {
  assert.equal(parseRestPoint(serializeRestPoint('inn'))?.map, 'in-inn');
  assert.equal(parseRestPoint(serializeRestPoint('home'))?.map, 'in-home');
  assert.equal(parseRestPoint(serializeRestPoint('shelter'))?.map, 'east-pass');
  assert.equal(parseRestPoint(null), undefined);
  assert.equal(parseRestPoint('{oops'), undefined);
  assert.equal(parseRestPoint(JSON.stringify({ version: 1, point: 'moon' })), undefined);
  assert.equal(parseRestPoint(JSON.stringify({ version: 1, point: 'toString' })), undefined);
});

test('습격의 밤에는 쉴 수 없고, 낮과 습격 뒤에는 쉴 수 있다', () => {
  assert.equal(canRest({}), true);
  assert.equal(canRest({ 'festival-eve': { status: 'done', count: 1 } }), false);
  assert.equal(canRest({ 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'done', count: 3 } }), true);
});

test('약초 기운은 기본 최대 체력의 일정 비율이고 최소 1이다', () => {
  assert.equal(herbBonus(100), Math.round(100 * HERB_BONUS_RATIO));
  assert.equal(herbBonus(1), 1);
});

test('이야기가 정한 다시 일어날 자리: 종소리의 밤 > 안개섬 > 연못골 > 뒷숲, 아무 일도 없으면 쉰 곳을 따른다', async () => {
  const { storyRestart } = await import('../src/story/restPoints.ts');
  const { FERRY_NIGHT_START, islandRestart } = await import('../src/story/chapterTwo.ts');
  const { pondRestart } = await import('../src/story/chapterThree.ts');
  const { backwoodRestart } = await import('../src/story/chapterThreeSides.ts');
  const { ferryNight } = await import('../src/story/chapterTwo.ts');
  assert.equal(storyRestart({}), undefined);
  // 각 규칙이 맞는 대표 상태: 퀘스트 단계를 훑어 처음 맞는 것을 찾는다.
  const { QUESTS } = await import('../src/story/quests.ts');
  const states = [];
  for (const q of QUESTS) {
    const steps = q.steps?.length ?? 1;
    for (let step = 0; step < steps; step++) states.push({ [q.id]: { status: 'active', step, count: 0 } });
  }
  const night = states.find(s => ferryNight(s));
  assert.deepEqual(storyRestart(night), { name: '물안개 나루 여관 문 앞', map: 'ferry-village', at: FERRY_NIGHT_START, id: 'ferry-night' });
  const island = states.find(s => !ferryNight(s) && islandRestart(s));
  assert.deepEqual(storyRestart(island), { name: '안개섬 모래톱', map: 'mist-island', at: { ...islandRestart(island) } });
  const pond = states.find(s => pondRestart(s));
  assert.deepEqual(storyRestart(pond), { name: '연못골 어귀', map: 'pond-village', at: { ...pondRestart(pond) } });
  const backwood = states.find(s => backwoodRestart(s));
  assert.deepEqual(storyRestart(backwood), { name: '연못골 북쪽 숲길 입구', map: 'pond-village', at: { ...backwoodRestart(backwood) } });
  // 앞선 규칙이 이긴다: 종소리의 밤과 연못골이 겹쳐도 나루에서 일어난다.
  assert.equal(storyRestart({ ...pond, ...night }).id, 'ferry-night');
  // 돌려준 자리는 복사본이라 고쳐도 원래 값이 바뀌지 않는다.
  storyRestart(night).at.x = -1;
  assert.notEqual(FERRY_NIGHT_START.x, -1);
});
