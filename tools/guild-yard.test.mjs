// 길드 3단계: 습격의 밤의 등불 규칙, 흉내 내는 자 토벌의 셈, 마당에서 하는 일(허수아비, 모닥불 이야기, 텃밭, 새 이야기)
import assert from 'node:assert/strict';
import test from 'node:test';
import { DRILL, DrillRun } from '../src/combat/dummyDrill.ts';
import { GuildHuntRun, HUNT, NO_HELP, STAR } from '../src/combat/guildHunt.ts';
import {
  GUILD_HUNT_ID, GUILD_MEMBERS, GUILD_MEMBER_IDS, GUILD_NIGHT_ID, GUILD_RANK_XP, PATCH, beginHunt, completeHunt, defaultGuildSave, defeatText, findDecorOption, findHunt,
  hearHearthTale, hearYardTale, huntCrew, huntMap, membersAtHome, nextHearthTale, parseGuild, patchStage, raidHelp, recordDrill, serializeGuild, tendPatch, unlockOrEquipDecor, waitingYardTale,
} from '../src/story/guild.ts';
import { HEARTH_QUIET, HEARTH_TALES, YARD_TALES } from '../src/story/guildTales.ts';
import { GUILD_DECOR_POS, GUILD_CENTER } from '../src/world/guildTown.ts';

const RAID = findHunt('h6-raid-night'), MIMIC = findHunt('h7-step-mimic');
const all = Object.fromEntries(GUILD_MEMBER_IDS.map(id => [id, { xp: 0 }]));
const grown = (rank, extra = {}) => ({ ...defaultGuildSave(), guildXp: GUILD_RANK_XP[rank - 1], members: all, ...extra });
const out = (...memberIds) => ({ id: memberIds.join(), missionId: 'd1-timber', memberIds, endsAt: 9e15 });
const FAR = { x: 900, y: 0 }, AWAY = { x: 0, y: 900 };
const night = (help = NO_HELP) => {
  const run = new GuildHuntRun(RAID.goal, RAID.waves.length, help);
  const step = (ms, foes = [FAR], hero = AWAY) => run.step(ms, { hero, hp: 100, foes });
  step(HUNT.startMs);
  for (let ms = 0; ms < help.omenMs + 100; ms += 50) step(50, []);
  return { run, step };
};

test('습격의 밤: 물어뜯긴 등불은 꺼지고, 곁에 서면 다시 켜지며, 넷이 다 꺼지면 진다', () => {
  const { run, step } = night(), [lamp] = RAID.goal.lamps, kinds = [];
  const spend = (ms, ...args) => { for (let t = 0; t < ms; t += 50) kinds.push(...step(50, ...args).map(e => e.kind)); };
  spend(HUNT.lamp.snuffMs * 0.3, [lamp]);
  assert.ok(run.lamps[0] < 1 && run.lamps[0] > 0);
  spend(3000, [lamp]);
  assert.ok(kinds.includes('pot'), '대장간의 불 항아리가 한 번 떼어 낸다');
  spend(HUNT.lamp.snuffMs, [lamp]);
  assert.ok(kinds.includes('snuffed'));
  assert.ok(run.lamps[0] <= 0);
  spend(NO_HELP.relightMs + 100, [FAR], lamp);
  assert.ok(kinds.includes('relit'));
  assert.equal(run.lamps[0], 1);
  assert.equal(run.result, undefined);
  spend(20000, RAID.goal.lamps);
  assert.equal(run.result.won, false);
  assert.equal(run.result.why, 'dark');
});

test('시온이 등불 곁에 있으면 적은 등불을 물어뜯지 못한다', () => {
  const { run, step } = night(), [lamp] = RAID.goal.lamps;
  for (let t = 0; t < 8000; t += 50) step(50, [{ x: lamp.x + 40, y: lamp.y }], lamp);
  assert.equal(run.lamps[0], 1);
});

test('네 무리를 막으면 이기고, 꺼진 등불이 하나까지면 셋째 별을 준다', () => {
  const run = new GuildHuntRun(RAID.goal, RAID.waves.length), waves = [];
  let omens = 0;
  for (let t = 0; t < 120000 && !run.result; t += 50) {
    for (const event of run.step(50, { hero: AWAY, hp: 100, foes: [] })) { if (event.kind === 'wave') waves.push(event.wave); if (event.kind === 'omen') omens++; }
  }
  assert.deepEqual(waves, [0, 1, 2, 3]);
  assert.equal(omens, 4, '무리마다 오는 쪽을 먼저 알린다');
  assert.equal(run.result.won, true);
  assert.equal(run.result.stars, STAR.win | STAR.clean | STAR.feat);
});

test('시설을 올릴수록 습격의 밤이 쉬워지고, 등불 자리는 마당에 세운 기둥과 같다', () => {
  const at = lv => raidHelp({ facilities: { hall: lv, smithy: lv, quarters: lv, board: lv } });
  for (const key of ['relightMs', 'potMs', 'recoverScale']) assert.ok(at(1)[key] > at(2)[key] && at(2)[key] > at(3)[key], key);
  assert.ok(at(1).omenMs < at(2).omenMs && at(2).omenMs < at(3).omenMs);
  assert.deepEqual(RAID.goal.lamps.map(p => ({ x: p.x + GUILD_CENTER.x, y: p.y + GUILD_CENTER.y })), GUILD_DECOR_POS.lamps.map(({ x, y }) => ({ x, y })));
});

