import assert from 'node:assert/strict';
import { KARGAS_MET_KEY } from '../src/story/chapterTenSteps.ts';
import { KARGAS_ARENA } from '../src/world/pilgrimGorge.ts';
import { test } from 'node:test';
import {
  BOSS_PRACTICES, BossPracticeSession, bossPractice, practiceQuests, practiceSlices,
} from '../src/story/bossPractice.ts';
import { PRACTICE_KEY, practiceStorage } from '../src/story/borrowedSave.ts';
import { QUESTS, QUEST_SAVE_KEY, parseQuests } from '../src/story/quests.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { SaveStore, isProgressKey } from '../src/save/SaveStore.ts';
import { SAVE_KEY, parseSave, serializeSave } from '../src/entities/saveData.ts';
import { CHARACTER_SAVE_KEY, parseCharacter, serializeCharacter } from '../src/entities/characterData.ts';
import { pointsEarned, pointsSpent } from '../src/entities/attributes.ts';
import { FLASK_SAVE_KEY, flaskHeal, flaskMax, parseFlask } from '../src/items/healFlask.ts';
import { ABILITY_SAVE_KEY, parseAbilities } from '../src/entities/abilities.ts';
import { SKILL_SAVE_KEY, parseSkills } from '../src/entities/skills.ts';
import { AFTERGLOW_SAVE_KEY } from '../src/story/afterglow.ts';
import { BRAM_DUEL_SAVE_KEY } from '../src/combat/bramDuel.ts';
import { COMPANION_SAVE_KEY } from '../src/entities/companion.ts';
import { DEFENDER_SAVE_KEY } from '../src/story/defenderRecovery.ts';
import { raidSpawns } from '../src/story/chapterOne.ts';
import { holdoutActive } from '../src/story/chapterTwo.ts';
import { gardenerActive } from '../src/story/chapterThree.ts';
import { refugeeStep } from '../src/story/chapterFour.ts';
import { APPROACH_RADIUS } from '../src/combat/encounterFlow.ts';
import { WARDEN_ARENA } from '../src/world/northSanctum.ts';
import { GARDEN_ARENA } from '../src/world/pondVillage.ts';
import { DUEL_ARENA } from '../src/world/frostRidgeRoad.ts';
import { HOLDOUT_ARENA } from '../src/world/mistIsland.ts';
import { HAGEL_ARENA } from '../src/world/blizzardPass.ts';
import { frostCartRestart, frostCartStep } from '../src/story/frostCart.ts';
import { CHAPTER_CARD_IDS } from '../src/story/chapterCards.ts';

