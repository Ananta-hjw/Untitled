import assert from 'node:assert/strict';
import test from 'node:test';
import { StageHost } from '../src/scenes/game/StageHost.ts';

/** 부른 순서를 log에 남기는 가짜 연출 정의 */
function fakeStage(id, log, { active, block } = {}) {
  return {
    id,
    active,
    preload: () => log.push(`${id}.preload`),
    create: () => {
      log.push(`${id}.create`);
      return {
        sync: () => log.push(`${id}.sync`),
        update: (now, dt) => log.push(`${id}.update ${now} ${dt}`),
        exitBlock: exit => block?.(exit),
        destroy: () => log.push(`${id}.destroy`),
      };
    },
  };
}

test('등록부가 비었거나 맵이 없으면 아무것도 하지 않는다', () => {
  const host = new StageHost({});
  host.choose('village', {});
  host.preload(undefined, {}, 'village');
  host.create({});
  host.sync({});
  host.update(1, 0.016);
  assert.equal(host.exitBlock({ to: 'south-field' }, {}), undefined);
  assert.deepEqual(host.activeIds, []);
  host.destroy();
});

test('지금 맵에 등록된 연출만, 등록 순서대로 생명주기를 부른다', () => {
  const log = [];
  const host = new StageHost({
    'pond-village': [fakeStage('a', log), fakeStage('b', log)],
    'village': [fakeStage('other', log)],
  });
  host.choose('pond-village', {});
  assert.deepEqual(host.activeIds, ['a', 'b']);
  host.preload(undefined, {}, 'pond-village');
  host.create({});
  host.sync({});
  host.update(100, 0.025);
  host.destroy();
  host.destroy(); // 두 번 불러도 한 번만 정리한다
  assert.deepEqual(host.activeIds, []);
  assert.deepEqual(log, ['a.preload', 'b.preload', 'a.create', 'b.create', 'a.sync', 'b.sync',
    'a.update 100 0.025', 'b.update 100 0.025', 'a.destroy', 'b.destroy']);
});

test('active가 false인 연출은 고르지 않는다', () => {
  const log = [];
  const host = new StageHost({
    'ferry-village': [fakeStage('night', log, { active: quests => quests.night === true }), fakeStage('always', log)],
  });
  host.choose('ferry-village', { night: false });
  assert.deepEqual(host.activeIds, ['always']);
  host.choose('ferry-village', { night: true });
  assert.deepEqual(host.activeIds, ['night', 'always']);
});

test('출구 막기는 등록 순서대로 물어 처음 나온 까닭을 쓴다', () => {
  const host = new StageHost({
    'east-stream': [
      fakeStage('quiet', [], { block: () => undefined }),
      fakeStage('pass', [], { block: exit => exit.to === 'east-pass' ? '아직 갈 수 없다' : undefined }),
      fakeStage('later', [], { block: () => '이건 나오지 않는다' }),
    ],
  });
  host.choose('east-stream', {});
  host.create({});
  assert.equal(host.exitBlock({ to: 'east-pass' }, {}), '아직 갈 수 없다');
  assert.equal(host.exitBlock({ to: 'village' }, {}), '이건 나오지 않는다');
});

test('맵을 다시 고르면 이전 연출을 먼저 정리한다', () => {
  const log = [];
  const host = new StageHost({ 'village': [fakeStage('v', log)], 'east-pass': [fakeStage('p', log)] });
  host.choose('village', {});
  host.create({});
  host.choose('east-pass', {});
  host.create({});
  assert.deepEqual(log, ['v.create', 'v.destroy', 'p.create']);
});

test('get은 정의로 만든 연출을 돌려주고, 치운 뒤에는 돌려주지 않는다', () => {
  const garden = { id: 'garden', create: () => ({ skills: 'drawn' }) };
  const other = { id: 'other', create: () => ({}) };
  const host = new StageHost({ 'pond-village': [garden] });
  host.choose('pond-village', {});
  assert.equal(host.get(garden), undefined);
  host.create({});
  assert.equal(host.get(garden)?.skills, 'drawn');
  assert.equal(host.get(other), undefined);
  host.destroy();
  assert.equal(host.get(garden), undefined);
});
