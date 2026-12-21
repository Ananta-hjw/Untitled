import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRAM_DUEL, NO_DUEL, NO_FRONTAL_HITS, afterDuel, bramPhase, counterCatches, duelFloor, duelOutcome, flankGoal, frontalHit,
  heroDuelFloor, nextBramSkill, parseBramDuel, rematchOffered, requestRematch, serializeBramDuel, shoveReaches, sidestepVector,
  skillGap, tempo, wideWindups,
} from '../src/combat/bramDuel.ts';
import { MONSTERS } from '../src/combat/monsterTypes.ts';
import { BRAM_DUEL_RISE, bramDuelEndSteps, bramDuelRestSpots } from '../src/story/chapterFour.ts';
import { BLOCK } from '../src/config.ts';
import { DUEL_ARENA } from '../src/world/frostRidgeRoad.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { GEAR } from '../src/items/equipment.ts';
import { talkOffer } from '../src/story/talkOffers.ts';

test('20% 바닥: 브람은 최대 체력의 20%, 다친 채 들어온 시온은 지금 체력보다 1 아래', () => {
  assert.equal(duelFloor(380), 76);
  assert.equal(duelFloor(3), 1);
  assert.equal(heroDuelFloor(300, 400), 80);
  assert.equal(heroDuelFloor(60, 400), 59);
  assert.equal(heroDuelFloor(1, 400), 1);
});

test('결투의 끝: 먼저 바닥에 닿은 쪽, 같은 순간이면 시온이 이긴다', () => {
  const hero = { hp: 200, floor: 80 }, bram = { hp: 300, floor: 76 };
  assert.equal(duelOutcome(hero, bram), undefined);
  assert.equal(duelOutcome({ ...hero, hp: 80 }, bram), 'lost');
  assert.equal(duelOutcome(hero, { ...bram, hp: 76 }), 'won');
  assert.equal(duelOutcome({ ...hero, hp: 80 }, { ...bram, hp: 76 }), 'won');
});

test('2페이즈(절반 아래)는 더 빠르고 넓게 베기가 세 번이 된다', () => {
  assert.equal(bramPhase(200, 380), 1);
  assert.equal(bramPhase(190, 380), 2);
  assert.equal(wideWindups(1).length, 2);
  assert.equal(wideWindups(2).length, 3);
  assert.ok(tempo(400, 2) < tempo(400, 1));
  assert.ok(skillGap(2) < skillGap(1));
  // 상급 적보다 빠르다: 넓게 베기 첫 예비 동작이 정원지기 같은 상급 적의 평타 예비보다 짧고, 어깨 밀치기는 붉은 안광을 보고 피할 여유를 확보한다.
  assert.ok(wideWindups(1)[0] < MONSTERS['undying-gardener'].windupMs);
  assert.ok(BRAM_DUEL.shove.windupMs >= BLOCK.unblockableGlintLeadMs);
});

test('기술은 한 번에 하나: 틈이 남았으면 아무것도 쓰지 않고, 멀면 붙잡기 돌진, 가까우면 차례대로', () => {
  const base = { phase: 1, distance: 120, now: 1000, readyAt: 1500, frontal: NO_FRONTAL_HITS, index: 0 };
  assert.equal(nextBramSkill(base), undefined);
  assert.deepEqual(nextBramSkill({ ...base, readyAt: 0, distance: 400 }), { skill: 'grab', next: 0 });
  const order = [];
  let index = 0;
  for (let i = 0; i < 4; i++) {
    const choice = nextBramSkill({ ...base, readyAt: 0, index });
    order.push(choice.skill);
    index = choice.next;
  }
  assert.deepEqual(order, [...BRAM_DUEL.rotation[0]]);
});

test('사거리 밖의 기술은 건너뛰고, 다 밖이면 다가간다', () => {
  const base = { phase: 1, now: 1000, readyAt: 0, frontal: NO_FRONTAL_HITS };
  // 180: 넓게 베기·받아치기(190)는 닿지만 어깨 밀치기(170)는 안 닿는다.
  assert.deepEqual(nextBramSkill({ ...base, distance: 180, index: 3 }), { skill: 'wide', next: 1 });
  assert.equal(nextBramSkill({ ...base, distance: 250, index: 0 }), undefined);
});

