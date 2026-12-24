import assert from 'node:assert/strict';
import test from 'node:test';
import { StoryFoes } from '../src/scenes/game/systems/StoryFoes.ts';
import { chapterThreeSpawns } from '../src/story/chapterThree.ts';
import { ferryNightSpawns, riverAnglerSpawns } from '../src/story/chapterTwo.ts';

const active = (step) => ({ status: 'active', count: 0, step });

/** 장면의 Enemy 대신 쓰는 가짜 적: 만든 순서대로 목록에 쌓는다. */
function foes() {
  const made = [];
  const system = new StoryFoes((key, x, y, level) => {
    const enemy = {
      key, level, midBoss: undefined, respawned: [],
      character: { alive: true, x, y },
      kill() { this.character.alive = false; },
      respawn(rx, ry) { this.character.alive = true; this.respawned.push({ x: rx, y: ry }); },
    };
    made.push(enemy);
    return enemy;
  });
  return { system, made };
}

const NIGHT = { 'night-bell': active(1) };

test('나루의 밤: 맵을 열면 안개 환영을 두고, 살아 있는 이야기의 적이 있으면 더 부르지 않는다', () => {
  const { system, made } = foes();
  const expected = ferryNightSpawns(NIGHT, 'ferry-village').length;
  assert.ok(expected > 0, '종소리의 밤 1단계에는 안개 환영이 나온다');
  system.spawnPhantoms(NIGHT, 'ferry-village', 9);
  assert.equal(made.length, expected);
  assert.ok(made.every(e => e.key === 'mist-phantom' && e.level === 9 && system.isStory(e)));
  system.syncPhantoms(NIGHT, 'ferry-village', 9);
  assert.equal(made.length, expected, '살아 있으면 더 부르지 않는다');
  for (const e of made) e.kill();
  assert.equal(system.anyAlive(), false);
  system.syncPhantoms(NIGHT, 'ferry-village', 9);
  assert.equal(made.length, expected * 2, '모두 쓰러진 뒤 단계가 그대로면 다시 부른다');
  system.syncPhantoms({}, 'ferry-village', 9);
});

test('이야기의 적으로 둔 적과 중간 보스', () => {
  const { system } = foes();
  const boss = { character: { alive: true, x: 0, y: 0 }, midBoss: 'undying-gardener', kill() { this.character.alive = false; }, respawn() {} };
  const plain = { character: { alive: true, x: 0, y: 0 }, kill() {}, respawn() {} };
  assert.equal(system.midBossAlive(), false);
  assert.equal(system.add(boss), boss);
  assert.equal(system.isStory(boss), true);
  assert.equal(system.isStory(plain), false);
  assert.equal(system.midBossAlive(), true);
  boss.kill();
  assert.equal(system.midBossAlive(), false);
});

test('강가의 낚시꾼: 물 마물은 그 단계에서 한 번만 둔다(쓰러져도 보통 몬스터처럼 다시 솟는다)', () => {
  const { system, made } = foes();
  const state = { 'river-angler': active(0) };
  const expected = riverAnglerSpawns(state, 'ferry-village').length;
  assert.ok(expected > 0);
  system.syncAnglers({}, 'ferry-village', 15);
  assert.equal(made.length, 0, '단계가 아니면 두지 않는다');
  system.syncAnglers(state, 'ferry-village', 15);
  system.syncAnglers(state, 'ferry-village', 15);
  assert.equal(made.length, expected);
  assert.ok(made.every(e => e.key === 'river-fish-hunter' && e.level === 15 && !system.isStory(e)));
});

test('3장 단계의 적은 id마다 한 번만 두고, 덫 사냥의 덩굴이만 그 단계 동안 제자리에서 다시 나온다', () => {
  const { system, made } = foes();
  const raid = { 'white-flower-mark': active(2) };
  const raiders = chapterThreeSpawns(raid, 'river-road');
  assert.ok(raiders.length > 0 && raiders.every(s => !s.respawn));
  assert.deepEqual(system.syncChapterThree(raid, 'river-road'), []);
  system.syncChapterThree(raid, 'river-road');
  assert.equal(made.length, raiders.length, '같은 id는 두 번 두지 않는다');
  assert.ok(made.every(e => system.isChapterThree(e) && system.isStory(e)));
  assert.equal(system.respawnFixed(made[0], raid, 'river-road'), false, '한 번뿐인 적은 장면이 맡는다');

  const snares = { 'kaya-snares': active(2) };
  const creepers = chapterThreeSpawns(snares, 'pond-village');
  assert.ok(creepers.length > 0 && creepers.every(s => s.respawn));
  const pond = foes();
  pond.system.syncChapterThree(snares, 'pond-village');
  const [first, second] = pond.made;
  assert.ok(pond.system.isChapterThree(first) && !pond.system.isStory(first));
  first.kill();
  assert.equal(pond.system.respawnFixed(first, snares, 'pond-village'), true);
  assert.deepEqual(first.respawned, [{ x: creepers[0].x, y: creepers[0].y }]);
  // 단계가 지나면 다시 나오지 않고, 살아 있는 것은 물러나라고 돌려준다.
  const after = { 'kaya-snares': active(3) };
  const retired = pond.system.syncChapterThree(after, 'pond-village');
  assert.ok(retired.includes(first) && retired.includes(second));
  first.kill();
  assert.equal(pond.system.respawnFixed(first, after, 'pond-village'), true);
  assert.equal(first.respawned.length, 1, '단계가 지나면 되살리지 않는다');
});
