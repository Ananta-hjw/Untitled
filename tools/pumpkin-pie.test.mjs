import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOODED_FIGURE, PIE_BARREL, PIE_CHASE_PATH, PIE_CHASE_START, PIE_HIDEOUT, PIE_REVEAL_LINES, PIE_SPOTS, PIE_SUSPECTS,
  parsePieGuess, pieBesideRuan, pieChase, pieHideLines, pieRevealLines,
} from '../src/story/pumpkinPie.ts';
import { QUESTS, talkTo } from '../src/story/quests.ts';
import { chapterDialogue, chapterNpcs } from '../src/story/chapterOne.ts';
import { talkPlan } from '../src/story/talkPlan.ts';
import { inspectScenes } from '../src/story/talkScenes.ts';
import { SNEAKER, STEALTH, Sneaker, coverOf, seenDistance } from '../src/world/stealth.ts';
import { MAPS, mapObstacles } from '../src/world/maps.ts';
import { insideObstacle } from '../src/world/obstacles.ts';

const def = QUESTS.find(q => q.id === 'pumpkin-pie');
/** `last`까지의 메인을 모두 마친 상태 */
function mainsThrough(last) {
  const state = {};
  for (const q of QUESTS.filter(q => q.main)) {
    state[q.id] = { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    if (q.id === last) break;
  }
  return state;
}
const at = (step, mains = 'watch-report') => ({ ...mainsThrough(mains), 'pumpkin-pie': { status: 'active', step, count: 0 } });
const inside = (o, x, y) => insideObstacle(o, x, y);

test('초소에 소식을 전한 뒤 로제타가 부탁하고, 축제 전야가 열리면 더는 받을 수 없다', () => {
  assert.equal(talkTo('rosetta', mainsThrough('ruan-forest'))?.accepted, undefined);
  assert.equal(talkTo('rosetta', mainsThrough('watch-report'))?.accepted?.id, 'pumpkin-pie');
  const eve = { ...mainsThrough('moth-trail'), 'festival-eve': { status: 'active', step: 0, count: 0 } };
  assert.notEqual(talkTo('rosetta', eve)?.accepted?.id, 'pumpkin-pie');
  assert.ok(def.dayOnly && !def.main);
  assert.deepEqual([def.rewardXp, def.rewardGold], [30, 40]);
});

test('테온은 도시락을 받았는지에 따라 다르게 대답한다', () => {
  const words = state => talkTo('teon', state).lines.map(l => l.text).join(' ');
  assert.match(words(at(1)), /배는 고프지만/);
  assert.match(words({ ...at(1), 'teon-lunch': { status: 'done', count: 1 } }), /도시락 먹어서 배불러/);
});

test('통 뒤에 숨기 전에 범인을 묻고, 틀려도 대사만 달라진다', () => {
  assert.deepEqual(talkPlan({ id: PIE_SPOTS['pie-barrel'].id }, at(3), { map: 'in-inn', gold: 0 }), { kind: 'pie-guess', spot: 'pie-barrel' });
  assert.ok(PIE_SUSPECTS.length <= 4 && PIE_SUSPECTS.some(s => s.id === 'ruan'));
  const ends = PIE_SUSPECTS.map(s => pieHideLines(s.id).slice(1).map(l => l.text).join());
  assert.equal(new Set(ends).size, 1, '무엇을 고르든 본 것은 같다');
  assert.notEqual(pieRevealLines('ruan')[0].text, pieRevealLines('teon')[0].text);
  assert.deepEqual(pieRevealLines(undefined), PIE_REVEAL_LINES);
  assert.equal(parsePieGuess('ruan'), 'ruan');
  assert.equal(parsePieGuess('누구'), undefined);
});

test('통 뒤를 나서면 여관 앞에서 뒤쫓기가 시작되고, 그동안 광장에 루안은 없다', () => {
  const [scene] = inspectScenes('pie-barrel', undefined, at(4));
  assert.equal(scene.map, 'village');
  assert.deepEqual(scene.at, { ...PIE_CHASE_START });
  assert.ok(pieChase(at(4), 'village'));
  assert.ok(!pieChase(at(4), 'in-inn') && !pieChase(at(5), 'village'));
  const ids = (state) => chapterNpcs(MAPS.village.npcs, state, 'village').map(n => n.id);
  assert.ok(!ids(at(4)).includes('ruan'));
  assert.ok(ids(at(5)).includes('ruan'));
});

test('뒤쫓는 길은 모두 걸을 수 있고, 시작하자마자 들키지 않는다', () => {
  const obstacles = mapObstacles(MAPS.village), bounds = MAPS.village.bounds;
  const free = (x, y) => x > bounds.left && x < bounds.right && y > bounds.top && y < bounds.bottom && !obstacles.some(o => inside(o, x, y));
  assert.ok(free(PIE_CHASE_START.x, PIE_CHASE_START.y));
  for (let i = 1; i < PIE_CHASE_PATH.length; i++) {
    const a = PIE_CHASE_PATH[i - 1], b = PIE_CHASE_PATH[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10);
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
      assert.ok(free(x, y), `길이 막혔다: ${x.toFixed(0)}, ${y.toFixed(0)}`);
    }
  }
  assert.deepEqual([HOODED_FIGURE.x, HOODED_FIGURE.y], [PIE_HIDEOUT.x, PIE_HIDEOUT.y]);
  assert.ok(!inside(PIE_BARREL, PIE_SPOTS['pie-barrel'].x, PIE_SPOTS['pie-barrel'].y));
});

