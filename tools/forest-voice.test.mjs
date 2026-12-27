import assert from 'node:assert/strict';
import test from 'node:test';
import { chapterCanTalk, chapterDialogue, chapterNpcs, chapterSpots } from '../src/story/chapterOne.ts';
import { chapterThreeKillCounts, chapterThreeSpawns } from '../src/story/chapterThree.ts';
import {
  FIELD_TRACKERS, FOREST_INSPECTIONS, FOREST_SPOTS, HERO_BY_TEON, HOLLOW_OAK, OAK_HUNTERS, RICK, RICK_AT_GATE, RICK_BY_TEON, TEON_WAITING,
  forestVoiceStep, rickNpcs,
} from '../src/story/forestVoice.ts';
import { QUESTS, completedSteps, markerFor, parseQuests, questDef, recordEvent, serializeQuests, talkTo } from '../src/story/quests.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { talkStepScenes } from '../src/story/talkScenes.ts';
import { npcSkin } from '../src/world/npcs.ts';
import { guardsForMap } from '../src/world/guards.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';

/** 1장 메인을 id까지 마친 상태 */
function through(id) {
  const state = {};
  for (const q of QUESTS) {
    if (q.main) state[q.id] = { status: 'done', count: 1 };
    if (q.id === id) break;
  }
  return state;
}
const at = (step, count = 0) => ({ ...through('missing-sia'), 'forest-voice': { status: 'active', count, step } });
const people = (state, map) => chapterNpcs([...MAPS[map].npcs, ...guardsForMap(map)], state, map);

test('숲에서 들린 소리: 테온부터 세레나까지 아홉 단계가 이어지고 봉인된 서신을 받는다', () => {
  let state = parseQuests(serializeQuests(at(0)));
  const talk = (npc) => { const result = talkTo(npc, state); state = result.state; return result; };
  const event = (e) => { const result = recordEvent(state, e); state = result.state; return result; };

  assert.equal(markerFor('teon', state), 'target');
  assert.match(talk('teon').lines.map(l => l.text).join(), /데려올 수 있는 사람부터/);
  event({ type: 'inspect', map: 'south-field', spot: 'broken-spear' });
  for (const _ of FIELD_TRACKERS) event({ type: 'kill', map: 'south-field', monster: 'corrosion-tracker' });
  assert.equal(forestVoiceStep(state), 3);
  event({ type: 'inspect', map: 'west-forest', spot: 'drag-marks' });
  event({ type: 'inspect', map: 'west-forest', spot: 'forest-voice' });
  const before = completedSteps(questDef('forest-voice'), state['forest-voice']);
  for (const foe of OAK_HUNTERS) event({ type: 'kill', map: 'west-forest', monster: foe.key });
  assert.equal(completedSteps(questDef('forest-voice'), state['forest-voice']), before + 1);
  const found = talk('rick');
  assert.deepEqual(talkStepScenes(found, state, 'west-forest').map(s => [s.kind, s.map]), [['morning', 'village']]);
  talk('teon');
  const home = talk('serena');
  assert.equal(home.completed?.id, 'forest-voice');
  assert.equal(home.next?.id, 'sealed-letter');
  assert.match(home.lines.map(l => l.text).join(), /오래된 서신/);
});

test('퀘스트의 싸움 수는 불러내는 권속 수와 같고, 이미 쓰러뜨린 만큼은 다시 나오지 않는다', () => {
  const steps = questDef('forest-voice').steps;
  assert.equal(steps[2].need, FIELD_TRACKERS.length);
  assert.equal(steps[5].need, OAK_HUNTERS.length);
  assert.equal(chapterThreeSpawns(at(2), 'south-field').length, 3);
  assert.equal(chapterThreeSpawns(at(5), 'west-forest').length, 6);
  assert.equal(chapterThreeSpawns(at(5, 4), 'west-forest').length, 2);
  assert.equal(chapterThreeSpawns(at(5), 'south-field').length, 0);
  assert.equal(chapterThreeKillCounts(at(5), 'west-forest', 'wild-slime', false), false, '숲에 원래 사는 마물은 세지 않는다');
  assert.equal(chapterThreeKillCounts(at(5), 'west-forest', 'ashen-moth', true), true);
});

