// 16장 「참새 세 마리」 (docs/story-part4.md 제16장): 메인 셋(참새 세 마리 · 세 줄이 만나는 곳 · 막힘), 서브 둘(반나절보다 빠른 길 · 물 한 통 반),
// 사흘의 사람과 자리, 마른 물골, 장 카드, 금지어. 놀이와 싸움의 규칙은 chapter-sixteen-rules.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ITEMS } from '../src/items/inventory.ts';
import { GEAR } from '../src/items/equipment.ts';
import { chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { guestCompanion } from '../src/story/chapterThree.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import * as story from '../src/story/chapterSixteen.ts';
import * as steps from '../src/story/chapterSixteenSteps.ts';
import { FOLLOW_PATH, retryPoint } from '../src/story/gullyFollow.ts';
import { LETTER_SENTENCE } from '../src/story/sparrowOverlay.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { storyRestart } from '../src/story/restPoints.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { completionScenes, inspectScenes } from '../src/story/talkScenes.ts';
import { FIGHT_GUIDES } from '../src/story/tutorial.ts';
import { WATER_BONUS } from '../src/story/waterYoke.ts';
import { titleResume } from '../src/scenes/game/startMap.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { DRY_GULLY, HAWK_POINTS, LEDGES, ROLLER_POINTS, SHELTERS, SLOPE_FIELD, SLOPE_RETRY } from '../src/world/dryGully.ts';
import { GRABEN, GRABEN_BARRACKS } from '../src/world/graben.ts';
import { GRABEN_CAMP } from '../src/world/grabenCamp.ts';
import { GRABEN_STREET } from '../src/world/grabenStreet.ts';
import { HOSPICE_WARD } from '../src/world/hospiceRooms.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { MAPS, mapObstacles, walkable } from '../src/world/maps.ts';
import { PLATEAU_FOOT } from '../src/world/plateauFoot.ts';
import { SUNLIT_VILLAGE } from '../src/world/sunlitVillage.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const SPARROW = quest(steps.SPARROW_QUEST), LINES = quest(steps.LINES_QUEST), GULLY = quest(steps.GULLY_QUEST), ROUTE = quest(steps.ROUTE_QUEST), WATER = quest(steps.WATER_QUEST);
const MAINS = [SPARROW, LINES, GULLY], SIDES = [ROUTE, WATER], ALL = [...MAINS, ...SIDES];
const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step) => ({ ...before(q), [q.id]: { status: 'active', count: 0, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(GULLY) + 1).map(q => [q.id, doneOf(q)]));
const side = (q, step, base = DONE) => ({ ...base, [q.id]: { status: 'active', count: 0, step } });
const EVERY = [...MAINS.flatMap(q => q.steps.map((_, i) => at(q, i))), DONE, ...SIDES.flatMap(q => q.steps.map((_, i) => side(q, i))),
  { ...DONE, ...Object.fromEntries(SIDES.map(q => [q.id, doneOf(q)])) }];
const PLACES = [GRABEN, GRABEN_BARRACKS, GRABEN_STREET, GRABEN_CAMP, SUNLIT_VILLAGE, PLATEAU_FOOT, DRY_GULLY, HOSPICE_WARD];
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const free = (map, p) => walkable(MAPS[map], p.x, p.y, mapObstacles(MAPS[map]));
const around = (map, p, r = 80) => [0, 45, 90, 135, 180, 225, 270, 315].some(a =>
  free(map, { x: p.x + r * Math.cos(a * Math.PI / 180), y: p.y + r * 0.75 * Math.sin(a * Math.PI / 180) }));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

test('16장 메인 셋과 서브 둘의 연결, 단락, 일지, 보상이 맞고 서브는 놓칠 수 없다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['three-days', SPARROW.id, LINES.id]);
  assert.deepEqual(MAINS.map(q => q.steps.length), [5, 5, 7]);
  assert.deepEqual(SIDES.map(q => [q.requires, q.main, q.closesAt]), [[SPARROW.id, undefined, undefined], [LINES.id, undefined, undefined]]);
  for (const q of MAINS) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
    assert.equal(q.steps.filter(s => s.reward).length, 1, `${q.id}: 중간 보상 하나`);
  }
  for (const q of ALL) {
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardFlaskCharges']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
  assert.equal(ITEMS['overlaid-letter'].kind, 'keepsake');
  assert.equal(GEAR['yoke-ring'].kind, 'accessory');
});

