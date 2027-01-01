// 16장 「참새 세 마리」의 규칙 모듈: 겹쳐 보기, 세 줄이 만나는 곳, 따라 걷기, 구르는 비탈, 편지 돌리기, 물지게 (docs/story-part4.md).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROLLING_SLOPE, RollingSlopeRun } from '../src/combat/rollingSlope.ts';
import { PLAYER_SPEED } from '../src/config.ts';
import { BLOCKED_LANES, FasterRoute, STOPS } from '../src/story/fasterRoute.ts';
import { FOLLOW, FOLLOW_PATH, aheadOnPath, followPathFrom, retryPoint, shelterAt } from '../src/story/gullyFollow.ts';
import { HINT_AFTER, SparrowOverlay, meetingNights } from '../src/story/sparrowOverlay.ts';
import { MAP_ASPECT, MEETING_POINT, TRACES, ThreeLines, headingVector } from '../src/story/threeLines.ts';
import { WATER_BONUS, WATER_YOKE, WaterYokeRun, waterResult } from '../src/story/waterYoke.ts';
import { DRY_GULLY_MAP, GULLY_ENTRY, LEDGES, SHELTERS, ledgeObstacle } from '../src/world/dryGully.ts';
import { mapObstacles, walkable } from '../src/world/maps.ts';
import { insideObstacle, nearestClear } from '../src/world/obstacles.ts';
import { SNEAKER, STEALTH, Sneaker, coverOf, seenDistance, stepAlert } from '../src/world/stealth.ts';

test('겹쳐 보기: 처음에는 어긋나 있고, 돌리고 뒤집어 맞추면 풀린다', () => {
  const p = new SparrowOverlay();
  assert.equal(p.aligned, false);
  for (let i = 0; i < HINT_AFTER; i++) assert.equal(p.hold(), false);
  assert.ok(p.hinting, '몇 번 어긋나면 이리스가 귀띔한다');
  p.turn(1);
  p.flip(2);
  while (p.sheets[2].turn !== 0) p.turn(2);
  assert.ok(p.aligned && p.hold() && p.done);
});

test('겹쳐 보기: 뒤집기를 두 번 하거나 네 번 돌리면 제자리다', () => {
  const p = new SparrowOverlay(), before = JSON.stringify(p.sheets);
  p.flip(1); p.flip(1);
  for (let i = 0; i < 4; i++) p.turn(2);
  assert.equal(JSON.stringify(p.sheets), before);
});

test('겹쳐 보기: 석 장의 점이 모두 만나는 밤은 꼭 셋이다', () => assert.equal(meetingNights().length, 3));

const onMap = ({ x, y }) => ({ x: x * MAP_ASPECT, y });
/** 세 줄이 한 점에서 만나는지 (첫 두 줄의 교점이 셋째 줄 위에도 있는지) */
function meets(headings, traces) {
  const rays = traces.map((t, i) => ({ at: onMap(t.at), d: headingVector(headings[i]) }));
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const [a, b, c] = rays, k = cross(a.d, b.d);
  if (Math.abs(k) < 1e-6) return undefined;
  const ab = { x: b.at.x - a.at.x, y: b.at.y - a.at.y }, t = cross(ab, b.d) / k, u = cross(ab, a.d) / k;
  const p = { x: a.at.x + a.d.x * t, y: a.at.y + a.d.y * t }, cp = { x: p.x - c.at.x, y: p.y - c.at.y };
  const v = cp.x * c.d.x + cp.y * c.d.y;
  return t > 0 && u > 0 && v > 0 && Math.abs(cross(cp, c.d)) < 0.02 ? p : undefined;
}

test('세 줄: 맞는 방향의 세 줄은 돌 더미에서 만나고, 다른 짐승의 흔적은 하나뿐이다', () => {
  const real = TRACES.filter(t => t.heading !== undefined);
  assert.equal(real.length, 3);
  const p = meets(real.map(t => t.heading), real), goal = onMap(MEETING_POINT);
  assert.ok(p && Math.hypot(p.x - goal.x, p.y - goal.y) < 0.02, JSON.stringify(p));
  let others = 0;
  for (let i = 0; i < 512; i++) {
    const q = meets([i % 8, (i >> 3) % 8, i >> 6], real);
    if (q && q.x > 0 && q.x < MAP_ASPECT && q.y > 0 && q.y < 1) others++;
  }
  assert.equal(others, 1, '지도 안에서 세 줄이 만나는 방향은 하나뿐');
});

