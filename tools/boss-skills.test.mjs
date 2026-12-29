// 보스 기술 객체(src/combat/bosses/)의 규칙: 한 번에 하나, 끊김과 쉼, 몸에 시키는 일의 순서.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSS } from '../src/combat/bossPattern.ts';
import { BramDuelSkills } from '../src/combat/bosses/BramDuelSkills.ts';
import { ExecutionerSkills } from '../src/combat/bosses/ExecutionerSkills.ts';
import { FrostManeSkills } from '../src/combat/bosses/FrostManeSkills.ts';
import { KargasSkills } from '../src/combat/bosses/KargasSkills.ts';
import { LotusMotherSkills } from '../src/combat/bosses/LotusMotherSkills.ts';
import { RuanDuelSkills } from '../src/combat/bosses/RuanDuelSkills.ts';
import { UndyingGardenerSkills } from '../src/combat/bosses/UndyingGardenerSkills.ts';
import { BRAM_DUEL } from '../src/combat/bramDuel.ts';
import { FROST_MANE } from '../src/combat/frostMane.ts';
import { KARGAS } from '../src/combat/kargas.ts';
import { LOTUS } from '../src/combat/lotusMother.ts';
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
    knockback: { set() {} }, sprite: { setAlpha() {}, setPosition() {}, setScale() {} },
    placeAt(x, y) { this.x = x; this.y = y; },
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

test('첫 기술까지 쉬고, 곰은 기술 사이에 연계를 한 번 기다린다', () => {
  const body = fakeBody('frost-mane'), skills = bear(body), first = FROST_MANE.firstSkillMs;
  skills.start(1000);
  assert.equal(skills.choose(turnAt(1000 + first - 1, 60, 0)), false, '아직 쉰다');
  body.owesString = true;
  assert.equal(skills.choose(turnAt(1000 + first + 1, 60, 0)), false, '연계가 먼저다');
  assert.equal(skills.due(1000 + first + 1), false);
  body.owesString = false;
  assert.equal(skills.due(1000 + first + 1), true);
  assert.equal(skills.choose(turnAt(1000 + first + 1, 60, 0)), true, '이제 쓴다');
  assert.deepEqual(body.log, ['dropAttack', 'enterSkill'], '하던 공격을 접고 들어간다');
  assert.ok(skills.casting);
});

/** 고인 물 셋을 아는 정원지기 */
const POOLS = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 0, y: 400 }];
function gardenerAt(over = {}) {
  const body = fakeBody('undying-gardener', over), skills = gardener(body);
  skills.pools = POOLS;
  skills.start(0);
  return { body, skills };
}
/** step까지 돌린다 */
function until(skills, step, from, x, y, events, over) {
  let time = from;
  while (skills.casting && skills.casting.step !== step && time < from + 9000) skills.update(turnAt(time += 16, x, y, events, over));
  assert.equal(skills.casting?.step, step);
  return time;
}

test('기절로 끊기면 그림을 치우고, 보통 쉼의 0.6배는 쉰다', () => {
  const { skills } = gardenerAt();
  const at = GARDENER.firstSkillMs + 10;
  assert.equal(skills.choose(turnAt(GARDENER.firstSkillMs - 1, 400, 0)), false);
  assert.ok(skills.choose(turnAt(at, 400, 0)));
  skills.cancel(at + 100);
  assert.equal(skills.casting, undefined);
  assert.equal(skills.due(at + 100 + GARDENER.restMs[0] * 0.6 - 1), false);
  assert.equal(skills.due(at + 100 + GARDENER.restMs[0] * 0.6), true);
  // 쓰던 기술이 없으면 쉼도 늘지 않는다.
  skills.cancel(at + 90000);
  assert.equal(skills.due(at + 90000), true);
});

test('정원지기: 회복 시도는 끊을 수 없고, 한 번만 알린다', () => {
  const { body, skills } = gardenerAt(), events = [];
  body.character.hp = body.character.maxHp * GARDENER.heal.below - 1;
  assert.ok(skills.choose(turnAt(60000, 400, 0)));
  assert.equal(skills.casting.skill, 'heal');
  assert.equal(skills.grip.unbreakable, true);
  const end = play(skills, body, 60000, 400, 0, events);
  assert.deepEqual(events, [['heal', false]]);
  assert.ok(skills.choose(turnAt(end + 60000, 400, 0)));
  assert.notEqual(skills.casting.skill, 'heal');
  assert.equal(skills.grip.unbreakable, false);
});

test('정원지기: 걸어오지 않고, 멀리서 긴 채찍을 뻗은 뒤 물에 녹아 다른 물에서 솟는다', () => {
  const { body, skills } = gardenerAt(), events = [], hits = [];
  const strike = hit => { hits.push(hit); return false; };
  assert.equal(skills.approach(turnAt(10, 400, 0)), true);
  let time = GARDENER.firstSkillMs + 1;
  assert.ok(skills.choose(turnAt(time, 400, 0)));
  assert.equal(skills.casting.skill, 'whip');
  while (body.state === 'skill') skills.update(turnAt(time += 16, 400, 0, events, { strike }));
  assert.equal(hits.length, 1, '한 번만 친다');
  assert.equal(hits[0].toX, GARDENER.whip.reach);
  assert.deepEqual(events, [['glint', 'parry']], '금빛으로 패링을 알린다');
  assert.deepEqual([body.character.x, body.character.y], [0, 0], '제자리에서 친다');
  assert.ok(skills.choose(turnAt(time += GARDENER.restMs[0] + 1, 400, 0)));
  assert.equal(skills.casting.skill, 'melt');
  time = until(skills, 'ripple', time, 400, 0, events);
  assert.equal(skills.untouchable, true, '녹아 있는 동안에는 칼이 닿지 않는다');
  play(skills, body, time, 400, 300, events);
  assert.ok(body.character.x !== 0 || body.character.y !== 0);
  assert.equal(skills.untouchable, false);
});

