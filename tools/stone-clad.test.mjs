// 13장 보스 「돌을 껴입는 자」의 규칙(src/combat/stoneClad.ts)과 기술 객체(bosses/StoneCladSkills.ts)
import assert from 'node:assert/strict';
import test from 'node:test';
import { StoneCladSkills } from '../src/combat/bosses/StoneCladSkills.ts';
import { SHATTER } from '../src/combat/shatter.ts';
import { STONE_CLAD as S, STONE_PARTS, StoneArmor, grainSide, nextCladSkill, rainSpots, sideOf, underRock } from '../src/combat/stoneClad.ts';

const ARENA = { x: 0, y: 0, rx: 728, ry: 403 };
const painter = () => new Proxy({}, { get: (_t, name) => (...args) => (name === 'partAt' ? { x: args[1].x, y: args[1].y } : undefined) });

function fight(over = {}) {
  const character = { x: 0, y: 0, hp: 1000, maxHp: 1000, alive: true, setMotion() {}, flash() {} };
  const body = {
    character, kind: 'stone-clad', stats: { speed: 100, height: 260, damage: 10 }, phase: 1, aim: { x: 1, y: 0 }, facing: { x: 1, y: 0 },
    sprite: undefined, stunned: false, state: 'chase', owesString: false,
    dropAttack() {}, enterSkill() { this.state = 'skill'; }, recover() { this.state = 'recover'; }, chase() { this.state = 'chase'; },
    cueSwing() {}, ghost() {}, speedScale: () => 1, clearStrikeFx() {},
    shift(dx, dy) { character.x += dx; character.y += dy; return true; },
    stepToward(x, y, step) {
      const d = Math.hypot(x - character.x, y - character.y);
      if (d < 6) return false;
      character.x += ((x - character.x) / d) * step; character.y += ((y - character.y) / d) * step;
      return true;
    },
    ...over,
  };
  const skills = new StoneCladSkills(body, painter());
  skills.arena = ARENA;
  skills.start(0);
  const f = {
    body, skills, time: 0, events: [], hero: { x: 150, y: 0, alive: true, isAttacking: false }, onStrike: () => false,
    /** ms 동안 한 프레임씩. 숨 고르기가 끝난 몸은 다시 쫓는다 */
    run(ms, each) {
      for (const until = f.time + ms; f.time < until;) {
        f.time += 16;
        const turn = {
          time: f.time, dt: 0.016, player: f.hero, opponent: f.hero, area: {}, struck() {},
          signal: kind => f.events.push(kind), blow: (kind, hit) => f.events.push(hit ? `${kind}!` : kind),
          strike: hit => { f.events.push(hit.chargeOnly ? 'red' : 'gold'); return f.onStrike(hit); }, glint: (_x, _y, kind) => f.events.push(`glint-${kind}`),
        };
        skills.linger(turn);
        if (body.state === 'skill') skills.update(turn);
        else if (!skills.choose(turn)) skills.approach(turn);
        if (each?.(skills.casting)) return true;
      }
      return false;
    },
    until: (test, ms = 40000) => assert.ok(f.run(ms, test), '기다린 일이 일어난다'),
  };
  return f;
}

test('친 쪽: 앞은 앞발, 옆은 등, 뒤는 꼬리 (바닥 원근을 편다)', () => {
  const right = { x: 1, y: 0 };
  assert.equal(sideOf(right, 100, 0), 'paw');
  assert.equal(sideOf(right, 0, 60), 'back');
  assert.equal(sideOf(right, 0, -60), 'back');
  assert.equal(sideOf(right, -100, 10), 'tail');
  assert.equal(sideOf({ x: 0, y: 1 }, 0, -60), 'tail');
  assert.equal(sideOf(right, 0, 0), 'paw');
});

test('껴입은 돌: 있는 쪽은 칼이 거의 들지 않고, 여섯 번 치면 벗겨져 온 피해를 받는다', () => {
  const armor = new StoneArmor();
  assert.equal(armor.scale('paw'), S.damageTaken.stone);
  for (let i = 1; i < S.plate.hp; i++) assert.equal(armor.chip('paw', S.plate.blade), undefined);
  assert.equal(armor.chip('paw', S.plate.blade), 'paw');
  assert.equal(armor.scale('paw'), S.damageTaken.bare);
  assert.equal(armor.scale('back'), S.damageTaken.stone);
  assert.equal(armor.shatter('back'), 'back', '파쇄 일격은 한 번에 깬다');
  assert.equal(armor.bare, false);
  armor.shatter('tail');
  assert.equal(armor.bare, true);
  assert.equal(armor.wear(), 'paw');
  assert.deepEqual(armor.missing, ['back', 'tail']);
});

