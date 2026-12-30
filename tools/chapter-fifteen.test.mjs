// 15장 「반나절」 (docs/story-part3.md 제15장): 메인 셋(꺼진 신호대 · 창고 안의 사람들 · 사흘과 반나절), 서브 둘(휜 거울 펴기 · 꼬마 신호지기),
// 해받이 마을을 구하는 하루의 사람과 자리, 지하 창고, 장 카드, 금지어와 퍼즐 규칙. 싸움은 roof-swarm.test.mjs와 wall-descender.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ITEMS } from '../src/items/inventory.ts';
import { GEAR } from '../src/items/equipment.ts';
import { chapterCardView, reachedChapterCards } from '../src/story/chapterCards.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import * as story from '../src/story/chapterFifteen.ts';
import * as steps from '../src/story/chapterFifteenSteps.ts';
import { villageRoadBlock } from '../src/story/chapterFourteenSteps.ts';
import { DARK_SIGNAL_DONE, NIGHT_TURNS, TRACES, TraceWalk } from '../src/story/darkSignal.ts';
import { EYE_TURN, EyeTurnRun } from '../src/story/eyeTurn.ts';
import { MatchPuzzle } from '../src/story/matchPuzzle.ts';
import { MIRROR_MEND_LINES, MIRROR_PLATES, MirrorMend } from '../src/story/mirrorMend.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { storyRestart } from '../src/story/restPoints.ts';
import { ECHO_LINES, ECHO_ROUNDS, SignalEcho, showMs } from '../src/story/signalEcho.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { completionScenes } from '../src/story/talkScenes.ts';
import { DESKS, DESK_DONE, DESK_ORDER, DESK_WRONG, STAMPS } from '../src/story/threeDaysRoad.ts';
import { titleResume } from '../src/scenes/game/startMap.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { GRABEN, GRABEN_BARRACKS } from '../src/world/graben.ts';
import { GRABEN_CAMP } from '../src/world/grabenCamp.ts';
import { GRABEN_STREET } from '../src/world/grabenStreet.ts';
import { JORN_CELLAR } from '../src/world/jornCellar.ts';
import { MAPS, mapObstacles, walkable } from '../src/world/maps.ts';
import { DESCENDER_ARENA, FIELD_MIRRORS, HIDING_PATH, LAMP_LURE, SUNLIT_VILLAGE, SWARM_ARENA, SWARM_LANDINGS, SWARM_MARKS } from '../src/world/sunlitVillage.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const BEACON = quest(steps.BEACON_QUEST), CELLAR = quest(steps.CELLAR_QUEST), DAYS = quest(steps.DAYS_QUEST), MIRROR = quest(steps.MIRROR_QUEST), SIGNALER = quest(steps.SIGNALER_QUEST);
const MAINS = [BEACON, CELLAR, DAYS], SIDES = [MIRROR, SIGNALER], ALL = [...MAINS, ...SIDES];
const before = q => Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)]));
const at = (q, step) => ({ ...before(q), [q.id]: { status: 'active', count: 0, step } });
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(DAYS) + 1).map(q => [q.id, doneOf(q)]));
const side = (q, step, base = DONE) => ({ ...base, [q.id]: { status: 'active', count: 0, step } });
const EVERY = [...MAINS.flatMap(q => q.steps.map((_, i) => at(q, i))), DONE, ...SIDES.flatMap(q => q.steps.map((_, i) => side(q, i))),
  { ...DONE, ...Object.fromEntries(SIDES.map(q => [q.id, doneOf(q)])) }];
const PLACES = [GRABEN, GRABEN_BARRACKS, GRABEN_STREET, GRABEN_CAMP, SUNLIT_VILLAGE, JORN_CELLAR];
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const free = (map, p) => walkable(MAPS[map], p.x, p.y, mapObstacles(MAPS[map]));
const around = (map, p, r = 80) => [0, 45, 90, 135, 180, 225, 270, 315].some(a =>
  free(map, { x: p.x + r * Math.cos(a * Math.PI / 180), y: p.y + r * 0.75 * Math.sin(a * Math.PI / 180) }));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

