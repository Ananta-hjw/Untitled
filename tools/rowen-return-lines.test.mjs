// 사람들의 말이 그날의 이야기와 맞는지(주로 6~8장 로웬): 아직 모르는 일을 말하거나, 지난 일을 앞으로의 일처럼 말하지 않는다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chapterTwoDialogue, chapterTwoNpcs } from '../src/story/chapterTwo.ts';
import { CHAPTER_EIGHT_INSPECTIONS } from '../src/story/chapterEight.ts';
import { OUTING_INSPECTIONS } from '../src/story/lineaOuting.ts';
import { QUESTS, canStartQuest, currentObjective, recordEvent, talkTo } from '../src/story/quests.ts';
import { GUARDS } from '../src/world/guards.ts';

const MAINS = QUESTS.filter(q => q.main);
/** 이 퀘스트의 이 단계 (앞의 메인은 모두 마쳤다). extra는 함께 마친 서브 */
const at = (id, step, extra = []) => ({
  ...Object.fromEntries(MAINS.slice(0, MAINS.findIndex(q => q.id === id)).map(q => [q.id, { status: 'done', count: 1 }])),
  ...Object.fromEntries(extra.map(sub => [sub, { status: 'done', count: 1 }])),
  [id]: { status: 'active', count: 0, step },
});
const finished = (extra = []) => ({ ...at('one-lantern', 6, extra), 'one-lantern': { status: 'done', count: 1, step: 6 } });
/** 말을 걸었을 때 들리는 말: 퀘스트의 말이 먼저, 없으면 평소 말 */
const heard = (npc, state) => (talkTo(npc, state)?.lines ?? chapterTwoDialogue(npc, state) ?? []).map(l => l.text).join('\n');

test('나들이와 불 켜진 밤: 아직 일어나지 않은 일을 미리 말하지 않는다', () => {
  assert.match(OUTING_INSPECTIONS['story-outing-well'].map(l => l.text).join(), /어제 등불 상자/);
  assert.doesNotMatch(heard('linea', at('linea-outing', 1)), /유적/);
  assert.doesNotMatch(heard('serena', at('linea-outing', 5)), /나가고 싶어/);
  assert.match(heard('herman', at('lantern-box', 6)), /베르넬/);
  for (const step of [0, 1, 2]) for (const npc of ['linea', 'serena', 'rosetta']) {
    assert.doesNotMatch(heard(npc, at('lit-night', step)), /오늘 밤|밤참|다치지 마/, `${npc} ${step}`);
  }
  assert.match(heard('linea', at('lit-night', 3)), /오늘 밤에 불을/);
  assert.doesNotMatch(heard('vernel', at('lit-night', 0)), /하루만 더/);
});

test('유적의 베르넬은 단계마다 그 자리의 말을 한다', () => {
  for (const id of ['three-tablets', 'inner-sound', 'thousand-years', 'one-lantern']) {
    const steps = QUESTS.find(q => q.id === id).steps.length;
    for (let step = 0; step < steps; step++) {
      const text = heard('vernel', at(id, step));
      assert.ok(text, `${id} ${step}`);
      assert.doesNotMatch(text, /마을 북쪽 끝|안으로 들어갈 거면/, `${id} ${step}`);
    }
  }
});

test('8장: 그림을 보기 전, 물을 긷기 전, 페른이 온 뒤의 말이 차례에 맞는다', () => {
  assert.doesNotMatch(heard('linea', at('one-lantern', 0)), /감자/);
  assert.match(heard('linea', at('one-lantern', 2)), /감자/);
  for (const step of [0, 1, 2]) assert.doesNotMatch(heard('serena', at('one-lantern', step)), /우물가/, `${step}`);
  assert.match(heard('eila', at('one-lantern', 0)), /내일이면 페른/);
  assert.match(heard('eila', at('one-lantern', 3)), /오늘 페른/);
  assert.match(heard('eila', at('over-the-pass', 0)), /페른이 왔/);
});

test('도란과 루안의 서브를 마친 뒤의 말이 뒤 이야기의 말을 가리지 않는다', () => {
  assert.doesNotMatch(heard('doran', finished(['new-forging', 'second-forging'])), /그게 뭔지를/);
  assert.match(heard('ruan', at('linea-outing', 1, ['returned-sword'])), /손목끈/);
  assert.match(heard('ruan', finished(['returned-sword'])), /무릎을 꿇었다/);
});

test('복구된 로웬의 병사들은 습격 뒤의 말을 되풀이하지 않는다', () => {
  for (const state of [at('return-square', 2), at('lit-night', 3), at('lit-night', 9), at('ruins-stele', 0), finished()]) {
    for (const guard of GUARDS) {
      const text = heard(guard.id, state);
      assert.ok(text, guard.id);
      assert.doesNotMatch(text, /다친 주민|그날 밤 남문/, guard.id);
    }
  }
});

