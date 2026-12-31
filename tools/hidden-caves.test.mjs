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
  CAVE_GUARDIAN_AT, GUARDED_CAVES, HIDDEN_CAVES,
  guardianFallen, parseFallenGuardians, serializeFallenGuardians,
} from '../src/world/hiddenCaves.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { HEAP_SPOTS, HOLD_RETRY_AT, KAIREN_HOLDS_AT, OLD_MINE_MAP, TRAPPED_MASONS_AT, heapObstacle, heapStone } from '../src/world/oldMine.ts';
import { MINE_ENTRY } from '../src/world/stoneGorge.ts';

test('상자: 굴 22곳과 옛 갱도마다 하나씩, 소모품·강화 재료·비매품 장신구만 들어 있고, 열린 기록은 저장에 남는다', () => {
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

test('수호자가 지키는 굴 9곳: 유효한 몬스터와 자리, 쓰러뜨린 기록이 저장에 남는다', () => {
  assert.equal(GUARDED_CAVES.length, 9);
  const guardianIds = new Set();
  for (const cave of GUARDED_CAVES) {
    const { guardian } = cave;
    assert.ok(!guardianIds.has(guardian.id), `중복 id: ${guardian.id}`);
    guardianIds.add(guardian.id);
    assert.equal(cave.enemies.length, 0, `${cave.id}는 수호자 하나만 있다`);
    assert.ok(guardian.key in MONSTERS, `${cave.id}: ${guardian.key}`);
    assert.notEqual(MONSTERS[guardian.key].rank, 'boss', `숨은 굴 수호자에 보스 몬스터를 쓰지 않는다: ${cave.id}`);
    assert.ok(walkable(MAPS[cave.id], CAVE_GUARDIAN_AT.x, CAVE_GUARDIAN_AT.y), cave.id);
    assert.doesNotMatch(`${guardian.name} ${guardian.entrance}`, /이오르하|눈물|태초/, cave.id);
  }
  const outerArchive = cacheOn('sanctum-outer-archive');
  assert.ok(outerArchive && /빛으로 읽고/.test(outerArchive.line), '바깥 방은 단서의 절반(빛으로 읽고)만 전한다');
  const archive = cacheOn('sanctum-archive');
  assert.ok(archive && /허무로 끊어라/.test(archive.line) && /충격파/.test(archive.line), '오르웬 심층 기록판은 허무로 끊으라는 말과 역상쇄 충격파의 위험을 전한다');
  const raw = serializeFallenGuardians(new Set(['hidden-frost-behemoth', 'unknown-id']));
  assert.deepEqual([...parseFallenGuardians(raw)], ['hidden-frost-behemoth']);
  assert.equal(guardianFallen(raw, 'hidden-frost-behemoth'), true);
  assert.equal(guardianFallen(raw, 'hidden-swamp-keeper'), false);
  assert.equal(parseFallenGuardians('깨짐').size, 0);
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
