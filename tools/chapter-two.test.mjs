import assert from 'node:assert/strict';
import test from 'node:test';
import { FERRY_FOG_PATH, FERRY_INN_DOOR, FERRY_NIGHT_PHANTOMS, FERRY_RIVERBANK, FERRY_SLEEPWALK_PATH, ferryInnRestOpen, ferryNight, ferryNightSpawns, ferryNightStep } from '../src/story/chapterTwo.ts';
import { CHAPTER_TWO_INSPECTIONS, FERN, FERN_CART, FERN_CART_FOOTPRINT, chapterTwoDialogue, chapterTwoSpots, eastPassBlockedDialogue, eastPassOpen, ferryBackGateUnlocked, MISSING_BRONZE_QUEST, shelterRestOpen, chapterTwoNpcs, chapterTwoStarted, fernCartVisible, fernMothHunt, fernShopOpen } from '../src/story/chapterTwo.ts';
import { QUESTS, continueMainQuest, earnedStepFlaskCharges, parseQuests, questFlaskHealBonus, recordEvent, serializeQuests, talkTo } from '../src/story/quests.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { findInteractable } from '../src/world/interactables.ts';
import { REST_POINTS, canRest } from '../src/story/restPoints.ts';
import { chapterDialogue, chapterNpcs } from '../src/story/chapterOne.ts';
import { guardsForMap } from '../src/world/guards.ts';
import { insideObstacle } from '../src/world/obstacles.ts';
import { propObstacles } from '../src/world/villageLayout.ts';

// 1장의 메인 퀘스트를 모두 끝낸 저장
const chapterOneDone = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'first-sword') + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const afterSword = continueMainQuest(chapterOneDone);

/** 사람에게 말을 거는 자리 (카운터·침대 앞으로 옮긴 talkOffset을 더한다) */
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

test('도란의 검을 끝내면 2장이 시작되어 "남문의 수레"가 이어지고, 페른과 수레가 광장에만 나타난다', () => {
  assert.equal(chapterTwoStarted({}), false);
  assert.deepEqual(chapterTwoNpcs({ 'first-sword': { status: 'active', count: 0 } }, 'village'), []);
  assert.equal(chapterTwoStarted(afterSword), true);
  assert.deepEqual(afterSword['fern-cart'], { status: 'active', count: 0 });
  assert.deepEqual(chapterTwoNpcs(afterSword, 'village').map(n => n.id), ['fern']);
  assert.deepEqual(chapterTwoNpcs(afterSword, 'village-north'), []);
  assert.equal(fernCartVisible(afterSword, 'village'), true);
  assert.equal(fernCartVisible(afterSword, 'south-field'), false);
  // 예전 저장: 도란의 검을 이미 끝냈으면 불러올 때 "남문의 수레"를 받는다
  assert.equal(parseQuests(serializeQuests(chapterOneDone))['fern-cart']?.status, 'active');
});

test('남문의 수레: 페른과 이야기 → 남쪽 들판의 잿빛 나방 넷 → 페른에게 보고하면 끝나고 수레가 열린다', () => {
  let state = afterSword;
  assert.equal(fernMothHunt(state), false);
  const met = talkTo('fern', state);
  assert.ok(met.lines.every(l => l.speaker === '페른' || l.portrait === 'hero-neutral'));
  state = met.state;
  assert.equal(fernMothHunt(state), true, '이야기를 들은 뒤 나방 쫓기');
  // 슬라임이나 다른 맵의 나방은 세지 않는다
  state = recordEvent(state, { type: 'kill', map: 'south-field', monster: 'slime' }).state;
  state = recordEvent(state, { type: 'kill', map: 'west-forest', monster: 'ashen-moth' }).state;
  assert.equal(state['fern-cart'].count, 0);
  for (let i = 0; i < 4; i++) state = recordEvent(state, { type: 'kill', map: 'south-field', monster: 'ashen-moth' }).state;
  assert.equal(fernMothHunt(state), false);
  assert.equal(fernShopOpen(state), false);
  const done = talkTo('fern', state);
  assert.equal(done.completed?.id, 'fern-cart');
  assert.ok(done.lines.some(l => l.text.includes('나루가 멈췄대')), '나루 소식을 전한다');
  assert.equal(fernShopOpen(done.state), true);
});

test('페른과 수레는 광장의 걸을 수 있는 곳에 있고, 수레는 페른의 말 거는 자리와 남문 통로를 막지 않는다', () => {
  const map = MAPS.village;
  assert.ok(walkable(map, FERN.x, FERN.y), '페른의 자리');
  assert.ok(!insideObstacle(FERN_CART_FOOTPRINT, FERN.x, FERN.y), '수레가 페른을 덮지 않는다');
  assert.ok(walkable(map, FERN_CART_FOOTPRINT.x, FERN_CART_FOOTPRINT.y), '수레는 원래 걸을 수 있던 풀밭에 선다');
  assert.ok(FERN_CART.y < FERN.y, '페른은 수레 앞(아래)에 서서 수레보다 앞에 그려진다');
});

test('습격 뒤 광장에서 일하는 사람들의 길은 페른의 수레를 지나지 않는다', () => {
  const people = chapterNpcs([...MAPS.village.npcs, ...guardsForMap('village')], afterSword, 'village');
  for (const n of people) {
    assert.ok(!insideObstacle(FERN_CART_FOOTPRINT, n.x, n.y), n.id);
    const points = n.duty ?? [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      for (let k = 0; k <= 40; k++) {
        const x = a.x + (b.x - a.x) * k / 40, y = a.y + (b.y - a.y) * k / 40;
        assert.ok(!insideObstacle(FERN_CART_FOOTPRINT, x, y), `${n.id} ${i}`);
      }
    });
  }
});

test('떠날 채비: 남문의 수레 뒤 이어지고, 루안·세레나·리네아·에일라에게 인사하고 헤르만에게 여비를 받는다', () => {
  let state = { ...afterSword, 'fern-cart': { status: 'ready', count: 1, step: 2 } };
  const shop = talkTo('fern', state);
  assert.equal(shop.completed?.id, 'fern-cart');
  assert.equal(shop.next?.id, 'farewell', '남문의 수레를 끝내면 떠날 채비가 이어진다');
  state = shop.state;
  const order = ['ruan', 'serena', 'linea', 'eila', 'herman'];
  const skills = [];
  let completed;
  for (const npc of order) {
    // 순서를 건너뛰어 말을 걸면 단계가 넘어가지 않는다
    if (npc !== 'herman') assert.equal(talkTo('herman', state)?.stepDone, undefined);
    const r = talkTo(npc, state);
    assert.ok(r.stepDone, npc);
    if (r.stepDone.rewardSkill) skills.push(r.stepDone.rewardSkill);
    state = r.state;
    completed = r.completed ?? completed;
  }
  assert.deepEqual(skills, [], '회전 베기 삭제 이후 떠날 채비에서 따로 기술을 지급하지 않는다');
  assert.equal(completed?.id, 'farewell');
  assert.equal(completed.rewardGold, 100);
  assert.equal(state.farewell.status, 'done');
});

test('떠날 채비를 마치기 전에는 동쪽 고갯길 통로가 막히고 시온이 자연스럽게 되돌아선다', () => {
  assert.equal(eastPassOpen({}), false);
  assert.equal(eastPassOpen({ 'village-raid': { status: 'done', count: 1 } }), false);
  // 도란의 검을 받아도 페른의 소식을 듣고 마을 사람들과 인사하기 전에는 열리지 않는다
  assert.equal(eastPassOpen(afterSword), false);
  assert.match(eastPassBlockedDialogue(afterSword)[0].text, /남문/);
  const afterFern = { ...afterSword, 'fern-cart': { status: 'done', count: 1 }, farewell: { status: 'active', count: 0 } };
  assert.equal(eastPassOpen(afterFern), false);
  assert.match(eastPassBlockedDialogue(afterFern)[0].text, /인사/);
  assert.equal(eastPassOpen({ ...afterFern, farewell: { status: 'done', count: 1 } }), true);
  assert.equal(eastPassBlockedDialogue({})[0].portrait, 'hero-neutral');
  assert.match(eastPassBlockedDialogue({})[0].text, /고개 너머는 다음에/);
  assert.match(eastPassBlockedDialogue({ 'festival-eve': { status: 'done', count: 1 } })[0].text, /나 혼자 어딜 가/);
  assert.match(eastPassBlockedDialogue({ 'village-raid': { status: 'done', count: 1 } })[0].text, /시아/);
  assert.match(eastPassBlockedDialogue({ 'village-raid': { status: 'done', count: 1 }, 'first-sword': { status: 'active', count: 0 } })[0].text, /대장간/);
});

test('2장의 베르넬과 테온은 떠날 채비 이후 떠나는 시온에게 한마디씩 한다(그 전에는 1장 회복 대사)', () => {
  assert.equal(chapterTwoDialogue('teon', {}), undefined);
  // 도란의 검 직후와 떠날 채비 완료 전에는 1장 회복 대사가 정상 출력된다.
  assert.equal(chapterTwoDialogue('teon', afterSword), undefined);
  assert.match(chapterDialogue('teon', afterSword)[0].text, /순찰도 다시 시작/);
  const afterCart = { ...afterSword, 'fern-cart': { status: 'done', count: 1, step: 2 }, farewell: { status: 'active', count: 0, step: 0 } };
  assert.equal(chapterTwoDialogue('teon', afterCart), undefined);
  assert.equal(chapterTwoDialogue('vernel', afterCart), undefined);
  assert.equal(chapterTwoDialogue('doran', afterCart), undefined, '나머지는 1장 습격 뒤 대사를 그대로 쓴다');
  const afterFarewell = { ...afterCart, farewell: { status: 'done', count: 1, step: 4 } };
  assert.match(chapterTwoDialogue('teon', afterFarewell)[0].text, /여기 남을게/);
  assert.match(chapterTwoDialogue('vernel', afterFarewell)[0].text, /유적 길/);
  assert.match(chapterTwoDialogue('linea', afterFarewell)[0].text, /일지에 적어 둘게/);
  assert.match(chapterTwoDialogue('herman', afterFarewell)[0].text, /몸 조심하게나/);
});