test('정원지기: 솟는 물가에서 기다리던 시온에게 들키면 오래 비틀거리고, 가짜 물에서는 물기둥에 맞는다', () => {
  const melting = () => {
    const made = gardenerAt();
    let time = GARDENER.firstSkillMs + 1;
    made.skills.choose(turnAt(time, 400, 0));
    time = play(made.skills, made.body, time, 400, 0, []) + GARDENER.restMs[0] + 1;
    made.skills.choose(turnAt(time, 400, 0));
    return { ...made, time: until(made.skills, 'ripple', time, 400, 0, []) };
  };
  const right = melting(), { real } = right.skills.casting.ripples, events = [];
  const at = until(right.skills, 'caught', right.time, real.x + 40, real.y, events);
  assert.deepEqual(events, [['pillar', false], ['found', false]]);
  assert.equal(right.skills.grip.flinches, true, '무방비다');
  assert.ok(play(right.skills, right.body, at, real.x + 40, real.y, events) - at >= GARDENER.melt.caughtMs[0]);
  const wrong = melting(), decoy = wrong.skills.casting.ripples.decoys[0], hurt = [];
  play(wrong.skills, wrong.body, wrong.time, decoy.x, decoy.y, hurt);
  assert.deepEqual(hurt, [['pillar', true]]);
});

test('정원지기: 채찍을 정밀 패링하면 물 밖으로 끌려 나와 오래 열리고, 그냥 막으면 이어진다', () => {
  const lash = perfect => {
    const { body, skills } = gardenerAt();
    let time = GARDENER.firstSkillMs + 1;
    skills.choose(turnAt(time, 400, 0));
    const from = time;
    const strike = () => { skills.parried(time, perfect); return true; };
    while (body.state === 'skill') skills.update(turnAt(time += 16, 400, 0, [], { strike }));
    return { x: body.character.x, ms: time - from };
  };
  const pulled = lash(true), blocked = lash(false);
  assert.ok(Math.abs(pulled.x - GARDENER.dragged.distance) < 1, `끌려온 거리 ${pulled.x}`);
  assert.equal(blocked.x, 0);
  assert.ok(pulled.ms - blocked.ms > 2000, '반격할 틈이 크다');
});

test('수련 어미: 봉오리를 맺고 나서 공격하고, 오므린 동안에는 닫혀 있다', () => {
  const body = fakeBody('lotus-mother'), skills = lotus(body), events = [];
  skills.start(0);
  assert.equal(skills.choose(turnAt(LOTUS.firstSkillMs - 1, 300, 0)), false);
  assert.equal(skills.approach(turnAt(10, 300, 0)), true, '다가가지 않는다');
  let time = LOTUS.firstSkillMs + 1;
  const used = [];
  for (let i = 0; i < 4; i++) {
    assert.ok(skills.choose(turnAt(time, 300, 0)));
    used.push(skills.casting.skill);
    assert.equal(skills.closed, true);
    time = play(skills, body, time, 300, 0, events) + LOTUS.restMs[0] + 1;
  }
  assert.deepEqual(used, ['buds', 'vine', 'ring', 'pollen']);
  assert.deepEqual(events.map(([k]) => k).filter(k => k !== 'glint'), ['buds', 'vine', 'petals']);
  assert.equal(events.find(([k]) => k === 'vine')[1], true, '가만히 서 있으면 덩굴에 맞는다');
  assert.equal(events.find(([k]) => k === 'petals')[1], true, '틈은 늘 비켜 열린다');
});

test('수련 어미: 마지막 봉오리가 베이면 하던 기술이 끊기고 열렸다가, 오므린 뒤 다시 맺는다', () => {
  const body = fakeBody('lotus-mother'), skills = lotus(body), events = [];
  skills.start(0);
  let time = LOTUS.firstSkillMs + 1;
  skills.choose(turnAt(time, 300, 0));
  time = play(skills, body, time, 300, 0, events) + LOTUS.restMs[0] + 1;
  assert.ok(skills.planted);
  skills.choose(turnAt(time, 300, 0));
  skills.blossom(time += 300);
  assert.equal(skills.casting.skill, 'open');
  assert.equal(skills.closed, false);
  const end = play(skills, body, time, 300, 0, events);
  assert.ok(end - time >= LOTUS.open.ms[0]);
  assert.equal(events.some(([k]) => k === 'vine'), false, '끊긴 덩굴은 떨어지지 않는다');
  assert.equal(skills.closed, true);
  assert.ok(skills.choose(turnAt(end + LOTUS.restMs[0] + 1, 300, 0)));
  assert.equal(skills.casting.skill, 'buds');
});

test('수련 어미: 기절하면 오므린 꽃잎도 벌어진다', () => {
  const body = fakeBody('lotus-mother'), skills = lotus(body);
  assert.equal(skills.closed, true);
  body.stunned = true;
  assert.equal(skills.closed, false);
});

test('수련 어미: 2페이즈에만 봉오리가 여물고, 정한 횟수만 거둔다', () => {
  const body = fakeBody('lotus-mother'), skills = lotus(body);
  skills.start(0);
  let time = LOTUS.firstSkillMs + 1, harvested = 0;
  const events = [];
  const next = () => { skills.choose(turnAt(time, 300, 0)); const { skill } = skills.casting; time = play(skills, body, time, 300, 0, events) + LOTUS.restMs[0] + 1; return skill; };
  next();
  assert.equal(skills.ripeness(time + 90000), 0, '1페이즈에는 거두지 않는다');
  body.phase = 2;
  for (let i = 0; i < 40; i++) if (next() === 'harvest') harvested++;
  assert.equal(harvested, LOTUS.harvest.times);
  assert.equal(events.filter(([k]) => k === 'harvest').length, LOTUS.harvest.times);
  body.character.hp = 990;
  skills.regain(50);
  assert.equal(body.character.hp, 1000);
  body.character.hp = 0; body.character.alive = false;
  skills.regain(50);
  assert.equal(body.character.hp, 0);
});

