import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GUILD_HUNTS,
  GUILD_HUNT_ID,
  GUILD_TOWN_ID,
  beginHunt,
  clearActiveHunt,
  collectDispatch,
  completeHunt,
  defaultGuildSave,
  guildBonuses,
  guildOpen,
  guildRankForXp,
  GUILD_INTRO,
  GUILD_RANK_XP,
  STAR_PRIZE,
  haulOf,
  huntLevel,
  rankPerkText,
  starText,
  memberCombatStats,
  parseGuild,
  recruitMember,
  serializeGuild,
  startDispatch,
  togglePartyMember,
  unlockOrEquipDecor,
  upgradeFacility,
} from '../src/story/guild.ts';
import { GUILD_DISPATCHES } from '../src/story/guildDispatch.ts';
import { DAYS_QUEST } from '../src/story/chapterFifteenSteps.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { GUILD_EXIT_SPOT, GUILD_MEMBER_SPOTS, GUILD_STATION_POS } from '../src/world/guildTown.ts';
import { GEAR } from '../src/items/equipment.ts';
import { HUNT, STAR } from '../src/combat/guildHunt.ts';
import { GUILD_HUNT_ENCOUNTER } from '../src/scenes/game/encounters/GuildHunt.ts';

test('길드 저장은 직렬화 왕복과 깨진 입력 복구를 보장한다', () => {
  const base = defaultGuildSave();
  assert.deepEqual(parseGuild(serializeGuild(base)), base);
  assert.deepEqual(parseGuild(null), base);
  assert.deepEqual(parseGuild('{not-json'), base);
  assert.deepEqual(parseGuild(JSON.stringify({ version: 99, resources: { wood: 999 } })), base);
  const repaired = parseGuild(JSON.stringify({
    version: 1,
    resources: { wood: -5, stone: 12.8, seal: 'oops' },
    facilities: { hall: 99, smithy: 0, quarters: 2, board: 1 },
    decor: { center: 'nonexistent', lamps: 'lamps-paper' },
    unlockedDecor: ['center-well', 'lamps-paper'],
    party: ['sed', 'lian', 'moa', 'sed'],
  }));
  assert.equal(repaired.resources.wood, 0);
  assert.equal(repaired.resources.stone, 12);
  assert.equal(repaired.facilities.hall, 3);
  assert.equal(repaired.facilities.smithy, 1);
  assert.equal(repaired.decor.center, 'center-well');
  assert.equal(repaired.decor.lamps, 'lamps-paper');
  assert.deepEqual(repaired.party, ['sed', 'lian']);
});

test('별채 길드 터는 15장 완료 뒤(또는 개발 옵션)에만 열린다', () => {
  assert.equal(guildOpen({}), false);
  assert.equal(guildOpen({ [DAYS_QUEST]: { status: 'active', step: 3, count: 0 } }), false);
  assert.equal(guildOpen({ [DAYS_QUEST]: { status: 'done', step: 4, count: 1 } }), true);
  assert.equal(guildOpen({}, true), true);
});

test('시설 증축과 꾸미기 해금·배치가 자원을 차감하고 보너스를 갱신한다', () => {
  const s0 = { ...defaultGuildSave(), resources: { wood: 200, stone: 200, seal: 20 } };
  const up = upgradeFacility(s0, 'smithy', 1000);
  assert.equal(up.ok, true);
  if (!up.ok) return;
  assert.equal(up.state.facilities.smithy, 2);
  assert.equal(guildBonuses(up.state).memberDamageMult, 1.2);
  assert.ok(up.goldDelta < 0);

  const dec = unlockOrEquipDecor(up.state, 'center', 'center-flowers', 500);
  assert.equal(dec.ok, true);
  if (!dec.ok) return;
  assert.equal(dec.state.decor.center, 'center-flowers');
  assert.ok(dec.state.unlockedDecor.includes('center-flowers'));

  // 다시 배치할 때는 비용 0
  const back = unlockOrEquipDecor(dec.state, 'center', 'center-well', 0);
  assert.equal(back.ok, true);
  if (!back.ok) return;
  assert.equal(back.goldDelta, 0);
  const reequip = unlockOrEquipDecor(back.state, 'center', 'center-flowers', 0);
  assert.equal(reequip.ok, true);
  if (!reequip.ok) return;
  assert.equal(reequip.goldDelta, 0);

  // 자원 부족 시 실패
  const poor = upgradeFacility({ ...defaultGuildSave(), resources: { wood: 0, stone: 0, seal: 0 } }, 'hall', 0);
  assert.equal(poor.ok, false);
});

