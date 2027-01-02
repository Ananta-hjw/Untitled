import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GREAT, GUILD_DISPATCHES, MEMBER_TRAITS, ROAD_EVENTS, TRAIT_LABEL, canAnswer, isGreat, missingTraits, roadEvent,
} from '../src/story/guildDispatch.ts';
import {
  FIERCE, GUILD_HUNTS, GUILD_MEMBER_IDS, GUILD_RANK_XP, GUILD_TRADES, RANK_GIFTS, beginHunt, canGoFierce, clearActiveHunt, collectDispatch, completeHunt,
  defaultGuildSave, dispatchNews, giftOpen, huntLevel, huntReward, parseGuild, partyCap, serializeGuild, startDispatch, togglePartyMember, tradeResources,
} from '../src/story/guild.ts';

const everyone = Object.fromEntries(GUILD_MEMBER_IDS.map(id => [id, { xp: 0 }]));
const grown = (rank, more = {}) => ({
  ...defaultGuildSave(), guildXp: GUILD_RANK_XP[rank - 1], members: everyone, facilities: { hall: 3, smithy: 1, quarters: 1, board: 3 }, ...more,
});

test('특기 여섯을 두 사람씩 나눠 가지고, 어느 파견이든 보낼 수 있는 인원으로 대성공할 수 있다', () => {
  for (const trait of Object.keys(TRAIT_LABEL)) assert.equal(GUILD_MEMBER_IDS.filter(id => MEMBER_TRAITS[id].includes(trait)).length, 2, trait);
  const teams = size => size === 0 ? [[]] : teams(size - 1).flatMap(t => GUILD_MEMBER_IDS.filter(id => !t.includes(id)).map(id => [...t, id]));
  for (const mission of GUILD_DISPATCHES) assert.ok(teams(mission.memberCount).some(team => isGreat(mission, team)), mission.id);
  const [timber] = GUILD_DISPATCHES;
  assert.deepEqual(missingTraits(timber, ['lian']), ['strength']);
  assert.equal(isGreat(timber, []), false);
});

test('길에서 생기는 일마다 아무나 고를 수 있는 답이 있고, 어느 답이든 얻는 것만 있다', () => {
  for (const { id } of GUILD_DISPATCHES) {
    assert.ok(ROAD_EVENTS[id].length >= 2, id);
    for (const event of ROAD_EVENTS[id]) {
      assert.equal(canAnswer(event.answers.find(a => !a.needs), []), true);
      for (const { label, result, gain } of event.answers) {
        assert.ok(label && result);
        const values = Object.values(gain);
        assert.ok(values.length && values.every(v => v > 0), `${event.id} ${label}`);
      }
    }
  }
  const d = { id: 'd1-timber-123', missionId: 'd1-timber' };
  assert.equal(roadEvent(d), roadEvent({ ...d }));
  const seen = new Set(Array.from({ length: 40 }, (_, i) => roadEvent({ id: `d1-timber-${1000 + i * 37}`, missionId: 'd1-timber' }).id));
  assert.equal(seen.size, ROAD_EVENTS['d1-timber'].length, '여러 번 보내면 모두 만난다');
});

test('특기가 맞으면 대성공이고, 동행하던 단원을 보내면 동행에서 빠지며, 고른 답만큼 더 얻는다', () => {
  const [timber] = GUILD_DISPATCHES;
  const gained = member => {
    const sent = startDispatch({ ...defaultGuildSave(), resources: { wood: 0, stone: 0, seal: 0 } }, timber.id, 1000, [member]);
    assert.equal(sent.ok, true);
    assert.equal(sent.state.party.includes(member), false);
    assert.equal(startDispatch(sent.state, timber.id, 2000, [member]).ok, false, '나가 있는 사람은 또 보낼 수 없다');
    const [d] = sent.state.dispatches, event = roadEvent(d);
    const locked = event.answers.findIndex(a => !canAnswer(a, d.memberIds));
    if (locked >= 0) assert.equal(collectDispatch(sent.state, d.id, d.endsAt, locked).ok, false);
    assert.equal(collectDispatch(sent.state, d.id, d.endsAt, 9).ok, false);
    const pick = event.answers.findIndex(a => !a.needs), home = collectDispatch(sent.state, d.id, d.endsAt, pick), { gain } = event.answers[pick];
    assert.equal(home.state.members[member].xp, timber.reward.memberXp + (gain.memberXp ?? 0));
    return { wood: home.state.resources.wood - (gain.wood ?? 0), seal: home.state.resources.seal, gold: home.goldDelta - (gain.gold ?? 0), message: home.message };
  };
  const plain = gained('lian'), great = gained('sed');
  assert.deepEqual([plain.wood, plain.seal, plain.gold], [timber.reward.wood, 0, timber.reward.gold]);
  assert.deepEqual([great.wood, great.seal, great.gold], [timber.reward.wood * GREAT.haul, GREAT.seal, Math.round(timber.reward.gold * GREAT.haul)]);
  assert.match(great.message, /대성공/);
});

