import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HAGEL, HAGEL_FINAL_AT, HAGEL_ORDER, HagelTrialRun, hagelPost, hagelSpikeBurstCount, keepWallSide, lineCoords, nextHagelSkill, onWall, riseBetween, wallCoords,
} from '../src/combat/hagelTrial.ts';
import { CART_GUARD_MARK, FROST_CART, HAGEL_ARENA, HAGEL_RISE } from '../src/world/blizzardPass.ts';

const DT = 1 / 60;
const FRAME = 1000 / 60;

/** 시온을 hero(함수면 매 걸음 자리를 정한다)에 두고 ms만큼 걸음을 돌린다. */
function run(r, clock, hero, ms, dodging = false, tryParry = undefined) {
  const events = [];
  for (let t = 0; t < ms; t += FRAME) {
    clock.now += FRAME;
    const at = typeof hero === 'function' ? hero(r) : hero;
    events.push(...r.step(clock.now, DT, at, dodging, tryParry));
  }
  return events;
}

/** 그 일이 생길 때까지 (최대 120초) */
function until(r, clock, hero, pick, dodging = false, tryParry = undefined) {
  const events = [];
  for (let t = 0; t < 120_000; t += FRAME) {
    const got = run(r, clock, hero, FRAME, dodging, tryParry);
    events.push(...got);
    if (got.some(pick)) return events;
  }
  assert.fail('일어나지 않았다');
}

/** 다음 기술이 skill이 될 때까지 차례를 넘긴 시험 (그 기술을 막 쓰기 시작한 때) */
function atSkill(skill, hero) {
  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  r.count = HAGEL_ORDER.indexOf(skill);
  until(r, clock, hero, e => e.kind === 'skill');
  assert.equal(r.cast?.skill, skill);
  return { r, clock };
}

/** 하겔과 수레 사이 줄 위의 자리 (쐐기를 몸으로 막는 자리) */
const onSpikeLine = r => {
  const line = r.cast?.skill === 'spikes' ? r.cast.line : undefined;
  if (!line) return { x: (r.hagel.x + r.cart.x) / 2, y: (r.hagel.y + r.cart.y) / 2 };
  const along = lineCoords(line, r.cart).along / 2;
  return { x: line.from.x + line.dir.x * along, y: line.from.y + line.dir.y * along };
};
const farAway = { x: HAGEL_ARENA.x - 100, y: HAGEL_ARENA.y + 250 };

test('기술 차례: 솟는 땅 다음은 늘 서리 쐐기, 네 기술을 다 쓴다', () => {
  for (let i = 0; i < HAGEL_ORDER.length * 2; i++) {
    if (nextHagelSkill(i) === 'rise') assert.equal(nextHagelSkill(i + 1), 'spikes');
  }
  assert.deepEqual([...new Set(HAGEL_ORDER)].sort(), ['rise', 'shove', 'spikes', 'wall']);
  assert.equal(nextHagelSkill(HAGEL_ORDER.length), HAGEL_ORDER[0]);
});

test('첫 기술은 openingMs 뒤에, 한 번에 하나씩 쓴다', () => {
  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  assert.deepEqual(r.hagel, HAGEL_RISE);
  assert.deepEqual(run(r, clock, farAway, HAGEL.openingMs - 2 * FRAME).filter(e => e.kind === 'skill'), []);
  const first = run(r, clock, farAway, 3 * FRAME).filter(e => e.kind === 'skill');
  assert.deepEqual(first, [{ kind: 'skill', skill: HAGEL_ORDER[0] }]);
  // 기술이 끝나기 전에는 다음 기술을 쓰지 않는다
  let casting = 0;
  for (let t = 0; t < 20_000; t += FRAME) {
    clock.now += FRAME;
    const had = r.cast;
    const events = r.step(clock.now, DT, farAway, false);
    if (events.some(e => e.kind === 'skill')) {
      assert.equal(had, undefined, '쓰던 기술이 끝난 뒤에만 다음 기술');
      casting++;
    }
  }
  assert.ok(casting >= 3);
});

