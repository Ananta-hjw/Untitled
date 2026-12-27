// 12장 서브 「피오와의 겨루기」 규칙 (combat/pioSpar.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { PIO_ROUNDS, PIO_SPAR, PioSparRun } from '../src/combat/pioSpar.ts';

const IDLE = { blocking: false, perfectParry: false, swung: false };

test('피오와의 겨루기: 목검 세 차례를 막기·패링으로 모두 받아 내면 끝난다', () => {
  let t = 0;
  const run = new PioSparRun(t);
  for (let i = 0; i < PIO_ROUNDS.length; i++) {
    t += i === 0 ? PIO_SPAR.introMs : PIO_SPAR.gapMs;
    const w = run.step(t, IDLE);
    assert.equal(w[0].kind, 'windup');
    assert.equal(w[0].round, i);

    t += PIO_ROUNDS[i].windupMs;
    const s = run.step(t, IDLE);
    assert.equal(s[0].kind, 'strike');

    t += 80;
    const g = run.step(t, { blocking: true, perfectParry: i === 2, swung: false });
    assert.equal(g[0].kind, 'guarded');
    assert.equal(g[0].perfect, i === 2);
    if (i === PIO_ROUNDS.length - 1) {
      assert.equal(g[1].kind, 'done');
      assert.equal(run.done, true);
      assert.equal(run.progress, 1);
    }
  }
});

test('피오와의 겨루기: 실검을 휘두르면 라운드가 초기화되고, 3번 놓치면 무손실 재도전한다', () => {
  let t = 0;
  const run = new PioSparRun(t);
  t += PIO_SPAR.introMs;
  run.step(t, IDLE); // windup
  // 칼을 휘두름 → 브람 경고 + 라운드 초기화
  t += 100;
  assert.deepEqual(run.step(t, { blocking: false, perfectParry: false, swung: true }), [{ kind: 'swung' }]);
  assert.equal(run.phase, 'pause');
  assert.equal(run.misses, 0);

  // 세 차례 연속으로 막지 않고 넘기면 failed
  for (let m = 1; m <= PIO_SPAR.maxMisses; m++) {
    t += PIO_SPAR.gapMs;
    run.step(t, IDLE); // windup
    t += run.currentRound.windupMs;
    run.step(t, IDLE); // strike
    t += run.currentRound.hitWindowMs;
    const ev = run.step(t, IDLE);
    assert.equal(ev[0].kind, 'missed');
    assert.equal(ev[0].misses, m);
    if (m === PIO_SPAR.maxMisses) {
      assert.equal(ev[1].kind, 'failed');
      assert.equal(run.phase, 'failed');
    }
  }
});
