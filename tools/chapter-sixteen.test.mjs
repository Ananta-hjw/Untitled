import test from 'node:test';
import assert from 'node:assert/strict';
import { reachedChapterCards } from '../src/story/chapterCards.ts';
import { GULLY_TRACES, tracesMeet } from '../src/story/chapterSixteenSteps.ts';
import { QUESTS, continueMainQuest, questDef, recordEvent, talkTo } from '../src/story/quests.ts';

const done = { status: 'done', count: 1 };
const active = step => ({ status: 'active', count: 0, step });

test('16장 메인은 15장 뒤에 열리고, 메모와 흔적은 해당 현장에서만 센다', () => {
  const previous = { ...Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'three-sparrows')).filter(q => q.main).map(q => [q.id, done])), 'return-square': done };
  let state = continueMainQuest(previous);
  assert.equal(state['three-sparrows'].status, 'active');
  assert.ok(reachedChapterCards(previous, () => true).includes('start-16'));
  const letter = talkTo('graben-clerk', state, 'graben-street');
  assert.equal(letter.state['three-sparrows'].step, 1);
  state = letter.state;
  assert.equal(recordEvent(state, { type: 'inspect', map: 'graben-street', spot: 'sparrow-memos' }).state, state);
  state = recordEvent(state, { type: 'inspect', map: 'in-graben-barracks', spot: 'sparrow-memos' }).state;
  const report = talkTo('iris', state, 'in-graben-barracks');
  assert.equal(report.state['three-sparrows'].status, 'done');
  assert.equal(questDef('three-sparrows').rewardItems[0].id, 'overlaid-letter');
  assert.equal(continueMainQuest(report.state)['three-traces'].status, 'active');
});

test('같은 흔적 세 개의 방향이 맞고 다른 짐승 흔적을 빼야 세 줄이 만난다', () => {
  const answer = GULLY_TRACES.map(trace => trace.direction);
  assert.ok(tracesMeet(answer));
  assert.ok(!tracesMeet(answer.map((dir, i) => i === 3 ? 2 : dir)));
  assert.ok(!tracesMeet(answer.map((dir, i) => i === 1 ? 0 : dir)));
});

test('구르는 비탈 뒤에만 계단을 확인하며, 카이렌에게 보고하면 16장이 끝난다', () => {
  const state = { 'blocked-gully': active(3) };
  assert.equal(recordEvent(state, { type: 'inspect', spot: 'gully-stair', map: 'dry-gully' }).state, state);
  const stair = recordEvent(state, { type: 'kill', encounter: 'rolling-slope', map: 'dry-gully' }).state;
  const report = recordEvent(stair, { type: 'inspect', spot: 'gully-stair', map: 'dry-gully' }).state;
  assert.equal(talkTo('kairen', report, 'in-graben-barracks').state['blocked-gully'].status, 'done');
});