test('서리 창: 경로 위에서 패링으로 쳐내면 시온 무피해·수레 방어·진행 보너스', () => {
  const { r, clock } = atSkill('spikes', farAway);
  const block = onSpikeLine(r);
  const beforeProgress = r.progress;
  const events = until(r, clock, block, e => e.kind === 'spike-hero', false, () => 'perfect');
  const hit = events.find(e => e.kind === 'spike-hero');
  assert.equal(hit.hit, false);
  assert.equal(hit.parried, 'perfect');
  assert.equal(events.some(e => e.kind === 'cart-hit'), false, '패링하면 수레에 닿지 않는다');
  assert.equal(r.cartHits, 0);
  assert.ok(r.cast?.stop < lineCoords(r.cast.line, r.cart).along);
  assert.ok(r.progress >= beforeProgress + HAGEL.spikes.parryBonus, '정밀 패링 시 진행 막대 보너스');
  // 잔여 비행 시간 동안 수레에 닿지 않아야 한다
  const rest = run(r, clock, block, 1500, false, () => 'perfect');
  assert.equal(rest.some(e => e.kind === 'cart-hit'), false);
});

test('서리 창: 패링하지 않고 그냥 맞으면 시온도 피해를 입고 수레까지 관통해 맞는다', () => {
  const { r, clock } = atSkill('spikes', farAway);
  const block = onSpikeLine(r);
  const events = until(r, clock, block, e => e.kind === 'cart-hit', false, () => 'none');
  const heroHit = events.find(e => e.kind === 'spike-hero');
  assert.equal(heroHit?.hit, true, '패링하지 않아 시온이 맞는다');
  assert.equal(heroHit?.parried, 'none');
  assert.deepEqual(events.find(e => e.kind === 'cart-hit'), { kind: 'cart-hit', count: 1, by: 'spikes' });
  assert.equal(r.cartHits, 1);
});

test('서리 창: 패링 대신 구르기만 하면 시온은 안 맞지만 수레까지 날아가 닿는다', () => {
  const { r, clock } = atSkill('spikes', farAway);
  const events = until(r, clock, onSpikeLine(r), e => e.kind === 'cart-hit', true, () => 'perfect');
  assert.equal(events.some(e => e.kind === 'spike-hero'), false);
  assert.equal(r.cartHits, 1, '구르기로 피하면 수레를 막지 못한다');
});

test('서리 창: 아무도 막지 않으면 수레에 닿는다', () => {
  const { r, clock } = atSkill('spikes', farAway);
  const events = until(r, clock, farAway, e => e.kind === 'cart-hit');
  assert.deepEqual(events.find(e => e.kind === 'cart-hit'), { kind: 'cart-hit', count: 1, by: 'spikes' });
  assert.equal(r.cartHits, 1);
});

test('서리 창: 이미 지나간 경로 뒤로 걸어 들어가면 빈 허공에 맞거나 창이 되돌아오지 않는다', () => {
  const { r, clock } = atSkill('spikes', farAway);
  const line = r.cast.line;
  const cartAlong = lineCoords(line, r.cart).along;
  const behindAlong = Math.min(110, cartAlong * 0.25);
  const nearOrigin = { x: line.from.x + line.dir.x * behindAlong, y: line.from.y + line.dir.y * behindAlong };
  // 창이 behindAlong보다 120px 이상 앞을 지나갈 때까지 멀리 서 있는다
  const flyPastMs = HAGEL.spikes.telegraphMs + ((behindAlong + 120) / HAGEL.spikes.speed) * 1000;
  run(r, clock, farAway, flyPastMs);
  assert.equal(r.cast?.skill, 'spikes');
  assert.equal(r.cast?.resolved, undefined, '아직 수레에 닿기 전 비행 중이다');
  // 창 뒤쪽 경로 위로 걸어 들어가도 피격·패링 판정이 일어나지 않고 창은 그대로 수레까지 진행한다
  const after = until(r, clock, nearOrigin, e => e.kind === 'cart-hit', false, () => 'perfect');
  assert.equal(after.some(e => e.kind === 'spike-hero'), false, '이미 지나간 창 뒤에서 맞거나 패링되지 않는다');
  assert.equal(r.cartHits, 1);
});

test('성벽 세우기: 앞에서 치면 막히고, 옆이나 뒤에서 치면 흔들려 진행 막대가 찬다', () => {
  const front = atSkill('wall', farAway);
  const facing = front.r.cast.facing;
  const ahead = { x: front.r.hagel.x + facing.x * 80, y: front.r.hagel.y + facing.y * 80 };
  assert.equal(front.r.bladeContact(front.clock.now, ahead), 'blocked');
  assert.equal(front.r.cast?.skill, 'wall', '막혀도 성벽은 그대로');

  const side = atSkill('wall', farAway);
  const before = side.r.progress;
  const flank = { x: side.r.hagel.x - side.r.cast.facing.y * 80, y: side.r.hagel.y + side.r.cast.facing.x * 80 };
  assert.equal(side.r.bladeContact(side.clock.now, flank), 'shaken');
  assert.ok(Math.abs(side.r.progress - before - HAGEL.wall.shakenBonus) < 1e-9);
  assert.equal(side.r.cast, undefined, '자세가 풀려 기술이 끝난다');

  const back = atSkill('wall', farAway);
  const behind = { x: back.r.hagel.x - back.r.cast.facing.x * 80, y: back.r.hagel.y - back.r.cast.facing.y * 80 };
  assert.equal(back.r.bladeContact(back.clock.now, behind), 'shaken');
});

