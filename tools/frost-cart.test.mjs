import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLIZZARD_LOST_AT, BLIZZARD_MORNING_AT, FORD_MOLES, FORK_MORNING_AT, FORK_REST_SPOT, FROST_CART_INSPECTIONS, FROST_CART_SPOT_LABELS,
  PASS_NIGHT_AT, avalancheActive, bramWalksAlong, columnAtFork, columnLeftStation, fordBlocked, forkOpen, forkRestOpen, frostCartDialogue,
  frostCartDone, frostCartKillCounts, frostCartPlaces, frostCartRestart, frostCartSpawns, frostCartSpots, frostCartStep, hagelGuardSteps,
  hagelTrialActive, passNight,
} from '../src/story/frostCart.ts';
import { chapterFourNpcs } from '../src/story/chapterFour.ts';
import { guestCompanion } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { REST_POINTS, REST_SPOTS, storyRestart } from '../src/story/restPoints.ts';
import { completionScenes, inspectScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { CHAPTER_END_NOTE } from '../src/story/chapterTwo.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { findInteractable } from '../src/world/interactables.ts';
import {
  AVALANCHE_CART_START, AVALANCHE_ZONES, BLIZZARD_ENTRY, CART_GUARD_MARK, FORD, FORD_ROPE, FORD_THIN_ICE, FROST_CART, FROZEN_STREAM,
  HAGEL_ARENA, HAGEL_RISE, ORSA_STUCK_CART, PASS_FIRE,
} from '../src/world/blizzardPass.ts';
import { FORK_CARTS, FORK_ENTRY } from '../src/world/whiteSpringFork.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const mainTwoDone = continueMainQuest(doneUpTo('station-informant'));
const MAIN = QUESTS.find(q => q.id === 'frost-cart');
const atStep = step => ({ ...mainTwoDone, 'frost-cart': { status: 'active', count: 0, step } });
const DONE = { ...mainTwoDone, 'frost-cart': { status: 'done', count: 1, step: MAIN.steps.length - 1 } };
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);

test('「역참의 정보상」을 마치면 4장 메인 3 「서리 수레」가 이어지고, 작은 단락 셋과 일지가 맞다', () => {
  assert.equal(frostCartStep(mainTwoDone), 0);
  assert.equal(MAIN.main, true);
  assert.equal(MAIN.giver, 'bram');
  assert.equal(MAIN.turnIn, 'bram');
  assert.equal(MAIN.steps.length, 14);
  assert.deepEqual(MAIN.sections.map(s => s.steps), [6, 3, 5]);
  assert.equal(QUEST_JOURNAL['frost-cart'].log.length, MAIN.steps.length + 1);
  assert.equal(QUEST_JOURNAL['frost-cart'].sections.length, MAIN.sections.length);
  assert.equal(columnLeftStation(mainTwoDone), false);
  // 4장의 마지막 메인이고, 5장 메인 1 「백합의 문」이 뒤를 잇는다.
  assert.deepEqual(QUESTS.filter(q => q.main && q.requires === 'frost-cart').map(q => q.id), ['lily-gate']);
  assert.match(CHAPTER_END_NOTE, /11장/);
});

