import assert from 'node:assert/strict';
import test from 'node:test';
import { HIT_FEEL } from '../src/config.ts';
import { CAMERA_KICK, CameraKicks, pushCurve } from '../src/core/cameraKick.ts';

const FRAME = 1000 / 60;
/** 끝날 때까지의 화면 자리들 */
function play(kicks, frame = FRAME) {
  const path = [];
  while (kicks.running && path.length < 500) { const { x, y } = kicks.step(frame); path.push({ x, y }); }
  return path;
}

test('맞은 쪽으로 한 번 밀렸다가 돌아온다', () => {
  assert.equal(pushCurve(0), 0);
  assert.equal(pushCurve(1), 0);
  const kicks = new CameraKicks();
  kicks.push(180, { x: 3, y: 4 }, 16);
  const path = play(kicks);
  for (const { x, y } of path) {
    assert.ok(x >= 0 && y >= 0, '반대쪽으로 튀지 않는다');
    assert.ok(Math.abs(x * 4 - y * 3) < 1e-6, '맞은 방향 위에서만 움직인다');
  }
  const sizes = path.map(p => Math.hypot(p.x, p.y)), peak = Math.max(...sizes), top = sizes.indexOf(peak);
  assert.ok(peak > 5 && peak <= 16 * CAMERA_KICK.pushScale * 1.1, `${peak}`);
  assert.ok(sizes.every((s, i) => i === 0 || (i <= top ? s >= sizes[i - 1] : s <= sizes[i - 1])), '한 번만 오르내린다');
  assert.equal(sizes.at(-1), 0);
});

test('한 프레임에 크게 튀지 않는다: 가장 센 것도 이어지는 곡선이다', () => {
  const WIDTH = 1480;
  const blows = Object.values(HIT_FEEL.shake).map(([ms, power]) => k => k.push(ms, { x: 1, y: 0 }, power * WIDTH));
  for (const start of [...blows, k => k.rumble(1000, 0.011 * WIDTH)]) {
    const kicks = new CameraKicks();
    start(kicks);
    let last = { x: 0, y: 0 };
    for (const spot of play(kicks)) {
      assert.ok(Math.hypot(spot.x - last.x, spot.y - last.y) <= 5.5, `${Math.hypot(spot.x - last.x, spot.y - last.y)}`);
      last = spot;
    }
    assert.deepEqual(last, { x: 0, y: 0 });
  }
});

test('아주 짧게 불러도 끊겨 보이지 않을 만큼 이어지고, 방향이 없는 밀기는 울림이 된다', () => {
  const kicks = new CameraKicks();
  kicks.push(40, { x: 1, y: 0 }, 10);
  assert.ok(play(kicks).length * FRAME >= CAMERA_KICK.minMs);
  kicks.push(200, { x: 0, y: 0 }, 10);
  assert.ok(play(kicks).some(p => p.y !== 0));
});

test('겹친 흔들림은 앞의 것을 끊지 않고 더해지며, 정해진 거리를 넘지 않는다', () => {
  const kicks = new CameraKicks();
  kicks.push(200, { x: 1, y: 0 }, 10);
  for (let i = 0; i < 4; i++) kicks.step(FRAME);
  const before = { ...kicks.step(0) };
  kicks.push(200, { x: 0, y: 1 }, 10);
  const { x, y } = kicks.step(1);
  assert.ok(Math.hypot(x - before.x, y - before.y) < 0.5, '새 흔들림이 시작돼도 자리가 튀지 않는다');
  for (let i = 0; i < 9; i++) kicks.push(300, { x: 1, y: 0 }, 60);
  for (const p of play(kicks)) assert.ok(Math.hypot(p.x, p.y) <= CAMERA_KICK.maxOffset + 1e-6);
  kicks.rumble(400, 10);
  kicks.clear();
  assert.equal(kicks.running, false);
});