test('세 줄: 다른 짐승의 것을 치워야 줄을 돌릴 수 있고, 다 맞추면 끝난다', () => {
  const p = new ThreeLines();
  p.turn('tracks');
  assert.equal(p.heading('tracks'), TRACES[0].start, '치우기 전에는 돌지 않는다');
  assert.equal(p.dismiss('claws'), false);
  assert.equal(p.misses, 1);
  assert.equal(p.dismiss('frame'), true);
  assert.equal(p.traces.length, 3);
  for (const t of p.traces) { assert.ok(!p.fits(t.id)); while (!p.fits(t.id)) p.turn(t.id); }
  assert.ok(p.done);
});

const cover = coverOf(mapObstacles(DRY_GULLY_MAP));
const lookers = path => path.filter(p => p.looks);

test('따라 걷기: 돌아보는 자리마다 짝이 되는 그늘은 보이지 않고, 그늘 밖의 길목은 보인다', () => {
  const looks = lookers(FOLLOW_PATH);
  assert.equal(looks.length, SHELTERS.length);
  looks.forEach((point, i) => {
    const { shade } = SHELTERS[i];
    assert.ok(walkable(DRY_GULLY_MAP, shade.x, shade.y), `그늘 ${i + 1}에 설 수 있다`);
    const toward = { x: shade.x - point.x, y: shade.y - point.y };
    for (const [dx, dy] of [[0, 0], [24, 0], [-24, 0], [0, 18], [0, -12]]) {
      assert.equal(seenDistance({ ...point, facing: toward }, shade.x + dx, shade.y + dy, cover, FOLLOW.sight), undefined, `그늘 ${i + 1} (${dx}, ${dy})`);
    }
    // 바위 옆으로 비켜서 있으면 눈에 띈다
    const side = { x: shade.x + 190, y: shade.y };
    assert.notEqual(seenDistance({ ...point, facing: { x: side.x - point.x, y: side.y - point.y } }, side.x, side.y, cover, FOLLOW.sight), undefined, `바위 ${i + 1} 옆`);
  });
});

test('따라 걷기: 그늘에서 그늘로 뛰는 사람은 들키지 않고, 가만히 뒤를 밟는 사람은 들킨다', () => {
  const run = (from, tail) => {
    const walker = new Sneaker(followPathFrom(from), FOLLOW.sight), hero = { ...retryPoint(from) };
    let alert = 0, peak = 0;
    for (let t = 0; t < 60_000 && !walker.arrived; t += 16) {
      walker.step(16, hero);
      // 돌아보기를 마치고 걷기 시작하면 다음 그늘로 뛴다. tail은 숨지 않고 뒤만 밟는 사람
      const goal = tail ? { x: walker.x, y: walker.y + 380 } : SHELTERS[Math.min(from + walker.toward, SHELTERS.length) - 1].shade;
      const dx = goal.x - hero.x, dy = goal.y - hero.y, d = Math.hypot(dx, dy), step = PLAYER_SPEED * 0.9 * 0.016;
      if (d > step) { hero.x += dx / d * step; hero.y += dy / d * step; }
      const seen = seenDistance({ x: walker.x, y: walker.y, facing: walker.facing() }, hero.x, hero.y, cover, FOLLOW.sight);
      alert = stepAlert(alert, seen, 16, FOLLOW.sight);
      peak = Math.max(peak, alert);
    }
    assert.ok(walker.arrived, `그늘 ${from}부터 골 끝까지 간다`);
    return peak;
  };
  for (let from = 0; from <= SHELTERS.length; from++) assert.ok(run(from, false) < 1, `그늘 ${from}부터`);
  assert.ok(run(0, true) >= 1, '숨지 않고 따라가면 들킨다');
});

test('따라 걷기: 그늘의 차례와 앞서 가는 놈들의 자리', () => {
  assert.equal(shelterAt(GULLY_ENTRY), 0);
  SHELTERS.forEach((s, i) => assert.equal(shelterAt(s.shade), i + 1));
  const [a, b] = FOLLOW_PATH, half = Math.hypot(b.x - a.x, b.y - a.y) / 2;
  const { at } = aheadOnPath(FOLLOW_PATH, a, 1, half);
  assert.ok(Math.abs(at.x - (a.x + b.x) / 2) < 1 && Math.abs(at.y - (a.y + b.y) / 2) < 1);
  const end = FOLLOW_PATH.at(-1);
  assert.deepEqual(aheadOnPath(FOLLOW_PATH, a, 1, 9999).at, { x: end.x, y: end.y });
  assert.ok(SNEAKER.lookMs * 2 > STEALTH.fillFarMs, '두 번 돌아보는 동안 멀리서도 들킬 수 있다');
});

