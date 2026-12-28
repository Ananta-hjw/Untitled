// 13장의 돌 퍼즐 셋(두드림, 결 읽기, 돌탑)과 천장이 버티는 동안의 규칙
import assert from 'node:assert/strict';
import test from 'node:test';
import { CEILING_HOLD, CeilingHoldRun, MINE_HEAPS, countWord } from '../src/combat/ceilingHold.ts';
import { GRAIN_STONES, STONE_GRAIN, StoneGrain, standsOf } from '../src/story/stoneGrain.ts';
import { KNOCK_GAPS, KNOCK_SPOTS, StoneKnock, TRAPPED_AT, circlesThrough } from '../src/story/stoneKnock.ts';
import { StoneTower, TOWER_LIMIT, TOWER_PLACES, TOWER_STONES } from '../src/story/stoneTower.ts';

test('두드림: 세 동그라미가 모두 지나는 틈은 하나뿐이고, 나머지는 많아야 하나만 지난다', () => {
  assert.equal(circlesThrough(TRAPPED_AT), 3);
  for (const gap of KNOCK_GAPS) if (gap !== TRAPPED_AT) assert.ok(circlesThrough(gap) <= 1, gap.label);
  assert.ok(KNOCK_GAPS.filter(gap => circlesThrough(gap) === 1).length >= 3, '동그라미 하나만 보고 고르면 틀린다');
  for (const a of KNOCK_GAPS) for (const b of KNOCK_GAPS) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 110, `${a.label}·${b.label}`);
});

test('두드림: 대답이 돌아올 때까지 동그라미가 커지고, 셋을 다 들어야 고를 수 있다', () => {
  const knock = new StoneKnock();
  assert.equal(knock.pick('wet-gap'), false, '듣기 전에는 고를 수 없다');
  assert.equal(knock.misses, 0);
  const waits = KNOCK_SPOTS.map((_, i) => {
    assert.ok(knock.knock(i));
    assert.equal(knock.knock(i), false, '기다리는 동안에는 두드리지 않는다');
    let ms = 0, last = 0;
    for (;;) {
      ms += 16;
      const heard = knock.step(16);
      if (heard === 'answer') break;
      const ring = knock.rings.at(-1);
      assert.ok(ring.rx > last && !ring.answered);
      last = ring.rx;
      assert.ok(ms < 6000);
    }
    return ms;
  });
  assert.ok(waits[0] < waits[2] && waits[2] < waits[1], '멀수록 늦게 온다');
  assert.ok(knock.ready && knock.rings.length === 3 && knock.rings.every(ring => ring.answered));
  assert.equal(knock.pick('dry-crack'), false);
  assert.equal(knock.misses, 1);
  assert.ok(knock.pick('wet-gap') && knock.solved);
});

test('결 읽기: 진짜 결이 먼저 마르고 곧 모두 같아 보이며, 결의 끝에서 쳐야 갈라진다', () => {
  const grain = new StoneGrain();
  assert.equal(grain.strike(grain.grain), undefined, '물을 붓기 전에는 칠 수 없다');
  for (const [i, stone] of GRAIN_STONES.entries()) {
    assert.equal(grain.index, i);
    grain.pour();
    assert.equal(grain.look, 'wet');
    grain.step(STONE_GRAIN.wetMs + 300);
    assert.equal(grain.look, 'grain');
    assert.deepEqual(stone.lines.map((_, line) => grain.dryness(line) > 0.5), stone.lines.map((_, line) => line === grain.grain));
    grain.step(stone.showMs + 300);
    assert.equal(grain.look, 'same');
    assert.ok(stone.lines.every((_, line) => grain.dryness(line) === 1));
    const before = grain.grain;
    assert.equal(grain.strike((before + 1) % stone.lines.length), 'chip');
    assert.equal(grain.look, 'dry', '틀리면 다시 부어야 한다');
    assert.notEqual(grain.grain, before, '결도 새로 찾는다');
    grain.pour();
    grain.step(STONE_GRAIN.wetMs + 10);
    assert.equal(grain.strike(grain.grain), 'split');
  }
  assert.ok(grain.done && grain.misses === GRAIN_STONES.length);
  assert.ok(GRAIN_STONES.every((stone, i) => !i || (stone.showMs < GRAIN_STONES[i - 1].showMs && stone.lines.length > GRAIN_STONES[i - 1].lines.length)));
});

