// 보스전의 공통 흐름 (src/scenes/game/encounters/BossFight.ts): 경고 → 결계 → 등장 → 2페이즈 알림 → 쓰러짐.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BossFight } from '../src/scenes/game/encounters/BossFight.ts';

const WARNING_MS = 1000;

function fakeHost() {
  const log = [];
  const host = {
    log,
    arena: undefined,
    landingPoint: { x: 900, y: 500 },
    phaseTwo: new Set(),
    readied: [],
    showWarning: (name, now) => log.push(`warn ${name} ${now}`),
    readyBoss: (lead, barName) => host.readied.push([lead.key, lead.level, barName]),
    updateWarning: () => {},
    hideWarning: () => log.push('hide'),
    shake: () => {},
    clearArena: () => { host.arena = undefined; log.push('clear'); },
    arenaNeeded: () => host.arena === undefined,
    openArena: fixed => { host.arena = fixed ?? 'around-hero'; log.push(`open ${fixed ? 'fixed' : 'auto'}`); },
    pushIntoArena: () => {},
    closeArena: () => log.push('close'),
    landing: () => host.arena ? host.landingPoint : undefined,
    spawn: (at, now, home) => {
      const enemy = { name: at.key, x: at.x, y: at.y, midBoss: at.midBoss, home };
      log.push(`spawn ${at.key} ${at.x},${at.y}${home ? ` home ${home.x},${home.y}` : ''}`);
      return enemy;
    },
    enter: (boss, line) => log.push(`enter ${boss.name}: ${line}`),
    syncBar: () => {},
    inPhaseTwo: boss => host.phaseTwo.has(boss),
  };
  return host;
}

test('경고가 끝나면 결계 안 주인공 반대편에 보스가 내려앉고 체력 막대와 함께 외친다', () => {
  const host = fakeHost();
  const fight = new BossFight(host, WARNING_MS);
  const adopted = [];
  assert.equal(fight.busy, false);
  fight.warn(100, [
    { key: 'corrosion-tracker', x: 10, y: 20, level: 5 },
    { key: 'corrosion-executioner', x: 30, y: 40, level: 7, boss: true },
  ], '부식의 집행자', { entrance: boss => `${boss.name} 등장`, spawned: enemy => adopted.push(enemy.name) });
  assert.equal(fight.busy, true);
  assert.equal(fight.warningEnd, 1100);
  assert.equal(fight.pendingSpawns.length, 2);
  assert.deepEqual(host.readied, [['corrosion-executioner', 7, undefined]], '경고가 뜰 때 보스의 글자와 그림을 미리 준비시킨다');
  fight.update(500, 16);
  assert.equal(fight.boss, undefined, '경고 중에는 나오지 않는다');
  fight.update(1100, 16);
  assert.equal(fight.warningEnd, undefined);
  assert.equal(fight.pendingSpawns.length, 0);
  assert.equal(fight.boss?.name, 'corrosion-executioner');
  assert.deepEqual(host.log, [
    'warn 부식의 집행자 100',
    'clear',
    'open auto',
    'hide',
    'close',
    'spawn corrosion-tracker 10,20',
    'spawn corrosion-executioner 900,500',
    'enter corrosion-executioner: corrosion-executioner 등장',
  ]);
  assert.deepEqual(adopted, ['corrosion-tracker', 'corrosion-executioner'], '부른 적은 모두 부탁한 사건이 넘겨받는다');
  fight.defeated();
  assert.equal(fight.boss, undefined);
  assert.equal(fight.busy, false);
});

test('정해 둔 결계와 솟아오르는 보스: 자기 자리에서 나와 그 자리를 물러날 집으로 삼는다', () => {
  const host = fakeHost();
  const fight = new BossFight(host, WARNING_MS);
  const arena = { x: 1, y: 2, rx: 3, ry: 4 };
  fight.warn(0, [{ key: 'undying-gardener', x: 700, y: 300, level: 18, boss: true, midBoss: 'undying-gardener' }], '정원지기', {
    arena, rise: true, entrance: () => '일어선다',
  });
  fight.update(16, 16);
  assert.equal(host.arena, arena);
  fight.update(WARNING_MS, 16);
  assert.ok(host.log.includes('open fixed'));
  assert.ok(host.log.includes('spawn undying-gardener 700,300 home 700,300'), host.log.join('\n'));
});

