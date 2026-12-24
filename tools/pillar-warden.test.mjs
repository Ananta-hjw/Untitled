import test from 'node:test';
import assert from 'node:assert/strict';
import { insideArena } from '../src/combat/bossArena.ts';
import { PillarWardenSkills } from '../src/combat/bosses/PillarWardenSkills.ts';
import {
  PILLAR_WARDEN, aroundPillars, insideRaise, nextWardenSkill, pillarSpots, pushedOut, rammedPillar, ringOut, shelterFor,
} from '../src/combat/pillarWarden.ts';
import { PILLAR_WARDEN_ENCOUNTER } from '../src/scenes/game/encounters/PillarWarden.ts';
import { QUESTS } from '../src/story/quests.ts';
import { WARDEN_ARENA, NORTH_SANCTUM, SANCTUM_CENTER } from '../src/world/northSanctum.ts';

const W = PILLAR_WARDEN, SQUASH = 0.6;
const pillar = (x, y, cracked = false) => ({ x, y, cracked });

test('기둥은 시온의 발밑에 솟고, 2페이즈에는 둘씩, 넷을 넘지 않는다', () => {
  const warden = { x: 1716, y: 690 }, hero = { x: 1500, y: 700 };
  assert.deepEqual(pillarSpots(hero, warden, [], 1, WARDEN_ARENA), [hero]);
  const two = pillarSpots(hero, warden, [], 2, WARDEN_ARENA);
  assert.equal(two.length, 2);
  assert.equal(pillarSpots(hero, warden, [pillar(1200, 600), pillar(1300, 800), pillar(2100, 600)], 2, WARDEN_ARENA).length, 1);
  // 결계 끝에 붙어 서 있어도 결계 안에, 이미 선 기둥 위에 서 있어도 겹치지 않게 솟는다.
  for (const at of [{ x: 1716 - 720, y: 690 }, { x: 1716, y: 1085 }]) for (const p of pillarSpots(at, warden, [], 2, WARDEN_ARENA)) assert.ok(insideArena(WARDEN_ARENA, p.x, p.y, 0.9));
  const [beside] = pillarSpots(hero, warden, [pillar(hero.x + 10, hero.y)], 1, WARDEN_ARENA);
  assert.ok(Math.hypot(beside.x - hero.x - 10, (beside.y - hero.y) / SQUASH) >= W.pillar.rx * 2);
  assert.ok(insideRaise(hero, hero) && !insideRaise(hero, { x: hero.x + W.raise.rx + 5, y: hero.y }), '예고가 뜬 뒤 걸어서 벗어날 수 있다');
});

test('울림: 파수꾼에게서 보아 성한 기둥 뒤에 서면 가려지고, 그 기둥에 금이 간다', () => {
  const warden = { x: 0, y: 0 };
  assert.ok(shelterFor(warden, { x: 300, y: 0 }, [pillar(200, 0)]));
  assert.equal(shelterFor(warden, { x: 100, y: 0 }, [pillar(200, 0)]), undefined, '기둥 앞');
  assert.equal(shelterFor(warden, { x: 300, y: 80 }, [pillar(200, 0)]), undefined, '옆으로 벗어난 자리');
  assert.equal(shelterFor(warden, { x: 200 + W.shelter.length + 10, y: 0 }, [pillar(200, 0)]), undefined, '너무 먼 자리');
  assert.ok(shelterFor(warden, { x: 0, y: 200 }, [pillar(0, 120)]), '아래쪽도 같다');
  const pillars = [pillar(200, 0), pillar(-200, 0, true)];
  const first = ringOut(warden, { x: 300, y: 0 }, pillars);
  assert.equal(first.sheltered, true);
  assert.equal(first.fallen.length, 1, '금 가 있던 기둥은 무너진다');
  assert.deepEqual(pillars, [pillar(200, 0, true)]);
  assert.equal(ringOut(warden, { x: 300, y: 0 }, pillars).sheltered, false, '금 간 기둥은 다시 막아 주지 못한다');
  assert.equal(pillars.length, 0);
});

test('숨을 데가 없으면 울림을 쓰지 않고, 기둥이 가득하면 세우지 않는다', () => {
  const ask = over => nextWardenSkill({ now: 100, readyAt: 0, distance: 150, phase: 1, pillars: [], recent: [], ...over });
  assert.equal(ask({ now: 0, readyAt: 1 }), undefined);
  assert.equal(ask({}), 'raise', '기둥부터 세운다');
  for (const phase of [1, 2]) {
    let pillars = [];
    const recent = [], seen = new Set();
    for (let i = 0; i < 40; i++) {
      const skill = ask({ phase, pillars, recent });
      if (skill === 'quake') assert.ok(pillars.filter(p => !p.cracked).length >= phase, '성한 기둥이 있다');
      if (skill === 'raise') { assert.ok(pillars.length < W.raise.max); for (let n = 0; n < phase && pillars.length < W.raise.max; n++) pillars.push(pillar(n, n)); }
      if (skill === 'quake') pillars = pillars.filter(p => !p.cracked).map((p, n) => pillar(p.x, p.y, n < phase));
      if (skill === 'ram') pillars = pillars.slice(1);
      seen.add(skill); recent.push(skill);
    }
    assert.deepEqual([...seen].sort(), ['fist', 'quake', 'raise', 'ram'], `${phase}페이즈에 네 기술이 다 나온다`);
  }
  assert.equal(ask({ recent: ['raise'], distance: W.fist.range + 1 }), 'ram', '주먹이 닿지 않으면 들이받는다');
});

