import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAPTER_THREE_CAST, CHAPTER_THREE_INSPECTIONS, HOUND_PACK, PILGRIM_RAIDERS, chapterThreeKillCounts, chapterThreeMainOneDone, chapterThreeNpcs, chapterThreeSpawns, chapterThreeSpots, chapterThreeStarted, whiteFlowerStep, willowInnRestOpen } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';

// 2장 마지막 메인 "다시 뜨는 배"까지 메인 퀘스트를 모두 끝낸 저장
const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const chapterTwoDone = continueMainQuest(doneUpTo('rising-boat'));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

test('다시 뜨는 배를 끝내면 3장 메인 1 "흰 꽃 표식"이 이어진다', () => {
  assert.equal(chapterThreeStarted(doneUpTo('mist-weaver')), false);
  assert.equal(chapterThreeStarted(chapterTwoDone), true);
  assert.equal(whiteFlowerStep(chapterTwoDone), 0);
});

test('흰 꽃 표식을 처음부터 끝까지 진행할 수 있다', () => {
  let state = chapterTwoDone;
  const inspect = spot => { state = recordEvent(state, { type: 'inspect', spot, map: 'river-road' }).state; };
  const kill = (monster, map, n) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, monster }).state; };
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };

  assert.deepEqual(chapterThreeSpots(state, 'river-road').map(s => s.id), ['story-ford-footprints']);
  inspect('ford-footprints');
  assert.deepEqual(chapterThreeSpots(state, 'river-road').map(s => s.id), ['story-white-flower-mark']);
  inspect('white-flower-mark');
  assert.equal(whiteFlowerStep(state), 2);
  // 순례자들은 미끄럼이에게 둘러싸여 있다
  assert.deepEqual(chapterThreeNpcs(state, 'river-road').map(n => n.id), ['enok', 'pilgrim-a', 'pilgrim-b']);
  assert.equal(chapterThreeSpawns(state, 'river-road').length, PILGRIM_RAIDERS.length);
  // 단계 2에는 순례자를 둘러싼 미끄럼이만 센다(강가 길에 원래 사는 미끄럼이는 세지 않는다)
  assert.equal(chapterThreeKillCounts(state, 'river-road', 'shoal-glider', true), true);
  assert.equal(chapterThreeKillCounts(state, 'river-road', 'shoal-glider', false), false);
  assert.equal(chapterThreeKillCounts(state, 'river-road', 'water-magpie', false), true);
  assert.equal(chapterThreeKillCounts(state, 'willow-field', 'shoal-glider', false), true);
  kill('shoal-glider', 'river-road', 3);
  kill('water-magpie', 'river-road', 3);
  assert.equal(whiteFlowerStep(state), 4);
  assert.deepEqual(chapterThreeSpawns(state, 'river-road'), [], '무리를 걷어낸 뒤로 더 나오지 않는다');
  assert.equal(willowInnRestOpen(state), false, '버들목을 알기 전에는 쉬어 갈 수 없다');
  const enok = talk('enok');
  assert.ok(enok.lines.length > 0);
  assert.deepEqual(chapterThreeNpcs(state, 'river-road'), [], '순례자들은 떠난다');
  assert.equal(willowInnRestOpen(state), true, '에녹이 버들목을 알려 준 뒤로는 버들목 여관에서 쉬어 갈 수 있다');
  assert.equal(talk('basque').lines[0]?.portrait, 'basque');
  const arin = talk('arin');
  assert.equal(arin.lines[0]?.portrait, 'arin');
  assert.equal(talk('dona').lines[0]?.portrait, 'dona');
  assert.equal(whiteFlowerStep(state), 8);
  assert.deepEqual(chapterThreeSpawns(state, 'willow-field').map(s => s.key), HOUND_PACK.map(p => p.key));
  kill('ashen-hound', 'willow-field', 1);
  assert.deepEqual(chapterThreeSpawns(state, 'willow-field'), [], '우두머리를 쓰러뜨린 뒤로 무리는 더 나오지 않는다');
  assert.ok(talk('dona').lines.some(line => line.portrait === 'dona'));
  const end = talk('willow-innkeeper');
  assert.equal(end.lines[0]?.portrait, 'willow-innkeeper');
  assert.equal(end.completed?.id, 'white-flower-mark');
  assert.ok(end.stepDone?.night, '여관에서 하룻밤을 보낸다');
  assert.equal(chapterThreeMainOneDone(end.state), true);
  assert.equal(willowInnRestOpen(end.state), true);
});