test('구르는 비탈: 둘, 셋, 넷이 차례로 나오고 쓰러지면 그 떼부터 다시다', () => {
  assert.deepEqual(ROLLING_SLOPE.waves.map(w => w.rollers + w.hawks), [2, 3, 4]);
  const run = new RollingSlopeRun(0);
  let now = 0, waves = 0;
  for (;;) {
    const event = run.step(now += 100);
    if (event?.kind === 'done') break;
    if (event?.kind === 'wave') { waves++; for (let i = 0; i < event.wave.rollers + event.wave.hawks; i++) run.felled(); }
    assert.ok(now < 60_000);
  }
  assert.equal(waves, 3);
  assert.equal(run.progress, 1);
  const again = new RollingSlopeRun(0, 1).step(0);
  assert.ok(again?.kind === 'wave' && again.index === 1);
});

test('편지 돌리기: 여섯 통을 다 돌리는 순서가 있고, 막다른 데서는 처음부터다', () => {
  const solutions = [];
  const search = path => {
    const route = new FasterRoute();
    for (const stop of path.slice(1)) route.go(stop);
    if (route.done) { solutions.push(path); return; }
    for (const { id } of STOPS) {
      if (path.includes(id)) continue;
      const probe = new FasterRoute();
      for (const stop of path.slice(1)) probe.go(stop);
      const move = probe.go(id);
      if (move === 'moved' || move === 'done') search([...path, id]);
    }
  };
  search(['office']);
  assert.ok(solutions.length >= 1 && solutions.length <= 3, JSON.stringify(solutions));
  assert.equal(BLOCKED_LANES.length, 2);
  const route = new FasterRoute();
  assert.equal(route.go('store'), 'blocked');
  assert.equal(route.go('gate'), 'far');
  assert.equal(route.go('tower'), 'moved');
  assert.equal(route.go('office'), 'visited');
  route.go('bakery');
  assert.equal(route.go('infirmary'), 'stuck');
  assert.deepEqual(route.route, ['office']);
  assert.equal(route.retries, 1);
});

/** press(run) 이 참이면 누른다 */
function carry(press, step = 16) {
  const run = new WaterYokeRun();
  for (let t = 0; t < 60_000 && !run.done; t += step) { if (press(run)) run.press(); run.step(step); }
  assert.ok(run.done);
  return run.pails;
}

test('물지게: 박자를 맞추면 두 통이 다 남고, 맞추지 않으면 줄어든다', () => {
  const perfect = carry(run => run.phase > 0.94), idle = carry(() => false), hasty = carry(run => run.phase > 0.3);
  assert.equal(perfect, 2);
  assert.equal(waterResult(perfect).gold, WATER_BONUS[0].gold);
  assert.ok(idle < 1.5 && hasty < 1.5, `${idle} ${hasty}`);
  assert.ok(idle > 0.3, '아무것도 하지 않아도 빈 통으로 오지는 않는다');
  assert.equal(waterResult(idle).gold, 0);
  assert.ok(Math.abs(carry(run => run.phase > 0.94, 33) - perfect) < 0.05, '화면 빠르기가 달라도 같다');
  assert.ok(WATER_YOKE.fairMs < WATER_YOKE.fastMs / 2);
});

test('바위 턱이 솟을 때 그 위에 서 있으면 바로 곁의 빈자리로 비켜난다', () => {
  for (const at of LEDGES) {
    const ledge = ledgeObstacle(at), clear = (x, y) => walkable(DRY_GULLY_MAP, x, y) && !insideObstacle(ledge, x, y);
    for (const [dx, dy] of [[0, 0], [0, 20], [60, -20], [-80, 0], [80, 25]]) {
      const from = { x: at.x + dx, y: at.y + dy }, free = nearestClear(clear, from);
      assert.ok(free && clear(free.x, free.y), `${dx}, ${dy}`);
      assert.ok(Math.hypot(free.x - from.x, free.y - from.y) <= 32, '가까운 쪽으로만 비킨다');
    }
    const outside = { x: at.x, y: at.y + 40 };
    assert.deepEqual(nearestClear(clear, outside), outside, '밖에 있으면 그대로');
  }
  assert.equal(nearestClear(() => false, { x: 0, y: 0 }, 60), undefined);
});
