import assert from 'node:assert/strict';
import test from 'node:test';
import { ART_RULES, ArtClock, GUILD_ARTS } from '../src/combat/guildArts.ts';
import { GuildArts } from '../src/scenes/game/systems/GuildArts.ts';
import { BOND_LEVELS, GUILD_BONDS } from '../src/story/guildBonds.ts';
import {
  GUILD_MEMBERS, GUILD_MEMBER_IDS, MAX_MEMBER_LEVEL, MEMBER_XP_PER_LEVEL, artLearned, defaultGuildSave, hearTalk, parseGuild, serializeGuild, waitingTalk,
} from '../src/story/guild.ts';

const xpAt = level => (level - 1) * MEMBER_XP_PER_LEVEL;
const withSed = member => ({ ...defaultGuildSave(), members: { sed: member, lian: { xp: 0 } } });

test('이야기는 레벨 3·6·10에 차례로 하나씩 열리고, 셋을 다 들어야 기술을 익힌다', () => {
  assert.ok(BOND_LEVELS.at(-1) <= MAX_MEMBER_LEVEL);
  assert.equal(waitingTalk(withSed({ xp: xpAt(3) - 1 }), 'sed'), undefined);
  assert.equal(waitingTalk(defaultGuildSave(), 'moa'), undefined, '합류하지 않은 사람');
  let state = withSed({ xp: xpAt(10) });
  for (const [i, answer] of [undefined, 1, undefined].entries()) {
    assert.equal(waitingTalk(state, 'sed'), i);
    assert.equal(artLearned(state, 'sed'), false);
    state = hearTalk(state, 'sed', answer);
  }
  assert.equal(waitingTalk(state, 'sed'), undefined);
  assert.equal(artLearned(state, 'sed'), true);
  assert.equal(hearTalk(state, 'sed'), state, '더 들을 이야기가 없다');
  assert.deepEqual(parseGuild(serializeGuild(state)).members.sed, { xp: xpAt(10), talks: 3, answer: 1 });
  assert.deepEqual(parseGuild(JSON.stringify({ ...state, members: { sed: { xp: 5, talks: 99, answer: 7 } } })).members.sed, { xp: 5, talks: 3 });
});

test('단원 여섯의 이야기는 모두 말이 있고, 둘째 이야기의 답이 셋째 이야기의 첫 줄을 바꾼다', () => {
  for (const id of GUILD_MEMBER_IDS) {
    const { talks, plain } = GUILD_BONDS[id], { name } = GUILD_MEMBERS[id];
    assert.equal(talks.length, BOND_LEVELS.length);
    assert.equal(new Set(plain).size, 4, id);
    assert.deepEqual(talks.map(t => !!t.ask), [false, true, false]);
    const [a, b] = [talks[2].lines(0), talks[2].lines(1)];
    assert.notEqual(a[0].text, b[0].text, id);
    assert.deepEqual(a.slice(1), b.slice(1));
    const said = [...talks.flatMap(t => t.lines(0)), ...b, ...talks[1].ask.answers.flatMap(x => x.reply)];
    for (const line of said) assert.ok(line.text && [name, '시온'].includes(line.speaker), `${id} ${line.speaker}`);
    const text = said.map(l => l.text).join(' ') + plain.join(' ');
    for (const word of ['이오르하', '눈물', '공허', '허무', '태초', '칸토르', '벨카', '계승자', '권능', '레벨', '스킬']) assert.ok(!text.includes(word), `${id} ${word}`);
  }
});

test('기술은 저마다 다른 신호에 나가고, 쉬는 동안에는 다시 나가지 않는다', () => {
  assert.equal(new Set(GUILD_MEMBER_IDS.map(id => GUILD_ARTS[id].cue)).size, GUILD_MEMBER_IDS.length);
  const clock = new ArtClock(), { cooldownMs, delayMs } = GUILD_ARTS.lian;
  clock.cue('parry', 0, ['sed', 'lian'], 'foe');
  assert.deepEqual(clock.due(delayMs - 1), []);
  assert.deepEqual(clock.due(delayMs).map(p => [p.id, p.foe]), [['lian', 'foe']]);
  clock.cue('parry', cooldownMs - 1, ['lian'], 'foe');
  assert.deepEqual(clock.due(1e6), []);
  clock.cue('parry', cooldownMs, ['lian'], 'foe');
  clock.giveBack('lian');
  clock.cue('parry', cooldownMs, ['lian'], 'foe');
  assert.equal(clock.due(1e6).length, 2, '쓰지 못했으면 바로 다시 쓸 수 있다');
});

