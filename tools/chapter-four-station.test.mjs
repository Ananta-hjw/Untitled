import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRAM_AT_STATION, CHAPTER_FOUR_INSPECTIONS, CHAPTER_FOUR_SPOT_LABELS, POST_MOLES, POST_SHELLS, STATION_FAMILIES, STATION_MORNING_AT,
  backroomOpen, bramDuelRestSpots, chapterFourDialogue, chapterFourKillCounts, chapterFourMainTwoDone, chapterFourNpcs, chapterFourSpawns,
  chapterFourSpots, columnAtStation, familySpot, messageBoxThere, postOpen, razenRevealed, stationCartAt, stationDoorBlock,
  stationOpen, stationRestOpen, stationStep,
} from '../src/story/chapterFour.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { talkStepScenes } from '../src/story/talkScenes.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { ITEMS } from '../src/items/inventory.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { APOTHECARY_BED_SPOT, APOTHECARY_ID, APOTHECARY_TREATMENT_SPOT, CART_ARRIVALS, CART_SPOTS, RAZEN_MAP_TABLE, STATION_ENTRY } from '../src/world/jaeneomiStation.ts';
import { MESSAGE_BOX, POST_BREACH, POST_COURT, POST_ENTRY } from '../src/world/messengerPost.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const mainOneDone = continueMainQuest(doneUpTo('refugee-column'));
const MAIN = QUESTS.find(q => q.id === 'station-informant');
const atStep = step => ({ ...mainOneDone, 'station-informant': { status: 'active', count: 0, step } });
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);

test('「행렬의 뒤」를 마치면 4장 메인 2 「역참의 정보상」이 이어지고, 작은 단락 넷과 일지가 맞다', () => {
  assert.equal(stationStep(mainOneDone), 0);
  assert.equal(MAIN.main, true);
  assert.equal(MAIN.giver, 'bram');
  assert.equal(MAIN.turnIn, 'bram');
  assert.equal(MAIN.steps.length, 15);
  assert.deepEqual(MAIN.sections.map(s => s.steps), [6, 2, 5, 2]);
  assert.equal(QUEST_JOURNAL['station-informant'].log.length, MAIN.steps.length + 1);
  assert.equal(QUEST_JOURNAL['station-informant'].sections.length, MAIN.sections.length);
  // 행렬이 떠나기 전에는 역참도 초소도 닫혀 있고, 야영지는 그대로다.
  assert.equal(stationOpen(mainOneDone), false);
  assert.equal(postOpen(mainOneDone), false);
  assert.ok(chapterFourNpcs(mainOneDone, 'refugee-camp').some(n => n.id === 'bram'));
});

