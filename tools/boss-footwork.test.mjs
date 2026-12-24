import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOOTWORK, SLIDE_TURNS, footworkId, footworkSpeed, footworkStep, nextFootwork, pickWeighted, startFootwork, turnVector,
} from '../src/combat/bossFootwork.ts';
import { BOSS } from '../src/combat/bossPattern.ts';

/** 정해진 값을 차례로 돌려주는 난수 */
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('거리 재기는 부식의 집행자와 루안만 한다 (다른 보스는 저마다 제 방식으로 움직인다)', () => {
  assert.equal(footworkId('corrosion-executioner', true), 'executioner');
  assert.equal(footworkId('corrosion-executioner', false), undefined, '습격의 보통 집행자는 하지 않는다');
  assert.equal(footworkId('ruan-duelist', false, 'ruan-duel'), 'ruan-duel');
  for (const id of ['undying-gardener', 'bram-duel', 'lotus-mother']) assert.equal(footworkId('x', true, id), undefined, id);
  assert.equal(footworkId('frost-mane', false), undefined);
  assert.equal(footworkId('hagel', true), undefined);
  assert.equal(footworkId('mist-weaver', true), undefined);
  assert.equal(footworkId('slime', false), undefined);
});

test('가중치 고르기: 구간대로 고르고, 가중치가 없으면 고르지 않는다', () => {
  assert.equal(pickWeighted({ back: 0.6, hold: 0.4 }, 0), 'back');
  assert.equal(pickWeighted({ back: 0.6, hold: 0.4 }, 0.59), 'back');
  assert.equal(pickWeighted({ back: 0.6, hold: 0.4 }, 0.61), 'hold');
  assert.equal(pickWeighted({ back: 0.6, hold: 0.4 }, 0.999), 'hold');
  assert.equal(pickWeighted({}, 0.5), undefined);
});

test('공격이 끝나면 물러서서 거리를 벌린 뒤 옆걸음을 하고 끝난다', () => {
  const fw = startFootwork('executioner', 1, 1000, seq(0, 0, 0.5, 0.2));
  assert.equal(fw.move, 'back');
  assert.equal(fw.then, 'circle');
  assert.equal(fw.backTo, FOOTWORK.executioner.backTo[0]);
  assert.equal(fw.thenMs, 800, '600~1000ms의 가운데');
  // 아직 덜 벌렸다
  assert.equal(nextFootwork(fw, { now: 1200, distance: 200, blocked: false }), fw);
  // 다 벌렸으면 옆걸음
  const circle = nextFootwork(fw, { now: 1500, distance: 345, blocked: false });
  assert.equal(circle.move, 'circle');
  assert.equal(circle.at, 1500);
  assert.equal(nextFootwork(circle, { now: 2000, distance: 340, blocked: false }), circle);
  // 시간이 다 되면 끝 (다시 쫓아가 다음 공격)
  assert.equal(nextFootwork(circle, { now: 2300, distance: 340, blocked: false }), null);
});

test('따라붙어 물러서기가 길어지거나 막히면 그만두고 다음 걸음으로 간다', () => {
  const fw = startFootwork('executioner', 1, 0, seq(0, 0, 0, 0));
  assert.equal(nextFootwork(fw, { now: FOOTWORK.executioner.maxBackMs, distance: 120, blocked: false }).move, 'circle');
  assert.equal(nextFootwork(fw, { now: 100, distance: 120, blocked: true }).move, 'circle');
});

test('밀착 해소: 옆걸음·노려보기 중 바짝 붙으면 한 번 더 물러서고, 그 뒤 끝난다', () => {
  const fw = startFootwork('executioner', 1, 0, seq(0, 0, 0, 0));
  const circle = nextFootwork(fw, { now: 500, distance: fw.backTo, blocked: false });
  assert.equal(circle.move, 'circle');
  const back = nextFootwork(circle, { now: 600, distance: FOOTWORK.executioner.crowd - 1, blocked: false });
  assert.equal(back.move, 'back');
  assert.equal(back.crowdUsed, true);
  assert.equal(nextFootwork(back, { now: 900, distance: fw.backTo, blocked: false }), null, '두 번째 물러서기 뒤에는 끝난다');
});

test('옆걸음이 막히면 반대쪽으로 돈다', () => {
  const circle = { ...startFootwork('executioner', 1, 0, seq(0, 0, 0, 0)), move: 'circle', side: 1 };
  assert.equal(nextFootwork(circle, { now: 100, distance: 300, blocked: true }).side, -1);
});