test('3장 사람·살펴볼 자리·적·쉼터는 걸을 수 있는 곳에 있다', () => {
  const placed = [
    ['river-road', 2], ['willow-village', 5], ['in-willow-station', 5], ['in-willow-inn', 10],
  ];
  let state = chapterTwoDone;
  for (const [map] of placed) {
    for (const npc of chapterThreeNpcs({ ...state, 'white-flower-mark': { status: 'active', count: 0, step: 2 } }, map) ?? []) {
      assert.ok(walkable(MAPS[map], npc.x, npc.y) || walkable(MAPS[map], talkSpot(npc).x, talkSpot(npc).y), `${map} ${npc.id}`);
      assert.ok(walkable(MAPS[map], talkSpot(npc).x, talkSpot(npc).y), `${map} ${npc.id} 말 거는 자리`);
      assert.ok(!findExit(MAPS[map], npc.x, npc.y), `${npc.id}는 출구에 서지 않는다`);
    }
  }
  for (const step of [0, 1]) {
    for (const spot of chapterThreeSpots({ 'white-flower-mark': { status: 'active', count: 0, step } }, 'river-road')) {
      assert.ok(walkable(MAPS['river-road'], spot.x, spot.y), spot.id);
      assert.ok(CHAPTER_THREE_INSPECTIONS[spot.id]?.length, `${spot.id} 대사`);
    }
  }
  for (const p of PILGRIM_RAIDERS) assert.ok(walkable(MAPS['river-road'], p.x, p.y), '미끄럼이 자리');
  for (const p of HOUND_PACK) assert.ok(walkable(MAPS['willow-field'], p.x, p.y), `${p.key} 자리`);
  const rest = REST_POINTS['willow-inn'];
  assert.ok(walkable(MAPS[rest.map], rest.at.x, rest.at.y), '버들목 여관 쉼터');
});

test('3장 사람은 모두 퀘스트 추적기에 이름이 있다', () => {
  for (const id of ['enok', 'basque', 'arin', 'dona', 'willow-innkeeper']) {
    assert.ok(CHAPTER_THREE_CAST.some(n => n.id === id), id);
  }
});

// ---------------------------------------------------------------- 메인 2 「강 끝의 약속」

test('흰 꽃 표식을 끝내면 메인 2 "강 끝의 약속"이 이어지고, 조안의 약속은 잠들기 전에 듣는다', async () => {
  const { riverEndStep } = await import('../src/story/chapterThree.ts');
  const state = continueMainQuest(doneUpTo('white-flower-mark'));
  assert.equal(riverEndStep(state), 0);
  const quest = QUESTS.find(q => q.id === 'white-flower-mark');
  // 흰 꽃 표식의 끝 대화 뒤 하룻밤 연출이 이어지므로, 완료 대사는 아침 인사가 아니다.
  assert.ok(!quest.done.some(l => /주무셨|아침은/.test(l.text)), '하룻밤 전에 아침 인사를 하지 않는다');
  const next = QUESTS.find(q => q.id === 'river-end-promise');
  assert.ok(next.offer.some(l => /내일 아침/.test(l.text)));
});