test('길드원 영입 정원, 동행 2명 제한, 파견·동행 상호 배제를 지킨다', () => {
  let s = { ...defaultGuildSave(), resources: { wood: 500, stone: 500, seal: 30 } };
  const r1 = recruitMember(s, 'moa', 1000);
  assert.equal(r1.ok, true);
  if (!r1.ok) return;
  s = r1.state;
  // 동행이 이미 2명이므로 모아는 대기 상태
  assert.equal(s.party.length, 2);
  assert.equal(s.party.includes('moa'), false);

  // 회관 Lv.1에서 타비(Lv.2 필요) 영입 차단
  assert.equal(recruitMember(s, 'tabi', 1000).ok, false);

  // 동행 3명째 편성 차단
  assert.equal(togglePartyMember(s, 'moa').ok, false);

  // 모아가 대기 중일 때 1인 파견 출발
  const disp = startDispatch(s, GUILD_DISPATCHES[0].id, 1000);
  assert.equal(disp.ok, true);
  if (!disp.ok) return;
  s = disp.state;
  assert.equal(s.dispatches.length, 1);

  // 파견 중인 단원은 동행 편성 불가
  const out = togglePartyMember(s, 'sed');
  assert.equal(out.ok, true);
  if (!out.ok) return;
  assert.equal(togglePartyMember(out.state, 'moa').ok, false);

  // 시간 전 수령 불가, 완료 후 수령 가능
  const dId = s.dispatches[0].id;
  const endsAt = s.dispatches[0].endsAt;
  assert.equal(collectDispatch(s, dId, endsAt - 1).ok, false);
  const claimed = collectDispatch(s, dId, endsAt);
  assert.equal(claimed.ok, true);
  if (!claimed.ok) return;
  assert.equal(claimed.state.dispatches.length, 0);
  assert.ok(claimed.state.guildXp > 0);
  assert.ok((claimed.state.members.moa?.xp ?? 0) > 0);
});

test('동행 토벌 승리는 길드 전용 보상을 지급하고 첫 장신구는 한 번만 준다', () => {
  let s = defaultGuildSave();
  const hunt = GUILD_HUNTS[1]; // guild-bronze-crest
  assert.ok(hunt.reward.firstGear);
  assert.equal(GEAR[hunt.reward.firstGear].sellPrice, 0);

  const started = beginHunt(s, hunt.id);
  assert.equal(started.ok, true);
  if (!started.ok) return;
  const first = completeHunt(started.state, hunt.id);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.deepEqual(first.grantedGear, [hunt.reward.firstGear]);
  assert.equal(first.state.activeHunt, undefined);
  assert.ok(guildRankForXp(first.state.guildXp) >= 1);
  assert.ok(memberCombatStats(first.state, 'sed').damageScale >= 1);

  // 재클리어 시 같은 장신구 중복 지급 금지
  const second = completeHunt(first.state, hunt.id);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.grantedGear, undefined);
  assert.equal(clearActiveHunt({ ...second.state, activeHunt: hunt.id }).activeHunt, undefined);
});