test('「역참의 정보상」을 처음부터 끝까지 진행할 수 있다', () => {
  let state = mainOneDone;
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const kill = (map, n, monster) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, monster }).state; };
  const talk = npc => { const r = talkTo(npc, state); assert.ok(r, npc); state = r.state; return r; };

  const morning = talk('bram');
  const scenes = talkStepScenes(morning, state, 'refugee-camp');
  assert.deepEqual(scenes.map(s => s.kind), ['morning'], '행렬과 함께 고개를 넘어 역참의 아침으로');
  assert.equal(scenes[0].map, 'jaeneomi-station');
  assert.equal(columnAtStation(state), true);
  assert.deepEqual(chapterFourNpcs(state, 'refugee-camp'), [], '행렬이 떠난 야영지는 빈다');
  assert.deepEqual(chapterFourNpcs(state, 'jaeneomi-station').map(n => n.id).sort(), ['bram', 'gord', 'hanna', 'orsa', 'pio', 'toma']);
  talk('gord');
  for (const [i, id] of STATION_FAMILIES.entries()) {
    assert.deepEqual(stationCartAt(state, i), CART_ARRIVALS[i], `${id}네 수레는 아직 처음 자리`);
    talk(id);
    assert.deepEqual(stationCartAt(state, i), CART_SPOTS[i], `${id}네 수레는 고드가 내준 자리로`);
  }
  talk('gord');
  assert.equal(backroomOpen(state), false);
  assert.ok(stationDoorBlock(state, 'in-jaeneomi-backroom'), '주막 주인에게 묻기 전에는 뒷방이 잠겨 있다');
  talk('tavern-keeper');
  assert.equal(backroomOpen(state), true);
  assert.equal(stationDoorBlock(state, 'in-jaeneomi-backroom'), undefined);
  assert.deepEqual(chapterFourNpcs(state, 'in-jaeneomi-backroom').map(n => n.id), ['razen']);
  const reveal = talk('razen');
  assert.equal(razenRevealed(state), true);
  assert.equal(postOpen(state), true);
  assert.deepEqual(talkOffer('npc-razen', 'in-jaeneomi-backroom', state, reveal), { kind: 'ren-debt' }, '정체를 밝힌 직후 렌의 외상값을 묻는다');
  assert.deepEqual(chapterFourSpots(state, 'messenger-post').map(s => s.id), ['story-post-gate']);
  inspect('post-gate', 'messenger-post');
  assert.equal(chapterFourSpawns(state, 'messenger-post').length, POST_MOLES.length);
  assert.equal(chapterFourKillCounts(state, 'messenger-post', 'snow-mole', false), false, '언덕에 원래 사는 두더지는 세지 않는다');
  assert.equal(chapterFourKillCounts(state, 'messenger-post', 'snow-mole', true), true);
  kill('messenger-post', 3, 'snow-mole');
  assert.equal(chapterFourSpawns(state, 'messenger-post').length, POST_SHELLS.length);
  assert.equal(chapterFourKillCounts(state, 'messenger-post', 'rock-shell', false), false);
  kill('messenger-post', 2, 'rock-shell');
  assert.equal(messageBoxThere(state), true);
  inspect('message-box', 'messenger-post');
  const box = talk('razen');
  assert.equal(box.stepDone?.reward?.xp > 0 && box.stepDone?.reward?.gold > 0, true, '전언 상자를 건네면 중간 보상');
  assert.equal(messageBoxThere(state), false);
  assert.deepEqual(chapterFourSpots(state, 'in-jaeneomi-backroom').map(s => s.id), ['story-razen-maps']);
  inspect('razen-maps', 'in-jaeneomi-backroom');
  const end = talk('bram');
  assert.equal(end.completed?.id, 'station-informant');
  assert.equal(chapterFourMainTwoDone(end.state), true);
  assert.equal(end.next?.id, 'frost-cart', '4장 메인 3 「서리 수레」를 이어 받는다');
  assert.ok(chapterFourNpcs(end.state, 'in-jaeneomi-backroom').some(n => n.id === 'razen'), '라젠은 마친 뒤에도 뒷방에 있다');
});

test('보상에는 물약·최대 체력·승급 재료가 없고, 라젠의 쪽지는 팔지 않는 기념품이다', () => {
  for (const step of MAIN.steps) {
    if (!step.reward) continue;
    assert.deepEqual(Object.keys(step.reward).sort(), ['gold', 'xp']);
  }
  assert.equal(MAIN.rewardFlask, undefined);
  assert.deepEqual(MAIN.rewardItems, [{ id: 'razen-note', count: 1 }]);
  assert.equal(ITEMS['razen-note'].kind, 'keepsake');
  assert.equal(ITEMS['razen-note'].sellPrice, 0);
});

test('파쇄 일격 없이 들어간다: 초소 정문은 막혀 있고 동쪽 담의 틈으로 마당에 닿는다', () => {
  const post = MAPS['messenger-post'];
  assert.equal(walkable(post, 1700, POST_COURT.bottom), false, '정문 자리는 돌더미가 막는다');
  assert.equal(walkable(post, POST_BREACH.x, (POST_BREACH.top + POST_BREACH.bottom) / 2), true, '동쪽 틈은 지나갈 수 있다');
  assert.equal(walkable(post, MESSAGE_BOX.x, MESSAGE_BOX.y + 40), true);
  assert.equal(MAIN.steps.some(s => s.rewardSkill), false, '이 퀘스트는 기술을 가르치지 않는다');
  for (const line of CHAPTER_FOUR_INSPECTIONS['story-post-gate']) assert.doesNotMatch(line.text, /파쇄/);
});

