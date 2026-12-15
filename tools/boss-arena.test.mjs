import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA, arenaOpenness, bossLanding, chooseArena, entryPoint, insideArena, pushTowardArena } from '../src/combat/bossArena.ts';
import { MAPS, findExit, mapObstacles, walkable } from '../src/world/maps.ts';

const bounds = { left: 0, top: 0, right: 3400, bottom: 2200 };
// 왼쪽 위에 큰 집(막힌 사각형)이 있는 들판
const house = { left: 200, top: 100, right: 1100, bottom: 900 };
const open = (x, y) => x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
  && !(x >= house.left && x <= house.right && y >= house.top && y <= house.bottom);

test('트인 곳에 선 주인공은 고리 안쪽에 들고, 고리 안 바닥은 완전히 열려 있다', () => {
  const hero = { x: 1800, y: 1300 };
  const arena = chooseArena(hero, bounds, open);
  assert.ok(insideArena(arena, hero.x, hero.y, ARENA.heroInner));
  assert.equal(arenaOpenness(arena.x, arena.y, open), 1);
});

test('집 바로 옆에 서도 고리가 집을 덮지 않도록 100% 트인 쪽으로 옮겨진다', () => {
  const hero = { x: 1200, y: 950 };
  const arena = chooseArena(hero, bounds, open);
  assert.equal(arenaOpenness(arena.x, arena.y, open, arena.rx, arena.ry), 1, '집 모서리를 끼지 않고 100% 트인 자리를 고른다');
  assert.ok(arena.x > hero.x || arena.y > hero.y, '집에서 멀어지는 쪽');
  assert.ok(insideArena(arena, hero.x, hero.y), '주인공은 여전히 고리 안');
});

test('실제 로웬 북쪽 맵에서도 남쪽 길목·집 옆 어디서 열어도 결계가 집 벽이나 남쪽 출구를 덮지 않는다', () => {
  const map = MAPS['village-north'];
  const obs = mapObstacles(map);
  const mapOpen = (x, y) => walkable(map, x, y, obs) && !findExit(map, x, y);
  for (const hero of [{ x: 1305, y: 1183 }, { x: 1534, y: 1800 }, { x: 1534, y: 1920 }, { x: 950, y: 1100 }]) {
    const arena = chooseArena(hero, map.bounds, mapOpen);
    assert.equal(arenaOpenness(arena.x, arena.y, mapOpen, arena.rx, arena.ry), 1, `hero=(${hero.x},${hero.y}) -> arena=(${arena.x},${arena.y})`);
  }
});

test('결계는 예전(560×310)보다 30% 넓고, 트인 곳이 모자라는 좁은 맵에서만 예전 크기까지 줄인다', () => {
  assert.deepEqual([ARENA.rx, ARENA.ry], [728, 403]);
  const wide = { left: 0, top: 0, right: 4000, bottom: 3000 };
  const open = chooseArena({ x: 2000, y: 1500 }, wide, () => true);
  assert.deepEqual([open.rx, open.ry], [ARENA.rx, ARENA.ry], '넓은 곳에서는 제 크기');
  const map = MAPS['village-north'];
  const obs = mapObstacles(map);
  const mapOpen = (x, y) => walkable(map, x, y, obs) && !findExit(map, x, y);
  const arena = chooseArena({ x: 1305, y: 1183 }, map.bounds, mapOpen);
  assert.ok(arena.rx >= 560 && arena.rx <= ARENA.rx && Math.abs(arena.rx / arena.ry - ARENA.rx / ARENA.ry) < 1e-9);
});

test('고리 밖의 주인공은 중심 쪽으로 밀려 들어오고, 안쪽에 들면 더 밀리지 않는다', () => {
  const arena = { x: 1000, y: 1000, rx: ARENA.rx, ry: ARENA.ry };
  const pushed = pushTowardArena(arena, 1000, 1500, 100);
  assert.deepEqual(pushed, { x: 1000, y: 1400 });
  assert.deepEqual(pushTowardArena(arena, 1100, 1050, 100), { x: 1100, y: 1050 });
  // 경고 시간 동안이면 꽤 먼 곳에서도 들어온다.
  let p = { x: 1000, y: 1000 + ARENA.ry * 2.5 };
  for (let i = 0; i < 60 * BOSS_WARNING_S; i++) p = pushTowardArena(arena, p.x, p.y, ARENA.pushSpeed / 60);
  assert.ok(insideArena(arena, p.x, p.y, ARENA.pushInner));
});
const BOSS_WARNING_S = 2.8;

test('닫힐 때 아직 밖이면 고리 안쪽 첫 열린 자리로, 보스는 주인공 반대편 열린 자리에 내려앉는다', () => {
  const arena = { x: 1600, y: 1300, rx: ARENA.rx, ry: ARENA.ry };
  const at = entryPoint(arena, 1600, 2000, open);
  assert.ok(insideArena(arena, at.x, at.y) && open(at.x, at.y));
  assert.deepEqual(entryPoint(arena, 1650, 1320, open), { x: 1650, y: 1320 });
  const boss = bossLanding(arena, { x: 1300, y: 1300 }, open);
  assert.ok(boss.x > arena.x, '주인공 반대편');
  assert.ok(insideArena(arena, boss.x, boss.y) && open(boss.x, boss.y));
});