test('강 끝의 약속을 처음부터 끝까지 진행할 수 있다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const { chapterTwoNpcs, chapterTwoDialogue, chapterTwoSpots } = await import('../src/story/chapterTwo.ts');
  const { stepRewardsBetween } = await import('../src/story/quests.ts');
  let state = continueMainQuest(doneUpTo('white-flower-mark'));
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };

  // 1. 강 끝의 약속: 나루터까지 조안은 동료다
  assert.equal(three.joanLeftParty(state), false);
  assert.ok(!chapterTwoNpcs(state, 'willow-village').some(n => n.id === 'joan'));
  assert.deepEqual(chapterTwoSpots(state, 'willow-village').map(s => s.id), ['story-willow-dock']);
  assert.ok(three.CHAPTER_THREE_INSPECTIONS['story-willow-dock'].some(l => /여기까지야/.test(l.text)));
  inspect('willow-dock', 'willow-village');
  assert.equal(three.joanLeftParty(state), true, '나루터에 닿으면 동료에서 빠진다');
  assert.equal(chapterTwoNpcs(state, 'willow-village').filter(n => n.id === 'joan').length, 1, '조안이 잔교 끝에 선다');
  assert.equal(three.joanBackAtFerry(state), false);
  const before = state;
  const farewell = talk('joan');
  assert.ok(farewell.lines.some(l => /이번엔 네가 불러/.test(l.text)));
  assert.deepEqual(stepRewardsBetween(before, state).map(r => r.reward), [{ xp: 500, gold: 150 }], '단락 1을 마치면 중간 보상');
  assert.ok(!chapterTwoNpcs(state, 'willow-village').some(n => n.id === 'joan'), '조안은 배를 저어 떠난다');
  assert.equal(three.joanBackAtFerry(state), true);
  assert.ok(chapterTwoNpcs(state, 'ferry-village').some(n => n.id === 'joan'), '나루로 돌아가 단골이 된다');
  assert.ok(chapterTwoDialogue('joan', state)?.length);

  // 2. 역참의 편지: 렌이 마당에 와 있고, 편지 셋을 차례로 읽는다
  assert.ok(chapterTwoNpcs(state, 'willow-village').some(n => n.id === 'ren'));
  assert.ok(talk('basque').lines.some(l => /편지/.test(l.text)));
  for (const spot of ['linea-letter', 'eila-note', 'fern-note']) {
    assert.deepEqual(chapterTwoSpots(state, 'in-willow-station').map(s => s.id), [`story-${spot}`]);
    inspect(spot, 'in-willow-station');
  }
  assert.ok(three.CHAPTER_THREE_INSPECTIONS['story-linea-letter'].some(l => /잿빛 점/.test(l.text)), '리네아의 부식 2단계');
  assert.ok(three.CHAPTER_THREE_INSPECTIONS['story-fern-note'].some(l => /라젠/.test(l.text)));

  // 3. 지도장수: 값 이야기 → 반값으로 사기(150골드) → 바스크의 연못골 소문
  const price = talk('ren');
  assert.ok(price.lines.some(l => /300골드/.test(l.text)) && price.lines.some(l => /150골드/.test(l.text)));
  assert.ok(!price.lines.some(l => /라젠|렌이 라젠/.test(l.speaker)), '렌은 렌으로만 나온다');
  assert.equal(three.renMapBought(state), false);
  const buy = talk('ren');
  assert.equal(buy.stepDone?.cost, three.REN_HALF_PRICE);
  assert.ok(buy.lines.some(l => /하얀 샘/.test(l.text)) && buy.lines.some(l => /연못골/.test(l.text)));
  assert.equal(three.renMapBought(state), true, '지도를 사면 남동쪽 길이 지도에 보인다');
  assert.ok(!chapterTwoNpcs(state, 'willow-village').some(n => n.id === 'ren'), '지도를 판 렌은 떠난다');
  const end = talk('basque');
  assert.equal(end.completed?.id, 'river-end-promise');
  assert.deepEqual(end.completed.rewardItems.map(i => i.id), ['ren-road-map', 'linea-letter-willow']);
  assert.equal(three.chapterThreeMainTwoDone(end.state), true);
  assert.equal(end.next?.id, 'undying-garden', '메인 3 시들지 않는 정원이 이어진다');
});

