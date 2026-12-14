import assert from 'node:assert/strict';
import test from 'node:test';
import { FIGHT_GUIDES, LESSONS, RANGE_HINTS, activeLesson, fightGuideToShow, lessonToShow, parseSeenLessons, practiceRange, rangeHintToShow, serializeSeenLessons } from '../src/story/tutorial.ts';
import { QUESTS, currentObjective } from '../src/story/quests.ts';
import { CHARGE_PARRY_STEP } from '../src/story/chapterFour.ts';
import { HOLDOUT } from '../src/combat/holdout.ts';

test('전투 가이드 창은 회피 → 막기 → 물약 → 공명(공격은 창 없음)과 4장의 차지 패링이고, 각 퀘스트의 단계와 맞물린다', () => {
  assert.deepEqual(LESSONS.map((l) => l.id), ['dodge', 'parry', 'potion', 'resonance', 'charge-parry']);
  const events = { dodge: 'dodge', parry: 'parry', potion: 'item', resonance: 'resonance' };
  const mains = QUESTS.filter((q) => q.main);
  let last = -1;
  for (const lesson of LESSONS) {
    const quest = QUESTS.find((q) => q.id === lesson.quest);
    if (lesson.id === 'charge-parry') {
      // 수련 퀘스트가 아니라 「행렬의 뒤」에서 브람에게 배운다: 그 대화를 마친 단계에 창만 띄우고 버튼은 반짝이지 않는다.
      assert.equal(quest.id, 'refugee-column');
      assert.equal(lesson.step, CHARGE_PARRY_STEP);
      assert.equal(lesson.pulse, false);
      assert.equal(currentObjective(quest, { status: 'active', count: 0, step: lesson.step - 1 }).npc, 'bram', '바로 앞 단계가 브람과의 대화');
    } else {
      assert.ok(quest?.tutorial, lesson.id);
      assert.equal(currentObjective(quest, { status: 'active', count: 0, step: lesson.step }).event, events[lesson.id], lesson.id);
    }
    const index = mains.indexOf(quest);
    assert.ok(index > last, `${lesson.id}: 이야기 순서대로`);
    last = index;
    // 자세히 알려 주되 한 쪽이 창에 들어가게: 쪽마다 2~3줄, 한 줄은 80자 안팎.
    assert.ok(lesson.pages.length >= 2, `${lesson.id}: 여러 쪽으로 자세히`);
    for (const page of lesson.pages) {
      assert.ok(page.length >= 2 && page.length <= 3, lesson.id);
      assert.ok(page.every((l) => l.length <= 100), lesson.id);
    }
  }
});

test('범위 보기: 공격 수련은 창 없이 공격 범위를, 막기 수련은 안내 창을 본 뒤 막는 방향을 보여 주고, 연습하는 동안 땅 위에 그려 둔다', () => {
  assert.deepEqual(RANGE_HINTS.map((h) => [h.id, h.shape]), [['attack-range', 'attack'], ['parry-range', 'parry']]);
  const training = { 'ruan-training': { status: 'active', count: 0 } };
  assert.equal(activeLesson(training), undefined, '공격 수련에는 안내 창이 없다');
  assert.equal(rangeHintToShow(training, new Set())?.id, 'attack-range');
  assert.equal(rangeHintToShow(training, new Set(['attack-range'])), undefined, '한 번 본 범위는 다시 띄우지 않는다');
  assert.equal(practiceRange(training), 'attack');
  const parry = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 }, 'ruan-parry': { status: 'active', count: 0 } };
  assert.equal(lessonToShow(parry, new Set())?.id, 'parry', '막기는 안내 창이 먼저');
  assert.equal(rangeHintToShow(parry, new Set()), undefined, '안내 창을 보기 전에는 범위를 띄우지 않는다');
  assert.equal(rangeHintToShow(parry, new Set(['parry']))?.id, 'parry-range');
  assert.equal(practiceRange(parry), 'parry');
  assert.equal(practiceRange({ 'ruan-parry': { status: 'ready', count: 2 } }), undefined, '보고하러 갈 때는 그리지 않는다');
  for (const hint of RANGE_HINTS) assert.ok(hint.lines.length >= 2 && hint.lines.every((l) => l.length <= 70), hint.id);
});

