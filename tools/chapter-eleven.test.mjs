// 11장 「법이 새겨진 도시」 (docs/story-part3.md 제11장): 퀘스트, 사람의 자리, 퍼즐, 장면 전환, 장 끝 카드.
import assert from 'node:assert/strict';
import test from 'node:test';
import { insideArena } from '../src/combat/bossArena.ts';
import { SHIELD_LINE } from '../src/combat/shieldLine.ts';
import { WARD } from '../src/combat/wardVisitor.ts';
import { titleResume } from '../src/scenes/game/startMap.ts';
import { CHAPTER_CARD_IDS, chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import * as eleven from '../src/story/chapterEleven.ts';
import { chapterCanTalk, chapterNpcs, lineaPose } from '../src/story/chapterOne.ts';
import { chapterThreeKillCounts, chapterThreeSpawns, guestCompanion } from '../src/story/chapterThree.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { GATE_ARTICLES, GATE_HINT } from '../src/story/gateArticles.ts';
import { MatchPuzzle } from '../src/story/matchPuzzle.ts';
import { BOARD, MIRRORS, MIRROR_ROCKS } from '../src/story/mirrorSignal.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { REST_POINTS, storyRestart } from '../src/story/restPoints.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { LETTER_STONES, STONES_DONE, STONE_SLOTS, STONE_WRONG, stoneText } from '../src/story/stoneLetters.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { completionScenes, inspectScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { BARRACKS_REST_SPOT, GRABEN, GRABEN_BARRACKS } from '../src/world/graben.ts';
import { HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM, HOSPICE_WARD } from '../src/world/hospiceRooms.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { MIRROR_FIELD, PLATEAU_FOOT, SHIELD_ARENA } from '../src/world/plateauFoot.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const VISITOR = quest('ward-visitor'), PATROL = quest('wall-patrol'), GATE = quest('carved-gate'), REPLY = quest('grandma-reply');
const MAINS = [VISITOR, PATROL, GATE];
const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step, count = 0) => ({ ...before(q), [q.id]: { status: 'active', count, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(GATE) + 1).map(q => [q.id, doneOf(q)]));
const sub = (step, base = DONE) => ({ ...base, 'lost-luggage': doneOf(quest('lost-luggage')), 'grandma-reply': { status: 'active', count: 0, step } });
const EVERY = [...MAINS.flatMap(q => q.steps.map((_, i) => at(q, i))), DONE];
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const spokenBy = q => [...q.offer, ...q.reminder, ...q.done, ...Object.values(q.remindersByStep ?? {}).flat().flatMap(r => r.lines), ...(q.steps ?? []).flatMap(s => s.lines ?? [])];

test('11장 메인 셋은 10장 뒤에 이어지고, 작은 단락과 일지가 맞고, 승급·물약은 주지 않는다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['white-ward', 'ward-visitor', 'wall-patrol']);
  assert.deepEqual(MAINS.map(q => q.steps.length), [6, 9, 4]);
  assert.deepEqual([REPLY.main, REPLY.closesAt], [undefined, undefined], '서브는 놓칠 수 없다');
  for (const q of MAINS) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
    assert.equal(q.steps.at(-1).event, 'talk', `${q.id}: 마지막은 사람과 이야기해야 끝난다`);
  }
  for (const q of [...MAINS, REPLY]) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
});

