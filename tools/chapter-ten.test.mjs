// 10장 「불타는 협곡」 (docs/story-part2.md 제10장): 퀘스트, 사람의 자리, 퍼즐, 장면 전환, 2부 끝 카드.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { CHAPTER_CARD_IDS, chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import { lineaPose } from '../src/story/chapterOne.ts';
import * as ten from '../src/story/chapterTen.ts';
import { wardNight } from '../src/story/chapterTenSteps.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterThreeKillCounts, chapterThreeSpawns } from '../src/story/chapterThree.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { FIELD_COLS, FIELD_CUTS, FIELD_ROWS, FireBreak, HOLDING_CUTS } from '../src/story/fireBreak.ts';
import { LUGGAGE, LUGGAGE_OWNERS, LUGGAGE_REFUSALS } from '../src/story/lostLuggage.ts';
import { MatchPuzzle } from '../src/story/matchPuzzle.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { storyRestart } from '../src/story/restPoints.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { completionScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { SEAT_DONE, SEAT_ITEMS, SEAT_PLACES } from '../src/story/windowSeat.ts';
import { HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM, HOSPICE_WARD } from '../src/world/hospiceRooms.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { KARGAS_ARENA, PILGRIM_GORGE, WHITE_SPRING_ROAD } from '../src/world/pilgrimGorge.ts';
import { insideArena } from '../src/combat/bossArena.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const EMBERS = quest('gorge-embers'), WARD = quest('white-ward'), LUGGAGE_SUB = quest('lost-luggage');
const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step, count = 0) => ({ ...before(q), [q.id]: { status: 'active', count, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(WARD) + 1).map(q => [q.id, doneOf(q)]));
const sub = (step, status = 'active') => ({ ...DONE, 'lost-luggage': { status, count: status === 'done' ? 1 : 0, step } });
const EVERY = [...EMBERS.steps.map((_, i) => at(EMBERS, i)), ...WARD.steps.map((_, i) => at(WARD, i)), DONE];
const HOME = ['white-spring-town', 'white-spring-hospice', HOSPICE_WARD, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM];
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('10장 메인 둘은 9장 뒤에 이어지고, 작은 단락과 일지가 맞고, 승급·물약은 주지 않는다', () => {
  assert.equal(EMBERS.requires, 'pilgrim-lower-road');
  assert.equal(WARD.requires, 'gorge-embers');
  assert.deepEqual([EMBERS.steps.length, WARD.steps.length], [8, 10]);
  assert.deepEqual([LUGGAGE_SUB.main, LUGGAGE_SUB.closesAt], [undefined, undefined], '서브는 놓칠 수 없다');
  for (const q of [EMBERS, WARD]) {
    assert.ok(q.main);
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
  }
  for (const q of [EMBERS, WARD, LUGGAGE_SUB]) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
});

test('말할 사람은 단계마다 그 맵에 서 있고, 곁에 설 수 있으며, 다른 사람과 겹치지 않는다', () => {
  const check = (q, state, step, i) => {
    const all = people(state, step.map), person = all.find(n => n.id === step.npc), map = MAPS[step.map];
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    const x = person.x + (person.talkOffset?.x ?? 0), y = person.y + (typeof person.talkOffset === 'number' ? person.talkOffset : person.talkOffset?.y ?? 0);
    assert.ok([[0, 80], [80, 0], [-80, 0], [0, -80], [0, 100]].some(([dx, dy]) => walkable(map, x + dx, y + dy)), `${q.id} ${i} ${step.npc} 곁에 설 수 없다`);
    for (const other of all) if (other !== person) assert.ok(apart(other, person) > 90, `${q.id} ${i} ${step.npc} ↔ ${other.id} ${apart(other, person)}`);
  };
  for (const q of [EMBERS, WARD]) q.steps.forEach((step, i) => { if (step.event === 'talk') check(q, at(q, i), step, i); });
  LUGGAGE_SUB.steps.forEach((step, i) => { if (step.event === 'talk') check(LUGGAGE_SUB, sub(i), step, i); });
});

test('살펴볼 자리는 단계마다 하나씩 뜨고, 걸어가 닿을 수 있고, 이름이 있다', () => {
  const check = (q, state, step, i) => {
    const spots = chapterTwoSpots(state, step.map).filter(s => s.id === `story-${step.spot}`);
    assert.equal(spots.length, 1, `${q.id} ${i} ${step.spot}`);
    const [spot] = spots, map = MAPS[step.map];
    let reachable = false;
    for (let a = 0; a < 16; a++) for (const r of [0, 30, 55]) reachable ||= walkable(map, spot.x + Math.cos(a / 8 * Math.PI) * r, spot.y + Math.sin(a / 8 * Math.PI) * r);
    assert.ok(reachable, `${step.spot}에 닿을 수 없다`);
    assert.notEqual(storySpotLabel(spot.id).text, '◆ 살펴보기', step.spot);
  };
  for (const q of [EMBERS, WARD]) q.steps.forEach((step, i) => { if (step.event === 'inspect') check(q, at(q, i), step, i); });
  LUGGAGE_SUB.steps.forEach((step, i) => { if (step.event === 'inspect') check(LUGGAGE_SUB, sub(i), step, i); });
});

test('리네아·미렐·원장·사제는 어느 단계에서도 한 곳에만 있고, 길 떠난 리네아는 로웬의 침상 자세를 쓰지 않는다', () => {
  const maps = ['village', 'village-north', 'in-linea', 'east-bank', PILGRIM_GORGE, 'lily-pilgrim-road', ...HOME];
  EVERY.forEach((state, i) => {
    for (const id of ['linea', 'mirel', 'lily-abbess', 'lily-priest', 'gorge-pilgrim', 'gorge-grandma']) {
      const here = maps.filter(map => people(state, map).some(n => n.id === id));
      assert.ok(here.length <= 1, `${i} ${id}: ${here}`);
    }
  });
  assert.equal(lineaPose(at(EMBERS, 3)), undefined);
  assert.equal(lineaPose(at(WARD, 1)), undefined);
  assert.deepEqual([4, 5, 9].map(i => lineaPose(at(WARD, i))), ['unconscious', 'awake', 'awake']);
  assert.equal(lineaPose(DONE), 'awake', '떠나기 전까지 병상의 리네아에게 말을 걸 수 있다');
  assert.ok(chapterTwoDialogue('linea', DONE)?.length);
});

test('불길은 네 번이면 끊을 수 있고, 엉뚱하게 베면 수레 쪽에 닿거나 낫질이 다한다', () => {
  const field = new FireBreak();
  const results = HOLDING_CUTS.map(({ col, row }) => field.cut(col, row));
  assert.deepEqual(results, ['cut', 'cut', 'cut', 'held']);
  assert.equal(field.next().length, 0);
  assert.equal(field.cut(6, 0), 'nothing', '끊은 뒤에는 더 베지 않는다');
  field.reset();
  assert.deepEqual([field.left, field.held, field.at(0, 1), field.at(1, 2)], [FIELD_CUTS, false, 'fire', 'stone']);
  assert.equal(field.cut(0, 1), 'nothing', '불은 벨 수 없다');
  assert.equal(field.cut(1, 2), 'nothing', '돌바닥은 벨 것이 없다');
  let last;
  for (let row = 0; row < FIELD_ROWS && last !== 'reached' && last !== 'spent'; row++) last = field.cut(FIELD_COLS - 1, row);
  assert.ok(['reached', 'spent'].includes(last), last);
});

test('풀밭과 바깥 자리는 걸을 수 있고, 불길 앞의 살펴볼 자리는 풀밭 밖에 있다', () => {
  const map = MAPS[PILGRIM_GORGE], { left, top, width, height } = ten.FIRE_FIELD_AT;
  for (let col = 0; col < FIELD_COLS; col++) for (let row = 0; row < FIELD_ROWS; row++) {
    assert.ok(walkable(map, left + (col + 0.5) * width, top + (row + 0.5) * height), `${col},${row}`);
  }
  const [spot] = chapterTwoSpots(at(EMBERS, 1), PILGRIM_GORGE).filter(s => s.id === ten.FIRE_BREAK_ID);
  assert.ok(spot.x > left + width * FIELD_COLS);
});

test('물건 맞히기는 틀려도 그대로 있고, 차례로 다 맞히면 끝난다', () => {
  for (const [items, places] of [[SEAT_ITEMS, SEAT_PLACES.map(p => p.id)], [LUGGAGE, LUGGAGE_OWNERS.map(o => o.id)]]) {
    const puzzle = new MatchPuzzle(items, places);
    for (const item of items) {
      const wrong = places.find(p => p !== item.answer);
      assert.equal(puzzle.place(wrong), false);
      assert.equal(puzzle.current, item);
      assert.equal(puzzle.place(item.answer), true);
    }
    assert.ok(puzzle.done);
    assert.equal(puzzle.misses, items.length);
    assert.equal(new Set(items.map(i => i.answer)).size, items.length, '답이 겹치지 않는다');
  }
  for (const item of SEAT_ITEMS) assert.equal(item.wrong[item.answer], undefined, item.id);
  assert.deepEqual(Object.keys(LUGGAGE_REFUSALS).sort(), LUGGAGE_OWNERS.map(o => o.id).sort());
});

test('연기 속 늑대 셋만 세고, 이미 쫓은 만큼은 다시 나오지 않는다', () => {
  const state = at(EMBERS, 3);
  assert.equal(chapterThreeSpawns(state, PILGRIM_GORGE).length, 3);
  assert.equal(chapterThreeSpawns(at(EMBERS, 3, 2), PILGRIM_GORGE).length, 1);
  assert.equal(chapterThreeKillCounts(state, PILGRIM_GORGE, 'ember-wolf', false), false);
  assert.equal(chapterThreeKillCounts(state, PILGRIM_GORGE, 'ember-wolf', true), true);
  const boss = recordEvent(at(EMBERS, 5), { type: 'kill', map: PILGRIM_GORGE, monster: 'kargas', encounter: 'kargas' });
  assert.equal(boss.state[EMBERS.id].step, 6);
});

test('쓰러지면 협곡 안에서 일어나고, 그 자리는 카르가스의 결계 밖이다', () => {
  const early = storyRestart(at(EMBERS, 1)), late = storyRestart(at(EMBERS, 5));
  assert.equal(early.map, PILGRIM_GORGE);
  assert.ok(early.at.x > ten.FIRE_FIELD_AT.left + 700);
  assert.equal(insideArena(KARGAS_ARENA, late.at.x, late.at.y), false);
  assert.ok(walkable(MAPS[PILGRIM_GORGE], late.at.x, late.at.y));
  assert.equal(storyRestart(at(WARD, 2)), undefined);
});

test('협곡과 성읍은 길목으로 오가고, 닿는 자리는 반대쪽 길목 밖이다', () => {
  const { TOWN_TO_GORGE, GORGE_TO_TOWN } = ten;
  assert.equal(TOWN_TO_GORGE.enter.to, PILGRIM_GORGE);
  assert.equal(GORGE_TO_TOWN.to, 'white-spring-town');
  assert.ok(apart(TOWN_TO_GORGE.enter.at, WHITE_SPRING_ROAD) > WHITE_SPRING_ROAD.radius);
  assert.ok(apart(GORGE_TO_TOWN.at, TOWN_TO_GORGE) > TOWN_TO_GORGE.radius);
  for (const [map, p] of [[PILGRIM_GORGE, TOWN_TO_GORGE.enter.at], ['white-spring-town', GORGE_TO_TOWN.at], ['white-spring-town', ten.TOWN_ARRIVAL], ['white-spring-hospice', ten.YARD_ARRIVAL], [HOSPICE_WARD, ten.WARD_AT_NIGHT]]) {
    assert.ok(walkable(MAPS[map], p.x, p.y), `${map} ${p.x},${p.y}`);
  }
});

test('단계가 끝나면 서문 → 마당 → 그날 밤 → 새벽으로 넘어가고, 밤에는 병실을 떠나지 못한다', () => {
  assert.equal(completionScenes(EMBERS)[0].map, 'white-spring-town');
  const next = i => { const step = WARD.steps[i], result = talkTo(step.npc, at(WARD, i)); return talkStepScenes(result, result.state, step.map)[0]?.map; };
  assert.deepEqual([0, 1, 3, 4, 7].map(next), ['white-spring-hospice', HOSPICE_WARD, HOSPICE_WARD, undefined, undefined]);
  const end = completionScenes(WARD);
  assert.match(end[0].text, /2부 끝/);
  assert.equal(end[1].map, HOSPICE_WARD);
  assert.deepEqual([2, 3, 4].map(i => wardNight(at(WARD, i))), [true, true, false]);
  assert.equal(shadeFor(at(WARD, 2), HOSPICE_WARD, true), 'ferry-night-indoor');
  assert.equal(shadeFor(at(WARD, 5), HOSPICE_WARD, true), undefined);
  // 떠나기 전날 밤은 화면 전환이 밤으로 넘긴다: 병실을 나갔다 오면 낮이다.
  assert.equal(end[1].caption.night, true);
  assert.equal(shadeFor(DONE, HOSPICE_WARD, true, true), 'ferry-night-indoor');
  for (const map of [HOSPICE_WARD, HOSPICE_HERB_ROOM]) assert.equal(shadeFor(DONE, map, true), undefined, map);
  for (const to of [HOSPICE_PRAYER_ROOM, 'white-spring-hospice']) {
    assert.ok(doorLock(at(WARD, 2), HOSPICE_WARD, to)?.callout, to);
    assert.equal(doorLock(at(WARD, 5), HOSPICE_WARD, to), undefined, to);
  }
  assert.equal(doorLock(at(WARD, 2), HOSPICE_WARD, HOSPICE_HERB_ROOM), undefined, '샘물을 뜨러 약초실에는 간다');
});

test('10장을 마치면 2부 끝 카드가 2부를 돌아본다', () => {
  assert.ok(CHAPTER_CARD_IDS.includes('end-10'));
  assert.ok(reachedChapterCards(at(EMBERS, 0), () => true).includes('start-10'));
  assert.ok(!reachedChapterCards(at(WARD, 9), () => true).includes('end-10'));
  assert.ok(reachedChapterCards(DONE, () => true).includes('end-10'));
  const card = chapterCardView('end-10', { quests: DONE, bramCrest: false });
  assert.match(card.heading, /제2부 끝/);
  assert.match(card.title, /귀환과 흰 수레/);
  assert.equal(card.recap.length, 5);
});

test('서브 「주인 잃은 짐」은 메인 1을 마치면 성읍에서 받고 처음부터 끝까지 이어진다', () => {
  assert.equal(talkTo('gorge-pilgrim', at(EMBERS, 6))?.accepted, undefined);
  assert.equal(talkTo('gorge-pilgrim', DONE)?.accepted?.id, 'lost-luggage');
  let state = sub(0);
  for (const step of LUGGAGE_SUB.steps.slice(0, 4)) state = recordEvent(state, { type: 'inspect', spot: step.spot, map: step.map }).state;
  assert.equal(talkTo('gorge-pilgrim', state).completed.id, 'lost-luggage');
});

test('10장의 글은 금지된 말을 쓰지 않고, 사람마다 말투가 앞 장과 같다', () => {
  const quests = [EMBERS, WARD, LUGGAGE_SUB];
  const lines = quests.flatMap(q => [q.offer, q.reminder, q.done, ...q.steps.map(s => s.lines ?? []), ...Object.values(q.remindersByStep ?? {}).flat().map(r => r.lines)].flat());
  const states = [...EVERY, ...[0, 1, 2, 3, 4].map(i => sub(i)), sub(4, 'done')];
  const talk = ['gorge-pilgrim', 'gorge-grandma', 'cart-driver', 'lily-priest', 'linea', 'mirel', 'lily-abbess', 'hospice-examiner'].flatMap(id => states.flatMap(s => ten.chapterTenDialogue(id, s) ?? []));
  const all = [...lines, ...talk, ...Object.values(ten.CHAPTER_TEN_INSPECTIONS).flat(), ...ten.KARGAS_MEETING, ...SEAT_ITEMS.flatMap(i => i.fits), ...SEAT_DONE, ...LUGGAGE.flatMap(b => [...b.found, ...b.returned])];
  const text = all.map(l => `${l.speaker} ${l.text}`).join('\n') + quests.map(q => JSON.stringify(QUEST_JOURNAL[q.id])).join('\n') + SEAT_ITEMS.map(i => JSON.stringify(i)).join('\n');
  assert.doesNotMatch(text, /이오르하|균열|공허|태초|눈물|허무|볼가르|드라칸|루미에라/);
  const said = who => all.filter(l => l.speaker === who).map(l => l.text).join('\n');
  assert.doesNotMatch(said('순례 사제'), /니다|십시오|니까/);
  assert.doesNotMatch(said('미렐'), /니다|십시오/);
  assert.doesNotMatch(said('수레 몰이꾼'), /니다|해요/);
});

/** 말을 걸었을 때 들리는 말: 퀘스트의 말이 먼저, 없으면 평소 말 */
const heard = (npc, state) => (talkTo(npc, state)?.lines ?? chapterTwoDialogue(npc, state) ?? []).map(l => l.text).join('\n');

test('「주인 잃은 짐」: 찾는 동안에는 자리를, 셋을 다 찾으면 주인의 실마리를 말한다', () => {
  for (const step of [0, 1, 2]) {
    assert.match(heard('gorge-pilgrim', sub(step)), /탄 수레 곁/, `${step}`);
    assert.doesNotMatch(heard('gorge-pilgrim', sub(step)), /파란 물/, `${step}`);
  }
  assert.match(heard('gorge-pilgrim', sub(3)), /손톱 밑에 파란 물/);
  assert.doesNotMatch(heard('gorge-pilgrim', sub(3)), /탄 수레 곁/);
  for (const npc of ['gorge-grandma', 'cart-driver']) assert.ok(heard(npc, sub(3)), npc);
  assert.match(heard('gorge-pilgrim', sub(4, 'done')), /문 색깔/);
});

test('의뢰인의 말이 단계를 따라간다: 협곡의 사제와 병실 밖의 미렐', () => {
  assert.match(heard('lily-priest', at(EMBERS, 0)), /바람이 이쪽으로/);
  assert.match(heard('lily-priest', at(EMBERS, 4)), /세고 있다오/);
  assert.match(heard('mirel', at(WARD, 1)), /곁에 있어 주세요/);
  for (const step of [6, 7, 8]) assert.match(heard('mirel', at(WARD, step)), /두 그릇/, `${step}`);
  assert.match(heard('mirel', DONE), /반은요/);
});

test('리네아가 자리를 잡으면 로웬과 나루, 줄 선 순례자까지 그 소식에 맞는 말을 한다', () => {
  // 권하는 의뢰의 말에 가려지지 않게 서브는 모두 마친 것으로 둔다.
  const subs = Object.fromEntries(QUESTS.filter(q => !q.main).map(q => [q.id, doneOf(q)]));
  const home = ['serena', 'eila', 'ruan', 'teon', 'herman', 'doran', 'rosetta', 'merina', 'rick', 'evan'];
  for (const npc of home) {
    const before = heard(npc, { ...at(WARD, 6), ...subs }), after = heard(npc, { ...at(WARD, 7), ...subs });
    assert.ok(after, npc);
    assert.notEqual(after, before, npc);
    assert.equal(heard(npc, { ...DONE, ...subs }), after, npc);
  }
  for (const npc of ['hospice-patient-a', 'hospice-patient-b', 'hospice-patient-c']) {
    assert.match(heard(npc, at(EMBERS, 2)), /데려온다지요/, npc);
    for (const state of [at(WARD, 1), at(WARD, 5), DONE]) assert.doesNotMatch(heard(npc, state), /데려온다지요/, npc);
  }
});

test('10장 병실: 잠든 리네아·밤 이전 원장과 수사는 앞선 시점의 말을 하지 않는다', () => {
  assert.match(heard('linea', at(WARD, 4)), /깊이 잠들어/);
  assert.doesNotMatch(heard('linea', at(WARD, 4)), /안 떨려/);
  for (const step of [0, 1]) assert.doesNotMatch(heard('lily-abbess', at(WARD, step)), /밤을 꼬박 새웠/, `${step}`);
  assert.doesNotMatch(heard('hospice-examiner', at(WARD, 0)), /그 아가씨는 좀 어떻습니까/);
});

test('10장 신규 NPC 3인의 전용 초상화와 병실 새벽 미렐의 간호 자세가 연결되어 있다', () => {
  const chars = new URL('../src/assets/characters/', import.meta.url);
  for (const id of ['gorge-pilgrim', 'gorge-grandma', 'cart-driver']) {
    assert.ok(existsSync(new URL(`${id}/dialogue-768.png`, chars)), `${id} portrait file`);
  }
  assert.equal(ten.smokePilgrim('테스트').portrait, 'gorge-pilgrim');
  assert.equal(ten.smokeGrandma('테스트').portrait, 'gorge-grandma');
  assert.equal(LUGGAGE_REFUSALS['gorge-pilgrim'].portrait, 'gorge-pilgrim');
  assert.equal(LUGGAGE_REFUSALS['gorge-grandma'].portrait, 'gorge-grandma');
  assert.equal(LUGGAGE_REFUSALS['cart-driver'].portrait, 'cart-driver');
  const mirelInWard = people(at(WARD, 4), HOSPICE_WARD).find(n => n.id === 'mirel');
  assert.equal(mirelInWard?.storyAction, 'ward-care');
});
