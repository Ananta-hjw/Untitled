// 15장 「지붕 위의 떼」 규칙(src/combat/roofSwarm.ts)과 사건(src/scenes/game/encounters/RoofSwarm.ts)
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOF_SWARM, RoofSwarmRun, insideMark } from '../src/combat/roofSwarm.ts';
import { RoofSwarm } from '../src/scenes/game/encounters/RoofSwarm.ts';
import { SWARM_RETRY } from '../src/story/chapterFifteen.ts';
import { SUNLIT_VILLAGE, SWARM_ARENA, SWARM_MARKS } from '../src/world/sunlitVillage.ts';

const total = ROOF_SWARM.waves.reduce((a, b) => a + b, 0);

test('하나, 둘, 셋을 세고 짚은 자리를 누르며, 다음 자리는 시온에게서 떨어진 다른 자리다', () => {
  const run = new RoofSwarmRun(0, SWARM_MARKS), log = [], marks = [];
  for (let now = 0; now < 30000; now += 16) for (const e of run.step(now, SWARM_ARENA)) {
    log.push(e.kind === 'count' ? `count${e.left}` : e.kind);
    if (e.kind === 'mark') marks.push(e.at);
  }
  assert.deepEqual(log.slice(0, 8), ['drop', 'mark', 'count3', 'count2', 'count1', 'press', 'release', 'mark']);
  for (let i = 1; i < marks.length; i++) assert.notEqual(marks[i], marks[i - 1]);
  for (const m of marks) assert.ok(Math.hypot(m.x - SWARM_ARENA.x, m.y - SWARM_ARENA.y) >= ROOF_SWARM.away);
});

test('모두 쓰러뜨리면 다음 물결이 오고, 끝낸 물결부터 이어 시작할 수 있다', () => {
  for (const from of [0, 2]) {
    const run = new RoofSwarmRun(0, SWARM_MARKS, from), waves = [];
    let done = false, now = 0;
    while (!done && now < 60000) {
      now += 16;
      for (const e of run.step(now, SWARM_ARENA)) {
        if (e.kind === 'drop') for (let i = 0; i < e.count; i++) run.felled();
        if (e.kind === 'wave') waves.push(e.wave);
        if (e.kind === 'done') done = true;
      }
    }
    assert.ok(done);
    assert.deepEqual(waves, from ? [] : [1, 2]);
    assert.equal(run.down, total);
  }
});

/** 사건이 빌리는 장면의 가짜: 적은 자리를 정해 주고, 칼은 접촉 규칙으로만 닿는다 */
function village() {
  const f = { now: 0, hp: 100, hero: { x: SWARM_ARENA.x, y: SWARM_ARENA.y }, foes: [], log: [], bar: undefined, pose: undefined };
  const quests = { 'dark-beacon': { status: 'active', count: 0, step: 2 } };
  const host = new Proxy({
    mapId: SUNLIT_VILLAGE, now: () => f.now, quests: () => quests, hero: () => f.hero, heroAlive: () => true, heroHealth: () => ({ hp: f.hp, maxHp: 100 }),
    talking: () => false, cutscene: () => false, traveling: () => false, fightGuide: () => false,
    spawnStory: (_kind, x, y, level) => {
      const enemy = { character: { x, y, hp: 60, alive: true }, level, pinned: 0, rule: undefined, setContactRule(r) { this.rule = r; }, wake() {}, interrupt(now, ms) { this.pinned = now + ms; } };
      f.foes.push(enemy);
      return enemy;
    },
    fighting: enemy => f.foes.includes(enemy) && enemy.character.hp > 0,
    vanish: enemy => { f.foes = f.foes.filter(e => e !== enemy); },
    holdoutBar: (...args) => { f.bar = args; }, poseNpc: (_id, pose) => { f.pose = pose; }, callout: text => f.log.push(text),
    healHero: () => { f.hp = 100; }, placeHero: at => { f.hero = { ...at }; }, speak: (_lines, done) => done(), record: event => f.log.push(event.encounter),
    setHeroFloor: hp => { f.floor = hp; }, rescue: () => undefined, shutter: () => undefined,
  }, { get: (t, k) => k in t ? t[k] : () => undefined });
  f.fight = new RoofSwarm(host);
  f.run = (ms, each) => { for (const until = f.now + ms; f.now < until;) { f.now += 16; f.fight.update(f.now, 0.016); if (each?.()) return true; } return false; };
  /** 칼로 한 번 친다: 막히면 false */
  f.cut = (enemy, piercing = false) => { const r = enemy.rule(f.hero, piercing, 1); if (r?.blocked) return false; enemy.character.hp -= 40; return true; };
  return f;
}

test('묶이지 않은 놈은 칼이 닿으면 지붕으로 튀어 올라 남은 체력으로 다시 내려오고, 꿰뚫는 칼은 놓치지 않는다', () => {
  const f = village();
  assert.ok(f.run(6000, () => f.foes.length === ROOF_SWARM.waves[0]));
  const [a, b] = f.foes;
  b.character.hp = 33;
  assert.equal(f.cut(b), false);
  assert.ok(f.cut(a, true));
  f.run(32);
  assert.ok(!f.foes.includes(b), '지붕으로 갔다');
  assert.ok(f.run(6000, () => f.foes.length === ROOF_SWARM.waves[0]));
  assert.ok(f.foes.some(e => e.character.hp === 33), '남은 체력 그대로다');
});

test('짚은 자리로 데려온 놈만 눌리고, 눌린 동안에는 칼이 들며, 다 쓰러뜨리면 기록한다', () => {
  const f = village();
  let presses = 0;
  const finished = f.run(240000, () => {
    const mark = f.fight.run?.mark;
    if (mark) for (const e of f.foes) if (f.now > e.pinned) Object.assign(e.character, { x: mark.x + 20, y: mark.y });
    for (const e of f.foes) if (f.now < e.pinned) { if (!e.hit) { e.hit = true; presses++; assert.ok(f.cut(e)); assert.ok(f.cut(e)); } }
    return f.log.includes('roof-swarm');
  });
  assert.ok(finished);
  assert.equal(presses, total);
  assert.equal(f.floor, 0);
  assert.equal(f.pose, 'gravity-ready-left');
});

test('짚은 자리 밖의 놈은 눌리지 않고, 무릎이 꺾이면 잃는 것 없이 그 물결부터 다시 한다', () => {
  assert.ok(insideMark(SWARM_MARKS[0], SWARM_MARKS[0].x + 100, SWARM_MARKS[0].y) && !insideMark(SWARM_MARKS[0], SWARM_MARKS[0].x + 200, SWARM_MARKS[0].y));
  const f = village();
  f.run(9000, () => { for (const e of f.foes) Object.assign(e.character, { x: 0, y: 0 }); });
  assert.ok(f.foes.every(e => !e.pinned));
  for (const e of f.foes) e.character.hp = 0;
  assert.ok(f.run(5000, () => f.foes.filter(e => e.character.hp > 0).length === ROOF_SWARM.waves[1]), '둘째 물결');
  f.hp = 1;
  f.run(16);
  assert.deepEqual([f.hero, f.hp, f.fight.busy()], [{ x: SWARM_RETRY.x, y: SWARM_RETRY.y }, 100, false]);
  f.hero = { x: SWARM_ARENA.x, y: SWARM_ARENA.y };
  f.foes = [];
  assert.ok(f.run(6000, () => f.foes.length === ROOF_SWARM.waves[1]), '둘째 물결부터다');
});
