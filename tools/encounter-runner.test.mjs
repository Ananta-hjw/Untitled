import assert from 'node:assert/strict';
import test from 'node:test';
import { EncounterRunner } from '../src/scenes/game/encounters/EncounterRunner.ts';
import { RAID_WAVES_ENCOUNTER, RaidWaves } from '../src/scenes/game/encounters/RaidWaves.ts';
import { MAP_ENCOUNTERS } from '../src/scenes/game/encounters/registry.ts';
import { QUESTS, continueMainQuest } from '../src/story/quests.ts';
import { RAID_WAVES, raidSpawnsAnyStep } from '../src/story/chapterOne.ts';

/** 부른 순서를 log에 남기는 가짜 사건 정의 */
function fakeEncounter(id, log, { active, owned } = {}) {
  return {
    id,
    active,
    preloadSpawns: () => [{ key: `${id}-foe` }],
    create: () => {
      log.push(`${id}.create`);
      return {
        built: () => log.push(`${id}.built`),
        questsChanged: () => log.push(`${id}.quests`),
        update: (now, dt) => log.push(`${id}.update ${now} ${dt}`),
        owns: enemy => enemy === owned,
        destroy: () => log.push(`${id}.destroy`),
      };
    },
  };
}

test('등록부가 비었거나 맵이 없으면 아무것도 하지 않는다', () => {
  const runner = new EncounterRunner({});
  runner.choose('village', {});
  assert.deepEqual(runner.preloadSpawns({}, 'village'), []);
  runner.create({});
  runner.built();
  runner.questsChanged();
  runner.update(1, 0.016);
  assert.equal(runner.ownerOf({}), undefined);
  assert.deepEqual(runner.activeIds, []);
  runner.destroy();
});

test('지금 맵에 등록된 사건만 등록 순서대로 부르고, 적의 주인을 찾는다', () => {
  const log = [];
  const foe = {};
  const a = fakeEncounter('a', log);
  const b = fakeEncounter('b', log, { owned: foe });
  const off = fakeEncounter('off', log, { active: () => false });
  const runner = new EncounterRunner({ 'mist-island': [a, off, b], 'village': [fakeEncounter('other', log)] });
  runner.choose('mist-island', {});
  assert.deepEqual(runner.activeIds, ['a', 'b']);
  assert.deepEqual(runner.preloadSpawns({}, 'mist-island').map(s => s.key), ['a-foe', 'b-foe']);
  runner.create({});
  runner.built();
  runner.questsChanged();
  runner.update(5, 0.02);
  assert.equal(runner.ownerOf(foe), runner.get(b));
  assert.equal(runner.get(off), undefined);
  // 다른 맵을 고르면 앞 맵의 사건을 치운다.
  runner.choose('village', {});
  assert.deepEqual(log, ['a.create', 'b.create', 'a.built', 'b.built', 'a.quests', 'b.quests', 'a.update 5 0.02', 'b.update 5 0.02', 'a.destroy', 'b.destroy']);
  assert.equal(runner.get(b), undefined);
});

test('습격 무리는 로웬 두 맵에만 등록된다', () => {
  assert.deepEqual(Object.keys(MAP_ENCOUNTERS).sort(), ['village', 'village-north']);
  for (const list of Object.values(MAP_ENCOUNTERS)) assert.ok(list.includes(RAID_WAVES_ENCOUNTER));
});

// ---------------------------------------------------------------- 습격 무리