test('2페이즈 알림은 중간 보스마다 한 번만', () => {
  const host = fakeHost();
  const fight = new BossFight(host, WARNING_MS);
  let shown = 0;
  const options = { entrance: () => '', phaseTwo: () => { shown += 1; } };
  fight.warn(0, [{ key: 'undying-gardener', x: 0, y: 0, level: 18, boss: true, midBoss: 'undying-gardener' }], '시들지 않는 정원지기', options);
  fight.update(WARNING_MS, 16);
  const boss = fight.boss;
  fight.update(WARNING_MS + 16, 16);
  assert.equal(shown, 0);
  host.phaseTwo.add(boss);
  fight.update(WARNING_MS + 32, 16);
  fight.update(WARNING_MS + 48, 16);
  assert.equal(shown, 1);
  // 쓰러진 뒤 다시 나온 중간 보스는 또 알린다.
  fight.defeated();
  fight.warn(5000, [{ key: 'undying-gardener', x: 0, y: 0, level: 18, boss: true, midBoss: 'undying-gardener' }], '시들지 않는 정원지기', options);
  fight.update(5000 + WARNING_MS, 16);
  host.phaseTwo.add(fight.boss);
  fight.update(5000 + WARNING_MS + 16, 16);
  assert.equal(shown, 2);
});

test('결계가 걷히는 중이면 경고 때 다시 연다', () => {
  const host = fakeHost();
  const fight = new BossFight(host, WARNING_MS);
  let needed = true;
  let opened = 0;
  host.arenaNeeded = () => needed;
  host.openArena = () => { opened += 1; needed = false; };
  fight.warn(0, [{ key: 'corrosion-executioner', x: 0, y: 0, level: 7, boss: true }], '부식의 집행자', { entrance: () => '' });
  fight.update(16, 16);
  fight.update(32, 16);
  assert.equal(opened, 1);
  needed = true;
  fight.update(48, 16);
  assert.equal(opened, 2);
});

test('경고 중 cancel()은 보스 등장을 거두고 경고와 결계를 지운다', () => {
  const host = fakeHost();
  const fight = new BossFight(host, WARNING_MS);
  fight.warn(0, [{ key: 'undying-gardener', x: 100, y: 200, level: 18, boss: true }], '정원지기', {
    barName: '정원지기', entrance: () => '등장',
  });
  fight.update(100, 16);
  fight.cancel();
  assert.equal(fight.warningEnd, undefined);
  assert.equal(fight.busy, false);
  assert.equal(fight.pendingSpawns.length, 0);
  fight.update(WARNING_MS + 500, 16);
  assert.equal(fight.boss, undefined, '취소된 뒤에는 스폰하지 않는다');
});

test('barName과 고유 title을 넘기면 경고·등장·getter에 그대로 전달한다', () => {
  const host = fakeHost();
  let seenBar;
  let seenTitle;
  let warnedTitle;
  host.showWarning = (_name, _now, _ep, title) => { warnedTitle = title; };
  host.enter = (boss, line, _now, barName, title) => { seenBar = barName; seenTitle = title; };
  const fight = new BossFight(host, WARNING_MS);
  const customTitle = { epithet: '설벽 속에 잠든 묵직한 짐승', distinction: 'elite' };
  fight.warn(0, [{ key: 'frost-mane', x: 750, y: 460, level: 32, boss: true, story: true }], '서리갑각 거수', {
    barName: '서리갑각 거수', title: customTitle, entrance: () => '깨어난다',
  });
  assert.deepEqual(warnedTitle, customTitle);
  assert.equal(fight.barName, '서리갑각 거수');
  assert.deepEqual(fight.title, customTitle);
  fight.update(WARNING_MS, 16);
  assert.equal(seenBar, '서리갑각 거수');
  assert.deepEqual(seenTitle, customTitle);
});
