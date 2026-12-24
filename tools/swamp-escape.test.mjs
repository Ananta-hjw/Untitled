import test from 'node:test';
import assert from 'node:assert/strict';
import { DEEP_MUD, ESCAPE_RETRY, FIRM_GROUND, SWAMP_ESCAPE, SwampEscapeRun } from '../src/story/swampEscape.ts';
import { BELL_CLAPPER, SWAMP_MORGAN } from '../src/story/chapterTwo.ts';
import { MAPS, mapObstacles, walkable } from '../src/world/maps.ts';
import { ferrySwampShortcutMap } from '../src/world/ferrySwampShortcuts.ts';

const inside = (p, at) => ((at.x - p.x) / p.rx) ** 2 + ((at.y - p.y) / p.ry) ** 2 <= 1;
const deep = at => DEEP_MUD.some(p => inside(p, at));
const M = SWAMP_ESCAPE.maw;

/** step을 되풀이하며 사건을 모은다. move(now)는 그때의 발 위치 */
function play(run, move, ms, dt = 1 / 60, from = 0) {
  const events = [];
  for (let now = from; now <= from + ms && !run.over; now += dt * 1000) for (const e of run.step(now, dt, move(now))) events.push({ now, ...e });
  return events;
}

test('깊은 진흙과 풀더미: 진흙을 밟지 않고도 추에서 마른 땅까지 길이 이어지고, 풀더미는 진흙 밖에 있다', () => {
  for (const opened of [false, true]) {
    const map = ferrySwampShortcutMap(MAPS['reed-swamp'], opened, opened), obstacles = mapObstacles(map);
    const cell = 20, queue = [{ x: BELL_CLAPPER.x, y: BELL_CLAPPER.y, d: 0 }], seen = new Set();
    let steps;
    while (queue.length) {
      const p = queue.shift(), key = `${p.x},${p.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!walkable(map, p.x, p.y, obstacles) || deep(p)) continue;
      if (p.x <= SWAMP_ESCAPE.dryX) { steps = p.d; break; }
      for (const [dx, dy] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) queue.push({ x: p.x + dx, y: p.y + dy, d: p.d + 1 });
    }
    assert.ok(steps, '길이 있다');
    assert.ok(steps * cell > 1700, `곧장 달리지 못하고 돌아간다 (${steps * cell}px)`);
  }
  for (const p of FIRM_GROUND) {
    assert.ok(walkable(MAPS['reed-swamp'], p.x, p.y, mapObstacles(MAPS['reed-swamp'])));
    assert.ok(!deep(p));
  }
  assert.ok(walkable(MAPS['reed-swamp'], ESCAPE_RETRY.x, ESCAPE_RETRY.y));
  assert.ok(Math.hypot(ESCAPE_RETRY.x - BELL_CLAPPER.x, ESCAPE_RETRY.y - BELL_CLAPPER.y) > SWAMP_ESCAPE.pickupRadius, '다시 설 때는 한 걸음 다가가야 멘다');
  assert.ok(SWAMP_MORGAN.x < SWAMP_ESCAPE.dryX, '모르간은 마른 땅에 있다');
});

test('추를 메면 느려지고 깊은 진흙에서는 더 느려진다', () => {
  const run = new SwampEscapeRun(0, BELL_CLAPPER);
  assert.equal(run.walkScale(BELL_CLAPPER), SWAMP_ESCAPE.carryScale);
  assert.equal(run.walkScale(DEEP_MUD[2]), SWAMP_ESCAPE.carryScale * SWAMP_ESCAPE.deepScale);
});

test('가만히 서 있으면 물결이 번진 뒤 물리고, 세 번이면 추를 놓친다', () => {
  const run = new SwampEscapeRun(0, BELL_CLAPPER);
  const events = play(run, () => BELL_CLAPPER, 9000);
  const marks = events.filter(e => e.kind === 'mark'), bursts = events.filter(e => e.kind === 'burst');
  assert.ok(marks[0].now >= SWAMP_ESCAPE.graceMs, '멘 직후에는 쉴 틈이 있다');
  assert.ok(bursts[0].inside);
  assert.ok(Math.abs(bursts[0].now - marks[0].now - M.telegraphMs) < 20, '예고 뒤에 튀어 오른다');
  assert.equal(marks.some(e => e.second), false, '늪 동쪽에서는 한 번씩만 솟구친다');
  assert.deepEqual([run.bite(), run.bite(), run.bite()], [false, false, true]);
  assert.equal(run.over, true);
});

test('걷던 쪽 앞을 노린다: 곧장 달리면 물리고, 물결을 보고 되돌아서면 벗어난다', () => {
  const speed = 300 * SWAMP_ESCAPE.carryScale;
  const straight = new SwampEscapeRun(0, BELL_CLAPPER);
  const hit = play(straight, now => ({ x: 1300, y: 500 + speed * now / 1000 * 0.4 }), 4000).find(e => e.kind === 'burst');
  assert.ok(hit.inside, '천천히 곧장 가면 물린다');
  const run = new SwampEscapeRun(0, BELL_CLAPPER);
  const hero = { x: 1300, y: 500 };
  let burst;
  for (let now = 0; !burst; now += 1000 / 60) {
    hero.y += (run.phase === 'mark' ? -1 : 1) * speed / 60;
    burst = run.step(now, 1 / 60, hero).find(e => e.kind === 'burst');
  }
  assert.equal(burst.inside, false);
});

test('늪 서쪽에서는 한 번 더 이어 솟구치고, 두 번째 예고가 더 짧다', () => {
  const at = { x: SWAMP_ESCAPE.doubleWestOf - 200, y: 500 };
  const events = play(new SwampEscapeRun(0, at), () => at, 5200);
  assert.deepEqual(events.slice(0, 4).map(e => [e.kind, e.second]), [['mark', false], ['burst', undefined], ['mark', true], ['burst', undefined]]);
  assert.ok(events[3].now - events[2].now < events[1].now - events[0].now);
});

test('풀더미 위에서는 물리지 않지만 오래 서 있으면 가라앉고, 시간이 지나면 다시 떠오른다', () => {
  const at = FIRM_GROUND[2], run = new SwampEscapeRun(0, at);
  const events = play(run, () => ({ x: at.x, y: at.y }), 4400);
  const sunk = events.find(e => e.kind === 'sunk');
  assert.ok(Math.abs(sunk.now - SWAMP_ESCAPE.firm.holdMs) < 40);
  assert.ok(events.filter(e => e.kind === 'mark').every(e => e.now >= sunk.now), '딛고 있는 동안에는 물결을 띄우지 않는다');
  assert.ok(events.some(e => e.kind === 'burst' && e.inside), '가라앉은 뒤에는 물린다');
  assert.equal(run.load(2), 1);
  play(run, () => ({ x: at.x, y: at.y + 300 }), SWAMP_ESCAPE.firm.sunkMs, 1 / 60, 4420);
  assert.equal(run.load(2), 0);
});

test('규칙은 프레임 속도와 상관없이 같은 때에 같은 일을 한다', () => {
  const at = { x: 1300, y: 640 };
  const when = fps => play(new SwampEscapeRun(0, BELL_CLAPPER), () => at, 5000, 1 / fps).map(e => ({ kind: e.kind, now: e.now }));
  const slow = when(30), fast = when(120);
  assert.deepEqual(slow.map(e => e.kind), fast.map(e => e.kind));
  slow.forEach((e, i) => assert.ok(Math.abs(e.now - fast[i].now) < 160, `${e.kind} ${e.now} ${fast[i].now}`));
});

/** 길을 따라 뛰고, 물결이 번지면 그 밖으로 벗어나는 사람 */
function runner(react) {
  const route = [{ x: 1690, y: 1090 }, { x: 1480, y: 1235 }, { x: 1300, y: 1010 }, { x: 1240, y: 660 }, { x: 1120, y: 590 }, { x: 860, y: 640 }, { x: 600, y: 860 }, { x: 540, y: 880 }];
  const run = new SwampEscapeRun(0, BELL_CLAPPER), hero = { ...BELL_CLAPPER };
  let next = 0, now = 0, bites = 0;
  while (!run.over && now < 60000) {
    const speed = 300 * run.walkScale(hero) / 60;
    let to = route[next];
    // 물결 한가운데서 바깥으로: 물결을 본 지 react(ms) 뒤부터
    if (run.phase === 'mark' && run.progress(now) * M.secondTelegraphMs > react && inside({ ...run.maw, rx: M.rx + 14, ry: M.ry + 10 }, hero)) {
      const away = hero.y >= run.maw.y ? 1 : -1;
      to = { x: hero.x + (hero.x - run.maw.x) * 0.4, y: hero.y + away * 200 };
    } else if (Math.hypot(to.x - hero.x, to.y - hero.y) < 12 && next < route.length - 1) to = route[++next];
    const d = Math.hypot(to.x - hero.x, to.y - hero.y) || 1;
    hero.x += (to.x - hero.x) / d * speed; hero.y += (to.y - hero.y) / d * speed;
    for (const e of run.step(now, 1 / 60, hero)) if (e.kind === 'burst' && e.inside) { bites++; run.bite(); }
    now += 1000 / 60;
  }
  return { escaped: run.over && run.caught < SWAMP_ESCAPE.catches, bites, seconds: now / 1000 };
}

test('물결을 보고 비켜서면 구르지 않고도 빠져나갈 수 있고, 10초에서 25초쯤 걸린다', () => {
  const careful = runner(230);
  assert.ok(careful.escaped, JSON.stringify(careful));
  assert.ok(careful.seconds > 9 && careful.seconds < 25, JSON.stringify(careful));
  const blind = runner(Infinity);
  assert.ok(!blind.escaped || blind.bites > careful.bites, `앞만 보고 달리면 더 물린다 ${JSON.stringify(blind)}`);
});
