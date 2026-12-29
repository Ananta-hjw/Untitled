// 14장의 놀이 규칙: 불빛 말(story/lightWords.ts), 같은 이름을 아는 두 사람(twoVouchers.ts), 옛 글자 맞추기(oldLetters.ts), 국 간 맞추기(soupTaste.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { LAMP, LIGHT_LINES, LIGHT_REPLY, LIGHT_WORDS, LightWordsRun, TOWER_MESSAGE, beatText, lampLit, lightWord } from '../src/story/lightWords.ts';
import { MatchPuzzle } from '../src/story/matchPuzzle.ts';
import { LETTER_HINT, LETTER_SONG, MEANINGS, OLD_LETTERS } from '../src/story/oldLetters.ts';
import { SOUP, SOUP_LINES, SOUP_ORDER, SoupPot } from '../src/story/soupTaste.ts';
import { VouchPuzzle, WITNESSES, WITNESS_TALK, vouchLines } from '../src/story/twoVouchers.ts';

/** 깜빡임을 눈으로 세듯 읽는다: 켜져 있던 시간들 */
function flashes(beats, fps = 60) {
  const cycle = beats.reduce((sum, b) => sum + (b === 's' ? LAMP.short : LAMP.long) + LAMP.gap, LAMP.rest), step = 1000 / fps, out = [];
  let on;
  for (let t = 0; t < cycle; t += step) {
    const lit = lampLit(beats, t);
    if (lit && on === undefined) on = t;
    if (!lit && on !== undefined) { out.push(t - on); on = undefined; }
  }
  assert.equal(on, undefined, '한 바퀴는 꺼진 채로 끝난다');
  return out;
}

test('불빛 말은 여섯 낱말이 저마다 다르고, 어떤 화면 속도에서도 짧은 불과 긴 불이 차례대로 켜진다', () => {
  assert.equal(new Set(LIGHT_WORDS.map(w => beatText(w.beats))).size, LIGHT_WORDS.length);
  for (const word of LIGHT_WORDS) for (const fps of [20, 30, 60]) {
    assert.deepEqual(flashes(word.beats, fps).map(ms => ms > (LAMP.short + LAMP.long) / 2 ? 'l' : 's'), word.beats, `${word.id} ${fps}`);
  }
  assert.ok(LAMP.rest > LAMP.gap * 3, '낱말 사이의 쉼은 불빛 사이보다 훨씬 길다');
});

test('종탑의 세 낱말을 읽고 같은 말로 답하면 끝나고, 틀려도 읽은 것은 남는다', () => {
  const run = new LightWordsRun();
  assert.equal(run.current.id, 'wall-foot');
  assert.equal(run.read('go', 0), false);
  assert.equal(run.open('s'), 'wrong');
  TOWER_MESSAGE.forEach((id, i) => {
    assert.ok(LIGHT_LINES.read[id].length, id);
    assert.equal(run.read(id, 1000 * i), true);
  });
  assert.equal(run.phase, 'reply');
  assert.equal(run.lit(99999), false, '다 읽으면 종탑은 대답을 기다린다');
  const beats = lightWord(LIGHT_REPLY).beats;
  assert.equal(run.open(beats[0]), 'ok');
  assert.equal(run.open(beats[1] === 's' ? 'l' : 's'), 'wrong');
  assert.equal(run.reply.length, 0);
  assert.deepEqual(beats.map(b => run.open(b)), ['ok', 'ok', 'done']);
  assert.equal(run.phase, 'done');
  const settled = new LightWordsRun();
  settled.settle();
  assert.equal(settled.phase, 'done');
});

test('같은 이름을 대는 짝은 하나뿐이고, 기사와 만난 적 없는 사람의 보증은 세지 않는다', () => {
  const pairs = [];
  for (const a of WITNESSES) for (const b of WITNESSES) {
    if (a === b) continue;
    const puzzle = new VouchPuzzle();
    if (puzzle.call(a.id) === 'first' && puzzle.call(b.id) === 'done') pairs.push([a.id, b.id].sort().join('+'));
  }
  assert.deepEqual([...new Set(pairs)], ['graben-mason+graben-smith']);
  const puzzle = new VouchPuzzle();
  assert.deepEqual(['graben-medic', 'graben-clerk', 'graben-merchant', 'graben-smith'].map(id => puzzle.call(id)), ['knight', 'stranger', 'first', 'other-name']);
  assert.equal(puzzle.first, undefined, '이름이 다르면 처음부터 다시 모신다');
  assert.equal(puzzle.misses, 3);
  for (const w of WITNESSES) {
    const said = WITNESS_TALK[w.id].map(l => l.text).join(' ');
    if (w.alias) assert.ok(said.includes(w.alias.split(' ').at(-1)), `${w.id}는 직접 물으면 이름을 알려 준다`);
    assert.ok(vouchLines('first', w).length);
  }
});

test('옛 글자 넷은 노래에 뜻이 모두 들어 있고, 틀린 뜻 둘이 섞여 있으며, 모양이 서로 다르다', () => {
  const puzzle = new MatchPuzzle(OLD_LETTERS, MEANINGS.map(m => m.id));
  assert.equal(MEANINGS.length, 6);
  assert.equal(puzzle.place('water'), false);
  for (const letter of OLD_LETTERS) {
    assert.equal(puzzle.current, letter);
    assert.ok(LETTER_HINT[letter.id].length && letter.matched.length);
    for (const [x, y] of letter.strokes.flat()) assert.ok(Math.abs(x) <= 1 && Math.abs(y) <= 1, letter.id);
    assert.equal(puzzle.place(letter.answer), true);
  }
  assert.equal(puzzle.done, true);
  const song = LETTER_SONG.join(' ');
  for (const word of ['아이', '일어나', '데려와', '여기']) assert.match(song, new RegExp(word));
  assert.equal(new Set(OLD_LETTERS.map(l => JSON.stringify(l.strokes))).size, 4);
});

test('국은 세 가지를 넣어 맞추고, 순서는 상관없으며, 틀리면 남겨 둔 국으로 다시 한다', () => {
  const right = new Set(), verdicts = new Set();
  for (const a of SOUP_ORDER) for (const b of SOUP_ORDER) for (const c of SOUP_ORDER) {
    const pot = new SoupPot();
    assert.deepEqual([pot.add(a), pot.add(b)], ['more', 'more']);
    const verdict = pot.add(c);
    verdicts.add(verdict);
    if (verdict === 'right') right.add([a, b, c].sort().join('+'));
    else assert.equal(pot.salt, SOUP.start.salt);
    assert.ok(SOUP_LINES[verdict].length);
  }
  assert.deepEqual([...right].sort(), ['milk+milk+milk', 'milk+potato+water'], '골고루 넣는 답과 염소젖만 넣는 답');
  assert.ok(verdicts.has('salty') && verdicts.has('bland'));
});
