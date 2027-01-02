import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MONSTERS } from '../src/combat/monsterTypes.ts';
import {
  EMPTY_NOTEBOOK, NOTEBOOK, NOTEBOOK_MILESTONES, NOTEBOOK_NEED, NOTEBOOK_SAVE_KEY, entryState, nextNotebookMilestone,
  notebookEntry, notebookTotals, parseNotebook, recordKill, recordMeeting, regionDone, serializeNotebook, settleNotebook, startNotebook,
} from '../src/story/monsterNotebook.ts';
import { QUESTS } from '../src/story/quests.ts';
import { MonsterNotebook } from '../src/scenes/game/systems/MonsterNotebook.ts';

const entries = NOTEBOOK.flatMap(region => region.entries);
const region = id => NOTEBOOK.find(r => r.id === id);
/** 수첩을 막 받은 때: 6장까지의 메인을 모두 마치고 7장 첫 메인의 2단계 */
const owned = (extra = {}) => {
  const quests = {};
  for (const quest of QUESTS) {
    if (quest.id === 'ruins-stele') break;
    if (quest.main) quests[quest.id] = { status: 'done', step: 0, count: 0 };
  }
  return { ...quests, 'ruins-stele': { status: 'active', step: 2, count: 0 }, ...extra };
};
const memory = () => {
  const data = new Map();
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};
const foe = (kind, x = 0, y = 0, more = {}) => ({ kind, character: { x, y, alive: true }, ...more });
const notebook = (quests, storage = memory()) => {
  const said = [], paid = [];
  const book = new MonsterNotebook({ storage, quests, say: text => said.push(text), reward: (gold, items) => paid.push({ gold, items }) });
  book.sync();
  return { book, said, paid, storage };
};

test('수첩의 칸은 겹치지 않고, 이름·약점·메모가 있으며, 한 쪽(9칸)에 들어간다', () => {
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
  for (const r of NOTEBOOK) assert.ok(r.entries.length > 0 && r.entries.length <= 9, r.title);
  for (const e of entries) {
    assert.ok(e.name && e.tip && e.note && e.home, e.id);
    assert.ok(e.need >= 1 && e.need <= NOTEBOOK_NEED[e.rank], e.id);
    assert.doesNotMatch(`${e.name} ${e.tip} ${e.note}`, /이오르하|균열|공허|태초|눈물|허무/, e.id);
    if (e.past) assert.ok(QUESTS.some(q => q.id === e.past.quest), e.id);
  }
  assert.equal(notebookEntry('ward-beetle').need, 2, '정예는 둘');
});

test('나오는 마물은 모두 수첩에 있다 (사람, 시험의 상대, 봉오리, 본편 밖의 길드 보스는 빼고)', () => {
  const left = Object.keys(MONSTERS).filter(kind => !notebookEntry(kind));
  assert.deepEqual(left.sort(), ['bram-duelist', 'hagel', 'lotus-bud', 'ruan-duelist', 'step-mimic']);
});

test('모든 칸에 초상이 있다', () => {
  const { names } = JSON.parse(readFileSync(new URL('../src/assets/ui/notebook/portraits.json', import.meta.url)));
  assert.deepEqual(entries.map(e => e.id).filter(id => !names.includes(id)), []);
});

test('만나면 이름이, 정해진 수를 쓰러뜨리면 약점이 열린다', () => {
  const bat = notebookEntry('frost-bat');
  let save = EMPTY_NOTEBOOK;
  assert.equal(entryState(bat, save, {}), 'unseen');
  save = recordMeeting(save, 'frost-bat');
  assert.equal(entryState(bat, save, {}), 'met');
  for (let i = 0; i < 4; i++) save = recordKill(save, 'frost-bat');
  assert.equal(entryState(bat, save, {}), 'met');
  save = recordKill(save, 'frost-bat');
  assert.equal(entryState(bat, save, {}), 'full');
  assert.equal(recordKill(save, 'frost-bat'), save, '다 적은 뒤에는 더 세지 않는다');
});

test('지나온 이야기의 마물과 이긴 보스는 처음부터 채워져 있고, 그렇게 찬 쪽에는 골드를 주지 않는다', () => {
  const quests = owned();
  // 아직 만나지 않은 8장의 파수꾼과 10장의 카르가스, 13장과 15장의 보스만 빈칸이다
  for (const e of entries.filter(e => e.rank === 'boss' && !['pillar-warden', 'kargas', 'stone-clad', 'wall-descender'].includes(e.id))) assert.equal(entryState(e, EMPTY_NOTEBOOK, quests), 'full', e.name);
  assert.equal(entryState(notebookEntry('stone-sentry'), EMPTY_NOTEBOOK, quests), 'met', '꼭 싸우지는 않은 마물은 이름만');
  assert.equal(entryState(notebookEntry('pillar-warden'), EMPTY_NOTEBOOK, { ...quests, 'thousand-years': { status: 'done', step: 5, count: 0 } }), 'full', '쓰러뜨리지 않아도 이야기를 마치면 채워진다');
  const save = startNotebook(quests);
  assert.deepEqual(save.settled, ['snow']);
  assert.equal(settleNotebook(save, quests).prize, undefined);
});

