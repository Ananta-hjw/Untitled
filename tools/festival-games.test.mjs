import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BELL_POLES, FESTIVAL_GAMES, FESTIVAL_PLACES, FESTIVAL_WALK_IN, FIREFLY_AREA, MEDAL_GOLD, PUMPKIN_PILE_FOOTPRINT, RELEASE_CUES, RELEASE_LINES, feastReady, festivalEveStep, festivalGamesOpen,
  festivalHosts, festivalInvite, gradeText, medalFor, parseFestivalRecords, placeFestivalHosts, recordFestivalGame, resultLines, serializeFestivalRecords,
} from '../src/story/festivalGames.ts';
import { PUMPKIN, PumpkinRun, pumpkinThrows } from '../src/story/pumpkinSlash.ts';
import { BELLS, BELL_TARGETS, BellRun, aimAt, targetAt, targetVisible } from '../src/story/bellToss.ts';
import { FIREFLIES, FireflyRun, inFireflyArea } from '../src/story/fireflyCatch.ts';
import { chapterDialogue, chapterNpcs } from '../src/story/chapterOne.ts';
import { continueMainQuest, markerFor, questDef, recordEvent, talkTo, QUESTS } from '../src/story/quests.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { NPCS } from '../src/world/npcs.ts';

/** 같은 씨앗이면 같은 수가 나오는 난수 */
function seeded(seed) {
  return () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
}

/** 앞 메인을 모두 마치고 축제 전야의 step 단계 */
function eve(step) {
  const state = {};
  for (const q of QUESTS.filter(q => q.main)) {
    if (q.id === 'festival-eve') return { ...state, [q.id]: { status: 'active', count: 0, step } };
    state[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need };
  }
}

test('축제 전야: 시아와 이야기 → 반딧불이 잡기 → 로제타, 놀이를 해야 잔치를 열 수 있다', () => {
  let state = eve(0);
  assert.equal(markerFor('sia', state), 'target');
  const early = talkTo('rosetta', state);
  assert.equal(early.progressed ?? early.completed, undefined);
  assert.match(early.lines[0].text, /시아/);
  state = talkTo('sia', state).state;
  assert.equal(festivalEveStep(state), 1);
  assert.equal(markerFor('sia', state), 'target', '놀이를 할 때까지 시아를 가리킨다');
  assert.equal(feastReady(state), false);
  state = recordEvent(state, { type: 'inspect', spot: 'festival-fireflies', map: 'village' }).state ?? recordEvent(state, { type: 'inspect', spot: 'festival-fireflies', map: 'village' });
  assert.equal(festivalEveStep(state), 2);
  assert.ok(feastReady(state));
  const feast = talkTo('rosetta', state);
  assert.equal(feast.completed.id, 'festival-eve');
  assert.equal(festivalGamesOpen(feast.state), false);
});

test('놀이가 열린 광장에는 도란·메리나·시아가 제자리에 서고, 가게와 북쪽 마을에는 없다', () => {
  const state = eve(0);
  const hosts = ['doran', 'merina', 'sia'];
  const square = chapterNpcs([...NPCS], state, 'village');
  for (const id of hosts) {
    const found = square.filter(n => n.id === id);
    assert.equal(found.length, 1);
    assert.equal(found[0].inside, undefined);
    assert.equal(found[0].wander, undefined);
    assert.equal(found[0].area, 'village');
  }
  for (const map of ['in-smithy', 'in-store', 'village-north']) {
    assert.ok(!chapterNpcs([...NPCS], state, map).some(n => hosts.includes(n.id)), map);
  }
  // 전야 앞뒤에는 옮기지 않는다.
  const before = continueMainQuest({ 'ruan-training': { status: 'done', count: 3 } });
  assert.deepEqual(placeFestivalHosts([...NPCS], NPCS, before, 'village'), [...NPCS]);
});

test('자리: 사람·시온·걸어 나오는 길·장대가 모두 걸을 수 있는 땅이고 출구와 서로에게서 떨어져 있다', () => {
  const map = MAPS.village;
  const pile = p => ((p.x - PUMPKIN_PILE_FOOTPRINT.x) / (PUMPKIN_PILE_FOOTPRINT.rx + 20)) ** 2 + ((p.y - PUMPKIN_PILE_FOOTPRINT.y) / (PUMPKIN_PILE_FOOTPRINT.ry + 12)) ** 2 < 1;
  const ok = (p, name) => {
    assert.ok(walkable(map, p.x, p.y), `${name} (${p.x}, ${p.y})`);
    assert.equal(findExit(map, p.x, p.y), undefined, name);
    assert.ok(!pile(p), `${name}이(가) 호박 더미에 걸린다`);
  };
  for (const [id, { at, hero, camera }] of Object.entries(FESTIVAL_PLACES)) {
    ok(at, id); ok(hero, `${id} 시온`);
    for (const p of [at, hero]) assert.ok(Math.abs(p.x - camera.x) < 560 && Math.abs(p.y - camera.y) < 300, `${id} 화면 안`);
    const path = [...FESTIVAL_WALK_IN[FESTIVAL_GAMES[id].host], at];
    for (let i = 1; i < path.length; i++) {
      for (let k = 0; k <= 40; k++) {
        ok({ x: path[i - 1].x + (path[i].x - path[i - 1].x) * k / 40, y: path[i - 1].y + (path[i].y - path[i - 1].y) * k / 40 }, `${id} 걸어 나오는 길`);
      }
    }
  }
  for (const pole of BELL_POLES) ok(pole, '방울 장대');
  const hosts = festivalHosts(NPCS);
  for (const a of hosts) for (const b of hosts) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 400);
});