test('동쪽 고갯길: 떠날 채비 뒤 이어지고, 고갯길의 서리 딱정벌레 셋을 쫓은 뒤 쉼터의 도르를 만나면 끝난다', () => {
  let state = { ...afterSword, 'fern-cart': { status: 'done', count: 1, step: 2 }, farewell: { status: 'ready', count: 1, step: 4 } };
  const bye = talkTo('herman', state);
  assert.equal(bye.completed?.id, 'farewell');
  assert.equal(bye.next?.id, 'mountain-pass');
  state = bye.state;
  // 다른 몬스터는 세지 않는다
  state = recordEvent(state, { type: 'kill', map: 'east-pass', monster: 'fog-crow' }).state;
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'kill', map: 'east-pass', monster: 'frost-beetle' }).state;
  assert.equal(state['mountain-pass'].step, 1);
  const met = talkTo('dor', state);
  assert.equal(met.completed?.id, 'mountain-pass');
  assert.ok(met.lines.some(l => l.text.includes('안개가 밤마다 짙어져')));
});

test('동쪽 고갯길에는 퀘스트에 필요한 서리 딱정벌레가 셋 있고, 도르가 맵에 서 있다', () => {
  const pass = MAPS['east-pass'];
  assert.equal(pass.enemies.filter(e => e.key === 'frost-beetle').length, 3);
  assert.ok(pass.npcs.some(n => n.id === 'dor'));
});

test('고개의 쉼터: 동쪽 고갯길 뒤 이어지고, 안개 까마귀 넷 → 도르와 하룻밤 → 고개 꼭대기 살펴보기 → 도르에게 인사하면 끝난다', () => {
  let state = { ...afterSword, 'fern-cart': { status: 'done', count: 1, step: 2 }, farewell: { status: 'done', count: 1, step: 4 },
    'mountain-pass': { status: 'active', count: 0, step: 1 } };
  const met = talkTo('dor', state);
  assert.equal(met.completed?.id, 'mountain-pass');
  assert.equal(met.next?.id, 'pass-shelter');
  assert.ok(met.lines.some(l => l.text.includes('안개 까마귀')), '도르가 까마귀 이야기를 꺼낸다');
  state = met.state;
  assert.equal(state['pass-shelter'].status, 'active');
  // 딱정벌레나 다른 맵의 까마귀는 세지 않는다
  state = recordEvent(state, { type: 'kill', map: 'east-pass', monster: 'frost-beetle' }).state;
  state = recordEvent(state, { type: 'kill', map: 'east-stream', monster: 'fog-crow' }).state;
  assert.equal(state['pass-shelter'].count, 0);
  for (let i = 0; i < 4; i++) state = recordEvent(state, { type: 'kill', map: 'east-pass', monster: 'fog-crow' }).state;
  assert.equal(state['pass-shelter'].step, 1);
  assert.deepEqual(chapterTwoSpots(state, 'east-pass'), [], '하룻밤을 묵기 전에는 꼭대기 자리가 없다');
  const night = talkTo('dor', state);
  assert.equal(night.stepDone?.night, true, '하룻밤을 보내는 단계');
  state = night.state;
  const [summit] = chapterTwoSpots(state, 'east-pass');
  assert.equal(summit?.id, 'story-pass-summit');
  assert.deepEqual(chapterTwoSpots(state, 'east-stream'), []);
  assert.ok(CHAPTER_TWO_INSPECTIONS[summit.id].some(l => l.text.includes('안개')));
  state = recordEvent(state, { type: 'inspect', spot: 'pass-summit', map: 'east-pass' }).state;
  assert.equal(state['pass-shelter'].step, 3);
  assert.equal(shelterRestOpen(state), false);
  const bye = talkTo('dor', state);
  assert.equal(bye.completed?.id, 'pass-shelter');
  assert.equal(shelterRestOpen(bye.state), true);
  // 저장했다 읽어도 같다
  assert.deepEqual(parseQuests(serializeQuests(bye.state))['pass-shelter'], bye.state['pass-shelter']);
});

test('고개 꼭대기 살펴보기 자리와 고개 쉼터에서 다시 시작하는 자리는 걸을 수 있고, 출구와 도르의 말 거는 자리와 겹치지 않는다', () => {
  const pass = MAPS['east-pass'];
  const state = { 'pass-shelter': { status: 'active', count: 0, step: 2 } };
  const [summit] = chapterTwoSpots(state, 'east-pass');
  const at = { x: summit.x, y: summit.y + 30 };
  assert.equal(walkable(pass, at.x, at.y), true);
  assert.equal(findExit(pass, at.x, at.y), undefined);
  assert.equal(findInteractable(at.x, at.y, [...pass.interactables, summit])?.id, summit.id);
  const shelter = REST_POINTS.shelter;
  assert.equal(walkable(pass, shelter.at.x, shelter.at.y), true);
  assert.equal(findExit(pass, shelter.at.x, shelter.at.y), undefined);
});

test('고개의 쉼터 뒤 "멈춘 나루": 에반 → 여관 → 마르타와 풀무 → 핀 → 갈대밭 늪의 마물과 연 → 핀 순서로 이어진다', () => {
  const shelterDone = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'pass-shelter') + 1)
    .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  // 도르에게 마지막 인사를 하면 나루로 가라는 말과 함께 이어진다
  const before = { ...shelterDone, 'pass-shelter': { status: 'active', count: 0, step: 3 } };
  const farewell = talkTo('dor', before);
  assert.equal(farewell.completed?.id, 'pass-shelter');
  assert.equal(farewell.next?.id, 'still-ferry');
  let state = farewell.state;
  assert.deepEqual(state['still-ferry'], { status: 'active', count: 0 });
  // 나루 사람들은 나루에만, 퀘스트를 받은 뒤에만 있다
  assert.deepEqual(chapterTwoNpcs(state, 'ferry-village').map(n => n.id), ['evan', 'morgan', 'ferry-fisher']);
  // 마르타는 대장간 안에 있다
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-marta-smithy').map(n => n.id), ['marta']);
  // 여관 주인과 핀은 여관 안에 있다
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-inn').map(n => n.id), ['fog-innkeeper', 'finn', 'innkeeper-wife']);
  assert.deepEqual(chapterTwoNpcs(before, 'ferry-village'), []);
  assert.deepEqual(chapterTwoNpcs(state, 'east-pass'), []);

  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  const inspect = (spot, map) => {
    assert.deepEqual(chapterTwoSpots(state, map).map(s => s.id), [`story-${spot}`]);
    state = recordEvent(state, { type: 'inspect', spot, map }).state;
  };
  // 아직 마르타에게 가도 퀘스트가 앞서 나가지 않는다
  assert.equal((talkTo('marta', state)?.state ?? state)['still-ferry'].step ?? 0, 0);
  talk('evan');
  assert.equal(state['still-ferry'].step, 1);
  talk('fog-innkeeper');
  talk('marta');
  assert.deepEqual(chapterTwoSpots(state, 'reed-swamp'), []);
  inspect('ferry-forge', 'in-ferry-marta-smithy');
  assert.ok(CHAPTER_TWO_INSPECTIONS['story-ferry-forge'].some(l => l.text.includes('종')));
  talk('marta');
  talk('finn');
  assert.equal(state['still-ferry'].step, 6);
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'kill', map: 'reed-swamp', monster: 'reed-stalker' }).state;
  assert.equal(state['still-ferry'].step, 7);
  inspect('reed-kite', 'reed-swamp');
  assert.ok(CHAPTER_TWO_INSPECTIONS['story-reed-kite'].some(l => l.text.includes('놋쇠 종')));
  const done = talk('finn');
  assert.equal(done.completed?.id, 'still-ferry');
  assert.equal(done.next?.id, 'night-bell');
  assert.equal(state['still-ferry'].status, 'done');
  assert.deepEqual(serializeQuests(state) && parseQuests(serializeQuests(state))['still-ferry'], state['still-ferry']);
});

test('물안개 나루 사람들은 걸을 수 있는 곳에 따로 서고, 살펴보기·쉬는 자리·늪 출구는 닿을 수 있다', () => {
  const ferry = MAPS['ferry-village'];
  const state = { 'pass-shelter': { status: 'done', count: 1 }, 'still-ferry': { status: 'active', count: 0 } };
  for (const map of ['ferry-village', 'in-ferry-inn', 'in-ferry-marta-smithy', 'in-ferry-fisherman-house', 'in-ferry-herbalist-shop', 'in-ferry-watermill']) {
    const people = chapterTwoNpcs(state, map);
    // 대화 자리(카운터 뒤 여관 주인은 카운터 앞)가 걸을 수 있는 곳이다
    const spot = n => ({ x: n.x, y: n.y + (n.talkOffset ?? 0) });
    for (const n of people) assert.equal(walkable(MAPS[map], spot(n).x, spot(n).y), true, n.id);
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
      const a = spot(people[i]), b = spot(people[j]);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 220, `${people[i].id}·${people[j].id}: 대화 자리가 겹치지 않는다`);
    }
  }
  for (const [map, spot] of [['in-ferry-marta-smithy', 'story-ferry-forge'], ['reed-swamp', 'story-reed-kite']]) {
    const s = { 'story-ferry-forge': { x: 340, y: 590 }, 'story-reed-kite': { x: 1780, y: 1250 } }[spot];
    assert.equal(walkable(MAPS[map], s.x, s.y), true, spot);
    assert.equal(findExit(MAPS[map], s.x, s.y), undefined, spot);
  }
  const inn = REST_POINTS['ferry-inn'];
  assert.equal(inn.map, 'in-ferry-inn');
  assert.equal(walkable(MAPS[inn.map], inn.at.x, inn.at.y), true);
  // 갈대밭 늪은 나루 남서쪽 길에서 오가고, 동쪽 고갯길에는 늪 출구가 없다
  assert.ok(ferry.exits.some(e => e.to === 'reed-swamp'));
  assert.ok(MAPS['reed-swamp'].exits.every(e => e.to === 'ferry-village'));
  assert.ok(MAPS['east-pass'].exits.every(e => e.to !== 'reed-swamp'));
});

