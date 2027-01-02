import assert from 'node:assert/strict';
import test from 'node:test';
import { EncounterRunner } from '../src/scenes/game/encounters/EncounterRunner.ts';
import { RAID_WAVES_ENCOUNTER, RaidWaves } from '../src/scenes/game/encounters/RaidWaves.ts';
import { MAP_ENCOUNTERS } from '../src/scenes/game/encounters/registry.ts';
import { SWAMP_ESCAPE_ENCOUNTER } from '../src/scenes/game/encounters/SwampEscape.ts';
import { ESCAPE_RETRY, SWAMP_ESCAPE } from '../src/story/swampEscape.ts';
import { UNDYING_GARDENER_ENCOUNTER } from '../src/scenes/game/encounters/UndyingGardener.ts';
import { BELL_CLAPPER } from '../src/story/chapterTwo.ts';
import { GARDEN_CREEPER_POINTS } from '../src/story/chapterThree.ts';
import { GARDEN_ARENA, GARDENER_RISE } from '../src/world/pondVillage.ts';
import { LOTUS, harvestHeal } from '../src/combat/lotusMother.ts';
import { LOTUS_ARENA } from '../src/world/springSource.ts';
import { GARDENER } from '../src/combat/undyingGardener.ts';
import { MIST_HOLDOUT_ENCOUNTER, HOLDOUT_RELOAD_MS } from '../src/scenes/game/encounters/MistHoldoutFight.ts';
import { SPRING_HOLDOUT_ENCOUNTER } from '../src/scenes/game/encounters/SpringHoldout.ts';
import { BRAM_DUEL_ENCOUNTER } from '../src/scenes/game/encounters/BramDuel.ts';
import { FROST_MANE_ENCOUNTER } from '../src/scenes/game/encounters/FrostMane.ts';
import { LOTUS_MOTHER_ENCOUNTER } from '../src/scenes/game/encounters/LotusMother.ts';
import { SPRING_WAVES, SPRING_WAVE_GAP_MS } from '../src/story/chapterThreeSides.ts';
import { SPRING_ARENA } from '../src/world/pondBackwood.ts';
import { BEAR_RISE, DUEL_ARENA, FOOD_CART } from '../src/world/frostRidgeRoad.ts';
import { WARDEN_ARENA } from '../src/world/northSanctum.ts';
import { KARGAS_ARENA } from '../src/world/pilgrimGorge.ts';
import { STONE_CLAD_ARENA } from '../src/world/stoneGorge.ts';
import { HOLDOUT_ARENA } from '../src/world/mistIsland.ts';
import { BOSS } from '../src/combat/bossPattern.ts';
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

