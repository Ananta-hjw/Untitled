import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AFTERGLOW, EMPTY_AFTERGLOW_SAVE, absorbTierCap, afterglowApplies, afterglowSpot, dreamLine, dropAfterglow,
  parseAfterglow, recoverAfterglow, resonanceCracked, serializeAfterglow, shadeKey, wakeLines,
} from '../src/story/afterglow.ts';
import { MAPS } from '../src/world/maps.ts';
import { ABSORB } from '../src/combat/absorb.ts';

const maps = Object.keys(MAPS);
const death = { map: 'south-field', x: 800.4, y: 600.6, gold: 137, resonance: 11, shade: { key: 'slime-green', level: 3, name: '슬라임' } };

test('쓰러지면 골드·공명 전부가 잔광에 담기고 공명에 금이 간다', () => {
  const { save, lost } = dropAfterglow(EMPTY_AFTERGLOW_SAVE, death);
  assert.equal(lost, undefined);
  assert.deepEqual(save.afterglow, { map: 'south-field', x: 800, y: 601, gold: 137, resonance: 11, shade: { key: 'slime-green', level: 3, name: '슬라임' } });
  assert.equal(save.deaths, 1);
  assert.ok(resonanceCracked(save));
  assert.ok(!resonanceCracked(EMPTY_AFTERGLOW_SAVE));
});

test('되찾기 전에 또 쓰러지면 앞의 잔광은 사라진다', () => {
  const first = dropAfterglow(EMPTY_AFTERGLOW_SAVE, death).save;
  const { save, lost } = dropAfterglow(first, { ...death, map: 'west-forest', gold: 5, resonance: 0 });
  assert.equal(lost?.gold, 137);
  assert.equal(save.afterglow?.map, 'west-forest');
  assert.equal(save.afterglow?.gold, 5);
  assert.equal(save.deaths, 2);
});

test('되찾으면 담긴 골드·공명이 돌아오고 금이 사라진다(쓰러진 횟수는 남는다)', () => {
  const save = dropAfterglow(EMPTY_AFTERGLOW_SAVE, death).save;
  const back = recoverAfterglow(save);
  assert.equal(back.gold, 137);
  assert.equal(back.resonance, 11);
  assert.ok(!resonanceCracked(back.save));
  assert.equal(back.save.deaths, 1);
});

test('금 간 동안 흡수는 1단까지만 찬다', () => {
  const cracked = dropAfterglow(EMPTY_AFTERGLOW_SAVE, death).save;
  assert.equal(AFTERGLOW.absorbCap, 1);
  assert.equal(absorbTierCap(cracked, ABSORB.maxTier), 1);
  assert.equal(absorbTierCap(EMPTY_AFTERGLOW_SAVE, ABSORB.maxTier), ABSORB.maxTier);
});

test('전투 수련(칼끝의 울림)을 마친 뒤부터 잔광이 남는다', () => {
  assert.equal(afterglowApplies({}), false);
  assert.equal(afterglowApplies({ 'vernel-resonance': { status: 'active', count: 0 } }), false);
  assert.equal(afterglowApplies({ 'vernel-resonance': { status: 'done', count: 1 } }), true);
});

test('장면이 따로 다루거나 물가에 묶인 몬스터는 비슷한 몬스터의 형상이 된다', () => {
  assert.equal(shadeKey('mist-weaver'), 'mist-phantom');
  assert.equal(shadeKey('swamp-lurker'), 'reed-stalker');
  assert.equal(shadeKey('river-fish-hunter'), 'reed-stalker');
  assert.equal(shadeKey('stone-sentry'), 'frost-beetle');
  assert.equal(shadeKey('corrosion-tracker'), 'corrosion-tracker');
  assert.equal(dropAfterglow(EMPTY_AFTERGLOW_SAVE, { ...death, shade: { key: 'mist-weaver', level: 9, name: '안개를 잣는 자' } }).save.afterglow?.shade?.key, 'mist-phantom');
});

