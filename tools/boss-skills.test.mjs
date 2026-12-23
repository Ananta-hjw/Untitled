// 보스 기술 객체(src/combat/bosses/)의 규칙: 한 번에 하나, 끊김과 쉼, 몸에 시키는 일의 순서.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSS } from '../src/combat/bossPattern.ts';
import { BramDuelSkills } from '../src/combat/bosses/BramDuelSkills.ts';
import { ExecutionerSkills } from '../src/combat/bosses/ExecutionerSkills.ts';
import { FrostManeSkills } from '../src/combat/bosses/FrostManeSkills.ts';
import { LotusMotherSkills } from '../src/combat/bosses/LotusMotherSkills.ts';
import { RuanDuelSkills } from '../src/combat/bosses/RuanDuelSkills.ts';
import { SwampMawSkills } from '../src/combat/bosses/SwampMawSkills.ts';
import { UndyingGardenerSkills } from '../src/combat/bosses/UndyingGardenerSkills.ts';
import { BRAM_DUEL } from '../src/combat/bramDuel.ts';
import { FROST_MANE } from '../src/combat/frostMane.ts';
import { LOTUS } from '../src/combat/lotusMother.ts';
import { SWAMP_MAW } from '../src/combat/swampMaw.ts';
import { GARDENER } from '../src/combat/undyingGardener.ts';

/** 무엇을 불러도 받아 주는 그림 (불린 이름을 적는다) */
const fakePainter = (answers = {}) => {
  const calls = [];
  return { calls, view: new Proxy({}, { get: (_t, name) => answers[name] ?? ((...args) => { calls.push([name, ...args]); }) }) };
};

/** 막힘 없는 들판에 선 보스의 몸 */
function fakeBody(kind, over = {}) {
  const log = [];
  const character = {
    x: 0, y: 0, hp: 1000, maxHp: 1000, alive: true, concealed: false,
    knockback: { set() {} }, sprite: { setAlpha() {}, setPosition() {} },
    setMotion() {}, flash() {}, setConcealed(on) { this.concealed = on; },
  };
  const body = {
    log, character, kind, stats: { speed: 100, height: 200, damage: 10 }, phase: 1, aim: { x: 1, y: 0 }, facing: { x: 1, y: 0 },
    sprite: undefined, hazards: undefined, swing: undefined, strike: undefined, owesString: false, state: 'chase',
    dropAttack: () => log.push('dropAttack'),
    enterSkill() { this.state = 'skill'; log.push('enterSkill'); },
    recover(_time, ms) { this.state = 'recover'; log.push(`recover ${ms}`); },
    chase() { this.state = 'chase'; },
    attack(_time, windups) { this.state = 'windup'; log.push(`attack ${windups.length}`); },
    cueSwing: () => log.push('swing'), ghost() {}, speedScale: () => 1, clearStrikeFx() {},
    shift(dx, dy) { character.x += dx; character.y += dy; return dx !== 0 || dy !== 0; },
    stepToward: () => true,
    regain(amount) { character.hp = Math.min(character.maxHp, character.hp + amount); },
    ...over,
  };
  return body;
}

/** 상대가 (x, y)에 선 프레임. events에 알린 것을 적는다 */
function turnAt(time, x, y, events = [], over = {}) {
  const opponent = { x, y, alive: true };
  return {
    time, dt: 0.016, player: opponent, opponent, area: { hasClearPath: () => true },
    struck() {}, signal: (kind, hit = false) => events.push([kind, hit]), blow: (kind, hit) => events.push([kind, hit]),
    strike: () => false, glint: (_x, _y, kind) => events.push(['glint', kind]), ...over,
  };
}

/** 기술이 끝날 때까지 돌리고 끝난 때를 돌려준다 */
function play(skills, body, from, x, y, events, limitMs = 12000) {
  let time = from;
  while (body.state === 'skill' && time < from + limitMs) skills.update(turnAt(time += 16, x, y, events));
  assert.notEqual(body.state, 'skill', '기술이 끝나야 한다');
  return time;
}

const gardener = body => new UndyingGardenerSkills(body);
const bear = body => new FrostManeSkills(body, fakePainter().view);
const lotus = body => new LotusMotherSkills(body, fakePainter().view);

test('첫 기술까지 쉬고, 기술 사이에는 연계를 한 번 기다린다', () => {
  for (const [kind, make, first] of [['undying-gardener', gardener, GARDENER.firstSkillMs], ['frost-mane', bear, FROST_MANE.firstSkillMs], ['lotus-mother', lotus, LOTUS.firstSkillMs]]) {
    const body = fakeBody(kind), skills = make(body);
    skills.start(1000);
    assert.equal(skills.choose(turnAt(1000 + first - 1, 60, 0)), false, `${kind}: 아직 쉰다`);
    body.owesString = true;
    assert.equal(skills.choose(turnAt(1000 + first + 1, 60, 0)), false, `${kind}: 연계가 먼저다`);
    assert.equal(skills.due(1000 + first + 1), false);
    body.owesString = false;
    assert.equal(skills.due(1000 + first + 1), true);
    assert.equal(skills.choose(turnAt(1000 + first + 1, 60, 0)), true, `${kind}: 이제 쓴다`);
    assert.deepEqual(body.log, ['dropAttack', 'enterSkill'], '하던 공격을 접고 들어간다');
    assert.ok(skills.casting);
  }
});