test('말할 사람은 단계마다 그 맵에 서 있고, 곁에 설 수 있고, 서로 겹치지 않으며, 한 사람이 두 곳에 있지 않다', () => {
  for (const state of EVERY) {
    const tag = JSON.stringify(state).slice(-90);
    const places = PLACES.flatMap(map => people(state, map).map(n => ({ ...n, map })));
    for (const map of PLACES) if (guestCompanion(state, map) === 'iris') places.push({ id: 'iris', map: 'companion' });
    for (const id of ['kairen', 'iris', 'jorn', 'nora', 'razen', 'graben-clerk', 'mirel', 'lily-priest', 'hanna']) assert.ok(places.filter(n => n.id === id).length <= 1, `${id}: ${tag}`);
    for (const map of [GRABEN_BARRACKS, GRABEN_STREET, SUNLIT_VILLAGE, PLATEAU_FOOT]) {
      const here = places.filter(n => n.map === map);
      here.forEach((a, i) => {
        assert.ok(free(map, a), `${a.id} (${a.x}, ${a.y}) @ ${map} ${tag}`);
        for (const b of here.slice(i + 1)) assert.ok(apart(talkSpot(a), talkSpot(b)) > 130, `${a.id} - ${b.id} ${apart(talkSpot(a), talkSpot(b)).toFixed(0)} @ ${map} ${tag}`);
      });
    }
  }
  for (const q of ALL) q.steps.forEach((step, i) => {
    if (step.event !== 'talk') return;
    const person = people(SIDES.includes(q) ? side(q, i) : at(q, i), step.map).find(n => n.id === step.npc);
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    assert.ok(around(step.map, talkSpot(person)), `${q.id} ${i}`);
  });
  for (const [q, map] of [[ROUTE, GRABEN_STREET], [WATER, GRABEN_CAMP]]) assert.ok(people(DONE, map).some(n => n.id === q.giver), q.giver);
});

test('며칠 전의 병실에는 리네아와 미렐과 사제가 있고, 끝나면 모두 제자리로 돌아간다', () => {
  const memory = people(at(SPARROW, 3), HOSPICE_WARD).map(n => n.id);
  assert.deepEqual(['mirel', 'lily-priest'].map(id => memory.includes(id)), [true, true]);
  assert.ok(!memory.includes('lily-abbess'));
  assert.ok(!people(at(SPARROW, 4), HOSPICE_WARD).some(n => n.id === 'lily-priest'));
  assert.ok(doorLock(at(SPARROW, 3), HOSPICE_WARD, 'white-spring-hospice'), '기억 속에서는 병실을 나서지 않는다');
  assert.equal(doorLock(at(SPARROW, 4), HOSPICE_WARD, 'white-spring-hospice'), undefined);
});

test('살펴보는 자리는 제 단계에만 있고 이름이 있으며 곁에 설 수 있다', () => {
  for (const q of ALL) q.steps.forEach((step, i) => {
    if (step.event !== 'inspect') return;
    const state = SIDES.includes(q) ? side(q, i) : at(q, i), id = `story-${step.spot}`;
    const spot = chapterTwoSpots(state, step.map).find(s => s.id === id);
    // 병실의 기억과 따라 걷기는 무대가 스스로 적는다 (world/stages/chapterSixteen.ts, dryGully.ts)
    if (['ward-memory', 'herd-follow'].includes(step.spot)) return assert.equal(spot, undefined);
    assert.notEqual(storySpotLabel(spot.id).text, '◆ 살펴보기', spot.id);
    assert.equal(storySpotLabel(spot.id).color, q.main ? '#ffd23f' : '#8cf29e', spot.id);
    assert.ok(around(step.map, spot, 60), spot.id);
    if (i + 1 < q.steps.length) assert.ok(!chapterTwoSpots(SIDES.includes(q) ? side(q, i + 1) : at(q, i + 1), step.map).some(s => s.id === id), `${id}는 다음 단계에 없다`);
  });
});