test('곰: 내려찍기는 예고 뒤 한 번 터진다', () => {
  const body = fakeBody('frost-mane'), skills = bear(body), events = [];
  skills.start(0);
  assert.ok(skills.choose(turnAt(FROST_MANE.firstSkillMs + 1, 60, 0)));
  assert.equal(skills.casting.skill, 'slam');
  play(skills, body, FROST_MANE.firstSkillMs + 1, 60, 0, events);
  assert.deepEqual(events.map(([k]) => k), ['glint', 'slam']);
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

/** 정해진 자세를 잡은 브람 (이어 잡을 자세 없이) */
function bramIn(stance, over = {}) {
  const body = fakeBody('bram-duelist', over), skills = new BramDuelSkills(body, fakePainter().view);
  skills.start(0);
  skills.queue = [{ stance }];
  skills.takeStance(100, 150, 0);
  return { body, skills };
}

test('브람: 치켜든 칼은 금빛 안광 뒤 한 번 내려치고, 정밀 패링하면 자세가 오래 무너진다', () => {
  const cut = perfect => {
    const { body, skills } = bramIn('raised'), events = [], hits = [];
    let time = 100, broken = false;
    const strike = hit => { hits.push(hit); broken = skills.parried(time, perfect); return true; };
    while (body.state === 'skill') skills.update(turnAt(time += 16, 150, 0, events, { strike }));
    assert.equal(hits.length, 1);
    assert.deepEqual(events, [['glint', 'parry']]);
    return { broken, ms: time };
  };
  const good = cut(true), late = cut(false);
  assert.deepEqual([good.broken, late.broken], [true, false], '늦은 막기로는 무너지지 않는다');
  assert.ok(good.ms - late.ms > 900);
});

test('브람: 눕힌 칼은 보랏빛 안광 뒤 몸 둘레를 벤다. 막아도 소용없고, 물러서면 닿지 않는다', () => {
  const near = bramIn('level'), events = [];
  play(near.skills, near.body, 100, 150, 0, events);
  assert.deepEqual(events, [['glint', 'dodge'], ['sweep', true]]);
  const away = bramIn('level'), missed = [];
  play(away.skills, away.body, 100, 600, 0, missed);
  assert.deepEqual(missed.at(-1), ['sweep', false]);
  assert.equal(away.skills.parried(0, true), false);
});

test('브람: 내린 칼끝은 먼저 치면 받아쳐 베고, 기다리면 스스로 푼다', () => {
  const { body, skills } = bramIn('lowered'), hits = [];
  const strike = hit => { hits.push(hit); return false; };
  assert.equal(skills.bladeContact(110, 80, 0, false), false, '자세가 채 잡히기 전에는 맞는다');
  assert.equal(skills.bladeContact(500, 80, 0, true), false, '저스트 회피 반격은 뚫는다');
  assert.equal(skills.bladeContact(500, 80, 0, false), true);
  let time = 500;
  while (body.state === 'skill') skills.update(turnAt(time += 16, 80, 0, [], { strike }));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].damageScale, BRAM_DUEL.lowered.damageScale);
  const waited = bramIn('lowered'), events = [];
  const at = until(waited.skills, 'recover', 100, 80, 0, events, { strike });
  assert.equal(hits.length, 1, '치지 않으면 베지 않는다');
  assert.equal(waited.skills.bladeContact(at + 1, 80, 0, false), false, '푼 자세는 막지 못한다');
  assert.equal(waited.skills.grip.flinches, true);
  assert.ok(play(waited.skills, waited.body, at, 80, 0, events) - at >= BRAM_DUEL.lowered.recoverMs);
});