test('성벽 밖에서는 칼이 닿아도 꿈쩍하지 않고, 알림은 glanceMs마다 한 번', () => {
  const r = new HagelTrialRun(0);
  const at = { x: r.hagel.x + 60, y: r.hagel.y };
  assert.equal(r.bladeContact(10, at), 'glance');
  assert.equal(r.bladeContact(10 + HAGEL.glanceMs - 1, at), 'quiet');
  assert.equal(r.bladeContact(10 + HAGEL.glanceMs, at), 'glance');
  assert.equal(r.progress, 0);
});

test('솟는 땅: 시온과 수레 사이에 솟아 시온을 제 쪽에 붙잡고, 줄 위면 맞아 밀려난다', () => {
  const hero = { x: FROST_CART.x - 360, y: FROST_CART.y + 40 };
  const { r, clock } = atSkill('rise', hero);
  const wall = r.cast.wall;
  const heroSide = Math.sign(wallCoords(wall, hero).normal);
  const cartSide = Math.sign(wallCoords(wall, r.cart).normal);
  assert.notEqual(heroSide, cartSide, '벽은 시온과 수레 사이에 선다');
  const events = until(r, clock, hero, e => e.kind === 'rise');
  const rise = events.find(e => e.kind === 'rise');
  assert.equal(rise.heroHit, false, '줄 밖이면 맞지 않는다');
  assert.ok(r.wall, '벽이 남는다');
  assert.equal(r.wall.side, heroSide);
  // 벽을 넘으려 하면 제 쪽으로 되돌린다
  const across = { x: wall.center.x + (r.cart.x - hero.x) * .05, y: wall.center.y };
  const kept = keepWallSide(r.wall, across);
  assert.ok(kept);
  assert.equal(Math.sign(wallCoords(r.wall, kept).normal), heroSide);
  assert.equal(onWall(r.wall, kept), false);
  // 다음 기술은 서리 쐐기
  assert.equal(nextHagelSkill(r.count), 'spikes');
  run(r, clock, hero, HAGEL.rise.holdMs + 100);
  assert.equal(r.wall, undefined, 'holdMs 뒤에 무너진다');

  const on = atSkill('rise', hero);
  const onWallAt = { ...on.r.cast.wall.center };
  const hit = until(on.r, on.clock, onWallAt, e => e.kind === 'rise').find(e => e.kind === 'rise');
  assert.equal(hit.heroHit, true);
  const w = on.r.wall;
  const pushNormal = -hit.push.x * w.along.y + hit.push.y * w.along.x;
  assert.equal(Math.sign(pushNormal), w.side, '붙잡아 두는 쪽으로 민다');
  assert.notEqual(on.r.wall.side, Math.sign(wallCoords(on.r.wall, on.r.cart).normal), '벽에 걸친 시온은 수레에서 먼 쪽으로');
});

test('keepWallSide: 벽 끝을 돌아가는 것은 막지 않는다', () => {
  const wall = { ...riseBetween({ x: 2500, y: 1380 }, FROST_CART), until: 1e9, side: -1 };
  const end = { x: wall.center.x + wall.along.x * (wall.length / 2 + 10), y: wall.center.y + wall.along.y * (wall.length / 2 + 10) };
  assert.equal(keepWallSide(wall, end), undefined);
  const mine = { x: wall.center.x - (-wall.along.y) * 50, y: wall.center.y - wall.along.x * 50 };
  assert.equal(Math.sign(wallCoords(wall, mine).normal), -1);
  assert.equal(keepWallSide(wall, mine), undefined, '제 쪽이면 그대로');
});