test('저장은 그대로 되읽히고, 깨진 값은 버린다', () => {
  const save = recordKill(recordMeeting(startNotebook(owned()), 'moss-statue'), 'frost-bat');
  assert.deepEqual(parseNotebook(serializeNotebook(save)), save);
  assert.equal(parseNotebook(null), undefined);
  assert.equal(parseNotebook('{'), undefined);
  assert.deepEqual(parseNotebook('{"met":["frost-bat","nobody",3],"kills":{"frost-bat":99,"nobody":2,"slime":-1},"settled":["ruins","x"]}'),
    { met: ['frost-bat'], kills: { 'frost-bat': 5 }, settled: ['ruins'], finished: false });
});

test('수첩을 받기 전에는 아무것도 적지 않는다', () => {
  const { book, storage } = notebook({ ...owned(), 'ruins-stele': { status: 'active', step: 1, count: 0 } });
  book.update(1000, { x: 0, y: 0 }, [foe('frost-bat')]);
  book.killed(foe('frost-bat'));
  assert.equal(book.owned, false);
  assert.equal(storage.data.has(NOTEBOOK_SAVE_KEY), false);
});

test('가까이 온 살아 있는 마물만 만난 것으로 적고, 시험이 불러낸 적은 적지 않는다', () => {
  const { book, said } = notebook(owned());
  const dead = foe('ward-beetle'); dead.character.alive = false;
  book.update(1000, { x: 0, y: 0 }, [foe('frost-bat', 900, 0), dead, foe('moss-statue', 0, 0, { rewardless: true }), foe('lotus-bud')]);
  assert.deepEqual(book.pages.met, []);
  book.update(2000, { x: 0, y: 0 }, [foe('frost-bat', 200, 0), foe('slime')]);
  assert.deepEqual(book.pages.met, ['frost-bat', 'slime']);
  assert.deepEqual(said, ['마물 수첩에 적었다 · 서리 박쥐'], '이미 적힌 슬라임은 알리지 않는다');
});

test('한 지역을 다 채우면 골드를 한 번, 모두 채우면 기념품을 준다', () => {
  const quests = owned(), storage = memory(), first = notebook(quests, storage);
  const fill = (book, r) => { for (const e of r.entries) for (let i = 0; i < e.need; i++) book.killed(foe(e.id)); };
  fill(first.book, region('ruins'));
  assert.deepEqual(first.paid, [{ gold: region('ruins').gold, items: [] }]);
  // 다시 켜도 두 번 주지 않고, 남은 쪽을 채우면 이어서 준다
  const second = notebook(quests, storage);
  assert.deepEqual(second.paid, []);
  for (const id of ['rowen', 'ferry', 'river', 'gorge', 'plateau']) fill(second.book, region(id));
  assert.deepEqual(second.paid.map(p => p.gold), ['rowen', 'ferry', 'river', 'gorge', 'plateau'].map(id => region(id).gold));
  assert.deepEqual(second.paid.at(-1).items, [{ id: 'notebook-cover', count: 1 }]);
  assert.ok(NOTEBOOK.every(r => regionDone(r, second.book.pages, quests)));
  assert.deepEqual(notebook(quests, storage).paid, []);
});

test('수첩을 받은 뒤 마친 퀘스트의 마물도 채워진다', () => {
  assert.equal(entryState(notebookEntry('river-fish-hunter'), EMPTY_NOTEBOOK, owned()), 'unseen');
  assert.equal(entryState(notebookEntry('river-fish-hunter'), EMPTY_NOTEBOOK, owned({ 'river-angler': { status: 'done', step: 0, count: 0 } })), 'full');
});

test('누적 완전 기록 마일스톤(30·40·60·90종)을 달성하면 보상이 한 번씩만 지급되고 저장된다', () => {
  assert.deepEqual(NOTEBOOK_MILESTONES.map(m => m.count), [30, 40, 60, 90]);
  const quests = owned(), storage = memory();
  const milestones = [];
  const book = new MonsterNotebook({
    storage,
    quests,
    say: () => {},
    reward: () => {},
    milestone: (m) => milestones.push(m.count),
  });
  book.sync();
  assert.deepEqual(milestones, [], '7장 수령 직후(26종)에는 마일스톤을 아직 달성하지 않았다');
  assert.equal(nextNotebookMilestone(book.pages)?.count, 30);

  for (const r of NOTEBOOK) {
    for (const e of r.entries) for (let i = 0; i < e.need; i++) book.killed(foe(e.id));
  }
  const { full, total } = notebookTotals(book.pages, quests);
  assert.equal(full, total);
  const reached = NOTEBOOK_MILESTONES.filter(m => m.count <= full).map(m => m.count);
  assert.deepEqual(milestones, reached);
  assert.equal(nextNotebookMilestone(book.pages)?.count, NOTEBOOK_MILESTONES.find(m => m.count > full)?.count);

  // 다시 불러와도 이미 받은 마일스톤은 두 번 주지 않는다.
  const reloaded = parseNotebook(storage.getItem(NOTEBOOK_SAVE_KEY));
  assert.deepEqual(reloaded?.milestones, reached);
  const again = [];
  const second = new MonsterNotebook({ storage, quests, say: () => {}, reward: () => {}, milestone: (m) => again.push(m.count) });
  second.sync();
  assert.deepEqual(again, []);
});