test('브람: 2페이즈에는 두 자세를 쉬지 않고 잇고, 기절하면 잇던 자세도 버린다', () => {
  const body = fakeBody('bram-duelist', { phase: 2 }), skills = new BramDuelSkills(body, fakePainter().view);
  skills.start(0);
  let time = BRAM_DUEL.firstSkillMs + 1;
  const run = () => {
    const seen = new Set();
    assert.ok(skills.choose(turnAt(time, 150, 0)));
    while (body.state === 'skill') { seen.add(skills.casting.skill); skills.update(turnAt(time += 16, 150, 0)); }
    time += BRAM_DUEL.restMs[1] + 1;
    return seen.size;
  };
  for (let i = 0; i < 6; i++) assert.equal(run(), 2);
  assert.ok(skills.choose(turnAt(time, 150, 0)));
  skills.cancel(time + 50);
  assert.equal(skills.queue.length, 0);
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

// ---------------------------------------------------------------- 카르가스

const PIT = { x: 0, y: 0, rx: 728, ry: 403 };
const kargas = (over = {}) => {
  const body = fakeBody('kargas', { stunned: false, ...over }), skills = new KargasSkills(body, fakePainter().view);
  skills.arena = PIT;
  return { body, skills };
};
/** 이 기술의 이 단계가 될 때까지 돌린다 */
function playTo(skills, body, from, x, y, step, events = [], over = {}) {
  let time = from;
  while (time < from + 12000 && !(skills.casting?.step === step)) skills.update(turnAt(time += 16, x, y, events, over));
  assert.equal(skills.casting?.step, step);
  return time;
}

test('카르가스: 난무를 정밀 패링으로 셋 받아 내면 뿔이 꺼져 쓰러지고, 일어나며 불이 되살아난다', () => {
  const { body, skills } = kargas();
  assert.equal(skills.fire.cells, 3);
  assert.ok(skills.choose(turnAt(1000, 120, 0)));
  assert.equal(skills.casting.skill, 'flurry');
  let time = playTo(skills, body, 1000, 120, 0, 'strike');
  assert.equal(skills.parried(time, false), false, '어설픈 막기는 불을 끄지 못한다');
  assert.equal(skills.fire.cells, 3);
  assert.equal(skills.parried(time, true), false);
  assert.equal(skills.parried(time, true), false);
  assert.equal(skills.parried(time, true), true, '마지막 칸이 꺼지면 난무가 끊긴다');
  assert.deepEqual([skills.casting.step, skills.casting.why, skills.opened, skills.damageTakenScale], ['open', 'cold', true, KARGAS.openDamageTaken]);
  time = play(skills, body, time, 120, 0, []);
  assert.equal(skills.fire.cells, KARGAS.horn.rekindle);
  assert.equal(skills.opened, false);
});

test('카르가스: 불고리는 품 안만 안전하고, 2페이즈에는 뒤이어 품 안이 터진다', () => {
  const ring = (phase, x) => {
    const { body, skills } = kargas({ phase }), events = [];
    body.character.hp = phase === 2 ? 450 : 1000;
    for (let time = 1000; time < 40000; time += 16) {
      if (skills.casting) { skills.update(turnAt(time, x, 0, events)); if (events.some(([k]) => k === (phase === 2 ? 'fire-echo' : 'fire-ring'))) break; continue; }
      body.character.placeAt(0, 0);
      skills.choose(turnAt(time, x, 0, events));
    }
    return events.filter(([k]) => k.startsWith('fire-') && k !== 'fire-wall').map(([, hit]) => hit);
  };
  assert.deepEqual(ring(1, 120), [false]);
  assert.deepEqual(ring(1, 240), [true]);
  assert.deepEqual(ring(2, 120), [false, true]);
  assert.deepEqual(ring(2, 260), [true, false]);
});

test('카르가스: 돌진을 일반 정밀 패링하면 바로 기절하지 않고 그 자리에서 패링 가능한 후속 1타를 날리며, 차지 패링은 즉시 멈춘다', () => {
  // 1) 일반 정밀 패링: 황금('parry') 안광 + 바로 기절하지 않고 followup-windup → followup-strike(패링 가능)로 이어짐
  const normal = kargas(), events = [], hits = [];
  assert.ok(normal.skills.choose(turnAt(1000, 420, 0)));
  assert.equal(normal.skills.casting.skill, 'charge');
  let t = 1000;
  while (normal.skills.casting?.step !== 'run' && t < 5000) {
    normal.skills.update(turnAt(t += 16, 420, 0, events));
  }
  assert.equal(events.filter(([k]) => k === 'glint').at(-1)[1], 'parry');
  normal.skills.update(turnAt(t += 16, 420, 0, events, { strike: hit => { hits.push(hit); return false; } }));
  assert.ok(hits.length > 0 && !hits[0].chargeOnly);
  assert.equal(normal.skills.parried(t, true), false, '돌진 일반 패링 직후에는 기절하지 않는다');
  assert.equal(normal.skills.casting.step, 'followup-windup');
  assert.equal(normal.skills.opened, false);
  assert.equal(normal.skills.fire.cells, 2);

  // 후속 반격 1타: 황금 안광과 함께 일반 패링 가능 타격이 나오고, 이를 받아 내면 비로소 멈춰 선다
  const followHits = [];
  while (normal.skills.casting?.step !== 'followup-strike' && t < 8000) {
    normal.skills.update(turnAt(t += 16, normal.body.character.x + 80, normal.body.character.y, events));
  }
  assert.equal(events.filter(([k]) => k === 'glint').at(-1)[1], 'parry');
  while (normal.skills.casting?.step === 'followup-strike' && followHits.length === 0 && t < 9000) {
    normal.skills.update(turnAt(t += 16, normal.body.character.x + 80, normal.body.character.y, events, {
      strike: hit => { followHits.push(hit); return false; },
    }));
  }
  assert.ok(followHits.length > 0 && !followHits[0].chargeOnly, '후속 반격도 일반 패링으로 막힌다');
  assert.equal(normal.skills.parried(t, true), true);
  assert.deepEqual([normal.skills.casting.why, normal.skills.fire.cells], ['stopped', 1]);

  // 2) 차지 패링: 돌진을 즉시 멈추고 불 2칸 소거
  const { body, skills } = kargas();
  assert.ok(skills.choose(turnAt(1000, 420, 0)));
  assert.equal(skills.casting.skill, 'charge');
  assert.equal(skills.unbound(1100), false, '달리기 전에는 막을 것이 없다');
  const time = playTo(skills, body, 1000, 420, 0, 'run');
  assert.equal(skills.unbound(time), true);
  assert.deepEqual([skills.casting.why, skills.fire.cells], ['stopped', 1]);
});

test('카르가스: 돌진은 결계에 부딪혀 정한 만큼만 꺾이고 늘 결계 안에 머문다', () => {
  for (const [phase, most] of [[1, 2], [2, 3]]) {
    const { body, skills } = kargas({ phase }), events = [];
    body.character.hp = phase === 2 ? 450 : 1000;
    skills.start(0);
    let time = 2000;
    while (!skills.casting || skills.casting.skill !== 'charge') { if (skills.casting) skills.cancel(time); skills.choose(turnAt(time += 2000, 420, 0)); }
    for (; body.state === 'skill' && time < 90000; time += 16) {
      skills.update(turnAt(time, 420, 0, events));
      assert.ok((body.character.x / PIT.rx) ** 2 + (body.character.y / PIT.ry) ** 2 < 1.05, `${phase}페이즈 ${body.character.x}, ${body.character.y}`);
    }
    assert.equal(events.filter(([k]) => k === 'bounce').length, most, `${phase}페이즈`);
  }
});

/** 이 기술을 고를 때까지 앞의 기술을 끊어 가며 넘긴다 */
const kargasCasting = (skill, x, prepare = () => {}, over) => {
  const made = kargas(over);
  let time = 0;
  while (made.skills.casting?.skill !== skill) {
    if (made.skills.casting) made.skills.cancel(time);
    prepare(made);
    made.skills.choose(turnAt(time += 2000, x, 0));
  }
  return { ...made, time };
};
const fullFire = ({ skills }) => { skills.fire.rekindle(); while (!skills.fire.full) skills.fire.stoke(KARGAS.horn.growMs, 900); };

test('카르가스: 되돌린 바위를 남은 불 칸만큼 쳐 보내고, 끝까지 받아치면 오래 쓰러진다', () => {
  const { body, skills, time: from } = kargasCasting('wall', 200), events = [], arrivals = [];
  assert.equal(skills.fire.cells, 3);
  let time = playTo(skills, body, from, 200, 0, 'hold'), back;
  const stood = time;
  // 바위가 닿을 때마다 받아치고, 0.3초 뒤 카르가스에게 돌아간다.
  while (skills.casting?.step === 'hold' && time < from + 30000) {
    time += 16;
    const turn = turnAt(time, 200, 0, events, { strike: hit => { if (hit.toX < 150) return false; back ??= time + 300; arrivals.push(skills.rocks.at(-1).speed); return true; } });
    skills.linger(turn);
    skills.update(turn);
    if (back !== undefined && time >= back) { back = undefined; if (!skills.swatShot(time)) skills.reflected(time); }
  }
  assert.deepEqual(events.filter(([k]) => k === 'volley').length, 2, '세 칸이면 두 번 되받아치고 세 번째에 쓰러진다');
  assert.equal(events.filter(([k, kind]) => k === 'glint' && kind === 'parry').length, 3, '바위마다 안광이 뜬다');
  assert.ok(arrivals[2] > arrivals[1] && arrivals[1] > arrivals[0]);
  assert.deepEqual([skills.casting.why, skills.casting.openMs > KARGAS.wall.openMs, skills.fire.out, skills.wall], ['rock', true, true, undefined]);
  assert.ok(time - stood < KARGAS.wall.lastMs, '주고받기가 늘어지지 않는다');
  play(skills, body, time, 200, 0, []);
  assert.equal(skills.fire.cells, KARGAS.horn.rekindle);
});

test('카르가스: 쳐 보낸 바위를 놓치면 꺼진 불은 그대로 두고 다시 던진다', () => {
  const { body, skills, time: from } = kargasCasting('wall', 200);
  let time = playTo(skills, body, from, 200, 0, 'hold'), thrown = 0;
  assert.equal(skills.swatShot(time), true);
  assert.equal(skills.swatShot(time), true, '쳐 내는 동안 온 바위는 함께 부서진다');
  assert.equal(skills.fire.cells, 2);
  for (; skills.casting?.step === 'hold' && time < from + 30000; time += 16) {
    const turn = turnAt(time, 200, 0, [], { strike: hit => hit.toX > 150 && ++thrown > 0 });
    skills.linger(turn);
    skills.update(turn);
  }
  assert.ok(thrown >= 3, `${thrown}`);
  assert.equal(skills.fire.cells, 2);
  assert.equal(kargas().skills.swatShot(1000), false, '벽을 세우지 않은 동안에는 쳐 내지 않는다');
});

test('카르가스: 불 먹은 난무는 마지막에 막을 수 없는 땅을 가르고, 그 전에 한 번 받아 내면 보통 난무로 돌아간다', () => {
  const flurry = parry => {
    const made = kargasCasting('flurry', 120, fullFire), { body, skills } = made, events = [], strikes = [];
    assert.ok(skills.casting.fury);
    let time = made.time, recovered = 0;
    while (body.state === 'skill' && time < made.time + 12000) {
      skills.update(turnAt(time += 16, 120, 0, events, { strike: () => { strikes.push(1); if (parry && strikes.length === 1) skills.parried(time, true); return false; } }));
      if (skills.casting?.step === 'recover') recovered += 16;
    }
    return { events, strikes: strikes.length, trails: skills.trails.length, recovered, skills };
  };
  const wild = flurry(false);
  assert.deepEqual([wild.strikes, wild.events.filter(([k]) => k === 'fissure'), wild.trails], [2, [['fissure', true]], 1]);
  assert.deepEqual(wild.events.filter(([k]) => k === 'glint').map(([, k]) => k), ['parry', 'parry', 'dodge']);
  assert.ok(wild.recovered > KARGAS.flurry.recoverMs + 500, '뿔이 땅에 박혀 틈이 길다');
  assert.equal(wild.skills.fire.cells, KARGAS.horn.afterFury);
  const calm = flurry(true);
  assert.deepEqual([calm.strikes, calm.events.some(([k]) => k === 'fissure'), calm.trails], [3, false, 0]);
});

test('카르가스: 불 먹은 돌진은 지나간 길을 태우고, 차지 패링으로 세우면 불길도 꺼진다', () => {
  const { body, skills, time: from } = kargasCasting('charge', 420, fullFire), events = [];
  const until = playTo(skills, body, from, 420, 300, 'turn');
  assert.equal(skills.trails.length, 1);
  skills.linger(turnAt(until, 0, 0, events));
  assert.deepEqual(events.filter(([k]) => k === 'fire-trail'), [['fire-trail', true]]);
  const time = playTo(skills, body, until, 420, 300, 'run');
  assert.equal(skills.trails.length, 2);
  assert.ok(skills.unbound(time));
  assert.equal(skills.trails.length, 0);
  // 끝까지 달린 뒤에도 잠시 타다가 꺼진다.
  const left = kargasCasting('charge', 420, fullFire), end = play(left.skills, left.body, left.time, 420, 300, []);
  left.skills.linger(turnAt(end, 9999, 0));
  assert.ok(left.skills.trails.length > 0);
  left.skills.linger(turnAt(end + KARGAS.trail.lastMs, 9999, 0));
  assert.equal(left.skills.trails.length, 0);
  const calm = kargasCasting('charge', 420);
  playTo(calm.skills, calm.body, calm.time, 420, 300, 'turn');
  assert.equal(calm.skills.trails.length, 0, '불이 가득하지 않으면 남지 않는다');
});

test('카르가스: 불 먹은 불고리는 품 안이 먼저, 바깥이 나중에 터진다', () => {
  const ring = x => {
    const made = kargasCasting('ring', 120, fullFire), events = [];
    play(made.skills, made.body, made.time, x, 0, events);
    return events.filter(([k]) => k.startsWith('fire-'));
  };
  assert.deepEqual(ring(120), [['fire-echo', true], ['fire-ring', false]]);
  assert.deepEqual(ring(300), [['fire-echo', false], ['fire-ring', true]]);
});

test('카르가스: 불이 한 칸 남았을 때 되돌린 바위는 벽을 뚫고, 불벽은 정한 때가 지나면 스스로 걷힌다', () => {
  const wall = () => kargasCasting('wall', 200);
  const broken = wall();
  let time = playTo(broken.skills, broken.body, broken.time, 200, 0, 'hold');
  assert.ok(broken.skills.wall);
  broken.skills.fire.douse(2);
  assert.equal(broken.skills.swatShot(time), false);
  assert.equal(broken.skills.reflected(time), true);
  assert.deepEqual([broken.skills.casting.why, broken.skills.wall, broken.skills.rocks.length], ['rock', undefined, 0]);
  const left = wall();
  play(left.skills, left.body, left.time, 200, 0, []);
  assert.equal(left.skills.wall, undefined);
});

test('카르가스: 체력이 바닥나면 뿔 맞대기를 한 번만 하고, 네 번 다 받아 내면 뿔이 부러진다', () => {
  const { body, skills } = kargas({ phase: 2 });
  body.character.hp = 240;
  assert.ok(skills.choose(turnAt(1000, 120, 0)));
  assert.deepEqual([skills.casting.skill, skills.fire.cells, skills.casting.fury], ['clash', 4, false]);
  let time = 1000;
  for (let i = 0; i < 4; i++) {
    while (skills.casting.step !== 'strike' || skills.casting.round !== i) skills.update(turnAt(time += 16, 120, 0));
    assert.equal(skills.parried(time, true), i === 3, `${i + 1}번째`);
  }
  assert.deepEqual([skills.casting.why, skills.fire.broken, skills.fire.cap], ['broken', true, KARGAS.horn.brokenCells]);
  time = play(skills, body, time, 120, 0, []);
  assert.equal(skills.fire.cells, KARGAS.horn.brokenCells);
  skills.choose(turnAt(time + 5000, 120, 0));
  assert.notEqual(skills.casting.skill, 'clash', '맞대기는 한 번뿐');
});

test('카르가스: 뿔 맞대기 도중 차지 패링이 들어가도 기술이 취소되지 않고 받아 낸 것으로 센다', () => {
  const { body, skills } = kargas({ phase: 2 });
  body.character.hp = 240;
  assert.ok(skills.choose(turnAt(1000, 120, 0)));
  let time = 1000;
  while (skills.casting.step !== 'strike') skills.update(turnAt(time += 16, 120, 0));
  assert.equal(skills.unbound(time), true);
  assert.equal(skills.casting.skill, 'clash', '1회성 맞대기가 취소되지 않는다');
  assert.equal(skills.casting.parries, 1);
});

test('카르가스: 2페이즈에는 결계 가장자리가 타고, 뿔이 꺼진 동안에는 함께 꺼진다', () => {
  const { body, skills } = kargas(), edge = (time, x) => { const events = []; skills.linger(turnAt(time, x, 0, events)); return events.some(([k]) => k === 'edge-fire'); };
  assert.equal(edge(1000, 700), false, '1페이즈에는 타지 않는다');
  body.phase = 2;
  assert.equal(edge(2000, 700), true);
  assert.equal(edge(2016, 700), false, '한 번 데면 잠깐 쉰다');
  assert.equal(edge(4000, 300), false, '안쪽은 안전하다');
  skills.fire.douse(4);
  assert.equal(edge(6000, 700), false);
});

test('카르가스: 2페이즈 보통 난무는 가까우면 뿔 치받기(차지 패링→불 2칸 소거), 멀면 도약 찍기(보라 회피)로 분기한다', () => {
  // 근접 분기(gore)
  const close = kargasCasting('flurry', 120, () => {}, { phase: 2 });
  let time = close.time;
  const closeGlints = [];
  while (close.body.state === 'skill' && time < close.time + 10000) {
    close.skills.update(turnAt(time += 16, 120, 0, closeGlints));
    if (close.skills.casting?.branch === 'gore' && close.skills.casting.step === 'strike') {
      assert.equal(close.skills.unbound(time), true);
      break;
    }
  }
  assert.equal(close.skills.casting.branch, 'gore');
  assert.equal(close.skills.fire.cells, 1, '차지 패링으로 불 2칸이 꺼진다');
  assert.equal(closeGlints.filter(([k]) => k === 'glint').at(-1)[1], 'charge');

  // 원거리 분기(leap)
  const far = kargasCasting('flurry', 120, () => {}, { phase: 2 });
  time = far.time;
  const farEvents = [];
  while (far.body.state === 'skill' && time < far.time + 10000) {
    const x = far.skills.casting?.round === 3 ? 340 : 120;
    far.skills.update(turnAt(time += 16, x, 0, farEvents));
  }
  assert.ok(farEvents.some(([k]) => k === 'fire-leap'), '멀어지면 도약 화염 찍기가 나온다');
  assert.equal(farEvents.filter(([k]) => k === 'glint').at(-1)[1], 'dodge');
});

test('카르가스: 2페이즈 돌진은 마지막 반사 때 급제동 페인트가 걸리고, 차지 패링하면 불 3칸이 꺼진다', () => {
  const { body, skills, time: from } = kargasCasting('charge', 420, () => {}, { phase: 2 }), events = [];
  let time = from, sawFeint = false;
  while (body.state === 'skill' && time < from + 30000) {
    skills.update(turnAt(time += 16, 420, 0, events));
    if (skills.casting?.step === 'feint') sawFeint = true;
    if (sawFeint && skills.casting?.step === 'run') {
      assert.equal(skills.casting.feinted, true);
      assert.equal(skills.unbound(time), true);
      break;
    }
  }
  assert.equal(sawFeint, true);
  assert.ok(events.some(([k]) => k === 'feint-brake'));
  assert.equal(skills.fire.out, true, '3칸이 모두 꺼져 쓰러진다');
  assert.equal(skills.casting.why, 'cold');
});

test('카르가스: 2페이즈 잿불 흡수는 불씨를 먹으면 불이 커지고, 둘 이상 쳐내면 역류해 쓰러진다', () => {
  // 방치하면 불씨 흡수 → 뿔 불 증가
  const fed = kargasCasting('siphon', 300, () => {}, { phase: 2 }), fedEvents = [];
  fed.skills.fire.douse(2);
  play(fed.skills, fed.body, fed.time, 600, 0, fedEvents);
  assert.equal(fedEvents.filter(([k]) => k === 'ember-fed').length, 3);
  assert.equal(fed.skills.fire.cells, 4);

  // 2개 이상 칼로 쳐내면 흡수 역류!
  const cut = kargasCasting('siphon', 300, () => {}, { phase: 2 }), cutEvents = [];
  let time = cut.time;
  while (cut.body.state === 'skill' && time < cut.time + 10000) {
    const first = cut.skills.embers[0];
    const hero = { x: first?.x ?? 300, y: first?.y ?? 0, alive: true, isAttacking: true };
    cut.skills.update(turnAt(time += 16, hero.x, hero.y, cutEvents, { player: hero, opponent: hero }));
    if (cut.skills.casting?.step === 'open') break;
  }
  assert.equal(cutEvents.filter(([k]) => k === 'ember-cut').length >= 2, true);
  assert.equal(cut.skills.casting.why, 'siphon');
  assert.equal(cut.skills.opened, true);

  // 정밀 패링으로도 불씨를 둘 이상 쳐내면 역류한다 (melee: true로 HeroParry → parried 직결 확인)
  const parriedRun = kargasCasting('siphon', 300, () => {}, { phase: 2 });
  let pTime = parriedRun.time, meleeHits = 0;
  while (parriedRun.body.state === 'skill' && pTime < parriedRun.time + 10000) {
    const first = parriedRun.skills.embers[0];
    const hero = { x: first?.x ?? 300, y: first?.y ?? 0, alive: true, isAttacking: false };
    parriedRun.skills.update(turnAt(pTime += 16, hero.x, hero.y, [], {
      player: hero, opponent: hero,
      strike: hit => {
        assert.equal(hit.melee, true, '불씨 패링은 parried/unbound 경로를 탄다');
        meleeHits++;
        parriedRun.skills.parried(pTime, true);
        return true;
      },
    }));
    if (parriedRun.skills.casting?.step === 'open') break;
  }
  assert.ok(meleeHits >= 2);
  assert.equal(parriedRun.skills.casting.why, 'siphon');
});

test('카르가스: 도약 찍기는 어느 쪽으로 뛰든 표시한 자리에서 터진다', () => {
  for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7]]) for (const distance of [260, 320]) {
    const made = kargasCasting('flurry', 120, () => {}, { phase: 2 }), { skills, body } = made, events = [], hero = { x: 120, y: 0 };
    let time = made.time, mark;
    while (body.state === 'skill' && time < made.time + 10000 && !events.some(([k]) => k === 'fire-leap')) {
      const c = skills.casting;
      if (c?.round === 3 && !c.branch) Object.assign(hero, { x: body.character.x + ux * distance, y: body.character.y + uy * distance });
      skills.update(turnAt(time += 16, hero.x, hero.y, events));
      if (skills.casting?.leapTo) mark = { ...skills.casting.leapTo };
    }
    assert.deepEqual(events.find(([k]) => k === 'fire-leap'), ['fire-leap', true], `${ux},${uy} ${distance}: 표시 한가운데서는 맞는다`);
    assert.ok(Math.hypot(body.character.x - mark.x, body.character.y - mark.y) < 1, '몸도 표시한 자리에 내려앉는다');
  }
});