test('렌의 지도값: 제값 300골드, 수확제 이야기로 반값, 나머지를 치렀는지 저장한다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  assert.equal(three.REN_FULL_PRICE, 300);
  assert.equal(three.REN_HALF_PRICE, 150);
  assert.equal(three.REN_REMAINDER, 150);
  assert.equal(three.parseRenDebt('paid'), 'paid');
  assert.equal(three.parseRenDebt('owed'), 'owed');
  assert.equal(three.parseRenDebt(null), undefined);
  assert.equal(three.parseRenDebt('maybe'), undefined);
  for (const debt of ['paid', 'owed']) {
    const lines = three.renFarewellLines(debt);
    assert.match(lines.at(-1).text, /로웬 친구/, '끝은 같은 작별 인사');
  }
  assert.ok(three.renFarewellLines('owed', false).some(l => /모자라/.test(l.text)));
});

test('조안이 떠난 뒤로는 조안이 곁에 있는 것처럼 말하지 않는다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const { chapterTwoDialogue } = await import('../src/story/chapterTwo.ts');
  const before = continueMainQuest(doneUpTo('white-flower-mark'));
  assert.equal(three.eastBankTrailDialogue(before), undefined, '떠나기 전에는 기본 대사(조안이 짚어 준다)');
  assert.equal(chapterTwoDialogue('joan', doneUpTo('mist-weaver')), undefined, '2장의 조안 대사는 그대로');
  const after = { ...before, 'river-end-promise': { status: 'active', count: 0, step: 2 } };
  assert.ok(three.eastBankTrailDialogue(after).every(l => l.speaker !== '조안'));
  // 2장 서브 "사당의 등불"은 조안이 나루에 돌아와 있으니 에반 곁에서 말해도 된다.
  assert.equal(three.joanBackAtFerry(after), true);
  // 조안이 떠난 뒤의 메인 2 대사에는 조안이 나오지 않는다(단계 2부터).
  const quest = QUESTS.find(q => q.id === 'river-end-promise');
  for (const step of quest.steps.slice(2)) assert.ok(!(step.lines ?? []).some(l => l.speaker === '조안'), step.label);
  for (const id of ['story-linea-letter', 'story-eila-note', 'story-fern-note']) {
    assert.ok(!three.CHAPTER_THREE_INSPECTIONS[id].some(l => l.speaker === '조안'), id);
  }
  assert.ok(!quest.done.some(l => l.speaker === '조안'));
});

test('조안이 버들목 나루터에서 작별을 기다리는 동안 에반은 사당 등불 보고를 미룬다', () => {
  const base = continueMainQuest(doneUpTo('white-flower-mark'));
  const lantern = { status: 'active', count: 0, step: 3 };
  const waiting = { ...base, 'shrine-lantern': lantern, 'river-end-promise': { status: 'active', count: 0, step: 1 } };
  const held = talkTo('evan', waiting);
  assert.deepEqual(held.state, waiting, '단계가 넘어가지 않는다');
  assert.ok(held.lines.every(l => l.speaker !== '조안'), '그 자리에 없는 조안은 말하지 않는다');
  for (const step of [0, 2]) {
    const state = { ...base, 'shrine-lantern': lantern, 'river-end-promise': { status: 'active', count: 0, step } };
    const report = talkTo('evan', state);
    assert.equal(report.completed?.id, 'shrine-lantern', `메인 2 단계 ${step}: 조안이 곁(동료)이나 나루에 있다`);
    assert.ok(report.lines.some(l => l.speaker === '조안'));
  }
});

test('렌은 편지를 받기 전에는 시온을 모르는 척하고, 리네아의 편지는 테온을 이름으로 부른다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const base = continueMainQuest(doneUpTo('white-flower-mark'));
  const at = step => ({ ...base, 'river-end-promise': { status: 'active', count: 0, step } });
  const plain = step => three.chapterThreeDialogue('ren', at(step)).map(l => l.text).join(' ');
  assert.ok(!/편지는 (다 )?(받|읽)/.test(plain(2)), '편지를 받기 전');
  assert.match(plain(2), /역참/);
  assert.match(plain(4), /읽었어/);
  assert.match(plain(7), /150골드/);
  assert.ok(three.CHAPTER_THREE_INSPECTIONS['story-linea-letter'].every(l => !l.text.includes('테온 아저씨')));
});