test('사흘은 저녁과 밤으로 흐르고, 쓰러지거나 이어 하면 그 자리에서 시작한다', () => {
  assert.equal(shadeFor(at(LINES, 2), SUNLIT_VILLAGE, false), 'dusk');
  assert.equal(shadeFor(at(LINES, 3), SUNLIT_VILLAGE, false), undefined);
  assert.deepEqual([0, 1].map(i => shadeFor(at(GULLY, i), PLATEAU_FOOT, false)), ['dusk', 'dusk']);
  for (const i of [2, 3, 4, 5]) assert.equal(shadeFor(at(GULLY, i), DRY_GULLY, false), 'camp-night');
  assert.equal(shadeFor(DONE, DRY_GULLY, false), undefined);
  const away = [[at(SPARROW, 3), HOSPICE_WARD], [at(LINES, 2), SUNLIT_VILLAGE], [at(LINES, 3), SUNLIT_VILLAGE], ...[0, 1].map(i => [at(GULLY, i), PLATEAU_FOOT]), ...[2, 3, 4, 5].map(i => [at(GULLY, i), DRY_GULLY])];
  for (const [state, map] of away) {
    const again = storyRestart(state);
    assert.equal(again?.map, map, JSON.stringify(state).slice(-60));
    assert.ok(free(again.map, again.at), `${again.map} ${again.at.x}, ${again.at.y}`);
    assert.equal(titleResume(state, 'seen', true)?.map, map);
  }
  for (const state of [at(SPARROW, 0), at(LINES, 0), at(LINES, 4), at(GULLY, 6), DONE]) assert.equal(storyRestart(state), undefined);
  assert.match(completionScenes(GULLY)[0].text, /16장 끝/);
  // 장면이 바뀌며 서는 자리는 모두 발 디딜 수 있다
  const scenes = [...MAINS.flatMap(q => q.steps.filter(s => s.event === 'inspect').flatMap(s => inspectScenes(s.spot))), ...completionScenes(SPARROW), ...completionScenes(LINES)];
  const arrivals = scenes.filter(s => s.at && s.map);
  assert.ok(arrivals.length >= 8, `${arrivals.length}`);
  for (const { map, at: spot } of arrivals) assert.ok(free(map, spot), `${map} ${spot.x}, ${spot.y}`);
});