const through = id => {
  const result = {};
  for (const q of QUESTS.filter(q => q.main)) {
    result[q.id] = { status: 'done', count: q.steps?.at(-1).need ?? q.objective.need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    if (q.id === id) break;
  }
  return continueMainQuest(result);
};
const raidAt = (step, count) => ({ ...through('festival-eve'), 'village-raid': { status: 'active', step, count } });

/** 장면 대신 쓰는 가짜: 부른 적과 경고를 기록한다 */
function fakeHost(mapId, quests, options = {}) {
  const host = {
    mapId,
    state: quests,
    heroAt: options.hero ?? { x: 0, y: 0 },
    alive: true,
    arrivedFromAway: options.arrived ?? false,
    festival: false,
    warning: false,
    boss: false,
    spawned: [],
    warnings: [],
    callouts: [],
    quests: () => host.state,
    hero: () => host.heroAt,
    heroAlive: () => host.alive,
    arrived: () => host.arrivedFromAway,
    holdSpawns: () => host.festival,
    bossWarning: () => host.warning,
    bossPresent: () => host.boss,
    spawn: point => {
      const enemy = { ...point, alive: true };
      host.spawned.push(enemy);
      return enemy;
    },
    fighting: enemy => enemy.alive,
    warnBoss: (spawns, name) => {
      host.warning = true;
      host.warnings.push({ keys: spawns.map(s => s.key), name });
    },
    callout: text => host.callouts.push(text),
  };
  return host;
}

test('습격 무리는 살아 있는 권속이 없을 때만 다음 떼를 부르고, 퀘스트가 움직였을 때만 외친다', () => {
  const host = fakeHost('village', raidAt(0, 0));
  const raid = RAID_WAVES_ENCOUNTER.create(host);
  assert.ok(raid instanceof RaidWaves);
  raid.built();
  assert.equal(host.spawned.length, 7);
  assert.deepEqual(host.callouts, []);
  assert.ok(host.spawned.every(e => raid.owns(e)));
  // 아직 싸우는 권속이 있으면 다시 부르지 않는다.
  raid.questsChanged();
  assert.equal(host.spawned.length, 7);
  // 다 쓰러뜨리고 다음 무리(여관 앞 골목) 차례가 되면 부르며 외친다.
  for (const e of host.spawned) e.alive = false;
  host.state = raidAt(2, 0);
  raid.questsChanged();
  assert.equal(host.spawned.length, 10);
  assert.deepEqual(host.callouts, ['권속이 몰려온다!']);
});

test('축제 연출 중에는 부르지 않고, 넘겨받은 권속도 습격 무리로 센다', () => {
  const host = fakeHost('village', raidAt(0, 0));
  const raid = RAID_WAVES_ENCOUNTER.create(host);
  host.festival = true;
  raid.built();
  assert.equal(host.spawned.length, 0);
  const raider = { alive: true };
  raid.adopt(raider);
  host.festival = false;
  raid.questsChanged();
  assert.equal(raid.owns(raider), true);
  assert.equal(host.spawned.length, 0);
});

test('밖에서 들어와 보스 자리에서 멀면 다가오기를 기다렸다가 460px 안에서 경고한다', () => {
  const boss = RAID_WAVES.find(w => w.step === 4).groups[1][0];
  const host = fakeHost('village-north', raidAt(4, 6), { arrived: true, hero: { x: boss.x - 900, y: boss.y } });
  const raid = RAID_WAVES_ENCOUNTER.create(host);
  raid.built();
  assert.equal(raid.awaiting, true);
  assert.deepEqual(host.warnings, []);
  // 기다리는 중에 퀘스트가 바뀌어도 부르지 않는다(refreshQuests).
  raid.questsChanged();
  assert.deepEqual(host.warnings, []);
  raid.update(0, 0.016);
  assert.equal(raid.awaiting, true);
  host.heroAt = { x: boss.x - 450, y: boss.y };
  host.alive = false;
  raid.update(0, 0.016);
  assert.equal(raid.awaiting, true, '쓰러져 있으면 기다린다');
  host.alive = true;
  raid.update(0, 0.016);
  assert.equal(raid.awaiting, false);
  assert.deepEqual(host.warnings, [{ keys: ['corrosion-executioner'], name: '부식의 집행자' }]);
  assert.equal(host.spawned.length, 0, '보스는 경고가 끝나면 장면이 부른다');
});

test('같은 맵에서 장면을 다시 만들거나 싸움 도중 차례가 오면 보스를 곧바로 경고한다', () => {
  const boss = RAID_WAVES.find(w => w.step === 4).groups[1][0];
  const host = fakeHost('village-north', raidAt(4, 6), { hero: { x: boss.x - 900, y: boss.y } });
  const raid = RAID_WAVES_ENCOUNTER.create(host);
  raid.built();
  assert.equal(raid.awaiting, false);
  assert.equal(host.warnings.length, 1);
  // 경고가 도는 동안에는 다시 경고하지 않는다.
  raid.questsChanged();
  assert.equal(host.warnings.length, 1);
});

test('습격이 끝나면 기다림을 거두고, 미리 읽을 권속은 이 맵의 모든 무리다', () => {
  const host = fakeHost('village-north', through('village-raid'));
  const raid = RAID_WAVES_ENCOUNTER.create(host);
  raid.awaiting = true;
  raid.questsChanged();
  raid.awaiting = true;
  raid.sync(true);
  assert.equal(raid.awaiting, false);
  const state = raidAt(0, 0);
  assert.deepEqual(RAID_WAVES_ENCOUNTER.preloadSpawns(state, 'village-north'), raidSpawnsAnyStep(state, 'village-north'));
});