test('습격의 밤은 3등급, 흉내 내는 자는 5등급부터. 밤에는 남은 단원 모두가, 보스에는 시온 혼자 선다', () => {
  assert.equal(beginHunt(grown(2), RAID.id).ok, false);
  assert.equal(beginHunt(grown(3), RAID.id).ok, true);
  assert.equal(beginHunt(grown(4), MIMIC.id).ok, false);
  assert.equal(beginHunt(grown(5), MIMIC.id).ok, true);
  assert.equal(huntMap(RAID), GUILD_NIGHT_ID);
  assert.equal(huntMap(MIMIC), GUILD_HUNT_ID);
  const away = grown(3, { party: ['sed'], dispatches: [{ id: 'a', missionId: 'd1-logging', memberIds: ['tabi'], endsAt: 1 }] });
  assert.deepEqual(huntCrew(away, RAID), GUILD_MEMBER_IDS.filter(id => id !== 'tabi'));
  assert.deepEqual(huntCrew(away, MIMIC), []);
});

test('토벌로만 얻는 장식은 살 수 없고, 처음 이기면 얻는다', () => {
  for (const [slot, id, hunt] of [['lamps', 'lamps-watch', RAID], ['center', 'center-bell', MIMIC]]) {
    assert.equal(findDecorOption(slot, id).prize, hunt.id);
    const rich = grown(5, { resources: { wood: 900, stone: 900, seal: 90 } });
    assert.equal(unlockOrEquipDecor(rich, slot, id, 9999).ok, false);
    const won = completeHunt(beginHunt(rich, hunt.id).state, hunt.id, { stars: STAR.win, ms: 1000 });
    assert.ok(won.state.unlockedDecor.includes(id));
    assert.equal(unlockOrEquipDecor(won.state, slot, id, 0).ok, true);
  }
});

test('흉내 내는 자: 나타난 뒤 쓰러지면 이기고, 셋을 모두 맞받은 것이 세 번이면 셋째 별을 준다', () => {
  const sight = leader => ({ hero: AWAY, hp: 100, foes: [], leader });
  for (const [answers, feat] of [[2, 0], [3, STAR.feat]]) {
    const run = new GuildHuntRun(MIMIC.goal, 0);
    for (let t = 0; t < 5000; t += 50) run.step(50, sight(undefined));
    assert.equal(run.result, undefined, '나타나기 전에는 끝나지 않는다');
    run.step(50, sight(0.5));
    for (let i = 0; i < answers; i++) run.answered();
    run.step(50, sight(0));
    assert.equal(run.result.stars & STAR.feat, feat);
  }
});

test('허수아비는 처음 벤 때부터 15초를 재고, 베지 않거나 멀어지면 그만둔다', () => {
  const run = new DrillRun();
  assert.equal(run.step(3000, 0, 50), undefined);
  run.step(16, 40, 50);
  run.step(16, 60, 50);
  assert.equal(run.step(DRILL.ms, 0, 50), 'done');
  assert.deepEqual([run.damage, run.hits], [100, 2]);
  assert.equal(new DrillRun().step(DRILL.idleMs, 0, 50), 'quit');
  assert.equal(new DrillRun().step(16, 0, DRILL.leave + 1), 'quit');
  const first = recordDrill(defaultGuildSave(), { damage: 100, hits: 2 });
  assert.equal(first.fresh, true);
  assert.equal(recordDrill(first.state, { damage: 90, hits: 9 }).fresh, false);
  assert.deepEqual(parseGuild(serializeGuild(first.state)).drill, { damage: 100, hits: 2 });
});

test('텃밭은 한 시간에 익고, 거두면 한 번만 얻는다', () => {
  const t0 = 1_800_000_000_000, sown = tendPatch(grown(1), t0);
  assert.equal(patchStage(sown.state, t0), 0);
  assert.equal(patchStage(sown.state, t0 - 9999), 0, '시계를 되돌려도 자라지 않는다');
  assert.equal(tendPatch(sown.state, t0 + PATCH.growMs / 2).ok, false);
  const again = parseGuild(serializeGuild(sown.state)), reaped = tendPatch(again, t0 + PATCH.growMs);
  assert.equal(reaped.goldDelta, PATCH.gold);
  assert.equal(reaped.state.members.sed.xp, PATCH.memberXp);
  assert.equal(patchStage(reaped.state, t0 + PATCH.growMs), undefined);
});