test('놀이 제안: 도란과 메리나는 가게도 함께, 시아는 이야기한 뒤부터. 전야가 아니면 예전 그대로', () => {
  assert.deepEqual(talkOffer('npc-doran', 'village', eve(2), undefined), { kind: 'festival-game', game: 'pumpkin', shop: { kind: 'gear-shop', shop: 'doran' } });
  assert.deepEqual(talkOffer('npc-merina', 'village', eve(0), undefined), { kind: 'festival-game', game: 'bells', shop: { kind: 'item-shop', shop: 'merina' } });
  assert.equal(talkOffer('npc-sia', 'village', eve(0), undefined), undefined);
  assert.equal(talkOffer('npc-sia', 'village', eve(1), { progressed: { id: 'festival-eve' } }).game, 'fireflies');
  assert.equal(talkOffer('npc-sia', 'village', eve(2), undefined).game, 'fireflies');
  // 광장에서 담금질 재료를 끝내도 도란의 손질을 보여 준다.
  assert.equal(talkOffer('npc-doran', 'village', eve(2), { completed: { id: 'doran-gel' } }).kind, 'gear-shop');
  const day = eve(0); delete day['festival-eve'];
  assert.equal(talkOffer('npc-merina', 'in-store', day, undefined).kind, 'item-shop');
  assert.equal(talkOffer('npc-doran', 'village', day, undefined), undefined);
  for (const id of ['doran', 'merina', 'sia']) assert.deepEqual(chapterDialogue(id, eve(2)), festivalInvite(id, eve(2)));
});

test('등급과 상금: 등급이 오른 만큼만 더 주고 최고 기록만 남긴다', () => {
  assert.deepEqual([0, 16, 28, 40].map(n => medalFor('pumpkin', n)), ['none', 'bronze', 'silver', 'gold']);
  const first = recordFestivalGame({}, 'bells', 7);
  assert.deepEqual([first.medal, first.gold, first.isBest], ['bronze', MEDAL_GOLD.bronze, true]);
  const second = recordFestivalGame(first.best, 'bells', 17);
  assert.deepEqual([second.medal, second.gold], ['gold', 20]);
  const worse = recordFestivalGame(second.best, 'bells', 3);
  assert.deepEqual([worse.medal, worse.gold, worse.isBest, worse.best.bells], ['none', 0, false, 17]);
  assert.deepEqual(parseFestivalRecords(serializeFestivalRecords(worse.best)), { bells: 17 });
  for (const raw of [null, '{', '{"best":{"bells":-1,"x":3}}', '3', '{"best":{"bells":"9"}}']) assert.deepEqual(parseFestivalRecords(raw), {});
  assert.match(gradeText('bells', 17), /최고 17점 \(금\)/);
});

test('대사: 이기고 지는 말이 다르고, 놓아주는 장면은 반딧불이가 꺼졌다고 말하지 않는다', () => {
  assert.notDeepEqual(resultLines('fireflies', 'gold', true), resultLines('fireflies', 'gold', false));
  for (const index of Object.keys(RELEASE_CUES)) assert.ok(RELEASE_LINES[index]);
  const all = [...RELEASE_LINES, ...Object.values(FESTIVAL_GAMES).flatMap(g => [...g.intro, ...Object.values(g.results).flat()])];
  for (const { text } of all) assert.doesNotMatch(text, /사라|꺼졌|꺼져|소멸|이오르하|공허|태초|균열/);
  assert.deepEqual(questDef('festival-eve').steps[1].reward, { items: [{ id: 'sia-festival-ribbon', count: 1 }] });
});