test('기둥은 사람을 밀어내고, 파수꾼은 기둥을 돌아간다', () => {
  assert.equal(pushedOut({ x: 100, y: 0 }, [pillar(0, 0)]), undefined);
  const out = pushedOut({ x: 10, y: 0 }, [pillar(0, 0)]);
  assert.ok(Math.abs(out.x - W.pillar.rx) < 1e-6);
  assert.deepEqual(pushedOut({ x: 0, y: 0 }, [pillar(0, 0)]), { x: 0, y: W.pillar.ry });
  const at = { x: 0, y: 0 }, goal = { x: 600, y: 0 }, blocked = [pillar(300, 5)];
  for (let i = 0; i < 400 && Math.hypot(goal.x - at.x, goal.y - at.y) > 10; i++) {
    const to = aroundPillars(at, goal, blocked), d = Math.hypot(to.x - at.x, to.y - at.y) || 1;
    at.x += (to.x - at.x) / d * 4; at.y += (to.y - at.y) / d * 4;
    assert.equal(rammedPillar(at, blocked), undefined, `${at.x},${at.y}`);
  }
  assert.ok(Math.hypot(goal.x - at.x, goal.y - at.y) <= 10);
});

// ---------------------------------------------------------------- 기술 객체

const painter = () => new Proxy({}, { get: () => () => {} });
function fakeWarden(over = {}) {
  const character = { x: 0, y: 0, hp: 1000, maxHp: 1000, alive: true, setMotion() {}, flash() {} };
  const body = {
    character, sprite: undefined, stats: { speed: 90, height: 320 }, phase: 1, aim: { x: 1, y: 0 }, facing: { x: 1, y: 0 }, stunned: false, state: 'chase', owesString: false,
    dropAttack() {}, enterSkill() { this.state = 'skill'; }, recover() { this.state = 'recover'; }, chase() { this.state = 'chase'; }, cueSwing() {}, ghost() {}, speedScale: () => 1,
    shift(dx, dy) { character.x += dx; character.y += dy; return true; }, stepToward: () => true, clearStrikeFx() {}, ...over,
  };
  const skills = new PillarWardenSkills(body, painter());
  skills.arena = { x: 0, y: 0, rx: 728, ry: 403 };
  skills.start(0);
  return { body, skills };
}
const turn = (time, x, y, events, over = {}) => {
  const hero = { x, y, alive: true };
  return { time, dt: 0.016, player: hero, opponent: hero, area: {}, struck() {}, signal: (k, hit = false) => events.push([k, hit]), blow: (k, hit) => events.push([k, hit]),
    strike: () => false, glint: (_x, _y, kind) => events.push(['glint', kind]), ...over };
};
/** skill을 쓰게 하고 끝날 때까지 돌린다. hero(time)는 시온의 자리 */
function cast(made, skill, hero, over = {}, stop = () => false) {
  const { body, skills } = made, events = [];
  let time = 50_000 + Math.random();
  skills.used.length = 0;
  const [x, y] = hero(0);
  skills.begin({ skill, step: { raise: 'cast', quake: 'cast', ram: 'windup', fist: 'windup' }[skill], at: time, strike: 0, ran: 0 }, x - body.character.x, y - body.character.y);
  const from = time;
  while (body.state === 'skill' && time < from + 12_000 && !stop(skills)) { const [hx, hy] = hero(time - from); skills.update(turn(time += 16, hx, hy, events, over)); }
  return { events, time, ms: time - from };
}

test('기술 객체: 기둥을 세우면 남고, 두 번째 울림까지 버티려면 성한 기둥이 하나 더 있어야 한다', () => {
  const made = fakeWarden();
  assert.deepEqual(cast(made, 'raise', () => [200, 0]).events, [['glint', 'dodge'], ['raise', true]], '가만히 서 있으면 맞는다');
  assert.deepEqual(made.skills.pillars, [pillar(200, 0)]);
  assert.deepEqual(cast(made, 'quake', () => [300, 0]).events, [['glint', 'dodge'], ['quake', false]]);
  made.body.phase = 2;
  made.skills.pillars.splice(0, 9, pillar(200, 0), pillar(0, 160));
  assert.deepEqual(cast(made, 'quake', () => [300, 0]).events.filter(e => e[0] === 'quake'), [['quake', false], ['quake', true]], '한 기둥 뒤에만 있으면 두 번째에 맞는다');
  made.skills.pillars.splice(0, 9, pillar(200, 0), pillar(0, 160));
  const swap = t => t < W.quake.castMs + W.quake.telegraphMs + 100 ? [300, 0] : [0, 240];
  assert.deepEqual(cast(made, 'quake', swap).events.filter(e => e[0] === 'quake'), [['quake', false], ['quake', false]], '다음 기둥으로 옮기면 산다');
  // 옮겨 갈 시간: 결계 반지름쯤을 걸어서 간다
  assert.ok(W.quake.secondMs >= 900);
});

