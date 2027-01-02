import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { retiredArt } from '../src/story/retiredArt.ts';

const done = (...ids) => Object.fromEntries(ids.map(id => [id, { status: 'done', count: 1 }]));

test('지나간 그림: 그 퀘스트를 마친 뒤에만 부르지 않는다', () => {
  assert.equal(retiredArt({})('npc-finn-night-watch'), false);
  assert.equal(retiredArt({ 'night-bell': { status: 'active', count: 0, step: 3 } })('npc-finn-night-watch'), false);
  const retired = retiredArt(done('night-bell'));
  assert.equal(retired('npc-finn-night-watch'), true);
  for (const key of ['night-fog-path', 'night-fog-ripple']) {
    assert.equal(retired(key), true, key);
    assert.ok(readFileSync('src/scenes/NightBellStage.ts', 'utf8').includes(`'${key}'`), key);
  }
  assert.equal(retired('npc-finn-cardinal'), false, '걷는 그림은 계속 쓴다');
  assert.equal(retired('npc-joan-cocoon-awaken'), false);
});

test('지나간 그림: 시아는 6장부터 로웬에 없으므로 모든 그림을 부르지 않는다', () => {
  const retired = retiredArt(done('white-spring-promise'));
  for (const key of ['npc-sia-cardinal', 'npc-sia-diagonal', 'npc-sia-knot']) assert.equal(retired(key), true, key);
  assert.equal(retired('npc-serena-cardinal'), false);
  assert.equal(retired('npc-linea-recovery'), false, '잠든 리네아가 6장에도 쓴다');
});

test('지나간 그림: 표의 이름은 실제로 부르는 그림이다', () => {
  const table = readFileSync('src/story/retiredArt.ts', 'utf8');
  const loaders = readFileSync('src/entities/npcStoryActions.ts', 'utf8') + readFileSync('src/entities/Npc.ts', 'utf8');
  const special = [...loaders.matchAll(/specialAction\('([\w-]+)', '([\w-]+)'/g)].map(m => `npc-${m[1]}-${m[2]}`);
  const keys = [...table.matchAll(/'(npc-[\w-]+)'/g)].map(m => m[1]).filter(key => !key.endsWith('-'));
  assert.ok(keys.length >= 15);
  for (const key of keys) assert.ok(loaders.includes(`'${key}'`) || special.includes(key), key);
});
