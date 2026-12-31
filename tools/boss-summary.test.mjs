import test from 'node:test';
import assert from 'node:assert/strict';
import { BossFightTracker, formatClearTime, higherRank, summarizeBossFight } from '../src/combat/bossSummary.ts';
import {
  BOSS_REMATCH_SAVE_KEY, BossRematchSession, REMATCH_REWARDS, parseBossRematch, rematchLabel, settleRematchVictory,
  unlockedRematches,
} from '../src/story/bossRematch.ts';
import { BOSS_PRACTICES } from '../src/story/bossPractice.ts';
import { SaveStore } from '../src/save/SaveStore.ts';
import { INVENTORY_SAVE_KEY, parseInventory } from '../src/items/inventory.ts';
import { NpcFighter } from '../src/entities/npcCombat.ts';

function fakeRaw() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test('보스전 전투 결산 추적기는 최고 랭크·정밀 패링·저스트 회피·무피격 보너스를 계산한다', () => {
  assert.equal(formatClearTime(65_000), '1:05');
  assert.equal(higherRank('B', 'S'), 'S');
  assert.equal(higherRank('A', 'C'), 'A');

  const tracker = new BossFightTracker();
  tracker.start(1000);
  tracker.recordRank('B');
  tracker.recordPerfectParry();
  tracker.recordPerfectParry();
  tracker.recordRank('S');
  tracker.recordJustDodge();
  const res = tracker.finish(49_000, 'A');
  assert.ok(res);
  assert.equal(res.peakRank, 'S');
  assert.equal(res.perfectParries, 2);
  assert.equal(res.justDodges, 1);
  assert.equal(res.noHit, true);
  assert.equal(res.durationMs, 48_000);
  assert.ok(res.bonusGold > 100 && res.bonusXp > 100);
  assert.match(res.line, /최고 S랭크/);
  assert.match(res.line, /무피격!/);

  const hitRun = summarizeBossFight({ durationMs: 30_000, peakRank: 'B', perfectParries: 1, justDodges: 0, hitsTaken: 2 });
  assert.equal(hitRun.noHit, false);
  assert.doesNotMatch(hitRun.line, /무피격/);
});

test('기억 속의 대련: 본편에서 처치한 보스만 열리고, 승리 기록과 최초 달성 상금이 본편 저장에 반영된다', () => {
  const unlocked = unlockedRematches({ 'village-raid': { status: 'done', count: 0 } });
  assert.deepEqual(unlocked.map(b => b.id), ['executioner']);

  const first = settleRematchVictory({}, 'executioner', { durationMs: 42_000, peakRank: 'A', noHit: false });
  assert.equal(first.bonusGold, REMATCH_REWARDS.firstClear);
  assert.equal(first.record.clears, 1);
  assert.equal(first.record.bestTimeMs, 42_000);
  assert.equal(first.record.bestRank, 'A');
  assert.equal(first.record.noHit, false);

  const second = settleRematchVictory(first.slices, 'executioner', { durationMs: 31_000, peakRank: 'S', noHit: true });
  assert.equal(second.bonusGold, REMATCH_REWARDS.firstSRank + REMATCH_REWARDS.firstNoHit);
  assert.equal(second.record.clears, 2);
  assert.equal(second.record.bestTimeMs, 31_000);
  assert.equal(second.record.bestRank, 'S');
  assert.equal(second.record.noHit, true);
  assert.equal(parseInventory(second.slices[INVENTORY_SAVE_KEY]).gold, REMATCH_REWARDS.firstClear + REMATCH_REWARDS.firstSRank + REMATCH_REWARDS.firstNoHit);

  // 같은 기록을 다시 깨도 최초 달성 상금은 중복 지급하지 않는다.
  const third = settleRematchVictory(second.slices, 'executioner', { durationMs: 40_000, peakRank: 'S', noHit: true });
  assert.equal(third.bonusGold, 0);
  assert.equal(third.record.bestTimeMs, 31_000);

  const boss = BOSS_PRACTICES.find(b => b.id === 'executioner');
  const label = rematchLabel(boss, second.record);
  assert.match(label, /S랭크/);
  assert.match(label, /무피격/);
  assert.match(label, /0:31/);
});

test('BossRematchSession은 대련 중 본편 저장을 안전하게 맡기고, 완료 시 본편으로 복귀한다', () => {
  const store = new SaveStore(fakeRaw());
  const session = new BossRematchSession(store);
  const back = { map: 'village', at: { x: 400, y: 500 }, hp: 120 };
  assert.ok(session.begin('kargas', back));
  assert.equal(session.active?.id, 'kargas');
  const outcome = session.win({ durationMs: 55_000, peakRank: 'S', noHit: false });
  assert.ok(outcome);
  assert.equal(session.active, undefined, '승부가 나면 더 겨루지 않는다');
  assert.equal(session.over, true, '저장은 돌아갈 때까지 맡겨 둔 채다');
  assert.equal(session.win({ durationMs: 1, noHit: true }), undefined, '한 번 이긴 것을 두 번 세지 않는다');
  assert.deepEqual(session.leave(), back);
  assert.equal(session.over, false);
  const saved = parseBossRematch(store.getItem(BOSS_REMATCH_SAVE_KEY));
  assert.equal(saved.kargas?.bestRank, 'S');
  assert.equal(saved.kargas?.bestTimeMs, 55_000);
});

test('동료 대표 기술 상태(signatureStatus)는 이리스·브람·미렐·카야의 기술 준비와 쿨타임을 보고한다', () => {
  const iris = new NpcFighter('iris');
  assert.deepEqual(iris.signatureStatus(1000), { label: '등 맞대기', ready: true, cooldownSec: 0 });
  const bram = new NpcFighter('bram');
  assert.deepEqual(bram.signatureStatus(1000), { label: '막아서기', ready: true, cooldownSec: 0 });
  const mirel = new NpcFighter('mirel');
  assert.deepEqual(mirel.signatureStatus(1000), { label: '생명의 장막', ready: true, cooldownSec: 0 });
  const kaya = new NpcFighter('kaya');
  assert.deepEqual(kaya.signatureStatus(1000), { label: '사냥 덫', ready: true, cooldownSec: 0 });
});