test('멈춘 나루 뒤 "밤의 종소리": 여관 주인에게 방 얻기(여관의 밤) → 안개 환영 셋 → 물가에서 깨우기 → 핀 달래기', () => {
  const ferryDone = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'still-ferry') + 1)
    .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  let state = continueMainQuest(ferryDone);
  assert.deepEqual(state['night-bell'], { status: 'active', count: 0 });
  // 낮: 여관 주인과 핀은 여관 안. 여관에서 자는 첫 밤이 종소리의 밤이라 아직 따로 쉬어 가지는 못한다
  assert.equal(ferryNight(state), false);
  assert.equal(ferryInnRestOpen(state), false);
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-inn').map(n => n.id), ['fog-innkeeper', 'finn', 'innkeeper-wife']);
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };

  // 방을 얻으면 여관의 밤 연출을 본다
  assert.equal(talk('fog-innkeeper').stepDone?.cutscene, 'night-bell');
  assert.equal(ferryNightStep(state), 1);
  assert.equal(canRest(state), false);
  assert.equal(ferryInnRestOpen(state), false);
  // 밤: 여관은 비고, 잠든 여관 주인은 여관 문 앞, 핀은 문 앞에서 아버지를 가리킨다. 다른 나루 사람들은 자고 있다
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-inn'), []);
  const night = chapterTwoNpcs(state, 'ferry-village');
  assert.deepEqual(night.map(n => n.id), ['fog-innkeeper', 'finn']);
  assert.deepEqual({ x: night[0].x, y: night[0].y }, FERRY_INN_DOOR);
  assert.equal(night[1].storyAction, 'warn-father');
  assert.equal(ferryNightSpawns(state, 'ferry-village').length, 3);
  assert.deepEqual(ferryNightSpawns(state, 'reed-swamp'), []);
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'kill', map: 'ferry-village', monster: 'mist-phantom' }).state;
  assert.equal(ferryNightStep(state), 2);
  assert.deepEqual(ferryNightSpawns(state, 'ferry-village'), []);
  const bank = chapterTwoNpcs(state, 'ferry-village').find(n => n.id === 'fog-innkeeper');
  assert.deepEqual({ x: bank.x, y: bank.y }, FERRY_RIVERBANK);
  // 물가에서 깨우면 깨어나는 연출, 핀이 아버지를 끌어안는다(한 그림)
  assert.equal(talk('fog-innkeeper').stepDone?.cutscene, 'river-wake');
  assert.equal(ferryNightStep(state), 3);
  const hug = chapterTwoNpcs(state, 'ferry-village');
  assert.deepEqual(hug.map(n => n.id), ['finn']);
  assert.equal(hug[0].storyAction, 'hug-father');
  const done = talk('finn');
  assert.equal(done.completed?.id, 'night-bell');
  assert.ok(done.lines.some(l => l.text.includes('어머니')));
  assert.equal(ferryNight(state), false);
  assert.equal(ferryInnRestOpen(state), true, '종소리의 밤을 지낸 뒤로는 여관에서 쉬어 갈 수 있다');
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-inn').map(n => n.id), ['fog-innkeeper', 'finn', 'innkeeper-wife']);
  assert.deepEqual(parseQuests(serializeQuests(state))['night-bell'], state['night-bell']);
});

test('종소리의 밤: 잠든 걸음 길·물가·안개 환영 자리는 걸을 수 있고, 길은 벽과 소품을 지나지 않는다', () => {
  const ferry = MAPS['ferry-village'];
  const obstacles = [...ferry.obstacles, ...propObstacles(ferry.props)];
  const clear = (x, y) => walkable(ferry, x, y) && !obstacles.some(o => insideObstacle(o, x, y)) && !findExit(ferry, x, y);
  const path = [FERRY_INN_DOOR, ...FERRY_SLEEPWALK_PATH];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    for (let t = 0; t <= 1; t += 0.02) {
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      assert.ok(clear(x, y), `잠든 걸음 ${i}: (${Math.round(x)}, ${Math.round(y)})`);
    }
  }
  for (const p of FERRY_NIGHT_PHANTOMS) assert.ok(clear(p.x, p.y), JSON.stringify(p));
  // 핀이 서는 자리와 안개 길: 핀은 문 앞 걸을 수 있는 곳, 안개 길은 강둑 끝에서 물(걸을 수 없는 곳) 위로 뻗는다
  assert.ok(clear(FERRY_INN_DOOR.x - 150, FERRY_INN_DOOR.y + 20));
  assert.equal(walkable(ferry, FERRY_FOG_PATH.x + FERRY_FOG_PATH.length * 0.5, FERRY_FOG_PATH.y), false);
});

test('2장 서브 퀘스트 1·2: 리네아의 첫 잉크와 행상인의 짐은 메리나를 거쳐 끝나고, 수레가 고쳐진다', async () => {
  const { fernCartState } = await import('../src/story/chapterTwo.ts');
  const { markerFor } = await import('../src/story/quests.ts');
  // 남문의 수레를 끝내고 떠날 채비가 시작된 저장
  let state = talkTo('fern', { ...afterSword, 'fern-cart': { status: 'ready', count: 4, step: 2 } }).state;
  state = { ...state, 'fern-cart': { status: 'done', count: 1, step: 2 } };
  assert.equal(fernCartState(state), 'damaged');
  // 페른과 리네아가 초록 느낌표로 새 의뢰를 준다
  assert.equal(markerFor('fern', state), 'sub-new');
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  assert.equal(talk('fern').accepted?.id, 'fern-cover');
  // 떠날 채비의 리네아 차례에는 메인 대화가 먼저다
  state = { ...state, farewell: { status: 'active', count: 0, step: 2 } };
  assert.equal(talk('linea').progressed?.id, 'farewell');
  assert.equal(talk('linea').accepted?.id, 'linea-ink');
  // 메리나에게 두 번 말을 걸어 잉크와 천을 받는다
  const first = talk('merina'), second = talk('merina');
  assert.deepEqual([first.progressed?.id, second.progressed?.id].sort(), ['fern-cover', 'linea-ink']);
  const ink = talk('linea');
  assert.equal(ink.completed?.id, 'linea-ink');
  assert.ok(ink.completed.rewardItems.some(i => i.id === 'linea-letter-paper'));
  const cover = talk('fern');
  assert.equal(cover.completed?.id, 'fern-cover');
  assert.equal(fernCartState(state), 'repaired');
});

test('2장 서브 퀘스트 3 쉼터의 약초: 고개의 쉼터 뒤 도르에게 받고, 고갯길 약초 다섯 포기를 차례로 캐서 도르에게 가져간다', async () => {
  const { PASS_HERBS } = await import('../src/story/chapterTwo.ts');
  const shelterDone = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'pass-shelter') + 1)
    .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  let state = continueMainQuest(shelterDone);
  const accepted = talkTo('dor', state);
  assert.equal(accepted.accepted?.id, 'dor-herbs');
  state = accepted.state;
  const pass = MAPS['east-pass'];
  const obstacles = [...pass.obstacles, ...propObstacles(pass.props)];
  for (let i = 1; i <= 5; i++) {
    // 지금 캘 한 포기만 보인다
    assert.deepEqual(chapterTwoSpots(state, 'east-pass').map(s => s.id), [`story-pass-herb-${i}`]);
    assert.ok(CHAPTER_TWO_INSPECTIONS[`story-pass-herb-${i}`]?.length);
    state = recordEvent(state, { type: 'inspect', spot: `pass-herb-${i}`, map: 'east-pass' }).state;
  }
  for (const p of PASS_HERBS) {
    assert.equal(walkable(pass, p.x, p.y), true, JSON.stringify(p));
    assert.ok(!obstacles.some(o => insideObstacle(o, p.x, p.y)), JSON.stringify(p));
    assert.equal(findExit(pass, p.x, p.y), undefined);
  }
  assert.equal(state['dor-herbs'].status, 'ready');
  const done = talkTo('dor', state);
  assert.equal(done.completed?.id, 'dor-herbs');
  assert.equal(done.completed.rewardItems, undefined);
  assert.deepEqual(done.completed.rewardFlask, { heal: 25 });
  assert.equal(questFlaskHealBonus(state), 0, '완료 보고 전에는 강화되지 않는다');
  assert.equal(questFlaskHealBonus(parseQuests(serializeQuests(done.state))), 25, '저장한 완료 기록만으로 한 번 적용된다');
});

test('밤의 종소리 뒤 "사라진 다섯": 여관 주인 → 어부의 딸 → 약초 가게 할머니 → 방앗간 젊은이 → 에반 → 마르타 순서로 증언을 듣는다', () => {
  const bellDone = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'night-bell') + 1)
    .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  let state = continueMainQuest(bellDone);
  assert.deepEqual(state['missing-five'], { status: 'active', count: 0 });
  // 증인들은 각자 집 안에 있다
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-fisherman-house').map(n => n.id), ['fisher-daughter']);
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-herbalist-shop').map(n => n.id), ['herbalist-elder']);
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-watermill').map(n => n.id), ['mill-apprentice']);
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  // 차례가 아닌 사람에게 먼저 가도 앞서 나가지 않는다
  assert.equal(talkTo('marta', state)?.state['missing-five']?.step ?? 0, 0);
  const order = ['fog-innkeeper', 'fisher-daughter', 'herbalist-elder', 'mill-apprentice', 'evan'];
  for (const [i, npc] of order.entries()) {
    const r = talk(npc);
    assert.equal(r.progressed?.id, 'missing-five', npc);
    assert.equal(state['missing-five'].step, i + 1);
    assert.ok(r.lines.some(l => l.portrait === npc), npc);
  }
  const done = talk('marta');
  assert.equal(done.completed?.id, 'missing-five');
  assert.ok(done.lines.some(l => l.text.includes('흉내')));
  assert.equal(state['missing-five'].status, 'done');
  assert.deepEqual(state['two-bells'], { status: 'active', count: 0 }, '사라진 다섯 뒤 두 개의 종소리가 이어진다');
});