test('렌의 복선(동전·지도 귀퉁이 그림·고쳐 준 지도)과 조안의 약속이 대사에 남는다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const base = continueMainQuest(doneUpTo('white-flower-mark'));
  const at = step => ({ ...base, 'river-end-promise': { status: 'active', count: 0, step } });
  const text = lines => lines.map(l => l.text).join(' ');
  for (const debt of ['paid', 'owed']) assert.match(text(three.renFarewellLines(debt)), /동전/);
  assert.match(text(three.chapterThreeDialogue('arin', at(1))), /꽃 자국/, '렌이 오기 전');
  assert.match(text(three.chapterThreeDialogue('arin', at(2))), /물고기/);
  assert.match(text(three.chapterThreeDialogue('arin', at(2))), /새랑 나무/);
  const done = { ...base, 'river-end-promise': { status: 'done', count: 0, step: 0 } };
  assert.match(text(three.chapterThreeDialogue('basque', done)), /낡은 지도/);
  assert.doesNotMatch(text(three.chapterThreeDialogue('basque', at(7))), /낡은 지도/, '렌이 떠나기 전');
  assert.match(text(three.chapterThreeDialogue('joan', at(2))), /저어 줄게/, '작별 때 노를 저어 주겠다고 약속했다');
  // 에반의 평소 대사도 조안이 버들목에 남았을 때·나루로 돌아온 뒤를 구분한다.
  const { chapterTwoDialogue } = await import('../src/story/chapterTwo.ts');
  assert.doesNotMatch(text(chapterTwoDialogue('evan', at(1))), /잘 다녀오너라/, '조안이 버들목에 남아 있다');
  assert.match(text(chapterTwoDialogue('evan', at(2))), /조안이 왔다/, '조안이 나루로 돌아왔다');
  // 에녹 일행은 시온이 구한 날 연못골로 떠났으니, 이튿날 바스크는 "어제"라고 말한다.
  const quest = QUESTS.find(q => q.id === 'river-end-promise');
  const last = quest.steps.at(-1).lines.map(l => l.text).join(' ');
  assert.match(last, /어제 흰 꽃 지팡이/);
  assert.match(text(quest.done), /앞으로 올 편지/, '리네아의 편지는 시온이 챙기고, 바스크는 앞으로 올 편지를 맡아 둔다');
});

test('메인 2의 사람·살펴볼 자리는 걸을 수 있는 곳에 있다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const { chapterTwoNpcs } = await import('../src/story/chapterTwo.ts');
  const base = continueMainQuest(doneUpTo('white-flower-mark'));
  const at = step => ({ ...base, 'river-end-promise': { status: 'active', count: 0, step } });
  for (const [map, step] of [['willow-village', 1], ['willow-village', 6], ['ferry-village', 4]]) {
    const people = chapterTwoNpcs(at(step), map);
    for (const npc of people) {
      assert.ok(walkable(MAPS[map], talkSpot(npc).x, talkSpot(npc).y), `${map} ${npc.id} 말 거는 자리`);
      assert.ok(!findExit(MAPS[map], npc.x, npc.y), `${npc.id}는 출구에 서지 않는다`);
    }
    // 서로의 대화 자리는 대화가 닿는 거리(110px)의 두 배보다 멀다.
    for (const a of people) for (const b of people) {
      if (a !== b) assert.ok(Math.hypot(talkSpot(a).x - talkSpot(b).x, talkSpot(a).y - talkSpot(b).y) > 220, `${map} ${a.id}-${b.id}`);
    }
  }
  // 조안은 동쪽 강변으로 가는 배터와도 떨어져 선다.
  const { FERRY_EAST_BANK_BOAT: boat } = await import('../src/world/eastBank.ts');
  assert.ok(Math.hypot(boat.x - three.JOAN_FERRY_DOCK.x, boat.y - three.JOAN_FERRY_DOCK.y) > 220);
  const { EAST_BANK } = await import('../src/world/eastBank.ts');
  const landing = EAST_BANK.interactables.find(s => s.enter?.to === 'ferry-village').enter.at;
  assert.ok(Math.hypot(landing.x - three.JOAN_FERRY_DOCK.x, landing.y - three.JOAN_FERRY_DOCK.y) > 220, '배에서 내리자마자 조안의 대화 범위에 들지 않는다');
  for (const step of [0, 3, 4, 5]) {
    for (const map of ['willow-village', 'in-willow-station']) {
      for (const spot of three.chapterThreeSpots(at(step), map)) {
        assert.ok(walkable(MAPS[map], spot.x, spot.y), spot.id);
        assert.ok(three.CHAPTER_THREE_INSPECTIONS[spot.id]?.length, `${spot.id} 대사`);
        assert.ok(three.CHAPTER_THREE_SPOT_LABELS[spot.id], `${spot.id} 이름표`);
      }
    }
  }
  assert.ok(walkable(MAPS['willow-village'], three.JOAN_DOCK.x, three.JOAN_DOCK.y));
  for (const p of three.REN_LEAVE_PATH) assert.ok(walkable(MAPS['willow-village'], p.x, p.y), '렌이 떠나는 길');
  const basque = chapterTwoNpcs(at(3), 'in-willow-station').find(n => n.id === 'basque');
  assert.ok(Math.hypot(basque.x - three.LETTER_TABLE.x, basque.y - three.LETTER_TABLE.y) > 220, '편지 탁자와 바스크의 대화 자리가 겹치지 않는다');
});

