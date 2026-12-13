import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOOTWORK, SLIDE_TURNS, footworkId, footworkSpeed, footworkStep, nextFootwork, pickWeighted, startFootwork, turnVector,
} from '../src/combat/bossFootwork.ts';
import { BOSS } from '../src/combat/bossPattern.ts';
import { SWAMP_MAW } from '../src/combat/swampMaw.ts';

/** SWAMP_JET.attackRange (combat/SwampWaterJet.ts는 그림을 불러 Node에서 읽을 수 없다) */
const WATER_JET_RANGE = 355;

/** 정해진 값을 차례로 돌려주는 난수 */
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('거리 재기는 다섯 보스만 한다 (버티기 전투와 보통 적은 하지 않는다)', () => {
  assert.equal(footworkId('corrosion-executioner', true), 'executioner');
  assert.equal(footworkId('corrosion-executioner', false), undefined, '습격의 보통 집행자는 하지 않는다');
  for (const id of ['swamp-maw', 'undying-gardener', 'frost-mane', 'bram-duel']) assert.equal(footworkId('x', false, id), id);
  assert.equal(footworkId('hagel', true), undefined);
  assert.equal(footworkId('mist-weaver', true), undefined);
  assert.equal(footworkId('slime', false), undefined);
});

test('가중치 고르기: 구간대로 고르고, 가중치가 없으면 고르지 않는다', () => {
  assert.equal(pickWeighted({ back: 0.6, sink: 0.4 }, 0), 'back');
  assert.equal(pickWeighted({ back: 0.6, sink: 0.4 }, 0.59), 'back');
  assert.equal(pickWeighted({ back: 0.6, sink: 0.4 }, 0.61), 'sink');
  assert.equal(pickWeighted({ back: 0.6, sink: 0.4 }, 0.999), 'sink');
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
  const fw = startFootwork('frost-mane', 1, 0, seq(0, 0.9, 0, 0));
  assert.equal(fw.then, 'hold');
  const hold = nextFootwork(fw, { now: 500, distance: 260, blocked: false });
  assert.equal(hold.move, 'hold');
  const back = nextFootwork(hold, { now: 600, distance: FOOTWORK['frost-mane'].crowd - 1, blocked: false });
  assert.equal(back.move, 'back');
  assert.equal(back.crowdUsed, true);
  assert.equal(nextFootwork(back, { now: 900, distance: 260, blocked: false }), null, '두 번째 물러서기 뒤에는 끝난다');
});

test('옆걸음이 막히면 반대쪽으로 돈다', () => {
  const circle = { ...startFootwork('undying-gardener', 1, 0, seq(0, 0, 0, 0)), move: 'circle', side: 1 };
  assert.equal(nextFootwork(circle, { now: 100, distance: 300, blocked: true }).side, -1);
});

test('브람은 한 발 물러서기만 하고, 옆걸음은 결투 발놀림이 맡는다', () => {
  const fw = startFootwork('bram-duel', 1, 0, seq(0.3));
  assert.equal(fw.move, 'back');
  assert.equal(fw.then, null);
  assert.equal(nextFootwork(fw, { now: 200, distance: 215, blocked: false }), null);
  assert.ok(FOOTWORK['bram-duel'].maxBackMs <= 500, '짧게 끊는다');
});

test('진흙 아가리는 가끔 가라앉아 물러나고, 그 뒤 노려본다', () => {
  const sink = startFootwork('swamp-maw', 1, 0, seq(0.9, 0, 0, 0));
  assert.equal(sink.move, 'sink');
  assert.equal(sink.then, 'hold');
  assert.equal(footworkSpeed(sink), FOOTWORK['swamp-maw'].sinkSpeed);
  assert.equal(nextFootwork(sink, { now: FOOTWORK['swamp-maw'].maxSinkMs, distance: 100, blocked: false }).move, 'hold');
  assert.equal(nextFootwork(sink, { now: FOOTWORK['swamp-maw'].maxBackMs, distance: 100, blocked: false }), sink,
    '가라앉는 그림이 있어 물러서기보다 오래 갈 수 있다');
});

test('물러선 거리에서 다음 공격이 이어진다', () => {
  // 집행자: 1페이즈는 돌진 거리 안, 2페이즈는 산탄 거리 밖
  assert.ok(FOOTWORK.executioner.backTo[0] <= BOSS.chargeRange);
  assert.ok(FOOTWORK.executioner.backTo[1] >= BOSS.shot.minDistance);
  // 진흙 아가리: 물러선 자리에서 물줄기가 닿고, 파고들기 거리보다 멀다
  for (const d of FOOTWORK['swamp-maw'].backTo) {
    assert.ok(d <= WATER_JET_RANGE);
    assert.ok(d >= SWAMP_MAW.dive.minDistance);
  }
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
  const circle = { ...startFootwork('frost-mane', 1, 0, seq(0, 0, 0, 0)), move: 'circle', side: 1 };
  const angles = [20, 30, 60, 120].map((fps) => {
    let self = { x: circle.backTo, y: 0 };
    for (let i = 0; i < fps; i++) {
      const s = footworkStep(circle, self, { x: 0, y: 0 }, FOOTWORK['frost-mane'].circleSpeed / fps);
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