test('카르가스: 엇박 난무는 최대 발동 거리(240px)에서도 사거리가 닿고, 반사 돌진도 시온 쪽을 겨눈다', () => {
  // 240px 떨어진 시온에게 난무를 걸면 첫 타·둘째 타 모두 시온 위치까지 타격 캡슐이 닿는다
  const made = kargasCasting('flurry', 240), { body, skills } = made, hits = [];
  let time = made.time;
  while (body.state === 'skill' && time < made.time + 8000) {
    skills.update(turnAt(time += 16, 240, 0, [], { strike: hit => { hits.push(hit); return false; } }));
  }
  assert.equal(hits.length, 3);
  for (const [i, hit] of hits.entries()) {
    const reach = hit.toX + hit.radiusX;
    assert.ok(reach >= 240, `${i + 1}타 도달 ${reach} < 240`);
  }

  // 돌진 중 벽에 부딪혀 꺾일 때 시온이 옆으로 이동해 있어도 시온 쪽으로 향한다
  const ch = kargasCasting('charge', 420), events = [];
  let t = ch.time, bouncedTowardHero = false;
  while (ch.body.state === 'skill' && t < ch.time + 10000) {
    const prevBounces = events.filter(([k]) => k === 'bounce').length;
    ch.skills.update(turnAt(t += 16, -150, 220, events));
    if (events.filter(([k]) => k === 'bounce').length > prevBounces) {
      const dx = -150 - ch.body.character.x, dy = 220 - ch.body.character.y;
      const cos = (ch.body.aim.x * dx + ch.body.aim.y * dy) / (Math.hypot(dx, dy) || 1);
      if (cos > 0.9) bouncedTowardHero = true;
      break;
    }
  }
  assert.equal(bouncedTowardHero, true, '벽 반사 뒤 시온 쪽으로 방향을 잡는다');
});