test('퀘스트 8 두 개의 종소리: 핀의 제보 → 해 질 녘 창고 뒤의 사내 → 청동 부스러기 → 핀(노란 귀마개) → 에반', async () => {
  const { BELL_RINGER_SPOT, ferryDusk, twoBellsStep } = await import('../src/story/chapterTwo.ts');
  const mains = QUESTS.filter(q => q.main);
  let state = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'missing-five') + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  state = continueMainQuest(state);
  assert.equal(twoBellsStep(state), 0);
  assert.equal(ferryDusk(state), false);
  const ids = () => chapterTwoNpcs(state, 'ferry-village').map(n => n.id);
  assert.ok(!ids().includes('bell-ringer'), '핀에게 듣기 전에는 사내가 없다');
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };

  const finn = talk('finn');
  assert.ok(finn.lines.some(l => l.text.includes('두 번')) && finn.lines.some(l => l.text.includes('안개 위로')));
  assert.equal(twoBellsStep(state), 1);
  assert.equal(ferryDusk(state), true, '해 질 무렵이 된다');
  assert.equal(ferryInnRestOpen(state), false, '해 질 녘 사내를 잡기 전에 여관에서 자며 밤을 넘기지 않는다');
  const ringer = chapterTwoNpcs(state, 'ferry-village').find(n => n.id === 'bell-ringer');
  assert.equal(ringer?.storyAction, 'ring');
  assert.deepEqual({ x: ringer.x, y: ringer.y }, BELL_RINGER_SPOT);
  const ferry = MAPS['ferry-village'];
  const blocked = (x, y) => [...ferry.obstacles, ...propObstacles(ferry.props)].some(o => insideObstacle(o, x, y));
  assert.ok(walkable(ferry, ringer.x, ringer.y + 40) && !blocked(ringer.x, ringer.y + 40), '사내에게 말을 거는 자리는 걸을 수 있다');

  const caught = talk('bell-ringer');
  assert.equal(caught.stepDone?.npc, 'bell-ringer');
  assert.ok(caught.lines.some(l => l.portrait === 'morgan'), '모르간이 앞장서 사내를 데려간다');
  assert.ok(!ids().includes('bell-ringer'), '붙잡힌 뒤에는 사내가 갈대밭에 없다');
  assert.match(chapterTwoDialogue('morgan', state)[0].text, /맡았습니다/);
  const [shard] = chapterTwoSpots(state, 'ferry-village');
  assert.equal(shard?.id, 'story-bronze-shard');
  assert.ok(walkable(ferry, shard.x, shard.y) && !blocked(shard.x, shard.y));
  assert.ok(CHAPTER_TWO_INSPECTIONS['story-bronze-shard'].some(l => l.text.includes('청동')));
  state = recordEvent(state, { type: 'inspect', map: 'ferry-village', spot: 'bronze-shard' }).state;
  assert.equal(twoBellsStep(state), 3);

  assert.ok(talk('finn').lines.some(l => l.text.includes('노란')), '핀이 귀의 노란 것을 말한다');
  const done = talk('evan');
  assert.equal(done.completed?.id, 'two-bells');
  assert.equal(state['two-bells'].status, 'done');
  assert.equal(ferryDusk(state), false);
  assert.match(chapterTwoDialogue('finn', state)[0].text, /강 쪽 종소리/);
});

test('2장 서브 퀘스트 4·5: 새는 지붕과 엉킨 그물은 갈대밭 늪에서 세 곳을 차례로 살피고 의뢰인에게 돌아가며, 자리는 걸을 수 있다', async () => {
  const { REED_BUNDLES, TANGLED_NETS, STORY_SPOT_ART } = await import('../src/story/chapterTwo.ts');
  const ferryDone = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'still-ferry') + 1)
    .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  let state = continueMainQuest(ferryDone);
  const swamp = MAPS['reed-swamp'];
  const obstacles = [...(swamp.obstacles ?? []), ...propObstacles(swamp.props)];
  for (const [giver, quest, prefix, points, reward] of [
    ['innkeeper-wife', 'leaky-roof', 'reed-bundle', REED_BUNDLES, 50],
    ['ferry-fisher', 'tangled-nets', 'tangled-net', TANGLED_NETS, 70],
  ]) {
    const offer = talkTo(giver, state);
    assert.equal(offer.accepted?.id, quest);
    state = offer.state;
    for (let i = 1; i <= 3; i++) {
      const spots = chapterTwoSpots(state, 'reed-swamp').map(s => s.id);
      assert.ok(spots.includes(`story-${prefix}-${i}`), `${quest} ${i}: ${spots}`);
      assert.ok(STORY_SPOT_ART[`story-${prefix}-${i}`], '소품 그림');
      assert.ok(CHAPTER_TWO_INSPECTIONS[`story-${prefix}-${i}`]?.length);
      state = recordEvent(state, { type: 'inspect', spot: `${prefix}-${i}`, map: 'reed-swamp' }).state;
    }
    for (const p of points) {
      assert.equal(walkable(swamp, p.x, p.y), true, JSON.stringify(p));
      assert.ok(!obstacles.some(o => insideObstacle(o, p.x, p.y)), JSON.stringify(p));
      assert.equal(findExit(swamp, p.x, p.y), undefined);
    }
    const done = talkTo(giver, state);
    assert.equal(done.completed?.id, quest);
    assert.equal(done.completed.rewardGold, reward, '음식 대신 골드');
    state = done.state;
  }
  // 늪의 살펴보기 자리끼리(핀의 연 포함) 겹치지 않는다
  const all = [...REED_BUNDLES, ...TANGLED_NETS, { x: 1780, y: 1250 }];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    assert.ok(Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y) > 220, `${JSON.stringify(all[i])} ${JSON.stringify(all[j])}`);
  }
});

test('퀘스트 9 그날 밤에도: 두 개의 종소리 뒤 밤 → 마르타 → 토비의 발자국 → 안개 환영 셋 → 강가의 발자국 → 에반(날이 밝음) → 아침의 마르타', async () => {
  const { MARTA_NIGHT, TOBY_TRAIL, TOBY_TRAIL_PHANTOMS, thatNightStep } = await import('../src/story/chapterTwo.ts');
  const mains = QUESTS.filter(q => q.main);
  let state = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'two-bells') + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  state = continueMainQuest(state);
  assert.deepEqual(state['that-night'], { status: 'active', count: 0 });
  assert.equal(thatNightStep(state), 0);
  assert.equal(ferryNight(state), true, '그날 밤이다');
  assert.equal(canRest(state), false);
  assert.equal(ferryInnRestOpen(state), false);
  assert.deepEqual(chapterTwoNpcs(state, 'ferry-village').map(n => n.id), ['marta', 'evan']);
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-marta-smithy'), [], '밤에는 실내가 비어 있다');
  const ferry = MAPS['ferry-village'];
  const obstacles = [...ferry.obstacles, ...propObstacles(ferry.props)];
  const clear = (p, name) => assert.ok(walkable(ferry, p.x, p.y) && !obstacles.some(o => insideObstacle(o, p.x, p.y)) && !findExit(ferry, p.x, p.y), name);
  clear(MARTA_NIGHT, '마르타의 밤 자리'); clear({ x: MARTA_NIGHT.x, y: MARTA_NIGHT.y + 40 }, '마르타에게 말 거는 자리');
  TOBY_TRAIL.forEach((p, i) => clear(p, `발자국 ${i + 1}`));
  TOBY_TRAIL_PHANTOMS.forEach((p, i) => clear(p, `안개 환영 ${i + 1}`));
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };

  assert.ok(talk('marta').lines.some(l => l.text.includes('토비')));
  assert.deepEqual(chapterTwoSpots(state, 'ferry-village').map(s => s.id), ['story-toby-trail-1']);
  assert.deepEqual(ferryNightSpawns(state, 'ferry-village'), [], '발자국을 보기 전에는 환영이 없다');
  state = recordEvent(state, { type: 'inspect', map: 'ferry-village', spot: 'toby-trail-1' }).state;
  assert.equal(ferryNightSpawns(state, 'ferry-village').length, 3);
  state = recordEvent(state, { type: 'kill', map: 'ferry-village', monster: 'mist-phantom' }).state;
  assert.equal(ferryNightSpawns(state, 'ferry-village').length, 2, '쓰러뜨린 수만큼 줄어든다');
  for (let i = 0; i < 2; i++) state = recordEvent(state, { type: 'kill', map: 'ferry-village', monster: 'mist-phantom' }).state;
  assert.deepEqual(chapterTwoSpots(state, 'ferry-village').map(s => s.id), ['story-toby-trail-2']);
  state = recordEvent(state, { type: 'inspect', map: 'ferry-village', spot: 'toby-trail-2' }).state;
  const evan = talk('evan');
  assert.equal(evan.stepDone?.morning, true, '에반과 이야기하면 날이 밝는다');
  assert.ok(evan.lines.some(l => l.text.includes('사당의 종소리')));
  assert.equal(ferryNight(state), false);
  assert.equal(ferryInnRestOpen(state), true);
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-marta-smithy').map(n => n.id), ['marta'], '아침에는 마르타가 대장간 안에 있다');
  assert.match(chapterTwoDialogue('finn', state)[0].text, /토비/, '아침의 핀은 토비 일을 안다');
  assert.match(chapterTwoDialogue('morgan', state)[0].text, /토비/);
  const done = talk('marta');
  assert.equal(done.completed?.id, 'that-night');
  assert.ok(done.lines.some(l => l.text.includes('종은 사당에 없어')));
  assert.ok(done.lines.some(l => l.text.includes('청동이 잠들면 안개가 깬다')));
});