test('사람·수레·살펴보는 자리·단계 몬스터는 걸을 수 있는 곳이고 출구 안이 아니다', () => {
  for (const step of [1, 5, 7, 12, 13, Infinity]) {
    const state = step === Infinity ? { ...mainOneDone, 'station-informant': { status: 'done', count: 1, step: 14 } } : atStep(step);
    for (const map of ['jaeneomi-station', 'in-jaeneomi-tavern', 'in-jaeneomi-backroom']) {
      for (const npc of chapterFourNpcs(state, map)) {
        const spot = talkSpot(npc);
        assert.ok(open(map)(spot.x, spot.y), `${map} 단계 ${step}: ${npc.id}`);
      }
    }
  }
  for (const [i] of STATION_FAMILIES.entries()) {
    for (const s of [atStep(1), atStep(14)]) {
      const p = familySpot(s, i);
      assert.ok(open('jaeneomi-station')(p.x, p.y), `수레 ${i} 곁`);
    }
  }
  for (const [step, map] of [[8, 'messenger-post'], [11, 'messenger-post'], [13, 'in-jaeneomi-backroom']]) {
    for (const spot of chapterFourSpots(atStep(step), map)) assert.ok(open(map)(spot.x, spot.y), spot.id);
  }
  for (const p of [...POST_MOLES, ...POST_SHELLS]) assert.ok(open('messenger-post')(p.x, p.y), `${p.x},${p.y}`);
  for (const p of [STATION_MORNING_AT, BRAM_AT_STATION, STATION_ENTRY]) assert.ok(open('jaeneomi-station')(p.x, p.y));
  assert.ok(open('messenger-post')(POST_ENTRY.x, POST_ENTRY.y));
  assert.ok(open('in-jaeneomi-backroom')(RAZEN_MAP_TABLE.x, RAZEN_MAP_TABLE.y));
  const rest = REST_POINTS['jaeneomi-tavern'];
  assert.ok(open(rest.map)(rest.at.x, rest.at.y));
  for (const id of ['story-post-gate', 'story-message-box', 'story-razen-maps']) {
    assert.ok(CHAPTER_FOUR_SPOT_LABELS[id], id);
    assert.ok(CHAPTER_FOUR_INSPECTIONS[id]?.length, id);
  }
  // 재대결의 제자리(역참의 브람)도 걸을 수 있다
  assert.ok(bramDuelRestSpots(true, BRAM_AT_STATION).every(s => open('jaeneomi-station')(s.at.x, s.at.y)));
});

test('부탁받는 사람의 대화 자리는 서로 떨어져 있어 누구와 말할지 헷갈리지 않는다', () => {
  for (const step of [1, 2, 3, 4, 5, 14]) {
    const people = chapterFourNpcs(atStep(step), 'jaeneomi-station').map(n => ({ id: n.id, ...talkSpot(n) }));
    const target = MAIN.steps[step].npc;
    const t = people.find(p => p.id === target);
    assert.ok(t, `단계 ${step}: ${target}`);
    for (const p of people) {
      if (p.id === target) continue;
      assert.ok(Math.hypot(p.x - t.x, p.y - t.y) > 200, `단계 ${step}: ${target}와 ${p.id}`);
    }
  }
});