test('별채 길드 터와 길드 토벌 터의 주요 지점은 모두 걸을 수 있다', () => {
  const town = MAPS[GUILD_TOWN_ID];
  const hunt = MAPS[GUILD_HUNT_ID];
  assert.equal(walkable(town, town.spawn.x, town.spawn.y), true);
  assert.equal(walkable(town, GUILD_EXIT_SPOT.x, GUILD_EXIT_SPOT.y), true);
  for (const [id, p] of Object.entries(GUILD_STATION_POS)) {
    assert.equal(walkable(town, p.x, p.y), true, `station ${id}`);
  }
  for (const [i, p] of GUILD_MEMBER_SPOTS.entries()) {
    assert.equal(walkable(town, p.x, p.y), true, `member spot ${i}`);
  }
  assert.equal(walkable(hunt, hunt.spawn.x, hunt.spawn.y), true);
});

test('파싱 시 존재하지 않는 장식·장신구 ID는 버린다', () => {
  const cleaned = parseGuild(JSON.stringify({
    version: 1,
    unlockedDecor: ['center-well', 'fake-decor'],
    decor: { center: 'fake-decor' },
    claimedGear: ['guild-bronze-crest', 'fake-gear', 'guild-bronze-crest'],
  }));
  assert.deepEqual(cleaned.unlockedDecor.includes('fake-decor'), false);
  assert.equal(cleaned.decor.center, 'center-well');
  assert.deepEqual(cleaned.claimedGear, ['guild-bronze-crest']);
});

test('길드 회관 Lv.3은 3개 파견을 동시에 운영·수령할 수 있다', () => {
  let s = {
    ...defaultGuildSave(),
    resources: { wood: 500, stone: 500, seal: 30 },
    facilities: { hall: 3, smithy: 1, quarters: 1, board: 2 },
    members: { sed: { xp: 0 }, lian: { xp: 0 }, moa: { xp: 0 }, garen: { xp: 0 } },
    party: [],
  };
  const d1 = startDispatch(s, GUILD_DISPATCHES[0].id, 1000, ['sed']);
  assert.equal(d1.ok, true); if (!d1.ok) return;
  const d2 = startDispatch(d1.state, GUILD_DISPATCHES[1].id, 2000, ['lian']);
  assert.equal(d2.ok, true); if (!d2.ok) return;
  const d3 = startDispatch(d2.state, GUILD_DISPATCHES[0].id, 3000, ['moa']);
  assert.equal(d3.ok, true); if (!d3.ok) return;
  assert.equal(d3.state.dispatches.length, 3);
  const lastId = d3.state.dispatches[2].id;
  const doneAt = d3.state.dispatches[2].endsAt;
  const collected = collectDispatch(d3.state, lastId, doneAt);
  assert.equal(collected.ok, true); if (!collected.ok) return;
  assert.equal(collected.state.dispatches.length, 2);
});

