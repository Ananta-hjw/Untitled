// 14장 「반만 읽은 편지」 (docs/story-part3.md 제14장): 메인 셋(벽에 기댄 손님 · 해받이 마을 · 반만 읽은 편지), 서브 둘(봉한 꾸러미 · 국자 하나 반),
// 새 맵 sunlit-village와 그라벤 세 맵의 사람과 자리, 하루의 흐름, 장 카드, 금지어. 퍼즐은 light-words.test.mjs, 싸움은 shutter-watch.test.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ITEMS } from '../src/items/inventory.ts';
import { GEAR } from '../src/items/equipment.ts';
import { CHAPTER_CARD_IDS, chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import * as story from '../src/story/chapterFourteen.ts';
import * as steps from '../src/story/chapterFourteenSteps.ts';
import { LIGHT_LINES } from '../src/story/lightWords.ts';
import { LETTERS_DONE, LETTER_HINT, LETTER_WRONG, OLD_LETTERS } from '../src/story/oldLetters.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { canRest, storyRestart } from '../src/story/restPoints.ts';
import { SOUP_LINES } from '../src/story/soupTaste.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { talkPlan } from '../src/story/talkPlan.ts';
import { completionScenes, inspectScenes } from '../src/story/talkScenes.ts';
import { VOUCH_HINT, WITNESSES, vouchLines } from '../src/story/twoVouchers.ts';
import { GRABEN, GRABEN_BARRACKS } from '../src/world/graben.ts';
import { GRABEN_CAMP } from '../src/world/grabenCamp.ts';
import { GRABEN_STREET } from '../src/world/grabenStreet.ts';
import { MAPS, mapObstacles, walkable } from '../src/world/maps.ts';
import { CAMP_FROM_VILLAGE, FIELD_MIRRORS, OLD_STONE, SIGNAL_STAND, SUNLIT_VILLAGE, VILLAGE_FROM_CAMP } from '../src/world/sunlitVillage.ts';
import { SHUTTER_WATCH_ENCOUNTER } from '../src/scenes/game/encounters/ShutterWatch.ts';
import { titleResume } from '../src/scenes/game/startMap.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const GUEST = quest(steps.GUEST_QUEST), SUN = quest(steps.SUN_QUEST), LETTER = quest(steps.LETTER_QUEST), PARCEL = quest(steps.PARCEL_QUEST), LADLE = quest(steps.LADLE_QUEST);
const MAINS = [GUEST, SUN, LETTER], SIDES = [PARCEL, LADLE], ALL = [...MAINS, ...SIDES];
const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step) => ({ ...before(q), [q.id]: { status: 'active', count: 0, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(LETTER) + 1).map(q => [q.id, doneOf(q)]));
const side = (q, step, base = DONE) => ({ ...base, [q.id]: { status: 'active', count: 0, step } });
const EVERY = [...MAINS.flatMap(q => q.steps.map((_, i) => at(q, i))), DONE, ...SIDES.flatMap(q => q.steps.map((_, i) => side(q, i)))];
const PLACES = [GRABEN, GRABEN_BARRACKS, GRABEN_STREET, GRABEN_CAMP, SUNLIT_VILLAGE, 'in-jaeneomi-backroom'];
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const around = (map, p, r = 80) => [0, 45, 90, 135, 180, 225, 270, 315].some(a =>
  walkable(MAPS[map], p.x + r * Math.cos(a * Math.PI / 180), p.y + r * 0.75 * Math.sin(a * Math.PI / 180), mapObstacles(MAPS[map])));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

test('14장 메인 셋과 서브 둘의 연결, 단락, 일지, 보상이 맞고 서브는 놓칠 수 없다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['stone-wearer', 'leaning-guest', 'sun-village']);
  assert.deepEqual(MAINS.map(q => q.steps.length), [5, 8, 6]);
  assert.deepEqual(SIDES.map(q => [q.requires, q.main, q.closesAt]), [['leaning-guest', undefined, undefined], ['sun-village', undefined, undefined]]);
  for (const q of MAINS) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
  }
  for (const q of ALL) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
  assert.equal(ITEMS['iris-signal-mirror'].kind, 'keepsake');
  assert.equal(GEAR['untied-knot'].kind, 'accessory');
});