test('마른 물골: 그늘과 떼의 길, 비탈의 자리, 물지게 길은 모두 발 디딜 수 있고 비탈은 그늘에서 떨어져 있다', () => {
  for (const { shade } of SHELTERS) assert.ok(free(DRY_GULLY, shade), `${shade.x}`);
  for (const p of [...FOLLOW_PATH, ...ROLLER_POINTS, ...HAWK_POINTS, ...LEDGES, ...[0, 1, 2, 3, 4, 5].map(retryPoint)]) assert.ok(free(DRY_GULLY, p), `${p.x}, ${p.y}`);
  assert.ok(free(DRY_GULLY, SLOPE_RETRY) && !insideArena(SLOPE_FIELD, SLOPE_RETRY.x, SLOPE_RETRY.y), '다시 서는 자리는 비탈 밖이다');
  for (const p of [...ROLLER_POINTS, ...HAWK_POINTS, ...LEDGES]) assert.ok(insideArena(SLOPE_FIELD, p.x, p.y), `${p.x}, ${p.y}`);
  for (const { shade } of SHELTERS) assert.ok(!insideArena(SLOPE_FIELD, shade.x, shade.y));
  for (let i = 1; i < story.YOKE_PATH.length; i++) for (let t = 0; t <= 1; t += 0.05) {
    const a = story.YOKE_PATH[i - 1], b = story.YOKE_PATH[i], p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    assert.ok(free(GRABEN_CAMP, p), `물지게 길 ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
  }
  for (const i of [2, 3, 4, 5]) assert.ok(doorLock(at(GULLY, i), DRY_GULLY, PLATEAU_FOOT), '밤에는 골짜기를 나서지 않는다');
  assert.equal(doorLock(DONE, DRY_GULLY, PLATEAU_FOOT), undefined);
  assert.equal(FIGHT_GUIDES['rolling-slope'].id, 'rolling-slope');
});

test('메인 셋을 처음부터 끝까지 이으면 16장이 끝난다', () => {
  let state = at(SPARROW, 0);
  for (const q of MAINS) {
    if (state[q.id]?.status !== 'active') state = { ...state, [q.id]: { status: 'active', count: 0, step: 0 } };
    q.steps.forEach((step, i) => {
      const next = step.event === 'talk' ? talkTo(step.npc, state).state
        : recordEvent(state, step.event === 'kill' ? { type: 'kill', map: step.map, encounter: step.encounter } : { type: 'inspect', spot: step.spot, map: step.map }).state;
      assert.ok(i + 1 < q.steps.length ? next[q.id].step === i + 1 : next[q.id].status === 'done', `${q.id} ${i}`);
      state = next;
    });
  }
  assert.ok(steps.chapterSixteenDone(state) && !steps.irisOnLeave(state));
  assert.ok(reachedChapterCards(at(SPARROW, 0)).includes('start-16') && reachedChapterCards(DONE).includes('end-16'));
  assert.equal(chapterCardView('start-16', { quests: DONE }).title, '참새 세 마리');
  assert.match(chapterCardView('end-16', { quests: DONE }).heading, /제16장 끝/);
});

test('안내 문구는 할 일이 있는 맵에서만 나오고, 단계마다 가야 할 곳을 알려 준다', () => {
  for (const q of MAINS) q.steps.forEach((step, i) => {
    const hint = story.chapterSixteenHint(at(q, i), step.map);
    if (step.spot === 'ward-memory') assert.equal(hint, undefined);
    else assert.ok(hint, `${q.id} ${i} @ ${step.map}`);
  });
  for (const map of PLACES) assert.equal(story.chapterSixteenHint(DONE, map), undefined);
});

const texts = value => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(texts)
  : value && typeof value === 'object' ? ('text' in value ? [value.text] : Object.values(value).flatMap(texts)) : [];

test('16장의 말에는 아직 밝히지 않은 것과 장 번호가 없고, 시아는 돌아오지 않으며, 라젠은 시아가 어디 있는지 모른다', () => {
  const forbidden = /이오르하|균열|공허|태초|눈물|허무|칸토르|벨카|볼가르|드라칸|바르덴|자이레스|키엘|로엘|쌍둥이|권능|계승자|[0-9]장|지금!/;
  const folk = ['razen', 'iris', 'kairen', 'graben-gatekeeper', 'jorn', 'nora', 'sun-villager-a', 'sun-villager-b', 'hanna', 'pio', 'bram', 'benya', 'graben-clerk', 'graben-smith', 'graben-mason', 'linea', 'mirel'];
  const quests = ALL.flatMap(q => [...q.offer, ...q.reminder, ...q.done, ...q.steps.flatMap(s => [...(s.lines ?? []), ...(s.linesIf ?? []).flatMap(v => v.lines)])]);
  const stage = [story.CHAPTER_SIXTEEN_INSPECTIONS, story.RAZEN_PRICE_TEXT, story.SPARROW_TABLE_TEXT, story.WARD_MEMORY_LINES, story.LINES_TABLE_TEXT, story.FOLLOW_TEXT, story.SLOPE_DONE_LINES, story.ROUTE_TABLE_TEXT];
  const spoken = [...quests, ...EVERY.flatMap(state => folk.flatMap(n => chapterTwoDialogue(n, state) ?? []))];
  const all = [...spoken.map(l => l.text), ...stage.flatMap(texts), LETTER_SENTENCE, ...WATER_BONUS.map(b => b.line),
    ...ALL.flatMap(q => texts(QUEST_JOURNAL[q.id])), ...['start-16', 'end-16'].flatMap(id => chapterCardView(id, { quests: DONE }).lines)];
  assert.ok(all.length > 150, `${all.length}`);
  for (const text of all) assert.doesNotMatch(text, forbidden, text);
  // 요른이 신호대를 지킨 해는 숫자로 말하지 않는다
  for (const line of spoken) assert.doesNotMatch(line.text, /[0-9]+년째|(열|스무|다섯|여섯|일곱|여덟|아홉)\s?해째/, line.text);
  // 시아가 왔었다는 것은 이리스에게만 말한다
  for (const line of spoken) if (['라젠', '카이렌', '요른', '서기관'].includes(line.speaker)) assert.doesNotMatch(line.text, /시아/, line.text);
});

test('겹친 편지를 읽은 뒤 병실의 리네아는 그 이야기를 작게 나누고, 발자국은 본 뒤에만 나온다', () => {
  const said = state => (chapterTwoDialogue('linea', state) ?? []).map(l => l.text).join(' ');
  const read = { ...DONE }, before = { ...DONE };
  for (const id of ['three-lines', 'blocked-gully']) { delete read[id]; delete before[id]; }
  delete before['three-sparrows'];
  assert.match(said(before), /편지 왔어/);
  assert.match(said(read), /겹쳐 봤구나/);
  assert.doesNotMatch(said(read), /발자국/);
  assert.match(said(DONE), /발자국/);
  for (const state of [read, DONE]) assert.doesNotMatch(said(state), /시아/, '이름은 입 밖에 내지 않는다');
});

test('앞 장의 사람들도 그 뒤의 일을 안다: 페른, 순례 사제, 서기관, 브람', () => {
  const said = (npc, state) => (chapterTwoDialogue(npc, state) ?? []).map(l => l.text).join(' ');
  const upTo = id => Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === id) + 1).map(q => [q.id, doneOf(q)]));
  // 9장의 배웅 말은 10장 뒤로 남지 않고, 편지 얘기는 서신을 반 읽은 뒤에만 한다
  assert.match(said('fern', upTo('over-the-pass')), /하얀 수레가 나보다/);
  assert.match(said('fern', upTo('white-ward')), /창가 자리/);
  assert.doesNotMatch(said('fern', upTo('sun-village')), /라젠/);
  for (const id of ['half-read-letter', 'blocked-gully']) assert.match(said('fern', upTo(id)), /라젠을 만났다며/, id);
  assert.match(said('lily-priest', upTo('white-ward')), /두어 번 가 봤을 뿐/);
  assert.match(said('lily-priest', upTo('carved-gate')), /그라벤까지 다녀왔구려/);
  assert.match(said('lily-priest', DONE), /봉투만 맡았다오/);
  assert.match(said('graben-clerk', DONE), /아직입니다/);
  assert.match(said('bram', DONE), /아직 말할 때가 아니다/);
  assert.doesNotMatch(said('bram', DONE), /루안|부관|쪽문/);
});

test('시온은 가는 곳마다 리네아에게 편지를 한 장씩 쓴다 (11·12·13·15장)', () => {
  for (const id of ['carved-gate', 'ten-bells', 'stone-wearer', 'three-days']) {
    const q = quest(id), letter = [...q.done, ...q.steps.flatMap(s => s.lines ?? [])].filter(l => l.speaker === '시온의 편지');
    assert.match(letter[0]?.text ?? '', /^리네아에게\./, id);
    assert.match(letter.at(-1).text, /시온\.$/, id);
    for (const line of letter) assert.doesNotMatch(line.text, /계승자|시아가 왔|부관/, id);
  }
  assert.equal(quest('three-days').done.at(-1).speaker, '그라벤 종탑', '3부는 종탑의 불로 끝난다');
});

test('카이렌은 라젠에게 값을 치르기 전까지만 라젠을 만나 보라고 한다', () => {
  const said = step => chapterTwoDialogue('kairen', at(LINES, step)).map(l => l.text).join(' ');
  for (const step of [0, 1]) assert.match(said(step), /라젠을 만나고/, `${step}`);
  for (const step of [2, 3]) { assert.doesNotMatch(said(step), /라젠/, `${step}`); assert.match(said(step), /해받이 마을/, `${step}`); }
});