test('「서리 수레」를 처음부터 끝까지 진행할 수 있다', () => {
  let state = mainTwoDone;
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const kill = (map, n, monster, encounter) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, monster, ...(encounter ? { encounter } : {}) }).state; };
  const talk = (npc, map) => {
    const r = talkTo(npc, state);
    assert.ok(r, npc);
    state = r.state;
    return { r, scenes: talkStepScenes(r, state, map) };
  };

  // 단계 0 → 1: 행렬과 함께 눈보라 고개의 아침으로
  let { scenes } = talk('bram', 'jaeneomi-station');
  assert.deepEqual(scenes.map(s => [s.kind, s.map]), [['morning', 'blizzard-pass']]);
  assert.equal(columnLeftStation(state), true);
  assert.deepEqual(chapterFourNpcs(state, 'jaeneomi-station').map(n => n.id), ['gord'], '행렬이 떠난 역참에는 고드만 남는다');
  assert.equal(avalancheActive(state, 'blizzard-pass'), true);
  assert.equal(bramWalksAlong(state, 'blizzard-pass'), true, '브람이 손님 동료로 함께 걷는다');
  assert.equal(guestCompanion(state, 'blizzard-pass'), 'bram');
  inspect('avalanche-road', 'blizzard-pass');
  assert.deepEqual(chapterFourNpcs(state, 'blizzard-pass').map(n => n.id).sort(), ['hanna', 'orsa', 'pio', 'toma']);
  talk('toma', 'blizzard-pass');
  assert.deepEqual(frostCartSpots(state, 'blizzard-pass').map(s => s.id), ['story-frozen-ford']);
  assert.equal(fordBlocked(state), true);
  inspect('frozen-ford', 'blizzard-pass');
  assert.equal(fordBlocked(state), false, '밧줄을 걸면 얇은 얼음을 건널 수 있다');
  assert.deepEqual(inspectScenes('frozen-ford', undefined, state).map(s => s.kind), ['reenter'], '얇은 얼음을 걷어 내려고 맵을 다시 연다');
  assert.equal(frostCartSpawns(state, 'blizzard-pass').length, FORD_MOLES.length);
  assert.equal(frostCartKillCounts(state, 'blizzard-pass', 'snow-mole', false), false, '고개에 원래 사는 몬스터는 세지 않는다');
  assert.equal(frostCartKillCounts(state, 'blizzard-pass', 'snow-mole', true), true);
  kill('blizzard-pass', 3, 'snow-mole');
  assert.equal(bramWalksAlong(state, 'blizzard-pass'), false, '여울을 건너면 브람은 행렬로 돌아간다');
  talk('bram', 'blizzard-pass');
  ({ scenes } = talk('orsa', 'blizzard-pass'));
  assert.deepEqual(scenes.map(s => [s.kind, s.map]), [['morning', 'blizzard-pass']], '수레를 밀다 눈보라 속에 홀로 남는다');
  assert.deepEqual(scenes[0].at, BLIZZARD_LOST_AT);
  assert.equal(hagelTrialActive(state, 'blizzard-pass'), true);
  assert.deepEqual(chapterFourNpcs(state, 'blizzard-pass'), [], '시험 동안 고개에는 아무도 없다');
  const before = state;
  kill('blizzard-pass', 1, 'hagel', 'hagel-trial');
  assert.equal(frostCartStep(state), 8);
  assert.ok(MAIN.steps[7].reward?.xp > 0 && MAIN.steps[7].reward?.gold > 0, '하겔이 물러날 때 중간 보상');
  assert.notDeepEqual(before, state);
  assert.deepEqual(chapterFourNpcs(state, 'blizzard-pass').map(n => n.id), ['bram']);
  ({ scenes } = talk('bram', 'blizzard-pass'));
  assert.deepEqual(scenes.map(s => [s.kind, s.map]), [['morning', 'blizzard-pass']], '그날 밤 고개 마루 모닥불로');
  assert.equal(passNight(state), true);
  assert.equal(shadeFor(state, 'blizzard-pass', false), 'camp-night');
  ({ scenes } = talk('bram', 'blizzard-pass'));
  assert.deepEqual(scenes.map(s => [s.kind, s.map]), [['morning', 'white-spring-fork']], '고개를 넘어 하얀 샘 갈림길로');
  assert.equal(forkOpen(state), true);
  assert.equal(columnAtFork(state), true);
  talk('pio', 'white-spring-fork');
  talk('hanna', 'white-spring-fork');
  talk('orsa', 'white-spring-fork');
  assert.equal(forkRestOpen(state), false);
  const end = talk('bram', 'white-spring-fork').r;
  assert.equal(end.completed?.id, 'frost-cart');
  assert.equal(frostCartDone(end.state), true);
  assert.equal(forkRestOpen(end.state), true);
  assert.equal(end.next?.id, 'lily-gate', '4장의 끝: 5장 메인 1 「백합의 문」이 이어진다');
  assert.ok(completionScenes(end.completed, end.next).some(s => s.kind === 'callout' && /4장 끝 → 백합의 문/.test(s.text)));
});

