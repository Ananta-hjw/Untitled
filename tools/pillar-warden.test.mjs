import test from 'node:test';
import assert from 'node:assert/strict';
import { insideArena } from '../src/combat/bossArena.ts';
import { PillarWardenSkills } from '../src/combat/bosses/PillarWardenSkills.ts';
import {
  PILLAR_WARDEN, WATCH_MS, aroundPillars, beamAt, beamLights, insideRaise, nextWardenSkill, openBeam, pillarSpots, pushedOut, rammedPillar, ringOut,
  shardDirections, shelterFor, standBeat, standFall, standFloor, standQuakeMs, standSpots, tetherHit, tetherLines,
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
      if (skill === 'quake' || skill === 'watch') assert.ok(pillars.filter(p => !p.cracked).length >= phase, '성한 기둥이 있다');
      if (skill === 'raise') { assert.ok(pillars.length < W.raise.max); for (let n = 0; n < phase && pillars.length < W.raise.max; n++) pillars.push(pillar(n, n)); }
      if (skill === 'quake') pillars = pillars.filter(p => !p.cracked).map((p, n) => pillar(p.x, p.y, n < phase));
      if (skill === 'watch') pillars = pillars.filter(p => p.cracked);
      if (skill === 'shatter') {
        assert.ok(pillars.some(p => p.cracked), '금 간 기둥이 있다');
        pillars.splice(pillars.findIndex(p => p.cracked), 1);
      }
      if (skill === 'tether') assert.ok(pillars.length >= 2, '기둥이 둘 이상 있어야 공명선을 잇는다');
      if (skill === 'ram') pillars = pillars.slice(1);
      seen.add(skill); recent.push(skill);
    }
    assert.deepEqual([...seen].sort(), ['fist', 'quake', 'raise', 'ram', ...(phase === 2 ? ['shatter', 'tether', 'watch'] : [])], `${phase}페이즈의 기술이 다 나온다`);
  }
  // 살피는 빛은 2페이즈의 얼굴이다: 어떤 상태로 들어서든 두 바퀴 안에 나온다
  for (const start of [0, 1, 2, 3, 4]) for (const distance of [150, 500]) {
    let pillars = Array.from({ length: start }, (_, n) => pillar(n, n));
    const recent = [];
    for (let i = 0; i < 16; i++) {
      const skill = ask({ phase: 2, pillars, recent, distance });
      recent.push(skill);
      if (skill === 'raise') for (let n = 0; n < 2 && pillars.length < W.raise.max; n++) pillars.push(pillar(n, n));
      if (skill === 'quake') for (let n = 0; n < 2; n++) { const cover = pillars.find(p => !p.cracked); pillars = pillars.filter(p => !p.cracked); if (cover) cover.cracked = true; }
      if (skill === 'shatter') pillars.splice(pillars.findIndex(p => p.cracked), 1);
      if (skill === 'ram') pillars.shift();
      if (skill === 'watch') pillars.splice(0, 2);
    }
    assert.ok(recent.includes('watch'), `기둥 ${start}개, 거리 ${distance}: ${recent.join(' ')}`);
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

test('살피는 빛: 시온의 반대쪽에서 시작해 한 바퀴, 거꾸로 한 바퀴를 돌며 한 바퀴에 한 번씩만 지나간다', () => {
  const warden = { x: 0, y: 0 };
  for (const hero of [{ x: 400, y: 0 }, { x: -300, y: 120 }, { x: 20, y: 260 }]) {
    const beam = openBeam(warden, hero), passes = [];
    let on = false;
    for (let t = 0; t <= WATCH_MS; t += 10) {
      const { angle, lit } = beamAt(beam, t), now = lit && beamLights(warden, angle, hero);
      if (now && !on) passes.push(t);
      on = now;
    }
    assert.equal(passes.length, 2);
    assert.ok(passes[0] > W.watch.turnMs[0] * 0.4, '첫 빛이 닿기까지 숨을 틈이 있다');
    assert.ok(passes[1] - passes[0] > 1800, '다음 기둥까지 옮겨 갈 틈이 있다');
  }
  assert.ok(beamLights(warden, Math.PI, { x: W.watch.foot - 5, y: 0 }), '발치는 어느 쪽이든 비춘다');
  // 발치 바로 밖을 걸어서 함께 돌 수는 없다 (걷기는 바닥에 편 거리로 1초에 350)
  assert.ok(Math.PI * 2 * W.watch.foot / (W.watch.turnMs[0] / 1000) > 340);
});

test('마지막 버티기: 기둥 여섯이 결계 안에 고르게 서고, 돌진과 울림이 번갈아 와 마지막 하나는 울림을 막는다', () => {
  for (const warden of [SANCTUM_CENTER, { x: 1716 + 400, y: 690 }, { x: 1716, y: 690 - 220 }]) {
    const spots = standSpots(WARDEN_ARENA, warden);
    assert.equal(spots.length, 6);
    for (const p of spots) assert.ok(insideArena(WARDEN_ARENA, p.x, p.y, 0.7));
    assert.equal(rammedPillar(warden, spots), undefined, '파수꾼의 몸에서는 솟지 않는다');
  }
  assert.deepEqual([6, 5, 4, 3, 2, 1, 0].map(standBeat), ['ram', 'quake', 'ram', 'quake', 'ram', 'quake', undefined]);
  assert.ok(standQuakeMs(1) > standQuakeMs(5), '기둥이 줄수록 숨을 틈을 더 준다');
  // 마지막 기둥이 결계 맞은편에 남아도 앞 차례의 틈까지 합치면 걷고 한 번 굴러 숨을 수 있다.
  const across = 2 * WARDEN_ARENA.rx * W.stand.ring + 90, ms = W.stand.ramRecoverMs + W.stand.restMs + W.stand.quakeCastMs + standQuakeMs(1);
  assert.ok(ms / 1000 * 300 + 160 > across, `${ms}ms, ${across}px`);
  assert.deepEqual([standFloor(1000), standFloor(1000, 3), standFloor(1000, 0)], [200, 100, 1]);
  const pillars = [pillar(0, 0), pillar(500, 0)], hero = { x: 60, y: 0 };
  assert.equal(standFall(hero, pillars).x, 500, '들이받지도 숨지도 않았으면 먼 것부터 무너진다');
  assert.equal(standFall(hero, pillars, pillars[0]).x, 0);
  assert.equal(standFall(hero, pillars), undefined);
  const ask = over => nextWardenSkill({ now: 100, readyAt: 0, distance: 150, phase: 2, pillars, recent: [], ...over });
  assert.equal(ask({ standDue: true, readyAt: 9000 }), 'stand', '쉬는 중에도 바로 시작한다');
  assert.equal(ask({ standing: true, readyAt: 9000 }), undefined);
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
  skills.begin({ skill, step: { raise: 'cast', quake: 'cast', ram: 'windup', fist: 'windup', watch: 'cast', stand: 'cast', shatter: 'walk', tether: 'cast' }[skill], at: time, strike: 0, ran: 0 }, x - body.character.x, y - body.character.y);
  const from = time;
  while (body.state === 'skill' && time < from + 14_000 && !stop(skills)) { const [hx, hy] = hero(time - from); skills.update(turn(time += 16, hx, hy, events, over)); }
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

test('기술 객체: 2페이즈 돌주먹은 3연타(금→금→빨강)로 이어지고, 마지막 파쇄 내려찍기를 차지 패링하면 오래 열린다', () => {
  const made = fakeWarden({ phase: 2 }), glints = [], leads = [];
  let strikeCount = 0;
  cast(made, 'fist', () => [130, 0], {
    glint: (_x, _y, kind, lead) => { glints.push(kind); leads.push(lead); },
    strike: () => {
      strikeCount++;
      if (strikeCount < 3) assert.equal(made.skills.parried(60_000, true), false, '1·2타 정밀 패링에서는 연타가 이어진다');
      else assert.equal(made.skills.unbound(60_000), true, '3타 차지 패링으로 가슴이 열린다');
      return true;
    },
  }, s => s.opened);
  assert.deepEqual(glints, ['parry', 'parry', 'charge']);
  assert.ok(leads[2] >= 700, `3타 진홍 안광은 차지 패링 충전+반응 여유를 확보해야 한다(lead=${leads[2]})`);
  assert.equal(made.skills.opened, true);
  assert.equal(made.skills.casting.openMs, W.fist.comboOpenMs);
  assert.equal(made.skills.casting.openWhy, 'fist-charge');
});

test('기술 객체: 2페이즈 금 간 기둥 후려치기는 돌파편 셋을 날리고, 핵심 파편을 되돌려 맞히면 즉시 가슴이 열린다', () => {
  const made = fakeWarden({ phase: 2 });
  made.skills.pillars.push(pillar(120, 0, true));
  const { time } = cast(made, 'shatter', () => [420, 0]);
  assert.equal(made.skills.pillars.length, 0, '금 간 기둥이 부서진다');
  assert.equal(made.skills.shards.length, 3, '돌파편 3발이 날아간다');
  assert.equal(made.skills.shards.filter(s => s.core).length, 1, '가운데 1발이 핵심 파편이다');
  assert.deepEqual(shardDirections({ x: 0, y: 0 }, { x: 300, y: 0 }).map(d => d.core), [false, true, false]);
  // 어느 파편이든 파수꾼에게 되날아가지만, 가슴을 여는 것은 핵심 파편뿐이다
  const parry = core => {
    let back = 'none', at = time;
    while (back === 'none' && made.skills.shards.length && at < time + 3000) {
      made.skills.linger(turn(at += 16, 420, 0, [], { strike: hit => {
        if (back !== 'none' || (hit.damageScale === W.shatter.coreDamageScale) !== core) return false;
        back = made.skills.shotParried(at);
        return true;
      } }));
    }
    return { back, at };
  };
  const side = parry(false);
  assert.equal(side.back, made.body.character);
  assert.equal(made.skills.reflected(side.at + 200), false, '옆 파편으로는 열리지 않는다');
  const core = parry(true);
  assert.deepEqual([core.back.x, core.back.y], [made.body.character.x, made.body.character.y]);
  assert.equal(made.skills.reflected(core.at + 400), true);
  assert.equal(made.skills.opened, true);
  assert.equal(made.skills.casting.openMs, W.shatter.openMs);
  assert.equal(made.skills.casting.openWhy, 'shard');
});

test('기술 객체: 2페이즈 기둥 공명선은 기둥 사이를 이어 폭발하고, 선 밖에서는 맞지 않는다', () => {
  const lines = tetherLines([pillar(-200, 0), pillar(200, 0)]);
  assert.equal(lines.length, 1);
  assert.ok(tetherHit(lines, { x: 0, y: 0 }));
  assert.equal(tetherHit(lines, { x: 0, y: 120 }), undefined);
  const hit = fakeWarden({ phase: 2 });
  hit.skills.pillars.push(pillar(-200, 0), pillar(200, 0));
  assert.deepEqual(cast(hit, 'tether', () => [0, 0]).events, [['glint', 'dodge'], ['pillar-tether', true]]);
  const safe = fakeWarden({ phase: 2 });
  safe.skills.pillars.push(pillar(-200, 0), pillar(200, 0));
  assert.deepEqual(cast(safe, 'tether', () => [0, 140]).events, [['glint', 'dodge'], ['pillar-tether', false]]);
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

/** 결계 안의 한 바퀴 동안 시온을 at에 세워 두고 살피는 빛을 쓴다 */
function watchLight(pillars, at, over) {
  const made = fakeWarden({ phase: 2 });
  made.skills.pillars.push(...pillars);
  const { events } = cast(made, 'watch', at, over, s => s.opened);
  return { ...made, events: events.filter(([k]) => k !== 'glint') };
}

test('기술 객체: 살피는 빛은 숨겨 준 기둥을 무너뜨리고, 한 번도 비춰지지 않으면 가슴이 열린다', () => {
  const bare = watchLight([], () => [400, 0]);
  assert.deepEqual(bare.events, [['watch-light', true], ['watch-light', true]], '빈 땅에서는 두 번 다 맞는다');
  assert.equal(bare.skills.opened, false);
  const one = watchLight([pillar(300, 0)], () => [400, 0]);
  assert.deepEqual([one.events, one.skills.pillars.length], [[['watch-light', true]], 0], '기둥 하나로는 한 번만 막는다');
  const safe = watchLight([pillar(300, 0), pillar(0, 200), pillar(-300, 0)], t => t < W.watch.castMs + W.watch.turnMs[0] ? [400, 0] : [0, 280]);
  assert.deepEqual([safe.events, safe.skills.opened, safe.skills.pillars], [[['dimmed', false]], true, [pillar(-300, 0)]], '옮겨 숨으면 숨지 않은 기둥은 남고 가슴이 열린다');
  assert.equal(watchLight([pillar(300, 0, true)], () => [400, 0]).events.length, 2, '금 간 기둥은 빛을 막지 못한다');
});

test('기술 객체: 구르는 동안 지나간 빛은 맞은 것으로 치지 않고, 발치에 붙어 있으면 계속 맞는다', () => {
  const made = fakeWarden({ phase: 2 }), hero = { x: 400, y: 0, alive: true, invulnerableUntil: Infinity }, events = [];
  cast(made, 'watch', () => [400, 0], { player: hero, signal: k => events.push(k), blow: k => events.push(k) }, s => s.opened);
  assert.deepEqual([events, made.skills.opened], [['dimmed'], true]);
  assert.ok(watchLight([], () => [100, 0]).events.length > 4);
});

/** 버티기를 시작해 끝까지 돌린다. place(skills, hero)가 매 프레임 시온을 옮긴다 */
function lastStand(place, onRun) {
  const made = fakeWarden({ phase: 2 }), { body, skills } = made, hero = { x: 300, y: 20, alive: true }, events = [], beats = [];
  body.character.hp = 200;
  let time = 1000, cast;
  for (; !skills.outlasted && time < 90_000; time += 16) {
    const now = turn(time, hero.x, hero.y, events, { player: hero, opponent: hero });
    if (skills.casting) skills.update(now); else skills.choose(now);
    if (skills.casting !== cast) { cast = skills.casting; if (cast) beats.push(cast.skill); }
    place(skills, hero, body.character);
    onRun?.(skills, time);
  }
  return { ...made, events: events.filter(([k]) => k !== 'glint'), beats, ms: time - 1000 };
}

test('기술 객체: 버티기는 여섯 차례 만에 반드시 끝나고, 돌진은 가슴을 열지 않으며, 마지막 기둥 뒤에 서면 맞지 않는다', () => {
  const idle = lastStand(() => {});
  assert.deepEqual(idle.beats, ['stand', 'ram', 'quake', 'ram', 'quake', 'ram', 'quake']);
  assert.equal(idle.events.filter(([k]) => k === 'crumble').length, 6);
  assert.ok(!idle.events.some(([k]) => k === 'shatter'));
  assert.ok(idle.ms < 26_000, `${idle.ms}`);
  // 울림이 오면 파수꾼에게서 가장 가까운 기둥 뒤로 간다.
  const hidden = lastStand((skills, hero, warden) => {
    if (skills.casting?.skill !== 'quake' || !skills.pillars.length) return;
    const p = skills.pillars[0], dx = p.x - warden.x, dy = (p.y - warden.y) / SQUASH, d = Math.hypot(dx, dy) || 1;
    hero.x = p.x + dx / d * 90; hero.y = p.y + dy / d * 90 * SQUASH;
  });
  assert.ok(hidden.events.filter(([k]) => k === 'quake').every(([, hit]) => !hit));
  assert.ok(hidden.skills.outlasted);
});

test('기술 객체: 버티는 동안 차지 패링으로 돌진을 세우면 그 자리에 멈추고 기둥 하나 몫이 지나간다', () => {
  let stops = 0;
  const { events } = lastStand(() => {}, (skills, time) => { if (skills.casting?.step === 'run' && skills.unbound(time)) stops++; });
  assert.equal(stops, 3);
  assert.equal(events.filter(([k]) => k === 'crumble').length, 6);
  const usual = fakeWarden();
  usual.skills.pillars.push(pillar(700, 0));
  let answer;
  cast(usual, 'ram', () => [600, 0], {}, s => { if (s.casting?.step === 'run') answer ??= s.unbound(0); return false; });
  assert.equal(answer, false, '평소의 돌진은 예전처럼 끊긴다');
});

// ---------------------------------------------------------------- 싸움

test('싸움: 돌기둥을 살펴본 뒤 다가서면 깨어나고, 마지막 버티기를 견디면 부수지 않고 끝난다', () => {
  const quest = QUESTS.find(q => q.id === 'thousand-years');
  const log = [], hero = { x: SANCTUM_CENTER.x, y: 1300 };
  let quests = { 'thousand-years': { status: 'active', step: 0, count: 0 } }, warned, present = false;
  const c = { x: 1500, y: 600, hp: 900, maxHp: 1000, hpFloor: 0, alive: true };
  const skills = { pillars: [pillar(hero.x, 800)], standing: false, outlasted: false, clear: () => log.push('clear') };
  const enemy = { character: c, skillsOf: () => skills };
  const host = {
    mapId: NORTH_SANCTUM, quests: () => quests, hero: () => hero, heroAlive: () => true, bossWarning: () => !!warned && !present, bossPresent: () => present,
    cutscene: () => false, talking: () => false, warnBoss: (_s, _n, options) => { warned = options; }, callout() {}, shake() {}, dust() {}, walkable: () => true,
    nudgeHero: at => log.push(['place', at.y]), stage: key => key === 'sanctum' ? ({ wardenAsleep: on => log.push(['asleep', on]), wardenRetires: at => log.push(['retires', at.x]) }) : undefined,
    vanish: () => log.push('vanish'), endBoss: () => log.push('endBoss'), record: e => log.push(['record', e.encounter]), fightOver: won => log.push(['over', won]),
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
  assert.equal(c.hpFloor, 200, '버티기 전에는 칼로 5분의 1 아래로 깎이지 않는다');
  assert.equal(skills.arena, WARDEN_ARENA);
  fight.update();
  fight.afterHero();
  assert.deepEqual(log, [['asleep', false], ['place', 800 + W.pillar.ry]], '기둥이 길을 막는다');
  log.length = 0;
  c.hp = 200;
  fight.update();
  assert.deepEqual(log, [], '체력이 줄었다고 끝나지 않는다');
  skills.standing = true;
  skills.pillars = [pillar(0, 0), pillar(1, 1), pillar(2, 2)];
  fight.update();
  assert.deepEqual([c.hp, c.hpFloor], [100, 100], '체력은 남은 기둥만큼이다');
  skills.pillars = [];
  skills.outlasted = true;
  fight.update();
  assert.deepEqual(log, ['clear', 'vanish', 'endBoss', ['retires', 1500], ['over', true], ['record', 'pillar-warden']]);
  assert.equal(quest.steps[1].encounter, 'pillar-warden');
});

test('기술 객체: 2페이즈 기둥 세우기는 연쇄 추적 기둥 뒤 여유 기둥이 있으면 파편 후려치기로 연계한다', () => {
  const made = fakeWarden({ phase: 2 }), events = [];
  let ghosts = 0;
  made.body.ghost = () => { ghosts++; };
  // 멀리 떨어진 상태에서는 잔상을 남기며 빠르게 접근한다
  made.skills.approach(turn(100, 500, 0, events));
  assert.ok(ghosts > 0, '원거리 접근 시 돌보폭 잔상이 남는다');

  // 기둥 1개가 이미 서 있는 상태에서 2페이즈 raise를 쓰면 연쇄 2기둥 솟구침 뒤 자동으로 shatter(3파편)로 연계한다
  made.skills.pillars.push(pillar(-220, 0));
  const res = cast(made, 'raise', t => (t < 1500 ? [180, 0] : [360, 40]));
  assert.equal(res.events.filter(([k]) => k === 'raise').length, 2, '2페이즈 기둥은 2연타로 시온 발밑을 쫓아 솟는다');
  assert.equal(made.skills.shards.length, 3, '여유 기둥이 있으면 곧장 돌파편 3발로 연계한다');
  assert.equal(made.skills.shards.filter(s => s.core).length, 1, '가운데 1발은 반사 가능한 핵심 파편이다');
});
