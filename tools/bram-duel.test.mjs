import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRAM_DUEL, NO_DUEL, afterDuel, bramPhase, counterCatches, cutLunge, duelFloor, duelOutcome, flankGoal, heroDuelFloor, holdMs, nextStances,
  parseBramDuel, rematchOffered, requestRematch, serializeBramDuel, sweepReaches,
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

/** 정해진 값을 차례로 돌려주는 난수 */
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('1페이즈는 자세 하나씩, 바로 앞 자세는 다시 잡지 않는다', () => {
  assert.equal(bramPhase(200, 380), 1);
  assert.equal(bramPhase(190, 380), 2);
  for (const last of [undefined, 'raised', 'level', 'lowered']) {
    const seen = new Set();
    for (let r = 0; r < 1; r += 0.05) {
      const moves = nextStances(1, last, () => r);
      assert.equal(moves.length, 1);
      assert.equal(moves[0].feint, undefined, '1페이즈에는 속이지 않는다');
      seen.add(moves[0].stance);
    }
    assert.equal(seen.has(last), false);
    assert.equal(seen.size, last ? 2 : 3);
  }
});

test('2페이즈는 서로 다른 두 자세를 잇고, 가끔 첫 자세를 바꿔 속인다', () => {
  const plain = nextStances(2, undefined, seq(0, BRAM_DUEL.feint.chance, 0));
  assert.deepEqual(plain, [{ stance: 'raised' }, { stance: 'level' }]);
  const feint = nextStances(2, undefined, seq(0, 0, 0.99, 0));
  assert.deepEqual(feint, [{ stance: 'raised', feint: 'lowered' }, { stance: 'level' }]);
  for (let i = 0; i < 200; i++) {
    const [a, b] = nextStances(2, 'level', Math.random);
    assert.notEqual(a.stance, b.stance);
    assert.notEqual(a.stance, 'level');
    assert.notEqual(a.stance, a.feint, '속이는 자세는 진짜와 다르다');
  }
});

test('자세를 읽을 시간이 있다: 버티는 시간이 안광보다 길고, 치켜든 칼은 떨어지는 때가 그때그때 다르다', () => {
  for (const phase of [1, 2]) {
    assert.ok(holdMs('raised', phase, () => 0) >= BLOCK.bossGlintLeadMs);
    assert.ok(holdMs('level', phase, () => 0) >= BLOCK.unblockableGlintLeadMs);
  }
  assert.ok(holdMs('raised', 1, () => 1) - holdMs('raised', 1, () => 0) >= 400, '박자를 외워서 막을 수 없다');
  assert.ok(holdMs('raised', 2, () => 0) < holdMs('raised', 1, () => 0));
});

test('답을 맞히면 빈틈이 크다: 패링, 회피, 기다림', () => {
  assert.ok(BRAM_DUEL.raised.brokenMs[0] > BRAM_DUEL.lowered.recoverMs, '패링이 가장 크다');
  assert.ok(BRAM_DUEL.lowered.recoverMs > BRAM_DUEL.raised.recoverMs * 2);
  assert.ok(BRAM_DUEL.level.recoverMs > BRAM_DUEL.raised.recoverMs * 2);
});

test('내려치기는 시온 앞에서 멈추고, 눕힌 칼은 몸 둘레 타원 안만 벤다', () => {
  assert.equal(cutLunge(900), BRAM_DUEL.raised.lunge);
  assert.equal(cutLunge(150), 150 - BRAM_DUEL.raised.stopGap);
  assert.equal(cutLunge(20), 0);
  const body = { x: 100, y: 50 }, { rx, ry } = BRAM_DUEL.level;
  assert.equal(sweepReaches(body, 100 + rx - 1, 50), true);
  assert.equal(sweepReaches(body, 100 - rx + 1, 50), true, '등 뒤도');
  assert.equal(sweepReaches(body, 100, 50 + ry + 1), false);
  assert.ok(rx < BRAM_DUEL.range, '자세를 본 뒤 물러서서 벗어날 수 있다');
});

test('내린 칼끝은 앞에서 친 칼만 받아치고, 저스트 회피 반격과 기운을 푼 칼은 뚫는다', () => {
  const facing = { x: 1, y: 0 };
  assert.equal(counterCatches(facing, 100, 20, false), true);
  assert.equal(counterCatches(facing, -100, 0, false), false, '뒤');
  assert.equal(counterCatches(facing, 100, 0, true), false, '뚫는 칼');
});

test('숨을 고르는 동안에는 시온과의 거리를 지키며 옆으로 돈다', () => {
  const hero = { x: 0, y: 0 }, bram = { x: 150, y: 0 };
  const goal = flankGoal(bram, hero, 1);
  assert.ok(Math.abs(Math.hypot(goal.x, goal.y) - BRAM_DUEL.footwork.standOff) < 1e-9);
  assert.ok(goal.y > 0);
  assert.ok(flankGoal(bram, hero, -1).y < 0);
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