test('싸울 단계가 되면 곧 설 결계를 알려 고리를 미리 굽게 한다', () => {
  const next = (map, quests) => {
    const runner = new EncounterRunner(MAP_ENCOUNTERS);
    runner.choose(map, quests);
    return runner.nextArena(quests, map);
  };
  const at = (id, step) => ({ [id]: { status: 'active', step, count: 0 } });
  for (const [map, id, step, arena] of [
    ['north-ruins-sanctum', 'thousand-years', 1, WARDEN_ARENA],
    ['pilgrim-gorge', 'gorge-embers', 5, KARGAS_ARENA],
    ['stone-gorge', 'knock-in-stone', 4, STONE_CLAD_ARENA],
    ['stone-gorge', 'stone-wearer', 3, STONE_CLAD_ARENA],
    ['frost-ridge-road', 'refugee-column', 4, DUEL_ARENA],
    ['spring-source', 'clouded-spring', 7, LOTUS_ARENA],
    ['pond-village', 'undying-garden', 11, GARDEN_ARENA],
  ]) {
    assert.deepEqual(next(map, at(id, step)), arena, `${map} ${id}`);
    assert.equal(next(map, at(id, step - 1)), undefined, `${map}: 앞 단계에는 아직 굽지 않는다`);
    assert.equal(next(map, { [id]: { status: 'done', step, count: 1 } }), undefined, `${map}: 끝난 싸움은 굽지 않는다`);
  }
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

test('습격 무리는 로웬 두 맵, 늪에서 달아나기는 늪, 정원지기는 연못골, 두 버티기는 안개섬과 뒷숲, 브람과의 결투는 고갯길과 야영지와 역참, 서리갈기 곰은 고갯길, 수련 어미는 샘의 근원, 루안과의 대련은 로웬 광장, 마음속 수련은 제 자리에, 탁본 지키기는 북쪽 유적에, 석주 파수꾼은 안쪽 성소에, 하얀 수레 호위와 카르가스는 순례 협곡에, 병실의 손님은 치유원 병실에, 방패선은 벽 밑 길에, 돌 언덕과 돌을 껴입는 자는 바위 협곡에, 천장이 버티는 동안은 옛 갱도에, 덧문이 열리는 동안과 지붕 위의 떼와 벽을 내려온 자는 해받이 마을에, 구르는 비탈은 마른 물골에, 숨은 보스 5곳은 각 보스 굴에 등록된다', () => {
  assert.deepEqual(Object.keys(MAP_ENCOUNTERS).sort(), [
    'blizzard-pass', 'camp-time-armory', 'dry-gully', 'forest-void-nest', 'frost-ridge-road', 'gorge-rift-chamber',
    'graben-camp', 'guild-hunt', 'guild-night', 'guild-town', 'in-white-spring-hospice-ward', 'island-shrine-vault', 'jaeneomi-station', 'lily-time-sanctum',
    'mind-ring', 'mist-island', 'north-ruins-outer', 'north-ruins-sanctum', 'old-mine',
    'pilgrim-gorge', 'plateau-foot', 'plateau-origin-forge', 'pond-backwood', 'pond-village',
    'reed-swamp', 'refugee-camp', 'ridge-cave', 'spring-origin-sanctum', 'spring-source',
    'stone-gorge', 'sunlit-village', 'swamp-isle', 'village', 'village-north',
  ]);
  for (const id of [
    'ridge-cave', 'swamp-isle', 'island-shrine-vault', 'forest-void-nest', 'gorge-rift-chamber',
    'spring-origin-sanctum', 'plateau-origin-forge', 'lily-time-sanctum', 'camp-time-armory',
  ]) {
    assert.deepEqual(MAP_ENCOUNTERS[id].map(e => e.id), ['hidden-cave-guardian']);
  }
  assert.deepEqual(MAP_ENCOUNTERS['spring-source'], [LOTUS_MOTHER_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['north-ruins-outer'].map(e => e.id), ['tablet-rubbing']);
  assert.deepEqual(MAP_ENCOUNTERS['north-ruins-sanctum'].map(e => e.id), ['pillar-warden']);
  assert.deepEqual(MAP_ENCOUNTERS['pilgrim-gorge'].map(e => e.id), ['wagon-escort', 'kargas', 'bounty-hunt']);
  assert.deepEqual(MAP_ENCOUNTERS['in-white-spring-hospice-ward'].map(e => e.id), ['ward-visitor']);
  assert.deepEqual(MAP_ENCOUNTERS['plateau-foot'].map(e => e.id), ['shield-line', 'bounty-hunt']);
  assert.deepEqual(MAP_ENCOUNTERS['graben-camp'].map(e => e.id), ['two-gaps', 'pio-spar', 'bounty-hunt', 'bram-duel']);
  assert.deepEqual(MAP_ENCOUNTERS['stone-gorge'].map(e => e.id), ['hill-stirs', 'stone-clad']);
  assert.deepEqual(MAP_ENCOUNTERS['sunlit-village'].map(e => e.id), ['shutter-watch', 'roof-swarm', 'wall-descender']);
  assert.deepEqual(MAP_ENCOUNTERS['old-mine'].map(e => e.id), ['ceiling-hold']);
  for (const id of ['guild-hunt', 'guild-night']) assert.deepEqual(MAP_ENCOUNTERS[id].map(e => e.id), ['guild-hunt']);
  assert.deepEqual(MAP_ENCOUNTERS['guild-town'].map(e => e.id), ['guild-dummy']);
  assert.deepEqual(MAP_ENCOUNTERS['mind-ring'].map(e => e.id), ['mind-trial']);
  assert.deepEqual(MAP_ENCOUNTERS['frost-ridge-road'], [BRAM_DUEL_ENCOUNTER, FROST_MANE_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['refugee-camp'], [BRAM_DUEL_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['jaeneomi-station'], [BRAM_DUEL_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['mist-island'], [MIST_HOLDOUT_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['pond-backwood'], [SPRING_HOLDOUT_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['village'].map(e => e.id), ['village-raid', 'ruan-duel']);
  assert.deepEqual(MAP_ENCOUNTERS['village-north'], [RAID_WAVES_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['reed-swamp'], [SWAMP_ESCAPE_ENCOUNTER]);
  assert.deepEqual(MAP_ENCOUNTERS['pond-village'], [UNDYING_GARDENER_ENCOUNTER]);
});

test('주인공이 움직인 뒤·쓰러짐은 모두에게 알리고, 출구는 먼저 막는 사건의 말을 쓴다', () => {
  const log = [];
  const runner = new EncounterRunner({ 'mist-island': [
    { id: 'a', create: () => ({ afterHero: (now, dt) => log.push(`a ${now} ${dt}`), heroDown: () => log.push('a down') }) },
    { id: 'b', create: () => ({ exitBlock: () => '막힘', heroDown: () => log.push('b down') }) },
    { id: 'c', create: () => ({ exitBlock: () => '나중' }) },
  ] });
  runner.choose('mist-island', {});
  assert.equal(runner.exitBlock(), undefined, '만들기 전');
  runner.create({});
  runner.afterHero(7, 0.02);
  runner.heroDown();
  assert.equal(runner.exitBlock(), '막힘');
  assert.deepEqual(log, ['a 7 0.02', 'a down', 'b down']);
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
    // 버티기가 쓰는 것
    moving: false,
    dodging: false,
    stopped: 0,
    arenaLog: [],
    hud: [],
    recorded: [],
    reopened: 0,
    failures: [],
    cocoonsReleased: false,
    holdoutStart: undefined,
    traveling: () => host.moving,
    heroDodging: () => host.dodging,
    stopHero: () => { host.stopped += 1; },
    clearFoesExcept: kind => host.arenaLog.push(`clear-except ${kind}`),
    vanish: enemy => { enemy.vanished = true; },
    openArena: fixed => host.arenaLog.push(fixed ? `open ${fixed.x},${fixed.y}` : 'open'),
    closeArena: () => host.arenaLog.push('close'),
    liftArena: () => host.arenaLog.push('lift'),
    showWarning: (name, now, subtitle) => host.hud.push(`warn ${name} ${now} ${subtitle ?? ''}`),
    updateWarning: () => {},
    hideWarning: () => host.hud.push('hide'),
    hideBossBar: () => host.hud.push('hide-bar'),
    titleCard: (name, title) => host.hud.push(`card ${name} ${title.epithet}`),
    holdoutBar: (progress, label) => host.hud.push(`bar ${progress} ${label}`),
    guides: [],
    fightGuide: id => {
      const unseen = !host.guides.includes(id);
      if (unseen) host.guides.push(id);
      return unseen;
    },
    flash: () => {},
    record: event => host.recorded.push(event),
    outcomes: [],
    fightOver: won => host.outcomes.push(won),
    reopenMap: at => { host.reopened += 1; host.reopenedAt = at; },
    startMistHoldout: (now, events) => host.holdoutStart?.(now, events),
    failMistHoldout: failure => host.failures.push(failure),
    releaseCocoons: () => { host.cocoonsReleased = true; },
    stage: key => key === 'gardenSkills' ? ({
      failedHeal: mouths => host.skills.push(`heal ${mouths.length}`),
      splash: () => host.skills.push('splash'),
      pillar: () => host.skills.push('pillar'),
      collapse: () => host.skills.push('collapse'),
    }) : undefined,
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

test('현상금: 지금 쫓는 정예의 그림만 미리 부른다', () => {
  const quests = through('ten-bells'), definition = MAP_ENCOUNTERS['graben-camp'].find(e => e.id === 'bounty-hunt');
  const keys = status => definition.preloadSpawns(quests, 'graben-camp', () => JSON.stringify({ status })).map(s => s.key);
  assert.deepEqual(keys({}), []);
  assert.deepEqual(keys({ 'camp-shell-brute': 'accepted', 'gorge-ember-hound': 'accepted' }), ['rock-shell']);
  assert.deepEqual(keys({ 'camp-shell-brute': 'claimed' }), []);
});

test('천장이 버티는 동안: 장면이 닫히면 이미 사라진 적을 건드리지 않고 체력 바닥만 돌려놓는다', () => {
  const [definition] = MAP_ENCOUNTERS['old-mine'];
  const state = { ...through('keystone'), 'stone-wearer': { status: 'active', step: 1, count: 0 } };
  const host = fakeHost('old-mine', state);
  const calls = [];
  Object.assign(host, {
    fightGuide: () => false, heroHealth: () => ({ hp: 100, maxHp: 100 }), stage: () => undefined, holdoutBar() {}, sound() {},
    setHeroFloor: hp => calls.push(hp), vanish() { throw new Error('장면이 닫힐 때 적을 치우면 안 된다'); },
    fighting: () => true, spawnStory: () => ({ wake() {}, character: { alive: true, x: 0, y: 0 } }),
  });
  const hold = definition.create(host);
  hold.update(0);
  assert.ok(hold.busy());
  hold.foes.push({ character: {} });
  hold.destroy();
  assert.equal(hold.busy(), false);
  assert.equal(calls.at(-1), 0);
});

// ---------------------------------------------------------------- 늪에서 달아나기

const tongueState = step => ({ 'bell-tongue': { status: 'active', step, count: 0 } });

function escapeHost(step, hero) {
  const host = fakeHost('reed-swamp', tongueState(step), { hero });
  const seen = { views: [], hits: [], floor: undefined };
  Object.assign(host, {
    stage: key => key === 'swamp' ? ({ escape: view => seen.views.push(view) }) : undefined,
    setHeroFloor: hp => { seen.floor = hp; },
    groundHit: hit => { seen.hits.push(hit); return host.open !== false; },
  });
  return { host, seen };
}

test('늪에서 달아나기: 추 곁에 가면 메고, 걸음이 무거워지고, 서쪽 입구로만 나가며, 마른 땅에 닿으면 기록한다', () => {
  const { host, seen } = escapeHost(3, { ...BELL_CLAPPER });
  const escape = SWAMP_ESCAPE_ENCOUNTER.create(host);
  assert.equal(escape.quietMap(), true);
  escape.afterHero(0, 0.016);
  assert.equal(escape.run, undefined, '추를 찾는 단계에는 시작하지 않는다');
  host.state = tongueState(4);
  host.heroAt = { ...ESCAPE_RETRY };
  escape.afterHero(16, 0.016);
  assert.equal(escape.run, undefined, '다시 서는 자리에서는 아직 메지 않았다');
  assert.equal(escape.walkScale(), 1);
  assert.equal(escape.exitBlock(), undefined);
  host.heroAt = { ...BELL_CLAPPER };
  escape.afterHero(32, 0.016);
  assert.ok(escape.run);
  assert.equal(seen.floor, 1, '달아나는 동안에는 쓰러지지 않는다');
  assert.equal(escape.walkScale(), SWAMP_ESCAPE.carryScale);
  assert.match(escape.exitBlock(), /서쪽 입구/);
  assert.deepEqual(seen.views.at(-1).carrier, host.heroAt);
  host.heroAt = { x: SWAMP_ESCAPE.dryX - 1, y: 880 };
  escape.afterHero(48, 0.016);
  assert.deepEqual(host.recorded.at(-1), { type: 'inspect', spot: 'swamp-escape', map: 'reed-swamp' });
  assert.equal(escape.run, undefined);
  assert.equal(seen.floor, 0);
  assert.equal(seen.views.at(-1), undefined, '그림을 걷는다');
});

test('늪에서 달아나기: 구르면 세지 않고, 세 번 물리면 추를 놓치고 추 옆에서 다시 한다', () => {
  const { host, seen } = escapeHost(4, { ...BELL_CLAPPER });
  const escape = SWAMP_ESCAPE_ENCOUNTER.create(host);
  let now = 0;
  const until = done => { for (let i = 0; i < 4000 && !done(); i++) escape.afterHero(now += 16, 0.016); assert.ok(done()); };
  host.open = false;
  until(() => seen.hits.length === 1);
  assert.equal(escape.run.caught, 0, '무적이면 물리지 않았다');
  host.open = true;
  until(() => host.reopened === 1);
  assert.equal(seen.hits.length, 4);
  assert.equal(host.reopenedAt, ESCAPE_RETRY);
  assert.match(seen.hits[1].slow.callout, /1\/3/);
  assert.equal(host.recorded.length, 0);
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
  const gardener = { midBoss: 'undying-gardener', character: { alive: true, x: 1, y: 2 }, stats: { name: GARDENER.name, height: 300 }, skillsOf: () => ({ downpourUntil: 0 }) };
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
  // 솟는 자리를 들키면 외침만 띄우고, 비와 물기둥은 그림만 그리고 피해는 장면에 넘긴다.
  assert.equal(encounter.hazard(gardener, 'found', false, 0), true);
  assert.match(host.callouts.at(-1), /찾았다/);
  assert.equal(encounter.hazard({ midBoss: 'lotus-mother' }, 'heal', false, 0), false);
  assert.equal(encounter.hazard(gardener, 'pillar', true, 0), false);
  encounter.defeated(gardener, 500);
  assert.equal(host.skills.at(-1), 'collapse');
  assert.ok(host.spawned.every(c => !c.character.alive));
  assert.equal(encounter.owns(gardener), false);
});

test('정원지기: 비 장막이 내리는 동안 젖은 땅이 이어서 고인다', () => {
  const host = fakeHost('pond-village', gardenState(11), { hero: { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y } });
  const skills = { downpourUntil: 0 };
  const gardener = { midBoss: 'undying-gardener', character: { alive: true }, stats: { name: GARDENER.name }, skillsOf: () => skills };
  const encounter = wakeGardener(host, gardener);
  assert.equal(encounter.hazard(gardener, 'downpour', false, 1000), true);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles);
  skills.downpourUntil = 1000 + GARDENER.downpour.puddleEveryMs * 3;
  encounter.update(1000 + GARDENER.downpour.puddleEveryMs - 1);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles);
  encounter.update(1000 + GARDENER.downpour.puddleEveryMs);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles + 1);
  encounter.update(skills.downpourUntil + 10);
  assert.equal(host.puddles.length, GARDENER.downpour.puddles + 1, '비가 그치면 멈춘다');
});

// ---------------------------------------------------------------- 수련 어미

/** 수련 어미를 깨우고 기술 객체를 흉내 낸다 */
function wakeLotus() {
  const host = fakeHost('spring-source', { 'clouded-spring': { status: 'active', step: 7, count: 0 } }, { hero: { x: LOTUS_ARENA.x, y: LOTUS_ARENA.y } });
  const encounter = LOTUS_MOTHER_ENCOUNTER.create(host);
  assert.equal(encounter.quietMap(), true, '근원의 짐승은 나오지 않는다');
  encounter.update(0);
  assert.equal(host.warned.options.arena, LOTUS_ARENA);
  const skills = { closed: true, planted: false, buds: [], opened: 0, healed: 0, playBloom: () => false,
    blossom() { this.planted = false; this.closed = false; this.opened++; }, regain(amount) { this.healed += amount; } };
  const mother = { midBoss: 'lotus-mother', phase: 1, character: { alive: true, maxHp: 1000 }, skillsOf: () => skills,
    setContactRule(rule) { this.rule = rule; } };
  host.warned.options.spawned(mother);
  host.warning = false;
  host.boss = true;
  const spawnStory = host.spawnStory;
  host.spawnStory = (...args) => Object.assign(spawnStory.apply(host, args), { growLotusBud() {} });
  return { host, encounter, mother, skills };
}

test('수련 어미: 봉오리를 모두 베어야 꽃이 열리고, 오므린 동안에는 칼이 들지 않는다', () => {
  const { host, encounter, mother, skills } = wakeLotus();
  assert.equal(encounter.hazard(mother, 'vine', true, 0), false, '덩굴의 피해는 장면이 맡는다');
  assert.equal(encounter.hazard(mother, 'buds', false, 100), true);
  skills.planted = true;
  assert.equal(host.spawned.length, LOTUS.buds.count[0]);
  assert.ok(host.spawned.every(b => b.kind === 'lotus-bud' && b.rewardless && encounter.owns(b)));
  assert.equal(mother.rule().blocked, true);
  encounter.update(200);
  assert.equal(skills.buds.length, host.spawned.length);
  for (const bud of host.spawned.slice(1)) bud.kill();
  encounter.update(300);
  assert.equal(skills.opened, 0, '하나라도 남으면 열리지 않는다');
  host.spawned[0].kill();
  encounter.update(400);
  assert.equal(skills.opened, 1);
  assert.equal(mother.rule(), undefined, '열리면 칼이 든다');
  encounter.update(500);
  assert.equal(skills.opened, 1, '한 번만 연다');
});

test('수련 어미: 거두기는 남은 봉오리 수만큼 체력을 되찾고, 쓰러지면 봉오리도 시든다', () => {
  const { host, encounter, mother, skills } = wakeLotus();
  mother.phase = 2;
  encounter.hazard(mother, 'buds', false, 0);
  host.spawned[0].kill();
  assert.equal(encounter.hazard(mother, 'harvest', false, 1000), true);
  assert.equal(skills.healed, harvestHeal(1000, LOTUS.buds.count[1] - 1));
  assert.ok(host.spawned.every(b => !b.character.alive));
  encounter.hazard(mother, 'buds', false, 2000);
  encounter.defeated(mother, 3000);
  assert.ok(host.spawned.every(b => !b.character.alive));
  assert.equal(encounter.owns(mother), false);
});

// ---------------------------------------------------------------- 샘터 버티기

const snareState = step => ({ 'kaya-snares': { status: 'active', step, count: 0 } });

test('샘터 버티기: 샘 앞마당에 들어서면 결계를 닫고 세 무리를 차례로 부른 뒤 결계를 걷고 기록한다', () => {
  const host = fakeHost('pond-backwood', snareState(6), { hero: { x: SPRING_ARENA.x, y: SPRING_ARENA.y + SPRING_ARENA.ry + 60 } });
  const spring = SPRING_HOLDOUT_ENCOUNTER.create(host);
  spring.update(0);
  assert.equal(spring.state, undefined, '결계 자리 밖');
  assert.equal(spring.exitBlock(), undefined);
  host.heroAt = { x: SPRING_ARENA.x, y: SPRING_ARENA.y };
  host.moving = true;
  spring.update(0);
  assert.equal(spring.state, undefined, '맵을 옮기는 중에는 시작하지 않는다');
  host.moving = false;
  spring.update(1000);
  assert.deepEqual(spring.state, { wave: -1, foes: [], nextAt: 1700 });
  assert.equal(host.cleared, 1);
  assert.deepEqual(host.arenaLog, [`open ${SPRING_ARENA.x},${SPRING_ARENA.y}`, 'close']);
  assert.equal(spring.exitBlock(), '샘터의 덩굴이 무리를 막아 내기 전에는 벗어날 수 없다');
  let now = 1700;
  for (let wave = 0; wave < SPRING_WAVES.length; wave++) {
    spring.update(now);
    assert.equal(spring.state.wave, wave);
    assert.equal(spring.state.foes.length, SPRING_WAVES[wave].length);
    assert.ok(spring.state.foes.every(f => spring.owns(f)));
    spring.update(now + 10);
    assert.equal(spring.state.nextAt, undefined, '살아 있는 동안 다음 무리는 오지 않는다');
    for (const foe of spring.state.foes) foe.kill();
    spring.update(now + 20);
    if (wave < SPRING_WAVES.length - 1) {
      assert.equal(spring.state.nextAt, now + 20 + SPRING_WAVE_GAP_MS);
      now = spring.state.nextAt;
    }
  }
  assert.equal(spring.state.done, true);
  assert.equal(host.arenaLog.at(-1), 'lift');
  assert.deepEqual(host.recorded, [{ type: 'kill', map: 'pond-backwood', encounter: 'spring-holdout' }]);
  assert.equal(spring.exitBlock(), undefined);
  assert.ok(host.callouts.some(c => c.startsWith('마지막 무리')));
});

// ---------------------------------------------------------------- 안개섬 종 버티기

const weaverState = step => ({ 'mist-weaver': { status: 'active', step, count: 0 } });

function fakeRun() {
  return {
    busy: true, progress: 0.25, label: '종 설치 1/3', detail: '종을 지키세요', heroCaught: false,
    updates: [], rung: undefined, cleared: false,
    update(now, dodging) { this.updates.push([now, dodging]); },
    ringBell(now) { this.rung = now; },
    clear() { this.cleared = true; },
  };
}

test('안개 버티기: 결계 자리에 들어서면 경고 → 결계를 닫고 시작, 매 프레임 진행 막대와 실에 붙잡힘을 맞춘다', () => {
  const host = fakeHost('mist-island', weaverState(1), { hero: { x: HOLDOUT_ARENA.x, y: HOLDOUT_ARENA.y } });
  const run = fakeRun();
  const caster = { kind: 'mist-weaver' };
  let events;
  host.holdoutStart = (now, e) => { events = e; return { run, caster }; };
  const fight = MIST_HOLDOUT_ENCOUNTER.create(host);
  fight.afterHero(100);
  assert.deepEqual(host.guides, ['mist-holdout'], '처음 들어설 때 안내 창을 띄운다');
  assert.equal(fight.warningEnd, undefined, '안내 창이 열린 동안은 경고를 미룬다');
  fight.afterHero(100);
  assert.equal(fight.warningEnd, 100 + BOSS.warningMs);
  assert.deepEqual(host.hud, ['warn 안개를 잣는 자 100 종이 걸릴 때까지 버티세요']);
  assert.deepEqual(host.arenaLog, [`open ${HOLDOUT_ARENA.x},${HOLDOUT_ARENA.y}`, 'clear-except mist-weaver']);
  fight.afterHero(200);
  assert.equal(fight.run, undefined, '경고 중');
  assert.deepEqual(host.guides, ['mist-holdout'], '안내 창은 한 번만 청한다');
  host.dodging = true;
  fight.afterHero(100 + BOSS.warningMs);
  assert.equal(fight.warningEnd, undefined);
  assert.equal(fight.run, run);
  assert.equal(fight.owns(caster), true);
  assert.deepEqual(run.updates, [[100 + BOSS.warningMs, true]]);
  assert.ok(host.arenaLog.includes('close'));
  assert.equal(host.hud.at(-1), 'bar 0.25 종 설치 1/3');
  run.heroCaught = true;
  fight.afterHero(2000);
  assert.equal(host.stopped, 1);
  // 실패는 장면이 대사 뒤 처음부터 다시 연다.
  events.fail('bell');
  assert.deepEqual(host.failures, ['bell']);
});

test('안개 버티기: 성공하면 종이 울리고 고치가 풀리며 기록한 뒤, 종소리가 가라앉으면 맵을 다시 연다', () => {
  const host = fakeHost('mist-island', weaverState(1), { hero: { x: HOLDOUT_ARENA.x, y: HOLDOUT_ARENA.y } });
  const run = fakeRun();
  let events;
  host.holdoutStart = (now, e) => { events = e; return { run, caster: {} }; };
  const fight = MIST_HOLDOUT_ENCOUNTER.create(host);
  fight.afterHero(0);
  fight.afterHero(0);
  fight.afterHero(BOSS.warningMs);
  run.update = function (now) { this.updates.push(now); if (now === 5000) events.succeed(); };
  fight.afterHero(5000);
  assert.equal(run.rung, 5000);
  assert.equal(host.cocoonsReleased, true);
  assert.ok(host.arenaLog.includes('lift'));
  assert.deepEqual(host.recorded, [{ type: 'kill', map: 'mist-island', monster: 'mist-weaver', encounter: 'mist-holdout' }]);
  assert.equal(fight.reloadAt, 5000 + HOLDOUT_RELOAD_MS);
  // 다시 열 때까지는 버티기 그림만 움직인다.
  host.state = weaverState(2);
  fight.afterHero(5000 + HOLDOUT_RELOAD_MS - 1);
  assert.equal(host.reopened, 0);
  fight.afterHero(5000 + HOLDOUT_RELOAD_MS);
  assert.equal(host.reopened, 1);
  assert.deepEqual(host.outcomes, [true]);
  assert.equal(fight.reloadAt, undefined);
});

test('안개 버티기: 시온이 쓰러지면 버티기를 거두고 본체를 숨긴다', () => {
  const host = fakeHost('mist-island', weaverState(1), { hero: { x: HOLDOUT_ARENA.x, y: HOLDOUT_ARENA.y } });
  const run = fakeRun();
  const caster = {};
  host.holdoutStart = () => ({ run, caster });
  const fight = MIST_HOLDOUT_ENCOUNTER.create(host);
  fight.afterHero(0);
  fight.afterHero(0);
  fight.heroDown();
  assert.equal(fight.warningEnd, undefined, '경고 중에 쓰러져도 거둔다');
  fight.afterHero(10);
  fight.afterHero(10 + BOSS.warningMs);
  fight.heroDown();
  assert.equal(run.cleared, true);
  assert.equal(caster.vanished, true);
  assert.equal(fight.run, undefined);
  assert.equal(fight.caster, undefined);
  // 다른 단계에서는 시작하지 않는다.
  host.state = weaverState(2);
  fight.afterHero(99999);
  assert.equal(fight.warningEnd, undefined);
});

// ---------------------------------------------------------------- 4장 오해의 결투

function duelHost(mapId, quests, options = {}) {
  const host = fakeHost(mapId, quests, options);
  Object.assign(host, {
    heroHp: { hp: 300, maxHp: 400 },
    heroFloorNow: 0,
    saves: { ...(options.saves ?? {}) },
    gear: [],
    stood: [],
    scripts: [],
    ended: 0,
    heroHealth: () => host.heroHp,
    setHeroFloor: hp => { host.heroFloorNow = hp; },
    endBoss: () => { host.ended += 1; host.boss = false; },
    readSave: key => host.saves[key] ?? null,
    writeSave: (key, value) => { host.saves[key] = value; },
    giveGear: ids => host.gear.push(...ids),
    standNpc: (id, at) => host.stood.push(at ? `${id} ${at.x},${at.y}` : `${id} hide`),
    playScript: (steps, finish) => host.scripts.push({ steps, finish }),
  });
  return host;
}

const refugeeAt = step => ({ 'refugee-column': { status: 'active', step, count: 0 } });
const bramEnemy = () => ({ kind: 'bram-duelist', character: { x: 1600, y: 1100, hp: 380, maxHp: 380, hpFloor: 0 } });

test('고갯길 결투: 단계 4에 결계 가까이 오면 브람이 나서고, 브람이 20%에 닿으면 이긴 채 끝나 표식을 한 번 준다', () => {
  const host = duelHost('frost-ridge-road', refugeeAt(4), { hero: { x: 0, y: 0 } });
  const duel = BRAM_DUEL_ENCOUNTER.create(host);
  assert.equal(duel.quietMap(), true, '결투 차례에는 늑대가 나오지 않는다');
  duel.update(0, 0.016);
  assert.equal(host.warnings.length, 0, '멀면 아직');
  host.heroAt = { x: DUEL_ARENA.x, y: DUEL_ARENA.y + 200 };
  duel.update(0, 0.016);
  assert.deepEqual(host.warnings, [{ keys: ['bram-duelist'], name: '늙은 용병' }]);
  assert.equal(host.warned.spawns[0].midBoss, 'bram-duel');
  assert.deepEqual(host.warned.options.arena, DUEL_ARENA);
  assert.equal(host.warned.options.rise, true);
  assert.equal(host.cleared, 1);
  // 경고가 끝나 브람이 나섰다: 둘 다 바닥이 생긴다.
  const bram = bramEnemy();
  host.warning = false;
  host.boss = true;
  host.warned.options.spawned(bram);
  assert.equal(bram.character.hpFloor, 76);
  assert.equal(host.heroFloorNow, 80);
  assert.ok(duel.owns(bram));
  duel.update(10, 0.016);
  assert.equal(bram.vanished, undefined, '아직 싸운다');
  bram.character.hp = 76;
  duel.update(20, 0.016);
  assert.equal(bram.vanished, true);
  assert.equal(host.ended, 1);
  assert.equal(host.heroFloorNow, 0, '싸움이 끝나면 다시 보통처럼');
  assert.deepEqual(JSON.parse(host.saves['untitled-rpg.bram-duel']), { first: 'won', crest: true });
  assert.deepEqual(host.recorded, [{ type: 'kill', map: 'frost-ridge-road', encounter: 'bram-duel' }]);
  assert.deepEqual(host.outcomes, [true]);
  assert.equal(host.scripts.length, 1);
  assert.ok(host.scripts[0].steps.some(s => s.type === 'npc' && s.id === 'pio'), '피오가 끼어든다');
  assert.deepEqual(host.gear, [], '표식은 연출이 끝난 뒤');
  host.scripts[0].finish();
  assert.deepEqual(host.gear, ['mercenary-crest']);
  assert.equal(host.stood.filter(s => s.startsWith('pio ')).length, 1);
  // 끝난 뒤에는 같은 맵에서 다시 걸지 않는다.
  duel.update(30, 0.016);
  assert.equal(host.warnings.length, 1);
});

test('고갯길 결투에서 지면 퀘스트는 넘어가고 표식은 없다', () => {
  const host = duelHost('frost-ridge-road', refugeeAt(4), { hero: { x: DUEL_ARENA.x, y: DUEL_ARENA.y } });
  const duel = BRAM_DUEL_ENCOUNTER.create(host);
  duel.update(0, 0.016);
  const bram = bramEnemy();
  host.warned.options.spawned(bram);
  host.heroHp = { hp: 80, maxHp: 400 };
  duel.update(10, 0.016);
  assert.deepEqual(JSON.parse(host.saves['untitled-rpg.bram-duel']), { first: 'lost', crest: false });
  assert.deepEqual(host.outcomes, [false]);
  assert.equal(host.recorded.length, 1);
  host.scripts[0].finish();
  assert.deepEqual(host.gear, []);
});

test('야영지 재대결: 겨루기를 골라 둔 기록이 있을 때만 브람이 일어서고, 이기면 표식을 받는다 (퀘스트 기록은 없다)', () => {
  const done = { 'refugee-column': { status: 'done' } };
  const idle = duelHost('refugee-camp', done, { saves: { 'untitled-rpg.bram-duel': JSON.stringify({ first: 'lost', crest: false }) } });
  const quiet = BRAM_DUEL_ENCOUNTER.create(idle);
  quiet.update(0, 0.016);
  assert.equal(idle.warnings.length, 0, '겨루기를 고르기 전');
  assert.equal(quiet.quietMap(), false);

  const host = duelHost('refugee-camp', done, { saves: { 'untitled-rpg.bram-duel': JSON.stringify({ first: 'lost', crest: false, rematch: true }) } });
  const duel = BRAM_DUEL_ENCOUNTER.create(host);
  duel.update(0, 0.016);
  assert.equal(host.warnings.length, 1);
  assert.equal(host.warnings[0].name, '브람', '재대결은 정체를 안 뒤라 이름으로 뜬다');
  assert.equal(host.warned.options.barName, '브람');
  assert.equal(host.warned.options.arena, undefined, '결계는 주인공 둘레의 트인 땅에서 고른다');
  assert.deepEqual(host.stood, ['bram hide']);
  const bram = bramEnemy();
  host.warned.options.spawned(bram);
  bram.character.hp = 10;
  duel.update(10, 0.016);
  assert.deepEqual(JSON.parse(host.saves['untitled-rpg.bram-duel']), { first: 'lost', crest: true });
  assert.deepEqual(host.recorded, []);
  assert.ok(!host.scripts[0].steps.some(s => s.type === 'npc' && s.id === 'pio'), '재대결에는 끼어드는 사람이 없다');
  host.scripts[0].finish();
  assert.deepEqual(host.gear, ['mercenary-crest']);
});

test('재대결에서 진 뒤에는 같은 맵에서 다시 겨루기를 걸어도 곧바로 시작된다', () => {
  const done = { 'refugee-column': { status: 'done' } };
  const host = duelHost('refugee-camp', done, { saves: { 'untitled-rpg.bram-duel': JSON.stringify({ first: 'lost', crest: false, rematch: true }) } });
  const duel = BRAM_DUEL_ENCOUNTER.create(host);
  duel.update(0, 0.016);
  assert.equal(host.warnings.length, 1);
  host.warning = false;
  host.warned.options.spawned(bramEnemy());
  host.heroHp = { hp: 80, maxHp: 400 };
  duel.update(10, 0.016);
  assert.deepEqual(JSON.parse(host.saves['untitled-rpg.bram-duel']), { first: 'lost', crest: false });
  // 예약이 비어 있으므로 자동으로 다시 시작하지 않는다.
  duel.update(20, 0.016);
  assert.equal(host.warnings.length, 1);
  // 같은 맵에서 다시 겨루기를 고르면 곧바로 두 번째 재대결이 열린다.
  host.saves['untitled-rpg.bram-duel'] = JSON.stringify({ first: 'lost', crest: false, rematch: true });
  duel.update(30, 0.016);
  assert.equal(host.warnings.length, 2);
});

test('샘터 버티기: 주인공이 쓰러진 상태에서는 무리가 더 나오거나 성공으로 기록되지 않는다', () => {
  const host = fakeHost('pond-backwood', snareState(6), { hero: { x: SPRING_ARENA.x, y: SPRING_ARENA.y } });
  const holdout = SPRING_HOLDOUT_ENCOUNTER.create(host);
  holdout.update(0, 0.016);
  assert.ok(holdout.state, '결계가 닫히며 시작');
  host.alive = false;
  holdout.update(10000, 0.016);
  assert.equal(holdout.state.wave, -1, '죽은 동안 다음 무리가 나오지 않는다');
  assert.equal(host.recorded.length, 0, '죽은 동안 버티기가 끝나지 않는다');
});

test('결투에 이미 다친 채 들어서면 시온의 바닥은 지금 체력보다 1 아래다', () => {
  const host = duelHost('frost-ridge-road', refugeeAt(4), { hero: { x: DUEL_ARENA.x, y: DUEL_ARENA.y } });
  host.heroHp = { hp: 40, maxHp: 400 };
  const duel = BRAM_DUEL_ENCOUNTER.create(host);
  duel.update(0, 0.016);
  host.warned.options.spawned(bramEnemy());
  assert.equal(host.heroFloorNow, 39);
  duel.update(5, 0.016);
  assert.equal(host.scripts.length, 0, '맞기 전에는 끝나지 않는다');
});

test('서리갈기 곰: 단계 6에 가까이 오면 보스 경고 없이 나타나 수레를 노리고, 수레를 먹으면 조금 회복한다', () => {
  const host = fakeHost('frost-ridge-road', refugeeAt(6), { hero: { x: 0, y: 0 } });
  const hurt = [], woke = [];
  const skills = { started: undefined, cart: undefined, casting: undefined, start(now) { this.started = now; }, aimCart(at) { this.cart = at; } };
  const spawnStory = host.spawnStory;
  host.spawnStory = (...args) => Object.assign(spawnStory(...args), {
    stats: { damage: 50 }, skillsOf: id => id === 'frost-mane' ? skills : undefined, wake: now => woke.push(now),
  });
  host.hurtCompanionIn = (inside, source, damage) => { hurt.push({ inside, source, damage }); return false; };
  const fight = FROST_MANE_ENCOUNTER.create(host);
  assert.equal(fight.quietMap(), true, '곰과 싸우는 차례에는 고갯길 늑대가 나오지 않는다');
  fight.update(0, 0.016);
  assert.equal(host.spawned.length, 0, '멀면 아직');
  host.heroAt = { x: BEAR_RISE.x - 300, y: BEAR_RISE.y };
  fight.update(40, 0.016);
  assert.equal(host.warnings.length, 0, '보스전이 아니다');
  assert.equal(host.cleared, 1);
  const [bear] = host.spawned;
  assert.equal(bear.kind, 'frost-mane');
  assert.deepEqual([skills.started, woke, skills.cart], [40, [40], { ...FOOD_CART }], '나타나자마자 덤빈다');
  assert.ok(fight.owns(bear));
  fight.update(50, 0.016);
  assert.equal(host.spawned.length, 1, '한 마리뿐이다');

  Object.assign(bear.character, { hp: 1000, maxHp: 2000 });
  assert.equal(fight.hazard(bear, 'feast', false, 100), true);
  assert.equal(bear.character.hp, 1160, '최대 체력의 8%');
  // 내려찍기: 주인공 피해는 장면이, 브람은 이 사건이 본다.
  skills.casting = { center: { x: 10, y: 20 } };
  assert.equal(fight.hazard(bear, 'slam', true, 300), false);
  assert.equal(hurt.length, 1);
  assert.equal(hurt[0].damage, 50 * 1.6);
  assert.ok(hurt[0].inside(10, 20) && !hurt[0].inside(10, 400));
  // 곰이 아닌 적의 기술은 모른다.
  assert.equal(fight.hazard({ kind: 'channel-keeper' }, 'feast', false, 0), false);
});

test('서리갈기 곰은 단계 6이 아니거나 고갯길이 아니면 깨어나지 않는다', () => {
  for (const [map, step] of [['frost-ridge-road', 5], ['frost-ridge-road', 7], ['refugee-camp', 6]]) {
    const host = fakeHost(map, refugeeAt(step), { hero: { ...BEAR_RISE } });
    const fight = FROST_MANE_ENCOUNTER.create(host);
    fight.update(0, 0.016);
    assert.equal(host.spawned.length, 0, `${map} ${step}`);
  }
  assert.deepEqual(FROST_MANE_ENCOUNTER.preloadSpawns(refugeeAt(5), 'frost-ridge-road').map(s => s.key), ['frost-mane']);
  assert.deepEqual(FROST_MANE_ENCOUNTER.preloadSpawns(refugeeAt(6), 'refugee-camp'), []);
});
