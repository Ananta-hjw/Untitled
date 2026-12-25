// 9장 「하얀 수레」의 놀이와 퍼즐 규칙, 수레 호위 (이야기와 배치는 tools/chapter-nine.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BELL_WATER, CROSSING, CrossingRun, DRIFTS } from '../src/story/riverCrossing.ts';
import { ESCORT, WagonEscortRun } from '../src/combat/wagonEscort.ts';
import { CartHoist, HOIST_NEED, STONES } from '../src/story/cartHoist.ts';
import { JAM_LOGS, KEY_LOG, LogJam } from '../src/story/logJam.ts';
import { PUZZLE_HINT } from '../src/story/puzzleHint.ts';

const row = (run, hand, frame = 16) => {
  const events = [];
  for (let ms = 0; ms < 120_000 && !run.arrived; ms += frame) events.push(...run.step(frame, hand(run)).map(e => e.kind));
  return events;
};
const still = () => ({ steer: 0, push: false });

test('강 건너기는 손을 놓아도 건너편에 닿고, 종소리는 잔잔한 구간에서 한 번 들린다', () => {
  const run = new CrossingRun();
  const events = row(run, still);
  assert.equal(run.arrived, true);
  assert.equal(events.filter(e => e === 'bell').length, 1);
  assert.equal(events.filter(e => e === 'arrive').length, 1);
  assert.ok(run.bumps >= 2, '가만히 있으면 부딪힌다');
  for (const drift of DRIFTS) assert.ok(drift.at < BELL_WATER[0] || drift.at > BELL_WATER[1], '잔잔한 구간에는 떠내려오는 것이 없다');
});

test('때맞춰 밀어내면 한 번도 부딪히지 않는다', () => {
  const run = new CrossingRun();
  const events = row(run, r => ({ steer: 0, push: !!r.reachable && r.pushWait === 0 }));
  assert.equal(run.bumps, 0);
  assert.ok(events.filter(e => e === 'push').length >= 3);
});

test('돌리기만 해도 피할 수 있고, 강폭을 벗어나지 않는다', () => {
  const run = new CrossingRun();
  row(run, r => {
    const next = r.drifts.find(d => !d.gone && r.place(d).ahead > -CROSSING.hull.ahead && r.place(d).ahead < 420);
    if (!next) return { steer: -Math.sign(r.y) * Math.min(1, Math.abs(r.y) * 3), push: false };
    const y = next.y;
    const away = y > 0 ? y - 0.5 : y + 0.5;
    return { steer: Math.max(-1, Math.min(1, (away - r.y) * 6)), push: false };
  });
  assert.equal(run.bumps, 0);
  const edge = new CrossingRun();
  for (let i = 0; i < 500; i++) edge.step(16, { steer: 1, push: false });
  assert.equal(edge.y, 1);
});

test('강 건너기는 화면이 끊겨도 같은 손이면 결과가 같다', () => {
  const results = [8, 16, 33, 50].map(frame => { const run = new CrossingRun(); row(run, still, frame); return run.bumps; });
  assert.equal(new Set(results).size, 1);
});

const ROUTE = {
  path: [{ x: 0, y: 0 }, { x: 1000, y: 0 }],
  slopes: [{ from: 0.5, to: 0.7 }],
  waves: [{ from: 0.2, foes: [{ key: 'rock-shell', x: 320, y: 0 }] }],
};
const follow = run => ({ x: run.wagon.x - ESCORT.pushBack, y: 0 });

test('수레는 시온이 곁에 있을 때만 가고, 비탈에서는 뒤에서 밀어야 오른다', () => {
  const run = new WagonEscortRun({ ...ROUTE, waves: [] });
  run.step(1000, { x: -900, y: 0 }, []);
  assert.equal(run.state, 'waiting');
  assert.equal(run.progress, 0);
  while (!run.onSlope) run.step(100, { x: run.wagon.x + 200, y: 0 }, []);
  const at = run.progress;
  run.step(100, { x: run.wagon.x + 200, y: 0 }, []);
  assert.equal(run.state, 'stuck');
  assert.equal(run.progress, at);
  run.step(100, follow(run), []);
  assert.equal(run.state, 'pushed');
  assert.ok(run.progress > at);
  for (let i = 0; i < 1000 && !run.done; i++) run.step(100, follow(run), []);
  assert.equal(run.state, 'arrived');
});

test('무리는 정해진 자리에서 한 번 나오고, 곁의 적이 사라져야 다시 간다', () => {
  const run = new WagonEscortRun(ROUTE);
  let calls = 0;
  while (run.progress < 0.2) calls += run.step(50, follow(run), []).length;
  assert.equal(calls, 0);
  assert.equal(run.step(50, follow(run), []).length, 1);
  const foe = { x: run.wagon.x + 100, y: 0 }, at = run.progress;
  run.step(500, follow(run), [foe]);
  assert.equal(run.state, 'halted');
  assert.equal(run.progress, at);
  assert.equal(run.step(500, follow(run), []).length, 0);
  assert.equal(run.state, 'rolling');
});

test('승강대는 꼭 한 가지 담는 법으로만 맞는다', () => {
  const answers = [];
  for (let mask = 0; mask < 1 << STONES.length; mask++) {
    const picked = STONES.filter((_, i) => mask & (1 << i));
    if (picked.reduce((a, b) => a + b, 0) === HOIST_NEED) answers.push(picked);
  }
  assert.deepEqual(answers, [[6, 4, 3]]);
  const hoist = new CartHoist();
  assert.equal(hoist.pull(), 'light');
  for (const i of [0, 1, 2]) assert.equal(hoist.toggle(i), true);
  assert.equal(hoist.pull(), 'heavy');
  assert.equal(PUZZLE_HINT.misses, 2);
  assert.equal(hoist.hintDue(16), true);
  assert.equal(hoist.hintDue(16), false);
  assert.equal(hoist.toggle(1), false);
  hoist.toggle(3);
  assert.equal(hoist.pull(), 'level');
  assert.equal(hoist.solved, true);
  assert.equal(hoist.toggle(0), false, '맞춘 뒤에는 건드리지 않는다');
});

test('통나무 더미는 위에 얹힌 것부터 빼면 풀리고, 눌린 나무는 무엇이 누르는지 알려 준다', () => {
  const jam = new LogJam();
  assert.deepEqual(jam.pull(KEY_LOG).kind, 'pinned');
  assert.equal(jam.logs.length, JAM_LOGS.length);
  let picks = 0;
  while (!jam.cleared) {
    const free = jam.logs.filter(log => log.under.every(id => !jam.has(id)));
    assert.ok(free.length > 0, '언제나 뺄 수 있는 나무가 있다');
    const result = jam.pull(free[0].id);
    assert.equal(result.kind, free[0].id === KEY_LOG ? 'cleared' : 'pulled');
    picks += 1;
  }
  assert.equal(picks, 5);
  assert.equal(jam.logs.length, 0);
  for (const [i, log] of JAM_LOGS.entries()) {
    for (const id of log.under) assert.ok(JAM_LOGS.findIndex(l => l.id === id) > i, '누르는 나무가 나중에(위에) 그려진다');
  }
});