test('쉼터와 외상값: 뒷방이 열리면 주막에서 쉬고, 야영지 한나는 행렬이 옮긴 뒤로 묻지 않는다', () => {
  assert.equal(stationRestOpen(atStep(6)), false);
  assert.equal(stationRestOpen(atStep(7)), true);
  assert.equal(talkOffer('npc-tavern-keeper', 'in-jaeneomi-tavern', atStep(6)), undefined);
  assert.deepEqual(talkOffer('npc-tavern-keeper', 'in-jaeneomi-tavern', atStep(8)), { kind: 'rest', point: 'jaeneomi-tavern' });
  assert.deepEqual(talkOffer('npc-hanna', 'refugee-camp', mainOneDone), { kind: 'rest', point: 'refugee-camp' });
  assert.equal(talkOffer('npc-hanna', 'jaeneomi-station', atStep(3)), undefined, '역참의 한나는 야영지 쉼터를 묻지 않는다');
  // 외상값: 평소 대화 뒤에는 남았을 때만, 치렀으면 묻지 않는다
  assert.deepEqual(talkOffer('npc-razen', 'in-jaeneomi-backroom', atStep(9), undefined, { renDebt: 'owed' }), { kind: 'ren-debt' });
  assert.deepEqual(talkOffer('npc-razen', 'in-jaeneomi-backroom', atStep(9), undefined, {}), { kind: 'ren-debt' }, '값이 없으면 외상으로 본다');
  assert.equal(talkOffer('npc-razen', 'in-jaeneomi-backroom', atStep(9), undefined, { renDebt: 'paid' }), undefined);
  assert.equal(talkOffer('npc-razen', 'in-jaeneomi-backroom', atStep(7), undefined, { renDebt: 'owed' }), undefined, '정체를 밝히기 전에는 묻지 않는다');
  // 재대결은 행렬이 옮긴 뒤 역참의 브람에게
  assert.deepEqual(talkOffer('npc-bram', 'jaeneomi-station', atStep(3), undefined, { bramRematch: true }), { kind: 'bram-rematch' });
});

test('주막 뒷방 문은 주막 주인의 말 전에 잠겨 있다', () => {
  assert.ok(doorLock(atStep(6), 'in-jaeneomi-tavern', 'in-jaeneomi-backroom')?.lines);
  assert.equal(doorLock(atStep(7), 'in-jaeneomi-tavern', 'in-jaeneomi-backroom'), undefined);
});

test('메인 2 사람의 평소 대사는 그 사람이 말한다', () => {
  const names = { gord: '고드', toma: '토마', 'tavern-keeper': '주막 주인', razen: '라젠' };
  for (const step of [1, 7, 9, 13, Infinity]) {
    const state = step === Infinity ? { ...mainOneDone, 'station-informant': { status: 'done', count: 1, step: 14 } } : atStep(step);
    for (const [id, name] of Object.entries(names)) {
      const lines = chapterFourDialogue(id, state);
      assert.ok(lines?.length, `${id} 단계 ${step}`);
      for (const line of lines) assert.equal(line.speaker, name);
    }
  }
});

test('역참 도착 직후(고드 허락·수레 배치 전)에는 자리 잡은 뒤 대사가 미리 나오지 않는다', () => {
  const step1 = atStep(1);
  assert.doesNotMatch(chapterFourDialogue('hanna', step1).map(l => l.text).join(' '), /자리 잡아 줘서/);
  assert.doesNotMatch(chapterFourDialogue('pio', step1).map(l => l.text).join(' '), /우물물/);
  assert.doesNotMatch(chapterFourDialogue('orsa', step1).map(l => l.text).join(' '), /헛간 처마/);
  assert.doesNotMatch(chapterFourDialogue('toma', step1).map(l => l.text).join(' '), /고드 씨가 자리를/);
  // 각 가족 수레가 옮긴 뒤에는 배치 완료 대사로 바뀐다.
  assert.match(chapterFourDialogue('hanna', atStep(3)).map(l => l.text).join(' '), /자리 잡아 줘서/);
  assert.match(chapterFourDialogue('pio', atStep(3)).map(l => l.text).join(' '), /우물물/);
  assert.match(chapterFourDialogue('toma', atStep(4)).map(l => l.text).join(' '), /마구간/);
  assert.match(chapterFourDialogue('orsa', atStep(5)).map(l => l.text).join(' '), /헛간 처마/);
});