test('말할 사람은 단계마다 그 맵에 서 있고, 곁에 설 수 있으며, 다른 사람과 겹치지 않는다', () => {
  const check = (q, state, step, i) => {
    const all = people(state, step.map), person = all.find(n => n.id === step.npc), map = MAPS[step.map];
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    const spot = { x: person.x + (person.talkOffsetX ?? 0), y: person.y + (person.talkOffset ?? 0) };
    const reachable = [0, 45, 90, 135, 180, 225, 270, 315].some(a => walkable(map, spot.x + 80 * Math.cos(a * Math.PI / 180), spot.y + 60 * Math.sin(a * Math.PI / 180)));
    assert.ok(reachable, `${q.id} ${i} 곁에 설 자리`);
    for (const other of all) if (other !== person) assert.ok(apart(person, other) > 90, `${q.id} ${i}: ${person.id} - ${other.id}`);
  };
  for (const q of MAINS) q.steps.forEach((step, i) => { if (step.event === 'talk') check(q, at(q, i), step, i); });
  REPLY.steps.forEach((step, i) => { if (step.event === 'talk') check(REPLY, sub(i), step, i); });
  assert.ok(people(sub(0), 'white-spring-town').some(n => n.id === 'gorge-grandma'));
});

test('어느 단계에서도 한 맵에 같은 사람이 둘 서지 않고, 하얀 샘의 사람은 한 곳에만 있다', () => {
  const home = ['white-spring-town', 'white-spring-hospice', HOSPICE_WARD, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM];
  for (const state of EVERY) {
    for (const map of [...home, 'pilgrim-gorge', PLATEAU_FOOT, GRABEN, GRABEN_BARRACKS]) {
      const ids = people(state, map).map(n => n.id);
      assert.equal(new Set(ids).size, ids.length, `${map}: ${ids}`);
    }
    for (const id of ['mirel', 'linea', 'lumiera', 'lily-abbess']) {
      assert.ok(home.filter(map => people(state, map).some(n => n.id === id)).length <= 1, id);
    }
  }
  assert.ok(people(DONE, HOSPICE_WARD).some(n => n.id === 'linea'), '리네아는 병실에 남는다');
});

test('살펴볼 자리는 단계마다 하나씩 뜨고, 걸어가 닿을 수 있고, 이름이 있다', () => {
  const check = (q, state, step, i) => {
    const spot = chapterTwoSpots(state, step.map).find(s => s.id === `story-${step.spot}`);
    assert.ok(spot, `${q.id} ${i} ${step.spot}`);
    const label = storySpotLabel(spot.id);
    assert.notEqual(label.text, '◆ 살펴보기', spot.id);
    assert.equal(label.color, q.main ? '#ffd23f' : '#8cf29e', spot.id);
    const map = MAPS[step.map];
    assert.ok([0, 60, 120, 180, 240, 300].some(a => walkable(map, spot.x + 60 * Math.cos(a * Math.PI / 180), spot.y + 45 * Math.sin(a * Math.PI / 180))), spot.id);
  };
  for (const q of MAINS) q.steps.forEach((step, i) => { if (step.event === 'inspect') check(q, at(q, i), step, i); });
  check(REPLY, sub(1), REPLY.steps[1], 1);
});