test('수련 어미: 2페이즈 꽃가루는 2연발 뒤 회전 고리로 이어지고, 체력 50% 개화 폭풍은 화살 반사로 끊고 꽃을 연다', () => {
  const body = fakeBody('lotus-mother'), skills = lotus(body), events = [];
  let fired = 0;
  body.hazards = { showAim() {}, clearAim() {}, fire() { fired++; } };
  skills.start(0);
  // 1) 봉오리 맺기 → 2페이즈 전환 → 꽃가루 2연발 + 회전 고리 연계 확인
  let time = LOTUS.firstSkillMs + 1;
  assert.ok(skills.choose(turnAt(time, 360, 0)));
  time = play(skills, body, time, 360, 0, events) + LOTUS.restMs[0] + 1;
  body.phase = 2;
  // vine → ring → pollen 차례로 진행
  for (let i = 0; i < 3; i++) {
    assert.ok(skills.choose(turnAt(time, 360, 0)));
    const firstSkill = skills.casting.skill;
    time = play(skills, body, time, 360, 0, events) + LOTUS.restMs[1] + 1;
    if (firstSkill === 'pollen') break;
  }
  assert.equal(fired, 2, '2페이즈 꽃가루는 2연발로 쏜다');
  assert.ok(events.filter(([k]) => k === 'petals').length >= 2, '꽃가루 2연발 직후 회전 꽃잎 고리가 이어진다');

  // 2) 체력이 50% 아래로 내려가면 개화 폭풍이 발동하고, 반사된 화살에 맞으면 즉시 꽃이 열린다
  body.character.hp = 480;
  assert.ok(skills.choose(turnAt(time, 360, 0)));
  assert.equal(skills.casting.skill, 'bloom');
  assert.equal(skills.reflected(time + 500), true, '개화 폭풍 중 화살을 반사해 맞히면 폭풍이 끊긴다');
  assert.equal(skills.casting.skill, 'open');
  assert.equal(skills.closed, false);
});

