// 12장 메인 2 「두 군데의 틈」 버티기 규칙 (combat/twoGaps.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { insideArena } from '../src/combat/bossArena.ts';
import { TWO_GAPS, TWO_GAPS_WAVES, TwoGapsRun } from '../src/combat/twoGaps.ts';
import { EAST_GAP, TWO_GAPS_ARENA, WEST_GAP } from '../src/world/grabenCamp.ts';

test('두 군데의 틈: 3개 물결을 모두 막아 내면 완료된다', () => {
  const run = new TwoGapsRun(0);
  assert.equal(run.progress, 0);
  // 아직 첫 물결 전
  assert.deepEqual(run.step(500, []), []);

  // 물결 1 소환
  const w1 = run.step(800, []);
  assert.equal(w1.length, 1);
  assert.equal(w1[0].kind, 'spawn');
  assert.equal(w1[0].wave, 0);
  assert.equal(w1[0].spawns.length, TWO_GAPS_WAVES[0].length);
  // 서쪽(브람)과 동쪽(시온) 모두 나온다
  assert.ok(w1[0].spawns.some(s => s.lane === 'west'));
  assert.ok(w1[0].spawns.some(s => s.lane === 'east'));

  // 살아 있는 동안엔 다음 물결 안 나옴
  assert.deepEqual(run.step(2000, [{ id: 'a', y: TWO_GAPS.breachY + 120 }]), []);

  // 물결 1 정리 → 대기 → 물결 2 소환
  assert.deepEqual(run.step(2500, []), []);
  const w2 = run.step(2500 + TWO_GAPS.waveGapMs, []);
  assert.equal(w2[0].kind, 'spawn');
  assert.equal(w2[0].wave, 1);

  // 물결 2 정리 → 물결 3 소환
  run.step(5000, []);
  const w3 = run.step(5000 + TWO_GAPS.waveGapMs, []);
  assert.equal(w3[0].kind, 'spawn');
  assert.equal(w3[0].wave, 2);

  // 물결 3 정리 → 완료
  const fin = run.step(7000, []);
  assert.deepEqual(fin, [{ kind: 'done' }]);
  assert.equal(run.done, true);
  assert.equal(run.progress, 1);
});

test('두 군데의 틈: 같은 적은 한 번만 돌파로 세고, 3마리가 돌파하면 실패(무손실 재시작)한다', () => {
  const run = new TwoGapsRun(0);
  run.step(1000, []);

  // 같은 id 'f1'은 두 프레임 연속으로 넘어 있어도 1회만 센다
  const b1 = run.step(1200, [{ id: 'f1', y: TWO_GAPS.breachY }]);
  assert.deepEqual(b1, [{ kind: 'breach', count: 1, foeId: 'f1' }]);
  assert.deepEqual(run.step(1300, [{ id: 'f1', y: TWO_GAPS.breachY - 40 }]), []);

  // f2, f3 돌파 → 실패
  const b2 = run.step(1400, [{ id: 'f2', y: TWO_GAPS.breachY - 10 }]);
  assert.deepEqual(b2, [{ kind: 'breach', count: 2, foeId: 'f2' }]);
  const b3 = run.step(1500, [{ id: 'f3', y: TWO_GAPS.breachY - 10 }]);
  assert.deepEqual(b3, [{ kind: 'breach', count: 3, foeId: 'f3' }, { kind: 'failed' }]);
  assert.equal(run.failed, true);
  assert.deepEqual(run.step(1600, []), []);
});

test('두 군데의 틈 결계: 서쪽·동쪽 틈 북쪽의 돌파선(breachY)과 모든 스폰 좌표가 결계 안에 있다', () => {
  assert.equal(insideArena(TWO_GAPS_ARENA, WEST_GAP.x, TWO_GAPS.breachY), true);
  assert.equal(insideArena(TWO_GAPS_ARENA, EAST_GAP.x, TWO_GAPS.breachY), true);
  for (const wave of TWO_GAPS_WAVES) {
    for (const spawn of wave) {
      assert.equal(insideArena(TWO_GAPS_ARENA, spawn.at.x, spawn.at.y), true, `${spawn.lane} ${spawn.key}`);
    }
  }
});