test('메인 1: 밤에는 병실이 어둡고 병실과 약초실만 오가며, 리네아는 새벽까지 잠들어 있다', () => {
  for (const step of [1, 2]) {
    const state = at(VISITOR, step);
    assert.equal(shadeFor(state, HOSPICE_WARD, true), 'ferry-night-indoor');
    assert.ok(doorLock(state, HOSPICE_WARD, 'white-spring-hospice'));
    assert.ok(doorLock(state, HOSPICE_WARD, HOSPICE_PRAYER_ROOM));
    assert.equal(doorLock(state, HOSPICE_WARD, HOSPICE_HERB_ROOM), undefined);
    assert.equal(titleResume(state, null, true)?.map, HOSPICE_WARD);
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(step => lineaPose(at(VISITOR, step))), ['awake', 'unconscious', 'unconscious', 'unconscious', 'unconscious', 'awake']);
  // 잠든 1~4단계에 리네아를 살펴보면 8장 대사로 빠지지 않고 수면 지문이 나온다
  for (const step of [1, 2, 3, 4]) {
    const state = at(VISITOR, step);
    assert.equal(chapterCanTalk('linea', state), false);
    const asleepLine = chapterTwoDialogue('linea', state);
    assert.match(asleepLine?.[0]?.text ?? '', /고르게 숨을 쉰다/);
  }
  assert.equal(doorLock(at(VISITOR, 4), HOSPICE_WARD, HOSPICE_PRAYER_ROOM), undefined);
  assert.ok(people(at(VISITOR, 2), HOSPICE_WARD).some(n => n.id === 'lumiera'));
  const prayerAngel = people(at(VISITOR, 4), HOSPICE_PRAYER_ROOM).find(n => n.id === 'lumiera');
  assert.equal(prayerAngel?.name, '천사', '자기소개 전에는 천사로 보인다');
  assert.match(VISITOR.steps[4].lines[0].text, /루미에라/, '기도실 첫 마디에서 이름을 밝힌다');
  assert.equal(people(at(PATROL, 3), PLATEAU_FOOT).find(n => n.id === 'iris')?.name, '정찰병');
  assert.equal(people(at(PATROL, 4), PLATEAU_FOOT).find(n => n.id === 'iris')?.name, '이리스');
  assert.doesNotMatch(chapterTwoDialogue('graben-gatekeeper', at(GATE, 2))?.[0]?.text ?? '', /절고/);
  assert.match(chapterTwoDialogue('graben-gatekeeper', DONE)?.[0]?.text ?? '', /절고/);
  assert.ok(walkable(MAPS[HOSPICE_WARD], WARD.start.x, WARD.start.y), '밀려난 자리에 설 수 있다');
  const asleep = talkTo('linea', at(VISITOR, 0));
  assert.equal(talkStepScenes(asleep, asleep.state)[0]?.map, HOSPICE_WARD);
});

test('메인 3: 숙소의 첫 밤에는 문이 닫혀 있고, 아침이 되면 드나든다', () => {
  assert.match(doorLock(at(GATE, 3), GRABEN_BARRACKS, GRABEN)?.callout ?? '', /밤이 깊었다/);
  assert.equal(doorLock(at(GATE, 2), GRABEN_BARRACKS, GRABEN), undefined);
  assert.equal(doorLock(DONE, GRABEN_BARRACKS, GRABEN), undefined);
});

test('메인 2: 외침에 깨어난 다섯만 세고, 그동안 이리스가 함께 싸운다', () => {
  const state = at(PATROL, 2), foes = chapterThreeSpawns(state, PLATEAU_FOOT);
  assert.equal(foes.length, PATROL.steps[2].need);
  for (const foe of foes) assert.ok(walkable(MAPS[PLATEAU_FOOT], foe.x, foe.y), foe.id);
  assert.equal(chapterThreeSpawns(at(PATROL, 2, 3), PLATEAU_FOOT).length, 2);
  assert.equal(chapterThreeKillCounts(state, PLATEAU_FOOT, 'ash-roller', false), false);
  assert.equal(chapterThreeKillCounts(state, PLATEAU_FOOT, 'ash-roller', true), true);
  assert.deepEqual([1, 2, 3, 7, 8].map(step => guestCompanion(at(PATROL, step), PLATEAU_FOOT)), [undefined, 'iris', undefined, 'iris', undefined]);
  // 동료로 싸우는 동안에는 서 있는 이리스가 없다
  for (const step of [2, 7]) assert.ok(!people(at(PATROL, step), PLATEAU_FOOT).some(n => n.id === 'iris'));
});

test('거울과 돌은 걸을 수 있는 땅에 있고, 거울마다 곁에 설 수 있다', () => {
  const map = MAPS[PLATEAU_FOOT];
  const center = ({ col, row }) => [MIRROR_FIELD.left + (col + 0.5) * MIRROR_FIELD.width, MIRROR_FIELD.top + (row + 0.5) * MIRROR_FIELD.height];
  for (const cell of [...MIRRORS, ...MIRROR_ROCKS]) assert.ok(walkable(map, ...center(cell)), JSON.stringify(cell));
  for (const m of MIRRORS) { const [x, y] = center(m); assert.ok(walkable(map, x, y + 50) || walkable(map, x + 60, y)); }
  assert.ok(BOARD.rows * MIRROR_FIELD.height + MIRROR_FIELD.top < SHIELD_ARENA.y - SHIELD_ARENA.ry);
});