test('정면에서 세 번 이어 맞으면 틈과 상관없이 흘려 넘긴다. 옆에서 맞거나 틈이 길면 처음부터', () => {
  let hits = NO_FRONTAL_HITS;
  hits = frontalHit(hits, 0, true);
  hits = frontalHit(hits, 400, true);
  assert.equal(nextBramSkill({ phase: 1, distance: 100, now: 400, readyAt: 9999, frontal: hits, index: 0 }), undefined);
  hits = frontalHit(hits, 800, true);
  assert.deepEqual(nextBramSkill({ phase: 1, distance: 100, now: 800, readyAt: 9999, frontal: hits, index: 2 }), { skill: 'sidestep', next: 2 });
  assert.deepEqual(frontalHit(hits, 900, false), NO_FRONTAL_HITS);
  assert.equal(frontalHit(hits, 800 + BRAM_DUEL.sidestep.chainMs + 1, true).count, 1);
});

test('받아치기 자세는 앞에서 친 칼만 막고, 저스트 회피 반격·기운을 푼 칼은 뚫는다', () => {
  const facing = { x: 1, y: 0 };
  assert.equal(counterCatches(true, facing, 100, 20, false), true);
  assert.equal(counterCatches(true, facing, -100, 0, false), false, '뒤');
  assert.equal(counterCatches(true, facing, 100, 0, true), false, '뚫는 칼');
  assert.equal(counterCatches(false, facing, 100, 0, false), false, '자세가 아니면');
});

test('발놀림과 옆걸음은 시온과의 거리를 지키며 옆으로 돈다', () => {
  const hero = { x: 0, y: 0 }, bram = { x: 150, y: 0 };
  const goal = flankGoal(bram, hero, 1);
  assert.ok(Math.abs(Math.hypot(goal.x, goal.y) - BRAM_DUEL.footwork.standOff) < 1e-9);
  assert.ok(goal.y > 0);
  const side = sidestepVector(bram, hero, 1);
  assert.ok(Math.abs(side.x) < 1e-9 && Math.abs(Math.abs(side.y) - 1) < 1e-9);
});

test('어깨 밀치기는 몸 앞의 타원에만 닿는다', () => {
  const body = { x: 0, y: 0 }, aim = { x: 1, y: 0 };
  assert.equal(shoveReaches(body, aim, 70, 0), true);
  assert.equal(shoveReaches(body, aim, 160, 0), true);
  assert.equal(shoveReaches(body, aim, -60, 0), false);
  assert.equal(shoveReaches(body, aim, 70, 80), false);
});

test('기록: 첫 싸움 결과를 남기고, 이기면 표식은 한 번만, 재대결은 졌고 표식이 없을 때만 묻는다', () => {
  assert.deepEqual(parseBramDuel(null), NO_DUEL);
  assert.deepEqual(parseBramDuel('{bad'), NO_DUEL);
  assert.deepEqual(parseBramDuel('{"first":"maybe","crest":"yes","rematch":1}'), NO_DUEL);
  const lost = afterDuel(NO_DUEL, 'lost');
  assert.deepEqual(lost, { record: { first: 'lost', crest: false }, crest: false });
  assert.equal(rematchOffered(lost.record, false), false, '메인 1을 마치기 전');
  assert.equal(rematchOffered(lost.record, true), true);
  const asked = requestRematch(lost.record);
  assert.deepEqual(parseBramDuel(serializeBramDuel(asked)), { first: 'lost', crest: false, rematch: true });
  const won = afterDuel(asked, 'won');
  assert.deepEqual(won, { record: { first: 'lost', crest: true }, crest: true });
  assert.equal(rematchOffered(won.record, true), false);
  assert.equal(afterDuel(won.record, 'won').crest, false, '두 번 주지 않는다');
  const firstWin = afterDuel(NO_DUEL, 'won');
  assert.equal(firstWin.crest, true);
  assert.equal(rematchOffered(firstWin.record, true), false, '처음에 이겼으면 재대결은 없다');
});

test('야영지 브람의 평소 대화 뒤에만 겨루기를 묻는다', () => {
  assert.deepEqual(talkOffer('npc-bram', 'refugee-camp', {}, undefined, { bramRematch: true }), { kind: 'bram-rematch' });
  assert.equal(talkOffer('npc-bram', 'refugee-camp', {}, undefined, {}), undefined);
  assert.equal(talkOffer('npc-bram', 'frost-ridge-road', {}, undefined, { bramRematch: true }), undefined);
  assert.equal(talkOffer('npc-bram', 'refugee-camp', {}, { progressed: { id: 'refugee-column' } }, { bramRematch: true }), undefined);
});