test('큰 돌: 결이 드러난 쪽에서 파쇄로 치면 통째로 벗겨지고, 아니면 조금 갈라진다. 칼로도 오래 치면 벗겨진다', () => {
  const armor = new StoneArmor();
  armor.putMantle();
  assert.equal(armor.scale('tail'), S.damageTaken.mantle);
  armor.grain = 'tail';
  assert.equal(armor.shatter('paw'), undefined);
  assert.equal(armor.shatter('tail'), 'mantle');
  assert.equal(armor.grain, undefined);
  armor.putMantle();
  let cuts = 0;
  while (armor.mantled) { armor.chip('paw', S.plate.blade); cuts++; }
  assert.equal(cuts, S.mantle.hp);
  for (const side of STONE_PARTS) for (const roll of [0, 0.49, 0.99]) assert.notEqual(grainSide(side, roll), side);
});

test('다음 기술: 벗겨졌고 돌이 있으면 입으러 가고, 없으면 돌비, 그래도 없으면 땅에서 뜯는다', () => {
  const ask = over => nextCladSkill({ now: 100, readyAt: 0, distance: 160, side: 'paw', phase: 1, armor: new StoneArmor(), stones: 0, mantleReadyAt: Infinity, recent: [], ...over });
  const bare = new StoneArmor();
  for (const part of STONE_PARTS) bare.shatter(part);
  assert.equal(ask({ readyAt: 200 }), undefined);
  assert.equal(ask({}), 'paw');
  assert.equal(ask({ recent: ['paw'] }), 'rain');
  assert.equal(ask({ distance: 600 }), 'rain');
  assert.equal(ask({ distance: 600, recent: ['rain'] }), undefined, '다가간다');
  assert.equal(ask({ side: 'tail' }), 'tail');
  assert.equal(ask({ side: 'back', recent: ['tail'] }), 'rain');
  assert.equal(ask({ armor: bare, stones: 1, recent: ['rain'] }), 'wear');
  assert.notEqual(ask({ armor: bare, stones: 1, recent: ['wear'] }), 'wear', '연달아 입지 않는다');
  assert.equal(ask({ armor: bare, recent: ['rain'] }), 'tear');
  assert.notEqual(ask({ phase: 2, armor: bare, stones: 1, mantleReadyAt: 500 }), 'wear', '2페이즈에는 작은 돌을 입지 않는다');
  assert.equal(ask({ phase: 2, armor: bare, mantleReadyAt: 100 }), 'mantle');
});

test('돌비: 첫 돌은 시온이 선 자리, 결계 밖으로는 떨어지지 않는다. 걸어서 벗어날 수 있다', () => {
  for (const at of [{ x: 0, y: 0 }, { x: 640, y: 60 }, { x: -100, y: 360 }]) {
    const spots = rainSpots(at, 2, ARENA, () => 0.3);
    for (const p of spots) assert.ok((p.x / ARENA.rx) ** 2 + (p.y / ARENA.ry) ** 2 <= 1);
  }
  const spots = rainSpots({ x: 0, y: 0 }, 1, ARENA, () => 0.7);
  assert.equal(spots.length, S.rain.count[0]);
  assert.ok(underRock(spots[0], 0, 0));
  assert.ok(S.rain.telegraphMs / 1000 * 200 > S.rain.rx, '예고 동안 걸어서 벗어난다');
});