test('퀘스트 8: 붙잡히는 대화의 자세는 모두 있는 그림이고, 끌려가는 길은 창고 벽을 지나지 않는다', async () => {
  const { BELL_RINGER_CAUGHT_POSES, BELL_RINGER_LEAVE_PATH, BELL_RINGER_SPOT } = await import('../src/story/chapterTwo.ts');
  const frames = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../src/assets/characters/bell-ringer/caught-frames.json', import.meta.url), 'utf8')).frames.map(f => f.name);
  for (const pose of BELL_RINGER_CAUGHT_POSES) assert.ok(pose === 'ring' || frames.includes(pose), pose);
  assert.equal(BELL_RINGER_CAUGHT_POSES.at(-1), 'caught-silent');
  const ferry = MAPS['ferry-village'];
  const path = [BELL_RINGER_SPOT, ...BELL_RINGER_LEAVE_PATH];
  for (let i = 1; i < path.length; i++) {
    for (let t = 0; t <= 1; t += 0.02) {
      const x = path[i - 1].x + (path[i].x - path[i - 1].x) * t, y = path[i - 1].y + (path[i].y - path[i - 1].y) * t;
      assert.ok(walkable(ferry, x, y) && !ferry.obstacles.some(o => insideObstacle(o, x, y)), `${i}: ${Math.round(x)},${Math.round(y)}`);
    }
  }
});

test('퀘스트 10 마르타의 노래: 그날 밤에도 뒤 마르타 → 여울 발자국 → 바위의 실 → 주물터 버섯 넷 → 노래 벽 → 마르타(밀랍)', async () => {
  const { foundryOpen } = await import('../src/story/chapterTwo.ts');
  const { FORD_TRACKS, SIA_THREAD_ROCK, SONG_WALL, FOUNDRY_ENTRY, FERRY_FROM_FOUNDRY } = await import('../src/world/abandonedFoundry.ts');
  const mains = QUESTS.filter(q => q.main);
  let state = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'that-night') + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  assert.equal(foundryOpen(state), false, '퀘스트 10 전에는 주물터 길이 닫혀 있다');
  state = continueMainQuest(state);
  assert.deepEqual(state['marta-song'], { status: 'active', count: 0 });
  assert.equal(foundryOpen(state), true);
  assert.equal(ferryNight(state), false, '낮이다');
  assert.deepEqual(chapterTwoNpcs(state, 'in-ferry-marta-smithy').map(n => n.id), ['marta']);

  // 나루 북쪽 끝 흙길 ↔ 주물터 남쪽 가운데 길
  const ferry = MAPS['ferry-village'], foundry = MAPS['abandoned-foundry'];
  assert.equal(findExit(ferry, 2975, 120)?.to, 'abandoned-foundry');
  assert.equal(findExit(foundry, FOUNDRY_ENTRY.x, 2250)?.to, 'ferry-village');
  assert.ok(walkable(ferry, FERRY_FROM_FOUNDRY.x, FERRY_FROM_FOUNDRY.y) && !findExit(ferry, FERRY_FROM_FOUNDRY.x, FERRY_FROM_FOUNDRY.y));
  const obstacles = [...foundry.obstacles, ...propObstacles(foundry.props)];
  const clear = (p, name) => assert.ok(walkable(foundry, p.x, p.y) && !obstacles.some(o => insideObstacle(o, p.x, p.y)) && !findExit(foundry, p.x, p.y), name);
  clear(FOUNDRY_ENTRY, '도착 자리');
  // 개울은 여울로만 건넌다: 여울 가운데를 따라 위로 걸어 올라갈 수 있고, 여울 양옆 물속은 막혀 있다.
  for (let y = FOUNDRY_ENTRY.y; y > 1300; y -= 20) clear({ x: 1690, y }, `여울 ${y}`);
  assert.ok(obstacles.some(o => insideObstacle(o, 600, 1850)), '서쪽 물속');
  assert.ok(obstacles.some(o => insideObstacle(o, 2760, 1630)), '동쪽 물속');

  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  assert.ok(talk('marta').lines.some(l => l.text.includes('주물터')));
  const spots = () => chapterTwoSpots(state, 'abandoned-foundry').map(s => s.id);
  assert.deepEqual(spots(), ['story-ford-tracks']);
  for (const spot of chapterTwoSpots(state, 'abandoned-foundry')) clear(spot, spot.id);
  assert.ok(Math.hypot(chapterTwoSpots(state, 'abandoned-foundry')[0].x - FORD_TRACKS.x, chapterTwoSpots(state, 'abandoned-foundry')[0].y - FORD_TRACKS.y) < 120);
  state = recordEvent(state, { type: 'inspect', map: 'abandoned-foundry', spot: 'ford-tracks' }).state;
  assert.deepEqual(spots(), ['story-sia-thread']);
  const thread = chapterTwoSpots(state, 'abandoned-foundry')[0];
  clear(thread, thread.id);
  assert.ok(Math.hypot(thread.x - SIA_THREAD_ROCK.x, thread.y - SIA_THREAD_ROCK.y) < 100);
  state = recordEvent(state, { type: 'inspect', map: 'abandoned-foundry', spot: 'sia-thread' }).state;
  assert.deepEqual(spots(), [], '버섯을 물리치는 동안 살펴볼 곳은 없다');
  state = recordEvent(state, { type: 'kill', map: 'ferry-village', monster: 'foundry-waterdrop-mushroom' }).state;
  assert.equal(state['marta-song'].count, 0, '다른 맵의 처치는 세지 않는다');
  for (let i = 0; i < 4; i++) state = recordEvent(state, { type: 'kill', map: 'abandoned-foundry', monster: 'foundry-waterdrop-mushroom' }).state;
  assert.deepEqual(spots(), ['story-song-wall']);
  const wall = chapterTwoSpots(state, 'abandoned-foundry')[0];
  clear(wall, wall.id);
  assert.ok(Math.hypot(wall.x - SONG_WALL.x, wall.y - SONG_WALL.y) < 120);
  assert.ok(CHAPTER_TWO_INSPECTIONS['story-song-wall'].some(l => l.text.includes('혀를 단 청동')));
  assert.ok(CHAPTER_TWO_INSPECTIONS['story-sia-thread'].some(l => l.text.includes('시아의 머리끈')));
  state = recordEvent(state, { type: 'inspect', map: 'abandoned-foundry', spot: 'song-wall' }).state;
  const done = talk('marta');
  assert.equal(done.completed?.id, 'marta-song');
  assert.ok(done.lines.some(l => l.text.includes('밀랍')));
  assert.ok(done.lines.some(l => l.text.includes('모르간의 창고')));
});

test('모르간 창고 뒷문 지름길은 퀘스트 11 사라진 청동이 끝나야 열 수 있다', () => {
  assert.equal(ferryBackGateUnlocked({}), false);
  assert.equal(ferryBackGateUnlocked({ 'marta-song': { status: 'done', count: 0 } }), false);
  assert.equal(ferryBackGateUnlocked({ [MISSING_BRONZE_QUEST]: { status: 'active', count: 0 } }), false);
  assert.equal(ferryBackGateUnlocked({ [MISSING_BRONZE_QUEST]: { status: 'done', count: 0 } }), true);
});

