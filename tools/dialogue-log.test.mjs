import test from 'node:test';
import assert from 'node:assert/strict';
import { DialogueLog, MAX_DIALOGUE_LOG } from '../src/story/dialogueLog.ts';

test('대화 기록은 순서대로 쌓이고, 빈 줄과 직전 중복 줄은 건너뛴다', () => {
  const log = new DialogueLog();
  log.push('시온', '안녕?');
  log.push('시온', '안녕?');
  log.push('리네아', '   ');
  log.push('', '바람이 불었다.');
  assert.deepEqual(log.entries, [
    { speaker: '시온', text: '안녕?' },
    { speaker: '내레이션', text: '바람이 불었다.' },
  ]);
});

test('최대 개수를 넘기면 가장 오래된 대사부터 지우고, 쪽 나누기가 정확하다', () => {
  const log = new DialogueLog(6);
  for (let i = 1; i <= 8; i++) log.push('시온', `대사 ${i}`);
  assert.equal(log.length, 6);
  assert.equal(log.entries[0].text, '대사 3');
  assert.equal(log.entries[5].text, '대사 8');
  assert.equal(log.pageCount(5), 2);
  assert.equal(log.pageSlice(0, 5).length, 5);
  assert.deepEqual(log.pageSlice(1, 5), [{ speaker: '시온', text: '대사 8' }]);
  log.clear();
  assert.equal(log.length, 0);
  assert.equal(log.pageCount(5), 1);
  assert.ok(MAX_DIALOGUE_LOG >= 50);
});
