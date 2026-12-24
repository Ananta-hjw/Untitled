import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_MOVES, EXECUTIONER_MOVES, FRESH_PRESSURE, FROST_MANE_MOVES, RUAN_DUEL_MOVES, activeStrings, bossLunge, bossMovesFor, bossStrikeHit, hasBossString,
  noteCloseness, notePressureHit, pickBossString, pressesOn, punishDue, spendPunish, startRange, strikeReach,
} from '../src/combat/bossMoves.ts';
import { enemyHitReaches } from '../src/combat/monsterTypes.ts';
import { BLOCK } from '../src/config.ts';

test('보스 연계는 기술 하나씩이고 모든 타가 안광을 볼 만큼 예비 동작을 가진다', () => {
  assert.equal(bossMovesFor('frost-mane'), FROST_MANE_MOVES);
  assert.equal(bossMovesFor(undefined), undefined);
  assert.equal(bossMovesFor(undefined, 'corrosion-executioner'), EXECUTIONER_MOVES, '1장 보스는 몬스터 종류로 찾는다');
  assert.equal(bossMovesFor('ruan-duel'), RUAN_DUEL_MOVES);
  // 이 셋은 연계로 다가오지 않고 저마다 제 규칙으로만 싸운다.
  for (const id of ['bram-duel', 'undying-gardener', 'lotus-mother']) assert.equal(bossMovesFor(id), undefined, id);
  assert.equal(bossMovesFor(undefined, undefined), undefined);
  for (const set of Object.values(BOSS_MOVES)) {
    const allStrings = [
      ...set.strings,
      ...(set.phaseTwoStrings ?? []),
      ...(set.punish ? [[set.punish.strike]] : []),
    ];
    for (const string of allStrings) {
      assert.ok(string.length >= 1 && string.length <= 4);
      for (const strike of string) {
        // 안광은 일격이 닿기 bossGlintLeadMs 전에 뜬다: 예비 동작이 시작된 뒤에 떠야 다 보인다.
        assert.ok(strike.windupMs + strike.strikeMs >= BLOCK.bossGlintLeadMs, '안광을 볼 시간이 다 있어야 한다');
        assert.ok(strike.strikeMs > 0 && strike.radiusX > 0 && strike.radiusY > 0 && strike.radiusY < strike.radiusX);
      }
    }
  }
  // 몸 둘레 휩쓸기로 쳐내는 적은 집행자와 루안뿐이다. 모두가 같은 답을 하면 싸움이 비슷해진다.
  assert.deepEqual(Object.entries(BOSS_MOVES).filter(([, set]) => set.punish).map(([id]) => id), ['corrosion-executioner', 'ruan-duel']);
  for (const set of [EXECUTIONER_MOVES, RUAN_DUEL_MOVES]) {
    assert.equal(set.punish.strike.shape, 'around');
    assert.equal(set.punish.strike.lunge, 0);
  }
});

test('곰은 걸어와서 멈춰 치지 않고 떨어진 자리에서 파고든다', () => {
  const longest = startRange(FROST_MANE_MOVES);
  assert.ok(longest >= 380, `시작 거리 ${longest}`);
  // 멀리서는 달려드는 연계만 고른다
  const far = pickBossString(FROST_MANE_MOVES, 400, 0);
  assert.equal(far?.[0].pose, 'rush');
  assert.equal(pickBossString(FROST_MANE_MOVES, longest + 1, 0.5), undefined);
  // 가까우면 세 연계 모두 쓸 수 있고 roll로 고른다
  const near = [0, 0.4, 0.8].map(roll => pickBossString(FROST_MANE_MOVES, 150, roll));
  assert.equal(new Set(near).size, 3);
  // 일격 동안 크게 나아가되 상대 앞에서 멈춘다
  const rush = FROST_MANE_MOVES.strings[1][0];
  assert.equal(bossLunge(rush, 400, 56), 330);
  assert.equal(bossLunge(rush, 200, 56), 144);
  assert.equal(bossLunge(rush, 20, 56), Math.round(330 * 0.35));
  assert.equal(bossLunge(EXECUTIONER_MOVES.punish.strike, 100, 56), 0);
});

test('앞으로 치는 타는 나아간 끝과 앞발까지, 휩쓸기는 몸 둘레를 맞힌다', () => {
  const rush = FROST_MANE_MOVES.strings[1][0];
  const from = { x: 0, y: 0 }, to = { x: 300, y: 0 }, aim = { x: 1, y: 0 };
  const hit = bossStrikeHit(rush, from, to, aim, { x: 1, y: 0 });
  assert.ok(enemyHitReaches(hit, 150, 0) && enemyHitReaches(hit, 300 + rush.reach + rush.radiusX - 5, 0));
  assert.ok(!enemyHitReaches(hit, -rush.radiusX - 10, 0), '등 뒤는 맞지 않는다');
  assert.equal(hit.damageScale, rush.damageScale);
  const sweep = EXECUTIONER_MOVES.punish.strike;
  const ring = bossStrikeHit(sweep, from, from, aim, { x: -3, y: 4 });
  assert.ok(enemyHitReaches(ring, -200, 0) && enemyHitReaches(ring, 0, 120), '등 뒤와 옆도 맞는다');
  assert.ok(!enemyHitReaches(ring, 0, 160));
  assert.deepEqual([ring.dx, ring.dy], [-0.6, 0.8], '막기 방향은 몸에서 주인공 쪽');
  assert.ok(strikeReach(sweep) < 200);
});

