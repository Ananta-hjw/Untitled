// 12장 싸움 사건 둘의 흐름 (scenes/game/encounters/TwoGaps.ts, BountyHunt.ts): 잃는 것 없는 재도전과 현상금 조건.
import assert from 'node:assert/strict';
import test from 'node:test';
import { TWO_GAPS_WAVES } from '../src/combat/twoGaps.ts';
import { BOUNTY_HUNT_ENCOUNTER } from '../src/scenes/game/encounters/BountyHunt.ts';
import { TWO_GAPS_ENCOUNTER } from '../src/scenes/game/encounters/TwoGaps.ts';
import { BOUNTY_BY_ID, BOUNTY_SAVE_KEY, parseBountySave } from '../src/story/bounties.ts';
import { ROSTER_QUEST, TOKEN_QUEST } from '../src/story/chapterTwelveSteps.ts';
import { GRABEN_CAMP, GRABEN_CAMP_REST_AT, TWO_GAPS_ARENA } from '../src/world/grabenCamp.ts';
import { ROLLING_SLOPE_ENCOUNTER } from '../src/scenes/game/encounters/RollingSlope.ts';
import { GULLY_QUEST } from '../src/story/chapterSixteenSteps.ts';
import { DRY_GULLY, SLOPE_FIELD, SLOPE_RETRY } from '../src/world/dryGully.ts';
import { PLATEAU_FOOT } from '../src/world/plateauFoot.ts';

function fakeHost(mapId, quests) {
  const host = {
    mapId, log: [], callouts: [], foes: [], floor: 0, hp: 300, saves: {}, recorded: [],
    at: { x: TWO_GAPS_ARENA.x, y: TWO_GAPS_ARENA.y },
    quests: () => quests,
    hero: () => host.at,
    heroAlive: () => true,
    talking: () => false, cutscene: () => false, traveling: () => false,
    fightGuide: () => false,
    heroHealth: () => ({ hp: host.hp, maxHp: 300 }),
    setHeroFloor: hp => { host.floor = hp; },
    healHero: () => { host.hp = 300; },
    placeHero: at => { host.at = { ...at }; },
    clearMapFoes: () => {}, closeArena: () => {}, hideBossBar: () => {}, holdoutBar: () => {}, dust: () => {}, shake: () => {},
    openArena: (arena, clearPeople) => host.log.push(`open ${clearPeople ? 'cleared' : 'kept'}`),
    liftArena: () => host.log.push('lift'),
    vanish: enemy => { enemy.character.alive = false; },
    fighting: enemy => enemy.character.alive,
    spawnStory: (key, x, y, level) => {
      const enemy = {
        key, level, lastStrikeAt: undefined, wake() {}, setContactRule() {},
        character: { x, y, alive: true, hp: 100, maxHp: 100, setScale() {}, sprite: { useBountyArt(id) { this.bountyArt = id; } } },
      };
      host.foes.push(enemy);
      return enemy;
    },
    callout: text => host.callouts.push(text),
    record: event => host.recorded.push(event),
    readSave: key => host.saves[key] ?? null,
    writeSave: (key, value) => { host.saves[key] = value; },
  };
  return host;
}

test('두 군데의 틈: 체력이 바닥나도 쓰러지지 않고, 잃는 것 없이 모닥불 곁에서 다시 한다', () => {
  const host = fakeHost(GRABEN_CAMP, { [ROSTER_QUEST]: { status: 'active', count: 0, step: 4 } });
  const gaps = TWO_GAPS_ENCOUNTER.create(host);
  gaps.update(0);
  assert.deepEqual([!!gaps.run, host.floor, host.log], [true, 1, ['open cleared']]);
  gaps.update(800);
  assert.equal(host.foes.length, TWO_GAPS_WAVES[0].length);
  host.hp = 1;
  gaps.update(900);
  assert.equal(gaps.run, undefined);
  assert.deepEqual([host.floor, host.hp, host.at], [0, 300, { ...GRABEN_CAMP_REST_AT }]);
  assert.ok(host.foes.every(e => !e.character.alive));
  assert.match(host.callouts.at(-1), /잃은 것은 없다/);
  // 모닥불 곁은 결계 밖이라 준비가 되면 다시 들어가 시작한다
  gaps.update(1000);
  assert.equal(gaps.run, undefined);
  host.at = { x: TWO_GAPS_ARENA.x, y: TWO_GAPS_ARENA.y };
  gaps.update(1100);
  assert.deepEqual([!!gaps.run, host.floor], [true, 1]);
});