/** 기술이 부르는 것을 적어 두는 가짜 싸움터 */
function field(foes, hero = { x: 0, y: 0, hp: 100, maxHp: 100 }) {
  const log = [], npcs = {};
  const enemies = foes.map(f => ({
    untouchable: false, elite: false, ...f, character: { x: f.x, y: f.y, alive: f.alive ?? true, knockback: { set(x, y) { enemies.push; log.push(['push', f.name, Math.round(x), Math.round(y)]); } } },
    interrupt(_now, ms) { log.push(['hold', f.name, ms]); },
  }));
  const host = {
    hero, enemies,
    artist: id => npcs[id] ??= { id, x: -80, y: 0, placeAt(x, y) { log.push(['run', Math.round(x), Math.round(y)]); } },
    strike: (id, enemy, scale) => log.push(['strike', id, enemies.indexOf(enemy), scale]),
    shoot: (id, enemy, scale) => log.push(['shoot', id, enemies.indexOf(enemy), scale]),
    draw: (npc, enemy) => log.push(['draw', npc.id, enemies.indexOf(enemy)]),
    ward: () => log.push(['ward']), rally: () => log.push(['rally']),
    canStand: () => true, popup: (_x, _y, text) => log.push(['popup', text]), dust() {},
  };
  const arts = new GuildArts(host);
  const fire = (cue, id, foe, now = 0) => { arts.cue(cue, now, [id], foe); arts.update(now + 1000, [id]); return log.splice(0); };
  return { arts, enemies, hero, log, fire };
}

test('세드 「버팀목」: 체력이 낮아지면 가까운 적의 눈을 끌고 시온에게 막을 씌운다', () => {
  const f = field([{ name: 'near', x: 100, y: 0 }, { name: 'far', x: 900, y: 0 }]);
  f.arts.update(0, ['sed']);
  assert.deepEqual(f.log, []);
  f.hero.hp = 100 * ART_RULES.prop.at;
  f.arts.update(16, ['sed']);
  assert.deepEqual(f.log.splice(0), [['draw', 'sed', 0], ['ward'], ['popup', '버팀목']]);
  f.arts.update(GUILD_ARTS.sed.cooldownMs, ['sed']);
  assert.deepEqual(f.log, [], '쉬는 동안에는 나가지 않는다');
  f.arts.update(GUILD_ARTS.sed.cooldownMs + 100, ['sed']);
  assert.deepEqual(f.log.splice(0).at(-1), ['popup', '버팀목'], '쉬는 시간이 끝났을 때 아직 낮으면 다시 붙는다');
  f.hero.hp = 100;
  f.arts.update(GUILD_ARTS.sed.cooldownMs * 3, ['sed']);
  assert.deepEqual(f.log, []);
});

test('리안·모아·가렌·타비·헤인의 기술', () => {
  const f = field([{ name: 'a', x: 100, y: 0 }, { name: 'b', x: 250, y: 0 }, { name: 'elite', x: 200, y: 0, elite: true }]);
  const [a] = f.enemies;
  assert.deepEqual(f.fire('parry', 'lian', a), [['shoot', 'lian', 0, ART_RULES.shot.scale], ['popup', '겨눈 한 발']]);
  const burst = f.fire('ward', 'moa');
  assert.ok(burst.some(([k, n, x]) => k === 'push' && n === 'a' && x > 0), '시온에게서 멀어지는 쪽으로');
  assert.ok(!burst.some(([k, n]) => k === 'push' && n === 'elite'), '정예는 밀리지 않는다');
  const gather = f.fire('dodge', 'garen', a);
  assert.ok(gather.some(([k, n, x]) => k === 'push' && n === 'b' && x < 0), '헛발 디딘 적 쪽으로');
  assert.ok(!gather.some(([, n]) => n === 'a'));
  const follow = f.fire('finisher', 'tabi');
  assert.deepEqual(follow, [['run', 100 + ART_RULES.follow.behind, 0], ['strike', 'tabi', 0, ART_RULES.follow.scale], ['popup', '따라 베기']]);
  assert.deepEqual(f.fire('kill', 'hein'), [['rally'], ['popup', '몰아쳐라']]);
});

test('벨 적이 없으면 기술은 나가지 않고, 쉬는 시간도 물리지 않는다', () => {
  const f = field([]);
  assert.deepEqual(f.fire('finisher', 'tabi'), []);
  f.enemies.push({ untouchable: false, elite: false, character: { x: 50, y: 0, alive: true, knockback: { set() {} } }, interrupt() {} });
  assert.equal(f.fire('finisher', 'tabi', undefined, 10).length, 3);
});