test('보상에는 물약·최대 체력·승급 재료가 없다', () => {
  for (const step of MAIN.steps) if (step.reward) assert.deepEqual(Object.keys(step.reward).sort(), ['gold', 'xp']);
  assert.equal(MAIN.rewardFlask, undefined);
  assert.equal(MAIN.rewardPromote, undefined);
  assert.equal(MAIN.rewardEnhance, undefined);
  assert.equal(MAIN.steps.some(s => s.rewardSkill), false, '이 퀘스트는 기술을 가르치지 않는다');
});

test('사람·살펴보는 자리·단계 몬스터·다시 일어날 자리는 걸을 수 있는 곳이고 출구 안이 아니다', () => {
  for (let step = 0; step < MAIN.steps.length; step++) {
    for (const map of ['blizzard-pass', 'white-spring-fork']) {
      for (const npc of chapterFourNpcs(atStep(step), map) ?? []) {
        const spot = talkSpot(npc);
        assert.ok(open(map)(spot.x, spot.y), `${map} 단계 ${step}: ${npc.id}`);
      }
    }
    const restart = frostCartRestart(atStep(step));
    if (restart) assert.ok(open('blizzard-pass')(restart.at.x, restart.at.y), `다시 일어날 자리 단계 ${step}`);
  }
  for (const spot of frostCartSpots(atStep(3), 'blizzard-pass')) assert.ok(open('blizzard-pass')(spot.x, spot.y + 30), spot.id);
  for (const p of FORD_MOLES) assert.ok(open('blizzard-pass')(p.x, p.y), `두더지 ${p.x},${p.y}`);
  for (const p of [BLIZZARD_ENTRY, AVALANCHE_CART_START, BLIZZARD_MORNING_AT, BLIZZARD_LOST_AT, PASS_NIGHT_AT, CART_GUARD_MARK, HAGEL_RISE, FORD_ROPE]) {
    assert.ok(open('blizzard-pass')(p.x, p.y), `${p.x},${p.y}`);
  }
  for (const p of [FORK_ENTRY, FORK_MORNING_AT]) assert.ok(open('white-spring-fork')(p.x, p.y));
  for (const id of ['story-frozen-ford']) {
    assert.ok(FROST_CART_SPOT_LABELS[id], id);
    assert.ok(FROST_CART_INSPECTIONS[id]?.length, id);
  }
});

test('눈사태 자리: 쏟아지는 자리와 바위 그늘은 길 위에 있고 서로 겹치지 않는다', () => {
  for (const z of AVALANCHE_ZONES) {
    assert.ok(open('blizzard-pass')(z.fall.x, z.fall.y), '쏟아지는 자리 가운데는 길');
    assert.ok(open('blizzard-pass')(z.shelter.x, z.shelter.y), '그늘 가운데는 걸을 수 있다');
    assert.ok(z.fall.y + z.fall.ry < z.shelter.y - z.shelter.ry, '그늘은 쏟아지는 자리 밖(남쪽)');
    assert.equal(walkable(MAPS['blizzard-pass'], z.rock.x, z.rock.y - 10), false, '그늘을 만드는 바위는 막힌다');
  }
});

test('얼어붙은 여울: 여울 밖의 개울은 건널 수 없고, 얇은 얼음은 밧줄 전까지 막는다', () => {
  const map = MAPS['blizzard-pass'];
  const mid = (FROZEN_STREAM.left + FROZEN_STREAM.right) / 2;
  assert.equal(walkable(map, mid, FORD.top - 100), false);
  assert.equal(walkable(map, mid, FORD.bottom + 100), false);
  assert.equal(walkable(map, mid, (FORD.top + FORD.bottom) / 2), true, '여울 자체는 맵의 땅이다(얇은 얼음은 연출이 막는다)');
  assert.equal(FORD_THIN_ICE.shape, 'rect');
  assert.ok(Math.abs(FORD_THIN_ICE.y - (FORD.top + FORD.bottom) / 2) < 1);
});

