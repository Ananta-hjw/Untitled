import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { duelFloor } from '../src/combat/bramDuel.ts';
import { RUAN_ARENA, RUAN_DUEL, ruanDeflects } from '../src/combat/ruanDuel.ts';
import { RUAN_DUEL_MOVES, bossMovesFor } from '../src/combat/bossMoves.ts';
import { footworkId } from '../src/combat/bossFootwork.ts';
import { MONSTERS } from '../src/combat/monsterTypes.ts';
import { RETURNED_SWORD_QUEST, returnedSwordDialogue, ruanDuelEndSteps, ruanDuelReady } from '../src/story/returnedSword.ts';
import { RUAN_DUEL_ENCOUNTER } from '../src/scenes/game/encounters/RuanDuel.ts';
import { QUESTS, canStartQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { defenderRecovery } from '../src/story/defenderRecovery.ts';
import { GEAR } from '../src/items/equipment.ts';
import { ARENA, arenaOpenness, insideArena } from '../src/combat/bossArena.ts';
import { MAPS, findExit, mapObstacles, walkable } from '../src/world/maps.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';

const DEF = QUESTS.find(q => q.id === RETURNED_SWORD_QUEST);
const mains = upto => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === upto) + 1).filter(q => q.main)
  .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const HOME = mains('lit-night');
const duelTurn = { ...HOME, 'returned-sword': { status: 'active', count: 0, step: 1 } };

test('「돌아온 제자의 검」: 도란의 수련검 → 겨루기 → 손목끈, 보상에 최대 체력이나 승급 재료가 없다', () => {
  assert.equal(DEF.main, undefined);
  assert.equal(canStartQuest(RETURNED_SWORD_QUEST, mains('white-spring-promise')), false);
  assert.equal(canStartQuest(RETURNED_SWORD_QUEST, mains('return-square')), true);
  let state = talkTo('ruan', HOME).state;
  assert.equal(state['returned-sword']?.status, 'active');
  state = talkTo('doran', state).state;
  assert.equal(state['returned-sword'].step, 1);
  // 겨루기 전에는 루안과 말해도 넘어가지 않고 겨루기를 묻는다.
  assert.equal(talkTo('ruan', state).state, state);
  assert.deepEqual(talkOffer('npc-ruan', 'village', state, undefined), { kind: 'ruan-duel' });
  state = recordEvent(state, { type: 'kill', map: 'village', encounter: 'ruan-duel' }).state;
  const end = talkTo('ruan', state);
  assert.equal(end.completed?.id, 'returned-sword');
  assert.deepEqual(DEF.rewardGear, ['mentor-wrist-cord']);
  for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardItems']) assert.equal(DEF[key], undefined, key);
  const cord = GEAR['mentor-wrist-cord'];
  assert.equal(cord.sellPrice, 0);
  assert.equal(cord.price, undefined);
  assert.equal(cord.stats.vit, undefined, '최대 체력 보강은 주지 않는다');
  assert.ok(existsSync(new URL('../src/assets/icons/items/mentor-wrist-cord.webp', import.meta.url)));
  assert.equal(QUEST_JOURNAL['returned-sword'].log.length, DEF.steps.length + 1);
});

test('대련은 로웬 광장에서만, 짐승이 내려오는 밤에는 하지 않는다', () => {
  assert.equal(ruanDuelReady(duelTurn, 'village'), true);
  assert.equal(ruanDuelReady(duelTurn, 'village-north'), false);
  const night = { ...mains('linea-outing'), 'lit-night': { status: 'active', count: 0, step: 8 }, 'returned-sword': duelTurn['returned-sword'] };
  assert.equal(ruanDuelReady(night, 'village'), false);
  assert.equal(RUAN_DUEL_ENCOUNTER.active(duelTurn, 'village'), true);
  assert.equal(RUAN_DUEL_ENCOUNTER.active(HOME, 'village'), false);
});

