import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIND_CENTER, MIND_INTRO_LINES, MIND_TRAINING_SAVE_KEY, MIND_TRIALS, TRAINEE_SASH, TRIAL_GOLD, mindTrainingOpen, mindTrial, openTrials,
  parseMindRecords, settleTrial, trialMedal, trialResultLine, trialSlices,
} from '../src/story/mindTraining.ts';
import { MindTrialRun, NEXT_GROUP_MS } from '../src/combat/mindTrialRun.ts';
import { MindTraining } from '../src/scenes/game/systems/MindTraining.ts';
import { MindTrial, MIND_END_MS, MIND_START_MS } from '../src/scenes/game/encounters/MindTrial.ts';
import { BorrowedSave, practiceStorage } from '../src/story/borrowedSave.ts';
import { BossPracticeSession } from '../src/story/bossPractice.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { QUESTS } from '../src/story/quests.ts';
import { SaveStore } from '../src/save/SaveStore.ts';
import { parseCharacter } from '../src/entities/characterData.ts';
import { parseSave, serializeSave } from '../src/entities/saveData.ts';
import { INVENTORY_SAVE_KEY, parseInventory } from '../src/items/inventory.ts';
import { AFTERGLOW_SAVE_KEY } from '../src/story/afterglow.ts';
import { MAPS, walkable } from '../src/world/maps.ts';

