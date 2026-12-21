import assert from 'node:assert/strict';
import test from 'node:test';
import { REST_OFFER_TEXT, TALK_OFFERS, talkOffer } from '../src/story/talkOffers.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { NPCS } from '../src/world/npcs.ts';

const done = (...ids) => Object.fromEntries(ids.map(id => [id, { status: 'done', count: 1 }]));

test('메리나와 로제타는 퀘스트가 아무 말도 하지 않은 대화 뒤에만 상점·쉬어 가기를 연다', () => {
  assert.deepEqual(talkOffer('npc-merina', 'in-store', {}, undefined), { kind: 'item-shop', shop: 'merina' });
  // 3장 버들목 역참의 바스크: 역참 안의 평소 대화 뒤에만 여행 물품
  assert.deepEqual(talkOffer('npc-basque', 'in-willow-station', {}, {}), { kind: 'item-shop', shop: 'willow' });
  assert.equal(talkOffer('npc-basque', 'in-willow-station', {}, { progressed: { id: 'white-flower-mark' } }), undefined);
  assert.equal(talkOffer('npc-basque', 'willow-village', {}, {}), undefined);
  // 재촉 대사(퀘스트가 말한 평소 대화)에는 열지 않는다
  assert.equal(talkOffer('npc-merina', 'in-store', {}, {}), undefined);
  assert.deepEqual(talkOffer('npc-rosetta', 'in-inn', {}, undefined), { kind: 'rest', point: 'inn' });
  assert.equal(talkOffer('npc-rosetta', 'in-inn', {}, {}), undefined);
});

test('페른의 수레는 남문의 수레를 끝낸 대화, 행상인의 짐을 끝낸 대화, 그 뒤의 평소 대화 뒤에 열린다', () => {
  assert.equal(talkOffer('npc-fern', 'village', {}, undefined), undefined);
  const open = done('fern-cart');
  assert.deepEqual(talkOffer('npc-fern', 'village', open, { completed: { id: 'fern-cart' } }), { kind: 'fern-shop' });
  assert.deepEqual(talkOffer('npc-fern', 'village', open, { completed: { id: 'fern-cover' } }), { kind: 'fern-shop' });
  assert.deepEqual(talkOffer('npc-fern', 'village', open, {}), { kind: 'fern-shop' });
  assert.equal(talkOffer('npc-fern', 'village', open, { accepted: { id: 'fern-cover' } }), undefined);
});

test('대장간 상점은 대장간 안에서만, 퀘스트를 받거나 진행한 대화 뒤에는 열지 않는다', () => {
  assert.deepEqual(talkOffer('npc-doran', 'in-smithy', {}, undefined), { kind: 'gear-shop', shop: 'doran' });
  assert.deepEqual(talkOffer('npc-doran', 'in-smithy', {}, { completed: { id: 'doran-gel' } }), { kind: 'gear-shop', shop: 'doran' });
  assert.equal(talkOffer('npc-doran', 'in-smithy', {}, { progressed: { id: 'harvest-help' } }), undefined);
  assert.equal(talkOffer('npc-doran', 'village', {}, undefined), undefined);
  const ferry = done('still-ferry');
  assert.deepEqual(talkOffer('npc-marta', 'in-ferry-marta-smithy', ferry, undefined), { kind: 'gear-shop', shop: 'marta' });
  assert.equal(talkOffer('npc-marta', 'in-ferry-marta-smithy', {}, undefined), undefined);
  assert.equal(talkOffer('npc-marta', 'ferry-village', ferry, undefined), undefined);
});

test('에일라는 치유소와 리네아의 집에서만 치료를 권한다', () => {
  assert.deepEqual(talkOffer('npc-eila', 'in-clinic', {}, undefined), { kind: 'heal', healer: 'eila' });
  assert.deepEqual(talkOffer('npc-eila', 'in-linea', {}, {}), { kind: 'heal', healer: 'eila' });
  assert.equal(talkOffer('npc-eila', 'village', {}, undefined), undefined);
  assert.equal(talkOffer('npc-eila', 'in-clinic', {}, { completed: { id: 'eila-potion' } }), undefined);
});

test('4장의 치료소: 재너미 약방의 마그다는 약방 안의 평소 대화 뒤에 치료를 권한다', () => {
  assert.deepEqual(talkOffer('npc-magda', 'in-jaeneomi-apothecary', {}, undefined), { kind: 'heal', healer: 'magda' });
  assert.equal(talkOffer('npc-magda', 'jaeneomi-station', {}, undefined), undefined);
});

test('2장 약초 가게 할머니와 5장 수녀 원장도 치료를 권하고, 5장 용품점 장인은 상점·공방을 연다', () => {
  assert.equal(talkOffer('npc-herbalist-elder', 'in-ferry-herbalist-shop', {}, undefined), undefined);
  assert.deepEqual(talkOffer('npc-herbalist-elder', 'in-ferry-herbalist-shop', done('still-ferry'), undefined), { kind: 'heal', healer: 'herbalist' });
  assert.equal(talkOffer('npc-lily-abbess', 'white-spring-hospice', {}, undefined), undefined);
  assert.deepEqual(talkOffer('npc-lily-abbess', 'white-spring-hospice', done('lily-gate'), undefined), { kind: 'heal', healer: 'abbess' });
  assert.deepEqual(talkOffer('npc-white-spring-outfitter', 'white-spring-town', done('lily-gate'), undefined), { kind: 'white-spring-shop' });
});

test('바깥 쉬는 곳은 그곳이 열린 뒤 평소 대화 뒤에 쉬어 가기를 권한다', () => {
  assert.equal(talkOffer('npc-dor', 'east-pass', {}, undefined), undefined);
  assert.deepEqual(talkOffer('npc-dor', 'east-pass', done('pass-shelter'), {}), { kind: 'rest', point: 'shelter' });
  assert.equal(talkOffer('npc-dor', 'east-pass', done('pass-shelter'), { completed: { id: 'pass-shelter' } }), undefined);
});

test('쉬어 가기를 권하는 쉬는 곳마다 창의 글이 있고, 규칙은 사람 자리 id를 쓴다', () => {
  for (const rule of TALK_OFFERS) {
    assert.match(rule.who, /^npc-/);
    if (rule.offer.kind === 'rest') {
      assert.ok(REST_POINTS[rule.offer.point], rule.offer.point);
      assert.ok(REST_OFFER_TEXT[rule.offer.point], rule.offer.point);
    }
  }
  // 마을 사람의 규칙은 실제 마을 사람을 가리킨다
  for (const id of ['merina', 'rosetta', 'doran', 'eila']) assert.ok(NPCS.some(n => n.id === id), id);
});
