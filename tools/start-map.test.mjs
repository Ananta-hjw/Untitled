import assert from 'node:assert/strict';
import test from 'node:test';
import { titleResume } from '../src/scenes/game/startMap.ts';
import { WARD_AT_NIGHT } from '../src/story/chapterTen.ts';
import { HOSPICE_WARD } from '../src/world/hospiceRooms.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { FERRY_NIGHT_START, RIVERBANK_HERO } from '../src/story/chapterTwo.ts';
import { ISLAND_LANDING } from '../src/world/mistIsland.ts';

const raidStart = {
  'festival-eve': { status: 'done', count: 1, step: 0 },
  'village-raid': { status: 'active', count: 0, step: 0 },
};

test('붙잡는 이야기가 없으면 마지막으로 쉰 곳에서 시작한다', () => {
  assert.equal(titleResume({}, null, false), undefined);
  assert.equal(titleResume(raidStart, 'seen', false), undefined, '수확제를 이미 봤다');
  assert.equal(titleResume(raidStart, null, false), undefined, '로제타와 잔치를 시작하지 않은 예전 저장');
});

test('수확제 연출 대기 중이면 광장에서 이어 보고, 광장을 가 본 곳으로 적는다', () => {
  assert.deepEqual(titleResume(raidStart, 'pending', false), { map: 'village', visits: ['village'], eastBankCrossing: false });
  const fought = { ...raidStart, 'village-raid': { status: 'active', count: 1, step: 0 } };
  assert.equal(titleResume(fought, 'pending', false), undefined, '습격이 이미 시작됐다');
});

test('나루의 밤 도중이면 여관 앞의 밤 나루에서 시작한다', () => {
  for (const quests of [
    { 'night-bell': { status: 'active', count: 0, step: 1 } },
    { 'that-night': { status: 'active', count: 0, step: 4 } },
  ]) {
    const resume = titleResume(quests, null, false);
    assert.deepEqual(resume, { map: 'ferry-village', at: FERRY_NIGHT_START, visits: ['ferry-village'], eastBankCrossing: false });
    assert.notEqual(resume.at, FERRY_NIGHT_START, '자리는 복사해서 넘긴다');
  }
  assert.equal(titleResume({ 'night-bell': { status: 'active', count: 0, step: 0 } }, null, false), undefined, '아직 여관 주인과 말하기 전');
  assert.equal(titleResume({ 'that-night': { status: 'active', count: 0, step: 5 } }, null, false), undefined, '아침이 왔다');
});

test('안개섬 진행 도중이면 섬 모래톱에서 시작한다', () => {
  assert.deepEqual(titleResume({ 'mist-island': { status: 'active', count: 0, step: 2 } }, null, false),
    { map: 'mist-island', at: ISLAND_LANDING, visits: ['mist-island'], eastBankCrossing: false });
  assert.deepEqual(titleResume({ 'mist-weaver': { status: 'active', count: 0, step: 1 } }, null, false)?.map, 'mist-island');
  assert.deepEqual(titleResume({ 'rising-boat': { status: 'active', count: 0, step: 0 } }, null, false)?.map, 'mist-island');
  assert.equal(titleResume({ 'mist-island': { status: 'active', count: 0, step: 1 } }, null, false), undefined, '아직 나루에 있다');
});

test('다시 뜨는 배를 끝내고 동쪽 강변에 가 보지 않았으면 나루 물가에서 도강을 다시 본다', () => {
  const done = { 'rising-boat': { status: 'done', count: 1, step: 3 } };
  assert.deepEqual(titleResume(done, null, false), { map: 'ferry-village', at: RIVERBANK_HERO, visits: [], eastBankCrossing: true });
  assert.equal(titleResume(done, null, true), undefined, '이미 동쪽 강변에 내렸다');
});

test('리네아를 치료하는 밤 도중이면 치유원 병실에서 시작한다', () => {
  const ward = (step, status = 'active') => ({ 'rising-boat': { status: 'done', count: 1, step: 3 }, 'white-ward': { status, count: 0, step } });
  for (const step of [2, 3]) {
    const resume = titleResume(ward(step), null, true);
    assert.deepEqual(resume, { map: HOSPICE_WARD, at: WARD_AT_NIGHT, visits: [HOSPICE_WARD], eastBankCrossing: false }, `단계 ${step}`);
    assert.ok(walkable(MAPS[HOSPICE_WARD], resume.at.x, resume.at.y));
  }
  for (const step of [1, 4, 8]) assert.equal(titleResume(ward(step), null, true), undefined, `단계 ${step}`);
  assert.equal(titleResume(ward(9, 'done'), null, true), undefined, '2부가 끝난 뒤에는 쉰 곳에서');
});

test('여럿이 겹치면 뒤의 규칙이 맵을 정하고, 앞의 가 본 곳 기록은 남는다', () => {
  const quests = { 'night-bell': { status: 'active', count: 0, step: 1 }, 'mist-island': { status: 'active', count: 0, step: 2 } };
  const resume = titleResume(quests, null, false);
  assert.equal(resume.map, 'mist-island');
  assert.deepEqual(resume.visits, ['ferry-village', 'mist-island']);
});
