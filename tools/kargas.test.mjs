// 10장 보스 카르가스의 순수 규칙 (src/combat/kargas.ts). 기술 객체는 tools/boss-skills.test.mjs가 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HornFire, KARGAS, asideOf, beyondWall, bounceDir, echoHits, fissureLine, flurryBranch, hasWallRoom, heldByWall, hitsEdge, insideLeap,
  nextKargasSkill, offTrail, onBurningEdge, ringHits, ringOrder, rockDirections, siphonSpots, volleyOpenMs, volleySpeed, wallBetween, wallEnds,
} from '../src/combat/kargas.ts';
import { BLOCK } from '../src/config.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { KARGAS_ARENA, KARGAS_RISE, PILGRIM_GORGE } from '../src/world/pilgrimGorge.ts';
import { MAPS, walkable } from '../src/world/maps.ts';

const ARENA = { x: 0, y: 0, rx: 728, ry: 403 };
const HORN = KARGAS.horn;

test('뿔의 불은 멀리 있는 동안에만 커지고, 붙으면 데워지던 것도 식는다', () => {
  const fire = new HornFire();
  assert.equal(fire.stoke(HORN.growMs - 1, HORN.farAt + 50), false);
  assert.equal(fire.stoke(10, HORN.farAt - 1), false, '다가서면 처음부터 다시 데운다');
  assert.equal(fire.stoke(HORN.growMs - 1, HORN.farAt + 50), false);
  assert.equal(fire.stoke(1, HORN.farAt + 50), true);
  assert.deepEqual([fire.cells, fire.full], [4, true]);
  assert.equal(fire.stoke(HORN.growMs * 2, 900), false, '네 칸이 끝이다');
  fire.spend();
  assert.equal(fire.cells, HORN.afterFury);
});

test('받아 내면 꺼지고, 다 꺼진 순간만 알리며, 부러진 뿔은 다시 다 차지 않는다', () => {
  const fire = new HornFire();
  assert.deepEqual([fire.douse(), fire.douse(), fire.douse(), fire.douse()], [false, false, true, false]);
  fire.rekindle();
  assert.equal(fire.cells, HORN.rekindle);
  fire.breakHorn();
  assert.ok(fire.out && fire.broken);
  fire.rekindle();
  for (let i = 0; i < 9; i++) fire.stoke(HORN.growMs, 900);
  assert.deepEqual([fire.cells, fire.full], [HORN.brokenCells, false]);
});

const situation = over => ({ now: 5000, readyAt: 0, distance: 120, phase: 1, used: 0, hpRatio: 0.9, clashed: false, wallRoom: true, ...over });

test('기술은 정한 차례로 나오고, 물러나 있으면 난무 대신 달려들고, 벽을 세울 땅이 없으면 불고리를 쓴다', () => {
  assert.equal(nextKargasSkill(situation({ readyAt: 6000 })), undefined);
  assert.deepEqual([0, 1, 2, 3, 4].map(used => nextKargasSkill(situation({ used }))), ['flurry', 'ring', 'charge', 'flurry', 'wall']);
  assert.equal(nextKargasSkill(situation({ distance: 400 })), 'charge');
  assert.equal(nextKargasSkill(situation({ used: 4, wallRoom: false })), 'ring');
  assert.equal(nextKargasSkill(situation({ hpRatio: 0.25, phase: 2 })), 'clash');
  assert.notEqual(nextKargasSkill(situation({ hpRatio: 0.25, phase: 2, clashed: true })), 'clash');
});

test('불고리와 역파동 사이에는 언제나 피할 자리가 있다', () => {
  const body = { x: 0, y: 0 };
  assert.equal(ringHits(body, { x: 100, y: 0 }), false);
  assert.equal(ringHits(body, { x: 0, y: 130 }), true);
  assert.equal(echoHits(body, { x: 100, y: 0 }), true);
  assert.equal(echoHits(body, { x: 240, y: 0 }), false);
  // 품 가장자리에서 역파동 밖까지 걷는 거리는 구르지 않아도 닿을 만하다.
  assert.ok(KARGAS.ring.echo.rx - KARGAS.ring.inner.rx <= 60 && KARGAS.ring.echoMs >= 800);
});