test('방패선의 자리는 결계 안이고, 어귀는 결계 밖이다', () => {
  for (const side of [-1, 0, 1]) assert.ok(insideArena(SHIELD_ARENA, SHIELD_ARENA.x + side * (SHIELD_LINE.spread + SHIELD_LINE.mark.rx), SHIELD_ARENA.y));
  assert.ok(!insideArena(SHIELD_ARENA, eleven.LINE_ENTRY.x, eleven.LINE_ENTRY.y));
  for (const knight of eleven.LINE_KNIGHTS) assert.ok(insideArena(SHIELD_ARENA, knight.at.x, knight.at.y), knight.id);
});

test('나를 들여보낼 조항은 하나뿐이고, 답은 귀띔만 한다', () => {
  assert.deepEqual(GATE_ARTICLES.filter(a => a.right).map(a => a.n), [9]);
  assert.ok(GATE_ARTICLES.every(a => a.answer.length));
  assert.ok(GATE_HINT.every(l => !/9조|제9/.test(l.text)));
});

test('돌 글자는 차례로 맞추면 한 줄의 법이 되고, 엉뚱한 돌마다 석공이 한마디 한다', () => {
  const puzzle = new MatchPuzzle(STONE_SLOTS, LETTER_STONES.map(s => s.id));
  assert.equal(puzzle.place('yield'), false);
  for (const slot of STONE_SLOTS) assert.ok(puzzle.place(slot.answer));
  assert.ok(puzzle.done);
  const line = STONE_SLOTS.map(s => stoneText(s.answer)).join(' ');
  assert.equal(line, '짐을 든 이에게는 길을 먼저 내준다');
  assert.ok(STONES_DONE[0].text.includes(line));
  assert.ok(LETTER_STONES.every(s => STONE_WRONG[s.id].length));
  assert.notDeepEqual(LETTER_STONES.map(s => s.id), STONE_SLOTS.map(s => s.answer), '늘어놓은 차례가 답이 아니다');
});

test('단계가 끝나면 비탈 → 벽 밑 → 모닥불의 밤 → 방패선 → 성문 → 숙소로 넘어간다', () => {
  const inspected = (q, step) => {
    const { spot, map } = q.steps[step], { state } = recordEvent(at(q, step), { type: 'inspect', map, spot });
    return inspectScenes(spot, undefined, state)[0];
  };
  assert.equal(inspected(PATROL, 0).map, PLATEAU_FOOT);
  assert.equal(inspected(PATROL, 4).map, PLATEAU_FOOT);
  assert.equal(shadeFor(at(PATROL, 5), PLATEAU_FOOT, false), 'camp-night');
  assert.equal(shadeFor(at(PATROL, 6), PLATEAU_FOOT, false), undefined);
  assert.equal(inspected(GATE, 1).map, GRABEN);
  assert.equal(inspected(GATE, 2).map, GRABEN_BARRACKS);
  const call = talkTo('kairen', at(PATROL, 6));
  assert.deepEqual(talkStepScenes(call, call.state).map(s => s.kind), ['travel']);
  const last = talkTo('kairen', at(PATROL, 8));
  assert.equal(last.completed.id, 'wall-patrol');
  assert.equal(last.next.id, 'carved-gate');
  assert.equal(completionScenes(last.completed, last.next).at(-1).map, GRABEN);
  const end = talkTo('iris', at(GATE, 3));
  assert.equal(end.completed.id, 'carved-gate');
  assert.ok(completionScenes(end.completed, end.next).some(s => s.kind === 'callout' && /11장 끝/.test(s.text)));
});