test('모닥불 이야기는 일을 마칠 때마다 하나씩, 듣지 않은 것부터 나온다', () => {
  let state = grown(3, { members: Object.fromEntries(GUILD_MEMBER_IDS.map(id => [id, { xp: 0, talks: 3 }])) });
  const seen = [];
  for (let i = 0; i < HEARTH_TALES.length; i++) {
    const tale = nextHearthTale(state);
    seen.push(tale.id);
    state = hearHearthTale(state, tale.id);
    assert.equal(nextHearthTale(state), undefined, '연달아 들을 수는 없다');
    state = completeHunt(beginHunt(state, 'h1-beast-den').ok ? beginHunt(state, 'h1-beast-den').state : state, RAID.id, { stars: 1, ms: 1 }).state;
  }
  assert.equal(new Set(seen).size, HEARTH_TALES.length);
  assert.equal(nextHearthTale(state).id, seen[0], '다 들었으면 가장 오래전에 들은 것');
  const few = { ...defaultGuildSave() };
  const tale = nextHearthTale(few);
  assert.ok(!tale || tale.who.every(id => few.members[id]));
});

test('모닥불 이야기는 그 일을 단원에게 직접 들은 뒤에, 마당에 있는 사람끼리만 나온다', () => {
  const open = state => {
    const ids = [];
    for (let s = state; ;) {
      const tale = nextHearthTale(s);
      if (ids.includes(tale.id)) return ids;
      ids.push(tale.id);
      s = { ...hearHearthTale(s, tale.id), hearth: { heard: [...ids], fresh: true } };
    }
  };
  const knowing = talks => grown(3, { members: Object.fromEntries(GUILD_MEMBER_IDS.map(id => [id, { xp: 0, talks }])) });
  assert.deepEqual(open(grown(3)), ['salt', 'dishes', 'bandage', 'lantern']);
  assert.ok(['sneeze', 'stars'].every(id => open(knowing(1)).includes(id)));
  assert.ok(['bakery', 'drumstick'].every(id => !open(knowing(1)).includes(id) && open(knowing(2)).includes(id)));
  assert.ok(!open({ ...knowing(2), dispatches: [out('sed')] }).includes('drumstick'), '세드가 파견 중이면 세드가 언급되는 모닥불 이야기도 나오지 않는다');
  assert.deepEqual(open({ ...grown(3), dispatches: [out('sed')] }), ['dishes']);
});

test('파견 나간 단원은 마당에 없다: 새 이야기는 기다리고, 밤은 둘이 남아야 지키고, 수프도 못 먹는다', () => {
  const gone = grown(5, { party: [], dispatches: [out('sed', 'garen')] });
  assert.deepEqual(membersAtHome(gone), ['lian', 'moa', 'tabi', 'hein']);
  assert.equal(waitingYardTale(gone), undefined);
  assert.equal(beginHunt(gone, RAID.id).ok, true);
  const last = { ...gone, dispatches: [out('sed', 'garen'), out('lian', 'moa', 'hein')] };
  assert.match(beginHunt(last, RAID.id).reason, /모자랍니다/);
  const reaped = tendPatch({ ...gone, plantedAt: 1 }, 1 + PATCH.growMs);
  assert.equal(reaped.state.members.sed.xp, 0);
  assert.equal(reaped.state.members.lian.xp, PATCH.memberXp);
  assert.match(reaped.message, /마당에 있는 사람끼리/);
});

test('졌을 때의 글에는 그때 길드에 있는 사람만 나온다', () => {
  const all = grown(5), gone = { ...all, dispatches: [out('sed')] }, H1 = findHunt('h1-pond-slimes');
  assert.match(defeatText(all, MIMIC, 'down'), /세드와 리안/);
  assert.doesNotMatch(defeatText(gone, MIMIC, 'down'), /세드/);
  assert.match(defeatText({ ...all, dispatches: [out(...GUILD_MEMBER_IDS)] }, MIMIC, 'down'), /혼자/);
  assert.match(defeatText({ ...all, party: [] }, H1, 'down'), /혼자/);
  assert.match(defeatText({ ...all, party: ['moa'] }, H1, 'down'), /함께 싸운 단원/);
});

test('등급이 오르면 마당에서 새 이야기를 한 번씩 듣는다', () => {
  assert.equal(waitingYardTale(grown(2)), undefined);
  const three = grown(3);
  assert.equal(waitingYardTale(three), 'raid');
  const heard = parseGuild(serializeGuild(hearYardTale(three, 'raid')));
  assert.equal(waitingYardTale(heard), undefined);
  assert.equal(waitingYardTale({ ...heard, guildXp: GUILD_RANK_XP[4] }), 'mimic');
});

test('마당의 이야기에는 밝히지 않은 말이 없고, 말하는 사람은 시온과 단원뿐이다', () => {
  const names = new Set(['시온', ...GUILD_MEMBER_IDS.map(id => GUILD_MEMBERS[id].name)]);
  const lines = [...Object.values(YARD_TALES).flat(), ...HEARTH_TALES.flatMap(t => t.lines)];
  for (const { speaker, text } of lines) {
    assert.ok(names.has(speaker), speaker);
    assert.doesNotMatch(text, /이오르하|균열|공허|태초|눈물|허무|칸토르|벨카|권능/, text);
  }
  for (const { who, lines } of HEARTH_TALES) for (const { speaker } of lines) assert.ok(speaker === '시온' || who.some(id => GUILD_MEMBERS[id].name === speaker), speaker);
  assert.ok(HEARTH_QUIET.length > 0);
});
