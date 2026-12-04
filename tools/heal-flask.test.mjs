import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FLASK, FLASK_SAVE_KEY, applyStepFlaskCharges, canDrink, drinkFlask, flaskHeal, flaskMax, loadFlask, newFlask, parseFlask, refillFlask,
  saveFlask, serializeFlask, upgradeFlask,
} from '../src/items/healFlask.ts';
import { QUESTS } from '../src/story/quests.ts';

test('처음 물약 병은 최대 2회, 한 번에 체력 50을 채운다', () => {
  const flask = newFlask();
  assert.equal(FLASK.baseCharges, 2);
  assert.equal(flask.left, 2);
  assert.equal(flaskMax(flask), 2);
  assert.equal(flaskHeal(flask), 50);
});

test('마시면 한 번 줄고, 모자란 체력만큼만 채운다. 비었거나 체력이 가득하거나 쓰러졌으면 못 마신다', () => {
  let flask = newFlask();
  const first = drinkFlask(flask, 40, 200);
  assert.deepEqual(first, { flask: { ...flask, left: 1 }, heal: 50 });
  flask = first.flask;
  assert.equal(drinkFlask(flask, 180, 200).heal, 20, '최대 체력을 넘지 않는다');
  flask = drinkFlask(flask, 10, 200).flask;
  assert.equal(flask.left, 0);
  assert.equal(drinkFlask(flask, 10, 200), null, '비었다');
  assert.equal(canDrink(newFlask(), 200, 200), false, '체력이 가득하다');
  assert.equal(canDrink(newFlask(), 0, 200), false, '쓰러졌다');
  assert.equal(drinkFlask(newFlask(), 10, 500, 10).heal, 60, '퀘스트의 회복량 강화는 bonus로 더한다');
});

test('치유소에서는 최대 횟수까지 가득 찬다', () => {
  const empty = { ...newFlask(), left: 0 };
  assert.equal(refillFlask(empty).left, 2);
  const bigger = { left: 1, extraCharges: 2, extraHeal: 0 };
  assert.equal(refillFlask(bigger).left, 4);
});

test('이야기 보상으로 최대 횟수와 회복량을 늘릴 수 있고, 늘어난 횟수만큼 바로 채운다', () => {
  let flask = { ...newFlask(), left: 0 };
  flask = upgradeFlask(flask, { charges: 1 });
  assert.deepEqual([flaskMax(flask), flask.left], [3, 1]);
  flask = upgradeFlask(flask, { heal: 25 });
  assert.deepEqual([flaskHeal(flask), flask.left], [75, 1], '회복량만 늘리면 횟수는 그대로');
  assert.equal(flaskMax(upgradeFlask(newFlask(), { charges: 99 })), FLASK.maxCharges, '최대 횟수에는 한도가 있다');
  const rewarded = applyStepFlaskCharges({ ...flask, left: 0 }, 1);
  assert.deepEqual([flaskMax(rewarded), rewarded.left, flaskHeal(rewarded)], [4, 1, 75], '이미 키운 병에도 한 회분만 추가한다');
  const spent = parseFlask(serializeFlask({ ...rewarded, left: 0 }));
  assert.equal(applyStepFlaskCharges(spent, 1), spent, '다시 불러와도 받은 보상을 더 채우지 않는다');
});

test('물약 병은 저장했다가 그대로 불러오고, 없거나 깨진 저장은 가득 찬 새 병이다', () => {
  const flask = { left: 1, extraCharges: 1, extraHeal: 20 };
  assert.deepEqual(parseFlask(serializeFlask(flask)), flask);
  assert.deepEqual(parseFlask(null), newFlask());
  assert.deepEqual(parseFlask('nope'), newFlask());
  assert.deepEqual(parseFlask(JSON.stringify({ version: 9, left: 0 })), newFlask());
  assert.deepEqual(parseFlask(JSON.stringify({ version: 1, left: 7, extraCharges: -1, extraHeal: 1.5 })), newFlask(), '이상한 값은 기본값, 남은 횟수는 최대를 넘지 않는다');
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  saveFlask(storage, { ...newFlask(), left: 0 });
  assert.ok(store.has(FLASK_SAVE_KEY));
  assert.equal(loadFlask(storage).left, 0);
  assert.deepEqual(loadFlask(undefined), newFlask());
});

test('물약 수련과 에일라의 약초 채집은 물약 병을 채워 준다', () => {
  for (const id of ['eila-potion', 'eila-herbs']) assert.deepEqual(QUESTS.find((q) => q.id === id).rewardFlask, { refill: true }, id);
  for (const q of QUESTS) for (const item of q.rewardItems ?? []) assert.notEqual(item.id, 'potion', q.id);
});
