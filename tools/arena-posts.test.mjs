import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_POSTS, arenaPost } from '../src/story/arenaPosts.ts';
import { canEngageFromPost, postPlan, POST_STAY_DISTANCE, COMPANION } from '../src/entities/companion.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { MAPS, mapObstacles, walkable } from '../src/world/maps.ts';
import { GARDEN_ARENA, GARDENER_RISE } from '../src/world/pondVillage.ts';
import { GARDEN_CREEPER_POINTS } from '../src/story/chapterThree.ts';

const stand = (map, p) => walkable(MAPS[map], p.x, p.y, mapObstacles(MAPS[map]));

test('보스전 손님 자리: 카야는 정원지기, 미렐은 수련 어미와 싸울 때만 있고 다른 싸움에는 없다', () => {
  assert.ok(arenaPost('kaya', 'undying-gardener'));
  assert.ok(arenaPost('mirel', 'lotus-mother'));
  assert.equal(arenaPost('kaya', 'lotus-mother'), undefined);
  assert.equal(arenaPost(undefined, 'lotus-mother'), undefined);
  assert.equal(arenaPost('bram', undefined), undefined);
});

test('카야는 결계 서쪽 물가에서 기어 나오는 덩굴이를 맡고, 정원지기가 솟는 자리와는 떨어져 선다', () => {
  const post = ARENA_POSTS.kaya['undying-gardener'];
  assert.ok(insideArena(GARDEN_ARENA, post.x, post.y, 0.85) && stand('pond-village', post));
  assert.ok(Math.hypot(post.x - GARDENER_RISE.x, post.y - GARDENER_RISE.y) > 400, '정원지기 곁이 아니다');
  const reached = GARDEN_CREEPER_POINTS.filter(p => Math.hypot(p.x - post.x, p.y - post.y) <= post.radius);
  assert.ok(reached.length >= 2, `덩굴이 자리 ${reached.length}곳`);
});

test('자리를 지키는 동료는 자리 가까이 든 적만 노리고, 보스는 fightsBosses일 때만', () => {
  const post = { x: 1000, y: 1000, radius: 300, line: '' };
  assert.equal(canEngageFromPost({ x: 1200, y: 1000, alive: true, boss: false }, post), true);
  assert.equal(canEngageFromPost({ x: 1400, y: 1000, alive: true, boss: false }, post), false, '자리에서 멀다');
  assert.equal(canEngageFromPost({ x: 1100, y: 1000, alive: false, boss: false }, post), false);
  assert.equal(canEngageFromPost({ x: 1100, y: 1000, alive: true, boss: true }, post), false);
  assert.equal(canEngageFromPost({ x: 1100, y: 1000, alive: true, boss: true }, post, true), true);
});

test('자리로 돌아가는 걸음: 가까우면 서고, 멀면 걷거나 뛰며, 결계 안이라 옮겨 오지 않는다', () => {
  const post = { x: 0, y: 0 };
  assert.deepEqual(postPlan({ x: POST_STAY_DISTANCE - 1, y: 0 }, post), { kind: 'stay' });
  const walk = postPlan({ x: 100, y: 0 }, post);
  assert.equal(walk.kind, 'move');
  assert.equal(walk.x, -1);
  assert.equal(walk.scale, COMPANION.walkScale);
  assert.equal(postPlan({ x: 0, y: COMPANION.runDistance + 10 }, post).scale, COMPANION.runScale);
  assert.equal(postPlan({ x: COMPANION.warpDistance * 2, y: 0 }, post).kind, 'move');
});

test('자리 잡는 한마디는 말하는 사람 이름으로 시작하고 금지된 낱말을 쓰지 않는다', () => {
  for (const [who, posts] of Object.entries(ARENA_POSTS)) {
    for (const post of Object.values(posts)) {
      assert.match(post.line, { kaya: /^카야: /, mirel: /^미렐: / }[who]);
      assert.ok(!/이오르하|균열|공허|태초/.test(post.line));
      assert.ok(post.line.length <= 60, post.line);
    }
  }
});
