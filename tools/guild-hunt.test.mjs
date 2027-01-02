import assert from 'node:assert/strict';
import test from 'node:test';
import { GuildHuntRun, HUNT, STAR, countStars, goalText } from '../src/combat/guildHunt.ts';
import { GUILD_HUNTS, GUILD_HUNT_ID, GUILD_SAVE_KEY, defaultGuildSave, huntMap, serializeGuild } from '../src/story/guild.ts';
import { GUILD_HUNT_ENCOUNTER } from '../src/scenes/game/encounters/GuildHunt.ts';
import { GUILD_CENTER, GUILD_HUNT_CENTER } from '../src/world/guildTown.ts';
import { MAPS, walkable } from '../src/world/maps.ts';

const HERO = { x: -220, y: 0 }, FAR = { x: 400, y: 0 };
const sight = (foes = [], more = {}) => ({ hero: HERO, hp: 100, foes, ...more });
/** 시작 숨 고르기를 넘긴 한 판 */
function started(goal, waves = 2) {
  const run = new GuildHuntRun(goal, waves);
  run.step(HUNT.startMs, sight());
  return run;
}
const waves = events => events.filter(e => e.kind === 'wave').map(e => e.wave);

test('쓸어내기: 무리가 쓰러지면 다음 무리가 오고, 마지막 무리까지 쓰러뜨리면 이긴다', () => {
  const run = started({ kind: 'rush', parMs: 10000 });
  assert.deepEqual(waves(run.step(16, sight())), [0]);
  assert.deepEqual(run.step(3000, sight([FAR])), []);
  assert.deepEqual(waves(run.step(HUNT.breathMs, sight())), [1]);
  run.step(1000, sight([FAR]));
  assert.deepEqual(run.step(HUNT.breathMs, sight()).map(e => e.kind), ['over']);
  assert.equal(run.result.won, true);
  assert.equal(run.result.stars, STAR.win | STAR.clean | STAR.feat);
  assert.equal(countStars(run.result.stars), 3);
  assert.deepEqual(run.step(16, sight()), [], '끝난 판은 더 움직이지 않는다');
});

test('시간을 넘기면 조건의 별을, 한 번이라도 체력이 줄면 다치지 않기의 별을 잃는다', () => {
  const run = started({ kind: 'rush', parMs: 2000 }, 1);
  run.step(16, sight());
  run.step(2500, sight([FAR], { hp: 80 }));
  run.step(HUNT.breathMs, sight([], { hp: 100 }));
  assert.equal(run.result.stars, STAR.win);
});

test('체력이 1까지 떨어지면 지고 별은 없다', () => {
  const run = started({ kind: 'rush', parMs: 2000 });
  assert.deepEqual(run.step(16, sight([FAR], { hp: 1 })).map(e => e.kind), ['over']);
  assert.deepEqual([run.result.won, run.result.stars, run.result.why], [false, 0, 'down']);
});

test('지키기: 시온이 먼 사이 수레에 붙은 짐승만 물어뜯고, 다 물리면 진다', () => {
  const goal = { kind: 'guard', maxBites: 1 }, run = started(goal);
  run.step(16, sight());
  const atCart = [{ x: 120, y: 0 }];
  run.step(HUNT.cart.biteMs - 1, sight(atCart));
  run.step(16, sight([FAR]));
  assert.equal(run.cart, HUNT.cart.health, '떼어 내면 처음부터 다시 물어뜯는다');
  run.step(HUNT.cart.biteMs * 3, sight(atCart, { hero: { x: 100, y: 0 } }));
  assert.equal(run.cart, HUNT.cart.health, '시온이 곁에 있으면 시온을 노린다');
  for (let i = 1; i < HUNT.cart.health; i++) assert.deepEqual(run.step(HUNT.cart.biteMs, sight(atCart)), [{ kind: 'bitten', left: HUNT.cart.health - i }]);
  assert.deepEqual(run.step(HUNT.cart.biteMs, sight(atCart)).map(e => e.kind), ['bitten', 'over']);
  assert.equal(run.result.why, 'cart');
});

test('덫으로 몰기: 걸린 늑대를 놓치면 조건의 별을 잃는다', () => {
  const goal = { kind: 'lure', snares: [] };
  for (const escapes of [0, 1]) {
    const run = started(goal, 1);
    run.step(16, sight());
    if (escapes) run.escaped();
    run.step(HUNT.breathMs, sight());
    assert.equal(!!(run.result.stars & STAR.feat), !escapes);
  }
});