test('옮겨 서는 자리와 다시 일어나는 자리는 걸을 수 있고 출구 밖이다', () => {
  const spots = [[PLATEAU_FOOT, eleven.CAMP_AT_NIGHT], [PLATEAU_FOOT, eleven.LINE_ENTRY], [GRABEN, eleven.SQUARE_ENTRY], [GRABEN_BARRACKS, eleven.BARRACKS_AT_NIGHT], [HOSPICE_WARD, eleven.WARD_DAWN]];
  for (const state of [...PATROL.steps.map((_, i) => at(PATROL, i)), ...GATE.steps.map((_, i) => at(GATE, i))]) {
    const back = storyRestart(state);
    if (back) spots.push([back.map, back.at]);
  }
  for (const [map, p] of spots) {
    assert.ok(walkable(MAPS[map], p.x, p.y), `${map} ${p.x},${p.y}`);
    assert.equal(findExit(MAPS[map], p.x, p.y), undefined, map);
  }
  assert.equal(REST_POINTS['graben-barracks'].map, GRABEN_BARRACKS);
  assert.ok(walkable(MAPS[GRABEN_BARRACKS], BARRACKS_REST_SPOT.x + 60, BARRACKS_REST_SPOT.y + 20));
});

test('11장을 마치면 장 끝 카드가 나오고, 편지 줄은 서브에 따라 달라진다', () => {
  assert.ok(CHAPTER_CARD_IDS.includes('start-11') && CHAPTER_CARD_IDS.includes('end-11'));
  assert.ok(reachedChapterCards(DONE, () => true).includes('end-11'));
  assert.ok(!reachedChapterCards(at(GATE, 3), () => true).includes('end-11'));
  const rows = quests => JSON.stringify(chapterCardView('end-11', { quests }));
  assert.match(rows(DONE), /리네아에게 한 장/);
  assert.match(rows({ ...DONE, 'grandma-reply': doneOf(REPLY) }), /할머니의 답장 한 장/);
});

test('서브 「할머니의 답장」은 「주인 잃은 짐」을 마치면 할머니에게서 받는다', () => {
  assert.notEqual(talkTo('gorge-grandma', DONE)?.accepted?.id, 'grandma-reply');
  const offered = { ...DONE, 'lost-luggage': doneOf(quest('lost-luggage')) };
  assert.equal(talkTo('gorge-grandma', offered)?.accepted?.id, 'grandma-reply');
  assert.equal(talkTo('graben-mason', sub(2)).completed.id, 'grandma-reply');
});

test('11장의 글은 금지된 말을 쓰지 않고, 사람마다 말투가 같다', () => {
  const lines = [...[...MAINS, REPLY].flatMap(spokenBy), ...Object.values(eleven.CHAPTER_ELEVEN_INSPECTIONS).flat(), ...eleven.VISITOR_MEETING, ...eleven.VISITOR_LEAVES,
    ...eleven.VISITOR_WAKES, ...GATE_ARTICLES.flatMap(a => a.answer), ...GATE_HINT, ...STONES_DONE, ...Object.values(STONE_WRONG).flat()];
  for (const l of lines) assert.doesNotMatch(l.text, /이오르하|균열|공허|태초|눈물|허무/, l.text);
  for (const l of lines.filter(l => l.speaker === '카이렌')) for (const part of l.text.split(/(?<=[.?!])\s+/)) assert.match(part, /(다|까|오|군요)[.?!]$/, l.text);
  for (const l of lines.filter(l => l.speaker === '루미에라' || l.speaker === '천사' || l.speaker === '낯선 이')) assert.match(l.text, /요|쉿/, l.text);
  for (const l of lines.filter(l => l.speaker === '문지기')) assert.match(l.text, /(다|까|오|만)[.?!]$/, l.text);
  // 새로 나온 사람은 언제 말을 걸어도 할 말이 있다
  for (const state of EVERY) for (const map of [PLATEAU_FOOT, GRABEN, GRABEN_BARRACKS]) {
    for (const n of people(state, map)) assert.ok((talkTo(n.id, state)?.lines ?? chapterTwoDialogue(n.id, state) ?? [n.dialogue]).length, n.id);
  }
});