test('강 끝의 약속을 끝내면 메인 3 "시들지 않는 정원"이 이어지고, 그때부터 순례자 길이 열린다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  assert.equal(three.pilgrimRoadOpen(continueMainQuest(doneUpTo('white-flower-mark'))), false);
  const state = continueMainQuest(doneUpTo('river-end-promise'));
  assert.equal(three.gardenStep(state), 0);
  assert.equal(three.pilgrimRoadOpen(state), true);
  assert.equal(state['undying-garden']?.status, 'active');
});

test('시들지 않는 정원을 처음부터 끝까지 진행할 수 있다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const { chapterTwoNpcs, chapterTwoSpots, chapterTwoDialogue } = await import('../src/story/chapterTwo.ts');
  const { stepRewardsBetween } = await import('../src/story/quests.ts');
  const POND = 'pond-village';
  let state = continueMainQuest(doneUpTo('river-end-promise'));
  const inspect = spot => {
    assert.deepEqual(chapterTwoSpots(state, POND).map(s => s.id), [`story-${spot}`], `단계 ${three.gardenStep(state)}의 살펴볼 자리`);
    state = recordEvent(state, { type: 'inspect', spot, map: POND }).state;
  };
  const kill = (monster, encounter) => { state = recordEvent(state, { type: 'kill', map: POND, monster, ...(encounter ? { encounter } : {}) }).state; };
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };
  const people = () => chapterTwoNpcs(state, POND).map(n => n.id);

  // 1. 멈춘 꽃밭
  assert.ok(!people().includes('kaya'), '골목을 살펴보기 전에는 카야가 없다');
  assert.ok(people().includes('enok') && people().includes('odel'));
  assert.equal(three.pondBound(state), 'tight');
  assert.equal(three.pondFlooded(state), true);
  inspect('flooded-lane');
  assert.ok(people().includes('kaya'), '골목 끝에서 카야가 활을 겨눈다');
  assert.equal(three.kayaFightsAlong(state, POND), false);
  assert.equal(three.pondRestart(state)?.x, three.POND_ENTRY?.x ?? (await import('../src/world/pondVillage.ts')).POND_ENTRY.x);
  assert.ok(talk('kaya').lines.some(l => /열흘 전/.test(l.text)));
  assert.equal(three.kayaFightsAlong(state, POND), true, '카야와 이야기한 뒤부터 함께 싸운다');
  assert.equal(three.kayaFightsAlong(state, 'pilgrim-road'), false, '연못골에서만');
  assert.ok(!people().includes('kaya'), '함께 싸우는 동안 카야는 서 있는 사람이 아니다');
  assert.ok(talk('enok').lines.some(l => /어머니 품/.test(l.text)));

  // 2. 물길을 따라: 시든 꽃 → 물길 셋(수로지기 → 수문)
  inspect('wilted-flower');
  for (const id of three.CHANNEL_ORDER ?? ['west', 'north', 'east']) {
    const spawns = three.chapterThreeSpawns(state, POND);
    assert.deepEqual(spawns.filter(s => s.key === 'channel-keeper').map(s => s.id), [`keeper-${id}`], `${id} 물길에는 수로지기 하나`);
    assert.equal(spawns.filter(s => s.key === 'pondweed-creeper').length, three.POND_CREEPERS.length, '골목의 물풀 덩굴이');
    const step = three.gardenStep(state);
    kill('pondweed-creeper');
    assert.equal(three.gardenStep(state), step, '덩굴이를 잡아도 수로지기 단계는 넘어가지 않는다');
    kill('channel-keeper');
    assert.equal(three.sluiceClosed(state, id), false);
    inspect(`sluice-${id}`);
    assert.equal(three.sluiceClosed(state, id), true, `${id} 수문을 내렸다`);
  }
  assert.equal(three.pondFlooded(state), false, '물길 셋을 막으면 골목의 물이 빠진다');
  assert.deepEqual(three.chapterThreeSpawns(state, POND), [], '앞마당으로 갈 때는 더 나오지 않는다');

  // 3. 시들지 않는 정원지기
  inspect('shrine-yard');
  assert.equal(three.gardenerActive(state, POND), true);
  const before = state;
  kill('pondweed-creeper');
  assert.equal(three.gardenStep(state), 11, '보스전의 덩굴이는 세지 않는다');
  kill('undying-gardener', 'undying-gardener');
  assert.equal(three.gardenerActive(state, POND), false);
  assert.deepEqual(stepRewardsBetween(before, state).map(r => r.reward), [{ xp: 1200, gold: 250, items: [{ id: 'bronze-ingot', count: 1 }] }], '정원지기를 쓰러뜨리면 중간 보상');
  assert.equal(three.pondBound(state), 'loose', '물이 빠지며 덩굴이 느슨해진다');
  inspect('fallen-petal');
  assert.ok(three.CHAPTER_THREE_INSPECTIONS['story-fallen-petal'].length > 0);
  inspect('loosened-vines');

  // 4. 다시 흐르는 아침
  assert.equal(three.gardenStep(state), 14);
  assert.equal(three.pondBound(state), undefined, '사람들이 풀려났다');
  assert.equal(three.kayaFightsAlong(state, POND), false, '아침부터 카야는 모닥불 곁에 선다');
  assert.ok(people().includes('kaya'));
  for (const id of three.CHANNEL_ORDER ?? ['west', 'north', 'east']) assert.equal(three.sluiceClosed(state, id), false, '마을 사람들이 수문을 다시 올렸다');
  const enok = talk('enok');
  assert.ok(enok.lines.some(l => /묶을 수도/.test(l.text)));
  assert.ok(!people().includes('enok') && !people().includes('pilgrim-a'), '에녹 일행은 먼저 길을 나선다');
  assert.ok(talk('odel').lines.some(l => /늦춰 드릴 수는 있어요/.test(l.text)));
  assert.ok(talk('kaya').lines.some(l => /여기 있을래/.test(l.text)));

  // 5. 흰 꽃의 길
  inspect('relay-reply');
  assert.ok(people().includes('fork-pilgrim'), '갈림길에 순례자가 쉬고 있다');
  const end = talk('fork-pilgrim');
  assert.equal(end.completed?.id, 'undying-garden');
  assert.ok(end.lines.some(l => /미렐/.test(l.text)), '미렐의 이름이 처음 들린다');
  assert.deepEqual(end.completed.rewardItems, [{ id: 'bronze-ingot', count: 1 }]);
  assert.equal(three.chapterThreeMainThreeDone(end.state), true);
  assert.equal(end.next?.id, 'refugee-column', '3장이 끝나면 4장 메인 1 「행렬의 뒤」가 이어진다');
  assert.equal(three.pondRestOpen(state), true, '오델의 모닥불에서 쉬어 갈 수 있다');
  assert.equal(three.pondRestart(state), undefined);
  assert.ok(!people().includes('fork-pilgrim'), '순례자는 지나갔다');
  assert.ok(chapterTwoDialogue('odel', state)?.length && chapterTwoDialogue('kaya', state)?.length);
});

