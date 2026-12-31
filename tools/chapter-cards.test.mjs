import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAPTERS, CHAPTER_CARD_IDS, chapterCardView, dueChapterCards, loadChapterSeen, parseChapterSeen,
  reachedChapterCards, replayCards, replayableChapters, serializeChapterSeen,
} from '../src/story/chapterCards.ts';
import { QUESTS } from '../src/story/quests.ts';

const done = (...ids) => Object.fromEntries(ids.map(id => [id, { status: 'done', count: 1 }]));
const never = () => false;
const ctx = (quests = {}, extra = {}) => ({ quests, bramCrest: false, ...extra });

test('장 카드: 장 끝 퀘스트는 모두 있는 메인 퀘스트이고, 장 번호는 1부터 차례다', () => {
  const ids = new Set(QUESTS.filter(q => q.main).map(q => q.id));
  CHAPTERS.forEach((chapter, i) => {
    assert.equal(chapter.n, i + 1);
    // 마지막 메인이 아직 없는 장(5장)은 끝 퀘스트를 비워 둔다.
    if (chapter.endsWith !== undefined) assert.ok(ids.has(chapter.endsWith), chapter.endsWith);
    else assert.equal(i, CHAPTERS.length - 1, '끝 퀘스트가 빈 장은 마지막 장뿐이다');
    assert.equal(chapter.opening.length, 2);
  });
  assert.equal(new Set(CHAPTER_CARD_IDS).size, CHAPTERS.length * 2);
});

test('장 카드: 4장의 이름은 문서 제목인 「하얀 샘으로 가는 길」이다', () => {
  assert.equal(chapterCardView('start-4', ctx()).title, '하얀 샘으로 가는 길');
  assert.equal(chapterCardView('start-4', ctx()).heading, '제4장');
});

test('장 카드: 새 게임은 오프닝을 보기 전에는 아무 카드도 없고, 본 뒤에 1장 시작이 뜬다', () => {
  assert.deepEqual(reachedChapterCards({}, never), []);
  assert.deepEqual(reachedChapterCards({}, () => true), ['start-1']);
  assert.deepEqual(reachedChapterCards({ 'ruan-training': { status: 'active', count: 0 } }, never), ['start-1']);
});

test('장 카드: 장의 마지막 퀘스트를 마치면 그 장의 끝과 다음 장의 시작이 차례로 뜬다', () => {
  assert.deepEqual(dueChapterCards(done('first-sword'), new Set(['start-1']), never), ['end-1', 'start-2']);
  assert.deepEqual(dueChapterCards(done('first-sword', 'rising-boat'), new Set(['start-1', 'end-1', 'start-2']), never), ['end-2', 'start-3']);
  assert.deepEqual(dueChapterCards(done('first-sword', 'rising-boat', 'undying-garden'), new Set(['start-1', 'end-1', 'start-2', 'end-2', 'start-3']), never),
    ['end-3', 'start-4']);
  // 4장을 마치면 5장 시작이 뜨고, 5장의 끝 카드는 마지막 메인이 생기기 전까지 뜨지 않는다
  const all = done('first-sword', 'rising-boat', 'undying-garden', 'frost-cart', 'lily-gate');
  assert.deepEqual(reachedChapterCards(all, never).slice(-2), ['end-4', 'start-5']);
  assert.deepEqual(dueChapterCards(all, new Set(CHAPTER_CARD_IDS), never), []);
});

test('장 카드: 이 기능 전의 저장(또는 보스 연습)은 지나온 카드를 모두 본 것으로 친다', () => {
  const quests = done('first-sword', 'rising-boat');
  const old = loadChapterSeen(null, quests, true, never);
  assert.equal(old.write, true);
  assert.deepEqual([...old.seen], ['start-1', 'end-1', 'start-2', 'end-2', 'start-3']);
  const fresh = loadChapterSeen(null, {}, false, never);
  assert.equal(fresh.write, true);
  assert.deepEqual([...fresh.seen], []);
  const saved = loadChapterSeen('{"seen":["start-1"]}', quests, true, never);
  assert.equal(saved.write, false);
  assert.deepEqual(dueChapterCards(quests, saved.seen, never), ['end-1', 'start-2', 'end-2', 'start-3']);
});