test('4장의 치료소: 역참 약방에 들어가면 마그다가 있고, 침대 발치에서 치료받는다', () => {
  const station = MAPS['jaeneomi-station'];
  const door = station.interactables.find(i => i.enter?.to === APOTHECARY_ID);
  assert.ok(door, '역참 바깥의 약방 문');
  assert.ok(station.props.some(p => p.texture === 'jaeneomi-apothecary'), '전용 약방 외관');
  const room = MAPS[APOTHECARY_ID];
  assert.equal(walkable(room, door.enter.at.x, door.enter.at.y), true, '약방에 들어서는 자리');
  const out = room.interactables.find(i => i.enter?.to === 'jaeneomi-station');
  assert.ok(out && open('jaeneomi-station')(out.enter.at.x, out.enter.at.y), '약방에서 나가는 자리');
  assert.equal(walkable(room, APOTHECARY_BED_SPOT.x, APOTHECARY_BED_SPOT.y), true, '치료받기 자리');
  assert.ok(APOTHECARY_BED_SPOT.id.startsWith('heal-'));
  assert.equal(walkable(room, APOTHECARY_TREATMENT_SPOT.x, APOTHECARY_TREATMENT_SPOT.y), true, '마그다가 치료하는 자리');
  // 행렬이 역참에 닿은 뒤로는 늘, 「서리 수레」를 마친 뒤에도 마그다가 약방을 지킨다.
  assert.deepEqual(chapterFourNpcs(atStep(0), APOTHECARY_ID).map(n => n.id), []);
  for (const state of [atStep(1), atStep(10), continueMainQuest(doneUpTo('station-informant')), doneUpTo('frost-cart')]) {
    const npcs = chapterFourNpcs(state, APOTHECARY_ID);
    assert.deepEqual(npcs.map(n => n.id), ['magda']);
    const spot = talkSpot(npcs[0]);
    assert.equal(walkable(room, spot.x, spot.y), true, '마그다에게 말을 거는 자리');
    assert.ok(Math.hypot(spot.x - APOTHECARY_BED_SPOT.x, spot.y - APOTHECARY_BED_SPOT.y) > 220, '마그다와 침대 자리는 떨어져 있다');
    assert.equal(chapterFourDialogue('magda', state)?.[0].portrait, 'magda');
    assert.deepEqual(talkOffer('npc-magda', APOTHECARY_ID, state, undefined), { kind: 'heal', healer: 'magda' });
  }
});

test('재너미 역참 본관 정문과 마당 귀환점, 우편 접수실을 걸어서 오갈 수 있다', () => {
  const outside = MAPS['jaeneomi-station'];
  const entrance = outside.interactables.find(spot => spot.id === 'door-jaeneomi-station');
  assert.ok(entrance?.enter);
  assert.ok(open(outside.id)(entrance.x, entrance.y));
  const office = MAPS[entrance.enter.to];
  assert.equal(office.id, 'in-jaeneomi-station');
  assert.ok(open(office.id)(entrance.enter.at.x, entrance.enter.at.y));
  const exit = office.interactables.find(spot => spot.enter?.to === outside.id);
  assert.ok(exit?.enter);
  assert.ok(open(office.id)(exit.x, exit.y));
  assert.ok(open(outside.id)(exit.enter.at.x, exit.enter.at.y));
  for (const id of ['station-arrival-register', 'station-mail-sorting']) {
    const spot = office.interactables.find(spot => spot.id === id);
    assert.ok(spot?.inspect);
    assert.ok(open(office.id)(spot.x, spot.y));
  }
  assert.ok(office.props.filter(prop => prop.footprint).length >= 3);
  assert.ok(chapterFourNpcs(atStep(2), outside.id).some(npc => npc.id === 'gord'));
});