test('호박 베기: 첫 셋은 호박, 냄비는 잇달아 오지 않고, 때를 맞추면 3점 어긋나면 1점 냄비는 −2점', () => {
  for (let seed = 1; seed < 40; seed++) {
    const thrown = pumpkinThrows(seeded(seed));
    assert.equal(thrown.filter(t => t.kind === 'pumpkin').length, PUMPKIN.pumpkins);
    assert.ok(thrown.slice(0, 3).every(t => t.kind === 'pumpkin'));
    thrown.forEach((t, i) => {
      if (i === 0) { assert.ok(t.at >= t.flightMs); return; }
      assert.ok(t.at - thrown[i - 1].at > PUMPKIN.looseMs * 2, '한 번에 하나만 벨 수 있는 간격');
      assert.ok(!(t.kind === 'pot' && thrown[i - 1].kind === 'pot'));
    });
    assert.ok(thrown.at(-1).at + PUMPKIN.looseMs < PUMPKIN.durationMs);
  }
  const run = new PumpkinRun(seeded(7));
  const [first, second, third] = run.thrown;
  run.step(first.at);
  assert.equal(run.slash(), 'perfect');
  run.step(second.at - run.t + PUMPKIN.perfectMs + 20);
  assert.equal(run.slash(), 'loose');
  assert.equal(run.score, 4);
  run.step(200);
  assert.equal(run.slash(), 'whiff');
  assert.equal(run.slash(), undefined, '헛손질하면 잠깐 벨 수 없다');
  run.step(third.at + PUMPKIN.looseMs + 1 - run.t);
  assert.equal(third.result, 'missed');
  const pot = run.thrown.find(t => t.kind === 'pot');
  run.step(pot.at - run.t);
  assert.equal(run.slash(), 'pot');
  assert.equal(run.score, 2);
  // 모두 딱 맞춰 베면 금을 넉넉히 넘는다.
  const best = new PumpkinRun(seeded(3));
  for (const t of best.thrown) { best.step(t.at - best.t); if (t.kind === 'pumpkin') best.slash(); }
  assert.equal(best.score, 48);
  best.step(PUMPKIN.durationMs);
  assert.ok(best.over);
});

test('방울 맞히기: 콩주머니 열 개, 과녁은 모든 방울을 지나고, 금방울은 나올 때만 맞는다', () => {
  for (const target of BELL_TARGETS) {
    let reached = false;
    for (let t = 0; t < BELLS.durationMs && !reached; t += 16) {
      const a = aimAt(t), p = targetAt(target, t + BELLS.flyMs);
      reached = targetVisible(target, t + BELLS.flyMs) && Math.hypot(a.x - p.x, a.y - p.y) < target.radius;
    }
    assert.ok(reached, target.kind);
  }
  assert.ok(!targetVisible(BELL_TARGETS.find(t => t.kind === 'gold'), 0));
  const run = new BellRun();
  let thrown = 0;
  while (!run.over) { if (run.toss()) thrown++; run.step(16); }
  assert.equal(thrown, BELLS.bags);
  assert.ok(run.bags.every(b => b.hit));
  assert.ok(run.t < BELLS.durationMs, '다 던지면 시간을 기다리지 않고 끝난다');
  const idle = new BellRun();
  idle.step(BELLS.durationMs);
  assert.ok(idle.over);
});

test('반딧불이 잡기: 빛날 때만 잡히고, 자리는 풀밭 안의 걸을 수 있는 곳이며, 부지런하면 시아를 이긴다', () => {
  const canRest = p => walkable(MAPS.village, p.x, p.y);
  const move = (p, to, speed, ms) => {
    const d = Math.hypot(to.x - p.x, to.y - p.y), s = Math.min(d, speed * ms / 1000);
    if (d > 1) { p.x += (to.x - p.x) / d * s; p.y += (to.y - p.y) / d * s; }
  };
  const play = (seed, active) => {
    const run = new FireflyRun(FIREFLY_AREA, canRest, seeded(seed));
    const hero = { ...FESTIVAL_PLACES.fireflies.hero }, sia = { ...FESTIVAL_PLACES.fireflies.at };
    while (!run.over) {
      const dark = run.flies.filter(f => !f.lit && f.nextAt > run.t + 16).map(f => ({ x: f.x, y: f.y }));
      const got = run.step(16, hero, sia);
      for (const { at } of got) assert.ok(!dark.some(d => d.x === at.x && d.y === at.y), '꺼진 반딧불이는 잡히지 않는다');
      for (const f of run.flies) assert.ok(inFireflyArea(FIREFLY_AREA, f) && canRest(f));
      if (run.siaTarget) move(sia, run.siaTarget, FIREFLIES.siaSpeed, 16);
      const near = run.flies.filter(f => f.lit).sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))[0];
      if (active && near) move(hero, near, FIREFLIES.heroSpeed, 16);
    }
    return run;
  };
  for (let seed = 1; seed <= 8; seed++) {
    const keen = play(seed, true), still = play(seed, false);
    assert.ok(keen.won && medalFor('fireflies', keen.caught.hero) !== 'none', `${keen.caught.hero} : ${keen.caught.sia}`);
    assert.ok(!still.won && still.caught.sia >= 8);
  }
});