test('자리 버티기: 문양 안에 서 있는 동안만 차오르고, 적은 정해진 수까지만 모여든다', () => {
  const run = started({ kind: 'hold', needMs: 10000, maxOutMs: 1000 }, 3);
  const on = { hero: { x: 0, y: 0 } };
  assert.deepEqual(waves(run.step(16, sight())), [0]);
  run.step(5000, sight([FAR]));
  assert.equal(run.progress, 0, '밖에서는 차오르지 않는다');
  assert.deepEqual(waves(run.step(4000, sight([FAR], on))), [1]);
  assert.equal(run.progress, 0.4);
  const crowd = Array(HUNT.maxFoes.hold).fill(FAR);
  assert.deepEqual(waves(run.step(HUNT.callMs.hold, sight(crowd))), []);
  assert.deepEqual(waves(run.step(16, sight([FAR], on))), [2]);
  run.step(10000, sight([FAR], on));
  assert.equal(run.result.won, true);
  assert.equal(run.result.stars & STAR.feat, 0, '오래 비웠다');
});

test('우두머리 사냥: 우두머리가 쓰러지면 졸개가 남아 있어도 이긴다', () => {
  const run = started({ kind: 'alpha', parries: 2 }, 3);
  assert.deepEqual(waves(run.step(16, sight())), [0]);
  run.step(16, sight([FAR], { leader: 0.5 }));
  assert.equal(run.progress, 0.5);
  run.parried(); run.parried();
  run.step(16, sight([FAR], { leader: 0 }));
  assert.equal(run.result.stars, STAR.win | STAR.clean | STAR.feat);
});

test('일곱 토벌은 저마다 다른 것을 묻고, 적과 덫은 모두 걸을 수 있는 자리에 나온다', () => {
  assert.equal(new Set(GUILD_HUNTS.map(h => h.goal.kind)).size, GUILD_HUNTS.length);
  for (const hunt of GUILD_HUNTS) {
    const { name, how, feat } = goalText(hunt.goal);
    assert.ok(name && how && feat);
    const map = MAPS[huntMap(hunt)], center = hunt.yard ? GUILD_CENTER : GUILD_HUNT_CENTER;
    const at = [...hunt.waves.flat().map(s => ({ x: s.dx, y: s.dy })), ...(hunt.goal.kind === 'lure' ? hunt.goal.snares : [])];
    for (const p of at) assert.ok(walkable(map, center.x + p.x, center.y + p.y), `${hunt.id} ${p.x},${p.y}`);
    assert.equal(hunt.waves.flat().filter(s => s.leader).length, hunt.goal.kind === 'alpha' ? 1 : 0);
  }
});

test('덫으로 몰기의 불티 늑대는 덫에 걸렸거나 꿰뚫는 칼에만 맞고, 나머지 적은 보통처럼 맞는다', () => {
  const hunt = GUILD_HUNTS.find(h => h.goal.kind === 'lure');
  const rules = new Map(), snared = new Set(), foes = [];
  const host = {
    mapId: GUILD_HUNT_ID, hero: () => ({ x: GUILD_HUNT_CENTER.x - 220, y: GUILD_HUNT_CENTER.y }), heroHealth: () => ({ hp: 100, maxHp: 100 }),
    heroLevel: () => 36, talking: () => false, traveling: () => false, now: () => 0,
    readSave: key => key === GUILD_SAVE_KEY ? serializeGuild({ ...defaultGuildSave(), activeHunt: hunt.id }) : null,
    spawnStory: (kind, x, y, level) => {
      const foe = { kind, level, state: 'chase', character: { x, y, hp: 10, maxHp: 10 }, wake() {}, setContactRule: rule => rules.set(foe, rule) };
      foes.push(foe);
      return foe;
    },
    fighting: () => true, snared: foe => snared.has(foe),
    stage: () => undefined,
    setHeroFloor() {}, callout() {}, dust() {}, holdoutBar() {}, hideBossBar() {}, vanish() {},
  };
  const encounter = GUILD_HUNT_ENCOUNTER.create(host);
  encounter.built();
  encounter.update(0, HUNT.startMs / 1000);
  encounter.update(16, 0.016);
  const wolf = foes.find(f => f.kind === 'ember-wolf');
  assert.ok(wolf.level >= 35, '시온의 레벨을 따라 오른다');
  assert.equal(rules.get(wolf)({ x: 0, y: 0 }, false).blocked, true);
  assert.equal(rules.get(wolf)({ x: 0, y: 0 }, true), undefined);
  snared.add(wolf);
  assert.equal(rules.get(wolf)({ x: 0, y: 0 }, false), undefined);
  assert.equal(foes.filter(f => f.kind !== 'ember-wolf').every(f => !rules.has(f)), true);
  assert.equal(encounter.snares().spots.length, hunt.goal.snares.length);
  encounter.update(32, 0.016);
  snared.clear();
  encounter.update(48, 0.016);
  // 멀리 있는 적도 시온 쪽을 보고 쫓아온다.
  assert.equal(encounter.quarry(wolf).alive, true);
});