test('말할 사람은 단계마다 그 맵에 서 있고, 곁에 설 수 있고, 서로 겹치지 않으며, 한 사람이 두 곳에 있지 않다', () => {
  for (const state of EVERY) {
    const tag = JSON.stringify(state).slice(-90);
    const places = PLACES.flatMap(map => people(state, map).map(n => ({ ...n, map })));
    for (const id of ['kairen', 'iris', 'razen', 'jorn', 'nora', 'hanna', 'graben-mason', 'graben-smith']) assert.ok(places.filter(n => n.id === id).length <= 1, `${id}: ${tag}`);
    for (const map of [GRABEN, GRABEN_STREET, GRABEN_CAMP, SUNLIT_VILLAGE]) {
      const here = places.filter(n => n.map === map);
      here.forEach((a, i) => {
        const fresh = p => ['razen', 'jorn', 'nora', 'parcel-stranger', 'sun-villager-a', 'sun-villager-b'].includes(p.id) || (p.id === 'iris' && map !== GRABEN_CAMP);
        if (fresh(a)) assert.ok(walkable(MAPS[map], a.x, a.y, mapObstacles(MAPS[map])), `${a.id} (${a.x}, ${a.y}) @ ${map} ${tag}`);
        for (const b of here.slice(i + 1)) if (fresh(a) || fresh(b)) assert.ok(apart(talkSpot(a), talkSpot(b)) > 150, `${a.id} - ${b.id} @ ${map} ${tag}`);
      });
    }
  }
  for (const q of ALL) q.steps.forEach((step, i) => {
    if (step.event !== 'talk') return;
    const person = people(SIDES.includes(q) ? side(q, i) : at(q, i), step.map).find(n => n.id === step.npc);
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    assert.ok(around(step.map, talkSpot(person)), `${q.id} ${i}`);
  });
  assert.ok(people(at(GUEST, 4), GRABEN).some(n => n.id === 'iris'), '휴가를 여쭐 때는 이리스도 함께 있다');
  assert.ok(!people(at(GUEST, 0), 'in-jaeneomi-backroom').some(n => n.id === 'razen'), '라젠은 재너미를 떠나 왔다');
});

test('서브의 사람은 메인이 어디에 있든 만날 수 있거나, 메인이 끝나면 만날 수 있다', () => {
  for (const q of SIDES) q.steps.forEach((step, i) => {
    const later = [...LETTER.steps.map((_, n) => at(LETTER, n)), DONE].map(base => side(q, i, base));
    const reachable = later.filter(state => step.event !== 'talk' || people(state, step.map).some(n => n.id === step.npc));
    assert.ok(reachable.length >= 1 && (step.event !== 'talk' || people(side(q, i), step.map).some(n => n.id === step.npc)), `${q.id} ${i}`);
  });
  for (const q of SIDES) assert.ok(PLACES.some(map => people(DONE, map).some(n => n.id === q.giver)), q.giver);
});