test('길드 토벌 적은 rewardless이고 kill 퀘스트 이벤트를 차단하며 승패 시 정리된다', () => {
  const foes = [];
  const vanished = [];
  let floor = 0;
  let result;
  let hp = 100;
  const saved = serializeGuild({ ...defaultGuildSave(), activeHunt: GUILD_HUNTS[0].id });
  const encounter = GUILD_HUNT_ENCOUNTER.create({
    mapId: GUILD_HUNT_ID,
    quests: () => ({}),
    hero: () => ({ x: 0, y: 0 }),
    heroAlive: () => true,
    arrived: () => true,
    holdSpawns: () => false,
    bossWarning: () => false,
    bossPresent: () => false,
    spawn: () => { throw new Error('unused'); },
    spawnStory: (key, x, y, level) => {
      const f = { kind: key, level, alive: true, rewardless: false, state: 'chase', character: { x, y, hp: 10, maxHp: 10 }, wake() {} };
      foes.push(f);
      return f;
    },
    fighting: f => f.alive,
    warnBoss: () => {},
    clearMapFoes: () => {},
    midBossAlive: () => false,
    cutscene: () => false,
    talking: () => false,
    arena: () => undefined,
    walkable: () => true,
    puddle: () => {},
    dust: () => {},
    shake: () => {},
    companionId: () => undefined,
    gardenSkills: () => undefined,
    callout: () => {},
    speak: () => {},
    traveling: () => false,
    heroDodging: () => false,
    stopHero: () => {},
    clearFoesExcept: () => {},
    vanish: f => { f.alive = false; vanished.push(f); },
    openArena: () => {},
    closeArena: () => {},
    liftArena: () => {},
    showWarning: () => {},
    updateWarning: () => {},
    hideWarning: () => {},
    hideBossBar: () => {},
    titleCard: () => {},
    holdoutBar: () => {},
    fightGuide: () => false,
    flash: () => {},
    record: () => {},
    reopenMap: () => {},
    startMistHoldout: () => undefined,
    failMistHoldout: () => {},
    releaseCocoons: () => {},
    heroHealth: () => ({ hp, maxHp: 100 }),
    setHeroFloor: v => { floor = v; },
    endBoss: () => {},
    fightOver: () => {},
    readSave: () => saved,
    writeSave: () => {},
    giveGear: () => {},
    standNpc: () => {},
    playScript: () => {},
    hurtCompanionIn: () => false,
    now: () => 1000,
    blizzard: () => undefined,
    swamp: () => undefined,
    sanctum: () => undefined,
    wagon: () => undefined,
    ward: () => undefined,
    shields: () => undefined,
    hill: () => undefined,
    mine: () => undefined,
    shutter: () => undefined,
    rescue: () => undefined,
    heroSwinging: () => false,
    allyBlow: () => {},
    turnTo: () => {},
    groundHit: () => false,
    placeHero: () => {},
    mindTrial: () => undefined,
    finishMindTrial: () => {},
    heroFinishing: () => false,
    finishGuildHunt: r => { result = r; return r.won ? 'win' : 'lose'; },
    heroLevel: () => 20,
    returnToGuildTown: () => {},
  });

  encounter.built?.();
  assert.equal(floor, 1);
  encounter.update?.(0, HUNT.startMs / 1000);
  encounter.update?.(16, 0.016);
  assert.ok(foes.length > 0);
  assert.equal(foes.every(f => f.rewardless === true), true);
  assert.equal(encounter.event?.({ type: 'kill', map: GUILD_HUNT_ID, monster: 'slime' }), true);
  assert.equal(encounter.event?.({ type: 'dodge' }), false);

  // 패배 시 남은 적 정리 및 false 반환
  hp = 1;
  encounter.update?.(1100, 0.016);
  assert.equal(result.won, false);
  assert.equal(vanished.length, foes.length);
  encounter.destroy?.();
  assert.equal(floor, 0);
});

test('동일 ms 파견 중복 ID 방지 및 returnSpot 비유한 좌표 차단·herb/resonance 왕복', () => {
  const s = {
    ...defaultGuildSave(),
    facilities: { hall: 2, smithy: 1, quarters: 1, board: 1 },
    members: { sed: { xp: 0 }, lian: { xp: 0 } },
    party: [],
  };
  const d1 = startDispatch(s, GUILD_DISPATCHES[0].id, 5000, ['sed']);
  assert.equal(d1.ok, true); if (!d1.ok) return;
  const d2 = startDispatch(d1.state, GUILD_DISPATCHES[0].id, 5000, ['lian']);
  assert.equal(d2.ok, true); if (!d2.ok) return;
  assert.notEqual(d2.state.dispatches[0].id, d2.state.dispatches[1].id);
  const c1 = collectDispatch(d2.state, d2.state.dispatches[0].id, d2.state.dispatches[0].endsAt);
  assert.equal(c1.ok, true); if (!c1.ok) return;
  assert.equal(c1.state.dispatches.length, 1);

  const badSpot = parseGuild('{"version":1,"returnSpot":{"map":"village","at":{"x":1e400,"y":100}}}');
  assert.equal(badSpot.returnSpot, undefined);

  const roundtrip = parseGuild(serializeGuild({
    ...defaultGuildSave(),
    returnSpot: { map: 'village', at: { x: 1000, y: 1120 }, hp: 85, herb: 24, resonance: 4500 },
  }));
  assert.deepEqual(roundtrip.returnSpot, { map: 'village', at: { x: 1000, y: 1120 }, hp: 85, herb: 24, resonance: 4500 });
});

