import assert from 'node:assert/strict';
import test from 'node:test';
import { EncounterRunner } from '../src/scenes/game/encounters/EncounterRunner.ts';
import { RAID_WAVES_ENCOUNTER, RaidWaves } from '../src/scenes/game/encounters/RaidWaves.ts';
import { MAP_ENCOUNTERS } from '../src/scenes/game/encounters/registry.ts';
import { SWAMP_MAW_ENCOUNTER } from '../src/scenes/game/encounters/SwampMaw.ts';
import { UNDYING_GARDENER_ENCOUNTER } from '../src/scenes/game/encounters/UndyingGardener.ts';
import { SWAMP_MAW } from '../src/story/chapterTwo.ts';
import { GARDEN_CREEPER_POINTS } from '../src/story/chapterThree.ts';
import { GARDEN_ARENA, GARDENER_RISE } from '../src/world/pondVillage.ts';
import { GARDENER } from '../src/combat/undyingGardener.ts';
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

test('습격 무리는 로웬 두 맵, 진흙 아가리는 늪, 정원지기는 연못골에 등록된다', () => {
  assert.deepEqual(Object.keys(MAP_ENCOUNTERS).sort(), ['pond-village', 'reed-swamp', 'village', 'village-north']);
  assert.deepEqual(MAP_ENCOUNTERS['village'], [RAID_WAVES_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['village-north'], [RAID_WAVES_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['reed-swamp'], [SWAMP_MAW_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['pond-village'], [UNDYING_GARDENER_ENCOUNTER]);
});

test('사건 셋 중 하나라도 맡으면 기술 처리와 맵 몬스터 막기가 멈추고, 쓰러짐은 모두에게 알린다', () => {
  const log = [];
  const quiet = { quietMap: () => true, hazard: (_e, kind) => { log.push(`a ${kind}`); return kind === 'heal'; }, defeated: () => log.push('a down') };
  const plain = { hazard: kind => { log.push('b'); return false; }, defeated: () => log.push('b down') };
  const runner = new EncounterRunner({ 'pond-village': [{ id: 'a', create: () => quiet }, { id: 'b', create: () => plain }] });
  runner.choose('pond-village', {});
  runner.create({});
  assert.equal(runner.quietMap(), true);
  assert.equal(runner.hazard({}, 'heal', true, 0), true);
  assert.equal(runner.hazard({}, 'rain', true, 0), false);
  runner.defeated({}, 0);
  assert.deepEqual(log, ['a heal', 'a rain', 'b', 'a down', 'b down']);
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
    warnBoss: (spawns, name, warnOptions) => {
      host.warning = true;
      host.warnings.push({ keys: spawns.map(s => s.key), name });
      host.warned = { spawns, options: warnOptions };
    },
    callout: text => host.callouts.push(text),
    // 늪·정원지기가 쓰는 것
    cleared: 0,
    midBoss: false,
    inCutscene: false,
    inTalk: false,
    arenaNow: undefined,
    puddles: [],
    companion: undefined,
    skills: [],
    spawnStory: (key, x, y, level) => {
      const enemy = { kind: key, x, y, level, character: { alive: true }, kill() { this.character.alive = false; } };
      host.spawned.push(enemy);
      return enemy;
    },
    clearMapFoes: () => { host.cleared += 1; },
    midBossAlive: () => host.midBoss,
    cutscene: () => host.inCutscene,
    talking: () => host.inTalk,
    arena: () => host.arenaNow,
    walkable: () => true,
    puddle: (x, y) => host.puddles.push({ x, y }),
    dust: () => {},
    shake: () => {},
    companionId: () => host.companion,
    gardenSkills: () => ({
      failedHeal: mouths => host.skills.push(`heal ${mouths.length}`),
      splash: () => host.skills.push('splash'),
      pillar: () => host.skills.push('pillar'),
      collapse: () => host.skills.push('collapse'),
    }),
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
  // 경고가 끝나 부른 보스는 습격 무리로 넘겨받고, 결계를 치며 외친다.
  const executioner = { alive: true };
  host.warned.options.spawned(executioner);
  assert.equal(raid.owns(executioner), true);
  assert.equal(host.warned.options.entrance(executioner), '부식의 집행자가 결계를 치고 길을 막아선다!');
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

// ---------------------------------------------------------------- 늪 진흙 아가리

const mawState = step => ({ 'bell-tongue': { status: 'active', step, count: 0 } });

test('진흙 아가리: 단계 3에 늪 한가운데 460px 안으로 오면 늪 마물을 흩고 경고한다', () => {
  const host = fakeHost('reed-swamp', mawState(2), { hero: { x: SWAMP_MAW.x - 400, y: SWAMP_MAW.y } });
  const maw = SWAMP_MAW_ENCOUNTER.create(host);
  assert.equal(maw.quietMap(), false, '단계 3 전에는 늪 마물이 나온다');
  maw.update(0, 0.016);
  assert.deepEqual(host.warnings, []);
  host.state = mawState(3);
  assert.equal(maw.quietMap(), true);
  host.heroAt = { x: SWAMP_MAW.x - 500, y: SWAMP_MAW.y };
  maw.update(0, 0.016);
  assert.deepEqual(host.warnings, [], '멀면 기다린다');
  host.heroAt = { x: SWAMP_MAW.x - 400, y: SWAMP_MAW.y };
  host.inCutscene = true;
  maw.update(0, 0.016);
  assert.deepEqual(host.warnings, [], '연출 중에는 깨어나지 않는다');
  host.inCutscene = false;
  maw.update(0, 0.016);
  assert.deepEqual(host.warnings, [{ keys: ['swamp-lurker'], name: '진흙 아가리' }]);
  assert.equal(host.warned.spawns[0].midBoss, 'swamp-maw');
  assert.equal(host.cleared, 1);
  assert.deepEqual(host.callouts, ['늪 한가운데의 진흙이 크게 부풀어 오른다!']);
  // 경고가 도는 동안이나 이미 살아 있으면 다시 깨우지 않는다.
  maw.update(0, 0.016);
  host.warning = false;
  host.midBoss = true;
  maw.update(0, 0.016);
  assert.equal(host.warnings.length, 1);
  // 2페이즈에는 한 번 외친다(그 한 번은 BossFight가 지킨다).
  host.warned.options.phaseTwo({ stats: { name: '진흙 아가리' } });
  assert.equal(host.callouts.at(-1), '진흙 아가리가 진흙을 토해 낸다! 진흙 웅덩이를 피하세요');
});

// ---------------------------------------------------------------- 정원지기

const gardenState = step => ({ 'undying-garden': { status: 'active', step, count: 0 } });

function wakeGardener(host, gardener) {
  const encounter = UNDYING_GARDENER_ENCOUNTER.create(host);
  encounter.update(0);
  host.warned.options.spawned(gardener);
  host.warning = false;
  host.boss = true;
  host.arenaNow = GARDEN_ARENA;
  return encounter;
}

test('정원지기: 단계 11에 앞마당 결계 자리에 들어서면 정해 둔 결계에서 솟아오르게 경고한다', () => {
  const host = fakeHost('pond-village', gardenState(11), { hero: { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y + GARDEN_ARENA.ry + 40 } });
  const encounter = UNDYING_GARDENER_ENCOUNTER.create(host);
  encounter.update(0);
  assert.deepEqual(host.warnings, [], '결계 자리 밖');
  host.heroAt = { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y };
  host.inTalk = true;
  encounter.update(0);
  assert.deepEqual(host.warnings, [], '대화 중에는 깨어나지 않는다');
  host.inTalk = false;
  encounter.update(0);
  assert.deepEqual(host.warnings, [{ keys: ['undying-gardener'], name: GARDENER.name }]);
  const { spawns, options } = host.warned;
  assert.deepEqual({ x: spawns[0].x, y: spawns[0].y }, GARDENER_RISE);
  assert.equal(options.arena, GARDEN_ARENA);
  assert.equal(options.rise, true);
  host.state = gardenState(12);
  host.warning = false;
  encounter.update(0);
  assert.equal(host.warnings.length, 1, '단계 11에만 깨어난다');
});

test('정원지기: 회복 시도와 2페이즈에 결계 안에서 덩굴이가 올라오고, 쓰러지면 함께 풀어진다', () => {
  const host = fakeHost('pond-village', gardenState(11), { hero: { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y } });
  const gardener = { midBoss: 'undying-gardener', character: { alive: true, x: 1, y: 2 }, stats: { name: GARDENER.name, height: 300 }, downpourUntil: 0 };
  const encounter = wakeGardener(host, gardener);
  host.companion = 'companion-kaya';
  assert.equal(encounter.hazard(gardener, 'heal', false, 100), true);
  assert.deepEqual(host.skills, ['heal 3']);
  const first = host.spawned.length;
  assert.equal(first, GARDENER.heal.creepers);
  assert.ok(host.spawned.every(c => c.kind === 'pondweed-creeper' && encounter.owns(c)));
  const inside = GARDEN_CREEPER_POINTS.filter(p => Math.hypot((p.x - GARDEN_ARENA.x) / GARDEN_ARENA.rx, (p.y - GARDEN_ARENA.y) / GARDEN_ARENA.ry) <= 1);
  assert.ok(host.spawned.every(c => inside.some(p => p.x === c.x && p.y === c.y)), '결계 안의 자리에서만');
  assert.equal(host.callouts.at(-1), '카야: 덩굴이는 내가 맡을게! 넌 저 큰 걸!');
  host.warned.options.phaseTwo(gardener);
  assert.ok(host.spawned.length > first);
  // 다른 적의 기술은 맡지 않고, 비와 물기둥은 그림만 그리고 장면에 넘긴다.
  assert.equal(encounter.hazard({ midBoss: 'swamp-maw' }, 'heal', false, 0), false);
  assert.equal(encounter.hazard(gardener, 'pillar', true, 0), false);
  encounter.defeated(gardener, 500);
  assert.equal(host.skills.at(-1), 'collapse');
  assert.ok(host.spawned.every(c => !c.character.alive));
  assert.equal(encounter.owns(gardener), false);
});

test('정원지기: 비 장막이 내리는 동안 젖은 땅이 이어서 고인다', () => {
  const host = fakeHost('pond-village', gardenState(11), { hero: { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y } });
  const gardener = { midBoss: 'undying-gardener', character: { alive: true }, stats: { name: GARDENER.name }, downpourUntil: 0 };
  const encounter = wakeGardener(host, gardener);
  assert.equal(encounter.hazard(gardener, 'downpour', false, 1000), true);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles);
  gardener.downpourUntil = 1000 + GARDENER.downpour.puddleEveryMs * 3;
  encounter.update(1000 + GARDENER.downpour.puddleEveryMs - 1);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles);
  encounter.update(1000 + GARDENER.downpour.puddleEveryMs);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles + 1);
  encounter.update(gardener.downpourUntil + 10);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles + 1, '비가 그치면 멈춘다');
});