test('살펴보는 자리는 제 단계에만 있고 이름이 있으며, 곁에 설 수 있고, 다른 사람의 말 거는 자리와 겹치지 않는다', () => {
  for (const q of ALL) q.steps.forEach((step, i) => {
    if (step.event !== 'inspect') return;
    const state = SIDES.includes(q) ? side(q, i) : at(q, i);
    const spot = chapterTwoSpots(state, step.map).find(s => s.id === `story-${step.spot}`);
    assert.ok(spot, `${q.id} ${step.spot}`);
    const label = storySpotLabel(spot.id);
    assert.notEqual(label.text, '◆ 살펴보기', spot.id);
    assert.equal(label.color, q.main ? '#ffd23f' : '#8cf29e', spot.id);
    assert.ok(around(step.map, spot, 60), spot.id);
    for (const p of people(state, step.map)) {
      if (p.id === 'parcel-stranger') continue;
      assert.ok(apart(talkSpot(p), spot) > 85, `${spot.id} - ${p.id} ${apart(talkSpot(p), spot).toFixed(0)}`);
    }
    const next = SIDES.includes(q) ? side(q, i + 1) : at(q, i + 1);
    if (i + 1 < q.steps.length) assert.ok(!chapterTwoSpots(next, step.map).some(s => s.id === spot.id), `${spot.id}는 다음 단계에 없다`);
  });
});

test('해받이 마을은 야영지와 서로 오갈 수 있고, 바닥 그림이 맵의 크기와 같으며, 거울과 신호대와 옛 돌에 다가설 수 있다', () => {
  const map = MAPS[SUNLIT_VILLAGE];
  const ground = JSON.parse(readFileSync(new URL('../src/assets/maps/sunlit-village/ground.json', import.meta.url), 'utf8'));
  const { left, top, right, bottom } = map.artBounds;
  assert.deepEqual([right - left, bottom - top], [ground.sourceWidth, ground.sourceHeight]);
  assert.ok(map.exits.some(e => e.to === GRABEN_CAMP) && MAPS[GRABEN_CAMP].exits.some(e => e.to === SUNLIT_VILLAGE));
  assert.ok(walkable(map, VILLAGE_FROM_CAMP.x, VILLAGE_FROM_CAMP.y) && walkable(MAPS[GRABEN_CAMP], CAMP_FROM_VILLAGE.x, CAMP_FROM_VILLAGE.y));
  for (const p of [...FIELD_MIRRORS, SIGNAL_STAND, OLD_STONE]) assert.ok(around(SUNLIT_VILLAGE, p, 110), `${p.x}`);
  for (const p of [story.VILLAGE_ARRIVAL, story.VILLAGE_NIGHT_AT, story.VILLAGE_MORNING_AT]) assert.ok(walkable(map, p.x, p.y), `${p.x}`);
  assert.ok(walkable(MAPS[GRABEN_STREET], story.TOWER_NIGHT_AT.x, story.TOWER_NIGHT_AT.y));
});

test('마을 길은 휴가 이틀에만 열리고, 하루가 오후, 해 질 녘, 밤, 아침, 저녁, 밤, 새벽으로 흐른다', () => {
  assert.ok(steps.villageRoadBlock(at(GUEST, 4)) && steps.villageRoadBlock(at(LETTER, 0)) && steps.villageRoadBlock(DONE));
  assert.equal(steps.villageRoadBlock(at(SUN, 0)), undefined);
  const scene = q => completionScenes(q).find(s => s.kind === 'morning');
  assert.deepEqual(MAINS.map(q => scene(q).map), [SUNLIT_VILLAGE, GRABEN_STREET, GRABEN_BARRACKS]);
  assert.match(completionScenes(LETTER)[0].text, /14장 끝/);
  assert.equal(scene(LETTER).caption.night, true);
  assert.equal(inspectScenes('gate-vouch', undefined, at(GUEST, 2))[0].map, GRABEN);
  assert.equal(inspectScenes('supper-table', undefined, at(SUN, 3))[0].map, SUNLIT_VILLAGE);
  assert.equal(inspectScenes('letter-desk', undefined, at(LETTER, 4))[0].map, GRABEN_STREET);
  assert.deepEqual([1, 2, 3, 4, 5].map(i => shadeFor(at(SUN, i), SUNLIT_VILLAGE, false)), [undefined, 'dusk', 'camp-night', 'camp-night', undefined]);
  assert.deepEqual([0, 3, 4, 5].map(i => shadeFor(at(LETTER, i), GRABEN_STREET, false)), ['dusk', 'dusk', 'ferry-night', 'ferry-night']);
});

