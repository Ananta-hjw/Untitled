import assert from 'node:assert/strict';
import test from 'node:test';
import { purchasePrompt, renRemainderPrompt, restPrompt, sideQuestPrompt } from '../src/story/choicePrompts.ts';
import { REST_OFFER_TEXT } from '../src/story/talkOffers.ts';
import { REN_REMAINDER } from '../src/story/chapterThree.ts';
import { QUESTS } from '../src/story/quests.ts';

test('쉬어 가기 창은 지금 체력과 다음 시작 위치를 보인다', () => {
  const home = restPrompt('home', 30, 120);
  assert.equal(home.summary, '체력 회복  ·  30 / 120 → 120 / 120  ·  물약 병 가득\n다음 시작 위치  ·  시온의 집');
  assert.deepEqual([home.yes, home.no], ['쉬어 가기', '돌아가기']);
  for (const point of Object.keys(REST_OFFER_TEXT)) {
    const prompt = restPrompt(point, 1, 2);
    assert.equal(prompt.title, REST_OFFER_TEXT[point].title);
    assert.ok(prompt.summary.endsWith(REST_OFFER_TEXT[point].place));
  }
});

test('값 치르기 창과 렌의 나머지 값 창은 가진 골드를 보인다', () => {
  const p = purchasePrompt(60, { title: '약 사기', text: '...', what: '약값' }, 75);
  assert.equal(p.summary, '약값  ·  60골드 (가진 골드 75)');
  assert.match(renRemainderPrompt(400).summary, new RegExp(`${REN_REMAINDER}골드.*가진 골드 400`));
});

test('서브 의뢰 창은 첫 할 일, 남은 단계 수, 보상을 보인다', () => {
  const def = QUESTS.find(q => q.id === 'medicine-debt');
  const state = { 'medicine-debt': { status: 'active', count: 0, step: 0 } };
  const prompt = sideQuestPrompt(def, state);
  assert.equal(prompt.title, `서브 퀘스트 · ${def.title}`);
  assert.ok(prompt.summary.startsWith(`할 일  ·  ${def.steps[0].label} (외 ${def.steps.length - 1}단계)`));
  assert.match(prompt.summary, new RegExp(`보상  ·  경험치 ${def.rewardXp}`));
  assert.deepEqual([prompt.yes, prompt.no], ['수락', '나중에']);
});