test('돌아온 파견의 소식은 한 번만 전하고, 다시 켜도 되풀이하지 않는다', () => {
  const { state } = startDispatch(defaultGuildSave(), 'd1-timber', 1000, ['sed']), { endsAt } = state.dispatches[0];
  assert.equal(dispatchNews(state, endsAt - 1), undefined);
  const news = dispatchNews(state, endsAt);
  assert.match(news.text, /목재 채벌 의뢰.*세드/);
  assert.equal(dispatchNews(parseGuild(serializeGuild(news.state)), endsAt + 1), undefined);
});

test('등급마다 새로 열린다: 물물교환, 거친 의뢰와 습격의 밤, 동행 셋째 자리, 먼 골짜기의 부탁과 흉내 내는 자', () => {
  assert.deepEqual(RANK_GIFTS.map(g => g.rank), [2, 3, 3, 4, 5, 5]);
  for (const { id, rank } of RANK_GIFTS) {
    assert.equal(giftOpen(grown(rank - 1), id), false, id);
    assert.equal(giftOpen(grown(rank), id), true, id);
  }
  // 물물교환: 어느 길로 돌려도 늘어나지 않는다.
  const rich = { resources: { wood: 300, stone: 300, seal: 30 } };
  assert.equal(tradeResources(grown(1, rich), 'wood-stone').ok, false);
  assert.deepEqual(tradeResources(grown(2, rich), 'wood-stone').state.resources, { wood: 270, stone: 320, seal: 30 });
  const worth = r => (r.wood ?? 0) + (r.stone ?? 0) + (r.seal ?? 0) * 45;
  for (const { id, give, get } of GUILD_TRADES) assert.ok(worth(get) < worth(give), id);
  // 셋째 자리
  const two = grown(3, { party: ['sed', 'lian'] }), three = { ...two, guildXp: GUILD_RANK_XP[3] };
  assert.deepEqual([partyCap(two), partyCap(three)], [2, 3]);
  assert.equal(togglePartyMember(two, 'moa').ok, false);
  const full = togglePartyMember(three, 'moa').state;
  assert.deepEqual(parseGuild(serializeGuild(full)).party, ['sed', 'lian', 'moa']);
  // 먼 길
  const team = ['garen', 'tabi', 'hein'];
  assert.equal(startDispatch(grown(4), 'd5-far-road', 0, team).ok, false);
  assert.equal(startDispatch(grown(5), 'd5-far-road', 0, team).ok, true);
});

test('거친 의뢰는 한 번 이긴 토벌만 나설 수 있고, 적이 세고 보상이 크며, 첫 승리의 상은 한 번뿐이다', () => {
  const [hunt] = GUILD_HUNTS, fresh = grown(3);
  assert.equal(beginHunt(fresh, hunt.id, true).ok, false);
  const won = completeHunt(beginHunt(fresh, hunt.id).state, hunt.id, { stars: 1, ms: 40000 }).state;
  assert.equal(canGoFierce(won, hunt.id), true);
  const out = beginHunt(won, hunt.id, true).state;
  assert.equal(parseGuild(serializeGuild(out)).activeFierce, true);
  assert.equal(clearActiveHunt(out).activeFierce, undefined);
  assert.equal(beginHunt(out, hunt.id).state.activeFierce, undefined, '보통 의뢰로 다시 나서면 지워진다');
  assert.equal(huntLevel(hunt, 40, true), huntLevel(hunt, 40) + FIERCE.levels);
  const reward = huntReward(hunt, true);
  assert.ok(reward.gold > hunt.reward.gold);
  const first = completeHunt(out, hunt.id, { stars: 1, ms: 40000 });
  assert.equal(first.goldDelta, reward.gold + FIERCE.prize.gold);
  assert.equal(first.state.activeFierce, undefined);
  assert.equal(parseGuild(serializeGuild(first.state)).records[hunt.id].fierce, true);
  assert.equal(completeHunt(beginHunt(first.state, hunt.id, true).state, hunt.id, { stars: 1, ms: 40000 }).goldDelta, reward.gold);
  assert.equal(completeHunt(beginHunt(first.state, hunt.id).state, hunt.id, { stars: 1, ms: 40000 }).state.records[hunt.id].fierce, true);
});