test('흔적과 권속과 사람은 모두 걸을 수 있는 자리에 있고, 원래 있던 사람과 겹치지 않는다', () => {
  const free = (map, p, what) => {
    assert.equal(walkable(MAPS[map], p.x, p.y), true, `${what}: 걸을 수 있다`);
    assert.equal(findExit(MAPS[map], p.x, p.y), undefined, `${what}: 출구가 아니다`);
  };
  free('south-field', FOREST_SPOTS['broken-spear'], '창');
  FIELD_TRACKERS.forEach((p, i) => free('south-field', p, `추적자 ${i}`));
  free('west-forest', FOREST_SPOTS['drag-marks'], '끌린 자국');
  free('west-forest', HOLLOW_OAK, '참나무');
  OAK_HUNTERS.forEach((p, i) => free('west-forest', p, `숲의 권속 ${i}`));
  for (const p of [TEON_WAITING, RICK_BY_TEON, HERO_BY_TEON, RICK_AT_GATE]) free('village', p, `${p.x},${p.y}`);
  for (const rick of rickNpcs(at(6), 'west-forest')) free('west-forest', rick, '릭');
  for (const step of [0, 7, 8]) {
    const crowd = people(at(step), 'village').filter(n => !n.inside);
    for (let i = 0; i < crowd.length; i++) for (let j = i + 1; j < crowd.length; j++) {
      const gap = Math.hypot(crowd[i].x - crowd[j].x, crowd[i].y - crowd[j].y);
      assert.ok(gap > 90, `단계 ${step}: ${crowd[i].id}·${crowd[j].id} ${Math.round(gap)}`);
    }
  }
});

test('릭은 구한 뒤로만 마을에 있고, 6장에도 남문 안쪽을 지킨다', () => {
  const where = state => Object.keys(MAPS).filter(map => chapterNpcs(MAPS[map].npcs, state, map).some(n => n.id === 'rick'));
  assert.deepEqual(where({}), []);
  assert.deepEqual(where(at(5)), []);
  assert.deepEqual(where(at(6)), ['west-forest']);
  assert.deepEqual(where(at(7)), ['village']);
  assert.deepEqual(where(through('first-sword')), ['village']);
  const home = through('return-square');
  assert.deepEqual(where(home), ['village']);
  assert.match(chapterDialogue('rick', home)[0].text, /돌아오셨군요/);
  assert.equal(chapterCanTalk('rick', home), true);
  assert.equal(npcSkin(RICK), 'rick');
  assert.equal(chapterDialogue('rick', home)[0].portrait, 'rick');
  assert.equal(rickNpcs(at(6), 'west-forest')[0].storyAction, 'oak-hide');
});

test('흔적은 그 단계에만 보이고, 권속을 부른 이나 간 방향은 말하지 않는다', () => {
  assert.deepEqual(chapterSpots(at(1), 'south-field').map(s => s.id), ['story-broken-spear']);
  assert.deepEqual(chapterSpots(at(4), 'west-forest').map(s => s.id), ['story-forest-voice']);
  assert.deepEqual(chapterSpots(at(6), 'west-forest'), []);
  for (const spot of Object.values(FOREST_SPOTS)) assert.match(storySpotLabel(spot.id).text, /^◆ /);
  const quest = questDef('forest-voice');
  const lines = [...quest.offer, ...quest.done, ...quest.steps.flatMap(s => s.lines ?? []), ...Object.values(FOREST_INSPECTIONS).flat()];
  for (const l of lines) assert.doesNotMatch(l.text, /동쪽|이오르하|균열|공허|태초|눈물|등불/, l.text);
});

test('이 퀘스트가 없던 때의 저장은 뒤 메인까지 갔으면 끝낸 것으로 친다', () => {
  const old = through('sealed-letter');
  delete old['forest-voice'];
  assert.equal(parseQuests(serializeQuests(old))['forest-voice'].status, 'done');
  const early = through('village-raid');
  assert.equal(parseQuests(serializeQuests(early))['forest-voice'], undefined);
});