test('밤에는 쉬거나 가게를 열 수 없고, 쓰러지거나 이어 하면 그 밤의 자리에서 시작한다', () => {
  for (const [state, map] of [[at(SUN, 3), SUNLIT_VILLAGE], [at(SUN, 4), SUNLIT_VILLAGE], [at(LETTER, 4), GRABEN_STREET], [at(LETTER, 5), GRABEN_STREET]]) {
    assert.equal(canRest(state), false);
    assert.equal(storyRestart(state).map, map);
    assert.equal(titleResume(state, 'seen', true)?.map, map);
  }
  assert.equal(canRest(at(LETTER, 0)), true);
  assert.equal(storyRestart(DONE), undefined);
  assert.equal(talkOffer('npc-graben-merchant', GRABEN_STREET, at(LETTER, 0), undefined) !== undefined, true);
  assert.equal(talkOffer('npc-graben-merchant', GRABEN_STREET, at(LETTER, 4), undefined), undefined);
});

test('라젠의 첫마디는 남긴 지도값에 따라 다르고, 싸움과 이야기를 끝까지 잇는다', () => {
  const lines = renDebt => talkPlan({ id: 'npc-razen', x: 0, y: 0, radius: 100, markerHeight: 100, dialogue: 'npc-razen' },
    at(GUEST, 0), { map: GRABEN, person: 'razen', npc: 'razen', gold: 0, renDebt, flags: {} }).lines.map(l => l.text);
  assert.match(lines('paid')[0], /마저 치른/);
  assert.match(lines('owed')[0], /외상/);
  assert.equal(lines('paid').length, GUEST.steps[0].lines.length + 1);
  // 실제 진행(continueMainQuest)처럼 step 속성이 생략된 active 상태에서도 라젠 첫마디가 정상 출력된다.
  const noStepState = { ...before(GUEST), [GUEST.id]: { status: 'active', count: 0 } };
  const noStepLines = talkPlan({ id: 'npc-razen', x: 0, y: 0, radius: 100, markerHeight: 100, dialogue: 'npc-razen' },
    noStepState, { map: GRABEN, person: 'razen', npc: 'razen', gold: 0, renDebt: 'owed', flags: {} }).lines.map(l => l.text);
  assert.match(noStepLines[0], /외상/);
  // 13장 마무리(stone-wearer step 6) 인계 대화는 문지기 힌트가 시온의 짐작(leaning-guest.offer)보다 먼저 나온다.
  const wearer = quest('stone-wearer');
  const handoff = talkPlan({ id: 'npc-graben-gatekeeper', x: 0, y: 0, radius: 100, markerHeight: 100, dialogue: 'npc-graben-gatekeeper' },
    at(wearer, wearer.steps.length - 1), { map: GRABEN, person: 'graben-gatekeeper', npc: 'graben-gatekeeper', gold: 0, renDebt: 'owed', flags: {} }).lines.map(l => l.text);
  const clueIdx = handoff.findIndex(t => /외상값/.test(t));
  const guessIdx = handoff.findIndex(t => /누군지 알 것 같다/.test(t));
  assert.ok(clueIdx >= 0 && guessIdx > clueIdx, `힌트(${clueIdx})가 짐작(${guessIdx})보다 먼저 나와야 한다`);
  // 해받이 마을 밤(3단계 불빛 말)부터 벽타기 그림을 미리 불러 두어 씬 재시작 없이 바로 싸워도 텍스처가 비지 않는다.
  assert.deepEqual(SHUTTER_WATCH_ENCOUNTER.preloadSpawns(at(SUN, 3)), [{ key: 'wall-climber' }]);
  assert.deepEqual(SHUTTER_WATCH_ENCOUNTER.preloadSpawns(at(SUN, 4)), [{ key: 'wall-climber' }]);
  let state = at(GUEST, 0);
  for (const q of MAINS) {
    if (state[q.id]?.status !== 'active') state = { ...state, [q.id]: { status: 'active', count: 0, step: 0 } };
    q.steps.forEach((step, i) => {
      const next = step.event === 'talk' ? talkTo(step.npc, state).state
        : recordEvent(state, step.event === 'kill' ? { type: 'kill', map: step.map, encounter: step.encounter } : { type: 'inspect', spot: step.spot, map: step.map }).state;
      assert.ok(i + 1 < q.steps.length ? next[q.id].step === i + 1 : next[q.id].status === 'done', `${q.id} ${i}`);
      state = next;
    });
  }
  assert.ok(steps.chapterFourteenDone(state));
});