test('8장을 마치면 페른이 수레 곁으로 돌아와 테온 대신 천도 직접 받는다', () => {
  const here = state => chapterTwoNpcs(state, 'village').some(n => n.id === 'fern');
  assert.equal(here(at('one-lantern', 6)), false);
  assert.equal(here(finished()), true);
  assert.match(heard('fern', finished(['fern-cover'])), /수레|자리/);
  const cover = QUESTS.find(q => q.id === 'fern-cover'), progress = { status: 'active', count: 0, step: 1 };
  assert.equal(currentObjective(cover, progress, at('one-lantern', 6)).npc, 'teon');
  assert.equal(currentObjective(cover, progress, finished()).npc, 'fern');
});

test('병사들 앞의 세 번째 베기는 광장에서 한 것만 센다', () => {
  const state = at('lit-night', 3);
  assert.equal(recordEvent(state, { type: 'finisher', map: 'south-field' }).updates.length, 0);
  assert.equal(recordEvent(state, { type: 'finisher', map: 'village' }).state['lit-night'].count, 1);
});

test('도란의 새 벼림으로 이어지는 실마리: 붙들어 주는 것이 아쉽다는 말이 6장에 있고, 석주의 심을 집으면 칼이 끌린다', () => {
  const said = (id, step) => QUESTS.find(q => q.id === id).steps[step].lines.map(l => l.text).join('\n');
  assert.match(said('return-square', 4), /속이 지쳤어/);
  assert.match(said('linea-outing', 2), /사이에서 붙들어 주는/);
  const core = CHAPTER_EIGHT_INSPECTIONS['story-kneeling-warden'].map(l => l.text).join('\n');
  assert.match(core, /칼집 속의 칼/);
  assert.doesNotMatch(core, /도란/);
});

test('돌아온 날: 이미 만난 사람을 아직 만나지 않은 것처럼 말하지 않는다', () => {
  assert.match(heard('rosetta', at('return-square', 3)), /기다릴 거야/);
  for (const step of [4, 5, 6, 7]) assert.doesNotMatch(heard('rosetta', at('return-square', step)), /기다릴 거야/, `로제타 ${step}`);
  assert.match(heard('ruan', at('return-square', 4)), /보고 싶어 할 거다/);
  for (const step of [5, 6, 7]) assert.doesNotMatch(heard('ruan', at('return-square', step)), /보고 싶어 할 거다/, `루안 ${step}`);
  // 유적 길은 이튿날에도 돌무더기 하나가 남아 있다.
  assert.doesNotMatch(heard('vernel', at('return-square', 3)), /드디어/);
  // 성읍 서문을 나서기 전(단계 0)의 세레나는 아직 리네아 곁에 있다.
  assert.doesNotMatch(heard('serena', at('return-square', 0)), /화덕/);
  for (const step of [1, 6]) assert.match(heard('serena', at('return-square', step)), /화덕/, `세레나 ${step}`);
});

test('조안: 막 깨어난 자리와 나루로 돌아간 뒤에 길 안내를 하지 않는다', () => {
  assert.doesNotMatch(heard('joan', at('mist-weaver', 2)), /안내할게/);
  const lantern = ['shrine-lantern'];
  assert.match(heard('joan', at('river-end-promise', 0, lantern)), /잔교를 따라가면/);
  for (const step of [2, 5, 8]) assert.match(heard('joan', at('river-end-promise', step, lantern)), /내가 저어 줄게/, `단계 ${step}`);
});

test('「리네아의 첫 잉크」: 편지를 읽은 뒤로는 새로 받지 않고, 늦게 전하면 다 써 가는 공책의 다음 권이 된다', () => {
  const carrying = (state, step) => ({ ...state, 'linea-ink': { status: 'active', count: 0, step } });
  assert.equal(canStartQuest('linea-ink', at('river-end-promise', 3)), true);
  assert.equal(canStartQuest('linea-ink', at('river-end-promise', 4)), false);
  assert.match(heard('linea', carrying(at('river-end-promise', 3), 1)), /매일 어떤지 적어 둘게/);
  assert.match(heard('merina', carrying(at('river-end-promise', 4), 0)), /벌써 다 써 간대/);
  // 재회의 대화가 먼저이고, 그다음에 전한다.
  const late = heard('linea', carrying(at('lantern-box', 2), 1));
  assert.match(late, /쓰던 게 몇 장 안 남았/);
  assert.doesNotMatch(late, /적어 둘게/);
  assert.match(late, /시온이 잉크를 구해 옴/);
});
