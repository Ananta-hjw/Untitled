import assert from 'node:assert/strict';
import test from 'node:test';
import { readSafe, removeSafe, writeSafe } from '../src/entities/saveData.ts';
import { parseIdSet, readJson, serializeIdSet } from '../src/save/safeJson.ts';
import { DuelSession } from '../src/scenes/game/encounters/duelSession.ts';
import { EnemyLoop } from '../src/scenes/game/systems/enemyLoop.ts';
import { fillEnemyTargets, hasAliveWithin } from '../src/scenes/game/systems/fighterTargets.ts';
import { stepBetween } from '../src/story/chapterSixParts.ts';
import { WalkArea } from '../src/world/walkArea.ts';

function vec(x = 0, y = 0) {
  return {
    x,
    y,
    set(nx, ny) {
      this.x = nx;
      this.y = ny;
      return this;
    },
  };
}

test('WalkArea는 Phaser 없이 다각형 판정·이동·시야·결계를 처리한다', () => {
  const area = new WalkArea([0, 0, 200, 0, 200, 200, 0, 200], [{ x: 100, y: 100, rx: 20, ry: 20 }]);
  assert.equal(area.contains(50, 50), true);
  assert.equal(area.contains(100, 100), false);
  assert.equal(area.contains(250, 50), false);
  assert.equal(area.bounds.width, 200);
  assert.equal(area.bounds.height, 200);
  assert.equal(area.hasClearPath(20, 20, 180, 20), true);
  assert.equal(area.hasClearPath(20, 100, 180, 100), false);

  const out = area.move(190, 50, 40, 0, vec());
  assert.ok(out.x <= 200 && area.contains(out.x, out.y));

  const fenced = area.fenced(x => x <= 80, { left: 0, top: 0, right: 80, bottom: 200 });
  assert.equal(fenced.contains(60, 50), true);
  assert.equal(fenced.contains(120, 50), false);

  const rnd = area.randomPoint(vec());
  assert.equal(area.contains(rnd.x, rnd.y), true);
});

test('fillEnemyTargets는 기존 슬롯 객체를 재사용하고 hasAliveWithin이 거리를 판정한다', () => {
  const buf = [];
  const enemies = [
    { character: { x: 10, y: 0, alive: true }, state: 'windup', untouchable: false, boss: false },
    { character: { x: 200, y: 0, alive: true }, state: 'idle', untouchable: true, boss: false },
    { character: { x: 30, y: 0, alive: false }, state: 'dead', untouchable: false, boss: false },
  ];
  const hasAlive = fillEnemyTargets(buf, enemies);
  assert.equal(hasAlive, true);
  assert.equal(buf.length, 3);
  const slot0 = buf[0];
  assert.equal(slot0.alive, true);
  assert.equal(slot0.attacking, true);
  assert.equal(buf[1].alive, false);
  assert.equal(buf[2].alive, false);
  assert.equal(hasAliveWithin(buf, 0, 0, 20), true);
  assert.equal(hasAliveWithin(buf, 0, 0, 5), false);

  // 두 번째 호출에서 슬롯 객체가 그대로 재사용된다.
  fillEnemyTargets(buf, [enemies[0]]);
  assert.equal(buf.length, 1);
  assert.equal(buf[0], slot0);
});

test('safeJson 및 readSafe/writeSafe/removeSafe가 손상·차단 저장소를 안전하게 처리한다', () => {
  assert.equal(readJson('{bad'), undefined);
  assert.deepEqual(readJson('["a"]'), ['a']);

  const allowed = new Set(['a', 'b', 'c']);
  const parsed = parseIdSet(serializeIdSet(new Set(['c', 'a']), ['a', 'b', 'c']), allowed);
  assert.deepEqual([...parsed], ['a', 'c']);
  const wrapped = parseIdSet('{"seen":["b","x",3]}', allowed, 'seen');
  assert.deepEqual([...wrapped], ['b']);

  const throwing = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
    removeItem() { throw new Error('blocked'); },
  };
  assert.equal(readSafe(throwing, 'k'), null);
  assert.equal(writeSafe(throwing, 'k', 'v'), false);
  assert.equal(removeSafe(throwing, 'k'), false);
});