test('결 읽기: 서는 자리끼리 겹치지 않는다', () => {
  for (const stone of GRAIN_STONES) {
    const stands = stone.lines.flatMap(line => [0, 1].map(end => standsOf({ x: 0, y: 0 }, line, end)));
    for (const [i, a] of stands.entries()) for (const b of stands.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 60);
  }
});

test('돌탑: 넓적한 면을 아래로, 기운 쪽과 반대로 비켜 놓으면 일곱을 다 쌓는다', () => {
  const tower = new StoneTower();
  assert.equal(tower.lay(true, 0), 'narrow', '첫 돌을 뒤집으면 좁은 면이 아래로 간다');
  assert.equal(tower.misses, 1);
  tower.settle();
  assert.ok(tower.done && Math.abs(tower.lean) <= TOWER_LIMIT);
  // 무게를 읽지 않고 가운데에만 놓으면 무너진다.
  const careless = new StoneTower(), results = TOWER_STONES.map(() => careless.lay(careless.next.wideUp, 0));
  assert.ok(results.includes('leaned'));
  assert.equal(TOWER_PLACES.length * 2, 6, '고르기 창의 여섯 줄에 들어간다');
});

test('돌탑: 다 쌓는 길은 있지만 찍어서는 거의 되지 않는다', () => {
  let ways = 0, all = 0;
  const walk = (lean, i) => {
    if (i === TOWER_STONES.length) { ways++; return; }
    const { heavy, wideUp } = TOWER_STONES[i];
    for (const { place } of TOWER_PLACES) {
      const next = lean + (wideUp ? -heavy : heavy) + place;
      if (Math.abs(next) <= TOWER_LIMIT) walk(next, i + 1);
    }
  };
  walk(0, 0);
  all = 6 ** TOWER_STONES.length;
  assert.ok(ways > 0 && ways / all < 0.001, `${ways}/${all}`);
});

const beats = n => n * CEILING_HOLD.beatMs;

test('천장: 더미를 열 때마다 다음 마물이 나오고, 셋을 다 열면 끝난다', () => {
  const run = new CeilingHoldRun(0);
  assert.deepEqual(run.step(10), [{ kind: 'foes', heap: 0 }]);
  assert.deepEqual(run.step(20), []);
  assert.equal(run.strike(MINE_HEAPS[0].keystone), 'broken');
  assert.deepEqual(run.step(30), [{ kind: 'foes', heap: 1 }]);
  assert.deepEqual(run.step(beats(30)), [{ kind: 'call', count: 30 }]);
  assert.equal(run.strike(MINE_HEAPS[1].keystone), 'broken');
  run.step(beats(31));
  assert.equal(run.strike(MINE_HEAPS[2].keystone), 'out');
  assert.ok(run.done);
  assert.deepEqual(run.step(beats(200)), [], '다 나온 뒤에는 무너지지 않는다');
});

test('천장: 엉뚱한 돌을 치면 셈이 넘어가고, 백이 되면 실패한다. 되돌아가면 열어 둔 더미는 그대로다', () => {
  const run = new CeilingHoldRun(0);
  const wrong = MINE_HEAPS[0].keystone === 0 ? 1 : 0;
  assert.equal(run.strike(wrong), 'wrong');
  assert.equal(run.count(beats(10)), 10 + CEILING_HOLD.wrongBeats);
  run.strike(MINE_HEAPS[0].keystone);
  const events = run.step(beats(100));
  assert.deepEqual(events.at(-1), { kind: 'failed' });
  assert.equal(run.strike(MINE_HEAPS[1].keystone), undefined);
  const again = new CeilingHoldRun(beats(100), run.opened, run.retryCount(beats(100)));
  assert.equal(again.opened, 1);
  assert.equal(again.count(beats(100)), CEILING_HOLD.retryAt[1]);
  assert.deepEqual(again.step(beats(100)), [{ kind: 'foes', heap: 1 }], '이미 알린 셈은 다시 알리지 않는다');
  assert.ok(CEILING_HOLD.retryAt.every((count, i) => CEILING_HOLD.limit - count >= 35 && (!i || count > CEILING_HOLD.retryAt[i - 1])));
});

test('카이렌이 세는 말', () => {
  assert.deepEqual([30, 50, 70, 92, 99, 8].map(countWord), ['서른', '쉰', '일흔', '아흔둘', '아흔아홉', '여덟']);
});