test('늙은 용병은 정예(쓰러지지 않는 결투 상대), 일어서는 자리는 결계 안, 표식은 팔 수 없는 장신구', () => {
  assert.equal(MONSTERS['bram-duelist'].rank, 'elite');
  assert.equal(MONSTERS['bram-duelist'].xp, 0);
  assert.ok(insideArena(DUEL_ARENA, BRAM_DUEL_RISE.x, BRAM_DUEL_RISE.y));
  assert.equal(GEAR['mercenary-crest'].sellPrice, 0);
  assert.deepEqual(GEAR['mercenary-crest'].stats, { str: 6, def: 5, vit: 4 });
});

test('끝 연출: 첫 싸움은 피오와 한나가 끼어들고, 표식 말은 받을 때만, 재대결은 브람이 모닥불로 돌아간다', () => {
  const at = { x: 1600, y: 1100 }, hero = { x: 1400, y: 1200 };
  const says = steps => steps.filter(s => s.type === 'say').flatMap(s => s.lines.map(l => l.text)).join('\n');
  const first = bramDuelEndSteps('lost', false, false, at, hero);
  assert.match(says(first), /그 형이 늑대를 쫓아 줬어요/);
  assert.match(says(first), /바퀴가 빠져서 우리 수레만 뒤처졌어요/, '피오가 수레가 왜 혼자 뒤집혔는지 말한다');
  assert.match(says(first), /그 칼, 어디서 본 버릇인데/);
  assert.doesNotMatch(says(first), /용병단 표식/);
  assert.match(says(bramDuelEndSteps('won', false, true, at, hero)), /용병단 표식/);
  assert.doesNotMatch(says(bramDuelEndSteps('won', true, false, at, hero)), /용병단 표식/);
  const rematch = bramDuelEndSteps('lost', true, false, at, hero);
  assert.ok(!rematch.some(s => 'id' in s && (s.id === 'pio' || s.id === 'hanna')));
  assert.match(says(rematch), /다음에 또 와라/);
  // 첫 결투에서만 공명을 오래 붙드는 법을 일러 준다(승패에 따라 말이 다르다).
  assert.match(says(first), /들이쉴 때 받고, 내쉴 때 버텨라/);
  assert.match(says(first), /다음엔 그걸로 나한테 와 봐라/);
  assert.match(says(bramDuelEndSteps('won', false, true, at, hero)), /용병단에서 제일 먼저 배우는 거다/);
  assert.doesNotMatch(says(rematch), /들이쉴 때 받고/);
  assert.doesNotMatch(says(bramDuelEndSteps('won', true, false, at, hero)), /들이쉴 때 받고/);
  assert.deepEqual(bramDuelRestSpots(true).map(s => s.id), ['bram']);
  assert.deepEqual(bramDuelRestSpots(false).map(s => s.id), ['bram', 'pio', 'hanna']);
});

test('끝 연출에서 사람들이 서고 걷는 자리는 모두 걸을 수 있는 땅이다', async () => {
  const { MAPS, walkable } = await import('../src/world/maps.ts');
  const ridge = MAPS['frost-ridge-road'];
  assert.ok(walkable(ridge, BRAM_DUEL_RISE.x, BRAM_DUEL_RISE.y));
  const steps = bramDuelEndSteps('won', false, true, BRAM_DUEL_RISE, { x: DUEL_ARENA.x - 150, y: DUEL_ARENA.y + 60 });
  for (const s of steps) {
    const points = s.type === 'place' ? [s.at] : s.type === 'npc' ? s.path : [];
    for (const p of points) assert.ok(walkable(ridge, p.x, p.y), `${s.type} ${s.id} ${p.x},${p.y}`);
  }
  for (const spot of bramDuelRestSpots(true)) assert.ok(walkable(MAPS['refugee-camp'], spot.at.x, spot.at.y));
});

test('붙잡기 돌진은 시온 몸 앞에서 멈추고, 최대 거리를 넘지 않는다', async () => {
  const { grabDistance } = await import('../src/combat/bramDuel.ts');
  assert.equal(grabDistance(360), 360 - BRAM_DUEL.grab.stopShort);
  assert.equal(grabDistance(900), BRAM_DUEL.grab.distance);
  assert.ok(BRAM_DUEL.grab.stopShort < 65, '돌진의 맞는 범위 안에서 멈춘다');
});
