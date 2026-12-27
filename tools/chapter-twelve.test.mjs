// 12장 「벽 안쪽의 하루」 (docs/story-part3.md 제12장):
// 메인 셋(제 발로 걷는 날 · 벽 밖의 명부 · 종이 열 번 울리면), 서브 둘(아홉 번째 양말 · 피오와의 겨루기),
// 두 새 맵(graben-street · graben-camp), 퍼즐 둘(빈칸 채우기 · 달라진 것 찾기), 통금 밤 연출, 장 카드, 말투·금지어.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { insideArena } from '../src/combat/bossArena.ts';
import { GEAR, canSmithyWork } from '../src/items/equipment.ts';
import { ITEMS, SHOP_STOCK } from '../src/items/inventory.ts';
import { CAMPFIRE_TALKS, EMPTY_CAMPFIRE_SAVE, campfireTalk } from '../src/story/campfireTalks.ts';
import { CHAPTER_CARD_IDS, chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { guestCompanion } from '../src/story/chapterThree.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import * as twelve from '../src/story/chapterTwelve.ts';
import * as steps from '../src/story/chapterTwelveSteps.ts';
import { CURFEW_DECOYS, CURFEW_DIFF_COUNT, CURFEW_DIFFS, CURFEW_SPOTS, CurfewPatrolRun } from '../src/story/curfewPatrol.ts';
import { MatchPuzzle } from '../src/story/matchPuzzle.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { REST_POINTS, canRest, storyRestart } from '../src/story/restPoints.ts';
import { ROSTER_DONE, ROSTER_NOTES, ROSTER_PUZZLE_ID, ROSTER_SLOTS, ROSTER_WRONG } from '../src/story/rosterPuzzle.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { completionScenes, inspectScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { FIGHT_GUIDES } from '../src/story/tutorial.ts';
import { GRABEN, GRABEN_BARRACKS } from '../src/world/graben.ts';
import { EAST_GAP, GRABEN_CAMP, GRABEN_CAMP_REST_AT, PIO_SPAR_CENTER, ROSTER_TABLE, TWO_GAPS_ARENA, WEST_GAP } from '../src/world/grabenCamp.ts';
import { GRABEN_STREET, STREET_BELL_TOWER, STREET_BOARD, STREET_WALL_OVERLOOK } from '../src/world/grabenStreet.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { MAPS, isTownMap, walkable } from '../src/world/maps.ts';
import { PLATEAU_FOOT } from '../src/world/plateauFoot.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const TOKEN = quest(steps.TOKEN_QUEST);
const ROSTER = quest(steps.ROSTER_QUEST);
const CURFEW = quest(steps.CURFEW_QUEST);
const SOCK = quest(steps.SOCK_QUEST);
const PIO = quest(steps.PIO_SPAR_QUEST);
const MAINS = [TOKEN, ROSTER, CURFEW];
const ALL = [...MAINS, SOCK, PIO];

const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step, count = 0) => ({ ...before(q), [q.id]: { status: 'active', count, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(CURFEW) + 1).map(q => [q.id, doneOf(q)]));
const subSock = (step, base = before(ROSTER)) => ({ ...base, [SOCK.id]: { status: 'active', count: 0, step } });
const subPio = (step, base = before(CURFEW)) => ({ ...base, [PIO.id]: { status: 'active', count: 0, step } });
const EVERY = [...MAINS.flatMap(q => q.steps.map((_, i) => at(q, i))), DONE];

const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const FORBIDDEN = /이오르하|균열|공허|태초|눈물|허무|칸토르|세르딘|볼가르|드라칸|바르덴|계승자|자이레스/;

test('12장 메인 셋과 서브 둘의 연결·단락·일지·보상 규칙이 맞는다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['carved-gate', 'seventh-token', 'outer-roster']);
  assert.deepEqual(MAINS.map(q => q.steps.length), [5, 6, 5]);
  assert.equal(SOCK.requires, 'seventh-token');
  assert.equal(PIO.requires, 'outer-roster');
  for (const s of [SOCK, PIO]) {
    assert.deepEqual([s.main, s.closesAt], [undefined, undefined], `${s.id}: 서브는 놓칠 수 없다`);
  }
  for (const q of MAINS) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
    assert.equal(q.steps.at(-1).event, 'talk', `${q.id}: 마지막은 대화로 끝난다`);
  }
  for (const q of ALL) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill']) {
      assert.equal(q[key], undefined, `${q.id}는 ${key}을 주지 않는다`);
    }
  }
});