/** `last`까지의 메인을 모두 마친 상태 */
function mainsThrough(last) {
  const state = {};
  for (const q of QUESTS.filter(q => q.main)) {
    state[q.id] = { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    if (q.id === last) break;
  }
  return state;
}
const ids = list => list.map(t => t.id);

test('「늘어난 마물」 뒤 루안에게서 열리고, 습격의 밤에는 하지 않는다', () => {
  assert.equal(talkOffer('npc-ruan', 'village', mainsThrough('vernel-resonance'), undefined), undefined);
  assert.deepEqual(talkOffer('npc-ruan', 'village', mainsThrough('ruan-forest'), undefined), { kind: 'mind-training' });
  const raid = { ...mainsThrough('festival-eve'), 'village-raid': { status: 'active', step: 0, count: 0 } };
  assert.equal(mindTrainingOpen(raid), false);
});

test('도전은 이야기를 따라 다섯까지 열린다', () => {
  const first = ['catching-blade', 'untouched', 'third-cut'];
  assert.deepEqual(ids(openTrials(mainsThrough('ruan-forest'))), first);
  assert.deepEqual(ids(openTrials(mainsThrough('first-sword'))), [...first, 'raid-night']);
  assert.deepEqual(ids(openTrials(mainsThrough('refugee-column'))), ids(MIND_TRIALS));
  // 습격 전의 도전에는 아직 만나지 않은 부식의 권속이 나오지 않는다.
  for (const id of first) assert.ok(mindTrial(id).groups.every(g => g.foes.every(f => !f.key.startsWith('corrosion'))), id);
  assert.equal(mindTrial('third-cut').groups.flatMap(g => g.foes).length, 8);
  for (const t of MIND_TRIALS) for (const f of t.groups.flatMap(g => g.foes)) {
    assert.ok(walkable(MAPS['mind-ring'], MIND_CENTER.x + f.dx, MIND_CENTER.y + f.dy), `${t.id} ${f.key}`);
  }
});

test('등급: 많을수록 좋은 것과 빠를수록 좋은 것', () => {
  assert.deepEqual([7, 8, 14, 20].map(n => trialMedal('catching-blade', n)), ['none', 'bronze', 'silver', 'gold']);
  assert.deepEqual([61, 60, 45, 30].map(n => trialMedal('third-cut', n)), ['none', 'bronze', 'silver', 'gold']);
  assert.equal(trialMedal('raid-night', undefined), 'none');
});

test('결과: 새로 오른 등급의 상금만 주고, 처음 셋이 은패면 띠를 한 번 준다', () => {
  let slices = {};
  const play = (id, score) => { const r = settleTrial(slices, id, score); slices = r.slices; return r; };
  assert.equal(play('catching-blade', 8).gold, TRIAL_GOLD.bronze);
  assert.equal(play('catching-blade', 9).gold, 0);
  const gold = play('catching-blade', 25);
  assert.deepEqual([gold.gold, gold.isBest, gold.sash], [TRIAL_GOLD.gold - TRIAL_GOLD.bronze, true, false]);
  const worse = play('catching-blade', 3);
  assert.deepEqual([worse.gold, worse.isBest, worse.best, worse.medal], [0, false, 25, 'none']);
  play('untouched', 31);
  assert.equal(play('third-cut', undefined).best, undefined);
  assert.equal(play('third-cut', 44).sash, true);
  assert.equal(play('third-cut', 29).sash, false);
  assert.equal(play('third-cut', 50).best, 29);
  assert.equal(parseInventory(slices[INVENTORY_SAVE_KEY]).gold, TRIAL_GOLD.gold + TRIAL_GOLD.silver + TRIAL_GOLD.gold);
  assert.equal(parseCharacter(slices['untitled-rpg.character'], 1).gear.bag[TRAINEE_SASH], 1);
  assert.deepEqual(parseMindRecords('{깨진'), { met: false, best: {} });
});

test('하는 동안의 저장: 레벨과 장비는 도전이 정한 대로라 누가 해도 같다', () => {
  const rich = { 'untitled-rpg.save': serializeSave({ level: 30, xp: 5 }), [AFTERGLOW_SAVE_KEY]: '{}', 'untitled-rpg.quests': 'Q' };
  for (const t of MIND_TRIALS) {
    const a = trialSlices(rich, t.id), b = trialSlices({}, t.id);
    assert.equal(parseSave(a['untitled-rpg.save']).level, t.level);
    assert.equal(a['untitled-rpg.character'], b['untitled-rpg.character']);
    assert.equal(a[AFTERGLOW_SAVE_KEY], undefined);
    assert.equal(a['untitled-rpg.quests'], 'Q', '이야기는 그대로 둔다');
  }
});

test('한 판: 버티기는 처음 맞을 때, 세는 도전은 시간이 다 되면 끝난다', () => {
  const survive = new MindTrialRun(mindTrial('untouched'));
  let shown = 0;
  for (let t = 0; t < 31_000; t += 16) if (survive.step(16, { alive: shown, hurt: false, down: false })) shown++;
  assert.equal(shown, 4);
  survive.step(16, { alive: shown, hurt: true, down: false });
  assert.deepEqual([survive.done, survive.score], [true, 31]);
  const parry = new MindTrialRun(mindTrial('catching-blade'));
  parry.parried(false); parry.parried(true); parry.parried(false);
  for (let t = 0; t < 61_000; t += 16) parry.step(16, { alive: 3, hurt: true, down: false });
  assert.deepEqual([parry.done, parry.score], [true, 2], '차지 패링은 세지 않는다');
  const charge = new MindTrialRun(mindTrial('one-wait'));
  charge.parried(false); charge.parried(true);
  charge.step(16, { alive: 1, hurt: true, down: true });
  assert.deepEqual([charge.done, charge.score], [true, 1]);
});

test('한 판: 무리는 앞의 무리를 쓰러뜨린 뒤 오고, 모두 쓰러뜨리면 걸린 초가 점수다', () => {
  const run = new MindTrialRun(mindTrial('raid-night'));
  const sizes = [];
  let alive = 0, since = 0, t = 0;
  for (; !run.done && t < 60_000; t += 20) {
    const group = run.step(20, { alive, hurt: false, down: false });
    if (group) { sizes.push(group.foes.length); alive = group.foes.length; since = t; }
    else if (alive && t - since >= 5000) alive = 0;
  }
  assert.deepEqual(sizes, [3, 4, 5]);
  assert.equal(run.score, Math.ceil((15_000 + 2 * NEXT_GROUP_MS) / 1000));
  const fallen = new MindTrialRun(mindTrial('raid-night'));
  fallen.step(20, { alive: 0, hurt: true, down: true });
  assert.deepEqual([fallen.done, fallen.score], [true, undefined], '쓰러지면 기록이 없다');
});

class MemoryStorage {
  map = new Map();
  getItem(k) { return this.map.get(k) ?? null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

function world() {
  const storage = new SaveStore(new MemoryStorage());
  storage.setItem('untitled-rpg.save', serializeSave({ level: 9, xp: 12 }));
  const w = {
    storage, said: [], entered: [], picks: [], prompt: undefined, yes: undefined, no: undefined,
    quests: mainsThrough('ruan-forest'), spot: { map: 'village', at: { x: 5, y: 6 }, hp: 33 },
  };
  w.flow = new MindTraining({
    storage, get quests() { return w.quests; }, get spot() { return w.spot; },
    showLines: (lines, done) => { w.said.push(...lines.map(l => l.text)); done(); },
    pick: options => { w.picks = options; },
    choose: (yes, prompt, no) => { Object.assign(w, { yes, prompt, no }); },
    callout: () => {}, enter: (map, at, hp) => w.entered.push({ map, at, hp }),
  });
  return w;
}

test('드나들기: 저장을 맡기고 들어가, 기록과 상금만 남기고 있던 자리로 돌아온다', () => {
  const w = world();
  w.flow.open();
  assert.deepEqual(w.said, MIND_INTRO_LINES.map(l => l.text));
  assert.equal(w.picks.length, 3);
  w.picks[0].onPick();
  w.yes();
  assert.deepEqual(w.entered.at(-1), { map: 'mind-ring', at: { ...MIND_CENTER }, hp: undefined });
  assert.equal(w.flow.active.id, 'catching-blade');
  assert.equal(parseSave(w.storage.getItem('untitled-rpg.save')).level, 5);
  assert.equal(new BossPracticeSession(practiceStorage(w.storage)).active, undefined, '보스 연습이 아니다');
  w.flow.finish(15);
  w.yes(); // 다시 하기
  assert.equal(w.entered.at(-1).map, 'mind-ring');
  w.flow.finish(2);
  w.no();
  assert.deepEqual(w.entered.at(-1), { map: 'village', at: { x: 5, y: 6 }, hp: 33 });
  assert.deepEqual(parseSave(w.storage.getItem('untitled-rpg.save')), { level: 9, xp: 12 });
  assert.deepEqual(parseMindRecords(w.storage.getItem(MIND_TRAINING_SAVE_KEY)), { met: true, best: { 'catching-blade': 15 } });
  assert.equal(parseInventory(w.storage.getItem(INVENTORY_SAVE_KEY)).gold, TRIAL_GOLD.silver);
  assert.equal(w.flow.leave(), false);
  w.said.length = 0;
  w.flow.open();
  assert.deepEqual(w.said, [], '두 번째부터는 바로 고른다');
});

test('수련 중에 앱이 꺼지거나 보스 연습으로 넘어가도 본편 저장은 그대로다', () => {
  const w = world();
  w.flow.open(); w.picks[1].onPick(); w.yes();
  new BossPracticeSession(practiceStorage(w.storage)).begin('gardener');
  assert.ok(new BorrowedSave(practiceStorage(w.storage)).end());
  assert.deepEqual(parseSave(w.storage.getItem('untitled-rpg.save')), { level: 9, xp: 12 });
});

test('루안의 말: 1장을 마친 뒤에야 풀어진다', () => {
  const before = mainsThrough('ruan-forest'), after = mainsThrough('first-sword');
  assert.match(trialResultLine('gold', before).text, /한 번 더/);
  assert.match(trialResultLine('gold', after).text, /섭섭하게/);
  assert.equal(trialResultLine('none', before).text, trialResultLine('none', after).text);
});

test('싸움: 떠올린 적은 아무것도 주지 않고, 통하는 칼만 통한다', () => {
  const calls = { bar: 0, finished: [] }, foes = [];
  let finishing = false, hp = 100;
  const host = id => ({
    mindTrial: () => mindTrial(id), traveling: () => false, talking: () => false, setHeroFloor: v => { calls.floor = v; }, callout: () => {},
    heroHealth: () => ({ hp, maxHp: 100 }), holdoutBar: () => { calls.bar++; }, hideBossBar: () => {}, flash: () => {}, dust: () => {},
    vanish: f => { f.character.alive = false; }, finishMindTrial: s => calls.finished.push(s), heroFinishing: () => finishing,
    spawnStory: (key, x, y) => { const f = { key, x, y, character: { alive: true, maxHp: 50, hpFloor: 0 }, setContactRule(r) { this.rule = r; } }; foes.push(f); return f; },
  });
  const cut = new MindTrial(host('third-cut'));
  for (let t = 0; t <= MIND_START_MS; t += 16) cut.update(t, 0.016);
  assert.equal(foes.length, 3);
  assert.ok(foes.every(f => f.rewardless && f.character.hpFloor === 0));
  assert.equal(foes[0].rule({ x: 0, y: 0 }).blocked, true);
  finishing = true;
  assert.equal(foes[0].rule({ x: 0, y: 0 }).blocked, false);
  assert.equal(cut.event({ type: 'kill', map: 'mind-ring' }), true, '퀘스트에 세지 않는다');
  const dodge = new MindTrial(host('untouched'));
  let now = 0;
  for (; now <= 9000; now += 16) dodge.update(now, 0.016);
  assert.equal(foes.at(-1).character.hpFloor, 50);
  hp = 99;
  for (const until = now + MIND_END_MS + 50; now < until; now += 16) dodge.update(now, 0.016);
  assert.deepEqual(calls.finished, [7]);
  assert.equal(calls.floor, 1);
});
