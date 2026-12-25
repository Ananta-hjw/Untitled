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

test('되돌리기·입장 문구·지도 안내는 등록 순서대로 처음 답한 연출을 따르고, 자리는 모두 모은다', () => {
  const stage = (answers) => ({ id: answers.id, create: () => answers });
  const host = new StageHost({
    'east-stream': [
      stage({ id: 'quiet', spots: () => [{ id: 'bed' }] }),
      stage({
        id: 'gate',
        turnBack: (exit, quests, hero) => exit.to === 'east-pass' ? { lines: [], at: { x: hero.x - 24, y: hero.y } } : undefined,
        hint: quests => quests.dusk ? '해 질 무렵' : undefined,
        worldMapNote: () => '고갯길은 아직',
        plannedRoad: () => undefined,
        spots: () => [{ id: 'boat-a' }, { id: 'boat-b' }],
      }),
      stage({ id: 'late', hint: () => '나중 문구', worldMapNote: () => '나중 안내' }),
    ],
  });
  host.choose('east-stream', {});
  host.create({});
  assert.deepEqual(host.turnBack({ to: 'east-pass' }, {}, { x: 100, y: 50 })?.at, { x: 76, y: 50 });
  assert.equal(host.turnBack({ to: 'south-field' }, {}, { x: 100, y: 50 }), undefined);
  assert.equal(host.hint({ dusk: true }), '해 질 무렵');
  assert.equal(host.hint({}), '나중 문구');
  assert.equal(host.worldMapNote({}), '고갯길은 아직');
  assert.equal(host.plannedRoad({}), undefined);
  assert.deepEqual(host.spots({}).map(s => s.id), ['bed', 'boat-a', 'boat-b']);
  host.destroy();
  assert.deepEqual(host.spots({}), []);
  assert.equal(host.hint({ dusk: true }), undefined);
});

test('대화 몸짓은 처음 답한 연출을 따르고, 대화가 끝났다는 알림은 모든 연출에 간다', () => {
  const heard = [];
  const host = new StageHost({
    'ferry-village': [
      { id: 'witnesses', create: () => ({
        dialoguePoses: ({ npc, result }) => result?.progressed?.id === 'missing-five' && npc === 'evan' ? ['rise', 'point'] : undefined,
        talked: ({ npc }) => heard.push(`witnesses:${npc}`),
      }) },
      { id: 'ringer', create: () => ({
        dialoguePoses: ({ npc }) => npc === 'bell-ringer' ? ['caught'] : undefined,
        talked: ({ npc }) => heard.push(`ringer:${npc}`),
      }) },
    ],
  });
  host.choose('ferry-village', {});
  host.create({});
  assert.deepEqual(host.dialoguePoses({ npc: 'evan', result: { progressed: { id: 'missing-five' } } }), ['rise', 'point']);
  assert.deepEqual(host.dialoguePoses({ npc: 'bell-ringer' }), ['caught']);
  assert.equal(host.dialoguePoses({ npc: 'marta' }), undefined);
  host.talked({ npc: 'bell-ringer' });
  assert.deepEqual(heard, ['witnesses:bell-ringer', 'ringer:bell-ringer']);
  host.destroy();
  assert.equal(host.dialoguePoses({ npc: 'bell-ringer' }), undefined);
});

test('다중 스테이지 맵에서 한 연출의 setObstacles가 다른 연출의 장애물을 지우지 않는다', () => {
  let latest = [];
  const host = new StageHost({
    'pilgrim-gorge': [
      { id: 'embers', create: ctx => ({ sync: () => ctx.setObstacles([{ x: 1170, y: 768, rx: 46, ry: 500 }]) }) },
      { id: 'gorge', create: ctx => ({ sync: () => ctx.setObstacles([{ x: 2560, y: 1760, rx: 80, ry: 30 }]) }) },
    ],
  });
  host.choose('pilgrim-gorge', {});
  host.create({ setObstacles: list => { latest = list; }, addObstacles: () => {} });
  host.sync({});
  assert.deepEqual(latest.map(o => o.x), [1170, 2560]);
  host.destroy();
});