test('14장 카드가 앞뒤로 나온다', () => {
  assert.ok(CHAPTER_CARD_IDS.includes('start-14') && CHAPTER_CARD_IDS.includes('end-14'));
  assert.ok(reachedChapterCards(at(GUEST, 0)).includes('start-14') && reachedChapterCards(DONE).includes('end-14'));
  assert.equal(chapterCardView('start-14', { quests: DONE }).title, '반만 읽은 편지');
  assert.ok(chapterCardView('end-14', { quests: { ...DONE, [PARCEL.id]: doneOf(PARCEL) } }).recap.some(r => r.label === '열지 않은 것'));
});

test('14장의 말에는 아직 밝히지 않은 것과 장 번호가 없고, 라젠은 시아 소식과 계승자를 꺼내지 않는다', () => {
  const forbidden = /이오르하|균열|공허|태초|눈물|허무|칸토르|볼가르|드라칸|바르덴|자이레스|키엘|로엘|쌍둥이|권능|계승자|[0-9]장/;
  const spoken = [
    ...ALL.flatMap(q => [...q.offer, ...q.reminder, ...q.done, ...q.steps.flatMap(s => [...(s.lines ?? []), ...(s.linesIf ?? []).flatMap(v => v.lines)])]),
    ...Object.values(story.CHAPTER_FOURTEEN_INSPECTIONS).flat(), ...story.SHUTTER_DONE_LINES, ...story.PARCEL_LINES.open, ...story.PARCEL_LINES.openAgain, ...story.PARCEL_LINES.refuse, ...story.PARCEL_LINES.refuseAgain,
    ...LIGHT_LINES.opening, ...LIGHT_LINES.replyDone, ...Object.values(LIGHT_LINES.read).flat(), ...OLD_LETTERS.flatMap(l => l.matched), ...Object.values(LETTER_HINT).flat(), ...LETTER_WRONG, ...LETTERS_DONE,
    ...Object.values(SOUP_LINES).flat(), ...VOUCH_HINT, ...['first', 'knight', 'stranger', 'other-name', 'done'].flatMap(r => vouchLines(r, WITNESSES[0], WITNESSES[2])),
    ...EVERY.flatMap(state => ['razen', 'iris', 'kairen', 'graben-gatekeeper', 'jorn', 'nora', 'sun-villager-a', 'sun-villager-b', 'hanna', 'benya', 'graben-clerk', 'graben-smith', 'graben-mason'].flatMap(n => chapterTwoDialogue(n, state) ?? [])),
  ];
  const texts = [...spoken.map(l => l.text), ...ALL.flatMap(q => [QUEST_JOURNAL[q.id].summary, QUEST_JOURNAL[q.id].outcome, ...QUEST_JOURNAL[q.id].log, ...(QUEST_JOURNAL[q.id].sections ?? [])]),
    ...['start-14', 'end-14'].flatMap(id => chapterCardView(id, { quests: DONE }).lines)];
  for (const text of texts) assert.doesNotMatch(text, forbidden, text);
  for (const line of spoken) if (line.speaker === '라젠') assert.doesNotMatch(line.text, /시아/, line.text);
});