test('12장의 말할 사람은 단계마다 그 맵에 서 있고, 걸어갈 수 있으며, 서로 겹치지 않는다', () => {
  const check = (q, state, step, i) => {
    const all = people(state, step.map);
    const person = all.find(n => n.id === step.npc);
    const map = MAPS[step.map];
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    const spot = { x: person.x + (person.talkOffsetX ?? 0), y: person.y + (person.talkOffset ?? 0) };
    const reachable = [0, 45, 90, 135, 180, 225, 270, 315].some(a =>
      walkable(map, spot.x + 80 * Math.cos(a * Math.PI / 180), spot.y + 60 * Math.sin(a * Math.PI / 180)));
    assert.ok(reachable, `${q.id} ${i} 곁에 설 자리 @ ${step.map}`);
    for (const other of all) if (other !== person) {
      assert.ok(apart(person, other) > 90, `${q.id} ${i}: ${person.id} - ${other.id} 겹침`);
    }
  };
  for (const q of MAINS) q.steps.forEach((step, i) => { if (step.event === 'talk') check(q, at(q, i), step, i); });
  SOCK.steps.forEach((step, i) => { if (step.event === 'talk') check(SOCK, subSock(i), step, i); });
  PIO.steps.forEach((step, i) => { if (step.event === 'talk') check(PIO, subPio(i), step, i); });
});

test('12장 어느 단계에서도 한 맵에 같은 사람이 중복되지 않고, 이리스는 한 곳에만 있다', () => {
  const grabenMaps = [GRABEN, GRABEN_BARRACKS, GRABEN_STREET, GRABEN_CAMP, PLATEAU_FOOT];
  for (const state of EVERY) {
    for (const map of grabenMaps) {
      const ids = people(state, map).map(n => n.id);
      assert.equal(new Set(ids).size, ids.length, `${map}: ${ids}`);
    }
    const irisPlaces = grabenMaps.filter(m => people(state, m).some(n => n.id === 'iris'));
    assert.ok(irisPlaces.length <= 1, `이리스 중복: ${irisPlaces}`);
  }
});

test('12장 살펴볼 자리와 통금 달라진 다섯 곳은 모두 걸어갈 수 있고 라벨 색이 맞는다', () => {
  const check = (q, state, step) => {
    if (step.spot === 'curfew-diff') return; // 통금 다섯 곳은 무대 liveSpots
    const spot = chapterTwoSpots(state, step.map).find(s => s.id === `story-${step.spot}`);
    assert.ok(spot, `${q.id} ${step.spot} @ ${step.map}`);
    const label = storySpotLabel(spot.id);
    assert.notEqual(label.text, '◆ 살펴보기', spot.id);
    assert.equal(label.color, q.main ? '#ffd23f' : '#8cf29e', spot.id);
    const map = MAPS[step.map];
    assert.ok([0, 60, 120, 180, 240, 300].some(a =>
      walkable(map, spot.x + 60 * Math.cos(a * Math.PI / 180), spot.y + 45 * Math.sin(a * Math.PI / 180))), spot.id);
  };
  for (const q of MAINS) q.steps.forEach(step => { if (step.event === 'inspect') check(q, at(q, q.steps.indexOf(step)), step); });
  check(SOCK, subSock(0), SOCK.steps[0]);

  // 통금 달라진 다섯 곳 좌표 검사 + CurfewPatrolRun 흐름
  const patrol = new CurfewPatrolRun();
  assert.equal(CURFEW_DIFF_COUNT, 5);
  for (const diff of CURFEW_DIFFS) {
    assert.ok(walkable(MAPS[GRABEN_STREET], diff.at.x, diff.at.y), `curfew diff walkable: ${diff.id}`);
    assert.equal(patrol.inspect(diff.id), 'new');
    assert.equal(patrol.inspect(diff.id), 'seen');
  }
  assert.equal(patrol.done, true);
  assert.equal(patrol.nextHint(), undefined);
});