test('광장의 결계는 미리 정해 둔 자리다: 루안이 안에 들고, 바닥이 넉넉히 트였으며, 겨룰 차례에만 미리 굽는다', () => {
  const map = MAPS.village, obs = mapObstacles(map), open = (x, y) => walkable(map, x, y, obs) && !findExit(map, x, y);
  assert.ok(arenaOpenness(RUAN_ARENA.x, RUAN_ARENA.y, open, RUAN_ARENA.rx, RUAN_ARENA.ry) >= ARENA.minOpen);
  const ruan = chapterNpcs(map.npcs, HOME, 'village').find(n => n.id === 'ruan');
  assert.ok(insideArena(RUAN_ARENA, ruan.x, ruan.y, ARENA.heroInner), `루안 (${ruan.x}, ${ruan.y})`);
  const ready = { ...HOME, [RETURNED_SWORD_QUEST]: { status: 'active', count: 0, step: 1 } };
  assert.equal(RUAN_DUEL_ENCOUNTER.nextArena(ready, 'village'), RUAN_ARENA);
  assert.equal(RUAN_DUEL_ENCOUNTER.nextArena(HOME, 'village'), undefined);
});

test('루안은 겨누고 있을 때 정면의 평범한 칼만 흘려 낸다', () => {
  const right = { x: 1, y: 0 };
  for (const state of ['chase', 'footwork']) {
    assert.equal(ruanDeflects(state, right, 100, 10, false), true, state);
    assert.equal(ruanDeflects(state, right, -100, 0, false), false, '등 뒤');
    assert.equal(ruanDeflects(state, right, 100, 10, true), false, '반격·일섬은 꿰뚫는다');
  }
  for (const state of ['windup', 'recover', 'dead']) assert.equal(ruanDeflects(state, right, 100, 0, false), false, state);
});

test('루안의 연계는 마지막 칼이 늘 가장 늦고(반 박자), 몸 둘레 쳐내기는 하나다', () => {
  assert.equal(bossMovesFor('ruan-duel'), RUAN_DUEL_MOVES);
  assert.equal(footworkId('ruan-duelist', true, 'ruan-duel'), 'ruan-duel');
  const late = [...RUAN_DUEL_MOVES.strings, ...RUAN_DUEL_MOVES.phaseTwoStrings].filter(s => s.at(-1).windupMs >= 900);
  assert.ok(late.length >= 4);
  for (const string of late) for (const strike of string.slice(0, -1)) assert.ok(strike.windupMs + 180 <= string.at(-1).windupMs);
  assert.equal(RUAN_DUEL_MOVES.punish.strike.shape, 'around');
  assert.ok(RUAN_DUEL_MOVES.recoverMs >= 700, '거둔 뒤의 틈이 넉넉하다');
  assert.ok(duelFloor(MONSTERS['ruan-duelist'].hp) > 0);
  assert.ok(RUAN_DUEL.level >= 20);
});

test('대련이 끝나면 이기든 지든 루안은 제자리로 돌아가고, 6장의 루안은 앉아서 요양하지 않는다', () => {
  for (const outcome of ['won', 'lost']) {
    const steps = ruanDuelEndSteps(outcome, { x: 10, y: 20 }, { x: 30, y: 40 });
    assert.deepEqual(steps.at(-1), { type: 'npc', id: 'ruan', path: [{ x: 30, y: 40 }], wait: true });
    assert.ok(steps.some(s => s.type === 'say' && s.lines.length > 2));
  }
  assert.equal(defenderRecovery('ruan', mains('white-spring-promise'), new Set()), 'rest');
  assert.equal(defenderRecovery('ruan', HOME, new Set()), undefined);
});

test('서브의 말은 브람의 이름이나 아직 드러나지 않은 것을 말하지 않는다', () => {
  const texts = [...DEF.steps.flatMap(s => s.lines ?? []), ...DEF.done, ...DEF.offer, ...DEF.reminder,
    ...['won', 'lost'].flatMap(o => ruanDuelEndSteps(o, HOME, HOME).flatMap(s => s.lines ?? []))].map(l => l.text)
    .concat(Object.values(QUEST_JOURNAL['returned-sword']).flat()).join('\n');
  for (const word of ['브람', '용병단', '이오르하', '균열', '공허', '태초', '계승자', '눈물', '허무']) assert.ok(!texts.includes(word), word);
});
