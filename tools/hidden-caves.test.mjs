// 13장의 숨은 굴과 옛 갱도: 상자, 바닥 넓이, 더미와 돌의 자리
import assert from 'node:assert/strict';
import test from 'node:test';
import { MINE_HEAPS } from '../src/combat/ceilingHold.ts';
import { SHATTER } from '../src/combat/shatter.ts';
import { AREA_LEVELS } from '../src/combat/monsterLevel.ts';
import { MONSTERS } from '../src/combat/monsterTypes.ts';
import { GEAR } from '../src/items/equipment.ts';
import { ITEMS } from '../src/items/inventory.ts';
import { HIDDEN_CACHES, cacheLines, cacheOn, parseOpenedCaches, serializeOpenedCaches } from '../src/world/hiddenCaches.ts';
import {
  CAVE_BOSS_SPAWN, HIDDEN_BOSS_CAVES, HIDDEN_CAVES,
  isHiddenBossDefeated, parseDefeatedHiddenBosses, serializeDefeatedHiddenBosses,
} from '../src/world/hiddenCaves.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { HEAP_SPOTS, HOLD_RETRY_AT, KAIREN_HOLDS_AT, OLD_MINE_MAP, TRAPPED_MASONS_AT, heapObstacle, heapStone } from '../src/world/oldMine.ts';
import { MINE_ENTRY } from '../src/world/stoneGorge.ts';

test('상자: 굴 14곳과 옛 갱도마다 하나씩, 소모품·강화 재료·비매품 장신구만 들어 있고, 열린 기록은 저장에 남는다', () => {
  assert.deepEqual(HIDDEN_CACHES.map(c => c.map).sort(), [...HIDDEN_CAVES.map(c => c.id), 'old-mine'].sort());
  for (const cache of HIDDEN_CACHES) {
    assert.ok(cache.gold > 0);
    for (const { id } of cache.items ?? []) {
      assert.ok(ITEMS[id] && (ITEMS[id].kind === 'consumable' || ITEMS[id].kind === 'material'), id);
    }
    for (const id of cache.gear ?? []) assert.ok(GEAR[id] && !GEAR[id].price, id);
    for (const line of cacheLines(cache)) assert.ok(line.text.length <= 90, `${cache.map}: ${line.text}`);
    assert.ok(walkable(MAPS[cache.map], cache.at.x, cache.at.y + 40), cache.map);
  }
  for (const cave of HIDDEN_CAVES) {
    assert.ok(AREA_LEVELS[cave.id]?.min > 0, `권장 레벨 누락: ${cave.id}`);
  }
  assert.equal(cacheOn('village'), undefined);
  const saved = serializeOpenedCaches(new Set(['pass-cave', 'village']));
  assert.deepEqual([...parseOpenedCaches(saved)], ['pass-cave']);
  assert.equal(parseOpenedCaches('깨짐').size, 0);
});

test('숨은 보스 방 9곳: 유효한 몬스터·스폰 위치·칭호, 처치 저장 직렬화가 정확하다', () => {
  assert.equal(HIDDEN_BOSS_CAVES.length, 9);
  const bossIds = new Set();
  for (const cave of HIDDEN_BOSS_CAVES) {
    const { boss } = cave;
    assert.ok(!bossIds.has(boss.id), `중복 보스 id: ${boss.id}`);
    bossIds.add(boss.id);
    assert.equal(cave.enemies.length, 0, `${cave.id}는 일반 몹 없이 보스전만 연다`);
    assert.ok(boss.key in MONSTERS, `${cave.id}: ${boss.key}`);
    assert.ok(walkable(MAPS[cave.id], CAVE_BOSS_SPAWN.x, CAVE_BOSS_SPAWN.y), cave.id);
    assert.doesNotMatch(`${boss.name} ${boss.epithet}`, /이오르하|눈물|태초/, cave.id);
  }
  const raw = serializeDefeatedHiddenBosses(new Set(['hidden-frost-behemoth', 'unknown-id']));
  assert.deepEqual([...parseDefeatedHiddenBosses(raw)], ['hidden-frost-behemoth']);
  assert.equal(isHiddenBossDefeated(raw, 'hidden-frost-behemoth'), true);
  assert.equal(isHiddenBossDefeated(raw, 'hidden-swamp-keeper'), false);
  assert.equal(parseDefeatedHiddenBosses('깨짐').size, 0);
});

test('옛 갱도: 더미가 길을 막고, 열면 지나간다. 돌은 앞에서 칠 수 있다', () => {
  const walk = heaps => ({ contains: (x, y) => walkable(OLD_MINE_MAP, x, y, heaps.map(heapObstacle)) });
  const crosses = (area, x) => { for (let y = 440; y < 980; y += 4) if (area.contains(x, y)) return true; return false; };
  for (const [i, heap] of HEAP_SPOTS.entries()) {
    assert.equal(crosses(walk(HEAP_SPOTS), heap.x), false, `${i + 1}번째 더미 옆으로 새지 않는다`);
    assert.equal(crosses(walk(HEAP_SPOTS.slice(i + 1)), heap.x), true);
    const area = walk(HEAP_SPOTS.slice(i)), { stones, foes } = MINE_HEAPS[i];
    const spots = Array.from({ length: stones }, (_, n) => heapStone(heap, n, stones));
    for (const spot of spots) assert.ok(area.contains(spot.x - 40, spot.y), `${i}: ${spot.y}`);
    // 붙어 있는 돌 둘을 한 번에 치지 않도록 서로 떨어져 있다.
    for (const [n, a] of spots.entries()) if (n) assert.ok(a.y - spots[n - 1].y > SHATTER.ry);
    for (const foe of foes) assert.ok(area.contains(heap.x + foe.dx, heap.y + foe.dy), `${i}: ${foe.key}`);
    assert.ok(area.contains(HOLD_RETRY_AT[i].x, HOLD_RETRY_AT[i].y) && HOLD_RETRY_AT[i].x < heap.x);
  }
  const area = walk(HEAP_SPOTS);
  for (const at of [MINE_ENTRY, KAIREN_HOLDS_AT, TRAPPED_MASONS_AT]) assert.ok(area.contains(at.x, at.y));
});