test('두 군데의 틈: 세 물결을 막으면 기록하고 체력 바닥을 걷는다', () => {
  const host = fakeHost(GRABEN_CAMP, { [ROSTER_QUEST]: { status: 'active', count: 0, step: 4 } });
  const gaps = TWO_GAPS_ENCOUNTER.create(host);
  for (let now = 0; now < 20_000 && host.recorded.length === 0; now += 100) {
    gaps.update(now);
    for (const e of host.foes) e.character.alive = false;
  }
  assert.deepEqual(host.recorded, [{ type: 'kill', map: GRABEN_CAMP, encounter: 'two-gaps' }]);
  assert.equal(host.floor, 0);
});

function hunt(id) {
  const host = fakeHost(BOUNTY_BY_ID[id].map, { [TOKEN_QUEST]: { status: 'done', count: 1, step: 4 } });
  host.saves[BOUNTY_SAVE_KEY] = JSON.stringify({ status: { [id]: 'accepted' }, badgeClaimed: false });
  const encounter = BOUNTY_HUNT_ENCOUNTER.create(host);
  encounter.built();
  host.at = { x: host.foes[0].character.x, y: host.foes[0].character.y };
  encounter.update(0);
  return { host, encounter, foe: host.foes[0], status: () => parseBountySave(host.readSave(BOUNTY_SAVE_KEY)).status[id] };
}

test('현상금: 조건을 못 채우고 쓰러뜨린 마물은 이번 방문에 다시 나오지 않고, 다시 오면 나온다', () => {
  const { host, encounter, foe, status } = hunt('ash-pack-alpha');
  assert.equal(host.mapId, PLATEAU_FOOT);
  assert.equal(foe.character.sprite.bountyArt, 'ash-pack-alpha');
  foe.character.alive = false;
  encounter.update(1000);
  assert.equal(status(), 'accepted');
  encounter.questsChanged();
  assert.equal(host.foes.length, 1);
  const again = BOUNTY_HUNT_ENCOUNTER.create(host);
  again.built();
  assert.equal(host.foes.length, 2);
});

test('현상금: 그 마물의 공격을 받아 낸 패링만 조건으로 센다', () => {
  const other = hunt('ash-pack-alpha');
  other.encounter.event({ type: 'parry' });   // 곁의 다른 적을 받아쳤다
  other.foe.character.alive = false;
  other.encounter.update(1000);
  assert.equal(other.status(), 'accepted');

  const own = hunt('ash-pack-alpha');
  own.foe.lastStrikeAt = 900;
  own.encounter.event({ type: 'parry' });
  own.foe.character.alive = false;
  own.encounter.update(1000);
  assert.equal(own.status(), 'ready');
});

test('구르는 비탈: 떼가 몰려오는 동안만 출구가 막히고, 무릎을 꿇고 내려오면 나갈 수 있다', () => {
  const host = fakeHost(DRY_GULLY, { [GULLY_QUEST]: { status: 'active', count: 0, step: 4 } });
  const slope = ROLLING_SLOPE_ENCOUNTER.create(host);
  host.at = { ...SLOPE_RETRY };
  slope.update(0);
  assert.equal(slope.exitBlock(), undefined, '비탈에 오르기 전');
  host.at = { x: SLOPE_FIELD.x, y: SLOPE_FIELD.y };
  slope.update(100);
  assert.match(slope.exitBlock(), /끝까지 버티자/);
  host.hp = 1;
  slope.update(200);
  assert.deepEqual([host.at, host.hp, slope.exitBlock()], [{ ...SLOPE_RETRY }, 300, undefined]);
});