test('통금 밤에는 그대로인 자리도 섞여 있고, 헛짚어도 찾은 수에 들지 않는다', () => {
  assert.ok(CURFEW_DECOYS.length >= 3);
  assert.equal(new Set(CURFEW_SPOTS.map(s => s.spotId)).size, CURFEW_SPOTS.length);
  const patrol = new CurfewPatrolRun();
  for (const decoy of CURFEW_DECOYS) {
    assert.ok(walkable(MAPS[GRABEN_STREET], decoy.at.x, decoy.at.y), decoy.id);
    // 살펴보기 단추가 엉뚱한 자리를 가리키지 않게 서로 떨어져 있다
    for (const other of CURFEW_SPOTS) if (other !== decoy) assert.ok(apart(decoy.at, other.at) > 210, `${decoy.id} - ${other.id}`);
    assert.equal(patrol.inspect(decoy.id), 'same');
    assert.equal(patrol.inspect(decoy.id), 'seen');
  }
  assert.deepEqual([patrol.count, patrol.done], [0, false]);
  assert.ok(patrol.nextHint());
  patrol.settle();
  assert.equal(patrol.done, true);
});

test('새 맵의 바닥 그림은 맵의 크기와 같아 맵이 열린다', () => {
  // world/mapArt.ts는 크기가 다르면 맵을 열다 멈춘다. 야영지는 벽 밑 길, 종탑 거리는 그라벤 성문의 바닥을 빌린다.
  for (const [map, folder] of [[GRABEN_CAMP, 'plateau-foot'], [GRABEN_STREET, 'graben']]) {
    const ground = JSON.parse(readFileSync(new URL(`../src/assets/maps/${folder}/ground.json`, import.meta.url), 'utf8'));
    const { left, top, right, bottom } = MAPS[map].artBounds;
    assert.deepEqual([right - left, bottom - top], [ground.sourceWidth, ground.sourceHeight], map);
  }
});

test('12장의 말에는 장 번호가 나오지 않고, 브람은 루안 이야기를 아직 꺼내지 않는다', () => {
  const said = [
    ...ROSTER_SLOTS.flatMap(s => s.matched.map(l => l.text)), ...ROSTER_DONE.map(l => l.text),
    ...ALL.flatMap(q => [QUEST_JOURNAL[q.id].summary, QUEST_JOURNAL[q.id].outcome, ...QUEST_JOURNAL[q.id].log]),
  ].join(' ');
  assert.doesNotMatch(said, /[0-9]장/);
  const talk = CAMPFIRE_TALKS.find(t => t.id === 'graben-camp-bram').script({ quests: DONE });
  assert.doesNotMatch(talk.lines.map(l => l.text).join(' '), /루안|칼을 섞은/);
});

test('빈칸 채우기 퍼즐(오르사의 명부)은 4인 짝이 유일하고 오답은 진행을 막지 않는다', () => {
  const puzzle = new MatchPuzzle(ROSTER_SLOTS, ROSTER_NOTES.map(n => n.id));
  assert.equal(ROSTER_SLOTS.length, 4);
  assert.equal(puzzle.place('toma'), false);
  assert.ok(ROSTER_WRONG.toma.length > 0);
  for (const slot of ROSTER_SLOTS) {
    assert.equal(puzzle.place(slot.answer), true);
  }
  assert.equal(puzzle.done, true);
  assert.ok(ROSTER_DONE.some(l => l.text.includes('시온, 로웬')));
  assert.equal(storySpotLabel(ROSTER_PUZZLE_ID).text, '◆ 오르사의 심사 서류');
});