test('안내 창은 연습 단계가 진행 중이고 아직 본 적이 없을 때 한 번만 뜬다', () => {
  const state = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'active', count: 0 } };
  assert.equal(activeLesson(state)?.id, 'dodge');
  assert.equal(lessonToShow(state, new Set())?.id, 'dodge');
  assert.equal(lessonToShow(state, new Set(['dodge'])), undefined);
  assert.equal(activeLesson({ 'ruan-dodge': { status: 'ready', count: 3 } }), undefined, '보고하러 갈 때는 연습이 끝났다');
  // 물약·공명은 사람을 찾아가 이야기를 들은 뒤(두 번째 단계)부터 연습이다.
  assert.equal(activeLesson({ 'eila-potion': { status: 'active', count: 0 } }), undefined);
  assert.equal(activeLesson({ 'eila-potion': { status: 'active', count: 0, step: 1 } })?.id, 'potion');
  assert.equal(activeLesson({ 'vernel-resonance': { status: 'active', count: 0, step: 1 } })?.button, 'resonance');
});

test('본 안내 목록은 저장했다가 그대로 읽고, 깨진 값·모르는 값·없어진 공격 안내 창은 버린다', () => {
  assert.deepEqual([...parseSeenLessons(serializeSeenLessons(new Set(['attack-range', 'parry'])))], ['attack-range', 'parry']);
  assert.deepEqual([...parseSeenLessons('["dodge","attack","nope",3]')], ['dodge']);
  assert.equal(parseSeenLessons('{broken').size, 0);
  assert.equal(parseSeenLessons(null).size, 0);
});

test('막기·공명 안내 창은 아직 배우지 않은 차지 패링을 말하지 않는다', () => {
  for (const id of ['parry', 'resonance']) {
    const lesson = LESSONS.find((l) => l.id === id);
    assert.ok(lesson.pages.flat().every((line) => !line.includes('차지 패링')), id);
  }
});

test('안개를 잣는 자 안내 창: 세 쪽(단계마다), 규칙의 숫자를 그대로 쓰고, 본 뒤에는 다시 띄우지 않는다', () => {
  const guide = FIGHT_GUIDES['mist-holdout'];
  assert.equal(guide.pages.length, 3);
  assert.match(guide.pages[0].join(' '), /1단계/);
  assert.match(guide.pages[1].join(' '), new RegExp(`${HOLDOUT.holdLimitMs / 1000}초`));
  assert.match(guide.pages[2].join(' '), new RegExp(`${HOLDOUT.untieMs / 1000}초`));
  assert.match(guide.pages[2].join(' '), /안개 고리/);
  assert.ok(!guide.pages.flat().some((l) => l.includes('고치 감기')), '옛 이름은 쓰지 않는다');
  assert.equal(fightGuideToShow('mist-holdout', new Set()), guide);
  const seen = parseSeenLessons(serializeSeenLessons(new Set(['mist-holdout', 'dodge'])));
  assert.ok(seen.has('mist-holdout'), '본 안내로 저장되고 다시 읽힌다');
  assert.equal(fightGuideToShow('mist-holdout', seen), undefined);
});

test('하겔의 시험 안내 창: 두 쪽으로 서리 창 패링·성벽·솟는 땅·방패 밀치기 대처법을 안내한다', () => {
  const guide = FIGHT_GUIDES['hagel-trial'];
  assert.equal(guide.pages.length, 2);
  assert.match(guide.pages[0].join(' '), /서리 창/);
  assert.match(guide.pages[0].join(' '), /패링/);
  assert.match(guide.pages[1].join(' '), /방패 밀치기/);
  assert.equal(fightGuideToShow('hagel-trial', new Set()), guide);
  const seen = parseSeenLessons(serializeSeenLessons(new Set(['hagel-trial'])));
  assert.ok(seen.has('hagel-trial'));
  assert.equal(fightGuideToShow('hagel-trial', seen), undefined);
});