test('빈틈에 계속 맞거나 몸 곁에 오래 붙으면 잠깐 버틴 뒤 쳐낸다', () => {
  const p = EXECUTIONER_MOVES.punish;
  let s = FRESH_PRESSURE;
  s = notePressureHit(s, 1000, p);
  s = notePressureHit(s, 1300, p);
  assert.equal(punishDue(s, 1400, 600, p), false, '두 대는 그대로 맞아 준다');
  s = notePressureHit(s, 1500, p);
  assert.equal(punishDue(s, 1500, p.minOpenMs - 1, p), false, '빈틈이 막 열렸을 때는 반격할 틈을 준다');
  assert.equal(punishDue(s, 1500, p.minOpenMs, p), true);
  assert.equal(punishDue(s, 1000 + p.windowMs + 1, 900, p), false, '오래된 타격은 세지 않는다');
  s = spendPunish(2000, p);
  assert.equal(punishDue(notePressureHit(notePressureHit(notePressureHit(s, 2100, p), 2200, p), 2300, p), 2400, 900, p), false, '쿨타임');
  // 붙어 있기
  let c = noteCloseness({ ...FRESH_PRESSURE }, 5000, p.closeRadius - 1, p);
  c = noteCloseness(c, 5500, 10, p);
  assert.equal(c.closeSince, 5000);
  assert.equal(punishDue(c, 5000 + p.closeMs - 1, 900, p), false);
  assert.equal(punishDue(c, 5000 + p.closeMs, 900, p), true);
  assert.equal(noteCloseness(c, 6000, p.closeRadius + 1, p).closeSince, undefined, '떨어지면 처음부터');
});

test('거리를 재다가도 상대가 계속 붙어 있으면 연계로 밀고 들어온다', () => {
  const m = RUAN_DUEL_MOVES;
  assert.equal(pressesOn(m, m.pressOnMs - 1, 100), false, '빈틈이 막 열렸을 때는 그대로 맞아 준다');
  assert.equal(pressesOn(m, m.pressOnMs, 100), true);
  assert.equal(pressesOn(m, 5000, m.pressOnRange + 1), false, '떨어져 있으면 거리 재기를 마저 한다');
  assert.ok(m.pressOnMs > m.punish.minOpenMs && m.pressOnMs < m.punish.closeMs);
  assert.ok(pickBossString(m, m.pressOnRange, 0), '붙은 거리에서 쓸 연계가 있다');
  assert.equal(pressesOn(FROST_MANE_MOVES, 99999, 0), false, '거리를 재지 않는 곰은 그대로 숨을 고른다');
});

test('부식의 집행자는 연계 없이 돌진을 그대로 쓰고, 붙어서 두들길 때만 휘둘러 쳐낸다', () => {
  const set = EXECUTIONER_MOVES;
  assert.equal(set.strings.length, 0);
  assert.equal(startRange(set), 0);
  assert.equal(pickBossString(set, 50, 0), undefined);
  assert.equal(pressesOn(set, 99999, 0), false, '밀고 들어올 연계가 없다');
  const p = set.punish;
  let state = FRESH_PRESSURE;
  for (let i = 0; i < p.hits; i++) state = notePressureHit(state, 1000 + i * 200, p);
  assert.ok(punishDue(state, 1000 + p.hits * 200, p.minOpenMs, p));
});

test('2페이즈 연계가 따로 있으면 그것을 쓰고, 어느 페이즈의 연계든 연계로 센다', () => {
  assert.equal(activeStrings(FROST_MANE_MOVES, 2), FROST_MANE_MOVES.strings, '따로 없으면 그대로');
  assert.equal(activeStrings(RUAN_DUEL_MOVES, 1), RUAN_DUEL_MOVES.strings);
  assert.equal(activeStrings(RUAN_DUEL_MOVES, 2), RUAN_DUEL_MOVES.phaseTwoStrings);
  // Enemy는 이 판정으로 "기술 사이의 연계"를 센다. 2페이즈 연계가 빠지면 보스가 기술을 다시 쓰지 않는다.
  for (const set of Object.values(BOSS_MOVES)) {
    for (const string of [...set.strings, ...(set.phaseTwoStrings ?? [])]) assert.ok(hasBossString(set, string));
  }
  assert.equal(hasBossString(EXECUTIONER_MOVES, [EXECUTIONER_MOVES.punish.strike]), false, '쳐내기는 연계가 아니다');
  assert.equal(new Set(Object.values(BOSS_MOVES).map(set => set.theme)).size, Object.keys(BOSS_MOVES).length, '궤적의 색이 서로 다르다');
});