test('토벌 적은 시온의 레벨을 따라 오르고, 낮은 레벨에서는 토벌의 가장 낮은 레벨에서 멈춘다', () => {
  for (const hunt of GUILD_HUNTS) {
    assert.equal(huntLevel(hunt, 1), hunt.minLevel);
    assert.equal(huntLevel(hunt, 50), 50 + hunt.edge);
  }
  const edges = [...GUILD_HUNTS].sort((a, b) => a.tier - b.tier).map(h => h.edge);
  assert.deepEqual(edges, [...edges].sort((a, b) => a - b), '등급이 높을수록 적도 세다');
});

test('길드 등급이 오르면 단원이 강해지고 목재·석재가 늘며, 승급한 때를 알린다', () => {
  const low = defaultGuildSave(), high = { ...low, guildXp: GUILD_RANK_XP[2] };
  const a = guildBonuses(low), b = guildBonuses(high);
  assert.ok(b.memberDamageMult > a.memberDamageMult && b.memberHpMult > a.memberHpMult);
  const { reward } = GUILD_HUNTS[0];
  assert.deepEqual(haulOf(reward, a), { wood: reward.wood, stone: reward.stone });
  assert.ok(haulOf(reward, b).wood > reward.wood);
  assert.match(rankPerkText(high.guildXp), /3등급/);
  const won = completeHunt({ ...low, guildXp: GUILD_RANK_XP[1] - 1 }, GUILD_HUNTS[0].id);
  assert.match(won.message, /2등급이 되었다/);
});

test('별은 모이고, 두 번째와 세 번째 별의 상은 처음 얻을 때 한 번만 준다', () => {
  const { id, reward } = GUILD_HUNTS[0];
  const first = completeHunt(defaultGuildSave(), id, { stars: STAR.win | STAR.feat, ms: 20000 });
  assert.equal(first.goldDelta, reward.gold + STAR_PRIZE.gold);
  assert.deepEqual(first.state.records[id], { stars: STAR.win | STAR.feat, bestMs: 20000 });
  assert.match(first.message, /★☆★/);
  const again = completeHunt(first.state, id, { stars: STAR.win | STAR.feat, ms: 25000 });
  assert.equal(again.goldDelta, reward.gold);
  assert.equal(again.state.records[id].bestMs, 20000, '느린 기록은 적지 않는다');
  const last = completeHunt(again.state, id, { stars: STAR.win | STAR.clean, ms: 15000 });
  assert.equal(last.goldDelta, reward.gold + STAR_PRIZE.gold);
  assert.deepEqual(last.state.records[id], { stars: 7, bestMs: 15000 });
  assert.match(last.message, /새 기록/);
  assert.deepEqual(parseGuild(serializeGuild(last.state)).records, last.state.records);
  assert.equal(starText(7), '★★★');
});

test('별이 없던 옛 저장은 이긴 토벌을 별 하나로 읽고, 이상한 기록은 버린다', () => {
  const [a, b] = GUILD_HUNTS;
  const old = JSON.parse(serializeGuild({ ...defaultGuildSave(), clearedHunts: [a.id] }));
  delete old.records;
  assert.deepEqual(parseGuild(JSON.stringify(old)).records, { [a.id]: { stars: STAR.win } });
  const odd = parseGuild(JSON.stringify({ ...old, records: { [b.id]: { stars: 999, bestMs: 'x' }, nope: { stars: 1 } } }));
  assert.deepEqual(odd.records, { [a.id]: { stars: 1 }, [b.id]: { stars: 7 } });
});

test('첫 이야기는 한 번만 들려주고, 이야기의 비밀을 말하지 않는다', () => {
  assert.equal(parseGuild(serializeGuild({ ...defaultGuildSave(), greeted: true })).greeted, true);
  assert.equal(defaultGuildSave().greeted, undefined);
  const text = GUILD_INTRO.map(l => l.text).join(' ');
  for (const word of ['이오르하', '눈물', '공허', '허무', '태초', '칸토르', '벨카', '본편']) assert.ok(!text.includes(word), word);
});
