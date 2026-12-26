import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAYER_SPEED } from '../src/config.ts';
import { ROUNDS, SNORE, WARD, WardVisitorRun, besideBed, laneCenter, laneOf, snoreAt } from '../src/combat/wardVisitor.ts';

const BEDS = [{ x: 563, y: 530 }, { x: 974, y: 530 }];
const STEP = 16;
const still = (x, y, more = {}) => ({ x, y, swung: false, rolled: false, ...more });

test('코 고는 소리는 고르게 돌고, 멎기 전에 머뭇거린다', () => {
  assert.equal(snoreAt(0), 'loud');
  assert.equal(snoreAt(SNORE.loudMs + 1), 'falter');
  assert.equal(snoreAt(SNORE.loudMs + SNORE.falterMs + 1), 'hush');
  assert.equal(snoreAt(SNORE.loudMs + SNORE.falterMs + SNORE.hushMs + 1), 'loud');
});

test('줄은 셋이고, 벽마다 비는 줄은 그 안에 있다', () => {
  for (let lane = 0; lane < WARD.lanes; lane++) assert.equal(laneOf(laneCenter(lane)), lane);
  for (const round of ROUNDS) for (const gap of round.gaps) assert.ok(gap >= 0 && gap < WARD.lanes);
});

/** 벽의 빈 줄로 옮겨 가며 걷는 시온 */
function walkThrough(run, { cut = false, speed = PLAYER_SPEED * WARD.walkScale } = {}) {
  const hero = { ...WARD.start }, seen = [];
  for (let now = 0; now < 120_000; now += STEP) {
    const dt = STEP / 1000;
    const wall = run.walls.filter(w => !w.passed && w.x < hero.x + 30).sort((a, b) => b.x - a.x)[0];
    const lane = wall && !cut ? wall.gap : laneOf(hero.y), dy = laneCenter(lane) - hero.y;
    hero.y += Math.sign(dy) * Math.min(Math.abs(dy), speed * dt);
    if (!wall || cut || Math.abs(dy) < 20 || hero.x - wall.x > 260) hero.x -= speed * dt;
    const swung = cut && !!wall && wall.cut === undefined && hero.x - wall.x < 120 && run.snore(now) === 'loud' && !besideBed(hero, BEDS);
    for (const e of run.step(now, dt, { ...hero, swung, rolled: false })) {
      seen.push(e.kind);
      if (e.to) Object.assign(hero, e.to);
      if (e.kind === 'done') return { now, seen };
    }
  }
  return { seen };
}

test('빈 줄로 지나면 세 판을 지나 침상에 닿는다', () => {
  const { now, seen } = walkThrough(new WardVisitorRun(0, BEDS));
  assert.ok(now, '끝까지 가야 한다');
  assert.equal(seen.filter(k => k === 'gust').length, ROUNDS.length - 1);
  assert.equal(seen.includes('woke'), false);
  assert.ok(now > 8000, `너무 빨리 끝난다: ${now}`);
});

test('코 고는 동안 칼로 벽을 뚫어도 지나갈 수 있다', () => {
  const { now, seen } = walkThrough(new WardVisitorRun(0, BEDS), { cut: true });
  assert.ok(now);
  assert.ok(seen.includes('cut'));
  assert.equal(seen.includes('stir'), false);
});

test('벽에 닿으면 밀려나고, 시작 자리보다 뒤로는 가지 않는다', () => {
  const run = new WardVisitorRun(0, BEDS), hero = { x: 1000, y: laneCenter(0) };
  for (let now = 0; now < 5000; now += STEP) {
    const pushed = run.step(now, STEP / 1000, still(hero.x, hero.y)).find(e => e.kind === 'pushed');
    if (!pushed) continue;
    assert.equal(ROUNDS[0].gaps[0], 1);
    assert.equal(pushed.to.x, 1000 + WARD.push);
    return;
  }
  assert.fail('벽이 닿지 않았다');
});

test('소리가 멎은 동안 휘두르거나 구르면 뒤척이고, 세 번이면 처음부터 한다', () => {
  const run = new WardVisitorRun(0, BEDS), hush = SNORE.loudMs + SNORE.falterMs + 100, far = [1255, laneCenter(2)];
  assert.deepEqual(run.step(1000, 0, still(...far, { swung: true })).filter(e => e.kind === 'stir'), [], '코 고는 동안은 묻힌다');
  assert.equal(run.step(hush, 0, still(...far, { swung: true })).find(e => e.kind === 'stir').count, 1);
  assert.equal(run.step(hush + 200, 0, still(...far, { rolled: true })).find(e => e.kind === 'stir').count, 2);
  run.round = 1;
  assert.ok(run.step(hush + 400, 0, still(...far, { swung: true })).some(e => e.kind === 'woke'));
  assert.deepEqual(run.step(hush + 500, 0, still(...far)), [], '깨는 동안은 멈춘다');
  assert.ok(run.step(hush + 400 + WARD.wakeMs, 0, still(...far)).some(e => e.kind === 'restart'));
  assert.deepEqual([run.round, run.stirs, run.phase], [0, 0, 'play']);
  // 대화창을 닫자마자 restartNow를 부르면 wakeMs를 기다리지 않고 즉시 첫 판으로 돌아간다.
  const t2 = hush + 400 + WARD.wakeMs + hush;
  run.round = 2;
  run.step(t2, 0, still(...far, { swung: true }));
  run.step(t2 + 100, 0, still(...far, { swung: true }));
  assert.ok(run.step(t2 + 200, 0, still(...far, { swung: true })).some(e => e.kind === 'woke'));
  run.restartNow(t2 + 200);
  assert.deepEqual([run.round, run.stirs, run.phase], [0, 0, 'play']);
});

test('침상 바로 곁에서 휘두르면 코 고는 소리에도 묻히지 않는다', () => {
  assert.equal(besideBed({ x: 974, y: 600 }, BEDS), true);
  assert.equal(besideBed({ x: 974, y: 700 }, BEDS), false);
  const run = new WardVisitorRun(0, BEDS);
  assert.equal(run.step(1000, 0, still(974, 600, { swung: true })).find(e => e.kind === 'stir').why, 'bedside');
});