test('하겔의 결계에는 서리 수레와 표시가 들고, 다른 소품이 끼지 않는다', () => {
  const inside = p => ((p.x - HAGEL_ARENA.x) / HAGEL_ARENA.rx) ** 2 + ((p.y - HAGEL_ARENA.y) / HAGEL_ARENA.ry) ** 2 < 1;
  assert.ok(inside(FROST_CART));
  assert.ok(inside(CART_GUARD_MARK));
  assert.ok(inside(HAGEL_RISE));
  for (const prop of MAPS['blizzard-pass'].props) assert.equal(inside(prop), false, `${prop.frame} ${prop.x},${prop.y}`);
  assert.equal(inside(ORSA_STUCK_CART), false, '처진 수레는 결계 밖');
  assert.equal(inside(PASS_FIRE), false);
});

test('출구: 눈보라 고개는 행렬과 떠난 뒤, 갈림길은 고개를 넘은 뒤에 열린다(연출이 막는다)', () => {
  assert.equal(forkOpen(atStep(9)), false);
  assert.equal(forkOpen(atStep(10)), true);
  assert.ok(MAPS['blizzard-pass'].exits.some(e => e.to === 'white-spring-fork'));
  assert.ok(MAPS['jaeneomi-station'].exits.some(e => e.to === 'blizzard-pass'));
  for (const c of FORK_CARTS) assert.ok(walkable(MAPS['white-spring-fork'], c.x, c.y + 20), '갈림길 수레 앞');
});

test('갈림길 쉼터: 메인 3을 마친 뒤 그 자리의 쉬기로 쉰다', () => {
  assert.equal(REST_SPOTS[FORK_REST_SPOT.id], 'white-spring-fork');
  const rest = REST_POINTS['white-spring-fork'];
  assert.equal(rest.map, 'white-spring-fork');
  assert.ok(open(rest.map)(rest.at.x, rest.at.y));
  const near = { x: FORK_REST_SPOT.x, y: FORK_REST_SPOT.y + 30 };
  assert.ok(open('white-spring-fork')(near.x, near.y));
  assert.equal(findInteractable(near.x, near.y, [...MAPS['white-spring-fork'].interactables, FORK_REST_SPOT])?.id, 'rest-fork');
  assert.equal(forkRestOpen(atStep(13)), false);
  assert.equal(forkRestOpen(DONE), true);
});

test('고개에서 쓰러지면 그 단계의 자리에서 일어난다', () => {
  assert.equal(storyRestart(atStep(0)), undefined, '역참에서는 쉰 곳으로');
  for (const step of [1, 4, 7, 9]) {
    const r = storyRestart(atStep(step));
    assert.equal(r?.map, 'blizzard-pass', `단계 ${step}`);
  }
  assert.equal(storyRestart(atStep(10)), undefined, '갈림길부터는 쉰 곳으로');
});

test('사람의 평소 대사는 그 사람이 말하고, 하겔의 시험 끝 연출은 하겔과 브람이 말한다', () => {
  const names = { bram: '브람', pio: '피오', hanna: '한나', orsa: '오르사', toma: '토마' };
  for (const step of [1, 5, 6, 8, 9, 11]) {
    for (const [id, name] of Object.entries(names)) {
      const lines = frostCartDialogue(id, atStep(step));
      assert.ok(lines?.length, `${id} 단계 ${step}`);
      for (const line of lines) assert.equal(line.speaker, name);
    }
  }
  const says = hagelGuardSteps().filter(s => s.type === 'say').flatMap(s => s.lines.map(l => l.speaker));
  assert.ok(says.includes('하겔'));
  assert.ok(says.includes('브람'));
  const all = hagelGuardSteps().filter(s => s.type === 'say').flatMap(s => s.lines.map(l => l.text)).join(' ');
  assert.match(all, /그만해, 하겔/);
  assert.match(all, /오늘은 여기까지/);
  assert.match(all, /바르덴의 계승자/);
});