test('미렐의 이름은 갈림길에서 처음 듣고, 그 전의 연못골 대사에는 나오지 않는다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const quest = QUESTS.find(q => q.id === 'undying-garden');
  const earlier = [...quest.offer, ...quest.steps.slice(0, -1).flatMap(s => s.lines ?? []),
    ...Object.entries(three.CHAPTER_THREE_INSPECTIONS).filter(([id]) => /flooded|wilted|sluice|shrine|petal|vines|relay/.test(id)).flatMap(([, l]) => l)];
  assert.ok(earlier.length > 10);
  for (const line of earlier) assert.ok(!/미렐/.test(line.text), line.text);
});

test('메인 3의 사람·살펴볼 자리·적·쉼터는 걸을 수 있는 곳에 있고, 모닥불 곁 사람들은 대화 자리가 겹치지 않는다', async () => {
  const three = await import('../src/story/chapterThree.ts');
  const pondMap = await import('../src/world/pondVillage.ts');
  const { chapterTwoSpots } = await import('../src/story/chapterTwo.ts');
  const POND = MAPS['pond-village'];
  const quest = QUESTS.find(q => q.id === 'undying-garden');
  const base = continueMainQuest(doneUpTo('river-end-promise'));
  for (let step = 0; step < quest.steps.length; step++) {
    const state = { ...base, 'undying-garden': { status: 'active', step, count: 0 } };
    const npcs = three.chapterThreeNpcs(state, 'pond-village');
    for (const npc of npcs) {
      assert.ok(walkable(POND, talkSpot(npc).x, talkSpot(npc).y), `단계 ${step} ${npc.id} 말 거는 자리`);
      assert.ok(!findExit(POND, npc.x, npc.y), `단계 ${step} ${npc.id}는 출구 밖`);
    }
    // 이 단계에 말을 걸어야 하는 사람은 다른 사람과 대화 자리가 220px 넘게 떨어져 있다.
    const target = quest.steps[step].event === 'talk' ? quest.steps[step].npc : undefined;
    const who = npcs.find(n => n.id === target);
    if (who) {
      for (const other of npcs) {
        if (other === who) continue;
        const d = Math.hypot(talkSpot(other).x - talkSpot(who).x, talkSpot(other).y - talkSpot(who).y);
        assert.ok(d > 200, `단계 ${step}: ${who.id}와 ${other.id}가 너무 가깝다 (${Math.round(d)})`);
      }
    }
    for (const spot of chapterTwoSpots(state, 'pond-village')) assert.ok(walkable(POND, spot.x, spot.y), `단계 ${step} ${spot.id}`);
    for (const spawn of three.chapterThreeSpawns(state, 'pond-village')) assert.ok(walkable(POND, spawn.x, spawn.y), `단계 ${step} ${spawn.id}`);
  }
  for (const p of three.ENOK_LEAVE_PATH) assert.ok(walkable(POND, p.x, p.y), '에녹 일행이 떠나는 길');
  assert.ok(walkable(POND, pondMap.POND_ENTRY.x, pondMap.POND_ENTRY.y), '연못골 어귀(다시 일어나는 자리)');
  const rest = REST_POINTS['pond-village'];
  assert.ok(walkable(MAPS[rest.map], rest.at.x, rest.at.y), '연못골 모닥불 쉼터');
  assert.ok(walkable(POND, three.SHRINE_YARD.x, three.SHRINE_YARD.y));
});