test('stepBetween이 범위 판정을 정확히 처리한다', () => {
  assert.equal(stepBetween(undefined, 0, 2), false);
  assert.equal(stepBetween(2, 2), true);
  assert.equal(stepBetween(1, 2), false);
  assert.equal(stepBetween(3, 1, 5), true);
  assert.equal(stepBetween(Infinity, 2, Infinity), true);
});

test('DuelSession이 체력 바닥·승패·정리를 일관되게 처리한다', () => {
  let heroHp = 100;
  let floor = -1;
  const host = {
    heroHealth: () => ({ hp: heroHp, maxHp: 100 }),
    setHeroFloor: hp => { floor = hp; },
  };
  const foe = { character: { hp: 200, maxHp: 200, hpFloor: 0 } };
  const session = new DuelSession();
  session.begin(host, foe);
  assert.equal(session.owns(foe), true);
  assert.ok(floor > 0);
  assert.ok(foe.character.hpFloor > 0);
  assert.equal(session.check(host), undefined);

  foe.character.hp = foe.character.hpFloor;
  assert.equal(session.check(host), 'won');

  const ended = session.end(host);
  assert.equal(ended, foe);
  assert.equal(floor, 0);
  assert.equal(session.active, undefined);

  floor = 12;
  session.clear(host, true);
  assert.equal(floor, 0);
});

test('EnemyLoop가 길찾기 갱신 주기·포위 슬롯·발도 정지·지면 흔적을 처리한다', () => {
  const loop = new EnemyLoop();
  let navBuilds = 0;
  let navTargets = 0;
  const stepped = [];
  const cues = [];
  const held = {
    kind: 'slime', boss: false, needsNav: true, midAttack: false, rooted: false,
    character: { alive: true, knockback: vec(), setMotion() {} },
    takeSwingCue: () => false, takeBossImpactCue: () => undefined, takePhaseTwoCue: () => false,
    takeSnailTrail: () => undefined, takeGravityDrop: () => undefined, takeFallenStone: () => undefined,
  };
  const wolf = {
    kind: 'gray-wolf', boss: false, needsNav: true, midAttack: true, rooted: false,
    character: { alive: true, knockback: vec(), setMotion() {} },
    takeSwingCue: () => true, takeBossImpactCue: () => 'slam', takePhaseTwoCue: () => false,
    takeSnailTrail: () => ({ x: 1, y: 2 }), takeGravityDrop: () => undefined, takeFallenStone: () => undefined,
  };
  const host = {
    enemies: [held, wolf],
    hasNav: false,
    rebuildNav() { navBuilds++; this.hasNav = true; },
    setNavTarget() { navTargets++; },
    player: { x: 100, y: 200 },
    fillFighters() {},
    isHeldByFlash: e => e === held,
    defenderTarget: () => undefined,
    encounterQuarry: () => undefined,
    stepEnemy: (e, _t, _dt, _q, pack) => stepped.push({ e, pack: pack && { ...pack } }),
    onSwingCue: () => cues.push('swing'),
    onBossImpactCue: (_e, c) => cues.push(c),
    onPhaseTwoCue: () => cues.push('p2'),
    onSnailTrail: () => cues.push('snail'),
    onGravityDrop: () => cues.push('grav'),
    onFallenStone: () => cues.push('stone'),
    applyKnockback: () => cues.push('kb'),
  };
  loop.update(0, 0.016, host);
  loop.update(50, 0.016, host);
  assert.equal(navBuilds, 1);
  assert.equal(navTargets, 1);
  assert.equal(stepped.length, 2);
  assert.equal(stepped[0].e, wolf);
  assert.deepEqual(cues.slice(0, 4), ['swing', 'slam', 'snail', 'kb']);

  loop.update(200, 0.016, host);
  assert.equal(navTargets, 2);
});