test('기절로 끊기면 그림을 치우고, 보통 쉼의 0.6배는 쉰다', () => {
  const body = fakeBody('undying-gardener'), skills = gardener(body);
  skills.start(0);
  const at = GARDENER.firstSkillMs + 10;
  assert.ok(skills.choose(turnAt(at, 60, 0)));
  skills.cancel(at + 100);
  assert.equal(skills.casting, undefined);
  assert.equal(skills.due(at + 100 + GARDENER.skillEveryMs * 0.6 - 1), false);
  assert.equal(skills.due(at + 100 + GARDENER.skillEveryMs * 0.6), true);
  // 쓰던 기술이 없으면 쉼도 늘지 않는다.
  skills.cancel(at + 90000);
  assert.equal(skills.due(at + 90000), true);
});

test('끝까지 하는 기술만 끊기지 않는다: 회복 시도, 거듭 피어나기, 포효', () => {
  const cases = [['undying-gardener', gardener, 'heal', GARDENER.heal.below], ['lotus-mother', lotus, 'rebloom', LOTUS.rebloom.below], ['frost-mane', bear, 'roar', FROST_MANE.roar.below]];
  for (const [kind, make, name, below] of cases) {
    const body = fakeBody(kind, { owesString: true, phase: 2 }), skills = make(body), events = [];
    skills.start(0);
    body.character.hp = body.character.maxHp * below - 1;
    assert.ok(skills.choose(turnAt(60000, 400, 0)), `${kind}: 연계를 기다리지 않는다`);
    assert.equal(skills.casting.skill, name);
    assert.equal(skills.grip.unbreakable, true);
    const end = play(skills, body, 60000, 400, 0, events);
    assert.equal(events.filter(([k]) => k !== 'glint').length, 1, '한 번만 알린다');
    // 한 번뿐이다: 다음 기술은 보통 기술이고 끊을 수 있다.
    body.owesString = false;
    if (skills.choose(turnAt(end + 60000, 60, 0))) {
      assert.notEqual(skills.casting.skill, name);
      assert.equal(skills.grip.unbreakable, false);
    }
  }
});

test('수련 어미: 거둔 봉오리로 되찾은 체력은 최대 체력을 넘지 않고, 쓰러진 뒤에는 되찾지 못한다', () => {
  const body = fakeBody('lotus-mother'), skills = lotus(body);
  body.character.hp = 990;
  skills.regain(50);
  assert.equal(body.character.hp, 1000);
  body.character.hp = 0; body.character.alive = false;
  skills.regain(50);
  assert.equal(body.character.hp, 0);
});

test('곰: 내려찍기는 안쪽이 터진 뒤 바깥 고리가 한 번 더 터진다', () => {
  const body = fakeBody('frost-mane'), skills = bear(body), events = [];
  skills.start(0);
  assert.ok(skills.choose(turnAt(FROST_MANE.firstSkillMs + 1, 60, 0)));
  assert.equal(skills.casting.skill, 'slam');
  play(skills, body, FROST_MANE.firstSkillMs + 1, 60, 0, events);
  assert.deepEqual(events.map(([k]) => k), ['glint', 'slam', 'slam']);
  assert.ok(events[1][1] !== events[2][1], '안쪽에 선 사람은 둘 중 하나에만 맞는다');
});

test('곰: 수레로 달리다 사람에게 닿으면 멈추고, 끝까지 가면 수레를 먹는다', () => {
  const run = strike => {
    const body = fakeBody('frost-mane'), skills = bear(body), events = [];
    skills.start(0);
    skills.aimCart({ x: 700, y: 0 });
    let time = 60000;
    assert.ok(skills.choose(turnAt(time, 0, 300)));
    assert.equal(skills.casting.skill, 'cart');
    assert.equal(skills.heavyRush, true);
    while (body.state === 'skill') skills.update(turnAt(time += 16, 0, 300, events, { strike }));
    assert.equal(skills.heavyRush, false);
    return { events: events.map(([k]) => k), last: body.log.at(-1) };
  };
  assert.deepEqual(run(() => true), { events: ['glint'], last: `recover ${FROST_MANE.cart.blockedRecoverMs}` });
  assert.ok(run(() => false).events.includes('feast'));
});

test('브람: 받아치기 자세는 앞쪽 칼을 한 번 막고 되받아 벤다', () => {
  const body = fakeBody('bram-duelist'), skills = new BramDuelSkills(body, fakePainter().view);
  skills.start(0);
  skills.open({ skill: 'counter', step: 'stance', at: 100, done: 0 });
  assert.equal(skills.bladeContact(120, 80, 0, false), true, '앞에서 친 칼은 막는다');
  skills.update(turnAt(140, 80, 0));
  assert.equal(body.log.at(-1), 'attack 1');
  assert.equal(skills.attackScale, BRAM_DUEL.counter.damageScale);
  assert.equal(skills.casting, undefined);
  assert.equal(skills.bladeContact(160, 80, 0, false), false, '자세가 풀리면 맞는다');
});