test('기술 객체: 달려와 기둥을 들이받으면 가슴이 열려 크게 다치고, 코앞의 기둥으로는 열리지 않는다', () => {
  const made = fakeWarden();
  made.skills.pillars.push(pillar(400, 0));
  assert.equal(made.skills.damageTakenScale, W.damageTaken.closed);
  const { events } = cast(made, 'ram', () => [600, 0], {}, s => s.opened);
  assert.deepEqual(events, [['glint', 'charge'], ['shatter', true]]);
  assert.equal(made.skills.damageTakenScale, W.damageTaken.open);
  assert.equal(made.skills.pillars.length, 0, '기둥이 부서진다');
  assert.ok(W.ram.openMs > W.fist.openMs * 2, '기둥을 쓴 값이 크다');
  const near = fakeWarden();
  near.skills.pillars.push(pillar(150, 0));
  assert.deepEqual(cast(near, 'ram', () => [600, 0]).events.at(-1), ['shatter', false]);
  assert.equal(near.skills.opened, false);
});

test('기술 객체: 돌진은 프레임이 달라도 같은 거리를 가고, 한 번만 친다', () => {
  for (const dt of [1 / 60, 1 / 30]) {
    const made = fakeWarden(), hits = [];
    cast(made, 'ram', () => [600, 0], { dt, strike: h => { hits.push(h); return true; } });
    assert.equal(hits.length, 1);
    assert.ok(Math.abs(made.body.character.x - W.ram.distance) < 1, `${made.body.character.x}`);
  }
});

test('기술 객체: 돌주먹은 정밀 패링해야 가슴이 열린다', () => {
  const made = fakeWarden();
  let answer;
  cast(made, 'fist', () => [130, 0], { strike: () => { answer = made.skills.parried(60_000, false); return true; } });
  assert.equal(answer, false);
  const { skills } = made;
  cast(made, 'fist', () => [130, 0], { strike: () => { answer = skills.parried(60_000, true); return true; } }, s => s.opened);
  assert.equal(answer, true);
  assert.ok(skills.opened);
});

// ---------------------------------------------------------------- 싸움

test('싸움: 돌기둥을 살펴본 뒤 다가서면 깨어나고, 체력이 바닥나면 부수지 않고 끝난다', () => {
  const quest = QUESTS.find(q => q.id === 'thousand-years');
  const log = [], hero = { x: SANCTUM_CENTER.x, y: 1300 };
  let quests = { 'thousand-years': { status: 'active', step: 0, count: 0 } }, warned, present = false;
  const c = { x: 1500, y: 600, hp: 900, hpFloor: 0, alive: true };
  const skills = { pillars: [pillar(hero.x, 800)], clear: () => log.push('clear') };
  const enemy = { character: c, skillsOf: () => skills };
  const host = {
    mapId: NORTH_SANCTUM, quests: () => quests, hero: () => hero, heroAlive: () => true, bossWarning: () => !!warned && !present, bossPresent: () => present,
    cutscene: () => false, talking: () => false, warnBoss: (_s, _n, options) => { warned = options; }, callout() {}, shake() {}, dust() {}, walkable: () => true,
    placeHero: at => log.push(['place', at.y]), sanctum: () => ({ wardenAsleep: on => log.push(['asleep', on]), wardenRetires: at => log.push(['retires', at.x]) }),
    vanish: () => log.push('vanish'), endBoss: () => log.push('endBoss'), record: e => log.push(['record', e.encounter]),
  };
  const fight = PILLAR_WARDEN_ENCOUNTER.create(host);
  fight.update();
  hero.y = 800;
  fight.update();
  assert.equal(warned, undefined, '살펴보기 전에는 깨어나지 않는다');
  quests = { 'thousand-years': { status: 'active', step: 1, count: 0 } };
  hero.y = 1300;
  fight.update();
  assert.equal(warned, undefined, '멀리서는 깨어나지 않는다');
  hero.y = 800;
  fight.update();
  assert.ok(warned);
  present = true;
  warned.spawned(enemy);
  assert.equal(c.hpFloor, 1);
  assert.equal(skills.arena, WARDEN_ARENA);
  fight.update();
  fight.afterHero();
  assert.deepEqual(log, [['asleep', false], ['place', 800 + W.pillar.ry]], '기둥이 길을 막는다');
  log.length = 0;
  c.hp = 1;
  fight.update();
  assert.deepEqual(log, ['clear', 'vanish', 'endBoss', ['retires', 1500], ['record', 'pillar-warden']]);
  assert.equal(quest.steps[1].encounter, 'pillar-warden');
});
