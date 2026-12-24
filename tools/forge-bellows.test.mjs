import test from 'node:test';
import assert from 'node:assert/strict';
import { BELLOWS, BellowsRun, FORGE_CALLS, bellowsReady } from '../src/story/forgeBellows.ts';
import { talkOffer } from '../src/story/talkOffers.ts';

/** 빛깔 가운데를 보고 밟고 떼는 손 */
const steady = run => run.heat < (run.wanted.from + run.wanted.to) / 2;
function play(hand, step = 16, limit = 120_000) {
  const run = new BellowsRun(), events = [];
  let time = 0;
  for (; !run.done && time < limit; time += step) events.push(...run.step(step, hand(run, time)));
  return { run, events, time };
}

test('풀무: 빛깔을 맞추면 세 번 부른 끝에 다 벼려진다', () => {
  const { run, events, time } = play(steady);
  assert.ok(run.done);
  assert.deepEqual(events.map(e => e.kind), ['call', 'call', 'done']);
  assert.ok(time < BELLOWS.callMs * FORGE_CALLS.length * 1.8, `${time}ms`);
  assert.equal(run.progress, 1);
});

test('풀무: 서툰 손(1초 늦게 보는 손)도 끝낼 수 있다', () => {
  let seen = 0, press = true;
  const { run } = play((r, time) => { if (time >= seen) { seen = time + 350; press = steady(r); } return press; });
  assert.ok(run.done);
});

test('풀무: 손을 놓으면 불이 꺼져 처음부터, 밟기만 하면 벼려지지 않는다', () => {
  const idle = new BellowsRun();
  assert.deepEqual(idle.step(1500, false), [{ kind: 'out' }]);
  assert.equal(idle.outs, 1);
  assert.equal(idle.call, 0);
  const wild = new BellowsRun();
  wild.step(20_000, true);
  assert.ok(!wild.done && wild.call <= 1);
});

test('풀무: 화면이 끊겨도 같은 손이면 결과가 같다', () => {
  const at = step => { const run = new BellowsRun(); for (let t = 0; t < 1200; t += step) run.step(step, t < 600); return run.heat; };
  assert.ok(Math.abs(at(10) - at(50)) < 1e-9);
});

test('풀무: 대장간에서 맡긴 직후와 그 뒤의 평소 대화에 묻고, 밟은 뒤에는 묻지 않는다', () => {
  const at = step => ({ 'second-forging': { status: 'active', step, count: 0 } });
  assert.ok(bellowsReady(at(0)) && !bellowsReady(at(1)) && !bellowsReady({}));
  assert.deepEqual(talkOffer('npc-doran', 'in-smithy', at(0), undefined), { kind: 'forge-bellows' });
  assert.deepEqual(talkOffer('npc-doran', 'in-smithy', at(0), { accepted: { id: 'second-forging' } }), { kind: 'forge-bellows' });
  assert.equal(talkOffer('npc-doran', 'in-smithy', { 'second-forging': { status: 'done', step: 2, count: 0 } }, undefined)?.kind, 'gear-shop');
});