test('방패 밀치기: 시온에게 닿으면 크게 밀고, 막지 않으면 수레까지 간다', () => {
  // 시온이 하겔과 수레 사이에 서 있으면 밀려나고, 그대로 수레에도 닿을 수 있다.
  const hero = { x: FROST_CART.x - 250, y: FROST_CART.y };
  const { r, clock } = atSkill('shove', hero);
  const events = until(r, clock, hero, e => e.kind === 'shove-hero');
  const hit = events.find(e => e.kind === 'shove-hero');
  assert.equal(hit.hit, true);
  assert.ok(Math.hypot(hit.push.x, hit.push.y) > .99);

  const dodge = atSkill('shove', hero);
  const missed = until(dodge.r, dodge.clock, hero, e => e.kind === 'shove-hero', true).find(e => e.kind === 'shove-hero');
  assert.equal(missed.hit, false, '구르는 중이면 맞지 않는다');

  // 차지 패링으로 정면에서 받아치면 시온 무피해, 돌진 즉시 정지(수레 방어), 진행 막대 보너스
  const cp = atSkill('shove', hero);
  const beforeProg = cp.r.progress;
  const cpEvents = until(cp.r, cp.clock, hero, e => e.kind === 'shove-hero', false, (_line, chargeOnly) => chargeOnly ? 'unbound' : 'none');
  const cpHit = cpEvents.find(e => e.kind === 'shove-hero');
  assert.equal(cpHit.hit, false);
  assert.equal(cpHit.parried, true);
  assert.ok(cp.r.progress >= beforeProg + HAGEL.shove.chargeParryBonus);
  const afterCp = run(cp.r, cp.clock, hero, 1200, false, () => 'unbound');
  assert.equal(afterCp.some(e => e.kind === 'cart-hit'), false, '차지 패링으로 멈춰 수레가 무사하다');
  assert.equal(cp.r.cartHits, 0);

  // 일반 패링('perfect')으로는 방패 밀치기를 멈추지 못한다
  const norm = atSkill('shove', hero);
  const normHit = until(norm.r, norm.clock, hero, e => e.kind === 'shove-hero', false, () => 'perfect').find(e => e.kind === 'shove-hero');
  assert.equal(normHit.hit, true);
  assert.equal(normHit.parried, false);

  // 옆으로 비켜서 있으면 시온에게는 닿지 않는다
  const aside = atSkill('shove', farAway);
  const dir = aside.r.cast.line.dir;
  const sideStep = { x: aside.r.hagel.x - dir.y * 300, y: aside.r.hagel.y + dir.x * 300 };
  const rest = run(aside.r, aside.clock, sideStep, HAGEL.shove.windupMs + 1500);
  assert.equal(rest.some(e => e.kind === 'shove-hero'), false);
});

test('수레에 세 번 닿으면 실패하고, resetMs 뒤에 처음부터 다시 건다', () => {
  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  r.progress = .5;
  r.count = HAGEL_ORDER.indexOf('spikes');
  let hits = 0;
  const all = [];
  while (r.phase !== 'failed') {
    const events = until(r, clock, farAway, e => e.kind === 'cart-hit' || e.kind === 'skill');
    all.push(...events);
    hits = r.cartHits;
    if (r.cast && r.cast.skill !== 'spikes') r.cast = undefined; // 쐐기만 보기 위해 다른 기술은 건너뛴다
    r.count = HAGEL_ORDER.indexOf('spikes');
    assert.ok(clock.now < 200_000);
  }
  assert.equal(hits, HAGEL.cartHitsToFail);
  assert.ok(all.some(e => e.kind === 'fail'));
  assert.equal(r.cast, undefined);
  const restart = run(r, clock, farAway, HAGEL.resetMs + FRAME);
  assert.deepEqual(restart.filter(e => e.kind === 'restart'), [{ kind: 'restart' }]);
  assert.equal(r.phase, 'fight');
  assert.equal(r.progress < .01, true);
  assert.equal(r.cartHits, 0);
  assert.equal(r.count, 0);
});

test('진행 막대가 차면 마지막 일격: 수레 앞 표시에 서면 지켜 낸다', () => {
  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  r.progress = 1;
  r.readyAt = Infinity;
  const final = run(r, clock, farAway, FRAME);
  assert.deepEqual(final, [{ kind: 'final' }]);
  assert.equal(r.phase, 'final');
  run(r, clock, farAway, 3000);
  assert.ok(Math.hypot(r.hagel.x - HAGEL_FINAL_AT.x, r.hagel.y - HAGEL_FINAL_AT.y) < Math.hypot(HAGEL_RISE.x - HAGEL_FINAL_AT.x, HAGEL_RISE.y - HAGEL_FINAL_AT.y), '수레 쪽으로 걸어간다');
  const guarded = run(r, clock, CART_GUARD_MARK, FRAME);
  assert.deepEqual(guarded, [{ kind: 'guarded' }]);
  assert.equal(r.phase, 'guarded');
  assert.deepEqual(run(r, clock, farAway, 2000), [], '지켜 낸 뒤에는 아무 일도 없다');
});