test('퀘스트 11 사라진 청동: 마르타 → (숨어들기) 장부 → 종 → 창고의 모르간 → 강가의 에반 → 마르타, 그 뒤 뒷문과 서브 7이 열린다', async () => {
  const { WAREHOUSE, WAREHOUSE_LEDGER, WAREHOUSE_BELL, WAREHOUSE_MORGAN, RIVERBANK_MORGAN, RIVERBANK_HERO, RINGER_HOME, BELL_RINGER_MOTHER,
    warehouseDoorBlock, warehouseStealth, missingBronzeStep } = await import('../src/story/chapterTwo.ts');
  const { mapObstacles } = await import('../src/world/maps.ts');
  const mains = QUESTS.filter(q => q.main);
  let state = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'marta-song') + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  state = continueMainQuest(state);
  assert.deepEqual(state['missing-bronze'], { status: 'active', count: 0 });
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  const room = MAPS[WAREHOUSE];
  const clear = (map, p, name) => assert.ok(walkable(map, p.x, p.y, mapObstacles(map)) && !findExit(map, p.x, p.y), name);
  for (const p of [WAREHOUSE_LEDGER, WAREHOUSE_BELL, WAREHOUSE_MORGAN]) clear(room, p, JSON.stringify(p));
  clear(MAPS['ferry-village'], RIVERBANK_MORGAN, '강가의 모르간');
  clear(MAPS['ferry-village'], RIVERBANK_HERO, '강가로 옮겨 간 시온');

  assert.equal(warehouseStealth(state, WAREHOUSE), false, '마르타와 이야기하기 전에는 창고가 비어 있다');
  assert.ok(warehouseDoorBlock({}, WAREHOUSE), '퀘스트 11 전에는 창고 문 앞이 막혀 있다');
  assert.ok(warehouseDoorBlock(state, WAREHOUSE), '마르타와 이야기하기 전(단계 0)에는 창고에 들어갈 수 없다');
  assert.equal(warehouseDoorBlock(state, 'in-ferry-inn'), undefined, '다른 건물 문은 막지 않는다');
  assert.ok(talk('marta').lines.some(l => l.text.includes('일꾼')));
  assert.equal(warehouseDoorBlock(state, WAREHOUSE), undefined, '마르타와 이야기한 뒤(단계 1)부터 창고에 들어갈 수 있다');
  assert.equal(warehouseStealth(state, WAREHOUSE), true);
  assert.equal(warehouseStealth(state, 'ferry-village'), false);
  assert.deepEqual(chapterTwoSpots(state, WAREHOUSE).map(s => s.id), ['story-warehouse-ledger']);
  state = recordEvent(state, { type: 'inspect', map: WAREHOUSE, spot: 'warehouse-ledger' }).state;
  assert.deepEqual(chapterTwoSpots(state, WAREHOUSE).map(s => s.id), ['story-warehouse-bell']);
  state = recordEvent(state, { type: 'inspect', map: WAREHOUSE, spot: 'warehouse-bell' }).state;
  assert.equal(missingBronzeStep(state), 3);
  assert.equal(warehouseStealth(state, WAREHOUSE), false, '모르간이 들어오면 일꾼은 물러난다');
  assert.deepEqual(chapterTwoNpcs(state, WAREHOUSE).map(n => n.id), ['morgan']);
  assert.ok(!chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'morgan'), '우물가의 모르간은 창고에 있다');
  const confession = talk('morgan');
  assert.equal(confession.stepDone?.moveTo, 'riverbank');
  assert.ok(confession.lines.some(l => l.text.includes('뒷문')));
  const ferryMorgan = chapterTwoNpcs(state, 'ferry-village').find(n => n.id === 'morgan');
  assert.deepEqual({ x: ferryMorgan.x, y: ferryMorgan.y }, RIVERBANK_MORGAN);
  assert.ok(talk('evan').lines.some(l => l.text.includes('말뚝')));
  assert.equal(ferryBackGateUnlocked(state), false);
  const done = talk('marta');
  assert.equal(done.completed?.id, 'missing-bronze');
  assert.equal(done.next?.id, 'bell-tongue');
  assert.equal(warehouseDoorBlock(state, WAREHOUSE), undefined, '퀘스트 11 완료 뒤에도 창고에 들어갈 수 있다');
  assert.equal(ferryBackGateUnlocked(state), true);
  assert.equal(chapterTwoNpcs(state, 'ferry-village').find(n => n.id === 'morgan').storyAction, 'boat-work', '강가에서 배를 손본다');
  // 서브 7: 사내의 어머니는 나루의 작은 집 침대에 누워 있고, 말은 침대 앞에서 건다.
  const home = chapterTwoNpcs(state, RINGER_HOME);
  assert.deepEqual(home.map(n => n.id), ['bell-ringer-mother']);
  assert.equal(BELL_RINGER_MOTHER.storyAction, 'bed-rest');
  clear(MAPS[RINGER_HOME], talkSpot(BELL_RINGER_MOTHER), '어머니에게 말 거는 자리');
});

test('서브 7 약값: 약초 가게에서 60골드로 약을 사서 어머니께 전하면 사내가 돌아온다', async () => {
  const { RINGER_HOME } = await import('../src/story/chapterTwo.ts');
  const { mapObstacles } = await import('../src/world/maps.ts');
  let state = { 'missing-bronze': { status: 'done', count: 1, step: 5 }, 'still-ferry': { status: 'done', count: 1 }, 'first-sword': { status: 'done', count: 1 }, 'fern-cart': { status: 'done', count: 1 } };
  const offer = talkTo('bell-ringer-mother', state);
  assert.equal(offer.accepted?.id, 'medicine-debt');
  state = offer.state;
  const buy = talkTo('herbalist-elder', state);
  assert.equal(buy.stepDone?.cost, 60, '약값을 내야 단계가 넘어간다');
  state = buy.state;
  const done = talkTo('bell-ringer-mother', state);
  assert.equal(done.completed?.id, 'medicine-debt');
  state = done.state;
  const people = chapterTwoNpcs(state, RINGER_HOME);
  assert.deepEqual(people.map(n => n.id), ['bell-ringer-mother', 'bell-ringer']);
  const spots = people.map(talkSpot);
  for (const [i, p] of spots.entries()) assert.ok(walkable(MAPS[RINGER_HOME], p.x, p.y, mapObstacles(MAPS[RINGER_HOME])), people[i].id);
  assert.ok(Math.hypot(spots[0].x - spots[1].x, spots[0].y - spots[1].y) > 220, '대화 자리가 겹치지 않는다');
  assert.equal(people[1].storyAction, 'head-bowed', '돌아온 아들은 고개를 숙인다');
});

test('퀘스트 12 종의 혀: 마르타 → 강가의 모르간 → 늪 입구의 모르간 → 진흙 속 추 → 추를 메고 달아나기 → 마르타(둔한 종소리) → 마르타', async () => {
  const { SWAMP_MORGAN, BELL_CLAPPER, swampEscapeActive, swampHushed, bellTongueStep } = await import('../src/story/chapterTwo.ts');
  const { DULL_BELL } = await import('../src/story/nightBell.ts');
  const { mapObstacles } = await import('../src/world/maps.ts');
  const mains = QUESTS.filter(q => q.main);
  let state = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'missing-bronze') + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  state = continueMainQuest(state);
  assert.deepEqual(state['bell-tongue'], { status: 'active', count: 0 });
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  const swamp = MAPS['reed-swamp'];
  for (const p of [SWAMP_MORGAN, BELL_CLAPPER]) {
    assert.ok(walkable(swamp, p.x, p.y, mapObstacles(swamp)) && !findExit(swamp, p.x, p.y), JSON.stringify(p));
  }
  const smithy = MAPS['in-ferry-marta-smithy'];
  for (const [name, p] of Object.entries(DULL_BELL)) {
    if (name === 'marta' || name === 'bell') continue;
    assert.ok(walkable(smithy, p.x, p.y, mapObstacles(smithy)), `대장간 ${name}`);
  }
  talk('marta');
  assert.ok(talk('morgan').lines.some(l => l.text.includes('늪')));
  assert.ok(!chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'morgan'), '늪 입구로 앞장섰다');
  assert.deepEqual(chapterTwoNpcs(state, 'reed-swamp').map(n => n.id), ['morgan']);
  assert.equal(swampHushed(state, 'reed-swamp'), true, '모르간을 만날 때부터 다른 마물이 숨었다');
  assert.equal(swampHushed(state, 'ferry-village'), false);
  talk('morgan');
  assert.deepEqual(chapterTwoSpots(state, 'reed-swamp').map(s => s.id), ['story-bell-clapper']);
  assert.equal(swampEscapeActive(state, 'reed-swamp'), false);
  state = recordEvent(state, { type: 'inspect', map: 'reed-swamp', spot: 'bell-clapper' }).state;
  assert.equal(swampEscapeActive(state, 'reed-swamp'), true);
  assert.deepEqual(chapterTwoSpots(state, 'reed-swamp'), [], '달아나는 단계에는 살펴볼 자리가 없다');
  assert.deepEqual(chapterTwoNpcs(state, 'reed-swamp').map(n => n.id), ['morgan'], '모르간이 입구에서 기다린다');
  state = recordEvent(state, { type: 'inspect', map: 'reed-swamp', spot: 'swamp-escape' }).state;
  assert.equal(bellTongueStep(state), 5);
  assert.equal(talk('marta').stepDone?.cutscene, 'dull-bell');
  assert.ok(chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'morgan'), '모르간은 강가로 돌아왔다');
  const done = talk('marta');
  assert.equal(done.completed?.id, 'bell-tongue');
  const reward = QUESTS.find(q => q.id === 'bell-tongue');
  assert.ok(reward.rewardGold > 0 && reward.rewardXp > 0 && !reward.rewardItems?.some(i => i.id === 'iron-shard'), '골드·경험치, 승급 재료는 없다');
});