test('시온이 뒤로 돌아가 친다: 꼬리의 돌이 벗겨지고, 셋을 다 벗기면 크게 무너진다', () => {
  const f = fight();
  const cut = (x, y, n) => { for (let i = 0; i < n; i++) f.skills.bladeContact(f.time, x, y, false); };
  assert.equal(f.skills.bladeContact(0, -100, 0, false), false, '칼을 막지는 않는다');
  cut(-100, 0, S.plate.hp - 1);
  assert.deepEqual(f.skills.armor.missing, ['tail']);
  assert.equal(f.skills.damageTakenScale, S.damageTaken.bare);
  cut(0, 80, S.plate.hp);
  assert.equal(f.skills.opened, false);
  cut(100, 0, S.plate.hp);
  assert.equal(f.skills.casting.why, 'bare');
  assert.equal(f.skills.damageTakenScale, S.damageTaken.open);
  f.run(32);
  assert.deepEqual(f.events.filter(e => e.endsWith('-off')), ['tail-off', 'back-off', 'paw-off']);
  f.run(S.openMs.bare + 300);
  assert.equal(f.skills.opened, false);
});

test('앞발은 정밀 패링으로 갈라지고, 맨발을 받아치면 무너진다', () => {
  const f = fight();
  f.onStrike = () => f.skills.parried(f.time, true);
  f.until(c => c?.skill === 'paw' && c.step === 'recover');
  assert.equal(f.skills.armor.left('paw'), (S.plate.hp - S.plate.parry) / S.plate.hp);
  // 맨발일 때 휘두른 앞발
  f.until(c => { if (c?.skill === 'paw' && c.step === 'windup') f.skills.armor.chip('paw', S.plate.hp); return c?.why === 'parry'; });
  assert.ok(f.events.includes('glint-parry'));
});

test('꼬리는 빨간 안광이고, 차지 패링으로 세우면 꼬리의 돌이 부서지며 넘어진다', () => {
  const f = fight();
  f.hero.x = -140;
  f.body.aim = { x: 1, y: 0 };
  f.onStrike = hit => hit.chargeOnly && f.skills.unbound(f.time);
  f.run(S.firstSkillMs - 200, () => { f.body.aim.x = 1; f.body.aim.y = 0; return false; });
  f.until(() => f.skills.casting?.why === 'tail');
  assert.ok(f.events.includes('glint-charge'));
  assert.equal(f.skills.armor.has('tail'), false);
});

test('바닥에 남은 돌: 입으러 가는 돌을 먼저 깨면 헛디디고, 두면 도로 입는다', () => {
  for (const cuts of [true, false]) {
    const f = fight();
    f.hero.x = 170;
    f.skills.armor.shatter('back');
    f.until(c => c?.skill === 'wear');
    assert.ok(f.skills.stones.length > 0 && f.skills.stones.length <= S.ground.max);
    if (cuts) {
      f.until(c => c?.step === 'walk' && !!c.stone);
      Object.assign(f.hero, { x: f.skills.casting.stone.x, y: f.skills.casting.stone.y, isAttacking: true });
      f.until(() => f.skills.casting?.why === 'missed');
      assert.ok(f.events.includes('stone-cut'));
      assert.deepEqual(f.skills.armor.missing, ['back']);
    } else {
      f.until(() => f.events.includes('stone-worn'));
      assert.deepEqual(f.skills.armor.missing, []);
    }
  }
});

test('2페이즈: 큰 돌을 걸치고, 기술마다 숨을 고르며 결을 드러낸다. 결에 파쇄를 넣으면 오래 무너지고 한참 뒤 다시 걸친다', () => {
  const f = fight();
  f.body.phase = 2;
  f.until(() => f.skills.armor.mantled);
  f.until(c => c?.skill === 'pant');
  const side = f.skills.armor.grain;
  assert.ok(side && side !== 'paw');
  assert.ok(S.mantle.pantMs > SHATTER.chargeMs + 1500, '돌아가서 모을 시간이 있다');
  const aim = { ...f.body.aim };
  f.run(400);
  assert.deepEqual(f.body.aim, aim, '숨을 고르는 동안에는 몸을 돌리지 않는다');
  const at = side === 'tail' ? [-aim.x, -aim.y] : [-aim.y, aim.x * 0.6];
  Object.assign(f.hero, { x: f.body.character.x + at[0] * 120, y: f.body.character.y + at[1] * 120 });
  f.run(16);
  f.skills.shattered(f.time);
  assert.equal(f.skills.casting.why, 'shatter');
  assert.equal(f.skills.casting.openMs, S.openMs.shatter);
  const from = f.time;
  f.until(() => f.skills.armor.mantled);
  assert.ok(f.time - from >= S.openMs.shatter + S.mantle.againMs);
});