test('장 카드: 저장은 순서대로 쓰고, 모르는 id나 깨진 글은 버린다', () => {
  assert.equal(serializeChapterSeen(new Set(['start-2', 'start-1'])), '{"seen":["start-1","start-2"]}');
  assert.deepEqual([...parseChapterSeen('{"seen":["start-1","end-99",3]}')], ['start-1']);
  assert.deepEqual([...parseChapterSeen('{')], []);
  assert.deepEqual([...parseChapterSeen(null)], []);
});

test('장 끝 정리: 저장값에 따라 줄이 바뀐다', () => {
  const recap = (id, extra) => chapterCardView(id, ctx({}, extra)).recap.map(r => `${r.label}:${r.value}`);
  assert.ok(recap('end-1').includes('쓰러뜨린 적:부식의 집행자'));
  assert.ok(!recap('end-2').some(r => r.startsWith('나루의 하늘')));
  assert.ok(chapterCardView('end-2', ctx(done('kite-again'))).recap.some(r => r.label === '나루의 하늘'));
  assert.ok(recap('end-3', { renDebt: 'paid' }).includes('렌의 지도값:마저 치렀다'));
  assert.ok(recap('end-3', { renDebt: 'owed' }).includes('렌의 지도값:외상으로 남겼다'));
  assert.ok(!recap('end-3').some(r => r.startsWith('렌의')));
  assert.ok(recap('end-3', { joanAnswer: 'sia' }).includes('모닥불에서 한 대답:동생을 찾으려고'));
  assert.ok(recap('end-3', { joanAnswer: 'linea' }).includes('모닥불에서 한 대답:리네아를 살릴 방법을 찾으려고'));
  assert.ok(recap('end-4', { bramCrest: true }).includes('겨룬 사람:브람 · 이겨서 용병단 표식을 받았다'));
  assert.ok(recap('end-4').includes('겨룬 사람:브람 · 끝내 이기지 못했다'));
  const end = chapterCardView('end-2', ctx());
  assert.equal(end.kind, 'end');
  assert.equal(end.heading, '제2장 끝');
  assert.equal(end.lines.length, 1);
});

test('부 끝 카드: 5장의 끝 카드는 「제1부 끝 · 흰 꽃의 길」로 1부 전체를 돌아본다', () => {
  const part = chapterCardView('end-5', ctx());
  assert.equal(part.heading, '제1부 끝');
  assert.equal(part.title, '흰 꽃의 길');
  assert.ok(part.recap.some(r => r.label === '지나온 길'));
  assert.ok(part.recap.some(r => r.value.includes('흰 옷의 치유사')));
  const part3 = chapterCardView('end-15', ctx());
  assert.equal(part3.heading, '제3부 끝');
  assert.equal(part3.title, '바위 고원과 칙령도시');
  // 부의 마지막 장이 아닌 장은 그대로 「제n장 끝」이다.
  for (const n of [1, 2, 3, 4]) assert.equal(chapterCardView(`end-${n}`, ctx()).heading, `제${n}장 끝`);
});

test('지난 장: 시작 카드를 본 장만 다시 볼 수 있고, 끝을 보았으면 끝도 다시 튼다', () => {
  const seen = new Set(['start-1', 'end-1', 'start-2']);
  assert.deepEqual(replayableChapters(seen), [{ n: 1, label: '제1장 · 로웬의 하루' }, { n: 2, label: '제2장 · 물안개 나루의 종소리' }]);
  assert.deepEqual(replayCards(1, seen), ['start-1', 'end-1']);
  assert.deepEqual(replayCards(2, seen), ['start-2']);
});

test('장 카드의 글에는 아직 드러나지 않은 말을 쓰지 않는다', () => {
  const words = ['이오르하', '균열', '공허', '태초', '계승자', '미렐', '바르덴', '아우레아', '라젠'];
  const extras = [{}, { renDebt: 'paid', joanAnswer: 'sia', bramCrest: true }, { renDebt: 'owed', joanAnswer: 'linea' }];
  for (const id of CHAPTER_CARD_IDS) {
    for (const extra of extras) {
      const view = chapterCardView(id, ctx(done('kite-again'), extra));
      const text = [view.heading, view.title, ...view.lines, ...view.recap.flatMap(r => [r.label, r.value])].join('\n');
      for (const word of words) assert.ok(!text.includes(word), `${id}: ${word}`);
    }
  }
});