/** 시온이 `keep`만큼 떨어져 지나간 길을 그대로 따라가면 들키는지와, 걸린 시간(ms) */
function follow(keep) {
  const cover = coverOf(mapObstacles(MAPS.village)), thief = new Sneaker(PIE_CHASE_PATH);
  const hero = { ...PIE_CHASE_START }, trail = [];
  let seen = false, t = 0;
  for (; !thief.arrived && t < 180_000; t += 16) {
    thief.step(16, hero);
    trail.push({ x: thief.x, y: thief.y });
    if (seenDistance({ x: thief.x, y: thief.y, facing: thief.facing() }, hero.x, hero.y, cover) !== undefined) seen = true;
    if (Math.hypot(thief.x - hero.x, thief.y - hero.y) < keep) continue;
    const next = trail[0], d = Math.hypot(next.x - hero.x, next.y - hero.y), step = 300 * 0.016;
    if (d <= step) trail.shift();
    else { hero.x += (next.x - hero.x) / d * step; hero.y += (next.y - hero.y) / d * step; }
  }
  return { seen, arrived: thief.arrived, t };
}

test('거리를 두고 따라가면 들키지 않고 1분 안에 닿고, 바짝 붙으면 들킨다', () => {
  const far = follow(STEALTH.range + 60);
  assert.ok(far.arrived && !far.seen, JSON.stringify(far));
  assert.ok(far.t < 60_000, `${far.t}`);
  assert.ok(follow(200).seen);
});

test('멀리 떨어지면 기다려 주고, 돌아보기 전에는 늘 멈칫한다', () => {
  const thief = new Sneaker([{ x: 0, y: 0 }, { x: 100, y: 0, looks: ['left'] }, { x: 200, y: 0 }]);
  thief.step(1000, { x: -SNEAKER.waitBeyond - 10, y: 0 });
  assert.deepEqual([thief.x, thief.walking], [0, false]);
  for (let i = 0; i < 100 && !thief.warning; i++) thief.step(16, { x: -300, y: 0 });
  assert.ok(thief.warning && thief.facing().x > 0, '아직 앞을 본다');
  thief.step(SNEAKER.warnMs, { x: -300, y: 0 });
  assert.ok(thief.facing().x < 0 && !thief.walking, '뒤를 돌아본다');
  thief.step(SNEAKER.lookMs, { x: -300, y: 0 });
  thief.step(16, { x: -300, y: 0 });
  assert.ok(thief.walking && thief.facing().x > 0, '다시 걷는다');
});

test('로제타에게 알리는 일은 잔치를 여는 물음보다 먼저다', () => {
  const state = { ...at(5, 'moth-trail'), 'festival-eve': { status: 'active', step: 2, count: 0 } };
  const plan = talkPlan({ id: 'npc-rosetta' }, state, { map: 'in-inn', gold: 0 });
  assert.equal(plan.result?.completed?.id, 'pumpkin-pie');
  assert.equal(plan.result.state['festival-eve'].status, 'active');
  const after = talkPlan({ id: 'npc-rosetta' }, plan.result.state, { map: 'in-inn', gold: 0 });
  assert.equal(after.kind, 'confirm-festival');
});

test('습격 뒤 다친 루안 곁에 파이가 놓이고, 1장이 끝나면 치운다', () => {
  const pie = { 'pumpkin-pie': { status: 'done', step: 5, count: 1 } };
  const after = { ...mainsThrough('village-raid'), ...pie };
  assert.ok(pieBesideRuan(after));
  assert.match(chapterDialogue('ruan', after).at(-1).text, /고양이 몫/);
  assert.equal(chapterDialogue('ruan', mainsThrough('village-raid')).length, 1);
  assert.ok(!pieBesideRuan({ ...mainsThrough('first-sword'), ...pie }));
  assert.ok(!pieBesideRuan({ ...mainsThrough('watch-report'), ...pie }));
});