test('12장 손님 동료, 통금 어둠·잠금, 쉬기·상점·대장간·모닥불·장 카드가 제때 열린다', () => {
  // 메인 1 첫 현상금: 벽 밑 길에 이리스가 손님 동료로 붙는다
  assert.equal(guestCompanion(at(TOKEN, 3), PLATEAU_FOOT), 'iris');
  assert.equal(guestCompanion(at(TOKEN, 2), PLATEAU_FOOT), undefined);
  // 메인 2 두 군데의 틈: 성벽 밖 야영지에 브람이 손님 동료로 붙고 서 있는 NPC 브람은 비킨다
  const gapsState = at(ROSTER, 4);
  assert.equal(guestCompanion(gapsState, GRABEN_CAMP), 'bram');
  assert.ok(!people(gapsState, GRABEN_CAMP).some(n => n.id === 'bram'));
  assert.deepEqual(storyRestart(gapsState)?.at, GRABEN_CAMP_REST_AT);

  // 통금 해 질 녘 / 밤의 색감, 숙소 문 잠금, 쉬기 불가
  assert.equal(shadeFor(at(CURFEW, 0), GRABEN_STREET, false), 'dusk');
  for (const s of [1, 2, 3]) {
    const st = at(CURFEW, s);
    assert.equal(shadeFor(st, GRABEN_STREET, false), 'ferry-night');
    assert.equal(shadeFor(st, GRABEN_BARRACKS, true), 'ferry-night-indoor');
    assert.ok(doorLock(st, GRABEN, GRABEN_BARRACKS));
    assert.equal(canRest(st), false);
  }
  assert.equal(canRest(DONE), true);

  // 장면 전환 (해 질 녘 → 통금 밤, 종탑 → 다음 날 아침 성문 광장)
  const nightStart = talkTo('iris', at(CURFEW, 0));
  assert.equal(talkStepScenes(nightStart, nightStart.state)[0]?.map, GRABEN_STREET);
  const bellInspect = recordEvent(at(CURFEW, 3), { type: 'inspect', map: GRABEN_STREET, spot: 'bell-tower' });
  assert.equal(inspectScenes('bell-tower', bellInspect.state)[0]?.map, GRABEN);
  assert.equal(completionScenes(CURFEW.id).length, 0);

  // 그라벤 상점·대장간·의무병·한나 쉬기·브람 재대결 제공
  assert.equal(isTownMap(GRABEN_STREET), true);
  assert.equal(isTownMap(GRABEN_CAMP), false);
  assert.ok(SHOP_STOCK.graben.includes('antidote-herb'));
  assert.equal(canSmithyWork('graben'), true);
  assert.equal(canSmithyWork('fern'), false);
  assert.deepEqual(talkOffer('npc-graben-merchant', GRABEN_STREET, DONE, undefined), { kind: 'item-shop', shop: 'graben' });
  assert.deepEqual(talkOffer('npc-graben-smith', GRABEN_STREET, DONE, undefined), { kind: 'gear-shop', shop: 'graben' });
  assert.deepEqual(talkOffer('npc-graben-medic', GRABEN_STREET, DONE, undefined), { kind: 'heal', healer: 'graben' });
  assert.deepEqual(talkOffer('npc-hanna', GRABEN_CAMP, DONE, undefined), { kind: 'rest', point: 'graben-camp' });
  assert.deepEqual(talkOffer('npc-bram', GRABEN_CAMP, DONE, undefined, { bramRematch: true }), { kind: 'bram-rematch' });
  assert.equal(REST_POINTS['graben-camp'].map, GRABEN_CAMP);

  // 모닥불 대화와 장 시작·끝 카드, 전투 안내
  assert.ok(CAMPFIRE_TALKS.some(t => t.id === 'graben-camp-bram'));
  assert.equal(campfireTalk({ point: 'graben-camp', quests: DONE, deaths: 0, bramCrest: false, save: EMPTY_CAMPFIRE_SAVE })?.id, 'graben-camp-bram');
  assert.ok(CHAPTER_CARD_IDS.includes('start-12') && CHAPTER_CARD_IDS.includes('end-12'));
  assert.ok(reachedChapterCards(at(TOKEN, 0)).includes('start-12'));
  assert.ok(reachedChapterCards(DONE).includes('end-12'));
  assert.equal(chapterCardView('start-12', { quests: DONE }).title, '벽 안쪽의 하루');
  assert.equal(chapterCardView('end-12', { quests: DONE }).title, '늦게 온 명령서');
  assert.ok(FIGHT_GUIDES['two-gaps'] && FIGHT_GUIDES['pio-spar']);
});