test('마지막 일격 전에 표시에 서지 못하면 수레가 부서져 다시 건다', () => {
  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  r.progress = 1;
  r.readyAt = Infinity;
  run(r, clock, farAway, FRAME);
  const events = run(r, clock, farAway, HAGEL.final.windupMs + FRAME);
  assert.ok(events.some(e => e.kind === 'cart-hit' && e.by === 'final'));
  assert.ok(events.some(e => e.kind === 'fail'));
  assert.equal(r.phase, 'failed');
});

test('진행 막대는 durationMs 동안 찬다', () => {
  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  r.readyAt = Infinity;
  run(r, clock, farAway, HAGEL.durationMs / 2);
  assert.ok(Math.abs(r.progress - .5) < .01, `${r.progress}`);
});

test('자리들은 결계 안에 있다', () => {
  const inside = p => ((p.x - HAGEL_ARENA.x) / HAGEL_ARENA.rx) ** 2 + ((p.y - HAGEL_ARENA.y) / HAGEL_ARENA.ry) ** 2 < 1;
  for (const p of [CART_GUARD_MARK, HAGEL_FINAL_AT, HAGEL_RISE, FROST_CART, hagelPost(farAway, FROST_CART, 0), hagelPost(farAway, FROST_CART, 1), hagelPost({ x: 2300, y: 1000 }, FROST_CART, 2)]) {
    assert.ok(inside(p), `${p.x},${p.y}`);
  }
  assert.notEqual(hagelPost(farAway, FROST_CART, 0).y, hagelPost(farAway, FROST_CART, 1).y, '차례마다 Y 레인을 바꿔 속도감을 준다');
  assert.ok(Math.hypot(CART_GUARD_MARK.x - FROST_CART.x, CART_GUARD_MARK.y - FROST_CART.y) < 260, '표시는 수레 바로 앞');
});

test('서리 창 연사: 진행도에 따라 1→2→3연사로 늘고, 중반엔 2연사가 이어진다', () => {
  assert.equal(hagelSpikeBurstCount(0), 1);
  assert.equal(hagelSpikeBurstCount(0.34), 1);
  assert.equal(hagelSpikeBurstCount(0.35), 2);
  assert.equal(hagelSpikeBurstCount(0.71), 2);
  assert.equal(hagelSpikeBurstCount(0.72), 3);

  const clock = { now: 0 };
  const r = new HagelTrialRun(0);
  r.progress = 0.4;
  r.count = HAGEL_ORDER.indexOf('spikes');
  until(r, clock, farAway, e => e.kind === 'skill');
  assert.equal(r.cast?.skill, 'spikes');
  assert.equal(r.cast.shotsLeft, 1, '2연사 중 첫 발이므로 남은 연사 1발');
  assert.equal(r.cast.shotIndex, 0);
  // 두 발 모두 막지 않으면 수레에 2번 닿는다
  const first = until(r, clock, farAway, e => e.kind === 'cart-hit');
  assert.equal(first.filter(e => e.kind === 'cart-hit').length, 1);
  const second = until(r, clock, farAway, e => e.kind === 'cart-hit');
  assert.equal(second.filter(e => e.kind === 'cart-hit').length, 1);
  assert.equal(r.cartHits, 2);
});

test('성벽 세우기: holdMs 끝에 부채꼴 서리 파동(wall-wave)을 내보내고 정밀 패링하면 보너스', () => {
  const { r, clock } = atSkill('wall', farAway);
  const facing = r.cast.facing;
  const front = { x: r.hagel.x + facing.x * 110, y: r.hagel.y + facing.y * 110 };
  const before = r.progress;
  const events = until(r, clock, front, e => e.kind === 'wall-wave', false, () => 'perfect');
  const wave = events.find(e => e.kind === 'wall-wave');
  assert.equal(wave.hit, false);
  assert.equal(wave.parried, 'perfect');
  assert.ok(r.progress >= before + HAGEL.spikes.parryBonus);

  // 뒤쪽 안전 지대에 서 있으면 파동에 맞지 않는다
  const backRun = atSkill('wall', farAway);
  const behind = { x: backRun.r.hagel.x - backRun.r.cast.facing.x * 110, y: backRun.r.hagel.y - backRun.r.cast.facing.y * 110 };
  const backEvents = until(backRun.r, backRun.clock, behind, e => e.kind === 'wall-wave', false, () => 'none');
  assert.equal(backEvents.find(e => e.kind === 'wall-wave').hit, false);
});