test('카르가스: 돌진 후속타를 회피하면 3갈래 불똥이 흩어지고, 체력 60% 잿불 폭풍은 바위 2발 반사로 깨뜨린다', () => {
  // 1) 돌진 정밀 패링 뒤 후속타를 패링하지 않고 회피하면 산개 불똥 3발이 솟는다
  const dodge = kargas();
  assert.ok(dodge.skills.choose(turnAt(1000, 420, 0)));
  let t = playTo(dodge.skills, dodge.body, 1000, 420, 0, 'run');
  assert.equal(dodge.skills.parried(t, true), false);
  assert.equal(dodge.skills.casting.step, 'followup-windup');
  const followup = [];
  while (dodge.skills.casting?.step !== 'recover' && t < 8000) {
    dodge.skills.update(turnAt(t += 16, dodge.body.character.x + 300, dodge.body.character.y, followup));
  }
  assert.deepEqual(followup.filter(([k]) => k === 'glint'), [['glint', 'parry']], '돌진 때 안광을 썼어도 후속타의 금빛 안광이 다시 뜬다');
  assert.equal(dodge.skills.rocks.filter(r => r.ember).length, 3, '후속타를 회피하면 3갈래 불똥이 흩어진다');

  // 2) 체력이 60% 문턱을 넘으면 결계 중앙 도약 잿불 폭풍이 발동하고, 3파를 버티거나 바위 2발 반사로 깨뜨릴 수 있다
  const survive = kargas({ phase: 2 }), events = [];
  survive.skills.start(0);
  survive.body.character.hp = 580;
  let sTime = KARGAS.firstSkillMs + 1;
  assert.ok(survive.skills.choose(turnAt(sTime, 300, 0)));
  assert.equal(survive.skills.casting.skill, 'storm');
  sTime = play(survive.skills, survive.body, sTime, 120, 0, events);
  assert.deepEqual(events.filter(([k]) => k === 'fire-ring' || k === 'fire-echo').map(([k]) => k), ['fire-ring', 'fire-echo', 'fire-ring']);
  assert.ok(Math.hypot(survive.body.character.x, survive.body.character.y) < 10, '결계 한가운데에서 전개한다');

  const broken = kargas({ phase: 2 });
  broken.skills.start(0);
  broken.body.character.hp = 580;
  const bTime = KARGAS.firstSkillMs + 1;
  assert.ok(broken.skills.choose(turnAt(bTime, 300, 0)));
  assert.equal(broken.skills.casting.skill, 'storm');
  assert.equal(broken.skills.reflected(bTime + 600), true);
  assert.equal(broken.skills.opened, false, '1발 반사로는 폭풍이 이어진다');
  assert.equal(broken.skills.reflected(bTime + 1200), true);
  assert.equal(broken.skills.opened, true, '2발 반사하면 폭풍이 깨지며 쓰러진다');
  assert.equal(broken.skills.casting.why, 'rock');
});
