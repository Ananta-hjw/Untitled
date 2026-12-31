import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withParticle } from '../src/core/particle.ts';

test('조사는 앞말의 받침을 따른다', () => {
  assert.equal(withParticle('안개 너머의 잔영', '이/가'), '안개 너머의 잔영이');
  assert.equal(withParticle('돌을 껴입는 자', '이/가'), '돌을 껴입는 자가');
  assert.equal(withParticle('루안', '을/를'), '루안을');
  assert.equal(withParticle('서리갑각 거수', '을/를'), '서리갑각 거수를');
  assert.equal(withParticle('하겔', '은/는'), '하겔은');
  assert.equal(withParticle('시아', '과/와'), '시아와');
});

test('방향 조사는 받침이 없거나 ㄹ 받침이면 "로"다', () => {
  assert.equal(withParticle('북쪽', '으로/로'), '북쪽으로');
  assert.equal(withParticle('나루', '으로/로'), '나루로');
  assert.equal(withParticle('버들목 마을', '으로/로'), '버들목 마을로');
});
