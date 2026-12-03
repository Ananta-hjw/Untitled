import assert from 'node:assert/strict';
import test from 'node:test';
import { STEALTH, alertLevel, coverOf, facingOf, hearsNoise, seenDistance, sightReach, stepAlert, visionFan } from '../src/world/stealth.ts';

const guard = { x: 0, y: 0, facing: facingOf('right') };

test('시야 거리와 각도 안에 있어야 보인다', () => {
  assert.equal(seenDistance(guard, 200, 0, []), 200);
  assert.equal(seenDistance(guard, STEALTH.range + 10, 0, []), undefined, '너무 멀다');
  assert.equal(seenDistance(guard, -100, 0, []), undefined, '등 뒤');
  assert.equal(seenDistance(guard, 100, 100, []), undefined, '45도는 시야 밖');
  assert.ok(seenDistance(guard, 200, 80, []) !== undefined, '20도 남짓은 시야 안');
});

test('가구 뒤에 숨으면 보이지 않는다', () => {
  const crate = { x: 150, y: 0, rx: 40, ry: 30 };
  assert.equal(seenDistance(guard, 300, 0, [crate]), undefined);
  assert.equal(seenDistance(guard, 100, 0, [crate]), 100, '가구 앞은 보인다');
  // 감시자가 서 있는 가구는 시선을 막지 않는다.
  assert.equal(sightReach(0, 0, 300, 0, [{ x: 0, y: 0, rx: 30, ry: 30 }]), 1);
  // 덮개는 바닥 접점보다 크다.
  assert.ok(coverOf([crate])[0].rx > crate.rx);
});

test('시야 그림은 가구에서 잘린다', () => {
  const fan = visionFan(guard, [{ x: 150, y: 0, rx: 40, ry: 30 }], 4);
  assert.deepEqual(fan[0], { x: 0, y: 0 });
  assert.equal(fan.length, 6);
  const middle = fan[3];
  assert.ok(middle.x < 115 && middle.x > 95, `가운데 광선은 상자 앞에서 멈춘다: ${middle.x}`);
  const edge = fan[1];
  assert.ok(Math.hypot(edge.x, edge.y) > STEALTH.range - 1, '가장자리 광선은 끝까지 간다');
});

test('들킴 게이지는 가까울수록 빨리 차고, 안 보이면 천천히 빠진다', () => {
  assert.equal(stepAlert(0, 0, STEALTH.fillNearMs), 1);
  const near = stepAlert(0, 50, 200), far = stepAlert(0, 400, 200);
  assert.ok(near > far);
  assert.ok(stepAlert(0.5, undefined, 100) < 0.5);
  assert.equal(stepAlert(0.01, undefined, 1000), 0);
  assert.equal(alertLevel(0), 'calm');
  assert.equal(alertLevel(0.3), 'suspect');
  assert.equal(alertLevel(1), 'caught');
});

test('소리는 일정 거리 안에서만 들린다', () => {
  assert.ok(hearsNoise(guard, STEALTH.noiseRadius - 1, 0));
  assert.ok(!hearsNoise(guard, STEALTH.noiseRadius + 1, 0));
});

test('제자리 감시자는 정한 방향을 차례로 돌며 본다', async () => {
  const { sentryFacing } = await import('../src/world/stealth.ts');
  const s = { id: 'g', x: 0, y: 0, turns: [{ facing: 'left', ms: 1000 }, { facing: 'up', ms: 500 }] };
  assert.equal(sentryFacing(s, 0), 'left');
  assert.equal(sentryFacing(s, 1200), 'up');
  assert.equal(sentryFacing(s, 1500), 'left', '한 바퀴 돌면 처음부터');
});

test('모르간 창고: 문 안쪽은 늘 안 보이고, 한 번도 들키지 않고 장부와 종까지 가는 길이 있다', async () => {
  const { MAPS, mapObstacles, walkable } = await import('../src/world/maps.ts');
  const { WAREHOUSE, WAREHOUSE_SENTRIES, WAREHOUSE_LEDGER, WAREHOUSE_BELL } = await import('../src/story/chapterTwo.ts');
  const { nearestSeen } = await import('../src/world/stealth.ts');
  const room = MAPS[WAREHOUSE];
  const obstacles = mapObstacles(room), cover = coverOf(obstacles);
  for (const s of WAREHOUSE_SENTRIES) assert.ok(walkable(room, s.x, s.y, obstacles), s.id);
  // 시간까지 넣은 너비 우선 탐색: 0.1초마다 주인공 걸음(초당 300px)만큼 옮기거나 기다린다.
  const CELL = 25, DT = 100, STEP = 30;
  const cycle = WAREHOUSE_SENTRIES.map(s => s.turns.reduce((a, t) => a + t.ms, 0)).reduce((a, b) => Math.max(a, b));
  for (const s of WAREHOUSE_SENTRIES) assert.equal(cycle % s.turns.reduce((a, t) => a + t.ms, 0), 0, '한 바퀴 길이가 맞물린다');
  const T = cycle / DT;
  const cells = [];
  for (let y = room.bounds.top; y <= room.bounds.bottom; y += CELL) {
    for (let x = room.bounds.left; x <= room.bounds.right; x += CELL) if (walkable(room, x, y, obstacles)) cells.push({ x, y });
  }
  const seen = (c, t) => nearestSeen(WAREHOUSE_SENTRIES, t * DT, c.x, c.y, cover) !== undefined;
  const neighbours = cells.map(a => cells.flatMap((b, j) => Math.hypot(a.x - b.x, a.y - b.y) <= STEP + 1 ? [j] : []));
  const start = cells.findIndex(c => Math.hypot(c.x - room.spawn.x, c.y - room.spawn.y) < CELL);
  assert.ok(start >= 0);
  for (let t = 0; t < T; t++) assert.ok(!seen(cells[start], t), `문 안쪽은 ${t * DT}ms에도 안 보인다`);
  const reach = (from, goal) => {
    const visited = new Set(from.map(([i, t]) => i * T + t));
    const queue = [...from], ends = [];
    while (queue.length) {
      const [i, t] = queue.shift();
      if (Math.hypot(cells[i].x - goal.x, cells[i].y - goal.y) < 60) ends.push([i, t]);
      const nt = (t + 1) % T;
      for (const j of neighbours[i]) {
        const k = j * T + nt;
        if (visited.has(k) || seen(cells[j], nt)) continue;
        visited.add(k);
        queue.push([j, nt]);
      }
    }
    return ends;
  };
  const atLedger = reach([...Array(T).keys()].map(t => [start, t]), WAREHOUSE_LEDGER);
  assert.ok(atLedger.length > 0, '장부까지 들키지 않는 길');
  assert.ok(reach(atLedger, WAREHOUSE_BELL).length > 0, '장부에서 종까지 들키지 않는 길');
  // 장부와 종은 늘 보이는 자리가 아니다(틈을 노려야 한다).
  for (const goal of [WAREHOUSE_LEDGER, WAREHOUSE_BELL]) {
    const watched = [...Array(T).keys()].filter(t => nearestSeen(WAREHOUSE_SENTRIES, t * DT, goal.x, goal.y, cover) !== undefined).length;
    assert.ok(watched > 0 && watched < T, '때로는 보이고 때로는 안 보인다');
  }
});