test('불을 먹은 불고리는 페이즈와 상관없이 품 안부터 터진다', () => {
  assert.deepEqual(ringOrder(1, false), ['outer']);
  assert.deepEqual(ringOrder(2, false), ['outer', 'inner']);
  for (const phase of [1, 2]) assert.deepEqual(ringOrder(phase, true), ['inner', 'outer']);
});

test('땅 가르기는 결계 안에서 겨눈 쪽으로 뻗고, 한 걸음 옆이면 닿지 않는다', () => {
  const line = fissureLine({ x: 0, y: 0 }, { x: 1, y: 0 }, ARENA);
  assert.deepEqual([line.from, line.to], [{ x: 0, y: 0 }, { x: KARGAS.fissure.length, y: 0 }]);
  assert.ok(offTrail(line, { x: 300, y: 30 }) <= KARGAS.fissure.halfWidth);
  assert.ok(offTrail(line, { x: 300, y: 45 }) > KARGAS.fissure.halfWidth);
  assert.ok(offTrail(line, { x: -90, y: 0 }) > KARGAS.fissure.halfWidth, '등 뒤로는 갈라지지 않는다');
  assert.ok(asideOf(line, { x: 300, y: 20 }).y > 0 && asideOf(line, { x: 300, y: -20 }).y < 0, '가까운 옆으로 밀어낸다');
  const short = fissureLine({ x: 500, y: 0 }, { x: 1, y: 0 }, ARENA);
  assert.ok(short.to.x < ARENA.rx + 10);
});

test('바위는 주고받을수록 빨라지지만 막을 틈은 남고, 오래 주고받을수록 오래 쓰러진다', () => {
  const most = KARGAS.horn.cells - 1;
  for (let i = 1; i <= most; i++) assert.ok(volleySpeed(i) > volleySpeed(i - 1) && volleyOpenMs(i) > volleyOpenMs(i - 1));
  // 벽 너머 가장 가까운 자리에서도 뿔을 치켜드는 때부터 0.4초는 있다.
  assert.ok(KARGAS.wall.volley.swatMs + (KARGAS.wall.away + 60) / volleySpeed(most) * 1000 > 400);
});

test('튕긴 방향은 늘 결계 안쪽을 보고, 시온 쪽으로 조금 더 튼다', () => {
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2, at = { x: Math.cos(a) * ARENA.rx * 0.91, y: Math.sin(a) * ARENA.ry * 0.91 };
    for (const turn of [-1.2, -0.5, 0, 0.5, 1.2]) {
      const dir = { x: Math.cos(a + turn), y: Math.sin(a + turn) };
      if (!hitsEdge(at, dir, ARENA)) continue;
      for (const hero of [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: -300, y: 250 }]) {
        const next = bounceDir(at, dir, ARENA, hero);
        assert.ok(Math.abs(Math.hypot(next.x, next.y) - 1) < 1e-9);
        assert.equal(hitsEdge(at, next, ARENA), false, `${i} ${turn}`);
      }
    }
  }
});

test('불벽은 둘 사이에 서고, 시온을 제 편으로 밀어내며, 두 끝은 결계 안에 있다', () => {
  const body = { x: -200, y: 0 }, hero = { x: 150, y: 60 }, wall = wallBetween(body, hero);
  assert.ok(beyondWall(wall, hero) > 0 && beyondWall(wall, body) < 0);
  assert.equal(heldByWall(wall, hero), undefined);
  const back = heldByWall(wall, { x: body.x + 40, y: 0 });
  assert.ok(Math.abs(beyondWall(wall, back) - KARGAS.wall.gap) < 1e-6);
  for (const end of wallEnds(wall, ARENA)) assert.ok(insideArena(ARENA, end.x, end.y));
  assert.equal(hasWallRoom(body, hero, ARENA), true);
  assert.equal(hasWallRoom({ x: 500, y: 0 }, { x: 700, y: 0 }, ARENA), false, '시온 뒤에 땅이 없으면 세우지 않는다');
});

