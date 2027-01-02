import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, isIndoorMap } from '../src/world/maps.ts';
import { HIDDEN_CAVES } from '../src/world/hiddenCaves.ts';
import { REGIONS, ROUTES, parseVisited, regionOf, serializeVisited } from '../src/world/worldMap.ts';

test('실내는 각 건물이 있는 마을의 지역으로 기록된다', () => {
  for (const id of Object.keys(MAPS)) {
    const region = regionOf(id);
    if (id.startsWith('in-ferry-')) assert.equal(region, 'ferry-village', id);
    else if (id.startsWith('in-willow-')) assert.equal(region, 'willow-village', id);
    else if (id.startsWith('in-jaeneomi-')) assert.equal(region, 'jaeneomi-station', id);
    else if (id.startsWith('in-white-spring-hospice-')) assert.equal(region, 'white-spring-hospice', id);
    else if (id.startsWith('in-white-spring-')) assert.equal(region, 'white-spring-town', id);
    else if (id.startsWith('in-sunlit-')) assert.equal(region, 'sunlit-village', id);
    else if (id === 'in-graben-barracks' || id === 'graben-street') assert.equal(region, 'graben', id);
    // 마음속 수련의 자리(mind-ring)와 별채 길드 터·토벌 터는 본편 지도 밖이라 로웬으로 친다.
    else if (id.startsWith('in-') || id === 'village-north' || id === 'mind-ring' || id === 'guild-town' || id === 'guild-hunt' || id === 'guild-night') assert.equal(region, 'village', id);
    // 북쪽 유적의 안쪽 성소는 외곽 회랑과 한 칸을 쓴다.
    else if (id === 'north-ruins-sanctum') assert.equal(region, 'north-ruins', id);
    // 옛 갱도와 금 간 벽 너머의 굴은 바깥 맵과 한 칸을 쓴다.
    else if (id === 'old-mine') assert.equal(region, 'stone-gorge', id);
    else if (id === 'dry-gully') assert.equal(region, 'plateau-foot', id);
    else if (HIDDEN_CAVES.some(cave => cave.id === id)) assert.equal(region, regionOf(HIDDEN_CAVES.find(cave => cave.id === id).outside.map), id);
    else assert.equal(REGIONS.find((r) => r.id === region).mapId, id);
  }
  assert.equal(new Set(REGIONS.map((r) => `${r.gx},${r.gy}`)).size, REGIONS.length, '칸이 겹치지 않는다');
});

test('지도의 길은 실제 맵의 출구와 같다 (아직 갈 수 없는 곳은 빼고)', () => {
  const real = new Set();
  for (const map of Object.values(MAPS)) {
    if (isIndoorMap(map)) continue;
    for (const exit of map.exits) if (regionOf(map.id) !== regionOf(exit.to)) real.add([regionOf(map.id), regionOf(exit.to)].sort().join('-'));
  }
  const drawn = new Set(ROUTES.filter(([a, b]) => [a, b].every((id) => REGIONS.find((r) => r.id === id).mapId))
    .map((pair) => [...pair].sort().join('-')));
  assert.deepEqual([...drawn].sort(), [...real].sort());
  // 길로 이어진 두 지역은 지도에서 이웃한 칸이다(버들목–순례자 길처럼 대각선 이웃도 된다).
  for (const [a, b] of ROUTES) {
    const ra = REGIONS.find((r) => r.id === a), rb = REGIONS.find((r) => r.id === b);
    assert.equal(Math.max(Math.abs(ra.gx - rb.gx), Math.abs(ra.gy - rb.gy)), 1, `${a}-${b}`);
  }
});

test('가 본 지역은 저장했다가 불러오고, 모르는 값은 버린다', () => {
  const visited = new Set(['village', 'east-stream']);
  assert.deepEqual([...parseVisited(serializeVisited(visited))].sort(), ['east-stream', 'village']);
  assert.deepEqual([...parseVisited(null)], []);
  assert.deepEqual([...parseVisited('{oops')], []);
  assert.deepEqual([...parseVisited(JSON.stringify(['village', 'moon', 'north-ruins', 3]))], ['village', 'north-ruins']);
});
