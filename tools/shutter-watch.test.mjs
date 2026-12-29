// 14장 메인 2의 싸움 「덧문이 열리는 동안」의 규칙 (src/combat/shutterWatch.ts)
import assert from 'node:assert/strict';
import test from 'node:test';
import { SHUTTER, ShutterWatchRun, nearLamp } from '../src/combat/shutterWatch.ts';
import { lightWord } from '../src/story/lightWords.ts';
import { SHUTTER_ARENA, SIGNAL_STAND } from '../src/world/sunlitVillage.ts';
import { insideArena } from '../src/combat/bossArena.ts';

function play(run, fps, climbersAt) {
  const events = [];
  for (let now = 0; !run.over && now < 180000; now += 1000 / fps) for (const e of run.step(now, climbersAt(now, run))) events.push({ ...e, now });
  return events;
}
const beatsOf = SHUTTER.words.flatMap(id => lightWord(id).beats);

test('아무도 등불을 건드리지 않으면 세 낱말의 박자대로 덧문이 열리고 끝난다', () => {
  for (const fps of [20, 60, 120]) {
    const run = new ShutterWatchRun(0);
    const events = play(run, fps, () => []);
    assert.deepEqual(events.filter(e => e.kind === 'open').map(e => e.beat), beatsOf);
    assert.equal(events.at(-1).kind, 'done');
    assert.equal(run.progress, 1);
    const seconds = events.at(-1).now / 1000;
    assert.ok(seconds > 35 && seconds < 50, `${fps}fps ${seconds.toFixed(1)}초`);
  }
});

test('덧문이 열릴 때 모자란 만큼만 내려오고, 닫힌 동안에는 등불 곁에 있어도 긁지 못한다', () => {
  const run = new ShutterWatchRun(0, 1);
  assert.deepEqual(run.step(SHUTTER.startMs - 1, [{ id: 'a', atLamp: true }]), []);
  const first = run.step(SHUTTER.startMs, [{ id: 'a', atLamp: false }]);
  assert.deepEqual(first.map(e => e.kind), ['climb', 'open']);
  assert.equal(first[0].count, SHUTTER.climbers[1] - 1);
  const full = new ShutterWatchRun(0);
  const many = Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, atLamp: false }));
  assert.deepEqual(full.step(SHUTTER.startMs, many).map(e => e.kind), ['open']);
});

test('등불 곁에 붙어 있어도 다 긁기 전에 밀어내면 처음부터 다시 긁는다', () => {
  const run = new ShutterWatchRun(0), at = (now, atLamp) => run.step(now, [{ id: 'a', atLamp }]).some(e => e.kind === 'touched');
  const open = SHUTTER.startMs;
  run.step(open, []);
  assert.equal(at(open + 10, true), false);
  assert.equal(at(open + SHUTTER.clawMs - 10, true), false);
  assert.ok(run.danger(open + SHUTTER.clawMs - 10) > 0.9);
  assert.equal(at(open + SHUTTER.clawMs, false), false, '밀려났다');
  assert.equal(run.danger(open + SHUTTER.clawMs), 0);
  assert.equal(at(open + SHUTTER.clawMs + 20, true), false);
  assert.equal(at(open + SHUTTER.clawMs * 2 + 20, true), true);
  assert.equal(run.touches, 1);
});

test('등불이 흔들리면 그 낱말만 처음부터 다시 보내고, 네 번이면 실패한다', () => {
  const run = new ShutterWatchRun(0);
  const events = play(run, 60, (_, r) => [{ id: 'x', atLamp: r.word === 1 && r.sent === 1 && r.open && r.touches === 0 }]);
  assert.equal(run.touches, 1);
  assert.equal(events.filter(e => e.kind === 'open' && e.word === 0).length, 2, '첫 낱말은 다시 보내지 않는다');
  assert.equal(events.filter(e => e.kind === 'open' && e.word === 1).length, 4);
  assert.equal(events.at(-1).kind, 'done');
  const lost = new ShutterWatchRun(0);
  const failed = play(lost, 60, () => [{ id: 'x', atLamp: true }]);
  assert.equal(failed.filter(e => e.kind === 'touched').length, SHUTTER.maxTouches);
  assert.equal(failed.at(-1).kind, 'failed');
});

test('다시 할 때는 보내던 낱말부터 잇는다', () => {
  const run = new ShutterWatchRun(0, 2);
  assert.ok(run.progress > 0.4);
  const events = play(run, 60, () => []);
  assert.deepEqual([...new Set(events.filter(e => e.kind === 'open').map(e => e.word))], [2]);
  assert.equal(events.at(-1).kind, 'done');
});

test('등불은 결계 안에 있고, 건드리는 거리는 신호대의 발치보다 넓다', () => {
  assert.ok(insideArena(SHUTTER_ARENA, SIGNAL_STAND.x, SIGNAL_STAND.y));
  assert.ok(nearLamp(0, 40) && nearLamp(-100, 0) && !nearLamp(0, 70) && !nearLamp(150, 0));
});
