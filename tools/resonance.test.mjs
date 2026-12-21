import assert from 'node:assert/strict';
import test from 'node:test';
import { RESONANCE } from '../src/config.ts';
import { resonanceSpeed, resonanceTaken, canResonate, chargeOnParry, maxCharge, orbFill, parseCharge, grownResonance, sameResonance, resonanceGrowthRows } from '../src/combat/resonance.ts';
import { BRAM_DUEL_RESONANCE, QUESTS, earnedResonanceGrowths } from '../src/story/quests.ts';

test('패링 한 번에 구슬이 1/3씩 차고, 다섯 개(15번)가 가득 차면 더 늘지 않는다', () => {
  let charge = 0;
  charge = chargeOnParry(charge, RESONANCE);
  assert.deepEqual(orbFill(charge, RESONANCE).map(v => +v.toFixed(3)), [0.333, 0, 0, 0, 0]);
  for (let i = 0; i < 3; i++) charge = chargeOnParry(charge, RESONANCE);
  assert.deepEqual(orbFill(charge, RESONANCE).map(v => +v.toFixed(3)), [1, 0.333, 0, 0, 0]);
  for (let i = 0; i < 20; i++) charge = chargeOnParry(charge, RESONANCE);
  assert.equal(charge, maxCharge(RESONANCE));
  assert.deepEqual(orbFill(charge, RESONANCE), [1, 1, 1, 1, 1]);
});

test('공명은 구슬 다섯 개(패링 15번)가 다 차야 쓸 수 있고, 공명 중에는 다시 쓸 수 없다', () => {
  assert.equal(canResonate(3, RESONANCE, false), false);
  assert.equal(canResonate(14, RESONANCE, false), false);
  assert.equal(canResonate(15, RESONANCE, false), true);
  assert.equal(canResonate(15, RESONANCE, true), false);
});

test('공명 중 받는 피해는 80%(최소 1), 아니면 그대로', () => {
  assert.equal(resonanceTaken(10, true, RESONANCE), 8);
  assert.equal(resonanceTaken(1, true, RESONANCE), 1);
  assert.equal(resonanceTaken(10, false, RESONANCE), 10);
  // 공명 중에는 이동 속도가 20% 빨라진다
  assert.equal(resonanceSpeed(true, RESONANCE), 1.2);
  assert.equal(resonanceSpeed(false, RESONANCE), 1);
  assert.equal(RESONANCE.damageScale, 1.2);
  assert.equal(RESONANCE.durationMs, 10000);
});

test('이야기로 능력이 늘면(패링당 조각·시간) 같은 함수가 그 값을 따른다', () => {
  const stronger = { ...RESONANCE, perParry: 2 };
  assert.equal(chargeOnParry(0, stronger), 2);
});

test('저장된 게이지가 이상하면 0으로 읽는다', () => {
  assert.equal(parseCharge('7', RESONANCE), 7);
  assert.equal(parseCharge(null, RESONANCE), 0);
  assert.equal(parseCharge('99', RESONANCE), 0);
  assert.equal(parseCharge('1.5', RESONANCE), 0);
});

test('공명의 자람은 적힌 값만 덮어쓰고, 기본값은 그대로 둔다', () => {
  const grown = grownResonance(RESONANCE, [{ durationMs: 12000 }, { takenScale: 0.75 }]);
  assert.equal(grown.durationMs, 12000);
  assert.equal(grown.takenScale, 0.75);
  assert.equal(grown.damageScale, RESONANCE.damageScale);
  assert.equal(grown.cost, RESONANCE.cost);
  assert.equal(RESONANCE.durationMs, 10000, '기본 공명은 바뀌지 않는다');
  assert.equal(sameResonance(grownResonance(RESONANCE, []), RESONANCE), true);
  assert.equal(sameResonance(grown, RESONANCE), false);
});

test('브람과의 첫 결투(행렬의 뒤 결투 단계)를 마치면 공명 지속 12초, 받는 피해 ×0.75가 된다', () => {
  assert.deepEqual(BRAM_DUEL_RESONANCE, { durationMs: 12000, takenScale: 0.75 });
  const column = QUESTS.find(q => q.id === 'refugee-column');
  const duel = column.steps.findIndex(s => s.encounter === 'bram-duel');
  assert.equal(column.steps[duel].rewardResonance, BRAM_DUEL_RESONANCE);
  const holders = QUESTS.flatMap(q => (q.steps ?? []).filter(s => s.rewardResonance).map(() => q.id));
  assert.deepEqual(holders, ['refugee-column'], '공명이 자라는 자리는 지금 브람과의 결투 하나뿐');
  const power = state => grownResonance(RESONANCE, earnedResonanceGrowths(state));
  assert.equal(power({}).durationMs, 10000);
  assert.equal(power({ 'refugee-column': { status: 'active', count: 0, step: duel } }).durationMs, 10000, '결투 중에는 아직 그대로');
  const after = power({ 'refugee-column': { status: 'active', count: 0, step: duel + 1 } });
  assert.equal(after.durationMs, 12000);
  assert.equal(after.takenScale, 0.75);
  assert.equal(power({ 'refugee-column': { status: 'done', count: 0 } }).durationMs, 12000, '퀘스트를 마친 뒤에도 유지');
  assert.equal(resonanceTaken(100, true, after), 75);
});

test('공명 강화 카드는 바뀐 줄만 보인다', () => {
  const rows = resonanceGrowthRows(RESONANCE, grownResonance(RESONANCE, [BRAM_DUEL_RESONANCE]));
  assert.deepEqual(rows, [
    { label: '공명 지속', before: '10초', after: '12초', change: '+2초' },
    { label: '받는 피해 감소', before: '20%', after: '25%', change: '+5%p' },
  ]);
  assert.deepEqual(resonanceGrowthRows(RESONANCE, RESONANCE), []);
});
