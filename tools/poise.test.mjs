import assert from 'node:assert/strict';
import test from 'node:test';
import { FRESH_POISE, POISE, poiseArmored, poiseHit } from '../src/combat/poise.ts';

test('보통 적은 연속으로 두 번까지 움찔하고, 그다음 타부터는 잠깐 버티며 공격할 수 있다', () => {
  let s = FRESH_POISE;
  const hit = t => { const r = poiseHit(s, t); s = r.state; return r.stagger; };
  assert.equal(hit(0), true);
  assert.equal(hit(320), true);
  assert.equal(hit(640), false, '세 번째 연속 타는 움찔하지 않는다');
  assert.equal(poiseArmored(s, 640), true);
  assert.equal(hit(900), false, '버티는 동안에는 계속 움찔하지 않는다');
  assert.equal(poiseArmored(s, 640 + POISE.armorMs), false);
  assert.equal(hit(640 + POISE.armorMs), true, '버티는 시간이 끝나면 처음부터 다시 센다');
});

test('앞 움찔에서 한참 지나 맞으면 처음부터 센다', () => {
  let s = FRESH_POISE;
  const hit = t => { const r = poiseHit(s, t); s = r.state; return r.stagger; };
  assert.equal(hit(0), true);
  assert.equal(hit(POISE.chainMs + 1), true);
  assert.equal(hit(2 * POISE.chainMs + 2), true, '간격이 길면 연속으로 세지 않는다');
  assert.equal(hit(2 * POISE.chainMs + 300), true);
  assert.equal(hit(2 * POISE.chainMs + 600), false);
});