test('바위는 하나가 늘 시온에게 곧장 오고, 2페이즈에는 둘이다', () => {
  const [one, ...none] = rockDirections({ x: 0, y: 0 }, { x: 300, y: 0 }, 1);
  assert.deepEqual([one, none.length], [{ x: 1, y: 0 }, 0]);
  const two = rockDirections({ x: 0, y: 0 }, { x: 300, y: 0 }, 2);
  assert.equal(two.length, 2);
  assert.deepEqual(two[0], { x: 1, y: 0 });
});

test('불타는 가장자리 안에도 싸울 땅이 넉넉하고, 결계는 협곡의 걸을 수 있는 땅에 선다', () => {
  assert.equal(onBurningEdge(ARENA, { x: ARENA.rx * 0.85, y: 0 }), true);
  assert.equal(onBurningEdge(ARENA, { x: ARENA.rx * 0.75, y: 0 }), false);
  const map = MAPS[PILGRIM_GORGE], points = [];
  for (let x = -0.9; x <= 0.9; x += 0.15) for (let y = -0.9; y <= 0.9; y += 0.15) if (x * x + y * y < 0.81) points.push([KARGAS_ARENA.x + x * KARGAS_ARENA.rx, KARGAS_ARENA.y + y * KARGAS_ARENA.ry]);
  const open = points.filter(([x, y]) => walkable(map, x, y)).length / points.length;
  assert.ok(open > 0.93, `트인 바닥 ${open.toFixed(3)}`);
  assert.ok(walkable(map, KARGAS_RISE.x, KARGAS_RISE.y));
});

test('사냥꾼의 분기 콤보와 잿불 흡수 불씨 배치는 거리와 결계 조건을 따른다', () => {
  assert.equal(flurryBranch(1, false, false, 100), 'normal');
  assert.equal(flurryBranch(2, true, true, 100), 'cleave');
  assert.equal(flurryBranch(2, false, false, KARGAS.flurry.branchClose - 10), 'gore');
  assert.equal(flurryBranch(2, false, false, KARGAS.flurry.branchClose + 40), 'leap');
  assert.equal(insideLeap({ x: 0, y: 0 }, { x: 80, y: 0 }), true);
  assert.equal(insideLeap({ x: 0, y: 0 }, { x: 220, y: 0 }), false);
  const spots = siphonSpots({ x: 0, y: 0 }, { x: 300, y: 0 }, ARENA);
  assert.equal(spots.length, 3);
  for (const s of spots) assert.ok(insideArena(ARENA, s.x, s.y, 0.85));
  const fire = new HornFire();
  assert.equal(fire.feed(1), true);
  assert.equal(fire.cells, 4);
  assert.equal(fire.feed(1), false);
});

test('튕긴 돌진은 옆으로 빠진 시온 쪽을 직접 겨누고, 엇박 난무 모든 타는 안광 여유와 사거리를 확보한다', () => {
  // 오른쪽 벽에서 튕길 때 남서쪽에 선 시온 쪽을 제대로 향한다 (기존 38° 제한에서는 크게 빗나갔다)
  const at = { x: ARENA.rx * 0.91, y: 0 }, hero = { x: -120, y: 260 };
  const next = bounceDir(at, { x: 0.8, y: 0.6 }, ARENA, hero);
  const toHero = { x: hero.x - at.x, y: hero.y - at.y };
  const cos = (next.x * toHero.x + next.y * toHero.y) / Math.hypot(toHero.x, toHero.y);
  assert.ok(cos > 0.96, `반사 뒤 시온 정렬 cos=${cos.toFixed(3)}`);

  // 리듬 난무(1·2페이즈)의 모든 타는 안광 예고(BLOCK.bossGlintLeadMs) 이상의 반응 여유를 확보하고 마지막 타는 한 박자 늦다
  for (const blows of KARGAS.flurry.blows) {
    for (const b of blows) {
      assert.ok(b.windupMs + KARGAS.flurry.strikeMs * 0.6 >= BLOCK.bossGlintLeadMs, `windup ${b.windupMs}ms`);
    }
    assert.ok(blows.at(-1).windupMs - blows[1].windupMs >= 400, '마지막 한 방 앞에서 한 박자 쉰다');
  }
  assert.ok(KARGAS.flurry.reach >= 140 && KARGAS.flurry.rx >= 90);
});
