import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_MOVES, EXECUTIONER_MOVES, FRESH_PRESSURE, FROST_MANE_MOVES, LOTUS_MOTHER_MOVES, SWAMP_MAW_MOVES, UNDYING_GARDENER_MOVES, activeFollowUp, activeStrings, bossLunge, bossMovesFor, bossStrikeHit, followUpDue, hasBossString, noteCloseness, notePressureHit,
  pickBossString, pressesOn, punishDue, spendPunish, startRange, strikeReach } from '../src/combat/bossMoves.ts';
import { enemyHitReaches } from '../src/combat/monsterTypes.ts';
import { BLOCK } from '../src/config.ts';

test('보스 연계는 기술 하나씩이고 모든 타가 안광을 볼 만큼 예비 동작을 가진다', () => {
  assert.equal(bossMovesFor('frost-mane'), FROST_MANE_MOVES);
  assert.equal(bossMovesFor(undefined), undefined);
  assert.equal(bossMovesFor('undying-gardener'), UNDYING_GARDENER_MOVES);
  assert.equal(bossMovesFor('swamp-maw'), SWAMP_MAW_MOVES);
  assert.equal(bossMovesFor(undefined, 'corrosion-executioner'), EXECUTIONER_MOVES, '1장 보스는 몬스터 종류로 찾는다');
  assert.equal(bossMovesFor('bram-duel'), undefined, '브람은 제 결투 규칙(bramDuel.ts)으로 싸운다');
  assert.equal(bossMovesFor(undefined, undefined), undefined);
  for (const set of Object.values(BOSS_MOVES)) {
    const allStrings = [
      ...set.strings,
      ...(set.phaseTwoStrings ?? []),
      [set.punish.strike],
      ...(set.followUp ? [[set.followUp.strike]] : []),
      ...(set.phaseTwoFollowUp ? [[set.phaseTwoFollowUp.strike]] : []),
    ];
    for (const string of allStrings) {
      assert.ok(string.length >= 1 && string.length <= 4);
      for (const strike of string) {
        // 안광은 일격이 닿기 bossGlintLeadMs 전에 뜬다: 예비 동작이 시작된 뒤에 떠야 다 보인다.
        assert.ok(strike.windupMs + strike.strikeMs >= BLOCK.bossGlintLeadMs, '안광을 볼 시간이 다 있어야 한다');
        assert.ok(strike.strikeMs > 0 && strike.radiusX > 0 && strike.radiusY > 0 && strike.radiusY < strike.radiusX);
      }
    }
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
  assert.equal(bossLunge(FROST_MANE_MOVES.punish.strike, 100, 56), 0);
});

test('앞으로 치는 타는 나아간 끝과 앞발까지, 휩쓸기는 몸 둘레를 맞힌다', () => {
  const rush = FROST_MANE_MOVES.strings[1][0];
  const from = { x: 0, y: 0 }, to = { x: 300, y: 0 }, aim = { x: 1, y: 0 };
  const hit = bossStrikeHit(rush, from, to, aim, { x: 1, y: 0 });
  assert.ok(enemyHitReaches(hit, 150, 0) && enemyHitReaches(hit, 300 + rush.reach + rush.radiusX - 5, 0));
  assert.ok(!enemyHitReaches(hit, -rush.radiusX - 10, 0), '등 뒤는 맞지 않는다');
  assert.equal(hit.damageScale, rush.damageScale);
  const sweep = FROST_MANE_MOVES.punish.strike;
  const ring = bossStrikeHit(sweep, from, from, aim, { x: -3, y: 4 });
  assert.ok(enemyHitReaches(ring, -200, 0) && enemyHitReaches(ring, 0, 120), '등 뒤와 옆도 맞는다');
  assert.ok(!enemyHitReaches(ring, 0, 160));
  assert.deepEqual([ring.dx, ring.dy], [-0.6, 0.8], '막기 방향은 몸에서 주인공 쪽');
  assert.ok(strikeReach(sweep) < 200);
});

test('빈틈에 계속 맞거나 몸 곁에 오래 붙으면 잠깐 버틴 뒤 쳐낸다', () => {
  const p = FROST_MANE_MOVES.punish;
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
  const m = FROST_MANE_MOVES;
  assert.equal(pressesOn(m, m.pressOnMs - 1, 100), false, '빈틈이 막 열렸을 때는 그대로 맞아 준다');
  assert.equal(pressesOn(m, m.pressOnMs, 100), true);
  assert.equal(pressesOn(m, 5000, m.pressOnRange + 1), false, '떨어져 있으면 거리 재기를 마저 한다');
  assert.ok(m.pressOnMs > m.punish.minOpenMs && m.pressOnMs < m.punish.closeMs);
  assert.ok(pickBossString(m, m.pressOnRange, 0), '붙은 거리에서 쓸 연계가 있다');
});

test('정원지기는 곰보다 긴 채찍으로 떨어진 자리에서 미끄러져 들어오고, 더 넓게 휘돌린다', () => {
  const set = UNDYING_GARDENER_MOVES;
  assert.ok(startRange(set) >= 380, `시작 거리 ${startRange(set)}`);
  assert.equal(pickBossString(set, 400, 0)?.[0].pose, 'rush');
  const near = [0, 0.4, 0.8].map(roll => pickBossString(set, 180, roll));
  assert.equal(new Set(near).size, 3);
  for (const string of set.strings) for (const strike of string) {
    if (strike.pose === 'whip') assert.ok(strike.reach > FROST_MANE_MOVES.strings[0][0].reach, '채찍은 앞발보다 길다');
  }
  assert.ok(set.punish.strike.radiusX > FROST_MANE_MOVES.punish.strike.radiusX);
  // 한 박자 늦춘 채찍: 앞 타보다 예비 동작이 확실히 길다
  const [first, late] = set.strings[2];
  assert.ok(late.windupMs - first.windupMs >= 300);
});

test('진흙 아가리는 물대포 거리에서는 물대포를, 코앞에서만 물어뜯는다', () => {
  // SwampWaterJet.ts의 SWAMP_JET.standOff (그 파일은 그림을 불러와 Node에서 읽지 못한다)
  const SWAMP_JET = { standOff: 215 };
  const set = SWAMP_MAW_MOVES;
  assert.ok(startRange(set) < SWAMP_JET.standOff, `물어뜯기 시작 거리 ${startRange(set)}`);
  assert.equal(pickBossString(set, SWAMP_JET.standOff, 0), undefined, '물대포 자리에서는 연계를 고르지 않는다');
  assert.ok(pickBossString(set, 120, 0));
  for (const string of set.strings) for (const strike of string) assert.equal(strike.pose, 'bite');
  assert.ok(pressesOn(set, set.pressOnMs, set.pressOnRange));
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

test('곰의 도약 덮치기(leap), 정원지기의 백스텝 채찍(backstep), 조건부 근접 후속타(followUp), 보스 테마 색감이 일관된다', () => {
  // 서리갈기 곰 도약 덮치기: 중·원거리에서 선택 가능하고 공중 높이(arcHeight)를 가진다.
  const bearLeap = FROST_MANE_MOVES.strings[3][0];
  assert.equal(bearLeap.pose, 'leap');
  assert.ok((bearLeap.arcHeight ?? 0) >= 60);
  assert.equal(pickBossString(FROST_MANE_MOVES, 400, 0.7)?.[0].pose, 'leap');

  // 정원지기 백스텝 채찍: 음수 lunge로 뒤로 빠지되, 판정은 빠지기 전 자리(from)의 전방을 훑는다.
  const backstep = UNDYING_GARDENER_MOVES.strings[3][0];
  assert.equal(backstep.pose, 'backstep');
  assert.ok(bossLunge(backstep, 120, UNDYING_GARDENER_MOVES.stopGap) < 0);
  const backHit = bossStrikeHit(backstep, { x: 200, y: 0 }, { x: 70, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 });
  assert.ok(enemyHitReaches(backHit, 320, 0), '뒤로 빠지기 전 정면의 상대를 채찍으로 견제한다');
  assert.ok(!enemyHitReaches(backHit, 40, 0), '뒤로 빠진 쪽 등 뒤는 맞지 않는다');

  // 조건부 근접 후속타: 연계 직후 가까우면 발동, 멀어지거나 쿨타임이면 발동하지 않는다.
  const fu = FROST_MANE_MOVES.followUp;
  assert.ok(fu);
  assert.equal(followUpDue(FROST_MANE_MOVES, fu.radius, 5000, 0), true);
  assert.equal(followUpDue(FROST_MANE_MOVES, fu.radius + 1, 5000, 0), false);
  assert.equal(followUpDue(FROST_MANE_MOVES, fu.radius - 20, 4999, 5000), false);
  assert.equal(followUpDue(EXECUTIONER_MOVES, 50, 5000, 0), false);

  // 보스마다 고유 테마가 분리되어 있다(집행자가 서리색을 쓰지 않는다).
  assert.equal(FROST_MANE_MOVES.theme, 'frost');
  assert.equal(UNDYING_GARDENER_MOVES.theme, 'water');
  assert.equal(SWAMP_MAW_MOVES.theme, 'mud');
  assert.equal(EXECUTIONER_MOVES.theme, 'corrosion');
});

test('5장 보스 수련 어미부터 2페이즈 진화(엇박 3타·조건부 후속타)가 점진적으로 열리고 1~4장 보스는 초반 난이도를 유지한다', () => {
  // 1~4장 보스는 2페이즈 전용 진화 연계를 두지 않아 초반 난이도를 과도하게 올리지 않는다.
  for (const early of [EXECUTIONER_MOVES, SWAMP_MAW_MOVES, UNDYING_GARDENER_MOVES, FROST_MANE_MOVES]) {
    assert.equal(early.phaseTwoStrings, undefined);
    assert.equal(early.phaseTwoFollowUp, undefined);
    assert.equal(activeStrings(early, 2), early.strings);
    assert.equal(activeFollowUp(early, 2), early.followUp);
  }

  // 5장 수련 어미 1페이즈: 기본 2타 중심 + 조건부 후속타 없음
  assert.equal(activeStrings(LOTUS_MOTHER_MOVES, 1), LOTUS_MOTHER_MOVES.strings);
  assert.equal(activeFollowUp(LOTUS_MOTHER_MOVES, 1), undefined);
  assert.equal(followUpDue(LOTUS_MOTHER_MOVES, 120, 5000, 0, 1), false);
  assert.ok(LOTUS_MOTHER_MOVES.strings.every(s => s.length === 2));

  // 5장 수련 어미 2페이즈: '탁-탁-엇박 강채찍' 3타 + 백스텝 3타 변주 + 조건부 근접 후속타 해금
  const p2 = activeStrings(LOTUS_MOTHER_MOVES, 2);
  assert.equal(p2, LOTUS_MOTHER_MOVES.phaseTwoStrings);
  assert.ok(p2.some(s => s.length === 3 && s[2].windupMs - s[1].windupMs >= 350), '2페이즈에 엇박 3연타가 포함된다');
  const pickedP2 = pickBossString(LOTUS_MOTHER_MOVES, 160, 0, 2);
  assert.ok(pickedP2 && hasBossString(LOTUS_MOTHER_MOVES, pickedP2));
  // Enemy는 이 판정으로 "기술 사이의 연계"를 센다. 2페이즈 연계가 빠지면 보스가 기술을 다시 쓰지 않는다.
  for (const set of Object.values(BOSS_MOVES)) {
    for (const string of [...set.strings, ...(set.phaseTwoStrings ?? [])]) assert.ok(hasBossString(set, string));
  }
  const fu2 = activeFollowUp(LOTUS_MOTHER_MOVES, 2);
  assert.ok(fu2);
  assert.equal(followUpDue(LOTUS_MOTHER_MOVES, fu2.radius, 5000, 0, 2), true);
  assert.equal(followUpDue(LOTUS_MOTHER_MOVES, fu2.radius + 1, 5000, 0, 2), false);
});