test('결계 안에서 쓰러지면 잔광은 결계 밖, 설 수 있는 자리에 남는다', () => {
  const arena = { x: 1000, y: 800, rx: 560, ry: 310 };
  const inside = (x, y) => ((x - arena.x) / arena.rx) ** 2 + ((y - arena.y) / arena.ry) ** 2 <= 1;
  const spot = afterglowSpot({ x: 1300, y: 820 }, arena, () => true);
  assert.ok(!inside(spot.x, spot.y));
  assert.ok(spot.x > arena.x, '쓰러진 쪽(오른쪽) 결계 밖');
  // 오른쪽이 막혀 있으면 둘레를 돌아 설 수 있는 곳을 찾는다
  const blocked = afterglowSpot({ x: 1300, y: 820 }, arena, (x) => x < 1000);
  assert.ok(!inside(blocked.x, blocked.y) && blocked.x < 1000);
  // 결계 밖이거나 결계가 없으면 그대로
  assert.deepEqual(afterglowSpot({ x: 100, y: 100 }, arena, () => true), { x: 100, y: 100 });
  assert.deepEqual(afterglowSpot({ x: 1000, y: 800 }, undefined, () => true), { x: 1000, y: 800 });
});

test('저장 형식: 다시 읽으면 같고, 깨진 잔광은 버리되 쓰러진 횟수는 살린다', () => {
  const save = dropAfterglow(EMPTY_AFTERGLOW_SAVE, death).save;
  assert.deepEqual(parseAfterglow(serializeAfterglow(save), maps), save);
  assert.deepEqual(parseAfterglow(null, maps), EMPTY_AFTERGLOW_SAVE);
  assert.deepEqual(parseAfterglow('{bad', maps), EMPTY_AFTERGLOW_SAVE);
  assert.deepEqual(parseAfterglow(JSON.stringify({ deaths: 4, afterglow: { ...save.afterglow, map: 'nowhere' } }), maps), { deaths: 4 });
  assert.deepEqual(parseAfterglow(JSON.stringify({ deaths: 2, afterglow: { ...save.afterglow, gold: -1 } }), maps), { deaths: 2 });
  const noShade = parseAfterglow(JSON.stringify({ deaths: 1, afterglow: { ...save.afterglow, shade: { key: 3 } } }), maps);
  assert.equal(noShade.afterglow?.shade, undefined);
  assert.equal(noShade.afterglow?.gold, 137);
});

test('꿈 혼잣말: 처음엔 꼭, 그 뒤로는 세 번에 한 번', () => {
  assert.equal(dreamLine(0), undefined);
  assert.match(dreamLine(1), /빛 하나/);
  assert.equal(dreamLine(2), undefined);
  assert.equal(dreamLine(3), undefined);
  assert.ok(dreamLine(4));
  assert.ok(dreamLine(7));
  assert.notEqual(dreamLine(4), dreamLine(1));
});

test('깨어난 자리의 사람이 그 맵에 있으면 묻고, 시온은 기억하지 못한다', () => {
  const here = () => true, nobody = () => false;
  const inn = wakeLines(1, 'inn', here);
  assert.equal(inn[0].speaker, '시온');
  assert.equal(inn[1].speaker, '로제타');
  assert.equal(inn[2].speaker, '시온');
  // 그 사람이 없으면 꿈 혼잣말만
  assert.equal(wakeLines(1, 'inn', nobody).length, 1);
  // 두 번째로 쓰러졌을 때는 아무 말도 없다
  assert.equal(wakeLines(2, 'shelter', here).length, 0);
  // 세 번째: 물음만 (꿈은 아니다)
  const third = wakeLines(3, 'shelter', here);
  assert.equal(third[0].speaker, '도르');
  // 아무도 없는 집에서는 혼자 중얼거린다 (꿈이 없을 때)
  const home = wakeLines(3, 'home', nobody);
  assert.equal(home.length, 1);
  assert.match(home[0].text, /여기|집/);
  // 혼잣말과 물음은 설명하지 않는다: 이오르하·눈물·허무라는 말을 쓰지 않는다
  for (let d = 1; d <= 12; d++) for (const p of ['inn', 'shelter', 'ferry-inn', 'ferry-night', 'home', undefined]) {
    for (const line of wakeLines(d, p, here)) assert.doesNotMatch(line.text, /이오르하|눈물|허무|태초/);
  }
});