class MemoryStorage {
  constructor() { this.items = new Map(); }
  get length() { return this.items.size; }
  key(index) { return [...this.items.keys()][index] ?? null; }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const insideEllipse = (p, e) => ((p.x - e.x) / e.rx) ** 2 + ((p.y - e.y) / e.ry) ** 2 <= 1;

test('보스 연습: 각 장의 보스와 브람이 모두 있고, 연습 키는 묶은 저장의 칸이 아니다', () => {
  assert.deepEqual(BOSS_PRACTICES.map(p => p.id), ['executioner', 'mist-weaver', 'gardener', 'bram-duel', 'hagel', 'lotus-mother', 'ruan-duel', 'pillar-warden', 'kargas', 'stone-clad', 'wall-descender']);
  assert.equal(isProgressKey(PRACTICE_KEY), false);
  assert.equal(bossPractice('bram-duel')?.name, '브람 (오해의 결투)');
  assert.equal(bossPractice('nobody'), undefined);
});

test('보스 연습: 시작 자리는 걸을 수 있고 보스가 깨어나는 범위 바로 바깥이다', () => {
  for (const p of BOSS_PRACTICES) {
    assert.ok(MAPS[p.map], p.id);
    assert.ok(walkable(MAPS[p.map], p.at.x, p.at.y), `${p.id} 시작 자리`);
  }
  const at = id => bossPractice(id).at;
  assert.ok(!insideEllipse(at('gardener'), GARDEN_ARENA));
  assert.ok(distance(at('bram-duel'), DUEL_ARENA) > APPROACH_RADIUS && !insideEllipse(at('bram-duel'), DUEL_ARENA));
  assert.ok(!insideEllipse(at('mist-weaver'), HOLDOUT_ARENA));
  assert.ok(!insideEllipse(at('hagel'), HAGEL_ARENA) && distance(at('hagel'), HAGEL_ARENA) < 700, '하겔: 결계 바로 바깥');
  assert.ok(!insideEllipse(at('pillar-warden'), WARDEN_ARENA) && distance(at('pillar-warden'), WARDEN_ARENA) < 700, '석주 파수꾼: 결계 바로 바깥');
  assert.ok(!insideEllipse(at('kargas'), KARGAS_ARENA) && distance(at('kargas'), KARGAS_ARENA) < 1000, '카르가스: 결계 동쪽 바깥');
  const boss = raidSpawns(practiceQuests(bossPractice('executioner')), 'village-north')[0];
  assert.ok(distance(at('executioner'), boss) > APPROACH_RADIUS);
});

test('보스 연습: 퀘스트는 앞의 메인을 다 마치고 그 보스의 단계에 서 있다', () => {
  for (const p of BOSS_PRACTICES) {
    const def = QUESTS.find(q => q.id === p.quest);
    // 루안의 친선 대련만 서브 퀘스트다.
    assert.equal(!!def?.main, p.id !== 'ruan-duel', p.id);
    assert.ok(p.step < def.steps.length, p.id);
    const state = practiceQuests(p);
    // 저장했다 읽어도 그대로다 (지난 수련 퀘스트를 건너뛰는 규칙 등에 걸리지 않는다).
    assert.deepEqual(parseQuests(JSON.stringify({ version: 1, quests: state }))[p.quest], { status: 'active', step: p.step, count: p.count ?? 0 });
    for (const q of QUESTS) {
      if (q.id === p.quest) break;
      if (q.main) assert.equal(state[q.id]?.status, 'done', `${p.id}: ${q.id}`);
    }
  }
  const quests = id => practiceQuests(bossPractice(id));
  assert.deepEqual(raidSpawns(quests('executioner'), 'village-north').map(s => s.key), ['corrosion-executioner']);
  assert.ok(holdoutActive(quests('mist-weaver'), 'mist-island'));
  assert.ok(gardenerActive(quests('gardener'), 'pond-village'));
  assert.equal(refugeeStep(quests('bram-duel')), 4);
  assert.equal(frostCartStep(quests('hagel')), 7);
  assert.deepEqual(frostCartRestart(quests('hagel'))?.at, bossPractice('hagel').at, '하겔: 쓰러지면 다시 서는 자리와 같다');
});

test('보스 연습: 연습 저장은 레벨을 올리고 잔광·결투 기록을 빼며, 나머지 칸은 그대로 둔다', () => {
  const base = {
    [SAVE_KEY]: serializeSave({ level: 3, xp: 40 }),
    [AFTERGLOW_SAVE_KEY]: '{"gold":10}',
    [BRAM_DUEL_SAVE_KEY]: '{"first":"won"}',
    [COMPANION_SAVE_KEY]: 'joan',
    [DEFENDER_SAVE_KEY]: '["ruan"]',
    'untitled-rpg.inventory': 'bag',
  };
  const slices = practiceSlices(base, bossPractice('bram-duel'));
  assert.deepEqual(parseSave(slices[SAVE_KEY]), { level: 20, xp: 0 });
  assert.equal(slices[AFTERGLOW_SAVE_KEY], undefined);
  assert.equal(slices[BRAM_DUEL_SAVE_KEY], undefined);
  assert.equal(slices[COMPANION_SAVE_KEY], undefined);
  assert.equal(slices[DEFENDER_SAVE_KEY], undefined);
  assert.equal(slices['untitled-rpg.inventory'], 'bag');
  assert.ok(slices[QUEST_SAVE_KEY].includes('refugee-column'));
  // 앞 장을 모두 끝낸 것으로 두므로 장 카드는 모두 본 것으로 둔다(연습을 시작하자마자 카드가 줄줄이 뜨지 않게).
  assert.equal(JSON.parse(slices['untitled-rpg.chapter-cards']).seen.length, CHAPTER_CARD_IDS.length);
  // 이미 레벨이 높으면 그대로 둔다.
  const high = practiceSlices({ [SAVE_KEY]: serializeSave({ level: 25, xp: 7 }) }, bossPractice('executioner'));
  assert.deepEqual(parseSave(high[SAVE_KEY]), { level: 25, xp: 7 });
  // 초반 저장에서 5장 연습에 들어가도 해당 장의 기준 장비·능력치 분배·물약 병이 채워진다.
  const lotus = practiceSlices({ [SAVE_KEY]: serializeSave({ level: 2, xp: 0 }) }, bossPractice('lotus-mother'));
  const char = parseCharacter(lotus[CHARACTER_SAVE_KEY], 23);
  assert.equal(pointsSpent(char.alloc), pointsEarned(23));
  assert.equal(char.gear.enhance.weapon, 7);
  assert.equal(char.gear.rank.weapon, 1);
  const flask = parseFlask(lotus[FLASK_SAVE_KEY]);
  assert.equal(flask.left, flaskMax(flask));
  assert.equal(flaskMax(flask), 4);
  // 13장 돌을 껴입는 자 보스 연습은 앞 퀘스트(받침돌 하나)에서 배운 파쇄 일격 기술과 탐색 능력을 함께 지급한다.
  const clad = practiceSlices({ [SAVE_KEY]: serializeSave({ level: 2, xp: 0 }) }, bossPractice('stone-clad'));
  const cladSkills = parseSkills(clad[SKILL_SAVE_KEY], 4);
  assert.ok(cladSkills.learned.includes('shatter') && cladSkills.slots.includes('shatter'), '13장 연습은 파쇄 일격을 장착한다');
  assert.ok(parseAbilities(clad[ABILITY_SAVE_KEY]).has('shatter'), '13장 연습은 파쇄 탐색 능력도 지급한다');
  assert.equal(flaskHeal(flask), 100);
  // 이미 더 높은 강화가 있으면 깎지 않는다.
  const strongChar = serializeCharacter({
    alloc: { str: 20, vit: 10, def: 10, dex: 10 },
    gear: { enhance: { weapon: 12, head: 10, body: 10, hands: 10, feet: 10 }, rank: { weapon: 2, head: 2, body: 2, hands: 2, feet: 2 }, bag: {}, equipped: {} },
  });
  const keepStrong = practiceSlices({ [SAVE_KEY]: serializeSave({ level: 23, xp: 0 }), [CHARACTER_SAVE_KEY]: strongChar }, bossPractice('lotus-mother'));
  assert.equal(parseCharacter(keepStrong[CHARACTER_SAVE_KEY], 23).gear.enhance.weapon, 12);
});

test('보스 연습: 시작하면 저장을 맡겨 두고, 끝내면 그대로 되돌린다', () => {
  const raw = new MemoryStorage();
  const saves = new SaveStore(raw);
  saves.setItem(SAVE_KEY, serializeSave({ level: 5, xp: 12 }));
  saves.setItem(QUEST_SAVE_KEY, '{"version":1,"quests":{}}');
  saves.setItem('untitled-rpg.inventory', 'mine');
  saves.setItem('untitled-rpg.settings', '{"buttonSize":"large"}');
  const before = saves.snapshot();

  const session = new BossPracticeSession(practiceStorage(saves));
  assert.equal(session.active, undefined);
  assert.equal(session.end(), false);
  assert.equal(session.begin('gardener')?.map, 'pond-village');
  assert.equal(session.active?.id, 'gardener');
  assert.ok(saves.getItem(QUEST_SAVE_KEY).includes('undying-garden'));

  // 연습 중에 얻은 것은 되돌리면 사라진다.
  saves.setItem('untitled-rpg.inventory', 'practice-loot');
  // 다른 보스로 바꿔도 처음 맡긴 저장이 남는다 (다른 SaveStore로 읽어도 같다).
  assert.equal(new BossPracticeSession(practiceStorage(new SaveStore(raw))).begin('bram-duel')?.id, 'bram-duel');
  assert.equal(session.active?.id, 'bram-duel');

  assert.equal(session.end(), true);
  assert.deepEqual(saves.snapshot(), before);
  assert.equal(raw.getItem(PRACTICE_KEY), null);
  assert.equal(saves.getItem('untitled-rpg.settings'), '{"buttonSize":"large"}');
  assert.equal(session.active, undefined);
});

test('보스 연습: 묶은 저장을 다룰 수 없는 저장소나 깨진 연습 기록이면 아무것도 하지 않는다', () => {
  assert.equal(practiceStorage(undefined), undefined);
  assert.equal(practiceStorage(new MemoryStorage()), undefined);
  assert.equal(new BossPracticeSession(undefined).begin('executioner'), undefined);
  const raw = new MemoryStorage();
  const saves = new SaveStore(raw);
  raw.setItem(PRACTICE_KEY, '{broken');
  const session = new BossPracticeSession(practiceStorage(saves));
  assert.equal(session.active, undefined);
  assert.equal(session.end(), false);
});

test('보스 연습: replaceAll이 실패하면 PRACTICE_KEY를 되돌려 고아 백업을 남기지 않는다', () => {
  const raw = new MemoryStorage();
  const saves = new SaveStore(raw);
  saves.setItem(SAVE_KEY, serializeSave({ level: 9, xp: 10 }));
  const broken = {
    getItem: k => saves.getItem(k),
    setItem: (k, v) => saves.setItem(k, v),
    removeItem: k => saves.removeItem(k),
    snapshot: () => saves.snapshot(),
    replaceAll: () => { throw new Error('quota'); },
  };
  const session = new BossPracticeSession(broken);
  assert.equal(session.begin('gardener'), undefined);
  assert.equal(raw.getItem(PRACTICE_KEY), null, '실패 시 연습 키가 남지 않는다');
  assert.equal(session.active, undefined);
});

test('보스 연습: 카르가스와 처음 마주한 기록을 빼서 대사부터 다시 본다', () => {
  assert.equal(practiceSlices({ [KARGAS_MET_KEY]: 'met' }, bossPractice('kargas'))[KARGAS_MET_KEY], undefined);
});