test('퀘스트 13~15 안개섬: 건너가 길을 찾고, 버티기 뒤 조안을 데리고 돌아와 함께 떠난다', async () => {
  const { FERRY_ISLAND_BOAT, holdoutActive, islandBoatBlock, islandOpen, islandRestart, cocoonsReleased, cocoonsOnIsland,
    mistIslandStep, risingBoatStep } = await import('../src/story/chapterTwo.ts');
  const { ISLAND_LANDING, HOLDOUT_ARENA, HOLDOUT_START, BELL_CARRY_PATH, COCOONS, EVAN_PULL, MORGAN_GANTRY, EVAN_AT_JOAN } = await import('../src/world/mistIsland.ts');
  const { insideArena } = await import('../src/combat/bossArena.ts');
  const { mapObstacles } = await import('../src/world/maps.ts');
  const mains = QUESTS.filter(q => q.main);
  let state = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'bell-tongue') + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  state = continueMainQuest(state);
  assert.deepEqual(state['mist-island'], { status: 'active', count: 0 });
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  const island = MAPS['mist-island'];
  const free = p => walkable(island, p.x, p.y, mapObstacles(island));
  // 버티기의 자리는 모두 걸을 수 있고 결계 안에 있다. 모래톱(다시 일어나는 곳)은 결계 밖이다.
  for (const p of [HOLDOUT_START, EVAN_PULL, MORGAN_GANTRY, EVAN_AT_JOAN, ...BELL_CARRY_PATH]) {
    assert.ok(free(p) && insideArena(HOLDOUT_ARENA, p.x, p.y), JSON.stringify(p));
  }
  assert.ok(free(ISLAND_LANDING) && !insideArena(HOLDOUT_ARENA, ISLAND_LANDING.x, ISLAND_LANDING.y));
  assert.equal(COCOONS.length, 6);

  talk('marta');
  assert.equal(islandOpen(state), false, '건너기 전에는 나루의 배가 섬으로 가지 않는다');
  assert.equal(talk('morgan').stepDone?.cutscene, 'island-crossing');
  assert.equal(islandOpen(state), true);
  assert.equal(walkable(MAPS['ferry-village'], FERRY_ISLAND_BOAT.x, FERRY_ISLAND_BOAT.y), true);
  assert.deepEqual(islandRestart(state), ISLAND_LANDING, '섬의 일을 하는 동안 쓰러지면 모래톱에서 일어난다');
  assert.ok(islandBoatBlock(state, 'mist-island', 'ferry-village'), '섬의 일을 마치기 전에는 돌아가지 않는다');
  assert.ok(!chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'evan' || n.id === 'morgan'), '두 사람은 섬에 있다');
  assert.deepEqual(chapterTwoNpcs(state, 'mist-island').map(n => n.id), ['evan', 'morgan']);
  assert.deepEqual(chapterTwoSpots(state, 'mist-island').map(s => s.id), ['story-island-fork']);
  state = recordEvent(state, { type: 'inspect', map: 'mist-island', spot: 'island-fork' }).state;
  state = recordEvent(state, { type: 'inspect', map: 'mist-island', spot: 'sia-illusion' }).state;
  state = recordEvent(state, { type: 'inspect', map: 'mist-island', spot: 'island-cocoons' }).state;
  assert.equal(mistIslandStep(state), 5);
  assert.equal(chapterTwoNpcs(state, 'mist-island').find(n => n.id === 'evan').storyAction, 'cocoon-kneel');
  assert.equal(talk('evan').completed?.id, 'mist-island');

  talk('morgan');
  assert.equal(holdoutActive(state, 'mist-island'), true);
  assert.equal(holdoutActive(state, 'ferry-village'), false);
  assert.equal(cocoonsReleased(state), false);
  state = recordEvent(state, { type: 'kill', map: 'mist-island', monster: 'mist-weaver' }).state;
  assert.equal(holdoutActive(state, 'mist-island'), true, '버티기(encounter)로만 센다');
  state = recordEvent(state, { type: 'kill', map: 'mist-island', monster: 'mist-weaver', encounter: 'mist-holdout' }).state;
  assert.equal(cocoonsReleased(state), true);
  assert.equal(chapterTwoNpcs(state, 'mist-island').find(n => n.id === 'joan').storyAction, 'awaken');
  assert.equal(talk('evan').completed?.id, 'mist-weaver');

  assert.equal(talk('morgan').stepDone?.cutscene, 'return-crossing');
  assert.equal(islandRestart(state), undefined);
  assert.equal(cocoonsOnIsland(state), false, '깨어난 사람들은 배로 떠났다');
  assert.equal(chapterTwoNpcs(state, 'ferry-village').find(n => n.id === 'joan').storyAction, 'supported-stand');
  assert.equal(earnedStepFlaskCharges(state), 0, '귀환 대화를 마치기 전에는 최대 횟수가 늘지 않는다');
  const reunion = talk('joan');
  assert.ok(reunion.stepDone?.wake, '며칠 뒤');
  assert.equal(reunion.stepDone.rewardFlaskCharges, 1);
  assert.equal(earnedStepFlaskCharges(parseQuests(serializeQuests(state))), 1);
  assert.equal(risingBoatStep(state), 2);
  assert.ok(talk('morgan').stepDone?.wake, '이튿날 아침');
  assert.match(chapterTwoDialogue('morgan', state)?.[0].text, /곡식.*망루.*여섯 집.*수리/);
  const done = talk('joan');
  assert.equal(done.completed?.id, 'rising-boat');
  assert.equal(earnedStepFlaskCharges(state), 1, '2장 마지막 대화에서 다시 늘지 않는다');
  assert.ok(!chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'joan'), '조안은 동료로 따라온다');
});

test('서브 8 강가의 낚시꾼: 안개를 잣는 자 뒤 낚시 노인 → 아래 선착장 둘레 물 마물 셋 → 노인(옛이야기, 골드)', async () => {
  const { RIVER_ANGLER_POINTS, riverAnglerHunt, riverAnglerPreload, riverAnglerSpawns } = await import('../src/story/chapterTwo.ts');
  const mains = QUESTS.filter(q => q.main);
  const upTo = (id) => Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === id) + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  // 안개를 잣는 자 전에는 받지 않는다
  assert.notEqual(talkTo('fishing-elder', upTo('mist-island'))?.accepted?.id, 'river-angler');
  let state = upTo('mist-weaver');
  assert.ok(chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'fishing-elder'), '노인은 나루 강가에 있다');
  assert.deepEqual(riverAnglerPreload(state, 'ferry-village').map(p => p.key), ['river-fish-hunter']);
  assert.equal(riverAnglerSpawns(state, 'ferry-village').length, 0, '받기 전에는 물 마물이 없다');
  const offer = talkTo('fishing-elder', state);
  assert.equal(offer.accepted?.id, 'river-angler');
  state = offer.state;
  assert.ok(riverAnglerHunt(state));
  assert.equal(riverAnglerSpawns(state, 'ferry-village').length, 3);
  assert.equal(riverAnglerSpawns(state, 'reed-swamp').length, 0);
  // 다른 맵이나 다른 몬스터는 세지 않는다
  state = recordEvent(state, { type: 'kill', map: 'reed-swamp', monster: 'river-fish-hunter' }).state;
  assert.equal(state['river-angler'].count, 0);
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'kill', map: 'ferry-village', monster: 'river-fish-hunter' }).state;
  assert.equal(riverAnglerHunt(state), false);
  assert.equal(riverAnglerSpawns(state, 'ferry-village').length, 0);
  const done = talkTo('fishing-elder', state);
  assert.equal(done.completed?.id, 'river-angler');
  assert.equal(done.completed.rewardGold, 80, '음식 대신 골드');
  assert.ok(done.lines.some(l => /종/.test(l.text)), '옛이야기');
  state = done.state;
  assert.equal(riverAnglerPreload(state, 'ferry-village').length, 0);
  assert.match(chapterTwoDialogue('fishing-elder', state)[0].text, /종소리/);
  // 물 마물은 걸을 수 없는 물속, 선착장 가장자리에서 칼이 닿는 거리, 섬으로 가는 배와 노인에게서 떨어져 있다
  const ferry = MAPS['ferry-village'];
  for (const p of RIVER_ANGLER_POINTS) {
    assert.equal(walkable(ferry, p.x, p.y), false, JSON.stringify(p));
    let near = Infinity;
    for (let dx = -120; dx <= 120; dx += 5) for (let dy = -120; dy <= 120; dy += 5) {
      if (walkable(ferry, p.x + dx, p.y + dy)) near = Math.min(near, Math.hypot(dx, dy));
    }
    assert.ok(near <= 80, `물가에서 ${near}px: ${JSON.stringify(p)}`);
    assert.ok(Math.hypot(p.x - 3160, p.y - 2720) > 300, '섬 배와 떨어진다');
  }
});

test('서브 9 다시 나는 연: 안개를 잣는 자 뒤 여관의 핀 → 윗선착장에서 연 띄우기 → 핀(행운 부적)', async () => {
  const { FINN_KITE_SPOT, kiteFinnOutside, kiteFlightReady } = await import('../src/story/chapterTwo.ts');
  const { GEAR } = await import('../src/items/equipment.ts');
  const mains = QUESTS.filter(q => q.main);
  const upTo = (id) => Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === id) + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  assert.notEqual(talkTo('finn', upTo('mist-island'))?.accepted?.id, 'kite-again');
  let state = upTo('mist-weaver');
  assert.ok(chapterTwoNpcs(state, 'in-ferry-inn').some(n => n.id === 'finn'), '받기 전 핀은 여관에 있다');
  const offer = talkTo('finn', state);
  assert.equal(offer.accepted?.id, 'kite-again');
  state = offer.state;
  assert.ok(kiteFinnOutside(state) && kiteFlightReady(state));
  assert.ok(!chapterTwoNpcs(state, 'in-ferry-inn').some(n => n.id === 'finn'), '받은 뒤 핀은 여관에 없다');
  const outside = chapterTwoNpcs(state, 'ferry-village').find(n => n.id === 'finn');
  assert.deepEqual({ x: outside.x, y: outside.y }, FINN_KITE_SPOT);
  assert.equal(outside.storyAction, 'kite-ready');
  const ferry = MAPS['ferry-village'];
  assert.equal(walkable(ferry, FINN_KITE_SPOT.x, FINN_KITE_SPOT.y), true);
  assert.equal(walkable(ferry, FINN_KITE_SPOT.x - 100, FINN_KITE_SPOT.y), true, '말을 걸 자리');
  // 다시 말을 걸면 진행 안내만 나오고(연 날리기는 장면이 연다), 연을 띄워야 넘어간다.
  const remind = talkTo('finn', state);
  assert.equal(remind?.progressed, undefined);
  state = recordEvent(state, { type: 'inspect', spot: 'finn-kite', map: 'ferry-village' }).state;
  assert.equal(kiteFlightReady(state), false);
  assert.ok(kiteFinnOutside(state), '끝을 알리기 전까지 핀은 선착장에 있다');
  const done = talkTo('finn', state);
  assert.equal(done.completed?.id, 'kite-again');
  assert.deepEqual(done.completed.rewardGear, ['finn-kite-charm']);
  assert.equal(GEAR['finn-kite-charm'].sellPrice, 0, '팔 수 없는 기념품');
  state = done.state;
  assert.equal(kiteFinnOutside(state), false);
  assert.ok(chapterTwoNpcs(state, 'in-ferry-inn').some(n => n.id === 'finn'), '끝나면 여관으로 돌아간다');
  assert.match(chapterTwoDialogue('finn', state)[0].text, /연/);
});

