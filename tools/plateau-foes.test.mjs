import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AshRollerSkills } from '../src/combat/bosses/AshRollerSkills.ts';
import { CliffHawkSkills } from '../src/combat/bosses/CliffHawkSkills.ts';
import { ASH_ROLLER, CLIFF_HAWK, FALLEN_STONE, StoneField, bumped, underStone, wantsRoll } from '../src/combat/plateauFoes.ts';

const painter = { draw() {}, clear() {}, crash() {} };
/** 가짜 몸: wallX 오른쪽으로는 갈 수 없다 */
function stage(Skills, { wallX = Infinity, hero = { x: 400, y: 0 } } = {}) {
  const sprite = { setPosition() { return sprite; }, setRotation() { return sprite; }, setScale() { return sprite; } };
  const character = { x: 0, y: 0, sprite, setMotion() {}, flash() {} };
  const log = [];
  const body = {
    character, sprite: undefined, stats: { height: 100 }, kind: 'ash-roller', aim: { x: 1, y: 0 },
    dropAttack() {}, enterSkill() {}, recover() { log.push('recover'); }, chase() {}, cueSwing() {}, ghost() {}, speedScale: () => 1, clearStrikeFx() {},
    shift(dx, dy) { const x = Math.min(wallX, character.x + dx), moved = x !== character.x || dy !== 0; character.x = x; character.y += dy; return moved; },
  };
  const skills = new Skills(body, painter);
  skills.start(0);
  let hits = false;
  const at = (time, dt) => ({ time, dt, player: { ...hero, alive: true }, opponent: { ...hero, alive: true }, area: { hasClearPath: () => true },
    strike: () => hits, blow: (kind, hit) => log.push(`${kind}:${hit}`), glint: (_x, _y, kind) => log.push(kind), signal() {}, struck() {} });
  const steps = [];
  return { skills, character, log, steps, hit(value) { hits = value; }, hero, run(ms, from = 1000) {
    assert.equal(skills.choose(at(from, 0)), true);
    for (let t = from; t < from + ms; t += 16) {
      if (steps.at(-1) !== skills.casting?.step) steps.push(skills.casting?.step);
      if (!skills.casting) return;
      skills.update(at(t, 0.016));
    }
  } };
}

test('구르미는 벽에 부딪히면 튕겨 나와 배를 드러낸다', () => {
  const s = stage(AshRollerSkills, { wallX: 300 });
  s.run(ASH_ROLLER.roll.windupMs + 900);
  assert.deepEqual(s.steps, ['curl', 'roll', 'belly']);
  assert.equal(s.skills.damageTakenScale, ASH_ROLLER.belly.damageTakenScale);
  assert.ok(s.character.x <= 300 - ASH_ROLLER.belly.knockBack + 1);
  assert.ok(s.log.includes('parry'));
});

test('부딪히지 않으면 배를 드러내지 않고 멈춘다', () => {
  const s = stage(AshRollerSkills);
  s.run(6000);
  assert.deepEqual(s.steps, ['curl', 'roll', 'stop', undefined]);
  assert.ok(Math.abs(s.character.x - ASH_ROLLER.roll.distance) < 1);
});

test('정밀하게 받아치면 그 자리에서 뒤집히고, 그냥 막으면 멈추기만 한다', () => {
  const s = stage(AshRollerSkills);
  s.run(ASH_ROLLER.roll.windupMs + 200);
  assert.equal(s.skills.parried(2000, false), false);
  assert.equal(s.skills.parried(2000, true), true);
  assert.equal(s.skills.casting.step, 'belly');
});

test('너무 가깝거나 멀면 구르지 않는다', () => {
  assert.equal(wantsRoll(5000, 0, ASH_ROLLER.roll.minRange - 1), false);
  assert.equal(wantsRoll(5000, 0, 300), true);
  assert.equal(wantsRoll(5000, 6000, 300), false);
  assert.equal(bumped({ x: 10, y: 0 }, { x: 9, y: 0 }), false);
  assert.equal(bumped({ x: 10, y: 0 }, { x: 0, y: 6 }), true);
});

test('매는 떠올라 시온이 선 자리에 돌을 떨어뜨리고 그 돌을 한 번만 남긴다', () => {
  const s = stage(CliffHawkSkills, { hero: { x: 200, y: 50 } });
  s.run(CLIFF_HAWK.riseMs + CLIFF_HAWK.fallMs + 100);
  assert.deepEqual(s.steps, ['rise', 'fall', 'land']);
  assert.ok(s.log.includes('stone-drop:true') && s.log.includes('dodge'));
  assert.deepEqual(s.skills.takeStone(), { x: 200, y: 50 });
  assert.equal(s.skills.takeStone(), undefined);
  assert.equal(underStone({ x: 0, y: 0 }, CLIFF_HAWK.rx + 1, 0), false);
});

test('떨어진 돌은 몸이 비켜선 뒤부터 길을 막고, 때가 되면 장애물에서 빠진다', () => {
  const field = new StoneField(), obstacles = [{ x: 9, y: 9, rx: 1, ry: 1 }], hero = { x: 100, y: 100 };
  field.add(100, 100, 0);
  field.update(10, obstacles, [hero]);
  assert.equal(obstacles.length, 1, '밑에 사람이 있으면 아직 막지 않는다');
  hero.x = 300;
  field.update(20, obstacles, [hero]);
  assert.equal(obstacles.length, 2);
  hero.x = 100;
  field.update(30, obstacles, [hero]);
  assert.equal(obstacles.length, 2, '한 번 굳은 돌은 그대로다');
  field.update(FALLEN_STONE.lifeMs, obstacles, [hero]);
  assert.deepEqual(obstacles, [{ x: 9, y: 9, rx: 1, ry: 1 }]);
  for (let i = 0; i < 9; i++) field.add(i * 200, 0, 0);
  field.update(1, obstacles, []);
  assert.equal(field.stones.length, FALLEN_STONE.max);
});