test('이전 선택 분기(목검·흩어진 이름)와 11장→12장 대사 전환이 정확하다', () => {
  // 12장 시작 후 다친 기사 회복 대사가 11장 절뚝거림 대사를 덮어쓴다
  const gateText = chapterTwoDialogue('graben-gatekeeper', at(TOKEN, 0))?.[0]?.text ?? '';
  assert.match(gateText, /제 발로 걸으셨다/);
  assert.doesNotMatch(gateText, /절고/);

  // 4장 서브 「목검」 완료 여부에 따라 피오 대사가 달라진다
  const withoutSword = { ...before(CURFEW) };
  const withSword = { ...before(CURFEW), 'wooden-sword': doneOf(quest('wooden-sword')) };
  assert.match(talkTo('pio', withSword).lines.map(l => l.text).join(' '), /깎아 준 목검/);
  assert.match(talkTo('pio', withoutSword).lines.map(l => l.text).join(' '), /막대기/);

  // 4장 서브 「흩어진 이름」 완료 여부에 따라 이다 대사가 달라진다
  const withNames = { ...before(CURFEW), 'scattered-names': doneOf(quest('scattered-names')) };
  assert.match(chapterTwoDialogue('ida', withNames)?.[0]?.text ?? '', /재너미 역참/);
  assert.doesNotMatch(chapterTwoDialogue('ida', withoutSword)?.[0]?.text ?? '', /재너미 역참/);
});

test('12장 새 장신구·소지품과 야영지 전투 좌표, 금지어가 모두 안전하다', () => {
  assert.ok(ITEMS['graben-guest-token'] && ITEMS['knights-spare-socks']);
  for (const id of ['graben-wall-seal', 'pio-wood-charm', 'graben-bounty-badge']) {
    const g = GEAR[id];
    assert.ok(g, id);
    assert.equal(g.kind, 'accessory', id);
  }
  assert.ok(insideArena(TWO_GAPS_ARENA, WEST_GAP.x, WEST_GAP.y));
  assert.ok(insideArena(TWO_GAPS_ARENA, EAST_GAP.x, EAST_GAP.y));
  for (const p of [ROSTER_TABLE, PIO_SPAR_CENTER, GRABEN_CAMP_REST_AT]) {
    assert.ok(walkable(MAPS[GRABEN_CAMP], p.x, p.y));
  }
  for (const p of [STREET_BOARD, STREET_WALL_OVERLOOK, { x: STREET_BELL_TOWER.x, y: STREET_BELL_TOWER.y + 70 }]) {
    assert.ok(walkable(MAPS[GRABEN_STREET], p.x, p.y));
  }

  // 금지어 검사 (모든 12장 퀘스트·일지·살펴보기·퍼즐·카드)
  const texts = [
    ...ALL.flatMap(q => [
      q.title, q.summary ?? '', ...q.offer.map(l => l.text), ...q.reminder.map(l => l.text), ...q.done.map(l => l.text),
      ...(q.offerIf ?? []).flatMap(v => v.lines.map(l => l.text)),
      ...(q.steps ?? []).flatMap(s => [s.text ?? '', ...(s.lines ?? []).map(l => l.text)]),
      ...QUEST_JOURNAL[q.id].log, ...(QUEST_JOURNAL[q.id].sections ?? []).map(s => typeof s === 'string' ? s : s.title ?? ''),
    ]),
    ...Object.values(twelve.CHAPTER_TWELVE_INSPECTIONS).flat().map(l => l.text),
    ...CURFEW_DIFFS.flatMap(d => [d.hint, ...d.nightLines.map(l => l.text)]),
    ...ROSTER_SLOTS.flatMap(s => [s.clue, ...s.matched.map(l => l.text)]),
    ...ROSTER_DONE.map(l => l.text),
    ...chapterCardView('start-12', { quests: DONE }).lines,
    ...chapterCardView('end-12', { quests: DONE }).lines,
  ];
  for (const t of texts) {
    assert.doesNotMatch(t, FORBIDDEN, `금지어 발견: ${t}`);
  }
});
