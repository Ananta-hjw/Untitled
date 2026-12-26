import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMPFIRE_TALKS, EMPTY_CAMPFIRE_SAVE, campfireTalk, markCampfireSeen, parseCampfireSave, serializeCampfireSave,
} from '../src/story/campfireTalks.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { QUESTS } from '../src/story/quests.ts';

const done = (...ids) => Object.fromEntries(ids.map(id => [id, { status: 'done', count: 0 }]));
const ctx = (point, quests, extra = {}) => ({ point, quests, deaths: 0, bramCrest: false, save: EMPTY_CAMPFIRE_SAVE, ...extra });
const pick = (...args) => campfireTalk(ctx(...args))?.id;
const allLines = script => [
  ...script.lines, ...(script.tail ?? []), ...(script.choice?.options.flatMap(o => o.lines) ?? []),
];

test('대화마다 아이디가 하나뿐이고, 쉼터는 실제 쉼터, 갈래는 둘이다', () => {
  const ids = CAMPFIRE_TALKS.map(t => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const talk of CAMPFIRE_TALKS) {
    assert.ok(talk.points.length > 0, talk.id);
    for (const point of talk.points) assert.ok(REST_POINTS[point], `${talk.id}: ${point}`);
  }
});

test('조건에 맞을 때만, 한 번만 나온다', () => {
  assert.equal(pick('shelter', {}), undefined);
  assert.equal(pick('shelter', done('pass-shelter')), 'dor-fire');
  const save = markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'dor-fire');
  assert.equal(pick('shelter', done('pass-shelter'), { save }), undefined);
  // 다른 쉼터의 대화는 나오지 않는다
  assert.equal(pick('inn', done('pass-shelter')), undefined);
});

test('동료의 대화가 쉼터 사람의 대화보다 먼저다', () => {
  const quests = done('mist-weaver');
  assert.equal(pick('ferry-inn', quests), 'innkeeper-finn');
  assert.equal(pick('ferry-inn', quests, { companion: 'joan' }), 'joan-why');
  // 나루 여관에서는 안개를 잣는 자 완료 전(밤의 종만 완료)에 핀의 안개 풀린 이야기를 하지 않는다
  assert.equal(pick('ferry-inn', done('night-bell')), undefined);
});

test('이어지는 대화는 앞의 대화를 본 뒤에 나온다', () => {
  const quests = done('mist-weaver', 'shrine-lantern');
  assert.equal(pick('ferry-inn', quests, { deaths: 5 }), 'innkeeper-finn');
  const sawFinn = markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'innkeeper-finn');
  assert.equal(pick('ferry-inn', quests, { deaths: 2, save: sawFinn }), undefined);
  assert.equal(pick('ferry-inn', quests, { deaths: 3, save: sawFinn }), 'innkeeper-sleep-talk');
  // 조안: 물음 → 사당의 등불
  const sawWhy = markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'joan-why', 'sia');
  assert.equal(pick('willow-inn', quests, { companion: 'joan', save: sawWhy }), 'joan-lamp');
  assert.equal(pick('willow-inn', done('mist-weaver'), { companion: 'joan', save: sawWhy }), undefined);
});

test('지난 선택에 따라 대사가 갈린다', () => {
  const lamp = CAMPFIRE_TALKS.find(t => t.id === 'joan-lamp');
  const lastLine = answer => lamp.script(ctx('willow-inn', {}, {
    save: markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'joan-why', answer) })).lines.at(-1).text;
  assert.match(lastLine('sia'), /동생/);
  assert.match(lastLine('linea'), /목소리/);

  const bram = CAMPFIRE_TALKS.find(t => t.id === 'bram-stance');
  const bramText = crest => bram.script(ctx('refugee-camp', {}, { bramCrest: crest })).lines.map(l => l.text).join(' ');
  assert.match(bramText(true), /표식/);
  assert.match(bramText(false), /돌아봐/);

  const razen = CAMPFIRE_TALKS.find(t => t.id === 'razen-ledger');
  const razenText = debt => razen.script(ctx('jaeneomi-tavern', {}, { renDebt: debt })).lines.map(l => l.text).join(' ');
  assert.match(razenText('paid'), /깎아/);
  assert.match(razenText('owed'), /장부/);
});