test('브람: 붙잡기 돌진의 거리는 접히면 지워진다', () => {
  const body = fakeBody('bram-duelist'), skills = new BramDuelSkills(body, fakePainter().view);
  skills.startSkill(100, 'grab', 400, 0);
  assert.ok(skills.chargeDistance > 0);
  skills.attackDropped();
  assert.equal(skills.chargeDistance, undefined);
});

test('진흙 아가리: 멀리서만 파고들고, 2페이즈에는 두 번 솟구치며, 끊기면 땅 위로 나온다', () => {
  const dive = phase => {
    const body = fakeBody('swamp-lurker', { phase }), skills = new SwampMawSkills(body, fakePainter().view), events = [];
    skills.start(0);
    const at = SWAMP_MAW.dive.firstMs + 1;
    assert.equal(skills.choose(turnAt(at, 40, 0)), false, '붙어 있으면 파고들지 않는다');
    assert.ok(skills.choose(turnAt(at, 500, 0)));
    play(skills, body, at, 500, 0, events, 20000);
    return events.filter(([k]) => k === 'emerge');
  };
  assert.deepEqual(dive(1), [['emerge', true]]);
  assert.equal(dive(2).length, 2);

  const body = fakeBody('swamp-lurker'), skills = new SwampMawSkills(body, fakePainter().view);
  skills.open({ skill: 'dive', step: 'travel', at: 0, chainsLeft: 0, markMs: 0 });
  body.character.concealed = true;
  assert.equal(skills.grip.steady || skills.grip.parryable, false);
  skills.cancel(100);
  assert.equal(body.character.concealed, false);
});

test('진흙 아가리: 원거리 차례마다 물대포와 진흙 파도를 번갈아 쓴다', () => {
  const skills = new SwampMawSkills(fakeBody('swamp-lurker'), fakePainter({ mudWaves: () => ['파도'] }).view);
  const turns = [];
  for (let i = 0; i < 4; i++) { skills.attackBegun(); turns.push(skills.shoots); }
  assert.deepEqual(turns, [true, false, true, false]);
  assert.deepEqual(skills.shoot(0), ['파도']);
});

test('집행자: 2페이즈에 멀면 산탄(받아칠 수 있다), 체력이 바닥나면 장막 한 번(끊을 수 없다)', () => {
  const fired = [], hazards = { showAim() {}, startVeil() {}, burstVeil() {}, fire: (_x, _y, fan) => fired.push(fan.length) };
  const body = fakeBody('corrosion-executioner', { hazards }), skills = new ExecutionerSkills(body), events = [];
  assert.equal(skills.choose(turnAt(100, 500, 0)), false, '1페이즈에는 쓰지 않는다');
  body.phase = 2;
  assert.ok(skills.choose(turnAt(100, 500, 0)));
  assert.deepEqual([skills.casting.skill, skills.grip.parryable], ['volley', true]);
  let time = play(skills, body, 100, 500, 0, events);
  assert.deepEqual(fired, [BOSS.shot.count]);
  assert.equal(skills.choose(turnAt(time + 1, 500, 0)), false, '산탄은 쏜 때부터 쉰다');
  body.character.hp = body.character.maxHp * BOSS.veil.at - 1;
  assert.ok(skills.choose(turnAt(time += 10, 60, 0)));
  assert.deepEqual([skills.casting.skill, skills.grip.parryable], ['veil', false]);
  time = play(skills, body, time, 60, 0, events);
  assert.deepEqual(events.filter(([k]) => k === 'veil'), [['veil', true]]);
  assert.equal(skills.choose(turnAt(time + 1, 60, 0)), false, '장막은 한 번뿐');
});

test('집행자: 코앞에서는 후려치기를 쉬어 가며 친다', () => {
  const skills = new ExecutionerSkills(fakeBody('corrosion-executioner'));
  assert.equal(skills.closeString(5000, 400), undefined);
  const strikes = skills.closeString(5000, 120);
  assert.equal(strikes.length, 2);
  assert.ok(strikes[1].windupMs > strikes[0].windupMs, '둘째 타는 반 박자 늦다');
  assert.equal(skills.closeString(5100, 120), undefined);
});

test('루안: 제 기술은 없고, 늦은 베기에서만 칼끝을 한 번 낮춘다', () => {
  const frames = lowerBlade => {
    const shown = [], sprite = { showPose: (_name, index) => shown.push(index), endPose: () => shown.push('끝') };
    const skills = new RuanDuelSkills(fakeBody('ruan-duelist', { sprite }));
    assert.equal(skills.choose(), false);
    assert.equal(skills.due(), false);
    for (const elapsed of [100, 700, 950, 1100, 1300]) assert.equal(skills.showStrikePose({ pose: 'slash', lowerBlade }, elapsed, 900, 160, 200), true);
    return shown;
  };
  assert.deepEqual(frames(true), [0, 1, 2, 3, '끝']);
  assert.deepEqual(frames(false), [0, 0, 2, 3, '끝']);
});
