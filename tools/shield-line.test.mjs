import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insideArena } from '../src/combat/bossArena.ts';
import { SHIELD_LINE, SHIELD_ROUNDS, ShieldLineRun, onMark } from '../src/combat/shieldLine.ts';
import { SHIELD_ARENA } from '../src/world/plateauFoot.ts';

const STEP = 50;
function play(follow, start = { x: 60, y: 40 }) {
  const run = new ShieldLineRun(0, { x: 0, y: 0 }), hero = { ...start }, seen = [];
  for (let now = 0; now < 200_000 && run.phase !== 'done'; now += STEP) {
    for (const e of run.step(now, hero, 0)) {
      seen.push(e.kind);
      if (e.kind === 'call' && follow) Object.assign(hero, e.mark);
      if (e.kind === 'call' && !follow) { hero.x = e.mark.x + 500; hero.y = e.mark.y; }
    }
  }
  return { run, seen, count: kind => seen.filter(k => k === kind).length };
}

test('구령에 맞춰 서면 기사들이 모두 막아 준다', () => {
  const { run, count } = play(true);
  assert.equal(run.phase, 'done');
  assert.equal(count('covered'), SHIELD_ROUNDS.length);
  assert.equal(count('exposed'), 0);
});

test('자리를 놓치면 그 구령마다 한 번씩만 맞고, 싸움은 이어진다', () => {
  const { run, count } = play(false);
  assert.equal(run.phase, 'done');
  assert.equal(count('exposed'), SHIELD_ROUNDS.length);
  assert.equal(run.covered, 0);
});

test('「버텨!」는 부를 때 선 자리이고, 떼가 다 지날 때까지 떠나면 안 된다', () => {
  const run = new ShieldLineRun(0, { x: 0, y: 0 });
  run.index = SHIELD_ROUNDS.findIndex(r => r.order === 'hold');
  const hero = { x: 123, y: -45 };
  let now = 0, call;
  while (!call) call = run.step(now += STEP, hero, 0).find(e => e.kind === 'call');
  assert.deepEqual(call.mark, hero);
  while (run.phase !== 'rush') run.step(now += STEP, hero, 0);
  assert.equal(run.rushMs, SHIELD_LINE.holdRushMs);
  assert.equal(run.step(now + 400, { x: 400, y: 0 }, 0)[0].kind, 'exposed');
});

test('마물이 남아 있으면 싸울 시간을 다 준 뒤에 부르고, 마지막에는 다 물리쳐야 끝난다', () => {
  const run = new ShieldLineRun(0, { x: 0, y: 0 });
  run.step(0, { x: 0, y: 0 }, 2);
  assert.deepEqual(run.step(SHIELD_LINE.meleeMs - 1, { x: 0, y: 0 }, 2), []);
  assert.equal(run.step(SHIELD_LINE.meleeMs, { x: 0, y: 0 }, 2)[0].kind, 'call');
  run.phase = 'last';
  assert.deepEqual(run.step(90_000, { x: 0, y: 0 }, 1), []);
  assert.equal(run.step(90_050, { x: 0, y: 0 }, 0)[0].kind, 'done');
});

test('설 자리와 마물이 나오는 자리는 결계 안이다', () => {
  const { x, y } = SHIELD_ARENA;
  for (const side of [-1, 1]) assert.ok(insideArena(SHIELD_ARENA, x + SHIELD_LINE.spread * side, y));
  for (const round of SHIELD_ROUNDS) for (const f of round.foes) assert.ok(insideArena(SHIELD_ARENA, x + f.dx, y + f.dy), `${f.key} ${f.dx},${f.dy}`);
  assert.equal(onMark({ x: 0, y: 0 }, { x: SHIELD_LINE.mark.rx + 1, y: 0 }), false);
});