test('15장 메인 셋과 서브 둘의 연결, 단락, 일지, 보상이 맞고 서브는 놓칠 수 없다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['half-read-letter', BEACON.id, CELLAR.id]);
  assert.deepEqual(MAINS.map(q => q.steps.length), [5, 4, 5]);
  assert.deepEqual(SIDES.map(q => [q.requires, q.main, q.closesAt]), [[CELLAR.id, undefined, undefined], [CELLAR.id, undefined, undefined]]);
  for (const q of MAINS) {
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    assert.equal(QUEST_JOURNAL[q.id].sections.length, q.sections.length, q.id);
  }
  for (const q of ALL) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardFlaskCharges']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
  assert.equal(ITEMS['jorn-signal-cord'].kind, 'keepsake');
  assert.equal(GEAR['sunlit-shard'].kind, 'accessory');
});

test('말할 사람은 단계마다 그 맵에 서 있고, 곁에 설 수 있고, 서로 겹치지 않으며, 한 사람이 두 곳에 있지 않다', () => {
  for (const state of EVERY) {
    const tag = JSON.stringify(state).slice(-90);
    const places = PLACES.flatMap(map => people(state, map).map(n => ({ ...n, map })));
    for (const id of ['kairen', 'iris', 'jorn', 'nora', 'razen', 'graben-clerk']) assert.ok(places.filter(n => n.id === id).length <= 1, `${id}: ${tag}`);
    for (const map of [SUNLIT_VILLAGE, JORN_CELLAR]) {
      const here = places.filter(n => n.map === map);
      here.forEach((a, i) => {
        assert.ok(free(map, a), `${a.id} (${a.x}, ${a.y}) @ ${map} ${tag}`);
        // 거울로 놈의 눈을 돌리는 동안에는 창고 문 앞에 한데 모여 차례를 기다린다 (말 거는 자리가 아니다)
        if (!steps.eyeTurnActive(state)) for (const b of here.slice(i + 1)) assert.ok(apart(talkSpot(a), talkSpot(b)) > 130, `${a.id} - ${b.id} ${apart(talkSpot(a), talkSpot(b)).toFixed(0)} @ ${map} ${tag}`);
      });
    }
  }
  for (const q of ALL) q.steps.forEach((step, i) => {
    if (step.event !== 'talk') return;
    const person = people(SIDES.includes(q) ? side(q, i) : at(q, i), step.map).find(n => n.id === step.npc);
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${step.map}`);
    assert.ok(around(step.map, talkSpot(person)), `${q.id} ${i}`);
  });
  for (const q of SIDES) assert.ok(people(DONE, SUNLIT_VILLAGE).some(n => n.id === q.giver), q.giver);
});

test('살펴보는 자리는 제 단계에만 있고 이름이 있으며 곁에 설 수 있다', () => {
  for (const q of ALL) q.steps.forEach((step, i) => {
    if (step.event !== 'inspect') return;
    const state = SIDES.includes(q) ? side(q, i) : at(q, i), id = `story-${step.spot}`;
    const spot = chapterTwoSpots(state, step.map).find(s => s.id === id);
    if (!spot) return; // 흔적, 눈 돌리기, 신호 따라 하기는 무대가 자리를 낸다 (world/stages/sunlitRescue.ts)
    assert.notEqual(storySpotLabel(spot.id).text, '◆ 살펴보기', spot.id);
    assert.equal(storySpotLabel(spot.id).color, q.main ? '#ffd23f' : '#8cf29e', spot.id);
    assert.ok(around(step.map, spot, 60), spot.id);
    if (i + 1 < q.steps.length) assert.ok(!chapterTwoSpots(SIDES.includes(q) ? side(q, i + 1) : at(q, i + 1), step.map).some(s => s.id === id), `${id}는 다음 단계에 없다`);
  });
});

test('구하는 하루는 새벽, 낮, 해 질 녘, 밤으로 흐르고, 쓰러지거나 이어 하면 그 자리에서 시작한다', () => {
  assert.equal(villageRoadBlock(at(BEACON, 1)), undefined);
  assert.equal(shadeFor(at(BEACON, 0), GRABEN_BARRACKS, true), 'ferry-night-indoor');
  assert.deepEqual([at(BEACON, 1), at(CELLAR, 2), at(DAYS, 0), at(DAYS, 1), at(DAYS, 2)].map(s => shadeFor(s, SUNLIT_VILLAGE, false)), ['dusk', undefined, 'dusk', 'camp-night', undefined]);
  for (const state of [...[1, 2, 3, 4].map(i => at(BEACON, i)), ...[0, 1, 2, 3].map(i => at(CELLAR, i)), at(DAYS, 0), at(DAYS, 1)]) {
    const again = storyRestart(state);
    assert.ok([SUNLIT_VILLAGE, JORN_CELLAR].includes(again?.map), JSON.stringify(state).slice(-60));
    assert.ok(free(again.map, again.at));
    assert.equal(titleResume(state, 'seen', true)?.map, again.map);
  }
  assert.equal(storyRestart(at(DAYS, 2)), undefined);
  assert.match(completionScenes(DAYS)[0].text, /15장 끝 · 3부 끝/);
});

test('싸울 자리, 짚는 자리, 내려오는 자리, 건너는 길, 사람들이 서는 자리는 모두 발 디딜 수 있다', () => {
  for (const p of [...SWARM_MARKS, ...SWARM_LANDINGS]) {
    assert.ok(free(SUNLIT_VILLAGE, p), `${p.x}, ${p.y}`);
    assert.ok(insideArena(SWARM_ARENA, p.x, p.y));
  }
  for (const p of [...HIDING_PATH, story.SWARM_RETRY, story.CELLAR_RETRY, story.DESCENDER_RETRY, story.RELIEF_AT, story.RESCUE_ARRIVAL]) assert.ok(free(SUNLIT_VILLAGE, p), `${p.x}, ${p.y}`);
  assert.ok(free(SUNLIT_VILLAGE, LAMP_LURE) && insideArena(DESCENDER_ARENA, LAMP_LURE.x, LAMP_LURE.y));
  assert.ok(!insideArena(SWARM_ARENA, story.SWARM_RETRY.x, story.SWARM_RETRY.y) && !insideArena(DESCENDER_ARENA, story.DESCENDER_RETRY.x, story.DESCENDER_RETRY.y));
  // 보스전에서 카이렌과 이리스와 요른은 결계 바깥에 있다
  for (const p of [story.KAIREN_PRESSES, story.IRIS_WITH_CORD, story.JORN_WITH_CORD, story.KAIREN_COUNTS]) assert.ok(!insideArena(DESCENDER_ARENA, p.x, p.y) && !insideArena(SWARM_ARENA, p.x, p.y), `${p.x}`);
});

test('메인 셋을 처음부터 끝까지 이으면 15장이 끝난다', () => {
  let state = at(BEACON, 0);
  for (const q of MAINS) {
    if (state[q.id]?.status !== 'active') state = { ...state, [q.id]: { status: 'active', count: 0, step: 0 } };
    q.steps.forEach((step, i) => {
      const next = step.event === 'talk' ? talkTo(step.npc, state).state
        : recordEvent(state, step.event === 'kill' ? { type: 'kill', map: step.map, encounter: step.encounter } : { type: 'inspect', spot: step.spot, map: step.map }).state;
      assert.ok(i + 1 < q.steps.length ? next[q.id].step === i + 1 : next[q.id].status === 'done', `${q.id} ${i}`);
      state = next;
    });
  }
  assert.ok(steps.chapterFifteenDone(state) && !steps.kairenAway(state));
  assert.ok(reachedChapterCards(at(BEACON, 0)).includes('start-15') && reachedChapterCards(DONE).includes('end-15'));
  assert.equal(chapterCardView('start-15', { quests: DONE }).title, '반나절');
  assert.match(chapterCardView('end-15', { quests: DONE }).heading, /제3부 끝/);
});

test('꺼진 불 읽기: 흔적 넷을 다 보아야 차례를 맞추고, 돌 → 천 → 문 → 거울의 차례만 맞는다', () => {
  const walk = new TraceWalk();
  for (const t of TRACES) { assert.ok(!walk.done); assert.ok(walk.look(t.id)); assert.ok(!walk.look(t.id)); }
  assert.ok(walk.done);
  const puzzle = new MatchPuzzle(NIGHT_TURNS, TRACES.map(t => t.id));
  assert.equal(puzzle.place('covered-lamp'), false);
  for (const id of ['fallen-stones', 'covered-lamp', 'barred-door', 'bent-mirror']) assert.ok(puzzle.place(id), id);
  assert.ok(puzzle.done);
});

test('사흘이 걸린 길: 책상 여섯에서 반나절씩, 도장의 시각이 빈틈없이 이어진다', () => {
  for (let i = 1; i < STAMPS.length; i++) assert.equal(STAMPS[i].from, STAMPS[i - 1].to);
  assert.deepEqual(new Set(STAMPS.map(s => s.answer)), new Set(DESKS.map(d => d.id)));
  assert.ok(DESKS.length <= 6, '고르기 창은 여섯 줄까지다');
  const puzzle = new MatchPuzzle(STAMPS, DESKS.map(d => d.id));
  assert.equal(puzzle.place('seal'), false);
  for (const s of STAMPS) assert.ok(puzzle.place(s.answer));
  assert.ok(puzzle.done);
});

/** 거울을 정해 준 대로 벗기며 끝까지 돌린다 */
function turnEyes(pick, ms = 180000) {
  const run = new EyeTurnRun(HIDING_PATH, FIELD_MIRRORS.length);
  let now = 0, order = [];
  while (!run.done && now < ms) {
    now += 16;
    const mirror = pick(run, now);
    if (mirror !== undefined && run.uncover(mirror, now)) order.push(mirror);
    run.step(now, 16);
  }
  return { run, now, order };
}

test('눈 돌리기: 아이들과 어른들은 거울 하나로 다음 자리에 닿고, 다리를 저는 요른은 거울을 이어 벗겨야 닿는다', () => {
  const probe = new EyeTurnRun(HIDING_PATH, FIELD_MIRRORS.length), legs = [0, 1, 2];
  for (const g of [0, 1]) for (const c of legs) assert.ok(probe.legMs(c, g) < EYE_TURN.holdMs - 300, `${EYE_TURN.groups[g].name} ${c}`);
  assert.ok(legs.some(c => probe.legMs(c, 2) > EYE_TURN.holdMs), '요른에게는 한 번으로 모자란 길이 있다');
  assert.ok(legs.every(c => probe.legMs(c, 2) < EYE_TURN.holdMs * 2 - 1200), '둘이면 넉넉하다');
  const ready = (r, t) => FIELD_MIRRORS.map((_, m) => m).find(m => r.mirrorLeft(m, t) <= 0);
  // 이어 벗기기: 눈이 돌아오기 직전에 다음 거울을 벗긴다. 두 거울이 모두 통할 때만 요른을 보낸다
  const free = (r, t) => FIELD_MIRRORS.filter((_, m) => r.mirrorLeft(m, t) <= 0).length;
  const { run, now, order } = turnEyes((r, t) => r.gaze === undefined ? (free(r, t) >= 2 ? ready(r, t) : undefined) : r.walked !== undefined && r.gazeLeft(t) < 400 ? ready(r, t) : undefined);
  assert.ok(run.done && run.caught === 0, `들킨 수 ${run.caught}`);
  assert.ok(new Set(order).size > 1 && now < 120000, `${now}`);
  // 한 거울만 벗기면 요른이 들켜 창고로 돌아간다
  const lone = turnEyes((r, t) => r.mirrorLeft(0, t) <= 0 ? 0 : undefined);
  assert.ok(!lone.run.done && lone.run.caught > 0);
});

test('거울 펴기: 두드리면 곁의 자리도 함께 뒤집히고, 어떻게 망쳐도 다시 다 펼 수 있다', () => {
  const solve = start => {
    for (let n = 0; n < 32; n++) {
      const plates = [...start];
      for (let i = 0; i < 5; i++) if (n >> i & 1) for (const j of [i - 1, i, i + 1]) if (j in plates) plates[j] = !plates[j];
      if (plates.every(p => !p)) return [0, 1, 2, 3, 4].filter(i => n >> i & 1);
    }
    return undefined;
  };
  const mend = new MirrorMend();
  assert.equal(mend.left, 2);
  for (const i of [1, 4, 2]) mend.tap(i);
  const rest = solve(mend.dents);
  assert.ok(rest, '두드린 뒤에도 풀 수 있다');
  for (const i of rest) mend.tap(i);
  assert.ok(mend.done);
  assert.equal(MIRROR_PLATES.length, 5);
});

test('신호 따라 하기: 세 판을 똑같이 하면 끝나고, 틀리면 그 판을 다시 보여 준다', () => {
  const echo = new SignalEcho();
  let now = 0;
  echo.show(now);
  assert.equal(echo.press('s', now + 100), 'early');
  now += showMs(ECHO_ROUNDS[0]);
  assert.equal(echo.press('l', now), 'wrong');
  assert.equal(echo.phase(now), 'show');
  const results = [];
  for (const round of ECHO_ROUNDS) {
    now += showMs(round);
    for (const beat of round) results.push(echo.press(beat, now));
  }
  assert.deepEqual(results.filter(r => r !== 'ok'), ['round', 'round', 'done']);
});

test('15장의 말에는 아직 밝히지 않은 것과 장 번호가 없고, 앞날을 암시하지 않으며, 카이렌은 다른 계승자를 모른다', () => {
  const forbidden = /이오르하|균열|공허|태초|눈물|허무|칸토르|볼가르|드라칸|바르덴|자이레스|키엘|로엘|쌍둥이|권능|계승자|[0-9]장|지금!/;
  const folk = ['razen', 'iris', 'kairen', 'graben-gatekeeper', 'jorn', 'nora', 'sun-villager-a', 'sun-villager-b', 'hanna', 'benya', 'graben-clerk', 'graben-smith', 'graben-mason'];
  const spoken = [
    ...ALL.flatMap(q => [...q.offer, ...q.reminder, ...q.done, ...q.steps.flatMap(s => [...(s.lines ?? []), ...(s.linesIf ?? []).flatMap(v => v.lines)])]),
    ...Object.values(story.CHAPTER_FIFTEEN_INSPECTIONS).flat(), ...story.SWARM_DONE_LINES, ...story.DESCENDER_DONE_LINES, ...Object.values(story.EYE_TURN_LINES).flat().filter(l => l.text),
    ...TRACES.flatMap(t => t.lines), ...DARK_SIGNAL_DONE, ...DESK_ORDER, ...DESK_WRONG, ...DESK_DONE, ...MIRROR_MEND_LINES.done, ...ECHO_LINES.done,
    ...EVERY.flatMap(state => folk.flatMap(n => chapterTwoDialogue(n, state) ?? [])),
  ];
  const texts = [...spoken.map(l => l.text), ...ALL.flatMap(q => [QUEST_JOURNAL[q.id].summary, QUEST_JOURNAL[q.id].outcome, ...QUEST_JOURNAL[q.id].log, ...(QUEST_JOURNAL[q.id].sections ?? [])]),
    ...['start-15', 'end-15'].flatMap(id => chapterCardView(id, { quests: DONE }).lines)];
  for (const text of texts) assert.doesNotMatch(text, forbidden, text);
  for (const line of spoken) if (line.speaker === '라젠') assert.doesNotMatch(line.text, /시아/, line.text);
});

test('구조 소식: 15장을 마치면 그라벤과 야영지 사람들이 모두 소식을 들은 말을 하고, 그 전에는 하지 않는다', () => {
  const last = at(DAYS, DAYS.steps.length - 1);
  const heard = ['graben-mason', 'graben-knight-a', 'graben-knight-b', 'graben-merchant', 'graben-smith', 'graben-medic', 'razen',
    'bram', 'pio', 'hanna', 'orsa', 'toma', 'benya', 'ida'];
  for (const npc of heard) {
    const after = chapterTwoDialogue(npc, DONE), earlier = chapterTwoDialogue(npc, last);
    assert.ok(after?.length, npc);
    assert.notDeepEqual(after, earlier, `${npc}: 마치기 전에는 예전 말`);
    for (const { text } of after) {
      assert.ok(text.length <= 90, `${npc}: ${text}`);
      assert.doesNotMatch(text, /칸토르|이오르하|균열|공허|태초|눈물|허무|계승자/, npc);
    }
  }
});