test('장마다의 대화가 그 때에 열린다', () => {
  assert.equal(pick('inn', done('village-raid')), 'rosetta-pie');
  assert.equal(pick('inn', done('village-raid', 'farewell')), undefined);
  assert.equal(pick('home', { farewell: { status: 'active', count: 0, step: 1 } }), undefined);
  assert.equal(pick('home', { farewell: { status: 'active', count: 0, step: 2 } }), 'serena-lantern-box');
  assert.equal(pick('pond-village', done('undying-garden')), 'kaya-awake');
  // 카야의 덫 진행 중 카야가 뒷숲에 나가 있는 단계(4~8)에는 연못골 모닥불에 카야 대화가 뜨지 않는다
  assert.equal(pick('pond-village', { ...done('undying-garden'), 'kaya-snares': { status: 'active', count: 0, step: 5 } }), undefined);
  assert.equal(pick('pond-village', done('undying-garden'), { save: markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'kaya-awake') }), 'odel-dream');
  assert.equal(pick('refugee-camp', done('refugee-column')), 'bram-stance');
  // 행렬이 역참으로 떠난 뒤에는 빈 야영지에 브람 대화가 뜨지 않고, 대신 재너미 주막에서 이어 볼 수 있다
  assert.equal(pick('refugee-camp', { ...done('refugee-column'), 'station-informant': { status: 'active', count: 0, step: 1 } }), undefined);
  assert.equal(pick('jaeneomi-tavern', { ...done('refugee-column'), 'station-informant': { status: 'active', count: 0, step: 7 } }), 'bram-stance');
  const sawBram = markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'bram-stance');
  assert.equal(pick('jaeneomi-tavern', { 'station-informant': { status: 'active', count: 0, step: 7 } }, { save: sawBram }), undefined);
  assert.equal(pick('jaeneomi-tavern', { 'station-informant': { status: 'active', count: 0, step: 8 } }, { save: sawBram }), 'razen-ledger');
  assert.equal(pick('white-spring-fork', done('frost-cart')), 'fork-alone');
  // 3장 버들목 여관 · 5장 하얀 샘 순례자 여관
  assert.equal(pick('willow-inn', done('white-flower-mark')), 'willow-inn-rain');
  assert.equal(pick('white-spring-inn', done('lily-gate')), 'white-spring-inn-lanterns');
  const sawLanterns = markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'white-spring-inn-lanterns');
  assert.equal(pick('white-spring-inn', done('lily-gate', 'white-spring-promise'), { save: sawLanterns }), 'white-spring-inn-homeward');
  assert.equal(pick('graben-barracks', done('carved-gate')), 'graben-barracks-lamp');

  // 조안 첫 대화는 나루 여관에서 '나루를 벗어나면'처럼 장소와 어긋난 말을 하지 않는다
  const joanWhy = CAMPFIRE_TALKS.find(t => t.id === 'joan-why');
  const ferryOpening = joanWhy.script(ctx('ferry-inn', done('night-bell'), { companion: 'joan' })).lines[0].text;
  assert.ok(!ferryOpening.includes('나루를 벗어나면'));
});

test('대사에는 아직 밝히지 않은 말이 없다', () => {
  const words = ['이오르하', '균열', '공허', '태초', '바르덴', '계승자', '자이레스'];
  const contexts = [
    ctx('inn', {}), ctx('inn', {}, { bramCrest: true, renDebt: 'paid' }),
    ctx('inn', {}, { save: markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'joan-why', 'sia') }),
  ];
  for (const talk of CAMPFIRE_TALKS) {
    for (const c of contexts) {
      for (const line of allLines(talk.script(c))) {
        assert.ok(line.text.length > 0, talk.id);
        for (const word of words) assert.ok(!line.text.includes(word), `${talk.id}: ${word}`);
      }
    }
  }
});

test('조건에 쓰는 퀘스트는 모두 실제 퀘스트다', () => {
  const ids = new Set(QUESTS.map(q => q.id));
  for (const id of ['village-raid', 'farewell', 'pass-shelter', 'night-bell', 'shrine-lantern', 'undying-garden',
    'refugee-column', 'station-informant', 'frost-cart']) assert.ok(ids.has(id), id);
});

test('저장: 되읽기, 잘못된 값은 버린다', () => {
  const save = markCampfireSeen(markCampfireSeen(EMPTY_CAMPFIRE_SAVE, 'dor-fire'), 'joan-why', 'linea');
  assert.deepEqual(parseCampfireSave(serializeCampfireSave(save)), save);
  assert.deepEqual(markCampfireSeen(save, 'dor-fire').seen, ['dor-fire', 'joan-why']);
  assert.deepEqual(parseCampfireSave('{"seen":["dor-fire","nope",3,"dor-fire"],"answers":{"nope":"x","joan-why":5}}'),
    { seen: ['dor-fire'], answers: {} });
  assert.deepEqual(parseCampfireSave('not json'), EMPTY_CAMPFIRE_SAVE);
  assert.deepEqual(parseCampfireSave(null), EMPTY_CAMPFIRE_SAVE);
});