test('루안은 다리가 성치 않아 짧게 한 걸음 물러난 뒤, 칼을 겨누고 서거나 천천히 돈다', () => {
  const fw = startFootwork('ruan-duel', 1, 0, seq(0, 0, 0, 0));
  assert.equal(fw.move, 'back');
  assert.equal(fw.then, 'hold');
  const hold = nextFootwork(fw, { now: FOOTWORK['ruan-duel'].maxBackMs, distance: 120, blocked: false });
  assert.equal(footworkSpeed(hold), 0);
  assert.equal(nextFootwork(hold, { now: hold.at + 1, distance: 10, blocked: false }), hold, '바짝 붙어도 더 물러나지 않는다');
});

test('물러선 거리에서 다음 공격이 이어진다', () => {
  // 집행자: 1페이즈는 돌진 거리 안, 2페이즈는 산탄 거리 밖
  assert.ok(FOOTWORK.executioner.backTo[0] <= BOSS.chargeRange);
  assert.ok(FOOTWORK.executioner.backTo[1] >= BOSS.shot.minDistance);
});

test('물러서기는 주인공 반대쪽으로, 옆걸음은 거리를 지키며 돈다', () => {
  const hero = { x: 0, y: 0 };
  const back = startFootwork('executioner', 1, 0, seq(0, 0, 0, 0));
  const step = footworkStep(back, { x: 100, y: 0 }, hero, 10);
  assert.deepEqual(step, { x: 10, y: 0 });
  assert.deepEqual(footworkStep(back, hero, hero, 10), { x: back.side * 10, y: 0 }, '겹쳐 있으면 옆으로');

  const circle = { ...back, move: 'circle', side: 1 };
  let self = { x: circle.backTo, y: 0 };
  for (let i = 0; i < 120; i++) {
    const s = footworkStep(circle, self, hero, 170 / 60);
    self = { x: self.x + s.x, y: self.y + s.y };
  }
  assert.ok(Math.atan2(self.y, self.x) > 0.5, '시계 방향으로 돌았다');
  assert.ok(Math.abs(Math.hypot(self.x, self.y) - circle.backTo) < 10, '거리를 지킨다');
  assert.ok(footworkStep({ ...circle, side: -1 }, { x: circle.backTo, y: 0 }, hero, 10).y < 0, '반대쪽으로 돈다');
  // 너무 가까우면 돌면서 거리를 되찾는다
  let near = { x: 200, y: 0 };
  for (let i = 0; i < 120; i++) {
    const s = footworkStep(circle, near, hero, 170 / 60);
    near = { x: near.x + s.x, y: near.y + s.y };
  }
  assert.ok(Math.hypot(near.x, near.y) > circle.backTo - 30);

  assert.deepEqual(footworkStep({ ...back, move: 'hold' }, { x: 100, y: 0 }, hero, 10), { x: 0, y: 0 });
  assert.deepEqual(footworkStep(back, { x: 100, y: 0 }, hero, 0), { x: 0, y: 0 });
});

test('옆걸음은 프레임 속도와 상관없이 같은 만큼 돈다', () => {
  const circle = { ...startFootwork('executioner', 1, 0, seq(0, 0, 0, 0)), move: 'circle', side: 1 };
  const angles = [20, 30, 60, 120].map((fps) => {
    let self = { x: circle.backTo, y: 0 };
    for (let i = 0; i < fps; i++) {
      const s = footworkStep(circle, self, { x: 0, y: 0 }, FOOTWORK.executioner.circleSpeed / fps);
      self = { x: self.x + s.x, y: self.y + s.y };
    }
    return Math.atan2(self.y, self.x);
  });
  for (const a of angles) assert.ok(Math.abs(a - angles[2]) < 0.02, `${a} vs ${angles[2]}`);
});

test('막힌 걸음은 처음엔 그대로, 그다음 좌우로 틀어 보되 원래 방향 성분은 남긴다(결계를 따라 미끄러지며 물러난다)', () => {
  assert.equal(SLIDE_TURNS[0], 0);
  for (const turn of SLIDE_TURNS) {
    const v = turnVector(3, 4, turn);
    assert.ok(Math.abs(Math.hypot(v.x, v.y) - 5) < 1e-9, '길이는 그대로');
    assert.ok((v.x * 3 + v.y * 4) / 25 > 0.3, `원래 방향 성분이 남는다: ${turn}`);
  }
  // 좌우를 번갈아 튼다
  assert.ok(SLIDE_TURNS.some((t) => t > 0) && SLIDE_TURNS.some((t) => t < 0));
  const right = turnVector(1, 0, Math.PI / 2);
  assert.ok(Math.abs(right.x) < 1e-9 && Math.abs(right.y - 1) < 1e-9);
});