test('서브 10 사당의 등불: 조안이 일어선 저녁 강가 → 여관 주인 → 약초 할머니 → 섬 사당 등잔 → 에반(조안의 나무 노)', async () => {
  const { shrineLit } = await import('../src/story/chapterTwo.ts');
  const { ITEMS } = await import('../src/items/inventory.ts');
  const { SHRINE_LAMP_SPOT } = await import('../src/world/mistIsland.ts');
  const mains = QUESTS.filter(q => q.main);
  const upTo = (id) => Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === id) + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const atStep = (step) => ({ ...upTo('mist-weaver'), 'rising-boat': { status: 'active', count: 0, step } });
  // 부축받아 선 날(단계 1)에는 아직 부탁하지 않고, 그날 저녁(단계 2) 혼자 선 조안이 강가에서 부탁한다.
  assert.equal(talkTo('joan', atStep(1))?.accepted?.id, undefined);
  assert.ok(chapterTwoNpcs(atStep(2), 'ferry-village').some(n => n.id === 'joan'), '저녁의 강가에 조안이 서 있다');
  const offer = talkTo('joan', atStep(2));
  assert.equal(offer.accepted?.id, 'shrine-lantern');
  let state = offer.state;
  assert.equal(talkTo('fog-innkeeper', state).progressed?.id, 'shrine-lantern');
  state = talkTo('fog-innkeeper', state).state;
  state = talkTo('herbalist-elder', state).state;
  assert.equal(state['shrine-lantern'].step, 2);
  assert.equal(shrineLit(state), false);
  assert.ok(chapterTwoSpots(state, 'mist-island').some(s => s.id === 'story-shrine-lantern'));
  assert.ok(CHAPTER_TWO_INSPECTIONS['story-shrine-lantern']?.length);
  assert.equal(walkable(MAPS['mist-island'], SHRINE_LAMP_SPOT.x, SHRINE_LAMP_SPOT.y), true);
  state = recordEvent(state, { type: 'inspect', spot: 'shrine-lantern', map: 'mist-island' }).state;
  assert.ok(shrineLit(state));
  const done = talkTo('evan', state);
  assert.equal(done.completed?.id, 'shrine-lantern');
  assert.ok(done.completed.rewardItems.some(i => i.id === 'joan-oar'));
  assert.equal(ITEMS['joan-oar'].sellPrice, 0);
  assert.ok(done.lines.some(l => l.speaker === '조안'), '동료가 된 조안도 곁에서 말한다');
  // 그날 받지 않고 다시 뜨는 배를 끝내면(조안은 동료가 되어 말을 걸 수 없다) 그때 저절로 받는다.
  const finish = talkTo('joan', atStep(3));
  assert.equal(finish.completed?.id, 'rising-boat');
  assert.equal(finish.state['shrine-lantern']?.status, 'active');
  // 다음 메인(3장 "흰 꽃 표식")도 함께 받는다. 알림에는 메인이 보이고, 대사는 서브 의뢰가 먼저 이어진다.
  assert.equal(finish.next?.id, 'white-flower-mark');
  assert.equal(finish.state['white-flower-mark']?.status, 'active');
  assert.ok(finish.lines.some(l => /사당/.test(l.text)), '의뢰 대사가 이어진다');
  // 이미 받았으면 다시 받지 않는다.
  const after = talkTo('joan', { ...done.state, 'rising-boat': { status: 'active', count: 0, step: 3 } });
  assert.equal(after.state['shrine-lantern']?.status, 'done');
  assert.equal(parseQuests(serializeQuests(finish.state))['shrine-lantern']?.status, 'active');
});

test('서브 6 마르타의 풀무: 토비가 풀무로 돌아온 뒤 마르타 → 도르 → 서리 딱정벌레 셋 → 숯가마 → 마르타(청동 반지)', async () => {
  const { tobyAtForge, TOBY_FORGE } = await import('../src/story/chapterTwo.ts');
  const { PASS_KILN } = await import('../src/world/eastPass.ts');
  const { GEAR } = await import('../src/items/equipment.ts');
  const mains = QUESTS.filter(q => q.main);
  const upTo = (id) => Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === id) + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const atStep = (step) => ({ ...upTo('mist-weaver'), 'rising-boat': { status: 'active', count: 0, step } });
  assert.equal(tobyAtForge(atStep(1)), false);
  assert.ok(!chapterTwoNpcs(atStep(1), 'in-ferry-marta-smithy').some(n => n.id === 'toby'));
  assert.notEqual(talkTo('marta', atStep(1))?.accepted?.id, 'marta-bellows');
  let state = atStep(2);
  const toby = chapterTwoNpcs(state, 'in-ferry-marta-smithy').find(n => n.id === 'toby');
  assert.equal(toby?.storyAction, 'bellows', '토비가 풀무 앞에 있다');
  const smithy = MAPS['in-ferry-marta-smithy'];
  assert.equal(walkable(smithy, TOBY_FORGE.x, TOBY_FORGE.y), true, '토비에게 말을 걸 자리');
  const offer = talkTo('marta', state);
  assert.equal(offer.accepted?.id, 'marta-bellows');
  state = offer.state;
  state = talkTo('dor', state).state;
  assert.equal(state['marta-bellows'].step, 1);
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'kill', map: 'east-pass', monster: 'frost-beetle' }).state;
  assert.equal(state['marta-bellows'].step, 2);
  const spot = chapterTwoSpots(state, 'east-pass').find(s => s.id === 'story-pass-charcoal');
  assert.ok(spot && CHAPTER_TWO_INSPECTIONS['story-pass-charcoal']?.length);
  const pass = MAPS['east-pass'];
  assert.equal(walkable(pass, spot.x, spot.y), true, '숯가마 앞은 걸어갈 수 있다');
  assert.equal(walkable(pass, PASS_KILN.x, PASS_KILN.y - 10), false, '숯가마 몸은 막혀 있다');
  state = recordEvent(state, { type: 'inspect', spot: 'pass-charcoal', map: 'east-pass' }).state;
  const done = talkTo('marta', state);
  assert.equal(done.completed?.id, 'marta-bellows');
  assert.deepEqual(done.completed.rewardGear, ['bronze-ring']);
  assert.deepEqual(done.completed.rewardItems, [{ id: 'tanned-leather', count: 1 }], '풀무 가죽을 갈고 남은 가죽 한 장');
  assert.equal(GEAR['bronze-ring'].kind, 'accessory');
  assert.equal(GEAR['bronze-ring'].sellPrice, 0);
  assert.ok(chapterTwoNpcs(done.state, 'in-ferry-marta-smithy').some(n => n.id === 'toby'), '끝난 뒤에도 토비는 풀무 앞에 있다');
});

test('퀘스트 13 안개섬을 마치면 섬에서 쓴 마르타의 밀랍 귀마개가 기념품으로 남는다', async () => {
  const { QUESTS: all } = await import('../src/story/quests.ts');
  const { ITEMS: items } = await import('../src/items/inventory.ts');
  const quest = all.find(q => q.id === 'mist-island');
  assert.ok(quest.rewardItems.some(i => i.id === 'marta-wax-earplug' && i.count === 1));
  assert.equal(items['marta-wax-earplug'].kind, 'keepsake');
  assert.equal(items['marta-wax-earplug'].sellPrice, 0);
});

test('2장의 마지막 메인 퀘스트를 마치면 다음 장이 준비 중이라는 안내를 남긴다', async () => {
  const { chapterTwoFinished, CHAPTER_END_NOTE } = await import('../src/story/chapterTwo.ts');
  assert.equal(chapterTwoFinished({}), false);
  assert.equal(chapterTwoFinished({ 'rising-boat': { status: 'active', count: 0, step: 3 } }), false);
  assert.equal(chapterTwoFinished({ 'rising-boat': { status: 'done', count: 1 } }), true);
  // 안내는 지금까지 만든 마지막 메인(14장 메인 3 「반만 읽은 편지」) 뒤를 가리키고, 그 뒤를 잇는 메인은 아직 없다.
  assert.match(CHAPTER_END_NOTE, /14장 「반만 읽은 편지」/);
  assert.equal(QUESTS.some(q => q.requires === 'half-read-letter' && q.main), false, '아직 15장은 없다 (생기면 이 안내를 바꾼다)');
});

test('퀘스트 14·15 정합성: 구출 후 고치 제거, 단계 2 에반·조안 비겹침과 저녁 노을, 구출 뒤 나루 NPC 대사 갱신', async () => {
  const { cocoonsOnIsland, ferryDusk } = await import('../src/story/chapterTwo.ts');
  const mains = QUESTS.filter(q => q.main);
  const upTo = (id) => Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === id) + 1)
    .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const step0 = { ...upTo('mist-weaver'), 'rising-boat': { status: 'active', count: 0, step: 0 } };
  assert.equal(cocoonsOnIsland(step0), false, '퀘스트 15가 시작되면 사당 마당 고치는 비워진다');
  const step2 = { ...upTo('mist-weaver'), 'rising-boat': { status: 'active', count: 0, step: 2 } };
  assert.equal(ferryDusk(step2), true, '퀘스트 15 단계 2는 저녁 노을이다');
  const ferryPeople = chapterTwoNpcs(step2, 'ferry-village');
  const evan = ferryPeople.find(n => n.id === 'evan');
  const joan = ferryPeople.find(n => n.id === 'joan');
  assert.ok(evan && joan);
  assert.ok(Math.hypot(evan.x - joan.x, evan.y - joan.y) > 220, '에반과 조안이 겹치지 않는다');
  assert.equal(evan.storyAction, undefined, '에반은 앉아 있지 않다');
  assert.match(chapterTwoDialogue('joan', step2)[0].text, /모르간/, '단계 2 저녁에는 에반 허락 전이라 길 안내 대사가 나오지 않는다');
  const step3Lines = QUESTS.find(q => q.id === 'rising-boat').steps[3].lines;
  assert.ok(step3Lines.some(l => l.speaker === '조안' && l.text.includes('여울 너머까지')), '2장 끝 조안 대사에 여울 너머까지 안내가 포함된다');
  const afterAll = upTo('rising-boat');
  assert.match(chapterTwoDialogue('evan', afterAll)[0].text, /배는 다시 뜬다/);
  assert.match(chapterTwoDialogue('morgan', afterAll)[0].text, /갚아야 할 빚/);
  assert.match(chapterTwoDialogue('fog-innkeeper', afterAll)[0].text, /창을 열어 놓고 잤다/);
});
